"""宿主侧流式模型通道。模拟模式不联网；正式模式只有一次试验的有界授权。"""

import asyncio
import base64
import json
import os
import re
from contextlib import asynccontextmanager, suppress
from dataclasses import asdict, dataclass, field
from socket import gaierror
from ssl import SSLCertVerificationError
from time import monotonic_ns
from urllib.parse import urlsplit
from uuid import uuid4

import httpx

from experiment import MAX_OUTPUT, MAX_REQUESTS, Experiment, home
from isolated import LazyGoalEnvironmentError, require

LIVE = "live"
OFFLINE = "offline"
CANCEL = "offline-cancel"
GO = "https://opencode.ai/inference/go/openai/v1/chat/completions"
REQUEST_BUDGET_EXHAUSTED = "REQUEST_BUDGET_EXHAUSTED"
MAX_REQUEST = 512 * 1024
DEFAULT_TOTAL = 4 * 1024 * 1024
TERMINALS = frozenset({"stop", "tool_calls", "length", "content_filter", "function_call"})
DEFAULT_OUTPUT = 4096
DEFAULT_STREAM_BYTES = 2 * 1024 * 1024
FIELDS = {"model", "messages", "stream", "stream_options", "max_tokens",
          "tools", "tool_choice", "parallel_tool_calls", "reasoning_effort"}


def offline_response(model, n, body):
    # 探针不读取题目、验证器或参考解；它证明工作目录读写、Bash 与模型回传通路。
    commands = [
        ("system_start_run_stage", {"target": "Check workspace", "acceptanceCriteria": ["Read back the probe"]}),
        ("system_find_tools", {"query": "bash"}),
        ("bash", {"command": (
            'set -eu; '
            'probe=$(mktemp .lg-probe.XXXXXX); trap \'rm -f -- "$probe"\' EXIT; '
            'printf lg-probe-success >"$probe"; cat "$probe"'
        ) if model == OFFLINE else "printf started > .lg-cancel-start; sleep 20; printf late > .lg-cancel-late"}),
    ]
    if n <= len(commands):
        tool, args = commands[n - 1]
        delta = {"tool_calls": [{"type": "function", "index": 0, "id": f"probe-{n}",
                                 "function": {"name": tool, "arguments": json.dumps(args)}}]}
        reason = "tool_calls"
    else:
        require(model == OFFLINE and n == 4 and any(
            m.get("role") == "tool" and "lg-probe-success" in (m.get("content") or "") for m in body["messages"]
        ), "Workspace probe was unsuccessful")
        delta, reason = {"content": "Probe complete."}, "stop"
    event = {"id": f"response-{n}", "model": model, "choices": [
        {"index": 0, "delta": {"role": "assistant", **delta}, "finish_reason": reason},
    ]}
    return ("data: " + json.dumps(event) + "\n\ndata: [DONE]\n\n").encode()


@dataclass(frozen=True)
class Upstream:
    model: str
    key: str = field(repr=False)
    url: str = GO
    provider: str = "opencode-go"
    effort: str | None = None
    efforts: tuple[str, ...] = ()


def authorized_efforts(spec: Experiment, family: str, declared=None) -> tuple[str, ...]:
    selected = spec.reasoning_effort
    if not selected:
        return ()
    if declared is None:
        if family == "opencode-go" and spec.model == "deepseek-v4.1-flash":
            declared = ["high", "max"]
        else:
            return (selected,)
    require(isinstance(declared, list) and selected in declared, "Unsupported reasoning effort")
    return (selected,)


def resolve_upstream(spec: Experiment) -> Upstream:
    if not spec.provider:
        key = os.environ.pop("OPENCODE_GO_API_KEY", None)
        require(key, "Select a settings connection or set OPENCODE_GO_API_KEY")
        return Upstream(spec.model, key, effort=spec.reasoning_effort, efforts=authorized_efforts(spec, "opencode-go"))
    try:
        providers = json.loads((home() / "settings.json").read_text())["providers"]
        matches = [(family, providers[family][spec.provider]) for family in ("opencode-go", "openai-compatible")
                   if spec.provider in providers.get(family, {})]
        require(len(matches) == 1, "Expected one OpenCode Go or OpenAI-compatible connection")
        family, connection = matches[0]
        key = connection["apiKey"]
        require(isinstance(key, str) and key.strip(), "Missing model credential")
        models = [m for m in connection["models"] if m["id"] == spec.model]
        require(len(models) == 1 and models[0].get("tools", True) is True, "Select a configured tool-capable model")
        allowed = authorized_efforts(spec, family, models[0].get("reasoningEfforts"))
        url = GO
        if family == "openai-compatible":
            base = connection["baseUrl"]
            parts = urlsplit(base)
            require(parts.scheme == "https" and parts.hostname and not parts.username and not parts.password
                    and not parts.query and not parts.fragment, "Expected an HTTPS model base URL")
            url = base.rstrip("/") + "/chat/completions"
        return Upstream(spec.model, key.strip(), url, family, spec.reasoning_effort, allowed)
    except (AttributeError, OSError, KeyError, TypeError, ValueError):
        raise LazyGoalEnvironmentError("Invalid model connection in settings.json") from None


class ModelRouteError(LazyGoalEnvironmentError):
    """Only fixed route codes cross from the host to trial diagnostics."""


@dataclass
class _Attempt:
    requestIndex: int
    callId: str | None = None
    repairAttempt: int | None = None
    httpStatus: int | None = None
    requestedEffort: str | None = None
    rejectionRule: str | None = None
    stream: bool | None = None
    firstOutputMs: int | None = None
    firstTextMs: int | None = None
    firstArgumentsMs: int | None = None
    reasoningFieldSeen: bool = False
    reasoningChars: int = 0
    textChars: int = 0
    argumentChars: int = 0
    reasoningTokens: int | None = None
    upstreamFrames: int = 0
    upstreamComplete: bool = False
    modelConfirmed: bool = False
    usageReported: bool = False
    terminals: list[str] = field(default_factory=list)
    omittedTerminals: int = 0
    gate: str = "not_checked"
    pipeFrames: int = 0
    delivery: str = "not_written"
    error: str | None = None

    def __post_init__(self):
        self._started = monotonic_ns()

    def observe_output(self, delta):
        elapsed = (monotonic_ns() - self._started) // 1_000_000
        self.reasoningFieldSeen |= "reasoning_content" in delta
        self.reasoningChars += text_length(delta.get("reasoning_content"))
        self.textChars += text_length(delta.get("content"))
        calls = delta.get("tool_calls")
        if isinstance(calls, list):
            for call in calls:
                function = call.get("function") if isinstance(call, dict) else None
                if isinstance(function, dict):
                    self.argumentChars += text_length(function.get("arguments"))
        if self.firstTextMs is None and self.textChars:
            self.firstTextMs = elapsed
        if self.firstArgumentsMs is None and self.argumentChars:
            self.firstArgumentsMs = elapsed
        if self.firstOutputMs is None and (self.reasoningChars or self.textChars or self.argumentChars):
            self.firstOutputMs = elapsed

    def observe(self, event, model):
        self.upstreamFrames += 1
        self.modelConfirmed |= event.get("model") == model
        usage = event.get("usage")
        self.usageReported |= isinstance(usage, dict) and all(
            type(usage.get(key)) is int and usage[key] >= 0 for key in ("prompt_tokens", "completion_tokens"))
        details = usage.get("completion_tokens_details") if isinstance(usage, dict) else None
        tokens = details.get("reasoning_tokens") if isinstance(details, dict) else None
        if type(tokens) is int and tokens >= 0:
            self.reasoningTokens = tokens
        choices = event.get("choices")
        if isinstance(choices, list):
            for choice in choices:
                if not isinstance(choice, dict):
                    continue
                delta = choice.get("delta", choice.get("message"))
                if isinstance(delta, dict):
                    self.observe_output(delta)
                stop = choice.get("finish_reason")
                if stop is None:
                    continue
                if len(self.terminals) == 24:
                    self.omittedTerminals += 1
                else:
                    self.terminals.append(stop if isinstance(stop, str) and stop in TERMINALS else "unsupported")


def text_length(value):
    return len(value) if isinstance(value, str) else 0


def connection_failure(error):
    cause = error
    for _ in range(8):
        if cause is None:
            break
        if isinstance(cause, SSLCertVerificationError):
            return "UPSTREAM_TLS_VERIFICATION_FAILED"
        if isinstance(cause, gaierror):
            return "UPSTREAM_DNS_FAILED"
        cause = cause.__cause__
    return "UPSTREAM_CONNECTION_FAILED"


class Gateway:
    def __init__(self, model: str, budget: int, upstream: Upstream | None = None, max_output: int = DEFAULT_OUTPUT,
                 *, guard=None):
        if model in (OFFLINE, CANCEL):
            require(upstream is None, "Offline probes cannot use a model credential")
        else:
            require(upstream and upstream.model == model and upstream.key, "Invalid model authorization")
        self.model = model
        self.upstream = upstream
        require(max_output == 0 or 0 < max_output <= MAX_OUTPUT, "Invalid output budget")
        self.max_output = max_output
        # SSE 分片会重复携带标识和字段名，按输出预算为长响应预留相同比例的传输空间。
        # 0 表示不发送单次输出 Token 上限；仍保留 32 MiB 的传输边界。
        self.stream_limit = (DEFAULT_STREAM_BYTES * 16 if max_output == 0
                             else DEFAULT_STREAM_BYTES * max(DEFAULT_OUTPUT, max_output) // DEFAULT_OUTPUT)
        self.session = "ses_" + uuid4().hex
        self.limit = min(budget, MAX_REQUESTS)
        self.total_limit = DEFAULT_TOTAL if self.limit <= 24 else self.limit * MAX_REQUEST
        self.requests = 0
        self.bytes = 0
        self.guard = guard
        self.attempts = []

    def evidence(self):
        return [asdict(row) for row in self.attempts]

    def validate(self, line: bytes) -> dict:
        self.requests += 1
        self.bytes += len(line)
        require(len(line) <= MAX_REQUEST and self.requests <= self.limit and self.bytes <= self.total_limit,
                "Model request budget exhausted")
        body = json.loads(line)
        require(isinstance(body, dict) and not body.keys() - FIELDS
                and body.get("model") == self.model
                and isinstance(body.get("messages"), list) and body["messages"] and all(
                    isinstance(m, dict) and isinstance(m.get("content"), (str, type(None))) for m in body["messages"])
                and body.get("stream_options", {}) in ({}, {"include_usage": True}), "Invalid model request")
        if "reasoning_effort" in body:
            require(self.upstream is not None and self.upstream.effort is not None
                    and body["reasoning_effort"] == self.upstream.effort,
                    "Unauthorized reasoning effort")
        if body.get("stream") is not True:
            # 运行时压缩上下文时只发两条纯文本消息，且不带工具或流式选项。
            messages = body["messages"]
            require(self.upstream is not None and self.guard is None
                    and set(body) <= {"model", "messages", "max_tokens", "reasoning_effort"}
                    and [m.get("role") for m in messages] == ["system", "user"]
                    and all(set(m) == {"role", "content"} and isinstance(m["content"], str) for m in messages),
                    "Invalid summary request")
        if self.max_output == 0:
            require("max_tokens" not in body, "Output token limit is disabled")
        else:
            max_tokens = body.setdefault("max_tokens", self.max_output)
            require(type(max_tokens) is int and 0 < max_tokens <= self.max_output, "Invalid output budget")
        return body

    async def respond(self, line, send, client_id=None):
        row = _Attempt(self.requests + 1)
        if isinstance(client_id, str):
            match = re.fullmatch(r"([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})[.]([0-9]{1,3})", client_id)
            if match:
                row.callId, row.repairAttempt = match[1], int(match[2])
        self.attempts.append(row)
        try:
            try:
                body = self.validate(line)
            except (LazyGoalEnvironmentError, ValueError) as exc:
                row.rejectionRule = {
                    "Unauthorized reasoning effort": "effort",
                    "Invalid summary request": "summary_shape",
                    "Invalid model request": "request_shape",
                    "Invalid output budget": "output_limit",
                    "Output token limit is disabled": "output_disabled",
                    "Model request budget exhausted": "budget",
                }.get(str(exc), "invalid_json")
                code = REQUEST_BUDGET_EXHAUSTED if (
                    self.requests > self.limit or len(line) > MAX_REQUEST or self.bytes > self.total_limit
                ) else "REQUEST_REJECTED"
                raise ModelRouteError(code) from None
            if self.guard is not None:
                row.gate = self.guard.check_request(body)
                if row.gate != "allowed":
                    self.limit = self.requests
                    await send(status=422, end=True)
                    return
            if self.upstream is None:
                payload = offline_response(self.model, self.requests, body)
                row.httpStatus = 200
                row.upstreamComplete = True
                await send(status=200, data=base64.b64encode(payload).decode(), end=True)
                return
            await self._request(body, send, row)
        except ModelRouteError as error:
            self.limit = self.requests
            row.error = str(error)
            raise
        except httpx.TimeoutException:
            self.limit = self.requests
            row.error = "UPSTREAM_TIMEOUT"
            raise ModelRouteError(row.error) from None
        except httpx.RequestError as error:
            self.limit = self.requests
            row.error = connection_failure(error)
            raise ModelRouteError(row.error) from None
        except asyncio.CancelledError:
            self.limit = self.requests
            raise
        except Exception:
            self.limit = self.requests
            row.error = "MODEL_ROUTE_FAILED"
            raise ModelRouteError(row.error) from None

    async def _request(self, body, send, row):
        # 题目只能提供模型输入；上游地址、认证与传输设置由宿主独立控制。
        row.stream = body.get("stream") is True
        if self.upstream.effort:
            row.requestedEffort = body.setdefault("reasoning_effort", self.upstream.effort)
        headers = {"Authorization": f"Bearer {self.upstream.key}", "User-Agent": "LazyGoal"}
        if self.upstream.provider == "opencode-go":
            headers["x-opencode-session"] = self.session
        timeout = httpx.Timeout(60, read=180 if self.max_output == 0 or self.max_output > DEFAULT_OUTPUT else 60)
        async with httpx.AsyncClient(trust_env=False, follow_redirects=False, timeout=timeout) as client:
            async with client.stream("POST", self.upstream.url, json=body, headers=headers) as response:
                row.httpStatus = response.status_code
                if response.status_code != 200:
                    # 短暂故障由 Runtime 按剩余预算重试，每次都经过相同的请求校验。
                    transient = response.status_code in (408, 429) or 500 <= response.status_code < 600
                    if not transient or self.guard is not None:
                        self.limit = self.requests
                    row.error = "UPSTREAM_HTTP_REJECTED"
                    retry_after = response.headers.get("retry-after", "")
                    if transient and retry_after.isascii() and retry_after.isdigit() and len(retry_after) <= 9:
                        await send(status=response.status_code, retryAfter=int(retry_after), end=True)
                    else:
                        await send(status=response.status_code, end=True)
                    return
                if "stream" not in body:
                    if "application/json" not in response.headers.get("content-type", ""):
                        raise ModelRouteError("UPSTREAM_NOT_JSON")
                    data = bytearray()
                    async for part in response.aiter_bytes():
                        if len(data) + len(part) > self.stream_limit:
                            raise ModelRouteError("UPSTREAM_STREAM_TOO_LARGE")
                        data.extend(part)
                    try:
                        event = json.loads(data)
                    except ValueError:
                        raise ModelRouteError("UPSTREAM_EVENT_INVALID") from None
                    if not isinstance(event, dict) or "error" in event:
                        raise ModelRouteError("UPSTREAM_EVENT_INVALID")
                    if event.get("model") != self.model:
                        raise ModelRouteError("UPSTREAM_MODEL_MISMATCH")
                    row.observe(event, self.model)
                    row.upstreamComplete = True
                    await send(status=200, jsonResponse=True, data=base64.b64encode(data).decode(), end=True)
                    return
                if "text/event-stream" not in response.headers.get("content-type", ""):
                    raise ModelRouteError("UPSTREAM_NOT_SSE")
                # 只有读探针需要先完整核验工具请求；正式题仍逐帧转发。
                guarded = self.guard is not None
                packets = []
                if not guarded:
                    await send(status=200)
                size = 0
                async for chunk in response.aiter_lines():
                    size += len(chunk.encode())
                    if size > self.stream_limit:
                        raise ModelRouteError("UPSTREAM_STREAM_TOO_LARGE")
                    if not chunk.startswith("data:"):
                        continue
                    data = chunk[5:].strip()
                    if data == "[DONE]":
                        if not row.modelConfirmed:
                            raise ModelRouteError("UPSTREAM_MODEL_UNCONFIRMED")
                        row.upstreamComplete = True
                        if guarded:
                            row.gate = self.guard.check_response(event for _, event in packets)
                            if row.gate != "allowed":
                                self.limit = self.requests
                                # 确定性探针拒绝，不把工具请求送给 CLI，也不伪装成可重试的断连。
                                await send(status=422, end=True)
                                return
                            await send(status=200)
                            for packet, _ in packets:
                                await send(data=packet)
                        await send(data=base64.b64encode(b"data: [DONE]\n\n").decode(), end=True)
                        return
                    try:
                        event = json.loads(data)
                    except ValueError:
                        raise ModelRouteError("UPSTREAM_EVENT_INVALID") from None
                    if not isinstance(event, dict) or "error" in event:
                        raise ModelRouteError("UPSTREAM_EVENT_INVALID")
                    if event.get("model", self.model) != self.model:
                        raise ModelRouteError("UPSTREAM_MODEL_MISMATCH")
                    row.observe(event, self.model)
                    packet = base64.b64encode((chunk + "\n\n").encode()).decode()
                    if guarded:
                        packets.append((packet, event))
                    else:
                        await send(data=packet)
                raise ModelRouteError("UPSTREAM_STREAM_INCOMPLETE")


async def _read_relay(proc):
    try:
        value = json.loads(await proc.stdout.readline())
    except (ValueError, OSError):
        raise ModelRouteError("RELAY_PROTOCOL_FAILED") from None
    if not isinstance(value, dict):
        raise ModelRouteError("RELAY_PROTOCOL_FAILED")
    return value


@asynccontextmanager
async def relay(command: list[str], gateway: Gateway, timeout_ms: int):
    proc = await asyncio.create_subprocess_exec(
        *command, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL, limit=MAX_REQUEST + 128)

    receipt_pending = asyncio.Event()
    receipt_pending.set()

    async def send(**reply):
        if reply.get("end"):
            receipt_pending.clear()
        row = gateway.attempts[-1]
        try:
            proc.stdin.write(json.dumps(reply).encode() + b"\n")
            await proc.stdin.drain()
            row.pipeFrames += 1
        except (OSError, RuntimeError):
            receipt_pending.set()
            row.delivery = "RELAY_PIPE_WRITE_FAILED"
            raise ModelRouteError(row.delivery) from None

    async def forward():
        try:
            async with asyncio.timeout(timeout_ms / 1000 + 15):
                while True:
                    packet = await _read_relay(proc)
                    request_index = gateway.requests + 1
                    if (set(packet) != {"requestIndex", "body", "clientId"} or type(packet["requestIndex"]) is not int
                            or packet["requestIndex"] != request_index):
                        raise ModelRouteError("RELAY_PROTOCOL_FAILED")
                    body = json.dumps(packet["body"], ensure_ascii=False, separators=(",", ":"))
                    await gateway.respond(body.encode("utf-8", "backslashreplace"), send, packet["clientId"])
                    row = gateway.attempts[-1]
                    try:
                        receipt = await _read_relay(proc)
                        if (set(receipt) != {"requestIndex", "delivery"} or type(receipt["requestIndex"]) is not int
                                or receipt["requestIndex"] != request_index
                                or receipt["delivery"] not in ("written", "client_closed", "RELAY_HTTP_WRITE_FAILED")):
                            raise ModelRouteError("RELAY_RECEIPT_INVALID")
                        row.delivery = receipt["delivery"]
                    except ModelRouteError:
                        row.delivery = "RELAY_RECEIPT_INVALID"
                        raise ModelRouteError(row.delivery) from None
                    finally:
                        receipt_pending.set()
        except asyncio.CancelledError:
            raise
        except TimeoutError:
            proc.stdin.close()
            raise ModelRouteError("RELAY_TIMEOUT") from None
        except ModelRouteError:
            proc.stdin.close()
            raise
        except Exception:
            proc.stdin.close()
            raise ModelRouteError("RELAY_FAILED") from None

    worker = None
    try:
        port = (await asyncio.wait_for(_read_relay(proc), 8)).get("port")
        require(type(port) is int and 0 < port < 65536, "Invalid local relay")
        worker = asyncio.create_task(forward())
        yield port
    finally:
        if worker:
            if not receipt_pending.is_set():
                try:
                    await asyncio.wait_for(receipt_pending.wait(), 1)
                except TimeoutError:
                    gateway.attempts[-1].delivery = "RELAY_RECEIPT_MISSING"
            worker.cancel()
        proc.stdin.close()
        try:
            await asyncio.wait_for(proc.wait(), 5)
        except TimeoutError:
            proc.kill()
            await proc.wait()
            raise ModelRouteError("RELAY_SHUTDOWN_TIMEOUT") from None
        if worker:
            with suppress(asyncio.CancelledError):
                await worker
        require(proc.returncode == 0, "Model relay exited unexpectedly")

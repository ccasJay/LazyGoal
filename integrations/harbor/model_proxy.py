"""宿主侧流式模型通道。模拟模式不联网；正式模式只有一次试验的有界授权。"""

import asyncio
import base64
import json
import os
from contextlib import asynccontextmanager, suppress
from dataclasses import dataclass, field
from urllib.parse import urlsplit
from uuid import uuid4

import httpx

from experiment import Experiment, home
from isolated import LazyGoalEnvironmentError, require

LIVE = "live"
OFFLINE = "offline"
CANCEL = "offline-cancel"
GO = "https://opencode.ai/inference/go/openai/v1/chat/completions"
MAX_OUTPUT = 4096
MAX_REQUEST = 512 * 1024
MAX_TOTAL = 4 * 1024 * 1024
FIELDS = {"model", "messages", "stream", "stream_options", "max_tokens",
          "tools", "tool_choice", "parallel_tool_calls"}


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


def resolve_upstream(spec: Experiment) -> Upstream:
    if not spec.provider:
        key = os.environ.pop("OPENCODE_GO_API_KEY", None)
        require(key, "Select a settings connection or set OPENCODE_GO_API_KEY")
        return Upstream(spec.model, key, effort=spec.reasoning_effort)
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
        efforts = models[0].get("reasoningEfforts")
        require(not spec.reasoning_effort or efforts is None or spec.reasoning_effort in efforts,
                "Unsupported reasoning effort")
        url = GO
        if family == "openai-compatible":
            base = connection["baseUrl"]
            parts = urlsplit(base)
            require(parts.scheme == "https" and parts.hostname and not parts.username and not parts.password
                    and not parts.query and not parts.fragment, "Expected an HTTPS model base URL")
            url = base.rstrip("/") + "/chat/completions"
        return Upstream(spec.model, key.strip(), url, family, spec.reasoning_effort)
    except (AttributeError, OSError, KeyError, TypeError, ValueError):
        raise LazyGoalEnvironmentError("Invalid model connection in settings.json") from None


class Gateway:
    def __init__(self, model: str, budget: int, upstream: Upstream | None = None, max_output: int = MAX_OUTPUT):
        if model in (OFFLINE, CANCEL):
            require(upstream is None, "Offline probes cannot use a model credential")
        else:
            require(upstream and upstream.model == model and upstream.key, "Invalid model authorization")
        self.model = model
        self.upstream = upstream
        self.max_output = max_output
        self.session = "ses_" + uuid4().hex
        self.limit = min(budget, 24)
        self.requests = 0
        self.bytes = 0

    def validate(self, line: bytes) -> dict:
        self.requests += 1
        self.bytes += len(line)
        require(len(line) <= MAX_REQUEST and self.requests <= self.limit and self.bytes <= MAX_TOTAL,
                "Model request budget exhausted")
        body = json.loads(line)
        require(isinstance(body, dict) and not body.keys() - FIELDS
                and body.get("model") == self.model and body.get("stream") is True
                and isinstance(body.get("messages"), list) and body["messages"] and all(
                    isinstance(m, dict) and isinstance(m.get("content"), (str, type(None))) for m in body["messages"])
                and body.get("stream_options", {}) in ({}, {"include_usage": True}), "Invalid model request")
        max_tokens = body.setdefault("max_tokens", self.max_output)
        require(type(max_tokens) is int and 0 < max_tokens <= self.max_output, "Invalid output budget")
        return body

    async def respond(self, line, send):
        body = self.validate(line)
        if self.upstream is None:
            payload = offline_response(self.model, self.requests, body)
            await send(status=200, data=base64.b64encode(payload).decode(), end=True)
            return
        # 请求体只提供模型输入，不提供上游地址、授权和传输选项。
        if self.upstream.effort:
            body["reasoning_effort"] = self.upstream.effort
        headers = {"Authorization": f"Bearer {self.upstream.key}", "User-Agent": "LazyGoal"}
        if self.upstream.provider == "opencode-go":
            headers["x-opencode-session"] = self.session
        try:
            async with httpx.AsyncClient(trust_env=False, follow_redirects=False, timeout=60) as client:
                async with client.stream("POST", self.upstream.url, json=body, headers=headers) as response:
                    if response.status_code != 200:
                        self.limit = self.requests
                        await send(status=response.status_code, end=True)
                        return
                    require("text/event-stream" in response.headers.get("content-type", ""), "Expected SSE")
                    await send(status=200)
                    size = 0
                    model_confirmed = False
                    async for chunk in response.aiter_lines():
                        size += len(chunk)
                        require(size <= 2 * 1024 * 1024, "Model response too large")
                        if not chunk.startswith("data:"):
                            continue
                        data = chunk[5:].strip()
                        if data == "[DONE]":
                            require(model_confirmed, "Missing upstream model identity")
                            await send(data=base64.b64encode(b"data: [DONE]\n\n").decode(), end=True)
                            return
                        event = json.loads(data)
                        require(event.get("model", self.model) == self.model and "error" not in event, "Unexpected upstream response")
                        model_confirmed |= event.get("model") == self.model
                        await send(data=base64.b64encode((chunk + "\n\n").encode()).decode())
                    raise LazyGoalEnvironmentError("Incomplete model stream")
        except BaseException:
            self.limit = self.requests
            raise


@asynccontextmanager
async def relay(command: list[str], gateway: Gateway, timeout_ms: int):
    proc = await asyncio.create_subprocess_exec(
        *command, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL, limit=MAX_REQUEST)

    async def send(**reply):
        proc.stdin.write(json.dumps(reply).encode() + b"\n")
        await proc.stdin.drain()

    async def forward():
        try:
            async with asyncio.timeout(timeout_ms / 1000 + 15):
                while line := await proc.stdout.readline():
                    await gateway.respond(line, send)
        except asyncio.CancelledError:
            raise
        except Exception:
            proc.stdin.close()
            raise LazyGoalEnvironmentError("Restricted model connection failed") from None

    worker = None
    try:
        port = json.loads(await asyncio.wait_for(proc.stdout.readline(), 8))["port"]
        require(type(port) is int and 0 < port < 65536, "Invalid local relay")
        worker = asyncio.create_task(forward())
        yield port
    finally:
        if worker:
            worker.cancel()
        proc.stdin.close()
        try:
            await asyncio.wait_for(proc.wait(), 5)
        except TimeoutError:
            proc.kill()
            await proc.wait()
            raise LazyGoalEnvironmentError("Model relay did not close") from None
        if worker:
            with suppress(asyncio.CancelledError):
                await worker
        require(proc.returncode == 0, "Model relay exited unexpectedly")

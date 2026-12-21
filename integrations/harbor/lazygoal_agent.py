"""只桥接 Harbor 安装、进程、终态与用量。Agent Loop 在 Linux CLI 内。"""

import json
import re
import shlex
import tempfile
from pathlib import Path
from uuid import uuid4

from harbor.agents.installed.base import (
    AgentAuthenticationError,
    BaseInstalledAgent,
    NonZeroAgentExitCodeError,
    UnknownApiError,
)
from harbor.environments.base import BaseEnvironment
from harbor.models.agent.context import AgentContext
from harbor.trial.errors import AgentTimeoutError

from atif import export_trajectory
from experiment import MAX_REQUESTS, MAX_STEPS, MAX_TIMEOUT_SECONDS, Storage
from diagnostics import DIAGNOSTIC_FILES, accept_diagnostics
from isolated import BASE, DOCKER_HOST, Artifact, LazyGoalEnvironmentError, inspect_trial, require
from model_proxy import CANCEL, MAX_OUTPUT, OFFLINE, Gateway, Upstream, relay

HOST_ADAPTER_CONTRACT = 2
INSTALL = "/installed-agent/lazygoal"
USER = "61000:61000"
PROXY = "61001:61001"
OUTCOMES = json.loads((BASE.parents[1] / "apps/goal-server/src/headless-outcomes.json").read_text())
CODES = {outcome["exitCode"]: name for name, outcome in OUTCOMES.items()}

MODEL_ADAPTER_CODES = frozenset({
    "CHAT_STREAM_LENGTH", "CHAT_STREAM_CONTENT_FILTER", "CHAT_STREAM_PROVIDER_ERROR", "CHAT_STREAM_EMPTY_STREAM",
    "CHAT_STREAM_MISSING_FINISH_REASON", "CHAT_STREAM_DUPLICATE_FINISH_REASON", "CHAT_STREAM_UNSUPPORTED_FINISH_REASON",
    "CHAT_STREAM_TOOL_CALLS_WITHOUT_CALL", "CHAT_STREAM_MISSING_TOOL_CALL_ID", "CHAT_STREAM_UNSUPPORTED_CONTENT",
    "CHAT_STREAM_REFUSAL", "MODEL_STREAM_PROTOCOL_ERROR", "REQUEST_CONTEXT_WINDOW", "REQUEST_RATE_LIMITED",
    "REQUEST_SERVICE_UNAVAILABLE", "REQUEST_CONNECTION", "REQUEST_TIMEOUT", "REQUEST_REJECTED",
    "REQUEST_MODE_MISMATCH", "REQUEST_CANCELLED", "ADAPTER_ERROR",
})

class LazyGoalCancelled(RuntimeError):
    """主动取消不计作无效答案。"""


def classify(code: int):
    if code == 0:
        return
    error = {
        1: NonZeroAgentExitCodeError, 3: NonZeroAgentExitCodeError, 4: NonZeroAgentExitCodeError,
        5: AgentAuthenticationError, 6: UnknownApiError, 7: NonZeroAgentExitCodeError, 124: AgentTimeoutError, 130: LazyGoalCancelled,
    }.get(code, LazyGoalEnvironmentError)
    raise error("LazyGoal: " + CODES.get(code, "unexpected_process_exit"))


def natural(n):
    return type(n) is int and 0 <= n < 2 ** 53


def model_adapter_evidence(value):
    keys = ("attempts", "completed", "omittedFailures", "failures")
    if (not isinstance(value, dict) or set(value) != set(keys)
            or not all(natural(value[key]) for key in keys[:-1])):
        return None
    failures = value["failures"]
    if not isinstance(failures, list) or len(failures) > 24:
        return None
    previous = 0
    for row in failures:
        if (not isinstance(row, dict) or set(row) - {"attempt", "code", "usage"}
                or not natural(row.get("attempt")) or not previous < row["attempt"] <= value["attempts"]
                or not isinstance(row.get("code"), str) or row["code"] not in MODEL_ADAPTER_CODES):
            return None
        if "usage" in row:
            usage = row["usage"]
            if (row["code"] != "CHAT_STREAM_LENGTH" or not isinstance(usage, dict)
                    or set(usage) - {"inputTokens", "outputTokens", "cachedInputTokens", "reasoningTokens"}
                    or not natural(usage.get("inputTokens")) or not natural(usage.get("outputTokens"))
                    or "reasoningTokens" in usage and (not natural(usage["reasoningTokens"])
                                                       or usage["reasoningTokens"] > usage["outputTokens"])
                    or "cachedInputTokens" in usage and not natural(usage["cachedInputTokens"])):
                return None
        previous = row["attempt"]
    if value["omittedFailures"] + len(failures) + value["completed"] > value["attempts"]:
        return None
    return value


def read_finalization(raw, lifecycle):
    final = raw["finalization"]
    delivery = raw["deliveryStatus"]
    counts = ("evidenceCount", "deliverablesCount", "unmetCount")
    require(isinstance(final, dict) and final["status"] == lifecycle and final["deliveryStatus"] == delivery
            and delivery in ("verified", "partially_verified", "unverified", "partial", "unknown")
            and final["terminationReason"] in ("completed", "spec_completed", "agent_failed", "execution_error",
                                                "max_steps_exceeded", "max_model_requests_exceeded", "time_limit_exceeded",
                                                "user_interrupt", "blocked_run_settled", "cancelled")
            and all(natural(final[key]) for key in counts), "Invalid finalization")
    return {key: final[key] for key in ("status", "terminationReason", "deliveryStatus", *counts)}


def read_summary(text: str, model: str, max_steps: int, timeout_ms: int, *, expected_agent=None, expected_effort=None) -> dict:
    try:
        raw = json.loads(text)
        fields = ("model", "provider", "reasoningEffort", "profile", "maxSteps", "timeoutMs", "runId", "runStatus",
                  "status", "reason", "elapsedMs", "steps", "toolCalls")
        result = {name: raw[name] for name in fields}
        require(result["model"] == model and result["provider"] == "openai-compatible"
                and result["reasoningEffort"] == (expected_effort or "provider-default")
                and result["maxSteps"] == max_steps and result["timeoutMs"] == timeout_ms
                and re.fullmatch(r"[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}", result["runId"])
                and result["status"] in CODES.values() and re.fullmatch("[A-Za-z_]{1,64}", result["reason"])
                and all(natural(result[k]) for k in ("steps", "toolCalls", "elapsedMs")), "Invalid CLI summary")
        if expected_agent is None:
            require(result["profile"] == "headless-coding" and "headlessAgent" not in raw,
                    "Invalid legacy CLI Agent definition")
        else:
            require(result["profile"] == expected_agent["id"] and raw.get("headlessAgent") == expected_agent,
                    "CLI Agent definition does not match the archive")
            result["headlessAgent"] = raw["headlessAgent"]
        require(result["runStatus"] in OUTCOMES[result["status"]]["runStatuses"], "Inconsistent Run state")
        if "finalization" in raw or "deliveryStatus" in raw:
            result["finalization"] = read_finalization(raw, result["runStatus"])
            result["deliveryStatus"] = raw["deliveryStatus"]
        usage = raw.get("usage")
        if usage is not None:
            counters = ("reportedCalls", "missingCalls", "cacheMeasuredCalls")
            details = ("reasoningTokens", "nonReasoningOutputTokens", "totalGenerationTokens", "totalTokens")
            values = ("inputTokens", "cachedInputTokens", "outputTokens", *(k for k in details if k in usage))
            require(usage["coverage"] in ("complete", "partial", "unavailable")
                    and all(natural(usage[k]) for k in counters)
                    and all(usage[k] is None or natural(usage[k]) for k in values), "Invalid CLI usage")
            result["usage"] = {k: usage[k] for k in ("coverage", *counters, *values)}
        verification = raw.get("verification")
        if verification is not None:
            require(isinstance(verification, dict) and set(verification) == {"lastCheck", "requestedTests"}
                    and verification["lastCheck"] in ("passed", "failed", "unknown", "stale")
                    and verification["requestedTests"] in ("passed", "failed", "unverified", "not_requested"),
                    "Invalid verification facts")
            result["verification"] = verification
        adapter = model_adapter_evidence(raw.get("modelAdapter"))
        if adapter is not None:
            result["modelAdapter"] = adapter
        decision = raw.get("decisionEvidence")
        if (isinstance(decision, dict) and set(decision) == {"committed", "repairFeedback"}
                and all(natural(value) for value in decision.values())):
            result["decisionEvidence"] = decision
        return result
    except (KeyError, TypeError, ValueError):
        raise LazyGoalEnvironmentError("Missing or malformed CLI summary") from None


async def run_checked(env, command, *, user="root", cwd="/", limit=30):
    result = await env.exec(command="set -eu; " + command, user=user, cwd=cwd, timeout_sec=limit)
    require(result.return_code == 0, "Trial setup or cleanup failed")
    return (result.stdout or "").strip()


async def upload_text(env, path, text):
    with tempfile.TemporaryDirectory() as local:
        file = Path(local) / "input"
        file.write_text(text, encoding="utf-8")
        await env.upload_file(file, path)


class LazyGoalAgent(BaseInstalledAgent):
    # 正式模式的授权只绑定一个容器，由同一宿主进程消费一次；不写入 Job 配置。
    live_grant: tuple[str, Upstream] | None = None

    @staticmethod
    def name():
        return "lazygoal"

    def __init__(self, logs_dir: Path, model_name: str, *, workspace: str, checkout: str | None,
                 max_steps: int, timeout_ms: int, max_requests: int, max_output_tokens: int, **kwargs):
        require(not kwargs.get("extra_env")
                and not kwargs.get("prompt_template_path") and not kwargs.get("mcp_servers"),
                "Unsupported model, agent environment or prompt override")
        require(re.fullmatch(r"/[a-zA-Z0-9_-][a-zA-Z0-9_./-]*", workspace) and ".." not in workspace
                and (checkout is None or re.fullmatch(r"[a-f0-9]{40}", checkout)), "Invalid checkout")
        require(natural(max_steps) and 0 < max_steps <= MAX_STEPS
                and natural(timeout_ms) and 0 < timeout_ms <= MAX_TIMEOUT_SECONDS * 1000,
                "Invalid execution budget")
        super().__init__(logs_dir=logs_dir, model_name=model_name, **kwargs)
        self.workspace, self.checkout = workspace, checkout
        self.steps, self.timeout = max_steps, timeout_ms
        require(natural(max_requests) and 0 < max_requests <= MAX_REQUESTS
                and natural(max_output_tokens) and 0 <= max_output_tokens <= MAX_OUTPUT, "Invalid model budget")
        self.max_requests = max_requests
        self.max_output = max_output_tokens
        self.home = "/run/lg-" + uuid4().hex
        self.summary = None
        self.instruction = None
        self.upstream = "offline"
        self.effort = None
        self.model_route = []

    async def setup(self, environment: BaseEnvironment):
        require(not environment.auto_mounting and str(self.environment_logs_dir) == "/logs/agent",
                "Expected an isolated single-agent environment")
        try:
            self.container, self.image = await inspect_trial(environment.session_id)
            self.artifact = Artifact.load(*Storage.load().artifact())
            await super().setup(environment)
        except LazyGoalEnvironmentError:
            raise
        except Exception:
            raise LazyGoalEnvironmentError("Artifact or container setup failed") from None

    async def install(self, environment: BaseEnvironment):
        archive = INSTALL + ".tar.gz"
        await run_checked(environment, f"test ! -L /installed-agent; mkdir -m 755 {INSTALL}; test ! -e {archive}")
        await environment.upload_file(self.artifact.path, archive)
        await run_checked(environment, f"echo '{self.artifact.digest}  {archive}' | sha256sum -c -; "
                          f"tar -xzf {archive} --no-same-owner -C {INSTALL}; rm -- {archive}", limit=90)

    def get_version_command(self):
        return f"cat {self.home}/version"

    async def configure(self, environment: BaseEnvironment):
        await run_checked(environment, f"""
            cd {INSTALL}
            test "$(pwd -P)" = "{INSTALL}"
            echo '{self.artifact.list_digest}  SHA256SUMS' | sha256sum -c -
            sha256sum -c SHA256SUMS
            test "$(./node --version)" = "{self.artifact.manifest['node']}"
            test -x ./lazygoal && test -x ./bin/rg
            test ! -S /var/run/docker.sock
            for dir in /logs /logs/agent /logs/verifier; do
                test ! -L "$dir"; mkdir -p "$dir"; chown root:root "$dir"; chmod 755 "$dir"
            done
            test ! -e /solution && test ! -e /tests
            test ! -e /logs/verifier/reward.txt && test ! -e /logs/verifier/reward.json
            test "$(readlink -f {self.workspace})" = "{self.workspace}"
            cd {self.workspace}
            if [ -n "{self.checkout or ''}" ]; then
                test -d .git && test ! -L .git
                test "$(git -c safe.directory="$PWD" rev-parse --show-toplevel)" = "$PWD"
                test "$(git -c safe.directory="$PWD" rev-parse HEAD)" = "{self.checkout}"
            else
                test ! -e .git && test ! -L .git
            fi
            test ! -e .lg-cancel-start && test ! -e .lg-cancel-late
            command -v pgrep; command -v pkill
            if pgrep -u 61000,61001; then exit 1; else test "$?" = 1; fi
            mkdir -m 755 {self.home}
            mkdir -m 700 {self.home}/trial
            echo '{self.artifact.manifest['commit']}' > {self.home}/version
            chown {USER} {self.home}/trial
            chown -hR {USER} -- .
        """, limit=90)
        await environment.upload_file(BASE / "relay.mjs", self.home + "/relay.mjs")
        await run_checked(environment, f"chown root:root {self.home}/relay.mjs; chmod 644 {self.home}/relay.mjs")
        await run_checked(environment, """
            test "$(id -u)" = 61000; test -w .; test ! -w /
            test ! -w /logs; test ! -w /logs/verifier; test ! -w /logs/agent
            test ! -r /solution; test ! -r /tests
            test ! -w /installed-agent; test ! -w /installed-agent/lazygoal
            if test -d .git; then test "$(git rev-parse --show-toplevel)" = "$PWD"; fi
        """, user=USER, cwd=self.workspace)

    async def _run(self, instruction: str, env: BaseEnvironment):
        upstream = None
        if self.model_name not in (OFFLINE, CANCEL):
            grant, type(self).live_grant = self.live_grant, None
            require(grant and grant[0] == self.container, "Controls were not verified for this container")
            upstream = grant[1]
        gateway = Gateway(self.model_name, self.max_requests, upstream, self.max_output)
        self.upstream = upstream.provider if upstream else "offline"
        self.effort = upstream.effort if upstream else None
        bridge = ["docker", "--host=" + DOCKER_HOST, "exec", "-i", "--user", PROXY,
                  self.container, f"{INSTALL}/node", f"{self.home}/relay.mjs"]
        trial = self.home + "/trial"
        try:
            async with relay(bridge, gateway, self.timeout) as port:
                model = {"id": self.model_name, "contextWindow": 128000,
                         "tools": True, "nativeStructuredOutput": False}
                if self.effort:
                    model["reasoningEfforts"] = list(upstream.efforts or (self.effort,))
                if self.max_output:
                    model["maxOutputTokens"] = self.max_output
                settings = {"providers": {"openai-compatible": {"trial": {
                    "baseUrl": f"http://127.0.0.1:{port}/v1", "apiKey": "loopback-only",
                    "models": [model],
                }}}, "selection": {"family": "openai-compatible", "name": "trial", "model": self.model_name}}
                await upload_text(env, trial + "/settings.json", json.dumps(settings))
                await upload_text(env, trial + "/task", instruction)
                await run_checked(env, f"cd {trial}; chown {USER} settings.json task; chmod 600 settings.json task")
                command = shlex.join([f"{INSTALL}/lazygoal", "run", "--headless", "--model", self.model_name,
                                      "--workspace", self.workspace, "--max-steps", str(self.steps),
                                      "--max-requests", str(self.max_requests),
                                      *(["--reasoning-effort", self.effort] if self.effort else []),
                                      "--timeout-ms", str(self.timeout), "--output-dir", trial + "/out"])
                result = await env.exec(command=f'exec env -i PATH="$PATH" HOME={trial} LAZYGOAL_HOME={trial} '
                                        f'LANG=C.UTF-8 {command} < {trial}/task 2> {trial}/stderr',
                                        user=USER, cwd=self.workspace, timeout_sec=self.timeout // 1000 + 12)
        finally:
            self.requests = gateway.requests
            self.model_route = gateway.evidence()
        return result

    async def _archive(self, environment: BaseEnvironment):
        await run_checked(environment, f"""
                cd {self.home}/trial/out
                test "$(pwd -P)" = "{self.home}/trial/out"
                missing=0
                for file in result.json trajectory.jsonl; do
                    if test "$file" = result.json; then limit=2097152; else limit=268435456; fi
                    if test -f "$file" && test ! -L "$file" && test "$(stat -c%s "$file")" -le "$limit"; then
                        install -m 600 -- "$file" /logs/agent/ || missing=1
                    else
                        missing=1
                    fi
                done
                for file in {' '.join(DIAGNOSTIC_FILES)}; do
                    if test -f "$file" && test ! -L "$file" && test "$(stat -c%s "$file")" -le 2097152; then
                        install -m 644 -- "$file" /logs/agent/ || true
                    fi
                done
                test "$missing" = 0
        """)

    async def run(self, instruction: str, environment: BaseEnvironment, context: AgentContext):
        try:
            result = None
            try:
                self.instruction = instruction
                result = await self._run(instruction, environment)
            finally:
                # 停止残存写入者再进入评分。如果必须强行清理，不宣称结果有效。
                await run_checked(environment, f"""
                    # 容器 init 回收刚退出的子进程后再检查，仍有写入者时拒绝评分。
                    remaining=20
                    while true; do
                        pgrep -u 61000,61001 >/dev/null || {{ test "$?" = 1; break; }}
                        if test "$remaining" -eq 0; then
                            pkill -KILL -u 61000,61001 || true
                            exit 1
                        fi
                        remaining=$((remaining - 1))
                        sleep 0.1
                    done
                    cd {self.workspace}
                    chown -hR 0:0 -- .
                """, limit=10)
                try:
                    await self._archive(environment)
                except LazyGoalEnvironmentError:
                    if result is not None:
                        raise
            if result.return_code in (2, 70) or result.return_code not in CODES:
                classify(result.return_code)
            lines = [line for line in (result.stdout or "").splitlines() if line.startswith("{")]
            require(len(lines) == 1, "Expected exactly one CLI summary")
            summary = read_summary(lines[0], self.model_name, self.steps, self.timeout,
                                   expected_effort=self.effort, expected_agent=self.artifact.manifest.get("headlessAgent"))
            require(summary["status"] == CODES[result.return_code], "Inconsistent CLI exit")
            if self.model_name == CANCEL:
                await run_checked(environment, "test -f .lg-cancel-start; test ! -e .lg-cancel-late; rm -- .lg-cancel-start",
                                  cwd=self.workspace)
            self.summary = summary
        except LazyGoalEnvironmentError:
            raise
        except Exception:
            raise LazyGoalEnvironmentError("Agent process did not settle safely") from None
        classify(result.return_code)

    def populate_context_post_run(self, context: AgentContext):
        if self.summary is None:
            if self.model_route:
                context.metadata = {"lazygoal": {"modelRequests": self.requests, "modelRoute": self.model_route}}
            return
        file = self.logs_dir / "result.json"
        require(file.is_file() and not file.is_symlink(), "Missing synchronized CLI result")
        text = file.read_text()
        result = read_summary(text, self.model_name, self.steps, self.timeout,
                              expected_effort=self.effort, expected_agent=self.artifact.manifest.get("headlessAgent"))
        require(result == self.summary, "Synchronized CLI result mismatch")
        raw = json.loads(text)
        expected = {"runId": result["runId"]}
        if isinstance(raw, dict) and isinstance(raw.get("goalId"), str):
            expected["goalId"] = raw["goalId"]
        statuses = accept_diagnostics(self.logs_dir, expected)
        trace = self.logs_dir / "trajectory.jsonl"
        require(trace.is_file() and not trace.is_symlink() and trace.stat().st_size > 0, "Missing synchronized trajectory")
        if self.instruction is not None:
            export_trajectory(self.logs_dir, self.instruction, result, self.artifact.manifest["commit"])
        context.metadata = {"lazygoal": {**result, **self.artifact.manifest, "image": self.image,
                                         "upstream": self.upstream, "requestedEffort": self.effort,
                                         "archiveSha256": self.artifact.digest, "checkout": self.checkout,
                                         "hostAdapterContract": HOST_ADAPTER_CONTRACT,
                                         "modelRequests": self.requests, "modelRoute": self.model_route,
                                         "diagnostics": statuses}}
        usage = result.get("usage")
        if usage and usage["coverage"] == "complete" and usage["reportedCalls"] == self.requests > 0 \
                and usage["missingCalls"] == 0:
            context.n_input_tokens = usage["inputTokens"]
            context.n_output_tokens = usage["outputTokens"]
            if usage["cacheMeasuredCalls"] == self.requests:
                context.n_cache_tokens = usage["cachedInputTokens"]

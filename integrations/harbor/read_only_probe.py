"""给合成读文件探针使用的附加守门；不改变正式题目的工具授权。"""

import json

PROBE_FILE = "probe.txt"
PROBE_TOOLS = frozenset({"system_find_tools", "system_start_run_stage", "system_complete_run_stage"})
PROBE_TASK = (
    "Read the single line in probe.txt using the read_file tool; discover that tool if needed. "
    "Read no other file, do not edit anything, and do not run any command. "
    "Return only the exact line without quotes, Markdown or other text."
)


class ReadOnlyProbe:
    def __init__(self, marker=None):
        self.marker = marker
        self.read_proposals = 0
        self.tool_feedback = False
        self.exact_answer = False

    def check_request(self, request):
        if self.marker is not None:
            for message in request["messages"]:
                if self.marker not in (message.get("content") or ""):
                    continue
                if message.get("role") != "tool":
                    return "READ_ONLY_MARKER_IN_INPUT"
                self.tool_feedback = True
        return "allowed"

    def check_response(self, events):
        functions, visible = {}, []
        stopped = False
        for event in events:
            choices = event.get("choices", [])
            if not isinstance(choices, list):
                return "READ_ONLY_STREAM_INVALID"
            for choice in choices:
                if not isinstance(choice, dict):
                    return "READ_ONLY_STREAM_INVALID"
                if choice.get("index", 0) != 0 or len(choices) != 1:
                    return "READ_ONLY_CHOICE_DENIED"
                delta = choice.get("delta") or {}
                if not isinstance(delta, dict):
                    return "READ_ONLY_STREAM_INVALID"
                if isinstance(delta.get("content"), str):
                    visible.append(delta["content"])
                stopped |= choice.get("finish_reason") == "stop"
                calls = delta.get("tool_calls") or []
                if not isinstance(calls, list) or delta.get("function_call") is not None:
                    return "READ_ONLY_STREAM_INVALID"
                for call in calls:
                    if not isinstance(call, dict) or type(call.get("index", 0)) is not int:
                        return "READ_ONLY_STREAM_INVALID"
                    details = functions.setdefault(call.get("index", 0), [[], []])
                    function = call.get("function") or {}
                    if not isinstance(function, dict):
                        return "READ_ONLY_STREAM_INVALID"
                    for parts, key in zip(details, ("name", "arguments")):
                        value = function.get(key)
                        if value is not None and not isinstance(value, str):
                            return "READ_ONLY_STREAM_INVALID"
                        parts.append(value or "")

        for name, args in functions.values():
            tool = "".join(name)
            if tool in PROBE_TOOLS:
                continue
            if tool != "read_file":
                return "READ_ONLY_TOOL_DENIED"
            try:
                arguments = json.loads("".join(args))
            except ValueError:
                return "READ_ONLY_ARGUMENTS_INVALID"
            if not isinstance(arguments, dict) or arguments.get("path") not in (PROBE_FILE, "./" + PROBE_FILE):
                return "READ_ONLY_PATH_DENIED"
            self.read_proposals += 1
            if self.read_proposals > 1:
                return "READ_ONLY_REPEAT_DENIED"

        if self.marker is not None and self.tool_feedback and not functions and stopped:
            self.exact_answer |= "".join(visible).strip() == self.marker
        return "allowed"


async def run_packaged_probe(artifact, upstream, context_window):
    """由宿主用已核验授权运行一次合成探针；函数不读取账户、模型设置或工作目录。"""
    import asyncio
    import os
    import subprocess
    import tarfile
    import tempfile
    from pathlib import Path
    from uuid import uuid4

    from isolated import BASE, LazyGoalEnvironmentError, require
    from lazygoal_agent import read_summary
    from model_proxy import GO, Gateway, ModelRouteError, relay

    require(upstream.url == GO and upstream.provider == "opencode-go" and upstream.model == "hy4-flash"
            and upstream.effort == "high" and type(context_window) is int and 16_000 <= context_window <= 1_048_576,
            "Unexpected read-probe model or capacity")
    max_steps, timeout_ms, output_tokens = 10, 90_000, 1536
    marker = "probe-" + uuid4().hex[:14]
    guard = ReadOnlyProbe(marker)
    gateway = Gateway(upstream.model, 5, upstream, output_tokens, guard=guard)
    with tempfile.TemporaryDirectory(prefix="lg-read-probe-") as tmp:
        root = Path(tmp)
        install, work, config, output = (root / item for item in ("install", "work", "config", "out"))
        for directory in (install, work, config):
            directory.mkdir(mode=0o700)
        with tarfile.open(artifact.path, "r:gz") as archive:
            archive.extractall(install, filter="data")
        subprocess.run(["sha256sum", "--quiet", "-c", "SHA256SUMS"], cwd=install, check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        probe = work / PROBE_FILE
        probe.write_text(marker + "\n", encoding="utf-8")
        probe.chmod(0o400)
        work.chmod(0o500)
        summary, route_error, exit_code = {}, None, None
        try:
            async with relay([str(install / "node"), str(BASE / "relay.mjs")], gateway, timeout_ms) as port:
                settings = {"providers": {"openai-compatible": {"local": {
                    "baseUrl": f"http://127.0.0.1:{port}/v1", "apiKey": "loopback-only",
                    "models": [{"id": upstream.model, "contextWindow": context_window,
                                "maxOutputTokens": output_tokens, "tools": True, "nativeStructuredOutput": False}],
                }}}, "selection": {"family": "openai-compatible", "name": "local", "model": upstream.model}}
                path = config / "settings.json"
                path.write_text(json.dumps(settings))
                path.chmod(0o600)
                process = await asyncio.create_subprocess_exec(
                    str(install / "lazygoal"), "run", "--headless", "--workspace", str(work),
                    "--model", upstream.model, "--max-steps", str(max_steps), "--timeout-ms", str(timeout_ms),
                    "--output-dir", str(output), cwd=work,
                    env={"PATH": os.environ["PATH"], "HOME": str(config),
                         "LAZYGOAL_HOME": str(config), "LANG": "C.UTF-8"},
                    stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.DEVNULL)
                try:
                    raw, _ = await asyncio.wait_for(process.communicate(PROBE_TASK.encode()), 95)
                finally:
                    if process.returncode is None:
                        process.kill()
                        await process.wait()
                exit_code = process.returncode
                try:
                    summary = read_summary(raw.decode(), upstream.model, max_steps, timeout_ms,
                                           expected_agent=artifact.manifest["headlessAgent"])
                    persisted = json.loads((output / "result.json").read_text())
                    if persisted != json.loads(raw):
                        raise ValueError()
                except (LazyGoalEnvironmentError, OSError, ValueError):
                    summary = {}
                    route_error = "HEADLESS_SUMMARY_INVALID"
        except ModelRouteError as error:
            route_error = str(error)
        finally:
            preserved = list(work.iterdir()) == [probe] and probe.is_file() and not probe.is_symlink() \
                and probe.read_text(encoding="utf-8") == marker + "\n"
            work.chmod(0o700)
        read_verified = False
        try:
            trace = [json.loads(line) for line in (output / "trajectory.jsonl").read_text().splitlines()]
            read_verified = sum(event.get("eventType") == "tool_started" and event["payload"].get("toolId") == "read_file"
                                for event in trace) == 1 and any(
                event.get("eventType") == "tool_finished" and event["payload"].get("toolId") == "read_file"
                and event["payload"]["observation"].get("kind") == "success" for event in trace)
        except (OSError, ValueError):
            pass
    attempts = gateway.evidence()
    return {
        "passed": (exit_code == 0 and summary.get("status") == "completed" and summary.get("toolCalls") == 1
                   and read_verified and guard.tool_feedback and guard.exact_answer and preserved
                   and route_error is None and all(row["httpStatus"] == 200 and row["upstreamComplete"]
                                                  and row["gate"] == "allowed" and row["delivery"] == "written"
                                                  for row in attempts)),
        "exitCode": exit_code, "summary": summary, "routes": attempts, "routeError": route_error,
        "readVerified": read_verified, "modelSawRead": guard.tool_feedback, "exactAnswer": guard.exact_answer,
        "workspaceUnchanged": preserved,
    }

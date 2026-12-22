"""离线端到端：实际 Linux 归档、适配器、模型回环、CLI、Git、Bash。"""

import asyncio
import json
import os
import re
import shutil
import subprocess
import tarfile
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import httpx

os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

from harbor.agents.factory import AgentFactory
from harbor.environments.base import ExecResult
from harbor.models.agent.context import AgentContext
from harbor.trial.errors import AgentTimeoutError

from isolated import BASE, DOCKER_HOST, PACKAGE, Artifact
from lazygoal_agent import HOST_ADAPTER_CONTRACT, INSTALL, USER
from model_proxy import CANCEL, GO, OFFLINE, Upstream, relay
from read_only_probe import run_packaged_probe
from run import config_for, parse_args, timeout_settled


@unittest.skipUnless(os.getenv("LAZYGOAL_HEADLESS_SHA256"), "Need a trusted Linux archive checksum")
class PackagedCli(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.artifact = Artifact.load(PACKAGE, os.environ["LAZYGOAL_HEADLESS_SHA256"])
        cls.install = Path(temp.name)
        with tarfile.open(PACKAGE, "r:gz") as archive:
            archive.extractall(cls.install, filter="data")
        subprocess.run(["sha256sum", "--quiet", "-c", "SHA256SUMS"], check=True, cwd=cls.install)

    async def exercise(self, model):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            work = root / "work"
            subprocess.run(["git", "init", "-q", str(work)], check=True)
            spec, _ = parse_args([])
            cfg = config_for(model, root, spec, spec.tasks[0], root, str(work)).agents[0]
            agent = AgentFactory.create_agent_from_config(cfg, logs_dir=root / "logs")
            agent.home, agent.container, agent.image = tmp, "local-stdio", "not-docker"
            agent.artifact = self.artifact
            trial = root / "trial"
            trial.mkdir()
            task = "中文\n$(touch injected); ' && echo canary' \n"
            context = AgentContext()

            async def upload(src, dst):
                self.assertIn(Path(dst), [trial / "task", trial / "settings.json"])
                shutil.copyfile(src, dst)

            async def execute(*, command, user, cwd, timeout_sec):
                # 传输、UID 与 Docker 挂载由测试替代，不执行 root 指令。
                if user == "root":
                    if "trajectory.jsonl" in command:
                        shutil.copytree(trial / "out", agent.logs_dir)
                    return ExecResult(return_code=0)
                self.assertEqual(user, USER)
                self.assertEqual(cwd, str(work))
                self.assertNotIn("injected", command)
                self.assertEqual((trial / "task").read_text(), task)
                proc = await asyncio.create_subprocess_exec(
                    "/bin/bash", "-c", command.replace(INSTALL, str(self.install)), cwd=work,
                    env={"PATH": os.environ["PATH"]}, stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.STDOUT)
                try:
                    output, _ = await asyncio.wait_for(proc.communicate(), timeout_sec)
                finally:
                    if proc.returncode is None:
                        proc.kill()
                        await proc.wait()
                return ExecResult(return_code=proc.returncode, stdout=output.decode())

            def local_relay(command, gateway, timeout):
                self.assertEqual(command[:4], ["docker", "--host=" + DOCKER_HOST, "exec", "-i"])
                return relay([str(self.install / "node"), str(BASE / "relay.mjs")], gateway, timeout)

            env = SimpleNamespace(upload_file=upload, exec=execute)
            with patch("lazygoal_agent.relay", local_relay):
                if model == CANCEL:
                    with self.assertRaises(AgentTimeoutError):
                        await agent.run(task, env, context)
                    self.assertTrue((work / ".lg-cancel-start").is_file())
                    self.assertFalse((work / ".lg-cancel-late").exists())
                else:
                    await agent.run(task, env, context)
                    self.assertEqual([file.name for file in work.iterdir()], [".git"])
            agent.populate_context_post_run(context)
            meta = context.metadata["lazygoal"]
            self.assertEqual(meta["status"], "timeout" if model == CANCEL else "completed")
            if model == CANCEL:
                self.assertTrue(timeout_settled(meta))
            else:
                self.assertEqual(meta["runStatus"], "completed")
            self.assertEqual(meta["modelRequests"], 3 if model == CANCEL else 4)
            self.assertEqual(meta["toolCalls"], 1)
            self.assertEqual(meta["hostAdapterContract"], HOST_ADAPTER_CONTRACT)
            self.assertEqual(meta.get("headlessAgent"), self.artifact.manifest.get("headlessAgent"))
            self.assertEqual(meta["commit"], self.artifact.manifest["commit"])
            self.assertIsNone(context.n_input_tokens)
            self.assertFalse(any(trial.glob(".lazygoal-trial-*")))
            self.assertFalse((work / "injected").exists())
            for saved in agent.logs_dir.iterdir():
                if saved.name in ("trajectory.jsonl", "trajectory.json"):
                    self.assertNotIn("loopback-only", saved.read_text())
                else:
                    self.assertNotRegex(saved.read_text(), "injected|canary|loopback-only|lg-probe-success")

    async def test_packaged_agent_uses_the_checkout_and_verified_logs(self):
        await self.exercise(OFFLINE)

    async def test_packaged_agent_persists_cancellation(self):
        await self.exercise(CANCEL)


    async def run_read_fixture(self, mode):
        responses = []
        client = httpx.AsyncClient

        def fake(request):
            body = json.loads(request.content)
            self.assertEqual(str(request.url), GO)
            self.assertEqual(body["reasoning_effort"], "high")
            self.assertEqual(request.headers.get("Authorization"), "Bearer test-only")
            messages = body["messages"]
            attempt = len(responses) + 1
            tool = {
                1: ("system_start_run_stage", {"target": "Read fixture", "acceptanceCriteria": ["Read one file"]}),
                2: ("system_find_tools", {"query": "read_file"}),
                3: ("write_file", {"path": "not-allowed", "content": "body-canary"}) if mode == "guard" else
                   ("read_file", {"path": "./probe.txt"}),
            }.get(attempt)
            reason = "tool_calls"
            if tool:
                call = {"type": "function", "index": 0,
                        "function": {"name": tool[0], "arguments": json.dumps(tool[1])}}
                if attempt != 3 or mode != "protocol":
                    call["id"] = f"probe-{attempt}"
                delta = {"tool_calls": [call]}
            else:
                marker = next((found for row in messages if row["role"] == "tool"
                               for found in re.findall(r"probe-[a-f0-9]{14}", row.get("content") or "")), None)
                delta = {"content": marker or "no-file-observed"}
                reason = "stop"
            chunk = {"id": f"response-{attempt}", "model": "hy4-flash",
                     "choices": [{"index": 0, "delta": {"role": "assistant", **delta}, "finish_reason": reason}]}
            frames = [chunk]
            if attempt == 3 and mode == "duplicate":
                frames.append({**chunk, "choices": [
                    {"index": 0, "delta": {"role": "assistant", "content": ""}, "finish_reason": "tool_calls"},
                ], "usage": {"prompt_tokens": 100, "completion_tokens": 20}})
            responses.append(attempt)
            return httpx.Response(200, headers={"Content-Type": "text/event-stream"},
                                  text="".join("data: " + json.dumps(frame) + "\n\n" for frame in frames)
                                  + "data: [DONE]\n\n")

        kwargs = {"transport": httpx.MockTransport(fake)}
        with patch("model_proxy.httpx.AsyncClient", side_effect=lambda **kw: client(**kwargs, **kw)):
            result = await run_packaged_probe(self.artifact, Upstream("hy4-flash", "test-only", effort="high"), 128000)
        self.assertNotRegex(json.dumps(result), "body-canary|test-only|loopback-only|probe-[a-f0-9]{14}")
        self.assertTrue(result["workspaceUnchanged"])
        self.assertEqual(responses, list(range(1, len(responses) + 1)))
        return result

    async def test_probe_reads_the_same_relative_path_through_the_packaged_cli(self):
        result = await self.run_read_fixture("success")
        self.assertTrue(result["passed"], result)
        self.assertEqual(result["summary"]["toolCalls"], 1)
        self.assertEqual(result["summary"]["modelAdapter"]["completed"], 4)

    async def test_packaged_openai_compatible_relay_delivers_empty_duplicate_without_repeating_tool(self):
        result = await self.run_read_fixture("duplicate")
        self.assertTrue(result["passed"], result)
        self.assertEqual(result["summary"]["toolCalls"], 1)
        self.assertEqual(result["summary"]["modelAdapter"]["failures"], [])
        self.assertEqual(len(result["routes"]), 4)
        route = result["routes"][2]
        self.assertEqual(route["terminals"], ["tool_calls", "tool_calls"])
        self.assertTrue(route["usageReported"])
        self.assertEqual(route["delivery"], "written")

    async def test_probe_rejection_does_not_look_like_a_stream_error(self):
        result = await self.run_read_fixture("guard")
        self.assertFalse(result["passed"], result)
        self.assertEqual(result["exitCode"], 6)
        self.assertEqual(result["summary"]["toolCalls"], 0)
        self.assertEqual(result["routes"][2]["gate"], "READ_ONLY_TOOL_DENIED")
        self.assertEqual(result["routes"][2]["delivery"], "written")
        self.assertEqual(result["summary"]["modelAdapter"]["failures"], [{"attempt": 3, "code": "REQUEST_REJECTED"}])

    async def test_packaged_cli_classifies_a_stream_forwarded_with_invalid_tool_identity(self):
        result = await self.run_read_fixture("protocol")
        self.assertFalse(result["passed"], result)
        self.assertEqual(result["summary"]["toolCalls"], 0)
        self.assertEqual(result["routes"][2]["gate"], "allowed")
        self.assertEqual(result["routes"][2]["delivery"], "written")
        self.assertIn({"attempt": 3, "code": "CHAT_STREAM_MISSING_TOOL_CALL_ID"},
                      result["summary"]["modelAdapter"]["failures"])

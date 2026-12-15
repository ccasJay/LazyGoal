"""离线校验 Harbor 工厂、阶段门禁、错误映射、模型帧和证据。"""

import base64
import hashlib
import io
import json
import os
import tarfile
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

import httpx
from harbor.agents.factory import AgentFactory
from harbor.environments.factory import EnvironmentFactory
from harbor.models.agent.context import AgentContext
from harbor.models.task.config import EnvironmentConfig
from harbor.models.task.id import PackageTaskId
from harbor.models.trial.paths import TrialPaths
from harbor.models.trial.result import ExceptionInfo, TrialResult
from harbor.models.verifier.result import VerifierResult
from harbor.trial.errors import AgentTimeoutError

import run
from experiment import TB, Storage, parse_args, terminal_directory
from isolated import Artifact, inspect_trial
from isolated import LazyGoalEnvironmentError as Blocked
from lazygoal_agent import LazyGoalAgent, classify, read_summary
from model_proxy import (
    CANCEL,
    GO,
    LIVE,
    MAX_OUTPUT,
    MAX_REQUEST,
    MAX_TOTAL,
    OFFLINE,
    Gateway,
    Upstream,
    resolve_upstream,
)

MODEL = "deepseek-v4.1-flash"
UPSTREAM = Upstream(MODEL, "test-only", effort="high")


def facts(**changes):
    return dict({"model": OFFLINE, "provider": "openai-compatible", "reasoningEffort": "provider-default",
                 "profile": "headless-coding", "maxSteps": 4, "timeoutMs": 300000,
                 "runId": "00000000-0000-0000-0000-000000000001", "runStatus": "completed",
                 "status": "completed", "reason": "completed", "elapsedMs": 50, "steps": 3, "toolCalls": 1},
                **changes)


def body(**changes):
    return json.dumps(dict({"model": MODEL, "stream": True,
                            "messages": [{"role": "user", "content": "offline probe"}]}, **changes)).encode()


def trial(stage, score, error=None):
    return TrialResult.model_construct(
        exception_info=ExceptionInfo.from_exception(error) if error else None,
        verifier_result=VerifierResult(rewards={"reward": score}) if score is not None else None,
        agent_result=AgentContext(metadata={"lazygoal": facts(model=MODEL if stage == LIVE else stage, modelRequests=4)}),
    )


class Contracts(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name)
        self.spec, _ = parse_args(["--model", MODEL])
        self.config = self.config_for(OFFLINE)

    def config_for(self, stage):
        return run.config_for(stage, self.path, self.spec, self.spec.tasks[0], self.path,
                              "/testbed", "22623bd8c265b78b161542663ee980738441c307")

    def agent(self, *, skip_install=False):
        return AgentFactory.create_agent_from_config(self.config.agents[0], logs_dir=self.path,
                                                     skip_install=skip_install)

    async def test_factory_selects_one_pinned_task_and_disables_mounts(self):
        for stage in run.LABELS:
            cfg = self.config_for(stage)
            EnvironmentFactory.validate_options(cfg.environment)
            run.Job._preflight_agents(cfg, cfg.agents)
            self.assertEqual((cfg.n_samples, cfg.n_concurrent_trials, cfg.retry.max_retries), (1, 1, 0))
        self.assertIsInstance(self.agent(), LazyGoalAgent)
        self.assertNotEqual(self.agent().home, self.agent().home)
        task = PackageTaskId(org="swe-bench", name="psf__requests-1142", ref="sha256:" + "a" * 64)
        metadata = SimpleNamespace(version="sha256:" + "b" * 64,
                                   task_ids=[task.model_copy(update={"name": "other"}), task])
        with patch("harbor.registry.client.package.PackageDatasetClient.get_dataset_metadata",
                   new=AsyncMock(return_value=metadata)) as hub:
            tasks = await run.Job._resolve_task_configs(self.config)
            hub.assert_awaited_once_with("swe-bench/swe-bench-verified@2")
        self.assertEqual(self.config.datasets[0].ref, metadata.version)
        self.assertEqual([(t.name, t.ref) for t in tasks], [(task.get_name(), task.ref)])
        env = EnvironmentFactory.create_environment_from_config(
            self.config.environment, self.path, "test", "test__env", TrialPaths(self.path),
            EnvironmentConfig(docker_image="not-started"))
        self.assertFalse(env.auto_mounting)
        self.assertEqual(env._host_mounts, [])
        self.assertEqual(env._docker_compose_paths[-1], run.BASE / "configs/isolated.yaml")
        self.assertEqual(run.yaml.safe_load(env._docker_compose_paths[-1].read_text())
                         ["services"]["main"]["network_mode"], "none")

    def test_serial_selection_and_budgets_apply_only_to_live_trials(self):
        spec, live = parse_args(["--dataset", TB, "--task", "fix-git", "--task", "regex-log",
                                 "--max-steps", "1", "--timeout", "10", "--max-requests", "2",
                                 "--max-output-tokens", "512"])
        self.assertFalse(live)
        self.assertEqual(spec.tasks, ["fix-git", "regex-log"])
        config = run.config_for(LIVE, self.path, spec, "regex-log", self.path, "/app")
        self.assertEqual(config.tasks[0].path, self.path / "regex-log")
        agent = config.agents[0]
        self.assertEqual(agent.model_name, MODEL)
        self.assertEqual(agent.kwargs, dict(workspace="/app", checkout=None, max_steps=1,
                                           timeout_ms=10000, max_requests=2, max_output_tokens=512))
        control = run.config_for(OFFLINE, self.path, spec, "regex-log", self.path, "/app")
        self.assertEqual(control.agents[0].kwargs["max_requests"], 4)
        with self.assertRaises(Blocked):
            parse_args(["--task", "fix-git", "--task", "fix-git"])
        with self.assertRaises(Blocked):
            Gateway("other", 1, UPSTREAM)

    def test_yaml_cannot_grant_live_access_or_override_hard_limits(self):
        config = self.path / "experiment.yaml"
        for change in ({"live": True}, {"timeout": 301}, {"max_steps": 0}, {"max_requests": 25},
                       {"max_output_tokens": 4097}, {"tasks": ["../outside"]}):
            config.write_text(json.dumps({**self.spec.model_dump(), **change}))
            with patch("sys.stderr", io.StringIO()), self.assertRaises(SystemExit):
                parse_args(["--config", str(config)])

    def test_external_volume_and_task_checkout_must_exist(self):
        with patch.object(Path, "is_mount", return_value=False), self.assertRaises(Blocked):
            Storage(data_root="/Volumes/absent/LazyGoal").cache()
        with self.assertRaises(Blocked):
            terminal_directory(Storage(data_root=self.path), ["fix-git"])

    def test_settings_resolve_a_single_connection_without_exporting_credentials(self):
        spec, live = parse_args(["--dataset", TB, "--provider", "local", "--live"])
        self.assertTrue(live)
        connection = {"baseUrl": "https://example.org/v1", "apiKey": "hidden-fixture",
                      "models": [{"id": MODEL, "tools": True}]}
        (self.path / "settings.json").write_text(json.dumps({"providers": {"openai-compatible": {"local": connection}}}))
        with patch.dict(os.environ, {"LAZYGOAL_HOME": str(self.path)}):
            upstream = resolve_upstream(spec)
            self.assertEqual(upstream.url, "https://example.org/v1/chat/completions")
            self.assertNotIn("hidden-fixture", repr(upstream) + spec.model_dump_json())
            with self.assertRaises(Blocked):
                resolve_upstream(spec.model_copy(update={"model": "missing"}))

    def test_archive_checks_integrity_and_member_paths(self):
        path = self.path / "bundle.tar.gz"
        manifest = dict(node="v24.24.0", commit="a" * 40, arch="x64", platform="linux", lockSha256="b" * 64)
        with tarfile.open(path, "w:gz") as archive:
            for name, data in [("./manifest.json", json.dumps(manifest).encode()), ("./SHA256SUMS", b"fixture")]:
                info = tarfile.TarInfo(name)
                info.size = len(data)
                archive.addfile(info, io.BytesIO(data))
        self.assertEqual(Artifact.load(path, hashlib.sha256(path.read_bytes()).hexdigest()).manifest, manifest)
        with self.assertRaises(Blocked):
            Artifact.load(path, "0" * 64)
        with tarfile.open(path, "w:gz") as archive:
            archive.addfile(tarfile.TarInfo("../outside"))
        with self.assertRaises(Blocked):
            Artifact.load(path, hashlib.sha256(path.read_bytes()).hexdigest())

    async def test_setup_separates_install_from_trial_configuration_even_when_skipped(self):
        env = SimpleNamespace(auto_mounting=False, session_id="unit",
                              exec=AsyncMock(return_value=SimpleNamespace(stdout="", return_code=0)))
        with patch("lazygoal_agent.inspect_trial", AsyncMock(return_value=("id", "image"))), \
                patch("lazygoal_agent.Artifact.load"):
            for skip in (True, False):
                agent = self.agent(skip_install=skip)
                agent.install = AsyncMock()
                agent.configure = AsyncMock()
                await agent.setup(env)
                self.assertEqual(agent.install.await_count, int(not skip))
                agent.configure.assert_awaited_once_with(env)
            env.auto_mounting = True
            with self.assertRaises(Blocked):
                await self.agent().setup(env)

    async def test_docker_observed_state_blocks_host_access(self):
        image = "sha256:" + "1" * 64
        clean = ["main", "none", "false", "0", "", '["no-new-privileges:true"]', '["NET_RAW"]', "0"]
        for index, unsafe in [(None, ""), (1, "bridge"), (2, "true"), (3, "1"), (4, "host"), (5, "[]"), (6, "[]"), (7, "1")]:
            fields = clean.copy()
            if index is not None:
                fields[index] = unsafe
            with patch("isolated.docker", AsyncMock(side_effect=["b" * 64, "|".join([image, *fields]), "linux/amd64"])):
                if index is None:
                    self.assertEqual((await inspect_trial("case__env"))[1], image)
                else:
                    with self.assertRaises(Blocked):
                        await inspect_trial("case__env")
        with patch("isolated.shutil.which", return_value="/bin/docker"), \
                patch.dict(os.environ, {"DOCKER_HOST": "tcp://not-a-local-engine:1234"}):
            with self.assertRaises(Blocked):
                await run.main(self.spec, False)

    def test_scores_follow_harbor_policy_not_agent_exit_codes(self):
        classify(0)
        for code, expected, valid in [
            (1, "NonZeroAgentExitCodeError", True), (3, "NonZeroAgentExitCodeError", True),
            (4, "NonZeroAgentExitCodeError", True), (5, "AgentAuthenticationError", False),
            (6, "UnknownApiError", False), (124, "AgentTimeoutError", True),
            (130, "LazyGoalCancelled", False), (2, "LazyGoalEnvironmentError", False),
            (70, "LazyGoalEnvironmentError", False), (137, "LazyGoalEnvironmentError", False),
        ]:
            with self.assertRaises(Exception) as raised:
                classify(code)
            info = ExceptionInfo.from_exception(raised.exception, override_error_policy=self.config.override_error_policy)
            self.assertEqual((info.exception_type, info.policy.has_valid_reward), (expected, valid))
        self.assertIn("有效 0", run.summarize(LIVE, trial(LIVE, 0), MODEL)[0])
        self.assertIn("有效 1", run.summarize(LIVE, trial(LIVE, 1), MODEL)[0])
        for stage, score in [("oracle", 0), ("nop", 1), (LIVE, None)]:
            with self.assertRaises(Blocked):
                run.summarize(stage, trial(stage, score), MODEL)

    def test_synchronized_logs_and_covering_usage_or_unknown(self):
        agent = self.agent()
        agent.requests = 4
        agent.image = "test"
        agent.artifact = SimpleNamespace(manifest={}, digest="0" * 64)
        trace = self.path / "trajectory.jsonl"
        trace.write_text('{"type":"tool_started"}\n')
        for coverage, expected in [("complete", (100, 60, 20)), ("partial", (None,) * 3)]:
            data = facts(usage={"coverage": coverage, "reportedCalls": 4, "missingCalls": 0,
                                "cacheMeasuredCalls": 4, "inputTokens": 100,
                                "cachedInputTokens": 60, "outputTokens": 20})
            (self.path / "result.json").write_text(json.dumps(data))
            agent.summary = data
            context = AgentContext()
            agent.populate_context_post_run(context)
            self.assertEqual((context.n_input_tokens, context.n_cache_tokens, context.n_output_tokens), expected)
            self.assertIsNone(context.cost_usd)
        for change in ({"model": LIVE}, {"runStatus": "cancelled"}, {"steps": -1}):
            with self.assertRaises(Blocked):
                read_summary(json.dumps(facts(**change)), OFFLINE, 4, 300000)
        trace.unlink()
        with self.assertRaises(Blocked):
            agent.populate_context_post_run(AgentContext())

    async def test_without_a_matching_grant_live_cannot_even_open_the_relay(self):
        agent = AgentFactory.create_agent_from_config(self.config_for(LIVE).agents[0],
                                                     logs_dir=self.path)
        agent.container = "current"
        with patch("lazygoal_agent.relay") as bridge:
            for grant in (None, ("different", UPSTREAM)):
                LazyGoalAgent.live_grant = grant
                with self.assertRaises(Blocked):
                    await agent._run("no model", None)
                self.assertIsNone(LazyGoalAgent.live_grant)
                bridge.assert_not_called()

    def test_gateway_validates_model_and_payload_budgets(self):
        for override in ({"model": "other"}, {"stream": False}, {"base_url": "other"},
                         {"max_tokens": MAX_OUTPUT + 1}, {"messages": []}):
            with self.assertRaises(Blocked):
                Gateway(MODEL, 1, UPSTREAM).validate(body(**override))
        gateway = Gateway(MODEL, 1, UPSTREAM)
        self.assertEqual(gateway.validate(body())["max_tokens"], MAX_OUTPUT)
        with self.assertRaises(Blocked):
            gateway.validate(body())
        with self.assertRaises(Blocked):
            Gateway(MODEL, 24, UPSTREAM).validate(b" " * (MAX_REQUEST + 1))
        gateway = Gateway(MODEL, 24, UPSTREAM)
        gateway.bytes = MAX_TOTAL
        with self.assertRaises(Blocked):
            gateway.validate(body())

    async def test_gateway_wire_identity_redirects_and_truncation_without_network(self):
        requests = []
        messages = []
        client = httpx.AsyncClient

        async def send(**packet):
            messages.append(packet)

        def fake(req):
            requests.append(req)
            return httpx.Response(200, headers={"Content-Type": "text/event-stream"},
                                  text='data: {"model":"deepseek-v4.1-flash","choices":[]}\n\ndata: [DONE]\n\n')

        gateway = Gateway(MODEL, 2, UPSTREAM)
        with patch("model_proxy.httpx.AsyncClient",
                   side_effect=lambda **kw: client(transport=httpx.MockTransport(fake), **kw)):
            await gateway.respond(body(), send)
            await gateway.respond(body(), send)
        self.assertEqual(len(requests), 2)
        for req in requests:
            self.assertEqual(str(req.url), GO)
            self.assertEqual(json.loads(req.content)["reasoning_effort"], "high")
            self.assertEqual(req.headers["x-opencode-session"], gateway.session)
            self.assertEqual(req.headers["Authorization"], "Bearer test-only")
        self.assertNotIn(b"test-only", b"".join(base64.b64decode(f.get("data", "")) for f in messages))
        for invalid in ("data: [DONE]\n\n", 'data: {"model":"deepseek-v4.1-flash"}\n\n', 'data: {"model":"other"}\n\n'):
            rsp = httpx.Response(200, headers={"Content-Type": "text/event-stream"}, text=invalid)
            with patch("model_proxy.httpx.AsyncClient",
                       side_effect=lambda **kw: client(transport=httpx.MockTransport(lambda _: rsp), **kw)):
                with self.assertRaises(Blocked):
                    await Gateway(MODEL, 2, UPSTREAM).respond(body(), send)
        with patch("model_proxy.httpx.AsyncClient", side_effect=lambda **kw: client(
                transport=httpx.MockTransport(lambda _: httpx.Response(307, headers={"Location": "https://example.org"})),
                **kw)):
            grant = Gateway(MODEL, 24, UPSTREAM)
            await grant.respond(body(), send)
            self.assertEqual(messages[-1]["status"], 307)
            with self.assertRaises(Blocked):
                await grant.respond(body(), send)

    async def test_stages_gate_live_and_mark_unrun_report(self):
        image = "sha256:" + "a" * 64
        digest = "sha256:" + "b" * 64
        artifact = SimpleNamespace(manifest={"commit": "c" * 40}, digest="d" * 64)
        acceptance = run.Acceptance(self.path, artifact, digest, self.spec, self.spec.tasks[0], self.path)

        class LocalJob:
            def __init__(self, config):
                self.config = config
                config.datasets[0].ref = "sha256:" + "e" * 64

            def __len__(self):
                return 1

            def on_agent_started(self, hook):
                self.begin = hook

            def on_trial_ended(self, hook):
                self.end = hook

            async def run(self):
                stage = self.config.job_name
                result = trial(stage, int(stage == "oracle"))
                result.task_id = PackageTaskId(org="swe-bench", name="psf__requests-1142", ref=digest)
                result.task_checksum = "f" * 64
                event = SimpleNamespace(result=result, trial_name=stage,
                                        lock=SimpleNamespace(task=SimpleNamespace(type="package", digest=digest)))
                await self.begin(event)
                result.agent_result.metadata["lazygoal"].update(image=image, archiveSha256=artifact.digest)
                if stage == CANCEL:
                    result.agent_result.metadata["lazygoal"].update(status="timeout", runStatus="cancelled", modelRequests=3)
                    result.exception_info = ExceptionInfo.from_exception(AgentTimeoutError())
                if stage == LIVE:
                    self_test.assertEqual(LazyGoalAgent.live_grant, ("fifth", UPSTREAM))
                await self.end(event)

        self_test = self
        async def fake_docker(*args):
            return "/testbed" if args[-1] == "-P" else self.config.agents[0].kwargs["checkout"]

        with patch.object(run.Job, "create", side_effect=LocalJob), patch("run.docker", fake_docker), \
                patch("run.inspect_trial", side_effect=[("first", image), ("first", image), ("second", image),
                                                       ("third", image), ("fourth", image), ("fifth", image)]):
            await acceptance.run_stage("nop")
            with self.assertRaises(Blocked):
                await acceptance.run_stage("oracle")
            for stage in ("oracle", OFFLINE, CANCEL):
                await acceptance.run_stage(stage)
            acceptance.report(False)
            self.assertIn("正式尝试：未运行", (self.path / "report.html").read_text())
            await acceptance.run_stage(LIVE, UPSTREAM)
        self.assertIsNone(LazyGoalAgent.live_grant)
        acceptance.report(True)
        self.assertIn("有效 0 分，未解决", (self.path / "report.html").read_text())
        self.assertNotIn("test-only", (self.path / "report.html").read_text())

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
from diagnostics import DIAGNOSTIC_FILES, MAX_DIAGNOSTIC_BYTES
from experiment import TB, Storage, parse_args, terminal_directory
from isolated import Artifact, inspect_trial
from isolated import LazyGoalEnvironmentError as Blocked
from lazygoal_agent import LazyGoalAgent, classify, model_adapter_evidence, read_summary
from model_proxy import (
    CANCEL,
    GO,
    LIVE,
    MAX_OUTPUT,
    MAX_REQUEST,
    DEFAULT_TOTAL,
    OFFLINE,
    Gateway,
    Upstream,
    resolve_upstream,
)

MODEL = "deepseek-v4.1-flash"
UPSTREAM = Upstream(MODEL, "test-only", effort="high")
RUN_ID = "00000000-0000-0000-0000-000000000001"
GOAL_ID = "goal-1"


def model_call_row(call_id, **changes):
    row = {"goalId": GOAL_ID, "runId": RUN_ID, "callId": call_id, "stepIndex": 1,
           "executionUnitId": None, "stage": "decide", "model": MODEL,
           "startedAt": "2026-01-01T00:00:00.000Z", "endedAt": "2026-01-01T00:00:01.000Z",
           "outcome": "completed", "gap": False, "requestDurationMs": 1000, "decodeDurationMs": 200,
           "usageSource": "provider_reported", "inputTokens": 100, "cachedInputTokens": 20,
           "outputTokens": 10, "estimatedInputTokens": None}
    row.update(changes)
    return row


def context_row(call_id, **changes):
    row = {"goalId": GOAL_ID, "runId": RUN_ID, "callId": call_id, "stepIndex": 1,
           "executionUnitId": None, "stage": "decide", "method": "character-v1", "unit": "character",
           "total": 200, "messageCount": 2, "toolCount": 1,
           "parts": {"systemPrompt": 10, "toolDefinitions": 20, "currentTask": 30,
                     "historyMessages": 20, "toolObservations": 100, "other": 20},
           "compaction": False, "truncation": False}
    row.update(changes)
    return row


def tool_call_row(action_id, **changes):
    row = {"goalId": GOAL_ID, "runId": RUN_ID, "actionId": action_id, "toolId": "bash",
           "executionUnitId": None, "stepIndex": 1, "sequenceStart": 4, "sequenceEnd": 8,
           "startedAt": "2026-01-01T00:00:00.000Z", "endedAt": "2026-01-01T00:00:01.000Z",
           "durationMs": 1000, "attempts": 1, "outcome": "success", "errorCode": None,
           "inputBytes": 10, "outputBytes": 20, "inputTruncated": False, "outputTruncated": None}
    row.update(changes)
    return row


def write_jsonl(path, rows):
    path.write_text("".join(json.dumps(row) + "\n" for row in rows))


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
        self.assertEqual(agent.override_timeout_sec, 40)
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
        for change in ({"live": True}, {"timeout": 901}, {"max_steps": 129}, {"max_steps": 0}, {"max_requests": 49},
                       {"max_output_tokens": 16385}, {"tasks": ["../outside"]}):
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

    def test_authorized_efforts_allow_only_the_selected_connection_level(self):
        spec, _ = parse_args(["--dataset", TB, "--provider", "local", "--reasoning-effort", "max"])
        model = {"id": MODEL, "tools": True}
        connection = {"apiKey": "hidden-fixture", "models": [model]}
        with patch.dict(os.environ, {"LAZYGOAL_HOME": str(self.path)}):
            for levels in (None, ["max"], ["medium", "max", "low"]):
                model.pop("reasoningEfforts", None)
                if levels is not None:
                    model["reasoningEfforts"] = levels
                (self.path / "settings.json").write_text(json.dumps({"providers": {"opencode-go": {"local": connection}}}))
                self.assertEqual(resolve_upstream(spec).efforts, ("max",))
            model["reasoningEfforts"] = ["low", "high"]
            (self.path / "settings.json").write_text(json.dumps({"providers": {"opencode-go": {"local": connection}}}))
            with self.assertRaises(Blocked):
                resolve_upstream(spec)

    def test_explicit_and_environment_connections_obey_the_same_effort_limit(self):
        spec, _ = parse_args(["--dataset", TB, "--model", MODEL, "--reasoning-effort", "max"])
        spec = spec.model_copy(update={"provider": None})
        with patch.dict(os.environ, {"OPENCODE_GO_API_KEY": "hidden-fixture"}):
            self.assertEqual(resolve_upstream(spec).efforts, ("max",))
        with patch.dict(os.environ, {"OPENCODE_GO_API_KEY": "hidden-fixture"}), self.assertRaises(Blocked):
            resolve_upstream(spec.model_copy(update={"reasoning_effort": "low"}))

    def test_unset_reasoning_effort_keeps_provider_default(self):
        spec, _ = parse_args(["--dataset", TB, "--model", MODEL, "--reasoning-effort", "default"])
        spec = spec.model_copy(update={"provider": None})
        with patch.dict(os.environ, {"OPENCODE_GO_API_KEY": "hidden-fixture"}):
            upstream = resolve_upstream(spec)
        self.assertIsNone(upstream.effort)
        self.assertEqual(upstream.efforts, ())
        gateway = Gateway(MODEL, 1, upstream)
        self.assertEqual(gateway.validate(body())["max_tokens"], 4096)
        with self.assertRaises(Blocked):
            gateway.validate(body(reasoning_effort="high"))

    def test_summary_reports_only_declared_verification_states_and_effort(self):
        verification = {"lastCheck": "stale", "requestedTests": "unverified"}
        summary = facts(reasoningEffort="max", verification=verification)
        self.assertEqual(read_summary(json.dumps(summary), OFFLINE, 4, 300000, expected_effort="max"), summary)
        with self.assertRaises(Blocked):
            read_summary(json.dumps(summary), OFFLINE, 4, 300000, expected_effort="high")
        with self.assertRaises(Blocked):
            read_summary(json.dumps(facts(verification={**verification, "extra": "private"})), OFFLINE, 4, 300000)

    def test_summary_requires_the_exact_definition_from_the_archive(self):
        agent = {"id": "default", "promptSha256": "b" * 64, "toolIds": [
            "list_directory", "find_files", "search_code", "read_file", "write_file", "edit_file",
            "apply_patch", "bash", "git_status", "git_diff", "git_log", "git_show",
        ]}
        read = lambda value, expected=agent: read_summary(
            json.dumps(value), OFFLINE, 4, 300000, expected_agent=expected)
        valid = facts(profile="default", headlessAgent=agent)
        self.assertEqual(read(valid), valid)
        self.assertEqual(read(facts(), None), facts())
        for mismatch in [
            facts(), facts(profile="default"),
            facts(profile="default", headlessAgent={**agent, "promptSha256": "a" * 64}),
            facts(profile="default", headlessAgent={**agent, "toolIds": agent["toolIds"][:-1] + ["git_add"]}),
            facts(profile="default", headlessAgent={**agent, "toolIds": list(reversed(agent["toolIds"]))}),
        ]:
            with self.subTest(mismatch=mismatch), self.assertRaises(Blocked):
                read(mismatch)
        with self.assertRaises(Blocked):
            read(valid, None)

    def test_archive_checks_integrity_and_member_paths(self):
        path = self.path / "bundle.tar.gz"
        manifest = dict(node="v24.24.0", commit="a" * 40, arch="x64", platform="linux", lockSha256="b" * 64)
        with tarfile.open(path, "w:gz") as archive:
            for name, data in [("./manifest.json", json.dumps(manifest).encode()), ("./SHA256SUMS", b"fixture")]:
                info = tarfile.TarInfo(name)
                info.size = len(data)
                archive.addfile(info, io.BytesIO(data))
        self.assertEqual(Artifact.load(path, hashlib.sha256(path.read_bytes()).hexdigest()).manifest, manifest)
        agent = {"id": "default", "promptSha256": "b" * 64, "toolIds": [
            "list_directory", "find_files", "search_code", "read_file", "write_file", "edit_file",
            "apply_patch", "bash", "git_status", "git_diff", "git_log", "git_show",
        ]}
        for tools in (agent["toolIds"], agent["toolIds"][:-1] + ["git_add"]):
            changed = {**manifest, "headlessAgent": {**agent, "toolIds": tools}}
            with tarfile.open(path, "w:gz") as archive:
                for name, data in [("./manifest.json", json.dumps(changed).encode()), ("./SHA256SUMS", b"fixture")]:
                    info = tarfile.TarInfo(name)
                    info.size = len(data)
                    archive.addfile(info, io.BytesIO(data))
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            if tools == agent["toolIds"]:
                self.assertEqual(Artifact.load(path, digest).manifest, changed)
            else:
                with self.assertRaises(Blocked):
                    Artifact.load(path, digest)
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
                patch("lazygoal_agent.Storage.load") as storage, patch("lazygoal_agent.Artifact.load"):
            storage.return_value.artifact.return_value = (self.path / "fixture.tar.gz", "a" * 64)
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

    def test_live_request_budget_failure_is_not_scored_even_without_cli_summary(self):
        budget = {"requestIndex": 2, "error": "REQUEST_BUDGET_EXHAUSTED"}
        for metadata in ({"modelRoute": [budget]}, facts(model=MODEL, modelRequests=2, modelRoute=[budget])):
            result = trial(LIVE, 1)
            result.agent_result.metadata = {"lazygoal": metadata}
            with self.assertRaisesRegex(Blocked, "^REQUEST_BUDGET_EXHAUSTED$"):
                run.summarize(LIVE, result, MODEL)

    def test_failure_usage_accepts_only_verified_counter_shape(self):
        usage = {"inputTokens": 12, "outputTokens": 8, "reasoningTokens": 8, "cachedInputTokens": 4}
        row = {"attempt": 1, "code": "CHAT_STREAM_LENGTH", "usage": usage}
        snapshot = {"attempts": 1, "completed": 0, "omittedFailures": 0, "failures": [row]}
        self.assertEqual(model_adapter_evidence(snapshot), snapshot)
        for bad in (
            {**row, "code": "REQUEST_TIMEOUT"}, {**row, "usage": {}},
            {**row, "usage": {**usage, "outputTokens": -1}},
            {**row, "usage": {**usage, "response": "private-canary"}},
        ):
            self.assertIsNone(model_adapter_evidence({**snapshot, "failures": [bad]}))

    def test_scores_follow_harbor_policy_not_agent_exit_codes(self):
        classify(0)
        for code, expected, valid in [
            (1, "NonZeroAgentExitCodeError", True), (3, "NonZeroAgentExitCodeError", True),
            (4, "NonZeroAgentExitCodeError", True), (5, "AgentAuthenticationError", False),
            (6, "UnknownApiError", False), (7, "NonZeroAgentExitCodeError", True), (124, "AgentTimeoutError", True),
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

    def test_cancel_probe_requires_timeout_evidence_and_exact_counts(self):
        result = trial(CANCEL, 0, AgentTimeoutError())
        meta = result.agent_result.metadata["lazygoal"]
        for lifecycle, reason in (("failed", "time_limit_exceeded"), ("cancelled", "user_interrupt"),
                                  ("cancelled", "cancelled")):
            final = dict(status=lifecycle, terminationReason=reason, deliveryStatus="unknown",
                         evidenceCount=0, deliverablesCount=0, unmetCount=0)
            raw = facts(model=CANCEL, status="timeout", reason="timeout", timeoutMs=7000,
                        runStatus=lifecycle, deliveryStatus="unknown", finalization=final)
            meta.update(read_summary(json.dumps(raw), CANCEL, 4, 7000), modelRequests=3)
            self.assertEqual(run.summarize(CANCEL, result, MODEL)[1], meta)
            for change in (dict(status="failed"), dict(runStatus="completed"), dict(modelRequests=4),
                           dict(toolCalls=0), dict(finalization=None), dict(finalization={**final, "status": "completed"}),
                           dict(finalization={**final, "terminationReason": "execution_error"})):
                with self.subTest(lifecycle=lifecycle, change=change), patch.dict(meta, change), self.assertRaises(Blocked):
                    run.summarize(CANCEL, result, MODEL)
        for bad in (trial(CANCEL, 1, AgentTimeoutError()), trial(CANCEL, 0)):
            bad.agent_result.metadata["lazygoal"] = meta
            with self.assertRaises(Blocked):
                run.summarize(CANCEL, bad, MODEL)

    def test_budget_outcome_preserves_runtime_lifecycle(self):
        for status in ("timeout", "request_limit"):
            for lifecycle in ("failed", "cancelled"):
                data = facts(status=status, reason=status, runStatus=lifecycle)
                self.assertEqual(read_summary(json.dumps(data), OFFLINE, 4, 300000), data)

    async def test_archive_precedes_rejected_summary(self):
        agent = self.agent()
        result = SimpleNamespace(return_code=1, stdout="invalid")
        with patch.object(agent, "_run", AsyncMock(return_value=result)), patch("lazygoal_agent.run_checked") as checked:
            with self.assertRaisesRegex(Blocked, "Expected exactly one"):
                await agent.run("task", None, AgentContext())
            self.assertIn("pgrep", checked.await_args_list[0].args[1])
            self.assertIn("trajectory.jsonl", checked.await_args_list[1].args[1])

    async def test_failed_route_collects_available_files_after_cleanup_without_masking_failure(self):
        agent = self.agent()
        failure = Blocked("route failed")
        with patch.object(agent, "_run", AsyncMock(side_effect=failure)), patch("lazygoal_agent.run_checked") as checked:
            checked.side_effect = ["", Blocked("missing result")]
            with self.assertRaisesRegex(Blocked, "route failed"):
                await agent.run("task", None, AgentContext())
            self.assertIn("trajectory.jsonl", checked.await_args_list[1].args[1])
            self.assertIsNone(agent.summary)

    def test_summary_keeps_delivery_separate_from_exit_and_drops_free_text(self):
        data = facts(deliveryStatus="unverified", finalization={
            "status": "completed", "deliveryStatus": "unverified", "terminationReason": "completed",
            "evidenceCount": 0, "deliverablesCount": 1, "unmetCount": 2, "ignored": "private"})
        result = read_summary(json.dumps(data), OFFLINE, 4, 300000)
        self.assertEqual(result["deliveryStatus"], "unverified")
        self.assertEqual(result["finalization"]["unmetCount"], 2)
        self.assertNotIn("private", json.dumps(result))
        with self.assertRaises(Blocked):
            read_summary(json.dumps(dict(data, deliveryStatus="verified")), OFFLINE, 4, 300000)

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
        self.assertEqual(gateway.validate(body())["max_tokens"], 4096)
        expanded = Gateway(MODEL, 48, UPSTREAM, MAX_OUTPUT)
        self.assertEqual(gateway.stream_limit, 2 * 1024 * 1024)
        self.assertEqual(expanded.stream_limit, 8 * 1024 * 1024)
        self.assertEqual(expanded.total_limit, 48 * MAX_REQUEST)
        for _ in range(48):
            self.assertEqual(expanded.validate(body())["max_tokens"], 16384)
        with self.assertRaises(Blocked):
            expanded.validate(body())
        with self.assertRaises(Blocked):
            gateway.validate(body())
        with self.assertRaises(Blocked):
            Gateway(MODEL, 24, UPSTREAM).validate(b" " * (MAX_REQUEST + 1))
        gateway = Gateway(MODEL, 24, UPSTREAM)
        gateway.bytes = DEFAULT_TOTAL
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

    def report_setup(self):
        agent = self.agent()
        agent.requests = 4
        agent.image = "test"
        agent.artifact = SimpleNamespace(manifest={}, digest="0" * 64)
        (self.path / "trajectory.jsonl").write_text('{"type":"tool_started"}\n')
        usage = {"coverage": "complete", "reportedCalls": 4, "missingCalls": 0,
                 "cacheMeasuredCalls": 4, "inputTokens": 100, "cachedInputTokens": 60, "outputTokens": 20}
        data = facts(usage=usage)
        agent.summary = data
        (self.path / "result.json").write_text(json.dumps({**data, "goalId": GOAL_ID}))
        return agent, data, usage

    def test_host_validates_diagnostics_and_marks_gaps_without_touching_scores(self):
        agent, _, _ = self.report_setup()
        calls = [model_call_row("call-1"),
                 model_call_row("call-2", outcome="unresolved", endedAt=None, usageSource=None,
                                inputTokens=None, cachedInputTokens=None, outputTokens=None, gap=True,
                                requestDurationMs=None, decodeDurationMs=None)]
        write_jsonl(self.path / "model-calls.jsonl", calls)
        write_jsonl(self.path / "context.jsonl", [context_row("call-1"), context_row("call-2", truncation=None)])
        write_jsonl(self.path / "tool-calls.jsonl", [tool_call_row("action-1")])
        context = AgentContext()
        agent.populate_context_post_run(context)
        statuses = context.metadata["lazygoal"]["diagnostics"]
        self.assertEqual(statuses, {name: {"status": "ok"} for name in DIAGNOSTIC_FILES})
        self.assertEqual((context.n_input_tokens, context.n_cache_tokens, context.n_output_tokens), (100, 60, 20))
        valid_context = (self.path / "context.jsonl").read_text()
        valid_tools = (self.path / "tool-calls.jsonl").read_text()
        cases = [
            ("malformed", "{\"broken\"\n"),
            ("duplicate", valid_context + valid_context.splitlines()[0] + "\n"),
            ("cross_run", json.dumps(context_row("call-9", runId="00000000-0000-0000-0000-000000000009")) + "\n"),
            ("invalid", json.dumps(context_row("外部 canary 标识")) + "\n"),
            ("invalid", json.dumps(context_row("call-1", total=201)) + "\n"),
            ("oversize", "x" * (MAX_DIAGNOSTIC_BYTES + 1)),
            ("symlink", None),
            ("not_file", None),
            ("missing", None),
        ]
        target = self.path / "outside.jsonl"
        target.write_text(valid_context)
        for reason, content in cases:
            path = self.path / "context.jsonl"
            if path.is_dir():
                path.rmdir()
            elif path.exists() or path.is_symlink():
                path.unlink()
            if reason == "symlink":
                os.symlink(target, path)
            elif reason == "not_file":
                path.mkdir()
            elif content is not None:
                path.write_text(content)
            fresh = AgentContext()
            agent.populate_context_post_run(fresh)
            statuses = fresh.metadata["lazygoal"]["diagnostics"]
            self.assertEqual(statuses["context.jsonl"], {"status": "gap", "reason": reason})
            self.assertEqual(statuses["model-calls.jsonl"], {"status": "ok"})
            self.assertEqual(statuses["tool-calls.jsonl"], {"status": "ok"})
            self.assertEqual((fresh.n_input_tokens, fresh.n_cache_tokens, fresh.n_output_tokens), (100, 60, 20))
            self.assertEqual(agent.requests, 4, "校验失败不重试模型")
            if reason not in ("missing", "not_file"):
                self.assertFalse(path.exists() or path.is_symlink(), reason)
            if reason == "symlink":
                self.assertEqual(target.read_text(), valid_context, "符号链接目标不被修改")
            if reason == "not_file":
                path.rmdir()
            (self.path / "tool-calls.jsonl").write_text(valid_tools)
        # 下层文件无效时保留独立的有效证据；无效文件本身被拒绝。
        write_jsonl(self.path / "model-calls.jsonl", [model_call_row("call-1")])
        write_jsonl(self.path / "context.jsonl", [context_row("call-1")])
        write_jsonl(self.path / "tool-calls.jsonl", [tool_call_row("action-1")])
        (self.path / "model-calls.jsonl").write_text(json.dumps(model_call_row("call-1", outcome="bad")) + "\n")
        fresh = AgentContext()
        agent.populate_context_post_run(fresh)
        statuses = fresh.metadata["lazygoal"]["diagnostics"]
        self.assertEqual(statuses["model-calls.jsonl"], {"status": "gap", "reason": "invalid"})
        self.assertEqual(statuses["context.jsonl"], {"status": "ok"})
        self.assertEqual(statuses["tool-calls.jsonl"], {"status": "ok"})
        self.assertFalse((self.path / "model-calls.jsonl").exists())
        self.assertTrue((self.path / "context.jsonl").is_file())
        self.assertEqual(fresh.n_input_tokens, 100)

    def test_required_artifacts_still_reject_with_valid_diagnostics(self):
        agent, _, _ = self.report_setup()
        write_jsonl(self.path / "model-calls.jsonl", [model_call_row("call-1")])
        write_jsonl(self.path / "context.jsonl", [context_row("call-1")])
        write_jsonl(self.path / "tool-calls.jsonl", [tool_call_row("action-1")])
        (self.path / "trajectory.jsonl").unlink()
        context = AgentContext()
        with self.assertRaises(Blocked):
            agent.populate_context_post_run(context)
        self.assertIsNone(context.metadata)
        self.assertIsNone(context.n_input_tokens)
        (self.path / "trajectory.jsonl").write_text('{"type":"tool_started"}\n')
        data = agent.summary
        (self.path / "result.json").write_text(json.dumps({**data, "goalId": GOAL_ID, "steps": 99}))
        with self.assertRaises(Blocked):
            agent.populate_context_post_run(AgentContext())

    def test_single_task_report_shows_growth_anomalies_gaps_and_score(self):
        root = self.path / "task"
        root.mkdir()
        artifact = SimpleNamespace(manifest={"commit": "c" * 40}, digest="d" * 64)
        acceptance = run.Acceptance(root, artifact, "sha256:" + "b" * 64, self.spec, self.spec.tasks[0], self.path)
        live_dir = root / LIVE / "live-trial" / "agent"
        live_dir.mkdir(parents=True)
        acceptance.trial_names[LIVE] = "live-trial"
        acceptance.scores[LIVE] = 0
        write_jsonl(live_dir / "model-calls.jsonl", [
            model_call_row("call-1"), model_call_row("call-2"),
            model_call_row("call-anomaly-3", outcome="unresolved", endedAt=None, usageSource=None,
                           inputTokens=None, cachedInputTokens=None, outputTokens=None, gap=True,
                           requestDurationMs=None, decodeDurationMs=None),
        ])
        write_jsonl(live_dir / "context.jsonl", [
            context_row("call-1"),
            context_row("call-2", total=450,
                        parts={"systemPrompt": 10, "toolDefinitions": 20, "currentTask": 30,
                               "historyMessages": 20, "toolObservations": 350, "other": 20}),
            context_row("call-3", truncation=None),
        ])
        write_jsonl(live_dir / "tool-calls.jsonl", [
            tool_call_row("action-1", durationMs=500, endedAt="2026-01-01T00:00:00.500Z"),
            tool_call_row("action-2", sequenceStart=9, sequenceEnd=12, durationMs=250,
                          endedAt="2026-01-01T00:00:00.250Z", attempts=2, outcome="failure",
                          errorCode="INVALID_TOOL_INPUT"),
        ])
        usage = {"coverage": "partial", "reportedCalls": 2, "missingCalls": 1,
                 "cacheMeasuredCalls": 2, "inputTokens": 300, "cachedInputTokens": 50, "outputTokens": 30}
        live_facts = facts(model=MODEL, runId=RUN_ID, usage=usage, toolCalls=2, steps=4, elapsedMs=1500,
                           status="failed", runStatus="failed", reason="INVALID_AGENT_DECISION",
                           decisionEvidence={"committed": 2, "repairFeedback": 1},
                           modelAdapter={"attempts": 4, "completed": 1, "omittedFailures": 1, "failures": [
                               {"attempt": 3, "code": "CHAT_STREAM_DUPLICATE_FINISH_REASON"},
                               {"attempt": 4, "code": "CHAT_STREAM_LENGTH",
                                "usage": {"inputTokens": 1234, "outputTokens": 4096}},
                           ]},
                           diagnostics={name: {"status": "ok"} for name in DIAGNOSTIC_FILES})
        acceptance.rows.append((LIVE, "有效 0 分，未解决", live_facts))
        offline_dir = root / OFFLINE / "offline-trial" / "agent"
        offline_dir.mkdir(parents=True)
        acceptance.trial_names[OFFLINE] = "offline-trial"
        acceptance.scores[OFFLINE] = 0
        (offline_dir / "model-calls.jsonl").write_text(json.dumps(model_call_row("call-x",
            callId="gap-canary")) + "\n")
        (offline_dir / "tool-calls.jsonl").write_text("")
        offline_facts = facts(model=OFFLINE, runId=RUN_ID, usage=usage, diagnostics={
            "model-calls.jsonl": {"status": "gap", "reason": "malformed"},
            "context.jsonl": {"status": "gap", "reason": "oversize"},
            "tool-calls.jsonl": {"status": "ok"}})
        acceptance.rows.append((OFFLINE, "接线通过，不计能力分", offline_facts))
        acceptance.report(True)
        page = (root / "report.html").read_text()
        live_section = page[page.index('data-stage="live"'):page.index('data-stage="offline"')]
        self.assertIn("CLI 终态：failed（Run failed，原因 INVALID_AGENT_DECISION）", live_section)
        self.assertIn("模型适配器异常（CLI 本地尝试序号）", live_section)
        self.assertIn("#3 CHAT_STREAM_DUPLICATE_FINISH_REASON", live_section)
        self.assertIn("#4 CHAT_STREAM_LENGTH", live_section)
        self.assertIn("另有 1 条未保留", live_section)
        self.assertIn("完整模型响应 1 · 已提交决策 2 · 纠错反馈 1", live_section)
        self.assertIn("失败响应单列用量：实报 1 次 · 输入 1234 · 输出 4096 · 未知 2 次", live_section)
        self.assertNotIn("输出 4126", live_section)
        self.assertIn("未知（缺少有效适配器记录）", page)
        self.assertIn("验证器得分：0", live_section)
        self.assertIn("有效 0 分，未解决", live_section)
        self.assertIn("调用 3 次", live_section)
        self.assertIn("用量覆盖 partial", live_section)
        self.assertIn("输入 300", live_section)
        self.assertIn("工具观察 +250", live_section)
        self.assertIn("总数 +250", live_section)
        self.assertIn("不可比较（压缩或截断状态未知）", live_section)
        self.assertIn("模型调用异常", live_section)
        self.assertIn("call-anomaly-3:unresolved+gap", live_section)
        self.assertIn("工具动作 2 次", live_section)
        self.assertIn("已知耗时合计 750 毫秒", live_section)
        self.assertIn("action-2", live_section)
        self.assertIn("INVALID_TOOL_INPUT", live_section)
        self.assertIn("9–12", live_section)
        self.assertIn("环境异常：无", live_section)
        self.assertIn("缺口（malformed）", page)
        self.assertIn("缺口（oversize）", page)
        self.assertIn("不视为无调用", page)
        self.assertIn("不视为无增长", page)
        self.assertNotIn("gap-canary", page)

    def test_host_validates_diagnostics_does_not_mutate_requests(self):
        agent, _, _ = self.report_setup()
        write_jsonl(self.path / "model-calls.jsonl", [model_call_row("call-1")])
        write_jsonl(self.path / "context.jsonl", [context_row("call-1")])
        write_jsonl(self.path / "tool-calls.jsonl", [tool_call_row("action-1")])
        agent.populate_context_post_run(AgentContext())
        self.assertEqual(agent.requests, 4)
        self.assertFalse((self.path / "context.jsonl").is_symlink())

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
                    result.agent_result.metadata["lazygoal"].update(
                        status="timeout", runStatus="cancelled", reason="timeout", modelRequests=3,
                        finalization={"status": "cancelled", "terminationReason": "user_interrupt"})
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

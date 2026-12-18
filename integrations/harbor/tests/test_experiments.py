"""本机实验控制、证据复用和只读原生 Viewer 的离线回归。"""

import asyncio
import json
import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

from fastapi.testclient import TestClient
from harbor.models.job.result import JobResult
from harbor.models.task.id import LocalTaskId
from harbor.models.trajectories import Trajectory
from harbor.models.trial.config import TrialConfig
from harbor.models.trial.result import TrialResult

import run
from atif import export_trajectory
from experiment import TB, parse_args
from isolated import LazyGoalEnvironmentError
from lifecycle import cached_control, control_path, lock_run, result_hash, write_json
from viewer import create_viewer
from viewer_jobs import publish_experiment


class Experiments(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.reports = Path(tmp.name) / "runs"
        self.spec, _ = parse_args(["--dataset", TB, "--task", "regex-log", "--task", "cancel-async-tasks"])
        self.root = run.create_experiment(self.reports, self.spec, False, "a" * 64)

    def test_controls_bind_images_and_recheck_original_evidence(self):
        image = "sha256:" + "b" * 64
        inputs = dict(task="regex-log", images=[image, "verifier"])
        path = control_path(self.reports, inputs, "nop", "old")
        self.assertEqual(path, control_path(self.reports, inputs, "nop", "new"))
        self.assertNotEqual(path, control_path(self.reports, dict(inputs, images=[image, "other"]), "nop", "old"))
        self.assertNotEqual(control_path(self.reports, inputs, "offline", "old"),
                            control_path(self.reports, inputs, "offline", "new"))
        result = self.root / "regex-log/nop/trial/result.json"
        write_json(result, {"reward": 0})
        row = dict(source=self.root.name, key=path.stem, stage="nop", trial="trial", attempt=1,
                   result_sha256=result_hash(result), fingerprint=["dataset", "checksum", image, "/app", None])
        write_json(path, row)
        self.assertEqual(cached_control(path, inputs, "nop", None), row)
        self.assertIsNone(cached_control(path, inputs, "oracle", None))
        write_json(result, {"reward": 1})
        self.assertIsNone(cached_control(path, inputs, "nop", None))
        result.unlink()
        self.assertIsNone(cached_control(path, inputs, "nop", None))

    def test_resume_skips_settled_results_and_keeps_attempts(self):
        with lock_run(self.root):
            with self.assertRaises(LazyGoalEnvironmentError), lock_run(self.root):
                self.fail("Second lock unexpectedly succeeded")
        first = self.root / self.spec.tasks[0]
        second = self.root / self.spec.tasks[1]
        write_json(first / "state.json", {"status": "scored", "reward": 0, "attempt": 1})
        write_json(second / "state.json", {"status": "running", "reward": None, "attempt": 1})
        write_json(second / "attempt.json", {"attempt": 1})
        with self.assertRaises(LazyGoalEnvironmentError):
            asyncio.run(run.schedule(self.root, self.spec, self.reports, None, None, 1, False))
        summary = json.loads((self.root / "summary.json").read_text())
        self.assertEqual(summary[first.name]["status"], "scored")
        self.assertEqual(summary[second.name]["attempt"], 2)
        self.assertEqual(summary[second.name]["status"], "unscored")
        self.assertTrue((second / "attempts/2/attempt.json").is_file())
        self.assertEqual(json.loads((second / "attempt.json").read_text()), {"attempt": 1})

    def write_stage(self, root, task, stage, status, reward, trial_reward):
        write_json(root / task / "state.json", {"status": status, "reward": reward, "attempt": 1})
        stage_dir = root / task / stage
        config = run.config_for(stage, root / task, self.spec, task, root / "task-source")
        write_json(stage_dir / "config.json", config.model_dump(mode="json"))
        trial_dir = stage_dir / "trial-1"
        trial_dir.mkdir(parents=True, exist_ok=True)
        trial_config = TrialConfig(task={"path": root / "task-source"}, trial_name="trial-1")
        trial = TrialResult.model_validate({
            "task_name": task, "trial_name": "trial-1", "trial_uri": trial_dir.as_uri(),
            "task_id": LocalTaskId(path=root / "task-source"), "task_checksum": "f" * 64,
            "config": trial_config.model_dump(mode="json"),
            "agent_info": {"name": "lazygoal", "version": "test"},
            "agent_result": {}, "verifier_result": {"rewards": {"reward": trial_reward}},
            "started_at": "2026-01-01T00:00:00Z", "finished_at": "2026-01-01T00:00:01Z",
        })
        write_json(trial_dir / "result.json", trial.model_dump(mode="json"))

    def test_publish_creates_readable_live_and_offline_jobs(self):
        jobs = self.reports.parent / "viewer-jobs"
        jobs.mkdir()
        task = self.spec.tasks[0]
        self.write_stage(self.root, task, "offline", "controls_passed", None, 0)
        offline_name = publish_experiment(self.root, jobs)
        self.assertIn("terminal-bench-2.0", offline_name)
        self.assertIn(self.root.name, offline_name)
        self.assertTrue(offline_name.endswith("-offline"))
        offline = JobResult.model_validate_json((jobs / offline_name / "result.json").read_bytes())
        self.assertEqual(offline.n_total_trials, 1)
        self.assertTrue((jobs / offline_name / "trial-1/result.json").is_file())
        self.assertTrue(os.path.samefile(jobs / offline_name / "trial-1/result.json",
                                         self.root / task / "offline/trial-1/result.json"))
        live_root = run.create_experiment(self.reports, self.spec, True, "a" * 64)
        self.write_stage(live_root, task, "live", "scored", 1, 1)
        live_name = publish_experiment(live_root, jobs)
        self.assertIn(live_root.name, live_name)
        self.assertTrue(live_name.endswith("-live"))
        live = JobResult.model_validate_json((jobs / live_name / "result.json").read_bytes())
        self.assertNotEqual(live.id, offline.id)

    def test_viewer_serves_read_only_native_pages_and_publishes_existing_runs(self):
        self.write_stage(self.root, self.spec.tasks[0], "offline", "controls_passed", None, 0)
        storage = SimpleNamespace(reports=lambda: self.reports, project_id="test")
        origin = "http://127.0.0.1"
        with TestClient(create_viewer(storage), base_url=origin) as client:
            native = client.get("/")
            self.assertEqual(native.status_code, 200)
            self.assertNotIn("/lazygoal/entry.js", native.text)
            self.assertNotIn("/bench", native.text)
            self.assertEqual(client.get("/bench").status_code, 200)
            self.assertEqual(client.get("/api/lazygoal/runs").status_code, 404)
            self.assertEqual(client.post("/api/run", json={}).status_code, 403)
            self.assertEqual(client.post("/api/jobs/example/upload", json={}).status_code, 403)
            payload = client.get("/api/jobs").json()
            self.assertEqual(payload["total"], 1)
            self.assertIn(self.root.name, payload["items"][0]["name"])
            self.assertTrue(payload["items"][0]["name"].endswith("-offline"))
        with TestClient(create_viewer(storage), base_url="http://example.org") as remote:
            self.assertEqual(remote.get("/").status_code, 403)

    def test_pause_marks_running_experiment(self):
        with lock_run(self.root):
            run.pause(self.reports, self.root.name)
            self.assertTrue((self.root / "stop").is_file())
        with self.assertRaises(LazyGoalEnvironmentError):
            run.pause(self.reports, self.root.name)

    def test_trajectory_maps_each_batched_tool_result_to_its_own_call(self):
        def call(key):
            return dict(type="tool_call", callId=key, toolId="read_file", argumentsJson=json.dumps({"path": key}))

        events = [dict(type="model_response_received", modelCallId="model",
                       message={"blocks": [dict(type="text", text="Inspect"), call("a"), call("b")]})]
        for key in ("a", "b"):
            events.append(dict(type="action_staged", action={"actionId": key, "toolId": "read_file",
                                                            "input": {"path": key}}))
            events.append(dict(type="observation_recorded", actionId=key, observation={"output": key}))
        with (self.root / "trajectory.jsonl").open("w") as stream:
            for n, payload in enumerate(events, 1):
                print(json.dumps(dict(sequence=n, occurredAt="2026-12-18T00:00:00Z",
                                      eventType=payload["type"], payload=payload)), file=stream)
        export_trajectory(self.root, "Inspect files", dict(model="fixture", runId="run", status="completed",
                                                           reason="completed"), "commit")
        trace = Trajectory.model_validate_json((self.root / "trajectory.json").read_bytes())
        self.assertEqual(trace.steps[-1].message, "Inspect")
        self.assertEqual((self.root / "trajectory.json").stat().st_mode & 0o777, 0o600)
        self.assertEqual([(r.source_call_id, json.loads(r.content)["output"])
                          for r in trace.steps[-1].observation.results], [("a", "a"), ("b", "b")])

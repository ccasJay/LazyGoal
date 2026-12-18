"""本机实验控制、证据复用和原生 Viewer 的离线回归。"""

import asyncio
import json
import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

from fastapi.testclient import TestClient
from harbor.models.trajectories import Trajectory

import run
from atif import export_trajectory
from experiment import TB, parse_args
from isolated import LazyGoalEnvironmentError
from lifecycle import cached_control, control_path, lock_run, result_hash, write_json
from viewer import create_viewer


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

    def test_only_local_explicit_launch_and_resume_can_start_workers(self):
        storage = SimpleNamespace(reports=lambda: self.reports, project_id="test", artifact=lambda: (None, "a" * 64))
        app = create_viewer(storage)
        origin = "http://127.0.0.1"
        headers = {"origin": origin, "x-lazygoal": "viewer"}
        url = "/api/lazygoal/runs"
        payload = {"experiment": self.spec.model_dump(), "live": False}
        with TestClient(app, base_url=origin) as client, patch("viewer.subprocess.Popen") as start:
            self.assertEqual(client.get("/bench").status_code, 200)
            self.assertIn("/lazygoal/entry.js", client.get("/").text)
            self.assertEqual(client.post(url, json=payload).status_code, 403)
            self.assertEqual(client.post(url, headers=dict(headers, origin="https://example.org"), json=payload).status_code, 403)
            self.assertEqual(client.post(url, headers=headers, json={"experiment": payload["experiment"]}).status_code, 422)
            self.assertEqual(client.post("/api/run", headers=headers, json={}).status_code, 403)
            start.assert_not_called()
            with patch("viewer.resolve_upstream") as resolve:
                res = client.post(url, headers=headers, json=payload)
                resolve.assert_not_called()
            self.assertEqual(res.status_code, 200)
            command = start.call_args.args[0]
            self.assertNotIn("--live", command)
            self.assertIn(res.json()["id"], command)
            root = self.reports / res.json()["id"]
            with lock_run(root):
                self.assertEqual(client.post(url + "/" + root.name + "/pause", headers=headers).status_code, 200)
                self.assertTrue((root / "stop").exists())
            with TestClient(create_viewer(storage), base_url=origin) as restarted:
                res = restarted.post(url + "/" + root.name + "/resume", headers=headers, json={"live": False})
                self.assertEqual(res.json(), {"id": root.name})

    def test_live_resume_requires_unchanged_configuration_and_explicit_authorization(self):
        storage = SimpleNamespace(reports=lambda: self.reports, project_id="test", artifact=lambda: (None, "a" * 64))
        root = run.create_experiment(self.reports, self.spec, True, "a" * 64)
        origin = "http://127.0.0.1"
        headers = {"origin": origin, "x-lazygoal": "viewer"}
        url = "/api/lazygoal/runs/" + root.name + "/resume"
        with TestClient(create_viewer(storage), base_url=origin) as client, patch("viewer.subprocess.Popen") as start:
            self.assertEqual(client.post(url, json={"live": False}, headers=headers).status_code, 400)
            write_json(root / "experiment.json", dict(self.spec.model_dump(), max_requests=1))
            with patch("viewer.resolve_upstream"):
                self.assertEqual(client.post(url, json={"live": True}, headers=headers).status_code, 400)
            start.assert_not_called()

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

from __future__ import annotations

import json
import shlex
import shutil
import tempfile
import unittest
from pathlib import Path

from lazygoal_gepa import (
    LazyGoalEvaluationExample,
    LazyGoalGEPAAdapter,
    LazyGoalGEPAConfig,
    PromptEvaluationInfrastructureError,
)
from lazygoal_gepa.protocol import parse_run_request

REPO_ROOT = Path(__file__).resolve().parents[3]
TASKSET = REPO_ROOT / "prompt-evaluation/tasksets/decide-smoke.json"
FIXTURE = REPO_ROOT / "prompt-evaluation/engine/test/fixture-evaluator.ts"


class NeutralTasksetTests(unittest.TestCase):
    def test_gepa_consumes_real_offline_scores_without_opening_holdout(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            executable = root / "fixture"
            node = shutil.which("node")
            self.assertIsNotNone(node, "The shared offline fixture requires Node")
            assert node is not None
            executable.write_text(
                "#!/bin/sh\n"
                f"cd {shlex.quote(str(REPO_ROOT))}\n"
                f'exec {shlex.quote(node)} --import tsx {shlex.quote(str(FIXTURE))} "$@"\n',
                encoding="utf-8",
            )
            executable.chmod(0o700)

            taskset = json.loads(TASKSET.read_text(encoding="utf-8"))
            suite = taskset["benchmark"]
            subsets = {"train": [], "validation": []}
            for row in taskset["tasks"]:
                if row["partition"] == "holdout":
                    continue
                task_id = row["taskId"]
                path = root / f"{task_id}.json"
                path.write_text(json.dumps({"benchmark": suite, "tasks": [row]}), encoding="utf-8")
                subsets[row["partition"]].append(
                    {"sampleId": task_id, "taskId": task_id, "manifestPath": str(path)}
                )

            request = parse_run_request({
                "protocol": "gepa-run@1",
                "benchmark": suite,
                "trainset": subsets["train"],
                "valset": subsets["validation"],
                "maxMetricCalls": 4,
            }, check_manifests=True)
            bridge = LazyGoalGEPAAdapter(LazyGoalGEPAConfig(
                benchmark_id=suite,
                base_profile_id=suite,
                model_config_id="offline",
                model_id="scripted",
                output_directory=root / "output",
                lazygoal_executable=executable,
            ))
            batch = [
                LazyGoalEvaluationExample(sample.sample_id, suite, sample.task_id, Path(sample.manifest_path))
                for sample in request.trainset
            ]
            baseline = {"system_prompt": "Report an outcome.", "instruction_000": "Use an allowed action."}
            candidate = {**baseline, "system_prompt": "Verify the current state before reporting an outcome."}
            self.assertEqual(bridge.evaluate(batch, baseline).scores, [0.0, 0.0])
            evaluated = bridge.evaluate(batch, candidate, capture_traces=True)
            self.assertEqual(evaluated.scores, [1.0, 1.0])
            self.assertEqual([row.task_id for row in evaluated.outputs], [row.task_id for row in request.trainset])
            self.assertTrue(all(row.domain_result["scope"] == "single_decide_step" for row in evaluated.outputs))
            self.assertIsNotNone(evaluated.trajectories)
            self.assertFalse((root / "complete.json").exists())
            with self.assertRaises(PromptEvaluationInfrastructureError):
                bridge.evaluate(batch[:1], {**candidate, "system_prompt": "OFFLINE_FIXTURE_UNAVAILABLE"})

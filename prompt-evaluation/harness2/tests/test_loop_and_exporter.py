from __future__ import annotations

import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from lazygoal_harness2.loop import Harness2Controller, SubprocessPromptEvalBridge
from lazygoal_harness2.models import (
    CandidateEvaluationSummary,
    Harness2Candidate,
    Harness2RunRequest,
    TaskRuntimeSummary,
)
from lazygoal_harness2.workspace import HarnessWorkspace, MUTABLE_TEMPLATE_SOURCE_PATHS

REPO_ROOT = Path(__file__).resolve().parents[3]
TASKSET = REPO_ROOT / "prompt-evaluation/tasksets/decide-smoke.json"
PARTITIONS = {
    part: [row["taskId"] for row in json.loads(TASKSET.read_text())["tasks"] if row["partition"] == part]
    for part in ("train", "validation", "holdout")
}
BENCHMARK = {
    "id": "lazygoal-decide",
    "manifestPath": str(TASKSET),
    "trainTaskIds": PARTITIONS["train"],
    "validationTaskIds": PARTITIONS["validation"],
    "holdoutTaskIds": PARTITIONS["holdout"],
}


class FakeEvalBridge:
    def evaluate(
        self,
        *,
        candidate: Harness2Candidate,
        request: Harness2RunRequest,
        task_ids: tuple[str, ...],
        output_dir: Path,
    ) -> CandidateEvaluationSummary:
        has_invariant = "run-mode@1" in candidate.template_overrides
        has_domain = "pytest" in " ".join(candidate.instructions)
        if has_invariant and has_domain:
            score = 1.0
            repairs = 0
            tool_faults = 0
            zero_fault = True
            faults = ()
        elif has_invariant:
            score = 0.8
            repairs = 0
            tool_faults = 1
            zero_fault = False
            faults = (
                {
                    "sequence": 3,
                    "category": "tool",
                    "code": "TARGET_NOT_FOUND",
                    "origin": "edit_file",
                    "message": "oldText not matched",
                },
            )
        elif has_domain:
            score = 0.75
            repairs = 1
            tool_faults = 0
            zero_fault = False
            faults = (
                {
                    "sequence": 1,
                    "category": "repair",
                    "code": "INVALID_AGENT_DECISION",
                    "origin": "decision_semantics",
                    "message": "Missing stage",
                },
            )
        else:
            score = 0.45
            repairs = 1
            tool_faults = 1
            zero_fault = False
            faults = (
                {
                    "sequence": 1,
                    "category": "repair",
                    "code": "INVALID_AGENT_DECISION",
                    "origin": "decision_semantics",
                    "message": "Missing stage",
                },
                {
                    "sequence": 3,
                    "category": "tool",
                    "code": "TARGET_NOT_FOUND",
                    "origin": "edit_file",
                    "message": "oldText not matched",
                },
            )

        tasks = {
            tid: TaskRuntimeSummary(
                task_id=tid,
                status="passed" if zero_fault else "failed",
                zero_fault_pass=zero_fault,
                runtime_score=score,
                call_error_rate=0.0 if zero_fault else 0.25,
                repair_count=repairs,
                stage_rejection_count=0,
                tool_fault_count=tool_faults,
                terminal_fault_count=0,
                has_non_empty_patch=True,
                has_verification_bash_call=True,
                faults=faults,
                committed_events=(
                    {"sequence": 1, "payload": {"type": "model_response_received"}},
                ),
            )
            for tid in task_ids
        }
        return CandidateEvaluationSummary(
            evaluation_id=f"eval-{candidate.candidate_id}",
            candidate_id=candidate.candidate_id,
            mean_runtime_score=score,
            zero_fault_pass_rate=1.0 if zero_fault else 0.0,
            total_fault_count=repairs + tool_faults,
            repair_count=repairs,
            stage_rejection_count=0,
            tool_fault_count=tool_faults,
            terminal_fault_count=0,
            tasks=tasks,
        )


class FakeReflectionBridge:
    def __init__(self, workspace: HarnessWorkspace) -> None:
        self.workspace = workspace

    def generate(self, *, config_id: str, model_id: str, prompt: str) -> str:
        base_run_mode = self.workspace.base_templates["run-mode@1"]
        updated_run_mode = base_run_mode + "\nAlways ensure a Run stage is active before tool actions.\n"
        updated_instructions = [
            *self.workspace.base_profile["instructions"],
            "Read surrounding lines before edit_file and run pytest verification with bash before completion.",
        ]
        if "Composer agent" in prompt:
            return json.dumps(
                {
                    "hypothesis": "Combine invariant run-mode stage rule with domain read-before-edit & pytest rule",
                    "templateEdits": {"run-mode@1": updated_run_mode},
                    "systemPrompt": self.workspace.base_profile["systemPrompt"],
                    "instructions": updated_instructions,
                }
            )
        return json.dumps(
            {
                "proposals": [
                    {
                        "scope": "invariant",
                        "hypothesis": "Clarify run stage requirement in run-mode@1",
                        "targetFaultCodes": ["INVALID_AGENT_DECISION"],
                        "templateEdits": {"run-mode@1": updated_run_mode},
                    },
                    {
                        "scope": "domain",
                        "hypothesis": "Inspect target lines before edit_file and run pytest",
                        "targetFaultCodes": ["TARGET_NOT_FOUND"],
                        "instructions": updated_instructions,
                    },
                ]
            }
        )


class TestHarness2LoopAndExporter(unittest.TestCase):
    def test_propose_probe_compose_promotes_composed_candidate_and_exports_git_patch(self) -> None:
        ws = HarnessWorkspace(REPO_ROOT)
        with tempfile.TemporaryDirectory() as tmp:
            tmp_root = Path(tmp)
            runs_dir = tmp_root / "runs"
            req_path = tmp_root / "request.json"
            req_path.write_text(
                json.dumps(
                    {
                        "protocol": "lazygoal-harness2-run@1",
                        "runId": "h2-test-run",
                        "benchmark": BENCHMARK,
                        "agentModel": {"configId": "default", "modelId": "test-agent"},
                        "editorModel": {"configId": "default", "modelId": "test-editor"},
                        "budget": {
                            "maxIterations": 1,
                            "proposalsPerIteration": 2,
                            "maxConcurrency": 1,
                        },
                    }
                ),
                encoding="utf-8",
            )

            controller = Harness2Controller(
                workspace_root=REPO_ROOT,
                runs_dir=runs_dir,
                eval_bridge=FakeEvalBridge(),
                reflection_bridge=FakeReflectionBridge(ws),
            )

            preflight = controller.preflight(req_path)
            self.assertTrue(preflight["ok"])

            report = controller.start(req_path, foreground=True)
            self.assertEqual(report["lifecycleStatus"], "completed")
            self.assertAlmostEqual(report["baselineScore"], 0.45)
            self.assertAlmostEqual(report["bestScore"], 1.0)
            self.assertEqual(report["overriddenTemplateIds"], ["run-mode@1"])
            self.assertEqual(report["librarySize"], 2)
            self.assertEqual(controller.status("h2-test-run")["lifecycleStatus"], "completed")
            self.assertEqual(controller.report("h2-test-run"), report)

            exports = report["exports"]
            patch_path = Path(exports["promptBundlePatchPath"])
            self.assertTrue(patch_path.is_file())
            patch_text = patch_path.read_text(encoding="utf-8")
            self.assertIn("diff --git a/packages/prompt-bundle/src/prompting/run-mode@1.njk", patch_text)
            self.assertIn("+Always ensure a Run stage is active before tool actions.", patch_text)

            fixture_repo = tmp_root / "apply-fixture"
            fixture_repo.mkdir()
            for relative in MUTABLE_TEMPLATE_SOURCE_PATHS.values():
                template = fixture_repo / relative
                template.parent.mkdir(parents=True, exist_ok=True)
                template.write_bytes((REPO_ROOT / relative).read_bytes())
            subprocess.run(["git", "init", "-q", str(fixture_repo)], check=True)
            subprocess.run(["git", "-C", str(fixture_repo), "add", "."], check=True)
            subprocess.run(
                ["git", "-C", str(fixture_repo), "-c", "user.name=Fixture", "-c",
                 "user.email=fixture@example.invalid", "commit", "-qm", "template baseline"], check=True,
            )
            worktree = tmp_root / "apply-worktree"
            subprocess.run(
                ["git", "-C", str(fixture_repo), "worktree", "add", "--quiet", "--detach", str(worktree)],
                check=True,
            )
            apply_controller = Harness2Controller(workspace_root=worktree, runs_dir=runs_dir)
            # The exporter reports the resolved path, even when the user supplies a directory alias.
            profile_dir = tmp_root.resolve() / "explicit-profile-destination"
            profile_dir.mkdir()
            profile_alias = tmp_root / "profile-alias"
            profile_alias.symlink_to(profile_dir, target_is_directory=True)
            profile_output = profile_alias / "explicit-profile.json"
            canonical_output = profile_dir / profile_output.name
            applied = apply_controller.apply("h2-test-run", profile_output_path=profile_output)
            self.assertEqual(applied["appliedTemplates"], ["run-mode@1"])
            self.assertEqual(applied["writtenProfilePath"], str(canonical_output))
            self.assertEqual(canonical_output.read_bytes(), Path(exports["bestProfilePath"]).read_bytes())
            relative = MUTABLE_TEMPLATE_SOURCE_PATHS["run-mode@1"]
            self.assertIn("Always ensure a Run stage is active", (worktree / relative).read_text())
            self.assertEqual((fixture_repo / relative).read_bytes(), (REPO_ROOT / relative).read_bytes())

    def test_explicit_partitions_and_real_offline_evaluator(self) -> None:
        request_payload = {
            "benchmark": BENCHMARK,
            "agentModel": {"configId": "offline", "modelId": "scripted"},
        }
        for key, values in (
            ("validationTaskIds", []),
            ("holdoutTaskIds", PARTITIONS["train"]),
            ("trainTaskIds", ["inspect", "inspect"]),
        ):
            with self.subTest(key=key, values=values), self.assertRaises(ValueError):
                Harness2RunRequest.from_dict({**request_payload, "benchmark": {**BENCHMARK, key: values}})

        request = Harness2RunRequest.from_dict(request_payload)
        workspace = HarnessWorkspace(REPO_ROOT)
        baseline = workspace.create_baseline_candidate()
        candidate = Harness2Candidate(
            candidate_id=baseline.candidate_id,
            base_profile_id=baseline.base_profile_id,
            system_prompt="Verify the current state before reporting an outcome.",
            instructions=baseline.instructions,
        )
        actual_run = subprocess.run
        invocation_count = 0

        def run_fixture(command, **kwargs):
            nonlocal invocation_count
            invocation_count += 1
            self.assertEqual(command[2:5], ["eval", "prompt", "--request"])
            fixture = REPO_ROOT / "prompt-evaluation/engine/test/fixture-evaluator.ts"
            return actual_run(["node", "--import", "tsx", str(fixture), *command[2:]], **kwargs)

        bridge = SubprocessPromptEvalBridge(REPO_ROOT)
        with tempfile.TemporaryDirectory() as tmp, patch("lazygoal_harness2.loop.subprocess.run", side_effect=run_fixture):
            output = Path(tmp)
            scores = [
                bridge.evaluate(candidate=value, request=request, task_ids=request.validation_task_ids,
                                output_dir=output / label)
                for label, value in (("baseline", baseline), ("candidate", candidate))
            ]
            self.assertEqual([score.mean_runtime_score for score in scores], [0.0, 1.0])
            self.assertEqual([score.zero_fault_pass_rate for score in scores], [0.0, 0.0])
            self.assertTrue(all(tuple(score.tasks) == request.validation_task_ids for score in scores))
            for malformed in (
                {**BENCHMARK, "trainTaskIds": ["unknown", "verify-change"]},
                {**BENCHMARK, "trainTaskIds": ["inspect"]},
            ):
                other = Harness2RunRequest.from_dict({**request_payload, "benchmark": malformed})
                with self.assertRaises(ValueError):
                    bridge.evaluate(candidate=baseline, request=other, task_ids=other.train_task_ids,
                                    output_dir=output / "invalid")
            self.assertEqual(invocation_count, 2)

    def test_parallel_mode_execution_with_concurrency(self) -> None:
        ws = HarnessWorkspace(REPO_ROOT)
        with tempfile.TemporaryDirectory() as tmp:
            tmp_root = Path(tmp)
            runs_dir = tmp_root / "runs"
            req_path = tmp_root / "request.json"
            req_path.write_text(
                json.dumps(
                    {
                        "protocol": "lazygoal-harness2-run@1",
                        "runId": "h2-test-parallel",
                        "mode": "parallel",
                        "benchmark": BENCHMARK,
                        "agentModel": {"configId": "default", "modelId": "test-agent"},
                        "editorModel": {"configId": "default", "modelId": "test-editor"},
                        "budget": {
                            "maxIterations": 1,
                            "proposalsPerIteration": 2,
                            "maxConcurrency": 2,
                        },
                    }
                ),
                encoding="utf-8",
            )

            controller = Harness2Controller(
                workspace_root=REPO_ROOT,
                runs_dir=runs_dir,
                eval_bridge=FakeEvalBridge(),
                reflection_bridge=FakeReflectionBridge(ws),
            )

            report = controller.start(req_path, mode="parallel", concurrency=2, foreground=True)
            self.assertEqual(report["lifecycleStatus"], "completed")
            self.assertAlmostEqual(report["bestScore"], 1.0)

    def test_initial_candidate_as_baseline(self) -> None:
        ws = HarnessWorkspace(REPO_ROOT)
        with tempfile.TemporaryDirectory() as tmp:
            tmp_root = Path(tmp)
            runs_dir = tmp_root / "runs"
            req_path = tmp_root / "request.json"
            initial_cand = Harness2Candidate(
                candidate_id="cand-custom-seed",
                base_profile_id="lazygoal-decide",
                system_prompt="Custom system prompt",
                instructions=("Custom instruction 1",),
                template_overrides={"run-mode@1": "Custom run-mode template"},
            )
            req_path.write_text(
                json.dumps(
                    {
                        "protocol": "lazygoal-harness2-run@1",
                        "runId": "h2-test-initial-cand",
                        "mode": "sequential",
                        "benchmark": BENCHMARK,
                        "agentModel": {"configId": "default", "modelId": "test-agent"},
                        "editorModel": {"configId": "default", "modelId": "test-editor"},
                        "initialCandidate": initial_cand.to_dict(),
                        "budget": {
                            "maxIterations": 1,
                            "proposalsPerIteration": 1,
                        },
                    }
                ),
                encoding="utf-8",
            )

            controller = Harness2Controller(
                workspace_root=REPO_ROOT,
                runs_dir=runs_dir,
                eval_bridge=FakeEvalBridge(),
                reflection_bridge=FakeReflectionBridge(ws),
            )

            preflight = controller.preflight(req_path)
            self.assertEqual(preflight["baselineCandidateId"], "cand-custom-seed")

            report = controller.start(req_path, foreground=True)
            self.assertEqual(report["lifecycleStatus"], "completed")
            self.assertAlmostEqual(report["baselineScore"], 0.8)

    def test_framework_edits_preserved_and_exported(self) -> None:
        cand = Harness2Candidate(
            candidate_id="cand-fw-1",
            base_profile_id="lazygoal-decide",
            system_prompt="sys",
            instructions=("inst",),
            framework_edits=(
                {
                    "package": "packages/tools",
                    "file": "packages/tools/src/read-file.ts",
                    "description": "Auto-swap startLine and endLine",
                },
            ),
        )
        as_dict = cand.to_dict()
        self.assertEqual(len(as_dict["frameworkEdits"]), 1)
        reconstructed = Harness2Candidate.from_dict(as_dict)
        self.assertEqual(reconstructed.framework_edits, cand.framework_edits)


if __name__ == "__main__":
    unittest.main()

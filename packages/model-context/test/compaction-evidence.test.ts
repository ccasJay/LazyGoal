import assert from "node:assert/strict";
import { test } from "node:test";
import { allocateImmutableEvent, type TrajectoryEvent, type TrajectoryEventDraft } from "../../runtime/src/index";
import { projectCompactionEvidence } from "../src/compaction-evidence";

function event(sequence: number, payload: TrajectoryEventDraft["payload"]): TrajectoryEvent {
    return allocateImmutableEvent({
        goalId: "goal-1", runId: "run-1", phase: "executing", executionUnitId: `unit-${sequence}`,
        eventType: payload.type, payload,
    } as TrajectoryEventDraft, sequence) as TrajectoryEvent;
}

test("压缩证据保留最近文件版本、实际检查和失败，并标记后续修改", () => {
    const started = event(1, { type: "tool_started", actionId: "check", toolId: "bash", input: { command: "node --test src/a.test.ts" } });
    const checked = event(2, {
        type: "tool_finished", actionId: "check", toolId: "bash",
        observation: { kind: "success", summary: "Command succeeded", output: {
            nodeTestResult: { exitCode: 0, counts: { tests: 3, passed: 3, failed: 0, skipped: 0, cancelled: 0, todo: 0 } },
        } },
    });
    const changed = {
        ...event(3, { type: "tool_finished", actionId: "edit", toolId: "edit_file",
            observation: { kind: "success", summary: "Edited", output: {} } }),
        fileChanges: [{ path: "src/a.ts", before: "old", after: "new" }],
    } as TrajectoryEvent;
    const failure = event(4, { type: "tool_finished", actionId: "patch", toolId: "apply_patch",
        observation: { kind: "failure", code: "PATCH_PARSE_FAILED", message: "Invalid header", retryable: false } });
    const evidence = projectCompactionEvidence([started, checked, changed, failure], 5, []);
    assert.deepEqual(evidence, [
        { kind: "file_change", sourceRef: "event:run-1:3", path: "src/a.ts", before: "old", after: "new" },
        { kind: "check", sourceRef: "event:run-1:2", command: "node --test src/a.test.ts",
            exitCode: 0, counts: { tests: 3, passed: 3, failed: 0 }, workspaceStamp: null, laterChange: true },
        { kind: "failure", sourceRef: "event:run-1:4", toolId: "apply_patch", code: "PATCH_PARSE_FAILED", message: "Invalid header" },
    ]);
    assert.equal(projectCompactionEvidence([started, checked], 3, [changed])[0]?.kind, "check");
    assert.deepEqual(projectCompactionEvidence([started, checked, changed, failure], 2, []), []);
});

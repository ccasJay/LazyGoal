import { test } from "node:test";
import assert from "node:assert/strict";
import { allocateImmutableEvent, type TrajectoryEventDraft } from "../src/trajectory";
import { buildCommittedEvidenceIndex } from "../src/evidence-gate";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION, type Goal } from "../src/index";
import { currentProtocols } from "./current-fixtures";
import { createDecisionSession } from "../src/model-session";
import { lowerReasoningEfforts, reasoningReduction, reasoningReductionAfterFeedback } from "../src/reasoning-policy";
import type { RuntimeFeedback } from "../src/runtime-feedback";

const ref = { goalId: "goal", runId: "run", phase: "executing" } as const;

function feedback(kind: string): RuntimeFeedback {
    return {
        goalId: ref.goalId, runId: ref.runId, executionUnitId: "unit", stepOrdinal: 1,
        stage: "decide", origin: "response_parse", code: "MODEL_OUTPUT_TRUNCATED", attempt: 1,
        issues: [{ code: "output_limit_" + kind, path: [], message: "Output limit" }],
    };
}

function truncation(kind: string): TrajectoryEventDraft {
    return {
        ...ref, executionUnitId: "unit", eventType: "model_repair_feedback_recorded",
        payload: { type: "model_repair_feedback_recorded", stage: "decide", attempt: 1, feedback: feedback(kind) },
    };
}

function toolResult(unit: string, succeeded = true): TrajectoryEventDraft {
    const observation = succeeded
        ? { kind: "success", output: "ok", summary: "ok" } as const
        : { kind: "failure", code: "COMMAND_FAILED", message: "failed", retryable: false } as const;
    return {
        ...ref, executionUnitId: unit, eventType: "tool_finished", readOnly: true, actionId: unit,
        payload: { type: "tool_finished", actionId: unit, toolId: "bash", observation },
    };
}

function reduce(drafts: TrajectoryEventDraft[]): number {
    return reasoningReduction(drafts.map((draft, index) => allocateImmutableEvent(draft, index + 1)));
}

test("仅纯推理截断降低后续决定的推理档位", () => {
    assert.equal(reasoningReductionAfterFeedback(1, feedback("tool_arguments")), 1);
    assert.equal(reasoningReductionAfterFeedback(1, feedback("reasoning_only")), 2);
    assert.equal(reduce([truncation("tool_arguments")]), 0);
    assert.equal(reduce([truncation("reasoning_only"), truncation("reasoning_only")]), 2);
});

test("连续成功工具单元逐步恢复档位，失败和重复批次不能提前恢复", () => {
    const truncated = truncation("reasoning_only");
    const successes = Array.from({ length: 4 }, (_, index) => toolResult("unit-" + index));
    assert.equal(reduce([truncated, ...successes.slice(0, 3)]), 1);
    assert.equal(reduce([truncated, ...successes]), 0);
    assert.equal(reduce([truncated, ...successes.slice(0, 3), toolResult("failed", false), successes[3]!]), 1);
    assert.equal(reduce([truncated, ...Array.from({ length: 4 }, () => toolResult("same"))]), 1);
});

test("一次模型批次的工具全部成功后只恢复一次，部分失败不恢复", () => {
    const batch: TrajectoryEventDraft = {
        ...ref, executionUnitId: "batch", eventType: "decide_batch_accepted",
        payload: { type: "decide_batch_accepted", batchId: "batch", callIds: ["a", "b", "c", "d"], remainingCount: 3 },
    };
    const truncated = truncation("reasoning_only");
    const actions = ["a", "b", "c", "d"].map(unit => toolResult(unit));
    assert.equal(reduce([truncated, batch, ...actions]), 1);
    assert.equal(reduce([truncated, batch, ...actions.slice(0, 3), toolResult("d", false)]), 1);
    assert.equal(reduce([truncated, batch, ...actions.slice(0, 3)]), 1);
});

test("模型只有一个可降档位时，连续截断不会使恢复多等四个成功决定", () => {
    const failure = truncation("reasoning_only");
    const successes = Array.from({ length: 4 }, (_, index) => toolResult("unit-" + index));
    const events = [failure, failure, ...successes].map((draft, index) => allocateImmutableEvent(draft, index + 1));
    assert.equal(reasoningReduction(events.slice(0, 2), 1), 1);
    assert.equal(reasoningReduction(events, 1), 0);
});

test("恢复后已提交的反馈只应用一次，后续新反馈可继续降档", async () => {
    const selection = { ...DEFAULT_GOAL_MODEL_SELECTION, reasoningEffort: "max" as const,
        reasoningEfforts: ["none", "low", "high", "max"] as const };
    assert.deepEqual(lowerReasoningEfforts(selection), ["high", "low"]);
    assert.deepEqual(lowerReasoningEfforts({ ...selection, reasoningPolicy: "fixed" }), []);
    const initial = createGoal({
        ...currentProtocols, id: ref.goalId, runId: ref.runId, promptBundleVersion: 1, maxSteps: 6,
        intent: "Review the report.", modelSelection: selection,
        profile: { id: "review", systemPrompt: "Review.", instructions: [], toolIds: [] },
    });
    function resume(latestFeedbackEventId: string): Goal {
        return { ...initial, state: { ...initial.state, run: { ...initial.state.run, status: "running",
            committedThroughSequence: 1,
            pendingModelRepair: {
                goalId: ref.goalId, runId: ref.runId, stage: "decide", stepOrdinal: 1,
                executionUnitId: "unit", inputBoundary: "sha256:abc", attemptsStarted: 1,
                latestAttemptEventId: "attempt", latestFeedbackEventId,
            },
        } } };
    }
    const reductions: (number | undefined)[] = [];
    const input = { goal: resume("first"), authorizedTools: [] };
    const decide = createDecisionSession({
        input, thinkHistory: [], budget: () => undefined,
        async refreshProgress() { throw new Error("Unexpected completion review"); },
        evidence: buildCommittedEvidenceIndex({
            ...ref, committedThroughSequence: 1,
            events: [allocateImmutableEvent(truncation("reasoning_only"), 1, "first")],
        }),
        executor: {
            async decide(request) {
                reductions.push(request.reasoningReduction);
                return { kind: "assistant_message", text: "Reviewed." };
            },
            async think() { throw new Error("unexpected Think"); },
        },
    });
    const meter = { async admit() {}, recordDuration() {} };
    for (const id of ["first", "second", "second"]) {
        await decide(resume(id), feedback("reasoning_only"), async () => {}, meter);
    }
    assert.deepEqual(reductions, [1, 2, 2]);
});

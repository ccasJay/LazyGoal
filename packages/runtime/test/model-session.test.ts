import { test } from "node:test";
import assert from "node:assert/strict";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION, type Goal } from "../src/index";
import { currentProtocols } from "./current-fixtures";
import { createDecisionSession } from "../src/model-session";
import type { RuntimeFeedback } from "../src/runtime-feedback";

const ref = { goalId: "goal", runId: "run" } as const;

function feedback(attempt: number): RuntimeFeedback {
    return {
        ...ref, executionUnitId: "unit", stepOrdinal: 1,
        stage: "decide", origin: "response_parse", code: "MODEL_OUTPUT_TRUNCATED", attempt,
        issues: [{ code: "output_limit_reasoning_only", path: [], message: "Output limit" }],
    };
}

test("决策会话跨三次截断纠错保持所选推理档位且不传递降档字段", async () => {
    const selection = {
        ...DEFAULT_GOAL_MODEL_SELECTION,
        reasoningEffort: "max" as const,
        reasoningEfforts: ["low", "high", "max"] as const,
    };
    const initial = createGoal({
        ...currentProtocols, ...ref, id: "goal", promptBundleVersion: 1, maxSteps: 6,
        intent: "Review the report.", modelSelection: selection,
        profile: { id: "review", systemPrompt: "Review.", instructions: [], toolIds: [] },
    });
    function pending(goal: Goal, latestFeedbackEventId: string): Goal {
        return { ...goal, state: { ...goal.state, run: { ...goal.state.run, status: "running",
            committedThroughSequence: 1,
            pendingModelRepair: {
                goalId: goal.id, runId: goal.state.run.id, stage: "decide", stepOrdinal: 1,
                executionUnitId: "unit", inputBoundary: "sha256:abc", attemptsStarted: 1,
                latestAttemptEventId: "attempt", latestFeedbackEventId,
            },
        } } };
    }
    const requests: { readonly effort: string | undefined; readonly hasReduction: boolean }[] = [];
    const decide = createDecisionSession({
        input: { goal: initial, authorizedTools: [] },
        thinkHistory: [],
        budget: () => undefined,
        async refreshProgress() { throw new Error("Unexpected completion review"); },
        executor: {
            async decide(request) {
                requests.push({
                    effort: request.goal.state.modelSelection?.reasoningEffort,
                    hasReduction: "reasoningReduction" in request,
                });
                return { kind: "assistant_message", text: "Reviewed." };
            },
            async think() { throw new Error("unexpected Think"); },
        },
    });
    const meter = { async admit() {}, recordDuration() {} };
    await decide(initial, undefined, async () => {}, meter);
    for (const attempt of [1, 2, 3]) {
        await decide(pending(initial, "feedback-" + attempt), feedback(attempt), async () => {}, meter);
    }
    assert.deepEqual(requests, [
        { effort: "max", hasReduction: false },
        { effort: "max", hasReduction: false },
        { effort: "max", hasReduction: false },
        { effort: "max", hasReduction: false },
    ]);
});

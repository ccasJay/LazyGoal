import assert from "node:assert/strict";
import { test } from "node:test";
import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    createStepExecutor,
    Runner,
    type Goal,
} from "../src/index";
import { ExecutionAbortedError } from "../../execution-control/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { currentProtocols, InMemoryTrajectoryStore } from "./current-fixtures";

function goal(id: string): Goal {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id,
        runId: "run-1",
        intent: "Recovery verification",
        promptBundleVersion: 1,
        maxSteps: 8,
        profile: {
            id: "recovery-test",
            systemPrompt: "Inspect state.",
            instructions: [],
            toolIds: ["read_file"],
        },
    });
    return {
        ...created,
        state: {
            ...created.state,
            run: {
                ...created.state.run,
                exposedToolIds: ["read_file"],
            },
        },
    };
}

test("rejected stage feedback survives crash and recovers in next process attempt", async () => {
    const initial = goal("crash-after-reject");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);

    let decideCount = 0;

    // 实例 1：执行阶段声明并产生一次审查拒绝，然后模拟崩溃中断
    const executor1 = createStepExecutor(
        async () => {
            decideCount++;
            if (decideCount === 1) {
                return {
                    kind: "run_stage_update",
                    target: "Analyze system",
                    acceptanceCriteria: ["Find issues"],
                };
            }
            if (decideCount === 2) {
                return {
                    kind: "run_stage_complete",
                    stageId: "stage-1",
                    summary: "Candidate 1",
                };
            }
            throw new ExecutionAbortedError();
        },
        async () => {
            return { kind: "reject", feedback: "Missing log evidence." };
        },
    );

    const runner1 = new Runner({ store, trajectoryStore: trajectory, executor: executor1 });
    try {
        await runner1.run({ goalId: initial.id, runId: "run-1" });
    } catch {
        // 允许崩溃中止
    }

    // 检查此时持久化的 Snapshot
    const restoredSnapshot = await store.restore(initial.id);
    assert.ok(restoredSnapshot !== undefined);
    assert.equal(restoredSnapshot.state.run.currentStage?.stageId, "stage-1");
    assert.equal(restoredSnapshot.state.run.currentStage?.status, "executing");
    assert.ok(restoredSnapshot.state.run.currentStage?.latestReviewRejection !== undefined);
    assert.equal(restoredSnapshot.state.run.currentStage?.latestReviewRejection?.feedback, "Missing log evidence.");

    // 实例 2：新进程重启并恢复，收到前序拒绝反馈并成功交付
    let resumedFeedbackReceived = false;
    const executor2 = createStepExecutor(
        async (input) => {
            if (input.runtimeFeedback?.issues[0]?.message.includes("Missing log evidence.")) {
                resumedFeedbackReceived = true;
            }
            return {
                kind: "complete",
                summary: "Analysis complete with log evidence attached.",
                evidenceSequences: [],
            };
        },
        async () => ({ kind: "accept" }),
    );

    const runner2 = new Runner({ store, trajectoryStore: trajectory, executor: executor2 });
    const result2 = await runner2.run({ goalId: initial.id, runId: "run-1" });
    assert.equal(result2.ok, true);
    if (!result2.ok) return;

    assert.equal(result2.state.status, "completed");
    assert.equal(resumedFeedbackReceived, true);
});



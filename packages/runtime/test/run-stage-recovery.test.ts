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

test("accepted stage survives a crash and the next process attempt continues from it", async () => {
    const initial = goal("crash-after-accept");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);

    let decideCount = 0;

    // 实例 1：声明阶段、提交阶段完成（直接记录接受），随后崩溃中断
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
            throw new Error("Stage settlement must not call completion review");
        },
    );

    const runner1 = new Runner({ store, trajectoryStore: trajectory, executor: executor1 });
    await assert.rejects(
        runner1.run({ goalId: initial.id, runId: "run-1" }),
        (error: unknown) => error instanceof ExecutionAbortedError,
    );

    // 检查此时持久化的 Snapshot：中止保留运行中状态与已接受阶段
    const restoredSnapshot = await store.restore(initial.id);
    assert.ok(restoredSnapshot !== undefined);
    assert.equal(restoredSnapshot.state.run.status, "running");
    assert.equal(restoredSnapshot.state.run.currentStage?.stageId, "stage-1");
    assert.equal(restoredSnapshot.state.run.currentStage?.status, "accepted");
    // 阶段完成不经过审查，因此不存在待重放的拒绝反馈
    assert.equal(restoredSnapshot.state.run.currentStage?.latestReviewRejection, undefined);
    // 中止保留在途 Decide 的恢复指针，但不伪造阶段拒绝
    assert.equal(restoredSnapshot.state.run.pendingModelRepair?.stage, "decide");
    const accepted = trajectory.events.filter(event => event.eventType === "run_stage_accepted");
    assert.equal(accepted.length, 1);
    assert.ok(accepted[0]!.sequence <= restoredSnapshot.state.run.committedThroughSequence);

    // 实例 2：新进程重启并恢复，从已接受阶段继续且不重复结算
    let sawAcceptedStage = false;
    let sawFeedback = false;
    const executor2 = createStepExecutor(
        async (input) => {
            if (input.runtimeFeedback !== undefined) sawFeedback = true;
            if (decideCount === 3) {
                decideCount++;
                assert.equal(input.goal.state.run.currentStage?.status, "accepted");
                sawAcceptedStage = true;
                return {
                    kind: "run_stage_update",
                    target: "Report findings",
                    acceptanceCriteria: ["Findings are reported"],
                };
            }
            decideCount++;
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
    assert.equal(sawAcceptedStage, true);
    // 已接受阶段不是待纠错状态，恢复后的第一次决定不带阶段反馈
    assert.equal(sawFeedback, false);
    const accepted2 = trajectory.events.filter(event => event.eventType === "run_stage_accepted");
    assert.deepEqual(
        accepted2.map(event => event.eventType === "run_stage_accepted" ? event.payload.stageId : ""),
        ["stage-1", "stage-2"],
    );
    assert.equal(trajectory.events.filter(event => event.eventType === "run_stage_rejected").length, 0);
    assert.equal(trajectory.events.filter(event => event.eventType === "run_completed").length, 1);
});



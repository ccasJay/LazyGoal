import test from "node:test";
import assert from "node:assert/strict";
import { projectGoalExecutionState } from "../src/project-execution";
import type { TriggerGoalQueueRecord, TriggerWorkerRecoveryRecord } from "../../../packages/storage/src/trigger-store";

interface TriggerLedgerStubState {
    readonly recovery?: TriggerWorkerRecoveryRecord;
    readonly queue?: TriggerGoalQueueRecord;
}

function triggerLedgerStub(state: TriggerLedgerStubState) {
    return {
        workerRecovery: (goalId: string) => state.recovery?.goalId === goalId ? state.recovery : undefined,
        queueRecord: (goalId: string) => state.queue?.goalId === goalId ? state.queue : undefined,
    };
}

const schedulerWithoutAssignments = { assignments: () => [] as readonly { workerId: string; goalId?: string }[] };
const schedulerOwning = (goalId: string) => ({
    assignments: () => [{ workerId: "worker-1", goalId }] as readonly { workerId: string; goalId?: string }[],
});

const GOAL_ID = "goal-1";
const RECOVERY_RECORD: TriggerWorkerRecoveryRecord = {
    goalId: GOAL_ID,
    workerId: "worker-1",
    generation: "generation-1",
    lifecycleTriggerId: "worker-lifecycle-1",
    status: "pending",
};

test("待恢复记录优先：即使队列绑定仍在也保持 recoverable", () => {
    const state = projectGoalExecutionState(GOAL_ID, triggerLedgerStub({
        recovery: RECOVERY_RECORD,
        queue: { sequence: 1, goalId: GOAL_ID, triggerId: "t1", status: "claimed", workerId: "worker-1", generation: "generation-1" },
    }), schedulerWithoutAssignments);
    assert.equal(state, "recoverable");
});

test("有活跃执行者或待派发队列时为 active", () => {
    const owned = projectGoalExecutionState(GOAL_ID, triggerLedgerStub({
        queue: { sequence: 1, goalId: GOAL_ID, triggerId: "t1", status: "claimed", workerId: "worker-1", generation: "generation-1" },
    }), schedulerOwning(GOAL_ID));
    assert.equal(owned, "active");
    const queued = projectGoalExecutionState(GOAL_ID, triggerLedgerStub({
        queue: { sequence: 1, goalId: GOAL_ID, triggerId: "t1", status: "queued" },
    }), schedulerWithoutAssignments);
    assert.equal(queued, "active");
    const waiting = projectGoalExecutionState(GOAL_ID, triggerLedgerStub({
        queue: { sequence: 1, goalId: GOAL_ID, triggerId: "t1", status: "waiting", workerId: "worker-1", generation: "generation-1" },
    }), schedulerOwning(GOAL_ID));
    assert.equal(waiting, "active");
});

test("claimed 绑定失去执行者且无恢复记录时是被中断，不谎报 active", () => {
    const state = projectGoalExecutionState(GOAL_ID, triggerLedgerStub({
        queue: { sequence: 1, goalId: GOAL_ID, triggerId: "t1", status: "claimed", workerId: "worker-1", generation: "generation-1" },
    }), schedulerWithoutAssignments);
    assert.equal(state, "recoverable");
});

test("waiting 绑定失去执行者且无恢复记录时是被中断，不谎报 active", () => {
    const state = projectGoalExecutionState(GOAL_ID, triggerLedgerStub({
        queue: { sequence: 1, goalId: GOAL_ID, triggerId: "t1", status: "waiting", workerId: "worker-1", generation: "generation-1" },
    }), schedulerWithoutAssignments);
    assert.equal(state, "recoverable");
});

test("终态队列且无执行者、无恢复记录时为 inactive", () => {
    const state = projectGoalExecutionState(GOAL_ID, triggerLedgerStub({
        queue: { sequence: 1, goalId: GOAL_ID, triggerId: "t1", status: "terminal", workerId: "worker-1", generation: "generation-1" },
    }), schedulerWithoutAssignments);
    assert.equal(state, "inactive");
});

test("无任何执行事实时为 inactive", () => {
    const state = projectGoalExecutionState(GOAL_ID, triggerLedgerStub({}), schedulerWithoutAssignments);
    assert.equal(state, "inactive");
});

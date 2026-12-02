import assert from "node:assert/strict";
import { test } from "node:test";

import { GoalSnapshotProtocolError } from "../../../packages/storage/src/goal-snapshot";
import type {
    TriggerGoalQueueRecord,
    TriggerWorkerRecoveryRecord,
} from "../../../packages/storage/src/trigger-store";
import {
    ProjectGoalUnreadableError,
    scanStartupGoalSnapshots,
} from "../src/project-instance";

type SnapshotOutcome = Error | "missing";

function goals(outcomes: Readonly<Record<string, SnapshotOutcome>>) {
    return {
        restore: async (goalId: string) => {
            const outcome = outcomes[goalId];
            if (outcome === undefined) return { id: goalId } as never;
            if (outcome === "missing") return undefined;
            throw outcome;
        },
    };
}

function record(goalId: string, status: TriggerGoalQueueRecord["status"]): TriggerGoalQueueRecord {
    return { sequence: 1, goalId, triggerId: `trigger-${goalId}`, status };
}

function recovery(goalId: string): TriggerWorkerRecoveryRecord {
    return {
        goalId,
        workerId: `worker-${goalId}`,
        generation: "generation-1",
        lifecycleTriggerId: `lifecycle-${goalId}`,
        status: "pending",
    };
}

const invalid = new GoalSnapshotProtocolError("Goal does not satisfy the current snapshot schema");
const unsupported = new GoalSnapshotProtocolError("Invalid Goal snapshot: unsupported schemaVersion 2");

test("需要读取的不可读快照拒绝启动并报告类别", async () => {
    for (const status of ["queued", "claimed", "waiting"] as const) {
        await assert.rejects(
            scanStartupGoalSnapshots({
                goals: goals({ "goal-1": invalid }),
                records: [record("goal-1", status)],
                recoveries: [],
            }),
            (error: unknown) => error instanceof ProjectGoalUnreadableError
                && error.diagnosis.goalId === "goal-1"
                && error.diagnosis.category === "invalid_snapshot",
            `${status} goals must block startup`,
        );
    }

    await assert.rejects(
        scanStartupGoalSnapshots({
            goals: goals({ "goal-1": unsupported }),
            records: [record("goal-1", "terminal")],
            recoveries: [recovery("goal-1")],
        }),
        (error: unknown) => error instanceof ProjectGoalUnreadableError
            && error.diagnosis.category === "unsupported_version",
        "a pending recovery record requires a readable checkpoint",
    );

    await assert.rejects(
        scanStartupGoalSnapshots({
            goals: goals({ "goal-1": "missing" }),
            records: [record("goal-1", "queued")],
            recoveries: [],
        }),
        (error: unknown) => error instanceof ProjectGoalUnreadableError
            && error.diagnosis.category === "snapshot_missing",
        "a queued goal without a snapshot cannot be dispatched",
    );
});

test("已结算的不可读快照只隔离本次启动的派发", async () => {
    const scan = await scanStartupGoalSnapshots({
        goals: goals({ "goal-1": invalid, "goal-2": new Error("EIO: read failed") }),
        records: [record("goal-1", "terminal"), record("goal-2", "terminal"), record("goal-3", "terminal")],
        recoveries: [],
    });
    assert.deepEqual(scan.isolated, ["goal-1", "goal-2"]);
    assert.deepEqual(scan.diagnostics, [
        { goalId: "goal-1", category: "invalid_snapshot" },
        { goalId: "goal-2", category: "read_failed" },
    ]);
});

test("已结算且没有快照的 Goal 保持既有容忍", async () => {
    const scan = await scanStartupGoalSnapshots({
        goals: goals({ "deleted-goal": "missing" }),
        records: [record("deleted-goal", "terminal")],
        recoveries: [],
    });
    assert.deepEqual(scan, { isolated: [], diagnostics: [] });
});

import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createGoal,
    DEFAULT_GOAL_MODEL_SELECTION,
    transition,
    type AgentProfile,
    type CompletedRunRecord,
    type Goal,
    type RunFinalization,
} from "../../runtime/src/index";
import { currentProtocols } from "../../runtime/test/current-fixtures";
import {
    GoalSnapshotProtocolError,
    goalSnapshotCodec,
} from "../src/index";

const profile: AgentProfile = {
    id: "finalization-snapshot-profile",
    systemPrompt: "Test finalization snapshot.",
    instructions: [],
    toolIds: [],
};

function completedGoal(id = "goal-finalization-snapshot"): Goal {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        promptBundleVersion: 1,
        id,
        intent: "完成终结快照",
        profile,
        runId: `${id}-run`,
    });
    const started = transition(created.state.run, { kind: "start" });
    assert.equal(started.ok, true);
    if (!started.ok) throw new Error("start failed");
    const completed = transition(started.state, {
        kind: "decision",
        decision: { kind: "complete", summary: "done", evidenceSequences: [] },
    });
    assert.equal(completed.ok, true);
    if (!completed.ok) throw new Error("complete failed");
    return { ...created, state: { ...created.state, run: completed.state } };
}

function validFinalization(): RunFinalization {
    return {
        status: "completed",
        terminationReason: "completed",
        deliveryStatus: "partially_verified",
        deliverables: [{
            path: "src/app.ts",
            kind: "modified",
            digest: "a".repeat(64),
            sequence: 4,
        }, {
            path: "spec.md",
            kind: "artifact",
            digest: `sha256:${"b".repeat(64)}`,
        }],
        evidence: [{
            id: "ve_1234",
            proofKind: "test_result",
            status: "passed",
            freshness: "current",
            sequence: 5,
        }],
        unmetConditions: [{
            id: "u_1234",
            source: "user",
            kind: "requirement",
            status: "unverified",
            label: "List interfaces",
            revision: 1,
        }],
        failure: {
            code: "TOOL_EXECUTION_ERROR",
            summary: "previous tool failure",
            sequence: 3,
        },
        recovery: {
            modelStageRetryable: false,
            unknownActionOutcome: true,
            pendingAction: { actionId: "action-1", toolId: "write_file" },
        },
    };
}

function completedSnapshotWithFinalization(finalization: RunFinalization = validFinalization()): Goal {
    const goal = completedGoal();
    return {
        ...goal,
        state: {
            ...goal.state,
            run: { ...goal.state.run, finalization },
        },
    };
}

function assertProtocolError(error: unknown): boolean {
    assert.ok(error instanceof GoalSnapshotProtocolError);
    return true;
}

test("Goal Snapshot codec round-trips terminal and archived finalization", () => {
    const goal = completedSnapshotWithFinalization();
    const archived: CompletedRunRecord = {
        runId: "archived-run",
        status: "completed",
        stepCount: 1,
        committedThroughSequence: 2,
        messageRange: { start: 0, end: 1 },
        finalization: validFinalization(),
    };
    const withArchive: Goal = {
        ...goal,
        state: { ...goal.state, completedRuns: [archived] },
    };
    const encoded = goalSnapshotCodec.encode(withArchive);
    assert.deepEqual(encoded.state.run.finalization, validFinalization());
    assert.deepEqual(encoded.state.completedRuns[0]?.finalization, validFinalization());
    const decoded = goalSnapshotCodec.decode(encoded);
    assert.deepEqual(decoded.state.run.finalization, validFinalization());
    assert.deepEqual(decoded.state.completedRuns?.[0]?.finalization, validFinalization());
    assert.notEqual(decoded.state.run.finalization, encoded.state.run.finalization);
    assert.notEqual(decoded.state.run.finalization?.deliverables, encoded.state.run.finalization?.deliverables);
});

test("terminal snapshots without finalization remain readable", () => {
    const goal = completedGoal("goal-finalization-optional");
    const decoded = goalSnapshotCodec.decode(goalSnapshotCodec.encode(goal));
    assert.equal(decoded.state.run.finalization, undefined);
});

test("Snapshot rejects finalization on non-terminal Runs and mismatched outcomes", () => {
    const completed = completedSnapshotWithFinalization();
    const encoded = goalSnapshotCodec.encode(completed);
    const failedDelivery = structuredClone(encoded) as unknown as { state: { run: { finalization: Record<string, unknown> } } };
    failedDelivery.state.run.finalization.deliveryStatus = "partial";
    assert.throws(() => goalSnapshotCodec.decode(failedDelivery), assertProtocolError);

    const wrongReason = structuredClone(encoded) as unknown as { state: { run: { finalization: Record<string, unknown> } } };
    wrongReason.state.run.finalization.terminationReason = "user_interrupt";
    assert.throws(() => goalSnapshotCodec.decode(wrongReason), assertProtocolError);

    const wrongStatus = structuredClone(encoded) as unknown as { state: { run: { status: string; finalization: Record<string, unknown> } } };
    wrongStatus.state.run.status = "failed";
    assert.throws(() => goalSnapshotCodec.decode(wrongStatus), assertProtocolError);

    const waiting = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        promptBundleVersion: 1,
        id: "goal-finalization-waiting",
        intent: "wait",
        profile,
        runId: "run-waiting",
    });
    const started = transition(waiting.state.run, { kind: "start" });
    assert.equal(started.ok, true);
    if (!started.ok) return;
    const waitingRun = transition(started.state, { kind: "decision", decision: { kind: "wait", reason: "blocked" } });
    assert.equal(waitingRun.ok, true);
    if (!waitingRun.ok) return;
    const waitingWithFinalization: Goal = {
        ...waiting,
        state: {
            ...waiting.state,
            run: {
                ...waitingRun.state,
                finalization: {
                    ...validFinalization(),
                    status: "cancelled",
                    terminationReason: "cancelled",
                    deliveryStatus: "unknown",
                },
            },
        },
    };
    assert.throws(() => goalSnapshotCodec.encode(waitingWithFinalization), assertProtocolError);

    const archiveMismatch = structuredClone(encoded) as unknown as {
        state: { completedRuns: { status: string; finalization: { status: string } }[] };
    };
    archiveMismatch.state.completedRuns = [{
        ...(encoded.state.completedRuns[0] ?? {
            runId: "archived-run", status: "completed", stepCount: 1, committedThroughSequence: 2,
            messageRange: { start: 0, end: 1 }, finalization: validFinalization(),
        }),
        status: "failed",
        finalization: validFinalization(),
    }];
    assert.throws(() => goalSnapshotCodec.decode(archiveMismatch), assertProtocolError);
});

test("Snapshot generated validator rejects unknown, malformed and over-limit finalization fields", () => {
    const encoded = goalSnapshotCodec.encode(completedSnapshotWithFinalization());
    const mutate = (change: (finalization: Record<string, any>) => void) => {
        const copy = structuredClone(encoded) as unknown as {
            state: { run: { finalization: Record<string, any> } };
        };
        change(copy.state.run.finalization);
        return copy;
    };
    const invalidCases: Record<string, unknown>[] = [
        mutate((item) => { item.extra = true; }),
        mutate((item) => { item.stopCode = ""; }),
        mutate((item) => { item.stopCode = "x".repeat(81); }),
        mutate((item) => { item.deliverables = Array.from({ length: 17 }, (_, index) => ({
            path: `src/file-${index}.ts`, kind: "created", sequence: index + 1,
        })); }),
        mutate((item) => { item.deliverables[0].path = ""; }),
        mutate((item) => { item.deliverables[0].path = "x".repeat(513); }),
        mutate((item) => { item.deliverables[0].digest = "not-a-digest"; }),
        mutate((item) => { item.deliverables[0].sequence = 0; }),
        mutate((item) => { item.evidence = Array.from({ length: 17 }, (_, index) => ({
            id: `ve_${index}`, proofKind: "test_result", status: "passed", freshness: "current", sequence: index,
        })); }),
        mutate((item) => { item.evidence[0].proofKind = "model_association"; }),
        mutate((item) => { item.evidence[0].freshness = "recent"; }),
        mutate((item) => { item.evidence[0].sequence = -1; }),
        mutate((item) => { item.unmetConditions = Array.from({ length: 17 }, (_, index) => ({
            id: `u_${index}`, source: "user", kind: "requirement", status: "unverified", label: "x", revision: 1,
        })); }),
        mutate((item) => { item.unmetConditions[0].label = "x".repeat(97); }),
        mutate((item) => { item.unmetConditions[0].status = "passed"; }),
        mutate((item) => { item.failure = { code: "", summary: "x" }; }),
        mutate((item) => { item.failure = { code: "X", summary: "x".repeat(241) }; }),
        mutate((item) => { item.recovery = { modelStageRetryable: false }; }),
        mutate((item) => { item.recovery.pendingAction = { actionId: "", toolId: "write_file" }; }),
        mutate((item) => { delete item.recovery; }),
    ];
    for (const invalid of invalidCases) {
        assert.throws(() => goalSnapshotCodec.decode(invalid), assertProtocolError);
    }
});

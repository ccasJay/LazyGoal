import assert from "node:assert/strict";
import { test } from "node:test";

import {
    TrajectoryAppendError,
    TrajectoryCheckpointCommitter,
    TrajectoryCommitMarkerError,
    allocateImmutableEvent,
    computeContentHash,
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
} from "../src/index";
import type {
    AgentProfile,
    Goal,
    GoalStore,
    TrajectoryEvent,
    TrajectoryEventDraft,
    TrajectoryReadQuery,
    TrajectoryReadResult,
    TrajectoryStore,
} from "../src/index";
import type { CanonicalMemoryOperation } from "../../working-memory/src/index";
import { currentProtocols } from "./current-fixtures";

const profile: AgentProfile = {
    id: "committer-profile",
    systemPrompt: "test",
    instructions: [],
    toolIds: [],
};

function goal(): Goal {
    return createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: "committer-goal",
        intent: "验证共享提交器",
        promptBundleVersion: 1,
        memoryProtocol: { kind: "structured", version: 1 },
        profile,
        runId: "committer-run",
    });
}

class RecordingStore implements GoalStore {
    saved: Goal[] = [];
    fail = false;

    async save(value: Goal): Promise<void> {
        if (this.fail) throw new Error("snapshot failed");
        this.saved.push(structuredClone(value));
    }

    async restore(): Promise<Goal | undefined> {
        const value = this.saved.at(-1);
        return value === undefined ? undefined : structuredClone(value);
    }
}

class RecordingSink implements TrajectoryStore {
    events: TrajectoryEvent[] = [];
    failType?: string;

    async append(draft: TrajectoryEventDraft): Promise<Readonly<TrajectoryEvent>> {
        if (draft.eventType === this.failType) throw new Error(`${draft.eventType} failed`);
        const event = allocateImmutableEvent(
            draft,
            this.events.length + 1,
            `committer-event-${this.events.length + 1}`,
        );
        this.events.push(event);
        return event;
    }

    async read(query: TrajectoryReadQuery): Promise<readonly TrajectoryEvent[]> {
        return this.events.filter((event) =>
            event.goalId === query.goalId
            && event.runId === query.runId
            && (query.fromSequence === undefined || event.sequence >= query.fromSequence)
            && (query.toSequence === undefined || event.sequence <= query.toSequence),
        );
    }

    async readWithBoundary(
        query: TrajectoryReadQuery,
        committedThroughSequence: number,
    ): Promise<Readonly<TrajectoryReadResult>> {
        const events = await this.read(query);
        return {
            committed: events.filter((event) => event.sequence <= committedThroughSequence),
            uncommittedTail: events.filter((event) => event.sequence > committedThroughSequence),
        };
    }
}

const findingOperation: CanonicalMemoryOperation = {
    type: "upsert_fact",
    fact: {
        kind: "fact",
        id: "fact:5e11b5946524fcdb59bb43f8f7258d2b",
        subject: "workspace",
        predicate: "file_read",
        value: true,
        stability: "last_observed",
        originPhase: "executing",
        originSequence: 2,
        updatedAtSequence: 2,
        scope: "goal",
        evidenceSequences: [1],
        reinforcementCount: 1,
        lastEvidenceSequence: 1,
        source: "model",
    },
};

function factDraft(): TrajectoryEventDraft {
    return {
        goalId: "committer-goal",
        runId: "committer-run",
        phase: "executing",
        eventType: "observation_recorded",
        actionId: "action-1",
        payload: {
            type: "observation_recorded",
            actionId: "action-1",
            observation: { kind: "success", output: "ok", summary: "读取成功" },
        },
    };
}

test("committer appends facts then accepted Patch and saves revision only in Snapshot copy", async () => {
    const store = new RecordingStore();
    const sink = new RecordingSink();
    const committer = new TrajectoryCheckpointCommitter({ store, trajectoryStore: sink });
    const initial = goal();

    const result = await committer.commit(initial, {
        facts: [factDraft()],
        acceptedPatch: {
            phase: "executing",
            producers: ["runtime_lifecycle", "model", "model"],
            operations: [findingOperation],
        },
    });

    assert.deepEqual(sink.events.map((event) => event.eventType), [
        "observation_recorded",
        "memory_patch_accepted",
        "state_committed",
    ]);
    const patchEvent = sink.events[1]!;
    assert.deepEqual(patchEvent.payload.type, "memory_patch_accepted");
    if (patchEvent.payload.type === "memory_patch_accepted") {
        assert.deepEqual(patchEvent.payload.producers, ["model", "runtime_lifecycle"]);
    }
    assert.equal(initial.state.run.committedThroughSequence, 0);
    assert.equal(initial.state.run.memoryRevision, undefined);
    assert.equal(result.goal.state.run.committedThroughSequence, 2);
    assert.deepEqual(result.goal.state.run.memoryRevision, {
        eventId: patchEvent.eventId,
        sequence: patchEvent.sequence,
    });
    assert.equal(store.saved[0]?.state.run.memoryRevision?.eventId, patchEvent.eventId);
    assert.equal(result.memoryPatchEvent?.eventId, patchEvent.eventId);
});

test("append failures stop before Snapshot and disabled Trajectory rejects accepted Patch", async () => {
    const store = new RecordingStore();
    const sink = new RecordingSink();
    sink.failType = "memory_patch_accepted";
    const committer = new TrajectoryCheckpointCommitter({ store, trajectoryStore: sink });

    await assert.rejects(
        committer.commit(goal(), {
            acceptedPatch: {
                producers: ["model"],
                operations: [findingOperation],
            },
        }),
        (error: unknown) => error instanceof TrajectoryAppendError,
    );
    assert.equal(store.saved.length, 0);

    const disabled = new TrajectoryCheckpointCommitter({ store: new RecordingStore() });
    await assert.rejects(
        disabled.commit(goal(), {
            acceptedPatch: { producers: ["model"], operations: [findingOperation] },
        }),
        TrajectoryAppendError,
    );
});

test("Snapshot failure leaves appended Patch as tail and does not update returned Memory revision", async () => {
    const store = new RecordingStore();
    store.fail = true;
    const sink = new RecordingSink();
    const committer = new TrajectoryCheckpointCommitter({ store, trajectoryStore: sink });
    const initial = goal();

    await assert.rejects(
        committer.commit(initial, {
            acceptedPatch: { producers: ["model"], operations: [findingOperation] },
        }),
        /snapshot failed/,
    );
    assert.equal(sink.events.map((event) => event.eventType).includes("memory_patch_accepted"), true);
    assert.equal(initial.state.run.memoryRevision, undefined);
    assert.equal(store.saved.length, 0);
});

test("marker failure keeps Snapshot boundary and memory revision authoritative", async () => {
    const store = new RecordingStore();
    const sink = new RecordingSink();
    sink.failType = "state_committed";
    const committer = new TrajectoryCheckpointCommitter({ store, trajectoryStore: sink });

    await assert.rejects(
        committer.commit(goal(), {
            acceptedPatch: { producers: ["model"], operations: [findingOperation] },
        }),
        (error: unknown) => error instanceof TrajectoryCommitMarkerError,
    );
    assert.equal(store.saved[0]?.state.run.committedThroughSequence, 1);
    assert.equal(store.saved[0]?.state.run.memoryRevision?.sequence, 1);
});

test("committer preserves ordinary execution tail handling", async () => {
    const store = new RecordingStore();
    const sink = new RecordingSink();
    const initial = goal();
    await sink.append({
        goalId: initial.id,
        runId: initial.state.run.id,
        phase: "executing",
        eventType: "tool_started",
        actionId: "action-1",
        payload: {
            type: "tool_started",
            actionId: "action-1",
            toolId: "read_file",
            input: { path: "README.md" },
        },
    });
    const committer = new TrajectoryCheckpointCommitter({
        store,
        trajectoryStore: sink,
    });

    await committer.commit(initial);

    assert.equal(store.saved.length, 1);
    assert.deepEqual(sink.events.map((event) => event.eventType), [
        "tool_started",
        "state_committed",
    ]);
});

test("committer 严格保证 facts -> save Snapshot -> append state_committed 顺序且无维护旁路", async () => {
    const callOrder: string[] = [];
    class OrderTrackingStore implements GoalStore {
        saved: Goal[] = [];
        async save(value: Goal): Promise<void> {
            callOrder.push("store.save");
            this.saved.push(structuredClone(value));
        }
        async restore(): Promise<Goal | undefined> {
            return undefined;
        }
    }
    class OrderTrackingSink implements TrajectoryStore {
        events: TrajectoryEvent[] = [];
        async append(draft: TrajectoryEventDraft): Promise<Readonly<TrajectoryEvent>> {
            callOrder.push(`trajectory.append:${draft.eventType}`);
            const event = allocateImmutableEvent(
                draft,
                this.events.length + 1,
                `event-${this.events.length + 1}`,
            );
            this.events.push(event);
            return event;
        }
        async read(query: TrajectoryReadQuery): Promise<readonly TrajectoryEvent[]> {
            return this.events;
        }
        async readWithBoundary(
            query: TrajectoryReadQuery,
            boundary: number,
        ): Promise<Readonly<TrajectoryReadResult>> {
            callOrder.push("trajectory.readWithBoundary");
            return {
                committed: this.events.filter((e) => e.sequence <= boundary),
                uncommittedTail: this.events.filter((e) => e.sequence > boundary),
            };
        }
    }

    const store = new OrderTrackingStore();
    const sink = new OrderTrackingSink();
    const committer = new TrajectoryCheckpointCommitter({ store, trajectoryStore: sink });
    const initial = goal();

    await committer.commit(initial, { facts: [factDraft()] });

    assert.deepEqual(callOrder, [
        "trajectory.append:observation_recorded",
        "trajectory.readWithBoundary",
        "store.save",
        "trajectory.append:state_committed",
    ]);
    assert.equal(store.saved[0]?.state.run.committedThroughSequence, 1);
});

test("final Memory normalization uses the actual sequence after facts and markers", async () => {
    const store = new RecordingStore();
    const sink = new RecordingSink();
    const committer = new TrajectoryCheckpointCommitter({ store, trajectoryStore: sink });
    const initial = goal();
    await committer.commit(initial, { facts: [{ goalId: initial.id, runId: initial.state.run.id, phase: "executing", eventType: "run_started", payload: { type: "run_started" } }] });
    const saved = (await store.restore())!;
    let sequence = 0;
    const result = await committer.commit(saved, { acceptedPatch: { producers: ["model"], operations: [], operationsAtSequence(actual) { sequence = actual; return []; } } });
    assert.equal(sequence, result.memoryPatchEvent!.sequence);
    assert.ok(sequence > saved.state.run.committedThroughSequence + 1);
});

test("final normalization failure never commits a Snapshot or accepted Memory event", async () => {
    const store = new RecordingStore();
    const sink = new RecordingSink();
    const committer = new TrajectoryCheckpointCommitter({ store, trajectoryStore: sink });
    const initial = goal();
    await store.save(initial);
    await assert.rejects(committer.commit(initial, { facts: [{ goalId: initial.id, runId: initial.state.run.id, phase: "executing", eventType: "run_started", payload: { type: "run_started" } }],
        acceptedPatch: { producers: ["model"], operations: [], operationsAtSequence() { throw new Error("final normalization failed"); } } }), /final normalization failed/);
    assert.equal(store.saved.length, 1);
    assert.ok(!sink.events.some(event => event.eventType === "memory_patch_accepted"));
});

import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    GoalCoordinator,
    SessionInputAdmission,
    TrajectoryCheckpointCommitter,
    transition,
    type AgentProfile,
    type Goal,
    type RunRef,
    type RunScheduler,
    type RunnerResult,
} from "../src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { currentProtocols, InMemoryTrajectoryStore } from "./current-fixtures";

const profile: AgentProfile = {
    id: "spec-entry-profile",
    systemPrompt: "You continue one Goal.",
    instructions: [],
    toolIds: [],
};

function goalIn(options: {
    readonly goalId: string;
    readonly status: "running" | "completed";
}): Goal {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        promptBundleVersion: 1,
        id: options.goalId,
        intent: "整理一条需求",
        profile,
        runId: "run-1",
    });
    const started = transition(created.state.run, { kind: "start" });
    if (!started.ok) throw new Error(started.error.message);
    const run = options.status === "running"
        ? started.state
        : (() => {
            const completed = transition(started.state, {
                kind: "decision",
                decision: { kind: "complete", summary: "首轮完成", evidenceSequences: [] },
            });
            if (!completed.ok) throw new Error(completed.error.message);
            return completed.state;
        })();
    return {
        ...created,
        state: { ...created.state, commitRevision: 1, run },
    };
}

class CaptureScheduler implements RunScheduler {
    scheduled: Goal | undefined;

    constructor(private readonly store: InMemoryGoalStore) {}

    async schedule(ref: RunRef): Promise<RunnerResult> {
        const goal = await this.store.restore(ref.goalId);
        assert.ok(goal);
        this.scheduled = goal;
        const started = transition(goal.state.run, { kind: "start" });
        if (!started.ok) throw new Error(started.error.message);
        const waiting = transition(started.state, {
            kind: "decision",
            decision: { kind: "wait", reason: "等待下一轮" },
        });
        if (!waiting.ok) throw new Error(waiting.error.message);
        const next = { ...goal, state: { ...goal.state, run: waiting.state } };
        await this.store.save(next);
        return { ok: true, state: waiting.state };
    }
}

function admissionFor(store: InMemoryGoalStore) {
    const trajectory = new InMemoryTrajectoryStore();
    const committer = new TrajectoryCheckpointCommitter({ store, trajectoryStore: trajectory });
    return { admission: new SessionInputAdmission({ store, committer }), trajectory };
}

test("a spec input starts a Spec Run after the current Run ends", async () => {
    const store = new InMemoryGoalStore();
    const initial = goalIn({ goalId: "goal-spec-entry", status: "completed" });
    await store.save(initial);
    const { admission } = admissionFor(store);
    const admitted = await admission.admit(initial.id, {
        kind: "spec",
        inputId: "spec-input-1",
        content: "支持在同一个 Goal 中保存多份规范草案",
    });
    assert.equal(admitted.ok, true);

    const queued = (await store.restore(initial.id))!;
    const queue = queued.state.messageQueue;
    assert.equal(queue?.items.length, 1);
    assert.equal(queue?.items[0]?.content, "支持在同一个 Goal 中保存多份规范草案");

    const scheduler = new CaptureScheduler(store);
    const coordinator = new GoalCoordinator({
        store,
        scheduler,
        trajectoryStore: new InMemoryTrajectoryStore(),
        runIdGenerator: () => "run-2",
    });
    const continued = await coordinator.continue(
        { goalId: initial.id, runId: "run-1" },
        queue!.items[0]!.content,
        undefined,
        undefined,
        { inputId: "spec-input-1", queueRevision: queue!.revision },
    );
    assert.equal(continued.ok, true);
    assert.equal(scheduler.scheduled?.state.run.purpose, "spec");
    assert.equal(scheduler.scheduled?.state.run.id, "run-2");

    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.run.purpose, "spec");
    const userMessage = saved.state.messages.at(-1);
    assert.equal(userMessage?.role, "user");
    assert.equal(userMessage?.content, "支持在同一个 Goal 中保存多份规范草案");
    assert.deepEqual(userMessage?.source, { kind: "user_input", inputId: "spec-input-1" });
    assert.equal(saved.state.inputLedger?.find((record) => record.inputId === "spec-input-1")?.status, "applied");
});

test("a spec input is rejected while the current Run is unsettled", async () => {
    const store = new InMemoryGoalStore();
    const initial = goalIn({ goalId: "goal-spec-busy", status: "running" });
    await store.save(initial);
    const { admission } = admissionFor(store);
    const admitted = await admission.admit(initial.id, {
        kind: "spec",
        inputId: "spec-busy",
        content: "新的需求",
    });
    assert.equal(admitted.ok, false);
    if (admitted.ok) return;
    assert.equal(admitted.code, "SPEC_UNAVAILABLE");
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.messageQueue?.items.length ?? 0, 0);
    assert.equal(saved.state.inputLedger, undefined);
});

test("a spec input rejects empty text", async () => {
    const store = new InMemoryGoalStore();
    await store.save(goalIn({ goalId: "goal-spec-empty", status: "completed" }));
    const { admission } = admissionFor(store);
    const admitted = await admission.admit("goal-spec-empty", {
        kind: "spec",
        inputId: "spec-empty",
        content: "   ",
    });
    assert.equal(admitted.ok, false);
    if (admitted.ok) return;
    assert.equal(admitted.code, "INVALID_INPUT");
});

test("a same-identity spec input retry returns the original receipt without a second queue item", async () => {
    const store = new InMemoryGoalStore();
    const initial = goalIn({ goalId: "goal-spec-retry", status: "completed" });
    await store.save(initial);
    const { admission } = admissionFor(store);
    const first = await admission.admit(initial.id, {
        kind: "spec",
        inputId: "spec-retry",
        content: "同一个需求",
    });
    const second = await admission.admit(initial.id, {
        kind: "spec",
        inputId: "spec-retry",
        content: "同一个需求",
    });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (!second.ok) return;
    assert.equal(second.existing, true);
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.messageQueue?.items.length, 1);

    const conflict = await admission.admit(initial.id, {
        kind: "spec",
        inputId: "spec-retry",
        content: "另一个需求",
    });
    assert.equal(conflict.ok, false);
    if (conflict.ok) return;
    assert.equal(conflict.code, "INPUT_CONFLICT");
});

test("an ordinary message continuation keeps an ordinary Run", async () => {
    const store = new InMemoryGoalStore();
    const initial = goalIn({ goalId: "goal-message-purpose", status: "completed" });
    await store.save(initial);
    const { admission } = admissionFor(store);
    await admission.admit(initial.id, {
        kind: "message",
        inputId: "message-1",
        content: "普通消息",
    });
    const queued = (await store.restore(initial.id))!;
    const queue = queued.state.messageQueue!;
    const scheduler = new CaptureScheduler(store);
    const coordinator = new GoalCoordinator({
        store,
        scheduler,
        trajectoryStore: new InMemoryTrajectoryStore(),
        runIdGenerator: () => "run-2",
    });
    await coordinator.continue(
        { goalId: initial.id, runId: "run-1" },
        queue.items[0]!.content,
        undefined,
        undefined,
        { inputId: "message-1", queueRevision: queue.revision },
    );
    assert.equal(scheduler.scheduled?.state.run.purpose, undefined);
});

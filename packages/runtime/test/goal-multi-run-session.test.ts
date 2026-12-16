import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    createRun,
    createEmptyGoalPlan,
    reduceGoalPlan,
    GoalCoordinator,
    transition,
    type AgentProfile,
    type Goal,
    type GoalProgressResult,
    type RunRef,
    type RunScheduler,
    type RunnerResult,
} from "../src/index";
import { goalSnapshotCodec } from "../../storage/src/goal-snapshot-codec";
import { InMemoryGoalStore } from "../../storage/src/index";
import { currentProtocols, trajectoryStoreFor } from "./current-fixtures";

const profile: AgentProfile = {
    id: "multi-run-profile",
    systemPrompt: "You continue one Goal across multiple Runs.",
    instructions: [],
    toolIds: [],
};

function completedGoal(withGoalPlan = false): Goal {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: `goal-continue-${withGoalPlan ? "plan" : "normal"}`,
        intent: "首轮输入",
        promptBundleVersion: 1,
        profile,
        runId: "run-1",
    });
    const started = transition(created.state.run, { kind: "start" });
    if (!started.ok) throw new Error(started.error.message);
    const completed = transition(started.state, {
        kind: "decision",
        decision: { kind: "complete", summary: "首轮完成", evidenceSequences: [] },
    });
    if (!completed.ok) throw new Error(completed.error.message);

    const plan = withGoalPlan
        ? reduceGoalPlan(createEmptyGoalPlan(), {
            baseRevision: 0,
            operations: [{ type: "add", content: "下一项工作" }],
        }, { idFactory: () => "todo-1" })
        : undefined;
    if (plan !== undefined && !plan.ok) throw new Error(plan.error.message);

    return {
        ...created,
        state: {
            ...created.state,
            workflow: { phase: "executing" },
            run: {
                ...completed.state,
            },
            ...(plan === undefined ? {} : { goalPlan: plan.plan }),
        },
    };
}

class WaitingScheduler implements RunScheduler {
    readonly receivedRefs: RunRef[] = [];
    readonly persistedBeforeSchedule: Goal[] = [];

    constructor(private readonly store: InMemoryGoalStore) {}

    async schedule(ref: RunRef): Promise<RunnerResult> {
        this.receivedRefs.push(ref);
        const goal = await this.store.restore(ref.goalId);
        assert.ok(goal);
        this.persistedBeforeSchedule.push(goal);
        const started = transition(goal.state.run, { kind: "start" });
        if (!started.ok) throw new Error(started.error.message);
        const waiting = transition(started.state, {
            kind: "decision",
            decision: { kind: "wait", reason: "等待下一条输入" },
        });
        if (!waiting.ok) throw new Error(waiting.error.message);
        const next = { ...goal, state: { ...goal.state, run: waiting.state } };
        await this.store.save(next);
        return { ok: true, state: next.state.run };
    }
}

function requireFailure(result: GoalProgressResult) {
    if (result.ok) assert.fail("expected a continuation failure");
    return result;
}

test("completed normal Run is archived before a new Run is scheduled", async () => {
    const store = new InMemoryGoalStore();
    const initial = completedGoal();
    await store.save(initial);
    const scheduler = new WaitingScheduler(store);
    const trajectoryStore = trajectoryStoreFor(store);
    const coordinator = new GoalCoordinator({
        store,
        scheduler,
        trajectoryStore,
        runIdGenerator: () => "run-2",
    });

    const result = await coordinator.continue(
        { goalId: initial.id, runId: initial.state.run.id },
        "继续处理新的输入",
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.kind, "waiting");
    assert.deepEqual(scheduler.receivedRefs, [{ goalId: initial.id, runId: "run-2" }]);
    assert.equal(scheduler.persistedBeforeSchedule.length, 1);

    const persisted = await store.restore(initial.id);
    assert.ok(persisted);
    assert.equal(persisted.state.run.id, "run-2");
    const continuationMessage = persisted.state.messages.at(-1);
    assert.equal(continuationMessage?.role, "user");
    assert.equal(continuationMessage?.content, "继续处理新的输入");
    assert.equal(continuationMessage?.runId, "run-2");
    assert.deepEqual(continuationMessage?.source, {
        kind: "user_input",
        inputId: "continuation:run-2",
    });
    const runCreated = trajectoryStore.events.find((event) => event.runId === "run-2" && event.payload.type === "run_created");
    assert.ok(runCreated);
    assert.deepEqual(continuationMessage?.position, { afterSequence: runCreated.sequence, order: 0 });
    assert.deepEqual(persisted.state.completedRuns, [{
        runId: "run-1",
        status: "completed",
        stepCount: 1,
        committedThroughSequence: 0,
        messageRange: { start: 0, end: 1 },
    }]);
});

test("failed Run can accept a new message while preserving its failure in history", async () => {
    const store = new InMemoryGoalStore();
    const completed = completedGoal();
    const initial: Goal = {
        ...completed,
        state: {
            ...completed.state,
            run: {
                ...completed.state.run,
                status: "failed",
                stopReason: {
                    kind: "execution_error",
                    code: "INVALID_AGENT_DECISION",
                    message: "Model response did not match the decision contract",
                },
            },
        },
    };
    await store.save(initial);
    const scheduler = new WaitingScheduler(store);
    const coordinator = new GoalCoordinator({
        store,
        scheduler,
        trajectoryStore: trajectoryStoreFor(store),
        runIdGenerator: () => "run-after-failure",
    });

    const result = await coordinator.continue(
        { goalId: initial.id, runId: initial.state.run.id },
        "重新检查最近的 commit",
    );
    assert.equal(result.ok, true);
    const persisted = await store.restore(initial.id);
    assert.ok(persisted);
    assert.equal(persisted.state.run.id, "run-after-failure");
    assert.equal(persisted.state.run.status, "waiting");
    assert.equal(persisted.state.completedRuns?.[0]?.status, "failed");
    const retryMessage = persisted.state.messages.at(-1);
    assert.equal(retryMessage?.role, "user");
    assert.equal(retryMessage?.content, "重新检查最近的 commit");
    assert.equal(retryMessage?.runId, "run-after-failure");
    assert.deepEqual(retryMessage?.source, {
        kind: "user_input",
        inputId: "continuation:run-after-failure",
    });
});

test("cancelled Run can accept a continuation in the same Goal", async () => {
    const store = new InMemoryGoalStore();
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, ...currentProtocols, id: "goal-continue-cancelled", intent: "被终止的工作", promptBundleVersion: 1, profile, runId: "run-cancelled" });
    const started = transition(created.state.run, { kind: "start" });
    assert.equal(started.ok, true);
    if (!started.ok) return;
    const cancelled = transition(started.state, { kind: "cancel" });
    assert.equal(cancelled.ok, true);
    if (!cancelled.ok) return;
    const initial: Goal = {
        ...created,
        state: {
            ...created.state,
            workflow: { phase: "executing" },
            run: {
                ...cancelled.state,
                interruption: { requestId: "interrupt-1", status: "finished" },
            },
        },
    };
    await store.save(initial);
    const scheduler = new WaitingScheduler(store);
    const coordinator = new GoalCoordinator({
        store,
        scheduler,
        trajectoryStore: trajectoryStoreFor(store),
        runIdGenerator: () => "run-after-cancel",
    });
    const result = await coordinator.continue({ goalId: initial.id, runId: initial.state.run.id }, "继续同一 Goal");
    assert.equal(result.ok, true);
    const persisted = await store.restore(initial.id);
    assert.ok(persisted);
    assert.equal(persisted.state.run.id, "run-after-cancel");
    assert.equal(persisted.state.completedRuns?.[0]?.status, "cancelled");
    assert.equal(persisted.state.run.interruption, undefined);
});

test("continuing a Plan Run defaults to normal mode and preserves its independent GoalPlan", async () => {
    const store = new InMemoryGoalStore();
    const initial = completedGoal(true);
    await store.save(initial);
    const scheduler = new WaitingScheduler(store);
    const coordinator = new GoalCoordinator({
        store,
        scheduler,
        trajectoryStore: trajectoryStoreFor(store),
        runIdGenerator: () => "run-2",
    });

    const result = await coordinator.continue(
        { goalId: initial.id, runId: initial.state.run.id },
        "执行下一个 Todo",
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.kind, "waiting");
    const persisted = await store.restore(initial.id);
    assert.ok(persisted);
    assert.equal(persisted.state.run.id, "run-2");
    assert.deepEqual(persisted.state.goalPlan?.items, [{
        id: "todo-1",
        content: "下一项工作",
        position: 0,
        status: "pending",
    }]);
    assert.equal(persisted.state.goalPlan?.revision, 1);
});

test("continue only requires a completed current Run and non-empty input", async () => {
    const store = new InMemoryGoalStore();
    const initial = completedGoal();
    await store.save(initial);
    const coordinator = new GoalCoordinator({
        store,
        scheduler: new WaitingScheduler(store),
        runIdGenerator: () => "run-2",
    });

    const empty = requireFailure(await coordinator.continue(
        { goalId: initial.id, runId: initial.state.run.id },
        "   ",
    ));
    assert.equal(empty.error.code, "INVALID_GOAL_INPUT");
    assert.deepEqual(await store.restore(initial.id), initial);

    const waiting = {
        ...initial,
        state: {
            ...initial.state,
            run: (() => {
                const started = transition({
                    ...createRun("run-1"),
                }, { kind: "start" });
                if (!started.ok) throw new Error(started.error.message);
                const blocked = transition(started.state, {
                    kind: "decision",
                    decision: { kind: "wait", reason: "等待" },
                });
                if (!blocked.ok) throw new Error(blocked.error.message);
                return blocked.state;
            })(),
        },
    };
    await store.save(waiting);
    const wrongState = requireFailure(await coordinator.continue(
        { goalId: waiting.id, runId: waiting.state.run.id },
        "继续",
    ));
    assert.equal(wrongState.error.code, "GOAL_NOT_COMPLETED");
    assert.equal((await store.restore(initial.id))?.state.run.id, "run-1");

    const plan = completedGoal(true);
    const completedTodo = {
        ...plan,
        state: {
            ...plan.state,
            goalPlan: {
                revision: 1,
                items: [{ id: "todo-1", content: "已完成", position: 0, status: "completed" as const }],
            },
        },
    };
    await store.save(completedTodo);
    const noTodoCoordinator = new GoalCoordinator({
        store,
        scheduler: new WaitingScheduler(store),
        runIdGenerator: () => "run-3",
    });
    const noTodo = await noTodoCoordinator.continue(
        { goalId: completedTodo.id, runId: completedTodo.state.run.id },
        "继续",
    );
    assert.equal(noTodo.ok, true);
    const continued = await store.restore(completedTodo.id);
    assert.equal(continued?.state.run.id, "run-3");
    assert.deepEqual(continued?.state.goalPlan, completedTodo.state.goalPlan);
});

test("同一 Goal 的并发 continue 只消费一次 completed Run", async () => {
    const store = new InMemoryGoalStore();
    const initial = completedGoal();
    await store.save(initial);
    let nextId = 1;
    const scheduler = new WaitingScheduler(store);
    const coordinator = new GoalCoordinator({
        store,
        scheduler,
        runIdGenerator: () => `run-${++nextId}`,
    });

    const [first, second] = await Promise.all([
        coordinator.continue({ goalId: initial.id, runId: initial.state.run.id }, "第一次继续"),
        coordinator.continue({ goalId: initial.id, runId: initial.state.run.id }, "第二次继续"),
    ]);
    const failures = [first, second].filter((result) => !result.ok);
    assert.equal(failures.length, 1);
    assert.equal((failures[0] as Extract<GoalProgressResult, { readonly ok: false }>).error.code, "RUN_NOT_FOUND");
    assert.equal(scheduler.receivedRefs.length, 1);
    assert.equal((await store.restore(initial.id))?.state.messages.filter((message) => message.role === "user").length, 2);
});

test("commitContinuation 只提交下一 Run 而不调用 Scheduler", async () => {
    const store = new InMemoryGoalStore();
    const initial = completedGoal();
    await store.save(initial);
    const scheduler = new WaitingScheduler(store);
    const coordinator = new GoalCoordinator({
        store,
        scheduler,
        trajectoryStore: trajectoryStoreFor(store),
        runIdGenerator: () => "run-committed",
    });

    const result = await coordinator.commitContinuation(
        { goalId: initial.id, runId: initial.state.run.id },
        "继续执行下一项",
        "input-continue-1",
        undefined,
        "high",
        undefined,
        undefined,
        undefined,
        [{ name: "app.ts", text: "const n = 7;" }],
    );
    assert.deepEqual(result, { ok: true, goalId: initial.id, runId: "run-committed" });
    assert.deepEqual(scheduler.receivedRefs, []);

    const persisted = await store.restore(initial.id);
    assert.ok(persisted);
    assert.equal(persisted.state.run.id, "run-committed");
    assert.equal(persisted.state.run.status, "created");
    const restored = goalSnapshotCodec.decode(goalSnapshotCodec.encode(persisted));
    assert.equal(restored.state.modelSelection?.reasoningEffort, "high");
    const last = restored.state.messages.at(-1)!;
    assert.equal(last.role, "user");
    assert.equal(last.runId, "run-committed");
    assert.deepEqual(last.textAttachments, [{ name: "app.ts", text: "const n = 7;" }]);
    assert.equal(persisted.state.completedRuns?.[0]?.continuation?.messageId, "input-continue-1");
    assert.equal(persisted.state.completedRuns?.[0]?.continuation?.nextRunId, "run-committed");
    assert.equal(persisted.state.messages.at(-1)?.content, "继续执行下一项");

    const empty = await coordinator.commitContinuation(
        { goalId: initial.id, runId: "run-committed" },
        "   ",
        "input-continue-2",
    );
    assert.deepEqual(empty, { ok: false, code: "INVALID_GOAL_INPUT", message: "Continuation input must not be empty" });
    assert.equal((await store.restore(initial.id))?.state.run.id, "run-committed");
});

test("continuation without an explicit thinking effort uses the provider default", async () => {
    const store = new InMemoryGoalStore();
    const initial = completedGoal();
    await store.save({
        ...initial,
        state: {
            ...initial.state,
            modelSelection: { ...initial.state.modelSelection!, reasoningEffort: "high" },
        },
    });
    const coordinator = new GoalCoordinator({
        store,
        scheduler: new WaitingScheduler(store),
        runIdGenerator: () => "run-default",
    });

    const result = await coordinator.commitContinuation(
        { goalId: initial.id, runId: initial.state.run.id },
        "Continue with default effort",
        "input-default",
    );
    assert.equal(result.ok, true);
    assert.equal((await store.restore(initial.id))?.state.modelSelection?.reasoningEffort, undefined);
});

test("continuation inherits contextEpoch origin and authorized exposedToolIds across Runs", async () => {
    const store = new InMemoryGoalStore();
    const initial = completedGoal();
    const compactedGoal: Goal = {
        ...initial,
        definition: {
            ...initial.definition,
            profile: {
                ...initial.definition.profile,
                toolIds: ["read_file", "edit_file", "read_architecture", "propose_architecture"],
            },
        },
        state: {
            ...initial.state,
            run: {
                ...initial.state.run,
                committedThroughSequence: 10,
                // 上一轮曾发现提案工具；普通续聊只保留普通工具（包括只读图查询）。
                exposedToolIds: ["read_file", "edit_file", "read_architecture", "propose_architecture", "unauthorized_tool"],
                contextEpoch: {
                    version: 1,
                    number: 1,
                    conversationStartIndex: 1,
                    openedAtSequence: 6,
                    originRunId: initial.state.run.id,
                    originOpenedAtSequence: 6,
                    compactionSourceRunId: initial.state.run.id,
                },
            },
        },
    };
    await store.save(compactedGoal);
    const coordinator = new GoalCoordinator({
        store,
        scheduler: new WaitingScheduler(store),
        trajectoryStore: trajectoryStoreFor(store),
        runIdGenerator: () => "run-2",
    });

    const result = await coordinator.commitContinuation(
        { goalId: compactedGoal.id, runId: compactedGoal.state.run.id },
        "继续处理下一项",
        "input-epoch-inherit",
    );
    assert.equal(result.ok, true);
    const persisted = await store.restore(compactedGoal.id);
    assert.ok(persisted);
    assert.deepEqual(persisted.state.run.contextEpoch, {
        version: 1,
        number: 1,
        conversationStartIndex: 1,
        openedAtSequence: 0,
        originRunId: initial.state.run.id,
        originOpenedAtSequence: 6,
        compactionSourceRunId: initial.state.run.id,
    });
    assert.deepEqual(persisted.state.run.exposedToolIds, ["read_file", "edit_file", "read_architecture"]);
});

import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createGoal,
    GoalCoordinator,
    transition,
    type AgentProfile,
    type Goal,
    type GoalProgressResult,
    type RunScheduler,
    type RunnerResult,
} from "../src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { trajectoryStoreFor } from "./current-fixtures";

const profile: AgentProfile = {
    id: "profile-plan-mode",
    systemPrompt: "You are a planning agent.",
    instructions: [],
    toolIds: [],
};

class NoopScheduler implements RunScheduler {
    async schedule(): Promise<RunnerResult> {
        throw new Error("scheduler must not be called by enterPlanMode");
    }
}

function goal(): Goal {
    return createGoal({
        id: "goal-plan-mode",
        intent: "进入计划模式",
        promptBundleVersion: 1,
        profile,
        runId: "run-plan-mode",
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    });
}

function completedRun(initial: Goal): Goal {
    const started = transition(initial.state.run, { kind: "start" });
    if (!started.ok) throw new Error(started.error.message);
    const completed = transition(started.state, {
        kind: "decision",
        decision: { kind: "complete", summary: "已完成", completionEvidence: [] },
    });
    if (!completed.ok) throw new Error(completed.error.message);
    return { ...initial, state: { ...initial.state, run: completed.state } };
}

test("GoalCoordinator.enterPlanMode switches the current Run without materializing GoalPlan", async () => {
    const store = new InMemoryGoalStore();
    const initial = goal();
    await store.save(initial);
    const trajectory = trajectoryStoreFor(store);
    const coordinator = new GoalCoordinator({
        store,
        scheduler: new NoopScheduler(),
        trajectoryStore: trajectory,
    });

    const result = await coordinator.enterPlanMode({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.goal.state.run.mode, "plan");
    assert.equal(result.goal.state.goalPlan, undefined);
    assert.deepEqual(result.goal.state.messages, initial.state.messages);
    assert.deepEqual(trajectory.events.map((event) => event.eventType), [
        "plan_mode_entered",
        "state_committed",
    ]);

    const restored = await store.restore(initial.id);
    assert.equal(restored?.state.run.mode, "plan");
});

test("GoalCoordinator.enterPlanMode is idempotent and rejects a started normal Run", async () => {
    const store = new InMemoryGoalStore();
    const initial = goal();
    await store.save(initial);
    const coordinator = new GoalCoordinator({ store, scheduler: new NoopScheduler() });

    const first = await coordinator.enterPlanMode({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(first.ok, true);
    const second = await coordinator.enterPlanMode({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(second.ok, true);
    if (!second.ok) return;
    assert.equal(second.goal.state.goalPlan, undefined);

    const running = {
        ...second.goal,
        state: {
            ...second.goal.state,
            run: { ...second.goal.state.run, mode: "normal" as const, status: "running" as const },
        },
    };
    await store.save(running);
    const rejected: GoalProgressResult = await coordinator.enterPlanMode({
        goalId: running.id,
        runId: running.state.run.id,
    });
    assert.deepEqual(rejected, {
        ok: false,
        error: {
            code: "PLAN_MODE_BUSY",
            message: "Plan Mode can only be selected before run_started is committed or after a Run ends",
        },
    });
});

test("GoalCoordinator.enterPlanMode refuses an uncommitted run_started tail", async () => {
    const store = new InMemoryGoalStore();
    const initial = goal();
    await store.save(initial);
    const trajectory = trajectoryStoreFor(store);
    await trajectory.append({
        goalId: initial.id,
        runId: initial.state.run.id,
        phase: "executing",
        eventType: "run_started",
        payload: { type: "run_started" },
    });
    const coordinator = new GoalCoordinator({
        store,
        scheduler: new NoopScheduler(),
        trajectoryStore: trajectory,
    });

    const result = await coordinator.enterPlanMode({ goalId: initial.id, runId: initial.state.run.id });
    assert.deepEqual(result, {
        ok: false,
        error: {
            code: "PLAN_MODE_BUSY",
            message: "Plan Mode can only be selected before run_started is committed or after a Run ends",
        },
    });
    assert.equal((await store.restore(initial.id))?.state.run.mode, "normal");
    assert.deepEqual(trajectory.events.map((event) => event.payload.type), ["run_started"]);
});

test("GoalCoordinator.enterPlanMode selects only the next Run after completion and consumes it once", async () => {
    const store = new InMemoryGoalStore();
    const initial = goal();
    const completed = completedRun(initial);
    await store.save(completed);
    const scheduler = {
        async schedule(ref: { readonly goalId: string }) {
            const current = await store.restore(ref.goalId);
            assert.equal(current?.state.run.mode, "plan");
            const started = transition(current!.state.run, { kind: "start" });
            if (!started.ok) throw new Error(started.error.message);
            const completedRunState = transition(started.state, {
                kind: "decision",
                decision: { kind: "complete", summary: "已完成", completionEvidence: [] },
            });
            if (!completedRunState.ok) throw new Error(completedRunState.error.message);
            const finished = {
                ...current!,
                state: { ...current!.state, run: completedRunState.state },
            };
            await store.save(finished);
            return { ok: true as const, state: finished.state.run };
        },
    };
    const coordinator = new GoalCoordinator({ store, scheduler, runIdGenerator: () => "run-next" });

    const selected = await coordinator.enterPlanMode({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(selected.ok, true);
    if (!selected.ok) return;
    assert.equal(selected.goal.state.run.id, initial.state.run.id);
    assert.equal(selected.goal.state.run.mode, "normal");
    assert.equal(selected.goal.state.nextRunMode, "plan");

    const coordinatorAfterRestart = new GoalCoordinator({
        store,
        scheduler,
        runIdGenerator: () => "run-next",
    });
    const repeated = await coordinatorAfterRestart.enterPlanMode({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(repeated.ok, true);
    if (!repeated.ok) return;
    assert.equal(repeated.goal.state.nextRunMode, "plan");

    const continued = await coordinatorAfterRestart.continue(
        { goalId: initial.id, runId: initial.state.run.id },
        "继续计划任务",
    );
    assert.equal(continued.ok, true);
    if (!continued.ok) return;
    assert.equal(continued.goal.state.run.id, "run-next");
    assert.equal(continued.goal.state.run.mode, "plan");
    assert.equal(continued.goal.state.nextRunMode, undefined);

    const restored = await store.restore(initial.id);
    assert.equal(restored?.state.run.mode, "plan");
    assert.equal(restored?.state.nextRunMode, undefined);
});

/**
 * 构造已结束 Run 的 Goal，供三种终态共享同一预约规则。
 */
function endedGoal(status: "completed" | "failed" | "cancelled"): Goal {
    const initial = goal();
    const started = transition(initial.state.run, { kind: "start" });
    if (!started.ok) throw new Error(started.error.message);
    const ended = status === "cancelled"
        ? transition(started.state, { kind: "cancel" })
        : transition(started.state, {
            kind: "decision",
            decision: status === "completed"
                ? { kind: "complete", summary: "已完成", completionEvidence: [] }
                : { kind: "fail", error: "Model decision failed" },
        });
    if (!ended.ok) throw new Error(ended.error.message);
    return { ...initial, state: { ...initial.state, run: ended.state } };
}

/**
 * 记录下一 Run 的模式并在同一 Run 内完成，验证预约只影响新 Run。
 */
function planRunScheduler(store: InMemoryGoalStore, observedModes: string[]): RunScheduler {
    return {
        async schedule(ref) {
            const current = await store.restore(ref.goalId);
            if (current === undefined) throw new Error("The scheduled Goal disappeared");
            observedModes.push(current.state.run.mode);
            const started = transition(current.state.run, { kind: "start" });
            if (!started.ok) throw new Error(started.error.message);
            const completed = transition(started.state, {
                kind: "decision",
                decision: { kind: "complete", summary: "计划已就绪", completionEvidence: [] },
            });
            if (!completed.ok) throw new Error(completed.error.message);
            const finished = { ...current, state: { ...current.state, run: completed.state } };
            await store.save(finished);
            return { ok: true as const, state: finished.state.run };
        },
    };
}

for (const status of ["completed", "failed", "cancelled"] as const) {
    test(`${status} Run reserves Plan Mode for its next Run and consumes the reservation once`, async () => {
        const store = new InMemoryGoalStore();
        const ended = endedGoal(status);
        await store.save(ended);
        const scheduledModes: string[] = [];
        const coordinator = new GoalCoordinator({
            store,
            scheduler: planRunScheduler(store, scheduledModes),
            runIdGenerator: () => `run-after-${status}`,
        });

        const reserved = await coordinator.enterPlanMode({ goalId: ended.id, runId: ended.state.run.id });
        assert.equal(reserved.ok, true);
        if (!reserved.ok) return;
        assert.equal(reserved.goal.state.run.id, ended.state.run.id);
        assert.equal(reserved.goal.state.run.status, status);
        assert.equal(reserved.goal.state.run.mode, "normal");
        assert.equal(reserved.goal.state.nextRunMode, "plan");
        assert.deepEqual(reserved.goal.state.messages, ended.state.messages);
        assert.deepEqual(scheduledModes, [], "reserving Plan Mode must not start a Run");

        const repeated = await coordinator.enterPlanMode({ goalId: ended.id, runId: ended.state.run.id });
        assert.equal(repeated.ok, true);
        if (!repeated.ok) return;
        assert.equal(repeated.goal.state.nextRunMode, "plan");
        assert.deepEqual(repeated.goal.state.messages, ended.state.messages);

        const continued = await coordinator.continue(
            { goalId: ended.id, runId: ended.state.run.id },
            "开始计划",
        );
        assert.equal(continued.ok, true);
        if (!continued.ok) return;
        assert.equal(continued.goal.state.run.id, `run-after-${status}`);
        assert.equal(continued.goal.state.run.mode, "plan");
        assert.equal(continued.goal.state.nextRunMode, undefined);
        assert.deepEqual(scheduledModes, ["plan"]);
        const archived = continued.goal.state.completedRuns?.at(-1);
        assert.equal(archived?.runId, ended.state.run.id);
        assert.equal(archived?.status, status);

        const stale = await coordinator.continue(
            { goalId: ended.id, runId: ended.state.run.id },
            "重复发送",
        );
        assert.equal(stale.ok, false);
        if (stale.ok) return;
        assert.equal(stale.error.code, "RUN_NOT_FOUND");
        assert.deepEqual(scheduledModes, ["plan"]);
    });
}

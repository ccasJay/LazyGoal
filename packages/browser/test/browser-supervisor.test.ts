import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createGoal,
    GoalCoordinator,
    type AgentProfile,
    type Goal,
    type RunScheduler,
    type RunnerResult,
} from "../../runtime/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { BrowserGoalCommandService } from "../src/index";

const baseProfile: AgentProfile = {
    id: "profile-base",
    systemPrompt: "base",
    instructions: [],
    toolIds: ["read_file"],
};

const supervisorProfile: AgentProfile = {
    id: "supervisor",
    systemPrompt: "supervisor",
    instructions: [],
    toolIds: ["bash"],
};

class NoopScheduler implements RunScheduler {
    async schedule(): Promise<RunnerResult> {
        throw new Error("scheduler must not be called by promoteSupervisor");
    }
}

function goal(): Goal {
    return createGoal({
        id: "goal-supervisor",
        intent: "promote",
        promptBundleVersion: 1,
        profile: baseProfile,
        runId: "run-1",
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    });
}

async function service(options: {
    readonly supervisorProfile?: AgentProfile;
    readonly supervisorGoalId?: string;
    readonly coordinator?: GoalCoordinator;
    readonly goal?: Goal;
} = {}): Promise<{ readonly service: BrowserGoalCommandService; readonly store: InMemoryGoalStore; readonly goal: Goal }> {
    const store = new InMemoryGoalStore();
    const initial = options.goal ?? goal();
    await store.save(initial);
    return {
        store,
        goal: initial,
        service: new BrowserGoalCommandService({
            store,
            coordinator: options.coordinator ?? new GoalCoordinator({ store, scheduler: new NoopScheduler() }),
            supervisorProfile: () => options.supervisorProfile ?? supervisorProfile,
            findSupervisorGoalId: async () => options.supervisorGoalId,
        }),
    };
}

test("promoteSupervisor 提交一次提升并在重复调用时返回 existing", async () => {
    const { service: commands, store, goal } = await service();

    const first = await commands.promoteSupervisor(goal.id, { runId: "run-1" });
    assert.deepEqual(first, { ok: true, goalId: goal.id, runId: "run-1", existing: false });
    assert.equal((await store.restore(goal.id))?.definition.profile.id, "supervisor");

    const second = await commands.promoteSupervisor(goal.id, { runId: "run-1" });
    assert.deepEqual(second, { ok: true, goalId: goal.id, runId: "run-1", existing: true });
});

test("promoteSupervisor 拒绝其他 Goal 已持有 supervisor", async () => {
    const { service: commands, goal } = await service({ supervisorGoalId: "goal-other" });

    assert.deepEqual(await commands.promoteSupervisor(goal.id, { runId: "run-1" }), {
        ok: false,
        error: "supervisor_exists",
    });
});

test("promoteSupervisor 在 Profile 缺失时返回稳定错误", async () => {
    const store = new InMemoryGoalStore();
    const initial = goal();
    await store.save(initial);
    const commands = new BrowserGoalCommandService({
        store,
        coordinator: new GoalCoordinator({ store, scheduler: new NoopScheduler() }),
        findSupervisorGoalId: async () => undefined,
    });

    assert.deepEqual(await commands.promoteSupervisor(initial.id, { runId: "run-1" }), {
        ok: false,
        error: "supervisor_profile_unavailable",
    });
});

test("promoteSupervisor 拒绝过期 Run 与运行中的 Run", async () => {
    const { service: commands, store, goal } = await service();
    assert.deepEqual(await commands.promoteSupervisor(goal.id, { runId: "run-stale" }), {
        ok: false,
        error: "stale_run",
    });

    const running: Goal = {
        ...goal,
        state: { ...goal.state, run: { ...goal.state.run, status: "running" } },
    };
    await store.save(running);
    assert.deepEqual(await commands.promoteSupervisor(goal.id, { runId: "run-1" }), {
        ok: false,
        error: "supervisor_busy",
    });
});

test("promoteSupervisor 在协调器缺少能力时返回稳定错误", async () => {
    const store = new InMemoryGoalStore();
    const initial = goal();
    await store.save(initial);
    const commands = new BrowserGoalCommandService({
        store,
        coordinator: { enterPlanMode: async () => ({ ok: false, error: { code: "PLAN_MODE_BUSY", message: "" } }) },
        supervisorProfile: () => supervisorProfile,
        findSupervisorGoalId: async () => undefined,
    });

    assert.deepEqual(await commands.promoteSupervisor(initial.id, { runId: "run-1" }), {
        ok: false,
        error: "supervisor_failed",
    });
});

test("releaseSupervisor 恢复原 Profile 并在重复调用时返回 existing", async () => {
    const { service: commands, store, goal } = await service();
    await commands.promoteSupervisor(goal.id, { runId: "run-1" });

    const released = await commands.releaseSupervisor(goal.id, { runId: "run-1" });
    assert.deepEqual(released, { ok: true, goalId: goal.id, runId: "run-1", existing: false });
    const restored = await store.restore(goal.id);
    assert.equal(restored?.definition.profile.id, "profile-base");
    assert.equal(restored?.definition.supervisor, undefined);

    const repeated = await commands.releaseSupervisor(goal.id, { runId: "run-1" });
    assert.deepEqual(repeated, { ok: true, goalId: goal.id, runId: "run-1", existing: true });
});

test("releaseSupervisor 拒绝运行中的 supervisor", async () => {
    const { service: commands, store, goal } = await service();
    await commands.promoteSupervisor(goal.id, { runId: "run-1" });
    const promoted = (await store.restore(goal.id))!;
    await store.save({
        ...promoted,
        state: { ...promoted.state, run: { ...promoted.state.run, status: "running" } },
    });

    assert.deepEqual(await commands.releaseSupervisor(goal.id, { runId: "run-1" }), {
        ok: false,
        error: "supervisor_busy",
    });
});

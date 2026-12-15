import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    GoalCoordinator,
    resolveAuthorizedToolDefinitions,
    saveGoalWithSessionState,
    transition,
    type AgentProfile,
    type Goal,
    type RunScheduler,
    type RunnerResult,
} from "../src/index";
import { goalSnapshotCodec, InMemoryGoalStore } from "../../storage/src/index";
import { createDefaultToolRegistrations } from "../../tools/src/index";
import { InMemoryToolRegistry } from "../../tool-core/src/index";
import { trajectoryStoreFor } from "./current-fixtures";

const baseProfile: AgentProfile = {
    id: "profile-base",
    systemPrompt: "You are a coding agent.",
    instructions: ["Keep changes small."],
    toolIds: ["read_file", "write_file", "bash"],
};

const supervisorProfile: AgentProfile = {
    id: "supervisor",
    name: "Supervisor",
    systemPrompt: "You supervise this workspace.",
    instructions: ["Only inspect."],
    toolIds: ["bash", "read_file"],
};

class NoopScheduler implements RunScheduler {
    async schedule(): Promise<RunnerResult> {
        throw new Error("scheduler must not be called by promoteSupervisor");
    }
}

function goal(withAuthorization = true): Goal {
    const base = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        id: "goal-supervisor",
        intent: "become supervisor",
        promptBundleVersion: 1,
        profile: baseProfile,
        runId: "run-supervisor",
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    });
    if (!withAuthorization) return base;
    return {
        ...base,
        definition: {
            ...base.definition,
            triggerContext: {
                triggerId: "trigger-1",
                authorization: {
                    workspace: { mode: "shared", projectRoot: "/project", executionRoot: "/project" },
                    toolIds: ["read_file"],
                },
            },
        },
    };
}

function ended(initial: Goal, status: "completed" | "failed"): Goal {
    const started = transition(initial.state.run, { kind: "start" });
    if (!started.ok) throw new Error(started.error.message);
    const decision = status === "completed"
        ? { kind: "complete" as const, summary: "done", evidenceSequences: [] }
        : { kind: "fail" as const, error: "failed" };
    const finished = transition(started.state, { kind: "decision", decision });
    if (!finished.ok) throw new Error(finished.error.message);
    return { ...initial, state: { ...initial.state, run: finished.state } };
}

test("promoteSupervisor 原子提交角色与绑定，不扩大触发授权", async () => {
    const store = new InMemoryGoalStore();
    const initial = goal();
    await store.save(initial);
    const coordinator = new GoalCoordinator({ store, scheduler: new NoopScheduler(), supervisorDefinition: supervisorProfile });

    const result = await coordinator.promoteSupervisor(
        { goalId: initial.id, runId: initial.state.run.id },
        { promotedBy: "run-supervisor" },
    );

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.goal.definition.profile.id, "supervisor");
    assert.deepEqual(result.goal.definition.profile.toolIds, ["bash", "read_file"]);
    assert.deepEqual(result.goal.definition.triggerContext, initial.definition.triggerContext);
    assert.equal(result.goal.definition.supervisor?.baseProfile.id, "profile-base");
    assert.deepEqual(result.goal.definition.supervisor?.baseProfile.toolIds, baseProfile.toolIds);
    assert.equal(result.goal.definition.supervisor?.promotedBy, "run-supervisor");

    const repeated = await coordinator.promoteSupervisor(
        { goalId: initial.id, runId: initial.state.run.id },
        { promotedBy: "run-supervisor" },
    );
    assert.equal(repeated.ok, true);
    if (!repeated.ok) return;
    assert.equal(repeated.goal.definition.supervisor?.promotedAt, result.goal.definition.supervisor?.promotedAt);
});

test("promoteSupervisor 拒绝 running Run 且不修改快照", async () => {
    const store = new InMemoryGoalStore();
    const initial = goal();
    const running: Goal = {
        ...initial,
        state: { ...initial.state, run: { ...initial.state.run, status: "running" } },
    };
    await store.save(running);
    const coordinator = new GoalCoordinator({ store, scheduler: new NoopScheduler(), supervisorDefinition: supervisorProfile });

    const result = await coordinator.promoteSupervisor(
        { goalId: running.id, runId: running.state.run.id },
        { promotedBy: "run-supervisor" },
    );

    assert.deepEqual(result, {
        ok: false,
        error: { code: "SUPERVISOR_BUSY", message: "supervisor promotion requires a created or ended Run" },
    });
    assert.equal((await store.restore(running.id))?.definition.profile.id, "profile-base");
});

test("promoteSupervisor 允许在结束后提升，并保留原 Profile 供卸任", async () => {
    const store = new InMemoryGoalStore();
    const initial = ended(goal(), "completed");
    await store.save(initial);
    const coordinator = new GoalCoordinator({ store, scheduler: new NoopScheduler(), supervisorDefinition: supervisorProfile });

    const result = await coordinator.promoteSupervisor(
        { goalId: initial.id, runId: initial.state.run.id },
        { promotedBy: "run-supervisor" },
    );

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.goal.state.run.status, "completed");
    assert.equal(result.goal.definition.supervisor?.baseProfile.id, "profile-base");
});

test("promoteSupervisor 不为没有触发授权的 Goal 增加基础定义未声明的工具", async () => {
    const store = new InMemoryGoalStore();
    const original = goal(false);
    const initial: Goal = {
        ...original,
        definition: { ...original.definition, profile: { ...baseProfile, toolIds: ["read_file"] } },
    };
    await store.save(initial);
    const coordinator = new GoalCoordinator({ store, scheduler: new NoopScheduler(), supervisorDefinition: supervisorProfile });

    const result = await coordinator.promoteSupervisor(
        { goalId: initial.id, runId: initial.state.run.id },
        { promotedBy: "run-supervisor" },
    );

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.goal.definition.triggerContext, undefined);
    assert.equal(result.goal.definition.profile.id, "supervisor");
    assert.deepEqual(result.goal.definition.profile.toolIds, ["read_file"]);
});

test("releaseSupervisor 从持久化恢复原定义，不重建较宽的触发授权", async () => {
    const store = new InMemoryGoalStore();
    const initial = goal();
    await store.save(initial);
    const coordinator = new GoalCoordinator({ store, scheduler: new NoopScheduler(), supervisorDefinition: supervisorProfile });
    const promoted = await coordinator.promoteSupervisor(
        { goalId: initial.id, runId: initial.state.run.id },
        { promotedBy: "run-supervisor" },
    );
    assert.equal(promoted.ok, true);
    if (!promoted.ok) return;

    const persisted = goalSnapshotCodec.decode(JSON.parse(JSON.stringify(goalSnapshotCodec.encode(promoted.goal))));
    await store.save(persisted);
    const registry = new InMemoryToolRegistry(createDefaultToolRegistrations("/project"));
    assert.deepEqual(resolveAuthorizedToolDefinitions(persisted, registry).map(tool => tool.id), ["read_file"]);

    const released = await coordinator.releaseSupervisor({
        goalId: initial.id,
        runId: initial.state.run.id,
    });

    assert.equal(released.ok, true);
    if (!released.ok) return;
    assert.equal(released.goal.definition.supervisor, undefined);
    assert.deepEqual(released.goal.definition.profile, baseProfile);
    assert.deepEqual(released.goal.definition.triggerContext, initial.definition.triggerContext);
    assert.deepEqual(resolveAuthorizedToolDefinitions(released.goal, registry).map(tool => tool.id), ["read_file"]);

    const repeated = await coordinator.releaseSupervisor({
        goalId: initial.id,
        runId: initial.state.run.id,
    });
    assert.equal(repeated.ok, true);
});

test("Run 进入终态后仍保留 supervisor 身份", async () => {
    for (const status of ["completed", "failed"] as const) {
        const store = new InMemoryGoalStore();
        const initial = goal();
        await store.save(initial);
        const coordinator = new GoalCoordinator({ store, scheduler: new NoopScheduler(), supervisorDefinition: supervisorProfile });
        const promoted = await coordinator.promoteSupervisor(
            { goalId: initial.id, runId: initial.state.run.id },
            { promotedBy: "run-supervisor" },
        );
        if (!promoted.ok) throw new Error("promotion failed");

        const saved = await saveGoalWithSessionState(store, ended(promoted.goal, status));
        assert.equal(saved.definition.supervisor?.baseProfile.id, "profile-base", `${status} 不应释放身份`);
    }
});

test("releaseSupervisor 拒绝运行中的 Run", async () => {
    const store = new InMemoryGoalStore();
    const initial = goal();
    await store.save(initial);
    const coordinator = new GoalCoordinator({ store, scheduler: new NoopScheduler(), supervisorDefinition: supervisorProfile });
    await coordinator.promoteSupervisor(
        { goalId: initial.id, runId: initial.state.run.id },
        { promotedBy: "run-supervisor" },
    );
    const running: Goal = {
        ...(await store.restore(initial.id))!,
        state: { ...(await store.restore(initial.id))!.state, run: { ...(await store.restore(initial.id))!.state.run, status: "running" } },
    };
    await store.save(running);

    const released = await coordinator.releaseSupervisor({ goalId: initial.id, runId: "run-supervisor" });
    assert.deepEqual(released, {
        ok: false,
        error: { code: "SUPERVISOR_BUSY", message: "supervisor promotion requires a created or ended Run" },
    });
});

test("提升与卸任各写一条轨迹事实且只属于该 Goal", async () => {
    const store = new InMemoryGoalStore();
    const initial = goal();
    await store.save(initial);
    const trajectory = trajectoryStoreFor(store);
    const coordinator = new GoalCoordinator({
        store,
        scheduler: new NoopScheduler(),
        trajectoryStore: trajectory,
        supervisorDefinition: supervisorProfile,
    });

    const promoted = await coordinator.promoteSupervisor(
        { goalId: initial.id, runId: initial.state.run.id },
        { promotedBy: "run-supervisor" },
    );
    assert.equal(promoted.ok, true);
    const released = await coordinator.releaseSupervisor({
        goalId: initial.id,
        runId: initial.state.run.id,
    });
    assert.equal(released.ok, true);

    const supervisorFacts = trajectory.events.filter((event) => event.payload.type.startsWith("supervisor_"));
    assert.deepEqual(supervisorFacts.map((event) => event.payload), [
        { type: "supervisor_promoted", supervisorProfileId: "supervisor", baseProfileId: "profile-base" },
        { type: "supervisor_released", profileId: "profile-base" },
    ]);
    assert.deepEqual([...new Set(trajectory.events.map((event) => event.goalId))], [initial.id]);
});

import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createGoal,
    GoalCoordinator,
    InlineScheduler,
    Runner,
    SessionManager,
    TrajectoryCheckpointCommitter,
    type AgentDecision,
    type AgentProfile,
    type AgentProfileRegistry,
    type Goal,
    type StepExecutionInput,
    type StepExecutor,
} from "../src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { currentProtocols, trajectoryStoreFor } from "./current-fixtures";

const profile: AgentProfile = {
    id: "route-receipt-profile",
    systemPrompt: "Test",
    instructions: ["Test"],
    toolIds: [],
};

const profiles: AgentProfileRegistry = {
    get(profileId: string): AgentProfile | undefined {
        return profileId === profile.id ? profile : undefined;
    },
};

function waitingRouteApprovalGoal(goalId: string): Goal {
    const goal = createGoal({
        ...currentProtocols,
        id: goalId,
        runId: `run-${goalId}`,
        intent: "实现修复",
        promptBundleVersion: 1,
        profile,
        mode: "plan",
    });
    return {
        ...goal,
        state: {
            ...goal.state,
            run: {
                ...goal.state.run,
                status: "waiting",
                approvedTask: { objective: "实现修复", completionCriteria: [] },
                planRoute: {
                    revision: 1,
                    nextStageIndex: 0,
                    nextStageOrdinal: 2,
                    stages: [{
                        stageId: "stage-1",
                        revision: 1,
                        status: "pending",
                        target: "实现修复",
                        acceptanceCriteria: ["行为正确"],
                    }],
                },
                pendingInteraction: {
                    kind: "plan_route_approval",
                    requestId: "route-approval-1",
                    baseRevision: 1,
                    candidate: {
                        stages: [
                            { target: "实现修复", acceptanceCriteria: ["行为正确"] },
                            { target: "编写报告", acceptanceCriteria: ["报告完整"] },
                        ],
                    },
                    reason: "新证据扩大了交付范围",
                    approvalRequest: "是否批准扩展后的路线？",
                },
            },
        },
    };
}

/** 每次调用都装配独立会话所有者，用于模拟进程重启后的重新连接。 */
function createSessions(store: InMemoryGoalStore): SessionManager {
    const trajectory = trajectoryStoreFor(store);
    const committer = new TrajectoryCheckpointCommitter({ store, trajectoryStore: trajectory });
    const executor: StepExecutor = {
        async reviewCompletion() { return { kind: "accept" }; },
        async decide(input: StepExecutionInput) {
            return {
                kind: "decision" as const,
                decision: { kind: "complete", summary: "完成", evidenceSequences: [] } as AgentDecision,
                modelContextFrame: {
                    stage: "decide" as const,
                    epochNumber: input.goal.state.run.contextEpoch.number,
                    conversationPosition: input.goal.state.messages.length,
                    sections: [],
                },
            };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({ store, trajectoryStore: trajectory, executor, checkpointCommitter: committer });
    const coordinator = new GoalCoordinator({
        store,
        scheduler: new InlineScheduler(runner),
        checkpointCommitter: committer,
    });
    return new SessionManager({
        store,
        committer,
        coordinator,
        profiles,
        runIdGenerator: () => "run-route-receipt-next",
    });
}

function routeDecisionMessages(goal: Goal, marker: string): number {
    return goal.state.messages.filter((message) => message.role === "user" && message.content.includes(marker)).length;
}

test("回应已提交但宿主失联：按原身份查询与重试确认唯一应用", async () => {
    const store = new InMemoryGoalStore();
    const goal = waitingRouteApprovalGoal("goal-route-receipt");
    await store.save(goal);
    const sessions = createSessions(store);

    const input = {
        kind: "respond" as const,
        inputId: "input-route-approve",
        runId: goal.state.run.id,
        requestId: "route-approval-1",
        response: { kind: "approve_plan_route_revision" as const },
    };
    const sent = await sessions.sendSessionInput(goal.id, input);
    assert.equal(sent.ok, true);
    assert.equal(sent.ok && sent.existing, false);
    await sessions.waitForIdle();

    const applied = (await store.restore(goal.id))!;
    assert.equal(applied.state.run.planRoute?.revision, 2);
    assert.equal(routeDecisionMessages(applied, "approved the revised Plan route"), 1);

    // 宿主未收到结果时按同一身份查询：收据已应用。
    const queried = await sessions.querySessionInput(goal.id, input.inputId);
    assert.equal(queried.ok && queried.found, true);
    assert.equal(queried.ok && queried.found && queried.receipt.status, "applied");

    // 重试返回原收据，不追加消息、不再次修订路线。
    const retried = await sessions.sendSessionInput(goal.id, input);
    assert.equal(retried.ok, true);
    assert.equal(retried.ok && retried.existing, true);
    await sessions.waitForIdle();
    const afterRetry = (await store.restore(goal.id))!;
    assert.equal(afterRetry.state.run.planRoute?.revision, 2, "路线只修订一次");
    assert.equal(routeDecisionMessages(afterRetry, "approved the revised Plan route"), 1, "决定消息只追加一次");
});

test("进程重启后按同一收据对账：已应用的决定不会重新调度", async () => {
    const store = new InMemoryGoalStore();
    const goal = waitingRouteApprovalGoal("goal-route-restart");
    await store.save(goal);
    const first = createSessions(store);
    const input = {
        kind: "respond" as const,
        inputId: "input-route-restart",
        runId: goal.state.run.id,
        requestId: "route-approval-1",
        response: { kind: "approve_plan_route_revision" as const },
    };
    assert.equal((await first.sendSessionInput(goal.id, input)).ok, true);
    await first.waitForIdle();
    const committed = (await store.restore(goal.id))!;

    // 模拟重启：新的会话所有者只读取已提交快照与账本。
    const second = createSessions(store);
    const retried = await second.sendSessionInput(goal.id, input);
    assert.equal(retried.ok, true);
    assert.equal(retried.ok && retried.existing, true);
    await second.waitForIdle();

    const reconciled = (await store.restore(goal.id))!;
    assert.equal(reconciled.state.run.planRoute?.revision, committed.state.run.planRoute?.revision);
    assert.equal(reconciled.state.messages.length, committed.state.messages.length, "重启对账不追加消息");
    const events = await trajectoryStoreFor(store).read({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(
        events.filter((event) => event.eventType === "run_plan_route_revised").length,
        1,
        "同一回应只产生一次路线修订事实",
    );
});

test("并发同身份提交只应用一次：另一个请求返回原收据", async () => {
    const store = new InMemoryGoalStore();
    const goal = waitingRouteApprovalGoal("goal-route-concurrent");
    await store.save(goal);
    const sessions = createSessions(store);
    const input = {
        kind: "respond" as const,
        inputId: "input-route-concurrent",
        runId: goal.state.run.id,
        requestId: "route-approval-1",
        response: { kind: "reject_plan_route_revision" as const },
    };

    const [left, right] = await Promise.all([
        sessions.sendSessionInput(goal.id, input),
        sessions.sendSessionInput(goal.id, input),
    ]);
    assert.equal(left.ok, true);
    assert.equal(right.ok, true);
    assert.equal([left, right].filter((result) => result.ok && result.existing === false).length, 1, "并发请求只应用一次");
    await sessions.waitForIdle();

    const settled = (await store.restore(goal.id))!;
    assert.equal(settled.state.run.planRoute?.revision, 1, "保留原路线");
    assert.equal(routeDecisionMessages(settled, "kept the current Plan route"), 1);
});

test("无效候选是明确的业务拒绝，不伪装成结果未知且保留等待", async () => {
    const store = new InMemoryGoalStore();
    const goal = waitingRouteApprovalGoal("goal-route-noop");
    const noopCandidate: Goal = {
        ...goal,
        state: {
            ...goal.state,
            run: {
                ...goal.state.run,
                pendingInteraction: {
                    kind: "plan_route_approval",
                    requestId: "route-approval-1",
                    baseRevision: 1,
                    candidate: { stages: [{ target: "实现修复", acceptanceCriteria: ["行为正确"] }] },
                    reason: "没有实际变更",
                    approvalRequest: "是否批准？",
                },
            },
        },
    };
    await store.save(noopCandidate);
    const sessions = createSessions(store);

    const rejected = await sessions.sendSessionInput(noopCandidate.id, {
        kind: "respond",
        inputId: "input-route-noop",
        runId: noopCandidate.state.run.id,
        requestId: "route-approval-1",
        response: { kind: "approve_plan_route_revision" },
    });
    assert.equal(rejected.ok, false);
    assert.equal(rejected.ok === false && rejected.code, "INTERACTION_MISMATCH", "候选无效是明确拒绝而不是结果未知");

    const unchanged = (await store.restore(noopCandidate.id))!;
    assert.equal(unchanged.state.run.status, "waiting");
    assert.equal(unchanged.state.run.pendingInteraction?.kind, "plan_route_approval");
    assert.equal(unchanged.state.run.planRoute?.revision, 1);
    const queried = await sessions.querySessionInput(noopCandidate.id, "input-route-noop");
    assert.equal(queried.ok && queried.found, false, "业务拒绝不写入账本");
});

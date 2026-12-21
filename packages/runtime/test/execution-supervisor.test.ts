import assert from "node:assert/strict";
import { test } from "node:test";

import { ExecutionAbortedError } from "../../execution-control/src/index";
import { InMemoryGoalStore, goalSnapshotCodec } from "../../storage/src/index";
import { createTestBinding, openObjectSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";
import {
    createGoal,
    DEFAULT_GOAL_MODEL_SELECTION,
    GoalCoordinator,
    InlineScheduler,
    Runner,
    transition,
    type AgentProfile,
    type Goal,
    type StepExecutionInput,
    type StepExecutor,
} from "../src/index";
import { ExecutionLifecycleEmitter, type ExecutionLifecycleEvent } from "../src/execution-lifecycle";
import {
    deriveResumeSupervisionState,
    ExecutionSupervisor,
} from "../src/execution-supervisor";
import {
    defaultSupervisionPolicy,
    type SupervisionContext,
    type SupervisionDecision,
    type SupervisionPolicy,
} from "../src/supervision-policy";
import { planGenerationBudget } from "../src/generation-budget";
import { allocateImmutableEvent } from "../src/trajectory";
import { createAwaitingApprovalGoal } from "./action-approval-fixtures";
import { currentProtocols, trajectoryStoreFor, withDiscoveredProfileTools } from "./current-fixtures";

const profile: AgentProfile = {
    id: "supervisor-profile",
    systemPrompt: "Test supervision decisions.",
    instructions: ["Follow the task."],
    toolIds: ["probe"],
};

function createSupervisorGoal(id: string, options: { readonly maxSteps?: number } = {}): Goal {
    return withDiscoveredProfileTools(createGoal({
        ...currentProtocols,
        promptBundleVersion: 1,
        id,
        intent: "Exercise execution supervision.",
        profile,
        runId: `${id}-run`,
        maxSteps: options.maxSteps ?? 8,
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    }));
}

function probeRegistration(executed: string[]) {
    return createTestToolRegistration({
        definition: {
            id: "probe",
            description: "Supervision probe",
            inputBinding: createTestBinding("test.supervisor.probe", openObjectSchema()),
            isReadOnly: true,
        },
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute({ input }) {
            executed.push(JSON.stringify(input));
            return { kind: "success", output: "ok", summary: "observed" };
        },
    });
}

function deferred() {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => { resolve = done; });
    return { promise, resolve };
}

function context(overrides: Partial<SupervisionContext> = {}): SupervisionContext {
    return {
        goalId: "goal-unit",
        runId: "run-unit",
        stepIndex: 1,
        stepCount: 0,
        status: "running",
        budget: { prioritizeVerification: false },
        pendingSteerCount: 0,
        interruptionPending: false,
        ...overrides,
    };
}

function eventReport(kind: "BeforeModelRequest" | "AfterToolBatch" = "BeforeModelRequest") {
    if (kind === "AfterToolBatch") {
        return {
            kind,
            goalId: "goal-unit",
            runId: "run-unit",
            stepIndex: 1,
            batchId: "batch-1",
            toolCallCount: 2,
            outcomes: { success: 2, failure: 0, rejected: 0, unknown: 0 },
        } as const;
    }
    return {
        kind,
        goalId: "goal-unit",
        runId: "run-unit",
        stepIndex: 1,
        stage: "decide" as const,
        repair: false,
    } as const;
}

test("监督策略默认保守继续，并在已中止、待 Steer 或待 Interrupt 时丢弃决定", async () => {
    assert.deepEqual(defaultSupervisionPolicy(
        new ExecutionLifecycleEmitter().report(eventReport()),
        context(),
    ), { kind: "Continue" });

    let calls = 0;
    const policy: SupervisionPolicy = () => {
        calls += 1;
        return { kind: "Stop", reason: "max_steps_exceeded" };
    };
    const supervisor = new ExecutionSupervisor({ policy });
    const event = new ExecutionLifecycleEmitter().report(eventReport());
    assert.deepEqual(await supervisor.assess(event, context({ pendingSteerCount: 1 })), { kind: "Continue" });
    assert.deepEqual(await supervisor.assess(event, context({ interruptionPending: true })), { kind: "Continue" });
    assert.equal(calls, 0);

    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
        () => supervisor.assess(event, context(), { signal: controller.signal }),
        (error: unknown) => error instanceof ExecutionAbortedError,
    );
    assert.deepEqual(await supervisor.assess(event, context()), { kind: "Stop", reason: "max_steps_exceeded" });
    assert.equal(calls, 1);

    const informing = new ExecutionSupervisor({
        policy: () => ({ kind: "Inform", guidance: "budget_pressure" }),
    });
    assert.deepEqual(await informing.assess(event, context()), { kind: "Inform", guidance: "budget_pressure" });
    assert.deepEqual(informing.lastGuidance, { kind: "Inform", guidance: "budget_pressure" });
});

test("恢复状态从已提交 Snapshot 与 Trajectory 重建活动批次，不重复已结算动作", () => {
    const base = createSupervisorGoal("goal-resume-state");
    const batchGoal: Goal = {
        ...base,
        state: {
            ...base.state,
            run: {
                ...base.state.run,
                status: "running",
                stepCount: 1,
                committedThroughSequence: 2,
                pendingAction: {
                    action: { actionId: "action-b", toolId: "probe", input: {} },
                    status: "awaiting_approval",
                },
                pendingActionBatch: {
                    batchId: "batch-resume",
                    remaining: [{ actionId: "action-c", toolId: "probe", input: {} }],
                },
            },
        },
    };
    const batchFact = allocateImmutableEvent({
        goalId: batchGoal.id,
        runId: batchGoal.state.run.id,
        phase: "executing",
        eventType: "decide_batch_accepted",
        payload: {
            type: "decide_batch_accepted",
            batchId: "batch-resume",
            callIds: ["action-a", "action-b", "action-c"],
            remainingCount: 2,
        },
    }, 1);
    const observedFact = allocateImmutableEvent({
        goalId: batchGoal.id,
        runId: batchGoal.state.run.id,
        phase: "executing",
        actionId: "action-a",
        eventType: "observation_recorded",
        payload: {
            type: "observation_recorded",
            actionId: "action-a",
            observation: { kind: "success", output: "ok", summary: "observed" },
        },
    }, 2);

    const derived = deriveResumeSupervisionState(batchGoal, [batchFact, observedFact]);
    assert.equal(derived.facts.resumeKind, "pending_action");
    assert.equal(derived.facts.pendingActionId, "action-b");
    assert.equal(derived.facts.pendingBatchId, "batch-resume");
    assert.deepEqual(derived.activeBatch, {
        batchId: "batch-resume",
        actionIds: ["action-a", "action-b", "action-c"],
        outcomes: { "action-a": "success" },
    });
});

test("默认 Continue 保持正常模型请求次数与既有 Step", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const goal = createSupervisorGoal("goal-default-continue");
    await store.save(goal);
    const events: ExecutionLifecycleEvent[] = [];
    const policyEvents: string[] = [];
    const executed: string[] = [];
    let calls = 0;
    const executor: StepExecutor = {
        async decide() {
            calls += 1;
            return calls === 1
                ? {
                    kind: "decision",
                    decision: {
                        kind: "tool_call",
                        action: { actionId: "action-1", toolId: "probe", input: { value: 1 } },
                    },
                }
                : {
                    kind: "decision",
                    decision: { kind: "complete", summary: "Done", evidenceSequences: [] },
                };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const policy: SupervisionPolicy = (event) => {
        policyEvents.push(event.kind);
        return { kind: "Continue" };
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor,
        toolRegistry: { get: (id) => id === "probe" ? probeRegistration(executed) : undefined },
        lifecycleObserver: (event) => events.push(event),
        supervisionPolicy: policy,
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(calls, 2);
    assert.equal(executed.length, 1);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "completed");
    assert.equal(saved?.state.run.stepCount, 2);
    assert.deepEqual(events.map((event) => event.kind), [
        "BeforeModelRequest",
        "AfterModelResponse",
        "BeforeToolExecution",
        "AfterToolExecution",
        "BeforeModelRequest",
        "AfterModelResponse",
        "BeforeCompletion",
        "BeforeTermination",
    ]);
    assert.deepEqual(policyEvents, events.map((event) => event.kind));
});

test("多调用批次只产生一次 AfterToolBatch 评估且不增加模型请求", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const goal = createSupervisorGoal("goal-batch-supervision");
    await store.save(goal);
    const events: ExecutionLifecycleEvent[] = [];
    const executed: string[] = [];
    let calls = 0;
    const executor: StepExecutor = {
        async decide() {
            calls += 1;
            if (calls === 1) {
                return {
                    kind: "batch",
                    decisions: ["a", "b", "c"].map(name => ({
                        kind: "tool_call" as const,
                        action: { actionId: `action-${name}`, toolId: "probe", input: { name } },
                    })),
                };
            }
            return {
                kind: "decision",
                decision: { kind: "complete", summary: "Done", evidenceSequences: [] },
            };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const policyEvents: string[] = [];
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor,
        toolRegistry: { get: (id) => id === "probe" ? probeRegistration(executed) : undefined },
        lifecycleObserver: (event) => events.push(event),
        supervisionPolicy: (event) => {
            policyEvents.push(event.kind);
            return { kind: "Continue" };
        },
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(calls, 2, "已接纳批次直接消费，不应增加模型请求");
    assert.equal(executed.length, 3);
    assert.equal(events.filter((event) => event.kind === "AfterToolBatch").length, 1);
    assert.equal(policyEvents.filter((kind) => kind === "AfterToolBatch").length, 1);
    assert.equal(events.filter((event) => event.kind === "AfterToolExecution").length, 3);
    assert.equal(events.filter((event) => event.kind === "BeforeToolExecution").length, 3);
    assert.equal(events.filter((event) => event.kind === "BeforeModelRequest").length, 2);
    assert.equal(events.filter((event) => event.kind === "AfterModelResponse").length, 2);
    const batchEventIndex = events.findIndex((event) => event.kind === "AfterToolBatch");
    const lastToolExecutionIndex = events.map((event) => event.kind).lastIndexOf("AfterToolExecution");
    const secondRequestIndex = events.map((event) => event.kind).indexOf("BeforeModelRequest", 1);
    assert.ok(batchEventIndex > lastToolExecutionIndex);
    assert.ok(batchEventIndex < secondRequestIndex);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "completed");
});

test("Inform、Recommend 与 Recover 使用既有路径且不制造额外模型调用", async () => {
    for (const decision of [
        { kind: "Inform", guidance: "budget_pressure" },
        { kind: "Recommend", guidance: "completion" },
        { kind: "Recover", reason: "resume_context" },
        { kind: "Finalize", reason: "budget_pressure" },
    ] as const satisfies readonly SupervisionDecision[]) {
        const store = new InMemoryGoalStore();
        const trajectory = trajectoryStoreFor(store);
        const goal = createSupervisorGoal(`goal-safe-${decision.kind}`);
        await store.save(goal);
        let calls = 0;
        const executor: StepExecutor = {
            async decide(input) {
                assert.deepEqual(input.supervision, decision);
                calls += 1;
                return {
                    kind: "decision",
                    decision: { kind: "complete", summary: "Done", evidenceSequences: [] },
                };
            },
            async think() { throw new Error("unexpected Think call"); },
        };
        const runner = new Runner({
            store,
            trajectoryStore: trajectory,
            executor,
            supervisionPolicy: () => decision,
        });
        const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
        assert.equal(result.ok, true);
        assert.equal(calls, 1, decision.kind);
        const saved = await store.restore(goal.id);
        assert.equal(saved?.state.run.status, "completed", decision.kind);
        const trajectoryEvents = await trajectory.read({ goalId: goal.id, runId: goal.state.run.id });
        assert.equal(trajectoryEvents.filter((event) => event.eventType === "run_completed").length, 1);
    }
});

test("Finalize 在完成前映射到既有完成复核与终态提交", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const goal = createSupervisorGoal("goal-finalize");
    await store.save(goal);
    const events: ExecutionLifecycleEvent[] = [];
    let calls = 0;
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: {
            async decide() {
                calls += 1;
                return {
                    kind: "decision",
                    decision: { kind: "complete", summary: "Done", evidenceSequences: [] },
                };
            },
            async think() { throw new Error("unexpected Think call"); },
        },
        lifecycleObserver: (event) => events.push(event),
        supervisionPolicy: (event) => event.kind === "BeforeCompletion"
            ? { kind: "Finalize", reason: "completion_candidate" }
            : { kind: "Continue" },
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(calls, 1);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "completed");
    assert.deepEqual(events.slice(-2).map((event) => event.kind), ["BeforeCompletion", "BeforeTermination"]);
    const terminal = events.at(-1);
    assert.ok(terminal?.kind === "BeforeTermination" && terminal.outcome === "completed");
});

test("Stop 在模型请求前由既有终态路径终止且不增加尝试或工具副作用", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const goal = createSupervisorGoal("goal-stop-before-model");
    await store.save(goal);
    let calls = 0;
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: {
            async decide() {
                calls += 1;
                return { kind: "decision", decision: { kind: "complete", summary: "unexpected", evidenceSequences: [] } };
            },
            async think() { throw new Error("unexpected Think call"); },
        },
        supervisionPolicy: (event) => event.kind === "BeforeModelRequest"
            ? { kind: "Stop", reason: "max_steps_exceeded" }
            : { kind: "Continue" },
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(calls, 0);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "failed");
    assert.deepEqual(saved?.state.run.stopReason, {
        kind: "execution_error",
        code: "INVALID_AGENT_DECISION",
        message: "Execution stopped by supervision policy",
    });
    assert.equal(saved?.state.run.pendingModelRepair, undefined);
    assert.equal(saved?.state.run.stepCount, 0);
    const events = await trajectory.read({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(events.some((event) => event.eventType === "model_repair_attempt_started"), false);
    assert.equal(events.some((event) => event.eventType === "decision_received"), false);
});

test("Stop 在工具执行前或批次完成后通过既有终态路径生效", async () => {
    const beforeToolStore = new InMemoryGoalStore();
    const beforeToolTrajectory = trajectoryStoreFor(beforeToolStore);
    const beforeToolGoal = createSupervisorGoal("goal-stop-before-tool");
    await beforeToolStore.save(beforeToolGoal);
    const beforeToolExecuted: string[] = [];
    let beforeToolCalls = 0;
    const beforeToolRunner = new Runner({
        store: beforeToolStore,
        trajectoryStore: beforeToolTrajectory,
        executor: {
            async decide() {
                beforeToolCalls += 1;
                return {
                    kind: "decision",
                    decision: {
                        kind: "tool_call",
                        action: { actionId: "action-stop-tool", toolId: "probe", input: { secret: "x" } },
                    },
                };
            },
            async think() { throw new Error("unexpected Think call"); },
        },
        toolRegistry: { get: (id) => id === "probe" ? probeRegistration(beforeToolExecuted) : undefined },
        supervisionPolicy: (event) => event.kind === "BeforeToolExecution"
            ? { kind: "Stop", reason: "max_steps_exceeded" }
            : { kind: "Continue" },
    });
    const beforeToolResult = await beforeToolRunner.runUntilBlocked({
        goalId: beforeToolGoal.id,
        runId: beforeToolGoal.state.run.id,
    });
    assert.equal(beforeToolResult.ok, true);
    assert.equal(beforeToolCalls, 1);
    assert.deepEqual(beforeToolExecuted, []);
    const beforeToolSaved = await beforeToolStore.restore(beforeToolGoal.id);
    assert.equal(beforeToolSaved?.state.run.status, "failed");
    assert.deepEqual(beforeToolSaved?.state.run.stopReason, {
        kind: "execution_error",
        code: "INVALID_AGENT_DECISION",
        message: "Execution stopped by supervision policy",
    });
    const beforeToolEvents = await beforeToolTrajectory.read({
        goalId: beforeToolGoal.id,
        runId: beforeToolGoal.state.run.id,
    });
    assert.equal(beforeToolEvents.some((event) => event.eventType === "action_staged"), false);
    assert.equal(beforeToolEvents.some((event) => event.eventType === "tool_started"), false);
    assert.equal(beforeToolEvents.some((event) => event.eventType === "observation_recorded"), false);

    const batchStore = new InMemoryGoalStore();
    const batchTrajectory = trajectoryStoreFor(batchStore);
    const batchGoal = createSupervisorGoal("goal-stop-after-batch");
    await batchStore.save(batchGoal);
    const batchExecuted: string[] = [];
    const batchEvents: ExecutionLifecycleEvent[] = [];
    let batchCalls = 0;
    const batchRunner = new Runner({
        store: batchStore,
        trajectoryStore: batchTrajectory,
        executor: {
            async decide() {
                batchCalls += 1;
                return {
                    kind: "batch",
                    decisions: ["a", "b"].map(name => ({
                        kind: "tool_call" as const,
                        action: { actionId: `action-${name}`, toolId: "probe", input: { name } },
                    })),
                };
            },
            async think() { throw new Error("unexpected Think call"); },
        },
        toolRegistry: { get: (id) => id === "probe" ? probeRegistration(batchExecuted) : undefined },
        lifecycleObserver: (event) => batchEvents.push(event),
        supervisionPolicy: (event) => event.kind === "AfterToolBatch"
            ? { kind: "Stop", reason: "max_steps_exceeded" }
            : { kind: "Continue" },
    });
    const batchResult = await batchRunner.runUntilBlocked({ goalId: batchGoal.id, runId: batchGoal.state.run.id });
    assert.equal(batchResult.ok, true);
    assert.equal(batchCalls, 1);
    assert.equal(batchExecuted.length, 2);
    assert.equal(batchEvents.filter((event) => event.kind === "AfterToolBatch").length, 1);
    const batchSaved = await batchStore.restore(batchGoal.id);
    assert.equal(batchSaved?.state.run.status, "failed");
    assert.deepEqual(batchSaved?.state.run.stopReason, {
        kind: "execution_error",
        code: "INVALID_AGENT_DECISION",
        message: "Execution stopped by supervision policy",
    });
});

test("Stop 在 BudgetPressure 时可在模型请求前终止", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const goal = createSupervisorGoal("goal-stop-budget-pressure", { maxSteps: 2 });
    await store.save(goal);
    const events: ExecutionLifecycleEvent[] = [];
    let calls = 0;
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: {
            async decide() {
                calls += 1;
                return { kind: "decision", decision: { kind: "complete", summary: "unexpected", evidenceSequences: [] } };
            },
            async think() { throw new Error("unexpected Think call"); },
        },
        lifecycleObserver: (event) => events.push(event),
        supervisionPolicy: (event) => event.kind === "BudgetPressure"
            ? { kind: "Stop", reason: "max_steps_exceeded" }
            : { kind: "Continue" },
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(calls, 0);
    assert.ok(events.some((event) => event.kind === "BudgetPressure"));
    assert.equal(events.some((event) => event.kind === "BeforeModelRequest"), false);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "failed");
    assert.deepEqual(saved?.state.run.stopReason, {
        kind: "execution_error",
        code: "INVALID_AGENT_DECISION",
        message: "Execution stopped by supervision policy",
    });
});

test("信号中止发生在监督策略等待期间时传播 ExecutionAbortedError 并丢弃 Stop", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const goal = createSupervisorGoal("goal-abort-supervision");
    await store.save(goal);
    const entered = deferred();
    const release = deferred();
    let calls = 0;
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: {
            async decide() {
                calls += 1;
                return { kind: "decision", decision: { kind: "complete", summary: "unexpected", evidenceSequences: [] } };
            },
            async think() { throw new Error("unexpected Think call"); },
        },
        supervisionPolicy: async (event) => {
            if (event.kind === "BeforeModelRequest") {
                entered.resolve();
                await release.promise;
                return { kind: "Stop", reason: "max_steps_exceeded" };
            }
            return { kind: "Continue" };
        },
    });
    const controller = new AbortController();
    const execution = runner.runUntilBlocked(
        { goalId: goal.id, runId: goal.state.run.id },
        {},
        { signal: controller.signal },
    );
    await entered.promise;
    controller.abort();
    release.resolve();
    await assert.rejects(execution, (error: unknown) => error instanceof ExecutionAbortedError);
    assert.equal(calls, 0);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "running");
    assert.equal(saved?.state.run.stopReason, undefined);
    const events = await trajectory.read({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(events.some((event) => event.eventType === "run_failed"), false);
});

test("策略等待期间受理 Steer 时丢弃 Stop 并按既有重采样路径应用输入", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const goal = createSupervisorGoal("goal-steer-supervision");
    await store.save(goal);
    const entered = deferred();
    const release = deferred();
    const sampled: string[][] = [];
    let policyRequests = 0;
    let calls = 0;
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: {
            async decide(input: StepExecutionInput) {
                calls += 1;
                sampled.push(input.goal.state.messages.map((message) => message.content));
                return { kind: "decision", decision: { kind: "complete", summary: "Done", evidenceSequences: [] } };
            },
            async think() { throw new Error("unexpected Think call"); },
        },
        supervisionPolicy: async (event) => {
            if (event.kind !== "BeforeModelRequest") return { kind: "Continue" };
            policyRequests += 1;
            if (policyRequests === 1) {
                entered.resolve();
                await release.promise;
                return { kind: "Stop", reason: "max_steps_exceeded" };
            }
            return { kind: "Continue" };
        },
    });
    const execution = runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    await entered.promise;
    const steered = await runner.steer(
        { goalId: goal.id, runId: goal.state.run.id },
        "steer-supervision-1",
        "补充约束",
    );
    assert.equal(steered.ok, true);
    release.resolve();
    const result = await execution;
    assert.equal(result.ok, true);
    assert.equal(calls, 1);
    assert.deepEqual(sampled, [["Exercise execution supervision.", "补充约束"]]);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "completed");
    assert.equal(saved?.state.run.stopReason, undefined);
    const events = await trajectory.read({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(events.some((event) => event.eventType === "run_failed"), false);
    assert.equal(events.some((event) => event.eventType === "steer_input_applied"), true);
});

test("策略等待期间受理 Interrupt 时由中断取消路径结算而不是监督 Stop", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const goal = createSupervisorGoal("goal-interrupt-supervision");
    await store.save(goal);
    const entered = deferred();
    const release = deferred();
    let calls = 0;
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: {
            async decide() {
                calls += 1;
                return { kind: "decision", decision: { kind: "complete", summary: "unexpected", evidenceSequences: [] } };
            },
            async think() { throw new Error("unexpected Think call"); },
        },
        supervisionPolicy: async (event) => {
            if (event.kind === "BeforeModelRequest") {
                entered.resolve();
                await release.promise;
                return { kind: "Stop", reason: "max_steps_exceeded" };
            }
            return { kind: "Continue" };
        },
    });
    const execution = runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    await entered.promise;
    const interrupted = await runner.interrupt(
        { goalId: goal.id, runId: goal.state.run.id },
        "interrupt-supervision-1",
    );
    assert.equal(interrupted.ok, true);
    release.resolve();
    const result = await execution;
    assert.equal(result.ok, true);
    assert.equal(result.ok && result.state.status, "cancelled");
    assert.equal(calls, 0);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "cancelled");
    assert.equal(saved?.state.run.stopReason, undefined);
    assert.deepEqual(saved?.state.run.interruption, {
        requestId: "interrupt-supervision-1",
        status: "finished",
    });
    const events = await trajectory.read({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(events.some((event) => event.eventType === "run_failed"), false);
});

test("恢复批准批次时从已提交状态重建批次且不重复已提交动作", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const goal = createSupervisorGoal("goal-resume-batch");
    await store.save(goal);
    const executed: string[] = [];
    let calls = 0;
    const executor: StepExecutor = {
        async decide() {
            calls += 1;
            if (calls === 1) {
                return {
                    kind: "batch",
                    decisions: [
                        { kind: "tool_call", action: { actionId: "action-a", toolId: "probe", input: { name: "a" } } },
                        { kind: "tool_call", action: { actionId: "action-b", toolId: "probe", input: { name: "b" } } },
                    ],
                };
            }
            return {
                kind: "decision",
                decision: { kind: "complete", summary: "Done", evidenceSequences: [] },
            };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const registry = {
        get: (id: string) => id === "probe" ? probeRegistration(executed) : undefined,
    };
    const toolPolicy = {
        evaluate: ({ action }: { readonly action: { readonly actionId: string } }) =>
            action.actionId === "action-b" ? "require_approval" as const : "allow" as const,
    };
    const first = new Runner({
        store,
        trajectoryStore: trajectory,
        executor,
        toolRegistry: registry,
        toolPolicy,
    });
    const ref = { goalId: goal.id, runId: goal.state.run.id };
    const waiting = await first.runUntilBlocked(ref);
    assert.equal(waiting.ok, true);
    assert.equal(waiting.ok && waiting.state.status, "waiting");
    assert.deepEqual(executed, [JSON.stringify({ name: "a" })]);
    const pendingActionId = (await store.restore(goal.id))?.state.run.pendingAction?.action.actionId;
    assert.equal(pendingActionId, "action-b");

    const resumedEvents: ExecutionLifecycleEvent[] = [];
    const policyEvents: string[] = [];
    const second = new Runner({
        store,
        trajectoryStore: trajectory,
        executor,
        toolRegistry: registry,
        toolPolicy,
        lifecycleObserver: (event) => resumedEvents.push(event),
        supervisionPolicy: (event) => {
            policyEvents.push(event.kind);
            return event.kind === "OnResume"
                ? { kind: "Recover", reason: "resume_context" }
                : { kind: "Continue" };
        },
    });
    const coordinator = new GoalCoordinator({
        store,
        trajectoryStore: trajectory,
        scheduler: new InlineScheduler(second),
    });
    const completed = await coordinator.resume({
        ref,
        action: { kind: "approve_action", actionId: "action-b" },
    });
    assert.equal(completed.ok, true);
    if (!completed.ok) return;
    assert.equal(completed.goal.state.run.status, "completed");
    assert.equal(calls, 2);
    assert.deepEqual(executed, [JSON.stringify({ name: "a" }), JSON.stringify({ name: "b" })]);
    assert.equal(policyEvents[0], "OnResume");
    assert.equal(resumedEvents.filter((event) => event.kind === "AfterToolBatch").length, 1);
    assert.equal(resumedEvents.filter((event) => event.kind === "AfterToolExecution").length, 1);
    const savedEvents = await trajectory.read(ref);
    assert.equal(savedEvents.filter((event) => event.eventType === "action_staged" && event.actionId === "action-a").length, 1);
    assert.equal(savedEvents.filter((event) => event.eventType === "action_staged" && event.actionId === "action-b").length, 1);
    assert.equal(savedEvents.filter((event) => event.eventType === "observation_recorded" && event.actionId === "action-a").length, 1);
    assert.equal(savedEvents.filter((event) => event.eventType === "observation_recorded" && event.actionId === "action-b").length, 1);
    const batchFacts = savedEvents.filter((event) => event.eventType === "decide_batch_accepted");
    assert.equal(batchFacts.length, 1);
    const onResume = resumedEvents.find((event) => event.kind === "OnResume");
    assert.ok(onResume?.kind === "OnResume");
    if (onResume?.kind === "OnResume") {
        assert.equal(onResume.resumeKind, "pending_action");
        assert.equal(onResume.pendingActionId, "action-b");
        assert.equal(onResume.pendingBatchId, undefined);
    }
});

test("OnResume 返回 Stop 时在恢复已批准动作前由既有终态路径终止", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const waiting = createAwaitingApprovalGoal({
        goalId: "goal-stop-on-resume",
        runId: "goal-stop-on-resume-run",
    });
    const actionId = waiting.state.run.pendingAction!.action.actionId;
    const approved = transition(waiting.state.run, {
        kind: "approve_action",
        actionId,
        approvalScope: "action",
        approvalInputId: "approval-input",
    });
    assert.equal(approved.ok, true);
    if (!approved.ok) return;
    const approvedGoal: Goal = {
        ...waiting,
        state: { ...waiting.state, run: approved.state },
    };
    await store.save(goalSnapshotCodec.decode(goalSnapshotCodec.encode(approvedGoal)));
    let toolCalls = 0;
    let modelCalls = 0;
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: {
            async decide() {
                modelCalls += 1;
                return { kind: "decision", decision: { kind: "complete", summary: "unexpected", evidenceSequences: [] } };
            },
            async think() { throw new Error("unexpected Think call"); },
        },
        toolRegistry: {
            get: () => createTestToolRegistration({
                definition: {
                    id: "write_file",
                    description: "Probe write",
                    inputBinding: createTestBinding("test.lifecycle.write", openObjectSchema()),
                    isReadOnly: false,
                },
                replayPolicy: "manual",
                validate: () => ({ ok: true }),
                async execute() {
                    toolCalls += 1;
                    return { kind: "success", output: {}, summary: "ok" };
                },
            }),
        },
        supervisionPolicy: (event) => event.kind === "OnResume"
            ? { kind: "Stop", reason: "max_steps_exceeded" }
            : { kind: "Continue" },
    });
    const result = await runner.runUntilBlocked(
        { goalId: approvedGoal.id, runId: approvedGoal.state.run.id },
        { authorizedActionId: actionId },
    );
    assert.equal(result.ok, true);
    assert.equal(toolCalls, 0);
    assert.equal(modelCalls, 0);
    const saved = await store.restore(approvedGoal.id);
    assert.equal(saved?.state.run.status, "failed");
    assert.deepEqual(saved?.state.run.stopReason, {
        kind: "execution_error",
        code: "INVALID_AGENT_DECISION",
        message: "Execution stopped by supervision policy",
    });
    const events = await trajectory.read({ goalId: approvedGoal.id, runId: approvedGoal.state.run.id });
    assert.equal(events.some((event) => event.eventType === "tool_started"), false);
    assert.equal(events.some((event) => event.eventType === "observation_recorded"), false);
});

test("监督器归约瞬时生成状态、历史速度并注入策略上下文，恢复时清空不重建计时", async () => {
    let now = 100;
    const emitter = new ExecutionLifecycleEmitter({ clock: () => now });
    const supervisor = new ExecutionSupervisor();
    const identity = { goalId: "goal-unit", runId: "run-unit", stepIndex: 1 } as const;
    const events = [
        emitter.report({ kind: "BeforeModelRequest", ...identity, stage: "decide", repair: false }),
        (() => { now = 150; return emitter.report({ kind: "ModelResponseStarted", ...identity, stage: "decide", modelCallId: "call-1" }); })(),
        (() => { now = 900; return emitter.report({
            kind: "ModelResponseProgress", ...identity, stage: "decide", modelCallId: "call-1",
            phase: "response_completed", size: 1, hasToolCalls: false, outputTokens: 30,
        }); })(),
        (() => { now = 1_000; return emitter.report({
            kind: "AfterModelResponse", ...identity, stage: "decide", repair: false,
            modelCallId: "call-1", durationMs: 900,
        }); })(),
    ];
    for (const event of events) supervisor.observe(event);
    assert.equal(supervisor.currentGeneration?.modelCallId, "call-1");
    assert.equal(supervisor.currentGeneration?.termination, "complete");
    assert.equal(supervisor.currentGeneration?.firstResponseLatencyMs, 50);
    assert.equal(supervisor.currentGeneration?.generationDurationMs, 850);
    assert.equal(supervisor.currentGeneration?.reasoningDurationMs, undefined);
    assert.equal(supervisor.currentGeneration?.outputTokens, 30);
    assert.equal(supervisor.currentGeneration?.outputTokensSource, "provider_reported");
    assert.equal(supervisor.generationHistory.length, 1);
    assert.equal(supervisor.generationFacts.previousTermination, undefined);
    assert.equal(supervisor.generationFacts.speed.sampleCount, 1);
    assert.ok(Math.abs((supervisor.generationFacts.speed.averageOutputTokensPerSecond ?? 0) - (30 / 0.85)) < 1e-9);
    now = 1_100;
    supervisor.observe(emitter.report({ kind: "BeforeModelRequest", ...identity, stage: "decide", repair: true }));
    assert.equal(supervisor.generationFacts.previousTermination, "complete");
    assert.equal(supervisor.currentGeneration?.repair, true);
    assert.equal(supervisor.currentGeneration?.termination, undefined);

    let seenGeneration: SupervisionContext["generation"];
    const inspecting = new ExecutionSupervisor({
        policy: (_event, policyContext) => {
            seenGeneration = policyContext.generation;
            return { kind: "Continue" };
        },
    });
    inspecting.observe(events[0]!);
    await inspecting.assess(events[0]!, context());
    assert.equal(seenGeneration?.current?.requestStartedAt, 100);
    assert.equal(seenGeneration?.speed.sampleCount, 0);

    const resumeState = deriveResumeSupervisionState(createSupervisorGoal("goal-generation-restore"));
    supervisor.restore(resumeState);
    assert.equal(supervisor.currentGeneration, undefined);
    assert.deepEqual(supervisor.generationHistory, []);
    assert.deepEqual(supervisor.generationFacts.speed, { sampleCount: 0 });
});



test("默认策略用派生请求预算判断恢复与压力，Inform/Recommend 记录客观预算快照", async () => {
    const allocation = planGenerationBudget({
        policy: { timeoutMs: 10_000, maxModelRequests: 2 },
        usage: { steps: 0, modelRequests: 1, elapsedMs: 6_000, recentRequestDurationsMs: [1_000] },
        progress: { verification: "passed", unresolvedCriteria: 0, unresolvedChecks: 0 },
        failures: { consecutiveFailures: 1 },
    });
    assert.deepEqual(allocation.admission, { kind: "deny", reason: "model_request_reserve" });
    const pressureContext = context({ requestBudget: allocation });
    const beforeRequest = new ExecutionLifecycleEmitter().report(eventReport());
    assert.deepEqual(defaultSupervisionPolicy(beforeRequest, pressureContext), {
        kind: "Recommend", guidance: "budget_pressure",
    });
    const budgetEvent = new ExecutionLifecycleEmitter().report({
        kind: "BudgetPressure",
        goalId: "goal-unit", runId: "run-unit", stepIndex: 1,
        prioritizeVerification: true,
    });
    assert.deepEqual(defaultSupervisionPolicy(budgetEvent, pressureContext), {
        kind: "Recommend", guidance: "budget_pressure",
    });

    const failed = new ExecutionLifecycleEmitter().report({
        kind: "ModelRequestFailed",
        goalId: "goal-unit", runId: "run-unit", stepIndex: 1,
        stage: "decide", attempt: 1, failureKind: "timeout", reason: "timeout", willRetry: true,
    });
    assert.deepEqual(defaultSupervisionPolicy(failed, pressureContext), {
        kind: "Stop", reason: "max_model_requests_exceeded",
    });

    const truncation = new ExecutionLifecycleEmitter().report({
        kind: "ModelRequestFailed",
        goalId: "goal-unit", runId: "run-unit", stepIndex: 1,
        stage: "decide", attempt: 1, failureKind: "output_truncated",
        outputKind: "reasoning_only", modelCallId: "call-1", willRetry: true,
    });
    assert.deepEqual(defaultSupervisionPolicy(truncation, pressureContext), {
        kind: "Stop", reason: "max_model_requests_exceeded",
    });

    const admitting = planGenerationBudget({
        policy: { timeoutMs: 10_000 },
        usage: { steps: 0, modelRequests: 1, elapsedMs: 1_000, recentRequestDurationsMs: [500] },
        progress: { verification: "passed", unresolvedCriteria: 0, unresolvedChecks: 0 },
    });
    const normalContext = context({ requestBudget: admitting });
    assert.deepEqual(defaultSupervisionPolicy(beforeRequest, normalContext), { kind: "Continue" });
    assert.deepEqual(defaultSupervisionPolicy(failed, normalContext), { kind: "Recover", reason: "model_failure" });
    assert.deepEqual(defaultSupervisionPolicy(truncation, normalContext), {
        kind: "Recover", reason: "output_truncation",
    });

    const supervisor = new ExecutionSupervisor({
        policy: () => ({ kind: "Recommend", guidance: "budget_pressure" }),
    });
    const decision = await supervisor.assess(beforeRequest, pressureContext);
    assert.deepEqual(decision, { kind: "Recommend", guidance: "budget_pressure" });
    assert.deepEqual(supervisor.lastGuidance, {
        kind: "Recommend",
        guidance: "budget_pressure",
        requestBudget: allocation,
    });
    assert.equal(supervisor.currentGeneration, undefined);
    assert.deepEqual(supervisor.generationHistory, []);
});

test("默认监督策略按截断恢复规划返回 Recover 或 Stop，并保持非截断行为", () => {
    const identity = {
        kind: "ModelRequestFailed", goalId: "goal-unit", runId: "run-unit", stepIndex: 1,
        stage: "decide", attempt: 1, willRetry: true,
    } as const;
    const truncation = (overrides: {
        readonly attempt?: number;
        readonly outputKind?: "reasoning_only" | "tool_arguments" | "visible_text" | null;
        readonly modelCallId?: string | null;
        readonly willRetry?: boolean;
    } = {}) => {
        const outputKind = overrides.outputKind === undefined ? "tool_arguments" : overrides.outputKind;
        const modelCallId = overrides.modelCallId === undefined ? "call-1" : overrides.modelCallId;
        return new ExecutionLifecycleEmitter().report({
            ...identity,
            failureKind: "output_truncated",
            attempt: overrides.attempt ?? 1,
            willRetry: overrides.willRetry ?? true,
            ...(outputKind === null ? {} : { outputKind }),
            ...(modelCallId === null ? {} : { modelCallId }),
        });
    };
    assert.deepEqual(defaultSupervisionPolicy(truncation(), context()), {
        kind: "Recover", reason: "output_truncation",
    });
    assert.deepEqual(defaultSupervisionPolicy(truncation({ willRetry: false }), context()), {
        kind: "Stop", reason: "output_truncation",
    });
    assert.deepEqual(defaultSupervisionPolicy(truncation({ attempt: 3, modelCallId: "call-3" }), context()), {
        kind: "Stop", reason: "output_truncation",
    });
    assert.deepEqual(defaultSupervisionPolicy(
        truncation({ attempt: 2, outputKind: null, modelCallId: "call-2" }),
        context({
            generation: {
                previousTermination: "unknown_truncated",
                recentTerminations: ["unknown_truncated"],
                speed: { sampleCount: 0 },
            },
        }),
    ), { kind: "Stop", reason: "output_truncation" });
    assert.deepEqual(defaultSupervisionPolicy(
        truncation({ attempt: 1 }),
        context({ budget: { prioritizeVerification: false, remainingModelRequests: 0 } }),
    ), { kind: "Stop" });
    assert.deepEqual(defaultSupervisionPolicy(truncation({ modelCallId: null }), context()), {
        kind: "Stop", reason: "output_truncation",
    });
    assert.deepEqual(defaultSupervisionPolicy(
        new ExecutionLifecycleEmitter().report({
            ...identity, failureKind: "transient", reason: "service_unavailable", status: 503,
        }),
        context(),
    ), { kind: "Recover", reason: "model_failure" });
    assert.deepEqual(defaultSupervisionPolicy(
        new ExecutionLifecycleEmitter().report({
            ...identity, failureKind: "context_window", willRetry: false,
        }),
        context(),
    ), { kind: "Continue" });
    assert.deepEqual(defaultSupervisionPolicy(
        new ExecutionLifecycleEmitter().report({
            ...identity, failureKind: "request_failure", willRetry: false,
        }),
        context(),
    ), { kind: "Continue" });
});

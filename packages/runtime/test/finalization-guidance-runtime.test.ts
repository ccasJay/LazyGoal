import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";

import {
    createGoal,
    DEFAULT_GOAL_MODEL_SELECTION,
    GoalCoordinator,
    Runner,
    transition,
    type AgentDecision,
    type AgentProfile,
    type DecideStageResult,
    type Goal,
    type JsonValue,
    type RunFinalization,
    type RunScheduler,
    type StepExecutionInput,
    type StepExecutor,
    type ThinkStageResult,
} from "../src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { createToolRegistration, InMemoryToolRegistry, type ToolRegistration } from "../../tool-core/src/index";
import { createTestBinding, openObjectSchema } from "../../tool-core/test/binding-fixtures";
import { currentProtocols, InMemoryTrajectoryStore } from "./current-fixtures";

const profileFor = (toolIds: readonly string[], id = "guidance-runtime-profile"): AgentProfile => ({
    id,
    systemPrompt: "Test finalization guidance runtime paths.",
    instructions: [],
    toolIds,
});

const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

function baseGoal(id: string, options: {
    readonly intent?: string;
    readonly toolIds?: readonly string[];
    readonly maxSteps?: number;
    readonly maxModelRequests?: number;
    readonly timeoutMs?: number;
} = {}): Goal {
    const created = createGoal({
        modelSelection: {
            ...DEFAULT_GOAL_MODEL_SELECTION,
            reasoningEffort: "max",
            reasoningEfforts: ["low", "high", "max"],
            maxOutputTokens: 2_048,
        },
        ...currentProtocols,
        promptBundleVersion: 1,
        id,
        intent: options.intent ?? "Finish the task",
        profile: profileFor(options.toolIds ?? []),
        runId: `${id}-run`,
        maxSteps: options.maxSteps ?? 8,
        ...(options.maxModelRequests === undefined ? {} : { maxModelRequests: options.maxModelRequests }),
        ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
    });
    return {
        ...created,
        state: {
            ...created.state,
            run: {
                ...created.state.run,
                exposedToolIds: [...(options.toolIds ?? [])],
            },
        },
    };
}

function writeRegistration(): ToolRegistration {
    return createToolRegistration({
        definition: {
            id: "write_file",
            description: "Test write tool",
            inputBinding: createTestBinding("test.guidance.write", openObjectSchema()),
            isReadOnly: false,
        },
        replayPolicy: "manual",
        exactFileChanges: true,
        validate: () => ({ ok: true }),
        async execute(request) {
            const input = request.input as { readonly path?: unknown };
            const path = typeof input.path === "string" ? input.path : "src/app.ts";
            request.context?.recordFileChange?.({ path, before: null, after: sha("written") });
            return { kind: "success", output: {}, summary: "written" };
        },
    });
}

function toolCall(actionId: string, toolId: string, input: JsonValue): AgentDecision {
    return { kind: "tool_call", action: { actionId, toolId, input } };
}

function completeDecision(summary = "Done"): AgentDecision {
    return { kind: "complete", summary, evidenceSequences: [] };
}

function executorOf(
    next: (input: StepExecutionInput, call: number) => DecideStageResult | Promise<DecideStageResult>,
): StepExecutor {
    let calls = 0;
    return {
        async decide(input): Promise<DecideStageResult> {
            calls += 1;
            return await next(input, calls);
        },
        async think(): Promise<ThinkStageResult> {
            throw new Error("unexpected Think call");
        },
    };
}

test("预算充裕或无预算的普通任务不产生提前收尾提示且不增加模型调用", async () => {
    for (const [id, options] of [
        ["guidance-ample", { maxSteps: 20, maxModelRequests: 20, timeoutMs: 900_000 }],
        ["guidance-unbounded", { maxSteps: 0 }],
    ] as const) {
        const store = new InMemoryGoalStore();
        const trajectory = new InMemoryTrajectoryStore();
        const goal = baseGoal(id, options);
        await store.save(goal);
        const inputs: StepExecutionInput[] = [];
        const result = await new Runner({
            store,
            trajectoryStore: trajectory,
            executor: executorOf((input) => {
                inputs.push(input);
                return { kind: "decision", decision: completeDecision() };
            }),
        }).runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
        assert.equal(result.ok && result.state.status, "completed", id);
        assert.equal(inputs.length, 1, id);
        assert.equal(inputs[0]?.finalizationGuidance, undefined, id);
        assert.equal(inputs[0]?.resumeBriefing, undefined, id);
        assert.equal(inputs[0]?.executionBudget?.prioritizeVerification ?? false, false, id);
        const saved = await store.restore(goal.id);
        assert.equal(saved?.state.modelSelection?.reasoningEffort, "max", id);
        assert.equal(saved?.state.modelSelection?.maxOutputTokens, 2_048, id);
    }
});

test("预算压力下 Decide 可见有界交付物与验证事实，且不强制停止或改变请求配置", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const created = baseGoal("guidance-pressure", {
        intent: "Write src/app.ts and verify the implementation.",
        toolIds: ["write_file"],
        maxSteps: 3,
    });
    const goal: Goal = {
        ...created,
        state: {
            ...created.state,
            run: {
                ...created.state.run,
                currentStage: {
                    stageId: "stage-1",
                    revision: 1,
                    status: "executing",
                    target: "Implement and verify",
                    acceptanceCriteria: ["Verify the result"],
                },
            },
        },
    };
    await store.save(goal);
    const inputs: StepExecutionInput[] = [];
    const result = await new Runner({
        store,
        trajectoryStore: trajectory,
        toolRegistry: new InMemoryToolRegistry([writeRegistration()]),
        toolPolicy: { evaluate: () => "allow" },
        executor: executorOf(async (input, call) => {
            inputs.push(input);
            if (call === 1) {
                return { kind: "decision", decision: toolCall("write-1", "write_file", { path: "src/app.ts" }) };
            }
            return { kind: "decision", decision: completeDecision() };
        }),
    }).runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok && result.state.status, "completed");
    assert.equal(inputs.length, 2);
    const guidance = inputs[1]?.finalizationGuidance;
    assert.ok(guidance, "第二步在剩余 Step 收敛时收到提前收尾事实");
    assert.equal(guidance.priority, "verify_and_preserve");
    assert.equal(guidance.deliverables?.status, "present");
    assert.equal(guidance.deliverables?.count, 1);
    assert.deepEqual(guidance.deliverables?.paths, ["src/app.ts"]);
    assert.ok(guidance.verification !== undefined);
    assert.equal(typeof guidance.verification.unresolvedChecks, "number");
    assert.equal(guidance.verification.unmetAcceptance >= 1, true);
    assert.deepEqual(guidance.verification.unmetConditions?.[0], {
        label: "Verify the result",
        status: "unverifiable",
    });
    assert.equal(JSON.stringify(guidance).includes("written"), false);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.modelSelection?.reasoningEffort, "max");
    assert.equal(saved?.state.modelSelection?.maxOutputTokens, 2_048);
});

test("Think 输入与请求不受提前收尾提示影响，Decide 仍保持自主决定", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = baseGoal("guidance-think", { maxSteps: 2 });
    await store.save(goal);
    const decideInputs: StepExecutionInput[] = [];
    const thinkInputs: StepExecutionInput[] = [];
    const result = await new Runner({
        store,
        trajectoryStore: trajectory,
        executor: {
            async decide(input) {
                decideInputs.push(input);
                if (decideInputs.length === 1) {
                    return { kind: "request_think", goal: "Check remaining work" };
                }
                return { kind: "decision", decision: completeDecision() };
            },
            async think(input) {
                thinkInputs.push(input);
                return { goal: input.thinkGoal, output: "Continue with a short verification." };
            },
        },
    }).runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok && result.state.status, "completed");
    assert.equal(decideInputs.length, 2);
    assert.equal(thinkInputs.length, 1);
    assert.equal(decideInputs[0]?.finalizationGuidance?.priority, "verify_and_preserve");
    assert.equal(decideInputs[1]?.finalizationGuidance?.priority, "verify_and_preserve");
    assert.equal(thinkInputs[0]?.finalizationGuidance, undefined);
    assert.equal(thinkInputs[0]?.resumeBriefing, undefined);
});

test("继续新 Run 从归档终结报告投影恢复简报，并使用当前 Run 的预算额度", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = baseGoal("guidance-continue", {
        intent: "check: test -s marker",
        toolIds: ["write_file"],
        maxSteps: 8,
        maxModelRequests: 4,
    });
    await store.save(goal);
    const firstRunner = new Runner({
        store,
        trajectoryStore: trajectory,
        toolRegistry: new InMemoryToolRegistry([writeRegistration()]),
        toolPolicy: { evaluate: () => "allow" },
        executor: executorOf(async (input, call) => {
            await input.modelRequestMeter?.admit();
            return call === 1
                ? { kind: "decision", decision: toolCall("write-marker", "write_file", { path: "marker" }) }
                : { kind: "decision", decision: completeDecision() };
        }),
    });
    const first = await firstRunner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(first.ok && first.state.status, "completed");
    const before = (await store.restore(goal.id))!;
    const consumedRequests = before.state.run.executionBudgetUsage?.modelRequests ?? 0;
    assert.ok(consumedRequests >= 2);
    const archivedFinalization = before.state.run.finalization;
    assert.ok(archivedFinalization);

    const scheduler: RunScheduler = {
        async schedule(ref) {
            const saved = await store.restore(ref.goalId);
            assert.ok(saved);
            return { ok: true, state: saved.state.run };
        },
    };
    const coordinator = new GoalCoordinator({
        store,
        scheduler,
        trajectoryStore: trajectory,
        runIdGenerator: () => "run-continued",
    });
    const continued = await coordinator.commitContinuation(
        { goalId: goal.id, runId: goal.state.run.id },
        "Continue with the remaining checks",
        "continue-guidance-1",
    );
    assert.equal(continued.ok, true);
    const inputs: StepExecutionInput[] = [];
    const next = await new Runner({
        store,
        trajectoryStore: trajectory,
        toolRegistry: new InMemoryToolRegistry([writeRegistration()]),
        toolPolicy: { evaluate: () => "allow" },
        executor: executorOf((input) => {
            inputs.push(input);
            return { kind: "decision", decision: completeDecision() };
        }),
    }).runUntilBlocked({ goalId: goal.id, runId: "run-continued" });
    assert.equal(next.ok && next.state.status, "completed");
    assert.ok(inputs.length >= 1);
    const input = inputs[0]!;
    assert.equal(input.finalizationGuidance, undefined);
    const resume = inputs[0]?.resumeBriefing;
    assert.ok(resume);
    for (const decideInput of inputs) {
        assert.deepEqual(decideInput.resumeBriefing, resume);
    }
    assert.equal(resume.deliveryStatus, archivedFinalization.deliveryStatus);
    assert.equal(resume.outcome, archivedFinalization.status);
    assert.equal(resume.terminationReason, archivedFinalization.terminationReason);
    assert.equal(resume.deliverables.count, archivedFinalization.deliverables.length);
    assert.deepEqual(resume.deliverables.paths, ["marker"]);
    assert.equal(resume.unmetAcceptance.count, archivedFinalization.unmetConditions.length);
    assert.equal(resume.unmetAcceptance.count > 0, true);
    assert.deepEqual(resume.unmetAcceptance.items, archivedFinalization.unmetConditions.slice(0, 4).map(condition => ({
        label: condition.label,
        status: condition.status,
    })));
    assert.equal(input.executionBudget?.remainingModelRequests, 4, "新 Run 按自身策略与未消耗计数重新计算预算");
    const after = (await store.restore(goal.id))!;
    assert.equal(after.state.completedRuns?.length, 1);
    assert.equal(after.state.run.finalization?.status, "completed");
});

test("同 Run 重试与等待恢复不投影被清除或陈旧的终结报告", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = baseGoal("guidance-retry", { maxSteps: 8, maxModelRequests: 8 });
    const failed = transition(
        { ...goal.state.run, status: "running" },
        { kind: "execution_error", code: "MODEL_REQUEST_FAILED", message: "timeout" },
    );
    assert.equal(failed.ok, true);
    if (!failed.ok) return;
    const staleFinalization: RunFinalization = {
        status: "failed",
        terminationReason: "execution_error",
        stopCode: "MODEL_REQUEST_FAILED",
        deliveryStatus: "unknown",
        deliverables: [],
        evidence: [],
        unmetConditions: [],
        recovery: { modelStageRetryable: true, unknownActionOutcome: false },
    };
    await store.save({
        ...goal,
        state: { ...goal.state, run: { ...failed.state, finalization: staleFinalization } },
    });
    const retried = transition(failed.state, { kind: "retry_model_stage" });
    assert.equal(retried.ok, true);
    if (!retried.ok) return;
    await store.save({
        ...goal,
        state: { ...goal.state, run: retried.state },
    });
    const cleared = await store.restore(goal.id);
    assert.equal(cleared?.state.run.status, "running");
    assert.equal(cleared?.state.run.finalization, undefined);
    const retryInputs: StepExecutionInput[] = [];
    const resumed = await new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorOf((input) => {
            retryInputs.push(input);
            return { kind: "decision", decision: completeDecision() };
        }),
    }).runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(resumed.ok && resumed.state.status, "completed");
    assert.equal(retryInputs.length, 1);
    assert.equal(retryInputs[0]?.resumeBriefing, undefined);
    assert.equal(retryInputs[0]?.finalizationGuidance, undefined);

    const waitingStore = new InMemoryGoalStore();
    const waitingTrajectory = new InMemoryTrajectoryStore();
    const waitingGoal = baseGoal("guidance-waiting", { maxSteps: 8, maxModelRequests: 8 });
    await waitingStore.save(waitingGoal);
    const waitingRunner = new Runner({
        store: waitingStore,
        trajectoryStore: waitingTrajectory,
        executor: executorOf(() => ({ kind: "decision", decision: { kind: "wait", reason: "blocked" } })),
    });
    const waitingResult = await waitingRunner.runUntilBlocked({ goalId: waitingGoal.id, runId: waitingGoal.state.run.id });
    assert.equal(waitingResult.ok && waitingResult.state.status, "waiting");
    const waiting = (await waitingStore.restore(waitingGoal.id))!;
    assert.equal(waiting.state.run.finalization, undefined);
    const resumedWaiting = transition(waiting.state.run, { kind: "resume" });
    assert.equal(resumedWaiting.ok, true);
    if (!resumedWaiting.ok) return;
    await waitingStore.save({ ...waiting, state: { ...waiting.state, run: resumedWaiting.state } });
    const waitingInputs: StepExecutionInput[] = [];
    const waitingResumed = await new Runner({
        store: waitingStore,
        trajectoryStore: waitingTrajectory,
        executor: executorOf((input) => {
            waitingInputs.push(input);
            return { kind: "decision", decision: completeDecision() };
        }),
    }).runUntilBlocked({ goalId: waitingGoal.id, runId: waitingGoal.state.run.id });
    assert.equal(waitingResumed.ok && waitingResumed.state.status, "completed");
    assert.equal(waitingInputs.length, 1);
    assert.equal(waitingInputs[0]?.resumeBriefing, undefined);
    assert.equal(waitingInputs[0]?.finalizationGuidance, undefined);
});

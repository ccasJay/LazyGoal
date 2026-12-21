import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type {
    LLMAdapter,
    LLMRequest,
    LLMResponse,
} from "../../llm-core/src/index";
import { ModelOutputTruncatedError } from "../../llm-core/src/index";
import { blockResponse, textResponse } from "../../llm-core/test/response-fixtures";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { DropOldestContextCompactor } from "../../context-budget/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { InMemoryToolRegistry } from "../../tool-core/src/index";
import { createTestBinding, objectInputSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";
import { LLMStepExecutor } from "../../model-execution/src/index";
import {
    ContextWindowRejectedError,
    ExecutionAbortedError,
    ModelRequestDeadlineError,
    TransientModelRequestFailure,
    readModelRequestDeadline,
    withModelRequestDeadline,
} from "../../execution-control/src/index";
import {
    createGoal,
    DEFAULT_GOAL_MODEL_SELECTION,
    Runner,
    type AgentProfile,
    type ContextCompactionInput,
    type ExecutionLifecycleEvent,
    type Goal,
    type StepExecutionInput,
    type StepExecutor,
    type SupervisionContext,
} from "../src/index";
import { createCurrentContextAssembler } from "../../agent/test/current-fixtures";
import {
    currentProtocols,
    testAssistantMessage,
    testUserMessage,
    trajectoryStoreFor,
} from "./current-fixtures";

const renderer = await createDefaultPromptBundleRenderer();
const contextCompactor = new DropOldestContextCompactor();

const profile: AgentProfile = {
    id: "request-budget-profile",
    systemPrompt: "Execute carefully.",
    instructions: ["Use small complete actions."],
    toolIds: ["bash"],
};

function executingGoal(
    id: string,
    options: {
        readonly timeoutMs?: number;
        readonly maxModelRequests?: number;
        readonly maxSteps?: number;
        readonly seedElapsedMs?: number;
        readonly intent?: string;
    } = {},
): Goal {
    const selection = {
        ...DEFAULT_GOAL_MODEL_SELECTION,
        reasoningEffort: "max" as const,
        reasoningEfforts: ["low", "high", "max"] as const,
        maxOutputTokens: 2_048,
    };
    const created = createGoal({
        modelSelection: selection,
        ...currentProtocols,
        id,
        runId: `${id}-run`,
        intent: options.intent ?? "Complete the task safely.",
        promptBundleVersion: 1,
        profile,
        maxSteps: options.maxSteps ?? 8,
        ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
        ...(options.maxModelRequests === undefined ? {} : { maxModelRequests: options.maxModelRequests }),
    });
    return {
        ...created,
        state: {
            ...created.state,
            workflow: { phase: "executing" },
            run: {
                ...created.state.run,
                status: "running",
                exposedToolIds: ["bash"],
                ...(options.seedElapsedMs === undefined
                    ? {} : { executionBudgetUsage: { modelRequests: 0, elapsedMs: options.seedElapsedMs } }),
            },
        },
    };
}

function executorFor(adapter: LLMAdapter): LLMStepExecutor {
    return new LLMStepExecutor({
        adapter,
        renderer,
        contextCompactor,
        trajectoryContextAssembler: createCurrentContextAssembler(),
    });
}

function bashRegistration(executed: string[]) {
    return createTestToolRegistration({
        definition: {
            id: "bash",
            description: "Run a command",
            isReadOnly: false,
            inputBinding: createTestBinding("test.request-budget.bash", objectInputSchema({ command: { type: "string" } })),
        },
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute({ input }: { readonly input: { readonly command: string } }) {
            executed.push(input.command);
            return { kind: "success", output: { text: "ok" }, summary: "ok" };
        },
    });
}

function deferred(): { readonly promise: Promise<void>; readonly resolve: () => void } {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => { resolve = done; });
    return { promise, resolve };
}

function pendingUntilAbort(control: { readonly signal?: AbortSignal } | undefined): Promise<never> {
    return new Promise((_resolve, reject) => {
        const signal = control?.signal;
        if (signal === undefined) {
            reject(new Error("missing request control"));
            return;
        }
        if (signal.aborted) {
            reject(new DOMException("Aborted", "AbortError"));
            return;
        }
        signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    });
}

test("挂起请求在请求期限到达时只中止本次调用并消耗真实预算", async () => {
    const goal = executingGoal("request-deadline-hung", { timeoutMs: 600 });
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const lifecycle: ExecutionLifecycleEvent[] = [];
    let adapterCalls = 0;
    const adapter: LLMAdapter = {
        async generate(request, control): Promise<LLMResponse> {
            adapterCalls += 1;
            assert.equal(request.reasoningEffort, "max");
            assert.equal(request.maxOutputTokens, 2_048);
            return pendingUntilAbort(control);
        },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor(adapter),
        toolRegistry: new InMemoryToolRegistry([bashRegistration([])]),
        lifecycleObserver: (event) => lifecycle.push(event),
    });
    const started = performance.now();
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    const elapsed = performance.now() - started;
    assert.equal(result.ok, true);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "failed");
    assert.deepEqual(saved?.state.run.stopReason, { kind: "time_limit_exceeded" });
    assert.equal(adapterCalls, 1, "挂起请求不得循环重试六次");
    assert.equal(saved?.state.run.executionBudgetUsage?.modelRequests, 1);
    assert.ok((saved?.state.run.executionBudgetUsage?.elapsedMs ?? 0) >= 500);
    assert.ok(elapsed >= 450 && elapsed < 1_500, `request deadline should stop before the total timeout, took ${elapsed}ms`);
    const failed = lifecycle.find((event) => event.kind === "ModelRequestFailed");
    assert.ok(failed?.kind === "ModelRequestFailed");
    if (failed?.kind === "ModelRequestFailed") {
        assert.equal(failed.failureKind, "timeout");
        assert.equal(failed.reason, "timeout");
        assert.equal(failed.willRetry, false);
        assert.equal(failed.outputTokens, undefined);
    }
    assert.equal(lifecycle.filter((event) => event.kind === "BeforeModelRequest").length, 1);
});

test("可用生成时间不足代表请求时在适配器与监听副作用前拒绝下一次请求", async () => {
    const goal = executingGoal("request-unaffordable-next", { timeoutMs: 1_000, seedElapsedMs: 700 });
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const lifecycle: ExecutionLifecycleEvent[] = [];
    const executed: string[] = [];
    let adapterCalls = 0;
    const adapter: LLMAdapter = {
        async generate(request): Promise<LLMResponse> {
            adapterCalls += 1;
            assert.equal(request.reasoningEffort, "max");
            assert.equal(request.maxOutputTokens, 2_048);
            await new Promise(resolve => setTimeout(resolve, 150));
            return blockResponse({
                type: "tool_call",
                callId: "call-1",
                toolId: "bash",
                argumentsJson: JSON.stringify({ command: "echo first" }),
            });
        },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor(adapter),
        toolRegistry: new InMemoryToolRegistry([bashRegistration(executed)]),
        lifecycleObserver: (event) => lifecycle.push(event),
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "failed");
    assert.deepEqual(saved?.state.run.stopReason, { kind: "time_limit_exceeded" });
    assert.equal(adapterCalls, 1);
    assert.deepEqual(executed, ["echo first"]);
    assert.equal(saved?.state.run.executionBudgetUsage?.modelRequests, 1);
    assert.equal(lifecycle.filter((event) => event.kind === "BeforeModelRequest").length, 1);
    assert.equal(lifecycle.filter((event) => event.kind === "AfterModelResponse").length, 1);
    assert.equal(lifecycle.some((event) => event.kind === "ModelRequestFailed"), false);
});

test("用户中断优先于请求期限且不记录超时失败", async () => {
    const goal = executingGoal("request-deadline-user-interrupt", { timeoutMs: 5_000 });
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const lifecycle: ExecutionLifecycleEvent[] = [];
    const entered = deferred();
    const adapter: LLMAdapter = {
        async generate(_request, control): Promise<LLMResponse> {
            entered.resolve();
            return pendingUntilAbort(control);
        },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor(adapter),
        lifecycleObserver: (event) => lifecycle.push(event),
    });
    const execution = runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    await entered.promise;
    const stopped = await runner.interrupt({ goalId: goal.id, runId: goal.state.run.id }, "interrupt-1");
    assert.equal(stopped.ok, true);
    const result = await execution;
    assert.equal(result.ok, true);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "cancelled");
    assert.equal(saved?.state.run.stopReason, undefined);
    assert.equal(lifecycle.some((event) => event.kind === "ModelRequestFailed"), false);
    assert.equal(saved?.state.run.executionBudgetUsage?.modelRequests, 1);
});

test("请求被外部控制取消时传播 ExecutionAbortedError 而不是请求期限错误", async () => {
    const goal = executingGoal("request-deadline-parent-abort", { timeoutMs: 5_000 });
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const entered = deferred();
    const controller = new AbortController();
    const adapter: LLMAdapter = {
        async generate(_request, control): Promise<LLMResponse> {
            entered.resolve();
            return pendingUntilAbort(control);
        },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor(adapter),
    });
    const execution = runner.runUntilBlocked(
        { goalId: goal.id, runId: goal.state.run.id },
        {},
        { signal: controller.signal },
    );
    await entered.promise;
    controller.abort("user_cancel");
    await assert.rejects(execution, (error: unknown) => error instanceof ExecutionAbortedError);
});

test("截断纠错在保留窗口不足以容纳代表请求时停止而不重发", async () => {
    const goal = executingGoal("request-truncation-reserve", { timeoutMs: 2_000, seedElapsedMs: 1_600 });
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const requests: LLMRequest[] = [];
    const lifecycle: ExecutionLifecycleEvent[] = [];
    const adapter: LLMAdapter = {
        async generate(request): Promise<LLMResponse> {
            requests.push(request);
            await new Promise(resolve => setTimeout(resolve, 120));
            throw new ModelOutputTruncatedError(
                { inputTokens: 12, outputTokens: 48 },
                undefined,
                { outputKind: "reasoning_only" },
            );
        },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor(adapter),
        toolRegistry: new InMemoryToolRegistry([bashRegistration([])]),
        lifecycleObserver: (event) => lifecycle.push(event),
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "failed");
    assert.deepEqual(saved?.state.run.stopReason, { kind: "time_limit_exceeded" });
    assert.equal(requests.length, 1, "保留窗口不足时不得再发截断纠错请求");
    assert.equal(requests[0]?.reasoningEffort, "max");
    assert.equal(requests[0]?.maxOutputTokens, 2_048);
    assert.equal(saved?.state.run.executionBudgetUsage?.modelRequests, 1);
    const failed = lifecycle.find((event) => event.kind === "ModelRequestFailed");
    assert.ok(failed?.kind === "ModelRequestFailed");
    if (failed?.kind === "ModelRequestFailed") {
        assert.equal(failed.failureKind, "output_truncated");
        assert.equal(failed.willRetry, false);
    }
});

test("上下文超窗整理请求受请求期限约束并按既有整理失败语义收敛", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-compaction-deadline-"));
    try {
        const store = new InMemoryGoalStore();
        const trajectory = trajectoryStoreFor(store);
        const base = createGoal({
            modelSelection: {
                ...DEFAULT_GOAL_MODEL_SELECTION,
                reasoningEffort: "max" as const,
                reasoningEfforts: ["low", "high", "max"] as const,
                maxOutputTokens: 2_048,
            },
            ...currentProtocols,
            id: "goal-compaction-deadline",
            runId: "run-compaction-deadline",
            intent: "Repair login regression",
            promptBundleVersion: 1,
            profile: { id: "profile", systemPrompt: "system", instructions: [], toolIds: ["bash"] },
            maxSteps: 8,
            timeoutMs: 400,
        });
        const seeded: Goal = {
            ...base,
            state: {
                ...base.state,
                workflow: { phase: "executing" },
                messages: [
                    testUserMessage("first request", { goal: base, position: { afterSequence: 0, order: 0 } }),
                    testAssistantMessage("first answer", { goal: base, position: { afterSequence: 0, order: 1 } }),
                    testUserMessage("second request", { goal: base, position: { afterSequence: 0, order: 2 } }),
                    testAssistantMessage("second answer", { goal: base, position: { afterSequence: 0, order: 3 } }),
                    testUserMessage("third request", { goal: base, position: { afterSequence: 0, order: 4 } }),
                    testAssistantMessage("third answer", { goal: base, position: { afterSequence: 0, order: 5 } }),
                ],
                run: {
                    ...base.state.run,
                    status: "running",
                    exposedToolIds: ["bash"],
                    executionBudgetUsage: { modelRequests: 0, elapsedMs: 0 },
                },
            },
        };
        await store.save(seeded);
        let adapterCalls = 0;
        const requests: LLMRequest[] = [];
        const adapter: LLMAdapter = {
            async generate(request): Promise<LLMResponse> {
                adapterCalls += 1;
                requests.push(request);
                throw new ContextWindowRejectedError({ status: 400, providerCode: "context_length_exceeded" });
            },
        };
        const compactionCalls: ContextCompactionInput[] = [];
        const compactSignals: (AbortSignal | undefined)[] = [];
        const runner = new Runner({
            store,
            trajectoryStore: trajectory,
            executor: executorFor(adapter),
            toolRegistry: new InMemoryToolRegistry([bashRegistration([])]),
            contextCompaction: {
                readOccupancy: async () => null,
                compact: async (input, control) => {
                    compactionCalls.push(input);
                    compactSignals.push(control?.signal);
                    return pendingUntilAbort(control);
                },
            },
        });
        const result = await runner.runUntilBlocked({ goalId: base.id, runId: base.state.run.id });
        assert.equal(result.ok, true);
        const saved = await store.restore(base.id);
        assert.equal(saved?.state.run.status, "failed");
        assert.equal(
            saved?.state.run.stopReason?.kind === "execution_error" ? saved.state.run.stopReason.code : undefined,
            "CONTEXT_WINDOW_RECOVERY_FAILED",
        );
        assert.equal(adapterCalls, 1);
        assert.equal(requests[0]?.reasoningEffort, "max");
        assert.equal(requests[0]?.maxOutputTokens, 2_048);
        assert.equal(compactionCalls.length, 1);
        assert.equal(compactSignals[0]?.aborted, true);
        assert.ok(compactSignals[0]?.reason instanceof ModelRequestDeadlineError);
        assert.equal(saved?.state.run.contextEpoch.number, 0);
        assert.equal(saved?.state.run.executionBudgetUsage?.modelRequests, 2);
        assert.ok((saved?.state.run.executionBudgetUsage?.elapsedMs ?? 0) >= 300);
        const events = await trajectory.read({ goalId: base.id, runId: base.state.run.id });
        assert.equal(events.some(event => event.eventType === "context_epoch_advanced"), false);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("监督策略可见派生请求预算且默认正常执行继续", async () => {
    const goal = executingGoal("request-budget-supervision", { timeoutMs: 2_000 });
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const seen: SupervisionContext["requestBudget"][] = [];
    const requests: LLMRequest[] = [];
    const adapter: LLMAdapter = {
        async generate(request): Promise<LLMResponse> {
            requests.push(request);
            return textResponse("done");
        },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor(adapter),
        toolRegistry: new InMemoryToolRegistry([bashRegistration([])]),
        supervisionPolicy: (event, context) => {
            if (event.kind === "BeforeModelRequest") {
                seen.push(context.requestBudget);
                assert.equal(context.requestBudget?.finalizationReserveMs, 200);
                assert.deepEqual(context.requestBudget?.outputCapacity, {
                    contextWindowTokens: 200_000,
                    maxOutputTokens: 2_048,
                    outputShare: 2_048 / 200_000,
                });
                assert.equal(context.requestBudget?.admission.kind, "admit");
            }
            return { kind: "Continue" };
        },
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "completed");
    assert.equal(seen.length, 1);
    assert.equal(requests.length, 1);
    assert.equal(requests[0]?.reasoningEffort, "max");
    assert.equal(requests[0]?.maxOutputTokens, 2_048);
});

test("监督策略在请求预算拒绝时映射到既有预算终止路径", async () => {
    const goal = executingGoal("request-budget-supervision-stop", {
        timeoutMs: 500,
        seedElapsedMs: 350,
    });
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    let adapterCalls = 0;
    const adapter: LLMAdapter = {
        async generate(): Promise<LLMResponse> {
            adapterCalls += 1;
            await new Promise(resolve => setTimeout(resolve, 70));
            return textResponse("done");
        },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor(adapter),
        toolRegistry: new InMemoryToolRegistry([bashRegistration([])]),
        supervisionPolicy: (event, context) =>
            event.kind === "AfterModelResponse" && context.requestBudget?.admission.kind === "deny"
                && context.requestBudget.admission.reason === "insufficient_generation_time"
                ? { kind: "Stop", reason: "time_limit_exceeded" }
                : { kind: "Continue" },
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "failed");
    assert.deepEqual(saved?.state.run.stopReason, { kind: "time_limit_exceeded" });
    assert.equal(adapterCalls, 1);
    assert.equal(saved?.state.run.executionBudgetUsage?.modelRequests, 1);
});

test("可负担的模型超时经既有暂时故障恢复并保留推理档位与输出上限", async () => {
    const goal = executingGoal("request-timeout-recovery", { timeoutMs: 5_000 });
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const lifecycle: ExecutionLifecycleEvent[] = [];
    const requests: LLMRequest[] = [];
    let calls = 0;
    const adapter: LLMAdapter = {
        async generate(request): Promise<LLMResponse> {
            calls += 1;
            requests.push(request);
            if (calls === 1) throw new TransientModelRequestFailure("timeout", { detail: "provider timed out" });
            return textResponse("done");
        },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor(adapter),
        toolRegistry: new InMemoryToolRegistry([bashRegistration([])]),
        lifecycleObserver: (event) => lifecycle.push(event),
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "completed");
    assert.equal(requests.length, 2);
    assert.deepEqual(requests.map(request => request.reasoningEffort), ["max", "max"]);
    assert.deepEqual(requests.map(request => request.maxOutputTokens), [2_048, 2_048]);
    assert.equal(saved?.state.run.executionBudgetUsage?.modelRequests, 2);
    const failed = lifecycle.find((event) => event.kind === "ModelRequestFailed");
    assert.ok(failed?.kind === "ModelRequestFailed");
    if (failed?.kind === "ModelRequestFailed") {
        assert.equal(failed.failureKind, "transient");
        assert.equal(failed.reason, "timeout");
        assert.equal(failed.willRetry, true);
    }
});

test("可负担的请求期限超时经既有恢复重试并计入请求与耗时统计", async () => {
    const goal = executingGoal("request-deadline-recovery", { timeoutMs: 5_000 });
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const lifecycle: ExecutionLifecycleEvent[] = [];
    let calls = 0;
    const executor: StepExecutor = {
        async decide(input: StepExecutionInput) {
            calls += 1;
            const grant = await input.modelRequestMeter?.admitRequest?.();
            assert.ok(grant?.deadlineMs !== undefined && grant.deadlineMs > 1_000);
            const startedAt = performance.now();
            if (calls === 1) {
                const lease = withModelRequestDeadline(input.control, 20);
                try {
                    await new Promise<never>((_resolve, reject) => {
                        const signal = lease.control?.signal;
                        assert.ok(signal);
                        if (signal.aborted) {
                            reject(readModelRequestDeadline(lease.control));
                            return;
                        }
                        signal.addEventListener("abort", () => {
                            reject(readModelRequestDeadline(lease.control) ?? new Error("missing deadline"));
                        }, { once: true });
                    });
                } finally {
                    lease.dispose();
                    input.modelRequestMeter?.recordDuration(performance.now() - startedAt);
                }
            }
            try {
                return {
                    kind: "decision",
                    decision: { kind: "complete", summary: "Recovered after deadline", evidenceSequences: [] },
                };
            } finally {
                input.modelRequestMeter?.recordDuration(performance.now() - startedAt);
            }
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor,
        toolRegistry: new InMemoryToolRegistry([bashRegistration([])]),
        lifecycleObserver: (event) => lifecycle.push(event),
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "completed");
    assert.equal(calls, 2);
    assert.equal(saved?.state.run.executionBudgetUsage?.modelRequests, 2);
    const failed = lifecycle.find((event) => event.kind === "ModelRequestFailed");
    assert.ok(failed?.kind === "ModelRequestFailed");
    if (failed?.kind === "ModelRequestFailed") {
        assert.equal(failed.failureKind, "timeout");
        assert.equal(failed.willRetry, true);
        assert.ok(failed.durationMs !== undefined && failed.durationMs >= 15);
    }
});

import { repairStopReason } from "../src/model-repair-policy";
import assert from "node:assert/strict";
import { test } from "node:test";

import type {
    LLMAdapter,
    LLMRequest,
    LLMResponse,
    LLMStreamEvent,
    LLMToolCall,
} from "../../llm-core/src/index";
import { blockResponse, textResponse } from "../../llm-core/test/response-fixtures";
import { ModelOutputTruncatedError } from "../../llm-core/src/index";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { TrajectoryModelContextAssembler } from "../../model-context/src/index";
import { createDefaultModelContextBudgetPolicy, DropOldestContextCompactor } from "../../context-budget/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { InMemoryToolRegistry } from "../../tool-core/src/index";
import { createTestBinding, objectInputSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";
import { LLMStepExecutor } from "../../model-execution/src/index";
import {
    createGoal,
    DEFAULT_GOAL_MODEL_SELECTION,
    Runner,
    type AgentProfile,
    type ExecutionLifecycleEvent,
    type Goal,
    type GoalMessage,
} from "../src/index";
import { createCurrentContextAssembler, currentProtocols } from "../../agent/test/current-fixtures";
import { trajectoryStoreFor } from "./current-fixtures";

const renderer = await createDefaultPromptBundleRenderer();
const contextCompactor = new DropOldestContextCompactor();

const profile: AgentProfile = {
    id: "truncation-profile",
    systemPrompt: "Execute carefully.",
    instructions: ["Use small complete actions."],
    toolIds: ["bash"],
};

function createExecutingGoal(id: string): Goal {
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
        intent: "Complete the task safely.",
        promptBundleVersion: 1,
        profile,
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
            inputBinding: createTestBinding("test.truncation.bash", objectInputSchema({ command: { type: "string" } })),
        },
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute({ input }: { readonly input: { readonly command: string } }) {
            executed.push(input.command);
            return { kind: "success", output: { text: "ok" }, summary: "ok" };
        },
    });
}

function plainTextEvents(text: string): LLMStreamEvent[] {
    return [
        { kind: "started" },
        { kind: "content_block_started", index: 0, blockType: "text", delivery: "incremental", format: "plain" },
        { kind: "content_block_delta", index: 0, deltaKind: "text", delta: text },
        { kind: "content_block_completed", delivery: "incremental", block: { index: 0, type: "text", format: "plain", text } },
        { kind: "completed", response: blockResponse({ type: "text", format: "plain", text }) },
    ];
}

function requestText(request: LLMRequest): string {
    return request.messages.map((message) => JSON.stringify(message)).join("\n");
}

test("连续三次推理截断保持所选推理档位与 maxOutputTokens 硬上限且不提交推理内容", async () => {
    const goal = createExecutingGoal("goal-three-reasoning-truncations");
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const requests: LLMRequest[] = [];
    const lifecycle: ExecutionLifecycleEvent[] = [];
    const adapter: LLMAdapter = {
        async generate(): Promise<never> { throw new Error("stream adapter must not call generate"); },
        async *stream(request): AsyncIterable<LLMStreamEvent> {
            requests.push(request);
            yield { kind: "started" };
            yield { kind: "content_block_started", index: 0, blockType: "reasoning", delivery: "incremental" };
            yield { kind: "content_block_delta", index: 0, deltaKind: "reasoning", delta: "REASONING_CONTENT_SECRET" };
            throw new ModelOutputTruncatedError(
                { inputTokens: 30, outputTokens: 64, cachedInputTokens: 4 },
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
    const result = await runner.run({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "failed");
    assert.deepEqual(result.state.stopReason, {
        kind: "execution_error",
        code: "INVALID_AGENT_DECISION",
        message: "Model output limit correction did not produce a usable decision",
    });
    assert.equal(requests.length, 3);
    for (const request of requests) {
        assert.equal(request.reasoningEffort, "max");
        assert.equal(request.maxOutputTokens, 2_048);
    }
    assert.ok(requests[1] && requestText(requests[1]).includes("output_limit_reasoning_only"));
    assert.ok(requests[1] && requestText(requests[1]).includes("without changing the model or reasoning effort"));
    assert.ok(requests[2] && requestText(requests[2]).includes("one minimal complete action"));
    const failedEvents = lifecycle.filter((event) => event.kind === "ModelRequestFailed");
    assert.deepEqual(failedEvents.map((event) => event.kind === "ModelRequestFailed" ? {
        failureKind: event.failureKind,
        outputKind: event.outputKind,
        outputTokens: event.outputTokens,
        willRetry: event.willRetry,
    } : undefined), [
        { failureKind: "output_truncated", outputKind: "reasoning_only", outputTokens: 64, willRetry: true },
        { failureKind: "output_truncated", outputKind: "reasoning_only", outputTokens: 64, willRetry: true },
        { failureKind: "output_truncated", outputKind: "reasoning_only", outputTokens: 64, willRetry: false },
    ]);
    const serialized = JSON.stringify(await store.restore(goal.id));
    assert.equal(serialized.includes("REASONING_CONTENT_SECRET"), false);
    assert.equal(JSON.stringify(lifecycle).includes("REASONING_CONTENT_SECRET"), false);
    assert.equal((await trajectory.read({ goalId: goal.id, runId: goal.state.run.id }))
        .some(event => event.eventType === "action_staged" || event.eventType === "tool_started"), false);
});

test("工具参数截断不暂存或执行动作，重试携带更小本地动作约束", async () => {
    const goal = createExecutingGoal("goal-tool-args-truncation");
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const executed: string[] = [];
    const requests: LLMRequest[] = [];
    const truncatedCall: LLMToolCall = {
        callId: "call-truncated",
        toolId: "bash",
        argumentsJson: '{"command":"touch must-not-run"',
    };
    let calls = 0;
    const adapter: LLMAdapter = {
        async generate(): Promise<never> { throw new Error("stream adapter must not call generate"); },
        async *stream(request): AsyncIterable<LLMStreamEvent> {
            requests.push(request);
            calls += 1;
            if (calls === 1) {
                yield { kind: "started" };
                yield { kind: "content_block_started", index: 0, blockType: "tool_call", delivery: "incremental" };
                yield { kind: "content_block_delta", index: 0, deltaKind: "tool_arguments", delta: truncatedCall.argumentsJson };
                throw new ModelOutputTruncatedError(
                    { inputTokens: 20, outputTokens: 40 },
                    undefined,
                    { outputKind: "tool_arguments" },
                );
            }
            yield* plainTextEvents("Recovered with one smaller action.");
        },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor(adapter),
        toolRegistry: new InMemoryToolRegistry([bashRegistration(executed)]),
    });
    const result = await runner.run({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    assert.deepEqual(executed, []);
    assert.equal(requests.length, 2);
    assert.equal(requests[1]?.reasoningEffort, "max");
    assert.equal(requests[1]?.maxOutputTokens, 2_048);
    assert.match(requestText(requests[1]!), /MODEL_OUTPUT_TRUNCATED/);
    assert.match(requestText(requests[1]!), /output_limit_tool_arguments/);
    assert.match(requestText(requests[1]!), /one local edit/);
    assert.equal(requestText(requests[1]!).includes("must-not-run"), false);
    const events = await trajectory.read({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(events.some(event => event.eventType === "action_staged"), false);
    assert.equal(events.some(event => event.eventType === "tool_started"), false);
    assert.equal(events.some(event => event.eventType === "observation_recorded"), false);
    const snapshot = await store.restore(goal.id);
    assert.equal(JSON.stringify(snapshot).includes("must-not-run"), false);
});

test("未知截断重复时在两次尝试内收敛，不循环三次相同请求", async () => {
    const goal = createExecutingGoal("goal-unknown-truncation");
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const requests: LLMRequest[] = [];
    const lifecycle: ExecutionLifecycleEvent[] = [];
    const adapter: LLMAdapter = {
        async generate(): Promise<never> { throw new Error("stream adapter must not call generate"); },
        async *stream(request): AsyncIterable<LLMStreamEvent> {
            requests.push(request);
            throw new ModelOutputTruncatedError(
                { inputTokens: 11, outputTokens: 12 },
                undefined,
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
    const result = await runner.run({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "failed");
    assert.equal(result.state.stopReason?.kind === "execution_error"
        ? result.state.stopReason.code : undefined, "INVALID_AGENT_DECISION");
    assert.equal(requests.length, 2);
    assert.equal(requests[1]?.reasoningEffort, "max");
    assert.equal(requests[1]?.maxOutputTokens, 2_048);
    assert.match(requestText(requests[1]!), /without a confirmed output kind/);
    const failedEvents = lifecycle.filter((event) => event.kind === "ModelRequestFailed");
    assert.equal(failedEvents.length, 2);
    assert.equal(failedEvents[0]?.kind === "ModelRequestFailed" && failedEvents[0].willRetry, true);
    assert.equal(failedEvents[1]?.kind === "ModelRequestFailed" && failedEvents[1].willRetry, false);
    assert.equal(failedEvents[1]?.kind === "ModelRequestFailed" && failedEvents[1].outputTokens, 12);
});

test("可见正文截断丢弃已提交部分正文，重试不重复内容且只保存最终答复", async () => {
    const goal = createExecutingGoal("goal-visible-text-truncation");
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const requests: LLMRequest[] = [];
    const partial = "PARTIAL_STREAM_SECRET_".repeat(90);
    let calls = 0;
    const adapter: LLMAdapter = {
        async generate(): Promise<never> { throw new Error("stream adapter must not call generate"); },
        async *stream(request): AsyncIterable<LLMStreamEvent> {
            requests.push(request);
            calls += 1;
            if (calls === 1) {
                yield { kind: "started" };
                yield { kind: "content_block_started", index: 0, blockType: "text", delivery: "incremental", format: "plain" };
                yield { kind: "content_block_delta", index: 0, deltaKind: "text", delta: partial };
                throw new ModelOutputTruncatedError(
                    { inputTokens: 15, outputTokens: 80 },
                    undefined,
                    { outputKind: "visible_text" },
                );
            }
            yield* plainTextEvents("FINAL_VISIBLE_ANSWER");
        },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor(adapter),
        toolRegistry: new InMemoryToolRegistry([bashRegistration([])]),
    });
    const result = await runner.run({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    assert.equal(requests.length, 2);
    assert.equal(requestText(requests[1]!).includes("PARTIAL_STREAM_SECRET"), false);
    assert.match(requestText(requests[1]!), /output_limit_visible_text/);
    assert.match(requestText(requests[1]!), /Discard the partial text/);
    const snapshot = await store.restore(goal.id);
    assert.ok(snapshot);
    assert.equal(JSON.stringify(snapshot).includes("PARTIAL_STREAM_SECRET"), false);
    const assistantMessages = snapshot.state.messages.filter((message): message is Extract<GoalMessage, { readonly role: "assistant" }> =>
        message.role === "assistant" && message.runId === goal.state.run.id);
    assert.equal(assistantMessages.filter(message => message.purpose === "answer").length, 1);
    assert.equal(assistantMessages.find(message => message.purpose === "answer")?.content, "FINAL_VISIBLE_ANSWER");
    assert.equal(assistantMessages.some(message => message.purpose === "process"), false);
});

test("网络失败发生在部分流式正文已提交后先清理再重试，不重复内容", async () => {
    const goal = createExecutingGoal("goal-network-mid-stream");
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const requests: LLMRequest[] = [];
    const partial = "NETWORK_PARTIAL_SECRET_".repeat(80);
    let calls = 0;
    const { TransientModelRequestFailure } = await import("../../execution-control/src/index");
    const adapter: LLMAdapter = {
        async generate(): Promise<never> { throw new Error("stream adapter must not call generate"); },
        async *stream(request): AsyncIterable<LLMStreamEvent> {
            requests.push(request);
            calls += 1;
            if (calls === 1) {
                yield { kind: "started" };
                yield { kind: "content_block_started", index: 0, blockType: "text", delivery: "incremental", format: "plain" };
                yield { kind: "content_block_delta", index: 0, deltaKind: "text", delta: partial };
                throw new TransientModelRequestFailure("connection", { retryAfterMs: 1 });
            }
            yield* plainTextEvents("RECOVERED_AFTER_NETWORK");
        },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor(adapter),
        toolRegistry: new InMemoryToolRegistry([bashRegistration([])]),
    });
    const result = await runner.run({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    assert.equal(requests.length, 2);
    assert.equal(requestText(requests[1]!).includes("NETWORK_PARTIAL_SECRET"), false);
    const snapshot = await store.restore(goal.id);
    assert.ok(snapshot);
    assert.equal(JSON.stringify(snapshot).includes("NETWORK_PARTIAL_SECRET"), false);
    assert.equal(snapshot.state.messages.filter(message => message.role === "assistant"
        && message.runId === goal.state.run.id && message.purpose === "answer")
        .map(message => message.role === "assistant" ? message.content : "").join(""), "RECOVERED_AFTER_NETWORK");
});

test("Think 流式部分正文截断不进入 Goal 或重试请求，恢复后继续 Decide", async () => {
    const goal = createExecutingGoal("goal-think-stream-truncation");
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const requests: LLMRequest[] = [];
    const partial = "THINK_PARTIAL_SECRET_".repeat(70);
    let calls = 0;
    const adapter: LLMAdapter = {
        async generate(): Promise<never> { throw new Error("stream adapter must not call generate"); },
        async *stream(request): AsyncIterable<LLMStreamEvent> {
            requests.push(request);
            calls += 1;
            if (calls === 1) {
                const call: LLMToolCall = {
                    callId: "think-stream-1",
                    toolId: "system_request_think",
                    argumentsJson: JSON.stringify({ goal: "Analyze the next step" }),
                };
                yield { kind: "started" };
                yield { kind: "content_block_started", index: 0, blockType: "tool_call", delivery: "incremental" };
                yield { kind: "content_block_delta", index: 0, deltaKind: "tool_arguments", delta: call.argumentsJson };
                yield { kind: "content_block_completed", delivery: "incremental", block: { index: 0, type: "tool_call", ...call } };
                yield { kind: "completed", response: blockResponse({ type: "tool_call", ...call }) };
                return;
            }
            if (calls === 2) {
                yield { kind: "started" };
                yield { kind: "content_block_started", index: 0, blockType: "text", delivery: "incremental", format: "plain" };
                yield { kind: "content_block_delta", index: 0, deltaKind: "text", delta: partial };
                throw new ModelOutputTruncatedError(
                    { inputTokens: 10, outputTokens: 33 },
                    undefined,
                    { outputKind: "visible_text" },
                );
            }
            if (calls === 3) {
                yield* plainTextEvents("Recovered Think result.");
                return;
            }
            yield* plainTextEvents("Completed after streaming Think.");
        },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor(adapter),
        toolRegistry: new InMemoryToolRegistry([bashRegistration([])]),
    });
    const result = await runner.run({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    assert.equal(requests.length, 4);
    for (const request of requests) {
        assert.equal(request.reasoningEffort, "max");
        assert.equal(request.maxOutputTokens, 2_048);
    }
    assert.match(requestText(requests[2]!), /output_limit_visible_text/);
    assert.match(requestText(requests[2]!), /Discard the partial text/);
    assert.equal(requests.every(request => !requestText(request).includes("THINK_PARTIAL_SECRET")), true);
    const snapshot = await store.restore(goal.id);
    assert.ok(snapshot);
    assert.equal(JSON.stringify(snapshot).includes("THINK_PARTIAL_SECRET"), false);
    assert.equal(snapshot.state.messages.filter(message => message.role === "assistant"
        && message.runId === goal.state.run.id && message.purpose === "answer")
        .map(message => message.role === "assistant" ? message.content : "").join(""), "Completed after streaming Think.");
    const events = await trajectory.read({ goalId: goal.id, runId: goal.state.run.id });
    const feedback = events.filter(event => event.eventType === "model_repair_feedback_recorded");
    assert.equal(feedback.length, 1);
    assert.equal(feedback[0]?.eventType === "model_repair_feedback_recorded" ? feedback[0].payload.stage : undefined, "think");
});

test("Think 阶段截断经同一修复链重试并保留推理档位与 maxOutputTokens", async () => {
    const goal = createExecutingGoal("goal-think-truncation");
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const trajectory = trajectoryStoreFor(store);
    const requests: LLMRequest[] = [];
    let calls = 0;
    const adapter: LLMAdapter = {
        async generate(request): Promise<LLMResponse> {
            requests.push(request);
            calls += 1;
            if (calls === 1) {
                return blockResponse({
                    type: "tool_call", callId: "think-request-1", toolId: "system_request_think",
                    argumentsJson: JSON.stringify({ goal: "Decide the smallest next step" }),
                });
            }
            if (calls === 2) {
                throw new ModelOutputTruncatedError(
                    { inputTokens: 18, outputTokens: 45 },
                    undefined,
                    { outputKind: "reasoning_only" },
                );
            }
            if (calls === 3) return textResponse("Recovered Think result.");
            return textResponse("Completed after Think.");
        },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor(adapter),
        toolRegistry: new InMemoryToolRegistry([bashRegistration([])]),
    });
    const result = await runner.run({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    assert.equal(requests.length, 4);
    for (const request of requests) {
        assert.equal(request.reasoningEffort, "max");
        assert.equal(request.maxOutputTokens, 2_048);
    }
    assert.match(requestText(requests[2]!), /MODEL_OUTPUT_TRUNCATED/);
    assert.match(requestText(requests[2]!), /output_limit_reasoning_only/);
    assert.match(requestText(requests[2]!), /Think result without tool calls/);
    const events = await trajectory.read({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(events.filter(event => event.eventType === "think_requested").length, 1);
    const feedback = events.filter(event => event.eventType === "model_repair_feedback_recorded");
    assert.equal(feedback.length, 1);
    assert.equal(feedback[0]?.eventType === "model_repair_feedback_recorded" ? feedback[0].payload.stage : undefined, "think");
    assert.equal(events.some(event => event.eventType === "think_completed"), true);
});

test("恢复只接受当前调用，工具参数纠错不会复用未提交响应或重置次数", () => {
    const pending = {
        goalId: "g", runId: "r", stepOrdinal: 1, executionUnitId: "u", stage: "decide",
        inputBoundary: "sha256:input", attemptsStarted: 1, latestAttemptEventId: "e",
    } as const;
    const feedback = {
        goalId: "g", runId: "r", stepOrdinal: 1, executionUnitId: "u", stage: "decide",
        origin: "response_parse", code: "MODEL_OUTPUT_TRUNCATED", attempt: 1, issues: [],
    } as const;
    assert.ok(repairStopReason(pending, feedback, false, undefined));
    assert.ok(repairStopReason({ ...pending, continuationsStarted: 1 }, feedback, false, "call"));
    assert.ok(repairStopReason({ ...pending, attemptsStarted: 2 }, feedback, false, "call"));
    const invalid = { ...feedback, code: "INVALID_TOOL_INPUT", origin: "tool_input" } as const;
    assert.equal(repairStopReason(pending, invalid, true, "call"), undefined);
    assert.ok(repairStopReason(pending, { ...invalid, origin: "response_parse" }, true, "call"));
    assert.match(repairStopReason(pending, { ...invalid, attempt: 3 }, false, "call")!, /correction/);
    assert.match(repairStopReason(pending, { ...feedback, code: "NO_USABLE_RESULT", attempt: 3 }, false, "call")!, /continuation/);
});

test("读取与截断交替时跨 Step 保留恢复重点和前序证据，仍允许模型自主完成", async () => {
    const goal = createExecutingGoal("recovery-after-repeat");
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const requests: LLMRequest[] = [];
    const adapter: LLMAdapter = {
        async generate(request) {
            requests.push(request);
            const call = requests.length;
            if (call === 3 || call === 5) {
                throw new ModelOutputTruncatedError({ inputTokens: 10, outputTokens: 8 }, undefined,
                    { outputKind: "reasoning_only" });
            }
            if (call >= 6) return textResponse("Done");
            return blockResponse({
                type: "tool_call", callId: "read-" + call, toolId: "bash",
                argumentsJson: JSON.stringify({ command: call === 1 ? "cat original.txt" : "cat latest.txt" }),
            });
        },
    };
    const runner = new Runner({
        store, trajectoryStore: trajectoryStoreFor(store),
        executor: new LLMStepExecutor({
            adapter, renderer, contextCompactor,
            trajectoryContextAssembler: new TrajectoryModelContextAssembler({
                trajectoryStore: trajectoryStoreFor(store), policy: createDefaultModelContextBudgetPolicy(),
            }),
        }),
        toolRegistry: new InMemoryToolRegistry([bashRegistration([])]),
    });
    await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(requests.length, 6);
    assert.match(requestText(requests[4]!), /recovery_focus/);
    assert.match(requestText(requests[5]!), /minimal_complete_action/);
    assert.match(requestText(requests[5]!), /original.txt/);
    assert.equal(requests.every(request => request.reasoningEffort === "max"), true);
    assert.equal((await store.restore(goal.id))?.state.run.status, "completed");
});

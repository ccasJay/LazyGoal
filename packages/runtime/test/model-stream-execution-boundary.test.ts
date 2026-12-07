import assert from "node:assert/strict";
import { test } from "node:test";
import { ExecutionAbortedError, TransientModelRequestFailure } from "../../execution-control/src/index";
import type { LLMAdapter, LLMToolCall } from "../../llm-core/src/index";
import type { LLMRequest, LLMResponse, LLMStreamEvent } from "../../llm-core/src/index";
import { blockResponse } from "../../llm-core/test/response-fixtures";
import { createToolRegistration, InMemoryToolRegistry } from "../../tool-core/src/index";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { DropOldestContextCompactor } from "../../context-budget/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import type { ExecutionStreamPublisher } from "../../execution-stream/src/index";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION, Runner } from "../src/index";
import type { AgentProfile, Goal } from "../src/index";
import { LLMStepExecutor } from "../../model-execution/src/index";
import {
    createCurrentContextAssembler,
    currentProtocols,
    currentWorkingMemory,
} from "../../agent/test/current-fixtures";
import { trajectoryStoreFor } from "./current-fixtures";
import { createTestBinding, objectInputSchema, openObjectSchema, sandboxCommandSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";

const renderer = await createDefaultPromptBundleRenderer();
const contextCompactor = new DropOldestContextCompactor();

const profile: AgentProfile = {
    id: "boundary-profile",
    systemPrompt: "按批注执行",
    instructions: ["先取证再完成"],
    toolIds: ["bash"],
};

function bashRegistration(execute: (command: string) => Promise<{
    readonly kind: "success";
    readonly output: { readonly text: string };
    readonly summary: string;
}>) {
    return createTestToolRegistration({
        definition: {
            id: "bash",
            description: "Run one read-only command",
            isReadOnly: true,
            inputBinding: createTestBinding("test.tool", objectInputSchema({ command: { type: "string" } })),
        },
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute({ input }: { readonly input: { readonly command: string } }) {
            return execute(input.command);
        },
    });
}

function createExecutingGoal(goalId: string, runId: string): Goal {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: goalId,
        runId,
        intent: "验证流式执行边界",
        promptBundleVersion: 1,
        profile,
    });
    return {
        ...created,
        state: {
            ...created.state,
            workflow: { phase: "executing" },
            run: {
                ...created.state.run, status: "running", exposedToolIds: ["bash"],
                currentStage: {
                    stageId: "stage-1",
                    revision: 1,
                    status: "executing",
                    target: "验证流式执行边界",
                    acceptanceCriteria: ["同一响应完成后才进入执行"],
                },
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

/** 一次工具块的完整流事件序列；参数按原始 JSON 文本分片交付。 */
function toolCallEvents(block: LLMToolCall, fragments?: readonly string[]): LLMStreamEvent[] {
    const parts = fragments ?? [block.argumentsJson];
    return [
        { kind: "started" },
        { kind: "content_block_started", index: 0, blockType: "tool_call", delivery: "incremental" },
        ...parts.map(fragment => ({ kind: "content_block_delta", index: 0, deltaKind: "tool_arguments", delta: fragment }) as const),
        { kind: "content_block_completed", delivery: "incremental", block: { index: 0, type: "tool_call", ...block } },
    ];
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

test("完整工具块在响应正常结束前不创建待审批操作或工具效果", async () => {
    const goalId = "goal-stream-boundary";
    const runId = "run-stream-boundary";
    const store = new InMemoryGoalStore();
    await store.save(createExecutingGoal(goalId, runId));
    const trajectoryStore = trajectoryStoreFor(store);
    const executed: string[] = [];
    const registry = new InMemoryToolRegistry([bashRegistration(async command => {
        executed.push(command);
        return { kind: "success", output: { text: "AGENTS.md" }, summary: "Observed" };
    })]);

    let releaseBarrier!: () => void;
    const barrier = new Promise<void>(resolve => { releaseBarrier = resolve; });
    let barrierReached = false;
    let releaseAnswerBarrier!: () => void;
    const answerBarrier = new Promise<void>(resolve => { releaseAnswerBarrier = resolve; });
    let answerCheckpointReached = false;
    const answer = "The stream boundary was verified with one committed observation.".padEnd(1024, ".");
    let calls = 0;
    const adapter: LLMAdapter = {
        async generate(): Promise<LLMResponse> {
            throw new Error("stream adapter must not call generate");
        },
        async *stream(request: LLMRequest): AsyncIterable<LLMStreamEvent> {
            calls += 1;
            if (calls === 1) {
                const call: LLMToolCall = { callId: "call-bash-1", toolId: "bash", argumentsJson: JSON.stringify({ command: "ls -la" }) };
                yield* toolCallEvents(call, ['{"command"', ':"ls -la"}']);
                // 完整工具块已经到达，但整个响应尚未结束：此处等待屏障，调用不得进入执行。
                barrierReached = true;
                await barrier;
                yield { kind: "completed", response: blockResponse({ type: "tool_call", ...call }) };
                return;
            }
            yield { kind: "started" };
            yield { kind: "content_block_started", index: 0, blockType: "text", delivery: "incremental", format: "plain" };
            yield { kind: "content_block_delta", index: 0, deltaKind: "text", delta: answer };
            answerCheckpointReached = true;
            await answerBarrier;
            yield { kind: "content_block_completed", delivery: "incremental", block: { index: 0, type: "text", format: "plain", text: answer } };
            yield { kind: "completed", response: blockResponse({ type: "text", format: "plain", text: answer }) };
        },
    };

    const runner = new Runner({ store, trajectoryStore, executor: executorFor(adapter), toolRegistry: registry });
    const running = runner.run({ goalId, runId });

    while (!barrierReached) await new Promise(resolve => setTimeout(resolve, 5));
    await new Promise(resolve => setTimeout(resolve, 30));
    // 屏障期间：没有执行、没有待审批操作、没有行动或观察事件。
    assert.deepEqual(executed, []);
    const snapshot = await store.restore(goalId);
    assert.equal(snapshot?.state.run.pendingAction, undefined);
    const beforeRelease = await trajectoryStore.read({ goalId, runId });
    assert.equal(beforeRelease.some(event => event.payload.type === "action_staged"), false);
    assert.equal(beforeRelease.some(event => event.payload.type === "observation_recorded"), false);

    releaseBarrier();
    while (!answerCheckpointReached) await new Promise(resolve => setTimeout(resolve, 5));
    const streamingSnapshot = await store.restore(goalId);
    const partial = streamingSnapshot?.state.messages.find((message): message is Extract<Goal["state"]["messages"][number], { readonly role: "assistant" }> => message.role === "assistant"
        && message.runId === runId && message.purpose === "process" && message.content === answer);
    assert.ok(partial?.role === "assistant" && partial.source.kind === "model_text", "普通正文应在模型响应结束前写入 Goal Snapshot");
    if (partial.source.kind !== "model_text") {
        releaseAnswerBarrier();
        await running;
        assert.fail("Expected a model text source");
    }
    const modelCallId = partial.source.modelCallId;
    releaseAnswerBarrier();
    const result = await running;
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed", JSON.stringify({ status: result.state.status }));
    assert.deepEqual(executed, ["ls -la"]);
    const finalSnapshot = await store.restore(goalId);
    const finalMessages = finalSnapshot?.state.messages.filter((message): message is Extract<Goal["state"]["messages"][number], { readonly role: "assistant" }> => message.role === "assistant" && message.runId === runId) ?? [];
    assert.equal(finalMessages.filter(message => message.purpose === "answer" && message.content === answer).length, 1);
    assert.equal(finalMessages.filter(message => message.source.kind === "model_text"
        && "modelCallId" in message.source && message.source.modelCallId === modelCallId).length, 1);
    assert.equal(finalMessages.find(message => message.messageId === partial.messageId)?.purpose, "answer");
    const events = await trajectoryStore.read({ goalId, runId });
    assert.equal(events.filter(event => event.payload.type === "tool_started").length, 1);
    assert.equal(events.filter(event => event.payload.type === "observation_recorded").length, 1);
});

test("完整工具块后失败或取消不产生本次响应的工具效果，合法重试使用新的调用身份", async () => {
    const goalId = "goal-stream-failure";
    const runId = "run-stream-failure";
    const store = new InMemoryGoalStore();
    await store.save(createExecutingGoal(goalId, runId));
    const trajectoryStore = trajectoryStoreFor(store);
    const executed: string[] = [];
    const registry = new InMemoryToolRegistry([bashRegistration(async command => {
        executed.push(command);
        return { kind: "success", output: { text: "AGENTS.md" }, summary: "Observed" };
    })]);

    const publishedCallIds: string[] = [];
    const executionStream: ExecutionStreamPublisher = {
        publish(event) {
            const payload = event.payload as { readonly modelCallId?: string };
            if (payload.modelCallId !== undefined) publishedCallIds.push(`${event.kind}:${payload.modelCallId}`);
        },
        subscribe() { throw new Error("not used"); },
        subscribeGoal() { throw new Error("unused"); },
        close() {},
        closeGoal() {},
        dispose() {},
    };

    let calls = 0;
    const adapter: LLMAdapter = {
        async generate(): Promise<LLMResponse> {
            throw new Error("stream adapter must not call generate");
        },
        async *stream(request: LLMRequest): AsyncIterable<LLMStreamEvent> {
            calls += 1;
            const events = await trajectoryStore.read({ goalId, runId });
            const observed = events.some(event => event.payload.type === "observation_recorded");
            if (calls === 1 || !observed) {
                const call: LLMToolCall = {
                    callId: `call-attempt-${calls}`, toolId: "bash",
                    argumentsJson: JSON.stringify({ command: `attempt-${calls}` }),
                };
                yield* toolCallEvents(call);
                if (calls === 1) {
                    // 完整工具块已到达后请求失败：本次响应没有任何执行资格。
                    throw new TransientModelRequestFailure("connection", { retryAfterMs: 10 });
                }
                yield { kind: "completed", response: blockResponse({ type: "tool_call", ...call }) };
                return;
            }
            yield* plainTextEvents("The retried call produced the only tool effect.");
        },
    };

    const runner = new Runner({ store, trajectoryStore, executor: executorFor(adapter), toolRegistry: registry, executionStream });
    const result = await runner.run({ goalId, runId });
    assert.equal(result.ok, true);
    if (!result.ok) return;

    // 第一次尝试的完整工具块没有产生任何工具效果；合法重试沿用既有预算并产生新调用身份。
    assert.deepEqual(executed, ["attempt-2"]);
    // 未提交片段不进入 Goal 对话，也不出现在下一次请求中。
    const messages = (await store.restore(goalId))!.state.messages;
    assert.equal(messages.some(message => message.content.includes("attempt-1")), false);
    assert.equal(JSON.stringify(messages).includes("call-attempt-1"), false);
    const nextRequest = (adapter as unknown as { lastRequest?: LLMRequest }).lastRequest;
    if (nextRequest !== undefined) {
        assert.equal(JSON.stringify(nextRequest.messages).includes("attempt-1"), false);
    }
    const events = await trajectoryStore.read({ goalId, runId });
    assert.equal(events.filter(event => event.payload.type === "tool_started").length, 1);
    assert.equal(events.filter(event => event.payload.type === "model_request_retry_recorded").length, 1);
    const modelCallIds = publishedCallIds.filter(entry => entry.startsWith("model_started:"))
        .map(entry => entry.slice("model_started:".length));
    assert.ok(modelCallIds.length >= 2, `expected at least two calls, got ${modelCallIds.length}`);
    assert.equal(new Set(modelCallIds).size, modelCallIds.length, `每次调用使用独立 modelCallId: ${publishedCallIds.join(" | ")}`);
    // 失败调用的终止摘要在同一调用身份上发布，且不携带任何块内容。
    assert.ok(publishedCallIds.includes(`model_failed:${modelCallIds[0]}`));
    assert.equal(JSON.stringify(publishedCallIds).includes("attempt-1"), false);
});

test("模型正文在响应中断后保留已提交的过程消息", async () => {
    const goalId = "goal-stream-partial-text";
    const runId = "run-stream-partial-text";
    const store = new InMemoryGoalStore();
    await store.save(createExecutingGoal(goalId, runId));
    const trajectoryStore = trajectoryStoreFor(store);
    const partial = "partial answer ".repeat(80);
    const adapter: LLMAdapter = {
        async generate(): Promise<LLMResponse> { throw new Error("stream adapter must not call generate"); },
        async *stream(): AsyncIterable<LLMStreamEvent> {
            yield { kind: "started" };
            yield { kind: "content_block_started", index: 0, blockType: "text", delivery: "incremental", format: "plain" };
            yield { kind: "content_block_delta", index: 0, deltaKind: "text", delta: partial };
            throw new Error("upstream stream ended unexpectedly");
        },
    };
    const runner = new Runner({ store, trajectoryStore, executor: executorFor(adapter), toolRegistry: new InMemoryToolRegistry([]) });

    // 未归类的阶段错误结算为终态，已提交的过程正文不参与回滚。
    const result = await runner.run({ goalId, runId });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "failed");
    assert.equal(
        result.state.stopReason?.kind === "execution_error" ? result.state.stopReason.code : undefined,
        "INVALID_AGENT_DECISION",
    );
    const savedMessages = (await store.restore(goalId))!.state.messages;
    assert.equal(savedMessages.some(message => message.role === "assistant"
        && message.runId === runId && message.purpose === "process" && message.content === partial), true, JSON.stringify(savedMessages));
});

test("多批次持久化同一模型正文块后仍然结算终答", { timeout: 10_000 }, async () => {
    const goalId = "goal-stream-multiple-checkpoints";
    const runId = "run-stream-multiple-checkpoints";
    const store = new InMemoryGoalStore();
    await store.save(createExecutingGoal(goalId, runId));
    const first = "**";
    const rest = "A streamed answer after an earlier checkpoint.";
    const full = first + rest;
    const response: LLMResponse = {
        blocks: [
            { index: 0, type: "reasoning", source: "reasoning_content", text: "Thinking." },
            { index: 1, type: "text", format: "plain", text: full },
        ],
    };
    const adapter: LLMAdapter = {
        async generate(): Promise<LLMResponse> { throw new Error("stream adapter must not call generate"); },
        async *stream(): AsyncIterable<LLMStreamEvent> {
            yield { kind: "started" };
            yield { kind: "content_block_started", index: 0, blockType: "reasoning", delivery: "incremental" };
            yield { kind: "content_block_delta", index: 0, deltaKind: "reasoning", delta: "Thinking." };
            yield { kind: "content_block_started", index: 1, blockType: "text", delivery: "incremental", format: "plain" };
            yield { kind: "content_block_delta", index: 1, deltaKind: "text", delta: first };
            await new Promise(resolve => setTimeout(resolve, 1_100));
            yield { kind: "content_block_delta", index: 1, deltaKind: "text", delta: rest };
            yield { kind: "content_block_completed", delivery: "incremental", block: response.blocks[0]! };
            yield { kind: "content_block_completed", delivery: "incremental", block: response.blocks[1]! };
            yield { kind: "completed", response };
        },
    };
    const runner = new Runner({ store, trajectoryStore: trajectoryStoreFor(store), executor: executorFor(adapter), toolRegistry: new InMemoryToolRegistry([]) });

    const result = await runner.run({ goalId, runId });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    const assistant = (await store.restore(goalId))!.state.messages.filter((message): message is Extract<Goal["state"]["messages"][number], { readonly role: "assistant" }> =>
        message.role === "assistant" && message.runId === runId);
    assert.equal(assistant.length, 1);
    assert.equal(assistant[0]?.purpose, "answer");
    assert.equal(assistant[0]?.content, full);
});

test("派发前取消、chunk 间取消与迭代清理失败都保留主错误", async () => {
    const canceled = new AbortController();
    canceled.abort();
    let dispatched = 0;
    const preAborted: LLMAdapter = {
        async generate(): Promise<LLMResponse> {
            dispatched += 1;
            return blockResponse({ type: "text", text: "unused" });
        },
    };
    await assert.rejects(
        executorFor(preAborted).decide({
            goal: createExecutingGoal("goal-cancel", "run-cancel"),
            authorizedTools: [],
            workingMemory: currentWorkingMemory,
            thinkHistory: [],
            control: { signal: canceled.signal },
        }),
        // 派发前取消沿既有取消信号传播（现有装配在派发前使用 AbortSignal.throwIfAborted）。
        (error: unknown) => error instanceof ExecutionAbortedError
            || (error as Error | undefined)?.name === "AbortError",
    );
    assert.equal(dispatched, 0);

    const controller = new AbortController();
    let cleanupAttempted = false;
    let primaryMessages: string[] = [];
    const chunkAborted: LLMAdapter = {
        async generate(): Promise<LLMResponse> {
            throw new Error("stream adapter must not call generate");
        },
        async *stream(): AsyncIterable<LLMStreamEvent> {
            try {
                yield { kind: "started" };
                yield { kind: "content_block_started", index: 0, blockType: "text", delivery: "incremental", format: "json" };
                yield { kind: "content_block_delta", index: 0, deltaKind: "text", delta: "partial" };
                controller.abort();
                yield { kind: "content_block_delta", index: 0, deltaKind: "text", delta: "late" };
            } finally {
                // 迭代清理自身失败也不得覆盖主错误。
                cleanupAttempted = true;
                throw new Error("iterator cleanup failed");
            }
        },
    };

    await assert.rejects(
        executorFor(chunkAborted).decide({
            goal: createExecutingGoal("goal-cancel-chunks", "run-cancel-chunks"),
            authorizedTools: [],
            workingMemory: currentWorkingMemory,
            thinkHistory: [],
            control: { signal: controller.signal },
        }),
        (error: unknown) => {
            primaryMessages = [error instanceof Error ? error.message : String(error)];
            return error instanceof ExecutionAbortedError;
        },
    );
    assert.equal(cleanupAttempted, true);
    assert.equal(primaryMessages.some(message => /cleanup failed/.test(message)), false);
});

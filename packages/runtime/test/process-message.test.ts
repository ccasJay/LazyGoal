import { after as afterAllTests } from "node:test";
import { mkdtemp as createBoundaryWorkspace, rm as removeBoundaryWorkspace } from "node:fs/promises";
import { tmpdir as boundaryTmpdir } from "node:os";
import { join as joinBoundaryPath } from "node:path";

const boundaryWorkspaceRoot = await createBoundaryWorkspace(joinBoundaryPath(boundaryTmpdir(), "lazygoal-permission-boundary-"));
afterAllTests(async () => { await removeBoundaryWorkspace(boundaryWorkspaceRoot, { recursive: true, force: true }); });
import assert from "node:assert/strict";
import { test } from "node:test";
import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    classifySessionStreamEvent,
    goalMessageSourceKey,
    GoalCoordinator,
    InlineScheduler,
    Runner,
    TrajectoryCheckpointCommitter,
    type AgentProfile,
    type AssistantMessage,
    type Goal,
} from "../src/index";
import { isRecord } from "../../contracts/src/index";
import { goalSnapshotCodec, InMemoryGoalStore } from "../../storage/src/index";
import {
    createToolRegistration,
    InMemoryToolRegistry,
    type BoundToolDefinition,
} from "../../tool-core/src/index";
import {
    blockResponse,
    contentBlocks,
    type ContentBlockDraft,
} from "../../llm-core/test/response-fixtures";
import { createModelExecutionBinding, LLMStepExecutor } from "../../model-execution/src/index";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { DropOldestContextCompactor } from "../../context-budget/src/index";
import type { LLMAdapter, LLMRequest, LLMResponse, LLMStreamEvent } from "../../llm-core/src/index";
import { InMemoryExecutionStreamPublisher, type ExecutionStreamEvent } from "../../execution-stream/src/index";
import type { NativeConversationIdentity } from "../../model-contracts/src/index";
import { currentProtocols, messageOutline, trajectoryStoreFor, withBoundaryCrossingTools, withDiscoveredProfileTools } from "./current-fixtures";
import { createTestBinding, objectInputSchema, openObjectSchema, sandboxCommandSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";

const identity: NativeConversationIdentity = {
    provider: "google",
    endpoint: "https://generativelanguage.googleapis.com/v1beta",
    model: "test",
    protocol: "gemini-content",
};
const profile: AgentProfile = {
    id: "process-message-profile",
    systemPrompt: "Test",
    instructions: ["Test"],
    toolIds: ["read_file"],
};
const readTool: BoundToolDefinition = {
    id: "read_file",
    description: "Read a file",
    isReadOnly: true,
    inputBinding: createTestBinding("test.tool", objectInputSchema({ path: { type: "string" } })),
};
const renderer = await createDefaultPromptBundleRenderer();

/** 需要阶段语义的用例直接落一个执行中阶段，避免为准备阶段额外消耗模型调用。 */
const executingStage = {
    stageId: "stage-1",
    revision: 1,
    target: "整理结果",
    acceptanceCriteria: ["结论可引用已提交事实"],
} as const;

function createGoalFixture(options: { readonly withExecutingStage?: boolean } = {}): Goal {
    const created = withDiscoveredProfileTools(createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: "process-message-goal",
        runId: "process-message-run",
        intent: "读取并总结",
        promptBundleVersion: 1,
        profile,
    }));
    if (options.withExecutingStage !== true) return created;
    return {
        ...created,
        state: {
            ...created.state,
            run: {
                ...created.state.run,
                currentStage: { ...executingStage, status: "executing" },
            },
        },
    };
}

/** 构造带原生续接的响应，正文与工具调用保持块顺序。 */
function nativeResponse(...drafts: readonly ContentBlockDraft[]): LLMResponse {
    const blocks = contentBlocks(...drafts);
    const texts = blocks.filter(block => block.type === "text");
    const call = blocks.find(block => block.type === "tool_call");
    return {
        blocks,
        continuation: {
            identity,
            parts: [
                ...texts.map(block => ({ text: block.text })),
                ...(call === undefined
                    ? []
                    : [{ functionCall: { name: call.toolId, args: JSON.parse(call.argumentsJson) } }]),
            ],
        },
    };
}

interface Harness {
    readonly runner: Runner;
    readonly store: InMemoryGoalStore;
    readonly trajectoryStore: ReturnType<typeof trajectoryStoreFor>;
    readonly requests: LLMRequest[];
    readonly events: ExecutionStreamEvent[];
}

function publicTextForCall(events: readonly ExecutionStreamEvent[], modelCallId: string): string {
    return events.flatMap(event => event.kind === "model_block_delta" && isRecord(event.payload)
        && event.payload.modelCallId === modelCallId && event.payload.deltaKind === "text"
        && typeof event.payload.delta === "string" ? [event.payload.delta] : []).join("");
}

function textInvalidatedForCall(events: readonly ExecutionStreamEvent[], modelCallId: string): boolean {
    return events.some(event => event.kind === "model_block_invalidated" && isRecord(event.payload)
        && event.payload.modelCallId === modelCallId);
}

function createHarness(options: {
    readonly respond: (request: LLMRequest, decideCallIndex: number) => LLMResponse;
    readonly review?: () => LLMResponse;
    readonly execute?: () => { readonly kind: "success"; readonly output: string; readonly summary: string }
        | { readonly kind: "failure"; readonly code: string; readonly message: string; readonly retryable: boolean };
    readonly requireApproval?: boolean;
    readonly stream?: boolean;
    readonly afterFirstTextDelta?: () => Promise<void>;
}): Harness {
    const store = new InMemoryGoalStore();
    const trajectoryStore = trajectoryStoreFor(store);
    const committer = new TrajectoryCheckpointCommitter({ store, trajectoryStore });
    const requests: LLMRequest[] = [];
    let decideCalls = 0;
    const baseAdapter: LLMAdapter = {
        nativeConversationIdentity: identity,
        async generate(request) {
            requests.push(request);
            const toolIds = (request.tools ?? []).map((tool) => tool.id);
            if (toolIds.includes("system_review_completion")) {
                return options.review?.() ?? blockResponse({
                    type: "tool_call",
                    callId: "review-1",
                    toolId: "system_review_completion",
                    argumentsJson: JSON.stringify({ result: { kind: "accept" } }),
                });
            }
            decideCalls += 1;
            return options.respond(request, decideCalls);
        },
    };
    const adapter: LLMAdapter = options.stream !== true ? baseAdapter : {
        ...baseAdapter,
        async *stream(request): AsyncIterable<LLMStreamEvent> {
            const response = await baseAdapter.generate(request);
            let paused = false;
            yield { kind: "started" };
            for (const block of response.blocks) {
                yield {
                    kind: "content_block_started", index: block.index, blockType: block.type, delivery: "incremental",
                    ...(block.type === "text" ? { format: block.format } : {}),
                };
                const text = block.type === "tool_call" ? block.argumentsJson : block.text;
                const deltaKind = block.type === "tool_call" ? "tool_arguments" : block.type;
                const middle = Math.max(1, Math.floor(text.length / 2));
                for (const delta of [text.slice(0, middle), text.slice(middle)].filter(Boolean)) {
                    yield { kind: "content_block_delta", index: block.index, deltaKind, delta };
                    if (!paused && block.type === "text" && options.afterFirstTextDelta !== undefined) {
                        paused = true;
                        await options.afterFirstTextDelta();
                    }
                }
                yield { kind: "content_block_completed", delivery: "incremental", block };
            }
            yield { kind: "completed", response };
        },
    };
    const stream = new InMemoryExecutionStreamPublisher();
    const events: ExecutionStreamEvent[] = [];
    stream.subscribe({ goalId: "process-message-goal", runId: "process-message-run" }).onEvent(event => events.push(event));
    const binding = createModelExecutionBinding({
        generation: 1,
        selection: {
            provider: "google",
            modelId: "test",
            inputEstimator: { kind: "character-v1" },
        },
        decideAdapter: adapter,
        thinkAdapter: { async generate() { throw new Error("unexpected Think call"); } },
        trajectoryStore,
    });
    const executor = new LLMStepExecutor({
        bindingProvider: { current: () => binding },
        renderer: renderer,
        contextCompactor: new DropOldestContextCompactor(),
    });
    const registry = new InMemoryToolRegistry([createTestToolRegistration({
        definition: readTool,
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute() {
            return options.execute?.() ?? { kind: "success", output: "文件内容", summary: "读取完成" };
        },
    })]);
    const runner = new Runner({
        store,
        trajectoryStore,
        executor,
        executionStream: stream,
        checkpointCommitter: committer,
        workspaceRoot: boundaryWorkspaceRoot,
        toolRegistry: options.requireApproval === true
            ? withBoundaryCrossingTools(registry, [readTool.id], {
                network: { targets: ["127.0.0.1"], purpose: "读取测试资源" },
            })
            : registry,
    });
    return { runner, store, trajectoryStore, requests, events };
}

test("混合工具响应的公开正文块按顺序保存为过程消息", async () => {
    const harness = createHarness({
        respond: (_request, callIndex) => callIndex === 1
            ? nativeResponse(
                { type: "text", text: "先检查配置" },
                { type: "tool_call", callId: "call-1", toolId: "read_file", argumentsJson: JSON.stringify({ path: "README.md" }) },
                { type: "text", text: "正在读取" },
            )
            : nativeResponse({ type: "text", text: "完成" }),
    });
    await harness.store.save(createGoalFixture());
    const result = await harness.runner.run({ goalId: "process-message-goal", runId: "process-message-run" });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    // 无工具调用的普通正文即终答，Run 正常结束。
    assert.equal(result.state.status, "completed");
    const persisted = await harness.store.restore("process-message-goal");
    assert.ok(persisted);
    const processMessages = persisted.state.messages.filter((message) =>
        message.role === "assistant" && message.purpose === "process");
    assert.equal(processMessages.length, 2, JSON.stringify({
        status: persisted.state.run.status,
        messages: persisted.state.messages,
        stopReason: persisted.state.run.stopReason,
    }));
    assert.equal(processMessages[0]?.content, "先检查配置");
    assert.equal(processMessages[1]?.content, "正在读取");
    assert.deepEqual(processMessages[0]?.source, {
        kind: "model_text",
        modelCallId: processMessages[0]?.source.kind === "model_text" ? processMessages[0].source.modelCallId : "",
        blockIndex: 0,
    });
    assert.equal(processMessages[1]?.source.kind, "model_text");
    assert.equal(
        processMessages[1]?.source.kind === "model_text" ? processMessages[1].source.blockIndex : -1,
        2,
    );
    // 同一次模型调用的两段正文共享模型调用身份，只靠块下标区分。
    assert.equal(
        processMessages[0]?.source.kind === "model_text" ? processMessages[0].source.modelCallId : "",
        processMessages[1]?.source.kind === "model_text" ? processMessages[1].source.modelCallId : "",
    );
    const modelCallId = processMessages[0]?.source.kind === "model_text"
        ? processMessages[0].source.modelCallId
        : "";
    const responseFact = harness.trajectoryStore.events.find((event) =>
        event.payload.type === "model_response_received" && event.payload.modelCallId === modelCallId);
    assert.ok(responseFact);
    assert.deepEqual(processMessages.map((message) => message.position), [
        { afterSequence: responseFact.sequence, order: 0 },
        { afterSequence: responseFact.sequence, order: 1 },
    ]);
});

test("过程消息不推进 Step，也不新增模型调用或工具执行", async () => {
    let mixedExecutions = 0;
    let plainExecutions = 0;
    const mixed = createHarness({
        respond: (_request, callIndex) => callIndex === 1
            ? nativeResponse(
                { type: "text", text: "先检查配置" },
                { type: "text", text: "正在读取" },
                { type: "tool_call", callId: "call-1", toolId: "read_file", argumentsJson: JSON.stringify({ path: "README.md" }) },
            )
            : nativeResponse({ type: "text", text: "完成" }),
        execute: () => {
            mixedExecutions += 1;
            return { kind: "success", output: "文件内容", summary: "读取完成" };
        },
    });
    const plain = createHarness({
        respond: (_request, callIndex) => callIndex === 1
            ? nativeResponse(
                { type: "tool_call", callId: "call-1", toolId: "read_file", argumentsJson: JSON.stringify({ path: "README.md" }) },
            )
            : nativeResponse({ type: "text", text: "完成" }),
        execute: () => {
            plainExecutions += 1;
            return { kind: "success", output: "文件内容", summary: "读取完成" };
        },
    });
    await mixed.store.save(createGoalFixture());
    await plain.store.save(createGoalFixture());
    const mixedResult = await mixed.runner.run({ goalId: "process-message-goal", runId: "process-message-run" });
    const plainResult = await plain.runner.run({ goalId: "process-message-goal", runId: "process-message-run" });

    assert.equal(mixedResult.ok, true);
    assert.equal(plainResult.ok, true);
    if (!mixedResult.ok || !plainResult.ok) return;
    assert.equal(mixedResult.state.status, "completed");
    assert.equal(plainResult.state.status, "completed");
    // 过程正文不推进 Step，也不增加模型调用或工具执行。
    assert.equal(mixedResult.state.stepCount, plainResult.state.stepCount);
    assert.equal(mixed.requests.length, plain.requests.length);
    assert.equal(mixedExecutions, plainExecutions);
    // 一次工具调用 Step 加一次普通正文终答 Step，正文块数不影响 Step 数。
    assert.equal(mixedResult.state.stepCount, 2);
    assert.equal(mixedExecutions, 1);
});

test("工具失败时已提交过程说明保留且不变成成功证据", async () => {
    const harness = createHarness({
        respond: (_request, callIndex) => callIndex === 1
            ? nativeResponse(
                { type: "text", text: "先检查配置" },
                { type: "tool_call", callId: "call-1", toolId: "read_file", argumentsJson: JSON.stringify({ path: "missing.md" }) },
            )
            : nativeResponse(
                { type: "tool_call", callId: "call-2", toolId: "system_fail_goal", argumentsJson: JSON.stringify({ error: "读取失败" }) },
            ),
        execute: () => ({ kind: "failure", code: "FILE_NOT_FOUND", message: "文件不存在", retryable: false }),
    });
    await harness.store.save(createGoalFixture());
    await harness.runner.run({ goalId: "process-message-goal", runId: "process-message-run" });

    const persisted = await harness.store.restore("process-message-goal");
    assert.ok(persisted);
    assert.deepEqual(messageOutline(persisted.state.messages), [
        { role: "user", content: "读取并总结" },
        { role: "assistant", content: "先检查配置", purpose: "process" },
        { role: "assistant", content: "读取失败", purpose: "notice" },
    ], JSON.stringify({
        status: persisted.state.run.status,
        messages: persisted.state.messages,
        stopReason: persisted.state.run.stopReason,
    }));
    const lastStep = persisted.state.run.lastStep;
    assert.ok(lastStep !== undefined);
});

test("越界工具审批等待时已提交过程说明保留，等待点不被当作已完成", async () => {
    const harness = createHarness({
        respond: () => nativeResponse(
            { type: "text", text: "先检查配置" },
            { type: "tool_call", callId: "call-1", toolId: "read_file", argumentsJson: JSON.stringify({ path: "README.md" }) },
        ),
        requireApproval: true,
    });
    await harness.store.save(createGoalFixture());
    const result = await harness.runner.run({ goalId: "process-message-goal", runId: "process-message-run" });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "waiting");
    const persisted = await harness.store.restore("process-message-goal");
    assert.ok(persisted);
    assert.deepEqual(messageOutline(persisted.state.messages), [
        { role: "user", content: "读取并总结" },
        { role: "assistant", content: "先检查配置", purpose: "process" },
    ]);
    assert.equal(persisted.state.run.pendingAction?.status, "awaiting_approval", JSON.stringify({
        status: persisted.state.run.status,
        pendingAction: persisted.state.run.pendingAction,
        stopReason: persisted.state.run.stopReason,
    }));
});

test("阶段完成由 Runtime 直接记录接受后保留公开正文并继续执行", async () => {
    const harness = createHarness({
        stream: true,
        respond: (_request, callIndex) => {
            if (callIndex === 1) {
                return nativeResponse(
                    { type: "text", text: "我先整理已掌握的结果。" },
                    { type: "tool_call", callId: "call-1", toolId: "system_complete_run_stage", argumentsJson: JSON.stringify({ summary: "完成", evidenceSequences: [] }) },
                );
            }
            return nativeResponse(
                { type: "tool_call", callId: `call-${callIndex}`, toolId: "system_wait_for_input", argumentsJson: JSON.stringify({ reason: "等待补充证据" }) },
            );
        },
        // 阶段完成不再发起模型审查；任何审查调用都会让下面的调用数断言失败。
        review: () => blockResponse({
            type: "tool_call",
            callId: "review-1",
            toolId: "system_review_completion",
            argumentsJson: JSON.stringify({ result: { kind: "reject", feedback: "证据不足" } }),
        }),
    });
    await harness.store.save(createGoalFixture({ withExecutingStage: true }));
    const result = await harness.runner.run({ goalId: "process-message-goal", runId: "process-message-run" });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "waiting");
    const persisted = await harness.store.restore("process-message-goal");
    assert.ok(persisted);
    const trajectory = await harness.trajectoryStore.read({ goalId: "process-message-goal", runId: "process-message-run" });
    // 身份与状态校验通过后直接记录接受事实，不产生审查拒绝，也没有额外一次审查模型调用。
    assert.equal(trajectory.filter((event) => event.eventType === "run_stage_accepted").length, 1);
    assert.equal(trajectory.some((event) => event.eventType === "run_stage_rejected"), false);
    assert.equal(harness.requests.length, 2);
    assert.equal(harness.requests.some((request) => (request.tools ?? []).some((tool) => tool.id === "system_review_completion")), false);
    assert.equal(persisted.state.run.currentStage?.status, "accepted");
    const processMessages = persisted.state.messages.filter((message) =>
        message.role === "assistant" && message.purpose === "process");
    assert.equal(processMessages.length, 1);
    assert.equal(processMessages[0]?.content, "我先整理已掌握的结果。");
    assert.equal(persisted.state.messages.some((message) => message.role === "assistant" && message.purpose === "answer"), false);
    const source = processMessages[0]?.source;
    assert.equal(source?.kind, "model_text");
    if (source?.kind !== "model_text") return;
    assert.equal(publicTextForCall(harness.events, source.modelCallId), processMessages[0]?.content);
    assert.equal(textInvalidatedForCall(harness.events, source.modelCallId), false);
});

test("阶段完成引用未提交证据时保留公开正文并继续执行", async () => {
    const harness = createHarness({
        stream: true,
        respond: (_request, callIndex) => callIndex <= 2
            ? nativeResponse(
                { type: "text", text: `这是第 ${callIndex} 次观察到的结果。` },
                { type: "tool_call", callId: `call-complete-${callIndex}`, toolId: "system_complete_run_stage", argumentsJson: JSON.stringify({ summary: "已完成", evidenceSequences: [999] }) },
            )
            : nativeResponse(
                { type: "tool_call", callId: `call-${callIndex}`, toolId: "system_wait_for_input", argumentsJson: JSON.stringify({ reason: "等待补充证据" }) },
            ),
    });
    await harness.store.save(createGoalFixture({ withExecutingStage: true }));
    const result = await harness.runner.run({ goalId: "process-message-goal", runId: "process-message-run" });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "waiting");
    const persisted = await harness.store.restore("process-message-goal");
    assert.ok(persisted);
    const trajectory = await harness.trajectoryStore.read({ goalId: "process-message-goal", runId: "process-message-run" });
    // 完成不需要模型选择证据；一旦引用就必须是本次 Run 内已提交的事实。
    assert.equal(trajectory.filter(event => event.eventType === "model_repair_feedback_recorded"
        && event.payload.feedback.origin === "completion_evidence").length, 2);
    assert.equal(trajectory.some(event => event.eventType === "run_stage_accepted"), false);
    const processMessages = persisted.state.messages.filter(message => message.role === "assistant" && message.purpose === "process");
    assert.deepEqual(processMessages.map(message => message.content), ["这是第 1 次观察到的结果。", "这是第 2 次观察到的结果。"]);
    assert.equal(persisted.state.messages.some(message => message.role === "assistant" && message.purpose === "answer"), false);
    const modelCallIds = new Set<string>();
    for (const message of processMessages) {
        const source = message.source;
        assert.equal(source.kind, "model_text");
        if (source.kind !== "model_text") continue;
        modelCallIds.add(source.modelCallId);
        assert.equal(publicTextForCall(harness.events, source.modelCallId), message.content);
        assert.equal(textInvalidatedForCall(harness.events, source.modelCallId), false);
    }
    assert.equal(modelCallIds.size, 2);
});

test("已流式输出的完整答复在无工具响应结束时只保存为一条答复", async () => {
    const answer = "已根据现有资料整理结果。";
    let firstDelta!: () => void;
    const firstDeltaObserved = new Promise<void>(resolve => { firstDelta = resolve; });
    let continueStreaming!: () => void;
    const streamBarrier = new Promise<void>(resolve => { continueStreaming = resolve; });
    const harness = createHarness({
        stream: true,
        async afterFirstTextDelta() {
            firstDelta();
            await streamBarrier;
        },
        // 无工具调用的普通正文由 Runtime 转换为内部 complete，不需要额外完成工具。
        respond: () => nativeResponse({ type: "text", text: answer }),
    });
    await harness.store.save(createGoalFixture());
    const execution = harness.runner.run({ goalId: "process-message-goal", runId: "process-message-run" });
    await firstDeltaObserved;
    assert.ok(harness.events.some(event => event.kind === "model_block_delta" && isRecord(event.payload)
        && event.payload.deltaKind === "text" && event.payload.delta === answer.slice(0, Math.floor(answer.length / 2))));
    assert.equal(harness.events.some(event => event.kind === "model_completed"), false);
    assert.equal((await harness.store.restore("process-message-goal"))?.state.messages
        .some(message => message.role === "assistant" && message.purpose === "answer"), false);
    continueStreaming();
    const result = await execution;
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    const persisted = await harness.store.restore("process-message-goal");
    assert.ok(persisted);
    const answers = persisted.state.messages.filter((message): message is AssistantMessage =>
        message.role === "assistant" && message.content === answer);
    assert.equal(answers.length, 1);
    assert.equal(answers[0]?.purpose, "answer");
    assert.equal(answers[0]?.source.kind, "model_text");
    const source = answers[0]?.source;
    if (source?.kind !== "model_text") return;
    assert.equal(publicTextForCall(harness.events, source.modelCallId), answer);
    const delta = harness.events.find(event => event.kind === "model_block_delta" && isRecord(event.payload)
        && event.payload.modelCallId === source.modelCallId && event.payload.deltaKind === "text");
    assert.ok(delta);
    const classified = classifySessionStreamEvent(delta);
    assert.equal(classified?.type, "generation_event");
    if (classified?.type !== "generation_event" || classified.event.kind !== "text_delta") return;
    assert.equal(classified.event.sourceKey, goalMessageSourceKey(source));
    const restored = goalSnapshotCodec.decode(goalSnapshotCodec.encode(persisted));
    assert.equal(restored.state.messages.find(message => message.messageId === answers[0]?.messageId)?.content, answer);
});

test("过程正文与终答隶属不同调用时分别保存", async () => {
    const harness = createHarness({
        stream: true,
        respond: (_request, callIndex) => callIndex === 1
            ? nativeResponse(
                { type: "text", text: "我已检查资料。" },
                { type: "tool_call", callId: "call-1", toolId: "read_file", argumentsJson: JSON.stringify({ path: "README.md" }) },
            )
            // 普通正文终答不携带工具调用，也不带独立摘要：正文本身即答复。
            : nativeResponse({ type: "text", text: "这是最终结论。" }),
    });
    await harness.store.save(createGoalFixture());
    const result = await harness.runner.run({ goalId: "process-message-goal", runId: "process-message-run" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    const persisted = await harness.store.restore("process-message-goal");
    assert.ok(persisted);
    assert.deepEqual(messageOutline(persisted.state.messages), [
        { role: "user", content: "读取并总结" },
        { role: "assistant", content: "我已检查资料。", purpose: "process" },
        { role: "assistant", content: "这是最终结论。", purpose: "answer" },
    ]);
});

test("零工具正文直接提升为唯一答复，不按块重复保存", async () => {
    const harness = createHarness({
        respond: () => nativeResponse(
            { type: "text", text: "我先说明判断，" },
            { type: "text", text: "再给出结论。" },
        ),
    });
    await harness.store.save(createGoalFixture());
    const result = await harness.runner.run({ goalId: "process-message-goal", runId: "process-message-run" });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    // 无工具调用的普通正文在同一 Step 内转为终答，不进入零调用纠错预算。
    assert.equal(result.state.status, "completed");
    assert.equal(harness.requests.length, 1);
    const persisted = await harness.store.restore("process-message-goal");
    assert.ok(persisted);
    assert.deepEqual(messageOutline(persisted.state.messages), [
        { role: "user", content: "读取并总结" },
        { role: "assistant", content: "我先说明判断，再给出结论。", purpose: "answer" },
    ]);
    const answers = persisted.state.messages.filter((message) =>
        message.role === "assistant" && message.purpose === "answer");
    assert.equal(answers.length, 1);
    assert.ok(answers[0]?.source.kind === "model_text");
    const modelCallId = answers[0]?.source.kind === "model_text" ? answers[0].source.modelCallId : "";
    // 原生续接响应留下自己的响应事实；公开正文按同一调用先行提交的响应事实锚定。
    const responseFact = harness.trajectoryStore.events.find((event) =>
        event.payload.type === "model_response_received" && event.payload.modelCallId === modelCallId);
    assert.ok(responseFact);
    const completionFact = harness.trajectoryStore.events.find((event) => event.payload.type === "run_completed");
    assert.ok(completionFact);
    assert.ok(responseFact.sequence < completionFact.sequence);
    assert.deepEqual(answers[0]?.position, { afterSequence: responseFact.sequence, order: 0 });
});

test("过程消息不进入模型可见的协议 JSON，也不包含工具参数", async () => {
    const harness = createHarness({
        respond: (_request, callIndex) => callIndex === 1
            ? nativeResponse(
                { type: "text", text: "先检查配置" },
                { type: "tool_call", callId: "call-1", toolId: "read_file", argumentsJson: JSON.stringify({ path: "README.md" }) },
            )
            : nativeResponse({ type: "text", text: "完成" }),
    });
    await harness.store.save(createGoalFixture());
    const result = await harness.runner.run({ goalId: "process-message-goal", runId: "process-message-run" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");

    const persisted = await harness.store.restore("process-message-goal");
    assert.ok(persisted);
    const processMessages = persisted.state.messages.filter((message) =>
        message.role === "assistant" && message.purpose === "process");
    assert.equal(processMessages.length, 1);
    assert.equal(processMessages[0]?.content.includes("README.md"), false);
    // 过程正文归属它自己的模型调用，终答是另一条同源正文。
    assert.equal(persisted.state.messages.filter((message) =>
        message.role === "assistant" && message.purpose === "answer").length, 1);
});

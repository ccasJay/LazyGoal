/**
 * 单次模型调用的执行与观察。
 *
 * @remarks
 * 本模块只拥有一次 Adapter 调用的生命周期：应用输出上限、保存最终输入、记录
 * 调用开始/结束、调用 `generate` 或消费 `stream`、发布既有可见性事件，并返回
 * 最终响应与调用身份。它不选择模型、不持有可变 Binding、不实现请求重试、不
 * 解码业务结果，也不关闭借用资源。
 */

import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";

import type { LLMAdapter } from "../../llm-core/src/index";
import type {
    LLMContentBlock,
    LLMContentDelivery,
    LLMRequest,
    LLMResponse,
    LLMStreamEvent,
    LLMTextBlockFormat,
} from "../../llm-core/src/index";
import {
    createContentBlockStreamTracker,
    readModelMessageText,
    readModelToolCalls,
    ModelOutputTruncatedError,
    readModelOutputTruncation,
    readNormalizedUsage,
    readToolCalls,
    type ContentBlockStreamTracker,
} from "../../llm-core/src/index";
import {
    ExecutionAbortedError,
    isExecutionAbortedError,
    isModelRequestDeadlineError,
    readModelRequestDeadline,
    throwIfAborted,
    type ExecutionControl,
} from "../../execution-control/src/index";
import type { ModelInputStore, ModelInputMessage, ModelInputRecord } from "../../runtime/src/model-input";
import type {
    DiagnosticTraceSink,
    ModelCallMetricsRecorder,
} from "../../runtime/src/index";
import type {
    ModelResponseLifecycleIdentity,
    ModelResponseLifecyclePort,
    ModelResponseProgressFact,
} from "../../runtime/src/execution-lifecycle";
import type { ExecutionStreamEventDraft, ExecutionStreamPublisher } from "../../execution-stream/src/index";
import { LLMResponseProtocolError } from "../../model-response/src/index";
import { recordLlmError, recordLlmRequest, recordLlmResponse } from "./llm-diagnostic-trace";

/** 会话消息在任务归因中的来源类别。 */
export type ModelCallConversationOrigin = "task" | "history";

/**
 * 上下文估算使用的运行时输入计量器。
 *
 * @remarks
 * `method` 与模型选择记录的输入估算种类一致；`unit` 来自当前上下文预算策略。
 * 估算失败时观测通道被隔离，不影响模型调用。
 */
export interface ModelCallContextEstimator {
    /** 持久化估算方法标识，与模型选择的 inputEstimator 种类一致。 */
    readonly method: "character-v1" | "token-encoding";
    /** 计量单位，来自模型上下文预算策略。 */
    readonly unit: "character" | "token";
    /** Token 计量器使用的离线编码；字符计量时省略。 */
    readonly encoding?: "cl100k_base" | "o200k_base";
    /**
     * @param input - 单个请求消息、工具定义集合或其它待计量结构。
     * @returns 非负安全整数计量值。
     * @throws 无法计量或结果不是安全整数时抛出。
     */
    estimate(input: unknown): number;
}

/** 一次模型请求消息的互斥上下文分项计量。 */
export interface ModelContextObservationParts {
    /** 固定系统提示消息。 */
    readonly systemPrompt: number;
    /** 可用工具定义集合。 */
    readonly toolDefinitions: number;
    /** 当前用户任务消息。 */
    readonly currentTask: number;
    /** 其他历史对话与原生助手消息。 */
    readonly historyMessages: number;
    /** 工具观察结果消息。 */
    readonly toolObservations: number;
    /** 动态 Section、Working Context、阶段消息及无法归类的内容。 */
    readonly other: number;
}

/**
 * 请求交给适配器前观察到的上下文估算事实。
 *
 * @remarks
 * 只包含计量数值、方法、消息/工具数量与压缩截断状态，不包含消息正文、工具参数
 * 或凭据。分项之和等于 `total`。压缩与截断状态为 null 表示组装来源无法判定。
 *
 * @example
 * ```ts
 * const observation: ModelContextObservation = {
 *     goalId: "goal-1", runId: "run-1", callId: "call-1", stepIndex: 1, stage: "decide",
 *     occurredAt: "2026-01-01T00:00:00.000Z", method: "character-v1", unit: "character",
 *     total: 120, messageCount: 2, toolCount: 0,
 *     parts: { systemPrompt: 20, toolDefinitions: 0, currentTask: 40,
 *         historyMessages: 30, toolObservations: 0, other: 30 },
 *     compaction: false, truncation: false,
 * };
 * ```
 */
export interface ModelContextObservation {
    readonly goalId: string;
    readonly runId: string;
    readonly callId: string;
    readonly executionUnitId?: string;
    readonly stepIndex: number;
    readonly stage: ModelInputRecord["stage"];
    readonly occurredAt: string;
    readonly method: ModelCallContextEstimator["method"];
    readonly unit: ModelCallContextEstimator["unit"];
    readonly encoding?: "cl100k_base" | "o200k_base";
    readonly total: number;
    readonly messageCount: number;
    readonly toolCount: number;
    readonly parts: ModelContextObservationParts;
    readonly compaction: boolean | null;
    readonly truncation: boolean | null;
}

/**
 * 每次实际请求交给适配器前的上下文观察回调。
 *
 * @remarks
 * 同步调用；回调或计量抛出的错误由 `callModel` 隔离，不改变模型调用结果。
 */
export type ModelCallContextObserver = (observation: ModelContextObservation) => void;

/** 请求组装提供的压缩与截断事实；null 表示不可判定。 */
export interface ModelCallContextState {
    readonly compaction: boolean | null;
    readonly truncation: boolean | null;
}

/**
 * 一次调用的收窄上下文。
 *
 * @remarks
 * 只包含调用记录所需的 Goal/Run 身份、Step 序号、模型身份、真实会话消息与
 * 阶段产物；不包含 Goal、Snapshot 或可变 Binding。
 *
 * @example
 * ```ts
 * const context: ModelCallContext = {
 *     goalId: "goal-1", runId: "run-1", stepIndex: 1, modelId: "gpt-4o",
 *     conversationMessages: [], sections: [],
 * };
 * ```
 */
export interface ModelCallContext {
    /** 当前 Goal 的稳定标识。 */
    readonly goalId: string;
    /** 当前 Run 的稳定标识。 */
    readonly runId: string;
    /** 本次调用对应的 Step 序号（从 1 开始）。 */
    readonly stepIndex: number;
    /** 当前绑定选择的模型标识，仅用于指标事实。 */
    readonly modelId: string;
    /** 真实 Conversation 消息；按角色与正文归类请求来源。 */
    readonly conversationMessages: readonly { readonly role: string; readonly content: string }[];
    /** 可选的执行单元标识；省略时按 Run 级归并。 */
    readonly executionUnitId?: string;
    /** 本次请求实际发送的动态 Section 正文，用于来源归类。 */
    readonly sections: readonly string[];
    /** 本 Step 已提交的阶段输出正文（如 Think 文本），用于来源归类。 */
    readonly stageOutputs?: readonly string[];
    /**
     * 与 `conversationMessages` 一一对应的来源类别。
     *
     * @remarks
     * `task` 是当前 Goal 意图消息，`history` 是其他会话消息。省略或同一身份匹配到
     * 多个类别时，对应请求消息计入“其他”，不从文本推测身份。
     */
    readonly conversationOrigins?: readonly ModelCallConversationOrigin[];
}

/**
 * 一次调用的注入依赖。
 *
 * @example
 * ```ts
 * const dependencies: ModelCallDependencies = { adapter };
 * ```
 */
export interface ModelCallDependencies {
    /** 执行本次调用的供应商适配器；由调用方借用。 */
    readonly adapter: LLMAdapter;
    /** 可选的独立诊断通道；写入失败不会改变调用结果。 */
    readonly traceSink?: DiagnosticTraceSink;
    /** 完整模型输入查看日志；配置后写入失败阻止此次 Adapter 调用。 */
    readonly modelInputStore?: ModelInputStore;
    /** 可选的独立指标事实 Store；写入失败不会改变调用结果。 */
    readonly metricsRecorder?: ModelCallMetricsRecorder;
    /** 可选的执行流发布通道；发布失败不会改变调用结果。 */
    readonly executionStream?: ExecutionStreamPublisher;
    /**
     * 供应商未上报用量时使用的输入 Token 估算。
     *
     * @remarks
     * 只应基于本次请求的固定内容计算；实现必须返回非负安全整数。估算失败或未提供时
     * 该调用记录为 `unavailable`，不会伪造精度。
     */
    readonly estimateInputTokens?: (request: LLMRequest) => number;
    /** 可选的上下文估算观察通道；提供时在每次实际请求交给适配器前同步回调。 */
    readonly contextObserver?: ModelCallContextObserver;
    /** 可选的上下文估算计量器；缺少时跳过上下文观察。 */
    readonly contextEstimator?: ModelCallContextEstimator;
}

/**
 * 单次调用的输入。
 *
 * @remarks
 * 可选的 `modelLifecycle` 端口只接收响应开始与内容无关进度；其异常被隔离，
 * 不改变请求、流消费或取消结果。
 *
 * @example
 * ```ts
 * const input: ModelCallInput = { context, request, stage: "decide" };
 * ```
 */
export interface ModelCallInput {
    /** 本次纠错依据的反馈序号，普通调用缺省。仅用于关联宿主诊断。 */
    readonly repairAttempt?: number;
    /** 按请求计划标记的消息位置对附件与 Skill 脱敏；不影响真正的模型请求。 */
    readonly diagnosticReplacements?: readonly { readonly index: number; readonly recorded: string }[];
    /** 可选的请求组装压缩与截断事实；省略时观察记录写入 null。 */
    readonly contextState?: ModelCallContextState;
    /** 收窄后的调用上下文。 */
    readonly context: ModelCallContext;
    /** 已准备完成的最终请求。 */
    readonly request: LLMRequest;
    /** 调用所属阶段，用于输入记录、指标和公开生命周期。 */
    readonly stage: ModelInputRecord["stage"];
    /** 可选的供应商输出上限；省略时不透传。 */
    readonly maxOutputTokens?: number;
    /** 可选的调用级取消控制。 */
    readonly control?: ExecutionControl;
    /**
     * 将普通正文增量按批次持久化到当前 Goal。
     *
     * @remarks
     * 仅对流式 Decide 的 `plain` 正文调用；JSON 协议载荷、Thinking 与工具参数不进入此回调。
     * 回调失败会中止模型流，避免继续展示无法持久化的正文。
     */
    readonly persistPublicTextDelta?: (input: {
        readonly modelCallId: string;
        readonly blockIndex: number;
        readonly startOffset: number;
        readonly text: string;
    }) => Promise<void>;
    /**
     * 可选的窄生命周期端口；只报告响应开始与内容无关进度。
     *
     * @remarks
     * 端口不得接收推理正文、流式正文或工具参数；其异常被隔离，不改变模型调用结果。
     */
    readonly modelLifecycle?: ModelResponseLifecyclePort;
}

/**
 * 完成一次模型调用、输入记录与流收集。
 *
 * @param dependencies - 适配器与可选的记录/发布通道。
 * @param input - 收窄上下文、请求、阶段与控制。
 * @returns 最终响应、墙钟起始时间与调用标识。
 * @throws ExecutionAbortedError 取消时抛出；流缺少或重复 completed 时抛协议错误；
 * 输入写入失败阻止 Adapter 调用；诊断与指标失败被隔离。
 * @example
 * ```ts
 * const { response, callId } = await callModel({ adapter }, { context, request, stage: "decide" });
 * ```
 */
export async function callModel(
    dependencies: ModelCallDependencies,
    input: ModelCallInput,
): Promise<{ readonly response: LLMResponse; readonly startedAt: number; readonly callId: string }> {
    const { context, control, stage } = input;
    throwIfRequestAborted(control);
    const startedAt = Date.now();
    const callId = randomUUID();
    const lifecycleIdentity: ModelResponseLifecycleIdentity = {
        goalId: context.goalId,
        runId: context.runId,
        stepIndex: context.stepIndex,
        ...(context.executionUnitId === undefined ? {} : { executionUnitId: context.executionUnitId }),
        stage,
        modelCallId: callId,
    };
    let lifecycleStarted = false;
    const reportStarted = (): void => {
        if (lifecycleStarted) return;
        lifecycleStarted = true;
        try {
            input.modelLifecycle?.started(lifecycleIdentity);
        } catch {
            // 生命周期观察是旁路，不得改变模型调用结果。
        }
    };
    const reportProgress = (progress: ModelResponseProgressFact): void => {
        try {
            input.modelLifecycle?.progress(lifecycleIdentity, progress);
        } catch {
            // 生命周期观察是旁路，不得改变模型调用结果。
        }
    };
    const metricIdentity = {
        goalId: context.goalId,
        runId: context.runId,
        ...(context.executionUnitId === undefined ? {} : { executionUnitId: context.executionUnitId }),
        callId,
    };
    const providerRequest = {
        ...input.request,
        ...(dependencies.contextObserver === undefined ? {} : { clientRequestId: `${callId}.${input.repairAttempt ?? 0}` }),
        sessionId: context.goalId,
        promptCacheAffinity: context.goalId,
        ...(input.maxOutputTokens === undefined ? {} : { maxOutputTokens: input.maxOutputTokens }),
    };
    const diagnosticMessages = providerRequest.messages.map((message, index) => {
        const replacement = input.diagnosticReplacements?.find(item => item.index === index);
        if (replacement) return { role: "user" as const, content: replacement.recorded };
        if (message.role !== "assistant") return message;
        const toolCalls = readModelToolCalls(message);
        return {
            role: "assistant" as const,
            content: readModelMessageText(message),
            ...(toolCalls.length === 0 ? {} : { toolCalls }),
        };
    });
    // 预计算来源索引，避免每条请求消息扫描完整 Conversation/Section 列表。
    const conversationSources = new Set(context.conversationMessages.map((message) =>
        `${message.role}\u0000${message.content}`));
    const sectionSources = new Set(context.sections);
    const stageOutputSources = new Set(context.stageOutputs ?? []);
    const lastMessage = providerRequest.messages.at(-1);
    const trailingFeedback = lastMessage !== undefined
        && readModelMessageText(lastMessage).startsWith('{"source":"runtime_feedback",');
    const workingContextIndex = providerRequest.messages.length - 1 - (trailingFeedback ? 1 : 0);
    const sourceKey = (message: (typeof providerRequest.messages)[number]) =>
        `${message.role}\u0000${readModelMessageText(message)}`;
    const messageSources = providerRequest.messages.map((message, index): ModelInputMessage["source"] => {
        const content = readModelMessageText(message);
        return message.role === "tool" || message.role === "assistant" && message.continuation !== undefined ? "native_history"
            : message.role === "system" ? "system"
            : content.startsWith('{"source":"runtime_feedback",') ? "request"
            : index === workingContextIndex ? "working_context"
            : conversationSources.has(sourceKey(message)) ? "conversation"
            : sectionSources.has(content) ? "section"
            : stageOutputSources.has(content) ? "stage"
            : "request";
    });
    await dependencies.modelInputStore?.append({
        ...metricIdentity, stepIndex: context.stepIndex, stage: input.stage,
        occurredAt: new Date().toISOString(),
        messages: diagnosticMessages.map((diagnosticMessage, index) => ({
            ...diagnosticMessage,
            source: messageSources[index]!,
        })),
    });
    throwIfRequestAborted(control);
    await recordLlmRequest(
        dependencies.traceSink,
        context,
        { ...providerRequest, messages: diagnosticMessages },
        dependencies.modelInputStore === undefined ? undefined : callId,
        callId,
    );
    await appendModelMetric(dependencies.metricsRecorder, {
        recordType: "call_started",
        ...metricIdentity,
        modelId: context.modelId,
        stage,
        occurredAt: new Date().toISOString(),
    });
    observeModelContext(dependencies, input, context, callId, providerRequest, messageSources);
    let response: LLMResponse;
    let decodeDurationMs: number | undefined;
    let requestStartedAt: number | undefined;
    let requestDurationMs: number | undefined;
    const observation: ModelStreamObservation = {};
    try {
        if (dependencies.adapter.stream === undefined) {
            reportStarted();
            publishModelStarted(dependencies, context, callId, stage);
            requestStartedAt = performance.now();
            response = await dependencies.adapter.generate(providerRequest, control);
            const elapsedMs = performance.now() - requestStartedAt;
            if (Number.isFinite(elapsedMs) && elapsedMs > 0) requestDurationMs = elapsedMs;
            publishWholeResponseEvents(dependencies, context, callId, response);
            reportProgress({
                phase: "response_completed",
                size: response.blocks.length,
                hasToolCalls: readToolCalls(response).length > 0,
                ...completedOutputTokens(response),
            });
        } else {
            requestStartedAt = performance.now();
            const streamed = await consumeModelStream(
                dependencies,
                providerRequest,
                context,
                control,
                callId,
                observation,
                stage,
                input.persistPublicTextDelta,
                reportStarted,
                reportProgress,
            );
            response = streamed.response;
            decodeDurationMs = streamed.decodeDurationMs;
            const elapsedMs = performance.now() - requestStartedAt;
            if (Number.isFinite(elapsedMs) && elapsedMs > 0) requestDurationMs = elapsedMs;
        }
        throwIfRequestAborted(control);
    } catch (error) {
        if (requestDurationMs === undefined && requestStartedAt !== undefined) {
            const elapsedMs = performance.now() - requestStartedAt;
            if (Number.isFinite(elapsedMs) && elapsedMs > 0) requestDurationMs = elapsedMs;
        }
        const deadline = readModelRequestDeadline(control)
            ?? (isModelRequestDeadlineError(error) ? error : undefined);
        const cancelled = deadline === undefined
            && (isExecutionAbortedError(error) || control?.signal?.aborted === true);
        publishModelTerminated(
            dependencies,
            context,
            callId,
            cancelled,
            observation.tracker?.unfinishedIndexes() ?? [],
            observation.startedTextBlocks,
            observation.persistedTextBlocks,
        );
        const truncation = readModelOutputTruncation(error);
        await appendModelMetric(dependencies.metricsRecorder, {
            recordType: "call_finished",
            ...metricIdentity,
            occurredAt: new Date().toISOString(),
            outcome: deadline !== undefined
                ? "failed"
                : isExecutionAbortedError(error) || control?.signal?.aborted ? "cancelled" : "failed",
            usage: truncation?.usage === undefined
                ? { source: "unavailable" }
                : { source: "provider_reported", ...truncation.usage },
            ...(requestDurationMs === undefined ? {} : { requestDurationMs }),
        });
        await recordLlmError(dependencies.traceSink, context, error, Date.now() - startedAt, "adapter", callId);
        if (deadline !== undefined) throw deadline;
        if (isExecutionAbortedError(error)) throw error;
        if (control?.signal?.aborted) throw new ExecutionAbortedError();
        if (truncation !== undefined) {
            throw new ModelOutputTruncatedError(truncation.usage, callId, { cause: error, outputKind: truncation.outputKind });
        }
        throw error;
    }
    const usage = readNormalizedUsage(response.providerMetadata);
    const estimatedInputTokens = usage === undefined
        ? dependencies.estimateInputTokens?.(providerRequest)
        : undefined;
    await appendModelMetric(dependencies.metricsRecorder, {
        recordType: "call_finished",
        ...metricIdentity,
        occurredAt: new Date().toISOString(),
        outcome: "completed",
        usage: usage === undefined
            ? estimatedInputTokens === undefined || !Number.isSafeInteger(estimatedInputTokens) || estimatedInputTokens < 0
                ? { source: "unavailable" }
                : { source: "estimated", inputTokens: estimatedInputTokens }
            : { source: "provider_reported", ...usage },
        ...(requestDurationMs === undefined ? {} : { requestDurationMs }),
        ...(decodeDurationMs === undefined ? {} : { decodeDurationMs }),
    });
    await recordLlmResponse(dependencies.traceSink, context, response, Date.now() - startedAt, callId);
    return { response, startedAt, callId };
}

/** 一次流式调用的观察状态；失败或取消后仍可说明哪些块未完成。 */
interface ModelStreamObservation {
    tracker?: ContentBlockStreamTracker;
    /** 已发布公开正文增量的块索引；失败或取消时用于作废对应来源。 */
    startedTextBlocks?: Set<number>;
    /** 失败或取消时仍应保留的、已持久化正文块来源。 */
    persistedTextBlocks?: Set<number>;
}

function throwIfRequestAborted(control: ExecutionControl | undefined): void {
    const deadline = readModelRequestDeadline(control);
    if (deadline !== undefined) throw deadline;
    throwIfAborted(control);
}

async function consumeModelStream(
    dependencies: ModelCallDependencies,
    request: LLMRequest,
    context: ModelCallContext,
    control: ExecutionControl | undefined,
    callId: string,
    observation: ModelStreamObservation,
    stage: ModelCallInput["stage"],
    persistPublicTextDelta: ModelCallInput["persistPublicTextDelta"],
    reportStarted: () => void,
    reportProgress: (progress: ModelResponseProgressFact) => void,
): Promise<{ readonly response: LLMResponse; readonly decodeDurationMs?: number }> {
    if (dependencies.adapter.stream === undefined) {
        reportStarted();
        publishModelStarted(dependencies, context, callId, stage);
        const response = await dependencies.adapter.generate(request, control);
        publishWholeResponseEvents(dependencies, context, callId, response);
        reportProgress({
            phase: "response_completed",
            size: response.blocks.length,
            hasToolCalls: readToolCalls(response).length > 0,
            ...completedOutputTokens(response),
        });
        return { response };
    }

    const tracker = createContentBlockStreamTracker();
    observation.tracker = tracker;
    let firstTextDeltaAt: number | undefined;
    /** 每个公开文本／推理块已发布的未截断长度；用于给出块内起始位置。 */
    const publicBlockLengths = new Map<number, number>();
    const textFormats = new Map<number, LLMTextBlockFormat | undefined>();
    /** 已开启的公开正文块；与未完成索引相交时发布来源作废。 */
    const startedTextBlocks = new Set<number>();
    observation.startedTextBlocks = startedTextBlocks;
    const persistedTextBlocks = new Set<number>();
    observation.persistedTextBlocks = persistedTextBlocks;
    const pendingText = new Map<number, { readonly startOffset: number; text: string }>();
    let pendingTextLength = 0;
    let lastTextCheckpointAt = performance.now();
    let textPersistenceFailed = false;
    const flushPendingText = async (): Promise<void> => {
        if (persistPublicTextDelta === undefined || pendingText.size === 0) return;
        try {
            for (const [blockIndex, pending] of [...pendingText]) {
                await persistPublicTextDelta({
                    modelCallId: callId,
                    blockIndex,
                    startOffset: pending.startOffset,
                    text: pending.text,
                });
                persistedTextBlocks.add(blockIndex);
                pendingText.delete(blockIndex);
                pendingTextLength -= pending.text.length;
            }
        } catch (error) {
            textPersistenceFailed = true;
            throw error;
        }
        lastTextCheckpointAt = performance.now();
    };
    let decodeDurationMs: number | undefined;
    // 借用 Adapter 的迭代器：正常消费到底；异常、取消或提前退出时尝试释放本次拥有的迭代器并保留主失败原因。
    const iterator = dependencies.adapter.stream.call(dependencies.adapter, request, control)[Symbol.asyncIterator]();
    try {
        while (true) {
            const next = await iterator.next();
            if (next.done === true) break;
            const event = next.value;
            throwIfRequestAborted(control);
            reportStarted();
            tracker.accept(event);
            if (event.kind === "content_block_started" && event.blockType === "text") {
                textFormats.set(event.index, request.structuredOutput === undefined ? event.format : "json");
            }
            if (event.kind === "content_block_delta" && event.deltaKind === "text"
                && event.delta.length > 0 && firstTextDeltaAt === undefined) {
                firstTextDeltaAt = performance.now();
            }
            const isPublicDelta = event.kind === "content_block_delta"
                && (event.deltaKind === "text" || event.deltaKind === "reasoning");
            const blockStartOffset = isPublicDelta
                ? publicBlockLengths.get(event.index) ?? 0
                : undefined;
            const textFormat = event.kind === "content_block_delta" && event.deltaKind === "text"
                ? textFormats.get(event.index)
                : undefined;
            if (persistPublicTextDelta !== undefined
                && event.kind === "content_block_delta"
                && event.deltaKind === "text"
                && textFormat !== "json"
                && event.delta.length > 0) {
                const pending = pendingText.get(event.index);
                if (pending === undefined) {
                    pendingText.set(event.index, { startOffset: blockStartOffset ?? 0, text: event.delta });
                } else {
                    pending.text += event.delta;
                }
                pendingTextLength += event.delta.length;
            }
            publishModelStreamEvent(dependencies, context, callId, event, stage, blockStartOffset, textFormat, reportProgress);
            if (blockStartOffset !== undefined && event.kind === "content_block_delta") {
                publicBlockLengths.set(event.index, blockStartOffset + event.delta.length);
                if (event.deltaKind === "text" && textFormat !== "json") {
                    startedTextBlocks.add(event.index);
                }
            }
            if (pendingTextLength >= 1024 || performance.now() - lastTextCheckpointAt >= 1000) {
                await flushPendingText();
            }
            if (event.kind !== "completed" || firstTextDeltaAt === undefined) continue;
            const measuredDurationMs = performance.now() - firstTextDeltaAt;
            if (measuredDurationMs > 0) decodeDurationMs = measuredDurationMs;
        }
    } catch (error) {
        if (!textPersistenceFailed) await flushPendingText();
        throw error;
    } finally {
        await releaseIterator(iterator);
    }

    await flushPendingText();
    throwIfRequestAborted(control);
    const response = tracker.result();
    return {
        response,
        ...(decodeDurationMs === undefined ? {} : { decodeDurationMs }),
    };
}

/** 尽力释放迭代器；清理异常不覆盖调用方的主失败原因。 */
async function releaseIterator(iterator: AsyncIterator<LLMStreamEvent>): Promise<void> {
    if (iterator.return === undefined) return;
    try {
        await iterator.return();
    } catch {
        // 观察通道的清理失败按既有规则隔离，调用结果或主错误保持不变。
    }
}

/** 失败或取消时发布安全终止摘要：只带调用身份、结果与未完成块索引，不携带任何块内容。 */
function publishModelTerminated(
    dependencies: ModelCallDependencies,
    context: ModelCallContext,
    callId: string,
    cancelled: boolean,
    unfinishedBlockIndexes: readonly number[],
    startedTextBlocks: ReadonlySet<number> | undefined,
    persistedTextBlocks: ReadonlySet<number> | undefined,
): void {
    publishExecutionEvent(dependencies, context, {
        kind: cancelled ? "model_cancelled" : "model_failed",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: { modelCallId: callId, unfinishedBlockIndexes: [...unfinishedBlockIndexes] },
    });
    // 已开启但未完成的公开正文块确定不会提交：逐块发布来源作废，前端据此释放临时正文。
    for (const blockIndex of unfinishedBlockIndexes) {
        if (startedTextBlocks?.has(blockIndex) !== true) continue;
        if (persistedTextBlocks?.has(blockIndex) === true) continue;
        publishExecutionEvent(dependencies, context, {
            kind: "model_block_invalidated",
            visibility: "public",
            durability: "live",
            delivery: "control",
            payload: { modelCallId: callId, blockIndex, reason: cancelled ? "cancelled" : "failed" },
        });
    }
}

async function appendModelMetric(
    recorder: ModelCallMetricsRecorder | undefined,
    record: Parameters<ModelCallMetricsRecorder["record"]>[0],
): Promise<void> {
    if (recorder === undefined) return;
    try {
        await recorder.record(record);
    } catch {
        // 指标是独立观察通道；写入故障不得改变 Agent 决策语义。
    }
}

function publishModelStarted(
    dependencies: ModelCallDependencies,
    context: ModelCallContext,
    callId: string,
    stage: ModelCallInput["stage"],
): void {
    publishExecutionEvent(dependencies, context, {
        kind: "model_started",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: { modelCallId: callId, stage },
    });
}

/** 无流式能力的 Adapter 在返回后按整块方式观察；不伪造增量。 */
function publishWholeResponseEvents(
    dependencies: ModelCallDependencies,
    context: ModelCallContext,
    callId: string,
    response: LLMResponse,
): void {
    for (const block of response.blocks) {
        publishExecutionEvent(dependencies, context, blockEventDraft(callId, "started", block, "whole"));
        publishExecutionEvent(dependencies, context, blockEventDraft(callId, "completed", block, "whole"));
    }
    publishExecutionEvent(dependencies, context, {
        kind: "model_completed",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: { modelCallId: callId, hasToolCalls: readToolCalls(response).length > 0 },
    });
}

function publishModelStreamEvent(
    dependencies: ModelCallDependencies,
    context: ModelCallContext,
    callId: string,
    event: LLMStreamEvent,
    stage: ModelCallInput["stage"],
    textStartOffset: number | undefined,
    textFormat: LLMTextBlockFormat | undefined,
    reportProgress: (progress: ModelResponseProgressFact) => void,
): void {
    switch (event.kind) {
        case "started":
            publishModelStarted(dependencies, context, callId, stage);
            return;
        case "content_block_started":
            reportProgress({
                phase: "block_started",
                blockIndex: event.index,
                blockType: event.blockType,
            });
            publishExecutionEvent(dependencies, context, {
                kind: "model_block_started",
                visibility: blockVisibility(event.blockType, event.format),
                durability: "live",
                delivery: "control",
                payload: {
                    modelCallId: callId,
                    blockIndex: event.index,
                    blockType: event.blockType,
                    delivery: event.delivery,
                    ...(event.format === undefined ? {} : { format: event.format }),
                },
            });
            return;
        case "content_block_delta":
            reportProgress({
                phase: "block_delta",
                blockIndex: event.index,
                deltaKind: event.deltaKind,
                size: event.delta.length,
            });
            publishExecutionEvent(dependencies, context, {
                kind: "model_block_delta",
                visibility: blockVisibility(event.deltaKind === "tool_arguments" ? "tool_call" : event.deltaKind, textFormat),
                durability: "live",
                delivery: "delta",
                coalescingKey: `model-block:${callId}:${event.index}`,
                payload: {
                    modelCallId: callId,
                    blockIndex: event.index,
                    deltaKind: event.deltaKind,
                    delta: event.delta,
                    ...(textStartOffset === undefined ? {} : { startOffset: textStartOffset }),
                },
            });
            return;
        case "content_block_completed":
            reportProgress({
                phase: "block_completed",
                blockIndex: event.block.index,
                blockType: event.block.type,
            });
            publishExecutionEvent(dependencies, context, blockEventDraft(
                callId,
                "completed",
                event.block,
                event.delivery,
            ));
            return;
        case "completed":
            reportProgress({
                phase: "response_completed",
                size: event.response.blocks.length,
                hasToolCalls: readToolCalls(event.response).length > 0,
                ...completedOutputTokens(event.response),
            });
            publishExecutionEvent(dependencies, context, {
                kind: "model_completed",
                visibility: "public",
                durability: "live",
                delivery: "control",
                payload: { modelCallId: callId, hasToolCalls: readToolCalls(event.response).length > 0 },
            });
            return;
    }
}

/** 完成响应实报输出 Token 的事实投影；缺失时省略字段，不补零。 */
function completedOutputTokens(response: LLMResponse): { readonly outputTokens?: number } {
    const outputTokens = readNormalizedUsage(response.providerMetadata)?.outputTokens;
    return outputTokens === undefined ? {} : { outputTokens };
}

function blockEventDraft(
    callId: string,
    phase: "started" | "completed",
    block: LLMContentBlock,
    delivery: LLMContentDelivery,
): Omit<ExecutionStreamEventDraft, "goalId" | "runId"> {
    const identity = {
        modelCallId: callId,
        blockIndex: block.index,
        blockType: block.type,
        delivery,
        ...(block.type === "text" ? { format: block.format } : {}),
    };
    if (phase === "started") {
        return {
            kind: "model_block_started",
            visibility: blockVisibility(block.type, block.type === "text" ? block.format : undefined),
            durability: "live",
            delivery: "control",
            payload: identity,
        };
    }
    return {
        kind: "model_block_completed",
        visibility: blockVisibility(block.type, block.type === "text" ? block.format : undefined),
        durability: "live",
        delivery: "control",
        // 整块交付没有增量，完整事件携带该块内容；增量块的内容已经发布，不重复发送。
        payload: delivery === "whole" ? { ...identity, ...blockContent(block) } : identity,
    };
}

function blockContent(block: LLMContentBlock): { readonly [key: string]: string } {
    switch (block.type) {
        case "text":
            return { text: block.text };
        case "reasoning":
            return { text: block.text };
        case "tool_call":
            return { callId: block.callId, toolId: block.toolId, argumentsJson: block.argumentsJson };
    }
}

function blockVisibility(
    blockType: LLMContentBlock["type"],
    format?: "plain" | "json",
): "public" | "diagnostic" | "restricted" {
    if (blockType === "reasoning") return "public";
    if (blockType === "tool_call") return "diagnostic";
    return format === "json" ? "diagnostic" : "public";
}

function publishExecutionEvent(
    dependencies: ModelCallDependencies,
    context: ModelCallContext,
    event: Omit<ExecutionStreamEventDraft, "goalId" | "runId">,
): void {
    const publisher = dependencies.executionStream;
    if (publisher === undefined) return;
    try {
        publisher.publish({
            goalId: context.goalId,
            runId: context.runId,
            ...(context.executionUnitId === undefined ? {} : { executionUnitId: context.executionUnitId }),
            ...event,
        });
    } catch {
        // 流是观察通道；发布故障不得改变 Agent 决策语义。
    }
}

type ModelContextCategory = keyof ModelContextObservationParts;

/**
 * 在请求交给适配器前对最终可见请求做互斥分类计量并调用观察回调。
 * @remarks 观察是独立诊断通道：任何计量、分类或回调失败都被隔离。
 */
function observeModelContext(
    dependencies: ModelCallDependencies,
    input: ModelCallInput,
    context: ModelCallContext,
    callId: string,
    request: LLMRequest,
    sources: readonly ModelInputMessage["source"][],
): void {
    const observer = dependencies.contextObserver;
    const estimator = dependencies.contextEstimator;
    if (observer === undefined || estimator === undefined) return;
    try {
        const origins = conversationOrigins(context);
        const parts: Record<ModelContextCategory, number> = {
            systemPrompt: 0, toolDefinitions: 0, currentTask: 0,
            historyMessages: 0, toolObservations: 0, other: 0,
        };
        request.messages.forEach((message, index) => {
            const value = measuredContext(estimator, message);
            const category = classifyContextMessage(message, sources[index], origins);
            parts[category] += value;
        });
        if (request.tools !== undefined) parts.toolDefinitions = measuredContext(estimator, request.tools);
        const total = parts.systemPrompt + parts.toolDefinitions + parts.currentTask
            + parts.historyMessages + parts.toolObservations + parts.other;
        observer({
            goalId: context.goalId,
            runId: context.runId,
            callId,
            ...(context.executionUnitId === undefined ? {} : { executionUnitId: context.executionUnitId }),
            stepIndex: context.stepIndex,
            stage: input.stage,
            occurredAt: new Date().toISOString(),
            method: estimator.method,
            unit: estimator.unit,
            ...(estimator.encoding === undefined ? {} : { encoding: estimator.encoding }),
            total,
            messageCount: request.messages.length,
            toolCount: request.tools?.length ?? 0,
            parts,
            compaction: input.contextState?.compaction ?? null,
            truncation: input.contextState?.truncation ?? null,
        });
    } catch {
        // 计量、分类或回调失败不改变模型调用与恢复结果。
    }
}

function measuredContext(estimator: ModelCallContextEstimator, input: unknown): number {
    const count = estimator.estimate(input);
    if (!Number.isSafeInteger(count) || count < 0) throw new RangeError("Invalid context estimate");
    return count;
}

function classifyContextMessage(
    message: LLMRequest["messages"][number],
    source: ModelInputMessage["source"] | undefined,
    origins: ReadonlyMap<string, ModelCallConversationOrigin | "ambiguous">,
): ModelContextCategory {
    if (source === "system") return "systemPrompt";
    if (source === "conversation") {
        const origin = origins.get(`${message.role}\u0000${readModelMessageText(message)}`);
        return origin === "task" ? "currentTask" : origin === "history" ? "historyMessages" : "other";
    }
    if (source === "native_history") {
        return message.role === "tool" ? "toolObservations" : message.role === "assistant" ? "historyMessages" : "other";
    }
    return "other";
}

function conversationOrigins(
    context: ModelCallContext,
): ReadonlyMap<string, ModelCallConversationOrigin | "ambiguous"> {
    const origins = new Map<string, ModelCallConversationOrigin | "ambiguous">();
    const list = context.conversationOrigins;
    if (list === undefined) return origins;
    context.conversationMessages.forEach((message, index) => {
        const origin = list[index];
        if (origin === undefined) return;
        const key = `${message.role}\u0000${message.content}`;
        const existing = origins.get(key);
        if (existing === undefined) origins.set(key, origin);
        else if (existing !== origin) origins.set(key, "ambiguous");
    });
    return origins;
}

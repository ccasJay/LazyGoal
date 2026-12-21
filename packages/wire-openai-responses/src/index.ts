import {
    ExecutionAbortedError, ModelRequestFailure, TransientModelRequestFailure, throwIfAborted, type ExecutionControl,
} from "../../execution-control/src/index";
import {
    classifyContextWindowRejection, classifyModelOutputTruncation, classifyTransientModelFailure,
    isOpenAIResponsesItem, ModelHttpRequestError, ModelOutputTruncatedError, parseRetryAfterMs,
    reasoningUsage, readModelAssistantText, readModelToolCalls, readServerSentEvents, sameNativeIdentity,
    type LLMContentBlock, type LLMRequest, type LLMResponse, type LLMStreamEvent,
    type LLMTextBlockFormat, type ModelOutputTruncationKind, type NativeConversationIdentity,
    type OpenAIResponsesItem,
} from "../../llm-core/src/index";

/**
 * Responses HTTP 连接。凭据由调用方按请求提供，身份只含可持久化的非敏感坐标。
 *
 * @example
 * ```ts
 * for await (const event of streamOpenAIResponses(connection, request)) console.log(event.kind);
 * ```
 */
export interface OpenAIResponsesConnection {
    /** 包含模型和标准化 API 根地址的原生续接身份。 */
    readonly identity: NativeConversationIdentity;
    /** 请求发出时读取凭据，便于宿主更新短期访问令牌。 */
    readonly bearerToken: () => string | Promise<string>;
    /** 供应商所需的非认证请求头。 */
    readonly makeHeaders?: (request: LLMRequest) => Readonly<Record<string, string>>;
    /** 启用 ChatGPT 套餐请求限制和仅展示摘要的策略；套餐续接身份也禁止公开原始推理。 */
    readonly chatGPTPlan?: boolean;
    /** API Key 请求的默认输出上限。 */
    readonly maxOutputTokens?: number;
}

function record(value: unknown): Record<string, unknown> | undefined {
    return value !== null && typeof value === "object" && !Array.isArray(value)
        ? value as Record<string, unknown> : undefined;
}

const TOOL_NAMESPACE = "lazygoal";

function requestBody(connection: OpenAIResponsesConnection, request: LLMRequest) {
    const input: unknown[] = [];
    for (const message of request.messages) {
        if (message.role === "tool") {
            input.push({ type: "function_call_output", call_id: message.callId, output: message.content });
        } else if (message.role === "assistant") {
            if (message.continuation !== undefined) {
                if (!sameNativeIdentity(message.continuation.identity, connection.identity)
                    || message.continuation.responseItems === undefined) {
                    throw new Error("Responses history does not match the current connection");
                }
                input.push(...message.continuation.responseItems);
            } else {
                const content = readModelAssistantText(message);
                const calls = readModelToolCalls(message);
                if (calls.length > 0) throw new Error("Responses tool history requires native output items");
                if (content.length > 0) input.push({ role: "assistant", content });
            }
        } else {
            input.push({ role: message.role === "system" ? "developer" : "user", content: message.content });
        }
    }
    const functions = request.tools?.map(tool => ({
        type: "function", name: tool.id, description: tool.description,
        parameters: tool.parametersSchema, strict: request.toolArgumentConstraint === "strict",
    })) ?? [];
    const maxOutputTokens = request.maxOutputTokens ?? connection.maxOutputTokens;
    return {
        model: connection.identity.model,
        store: false,
        stream: true,
        input,
        include: ["reasoning.encrypted_content"],
        ...(functions.length === 0 ? {} : {
            tools: connection.chatGPTPlan === true
                ? [{ type: "namespace", name: TOOL_NAMESPACE, description: "LazyGoal tools", tools: functions }]
                : functions,
            ...(request.toolChoice === undefined ? {} : { tool_choice: request.toolChoice }),
            ...(request.parallelToolCalls === undefined ? {} : { parallel_tool_calls: request.parallelToolCalls }),
        }),
        ...(connection.chatGPTPlan === true || maxOutputTokens === undefined ? {} : { max_output_tokens: maxOutputTokens }),
        ...(connection.chatGPTPlan === true ? { reasoning: {
            ...(request.reasoningEffort === undefined ? {} : { effort: request.reasoningEffort }),
            summary: "auto",
        } } : request.reasoningEffort === undefined ? {} : { reasoning: { effort: request.reasoningEffort } }),
        ...(request.promptCacheAffinity === undefined ? {} : { prompt_cache_key: request.promptCacheAffinity }),
        ...(request.structuredOutput === undefined ? {} : { text: { format: {
            type: "json_schema", name: request.structuredOutput.name, schema: request.structuredOutput.schema, strict: true,
        } } }),
    };
}

class ResponsesProtocolError extends Error {
    readonly code = "OPENAI_RESPONSES_PROTOCOL_ERROR";
}

function count(value: unknown): number | undefined {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function readUsage(value: unknown) {
    const usage = record(value);
    const inputTokens = count(usage?.input_tokens);
    const outputTokens = count(usage?.output_tokens);
    if (inputTokens === undefined || outputTokens === undefined || (inputTokens === 0 && outputTokens === 0)) return undefined;
    const cachedInputTokens = count(record(usage?.input_tokens_details)?.cached_tokens);
    const reasoning = reasoningUsage(record(usage?.output_tokens_details)?.reasoning_tokens, outputTokens);
    return { inputTokens, outputTokens, ...reasoning, ...(cachedInputTokens === undefined || cachedInputTokens > inputTokens
        ? {} : { cachedInputTokens }) };
}

type ReasoningItem = Extract<OpenAIResponsesItem, { type: "reasoning" }>;
type ReasoningSource = "summary" | "content";
type LiveReasoningBlock = { index: number; source: ReasoningSource; parts: string[] };
type ReasoningState = { id: string; live?: LiveReasoningBlock; done?: string };

function visibleReasoning(item: ReasoningItem, allowText: boolean, streamed?: LiveReasoningBlock): string {
    // 首个非空增量锁定该项的展示来源。无增量时优先摘要，不能从加密字段推断内容。
    const source = streamed?.source ?? (allowText && !item.summary.some(part => part.text.length > 0) ? "content" : "summary");
    const parts = item[source] ?? [];
    if (streamed !== undefined && (streamed.parts.some((text, index) => text !== parts[index]?.text)
        || parts.slice(streamed.parts.length).some(part => part.text.length > 0))) {
        throw new ResponsesProtocolError("Responses reasoning disagrees with its completed output");
    }
    return parts.map(part => part.text).join("");
}

function readOutput(
    response: unknown, format: LLMTextBlockFormat, allowText: boolean,
    reasoning: ReadonlyMap<number, ReasoningState>,
) {
    const data = record(response);
    if (data?.status !== "completed" || !Array.isArray(data.output)) {
        throw new ResponsesProtocolError("Responses completion did not contain a completed output");
    }
    const items: OpenAIResponsesItem[] = [];
    const blocks: { key: string; block: LLMContentBlock }[] = [];
    const reasoningIds = new Set<string>();
    const callIds = new Set<string>();
    for (const [index, item] of data.output.entries()) {
        if (!isOpenAIResponsesItem(item)) throw new ResponsesProtocolError("Responses output contained an unsupported item or refusal");
        const status = record(item)?.status;
        if (status !== undefined && status !== null && status !== "completed") {
            throw new ResponsesProtocolError("Responses output contained an unfinished item");
        }
        items.push(item);
        if (item.type === "message") {
            for (const [partIndex, part] of item.content.entries()) {
                blocks.push({ key: `${index}:${partIndex}`, block: {
                    index: blocks.length, type: "text", format, text: part.text,
                } });
            }
        } else if (item.type === "function_call") {
            if (callIds.has(item.call_id)) throw new ResponsesProtocolError("Responses output contained a duplicate function call ID");
            callIds.add(item.call_id);
            blocks.push({ key: String(index), block: {
                index: blocks.length, type: "tool_call", callId: item.call_id, toolId: item.name, argumentsJson: item.arguments,
            } });
        } else if (item.type === "reasoning") {
            if (reasoningIds.has(item.id)) throw new ResponsesProtocolError("Duplicate Responses reasoning item identity");
            reasoningIds.add(item.id);
            const state = reasoning.get(index);
            const text = visibleReasoning(item, allowText, state?.live);
            if (state?.done !== undefined && state.done !== text) {
                throw new ResponsesProtocolError("Responses reasoning changed after output_item.done");
            }
            if (text.length > 0) blocks.push({ key: String(index), block: {
                index: blocks.length, type: "reasoning", text,
            } });
        }
    }
    for (const [index, state] of reasoning) {
        const item = items[index];
        if (item?.type !== "reasoning" || item.id !== state.id) {
            throw new ResponsesProtocolError("Responses reasoning item identity changed");
        }
    }
    const usage = readUsage(data.usage);
    return { items, blocks, metadata: {
        ...(typeof data.id === "string" ? { requestId: data.id } : {}),
        ...(usage === undefined ? {} : { usage }),
    } };
}

type LiveBlock = { index: number; delta: string };
type Fragment = Extract<LLMStreamEvent, { kind: "content_block_started" | "content_block_delta" }>;

/**
 * 公开块必须从 0 连续编号。前面的输出项可能只有加密数据，也可能直到终态才给出推理正文；
 * 遇到这种缺口时只暂存后续块的真实片段，不能先占用一个之后会改变的正文来源键。
 */
class BlockOrder {
    private readonly reserved = new Map<string, { index: number; whole: boolean }>();
    private readonly pending: Fragment[] = [];
    private lastOutput = -1;
    private published = 0;

    // .done 已确定本项是否可见，不必为其阻塞后续正文；仍须由 response.completed 逐项确认。
    *finishReasoning(outputIndex: number, text: string): Generator<LLMStreamEvent> {
        if (outputIndex !== this.lastOutput + 1 || this.published !== this.reserved.size) return;
        if (text.length === 0) {
            this.lastOutput = outputIndex;
            return;
        }
        const index = this.reserve(String(outputIndex), outputIndex, true);
        yield* wholeBlock({ index, type: "reasoning", text });
    }

    reserve(key: string, outputIndex: number, whole = false): number {
        if (this.reserved.has(key) || outputIndex < this.lastOutput) {
            throw new ResponsesProtocolError("Responses stream item order is invalid");
        }
        const index = this.reserved.size;
        if (index === this.published && outputIndex <= this.lastOutput + 1) this.published++;
        this.lastOutput = outputIndex;
        this.reserved.set(key, { index, whole });
        return index;
    }

    *publish(event: Fragment): Generator<Fragment> {
        if (event.index < this.published && this.pending.length === 0) yield event;
        else this.pending.push(event);
    }

    *complete(blocks: ReturnType<typeof readOutput>["blocks"]): Generator<LLMStreamEvent> {
        const finalIndexes: number[] = [];
        for (const { key, block } of blocks) {
            const order = this.reserved.get(key)?.index;
            if (order === undefined && (block.type === "reasoning" || finalIndexes.length === this.reserved.size)) continue;
            if (order !== finalIndexes.length || (order < this.published && block.index !== order)) {
                throw new ResponsesProtocolError("Responses stream item order disagrees with its completed output");
            }
            finalIndexes.push(block.index);
        }
        if (finalIndexes.length !== this.reserved.size) {
            throw new ResponsesProtocolError("Responses completed output omitted a streamed item");
        }

        // 暂存区保留事件先后；两次工具调用的参数即使交错到达，也不能按调用重新分组。
        let started = this.published;
        for (const event of this.pending) {
            const index = finalIndexes[event.index]!;
            if (event.kind === "content_block_started") {
                while (started < index) yield* wholeBlock(blocks[started++]!.block);
                started++;
            }
            yield { ...event, index };
        }
        for (const { key, block } of blocks) {
            const reserved = this.reserved.get(key);
            if (reserved?.whole) continue;
            if (reserved) yield { kind: "content_block_completed", block, delivery: "incremental" };
            else if (block.index >= started) yield* wholeBlock(block);
        }
    }
}

function* wholeBlock(block: LLMContentBlock): Generator<LLMStreamEvent> {
    yield {
        kind: "content_block_started", index: block.index, blockType: block.type, delivery: "whole",
        ...(block.type === "text" ? { format: block.format } : {}),
    };
    yield { kind: "content_block_completed", block, delivery: "whole" };
}

/** 已开始的函数调用：按 `output_index` 独立累积，供参数片段按同一索引回放。 */
type LiveCall = { index: number; callId: string; toolId: string; argumentsJson: string };

function parseEvent(data: string): Record<string, unknown> {
    let event: unknown;
    try { event = JSON.parse(data); } catch { /* 外部 SSE 诊断不回显供应商载荷。 */ }
    const parsed = record(event);
    if (typeof parsed?.type !== "string") throw new ResponsesProtocolError("Responses stream contained an invalid event");
    return parsed;
}

function chatGPTUsageFailure(code: unknown, retryAfterMs?: number): Error | undefined {
    if (code === "subscription_sharing_usage_limit_exceeded") {
        return new ModelRequestFailure("ChatGPT plan usage limit reached for LazyGoal. Check ChatGPT Settings → Usage, then retry or choose another model.");
    }
    if (code === "subscription_sharing_usage_unavailable") {
        return new TransientModelRequestFailure("service_unavailable", {
            status: 503,
            detail: "ChatGPT plan usage is temporarily unavailable. Try again later.",
            ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
        });
    }
    return undefined;
}

interface ResponsesTruncationEvidence {
    readonly toolCallsStarted?: boolean;
    readonly visibleText?: boolean;
    readonly reasoning?: boolean;
}

function streamFailure(
    event: Record<string, unknown>,
    connection: OpenAIResponsesConnection,
    observed: ResponsesTruncationEvidence,
): Error {
    const response = record(event.response);
    const code = event.type === "error" ? event.code : record(response?.error)?.code;
    if (connection.chatGPTPlan === true) {
        const failure = chatGPTUsageFailure(code);
        if (failure !== undefined) return failure;
    }
    if (event.type === "response.incomplete") {
        const reason = record(response?.incomplete_details)?.reason;
        if (reason === "max_output_tokens") {
            return new ModelOutputTruncatedError(readUsage(response?.usage), undefined, {
                outputKind: classifyResponsesTruncation(observed, response?.output),
            });
        }
        if (reason === "content_filter") return new ModelRequestFailure("OpenAI stopped before completing the response because of its content filter.");
        return new ModelRequestFailure("OpenAI returned an incomplete response.");
    }
    return new ResponsesProtocolError("Responses stream ended in failure");
}

function classifyResponsesTruncation(
    observed: ResponsesTruncationEvidence,
    output: unknown,
): ModelOutputTruncationKind | undefined {
    const items = Array.isArray(output) ? output : [];
    return classifyModelOutputTruncation({
        toolCallsStarted: observed.toolCallsStarted === true
            || items.some(item => record(item)?.type === "function_call"),
        visibleText: observed.visibleText === true || items.some(item => {
            if (record(item)?.type !== "message") return false;
            const content = record(item)?.content;
            return Array.isArray(content) && content.some(part => {
                const text = record(part)?.text;
                return typeof text === "string" && text.length > 0;
            });
        }),
        reasoning: observed.reasoning === true || items.some(item => record(item)?.type === "reasoning"),
    });
}

async function httpFailure(response: Response, connection: OpenAIResponsesConnection): Promise<Error> {
    const body: unknown = await response.json().catch(() => undefined);
    const code = record(record(body)?.error)?.code;
    const retryAfterMs = parseRetryAfterMs(response.headers.get("retry-after"));
    const usageFailure = connection.chatGPTPlan === true ? chatGPTUsageFailure(code, retryAfterMs) : undefined;
    return usageFailure ?? new ModelHttpRequestError(`Responses request failed with HTTP ${response.status}`, {
        status: response.status,
        ...(typeof code === "string" ? { code } : {}),
        ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
    });
}

/**
 * 通过 Responses SSE 发起单次调用，将已完成的输出映射为通用内容块和原生回放数据。
 *
 * @remarks 文本增量与函数参数片段供展示。可执行响应——调用身份、最终参数与回放项——只从终态读取，
 *   已发出的片段与终态不一致时抛错。套餐仅发布摘要，其余连接还允许公开 reasoning_text。
 *   若前序推理是否公开尚未确定，后续块等终态确认顺序后再交付。
 * @param connection - Responses 端点、当前凭据获取方式与身份。
 * @param request - 通用模型请求。
 * @param control - 当前调用的中止信号。
 * @example
 * ```ts
 * for await (const event of streamOpenAIResponses(connection, { messages: [] })) console.log(event.kind);
 * ```
 */
export async function* streamOpenAIResponses(
    connection: OpenAIResponsesConnection,
    request: LLMRequest,
    control?: ExecutionControl,
): AsyncGenerator<LLMStreamEvent> {
    throwIfAborted(control);
    yield { kind: "started" };
    try {
        const body = requestBody(connection, request);
        const token = await connection.bearerToken();
        throwIfAborted(control);
        const response = await fetch(`${connection.identity.endpoint}/responses`, {
            method: "POST", redirect: "error",
            headers: {
                ...connection.makeHeaders?.(request),
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
                Accept: "text/event-stream",
            },
            body: JSON.stringify(body),
            ...(control?.signal === undefined ? {} : { signal: control.signal }),
        });
        if (!response.ok) throw await httpFailure(response, connection);
        if (response.body === null) throw new ResponsesProtocolError("Responses stream has no body");

        const format = request.structuredOutput === undefined ? "plain" : "json";
        const observed: { toolCallsStarted: boolean; visibleText: boolean; reasoning: boolean } = {
            toolCallsStarted: false, visibleText: false, reasoning: false,
        };
        const live = new Map<string, LiveBlock>();
        const calls = new Map<string, LiveCall>();
        const reasoning = new Map<number, ReasoningState>();
        const allowText = connection.chatGPTPlan !== true && connection.identity.credentialScope !== "chatgpt-plan";
        const order = new BlockOrder();
        let terminal: ReturnType<typeof readOutput> | undefined;
        for await (const sse of readServerSentEvents(response.body.values())) {
            throwIfAborted(control);
            const event = parseEvent(sse.data);
            if (terminal !== undefined) throw new ResponsesProtocolError("Responses stream emitted events after completion");
            if (event.type === "response.completed") {
                terminal = readOutput(event.response, format, allowText, reasoning);
            } else if (event.type === "error" || event.type === "response.failed" || event.type === "response.incomplete") {
                throw streamFailure(event, connection, observed);
            } else if (event.type === "response.output_item.added" && record(event.item)?.type === "function_call") {
                const item = record(event.item);
                const index = count(event.output_index);
                if (index === undefined || reasoning.has(index)) throw new ResponsesProtocolError("Invalid Responses function item index");
                observed.toolCallsStarted = true;
                // 调用身份与工具名先登记：后续参数片段只按 `output_index` 归属，交错到达也不会串段。
                const call: LiveCall = {
                    index: order.reserve(String(index), index),
                    callId: typeof item?.call_id === "string" ? item.call_id : "",
                    toolId: typeof item?.name === "string" ? item.name : "",
                    argumentsJson: "",
                };
                calls.set(String(index), call);
                yield* order.publish({
                    kind: "content_block_started", index: call.index, blockType: "tool_call", delivery: "incremental",
                });
            } else if (event.type === "response.output_item.added" && record(event.item)?.type === "reasoning") {
                const item = record(event.item);
                const index = count(event.output_index);
                if (index === undefined || typeof item?.id !== "string" || item.id.length === 0
                    || reasoning.has(index) || calls.has(String(index))) {
                    throw new ResponsesProtocolError("Invalid Responses reasoning item identity");
                }
                observed.reasoning = true;
                reasoning.set(index, { id: item.id });
            } else if (event.type === "response.output_item.done" && record(event.item)?.type === "reasoning") {
                const index = count(event.output_index);
                const item = event.item;
                if (index === undefined || !isOpenAIResponsesItem(item) || item.type !== "reasoning") {
                    throw new ResponsesProtocolError("Invalid completed Responses reasoning item");
                }
                const state = reasoning.get(index) ?? { id: item.id };
                if (state.id !== item.id || state.done !== undefined || calls.has(String(index))) {
                    throw new ResponsesProtocolError("Invalid completed Responses reasoning identity");
                }
                state.done = visibleReasoning(item, allowText, state.live);
                reasoning.set(index, state);
                if (!state.live) yield* order.finishReasoning(index, state.done);
            } else if (event.type === "response.reasoning_summary_text.delta"
                || (allowText && event.type === "response.reasoning_text.delta")) {
                const source = event.type === "response.reasoning_text.delta" ? "content" : "summary";
                const part = count(source === "content" ? event.content_index : event.summary_index);
                const index = count(event.output_index);
                const state = index === undefined ? undefined : reasoning.get(index);
                const delta = event.delta;
                if (index === undefined || part === undefined || typeof delta !== "string"
                    || state === undefined || state.id !== event.item_id || state.done !== undefined) {
                    throw new ResponsesProtocolError("Invalid Responses reasoning delta");
                }
                let block = state.live;
                if (delta.length === 0 || (block !== undefined && block.source !== source)) continue;
                observed.reasoning = true;
                const nextPart = block?.parts.length ?? 0;
                if (part !== nextPart && part !== nextPart - 1) {
                    throw new ResponsesProtocolError("Invalid Responses reasoning part order");
                }
                if (block === undefined) {
                    block = { index: order.reserve(String(index), index), source, parts: [] };
                    state.live = block;
                    yield* order.publish({
                        kind: "content_block_started", index: block.index, blockType: "reasoning", delivery: "incremental",
                    });
                }
                block.parts[part] = (block.parts[part] ?? "") + delta;
                yield* order.publish({ kind: "content_block_delta", index: block.index, deltaKind: "reasoning", delta });
            } else if (event.type === "response.function_call_arguments.delta") {
                const index = count(event.output_index);
                const call = index === undefined ? undefined : calls.get(String(index));
                if (call === undefined || typeof event.delta !== "string") {
                    throw new ResponsesProtocolError("Invalid Responses function arguments delta");
                }
                if (event.delta.length > 0) {
                    call.argumentsJson += event.delta;
                    yield* order.publish({
                        kind: "content_block_delta", index: call.index, deltaKind: "tool_arguments", delta: event.delta,
                        ...(call.toolId === "" ? {} : { toolId: call.toolId }),
                    });
                }
            } else if (event.type === "response.output_text.delta"
                || (event.type === "response.content_part.added" && record(event.part)?.type === "output_text")) {
                const outputIndex = count(event.output_index), contentIndex = count(event.content_index);
                const text = event.type === "response.output_text.delta" ? event.delta : record(event.part)?.text;
                if (outputIndex === undefined || contentIndex === undefined || typeof text !== "string"
                    || reasoning.has(outputIndex) || calls.has(String(outputIndex))) {
                    throw new ResponsesProtocolError("Invalid Responses text delta");
                }
                const key = `${outputIndex}:${contentIndex}`;
                let block = live.get(key);
                if (block === undefined) {
                    block = { index: order.reserve(key, outputIndex), delta: "" };
                    live.set(key, block);
                    yield* order.publish({
                        kind: "content_block_started", index: block.index, blockType: "text", format, delivery: "incremental",
                    });
                }
                if (text.length > 0) {
                    observed.visibleText = true;
                    block.delta += text;
                    yield* order.publish({ kind: "content_block_delta", index: block.index, deltaKind: "text", delta: text });
                }
            }
        }
        throwIfAborted(control);
        if (terminal === undefined) throw new ResponsesProtocolError("Responses stream ended without completion");
        for (const { key, block } of terminal.blocks) {
            const streamedText = live.get(key);
            const streamedCall = calls.get(key);
            if (streamedText !== undefined && (block.type !== "text" || streamedText.delta !== block.text)) {
                throw new ResponsesProtocolError("Responses stream text disagrees with its completed output");
            }
            // 已发出的调用身份必须与终态一致；参数只在确有片段时比对，缺失片段仍以终态为准。
            if (streamedCall !== undefined && (block.type !== "tool_call"
                || (streamedCall.callId !== "" && streamedCall.callId !== block.callId)
                || (streamedCall.toolId !== "" && streamedCall.toolId !== block.toolId)
                || (streamedCall.argumentsJson !== "" && streamedCall.argumentsJson !== block.argumentsJson))) {
                throw new ResponsesProtocolError("Responses stream function call disagrees with its completed output");
            }
        }
        yield* order.complete(terminal.blocks);
        yield { kind: "completed", response: {
            blocks: terminal.blocks.map(({ block }) => block),
            continuation: { identity: connection.identity, responseItems: terminal.items },
            providerMetadata: terminal.metadata,
        } };
    } catch (error) {
        if (control?.signal?.aborted) throw new ExecutionAbortedError();
        if (error instanceof ModelRequestFailure || error instanceof TransientModelRequestFailure) throw error;
        throw classifyContextWindowRejection(error) ?? classifyTransientModelFailure(error) ?? error;
    }
}

/**
 * 使用同一 SSE 路径收齐一条响应，适用于只消费终态的调用方。
 *
 * @example
 * ```ts
 * const response = await generateOpenAIResponses(connection, request);
 * ```
 */
export async function generateOpenAIResponses(
    connection: OpenAIResponsesConnection,
    request: LLMRequest,
    control?: ExecutionControl,
): Promise<LLMResponse> {
    for await (const event of streamOpenAIResponses(connection, request, control)) {
        if (event.kind === "completed") return event.response;
    }
    throw new ResponsesProtocolError("Responses stream ended without completion");
}

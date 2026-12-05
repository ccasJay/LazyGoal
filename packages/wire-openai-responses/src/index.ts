import {
    ExecutionAbortedError, ModelRequestFailure, TransientModelRequestFailure, throwIfAborted, type ExecutionControl,
} from "../../execution-control/src/index";
import {
    classifyContextWindowRejection, classifyTransientModelFailure, isOpenAIResponsesItem,
    ModelHttpRequestError, parseRetryAfterMs, readModelAssistantText, readModelToolCalls,
    readServerSentEvents, sameNativeIdentity,
    type LLMContentBlock, type LLMRequest, type LLMResponse, type LLMStreamEvent,
    type LLMTextBlockFormat, type NativeConversationIdentity, type OpenAIResponsesItem,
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
    /** 启用 ChatGPT 套餐 HTTP 预览的请求限制。 */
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
        ...(request.reasoningEffort === undefined ? {} : { reasoning: { effort: request.reasoningEffort } }),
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
    return { inputTokens, outputTokens, ...(cachedInputTokens === undefined || cachedInputTokens > inputTokens
        ? {} : { cachedInputTokens }) };
}

function readOutput(response: unknown, format: LLMTextBlockFormat) {
    const data = record(response);
    if (data?.status !== "completed" || !Array.isArray(data.output)) {
        throw new ResponsesProtocolError("Responses completion did not contain a completed output");
    }
    const items: OpenAIResponsesItem[] = [];
    const blocks: { key: string; block: LLMContentBlock }[] = [];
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
        }
    }
    const usage = readUsage(data.usage);
    return { items, blocks, metadata: {
        ...(typeof data.id === "string" ? { requestId: data.id } : {}),
        ...(usage === undefined ? {} : { usage }),
    } };
}

type LiveBlock = { index: number; delta: string };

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

function streamFailure(event: Record<string, unknown>, connection: OpenAIResponsesConnection): Error {
    const response = record(event.response);
    const code = event.type === "error" ? event.code : record(response?.error)?.code;
    if (connection.chatGPTPlan === true) {
        const failure = chatGPTUsageFailure(code);
        if (failure !== undefined) return failure;
    }
    if (event.type === "response.incomplete") {
        const reason = record(response?.incomplete_details)?.reason;
        if (reason === "max_output_tokens") return new ModelRequestFailure("OpenAI stopped before completing the response because it reached the output limit.");
        if (reason === "content_filter") return new ModelRequestFailure("OpenAI stopped before completing the response because of its content filter.");
        return new ModelRequestFailure("OpenAI returned an incomplete response.");
    }
    return new ResponsesProtocolError("Responses stream ended in failure");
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
 * @remarks 文本增量供展示。工具参数与可执行响应只从终态读取，失败或缺失终态抛错。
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
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "text/event-stream" },
            body: JSON.stringify(body),
            ...(control?.signal === undefined ? {} : { signal: control.signal }),
        });
        if (!response.ok) throw await httpFailure(response, connection);
        if (response.body === null) throw new ResponsesProtocolError("Responses stream has no body");

        const format = request.structuredOutput === undefined ? "plain" : "json";
        const live = new Map<string, LiveBlock>();
        const reserved = new Map<string, number>();
        let terminal: ReturnType<typeof readOutput> | undefined;
        for await (const sse of readServerSentEvents(response.body.values())) {
            throwIfAborted(control);
            const event = parseEvent(sse.data);
            if (terminal !== undefined) throw new ResponsesProtocolError("Responses stream emitted events after completion");
            if (event.type === "response.completed") {
                terminal = readOutput(event.response, format);
            } else if (event.type === "error" || event.type === "response.failed" || event.type === "response.incomplete") {
                throw streamFailure(event, connection);
            } else if (event.type === "response.output_item.added" && record(event.item)?.type === "function_call") {
                const index = count(event.output_index);
                if (index === undefined || reserved.has(String(index))) throw new ResponsesProtocolError("Invalid Responses function item index");
                reserved.set(String(index), reserved.size);
                yield { kind: "content_block_started", index: reserved.size - 1, blockType: "tool_call", delivery: "whole" };
            } else if (event.type === "response.output_text.delta"
                || (event.type === "response.content_part.added" && record(event.part)?.type === "output_text")) {
                const outputIndex = count(event.output_index), contentIndex = count(event.content_index);
                const text = event.type === "response.output_text.delta" ? event.delta : record(event.part)?.text;
                if (outputIndex === undefined || contentIndex === undefined || typeof text !== "string") {
                    throw new ResponsesProtocolError("Invalid Responses text delta");
                }
                const key = `${outputIndex}:${contentIndex}`;
                let block = live.get(key);
                if (block === undefined) {
                    block = { index: reserved.size, delta: "" };
                    live.set(key, block);
                    reserved.set(key, block.index);
                    yield { kind: "content_block_started", index: block.index, blockType: "text", format, delivery: "incremental" };
                }
                if (text.length > 0) {
                    block.delta += text;
                    yield { kind: "content_block_delta", index: block.index, deltaKind: "text", delta: text };
                }
            }
        }
        throwIfAborted(control);
        if (terminal === undefined) throw new ResponsesProtocolError("Responses stream ended without completion");
        if ([...reserved].some(([key, index]) => terminal.blocks[index]?.key !== key)) {
            throw new ResponsesProtocolError("Responses stream item order disagrees with its completed output");
        }
        for (const { key, block } of terminal.blocks) {
            const streamed = live.get(key);
            if (streamed !== undefined && (block.type !== "text" || streamed.delta !== block.text)) {
                throw new ResponsesProtocolError("Responses stream text disagrees with its completed output");
            }
            if (!reserved.has(key)) yield {
                kind: "content_block_started", index: block.index, blockType: block.type, delivery: "whole",
                ...(block.type === "text" ? { format: block.format } : {}),
            };
            yield { kind: "content_block_completed", block, delivery: streamed === undefined ? "whole" : "incremental" };
        }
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

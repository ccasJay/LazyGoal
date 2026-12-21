import {
    ContextWindowRejectedError, ModelRequestFailure, TransientModelRequestFailure, isExecutionAbortedError,
} from "../../execution-control/src/index";
import {
    LLMRequestModeMismatchError,
    LLMStreamProtocolError,
    readModelOutputTruncation,
} from "../../llm-core/src/index";
import { ChatCompletionsIncompleteError, ChatCompletionsRefusalError } from "../../wire-chat-completions/src/index";

/**
 * 将已知模型请求和线格式错误映射为不含数据的诊断码。
 *
 * @remarks
 * 界面或摘要可以记录返回码；不会返回异常消息、供应商正文或未知异常自带的标识，
 * 不改变错误类型或 Runtime 的重试判定。
 *
 * @param error - 适配器或协议处理抛出的值。
 * @returns 稳定分类码；不识别的错误返回 `ADAPTER_ERROR`。
 *
 * @example
 * ```ts
 * const code = classifyModelAdapterFailure(new ModelRequestFailure("Provider rejected the request"));
 * // REQUEST_REJECTED
 * ```
 */
export function classifyModelAdapterFailure(error: unknown): string {
    if (error instanceof ChatCompletionsIncompleteError) return "CHAT_STREAM_" + error.reason.toUpperCase();
    if (error instanceof ChatCompletionsRefusalError) return "CHAT_STREAM_REFUSAL";
    if (error instanceof LLMStreamProtocolError) return "MODEL_STREAM_PROTOCOL_ERROR";
    if (error instanceof ContextWindowRejectedError) return "REQUEST_CONTEXT_WINDOW";
    if (error instanceof TransientModelRequestFailure) return "REQUEST_" + error.reason.toUpperCase();
    if (error instanceof ModelRequestFailure) return "REQUEST_REJECTED";
    if (error instanceof LLMRequestModeMismatchError) return "REQUEST_MODE_MISMATCH";
    if (isExecutionAbortedError(error)) return "REQUEST_CANCELLED";
    if (readModelOutputTruncation(error) !== undefined) return "MODEL_OUTPUT_TRUNCATED";
    return "ADAPTER_ERROR";
}

import { classifyTransientModelFailure, type LLMAdapter, type LLMRequest, type LLMResponse } from "../../packages/llm-core/src/index.js";
import { ExecutionAbortedError, TransientModelRequestFailure, throwIfAborted, type ExecutionControl } from "../../packages/execution-control/src/index.js";

/** 识别本地取消与传输层的中止错误，不把它们纳入重试。 */
export function isAbortLike(error: unknown): boolean {
    return error instanceof ExecutionAbortedError
        || (error instanceof Error && (error.name === "AbortError" || error.name === "ExecutionAbortedError"));
}

/**
 * 瞬态模型请求重试配置选项。
 *
 * @remarks
 * 定义瞬态模型故障发生时的最大尝试次数、退避基数与上限，以及重试监控钩子。
 *
 * @example
 * ```ts
 * const options: TransientRetryOptions = {
 *     maxAttempts: 5,
 *     baseDelayMs: 1500,
 *     logPrefix: "[MyWorker LLM]",
 * };
 * ```
 */
export interface TransientRetryOptions {
    /** 最大尝试次数，包含首次调用。默认为 6。 */
    readonly maxAttempts?: number;
    /** 初始退避延迟毫秒数。默认为 1000。 */
    readonly baseDelayMs?: number;
    /** 最大退避延迟毫秒数。默认为 30_000。 */
    readonly maxDelayMs?: number;
    /** 重试日志前缀。默认为 "[LLM Retry]"。 */
    readonly logPrefix?: string;
    /** 发生重试时的通知钩子。 */
    readonly onRetry?: (attempt: number, delayMs: number, error: unknown) => void;
}

/**
 * 带有指数退避与抖动的瞬态模型请求执行器。
 *
 * @remarks
 * 针对上游模型供应商返回的 HTTP 429（限流）、5xx（服务端暂时故障）以及底层传输抖动，
 * 执行指数退避重试，避免瞬时并发导致整个基准测试任务被误判为致命失败。
 *
 * @param adapter - 底层 LLM 适配器。
 * @param request - LLM 请求参数。
 * @param control - 可选的执行中止控制信号。
 * @param options - 重试配置选项。
 * @returns 成功完成的模型响应。
 * @throws `ExecutionAbortedError` 中止；非暂时性错误或重试次数用尽时抛出最后发生的错误。
 *
 * @example
 * ```ts
 * const response = await executeLlmWithTransientRetry(adapter, request, control);
 * ```
 */
export async function executeLlmWithTransientRetry(
    adapter: LLMAdapter,
    request: LLMRequest,
    control?: ExecutionControl,
    options?: TransientRetryOptions,
): Promise<LLMResponse> {
    const maxAttempts = options?.maxAttempts ?? 8;
    const baseDelayMs = options?.baseDelayMs ?? 1000;
    const maxDelayMs = options?.maxDelayMs ?? 30_000;
    const logPrefix = options?.logPrefix ?? "[LLM Retry]";

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        throwIfAborted(control);
        try {
            return await adapter.generate(request, control);
        } catch (error) {
            throwIfAborted(control);
            if (isAbortLike(error)) throw error;

            const transient = error instanceof TransientModelRequestFailure
                ? error
                : classifyTransientModelFailure(error);

            if (transient === undefined || attempt >= maxAttempts) {
                throw error;
            }

            const exponential = baseDelayMs * 2 ** (attempt - 1);
            const retryAfter = transient.retryAfterMs;
            const jitter = Math.floor(Math.random() * 200);
            const delayMs = Math.min(maxDelayMs, Math.max(exponential, retryAfter ?? 0)) + jitter;

            options?.onRetry?.(attempt, delayMs, error);
            console.warn(
                `${logPrefix} Transient failure (${transient.reason}${transient.status !== undefined ? ` HTTP ${transient.status}` : ""}), ` +
                `retrying attempt ${attempt + 1}/${maxAttempts} after ${delayMs}ms...`,
            );

            await new Promise<void>((resolve, reject) => {
                if (control?.signal?.aborted) return reject(new ExecutionAbortedError());
                const timer = setTimeout(() => {
                    control?.signal?.removeEventListener("abort", onAbort);
                    resolve();
                }, delayMs);
                const onAbort = () => {
                    clearTimeout(timer);
                    reject(new ExecutionAbortedError());
                };
                control?.signal?.addEventListener("abort", onAbort, { once: true });
            });
        }
    }
    throw new ExecutionAbortedError();
}

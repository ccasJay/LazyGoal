import type { ExecutionControl } from "./execution-control";

/** 请求级期限错误的稳定代码。 */
export const MODEL_REQUEST_DEADLINE_ERROR_CODE = "MODEL_REQUEST_DEADLINE" as const;

/**
 * 单次模型请求超过请求级截止时间时中止的类型化故障。
 *
 * @remarks
 * 只表示请求自身的时间窗口耗尽，不等同于外部用户取消或 Run 总时间预算耗尽。
 * 调用方应按模型请求失败处理或通过既有预算路径停止，不得当成成功结果。
 *
 * @example
 * ```ts
 * const error = new ModelRequestDeadlineError(30_000);
 * // error.code === "MODEL_REQUEST_DEADLINE"
 * ```
 */
export class ModelRequestDeadlineError extends Error {
    readonly code = MODEL_REQUEST_DEADLINE_ERROR_CODE;
    readonly kind = "model_request_deadline" as const;

    /** @param timeoutMs - 本次请求被允许的最大毫秒数。 */
    constructor(readonly timeoutMs: number) {
        super(`Model request exceeded its ${timeoutMs}ms per-request deadline`);
        this.name = "ModelRequestDeadlineError";
    }
}

/**
 * 判断异常是否为请求级期限错误。
 *
 * @param error - 待判断的值。
 * @returns 属于本协议请求期限错误时为 `true`。
 *
 * @example
 * ```ts
 * if (isModelRequestDeadlineError(error)) {
 *     // 仅当次请求超时，不视为用户取消
 * }
 * ```
 */
export function isModelRequestDeadlineError(error: unknown): error is ModelRequestDeadlineError {
    return error instanceof ModelRequestDeadlineError
        || (error instanceof Error
            && error.name === "ModelRequestDeadlineError"
            && "code" in error
            && error.code === MODEL_REQUEST_DEADLINE_ERROR_CODE);
}

/**
 * 单次模型请求的期限控制租约。
 *
 * @remarks
 * 调用结束后必须调用 `dispose` 清理计时器与父信号监听；租约不修改父控制。
 *
 * @example
 * ```ts
 * const lease = withModelRequestDeadline(control, 30_000);
 * try {
 *     await callModel(dependencies, { ...input, control: lease.control });
 * } finally {
 *     lease.dispose();
 * }
 * ```
 */
export interface ModelRequestDeadlineLease {
    /** 结合父控制与本次请求期限的调用控制；未配置期限时沿用原控制。 */
    readonly control?: ExecutionControl;
    /** 清理本次请求的计时器与父信号监听。 */
    dispose(): void;
}

/**
 * 为单次模型请求创建独立期限控制。
 *
 * @remarks
 * 期限到达时只中止派生信号，原因设为 {@link ModelRequestDeadlineError}；父控制提前
 * 中止时传播父原因，保持用户取消或 Run 总预算中止的优先语义。未提供期限或期限
 * 非正有限数时原样返回父控制且不创建计时器。
 *
 * @param parent - 外部执行控制；省略时只受本次请求期限约束。
 * @param timeoutMs - 本次请求允许的最大毫秒数；省略时不施加请求级期限。
 * @returns 调用控制与清理函数。
 *
 * @example
 * ```ts
 * const lease = withModelRequestDeadline({ signal: runSignal }, 5_000);
 * lease.dispose();
 * ```
 */
export function withModelRequestDeadline(
    parent: ExecutionControl | undefined,
    timeoutMs: number | undefined,
): ModelRequestDeadlineLease {
    if (timeoutMs === undefined || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
        return { ...(parent === undefined ? {} : { control: parent }), dispose() {} };
    }
    const controller = new AbortController();
    const deadline = new ModelRequestDeadlineError(Math.max(1, Math.ceil(timeoutMs)));
    const parentSignal = parent?.signal;
    const propagate = () => {
        if (!controller.signal.aborted) controller.abort(parentSignal?.reason);
    };
    if (parentSignal?.aborted) propagate();
    else parentSignal?.addEventListener("abort", propagate, { once: true });
    const timer = setTimeout(() => {
        if (!controller.signal.aborted) controller.abort(deadline);
    }, Math.max(1, Math.floor(timeoutMs)));
    return {
        control: { signal: controller.signal },
        dispose() {
            clearTimeout(timer);
            parentSignal?.removeEventListener("abort", propagate);
        },
    };
}

/**
 * 从控制信号读取触发中止的请求级期限错误。
 *
 * @param control - 当前调用控制。
 * @returns 信号已因请求期限中止时返回对应错误，否则 `undefined`。
 *
 * @example
 * ```ts
 * const deadline = readModelRequestDeadline(lease.control);
 * ```
 */
export function readModelRequestDeadline(
    control: ExecutionControl | undefined,
): ModelRequestDeadlineError | undefined {
    const signal = control?.signal;
    if (signal?.aborted !== true) return undefined;
    return isModelRequestDeadlineError(signal.reason) ? signal.reason : undefined;
}

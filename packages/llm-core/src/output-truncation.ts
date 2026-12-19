import type { NormalizedUsage } from "./usage";

/**
 * 供应商明确报告本次输出达到长度上限。
 *
 * @remarks
 * 只保留已核验用量、可选的本地调用身份和已观察到的输出类型，不持有半截正文或工具参数。
 * 已收到的用量只用于诊断，不代表响应成功。
 *
 * @example
 * ```ts
 * throw new ModelOutputTruncatedError(usage);
 * ```
 */
export class ModelOutputTruncatedError extends Error {
    /** 只标记已开始生成的工具参数或仅有推理的输出，证据不足时缺省。 */
    readonly outputKind: "reasoning_only" | "tool_arguments" | undefined;

    /**
     * @param usage - 供应商报告且已核验的计数；不可用时缺省。
     * @param modelCallId - 由模型调用层绑定的本地身份；协议层不得推测。
     * @param options - 可选的进程内诊断原因和协议层确认的输出类型。
     */
    constructor(
        readonly usage?: NormalizedUsage,
        readonly modelCallId?: string,
        options?: ErrorOptions & { outputKind?: ModelOutputTruncatedError["outputKind"] },
    ) {
        super("Model output reached its length limit", options);
        this.outputKind = options?.outputKind;
        this.name = "ModelOutputTruncatedError";
    }
}

/**
 * 从模型调用或协议错误中读取类型化截断事实，不匹配错误文案。
 *
 * @param error - 当前收到的错误。
 * @returns 确认的截断事实；其它错误不转换。
 * @example
 * ```ts
 * const usage = readModelOutputTruncation(error)?.usage;
 * ```
 */
export function readModelOutputTruncation(error: unknown): ModelOutputTruncatedError | undefined {
    if (error instanceof ModelOutputTruncatedError) return error;
    return error instanceof Error && error.cause instanceof ModelOutputTruncatedError ? error.cause : undefined;
}

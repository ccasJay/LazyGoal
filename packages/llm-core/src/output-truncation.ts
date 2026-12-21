import type { NormalizedUsage } from "./usage";

/**
 * 供应商明确报告达到长度上限时已确认的输出类型。
 *
 * @remarks
 * `tool_arguments` 表示已开始工具调用块或参数；`visible_text` 表示已产生非推理正文；
 * `reasoning_only` 表示只观察到推理内容；缺省表示没有足够证据判断截断位置。
 *
 * @example
 * ```ts
 * const kind: ModelOutputTruncationKind = "visible_text";
 * ```
 */
export type ModelOutputTruncationKind = "reasoning_only" | "tool_arguments" | "visible_text";

/**
 * 推断输出截断位置时允许使用的已观察证据。
 *
 * @remarks
 * 布尔字段只来自供应商边界已经归一化的块、项或分片；没有观察到的内容必须缺省或为
 * `false`，不得根据结束原因或请求契约猜测。
 *
 * @example
 * ```ts
 * const evidence: ModelOutputTruncationEvidence = { toolCallsStarted: true };
 * ```
 */
export interface ModelOutputTruncationEvidence {
    /** 是否已开始至少一个工具调用块或参数项，即使参数仍为空。 */
    readonly toolCallsStarted?: boolean;
    /** 是否已观察到非空可见正文。 */
    readonly visibleText?: boolean;
    /** 是否已观察到推理内容或推理块。 */
    readonly reasoning?: boolean;
}

/**
 * 按已确认的内容证据推断截断输出类型。
 *
 * @remarks
 * 优先级为工具参数、可见正文、仅推理、未知。多个类型同时存在时，工具调用残片对
 * 后续动作影响最大，因此优先报告参数截断。
 *
 * @param evidence - 供应商边界已确认的输出证据。
 * @returns 已确认的输出类型；没有证据时返回 `undefined`。
 *
 * @example
 * ```ts
 * const kind = classifyModelOutputTruncation({ visibleText: true });
 * // "visible_text"
 * ```
 */
export function classifyModelOutputTruncation(
    evidence: ModelOutputTruncationEvidence,
): ModelOutputTruncationKind | undefined {
    if (evidence.toolCallsStarted === true) return "tool_arguments";
    if (evidence.visibleText === true) return "visible_text";
    if (evidence.reasoning === true) return "reasoning_only";
    return undefined;
}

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
    /** 只标记已开始工具参数、可见正文或仅有推理的输出，证据不足时缺省。 */
    readonly outputKind: ModelOutputTruncationKind | undefined;

    /**
     * @param usage - 供应商报告且已核验的计数；不可用时缺省。
     * @param modelCallId - 由模型调用层绑定的本地身份；协议层不得推测。
     * @param options - 可选的进程内诊断原因和协议层确认的输出类型。
     */
    constructor(
        readonly usage?: NormalizedUsage,
        readonly modelCallId?: string,
        options?: ErrorOptions & { outputKind?: ModelOutputTruncationKind | undefined },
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

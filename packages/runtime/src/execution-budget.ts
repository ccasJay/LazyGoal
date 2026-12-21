/**
 * Goal 执行的多维预算策略。
 *
 * @remarks
 * 省略或 `maxSteps: 0` 表示该维度不限制。单次模型输出上限仍由模型选择配置控制，
 * 不属于本策略的累计预算。策略随 Goal 定义冻结。
 *
 * @example
 * ```ts
 * const policy: ExecutionBudgetPolicy = { maxSteps: 96, maxModelRequests: 24, timeoutMs: 900_000 };
 * ```
 */
export interface ExecutionBudgetPolicy {
    /** 正整数表示 Step 上限；`0` 或省略表示不按 Step 限制。 */
    readonly maxSteps?: number;
    /** 正整数表示累计模型请求上限；省略表示不限制。 */
    readonly maxModelRequests?: number;
    /** 正整数表示 Runtime 活跃执行时间上限（毫秒）；省略表示不限制。 */
    readonly timeoutMs?: number;
}

/**
 * 当前 Run 已消耗的执行预算与本次执行会话的请求耗时样本。
 *
 * @remarks
 * `steps` 来自 Run 已提交的 Step 计数；`modelRequests` 在进入适配器前持久化，
 * 失败与重试也计入；`elapsedMs` 只统计 Runtime 活跃执行时间，不含用户等待；
 * `recentRequestDurationsMs` 最多保留最近三次请求耗时，不持久化。
 *
 * @example
 * ```ts
 * const usage: ExecutionBudgetUsage = {
 *     steps: 42, modelRequests: 18, elapsedMs: 780_000,
 *     recentRequestDurationsMs: [40_000, 60_000, 50_000],
 * };
 * ```
 */
export interface ExecutionBudgetUsage {
    readonly steps: number;
    readonly modelRequests: number;
    readonly elapsedMs: number;
    readonly recentRequestDurationsMs: readonly number[];
}

/**
 * 由策略与用量按需派生的只读预算快照。
 *
 * @remarks
 * 快照不持久化；所有字段由同一套维度规则派生，未配置的维度省略对应字段。
 * 预算紧张时 `prioritizeVerification` 为真，只指导模型决策，不改变执行限制。
 *
 * @example
 * ```ts
 * const snapshot = deriveExecutionBudgetSnapshot(
 *     { maxSteps: 96, maxModelRequests: 24, timeoutMs: 900_000 },
 *     { steps: 42, modelRequests: 18, elapsedMs: 780_000, recentRequestDurationsMs: [50_000] },
 * );
 * ```
 */
export interface ExecutionBudgetSnapshot {
    readonly remainingSteps?: number;
    readonly remainingModelRequests?: number;
    readonly remainingTimeMs?: number;
    readonly stepsUsedRatio?: number;
    readonly requestsUsedRatio?: number;
    readonly timeUsedRatio?: number;
    readonly recentAverageRequestMs?: number;
    readonly estimatedRemainingRequests?: number;
    readonly prioritizeVerification: boolean;
}

/** 可由预算硬限制直接产生的终止原因。 */
export type ExecutionBudgetStopReason = "max_steps_exceeded" | "max_model_requests_exceeded" | "time_limit_exceeded";

/**
 * 模型请求准入或时间预算耗尽时由 Runtime 抛出的稳定错误。
 *
 * @example
 * ```ts
 * throw new ExecutionBudgetExhaustedError("max_model_requests_exceeded");
 * ```
 */
export class ExecutionBudgetExhaustedError extends Error {
    /** @param reason - 触发中止的预算终止原因。 */
    constructor(readonly reason: Exclude<ExecutionBudgetStopReason, "max_steps_exceeded">) {
        super(reason === "max_model_requests_exceeded"
            ? "The configured model request budget is exhausted"
            : "The configured execution time budget is exhausted");
        this.name = "ExecutionBudgetExhaustedError";
    }
}

/**
 * 一次真实模型请求的准入凭证。
 *
 * @remarks
 * `deadlineMs` 只用于为本次请求创建独立截止信号，不修改请求的推理档位或输出上限；
 * 未配置执行时间上限时省略，表示不施加请求级截止。
 *
 * @example
 * ```ts
 * const grant: ModelRequestGrant = { deadlineMs: 30_000 };
 * ```
 */
export interface ModelRequestGrant {
    /** 本次请求的可用生成时间上限（毫秒）；未配置时间上限时省略。 */
    readonly deadlineMs?: number;
}

/**
 * 进入适配器前持久化请求计数并检查准入的 Runtime 端口。
 *
 * @remarks
 * `admit` 保持既有硬预算准入，供兼容执行器使用。需要请求级保留与截止保护的真实
 * 模型执行器优先调用 `admitRequest`；该入口在记账前完成请求级预算检查，拒绝时
 * 抛出 {@link ExecutionBudgetExhaustedError} 且不调用适配器、不记录耗时。
 *
 * @example
 * ```ts
 * const meter: ModelRequestMeter = {
 *     admit: async () => {},
 *     recordDuration: () => {},
 * };
 * ```
 */
export interface ModelRequestMeter {
    /**
     * 在请求进入适配器前检查硬限制并可靠记账。
     *
     * @throws ExecutionBudgetExhaustedError 时间或请求预算不足时抛出。
     */
    admit(): Promise<void>;
    /** 记录一次已进入适配器的请求耗时；失败与取消同样计入最近样本。 */
    recordDuration(durationMs: number): void;
    /**
     * 请求级准入与记账入口；省略时执行器回退到 `admit` 且不施加请求级截止。
     *
     * @returns 本次请求的期限凭证。
     * @throws ExecutionBudgetExhaustedError 请求级保留或代表耗时无法容纳时抛出，且不计数。
     */
    admitRequest?(): Promise<ModelRequestGrant>;
}

function positiveLimit(value: number | undefined): number | undefined {
    return value !== undefined && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

function ratio(used: number, limit: number): number {
    return Math.min(1, Math.max(0, used / limit));
}

function recentAverage(samples: readonly number[]): number | undefined {
    const valid = samples
        .filter((value) => Number.isFinite(value) && value >= 0)
        .slice(-3);
    if (valid.length === 0) return undefined;
    return Math.max(1, Math.ceil(valid.reduce((sum, value) => sum + value, 0) / valid.length));
}

/**
 * 按当前策略与用量派生预算快照。
 *
 * @remarks
 * 最近请求平均耗时沿用最近三次适配器调用的均值，向上取整且至少 1ms；
 * 预计剩余请求数在尚无请求样本时为 undefined，否则取时间与请求余量预测的较小值。
 * 该函数只做确定性计算，不读取时钟、不持久化、不修改输入。
 *
 * @param policy - Goal 冻结的多维预算策略。
 * @param usage - 已计量用量与本次会话的最近请求耗时。
 * @returns 按需派生、未配置维度省略字段的只读快照。
 *
 * @example
 * ```ts
 * const snapshot = deriveExecutionBudgetSnapshot(
 *     { maxSteps: 96, maxModelRequests: 24, timeoutMs: 900_000 },
 *     { steps: 42, modelRequests: 18, elapsedMs: 780_000, recentRequestDurationsMs: [50_000] },
 * );
 * ```
 */
export function deriveExecutionBudgetSnapshot(
    policy: ExecutionBudgetPolicy,
    usage: ExecutionBudgetUsage,
): ExecutionBudgetSnapshot {
    const maxSteps = positiveLimit(policy.maxSteps);
    const maxModelRequests = positiveLimit(policy.maxModelRequests);
    const timeoutMs = positiveLimit(policy.timeoutMs);
    const remainingSteps = maxSteps === undefined ? undefined : Math.max(0, maxSteps - usage.steps);
    const remainingModelRequests = maxModelRequests === undefined
        ? undefined : Math.max(0, maxModelRequests - usage.modelRequests);
    const remainingTimeMs = timeoutMs === undefined ? undefined : Math.max(0, timeoutMs - usage.elapsedMs);
    const average = recentAverage(usage.recentRequestDurationsMs);
    let estimatedRemainingRequests: number | undefined;
    if (average !== undefined) {
        const byTime = remainingTimeMs === undefined ? undefined : Math.floor(remainingTimeMs / average);
        if (byTime !== undefined || remainingModelRequests !== undefined) {
            estimatedRemainingRequests = Math.min(byTime ?? Number.POSITIVE_INFINITY, remainingModelRequests ?? Number.POSITIVE_INFINITY);
        }
    }
    const prioritizeVerification = (remainingSteps !== undefined && remainingSteps <= 2)
        || (remainingModelRequests !== undefined && remainingModelRequests <= 2)
        || (estimatedRemainingRequests !== undefined && estimatedRemainingRequests <= 2)
        || remainingTimeMs === 0;

    return {
        ...(remainingSteps === undefined ? {} : { remainingSteps }),
        ...(remainingModelRequests === undefined ? {} : { remainingModelRequests }),
        ...(remainingTimeMs === undefined ? {} : { remainingTimeMs }),
        ...(maxSteps === undefined ? {} : { stepsUsedRatio: ratio(usage.steps, maxSteps) }),
        ...(maxModelRequests === undefined ? {} : { requestsUsedRatio: ratio(usage.modelRequests, maxModelRequests) }),
        ...(timeoutMs === undefined ? {} : { timeUsedRatio: ratio(usage.elapsedMs, timeoutMs) }),
        ...(average === undefined ? {} : { recentAverageRequestMs: average }),
        ...(estimatedRemainingRequests === undefined ? {} : { estimatedRemainingRequests }),
        prioritizeVerification,
    };
}

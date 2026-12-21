import {
    deriveExecutionBudgetSnapshot,
    type ExecutionBudgetPolicy,
    type ExecutionBudgetStopReason,
    type ExecutionBudgetUsage,
} from "./execution-budget";

/** 为即使没有待验证项也保留的收尾窗口占总时间上限的比例。 */
export const GENERATION_FINALIZATION_RESERVE_RATIO = 0.1 as const;

/** 仍有未验证验收条件、请求检查或交付物时额外保留的验证窗口比例。 */
export const GENERATION_VERIFICATION_RESERVE_RATIO = 0.1 as const;

/** 最近请求失败或截断后为恢复动作保留的请求数与时间比例。 */
export const GENERATION_RECOVERY_RESERVE_RATIO = 0.1 as const;

/**
 * 请求级生成规划可见的已提交进展事实。
 *
 * @remarks
 * 只包含计数与验证时效类别，不包含检查命令、路径或用户原文。探索未获得进展时
 * `unresolvedDeliverables` 保持缺省，不按零推断。
 *
 * @example
 * ```ts
 * const progress: GenerationProgressFacts = {
 *     verification: "stale", unresolvedCriteria: 1, unresolvedChecks: 2,
 * };
 * ```
 */
export interface GenerationProgressFacts {
    /** 当前已提交检查的最新验证时效类别。 */
    readonly verification: "unknown" | "passed" | "failed" | "stale";
    /** 仍需复核的条件数量。 */
    readonly unresolvedCriteria: number;
    /** 仍未解决的显式请求检查数量。 */
    readonly unresolvedChecks: number;
    /** 仍需复核的 Goal 级必需验收条件数量；省略表示未派生。 */
    readonly unresolvedAcceptance?: number;
    /** 已知的未完成交付物数量；没有该事实时省略。 */
    readonly unresolvedDeliverables?: number;
}

/**
 * 最近模型请求失败或输出截断的历史摘要。
 *
 * @example
 * ```ts
 * const failures: GenerationFailureHistory = { consecutiveFailures: 1, recentTruncations: 1 };
 * ```
 */
export interface GenerationFailureHistory {
    /** 最近连续未成功终止的请求数；零表示最后一笔请求成功。 */
    readonly consecutiveFailures: number;
    /** 最近连续失败中属于输出截断的数量；省略表示未知。 */
    readonly recentTruncations?: number;
}

/**
 * 只读的提供方能力事实，用于给出输出容量建议。
 *
 * @example
 * ```ts
 * const capabilities: GenerationCapabilityFacts = {
 *     contextWindowTokens: 200_000, maxOutputTokens: 8_192, supportsStreaming: true,
 * };
 * ```
 */
export interface GenerationCapabilityFacts {
    /** 模型上下文窗口容量；未知时省略。 */
    readonly contextWindowTokens?: number;
    /** 当前选择配置的单请求输出上限；未知时省略。 */
    readonly maxOutputTokens?: number;
    /** 提供方是否声明流式输出能力；未知时省略。 */
    readonly supportsStreaming?: boolean;
}

/**
 * 只读的请求输出容量建议。
 *
 * @remarks
 * 该建议只供监督与恢复判断参考，不修改请求的 `reasoningEffort` 或 `maxOutputTokens`。
 *
 * @example
 * ```ts
 * const capacity: GenerationOutputCapacity = { contextWindowTokens: 200_000, maxOutputTokens: 8_192 };
 * ```
 */
export interface GenerationOutputCapacity {
    /** 模型上下文窗口容量；未知时省略。 */
    readonly contextWindowTokens?: number;
    /** 当前选择配置的单请求输出上限；未知时省略。 */
    readonly maxOutputTokens?: number;
    /** 输出上限占上下文窗口的比例；两端均已知且窗口为正时存在。 */
    readonly outputShare?: number;
    /** 提供方是否声明流式输出能力；未知时省略。 */
    readonly supportsStreaming?: boolean;
}

/**
 * 为恢复动作保留或仍可使用的请求容量。
 *
 * @remarks
 * 未配置对应预算维度或历史未知时字段保持缺省，不补零。`required` 为真时，
 * 普通请求需为恢复保留一次请求与对应时间；恢复请求本身可动用该容量。
 *
 * @example
 * ```ts
 * const capacity: GenerationRecoveryCapacity = { required: true, requests: 1, timeMs: 90_000 };
 * ```
 */
export interface GenerationRecoveryCapacity {
    /** 最近是否存在失败或截断历史；历史未知或未提供时省略。 */
    readonly required?: boolean;
    /** 配置请求上限时保留给恢复的请求数；未配置时省略。 */
    readonly requests?: number;
    /** 配置时间上限时保留给恢复的时间；未配置时省略。 */
    readonly timeMs?: number;
}

/**
 * 请求级预算拒绝的稳定原因。
 *
 * @example
 * ```ts
 * const reason: GenerationBudgetDenialReason = "insufficient_generation_time";
 * ```
 */
export type GenerationBudgetDenialReason =
    | "time_reserve"
    | "insufficient_generation_time"
    | "model_request_reserve"
    | "model_requests_exhausted";

/**
 * 当前请求是否可进入适配器的稳定受理决定。
 *
 * @example
 * ```ts
 * const admission: GenerationBudgetAdmission = { kind: "admit" };
 * ```
 */
export type GenerationBudgetAdmission =
    | { readonly kind: "admit" }
    | { readonly kind: "deny"; readonly reason: GenerationBudgetDenialReason };

/**
 * 单次模型请求可用的请求级生成预算规划结果。
 *
 * @remarks
 * 时间字段只在配置了 `timeoutMs` 时存在；未配置时保持 `undefined`，不施加保留或
 * 请求级截止。`availableGenerationTimeMs` 是扣除收尾、验证与恢复保留后的可用生成
 * 时间，也是单次请求的截止上限。`outputCapacity` 只是建议，不修改请求字段。
 *
 * @example
 * ```ts
 * const allocation: GenerationBudgetAllocation = planGenerationBudget({
 *     policy: { timeoutMs: 600_000 },
 *     usage: { steps: 0, modelRequests: 0, elapsedMs: 0, recentRequestDurationsMs: [] },
 * });
 * ```
 */
export interface GenerationBudgetAllocation {
    /** 扣除全部适用保留后的可用生成时间；未配置时间上限时省略。 */
    readonly availableGenerationTimeMs?: number;
    /** 即使没有待验证项也保留的收尾窗口；未配置时间上限时省略。 */
    readonly finalizationReserveMs?: number;
    /** 待验证缺口存在时的验证保留；进展未知时省略。 */
    readonly verificationReserveMs?: number;
    /** 最近失败历史下的恢复保留摘要；历史未知时字段缺省。 */
    readonly recoveryCapacity: GenerationRecoveryCapacity;
    /** 只读的输出容量建议；没有已知提供方能力时省略。 */
    readonly outputCapacity?: GenerationOutputCapacity;
    /** 当前请求的受理或拒绝决定。 */
    readonly admission: GenerationBudgetAdmission;
    /** 沿用统一预算快照的验证优先提示。 */
    readonly prioritizeVerification: boolean;
}

/**
 * 规划单次模型请求预算所需的纯输入。
 *
 * @remarks
 * 所有字段都是当前已提交预算、进展与历史的只读投影。`recovery` 表示本次请求
 * 属于既有失败、截断或超窗后的恢复动作；`minimumRequests` 表示该动作同时需要的
 * 最少请求数（例如超窗恢复需要整理与重试各一次）。
 *
 * @example
 * ```ts
 * const input: GenerationBudgetInput = {
 *     policy: { timeoutMs: 300_000 },
 *     usage: { steps: 0, modelRequests: 0, elapsedMs: 0, recentRequestDurationsMs: [] },
 * };
 * ```
 */
export interface GenerationBudgetInput {
    /** Goal 冻结的多维执行预算策略。 */
    readonly policy: ExecutionBudgetPolicy;
    /** 当前已计量用量与最近请求耗时样本。 */
    readonly usage: ExecutionBudgetUsage;
    /** 已提交进展事实；未知时省略。 */
    readonly progress?: GenerationProgressFacts;
    /** 最近请求失败或截断历史；不可知时省略。 */
    readonly failures?: GenerationFailureHistory;
    /** 提供方能力事实；未知时省略。 */
    readonly capabilities?: GenerationCapabilityFacts;
    /** 本次请求是否为恢复动作；省略按普通生成请求处理。 */
    readonly recovery?: boolean;
    /** 本次动作同时需要的最少请求数，省略为一。 */
    readonly minimumRequests?: 1 | 2;
}

function positiveLimit(value: number | undefined): number | undefined {
    return value !== undefined && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

function hasVerificationGap(progress: GenerationProgressFacts): boolean {
    if (progress.unresolvedCriteria > 0 || progress.unresolvedChecks > 0) return true;
    if ((progress.unresolvedAcceptance ?? 0) > 0) return true;
    if ((progress.unresolvedDeliverables ?? 0) > 0) return true;
    return progress.verification === "failed" || progress.verification === "stale";
}

function outputCapacityOf(capabilities: GenerationCapabilityFacts | undefined): GenerationOutputCapacity | undefined {
    if (capabilities === undefined) return undefined;
    const { contextWindowTokens, maxOutputTokens, supportsStreaming } = capabilities;
    if (contextWindowTokens === undefined && maxOutputTokens === undefined && supportsStreaming === undefined) {
        return undefined;
    }
    return {
        ...(contextWindowTokens === undefined ? {} : { contextWindowTokens }),
        ...(maxOutputTokens === undefined ? {} : { maxOutputTokens }),
        ...(contextWindowTokens !== undefined && maxOutputTokens !== undefined && contextWindowTokens > 0
            ? { outputShare: maxOutputTokens / contextWindowTokens } : {}),
        ...(supportsStreaming === undefined ? {} : { supportsStreaming }),
    };
}

/**
 * 将请求级预算拒绝原因映射为既有预算终止原因。
 *
 * @param reason - 请求级预算的稳定拒绝原因。
 * @returns 既有时间或模型请求预算终止原因，供 Runner 与监督策略复用。
 *
 * @example
 * ```ts
 * const reason = generationBudgetStopReason("model_request_reserve");
 * // "max_model_requests_exceeded"
 * ```
 */
export function generationBudgetStopReason(
    reason: GenerationBudgetDenialReason,
): Exclude<ExecutionBudgetStopReason, "max_steps_exceeded"> {
    return reason === "model_request_reserve" || reason === "model_requests_exhausted"
        ? "max_model_requests_exceeded"
        : "time_limit_exceeded";
}

/**
 * 从统一预算策略与用量派生单次模型请求的预算规划。
 *
 * @remarks
 * 纯函数，不读取时钟、不修改输入，也不持久化。时间上限未配置时不产生任何时间
 * 保留或截止；请求上限未配置时不限制请求数。时间保留按总时间上限的固定比例计算：
 * 收尾保留使用 {@link GENERATION_FINALIZATION_RESERVE_RATIO}，验证保留使用
 * {@link GENERATION_VERIFICATION_RESERVE_RATIO}，恢复保留使用
 * {@link GENERATION_RECOVERY_RESERVE_RATIO}。验证保留仅在已知存在未验证缺口时添加，
 * 进展未知时保持缺省且不扣除。恢复容量仅在已知最近存在连续失败或截断时保留。
 * 首个无耗时样本的请求只要扣除保留后仍有可用时间即可准入；有最近耗时样本时还
 * 要求可用时间容纳一个代表请求。
 *
 * @param input - 当前策略、用量、进展、失败历史与能力事实。
 * @returns 请求级预算分配与准入决定。
 *
 * @example
 * ```ts
 * const allocation = planGenerationBudget({
 *     policy: { timeoutMs: 60_000, maxModelRequests: 4 },
 *     usage: { steps: 0, modelRequests: 1, elapsedMs: 30_000, recentRequestDurationsMs: [5_000] },
 *     progress: { verification: "passed", unresolvedCriteria: 0, unresolvedChecks: 0 },
 * });
 * // allocation.finalizationReserveMs === 6_000
 * ```
 */
export function planGenerationBudget(input: GenerationBudgetInput): GenerationBudgetAllocation {
    const snapshot = deriveExecutionBudgetSnapshot(input.policy, input.usage);
    const timeoutMs = positiveLimit(input.policy.timeoutMs);
    const maxModelRequests = positiveLimit(input.policy.maxModelRequests);
    const remainingTimeMs = timeoutMs === undefined ? undefined : snapshot.remainingTimeMs;
    const finalizationReserveMs = timeoutMs === undefined || remainingTimeMs === undefined
        ? undefined
        : Math.ceil(timeoutMs * GENERATION_FINALIZATION_RESERVE_RATIO);
    const verificationReserveMs = timeoutMs === undefined || remainingTimeMs === undefined || input.progress === undefined
        ? undefined
        : hasVerificationGap(input.progress)
            ? Math.ceil(timeoutMs * GENERATION_VERIFICATION_RESERVE_RATIO)
            : 0;
    const recoveryRequired = input.failures === undefined
        ? undefined
        : input.failures.consecutiveFailures > 0;
    const recoveryCapacity: GenerationRecoveryCapacity = {
        ...(recoveryRequired === undefined ? {} : { required: recoveryRequired }),
        ...(maxModelRequests === undefined || recoveryRequired === undefined
            ? {} : { requests: recoveryRequired ? 1 : 0 }),
        ...(timeoutMs === undefined || recoveryRequired === undefined
            ? {} : { timeMs: recoveryRequired ? Math.ceil(timeoutMs * GENERATION_RECOVERY_RESERVE_RATIO) : 0 }),
    };
    const appliesRecoveryReserve = input.recovery !== true && recoveryRequired === true;
    const recoveryReserveMs = appliesRecoveryReserve && timeoutMs !== undefined
        ? Math.ceil(timeoutMs * GENERATION_RECOVERY_RESERVE_RATIO)
        : 0;
    const availableGenerationTimeMs = remainingTimeMs === undefined || finalizationReserveMs === undefined
        ? undefined
        : Math.max(
            0,
            remainingTimeMs - finalizationReserveMs - (verificationReserveMs ?? 0) - recoveryReserveMs,
        );
    const admission = decideAdmission({
        snapshot,
        minimumRequests: input.minimumRequests ?? 1,
        recovery: input.recovery === true,
        recoveryCapacity,
        availableGenerationTimeMs,
        remainingTimeMs,
    });
    const outputCapacity = outputCapacityOf(input.capabilities);
    return {
        ...(availableGenerationTimeMs === undefined ? {} : { availableGenerationTimeMs }),
        ...(finalizationReserveMs === undefined ? {} : { finalizationReserveMs }),
        ...(verificationReserveMs === undefined ? {} : { verificationReserveMs }),
        recoveryCapacity,
        ...(outputCapacity === undefined ? {} : { outputCapacity }),
        admission,
        prioritizeVerification: snapshot.prioritizeVerification,
    };
}

function decideAdmission(input: {
    readonly snapshot: ReturnType<typeof deriveExecutionBudgetSnapshot>;
    readonly minimumRequests: 1 | 2;
    readonly recovery: boolean;
    readonly recoveryCapacity: GenerationRecoveryCapacity;
    readonly availableGenerationTimeMs: number | undefined;
    readonly remainingTimeMs: number | undefined;
}): GenerationBudgetAdmission {
    if (input.remainingTimeMs === 0) return { kind: "deny", reason: "time_reserve" };
    const remainingRequests = input.snapshot.remainingModelRequests;
    if (remainingRequests !== undefined) {
        if (remainingRequests < input.minimumRequests) {
            return { kind: "deny", reason: "model_requests_exhausted" };
        }
        const reservedRequests = input.recovery ? 0 : (input.recoveryCapacity.requests ?? 0);
        if (remainingRequests < input.minimumRequests + reservedRequests) {
            return { kind: "deny", reason: "model_request_reserve" };
        }
    }
    if (input.availableGenerationTimeMs !== undefined) {
        if (input.availableGenerationTimeMs <= 0) return { kind: "deny", reason: "time_reserve" };
        const estimate = input.snapshot.recentAverageRequestMs;
        if (estimate !== undefined && input.availableGenerationTimeMs < estimate) {
            return { kind: "deny", reason: "insufficient_generation_time" };
        }
    }
    return { kind: "admit" };
}

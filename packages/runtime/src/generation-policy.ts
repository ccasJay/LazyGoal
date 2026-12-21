import type {
    ExecutionLifecycleEvent,
    ModelRequestFailureKind,
} from "./execution-lifecycle";
import type { RuntimeOutputTruncationKind } from "./runtime-feedback";
import type { ModelContextStage } from "./trajectory";

/**
 * 一次模型生成的统一终止分类。
 *
 * @remarks
 * 只描述终止事实，不携带供应商正文、推理或工具参数。截断类型来自协议层已确认的输出
 * 分类；没有证据时使用 `unknown_truncated`，不根据请求或文案推断。
 *
 * @example
 * ```ts
 * const kind: GenerationTerminationKind = "tool_arguments_truncated";
 * ```
 */
export type GenerationTerminationKind =
    | "complete"
    | "reasoning_truncated"
    | "tool_arguments_truncated"
    | "text_truncated"
    | "unknown_truncated"
    | "context_overflow"
    | "request_failed"
    | "cancelled";

/**
 * 已确认输出达到长度上限的四种终止分类。
 *
 * @example
 * ```ts
 * const kind: GenerationTruncationKind = "reasoning_truncated";
 * ```
 */
export type GenerationTruncationKind =
    | "reasoning_truncated"
    | "tool_arguments_truncated"
    | "text_truncated"
    | "unknown_truncated";

/**
 * 已观察到的非终止输出阶段。
 *
 * @example
 * ```ts
 * const phase: GenerationResponsePhase = "tool_arguments";
 * ```
 */
export type GenerationResponsePhase = "reasoning" | "visible_text" | "tool_arguments";

/**
 * 单次模型请求的瞬时生成状态。
 *
 * @remarks
 * 状态只保存身份、时间戳、阶段时长、输出 Token 与终止分类，不保存任何文本、推理或
 * 工具参数。每个测量字段只有端点均被观察到时才存在；缺失端点保持 `undefined`，不补零。
 * 该状态不持久化，恢复时不会重建历史计时。
 *
 * @example
 * ```ts
 * const state: GenerationState = {
 *     goalId: "goal-1", runId: "run-1", stepIndex: 1, stage: "decide", repair: false,
 *     outputTokensSource: "unknown",
 * };
 * ```
 */
export interface GenerationState {
    readonly goalId: string;
    readonly runId: string;
    readonly stepIndex: number;
    readonly executionUnitId?: string;
    readonly stage: ModelContextStage;
    readonly repair: boolean;
    readonly modelCallId?: string;
    readonly requestStartedAt?: number;
    readonly firstResponseEventAt?: number;
    readonly firstValidOutputAt?: number;
    readonly endedAt?: number;
    readonly firstResponseLatencyMs?: number;
    readonly requestDurationMs?: number;
    readonly generationDurationMs?: number;
    readonly reasoningStartedAt?: number;
    readonly reasoningEndedAt?: number;
    readonly reasoningDurationMs?: number;
    readonly visibleTextStartedAt?: number;
    readonly visibleTextEndedAt?: number;
    readonly visibleTextDurationMs?: number;
    readonly toolArgumentsStartedAt?: number;
    readonly toolArgumentsEndedAt?: number;
    readonly toolArgumentsDurationMs?: number;
    readonly activePhase?: GenerationResponsePhase;
    readonly outputTokens?: number;
    readonly outputTokensSource: "provider_reported" | "unknown";
    readonly outputKind?: RuntimeOutputTruncationKind;
    readonly termination?: GenerationTerminationKind;
}

/**
 * 已完成请求的生成速度样本。
 *
 * @remarks
 * 只有供应商实报输出 Token 且生成时长已知时才能形成样本；缺失字段不估算。
 *
 * @example
 * ```ts
 * const sample: GenerationSpeedSample = { outputTokens: 120, durationMs: 2_000 };
 * ```
 */
export interface GenerationSpeedSample {
    readonly outputTokens: number;
    readonly durationMs: number;
}

/**
 * 已完成请求的历史生成速度摘要。
 *
 * @remarks
 * `sampleCount` 只计有效样本；没有有效样本或样本不含缺失端点时，速度字段保持缺省。
 *
 * @example
 * ```ts
 * const summary: GenerationSpeedSummary = { sampleCount: 0 };
 * ```
 */
export interface GenerationSpeedSummary {
    readonly sampleCount: number;
    readonly averageOutputTokensPerSecond?: number;
    readonly latestOutputTokensPerSecond?: number;
}

/**
 * 监督策略可见的生成事实快照。
 *
 * @remarks
 * 只包含瞬时状态、最近终止类型与历史速度摘要；不包含任何模型正文或推理文本。
 *
 * @example
 * ```ts
 * const facts = createGenerationSupervisionFacts(undefined, []);
 * ```
 */
export interface GenerationSupervisionFacts {
    readonly current?: GenerationState;
    readonly previousTermination?: GenerationTerminationKind;
    readonly recentTerminations: readonly GenerationTerminationKind[];
    readonly speed: GenerationSpeedSummary;
}

/**
 * 终止分类所需的内容无关事实。
 *
 * @example
 * ```ts
 * const facts: GenerationTerminationFacts = { outcome: "completed" };
 * ```
 */
export interface GenerationTerminationFacts {
    readonly outcome: "completed" | "cancelled" | "failed";
    readonly failureKind?: ModelRequestFailureKind;
    readonly outputKind?: RuntimeOutputTruncationKind;
}

/**
 * 将生命周期结果事实映射为统一终止分类。
 *
 * @param facts - 已完成、取消或失败的结果分类与已确认截断类型。
 * @returns 统一终止分类；截断缺少输出类型时为 `unknown_truncated`。
 *
 * @example
 * ```ts
 * const termination = classifyGenerationTermination({
 *     outcome: "failed", failureKind: "output_truncated", outputKind: "visible_text",
 * });
 * // "text_truncated"
 * ```
 */
export function classifyGenerationTermination(facts: GenerationTerminationFacts): GenerationTerminationKind {
    if (facts.outcome === "completed") return "complete";
    if (facts.outcome === "cancelled") return "cancelled";
    if (facts.failureKind === "output_truncated") return classifyTruncationTermination(facts.outputKind);
    if (facts.failureKind === "context_window") return "context_overflow";
    return "request_failed";
}

/**
 * 将协议层确认的截断输出类型转换为生成终止分类。
 *
 * @param outputKind - 已确认的截断输出类型；未知时缺省。
 * @returns 对应的截断终止分类。
 *
 * @example
 * ```ts
 * const termination = classifyTruncationTermination("tool_arguments");
 * // "tool_arguments_truncated"
 * ```
 */
export function classifyTruncationTermination(
    outputKind: RuntimeOutputTruncationKind | undefined,
): GenerationTruncationKind {
    switch (outputKind) {
        case "reasoning_only":
            return "reasoning_truncated";
        case "tool_arguments":
            return "tool_arguments_truncated";
        case "visible_text":
            return "text_truncated";
        default:
            return "unknown_truncated";
    }
}

/**
 * 由当前状态与一项已发射生命周期事件归约下一次请求生成状态。
 *
 * @remarks
 * 纯函数，不修改传入状态。`BeforeModelRequest` 开始新状态；进度事件更新阶段窗口与首个
 * 有效输出；`AfterModelResponse`、`ModelRequestFailed` 或取消终态关闭当前阶段。没有起点
 * 的状态不推断，终止后的重复事件不覆盖已记录结果。
 *
 * @param state - 当前请求状态；新请求前为 `undefined`。
 * @param event - 已带序号与时间戳的生命周期事件。
 * @returns 更新后的状态；没有对应请求时返回原状态。
 *
 * @example
 * ```ts
 * const next = reduceGenerationState(current, event);
 * ```
 */
export function reduceGenerationState(
    state: GenerationState | undefined,
    event: ExecutionLifecycleEvent,
): GenerationState | undefined {
    if (event.kind === "BeforeModelRequest") {
        return {
            goalId: event.goalId,
            runId: event.runId,
            stepIndex: event.stepIndex,
            ...(event.executionUnitId === undefined ? {} : { executionUnitId: event.executionUnitId }),
            stage: event.stage,
            repair: event.repair,
            requestStartedAt: event.occurredAt,
            outputTokensSource: "unknown",
        };
    }
    if (state === undefined || state.termination !== undefined) return state;
    switch (event.kind) {
        case "ModelResponseStarted":
            return withTiming({
                ...state,
                modelCallId: event.modelCallId,
                firstResponseEventAt: state.firstResponseEventAt ?? event.occurredAt,
            });
        case "ModelResponseProgress": {
            let next: GenerationState = {
                ...state,
                modelCallId: event.modelCallId,
                firstResponseEventAt: state.firstResponseEventAt ?? event.occurredAt,
            };
            const tokens = readTokenCount(event.outputTokens);
            if (tokens !== undefined) {
                next = { ...next, outputTokens: tokens, outputTokensSource: "provider_reported" };
            }
            if (event.phase === "response_completed") {
                if (next.firstValidOutputAt === undefined
                    && ((event.size ?? 0) > 0 || event.hasToolCalls === true)) {
                    next = { ...next, firstValidOutputAt: event.occurredAt };
                }
                return withTiming(closeActivePhase(next, event.occurredAt));
            }
            const phase = responsePhaseOf(event);
            if (phase === undefined) return withTiming(next);
            next = updateResponsePhase(next, phase, event.occurredAt);
            if (phase !== "reasoning" && next.firstValidOutputAt === undefined) {
                next = { ...next, firstValidOutputAt: event.occurredAt };
            }
            return withTiming(next);
        }
        case "AfterModelResponse":
            return withTiming(closeActivePhase({
                ...state,
                ...(event.modelCallId ?? state.modelCallId) === undefined
                    ? {}
                    : { modelCallId: event.modelCallId ?? state.modelCallId! },
                endedAt: event.occurredAt,
                termination: "complete",
            }, event.occurredAt));
        case "ModelRequestFailed": {
            const outputKind = event.outputKind;
            const modelCallId = event.modelCallId ?? state.modelCallId;
            return withTiming(closeActivePhase({
                ...state,
                ...(modelCallId === undefined ? {} : { modelCallId }),
                endedAt: event.occurredAt,
                termination: classifyGenerationTermination({
                    outcome: "failed",
                    failureKind: event.failureKind,
                    ...(outputKind === undefined ? {} : { outputKind }),
                }),
                ...(outputKind === undefined ? {} : { outputKind }),
                ...(readTokenCount(event.outputTokens) === undefined ? {} : {
                    outputTokens: readTokenCount(event.outputTokens)!,
                    outputTokensSource: "provider_reported" as const,
                }),
            }, event.occurredAt));
        }
        case "BeforeTermination":
            if (state.termination !== undefined) return state;
            return withTiming(closeActivePhase({
                ...state,
                endedAt: event.occurredAt,
                termination: event.outcome === "completed"
                    ? "complete"
                    : event.outcome === "cancelled" ? "cancelled" : "request_failed",
            }, event.occurredAt));
        default:
            return state;
    }
}

/**
 * 从终止状态提取生成速度样本。
 *
 * @param state - 一次请求的生成状态。
 * @returns 仅在请求完成、供应商实报输出 Token 且生成时长已知时返回样本；否则 `undefined`。
 *
 * @example
 * ```ts
 * const sample = sampleGenerationSpeed(state);
 * ```
 */
export function sampleGenerationSpeed(state: GenerationState): GenerationSpeedSample | undefined {
    if (state.termination !== "complete"
        || state.outputTokensSource !== "provider_reported"
        || state.outputTokens === undefined
        || state.generationDurationMs === undefined
        || state.generationDurationMs <= 0) {
        return undefined;
    }
    return { outputTokens: state.outputTokens, durationMs: state.generationDurationMs };
}

/**
 * 汇总已完成请求的生成速度。
 *
 * @param samples - 已完成请求的速度样本。
 * @returns 有效样本数、平均速度与最近速度；没有有效样本时速度字段缺省。
 *
 * @example
 * ```ts
 * const speed = summarizeGenerationSpeed([{ outputTokens: 100, durationMs: 2_000 }]);
 * ```
 */
export function summarizeGenerationSpeed(samples: readonly GenerationSpeedSample[]): GenerationSpeedSummary {
    let sampleCount = 0;
    let totalTokens = 0;
    let totalDurationMs = 0;
    let latestOutputTokensPerSecond: number | undefined;
    for (const sample of samples) {
        if (!Number.isSafeInteger(sample.outputTokens) || sample.outputTokens < 0) continue;
        if (!Number.isFinite(sample.durationMs) || sample.durationMs <= 0) continue;
        sampleCount += 1;
        totalTokens += sample.outputTokens;
        totalDurationMs += sample.durationMs;
        latestOutputTokensPerSecond = sample.outputTokens / (sample.durationMs / 1_000);
    }
    if (sampleCount === 0) return { sampleCount };
    return {
        sampleCount,
        averageOutputTokensPerSecond: totalTokens / (totalDurationMs / 1_000),
        ...(latestOutputTokensPerSecond === undefined ? {} : { latestOutputTokensPerSecond }),
    };
}

/**
 * 构建监督策略可见的生成事实快照。
 *
 * @param current - 当前请求状态；没有进行或最近请求时缺省。
 * @param history - 历史上已终止的请求状态，按时间顺序排列。
 * @returns 只含瞬时状态、最近终止分类与历史速度摘要的事实。
 *
 * @example
 * ```ts
 * const facts = createGenerationSupervisionFacts(current, history);
 * ```
 */
export function createGenerationSupervisionFacts(
    current: GenerationState | undefined,
    history: readonly GenerationState[],
): GenerationSupervisionFacts {
    const recentTerminations = history
        .map(state => state.termination)
        .filter((termination): termination is GenerationTerminationKind => termination !== undefined)
        .slice(-8);
    const speed = summarizeGenerationSpeed(history
        .map(sampleGenerationSpeed)
        .filter((sample): sample is GenerationSpeedSample => sample !== undefined));
    const currentLastInHistory = current?.termination !== undefined && history.at(-1) === current;
    const previousTermination = currentLastInHistory
        ? recentTerminations.at(-2)
        : recentTerminations.at(-1);
    return {
        ...(current === undefined ? {} : { current }),
        ...(previousTermination === undefined ? {} : { previousTermination }),
        recentTerminations,
        speed,
    };
}

export const recoveryActions = [
    "reduce_scope", "smaller_atomic_action", "minimal_complete_action", "continue_output", "discard_partial_then_minimal",
] as const;

/**
 * 截断恢复可执行的动作。
 *
 * @example
 * ```ts
 * const action: TruncationRecoveryAction = "smaller_atomic_action";
 * ```
 */
export type TruncationRecoveryAction = typeof recoveryActions[number] | "stop";

/**
 * 截断恢复停止或受限的稳定原因。
 *
 * @example
 * ```ts
 * const reason: TruncationRecoveryStopReason = "repeated_unknown_truncation";
 * ```
 */
export type TruncationRecoveryStopReason =
    | "request_unidentified"
    | "attempt_limit_exhausted"
    | "budget_unavailable"
    | "strategy_exhausted"
    | "repeated_unknown_truncation";

/**
 * 截断恢复规划输入。
 *
 * @remarks
 * `supportsContinuation` 只有供应商显式声明支持输出续写时才可为 `true`；缺省或未知时
 * 必须选择安全替代动作。`budgetAvailable` 是有效预算门禁的接缝，缺省视为可用。
 *
 * @example
 * ```ts
 * const plan = planTruncationRecovery({
 *     termination: "reasoning_truncated", attemptsStarted: 1,
 * });
 * ```
 */
export interface TruncationRecoveryInput {
    /** 更早决策尚未获得有效进展，只影响动作范围，不消耗本阶段重试次数。 */
    readonly unresolvedTruncation?: boolean;
    readonly termination: GenerationTruncationKind;
    readonly previousTermination?: GenerationTruncationKind;
    readonly attemptsStarted: number;
    readonly maxAttempts?: number;
    readonly supportsContinuation?: boolean;
    readonly budgetAvailable?: boolean;
    readonly requestIdentified?: boolean;
}

/**
 * 截断恢复动作规划结果。
 *
 * @remarks
 * `strategyChanged` 表示本次重试相比上一失败请求是否引入不同策略或更强约束；重复且无
 * 新策略的条件必须停止，不消耗通用尝试次数。`retryable` 为 `false` 时 Runner 复用既有
 * 预算或执行错误停止路径。
 *
 * @example
 * ```ts
 * const plan = planTruncationRecovery({
 *     termination: "unknown_truncated", previousTermination: "unknown_truncated", attemptsStarted: 2,
 * });
 * // plan.retryable === false, plan.reason === "repeated_unknown_truncation"
 * ```
 */
export interface TruncationRecoveryPlan {
    readonly action: TruncationRecoveryAction;
    readonly retryable: boolean;
    readonly strategyChanged: boolean;
    readonly reason?: TruncationRecoveryStopReason;
}

/**
 * 为一次输出截断规划恢复动作与是否重试。
 *
 * @remarks
 * 推理截断使用范围缩减并升级为最小完整动作，不改变模型或推理档位；工具参数截断要求
 * 更小的原子动作或拆分写入；可见正文仅在显式支持续写时选择 `continue_output`，否则
 * 丢弃部分正文并使用最小完整动作；未知截断只允许一次保守重试，重复相同未知条件立即
 * 停止。相同已知类型在尝试上限内升级约束，达到上限或预算不可用时停止。
 *
 * @param input - 终止类型、上一失败类型、已尝试次数与能力/预算接缝。
 * @returns 动作、是否可重试、是否改变策略与可选停止原因。
 *
 * @example
 * ```ts
 * const plan = planTruncationRecovery({
 *     termination: "tool_arguments_truncated", attemptsStarted: 1,
 * });
 * // plan.action === "smaller_atomic_action"
 * ```
 */
export function planTruncationRecovery(input: TruncationRecoveryInput): TruncationRecoveryPlan {
    const maxAttempts = input.maxAttempts ?? 3;
    if (input.requestIdentified === false) {
        return { action: "stop", retryable: false, strategyChanged: false, reason: "request_unidentified" };
    }
    if (input.attemptsStarted >= maxAttempts) {
        return { action: "stop", retryable: false, strategyChanged: false, reason: "attempt_limit_exhausted" };
    }
    if (input.budgetAvailable === false) {
        return { action: "stop", retryable: false, strategyChanged: false, reason: "budget_unavailable" };
    }
    const repeated = input.previousTermination === input.termination;
    switch (input.termination) {
        case "reasoning_truncated":
            if (input.unresolvedTruncation || (repeated && input.attemptsStarted >= 2)) {
                return { action: "minimal_complete_action", retryable: true, strategyChanged: true };
            }
            return { action: "reduce_scope", retryable: true, strategyChanged: true };
        case "tool_arguments_truncated":
            if (input.unresolvedTruncation || (repeated && input.attemptsStarted >= 2)) {
                return { action: "minimal_complete_action", retryable: true, strategyChanged: true };
            }
            return { action: "smaller_atomic_action", retryable: true, strategyChanged: true };
        case "text_truncated":
            if (input.supportsContinuation === true) {
                if (repeated && input.attemptsStarted >= 2) {
                    return { action: "minimal_complete_action", retryable: true, strategyChanged: true };
                }
                return { action: "continue_output", retryable: true, strategyChanged: true };
            }
            if (repeated) {
                return { action: "stop", retryable: false, strategyChanged: false, reason: "strategy_exhausted" };
            }
            return { action: "discard_partial_then_minimal", retryable: true, strategyChanged: true };
        case "unknown_truncated":
            if (repeated) {
                return { action: "stop", retryable: false, strategyChanged: false, reason: "repeated_unknown_truncation" };
            }
            return { action: "minimal_complete_action", retryable: true, strategyChanged: true };
    }
}

/**
 * 上下文超窗恢复规划输入。
 *
 * @example
 * ```ts
 * const input: ContextOverflowRecoveryInput = { contextRecoveryUsed: false };
 * ```
 */
export interface ContextOverflowRecoveryInput {
    readonly contextRecoveryUsed: boolean;
    readonly budgetAvailable?: boolean;
}

/**
 * 上下文超窗恢复规划结果。
 *
 * @example
 * ```ts
 * const plan: ContextOverflowRecoveryPlan = { action: "context_compaction", retryable: true };
 * ```
 */
export interface ContextOverflowRecoveryPlan {
    readonly action: "context_compaction" | "stop";
    readonly retryable: boolean;
    readonly reason?: "context_recovery_used" | "budget_unavailable";
}

/**
 * 规划上下文超窗恢复：复用既有压缩恢复，每次请求链最多一次并受预算门禁约束。
 *
 * @param input - 是否已使用过压缩恢复与预算可用性。
 * @returns 压缩重试或停止。
 *
 * @example
 * ```ts
 * const plan = planContextOverflowRecovery({ contextRecoveryUsed: false });
 * ```
 */
export function planContextOverflowRecovery(input: ContextOverflowRecoveryInput): ContextOverflowRecoveryPlan {
    if (input.contextRecoveryUsed) {
        return { action: "stop", retryable: false, reason: "context_recovery_used" };
    }
    if (input.budgetAvailable === false) {
        return { action: "stop", retryable: false, reason: "budget_unavailable" };
    }
    return { action: "context_compaction", retryable: true };
}

/**
 * 请求失败的可重放性分类。
 *
 * @example
 * ```ts
 * const replayability: GenerationReplayability = "cleanup_then_replay";
 * ```
 */
export type GenerationReplayability = "safe_replay" | "cleanup_then_replay" | "not_replayable";

/**
 * 请求失败重放动作。
 *
 * @example
 * ```ts
 * const action: RequestFailureRecoveryAction = "replay_request";
 * ```
 */
export type RequestFailureRecoveryAction = "replay_request" | "cleanup_then_replay" | "stop";

/**
 * 请求失败可重放性判断输入。
 *
 * @example
 * ```ts
 * const input: GenerationReplayabilityInput = { termination: "request_failed" };
 * ```
 */
export interface GenerationReplayabilityInput {
    readonly termination: GenerationTerminationKind;
    readonly outputObserved?: boolean;
    readonly partialTextPersisted?: boolean;
    readonly committedToolAction?: boolean;
}

/**
 * 请求失败可重放性与对应动作。
 *
 * @example
 * ```ts
 * const decision: GenerationReplayabilityDecision = { replayability: "safe_replay", action: "replay_request" };
 * ```
 */
export interface GenerationReplayabilityDecision {
    readonly replayability: GenerationReplayability;
    readonly action: RequestFailureRecoveryAction;
    readonly reason?: "not_request_failure" | "committed_tool_action";
}

/**
 * 分类请求失败后的可重放性。
 *
 * @remarks
 * 只有 request_failed 可以重放：没有输出且无部分已提交内容时安全重放；观察到输出或
 * 已持久化部分正文时必须先清理部分输出再重放；已提交工具动作、取消、超窗或其他终止
 * 分类不可重放，继续走对应恢复或终止路径。
 *
 * @param input - 终止分类与输出/提交事实。
 * @returns 可重放性、动作与不可重放原因。
 *
 * @example
 * ```ts
 * const decision = classifyGenerationReplayability({
 *     termination: "request_failed", outputObserved: true,
 * });
 * // decision.replayability === "cleanup_then_replay"
 * ```
 */
export function classifyGenerationReplayability(
    input: GenerationReplayabilityInput,
): GenerationReplayabilityDecision {
    if (input.termination !== "request_failed") {
        return { replayability: "not_replayable", action: "stop", reason: "not_request_failure" };
    }
    if (input.committedToolAction === true) {
        return { replayability: "not_replayable", action: "stop", reason: "committed_tool_action" };
    }
    if (input.outputObserved === true || input.partialTextPersisted === true) {
        return { replayability: "cleanup_then_replay", action: "cleanup_then_replay" };
    }
    return { replayability: "safe_replay", action: "replay_request" };
}

function responsePhaseOf(
    event: Extract<ExecutionLifecycleEvent, { readonly kind: "ModelResponseProgress" }>,
): GenerationResponsePhase | undefined {
    if (event.deltaKind === "reasoning" || event.blockType === "reasoning") return "reasoning";
    if (event.deltaKind === "text" || event.blockType === "text") return "visible_text";
    if (event.deltaKind === "tool_arguments" || event.blockType === "tool_call") return "tool_arguments";
    return undefined;
}

function updateResponsePhase(
    state: GenerationState,
    phase: GenerationResponsePhase,
    occurredAt: number,
): GenerationState {
    let next = state.activePhase !== undefined && state.activePhase !== phase
        ? closeActivePhase(state, occurredAt)
        : state;
    switch (phase) {
        case "reasoning": {
            const startedAt = next.reasoningStartedAt ?? occurredAt;
            return withTiming({
                ...next,
                activePhase: phase,
                reasoningStartedAt: startedAt,
                reasoningEndedAt: occurredAt,
                reasoningDurationMs: Math.max(0, occurredAt - startedAt),
            });
        }
        case "visible_text": {
            const startedAt = next.visibleTextStartedAt ?? occurredAt;
            return withTiming({
                ...next,
                activePhase: phase,
                visibleTextStartedAt: startedAt,
                visibleTextEndedAt: occurredAt,
                visibleTextDurationMs: Math.max(0, occurredAt - startedAt),
            });
        }
        case "tool_arguments": {
            const startedAt = next.toolArgumentsStartedAt ?? occurredAt;
            return withTiming({
                ...next,
                activePhase: phase,
                toolArgumentsStartedAt: startedAt,
                toolArgumentsEndedAt: occurredAt,
                toolArgumentsDurationMs: Math.max(0, occurredAt - startedAt),
            });
        }
    }
}

function closeActivePhase(state: GenerationState, occurredAt: number): GenerationState {
    if (state.activePhase === undefined) return state;
    const phase = state.activePhase;
    const close = (
        startedAt: number | undefined,
        endedAt: number | undefined,
        field: "reasoning" | "visibleText" | "toolArguments",
    ): GenerationState => {
        if (startedAt === undefined) return state;
        const end = Math.max(endedAt ?? occurredAt, occurredAt);
        return {
            ...state,
            [`${field}EndedAt`]: end,
            [`${field}DurationMs`]: Math.max(0, end - startedAt),
        };
    };
    let next: GenerationState = phase === "reasoning"
        ? close(state.reasoningStartedAt, state.reasoningEndedAt, "reasoning")
        : phase === "visible_text"
            ? close(state.visibleTextStartedAt, state.visibleTextEndedAt, "visibleText")
            : close(state.toolArgumentsStartedAt, state.toolArgumentsEndedAt, "toolArguments");
    const { activePhase: _activePhase, ...closed } = next;
    next = closed;
    return next;
}

function withTiming(state: GenerationState): GenerationState {
    const firstResponseLatencyMs = state.requestStartedAt !== undefined && state.firstResponseEventAt !== undefined
        ? Math.max(0, state.firstResponseEventAt - state.requestStartedAt)
        : undefined;
    const requestDurationMs = state.requestStartedAt !== undefined && state.endedAt !== undefined
        ? Math.max(0, state.endedAt - state.requestStartedAt)
        : undefined;
    const generationDurationMs = state.firstResponseEventAt !== undefined && state.endedAt !== undefined
        ? Math.max(0, state.endedAt - state.firstResponseEventAt)
        : undefined;
    const { firstResponseLatencyMs: _latency, requestDurationMs: _request, generationDurationMs: _generation, ...rest } = state;
    return {
        ...rest,
        ...(firstResponseLatencyMs === undefined ? {} : { firstResponseLatencyMs }),
        ...(requestDurationMs === undefined ? {} : { requestDurationMs }),
        ...(generationDurationMs === undefined ? {} : { generationDurationMs }),
    };
}

function readTokenCount(value: number | undefined): number | undefined {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

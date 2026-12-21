import type { RunStatus } from "./domain";
import type { ExecutionBudgetSnapshot, ExecutionBudgetStopReason } from "./execution-budget";
import type { GenerationBudgetAllocation } from "./generation-budget";
import { generationBudgetStopReason } from "./generation-budget";
import type { ExecutionLifecycleEvent } from "./execution-lifecycle";
import type { ExecutionProgress } from "./execution-progress";
import type { ProgressAssessment, ProgressRiskAssessment } from "./progress-assessment";
import {
    classifyTruncationTermination,
    planTruncationRecovery,
    type GenerationSupervisionFacts,
    type GenerationTruncationKind,
} from "./generation-policy";
import type { ModelContextStage } from "./trajectory";

/** 监督提示可引用的稳定、内容无关主题。 */
export type SupervisionGuidance =
    | "budget_pressure"
    | "unresolved_checks"
    | "tool_failure"
    | "model_failure"
    | "resume_context"
    | "completion"
    | "progress_risk";

/** 监督恢复可引用的稳定原因类别。 */
export type SupervisionRecoveryReason =
    | "model_failure"
    | "tool_failure"
    | "resume_context"
    | "budget_pressure"
    | "output_truncation";

/** 监督收尾可引用的稳定原因类别。 */
export type SupervisionFinalizeReason = "completion_candidate" | "budget_pressure";

/**
 * 监督停止可引用的稳定原因类别。
 *
 * @remarks
 * 预算原因复用预算终止路径；`output_truncation` 复用既有执行错误终态路径并保留
 * 稳定的截断恢复失败说明。
 *
 * @example
 * ```ts
 * const reason: SupervisionStopReason = "output_truncation";
 * ```
 */
export type SupervisionStopReason = ExecutionBudgetStopReason | "output_truncation";

/**
 * 监督器允许返回的受限决定集合。
 *
 * @remarks
 * 决定只表达高层处置，不规定具体文件、算法或工具参数。`Inform` 与 `Recommend` 传递
 * 一次性提示；`Recover`、`Finalize` 与 `Stop` 必须由 Runner 映射到既有反馈、恢复、
 * 完成复核或终态路径，监督器自身不调用模型或业务工具。`Stop` 在预算限制确已达到时
 * 复用既有预算终止路径；`output_truncation` 与其余停止复用既有执行错误终态路径，
 * 不新增持久化终止码。
 *
 * @example
 * ```ts
 * const decision: SupervisionDecision = { kind: "Continue" };
 * ```
 */
export type SupervisionDecision =
    | { readonly kind: "Continue" }
    | { readonly kind: "Inform"; readonly guidance?: SupervisionGuidance }
    | { readonly kind: "Recommend"; readonly guidance?: SupervisionGuidance }
    | { readonly kind: "Recover"; readonly reason?: SupervisionRecoveryReason }
    | { readonly kind: "Finalize"; readonly reason?: SupervisionFinalizeReason }
    | { readonly kind: "Stop"; readonly reason?: SupervisionStopReason };

/**
 * 监督器实际记录的非持久化提示。
 *
 * @example
 * ```ts
 * const guidance: SupervisionGuidanceRecord = { kind: "Inform", guidance: "budget_pressure" };
 * ```
 */
export interface SupervisionGuidanceRecord {
    readonly kind: "Inform" | "Recommend";
    readonly guidance?: SupervisionGuidance;
    /** 评估时可用的请求级预算事实；不持久化，也不修改尝试状态。 */
    readonly requestBudget?: GenerationBudgetAllocation;
}

/**
 * 由已提交进展派生的内容无关摘要。
 *
 * @remarks
 * 只包含计数与验证时效类别，不包含检查命令、路径或用户原文。
 *
 * @example
 * ```ts
 * const summary: SupervisionProgressSummary = {
 *     verification: "unknown", consecutiveReadOnlyTurns: 0,
 *     criteriaCount: 0, requestedCheckCount: 0,
 * };
 * ```
 */
export interface SupervisionProgressSummary {
    /** 最近一次已提交检查或验收条件的验证时效类别。 */
    readonly verification: ExecutionProgress["verification"];
    readonly consecutiveReadOnlyTurns: number;
    readonly criteriaCount: number;
    readonly requestedCheckCount: number;
    /** 当前活跃验收条件数量。 */
    readonly acceptanceCount: number;
    /** 需要复核的必需验收缺口数量；建议与不可验证条件不计入。 */
    readonly acceptanceGaps: number;
    /** 已提取验证证据总数；未派生时省略。 */
    readonly evidenceTotal?: number;
    /** 当前仍适用的验证证据数量；未派生时省略。 */
    readonly evidenceCurrent?: number;
    /** 已过期验证证据数量；未派生时省略。 */
    readonly evidenceStale?: number;
    /** 时效未知的验证证据数量；未派生时省略。 */
    readonly evidenceUnknown?: number;
    readonly lastChangeSequence?: number;
    readonly lastVerificationSequence?: number;
}

/**
 * 工具批次评估时可用的批次身份与规模。
 *
 * @example
 * ```ts
 * const batch: SupervisionBatchContext = { batchId: "batch-1", toolCallCount: 3, settledCount: 3 };
 * ```
 */
export interface SupervisionBatchContext {
    readonly batchId: string;
    readonly toolCallCount: number;
    readonly settledCount: number;
}

/**
 * 监督策略评估一项生命周期事件时可见的只读上下文。
 *
 * @remarks
 * 上下文只含身份、预算快照、待处理输入计数、中断标记和有界进展摘要；不复制 Goal
 * Snapshot 的可变部分，也不包含模型正文、工具参数或输出。策略实现不得修改上下文。
 *
 * @example
 * ```ts
 * const context: SupervisionContext = {
 *     goalId: "goal-1", runId: "run-1", stepIndex: 1, stepCount: 0,
 *     status: "running", budget: { prioritizeVerification: false },
 *     pendingSteerCount: 0, interruptionPending: false,
 * };
 * ```
 */
export interface SupervisionContext {
    readonly goalId: string;
    readonly runId: string;
    readonly stepIndex: number;
    readonly stepCount: number;
    readonly status: RunStatus;
    readonly executionUnitId?: string;
    readonly stage?: ModelContextStage;
    readonly budget: ExecutionBudgetSnapshot;
    /** 评估时由统一预算与进展派生的请求级预算事实；未知配置维度省略。 */
    readonly requestBudget?: GenerationBudgetAllocation;
    readonly pendingSteerCount: number;
    readonly interruptionPending: boolean;
    readonly batch?: SupervisionBatchContext;
    readonly progress?: SupervisionProgressSummary;
    /** 从已提交证据重建的五个独立进展维度；不含路径、命令或正文。 */
    readonly assessment?: ProgressAssessment;
    /** 有界风险信号、证据序号与干预等级；缺失时不推断风险。 */
    readonly risk?: ProgressRiskAssessment;
    /** 监督器拥有的瞬时生成事实；由 ExecutionSupervisor 评估前注入，不含正文。 */
    readonly generation?: GenerationSupervisionFacts;
}

/**
 * 监督行为函数：根据当前生命周期事件与只读上下文返回受限决定。
 *
 * @remarks
 * 该函数是 Runtime 内部唯一策略入口，不是通用插件系统；只允许返回
 * {@link SupervisionDecision}。抛错或返回被取消、待 Steer、待 Interrupt 淘汰的决定时，
 * Supervisor 按保守 `Continue` 处理，由既有执行路径继续裁决。
 */
export type SupervisionPolicy = (
    event: ExecutionLifecycleEvent,
    context: SupervisionContext,
) => SupervisionDecision | Promise<SupervisionDecision>;

/**
 * 将已提交执行进展压缩为内容无关的监督摘要。
 *
 * @param progress - Runtime 重建的已提交进展。
 * @returns 只含计数、序号与验证时效类别的摘要。
 *
 * @example
 * ```ts
 * const summary = summarizeExecutionProgress(progress);
 * ```
 */
export function summarizeExecutionProgress(progress: ExecutionProgress): SupervisionProgressSummary {
    const acceptance = progress.acceptance ?? [];
    const acceptanceGaps = acceptance.filter((item) => item.assessment === "mandatory"
        && (item.status === "failed" || item.status === "stale" || item.status === "unverified")).length;
    return {
        verification: progress.verification,
        consecutiveReadOnlyTurns: progress.consecutiveReadOnlyTurns,
        criteriaCount: progress.criteria?.length ?? 0,
        requestedCheckCount: progress.requestedChecks?.length ?? 0,
        acceptanceCount: acceptance.length,
        acceptanceGaps,
        ...(progress.evidenceSummary === undefined ? {} : {
            evidenceTotal: progress.evidenceSummary.total,
            evidenceCurrent: progress.evidenceSummary.current,
            evidenceStale: progress.evidenceSummary.stale,
            evidenceUnknown: progress.evidenceSummary.unknown,
        }),
        ...(progress.lastChangeSequence === undefined ? {} : { lastChangeSequence: progress.lastChangeSequence }),
        ...(progress.lastVerificationSequence === undefined ? {} : { lastVerificationSequence: progress.lastVerificationSequence }),
    };
}

/**
 * 默认保守监督策略：正常执行返回 `Continue`，模型失败与截断按恢复规划返回 `Recover` 或 `Stop`。
 *
 * @remarks
 * 默认策略不增加模型调用、不改变工具授权、不写入额外事实。评估上下文提供
 * `requestBudget` 时，请求前压力事件在准入拒绝时返回 `Recommend`，模型请求失败按
 * 派生的真实预算准入判断是否仍可恢复；暂时故障、`timeout` 或上下文窗口重试仅在可
 * 负担时返回 `Recover`，输出截断依据同一纯恢复规划决定重试（`Recover`）或收敛停止
 * （`Stop`）。截断恢复耗尽或策略无法改变时与其他停止复用既有执行错误终态路径，
 * 预算已耗尽或请求预算拒绝时复用既有预算终止路径。普通执行与非模型失败事件保持
 * `Continue`，保证既有模型请求次数与工具执行不变；当进展风险评估达到多信号或明确
 * 失败阈值时，工具批次、请求前、预算压力与完成前事件返回非持久化 `Inform`/`Recommend`
 * 提示，不终止 Run、不设置探索轮次上限，也不降低推理档位。
 *
 * @example
 * ```ts
 * const decision = defaultSupervisionPolicy(event, context);
 * ```
 */
export const defaultSupervisionPolicy: SupervisionPolicy = (event, context) => {
    const requestBudget = context.requestBudget;
    if (event.kind === "BudgetPressure" || event.kind === "BeforeModelRequest") {
        if (requestBudget?.prioritizeVerification || requestBudget?.admission.kind === "deny") {
            return { kind: "Recommend", guidance: "budget_pressure" };
        }
        return progressRiskDecision(context.risk) ?? { kind: "Continue" };
    }
    if (event.kind === "AfterToolBatch" || event.kind === "AfterToolExecution"
        || event.kind === "BeforeCompletion") {
        return progressRiskDecision(context.risk) ?? { kind: "Continue" };
    }
    if (event.kind !== "ModelRequestFailed") return { kind: "Continue" };
    const budgetAvailable = requestBudget === undefined
        ? (context.budget.remainingModelRequests === undefined || context.budget.remainingModelRequests > 0)
            && (context.budget.remainingTimeMs === undefined || context.budget.remainingTimeMs > 0)
        : requestBudget.admission.kind === "admit";
    if (event.failureKind === "output_truncated") {
        const previousTermination = truncationKindOf(context.generation?.previousTermination);
        const plan = event.recoveryPlan ?? planTruncationRecovery({
            termination: classifyTruncationTermination(event.outputKind),
            ...(previousTermination === undefined ? {} : { previousTermination }),
            attemptsStarted: event.attempt,
            budgetAvailable,
            requestIdentified: event.modelCallId !== undefined,
        });
        if (plan.retryable && event.willRetry) return { kind: "Recover", reason: "output_truncation" };
        if (plan.reason === "budget_unavailable" && requestBudget?.admission.kind === "deny") {
            return { kind: "Stop", reason: generationBudgetStopReason(requestBudget.admission.reason) };
        }
        if (plan.reason === "budget_unavailable") return { kind: "Stop" };
        return { kind: "Stop", reason: "output_truncation" };
    }
    if ((event.failureKind === "transient" || event.failureKind === "timeout"
        || event.failureKind === "context_window") && event.willRetry) {
        if (requestBudget?.admission.kind === "deny") {
            return { kind: "Stop", reason: generationBudgetStopReason(requestBudget.admission.reason) };
        }
        return { kind: "Recover", reason: "model_failure" };
    }
    return { kind: "Continue" };
};

function progressRiskDecision(risk: ProgressRiskAssessment | undefined): SupervisionDecision | undefined {
    if (risk === undefined || risk.intervention === "none") return undefined;
    const kind = risk.intervention === "recommend" ? "Recommend" as const : "Inform" as const;
    const guidance = riskGuidance(risk);
    return guidance === undefined ? { kind } : { kind, guidance };
}

function riskGuidance(risk: ProgressRiskAssessment): SupervisionGuidance {
    const codes = new Set(risk.signals.map((signal) => signal.code));
    if (codes.has("missing_deliverable")) return "completion";
    if (codes.has("repeated_failure")) return "tool_failure";
    if (codes.has("verification_debt") || codes.has("regression")) return "unresolved_checks";
    if (codes.has("budget_pressure")) return "budget_pressure";
    return "progress_risk";
}

function truncationKindOf(termination: string | undefined): GenerationTruncationKind | undefined {
    switch (termination) {
        case "reasoning_truncated":
        case "tool_arguments_truncated":
        case "text_truncated":
        case "unknown_truncated":
            return termination;
        default:
            return undefined;
    }
}

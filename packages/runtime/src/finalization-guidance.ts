import type { AcceptanceProgressCondition } from "./acceptance-ledger";
import type {
    DeliveryStatus,
    Goal,
    RunEndStatus,
    RunFinalization,
    RunFinalizationDeliverable,
    RunFinalizationReason,
} from "./domain";
import type { ExecutionBudgetSnapshot } from "./execution-budget";
import type { ExecutionProgress } from "./execution-progress";
import type { GenerationBudgetAllocation } from "./generation-budget";

const MAX_GUIDANCE_ITEMS = 4;
const MAX_LABEL = 96;
const MAX_PATH = 160;
const MAX_CODE = 80;
const MAX_SUMMARY = 240;
const MAX_ACTION_ID = 256;
const MAX_TOOL_ID = 128;

type UnmetAcceptanceStatus = Exclude<AcceptanceProgressCondition["status"], "passed">;

/** 提前收尾提示中的一条未满足条件摘要。 */
interface FinalizationUnmetItem {
    readonly label: string;
    readonly status: UnmetAcceptanceStatus;
}

/**
 * 预算或资源紧张时投影给 Decide 的提前收尾客观事实。
 *
 * @remarks
 * 只在预算/资源压力存在时由当前已提交进展、预算快照与请求级预算派生；预算未知或
 * 充裕时省略。字段只含有界计数、状态、至多 4 条安全路径或短标签与恢复/收尾优先
 * 提示，不包含文件正文、命令输出或模型推理。`priority` 固定为
 * `verify_and_preserve`，指导模型优先完成关键验证并保留已有交付物，可继续修复、
 * 验证或给出准确的部分最终答复，但不强制停止、不改变预算策略、推理档位、输出
 * 上限或模型调用次数。缺少进展评估时不补造交付物或验证状态。
 *
 * @example
 * ```ts
 * const guidance: FinalizationGuidance = {
 *     priority: "verify_and_preserve",
 *     remainingTimeMs: 5_000,
 *     estimatedRemainingRequests: 1,
 *     deliverables: { requirement: "required", status: "present", count: 1, paths: ["src/app.ts"] },
 *     verification: {
 *         status: "failed",
 *         unresolvedChecks: 1,
 *         unmetAcceptance: 1,
 *         unmetConditions: [{ label: "npm test", status: "failed" }],
 *     },
 * };
 * ```
 */
export interface FinalizationGuidance {
    /** 收尾优先级提示；模型仍自主决定继续、验证或结束。 */
    readonly priority: "verify_and_preserve";
    /** 当前 Run 剩余活跃执行时间（毫秒）；未配置时间上限时省略。 */
    readonly remainingTimeMs?: number;
    /** 按最近请求耗时与余量估算的请求数；尚无样本或不可推导时省略。 */
    readonly estimatedRemainingRequests?: number;
    /** 当前已提交交付物存在性与有界安全路径；未派生进展评估时省略。 */
    readonly deliverables?: {
        readonly requirement: "required" | "not_required" | "unknown";
        readonly status: "present" | "missing" | "not_required" | "unknown";
        /** 当前仍存在的已提交交付物数量。 */
        readonly count: number;
        /** 至多 4 条截断后的相对交付物路径；未知或不存在时省略。 */
        readonly paths?: readonly string[];
    };
    /** 验证状态与未满足必需验收缺口；未派生进展评估时省略。 */
    readonly verification?: {
        readonly status: "passed" | "failed" | "stale" | "unknown";
        /** 仍需复核的条件与请求检查数量。 */
        readonly unresolvedChecks: number;
        /** 活跃必需但未通过的验收条件数量。 */
        readonly unmetAcceptance: number;
        /** 至多 4 条未满足必需条件标签与状态；全部通过时省略。 */
        readonly unmetConditions?: readonly {
            readonly label: string;
            readonly status: UnmetAcceptanceStatus;
        }[];
    };
}

/**
 * 提前收尾提示的只读输入。
 *
 * @remarks
 * 所有字段均来自当前 Run 已提交事实的派生结果；调用方提供 `deliverables` 时只使用
 * 其中至多 4 条路径，缺失时不补造路径。`progress.risk` 若已含 `budget_pressure`
 * 信号也会触发提示。
 *
 * @example
 * ```ts
 * const input: FinalizationGuidanceInput = {
 *     progress,
 *     budget: deriveExecutionBudgetSnapshot(policy, usage),
 *     requestBudget: planGenerationBudget({ policy, usage, progress: gaps }),
 *     deliverables: collectRunDeliverables(goal.state.run, events),
 * };
 * ```
 */
export interface FinalizationGuidanceInput {
    /** 当前 Decide 已重建的进展；缺少 assessment 时不投影交付物与验证摘要。 */
    readonly progress?: ExecutionProgress;
    /** 当前 Run 的统一执行预算快照；省略时不按预算维度判断压力。 */
    readonly budget?: ExecutionBudgetSnapshot;
    /** 当前请求级生成预算分配；用于准入拒绝与保留后可用时间压力判断。 */
    readonly requestBudget?: GenerationBudgetAllocation;
    /** 从当前 Run 已提交事件派生的有界交付物；仅用于提供至多 4 条安全路径。 */
    readonly deliverables?: readonly RunFinalizationDeliverable[];
}

/**
 * 最新已归档终态 Run 的有界恢复简报。
 *
 * @remarks
 * 只从 `GoalState.completedRuns` 中最新携带 `finalization` 的归档记录派生，不读取
 * 当前 Run 的 `finalization`，也不持久化；同一 Run 的等待、审批或模型修复恢复不
 * 携带已清除的旧终结报告。字段复用终结报告的有界结果：交付状态、终态与终止原因、
 * 交付物计数与至多 4 条安全路径、未满足必需条件计数与至多 4 条短标签、最近失败
 * 摘要和恢复提示。它描述先前归档 Run 而非当前交付状态；当前 Run 的剩余预算、进展、
 * 验收与证据仍由 Working Context 的 `execution` 与 `progress` 独立提供，并按当前
 * Run 的策略重新计算。
 *
 * @example
 * ```ts
 * const briefing: ResumeBriefing = {
 *     deliveryStatus: "partially_verified",
 *     outcome: "failed",
 *     terminationReason: "time_limit_exceeded",
 *     deliverables: { count: 1, paths: ["src/app.ts"] },
 *     unmetAcceptance: { count: 1, items: [{ label: "npm test", status: "unverified" }] },
 * };
 * ```
 */
export interface ResumeBriefing {
    /** 先前归档 Run 由已提交证据派生的交付状态。 */
    readonly deliveryStatus: DeliveryStatus;
    /** 先前归档 Run 的终态。 */
    readonly outcome: RunEndStatus;
    /** 先前归档 Run 的规范化终止原因。 */
    readonly terminationReason: RunFinalizationReason;
    /** 终止错误或预算编码；成功完成时省略。 */
    readonly stopCode?: string;
    /** 先前归档 Run 的已提交交付物摘要。 */
    readonly deliverables: {
        /** 先前归档终结报告的交付物总数（至多 16）。 */
        readonly count: number;
        /** 至多 4 条截断后的安全路径；不存在时省略。 */
        readonly paths?: readonly string[];
    };
    /** 先前归档 Run 未满足的必需验收条件摘要。 */
    readonly unmetAcceptance: {
        /** 未满足必需条件的总数（至多 16）。 */
        readonly count: number;
        /** 至多 4 条短标签与状态；没有未满足项时省略。 */
        readonly items?: readonly {
            readonly label: string;
            readonly status: "failed" | "stale" | "unverified" | "unverifiable";
        }[];
    };
    /** 先前归档 Run 的最近失败摘要；没有失败事实时省略。 */
    readonly failure?: {
        readonly code: string;
        readonly summary: string;
    };
    /** 存在可恢复性或未知结果提示时携带的归档恢复事实。 */
    readonly recovery?: {
        readonly modelStageRetryable: boolean;
        readonly unknownActionOutcome: boolean;
        readonly pendingAction?: {
            readonly actionId: string;
            readonly toolId: string;
        };
    };
}

function boundedLabel(value: string, limit: number): string | undefined {
    const normalized = value.trim().replace(/\s+/gu, " ");
    if (normalized.length === 0) return undefined;
    return normalized.length > limit ? normalized.slice(0, limit) : normalized;
}

function boundedPath(value: string): string | undefined {
    const trimmed = value.trim();
    if (trimmed.length === 0) return undefined;
    return trimmed.length > MAX_PATH ? trimmed.slice(0, MAX_PATH) : trimmed;
}

function boundedPaths(deliverables: readonly { readonly path: string }[] | undefined): readonly string[] {
    const paths: string[] = [];
    for (const deliverable of deliverables ?? []) {
        const path = boundedPath(deliverable.path);
        if (path === undefined || paths.includes(path)) continue;
        paths.push(path);
        if (paths.length >= MAX_GUIDANCE_ITEMS) break;
    }
    return paths;
}

function unmetFromProgress(progress: ExecutionProgress | undefined): readonly FinalizationUnmetItem[] {
    const items: FinalizationUnmetItem[] = [];
    for (const condition of progress?.acceptance ?? []) {
        if (condition.assessment !== "mandatory" || condition.status === "passed") continue;
        const label = boundedLabel(condition.label, MAX_LABEL);
        if (label === undefined) continue;
        items.push({ label, status: condition.status });
    }
    return items;
}

function hasBudgetPressure(input: FinalizationGuidanceInput): boolean {
    const { budget, requestBudget, progress } = input;
    if (budget?.prioritizeVerification === true) return true;
    if (requestBudget?.prioritizeVerification === true) return true;
    if (requestBudget?.admission.kind === "deny") return true;
    const available = requestBudget?.availableGenerationTimeMs;
    const average = budget?.recentAverageRequestMs;
    if (available !== undefined && average !== undefined && available >= 0 && average > 0
        && Math.floor(available / average) <= 2) {
        return true;
    }
    return progress?.risk?.signals.some((signal) => signal.code === "budget_pressure") === true;
}

/**
 * 从当前已提交进展、预算与交付物派生提前收尾提示。
 *
 * @remarks
 * 仅当存在预算/资源压力时返回：统一预算快照或请求级预算的
 * `prioritizeVerification` 为真、请求级准入拒绝、扣除保留后的可用生成时间按最近
 * 请求均值估算至多容纳两个请求，或进展风险已含 `budget_pressure`。预算未知或充裕
 * 时返回 `undefined`，不伪造剩余量或零值。返回值为纯函数、确定性、内容无关且有界。
 *
 * @param input - 当前 Decide 的进展、预算快照、请求级分配与已派生交付物。
 * @returns 压力存在时的客观收尾事实；否则返回 `undefined`。
 * @example
 * ```ts
 * const guidance = deriveFinalizationGuidance({ progress, budget, requestBudget, deliverables });
 * if (guidance !== undefined) console.log(guidance.priority);
 * ```
 */
export function deriveFinalizationGuidance(input: FinalizationGuidanceInput): FinalizationGuidance | undefined {
    if (!hasBudgetPressure(input)) return undefined;
    const progress = input.progress;
    const assessment = progress?.assessment;
    const unmet = unmetFromProgress(progress);
    const paths = boundedPaths(input.deliverables);
    const deliverables = assessment === undefined
        ? undefined
        : {
            requirement: assessment.deliverables.requirement,
            status: assessment.deliverables.status,
            count: Math.max(assessment.deliverables.presentPaths, input.deliverables?.length ?? 0),
            ...(paths.length === 0 ? {} : { paths }),
        };
    const verification = assessment === undefined
        ? undefined
        : {
            status: assessment.verification.status,
            unresolvedChecks: assessment.verification.unresolvedChecks,
            unmetAcceptance: unmet.length,
            ...(unmet.length === 0 ? {} : { unmetConditions: unmet.slice(0, MAX_GUIDANCE_ITEMS) }),
        };
    return {
        priority: "verify_and_preserve",
        ...(input.budget?.remainingTimeMs === undefined ? {} : { remainingTimeMs: input.budget.remainingTimeMs }),
        ...(input.budget?.estimatedRemainingRequests === undefined
            ? {}
            : { estimatedRemainingRequests: input.budget.estimatedRemainingRequests }),
        ...(deliverables === undefined ? {} : { deliverables }),
        ...(verification === undefined ? {} : { verification }),
    };
}

function archivedFinalization(goal: Goal): RunFinalization | undefined {
    const records = goal.state.completedRuns ?? [];
    for (let index = records.length - 1; index >= 0; index -= 1) {
        const finalization = records[index]!.finalization;
        if (finalization !== undefined) return finalization;
    }
    return undefined;
}

/**
 * 从 Goal 已归档 Run 派生恢复简报。
 *
 * @remarks
 * 只读取 `completedRuns` 中最新携带 `finalization` 的归档记录，不读取当前 Run 的
 * `finalization` 或模型消息；没有归档终结报告时返回 `undefined`。输出不持久化，
 * 每次恢复按同一快照确定性重建；路径、标签、失败摘要与 Action 身份均复用终结报告
 * 的有界值并再次截断到恢复投影上限，至多保留 4 条路径或条件。数组与对象不修改输入。
 *
 * @param goal - 当前 Goal 快照；读取其 `state.completedRuns`。
 * @returns 最新归档终结的有界恢复简报；不存在时返回 `undefined`。
 * @example
 * ```ts
 * const briefing = deriveResumeBriefing(goal);
 * if (briefing !== undefined) console.log(briefing.deliveryStatus);
 * ```
 */
export function deriveResumeBriefing(goal: Goal): ResumeBriefing | undefined {
    const finalization = archivedFinalization(goal);
    if (finalization === undefined) return undefined;
    const paths = boundedPaths(finalization.deliverables);
    const unmetItems: {
        readonly label: string;
        readonly status: "failed" | "stale" | "unverified" | "unverifiable";
    }[] = [];
    for (const condition of finalization.unmetConditions) {
        const label = boundedLabel(condition.label, MAX_LABEL);
        if (label === undefined) continue;
        unmetItems.push({ label, status: condition.status });
        if (unmetItems.length >= MAX_GUIDANCE_ITEMS) break;
    }
    const stopCode = finalization.stopCode === undefined ? undefined : boundedLabel(finalization.stopCode, MAX_CODE);
    const failureCode = finalization.failure === undefined ? undefined : boundedLabel(finalization.failure.code, MAX_CODE);
    const failureSummary = finalization.failure === undefined ? undefined : boundedLabel(finalization.failure.summary, MAX_SUMMARY);
    const failure = failureCode === undefined || failureSummary === undefined
        ? undefined
        : { code: failureCode, summary: failureSummary };
    const pending = finalization.recovery.pendingAction;
    const pendingAction = pending === undefined
        ? undefined
        : {
            actionId: boundedLabel(pending.actionId, MAX_ACTION_ID) ?? "",
            toolId: boundedLabel(pending.toolId, MAX_TOOL_ID) ?? "",
        };
    const recovery = finalization.recovery.modelStageRetryable
        || finalization.recovery.unknownActionOutcome
        || pendingAction !== undefined
        ? {
            modelStageRetryable: finalization.recovery.modelStageRetryable,
            unknownActionOutcome: finalization.recovery.unknownActionOutcome,
            ...(pendingAction === undefined || pendingAction.actionId.length === 0 || pendingAction.toolId.length === 0
                ? {}
                : { pendingAction }),
        }
        : undefined;
    return {
        deliveryStatus: finalization.deliveryStatus,
        outcome: finalization.status,
        terminationReason: finalization.terminationReason,
        ...(stopCode === undefined ? {} : { stopCode }),
        deliverables: {
            count: finalization.deliverables.length,
            ...(paths.length === 0 ? {} : { paths }),
        },
        unmetAcceptance: {
            count: finalization.unmetConditions.length,
            ...(unmetItems.length === 0 ? {} : { items: unmetItems }),
        },
        ...(failure === undefined ? {} : { failure }),
        ...(recovery === undefined ? {} : { recovery }),
    };
}

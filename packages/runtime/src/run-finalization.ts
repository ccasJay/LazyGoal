import type { AcceptanceLedger, AcceptanceConditionKind, AcceptanceConditionStatus, AcceptanceSource } from "./acceptance-ledger";
import { buildAcceptanceLedger } from "./acceptance-ledger";
import { collectCommittedDeliverables } from "./progress-assessment";
import type {
    DeliveryStatus,
    Goal,
    RunEndStatus,
    RunFinalization,
    RunFinalizationDeliverable,
    RunFinalizationEvidenceProofKind,
    RunFinalizationEvidenceRef,
    RunFinalizationFailure,
    RunFinalizationReason,
    RunFinalizationRecovery,
    RunFinalizationUnmetCondition,
    RunState,
} from "./domain";
import { isRunEnded } from "./domain";
import type { TrajectoryEvent } from "./trajectory";
import type { VerificationEvidenceRecord } from "./verification-evidence";

const MAX_DELIVERABLES = 16;
const MAX_EVIDENCE = 16;
const MAX_UNMET_CONDITIONS = 16;
const MAX_PATH = 512;
const MAX_ID = 96;
const MAX_LABEL = 96;
const MAX_CODE = 80;
const MAX_SUMMARY = 240;
const MAX_ACTION_ID = 256;
const MAX_TOOL_ID = 128;
const SHA256_DIGEST = /^(?:sha256:)?[0-9a-f]{64}$/u;
const SUBSTANTIVE_PROOF_KINDS: ReadonlySet<RunFinalizationEvidenceProofKind> = new Set([
    "test_result",
    "behavior_result",
    "artifact_exists",
    "artifact_content",
    "numeric_metric",
]);

/**
 * 已由只读证据提取得到的验收账本与验证记录。
 *
 * @remarks
 * 调用方从同一 Goal 的已提交事实与可选只读工作区核验中构建该快照；缺省时终结
 * 推导只使用 Goal 快照中的需求与阶段条件，并把验证状态保持为未验证/未知。
 *
 * @example
 * ```ts
 * const evidence: RunFinalizationEvidence = {
 *     ledger,
 *     verificationEvidence: report.verificationEvidence,
 * };
 * ```
 */
export interface RunFinalizationEvidence {
    readonly ledger: AcceptanceLedger;
    readonly verificationEvidence?: readonly VerificationEvidenceRecord[];
}

/**
 * 调用方为终结路径提供的规范化原因与诊断摘要。
 *
 * @remarks
 * 摘要只作为有界错误描述保存，不参与交付状态派生；原因与 Run 终态不兼容时
 * 回退到从已提交状态推导的规范化原因。
 *
 * @example
 * ```ts
 * const termination: RunFinalizationTerminationHint = {
 *     reason: "execution_error",
 *     code: "TOOL_EXECUTION_ERROR",
 *     summary: "Tool failed",
 * };
 * ```
 */
export interface RunFinalizationTerminationHint {
    readonly reason?: RunFinalizationReason;
    readonly code?: string;
    readonly summary?: string;
}

/**
 * 终结报告推导的只读输入。
 *
 * @remarks
 * `events` 应为当前 Run 在终结提交前已提交的事实；`deriveRunFinalization` 会按
 * Goal/Run 身份与序号筛选。`goal` 必须已是终态，等待状态不生成终结报告。
 *
 * @example
 * ```ts
 * const finalization = deriveRunFinalization({ goal, events, evidence });
 * ```
 */
export interface RunFinalizationInput {
    readonly goal: Goal;
    readonly events?: readonly Readonly<TrajectoryEvent>[];
    readonly evidence?: RunFinalizationEvidence;
    readonly termination?: RunFinalizationTerminationHint;
}

function boundedText(value: string | undefined, limit: number): string | undefined {
    if (value === undefined) return undefined;
    const normalized = value.trim().replace(/\s+/gu, " ");
    if (normalized.length === 0) return undefined;
    return normalized.length > limit ? normalized.slice(0, limit) : normalized;
}

function pathCompare(left: string, right: string): number {
    return left < right ? -1 : left > right ? 1 : 0;
}

function reasonCompatible(status: RunEndStatus, reason: RunFinalizationReason): boolean {
    if (status === "completed") return reason === "completed" || reason === "spec_completed";
    if (status === "failed") {
        return reason === "agent_failed"
            || reason === "execution_error"
            || reason === "max_steps_exceeded"
            || reason === "max_model_requests_exceeded"
            || reason === "time_limit_exceeded";
    }
    return reason === "user_interrupt" || reason === "blocked_run_settled" || reason === "cancelled";
}

function deliveryCompatible(status: RunEndStatus, delivery: DeliveryStatus): boolean {
    if (status === "completed") {
        return delivery === "verified" || delivery === "partially_verified" || delivery === "unverified";
    }
    if (status === "failed") {
        return delivery === "partial" || delivery === "unverified" || delivery === "unknown";
    }
    return delivery === "partial" || delivery === "unknown";
}

function budgetCode(reason: RunFinalizationReason): string | undefined {
    if (reason === "max_steps_exceeded") return "MAX_STEPS_EXCEEDED";
    if (reason === "max_model_requests_exceeded") return "MAX_MODEL_REQUESTS_EXCEEDED";
    if (reason === "time_limit_exceeded") return "EXECUTION_TIME_LIMIT_EXCEEDED";
    return undefined;
}

function budgetSummary(reason: RunFinalizationReason): string | undefined {
    if (reason === "max_steps_exceeded") return "The configured maximum step count was exceeded.";
    if (reason === "max_model_requests_exceeded") return "The configured maximum model request count was exceeded.";
    if (reason === "time_limit_exceeded") return "The configured execution time budget was exceeded.";
    return undefined;
}

function defaultTermination(run: RunState): { readonly reason: RunFinalizationReason; readonly code?: string; readonly summary?: string } {
    if (run.status === "completed") {
        return { reason: run.specArtifact !== undefined || run.purpose === "spec" ? "spec_completed" : "completed" };
    }
    if (run.status === "failed") {
        if (run.stopReason !== undefined) {
            if (run.stopReason.kind === "execution_error") {
                return {
                    reason: "execution_error",
                    code: run.stopReason.code,
                    summary: boundedText(run.stopReason.message, MAX_SUMMARY) ?? "Execution failed.",
                };
            }
            const code = budgetCode(run.stopReason.kind);
            const summary = budgetSummary(run.stopReason.kind);
            return {
                reason: run.stopReason.kind,
                ...(code === undefined ? {} : { code }),
                ...(summary === undefined ? {} : { summary }),
            };
        }
        const failedDecision = run.lastStep?.kind === "decision" && run.lastStep.result.kind === "fail"
            ? run.lastStep.result
            : undefined;
        return {
            reason: "agent_failed",
            code: "AGENT_DECISION_FAILED",
            summary: boundedText(failedDecision?.error, MAX_SUMMARY) ?? "Agent reported failure.",
        };
    }
    if (run.interruption?.status === "finished") {
        return { reason: "user_interrupt", code: "USER_INTERRUPT", summary: "Run interrupted by the user." };
    }
    return { reason: "cancelled", code: "CANCELLED", summary: "Run cancelled." };
}

function resolveTermination(
    run: RunState,
    hint: RunFinalizationTerminationHint | undefined,
): {
    readonly reason: RunFinalizationReason;
    readonly code?: string;
    readonly summary?: string;
} {
    const fallback = defaultTermination(run);
    if (!isRunEnded(run.status)) return fallback;
    if (run.status === "completed" && hint?.reason === undefined) return fallback;
    if (run.status === "completed") {
        return { reason: hint?.reason !== undefined && reasonCompatible("completed", hint.reason) ? hint.reason : fallback.reason };
    }
    const reason = hint?.reason !== undefined && reasonCompatible(run.status, hint.reason)
        ? hint.reason
        : fallback.reason;
    const code = boundedText(hint?.code ?? fallback.code, MAX_CODE);
    const summary = boundedText(hint?.summary ?? fallback.summary, MAX_SUMMARY);
    return {
        reason,
        ...(code === undefined ? {} : { code }),
        ...(summary === undefined ? {} : { summary }),
    };
}

function emptyLedger(goal: Goal): AcceptanceLedger {
    return {
        goalId: goal.id,
        currentRunId: goal.state.run.id,
        conditions: [],
        revisions: [],
        evidence: [],
        links: [],
        projectDiscovery: { status: "unavailable", candidateCount: 0 },
        historyPartial: false,
        truncated: false,
    };
}

function buildFallbackLedger(goal: Goal): AcceptanceLedger {
    const runIds = [...(goal.state.completedRuns ?? []).map((record) => record.runId), goal.state.run.id];
    const runOrder = new Map(runIds.map((runId, index) => [runId, index + 1] as const));
    try {
        return buildAcceptanceLedger({ goal, checks: [], runOrder });
    } catch {
        return emptyLedger(goal);
    }
}

/**
 * 从已提交事件与 Run 产物派生有界、内容无关的交付物引用。
 *
 * @remarks
 * 复用统一交付物归因规则，只承认可归因精确文件引用或完整工作区增量；生成、临时、
 * 部分、不确定、并发与聚合变化被排除。`limit` 被限制在 0 至 16；存在 `specArtifact`
 * 时附加 `spec.md` 并占用同一上限。结果按路径排序，不读取文件正文。
 *
 * @param run - 需要读取 `specArtifact` 的 Run 状态片段。
 * @param events - 同一 Run 的已提交事件。
 * @param limit - 最多返回的交付物数量，默认 16。
 * @returns 去重、按路径排序并限制数量的交付物引用。
 * @example
 * ```ts
 * const deliverables = collectRunDeliverables(goal.state.run, committedEvents, 4);
 * ```
 */
export function collectRunDeliverables(
    run: Pick<RunState, "specArtifact">,
    events: readonly Readonly<TrajectoryEvent>[],
    limit = MAX_DELIVERABLES,
): readonly RunFinalizationDeliverable[] {
    const bound = Math.max(0, Math.min(MAX_DELIVERABLES, Math.trunc(limit)));
    if (bound === 0) return [];
    const eventLimit = run.specArtifact === undefined ? bound : bound - 1;
    const collected = eventLimit === 0 ? [] : collectCommittedDeliverables(events, eventLimit);
    const byPath = new Map<string, RunFinalizationDeliverable>();
    for (const item of collected) {
        if (item.path.length === 0 || item.path.length > MAX_PATH) continue;
        if (item.digest !== undefined && !SHA256_DIGEST.test(item.digest)) continue;
        byPath.set(item.path, {
            path: item.path,
            kind: item.kind,
            ...(item.digest === undefined ? {} : { digest: item.digest }),
            ...(item.evidenceSequence > 0 ? { sequence: item.evidenceSequence } : {}),
        });
    }
    if (run.specArtifact !== undefined && bound > 0) {
        const digest = SHA256_DIGEST.test(run.specArtifact.digest) ? run.specArtifact.digest : undefined;
        byPath.set("spec.md", {
            path: "spec.md",
            kind: "artifact",
            ...(digest === undefined ? {} : { digest }),
        });
    }
    return [...byPath.values()]
        .sort((left, right) => pathCompare(left.path, right.path))
        .slice(0, bound);
}

function objectiveEvidence(records: readonly VerificationEvidenceRecord[] | undefined): readonly VerificationEvidenceRecord[] {
    if (records === undefined) return [];
    return records
        .filter((record) => record.proofKind !== "model_association" && record.provenance !== "model_suggestion")
        .sort((left, right) =>
            left.runNumber - right.runNumber
            || left.sequence - right.sequence
            || left.id.localeCompare(right.id));
}

function deriveEvidenceRefs(records: readonly VerificationEvidenceRecord[]): readonly RunFinalizationEvidenceRef[] {
    return records.slice(-MAX_EVIDENCE).map((record) => ({
        id: record.id.slice(0, MAX_ID),
        proofKind: record.proofKind as RunFinalizationEvidenceProofKind,
        status: record.status,
        freshness: record.freshness,
        sequence: Number.isSafeInteger(record.sequence) ? Math.max(0, record.sequence) : 0,
    }));
}

function deriveUnmetConditions(ledger: AcceptanceLedger): readonly RunFinalizationUnmetCondition[] {
    return ledger.conditions
        .filter((condition) =>
            condition.active
            && condition.assessment === "mandatory"
            && condition.status !== "passed"
            && condition.status !== "cancelled"
            && condition.status !== "superseded")
        .slice(0, MAX_UNMET_CONDITIONS)
        .map((condition) => ({
            id: condition.id.slice(0, MAX_ID),
            source: condition.source as AcceptanceSource,
            kind: condition.kind as AcceptanceConditionKind,
            status: condition.status as Exclude<AcceptanceConditionStatus, "passed" | "cancelled" | "superseded">,
            label: boundedText(condition.label, MAX_LABEL) ?? condition.id.slice(0, MAX_LABEL),
            revision: Number.isSafeInteger(condition.revision) && condition.revision > 0 ? condition.revision : 1,
        }));
}

function latestToolFailure(goal: Goal, events: readonly Readonly<TrajectoryEvent>[]): RunFinalizationFailure | undefined {
    for (let index = events.length - 1; index >= 0; index -= 1) {
        const event = events[index]!;
        if (event.eventType !== "tool_finished") continue;
        const observation = event.payload.observation;
        if (observation.kind !== "failure") continue;
        const code = boundedText(observation.code, MAX_CODE) ?? "TOOL_FAILED";
        const summary = boundedText(observation.message, MAX_SUMMARY) ?? "Tool execution failed.";
        return {
            code,
            summary,
            ...(event.sequence > 0 && event.goalId === goal.id && event.runId === goal.state.run.id
                ? { sequence: event.sequence }
                : {}),
        };
    }
    return undefined;
}

function deriveFailure(
    goal: Goal,
    events: readonly Readonly<TrajectoryEvent>[],
    termination: { readonly reason: RunFinalizationReason; readonly code?: string; readonly summary?: string },
): RunFinalizationFailure | undefined {
    const run = goal.state.run;
    if (run.status === "failed") {
        const code = boundedText(termination.code ?? "RUN_FAILED", MAX_CODE) ?? "RUN_FAILED";
        const summary = boundedText(termination.summary ?? "Run failed.", MAX_SUMMARY) ?? "Run failed.";
        return { code, summary };
    }
    if (run.status === "cancelled" && run.interruption?.outcomeUnknown === true) {
        return {
            code: "TOOL_INTERRUPTED_OUTCOME_UNKNOWN",
            summary: "A started Tool was interrupted and its external effect is unknown.",
        };
    }
    return latestToolFailure(goal, events);
}

function deriveRecovery(run: RunState): RunFinalizationRecovery {
    const pending = run.pendingAction?.status === "outcome_unknown" ? run.pendingAction.action : undefined;
    const actionId = pending === undefined ? undefined : boundedText(pending.actionId, MAX_ACTION_ID);
    const toolId = pending === undefined ? undefined : boundedText(pending.toolId, MAX_TOOL_ID);
    return {
        modelStageRetryable: run.status === "failed"
            && run.stopReason?.kind === "execution_error"
            && run.stopReason.code === "MODEL_REQUEST_FAILED"
            && run.pendingAction === undefined
            && run.architectureProposalDismissed !== true,
        unknownActionOutcome: pending !== undefined || run.interruption?.outcomeUnknown === true,
        ...(actionId !== undefined && toolId !== undefined
            ? { pendingAction: { actionId, toolId } }
            : {}),
    };
}

function deriveDeliveryStatus(
    run: RunState,
    ledger: AcceptanceLedger,
    records: readonly VerificationEvidenceRecord[],
    deliverables: readonly RunFinalizationDeliverable[],
): DeliveryStatus {
    const required = ledger.conditions.filter((condition) =>
        condition.active
        && condition.assessment === "mandatory"
        && condition.status !== "cancelled"
        && condition.status !== "superseded");
    const passedRequired = required.filter((condition) => condition.status === "passed");
    const substantivePassed = records.filter((record) =>
        record.status === "passed"
        && record.freshness === "current"
        && SUBSTANTIVE_PROOF_KINDS.has(record.proofKind as RunFinalizationEvidenceProofKind));
    const hasCommittedWork = deliverables.length > 0
        || records.some((record) => record.status === "passed" || record.status === "failed");
    if (run.status === "completed") {
        if (passedRequired.length > 0 && passedRequired.length === required.length && substantivePassed.length > 0) {
            return "verified";
        }
        if (passedRequired.length > 0 || substantivePassed.length > 0) return "partially_verified";
        return "unverified";
    }
    if (run.status === "cancelled") {
        return hasCommittedWork ? "partial" : "unknown";
    }
    if (hasCommittedWork) return "partial";
    if (required.length > 0 || records.length > 0) return "unverified";
    return "unknown";
}

/**
 * 从已提交事实确定性派生终态 Run 的终结报告。
 *
 * @remarks
 * 只读取已提交事件、验收账本与验证证据，不调用模型、工具或文件系统，也不写入
 * 状态。`deliveryStatus` 的规则保持证据约束：正常完成只有在全部活跃必需要求
 * 通过且存在当前有效实质证据时才为 `verified`；仅编译/执行通过或模型自述不会
 * 升级；失败或取消存在已提交交付物/证据时为 `partial`，没有任何可判断事实时
 * 为 `unknown`（存在未验证条件或证据记录时为 `unverified`）。输入非终态时抛出
 * Error，等待状态不会生成终结报告。
 *
 * @param input - 终态 Goal、当前 Run 已提交事件与可选证据快照。
 * @returns 有界、内容无关且确定性的终结报告。
 * @throws 当 Goal 当前 Run 不是 `completed`、`failed` 或 `cancelled` 时抛出 Error。
 * @example
 * ```ts
 * const finalization = deriveRunFinalization({ goal, events, evidence });
 * console.log(finalization.deliveryStatus);
 * ```
 */
export function deriveRunFinalization(input: RunFinalizationInput): RunFinalization {
    const goal = input.goal;
    const run = goal.state.run;
    if (!isRunEnded(run.status)) {
        throw new Error("Run finalization requires a terminal Run");
    }
    const events = (input.events ?? [])
        .filter((event) => event.goalId === goal.id && event.runId === run.id)
        .sort((left, right) => left.sequence - right.sequence);
    const ledger = input.evidence?.ledger ?? buildFallbackLedger(goal);
    const records = objectiveEvidence(input.evidence?.verificationEvidence);
    const termination = resolveTermination(run, input.termination);
    const deliverables = collectRunDeliverables(run, events);
    const unmetConditions = deriveUnmetConditions(ledger);
    const evidence = deriveEvidenceRefs(records);
    const deliveryStatus = deriveDeliveryStatus(run, ledger, records, deliverables);
    if (!deliveryCompatible(run.status, deliveryStatus)) {
        // 推导规则与存储不变量共享同一矩阵；此分支只防止未来扩展产生不可持久化组合。
        throw new Error("Run finalization delivery status is incompatible with the Run status");
    }
    const failure = deriveFailure(goal, events, termination);
    const stopCode = boundedText(termination.code, MAX_CODE);
    const stopSummary = boundedText(termination.summary, MAX_SUMMARY);
    return {
        status: run.status,
        terminationReason: termination.reason,
        ...(stopCode === undefined ? {} : { stopCode }),
        ...(stopSummary === undefined ? {} : { stopSummary }),
        deliveryStatus,
        deliverables,
        evidence,
        unmetConditions,
        ...(failure === undefined ? {} : { failure }),
        recovery: deriveRecovery(run),
    };
}

import { isRequirementMessage } from "./acceptance";
import { readGoalVerificationRequests } from "./goal-verification";
import { createHash } from "node:crypto";
import type { Goal } from "./domain";
import type { CommittedEvidenceIndex } from "./evidence-gate";
import type { ExecutionBudgetSnapshot } from "./execution-budget";
import type { ExecutionProgress } from "./execution-progress";
import { createRuntimeFeedback } from "./runtime-feedback";

function needsReview(item: NonNullable<ExecutionProgress["criteria"]>[number]) {
    if (item.status === "failed" || item.status === "stale") return true;
    return item.source === "user" && item.status === "unverified" && item.sequence === undefined;
}

function unresolvedCheck(item: NonNullable<ExecutionProgress["requestedChecks"]>[number]) {
    return ["failed", "stale", "partial"].includes(item.status) || item.reason === "not_run";
}

function requestedCheckLabel(item: NonNullable<ExecutionProgress["requestedChecks"]>[number]): string {
    return item.scopes.length === 0 ? "Run tests"
        : item.scopes.length === 1 && item.scopes[0] === "." ? "node --test"
            : `node --test ${item.scopes.join(" ")}`;
}

function unresolvedRequests(progress: ExecutionProgress) {
    const legacy = progress.requestedChecks?.filter(unresolvedCheck) ?? [];
    if (!progress.acceptance?.length) return legacy;
    return legacy.filter((item) => !progress.acceptance?.some((condition) =>
        condition.source === "user" && condition.label === requestedCheckLabel(item)));
}

function reviewCriteria(progress: ExecutionProgress) {
    const legacy = progress.criteria?.filter(needsReview) ?? [];
    if (!progress.acceptance?.length) return legacy;
    return legacy.filter((item) => !progress.acceptance?.some((condition) =>
        condition.source === item.source && condition.label === item.label));
}

function needsAcceptanceReview(item: NonNullable<ExecutionProgress["acceptance"]>[number]) {
    return item.assessment === "mandatory"
        && (item.status === "failed" || item.status === "stale"
            || (item.status === "unverified" && item.source === "user"));
}

function unresolvedAcceptance(progress: ExecutionProgress) {
    return progress.acceptance?.filter(needsAcceptanceReview) ?? [];
}

function verificationRestricted(goal: Goal): boolean {
    for (const message of [...goal.state.messages].reverse()) {
        if (!isRequirementMessage(message)) continue;
        const latest = readGoalVerificationRequests(message.content).at(-1);
        if (latest) return latest.kind === "cancel_tests";
    }
    return false;
}

function needsCoverageReview(progress: ExecutionProgress): boolean {
    return progress.lastChangeSequence !== undefined && progress.verification !== "passed"
        && progress.assessment?.deliverables.requirement !== "not_required"
        && !progress.acceptance?.some(item => item.assessment === "mandatory");
}

function isSimpleWrite(intent: string) {
    return /^(?:write\b|写入)/iu.test(intent.trim())
        && !/\b(?:verify|validate|test|check)\b|验证|测试/iu.test(intent);
}

function deliveryGap(goal: Goal, progress: ExecutionProgress) {
    const delivery = progress.assessment?.deliverables;
    if (delivery?.status === "missing") return "missing_deliverable";
    if (["failed", "stale"].includes(progress.verification)) return progress.verification;
    if (!needsCoverageReview(progress)) return undefined;
    // 仅要求写入且已有交付物时，写入回执就是这次操作的证据。
    if (delivery?.status === "present" && isSimpleWrite(goal.definition.intent)) return undefined;
    return "unknown_coverage";
}

function gaps(goal: Goal, progress: ExecutionProgress) {
    const delivery = deliveryGap(goal, progress);
    if (verificationRestricted(goal)) return delivery === "missing_deliverable" ? [delivery] : [];
    return [
        ...unresolvedRequests(progress), ...reviewCriteria(progress), ...unresolvedAcceptance(progress),
        ...(delivery ? [delivery] : []),
    ];
}

/**
 * 汇总已提交进展中仍需复核的验收条件与请求检查数量。
 *
 * @param progress - Runtime 重建的已提交执行进展。
 * @returns 未解决的条件数与请求检查数。
 *
 * @example
 * ```ts
 * const counts = summarizeProgressGaps(progress);
 * // counts.unresolvedChecks === 1
 * ```
 */
export function summarizeProgressGaps(progress: ExecutionProgress): {
    readonly unresolvedCriteria: number;
    readonly unresolvedChecks: number;
    readonly unresolvedAcceptance: number;
} {
    const requested = unresolvedRequests(progress);
    const criteria = reviewCriteria(progress);
    return {
        unresolvedCriteria: criteria.length,
        unresolvedChecks: requested.length,
        unresolvedAcceptance: unresolvedAcceptance(progress).length,
    };
}

function canReconsider(goal: Goal, budget: ExecutionBudgetSnapshot) {
    const pending = goal.state.run.pendingModelRepair;
    if (pending?.latestFeedbackEventId || (pending?.attemptsStarted ?? 0) > 1) return false;
    if (budget.remainingTimeMs === 0) return false;
    return [budget.remainingSteps, budget.remainingModelRequests, budget.estimatedRemainingRequests]
        .every(value => value === undefined || value >= 2);
}

/** 只对有机会处理的缺口复核一次。指纹来自缺口本身，普通读取和恢复不会重置复核。 */
export function completionReview(goal: Goal, executionUnitId: string, progress: ExecutionProgress,
    evidence: CommittedEvidenceIndex, budget: ExecutionBudgetSnapshot) {
    if (!canReconsider(goal, budget)) return undefined;
    const unresolved = gaps(goal, progress);
    if (unresolved.length === 0) return undefined;
    const fingerprint = createHash("sha256").update(JSON.stringify(unresolved)).digest("hex");
    if (alreadyReviewed(evidence, fingerprint)) return undefined;
    const reasons = unresolved.filter(item => typeof item === "string");
    return createRuntimeFeedback({
        goalId: goal.id, runId: goal.state.run.id, executionUnitId,
        stepOrdinal: goal.state.run.stepCount + 1, stage: "decide", origin: "completion_evidence",
        code: "COMPLETION_REVIEW", attempt: 1,
        issues: [{ code: fingerprint, path: ["progress"],
            message: `${unresolved.length} unresolved requirements. ${reasons.join(" ")} Review progress.acceptance, progress.criteria and progress.requestedChecks.` }],
        constraints: [
            "Compare the requested outcome with observed behavior. A successful command or self-written test alone does not establish coverage. Check a counterexample or a boundary case when relevant.",
            "Use the remaining budget to fix or verify the gaps if feasible. Otherwise give a final answer identifying failures and unverified work. Do not claim unsupported success.",
        ],
    });
}

function alreadyReviewed(evidence: CommittedEvidenceIndex, fingerprint: string) {
    for (const event of evidence.events.values()) {
        if (event.eventType !== "model_repair_feedback_recorded") continue;
        const { feedback } = event.payload;
        if (feedback.code === "COMPLETION_REVIEW" && feedback.issues[0]?.code === fingerprint) return true;
    }
    return false;
}

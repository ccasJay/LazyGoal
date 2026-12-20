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

function gaps(progress: ExecutionProgress) {
    const requested = progress.requestedChecks?.filter(unresolvedCheck) ?? [];
    const criteria = progress.criteria?.filter(needsReview) ?? [];
    return [...requested, ...criteria];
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
    const unresolved = gaps(progress);
    if (unresolved.length === 0) return undefined;
    const fingerprint = createHash("sha256").update(JSON.stringify(unresolved)).digest("hex");
    if (alreadyReviewed(evidence, fingerprint)) return undefined;
    return createRuntimeFeedback({
        goalId: goal.id, runId: goal.state.run.id, executionUnitId,
        stepOrdinal: goal.state.run.stepCount + 1, stage: "decide", origin: "completion_evidence",
        code: "COMPLETION_REVIEW", attempt: 1,
        issues: [{ code: fingerprint, path: ["progress"],
            message: `${unresolved.length} checks remain unresolved. Review progress.criteria and progress.requestedChecks.` }],
        constraints: [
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

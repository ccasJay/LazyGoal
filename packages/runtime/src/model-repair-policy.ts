import type { PendingModelRepair } from "./domain";
import { MODEL_OUTPUT_TRUNCATED, type RuntimeFeedback } from "./runtime-feedback";

const truncationFailure = "Model output limit correction did not produce a usable decision";

export function isNonAdvancingFeedback(feedback: RuntimeFeedback): boolean {
    return feedback.code === "NO_USABLE_RESULT";
}

function canRetryTruncation(pending: PendingModelRepair, correcting: boolean, modelCallId?: string) {
    return modelCallId !== undefined && !pending.continuationsStarted && (pending.attemptsStarted === 1 || correcting);
}

/** 只在失败反馈提交后判定是否可继续，重启不重置已经消耗的尝试。 */
export function repairStopReason(
    pending: PendingModelRepair,
    feedback: RuntimeFeedback,
    correctingTruncation: boolean,
    modelCallId: string | undefined,
): string | undefined {
    if (feedback.code === MODEL_OUTPUT_TRUNCATED) {
        return canRetryTruncation(pending, correctingTruncation, modelCallId) ? undefined : truncationFailure;
    }
    if (correctingTruncation && feedback.origin !== "tool_input") return truncationFailure;
    if (feedback.attempt < 3) return undefined;
    const operation = isNonAdvancingFeedback(feedback) ? "continuation" : "correction";
    return `Model output ${operation} exhausted after three ${feedback.stage} attempts (${feedback.code})`;
}

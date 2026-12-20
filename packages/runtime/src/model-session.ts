import type { Goal } from "./domain";
import type { CommittedEvidenceIndex } from "./evidence-gate";
import type { ExecutionBudgetSnapshot, ModelRequestMeter } from "./execution-budget";
import { lowerReasoningEfforts, reasoningReduction, reasoningReductionAfterFeedback } from "./reasoning-policy";
import { createRuntimeFeedback, type RuntimeFeedback } from "./runtime-feedback";
import type { DecideStageResult, StepExecutionInput, StepExecutor, ThinkExchange } from "./step-executor";

export function stageReviewFeedback(goal: Goal, executionUnitId: string): RuntimeFeedback | undefined {
    const rejection = goal.state.run.currentStage?.latestReviewRejection;
    if (!rejection) return undefined;
    return createRuntimeFeedback({
        goalId: goal.id,
        runId: goal.state.run.id,
        executionUnitId,
        stepOrdinal: goal.state.run.stepCount + 1,
        stage: "decide",
        origin: "decision_semantics",
        code: "INCOMPLETE_COMPLETION",
        attempt: 1,
        issues: [{ code: "incomplete_completion", path: ["summary"], message: rejection.feedback }],
        constraints: [
            "Continue the original task. Obtain missing evidence or provide the requested deliverable before submitting another completion candidate.",
        ],
    });
}

/**
 * 一个执行单元的 Decide 与纠错共享已提交的 Think 历史。恢复时重建已生效的推理降幅，
 * 随后的新反馈只消费一次。已接纳批次的剩余项无需再请求模型。
 */
export function createDecisionSession(options: {
    executor: StepExecutor;
    input: StepExecutionInput;
    evidence: CommittedEvidenceIndex;
    thinkHistory: readonly ThinkExchange[];
    budget(goal: Goal): ExecutionBudgetSnapshot | undefined;
    refreshProgress(): Promise<NonNullable<StepExecutionInput["progress"]>>;
}) {
    const { input, executor, thinkHistory, evidence } = options;
    const nextReduction = decisionEffort(input.goal, evidence);
    return async (
        goal: Goal,
        feedback: RuntimeFeedback | undefined,
        persistStreamedText: NonNullable<StepExecutionInput["persistStreamedText"]>,
        modelRequestMeter: ModelRequestMeter,
    ): Promise<{ result: DecideStageResult; fromBatch?: boolean }> => {
        const run = goal.state.run;
        const queued = run.pendingAction === undefined ? run.pendingActionBatch?.remaining[0] : undefined;
        if (queued) {
            return { fromBatch: true, result: { kind: "decision", decision: { kind: "tool_call", action: queued } } };
        }

        const executionBudget = options.budget(goal);
        const result = await executor.decide({
            ...input,
            ...(feedback?.code === "COMPLETION_REVIEW" ? { progress: await options.refreshProgress() } : {}),
            goal,
            reasoningReduction: nextReduction(goal, feedback),
            thinkHistory,
            persistStreamedText,
            modelRequestMeter,
            ...(executionBudget === undefined ? {} : { executionBudget }),
            ...(feedback === undefined ? {} : { runtimeFeedback: feedback }),
        });
        return { result };
    };
}

function decisionEffort(initial: Goal, evidence: CommittedEvidenceIndex) {
    const limit = lowerReasoningEfforts(initial.state.modelSelection).length;
    let latest = initial.state.run.pendingModelRepair?.latestFeedbackEventId;
    let reduction: number | undefined;
    return (goal: Goal, feedback: RuntimeFeedback | undefined) => {
        if (limit === 0) return 0;
        reduction ??= reasoningReduction(evidence.events.values(), limit);
        const id = goal.state.run.pendingModelRepair?.latestFeedbackEventId;
        if (feedback && id !== undefined && id !== latest) {
            reduction = reasoningReductionAfterFeedback(reduction, feedback, limit);
            latest = id;
        }
        return reduction;
    };
}

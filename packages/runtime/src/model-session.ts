import type { Goal } from "./domain";
import type { ExecutionBudgetSnapshot, ModelRequestMeter } from "./execution-budget";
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
 * 一个执行单元的 Decide 与纠错共享已提交的 Think 历史。已接纳批次的剩余项无需再请求模型；
 * 同一 Run 的模型请求沿用 Goal 中选择的推理档位，不随截断纠错变化。
 */
export function createDecisionSession(options: {
    executor: StepExecutor;
    input: StepExecutionInput;
    thinkHistory: readonly ThinkExchange[];
    budget(goal: Goal): ExecutionBudgetSnapshot | undefined;
    refreshProgress(): Promise<NonNullable<StepExecutionInput["progress"]>>;
}) {
    const { input, executor, thinkHistory } = options;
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
            thinkHistory,
            persistStreamedText,
            modelRequestMeter,
            ...(executionBudget === undefined ? {} : { executionBudget }),
            ...(feedback === undefined ? {} : { runtimeFeedback: feedback }),
        });
        return { result };
    };
}

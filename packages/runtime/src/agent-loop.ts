import { throwIfAborted, type ExecutionControl } from "../../execution-control/src/index";
import type { Goal } from "./domain";
import { ExecutionBudgetExhaustedError, type ExecutionBudgetSnapshot, type ExecutionBudgetStopReason } from "./execution-budget";
import type { RunnerResult } from "./runner";

type Advance = (goal: Goal) => Promise<Goal | RunnerResult>;

export type LoopOperations = {
    budget(goal: Goal): ExecutionBudgetSnapshot;
    stop(goal: Goal, reason: ExecutionBudgetStopReason): Promise<RunnerResult>;
    resumeProgram: Advance;
    resumeAction: Advance;
    steer(goal: Goal): Promise<Goal>;
    prepareContext(goal: Goal): Promise<Goal>;
    decideAndDispatch: Advance;
};

/** 每轮只推进一个已提交边界。已获批的工作优先恢复，模型请求在实际发送前另行计量。 */
export async function runAgentLoop(initial: Goal, operations: LoopOperations, control?: ExecutionControl): Promise<RunnerResult> {
    let goal = initial;
    while (goal.state.run.status === "running") {
        throwIfAborted(control);
        const next = await advance(goal, operations);
        if ("ok" in next) return next;
        goal = next;
    }
    return { ok: true, state: goal.state.run };
}

async function advance(goal: Goal, operations: LoopOperations): Promise<Goal | RunnerResult> {
    if (operations.budget(goal).remainingTimeMs === 0) return operations.stop(goal, "time_limit_exceeded");
    if (goal.state.run.pendingProgram) return operations.resumeProgram(goal);
    if (goal.state.run.pendingAction?.status === "approved") return operations.resumeAction(goal);

    const current = await operations.steer(goal);
    if (current.state.run.status !== "running") return current;
    const budget = operations.budget(current);
    if (budget.remainingTimeMs === 0) return operations.stop(current, "time_limit_exceeded");
    if (budget.remainingSteps === 0) return operations.stop(current, "max_steps_exceeded");

    let prepared: Goal;
    try {
        prepared = await operations.prepareContext(current);
    } catch (error) {
        if (error instanceof ExecutionBudgetExhaustedError) return operations.stop(current, error.reason);
        throw error;
    }
    return operations.decideAndDispatch(prepared);
}

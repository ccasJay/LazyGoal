import { throwIfAborted, type ExecutionControl } from "../../execution-control/src/index";
import type { Goal, PendingAction, PendingProgram } from "./domain";
import { ExecutionBudgetExhaustedError, type ExecutionBudgetSnapshot, type ExecutionBudgetStopReason } from "./execution-budget";
import type { RunnerResult } from "./runner";

type Advance = (goal: Goal) => Promise<Goal | RunnerResult>;

export type LoopOperations = {
    budget(goal: Goal): ExecutionBudgetSnapshot;
    stop(goal: Goal, reason: ExecutionBudgetStopReason): Promise<RunnerResult>;
    resumeProgram(goal: Goal, program: PendingProgram): Promise<Goal | RunnerResult>;
    resumeAction(goal: Goal, action: PendingAction): Promise<Goal | RunnerResult>;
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
    const { pendingProgram, pendingAction } = goal.state.run;
    if (pendingProgram) return operations.resumeProgram(goal, pendingProgram);
    if (pendingAction?.status === "approved") return operations.resumeAction(goal, pendingAction);
    return prepareAndDispatch(await operations.steer(goal), operations);
}

async function prepareAndDispatch(current: Goal, operations: LoopOperations): Promise<Goal | RunnerResult> {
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

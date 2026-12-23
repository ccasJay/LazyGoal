import { driveExecution } from "../../agent-execution/src/index";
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

/** 将宿主已有的唯一提交位置映射为执行游标，不另存一份 Run、轨迹或权限状态。 */
export async function runAgentLoop(initial: Goal, operations: LoopOperations, control?: ExecutionControl): Promise<RunnerResult> {
    let goal = initial;
    let result: RunnerResult | undefined;
    function accept(next: Goal | RunnerResult) {
        if ("ok" in next) result = next;
        else goal = next;
    }
    return driveExecution<RunnerResult>({
        settled: () => result ? { result } : goal.state.run.status === "running"
            ? undefined : { result: { ok: true, state: goal.state.run } },
        budget: () => operations.budget(goal),
        stop: reason => operations.stop(goal, reason),
        pending: () => {
            const { pendingProgram, pendingAction } = goal.state.run;
            if (pendingProgram) return async () => accept(await operations.resumeProgram(goal, pendingProgram));
            if (pendingAction?.status === "approved") {
                return async () => accept(await operations.resumeAction(goal, pendingAction));
            }
            return undefined;
        },
        steer: async () => { goal = await operations.steer(goal); },
        prepare: async () => { goal = await operations.prepareContext(goal); },
        budgetFailure: error => error instanceof ExecutionBudgetExhaustedError ? error.reason : undefined,
        decide: async () => accept(await operations.decideAndDispatch(goal)),
    }, () => throwIfAborted(control));
}

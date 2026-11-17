import type { Goal } from "../../../../packages/runtime/src/index";

/**
 * 判断 supervisor Goal 是否可以在 Worker 异常退出后自动恢复。
 *
 * @remarks
 * 只有不存在未知外部副作用时才允许自动恢复：已存在的 Interrupt、进行中的 Program、
 * `outcome_unknown` Action 和在途 `manual` Tool Action 都要求人工确认。Tool 在注册表
 * 中查不到时按保守处理，即要求人工确认。
 *
 * @param goal - 待恢复 Goal 的最新快照。
 * @param readReplayPolicy - 按 Tool ID 读取当前注册的重放策略。
 * @returns 可以自动恢复时为 `true`。
 * @example
 * ```ts
 * const allowed = canAutoResumeSupervisor(goal, (toolId) => registry.get(toolId)?.replayPolicy);
 * ```
 */
export function canAutoResumeSupervisor(
    goal: Goal,
    readReplayPolicy: (toolId: string) => "safe" | "manual" | undefined,
): boolean {
    const run = goal.state.run;
    if (run.interruption !== undefined) return false;
    if (run.pendingProgram !== undefined) return false;
    const action = run.pendingAction;
    if (action === undefined) return true;
    if (action.status === "outcome_unknown") return false;
    return readReplayPolicy(action.action.toolId) === "safe";
}

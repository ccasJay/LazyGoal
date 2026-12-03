import { listBrowserGoals } from "../../../packages/browser/src/index";
import type { GoalCatalog } from "../../../packages/runtime/src/index";
import type { BrowserExecutionState, BrowserGoalList } from "../../../packages/web-contracts/src/index";
import type { TriggerStore } from "../../../packages/storage/src/trigger-store";
import type { WorkerScheduler } from "./runtime/index";

/**
 * Trigger 账本中可判定的执行事实。
 *
 * @remarks
 * 只读取恢复记录与持久队列；不启动 Worker，也不推进 Goal。
 */
export type ProjectTriggerSource = Pick<TriggerStore, "workerRecovery" | "queueRecord">;

/**
 * 由项目执行事实派生可展示的执行状态。
 *
 * @remarks
 * 恢复记录优先于队列与 Worker 归属：仍待恢复的 Goal 即使已被接管也保持
 * `recoverable`。没有任何执行所有者、队列也不在途时为 `inactive`。
 * 队列仍绑定 Worker 但该 Worker 已不归当前调度器所有时，非终态 Run 的执行者
 * 已经消失：这是被中断的 Run，保持 `recoverable`，让恢复入口与 Run 状态共用
 * 同一生命周期，而不是把丢失执行者的绑定谎报为 `active`。
 *
 * @param goalId - Goal 的稳定标识。
 * @param triggers - 项目 Trigger 账本。
 * @param scheduler - 项目 Worker 调度器。
 * @returns 当前可展示的执行状态。
 * @example
 * ```ts
 * const state = projectGoalExecutionState("goal-1", triggers, scheduler);
 * ```
 */
export function projectGoalExecutionState(
    goalId: string,
    triggers: ProjectTriggerSource,
    scheduler: Pick<WorkerScheduler, "assignments">,
): BrowserExecutionState {
    if (triggers.workerRecovery(goalId)?.status === "pending") return "recoverable";
    const queued = triggers.queueRecord(goalId);
    const owned = scheduler.assignments().some((assignment) => assignment.goalId === goalId);
    if (owned) return "active";
    if (queued?.status === "queued") return "active";
    if (queued?.status === "claimed" || queued?.status === "waiting") return "recoverable";
    return "inactive";
}

/**
 * 读取带执行状态的 Goal 列表。
 *
 * @remarks
 * 目录排序、标题与不可读计数沿用正式 Goal Catalog 投影；执行状态来自当前
 * Trigger 账本与 Worker 调度器，不修改快照。
 *
 * @param goals - 项目正式 Goal Catalog。
 * @param triggers - 同一项目的 Trigger 账本。
 * @param scheduler - 同一项目的 Worker 调度器。
 * @returns 白名单 Goal 列表，每项带当前执行状态与已提交序列边界。
 * @throws 目录读取失败或快照损坏时向上抛出。
 * @example
 * ```ts
 * const list = await listProjectGoals(goals, triggers, scheduler);
 * ```
 */
export async function listProjectGoals(
    goals: GoalCatalog,
    triggers: ProjectTriggerSource,
    scheduler: Pick<WorkerScheduler, "assignments">,
): Promise<BrowserGoalList> {
    const result = await listBrowserGoals(goals);
    return {
        ...result,
        goals: result.goals.map((goal) => ({
            ...goal,
            execution: {
                state: projectGoalExecutionState(goal.goalId, triggers, scheduler),
                committedThroughSequence: goal.execution?.committedThroughSequence ?? 0,
            },
        })),
    };
}

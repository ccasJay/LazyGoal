import { listBrowserGoals } from "../../../packages/browser/src/index";
import type { GoalCatalog, GoalStore } from "../../../packages/runtime/src/index";
import type {
    BrowserExecutionState,
    BrowserGoalList,
    BrowserGoalWorkspace,
} from "../../../packages/web-contracts/src/index";
import type { TriggerStore } from "../../../packages/storage/src/trigger-store";
import type { WorkerScheduler } from "./runtime/index";

/**
 * Trigger 账本中可判定的执行事实。
 *
 * @remarks
 * 只读取恢复记录与持久队列；不启动 Worker，也不推进 Goal。
 */
export type ProjectTriggerSource = Pick<TriggerStore, "workerRecovery" | "queueRecord"> & Partial<Pick<TriggerStore, "startBlocked">>;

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
    if (triggers.startBlocked?.(goalId) || triggers.workerRecovery(goalId)?.status === "pending") return "recoverable";
    const queued = triggers.queueRecord(goalId);
    const owned = scheduler.assignments().some((assignment) => assignment.goalId === goalId);
    if (owned) return "active";
    if (queued?.status === "queued") return "active";
    if (queued?.status === "claimed" || queued?.status === "waiting") return "recoverable";
    return "inactive";
}

/**
 * 读取带执行状态与执行位置的 Goal 列表。
 *
 * @remarks
 * 目录排序、标题与不可读计数沿用正式 Goal Catalog 投影；执行状态来自当前 Trigger 账本
 * 与 Worker 调度器，执行位置来自该 Goal 自己快照的授权工作区：`root` 是实际执行目录
 * （本地执行是原目录，worktree 执行是该 worktree），`projectRoot` 是创建时授权的项目
 * 目录。没有授权工作区的 Goal 省略该字段，不会用当前项目根替代。读取不修改任何快照。
 *
 * @param goals - 项目正式 Goal Catalog 与快照读取端口。
 * @param triggers - 同一项目的 Trigger 账本。
 * @param scheduler - 同一项目的 Worker 调度器。
 * @returns 白名单 Goal 列表，每项带当前执行状态、已提交序列边界与执行位置。
 * @throws 目录读取失败或快照损坏时向上抛出。
 * @example
 * ```ts
 * const list = await listProjectGoals(goals, triggers, scheduler);
 * ```
 */
export async function listProjectGoals(
    goals: GoalCatalog & Pick<GoalStore, "restore">,
    triggers: ProjectTriggerSource,
    scheduler: Pick<WorkerScheduler, "assignments">,
): Promise<BrowserGoalList> {
    const result = await listBrowserGoals(goals);
    const goalsWithExecution = await Promise.all(result.goals.map(async (goal) => ({
        ...goal,
        execution: {
            state: projectGoalExecutionState(goal.goalId, triggers, scheduler),
            committedThroughSequence: goal.execution?.committedThroughSequence ?? 0,
            ...await goalWorkspaceOf(goals, goal.goalId),
        },
    })));
    return { ...result, goals: goalsWithExecution };
}

/**
 * 读取一个 Goal 的执行位置投影。
 *
 * @param goals - 项目正式 Goal 快照读取端口。
 * @param goalId - Goal 的稳定标识。
 * @returns 带 `workspace` 的字段片段；快照没有授权工作区时为空对象。
 * @throws 快照损坏或读取失败时向上抛出。
 */
async function goalWorkspaceOf(
    goals: Pick<GoalStore, "restore">,
    goalId: string,
): Promise<{ readonly workspace?: BrowserGoalWorkspace }> {
    const goal = await goals.restore(goalId);
    const workspace = goal?.definition.triggerContext?.authorization.workspace;
    if (workspace === undefined) return {};
    return {
        workspace: {
            mode: workspace.mode,
            root: workspace.executionRoot,
            projectRoot: workspace.projectRoot,
        },
    };
}

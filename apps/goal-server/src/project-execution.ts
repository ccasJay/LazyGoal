import { listBrowserGoals, projectRunArtifactPaths } from "../../../packages/browser/src/index";
import {
    isRunEnded,
    resolveWaitingFor,
    trajectoryVisibility,
    type Goal,
    type GoalCatalog,
    type GoalStore,
    type TrajectoryStore,
} from "../../../packages/runtime/src/index";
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
 * 与 Worker 调度器，当前 Run、等待原因和执行位置取自同一次 Goal 快照。`root` 是实际执行目录
 * （本地执行是原目录，worktree 执行是该 worktree），`projectRoot` 是创建时授权的项目
 * 目录。仅为最多 20 个最近未归档 Goal 查询已结算 Run 的文件产物样例；缺证或不可读时不隐藏 Goal。
 *
 * @param goals - 项目正式 Goal Catalog 与快照读取端口。
 * @param triggers - 同一项目的 Trigger 账本。
 * @param scheduler - 同一项目的 Worker 调度器。
 * @param readRecentArtifacts - 从同一项目的已提交轨迹读取有界样例；不读取执行目录文件。
 * @returns 白名单 Goal 列表，包含 Run 状态、等待原因、执行位置与可用产物摘要。
 * @throws 目录读取失败或快照损坏时向上抛出。
 * @example
 * ```ts
 * const list = await listProjectGoals(goals, triggers, scheduler, readRecentArtifacts);
 * ```
 */
export async function listProjectGoals(
    goals: GoalCatalog & Pick<GoalStore, "restore">,
    triggers: ProjectTriggerSource,
    scheduler: Pick<WorkerScheduler, "assignments">,
    readRecentArtifacts: (goal: Goal) => Promise<readonly string[]>,
): Promise<BrowserGoalList> {
    const result = await listBrowserGoals(goals);
    const recent = new Set(result.goals.filter(goal => !goal.archived).slice(0, MAX_ARTIFACT_GOALS).map(goal => goal.goalId));
    const projected = await Promise.all(result.goals.map(async (item) => {
        const goal = await goals.restore(item.goalId);
        if (goal === undefined) return undefined;
        const run = goal.state.run;
        const workspace = goal.definition.triggerContext?.authorization.workspace;
        const waitingFor = run.status === "waiting" && run.interruption?.status !== "requested"
            && run.pendingAction?.status !== "approved" ? resolveWaitingFor(run) : undefined;
        const paths = recent.has(item.goalId) ? await readRecentArtifacts(goal) : [];
        return {
            ...item,
            runId: run.id,
            runStatus: run.status,
            ...(waitingFor === undefined ? {} : { waitingFor }),
            execution: {
                state: projectGoalExecutionState(item.goalId, triggers, scheduler),
                committedThroughSequence: run.committedThroughSequence ?? 0,
                ...(workspace === undefined ? {} : {
                    workspace: {
                        mode: workspace.mode,
                        root: workspace.executionRoot,
                        projectRoot: workspace.projectRoot,
                    } satisfies BrowserGoalWorkspace,
                }),
            },
            ...(paths.length === 0 ? {} : { recentArtifactPaths: paths }),
        };
    }));
    return { ...result, goals: projected.filter(goal => goal !== undefined) };
}

const MAX_ARTIFACT_GOALS = 20;
const MAX_ARTIFACT_PATHS = 3;
const MAX_ARTIFACT_RUNS_PER_GOAL = 3;
const MAX_CACHED_ARTIFACT_RUNS = MAX_ARTIFACT_GOALS * MAX_ARTIFACT_RUNS_PER_GOAL;

/**
 * 从近三次已结算 Run 里读取最近一份记录到文件的摘要。
 *
 * @remarks
 * 每项目复用同一已提交 Run 水位的结果和并发读取，不缓存快照、文件正文或读取失败。
 * 历史产物可因后续工作而改变，摘要从不把路径样例当成当前文件或完整差异。
 *
 * @example
 * ```ts
 * const readRecentArtifacts = createProjectArtifactSummaryReader(runtime.workspaceTrajectoryStore);
 * ```
 */
export function createProjectArtifactSummaryReader(trajectory: Pick<TrajectoryStore, "readWithBoundary">) {
    const cache = new Map<string, Promise<readonly string[]>>();
    const readRun = (goal: Goal, runId: string): Promise<readonly string[]> => {
        const { committedThroughSequence, excludedSequences } = trajectoryVisibility(goal, runId);
        if (committedThroughSequence === 0) return Promise.resolve([]);
        const key = JSON.stringify([goal.id, runId, committedThroughSequence, excludedSequences]);
        const previous = cache.get(key);
        if (previous !== undefined) return previous;
        if (cache.size >= MAX_CACHED_ARTIFACT_RUNS) {
            const oldest = cache.keys().next().value;
            if (oldest !== undefined) cache.delete(oldest);
        }
        const pending = trajectory.readWithBoundary(
            { goalId: goal.id, runId, excludedSequences },
            committedThroughSequence,
        ).then(({ committed }) => projectRunArtifactPaths(committed)
            .filter(path => path.length <= 512)
            .slice(-MAX_ARTIFACT_PATHS))
            .catch(() => {
                if (cache.get(key) === pending) cache.delete(key);
                return [];
            });
        cache.set(key, pending);
        return pending;
    };
    return async (goal: Goal): Promise<readonly string[]> => {
        const current = goal.state.run;
        const runIds = isRunEnded(current.status) ? [current.id] : [];
        const earlier = goal.state.completedRuns ?? [];
        for (let index = earlier.length - 1; index >= 0 && runIds.length < MAX_ARTIFACT_RUNS_PER_GOAL; index--) {
            runIds.push(earlier[index]!.runId);
        }
        for (const runId of runIds) {
            const paths = await readRun(goal, runId);
            if (paths.length > 0) return paths;
        }
        return [];
    };
}

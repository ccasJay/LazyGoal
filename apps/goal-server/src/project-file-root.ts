import { lstat, realpath } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { protectedFilePath, type GoalFileRoot } from "../../../packages/browser/src/index";
import type { GoalStore } from "../../../packages/runtime/src/index";
import { isAllocatedGoalWorktree } from "./runtime/index";

/** 从属于当前项目的快照恢复冻结根，拒绝已卸载、缺失或不符身份的位置，从不改用当前主目录。 */
export async function readProjectGoalFileRoot(
    goalId: string, goals: Pick<GoalStore, "restore">, dataDirectory: string,
    isMounted: (projectRoot: string) => Promise<boolean>,
): Promise<GoalFileRoot> {
    const goal = await goals.restore(goalId);
    if (goal === undefined) return { ok: false, error: "goal_not_found" };
    const workspace = goal.definition.triggerContext?.authorization.workspace;
    if (workspace === undefined) return { ok: false, error: "goal_root_unassigned" };
    const { projectRoot, executionRoot } = workspace;
    if (![projectRoot, executionRoot].every(path => isAbsolute(path) && resolve(path) === path)
        || protectedFilePath(projectRoot)) return { ok: false, error: "file_access_denied" };
    if (!await isMounted(projectRoot)) return { ok: false, error: "goal_root_unmounted" };
    for (const root of new Set([projectRoot, executionRoot])) {
        const info = await lstat(root).catch(() => undefined);
        if (info?.isSymbolicLink()) return { ok: false, error: "file_access_denied" };
        if (!info?.isDirectory()) return { ok: false, error: "goal_root_missing" };
        if (await realpath(root) !== root) return { ok: false, error: "file_access_denied" };
    }
    if (workspace.mode === "shared" ? executionRoot !== projectRoot
        : !await isAllocatedGoalWorktree(dataDirectory, goalId, workspace)) {
        return { ok: false, error: "goal_root_unmounted" };
    }
    return { ok: true, root: executionRoot };
}

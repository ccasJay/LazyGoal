import type { BrowserGoalWorkspace, BrowserWorkspaceContext } from "../../../packages/web-contracts/src/index";
import type { DesktopRegisteredProject } from "./desktop-projects";
import { mainFolderOf } from "./desktop-project-presentation";

/**
 * 顶栏的执行位置，和运行时实际路由分开。
 *
 * @example
 * ```ts
 * const value: WorkspaceHeader = { label: "Workspace", path: "/repo", branchLabel: "No Git branch" };
 * ```
 */
export interface WorkspaceHeader {
    /** 位置类型或未登记时的状态。 */
    readonly label: string;
    /** 执行位置的完整路径；目标尚未登记时省略。 */
    readonly path?: string;
    /** 仅当已确认属于该路径时报告分支。 */
    readonly branch?: string;
    /** 无分支、目录不可用或分支尚未确认时的可见状态。 */
    readonly branchLabel: string;
    /** 目录已移除或在磁盘中缺失的状态。 */
    readonly note?: string;
}

/** Desktop 草稿读取当前主目录，已有 Goal 读取已记录的执行位置。旧的项目打开目录不能覆盖两者。 */
export function selectWorkspaceHeader(input: {
    readonly desktop: boolean;
    readonly project: DesktopRegisteredProject | null;
    readonly draft: boolean;
    readonly recorded: BrowserGoalWorkspace | undefined;
    readonly context: BrowserWorkspaceContext | null;
    readonly error: boolean;
}): WorkspaceHeader {
    const { desktop, project, draft, recorded, context, error } = input;
    if (!desktop) {
        if (context === null) return { label: error ? "Workspace unavailable" : "Loading workspace…",
            branchLabel: error ? "Branch unavailable" : "Loading branch…" };
        return {
            label: context.worktreeRoot === null ? "Workspace" : "Worktree",
            path: context.worktreeRoot ?? context.workspaceRoot,
            ...(context.branch === null ? {} : { branch: context.branch }),
            branchLabel: context.worktreeRoot === null ? "No Git branch" : "Detached HEAD",
        };
    }
    if (draft) {
        const main = project === null ? null : mainFolderOf(project);
        if (main === null) return { label: "No main folder", branchLabel: "Branch unavailable" };
        return {
            label: "Main folder", path: main.path,
            ...(main.missing || main.branch === null ? {} : { branch: main.branch }),
            branchLabel: main.missing ? "Branch unavailable" : "No Git branch",
            ...(main.missing ? { note: "Folder missing" } : {}),
        };
    }
    if (recorded === undefined) return { label: "No execution folder recorded", branchLabel: "Branch unavailable" };
    const path = recorded.root;
    const folder = project?.folders.find(entry => entry.path === recorded.projectRoot);
    const note = project !== null && folder === undefined ? "Project folder removed"
        : folder?.missing ? "Project folder missing" : undefined;
    const contextMatches = context !== null && (context.workspaceRoot === path || context.worktreeRoot === path);
    const folderMatches = folder !== undefined && folder.path === path && !folder.missing;
    const branch = note !== undefined ? undefined : contextMatches ? context.branch : folderMatches ? folder.branch : undefined;
    return {
        label: recorded.mode === "worktree" ? "Worktree" : "Workspace", path,
        ...(branch == null ? {} : { branch }),
        branchLabel: note !== undefined || (!contextMatches && !folderMatches) ? "Branch unavailable"
            : contextMatches && context.worktreeRoot !== null ? "Detached HEAD" : "No Git branch",
        ...(note === undefined ? {} : { note }),
    };
}

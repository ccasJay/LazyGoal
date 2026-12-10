import type {
  BrowserGoalListItem,
  BrowserGoalWorkspace,
} from "../../../packages/web-contracts/src/index";
import {
  DesktopProjectError,
  type DesktopProjectFolder,
  type DesktopRegisteredProject,
} from "./desktop-projects";

/**
 * 稳定错误码对应的桌面文案。
 *
 * @remarks
 * 每个码都同时说明原因与下一步，避免只报告失败。未知码回退到带码的通用说明，便于定位。
 */
const projectErrorMessages: Record<string, string> = {
  access_token_missing: "The desktop connection is not ready.",
  project_not_registered: "This project is no longer registered.",
  project_registry_invalid:
    "The project list file is invalid. Fix or delete projects.json in the LazyGoal home folder, then try again.",
  project_not_found: "That directory does not exist or is not a folder.",
  project_folder_not_found: "That folder is no longer part of this project.",
  project_folder_ambiguous: "Several registered projects use this folder. Choose the one you want from the sidebar.",
  project_main_folder_required: "Set a main folder before opening this project.",
  project_locked: "Another LazyGoal instance is using that project.",
  project_closing: "This project is still closing. Try again in a moment.",
  project_model_configuration_required:
    "Connect a provider in Settings → AI, then open the project again.",
  project_settings_invalid:
    "The LazyGoal settings file is invalid. Check the JSON syntax and the provider, model, and selection entries in settings.json, then open the project again.",
  directory_missing: "The main folder of this project is missing. Restore it, or set another main folder.",
  project_goal_unreadable: "This project cannot be opened because saved Goal data could not be read.",
  project_open_failed: "The project could not be opened.",
  project_close_failed: "The project could not be closed.",
  invalid_project_request: "The request cannot be applied to this project.",
  invalid_project_response: "The backend returned an unexpected project response.",
};

/**
 * 把项目请求失败翻译成用户可操作的说明。
 *
 * @param cause - 项目请求抛出的错误。
 * @returns 包含原因与下一步的说明；不可读快照带上 Goal 标识与类别。
 * @example
 * ```ts
 * const message = describeProjectFailure(error);
 * ```
 */
export function describeProjectFailure(cause: unknown): string {
  if (cause instanceof DesktopProjectError) {
    if (cause.code === "project_goal_unreadable" && cause.diagnosis !== undefined) {
      return `This project cannot be opened: the saved data for Goal "${cause.diagnosis.goalId}" could not be read (${cause.diagnosis.category}). Fix or move that data, then try again.`;
    }
    return projectErrorMessages[cause.code] ?? `The project request failed (${cause.code}).`;
  }
  return "Could not reach the LazyGoal backend.";
}

/**
 * 说明一个登记项当前为什么不可用。
 *
 * @param project - 登记表中的项目。
 * @returns 不可用原因；项目可用或仅仅尚未打开时返回 `undefined`。
 * @example
 * ```ts
 * const reason = describeProjectState(project);
 * ```
 */
export function describeProjectState(project: DesktopRegisteredProject): string | undefined {
  if (project.state === "opened") return undefined;
  if (project.error !== undefined) {
    if (project.error === "project_goal_unreadable" && project.diagnosis !== undefined) {
      return `Goal "${project.diagnosis.goalId}" could not be read (${project.diagnosis.category}).`;
    }
    return projectErrorMessages[project.error] ?? `The project is unavailable (${project.error}).`;
  }
  return undefined;
}

/**
 * 判断打开失败是否可以由项目概览的目录操作修复。
 *
 * @remarks
 * 缺少主目录或主目录缺失时，项目实例无法装配，但项目概览仍可以添加目录或改用其他主目录。
 * 界面据此在打开失败后仍切换项目，让概览承载修复入口；其余失败保持当前项目不变。
 *
 * @param cause - 打开项目抛出的错误。
 * @returns 需要用户在项目概览中处理目录时返回 `true`。
 * @example
 * ```ts
 * if (isFolderSetupFailure(error)) showProjectOverview(projectId);
 * ```
 */
export function isFolderSetupFailure(cause: unknown): boolean {
  return cause instanceof DesktopProjectError
    && (cause.code === "project_main_folder_required" || cause.code === "directory_missing");
}

/**
 * 取路径末段作为展示名称。
 *
 * @param path - 规范化后的绝对路径。
 * @returns 路径末段；没有末段时返回原路径。
 * @example
 * ```ts
 * pathDisplayName("/workspace/alpha"); // "alpha"
 * ```
 */
export function pathDisplayName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
}

/**
 * 查找项目当前的主目录条目。
 *
 * @param project - 登记表中的项目。
 * @returns 主目录；没有主目录或标识已失效时返回 `null`。
 * @example
 * ```ts
 * const main = mainFolderOf(project);
 * ```
 */
export function mainFolderOf(project: DesktopRegisteredProject): DesktopProjectFolder | null {
  if (project.mainFolderId === null) return null;
  return project.folders.find(folder => folder.folderId === project.mainFolderId) ?? null;
}

/**
 * 新建 Goal 前需要聚焦的目录设置操作；已有可用主目录时返回 null。
 *
 * @example
 * ```ts
 * const action = folderSetupAction(project);
 * ```
 */
export function folderSetupAction(project: DesktopRegisteredProject): "Add folder…" | "Choose main folder" | null {
  if (mainFolderOf(project)?.missing === false) return null;
  return project.folders.some(folder => !folder.missing) ? "Choose main folder" : "Add folder…";
}

/** 侧栏项目行的展示判定。 */
export interface ProjectRowState {
  /** 用户登记的显示名称。 */
  readonly name: string;
  /** 该行是否是界面当前查看的项目。 */
  readonly current: boolean;
  /** 行内不可用原因；可用于标题与徽标说明时提供。 */
  readonly notice?: string;
}

/**
 * 派生侧栏项目行的展示状态。
 *
 * @param project - 登记表中的项目。
 * @param currentProjectId - 界面当前查看的项目；没有选择时为 `null`。
 * @returns 行内名称、当前态与需要提示的不可用原因。
 * @example
 * ```ts
 * const row = selectProjectRowState(project, currentProjectId);
 * ```
 */
export function selectProjectRowState(
  project: DesktopRegisteredProject,
  currentProjectId: string | null,
): ProjectRowState {
  const notice = describeProjectState(project);
  return {
    name: project.name,
    current: project.projectId === currentProjectId,
    ...(notice === undefined ? {} : { notice }),
  };
}

/** 项目概览中一个目录行的展示判定。 */
export interface FolderRowState {
  /** 目录名，取路径末段。 */
  readonly label: string;
  /** 该目录是否是项目主目录。 */
  readonly main: boolean;
  /** 是否显示 `Main` 标签。 */
  readonly showMainTag: boolean;
  /** 是否显示 `Set as main`。非主目录始终提供该操作。 */
  readonly showSetAsMain: boolean;
  /** 目录当前是否已从磁盘删除。 */
  readonly missing: boolean;
}

/**
 * 派生项目概览中目录行的展示状态。
 *
 * @param folder - 项目登记的一个目录。
 * @param mainFolderId - 项目当前的主目录标识；没有主目录时为 `null`。
 * @returns `Main` 标签、`Set as main` 与缺失态的展示判定。
 * @example
 * ```ts
 * const row = selectFolderRowState(folder, project.mainFolderId);
 * ```
 */
export function selectFolderRowState(
  folder: DesktopProjectFolder,
  mainFolderId: string | null,
): FolderRowState {
  const main = folder.folderId === mainFolderId;
  return {
    label: pathDisplayName(folder.path),
    main,
    showMainTag: main,
    showSetAsMain: !main,
    missing: folder.missing,
  };
}

/** 项目概览与侧栏中一个 Goal 行的展示判定。 */
export interface GoalRowState {
  /** Goal 标题；没有标题时使用意图首行。 */
  readonly title: string;
  /** 执行位置标签：本地目录末段或 `Worktree`。 */
  readonly locationLabel: string;
  /** 记录的执行位置绝对路径；尚未受理时省略。 */
  readonly locationPath?: string;
  /** 执行位置不可用的可读提示；可用时省略。 */
  readonly locationNotice?: string;
}

/**
 * 派生 Goal 行的展示状态。
 *
 * @remarks
 * 展示只读取 Goal 列表项记录的执行位置和项目当前挂载的目录，不访问文件系统。worktree
 * 是否存在由 Architecture 视图按 Goal 读取时确认。
 *
 * @param goal - 该项目的 Goal 列表项。
 * @param project - Goal 所属项目。
 * @returns 标题、执行位置标签与目录脱离挂载或缺失时的提示。
 * @example
 * ```ts
 * const row = selectGoalRowState(goal, project);
 * ```
 */
export function selectGoalRowState(
  goal: BrowserGoalListItem,
  project: DesktopRegisteredProject,
): GoalRowState {
  const title = goal.title?.trim() || goal.intent.trim().split("\n")[0] || "Untitled Goal";
  const workspace = goal.execution?.workspace;
  if (workspace === undefined) return { title, locationLabel: "No execution folder" };
  if (workspace.mode === "worktree") {
    return { title, locationLabel: "Worktree", locationPath: workspace.root };
  }
  const folder = project.folders.find(entry => entry.path === workspace.projectRoot);
  return {
    title,
    locationLabel: pathDisplayName(workspace.projectRoot),
    locationPath: workspace.projectRoot,
    ...(folder === undefined
      ? { locationNotice: "Folder removed from this project" }
      : folder.missing ? { locationNotice: "Folder missing on disk" } : {}),
  };
}

/** 会话输入区被阻止提交的稳定原因。 */
export type GoalScopeBlockReason =
  | "main-folder-required"
  | "folder-removed"
  | "execution-directory-missing";

/**
 * 会话输入区被阻止时的说明。
 *
 * @remarks
 * `path` 是 Goal 记录的执行目录或项目主目录，用于指出需要重新挂载或恢复的位置。
 * `message` 是可直接展示的英文原因。
 *
 * @example
 * ```ts
 * const block: GoalScopeBlock = {
 *   reason: "folder-removed",
 *   message: "Reattach the original folder to continue this Goal.",
 *   path: "/workspace/alpha",
 * };
 * ```
 */
export interface GoalScopeBlock {
  /** 阻止提交的稳定原因。 */
  readonly reason: GoalScopeBlockReason;
  /** 可直接展示的原因说明。 */
  readonly message: string;
  /** 原执行目录或主目录的绝对路径。 */
  readonly path?: string;
}

/**
 * 判断当前 Goal 的输入区是否必须阻止提交。
 *
 * @remarks
 * 已创建 Goal 记录了自己的执行目录：该目录不在项目已挂载的目录中时拒绝继续，直到用户
 * 重新挂载原目录；项目目录条目报告不存在时同样拒绝。新建 Goal 草稿没有执行目录，因此
 * 以项目主目录为准：没有主目录或主目录缺失时拒绝开始。
 *
 * @param input.project - Goal 所属项目。
 * @param input.workspace - 当前 Goal 记录的执行位置；新建 Goal 草稿省略。
 * @returns 阻止说明；可以提交时返回 `undefined`。
 * @example
 * ```ts
 * const block = selectGoalScopeBlock({ project, workspace: goal.execution?.workspace });
 * ```
 */
export function selectGoalScopeBlock(input: {
  readonly project: DesktopRegisteredProject;
  readonly workspace?: BrowserGoalWorkspace;
}): GoalScopeBlock | undefined {
  const { project, workspace } = input;
  if (workspace !== undefined) {
    const folder = project.folders.find(entry => entry.path === workspace.projectRoot);
    if (folder === undefined) {
      return {
        reason: "folder-removed",
        message: "Reattach the original folder to continue this Goal.",
        path: workspace.projectRoot,
      };
    }
    if (folder.missing) {
      return {
        reason: "execution-directory-missing",
        message: "The execution directory is missing.",
        path: workspace.projectRoot,
      };
    }
    return undefined;
  }
  const main = mainFolderOf(project);
  if (main === null) {
    return {
      reason: "main-folder-required",
      message: "Set a main folder to start this Goal.",
    };
  }
  if (main.missing) {
    return {
      reason: "execution-directory-missing",
      message: "The execution directory is missing.",
      path: main.path,
    };
  }
  return undefined;
}

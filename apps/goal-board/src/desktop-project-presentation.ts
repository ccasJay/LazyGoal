import { DesktopProjectError, type DesktopRegisteredProject } from "./desktop-projects";

/**
 * 稳定错误码对应的桌面文案。
 *
 * @remarks
 * 每个码都同时说明原因与下一步，避免只报告失败。未知码回退到带码的通用说明，便于定位。
 */
const projectErrorMessages: Record<string, string> = {
  access_token_missing: "The desktop connection is not ready.",
  project_not_found: "That directory does not exist or is not a folder.",
  project_locked: "Another LazyGoal instance is using that project.",
  project_closing: "This project is still closing. Try again in a moment.",
  project_model_configuration_required:
    "Add a provider and select a default model in Settings, then open the project again.",
  project_settings_invalid:
    "The LazyGoal settings file is invalid. Check the JSON syntax and the provider, model, and selection entries in settings.json, then open the project again.",
  project_open_failed: "The project could not be opened.",
  project_goal_unreadable: "This project cannot be opened because saved Goal data could not be read.",
  project_close_failed: "The project could not be closed.",
  project_identity_changed:
    "This directory now resolves to a different workspace, so LazyGoal will not open it as this project. Remove it and add the directory again.",
  project_not_registered: "This project is no longer registered.",
  project_registry_invalid:
    "The project list file is invalid. Fix or delete projects.json in the LazyGoal home folder, then try again.",
  directory_missing: "This project directory is missing. Restore it, or remove the project from the list.",
  invalid_project_request: "The selected path cannot be opened.",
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
 * 由项目根目录派生展示名称。
 *
 * @param root - 规范化后的项目根目录。
 * @returns 路径末段，没有末段时返回原路径。
 * @example
 * ```ts
 * projectName("/workspace/project"); // "project"
 * ```
 */
export function projectName(root: string): string {
  return root.split(/[\\/]/).filter(Boolean).at(-1) ?? root;
}

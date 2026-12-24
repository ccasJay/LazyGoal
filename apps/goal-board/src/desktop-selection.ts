import {
  readConnection,
  selectWorkspaceForConnection,
} from "./api-connection";
import { createProject, DesktopProjectError, type DesktopRegisteredProject } from "./desktop-projects";

/** 恢复上次查看项目时使用的 cookie 名称。 */
const LAST_PROJECT_COOKIE = "lazygoal_desktop_project";

/**
 * 读取上次查看的项目。
 *
 * @returns 项目标识；从未保存或存储不可用时返回 `null`。
 * @example
 * ```ts
 * const projectId = readLastProjectId();
 * ```
 */
export function readLastProjectId(): string | null {
  try {
    const entry = document.cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${LAST_PROJECT_COOKIE}=`));
    if (entry === undefined) return null;
    const value = decodeURIComponent(entry.slice(LAST_PROJECT_COOKIE.length + 1));
    return value.length === 0 ? null : value;
  } catch {
    return null;
  }
}

/**
 * 更新下次启动时恢复的项目。
 *
 * @param projectId - 项目身份；为 `null` 时清除上次选择。
 * @remarks 只保存标识，不保存本机路径。写入失败不影响当前会话。
 * @example
 * ```ts
 * rememberLastProject("project-1");
 * ```
 */
export function rememberLastProject(projectId: string | null): void {
  try {
    const value = projectId === null ? "" : encodeURIComponent(projectId);
    const maxAge = projectId === null ? 0 : 31536000;
    document.cookie = `${LAST_PROJECT_COOKIE}=${value}; path=/; max-age=${maxAge}; samesite=strict`;
  } catch {
    // 保存失败只影响下次启动的选择。
  }
}

/**
 * 创建项目并选为当前 Assistant 环境。
 *
 * @param name - 用户输入的项目名称。
 * @returns 项目创建并选定后完成。创建途中宿主已切换时不改变新宿主的选择。
 * @example
 * ```ts
 * await createAndSelectProject("Desktop Suite");
 * ```
 */
export async function createAndSelectProject(name: string): Promise<void> {
  const connectionAtStart = readConnection();
  if (connectionAtStart === undefined) throw new Error("desktop_connection_missing");
  const created = await createProject(name);
  if (readConnection() !== connectionAtStart) return;
  if (selectWorkspaceForConnection(connectionAtStart, created.projectId)) {
    rememberLastProject(created.projectId);
  }
}

/**
 * 请求用户选择一个目录。
 *
 * @remarks
 * 常规构建调用原生目录选择器。UI harness 构建把选择交给测试命令，使自动化能用固定目录
 * 驱动真实登记链路。
 *
 * @returns 选中的绝对路径；用户取消时返回 `null`。
 * @example
 * ```ts
 * const directory = await chooseProjectDirectory();
 * ```
 */
export async function chooseProjectDirectory(): Promise<string | null> {
  if (import.meta.env.MODE === "ui-harness") {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string | null>("ui_harness_project_directory");
  }
  const { open } = await import("@tauri-apps/plugin-dialog");
  const directory = await open({ directory: true, multiple: false, title: "Add folder" });
  return typeof directory === "string" ? directory : null;
}

/**
 * 从系统选择器登记带主目录的环境，不启动旧项目执行实例。
 *
 * @remarks 用户取消不创建项目。已有同一主目录时复用项目，登记失败不会留下空壳；
 * 选择文件夹不向模型发消息，也不改变工作区写入审批。
 * @param projects - 当前宿主已登记的项目。
 * @param choose - 原生目录选择器（测试可注入取消或路径）。
 * @example
 * ```ts
 * await registerAndSelectFolder(projects);
 * ```
 */
export async function registerAndSelectFolder(
  projects: readonly DesktopRegisteredProject[],
  choose: () => Promise<string | null> = chooseProjectDirectory,
): Promise<void> {
  const connection = readConnection();
  if (connection === undefined) throw new Error("desktop_connection_missing");
  const directory = await choose();
  if (!directory || readConnection() !== connection) return;
  const matches = projects.filter(project => project.folders.some(folder =>
    folder.folderId === project.mainFolderId && folder.path === directory));
  if (matches.length > 1) throw new DesktopProjectError("project_folder_ambiguous");
  const name = (directory.split(/[\\/]/).filter(Boolean).at(-1)?.trim() || "Project").slice(0, 72).replace(/[\uD800-\uDBFF]$/, "");
  const project = matches[0] ?? await createProject(name, undefined, directory);
  if (readConnection() !== connection) return;
  if (selectWorkspaceForConnection(connection, project.projectId)) rememberLastProject(project.projectId);
}

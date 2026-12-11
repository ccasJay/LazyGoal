import {
  readConnection,
  selectWorkspaceForConnection,
} from "./api-connection";
import { createProject, DesktopProjectError, openRegisteredProject, type DesktopRegisteredProject } from "./desktop-projects";
import { folderSetupAction } from "./desktop-project-presentation";

/** 恢复上次查看项目时使用的 cookie 名称。 */
const LAST_PROJECT_COOKIE = "lazygoal_desktop_project";

/**
 * 切换项目后需要在新项目里继续完成的界面意图。
 *
 * @remarks
 * 切换项目会重建整个工作台，因此「在某个项目里新建 Goal」或「打开某个项目的某个 Goal」
 * 先记录意图，再由新挂载的界面消费一次。意图只对写入时的目标项目有效。
 *
 * @example
 * ```ts
 * requestProjectIntent("a1b2", { kind: "draft" });
 * ```
 */
export type ProjectIntent =
  | { readonly kind: "overview"; readonly target: "heading" | "setup" | "add-folder" }
  | { readonly kind: "draft" }
  | { readonly kind: "goal"; readonly goalId: string };

interface PendingIntent {
  readonly projectId: string;
  readonly intent: ProjectIntent;
}

/** 界面意图写入后广播的事件名；当前项目已挂载时由监听方立即消费。 */
export const PROJECT_INTENT_EVENT = "lazygoal:project-intent";

let pendingIntent: PendingIntent | null = null;

/**
 * 记录切换项目后要执行的界面意图。
 *
 * @remarks
 * 目标项目已经挂载时不会重建界面，因此记录后广播 {@link PROJECT_INTENT_EVENT}，由当前
 * 挂载的界面立即消费；目标项目不同时由切换后的界面在挂载时消费。
 *
 * @param projectId - 目标项目身份。
 * @param intent - 在新项目中执行的界面动作。
 * @example
 * ```ts
 * requestProjectIntent(project.projectId, { kind: "draft" });
 * ```
 */
export function requestProjectIntent(projectId: string, intent: ProjectIntent): void {
  pendingIntent = { projectId, intent };
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PROJECT_INTENT_EVENT));
}

/**
 * 取出属于指定项目的界面意图。
 *
 * @remarks
 * 只有目标项目匹配时才消费，因此切换过程中其他项目的界面不会误取。遗留意图由
 * {@link discardProjectIntent} 在界面切到别的项目时丢弃。
 *
 * @param projectId - 当前挂载的项目身份。
 * @returns 该项目的意图；没有或属于其他项目时返回 `null`。
 * @example
 * ```ts
 * const intent = takeProjectIntent(projectId);
 * ```
 */
export function takeProjectIntent(projectId: string): ProjectIntent | null {
  if (pendingIntent === null || pendingIntent.projectId !== projectId) return null;
  const intent = pendingIntent.intent;
  pendingIntent = null;
  return intent;
}

/**
 * 丢弃不属于目标项目的界面意图。
 *
 * @remarks
 * 界面即将切到目标项目时调用：旧项目遗留的意图不会在用户将来回到该项目时突然生效。
 *
 * @param projectId - 界面正在切换到的项目身份。
 * @example
 * ```ts
 * discardProjectIntent(projectId);
 * ```
 */
export function discardProjectIntent(projectId: string): void {
  if (pendingIntent !== null && pendingIntent.projectId !== projectId) pendingIntent = null;
}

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
 * 打开已登记项目并切换界面到它。
 *
 * @remarks
 * 打开请求可能跨过一次 sidecar 重启；只有发起时的连接仍是当前连接才切换项目。项目没有
 * 可用主目录时直接选择项目，用户可在概览里添加目录或设置主目录。
 *
 * @param project - 登记表中当前的项目与目录状态。
 * @returns 界面已切换到该项目时完成。
 * @throws 服务端拒绝或传输失败时抛出 `DesktopProjectError`；项目仍保留在侧栏。
 * @example
 * ```ts
 * await openAndSelectProject(project);
 * ```
 */
export async function openAndSelectProject(project: DesktopRegisteredProject): Promise<void> {
  const connectionAtStart = readConnection();
  if (connectionAtStart === undefined) throw new Error("desktop_connection_missing");
  discardProjectIntent(project.projectId);
  if (project.state !== "opened" && folderSetupAction(project) === null) {
    await openRegisteredProject(project.projectId);
  }
  if (readConnection() !== connectionAtStart) return;
  if (selectWorkspaceForConnection(connectionAtStart, project.projectId)) {
    rememberLastProject(project.projectId);
  }
}

/**
 * 创建项目并进入其概览；待用户配置主目录后再打开项目实例。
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
  requestProjectIntent(created.projectId, { kind: "overview", target: "setup" });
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
 * 从系统选择器创建带主目录的项目，并打开未发送的首个 Goal 草稿。
 *
 * @remarks 用户取消不创建项目。已有同一主目录时复用项目，登记失败不会留下空壳；
 * 选择文件夹不向模型发消息，也不改变工作区写入审批。
 * @param projects - 当前宿主已登记的项目。
 * @param choose - 原生目录选择器（测试可注入取消或路径）。
 * @example
 * ```ts
 * await startProjectFromFolder(projects);
 * ```
 */
export async function startProjectFromFolder(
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
  // 先完成打开，失败时项目仍在侧栏可重试，但不会遗留待发送的草稿意图。
  if (project.state !== "opened") await openRegisteredProject(project.projectId);
  if (readConnection() !== connection) return;
  requestProjectIntent(project.projectId, { kind: "draft" });
  if (selectWorkspaceForConnection(connection, project.projectId)) rememberLastProject(project.projectId);
}

let pendingSidebarFocus: string | null = null;

/**
 * 记录切换项目后需要恢复焦点的侧栏行。
 *
 * @remarks
 * 切换项目会重建整个侧栏，被操作的行随之销毁。行用稳定的 `data-nav-key` 标识自身；新挂载
 * 的侧栏在挂载时消费一次该标识并把焦点放回同一行，使键盘用户不丢失当前位置。只在确实
 * 会发生重建的切换前调用，否则标识会留到下一次挂载。
 *
 * @param navKey - 目标行的稳定标识。
 * @example
 * ```ts
 * requestSidebarFocus(`${projectId}/project`);
 * ```
 */
export function requestSidebarFocus(navKey: string): void {
  pendingSidebarFocus = navKey;
}

/**
 * 取出待恢复的侧栏行标识。
 *
 * @returns 待恢复的行标识；没有时返回 `null`。读取即消费，避免焦点在后续渲染中跳动。
 * @example
 * ```ts
 * const navKey = takeSidebarFocus();
 * ```
 */
export function takeSidebarFocus(): string | null {
  const navKey = pendingSidebarFocus;
  pendingSidebarFocus = null;
  return navKey;
}

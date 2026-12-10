import {
  browserGoalListBinding,
  isRecord,
  type BrowserGoalList,
} from "../../../packages/web-contracts/src/index";
import { apiUrl, projectApiPath, readAccessToken } from "./api-connection";

/**
 * 项目启动时无法读取的 Goal 及其失败类别。
 *
 * @remarks
 * 类别与 sidecar 的诊断一致，不携带快照正文。
 *
 * @example
 * ```ts
 * const goal: DesktopUnreadableGoal = { goalId: "goal-1", category: "invalid_snapshot" };
 * ```
 */
export interface DesktopUnreadableGoal {
  /** 无法读取的 Goal 稳定标识。 */
  readonly goalId: string;
  /** 失败阶段的可定位分类。 */
  readonly category: "unsupported_version" | "invalid_snapshot" | "read_failed" | "snapshot_missing";
}

/**
 * 项目登记的一个本地目录及其当前状态。
 *
 * @remarks
 * `path` 是添加时 realpath 规范化后的绝对路径，同一项目内不重复；同一 Git 仓库的两个
 * 子目录仍是两个独立条目。`branch` 是该目录当前检出的分支，非 Git 仓库或读取失败时为
 * `null`。`missing` 表示这次读取时目录已不存在，此时项目不能从该目录启动新 Goal，但已
 * 创建的 Goal 历史和其中记录的旧执行位置不受影响。
 *
 * @example
 * ```ts
 * const folder: DesktopProjectFolder = {
 *   folderId: "folder-1",
 *   path: "/workspace/project",
 *   branch: "main",
 *   missing: false,
 * };
 * ```
 */
export interface DesktopProjectFolder {
  /** 项目内唯一的目录标识。 */
  readonly folderId: string;
  /** 添加时规范化的绝对路径。 */
  readonly path: string;
  /** 该目录当前 Git 分支；非 Git 仓库或读取失败时为 `null`。 */
  readonly branch: string | null;
  /** 这次读取时目录是否已不存在。 */
  readonly missing: boolean;
}

/**
 * 项目实例当前是否可用。
 *
 * @remarks
 * `opened` 表示 sidecar 已装配实例且主目录可用，可以受理 Goal 请求；`closed` 表示
 * 尚未装配；`failed` 表示装配失败；`unavailable` 表示项目没有主目录或主目录已缺失。
 * 后两者都在 `error` 中给出稳定原因，项目仍留在侧栏。
 *
 * @example
 * ```ts
 * const state: DesktopRegisteredProjectState = "unavailable";
 * ```
 */
export type DesktopRegisteredProjectState = "opened" | "closed" | "failed" | "unavailable";

/**
 * 项目登记表中的一个项目及其当前状态。
 *
 * @remarks
 * `projectId` 是项目身份，与目录和 Git 仓库身份无关；名称来自用户输入。`state`、`error`
 * 与诊断是这次读取时的运行状态。`mainFolderId` 为空或指向的目录已缺失时，项目不能创建
 * 新 Goal，但既有 Goal 仍按各自记录的执行目录读取。
 *
 * @example
 * ```ts
 * const project: DesktopRegisteredProject = {
 *   projectId: "project-1",
 *   name: "Desktop Suite",
 *   mainFolderId: "folder-1",
 *   folders: [{ folderId: "folder-1", path: "/workspace/alpha", branch: "main", missing: false }],
 *   state: "opened",
 * };
 * ```
 */
export interface DesktopRegisteredProject {
  /** 项目身份，与目录和 Git 仓库身份无关。 */
  readonly projectId: string;
  /** 用户指定的项目名称。 */
  readonly name: string;
  /** 新 Goal 的启动目录；没有主目录时为 `null`。 */
  readonly mainFolderId: string | null;
  /** 项目已登记的本地目录，顺序与登记表一致。 */
  readonly folders: readonly DesktopProjectFolder[];
  /** 这次读取时的运行状态。 */
  readonly state: DesktopRegisteredProjectState;
  /** 当前不可用的稳定原因。 */
  readonly error?: string;
  /** 阻止打开的 Goal 诊断；仅 `project_goal_unreadable` 时存在。 */
  readonly diagnosis?: DesktopUnreadableGoal;
  /** 已打开项目本次启动被隔离的 Goal 诊断。 */
  readonly unreadableGoals?: readonly DesktopUnreadableGoal[];
}

/**
 * 已装配项目向界面提供的摘要。
 *
 * @remarks
 * 打开登记项目成功后返回，用于确认界面应切换到哪个项目。`mainFolderRoot` 是本次打开
 * 使用的主目录绝对路径；项目没有主目录时打开会被拒绝，因此成功的摘要总有该路径。
 *
 * @example
 * ```ts
 * const summary: DesktopProjectSummary = {
 *   projectId: "project-1",
 *   name: "Desktop Suite",
 *   mainFolderRoot: "/workspace/alpha",
 * };
 * ```
 */
export interface DesktopProjectSummary {
  /** 已装配项目的身份。 */
  readonly projectId: string;
  /** 项目名称。 */
  readonly name: string;
  /** 本次打开使用的主目录绝对路径。 */
  readonly mainFolderRoot: string;
}

const unreadableCategories: ReadonlySet<string> = new Set([
  "unsupported_version",
  "invalid_snapshot",
  "read_failed",
  "snapshot_missing",
]);

const registeredStates: ReadonlySet<string> = new Set(["opened", "closed", "failed", "unavailable"]);

/**
 * 项目请求失败时携带的稳定错误码。
 *
 * @remarks
 * 服务端拒绝与本地传输/解析失败都归为同一类型；`code` 可直接映射为界面文案。
 * 拒绝打开项目的不可读快照另带 `diagnosis`。
 *
 * @example
 * ```ts
 * try {
 *   await listProjectRegistry();
 * } catch (error) {
 *   if (error instanceof DesktopProjectError) console.warn(error.code);
 * }
 * ```
 */
export class DesktopProjectError extends Error {
  constructor(
    /** 服务端错误码，或本地传输/解析阶段的稳定错误码。 */
    readonly code: string,
    /** 阻止打开项目的 Goal 诊断；仅在 `project_goal_unreadable` 时存在。 */
    readonly diagnosis?: DesktopUnreadableGoal,
  ) {
    super(code);
    this.name = "DesktopProjectError";
  }
}

function authorization(): Headers {
  const token = readAccessToken();
  if (token.length === 0) throw new DesktopProjectError("access_token_missing");
  return new Headers({ authorization: `Bearer ${token}`, accept: "application/json" });
}

function parseUnreadableGoal(value: unknown): DesktopUnreadableGoal | undefined {
  if (!isRecord(value)) return undefined;
  const { goalId, category } = value;
  if (typeof goalId !== "string" || goalId.length === 0) return undefined;
  if (typeof category !== "string" || !unreadableCategories.has(category)) return undefined;
  return { goalId, category: category as DesktopUnreadableGoal["category"] };
}

function parseUnreadableGoals(value: unknown): readonly DesktopUnreadableGoal[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new DesktopProjectError("invalid_project_response");
  return value.map((entry) => {
    const goal = parseUnreadableGoal(entry);
    if (goal === undefined) throw new DesktopProjectError("invalid_project_response");
    return goal;
  });
}

function parseFolder(value: unknown): DesktopProjectFolder {
  if (!isRecord(value)) throw new DesktopProjectError("invalid_project_response");
  const { folderId, path, branch, missing } = value;
  if (typeof folderId !== "string" || folderId.length === 0) {
    throw new DesktopProjectError("invalid_project_response");
  }
  if (typeof path !== "string" || path.length === 0) {
    throw new DesktopProjectError("invalid_project_response");
  }
  if (branch !== null && typeof branch !== "string") throw new DesktopProjectError("invalid_project_response");
  if (typeof missing !== "boolean") throw new DesktopProjectError("invalid_project_response");
  return { folderId, path, branch, missing };
}

function parseRegisteredProject(value: unknown): DesktopRegisteredProject {
  if (!isRecord(value)) throw new DesktopProjectError("invalid_project_response");
  const { projectId, name, mainFolderId, folders, state, error, diagnosis, unreadableGoals } = value;
  if (typeof projectId !== "string" || projectId.length === 0) {
    throw new DesktopProjectError("invalid_project_response");
  }
  if (typeof name !== "string" || name.length === 0) throw new DesktopProjectError("invalid_project_response");
  if (mainFolderId !== null && (typeof mainFolderId !== "string" || mainFolderId.length === 0)) {
    throw new DesktopProjectError("invalid_project_response");
  }
  if (!Array.isArray(folders)) throw new DesktopProjectError("invalid_project_response");
  if (typeof state !== "string" || !registeredStates.has(state)) {
    throw new DesktopProjectError("invalid_project_response");
  }
  const parsedDiagnosis = parseUnreadableGoal(diagnosis);
  const diagnostics = parseUnreadableGoals(unreadableGoals);
  return {
    projectId,
    name,
    mainFolderId,
    folders: folders.map(parseFolder),
    state: state as DesktopRegisteredProjectState,
    ...(typeof error === "string" && error.length > 0 ? { error } : {}),
    ...(parsedDiagnosis === undefined ? {} : { diagnosis: parsedDiagnosis }),
    ...(diagnostics === undefined ? {} : { unreadableGoals: diagnostics }),
  };
}

function parseSummary(value: unknown): DesktopProjectSummary {
  if (!isRecord(value)) throw new DesktopProjectError("invalid_project_response");
  const { projectId, name, mainFolderRoot } = value;
  if (typeof projectId !== "string" || projectId.length === 0) {
    throw new DesktopProjectError("invalid_project_response");
  }
  if (typeof name !== "string" || name.length === 0) throw new DesktopProjectError("invalid_project_response");
  if (typeof mainFolderRoot !== "string" || mainFolderRoot.length === 0) {
    throw new DesktopProjectError("invalid_project_response");
  }
  return { projectId, name, mainFolderRoot };
}

async function readError(response: Response): Promise<DesktopProjectError> {
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body.error === "string" && body.error.length > 0) {
      return new DesktopProjectError(body.error, parseUnreadableGoal(body.diagnosis));
    }
  } catch {
    // 非 JSON 响应按状态码归类。
  }
  return new DesktopProjectError(`http_${response.status}`);
}

async function readProjectJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new DesktopProjectError("invalid_project_response");
  }
}

/** 读取响应信封中的 `project` 字段；信封不符合契约时归为响应错误。 */
async function readProjectEnvelope(response: Response): Promise<DesktopRegisteredProject> {
  const body = await readProjectJson(response);
  if (!isRecord(body)) throw new DesktopProjectError("invalid_project_response");
  return parseRegisteredProject(body.project);
}

function registryPath(projectId: string, path: string): string {
  return `/api/project-registry/${encodeURIComponent(projectId)}${path}`;
}

async function sendRegistry(
  path: string,
  method: "POST" | "PUT" | "DELETE",
  body?: unknown,
  signal?: AbortSignal,
): Promise<Response> {
  const headers = authorization();
  if (body !== undefined) headers.set("content-type", "application/json");
  const response = await fetch(apiUrl(path), {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    ...(signal === undefined ? {} : { signal }),
  });
  if (!response.ok) throw await readError(response);
  return response;
}

async function writeRegistry(...args: Parameters<typeof sendRegistry>): Promise<DesktopRegisteredProject> {
  return readProjectEnvelope(await sendRegistry(...args));
}

/**
 * 读取项目登记表及其当前状态。
 *
 * @remarks
 * 登记表是侧栏的权威来源；这次读取同时报告每个项目是否已装配、最近一次打开失败的
 * 原因，以及每个登记目录是否仍然存在。登记表文件损坏时以 `project_registry_invalid`
 * 拒绝。
 *
 * @param signal - 取消请求的信号。
 * @returns 按登记顺序排列的项目。
 * @throws 未注入桌面连接、请求失败或响应不符合契约时抛出 `DesktopProjectError`。
 * @example
 * ```ts
 * const projects = await listProjectRegistry();
 * ```
 */
export async function listProjectRegistry(
  signal?: AbortSignal,
): Promise<readonly DesktopRegisteredProject[]> {
  const response = await fetch(apiUrl("/api/project-registry"), {
    headers: authorization(),
    signal,
  });
  if (!response.ok) throw await readError(response);
  const body = await readProjectJson(response);
  if (!isRecord(body) || !Array.isArray(body.projects)) {
    throw new DesktopProjectError("invalid_project_response");
  }
  return body.projects.map(parseRegisteredProject);
}

/**
 * 创建项目，可同时登记用户选择的主目录。
 *
 * @remarks
 * 名称去掉首尾空白后必须为 1 到 72 个字符。项目身份由 sidecar 生成；提供目录则一次登记
 * 主目录，省略时可稍后从概览添加。创建不会装配项目实例；需要受理
 * Goal 请求时再调用 {@link openRegisteredProject}。
 *
 * @param name - 用户输入或取自文件夹的项目名称。
 * @param signal - 取消请求的信号。
 * @param directory - 可选的首个目录；创建失败不会留下空项目。
 * @returns 新建项目及其当前状态。
 * @throws 未注入桌面连接或响应不符合契约时抛出 `DesktopProjectError`；服务端拒绝时错误码
 * 为 `invalid_project_request` 或 `project_registry_invalid`。
 * @example
 * ```ts
 * const project = await createProject("Desktop Suite");
 * ```
 */
export async function createProject(
  name: string,
  signal?: AbortSignal,
  directory?: string,
): Promise<DesktopRegisteredProject> {
  return await writeRegistry("/api/project-registry", "POST", { name, directory }, signal);
}

/**
 * 为一个项目添加本地目录。
 *
 * @remarks
 * 目录由 sidecar 规范化成绝对路径并保存在该项目下。同一项目内重复添加同一路径返回已有
 * 条目而不是新建条目；同一仓库的两个不同子目录是两个独立条目。第一个目录自动成为主目录；后续添加不会替换主目录。
 *
 * @param projectId - 目标项目身份。
 * @param directory - 用户选择的目录绝对路径。
 * @param signal - 取消请求的信号。
 * @returns 服务端规范化后的目标目录，以及是否由本次操作新增；重复或符号链接别名返回已有目录。
 * @throws 未注入桌面连接或响应不符合契约时抛出 `DesktopProjectError`；服务端拒绝时错误码
 * 为 `project_not_registered`、`project_not_found`、`invalid_project_request` 或
 * `project_registry_invalid`。
 * @example
 * ```ts
 * const { folder, added } = await addProjectFolder("project-1", "/workspace/alpha");
 * ```
 */
export async function addProjectFolder(
  projectId: string,
  directory: string,
  signal?: AbortSignal,
): Promise<{ readonly folder: DesktopProjectFolder; readonly added: boolean }> {
  const body = await readProjectJson(await sendRegistry(registryPath(projectId, "/folders"), "POST", { directory }, signal));
  if (!isRecord(body) || !isRecord(body.folderAddition) || typeof body.folderAddition.added !== "boolean") {
    throw new DesktopProjectError("invalid_project_response");
  }
  const { folderId, added } = body.folderAddition;
  const folder = parseRegisteredProject(body.project).folders.find(item => item.folderId === folderId);
  if (folder === undefined) throw new DesktopProjectError("invalid_project_response");
  return { folder, added };
}

/**
 * 从项目中移除一个目录。
 *
 * @remarks
 * 移除只解除目录与项目的挂载关系：以该目录启动的 Goal 及其历史仍保留，重新添加同一路径
 * 后可以继续执行。移除主目录会把主目录置空，此后创建新 Goal 需要先设置主目录。
 *
 * @param projectId - 目标项目身份。
 * @param folderId - 要移除的目录标识。
 * @param signal - 取消请求的信号。
 * @returns 更新后的项目。
 * @throws 未注入桌面连接或响应不符合契约时抛出 `DesktopProjectError`；服务端拒绝时错误码
 * 为 `project_not_registered`、`project_folder_not_found`、`invalid_project_request` 或
 * `project_registry_invalid`。
 * @example
 * ```ts
 * const project = await removeProjectFolder("project-1", "folder-1");
 * ```
 */
export async function removeProjectFolder(
  projectId: string,
  folderId: string,
  signal?: AbortSignal,
): Promise<DesktopRegisteredProject> {
  return await writeRegistry(
    registryPath(projectId, `/folders/${encodeURIComponent(folderId)}`),
    "DELETE",
    undefined,
    signal,
  );
}

/**
 * 把项目的主目录改为另一个已登记目录。
 *
 * @remarks
 * 主目录只决定后续新 Goal 的启动目录；已创建的 Goal 继续使用各自的执行位置。切换主目录
 * 不改变任何目录的挂载关系，也不会装配或关闭项目实例。
 *
 * @param projectId - 目标项目身份。
 * @param folderId - 新的主目录标识，必须是该项目已登记的目录。
 * @param signal - 取消请求的信号。
 * @returns 更新后的项目。
 * @throws 未注入桌面连接或响应不符合契约时抛出 `DesktopProjectError`；服务端拒绝时错误码
 * 为 `project_not_registered`、`project_folder_not_found`、`invalid_project_request` 或
 * `project_registry_invalid`。
 * @example
 * ```ts
 * const project = await setMainFolder("project-1", "folder-2");
 * ```
 */
export async function setMainFolder(
  projectId: string,
  folderId: string,
  signal?: AbortSignal,
): Promise<DesktopRegisteredProject> {
  return await writeRegistry(registryPath(projectId, "/main-folder"), "PUT", { folderId }, signal);
}

/**
 * 按登记标识打开项目实例。
 *
 * @remarks
 * 启动目录由 sidecar 从登记表读取，调用方不能再指定路径。项目没有主目录时以
 * `project_main_folder_required` 拒绝；主目录已不存在时以 `directory_missing` 拒绝。
 *
 * @param projectId - 登记表中的项目身份。
 * @param signal - 取消请求的信号。
 * @returns 打开后的项目摘要。
 * @throws 未注入桌面连接或响应不符合契约时抛出 `DesktopProjectError`；服务端拒绝时错误码
 * 为 `project_not_registered`、`project_main_folder_required`、`directory_missing`、
 * `invalid_project_request`、`project_registry_invalid` 或 `project_open_failed`；
 * `project_goal_unreadable` 另带诊断。
 * @example
 * ```ts
 * const project = await openRegisteredProject("project-1");
 * ```
 */
export async function openRegisteredProject(
  projectId: string,
  signal?: AbortSignal,
): Promise<DesktopProjectSummary> {
  const response = await fetch(apiUrl(registryPath(projectId, "/open")), {
    method: "POST",
    headers: authorization(),
    signal,
  });
  if (!response.ok) throw await readError(response);
  return parseSummary(await readProjectJson(response));
}

/**
 * 关闭一个已打开项目。
 *
 * @remarks
 * 关闭会停止该项目后续请求；sidecar 把未知标识视为已关闭，因此重复关闭成功。关闭不影响
 * 登记表，项目仍留在侧栏。
 *
 * @param projectId - 要关闭的项目身份。
 * @param signal - 取消请求的信号。
 * @throws 未注入桌面连接或 sidecar 关闭失败时抛出 `DesktopProjectError`。
 * @example
 * ```ts
 * await closeProject("project-1");
 * ```
 */
export async function closeProject(projectId: string, signal?: AbortSignal): Promise<void> {
  const response = await fetch(apiUrl(`/api/projects/${encodeURIComponent(projectId)}`), {
    method: "DELETE",
    headers: authorization(),
    signal,
  });
  if (response.ok) return;
  throw await readError(response);
}

/**
 * 读取某个项目的 Goal 列表。
 *
 * @remarks
 * 请求显式携带目标项目，不依赖界面当前选择，因此多个项目可以同时读取而不互相覆盖。
 * 项目尚未打开时以 404 `project_not_open` 拒绝。
 *
 * @param projectId - 目标项目身份。
 * @param signal - 取消请求的信号。
 * @returns 该项目当前的 Goal 列表。
 * @throws 未注入桌面连接、请求失败或响应不符合契约时抛出 `DesktopProjectError`。
 * @example
 * ```ts
 * const goals = await listProjectGoals("project-1");
 * ```
 */
export async function listProjectGoals(
  projectId: string,
  signal?: AbortSignal,
): Promise<BrowserGoalList> {
  const response = await fetch(apiUrl(projectApiPath(projectId, "/api/goals")), {
    headers: authorization(),
    signal,
  });
  if (!response.ok) throw await readError(response);
  const value: unknown = await readProjectJson(response);
  const result = browserGoalListBinding.read(value, "strip");
  if (!result.ok) throw new DesktopProjectError("invalid_project_response");
  return result.data;
}

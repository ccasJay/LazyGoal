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
 * 桌面宿主持有的一个已打开项目。
 *
 * @remarks
 * `workspaceId` 按项目根目录计算，重复打开同一目录得到相同标识；`workspaceRoot` 是规范化
 * 后的绝对路径，用于展示与区分同名目录。两者都由 sidecar 的项目路由返回。
 * `unreadableGoals` 只列出本次启动被隔离的 Goal；省略表示没有。
 *
 * @example
 * ```ts
 * const project: DesktopProjectSummary = {
 *   workspaceId: "a1b2",
 *   workspaceRoot: "/workspace/project",
 * };
 * ```
 */
export interface DesktopProjectSummary {
  /** 项目作用域路由使用的稳定标识。 */
  readonly workspaceId: string;
  /** 规范化后的项目根目录。 */
  readonly workspaceRoot: string;
  /** 本次启动被隔离的不可读 Goal 诊断。 */
  readonly unreadableGoals?: readonly DesktopUnreadableGoal[];
}

const unreadableCategories: ReadonlySet<string> = new Set([
  "unsupported_version",
  "invalid_snapshot",
  "read_failed",
  "snapshot_missing",
]);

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
 *   await listProjects();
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

function parseProject(value: unknown): DesktopProjectSummary {
  if (!isRecord(value)) throw new DesktopProjectError("invalid_project_response");
  const { workspaceId, workspaceRoot, unreadableGoals } = value;
  if (typeof workspaceId !== "string" || workspaceId.length === 0) {
    throw new DesktopProjectError("invalid_project_response");
  }
  if (typeof workspaceRoot !== "string" || workspaceRoot.length === 0) {
    throw new DesktopProjectError("invalid_project_response");
  }
  const diagnostics = parseUnreadableGoals(unreadableGoals);
  return {
    workspaceId,
    workspaceRoot,
    ...(diagnostics === undefined ? {} : { unreadableGoals: diagnostics }),
  };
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

/**
 * 读取 sidecar 当前打开的项目。
 *
 * @param signal - 取消请求的信号。
 * @returns 已打开项目列表；顺序由 sidecar 决定。
 * @throws 未注入桌面连接、请求失败或响应不符合契约时抛出 `DesktopProjectError`。
 * @example
 * ```ts
 * const projects = await listProjects();
 * ```
 */
export async function listProjects(signal?: AbortSignal): Promise<readonly DesktopProjectSummary[]> {
  const response = await fetch(apiUrl("/api/projects"), {
    headers: authorization(),
    signal,
  });
  if (!response.ok) throw await readError(response);
  const body = await readProjectJson(response);
  if (!isRecord(body) || !Array.isArray(body.projects)) {
    throw new DesktopProjectError("invalid_project_response");
  }
  return body.projects.map(parseProject);
}

/**
 * 按目录打开项目。
 *
 * @remarks
 * 已打开的项目复用现有实例并返回同一标识，因此重复打开不会新建项目。错误码
 * `project_model_configuration_required` 表示 sidecar 的 Home 缺少 Provider 或默认模型选择；
 * `project_settings_invalid` 表示 `settings.json` 的 JSON 语法或结构无效。补齐或修正配置后
 * 可以重新打开同一目录。
 *
 * @param directory - 用户选择的项目根目录绝对路径。
 * @param signal - 取消请求的信号。
 * @returns 打开后的项目身份。
 * @throws 未注入桌面连接或响应不符合契约时抛出 `DesktopProjectError`；服务端拒绝时，
 * 错误码为 `project_not_found`、`project_locked`、`project_closing`、`project_model_configuration_required`、
 * `project_settings_invalid`、`project_goal_unreadable`、`invalid_project_request` 或 `project_open_failed`；
 * `project_goal_unreadable` 另带 `diagnosis`。
 * @example
 * ```ts
 * const project = await openProject("/workspace/project");
 * ```
 */
export async function openProject(
  directory: string,
  signal?: AbortSignal,
): Promise<DesktopProjectSummary> {
  const headers = authorization();
  headers.set("content-type", "application/json");
  const response = await fetch(apiUrl("/api/projects"), {
    method: "POST",
    headers,
    body: JSON.stringify({ directory }),
    signal,
  });
  if (!response.ok) throw await readError(response);
  return parseProject(await readProjectJson(response));
}

/**
 * 关闭一个已打开项目。
 *
 * @remarks
 * 关闭会停止该项目后续请求；sidecar 把未知标识视为已关闭，因此重复关闭成功。
 *
 * @param workspaceId - 要关闭的项目标识。
 * @param signal - 取消请求的信号。
 * @throws 未注入桌面连接或 sidecar 关闭失败时抛出 `DesktopProjectError`。
 * @example
 * ```ts
 * await closeProject("a1b2");
 * ```
 */
export async function closeProject(workspaceId: string, signal?: AbortSignal): Promise<void> {
  const response = await fetch(apiUrl(`/api/projects/${encodeURIComponent(workspaceId)}`), {
    method: "DELETE",
    headers: authorization(),
    signal,
  });
  if (response.ok) return;
  throw await readError(response);
}

/**
 * 登记项当前是否可用。
 *
 * @remarks
 * `failed` 与 `unavailable` 都在 `error` 中给出稳定原因，项目仍留在侧栏；`opened` 表示
 * 当前 sidecar 已装配该项目，可以受理 Goal 请求。
 *
 * @example
 * ```ts
 * const state: DesktopRegisteredProjectState = "opened";
 * ```
 */
export type DesktopRegisteredProjectState = "opened" | "closed" | "failed" | "unavailable";

/**
 * 项目登记表中的一个项目及其当前状态。
 *
 * @remarks
 * `workspaceId` 与 `workspaceRoot` 是登记表中的权威身份，`state`、`error` 与诊断是本次
 * 读取时的运行状态。目录已不存在时 `error` 为 `directory_missing`；登记目录现在解析到别的
 * 工作区身份时打开会被拒绝并报告 `project_identity_changed`。
 *
 * @example
 * ```ts
 * const project: DesktopRegisteredProject = {
 *   workspaceId: "a1b2",
 *   workspaceRoot: "/workspace/project",
 *   state: "failed",
 *   error: "project_open_failed",
 * };
 * ```
 */
export interface DesktopRegisteredProject {
  /** 添加时计算出的稳定工作区标识。 */
  readonly workspaceId: string;
  /** 添加时规范化后的项目根目录。 */
  readonly workspaceRoot: string;
  /** 本次读取时的运行状态。 */
  readonly state: DesktopRegisteredProjectState;
  /** 当前不可用的稳定原因。 */
  readonly error?: string;
  /** 阻止打开的 Goal 诊断；仅 `project_goal_unreadable` 时存在。 */
  readonly diagnosis?: DesktopUnreadableGoal;
  /** 已打开项目本次启动被隔离的 Goal 诊断。 */
  readonly unreadableGoals?: readonly DesktopUnreadableGoal[];
}

const registeredStates: ReadonlySet<string> = new Set(["opened", "closed", "failed", "unavailable"]);

function parseRegisteredProject(value: unknown): DesktopRegisteredProject {
  if (!isRecord(value)) throw new DesktopProjectError("invalid_project_response");
  const { workspaceId, workspaceRoot, state, error, diagnosis, unreadableGoals } = value;
  if (typeof workspaceId !== "string" || workspaceId.length === 0) {
    throw new DesktopProjectError("invalid_project_response");
  }
  if (typeof workspaceRoot !== "string" || workspaceRoot.length === 0) {
    throw new DesktopProjectError("invalid_project_response");
  }
  if (typeof state !== "string" || !registeredStates.has(state)) {
    throw new DesktopProjectError("invalid_project_response");
  }
  const parsedDiagnosis = parseUnreadableGoal(diagnosis);
  const diagnostics = parseUnreadableGoals(unreadableGoals);
  return {
    workspaceId,
    workspaceRoot,
    state: state as DesktopRegisteredProjectState,
    ...(typeof error === "string" && error.length > 0 ? { error } : {}),
    ...(parsedDiagnosis === undefined ? {} : { diagnosis: parsedDiagnosis }),
    ...(diagnostics === undefined ? {} : { unreadableGoals: diagnostics }),
  };
}

/**
 * 读取已登记项目及其当前状态。
 *
 * @remarks
 * 登记表是侧栏的权威来源；本次读取同时报告每个项目是否已装配、最近一次打开失败的原因，
 * 以及登记目录是否仍然存在。登记表文件损坏时以 `project_registry_invalid` 拒绝。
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
 * 登记一个本地项目目录。
 *
 * @remarks
 * 目录由 sidecar 规范化并复用现有工作区身份计算，重复添加同一目录返回同一条目。
 * 登记不会装配项目实例；需要受理 Goal 请求时再调用 {@link openRegisteredProject}。
 *
 * @param directory - 用户选择的项目根目录绝对路径。
 * @param signal - 取消请求的信号。
 * @returns 登记后的权威条目及其当前状态。
 * @throws 未注入桌面连接或响应不符合契约时抛出 `DesktopProjectError`；服务端拒绝时错误码为
 * `project_not_found`、`project_registry_invalid` 或 `invalid_project_request`。
 * @example
 * ```ts
 * const project = await addProject("/workspace/project");
 * ```
 */
export async function addProject(
  directory: string,
  signal?: AbortSignal,
): Promise<DesktopRegisteredProject> {
  const headers = authorization();
  headers.set("content-type", "application/json");
  const response = await fetch(apiUrl("/api/project-registry"), {
    method: "POST",
    headers,
    body: JSON.stringify({ directory }),
    signal,
  });
  if (!response.ok) throw await readError(response);
  const body = await readProjectJson(response);
  if (!isRecord(body)) throw new DesktopProjectError("invalid_project_response");
  return parseRegisteredProject(body.project);
}

/**
 * 按登记标识打开项目实例。
 *
 * @remarks
 * 目录由 sidecar 从登记表读取，调用方不能再指定路径。登记目录现在解析到别的工作区身份时
 * 宿主返回 `project_identity_changed` 而不装配实例，避免按错误身份读写 Goal。
 *
 * @param workspaceId - 登记表中的稳定标识。
 * @param signal - 取消请求的信号。
 * @returns 打开后的项目身份。
 * @throws 未注入桌面连接或响应不符合契约时抛出 `DesktopProjectError`；服务端拒绝时错误码为
 * `project_not_registered`、`project_identity_changed`、`project_not_found`、`project_locked`、
 * `project_closing`、`project_model_configuration_required`、`project_settings_invalid`、
 * `project_goal_unreadable` 或 `project_open_failed`；`project_goal_unreadable` 另带诊断。
 * @example
 * ```ts
 * const project = await openRegisteredProject("a1b2");
 * ```
 */
export async function openRegisteredProject(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<DesktopProjectSummary> {
  const response = await fetch(
    apiUrl(`/api/project-registry/${encodeURIComponent(workspaceId)}/open`),
    { method: "POST", headers: authorization(), signal },
  );
  if (!response.ok) throw await readError(response);
  return parseProject(await readProjectJson(response));
}

/**
 * 读取某个项目的 Goal 列表。
 *
 * @remarks
 * 请求显式携带目标项目，不依赖界面当前选择，因此多个项目可以同时读取而不互相覆盖。
 *
 * @param workspaceId - 目标项目标识。
 * @param signal - 取消请求的信号。
 * @returns 该项目当前的 Goal 列表。
 * @throws 未注入桌面连接、请求失败或响应不符合契约时抛出 `DesktopProjectError`。
 * @example
 * ```ts
 * const goals = await listProjectGoals("a1b2");
 * ```
 */
export async function listProjectGoals(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<BrowserGoalList> {
  const response = await fetch(apiUrl(projectApiPath(workspaceId, "/api/goals")), {
    headers: authorization(),
    signal,
  });
  if (!response.ok) throw await readError(response);
  const value: unknown = await readProjectJson(response);
  const result = browserGoalListBinding.read(value, "strip");
  if (!result.ok) throw new DesktopProjectError("invalid_project_response");
  return result.data;
}

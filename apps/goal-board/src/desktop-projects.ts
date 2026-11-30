import { isRecord } from "../../../packages/web-contracts/src/index";
import { apiUrl, readAccessToken } from "./api-connection";

/**
 * 桌面宿主持有的一个已打开项目。
 *
 * @remarks
 * `workspaceId` 按项目根目录计算，重复打开同一目录得到相同标识；`workspaceRoot` 是规范化
 * 后的绝对路径，用于展示与区分同名目录。两者都由 sidecar 的项目路由返回。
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
}

/**
 * 项目请求失败时携带的稳定错误码。
 *
 * @remarks
 * 服务端拒绝与本地传输/解析失败都归为同一类型；`code` 可直接映射为界面文案。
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

function parseProject(value: unknown): DesktopProjectSummary {
  if (!isRecord(value)) throw new DesktopProjectError("invalid_project_response");
  const { workspaceId, workspaceRoot } = value;
  if (typeof workspaceId !== "string" || workspaceId.length === 0) {
    throw new DesktopProjectError("invalid_project_response");
  }
  if (typeof workspaceRoot !== "string" || workspaceRoot.length === 0) {
    throw new DesktopProjectError("invalid_project_response");
  }
  return { workspaceId, workspaceRoot };
}

async function readErrorCode(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body.error === "string" && body.error.length > 0) return body.error;
  } catch {
    // 非 JSON 响应按状态码归类。
  }
  return `http_${response.status}`;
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
  if (!response.ok) throw new DesktopProjectError(await readErrorCode(response));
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
 * 错误码为 `project_not_found`、`project_locked`、`project_model_configuration_required`、
 * `project_settings_invalid`、`invalid_project_request` 或 `project_open_failed`。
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
  if (!response.ok) throw new DesktopProjectError(await readErrorCode(response));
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
  throw new DesktopProjectError(await readErrorCode(response));
}

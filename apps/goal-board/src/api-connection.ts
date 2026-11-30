import { isRecord } from "../../../packages/web-contracts/src/index";

/**
 * 桌面宿主注入的后端连接信息。
 *
 * @remarks
 * 四个字段属于同一份连接身份：`baseUrl` 是 sidecar 的 HTTP 根地址，`token` 是 Bearer
 * 凭证，`workspaceId` 决定项目段，`hostEpoch` 标识一次 sidecar 启动实例。整体替换时
 * 只通知一次订阅者；Web 模式不注入连接，所有读取回退到浏览器地址 hash。
 *
 * @example
 * ```ts
 * const connection: ApiConnection = {
 *   baseUrl: "http://127.0.0.1:54321",
 *   token: "runtime-token",
 *   workspaceId: "ws-1",
 *   hostEpoch: "epoch-1",
 * };
 * ```
 */
export interface ApiConnection {
  /** sidecar 的 HTTP 根地址，不含末尾斜杠。 */
  readonly baseUrl: string;
  /** 所有受保护请求使用的 Bearer 凭证。 */
  readonly token: string;
  /** 请求路径插入的项目标识；尚未打开项目时为 `null`。 */
  readonly workspaceId: string | null;
  /** 后端启动实例标识；sidecar 每次启动都会产生新值。 */
  readonly hostEpoch: string;
}

let connection: ApiConnection | undefined;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function isSameConnection(left: ApiConnection, right: ApiConnection): boolean {
  return left.baseUrl === right.baseUrl
    && left.token === right.token
    && left.workspaceId === right.workspaceId
    && left.hostEpoch === right.hostEpoch;
}

/**
 * 原子替换当前连接并通知一次订阅者。
 *
 * @remarks
 * 与当前值完全相同的连接不产生通知，避免重复启动同一实例时触发多余刷新。
 *
 * @param next - 新的连接四元组。
 */
export function setConnection(next: ApiConnection): void {
  if (connection !== undefined && isSameConnection(connection, next)) return;
  connection = next;
  notify();
}

/**
 * 清除注入的连接并通知订阅者。
 *
 * @remarks
 * 已清除时不再通知；清除后 `readAccessToken` 回退到 Web 的地址 hash。
 */
export function clearConnection(): void {
  if (connection === undefined) return;
  connection = undefined;
  notify();
}

/**
 * 读取当前注入的连接；Web 模式返回 `undefined`。
 *
 * @returns 当前连接或 `undefined`；返回值在替换前保持同一引用，可作为外部存储快照。
 */
export function readConnection(): ApiConnection | undefined {
  return connection;
}

/**
 * 订阅连接替换，包括清除。
 *
 * @param listener - 连接变化时执行的回调。
 * @returns 取消订阅的清理函数。
 */
export function subscribeConnection(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readHashToken(): string {
  return typeof window === "undefined" ? "" : window.location.hash.slice(1);
}

/**
 * 读取当前请求使用的访问令牌。
 *
 * @remarks
 * 已注入连接时使用连接内的令牌；Web 模式每次实时读取地址 hash，支持不刷新页面切换
 * 带 `#token` 的本地链接。
 *
 * @returns 去除前导 `#` 后的令牌；缺少连接且不是浏览器环境时返回空串。
 * @example
 * ```ts
 * const token = readAccessToken();
 * ```
 */
export function readAccessToken(): string {
  return connection === undefined ? readHashToken() : connection.token;
}

/**
 * 订阅访问令牌变化。
 *
 * @remarks
 * 连接替换与浏览器 hash 变化都会触发回调；回调本身不携带新令牌，调用方重新读取。
 *
 * @param listener - 令牌可能变化时执行的回调。
 * @returns 取消订阅的清理函数。
 * @example
 * ```ts
 * const unsubscribe = subscribeAccessToken(() => {});
 * ```
 */
export function subscribeAccessToken(listener: () => void): () => void {
  const unsubscribeConnection = subscribeConnection(listener);
  if (typeof window === "undefined") return unsubscribeConnection;
  window.addEventListener("hashchange", listener);
  return () => {
    unsubscribeConnection();
    window.removeEventListener("hashchange", listener);
  };
}

function projectPrefix(workspaceId: string): string {
  return `/api/projects/${encodeURIComponent(workspaceId)}`;
}

/**
 * 切换当前连接指向的项目。
 *
 * @remarks
 * 只替换连接中的项目标识，保持后端地址、令牌与启动实例不变；服务端项目保持打开，
 * 切换不会停止其中正在执行的 Goal。没有注入连接时调用属于编程错误。
 *
 * @param workspaceId - 要显示的项目标识；`null` 表示回到项目选择。
 * @throws 桌面连接尚未注入时抛出 `desktop_connection_missing`。
 * @example
 * ```ts
 * selectWorkspace("ws-1");
 * ```
 */
export function selectWorkspace(workspaceId: string | null): void {
  if (connection === undefined) throw new Error("desktop_connection_missing");
  setConnection({ ...connection, workspaceId });
}

/**
 * 把 Web 的路径改写为当前连接的项目作用域路径。
 *
 * @remarks
 * 已注入项目标识时，`/api/projects*` 原样返回，其余 `/api/*` 与 `/goals/*` 前插
 * `/api/projects/{workspaceId}`；没有连接或尚未打开项目时原样返回。
 *
 * @param path - 以 `/` 开头的 Web 侧路径，可带查询串。
 * @returns 桌面 sidecar 可直接接收的路径。
 * @example
 * ```ts
 * resolveApiPath("/api/goals"); // "/api/projects/ws-1/api/goals"
 * ```
 */
export function resolveApiPath(path: string): string {
  if (connection === undefined || connection.workspaceId === null) return path;
  if (path.startsWith("/api/projects")) return path;
  if (path.startsWith("/api/") || path.startsWith("/goals/")) {
    return `${projectPrefix(connection.workspaceId)}${path}`;
  }
  return path;
}

/**
 * 生成实际请求地址。
 *
 * @remarks
 * 已注入连接时由 `baseUrl` 与 `resolveApiPath` 的结果拼接；Web 模式保持相对路径，
 * 由页面同源服务处理。
 *
 * @param path - 以 `/` 开头的 Web 侧路径，可带查询串。
 * @returns 可直接传给 `fetch` 的地址。
 * @example
 * ```ts
 * const url = apiUrl("/api/goals");
 * ```
 */
export function apiUrl(path: string): string {
  const resolved = resolveApiPath(path);
  return connection === undefined ? resolved : `${connection.baseUrl}${resolved}`;
}

type TauriWindow = Window & { readonly isTauri?: boolean; readonly __TAURI_INTERNALS__?: unknown };

/**
 * 判断页面是否运行在 Tauri WebView 中。
 *
 * @remarks
 * 生产页面的协议为 `tauri:`（Windows 为 `tauri.localhost` 主机），开发服务器仍使用
 * `http:`，因此还检查 Tauri 注入的 `isTauri` 标记与 `invoke` 依赖的 IPC 桥。
 *
 * @returns 非浏览器环境或普通 Web 页面返回 `false`。
 * @example
 * ```ts
 * if (isDesktopRuntime()) await loadBackendConnection();
 * ```
 */
export function isDesktopRuntime(): boolean {
  if (typeof window === "undefined") return false;
  if (window.location.protocol === "tauri:" || window.location.hostname === "tauri.localhost") return true;
  const tauriWindow = window as TauriWindow;
  return tauriWindow.isTauri === true || tauriWindow.__TAURI_INTERNALS__ !== undefined;
}

function readNonEmptyString(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) throw new Error("invalid_backend_connection");
  return value;
}

/**
 * 解析 `backend_connection` 命令的返回值。
 *
 * @remarks
 * IPC 载荷在进入页面前只校验一次：`baseUrl`、`accessToken`、`hostEpoch` 必须为非空
 * 字符串，`workspaceId` 必须为非空字符串或 `null`。末尾斜杠从 `baseUrl` 移除，避免
 * 拼接出双斜杠路径。
 *
 * @param value - 命令返回的原始载荷。
 * @returns 可直接注入连接 store 的四元组。
 * @throws 载荷不是对象或字段类型不符合约定时抛出 `invalid_backend_connection`。
 * @example
 * ```ts
 * const connection = parseBackendConnection(await invoke("backend_connection"));
 * ```
 */
export function parseBackendConnection(value: unknown): ApiConnection {
  if (!isRecord(value)) throw new Error("invalid_backend_connection");
  const baseUrl = readNonEmptyString(value.baseUrl).replace(/\/+$/, "");
  if (baseUrl.length === 0) throw new Error("invalid_backend_connection");
  const workspaceId = value.workspaceId;
  if (workspaceId !== null && (typeof workspaceId !== "string" || workspaceId.length === 0)) {
    throw new Error("invalid_backend_connection");
  }
  return {
    baseUrl,
    token: readNonEmptyString(value.accessToken),
    workspaceId,
    hostEpoch: readNonEmptyString(value.hostEpoch),
  };
}

/**
 * 桌面宿主推送的后端状态。
 *
 * @remarks
 * 宿主在启动、重启、失败与就绪时各推送一次；页面只据此切换引导状态，不把状态当作业务数据。
 *
 * @example
 * ```ts
 * const status: BackendStatus = { state: "ready", hostEpoch: "epoch-1", port: 54321, error: null };
 * ```
 */
export interface BackendStatus {
  /** 当前后端状态；`restarting`/`failed` 时连接不可用。 */
  readonly state: "starting" | "ready" | "restarting" | "failed";
  /** 当前启动实例标识；尚未就绪时为 `null`。 */
  readonly hostEpoch: string | null;
  /** 当前监听端口；尚未就绪时为 `null`。 */
  readonly port: number | null;
  /** 最近一次失败原因；没有失败时为 `null`。 */
  readonly error: string | null;
}

function readOptionalString(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || value.length === 0) throw new Error("invalid_backend_status");
  return value;
}

/**
 * 解析 `backend://status` 事件的载荷。
 *
 * @remarks
 * 状态与可选字段在进入页面前校验一次：`error` 允许空串以外的任何字符串，端口必须是
 * 1–65535 的整数。页面只据此切换引导状态，不把状态当作业务数据。
 *
 * @param value - 事件载荷。
 * @returns 已校验的状态投影。
 * @throws 载荷不是对象或字段不符合约定时抛出 `invalid_backend_status`。
 * @example
 * ```ts
 * const status = parseBackendStatus(event.payload);
 * ```
 */
export function parseBackendStatus(value: unknown): BackendStatus {
  if (!isRecord(value)) throw new Error("invalid_backend_status");
  const state = value.state;
  if (state !== "starting" && state !== "ready" && state !== "restarting" && state !== "failed") {
    throw new Error("invalid_backend_status");
  }
  const hostEpoch = readOptionalString(value.hostEpoch ?? null);
  const error = readOptionalString(value.error ?? null);
  const port = value.port ?? null;
  if (port !== null && (typeof port !== "number" || !Number.isInteger(port) || port < 1 || port > 65535)) {
    throw new Error("invalid_backend_status");
  }
  return { state, hostEpoch, port, error };
}

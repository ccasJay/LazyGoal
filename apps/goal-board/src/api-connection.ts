import { isRecord } from "../../../packages/web-contracts/src/index";

/**
 * 桌面宿主注入的后端连接信息。
 *
 * @remarks
 * 连接描述后端地址、Bearer 凭证、启动实例与启动预览状态；当前项目由 `ConnectionStateSnapshot`
 * 单独持有。Web 模式不注入连接，令牌读取回退到浏览器地址 hash。
 *
 * @example
 * ```ts
 * const connection: ApiConnection = {
 *   baseUrl: "http://127.0.0.1:54321",
 *   token: "runtime-token",
 *   hostEpoch: "epoch-1",
 * };
 * ```
 */
export interface ApiConnection {
  /** sidecar 的 HTTP 根地址，不含末尾斜杠。 */
  readonly baseUrl: string;
  /** 所有受保护请求使用的 Bearer 凭证。 */
  readonly token: string;
  /** 后端启动实例标识；sidecar 每次启动都会产生新值。 */
  readonly hostEpoch: string;
  /** 启动预览不挂载项目与执行界面；其他桌面模式不发送此字段。 */
  readonly linuxPreview?: true;
}

/**
 * Goal Board 观察到的一致连接与项目选择快照。
 *
 * @remarks
 * `connection` 由 Desktop 宿主提供，`selectedWorkspaceId` 由页面项目导航维护。更换
 * 后端启动实例或清除连接会同时清空项目选择；同一实例内切换项目不改变连接身份。
 *
 * @example
 * ```ts
 * const state = readConnectionState();
 * if (state.connection !== undefined && state.selectedWorkspaceId !== null) {
 *   console.log(state.connection.baseUrl, state.selectedWorkspaceId);
 * }
 * ```
 */
export interface ConnectionStateSnapshot {
  /** 当前后端连接；浏览器模式下为 `undefined`。 */
  readonly connection: ApiConnection | undefined;
  /** 当前显示的项目；项目选择页或浏览器模式下为 `null`。 */
  readonly selectedWorkspaceId: string | null;
}

let state: ConnectionStateSnapshot = { connection: undefined, selectedWorkspaceId: null };
const stateListeners = new Set<() => void>();
const connectionListeners = new Set<() => void>();

function notify(listeners: ReadonlySet<() => void>): void {
  for (const listener of listeners) listener();
}

function isSameConnection(left: ApiConnection, right: ApiConnection): boolean {
  return left.baseUrl === right.baseUrl
    && left.token === right.token
    && left.hostEpoch === right.hostEpoch
    && left.linuxPreview === right.linuxPreview;
}

/**
 * 替换后端连接并原子发布连接与项目选择快照。
 *
 * @remarks
 * 相同连接不产生通知。相同 `hostEpoch` 的凭证刷新保留所选项目；更换实例会清空项目。
 *
 * @param next - 新的连接信息。
 */
export function setConnection(next: ApiConnection): void {
  const previous = state.connection;
  const sameConnection = previous !== undefined && isSameConnection(previous, next);
  const selectedWorkspaceId = previous?.hostEpoch === next.hostEpoch
    ? state.selectedWorkspaceId
    : null;
  if (sameConnection && selectedWorkspaceId === state.selectedWorkspaceId) return;

  state = {
    connection: sameConnection ? previous : next,
    selectedWorkspaceId,
  };
  notify(stateListeners);
  if (!sameConnection) notify(connectionListeners);
}

/**
 * 只接受与当前 ready 状态实例相符的连接响应。
 *
 * @remarks
 * Desktop 状态事件先声明当前 `hostEpoch`。若较早发出的 IPC 响应晚到且属于旧实例，
 * 本函数不更新连接或所选项目。
 *
 * @param next - `backend_connection` 返回的连接信息。
 * @param expectedHostEpoch - 最近一次 ready 状态声明的实例标识。
 * @returns 响应与当前实例匹配并已应用时返回 `true`。
 * @example
 * ```ts
 * setConnectionForHostEpoch(connection, readyStatus.hostEpoch);
 * ```
 */
export function setConnectionForHostEpoch(next: ApiConnection, expectedHostEpoch: string): boolean {
  if (next.hostEpoch !== expectedHostEpoch) return false;
  setConnection(next);
  return true;
}

/**
 * 清除注入的连接并通知订阅者。
 *
 * @remarks
 * 已清除时不再通知；清除后项目选择归空，`readAccessToken` 回退到 Web 的地址 hash。
 */
export function clearConnection(): void {
  if (state.connection === undefined && state.selectedWorkspaceId === null) return;
  const connectionChanged = state.connection !== undefined;
  state = { connection: undefined, selectedWorkspaceId: null };
  notify(stateListeners);
  if (connectionChanged) notify(connectionListeners);
}

/**
 * 读取当前注入的连接；Web 模式返回 `undefined`。
 *
 * @returns 当前连接或 `undefined`；返回值在替换前保持同一引用，可作为外部存储快照。
 */
export function readConnection(): ApiConnection | undefined {
  return state.connection;
}

/**
 * 读取连接与当前项目的稳定快照。
 *
 * @returns 状态未变化时保持同一引用，可用于 `useSyncExternalStore`。
 * @example
 * ```ts
 * const snapshot = readConnectionState();
 * ```
 */
export function readConnectionState(): ConnectionStateSnapshot {
  return state;
}

/**
 * 读取当前选择的项目。
 *
 * @returns 项目选择页或 Web 模式返回 `null`。
 */
export function readSelectedWorkspaceId(): string | null {
  return state.selectedWorkspaceId;
}

/**
 * 订阅后端连接替换，包括清除；项目切换不会触发此订阅。
 *
 * @param listener - 连接变化时执行的回调。
 * @returns 取消订阅的清理函数。
 */
export function subscribeConnection(listener: () => void): () => void {
  connectionListeners.add(listener);
  return () => {
    connectionListeners.delete(listener);
  };
}

/**
 * 订阅连接或项目选择的任一变化。
 *
 * @param listener - 完整快照变化时执行的回调。
 * @returns 取消订阅的清理函数。
 * @example
 * ```ts
 * const unsubscribe = subscribeConnectionState(() => render(readConnectionState()));
 * ```
 */
export function subscribeConnectionState(listener: () => void): () => void {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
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
  return state.connection === undefined ? readHashToken() : state.connection.token;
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

/**
 * 生成某个项目的项目作用域路径。
 *
 * @remarks
 * 多项目侧栏需要同时读取多个项目，因此调用方可以显式给出目标项目，不依赖当前选择。
 *
 * @param workspaceId - 目标项目标识。
 * @param path - 以 `/` 开头的项目内路径，例如 `/api/goals`。
 * @returns 带项目前缀的路径。
 * @example
 * ```ts
 * projectApiPath("ws-1", "/api/goals"); // "/api/projects/ws-1/api/goals"
 * ```
 */
export function projectApiPath(workspaceId: string, path: string): string {
  return `/api/projects/${encodeURIComponent(workspaceId)}${path}`;
}

/** 不随项目前缀改写的宿主路径；这些路由本身已经登记了项目。 */
function isHostPath(pathname: string): boolean {
  return pathname === "/api/projects" || pathname.startsWith("/api/projects/")
    || pathname === "/api/project-registry" || pathname.startsWith("/api/project-registry/")
    || pathname === "/api/settings" || pathname.startsWith("/api/providers/");
}

/**
 * 切换当前连接指向的项目。
 *
 * @remarks
 * 只替换页面快照中的项目标识，连接对象保持原样；服务端项目保持打开，切换不会停止
 * 其中正在执行的 Goal。没有注入连接时调用属于编程错误。
 *
 * @param workspaceId - 要显示的项目标识；`null` 表示回到项目选择。
 * @throws 桌面连接尚未注入时抛出 `desktop_connection_missing`。
 * @example
 * ```ts
 * selectWorkspace("ws-1");
 * ```
 */
export function selectWorkspace(workspaceId: string | null): void {
  if (state.connection === undefined) throw new Error("desktop_connection_missing");
  if (state.selectedWorkspaceId === workspaceId) return;
  state = { ...state, selectedWorkspaceId: workspaceId };
  notify(stateListeners);
}

/**
 * 仅在发起项目打开操作时的连接仍为当前连接时选择项目。
 *
 * @remarks
 * 用户可能在原生目录选择器或 HTTP 请求完成前经历 sidecar 重启。旧操作的结果不能选中
 * 新连接中的项目。
 *
 * @param expectedConnection - 操作开始时读取的连接对象。
 * @param workspaceId - 成功打开后要显示的项目标识。
 * @returns 操作仍属于当前连接并已应用选择时返回 `true`。
 * @example
 * ```ts
 * selectWorkspaceForConnection(connectionAtStart, openedProject.workspaceId);
 * ```
 */
export function selectWorkspaceForConnection(
  expectedConnection: ApiConnection,
  workspaceId: string,
): boolean {
  if (state.connection !== expectedConnection) return false;
  selectWorkspace(workspaceId);
  return true;
}

/**
 * 把 Web 的路径改写为项目作用域路径。
 *
 * @remarks
 * 项目登记表、项目管理、设置和 Provider 动作使用宿主路径，以及已经带项目前缀的路径都不再
 * 改写。其余 `/api/*` 与 `/goals/*` 前插目标项目的 `/api/projects/{workspaceId}`；没有
 * 连接或没有目标项目时原样返回。
 *
 * @param path - 以 `/` 开头的 Web 侧路径，可带查询串。
 * @param workspaceId - 目标项目；省略时使用当前选择的项目。
 * @returns 桌面 sidecar 可直接接收的路径。
 * @example
 * ```ts
 * resolveApiPath("/api/goals"); // "/api/projects/ws-1/api/goals"
 * resolveApiPath("/api/goals", "ws-2"); // "/api/projects/ws-2/api/goals"
 * ```
 */
export function resolveApiPath(
  path: string,
  workspaceId: string | null = state.selectedWorkspaceId,
): string {
  if (state.connection === undefined || workspaceId === null) return path;
  const pathname = path.split("?", 1)[0] ?? path;
  if (isHostPath(pathname)) return path;
  if (path.startsWith("/api/") || path.startsWith("/goals/")) {
    return projectApiPath(workspaceId, path);
  }
  return path;
}

/**
 * 生成实际请求地址。
 *
 * @remarks
 * 已注入连接时由 `baseUrl` 与 `resolveApiPath` 的结果拼接；Web 模式保持相对路径，
 * 由页面同源服务处理。显式传入目标项目时按该项目拼接，不受当前选择影响。
 *
 * @param path - 以 `/` 开头的 Web 侧路径，可带查询串。
 * @param workspaceId - 目标项目；省略时使用当前选择的项目。
 * @returns 可直接传给 `fetch` 的地址。
 * @example
 * ```ts
 * const url = apiUrl("/api/goals", selectedWorkspaceId ?? undefined);
 * ```
 */
export function apiUrl(path: string, workspaceId?: string | null): string {
  const resolved = resolveApiPath(path, workspaceId === undefined ? state.selectedWorkspaceId : workspaceId);
  const connection = state.connection;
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
 * 字符串。末尾斜杠从 `baseUrl` 移除，避免
 * 拼接出双斜杠路径。
 *
 * @param value - 命令返回的原始载荷。
 * @returns 可直接注入连接 store 的连接信息。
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
  return {
    baseUrl,
    token: readNonEmptyString(value.accessToken),
    hostEpoch: readNonEmptyString(value.hostEpoch),
    ...(value.linuxPreview === true ? { linuxPreview: true } : {}),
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
  /** 当前启动实例标识；`ready` 时必有值，其他状态可以为 `null`。 */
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
 * 状态与可选字段在进入页面前校验一次：`ready` 必须带启动实例标识，`error` 允许空串
 * 以外的任何字符串，端口必须是 1–65535 的整数。页面只据此切换引导状态，不把状态当作业务数据。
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
  if (state === "ready" && hostEpoch === null) throw new Error("invalid_backend_status");
  return { state, hostEpoch, port, error };
}

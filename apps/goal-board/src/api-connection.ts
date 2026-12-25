import { isRecord } from "../../../packages/web-contracts/src/index";

/**
 * 桌面宿主注入的后端连接信息。
 *
 * @remarks
 * 连接描述后端地址、Bearer 凭证、启动实例与启动预览状态。连接丢失后不再发送请求。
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

let state:{connection:ApiConnection|undefined}={connection:undefined};
const listeners=new Set<()=>void>();
export function readConnectionState(){return state;}
export function subscribeConnectionState(listener:()=>void){
    listeners.add(listener);
    return ()=>{listeners.delete(listener);};
}
export function setConnection(connection:ApiConnection){
    const old=state.connection;
    if(old && old.baseUrl===connection.baseUrl && old.token===connection.token &&
        old.hostEpoch===connection.hostEpoch && old.linuxPreview===connection.linuxPreview)return;
    state={connection};
    for(const notify of listeners)notify();
}
export function clearConnection(){
    if(!state.connection)return;
    state={connection:undefined};
    for(const notify of listeners)notify();
}
export function readAccessToken(){return state.connection?.token??"";}
export function apiUrl(path:string){
    const connection=state.connection;
    if(!connection || !path.startsWith("/api/supervision"))throw Error("Desktop endpoint unavailable");
    return connection.baseUrl+path;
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

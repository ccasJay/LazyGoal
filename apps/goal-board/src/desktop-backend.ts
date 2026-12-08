import { parseBackendStatus, type ApiConnection, type BackendStatus } from "./api-connection";

interface BackendTransport {
  readonly read: () => Promise<ApiConnection>;
  readonly subscribe: (receive: (payload: unknown) => void) => Promise<() => void>;
}

interface BackendObserver {
  readonly connection: (connection: ApiConnection | undefined) => void;
  readonly status: (status: BackendStatus) => void;
  readonly error: (cause: unknown) => void;
}

/**
 * 订阅桌面宿主的实时状态，再读取当前 sidecar 连接。
 *
 * @remarks 先装上监听，再读当前值。若 READY 发生在订阅前，读取会观察到它；
 * 若 READY 发生在订阅后，事件会触发读取。只接受当前实例的响应，并在卸载后丢弃未完成的请求。
 * @param transport - 宿主提供的 IPC 读取与状态订阅。
 * @param observer - 接收当前状态、连接或读取失败的页面。
 * @returns 支持手动重读及取消订阅的句柄。
 */
export function watchDesktopBackend(transport: BackendTransport, observer: BackendObserver) {
  let stopped = false;
  let stopListening: (() => void) | undefined;
  let requestId = 0;
  let expectedEpoch: string | null | undefined;

  function refresh(): void {
    if (stopped || expectedEpoch === null) return;
    const id = ++requestId;
    const expected = expectedEpoch;
    observer.error(null);
    void transport.read().then(
      (next) => {
        if (!stopped && id === requestId && (expected === undefined || next.hostEpoch === expected)) {
          observer.connection(next);
        }
      },
      (cause: unknown) => {
        if (stopped || id !== requestId) return;
        observer.connection(undefined);
        observer.error(cause);
      },
    );
  }

  function receive(payload: unknown): void {
    if (stopped) return;
    let status: BackendStatus;
    try {
      status = parseBackendStatus(payload);
    } catch {
      return;
    }
    expectedEpoch = status.state === "ready" ? status.hostEpoch : null;
    observer.status(status);
    if (expectedEpoch === null) {
      requestId += 1;
      observer.connection(undefined);
    } else {
      refresh();
    }
  }

  // Rust's current-value command remains useful when an event subscription
  // cannot be installed. Keep the explicit Retry path in that case.
  void (async () => {
    try {
      const unlisten = await transport.subscribe(receive);
      if (stopped) {
        unlisten();
        return;
      }
      stopListening = unlisten;
    } catch {
      // Try a direct snapshot even when the event subscription failed.
    }
    if (!stopped && expectedEpoch === undefined) refresh();
  })();

  return {
    refresh,
    stop() {
      stopped = true;
      stopListening?.();
      stopListening = undefined;
    },
  };
}

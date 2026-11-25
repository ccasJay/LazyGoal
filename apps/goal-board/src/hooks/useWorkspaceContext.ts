import { useEffect, useRef, useState } from "react";
import type { BrowserWorkspaceContext } from "../../../../packages/web-contracts/src/index";
import { browserApi } from "../api";

/**
 * 工作区上下文刷新控制器。
 *
 * @remarks
 * 在已有在途请求时复用当前请求而不触发中止；仅在控制器销毁时取消尚未完成的请求，
 * 避免切换会话或窗口聚焦产生无意义的 `net::ERR_ABORTED`。
 *
 * @example
 * ```ts
 * const controller = createWorkspaceRefreshController({ readWorkspace, onSuccess, onError });
 * controller.refresh();
 * ```
 */
export interface WorkspaceRefreshController {
  /** 触发一次工作区上下文读取；已有在途请求时直接复用。 */
  readonly refresh: () => void;
  /** 销毁控制器并中止当前仍在途的请求。 */
  readonly dispose: () => void;
}

/**
 * 创建带在途去重的工作区上下文刷新控制器。
 *
 * @param options - 读取函数与成功/失败回调。
 * @returns 可触发刷新与销毁的控制器。
 * @example
 * ```ts
 * const controller = createWorkspaceRefreshController({
 *   readWorkspace: (signal) => browserApi.readWorkspace(signal),
 *   onSuccess: () => {},
 *   onError: () => {},
 * });
 * ```
 */
export function createWorkspaceRefreshController({
  readWorkspace,
  onSuccess,
  onError,
}: {
  readonly readWorkspace: (signal: AbortSignal) => Promise<BrowserWorkspaceContext>;
  readonly onSuccess: (context: BrowserWorkspaceContext) => void;
  readonly onError: () => void;
}): WorkspaceRefreshController {
  let disposed = false;
  let inFlight: AbortController | null = null;

  const refresh = () => {
    if (disposed || inFlight !== null) return;
    const abortController = new AbortController();
    inFlight = abortController;
    void (async () => {
      try {
        const context = await readWorkspace(abortController.signal);
        if (disposed || abortController.signal.aborted) return;
        onSuccess(context);
      } catch {
        if (disposed || abortController.signal.aborted) return;
        onError();
      } finally {
        if (inFlight === abortController) inFlight = null;
      }
    })();
  };

  const dispose = () => {
    disposed = true;
    if (inFlight !== null) {
      inFlight.abort();
      inFlight = null;
    }
  };

  return { refresh, dispose };
}

export function useWorkspaceContext({
  enabled,
  sessionKey,
}: {
  enabled: boolean;
  sessionKey?: unknown;
}) {
  const [workspaceContext, setWorkspaceContext] = useState<BrowserWorkspaceContext | null>(null);
  const [workspaceContextError, setWorkspaceContextError] = useState(false);
  const controllerRef = useRef<WorkspaceRefreshController | null>(null);

  useEffect(() => {
    if (!enabled) {
      controllerRef.current?.dispose();
      controllerRef.current = null;
      return;
    }
    const controller = createWorkspaceRefreshController({
      readWorkspace: (signal) => browserApi.readWorkspace(signal),
      onSuccess: (context) => {
        setWorkspaceContext(context);
        setWorkspaceContextError(false);
      },
      onError: () => {
        setWorkspaceContext(null);
        setWorkspaceContextError(true);
      },
    });
    controllerRef.current = controller;
    controller.refresh();
    window.addEventListener("focus", controller.refresh);
    return () => {
      window.removeEventListener("focus", controller.refresh);
      controller.dispose();
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    controllerRef.current?.refresh();
  }, [enabled, sessionKey]);

  return { workspaceContext, workspaceContextError };
}


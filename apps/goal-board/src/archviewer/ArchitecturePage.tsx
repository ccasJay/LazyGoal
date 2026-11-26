import { useCallback, useEffect, useState } from "react";

import type { BrowserArchitectureGraph } from "../../../../packages/web-contracts/src/index";
import { browserApi } from "../api";
import { ArchitectureWorkspace } from "./ArchitectureWorkspace";
import { Button } from "../components/ui/button";

type LoadState =
  | { kind: "loading" }
  | { kind: "error" }
  | {
      kind: "ready";
      graph: BrowserArchitectureGraph;
      refreshing: boolean;
      refreshFailed: boolean;
    };

/**
 * 读取当前工作区源码架构图并交给层级画布。
 *
 * @remarks
 * 首次进入或整页重试时显示加载状态。已有成功结果后的刷新保持画布挂载：成功时替换
 * 图数据，失败时保留上一份成功结果并提示可重试。请求在页面卸载或下一次刷新时中止。
 *
 * @example
 * ```tsx
 * <ArchitecturePage />
 * ```
 */
export function ArchitecturePage() {
  const [loadState, setLoadState] = useState<LoadState>({ kind: "loading" });
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoadState((current) => current.kind === "ready"
      ? { ...current, refreshing: true, refreshFailed: false }
      : { kind: "loading" });
    browserApi.readArchitecture(controller.signal).then(
      (graph) => {
        if (controller.signal.aborted) return;
        setLoadState({
          kind: "ready",
          graph,
          refreshing: false,
          refreshFailed: false,
        });
      },
      () => {
        if (controller.signal.aborted) return;
        setLoadState((current) => current.kind === "ready"
          ? { ...current, refreshing: false, refreshFailed: true }
          : { kind: "error" });
      },
    );
    return () => controller.abort();
  }, [reloadToken]);

  const reload = useCallback(() => setReloadToken((value) => value + 1), []);

  return (
    <div className="architecture-page">
      {loadState.kind === "loading" && (
        <div className="ui-empty architecture-status" role="status">Scanning workspace sources.</div>
      )}
      {loadState.kind === "error" && (
        <div className="ui-empty architecture-status" role="alert">
          <p>Architecture data is unavailable.</p>
          <Button variant="outline" size="sm" type="button" onClick={reload}>Retry</Button>
        </div>
      )}
      {loadState.kind === "ready" && (
        <>
          {loadState.refreshing && (
            <div className="architecture-refresh-status" role="status">
              <span>Refreshing workspace sources.</span>
            </div>
          )}
          {loadState.refreshFailed && (
            <div className="architecture-refresh-status architecture-refresh-error" role="alert">
              <span>Refresh failed. Showing the last successful scan.</span>
              <Button variant="outline" size="sm" type="button" onClick={reload}>Retry</Button>
            </div>
          )}
          <ArchitectureWorkspace graph={loadState.graph} onRefresh={reload} />
        </>
      )}
    </div>
  );
}

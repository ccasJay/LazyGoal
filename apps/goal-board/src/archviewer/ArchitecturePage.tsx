import { useCallback, useEffect, useState } from "react";

import type { BrowserArchitectureGraph } from "../../../../packages/web-contracts/src/index";
import { browserApi } from "../api";
import { ArchitectureWorkspace } from "./ArchitectureWorkspace";
import { Button } from "../components/ui/button";

type LoadState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; graph: BrowserArchitectureGraph };

/**
 * 读取当前工作区源码架构图并交给层级画布。
 *
 * @remarks
 * 进入页面或手动刷新都会重新请求服务端扫描结果；请求在页面卸载或下一次刷新时
 * 中止。刷新会重建画布状态，因此层级与选择回到工作区概览。页面不持久化架构图。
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
    setLoadState({ kind: "loading" });
    browserApi.readArchitecture(controller.signal).then(
      (graph) => {
        if (controller.signal.aborted) return;
        setLoadState({ kind: "ready", graph });
      },
      () => {
        if (controller.signal.aborted) return;
        setLoadState({ kind: "error" });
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
        <ArchitectureWorkspace graph={loadState.graph} onRefresh={reload} />
      )}
    </div>
  );
}

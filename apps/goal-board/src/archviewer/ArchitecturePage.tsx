import { useCallback, useEffect, useState } from "react";

import type { BrowserArchitectureGraph } from "../../../../packages/web-contracts/src/index";
import { browserApi, BrowserApiError } from "../api";
import { ArchitectureWorkspace } from "./ArchitectureWorkspace";
import { useArchitectureSourceUpdates } from "./architecture-source-updates";
import { Button } from "../components/ui/button";

type LoadState =
  | { kind: "loading" }
  | { kind: "error"; detail?: string }
  | {
      kind: "ready";
      graph: BrowserArchitectureGraph;
      /** 产生当前图的成功加载标识；同一 `reloadToken` 只对应一次成功结果。 */
      loadId: number;
      refreshing: boolean;
      refreshFailed: boolean;
      refreshDetail?: string;
    };

/** 架构页所需的工作区身份。 */
export interface ArchitecturePageProps {
  /** 当前工作区根目录；用于按工作区保存与恢复浏览现场，未就绪时为 `undefined`。 */
  readonly workspaceRoot?: string;
  /** 当前工作区会话最近成功的扫描结果，用于进入页面时直接恢复画布。 */
  readonly cachedGraph?: BrowserArchitectureGraph;
  /** 完整扫描成功后更新工作区会话中的图；请求失败或中止时不调用。 */
  readonly onGraphLoaded: (graph: BrowserArchitectureGraph) => void;
}

/**
 * 读取当前工作区源码架构图并交给层级画布。
 *
 * @remarks
 * 没有缓存时显示首次加载状态；带缓存进入时直接显示缓存图并立即检查源码版本。
 * 已有成功结果后的刷新保持画布挂载：成功时替换
 * 图数据，失败时保留上一份成功结果并提示可重试。服务端返回的配置诊断随失败结果显示，
 * 例如指向无效的 `archviewer.json` 配置项。请求在页面卸载或下一次刷新时中止。
 * `workspaceRoot` 只用于按工作区保存与恢复画布浏览现场；未就绪时仍可正常浏览。
 * 已有成功结果后，页面定时检查扫描范围的源码版本；版本与当前图不同时显示
 * **Architecture update available**，用户点击后才重新扫描。检查结果绑定到发起
 * 检查时的成功加载：新图加载后旧结果立即失效并重新检查；刷新期间与提示出现后
 * 暂停检查；刷新失败保留旧图与提示，检查失败静默重试。
 *
 * @example
 * ```tsx
 * <ArchitecturePage workspaceRoot={workspaceRoot} cachedGraph={graph} onGraphLoaded={setGraph} />
 * ```
 */
export function ArchitecturePage({ workspaceRoot, cachedGraph, onGraphLoaded }: ArchitecturePageProps) {
  const [loadState, setLoadState] = useState<LoadState>(() => cachedGraph === undefined
    ? { kind: "loading" }
    : { kind: "ready", graph: cachedGraph, loadId: 0, refreshing: false, refreshFailed: false });
  const [reloadToken, setReloadToken] = useState<number | undefined>(
    cachedGraph === undefined ? 0 : undefined,
  );
  const sourceUpdateAvailable = useArchitectureSourceUpdates({
    graphRevision: loadState.kind === "ready" ? loadState.graph.sourceRevision : undefined,
    loadId: loadState.kind === "ready" ? loadState.loadId : undefined,
    refreshing: loadState.kind === "ready" && loadState.refreshing,
  });

  useEffect(() => {
    if (reloadToken === undefined) return;
    const controller = new AbortController();
    const loadId = reloadToken;
    setLoadState((current) => current.kind === "ready"
      ? { ...current, refreshing: true, refreshFailed: false, refreshDetail: undefined }
      : { kind: "loading" });
    browserApi.readArchitecture(controller.signal).then(
      (graph) => {
        if (controller.signal.aborted) return;
        onGraphLoaded(graph);
        setLoadState({
          kind: "ready",
          graph,
          loadId,
          refreshing: false,
          refreshFailed: false,
        });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const detail = error instanceof BrowserApiError ? error.detail : undefined;
        setLoadState((current) => current.kind === "ready"
          ? { ...current, refreshing: false, refreshFailed: true, refreshDetail: detail }
          : { kind: "error", ...(detail === undefined ? {} : { detail }) });
      },
    );
    return () => controller.abort();
  }, [onGraphLoaded, reloadToken]);

  const reload = useCallback(() => setReloadToken((value) => (value ?? 0) + 1), []);

  return (
    <div className="architecture-page">
      {loadState.kind === "loading" && (
        <div className="ui-empty architecture-status" role="status">Scanning workspace sources.</div>
      )}
      {loadState.kind === "error" && (
        <div className="ui-empty architecture-status" role="alert">
          <p>Architecture data is unavailable.</p>
          {loadState.detail !== undefined && <p>{loadState.detail}</p>}
          <Button variant="outline" size="sm" type="button" onClick={reload}>Retry</Button>
        </div>
      )}
      {loadState.kind === "ready" && (
        <>
          {sourceUpdateAvailable && (
            <div className="architecture-refresh-status architecture-update-available" role="status">
              <span>Architecture update available.</span>
              <Button variant="outline" size="sm" type="button" onClick={reload}>Refresh architecture</Button>
            </div>
          )}
          {loadState.refreshing && (
            <div className="architecture-refresh-status" role="status">
              <span>Refreshing workspace sources.</span>
            </div>
          )}
          {loadState.refreshFailed && (
            <div className="architecture-refresh-status architecture-refresh-error" role="alert">
              <span>
                Refresh failed. Showing the last successful scan.
                {loadState.refreshDetail !== undefined && (
                  <span className="architecture-refresh-detail">{loadState.refreshDetail}</span>
                )}
              </span>
              <Button variant="outline" size="sm" type="button" onClick={reload}>Retry</Button>
            </div>
          )}
          <ArchitectureWorkspace graph={loadState.graph} workspaceRoot={workspaceRoot} onRefresh={reload} />
        </>
      )}
    </div>
  );
}

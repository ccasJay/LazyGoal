import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Focus,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
} from "lucide-react";

import type {
  BrowserArchitectureDependency,
  BrowserArchitectureExternalCrate,
  BrowserArchitectureFile,
  BrowserArchitectureGraph,
} from "../../../../packages/web-contracts/src/index";
import { projectArchitectureLevel, type ArchitectureConnection, type ArchitectureLevel, type ArchitectureSelection } from "./architecture-graph";
import { layoutArchitectureLevel } from "./architecture-layout";
import { ArchitectureCanvas } from "./ArchitectureCanvas";
import { ArchitectureFilePair } from "./ArchitectureReferenceDialog";
import { useArchitectureMetricsRefresh } from "./architecture-metrics-refresh";
import {
  ARCHITECTURE_MAX_ZOOM,
  ARCHITECTURE_MIN_ZOOM,
  ARCHITECTURE_ZOOM_STEP,
  architectureViewPreferenceCookieName,
  decodeArchitectureViewState,
  encodeArchitectureViewState,
  type ArchitectureViewState,
} from "./architecture-view-state";
import { readWorkspaceCookie } from "../workspace-preferences";
import { Button } from "../components/ui/button";

/** 架构画布的当前工作区来源与刷新入口。 */
export interface ArchitectureWorkspaceProps {
  /** 服务端返回的当前工作区源码架构图。 */
  readonly graph: BrowserArchitectureGraph;
  /** 当前工作区根目录；用于按工作区保存浏览现场，未就绪时为 `undefined`。 */
  readonly workspaceRoot?: string;
  /** 请求上层重新扫描并保留当前画布状态。 */
  readonly onRefresh: () => void;
}

/**
 * 承载架构层级导航、画布缩放与右侧连接明细。
 *
 * @remarks
 * 当前层级、连接选择与缩放保存在页面状态中；刷新替换图数据时按稳定 `id` 保留仍
 * 存在的层级与连接，连接消失时清除选择，层级消失时回到最近仍存在的父层，缩放、
 * 滚动位置与箭头开关保持不变。进入或返回一层会清除连接选择并恢复 100% 缩放。
 * 可采集组件层级额外提供配置采集按钮：采集期间保留当前画布与旧指标，成功后复用
 * `onRefresh` 重新读取图数据，失败与状态查询失败分别提示。
 * 工作区身份就绪后，画布按工作区从独立 Cookie 恢复并回写层级、选择、缩放、箭头
 * 开关与滚动偏移；用户已主动操作时以本次操作为准，身份未就绪时不读写记录。
 * 只有产生过新操作的标签页才回写记录：恢复和程序化滚动不会让未操作的标签页
 * 在重载或卸载时覆盖其他标签页的最新位置。
 * 保存的层级或连接已不存在时沿用同一套回退：层级回到最近仍存在的父层，连接清空，
 * 滚动偏移只在原层级仍存在时恢复。
 * 选中节点后可开启 **Focus dependencies**：画布只保留与该节点直接相关的同层连接、
 * 违规徽标与跨层入口，其余节点仍在原位。聚焦独立于右侧选择，查看连线明细或源码
 * 预览时保持锁定；刷新后节点仍存在则保留并按新图重算一跳依赖，下钻、返回、离开
 * 页面或节点消失时自动退出。聚焦状态只保存在页面内存，不进入浏览记录 Cookie。
 * 画布本身不持有扫描数据；层级投影与布局都从同一份 `BrowserArchitectureGraph`
 * 纯派生，刷新由上层重新加载工作区快照。
 *
 * @example
 * ```tsx
 * <ArchitectureWorkspace graph={graph} workspaceRoot={workspaceRoot} onRefresh={reload} />
 * ```
 */
export function ArchitectureWorkspace({ graph, workspaceRoot, onRefresh }: ArchitectureWorkspaceProps) {
  const [scopeId, setScopeId] = useState<string | null>(null);
  const [selection, setSelection] = useState<ArchitectureSelection>(null);
  const [zoom, setZoom] = useState(1);
  const wheelZoomRef = useRef(zoom);
  wheelZoomRef.current = zoom;
  const [showArrows, setShowArrows] = useState(true);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [persistReady, setPersistReady] = useState(false);
  const [scrollRestoreToken, setScrollRestoreToken] = useState(0);
  const canvasRef = useRef<HTMLDivElement>(null);
  const pendingScrollRef = useRef<{ readonly left: number; readonly top: number } | null>(null);
  const scrollRef = useRef({ left: 0, top: 0 });
  const userActedRef = useRef(false);
  const restoredForRef = useRef<string | null>(null);
  const persistReadyRef = useRef(false);
  const workspaceRootRef = useRef<string | undefined>(workspaceRoot);
  const latestStateRef = useRef<Omit<ArchitectureViewState, "scrollLeft" | "scrollTop"> | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);

  const activeScopeId = useMemo(() => resolveScopeId(graph, scopeId), [graph, scopeId]);
  const level = useMemo(() => projectArchitectureLevel(graph, activeScopeId), [graph, activeScopeId]);
  const layout = useMemo(() => layoutArchitectureLevel(level), [level]);
  const selectedConnection = selection?.kind === "connection"
    ? level.connections.find((connection) => connection.key === selection.key)
    : undefined;
  const selectedNode = selection?.kind === "node"
    ? level.nodes.find((node) => node.id === selection.nodeId)
    : undefined;
  const selectedFile = selectedNode?.kind === "file"
    ? graph.files.find((file) => file.path === selectedNode.id)
    : undefined;
  const selectedExternal = selectedNode?.kind === "external"
    ? (graph.externalCrates ?? []).find((crate) => crate.id === selectedNode.id)
    : undefined;
  const activeComponent = level.scopeId === null
    ? undefined
    : graph.components.find((component) => component.id === level.scopeId);
  const collectableScope = activeComponent?.collectable === true ? activeComponent.id : undefined;
  const graphCollectedAt = useMemo(() => {
    if (collectableScope === undefined) return undefined;
    let latest: string | undefined;
    for (const file of graph.files) {
      if (file.componentId !== collectableScope || file.crap === undefined) continue;
      if (latest === undefined || file.crap.collectedAt > latest) latest = file.crap.collectedAt;
    }
    return latest;
  }, [collectableScope, graph.files]);
  const metricsRefresh = useArchitectureMetricsRefresh({
    scope: collectableScope,
    graphCollectedAt,
    onSucceeded: onRefresh,
  });

  useEffect(() => {
    if (activeScopeId !== scopeId) setScopeId(activeScopeId);
  }, [activeScopeId, scopeId]);

  useEffect(() => {
    setSelection((current) => {
      if (current === null) return null;
      if (current.kind === "node") {
        return level.nodes.some((node) => node.id === current.nodeId) ? current : null;
      }
      return level.connections.some((connection) => connection.key === current.key) ? current : null;
    });
  }, [level]);

  useEffect(() => {
    setFocusedNodeId((current) => {
      if (current === null) return null;
      return level.nodes.some((node) => node.id === current) ? current : null;
    });
  }, [level]);

  const writePreference = useCallback(() => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    if (!persistReadyRef.current || !dirtyRef.current) return;
    const root = workspaceRootRef.current;
    const state = latestStateRef.current;
    if (root === undefined || state === null) return;
    const record: ArchitectureViewState = {
      ...state,
      scrollLeft: scrollRef.current.left,
      scrollTop: scrollRef.current.top,
    };
    const cookieName = architectureViewPreferenceCookieName(root);
    const encoded = encodeArchitectureViewState(record);
    try {
      document.cookie = `${cookieName}=${encoded}; path=/; max-age=31536000; samesite=strict`;
      if (readWorkspaceCookie(cookieName) !== encoded) throw new Error("Preference cookie was not saved");
      dirtyRef.current = false;
    } catch {
      // 保存失败不阻断浏览；保持待写状态，下一次操作或离开页面时重试。
    }
  }, []);

  const schedulePersist = useCallback(() => {
    if (persistTimerRef.current !== null) return;
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null;
      writePreference();
    }, 100);
  }, [writePreference]);

  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    schedulePersist();
  }, [schedulePersist]);

  const noteUserAction = useCallback(() => {
    userActedRef.current = true;
    markDirty();
  }, [markDirty]);

  useEffect(() => {
    workspaceRootRef.current = workspaceRoot;
  }, [workspaceRoot]);

  useEffect(() => {
    persistReadyRef.current = persistReady;
  }, [persistReady]);

  useEffect(() => {
    if (workspaceRoot === undefined || restoredForRef.current === workspaceRoot) return;
    restoredForRef.current = workspaceRoot;
    if (!userActedRef.current) {
      const decoded = decodeArchitectureViewState(
        readWorkspaceCookie(architectureViewPreferenceCookieName(workspaceRoot)),
      );
      if (decoded.kind === "valid") {
        const saved = decoded.value;
        const resolvedScopeId = resolveScopeId(graph, saved.scopeId);
        const restoredLevel = projectArchitectureLevel(graph, resolvedScopeId);
        setScopeId(resolvedScopeId);
        setSelection(selectionInLevel(restoredLevel, saved.selection));
        setZoom(clampZoom(saved.zoom));
        setShowArrows(saved.showArrows);
        const scroll = saved.scopeId === resolvedScopeId
          ? { left: saved.scrollLeft, top: saved.scrollTop }
          : { left: 0, top: 0 };
        pendingScrollRef.current = scroll;
        scrollRef.current = scroll;
        setScrollRestoreToken((token) => token + 1);
      }
    }
    setPersistReady(true);
  }, [graph, workspaceRoot]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const pending = pendingScrollRef.current;
    if (canvas === null || pending === null) return;
    pendingScrollRef.current = null;
    const maxLeft = Math.max(0, canvas.scrollWidth - canvas.clientWidth);
    const maxTop = Math.max(0, canvas.scrollHeight - canvas.clientHeight);
    canvas.scrollLeft = Math.min(Math.max(0, pending.left), maxLeft);
    canvas.scrollTop = Math.min(Math.max(0, pending.top), maxTop);
    scrollRef.current = { left: canvas.scrollLeft, top: canvas.scrollTop };
  }, [scrollRestoreToken, activeScopeId, zoom]);

  useEffect(() => {
    latestStateRef.current = { scopeId: activeScopeId, selection, zoom, showArrows };
    if (persistReady && dirtyRef.current) schedulePersist();
  }, [activeScopeId, selection, zoom, showArrows, persistReady, schedulePersist]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const onScroll = () => {
      const next = { left: canvas.scrollLeft, top: canvas.scrollTop };
      if (next.left === scrollRef.current.left && next.top === scrollRef.current.top) return;
      scrollRef.current = next;
      noteUserAction();
    };
    canvas.addEventListener("scroll", onScroll, { passive: true });
    return () => canvas.removeEventListener("scroll", onScroll);
  }, [noteUserAction]);

  useEffect(() => {
    const flush = () => writePreference();
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      writePreference();
    };
  }, [writePreference]);

  const navigate = useCallback((nextScopeId: string | null) => {
    noteUserAction();
    setScopeId(nextScopeId);
    setSelection(null);
    setFocusedNodeId(null);
    setZoom(1);
    canvasRef.current?.scrollTo({ top: 200, left: 200 });
    scrollRef.current = { left: 200, top: 200 };
  }, [noteUserAction]);

  const goBack = useCallback(() => {
    if (level.scopeId !== null) navigate(level.parentScopeId);
  }, [level.parentScopeId, level.scopeId, navigate]);

  const selectNode = useCallback((nodeId: string) => {
    noteUserAction();
    setSelection({ kind: "node", nodeId });
  }, [noteUserAction]);

  const selectConnection = useCallback((key: string) => {
    noteUserAction();
    setSelection({ kind: "connection", key });
  }, [noteUserAction]);

  const changeZoom = useCallback((delta: number) => {
    noteUserAction();
    setZoom((value) => clampZoom(value + delta));
  }, [noteUserAction]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      event.preventDefault();
      const nextZoom = clampZoom(wheelZoomRef.current + (event.deltaY < 0 ? ARCHITECTURE_ZOOM_STEP : -ARCHITECTURE_ZOOM_STEP));
      if (nextZoom === wheelZoomRef.current) return;
      wheelZoomRef.current = nextZoom;
      const surface = canvas.querySelector<HTMLElement>(".architecture-canvas-surface");
      if (surface !== null && nextZoom !== zoom) {
        const bounds = surface.getBoundingClientRect();
        const ratio = nextZoom / zoom - 1;
        pendingScrollRef.current = {
          left: canvas.scrollLeft + (event.clientX - bounds.left) * ratio,
          top: canvas.scrollTop + (event.clientY - bounds.top) * ratio,
        };
      }
      if (nextZoom === zoom) pendingScrollRef.current = null;
      noteUserAction();
      setZoom(nextZoom);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [zoom, noteUserAction, level.nodes.length === 0]);

  const toggleArrows = useCallback(() => {
    noteUserAction();
    setShowArrows((value) => !value);
  }, [noteUserAction]);

  const focusedNode = focusedNodeId === null
    ? undefined
    : level.nodes.find((node) => node.id === focusedNodeId);

  const toggleFocus = useCallback(() => {
    setFocusedNodeId((current) => current !== null ? null : (selectedNode?.id ?? null));
  }, [selectedNode]);

  const fitToCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas === null || layout.width <= 0 || layout.height <= 0) return;
    const availableWidth = canvas.clientWidth - 32;
    const availableHeight = canvas.clientHeight - 32;
    if (availableWidth <= 0 || availableHeight <= 0) return;
    noteUserAction();
    setZoom(clampZoom(Math.min(availableWidth / layout.width, availableHeight / layout.height, 1)));
    canvas.scrollTo({ left: 200, top: 200 });
  }, [layout.height, layout.width, noteUserAction]);

  const workspaceHasOnlyGroups = level.nodes.every((node) => node.kind === "group");
  const nodeNoun = level.scopeKind === "workspace"
    ? (workspaceHasOnlyGroups ? "group" : "item")
    : level.scopeKind === "group"
      ? "component"
      : "item";
  const selectedSummary = selectedConnection !== undefined
    ? `${selectedConnection.from.label} to ${selectedConnection.to.label}, ${countLabel(selectedConnection.files.length, "file")}${
      selectedConnection.violationCount > 0
        ? `, ${countLabel(selectedConnection.violationCount, "rule violation")}`
        : ""
    }`
    : selectedExternal !== undefined
      ? `${selectedExternal.alias}, package ${selectedExternal.package}, ${countLabel(selectedExternal.referencedBy.length, "file")}`
      : selectedFile === undefined
        ? "No connection selected"
        : `${selectedFile.path}${selectedFile.crap === undefined
          ? ", no CRAP data"
          : `, ${selectedFile.crap.functionName}, CRAP ${selectedFile.crap.crap}`}`;

  return (
    <>
      <div className="architecture-toolbar">
        <Button
          variant="ghost"
          size="sm"
          className="architecture-back"
          type="button"
          onClick={goBack}
          disabled={level.scopeId === null}
          aria-label="Back"
        >
          <ChevronLeft size={14} aria-hidden="true" />
          <span>Back</span>
        </Button>

        <nav className="architecture-breadcrumb" aria-label="Architecture breadcrumb">
          {level.breadcrumb.map((entry, index) => {
            const current = index === level.breadcrumb.length - 1;
            return (
              <Fragment key={entry.scopeId ?? "workspace"}>
                {index > 0 && (
                  <ChevronRight className="architecture-breadcrumb-separator" size={12} aria-hidden="true" />
                )}
                {current ? (
                  <span className="architecture-breadcrumb-current" aria-current="page" title={entry.label}>
                    {entry.label}
                  </span>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="architecture-breadcrumb-link"
                    type="button"
                    title={entry.label}
                    onClick={() => navigate(entry.scopeId)}
                  >
                    {entry.label}
                  </Button>
                )}
              </Fragment>
            );
          })}
        </nav>

        <div className="architecture-counts">
          <span>{countLabel(level.nodes.length, nodeNoun)}</span>
          <span>{countLabel(level.connections.length, "connection")}</span>
        </div>

        <div className="architecture-controls">
          {collectableScope !== undefined && (
            <Button
              variant="ghost"
              size="sm"
              className="architecture-metrics-refresh"
              type="button"
              aria-label="Refresh metrics"
              title="Run tests and collect CRAP metrics for this component"
              aria-busy={metricsRefresh.busy}
              disabled={metricsRefresh.busy}
              onClick={metricsRefresh.start}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span aria-live="polite">{metricsRefresh.busy ? "Collecting…" : "Refresh metrics"}</span>
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="architecture-focus-toggle"
            type="button"
            aria-pressed={focusedNodeId !== null}
            title={focusedNodeId !== null
              ? "Show all connections at this level"
              : selectedNode === undefined
                ? "Select a node to focus its dependencies"
                : `Focus dependencies of ${selectedNode.label}`}
            disabled={focusedNodeId === null && selectedNode === undefined}
            onClick={toggleFocus}
          >
            <Focus size={14} aria-hidden="true" />
            <span>{focusedNodeId === null ? "Focus dependencies" : "Exit focus"}</span>
          </Button>
          {focusedNodeId !== null && (
            <span className="architecture-focus-target" title={focusedNodeId}>
              {`Focusing ${focusedNode?.label ?? focusedNodeId}`}
            </span>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="architecture-arrows-toggle"
            type="button"
            aria-pressed={showArrows}
            title={showArrows ? "Hide dependency arrows" : "Show dependency arrows"}
            onClick={toggleArrows}
          >
            <ArrowLeftRight size={14} aria-hidden="true" />
            <span>Show arrows</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="architecture-icon-button"
            type="button"
            aria-label="Zoom out"
            title="Zoom out"
            onClick={() => changeZoom(-ARCHITECTURE_ZOOM_STEP)}
            disabled={zoom <= ARCHITECTURE_MIN_ZOOM}
          >
            <Minus size={14} aria-hidden="true" />
          </Button>
          <span className="architecture-zoom-value" aria-live="polite">{Math.round(zoom * 100)}%</span>
          <Button
            variant="ghost"
            size="sm"
            className="architecture-icon-button"
            type="button"
            aria-label="Zoom in"
            title="Zoom in"
            onClick={() => changeZoom(ARCHITECTURE_ZOOM_STEP)}
            disabled={zoom >= ARCHITECTURE_MAX_ZOOM}
          >
            <Plus size={14} aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="architecture-icon-button"
            type="button"
            aria-label="Fit to canvas"
            title="Fit to canvas"
            onClick={fitToCanvas}
            disabled={level.nodes.length === 0}
          >
            <Maximize2 size={14} aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="architecture-icon-button"
            type="button"
            aria-label="Refresh architecture"
            title="Refresh architecture"
            onClick={onRefresh}
          >
            <RefreshCw size={14} aria-hidden="true" />
          </Button>
        </div>
      </div>

      {graph.ruleStatus === "invalid" && (
        <div className="architecture-rules-warning" role="status">
          Dependency rules could not be checked.
        </div>
      )}

      {metricsRefresh.failure !== null && (
        <div className="architecture-rules-warning architecture-metrics-error" role="alert">
          Metrics refresh failed: {metricsRefresh.failure}
        </div>
      )}

      {metricsRefresh.statusUnavailable && (
        <div className="architecture-rules-warning architecture-metrics-status-error" role="alert">
          Could not check metrics refresh status.
        </div>
      )}

      <div className="architecture-body">
        <ArchitectureCanvas
          level={level}
          layout={layout}
          zoom={zoom}
          showArrows={showArrows}
          focusedNodeId={focusedNodeId}
          canvasRef={canvasRef}
          selection={selection}
          onSelectNode={selectNode}
          onOpenScope={navigate}
          onSelectConnection={selectConnection}
        />

        <aside className="architecture-details" aria-labelledby="architecture-details-heading">
          <h2 id="architecture-details-heading">
            {selectedExternal !== undefined
              ? "External crate"
              : selectedFile === undefined ? "Connection details" : "File details"}
          </h2>
          <p className="sr-only" aria-live="polite">{selectedSummary}</p>
          <div className="architecture-detail-scroll">
            {selectedConnection !== undefined ? (
              <ConnectionDetails connection={selectedConnection} />
            ) : selectedExternal !== undefined ? (
              <ExternalCrateDetails crate={selectedExternal} />
            ) : selectedFile !== undefined ? (
              <FileDetails file={selectedFile} />
            ) : (
              <p className="architecture-empty">Select a connection to inspect its files.</p>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}

interface FileDetailsProps {
  readonly file: BrowserArchitectureFile;
}

function FileDetails({ file }: FileDetailsProps) {
  return (
    <>
      <div className="architecture-detail-title">
        <span title={file.path}>{file.path}</span>
      </div>
      {file.publicFunctions !== undefined && file.publicFunctions.length > 0 && (
        <div className="architecture-file-functions">
          <p className="architecture-function-heading">Public functions</p>
          <ul className="architecture-function-list">
            {file.publicFunctions.map((fn) => (
              <li key={`${fn.name}:${fn.line}`} className="architecture-function-item">
                <code>{fn.name}</code>
                <span className="architecture-function-line">Line {fn.line}</span>
                {fn.tauriCommand === true && (
                  <span className="architecture-detail-kind">Tauri command</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {file.members !== undefined && file.members.declarations.length > 0 && (
        <div className="architecture-file-members">
          <p className="architecture-member-heading">Declarations</p>
          <ul className="architecture-member-list">
            {file.members.declarations.map((declaration) => (
              <li
                key={`${declaration.kind}:${declaration.name}:${declaration.line}`}
                className="architecture-member"
              >
                <div className="architecture-member-row">
                  <code>{declaration.name}</code>
                  <span className="architecture-function-line">Line {declaration.line}</span>
                  {declaration.exportName !== undefined
                    && declaration.exportName !== declaration.name && (
                    <span className="architecture-detail-kind">
                      {`Exported as ${declaration.exportName}`}
                    </span>
                  )}
                </div>
                {declaration.members !== undefined && declaration.members.length > 0 && (
                  <ul className="architecture-member-list architecture-member-children">
                    {declaration.members.map((member) => (
                      <li
                        key={`${member.kind}:${member.name}:${member.line}`}
                        className="architecture-member"
                      >
                        <div className="architecture-member-row">
                          <code>{member.name}</code>
                          <span className="architecture-function-line">Line {member.line}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {file.members !== undefined && file.members.reExports.length > 0 && (
        <div className="architecture-file-members">
          <p className="architecture-member-heading">Re-exports</p>
          <ul className="architecture-member-list">
            {file.members.reExports.map((reExport) => (
              <li
                key={`${reExport.from}:${reExport.name}:${reExport.line}`}
                className="architecture-member"
              >
                <div className="architecture-member-row">
                  <code>{reExport.name}</code>
                  <code className="architecture-member-source">{reExport.from}</code>
                  <span className="architecture-function-line">Line {reExport.line}</span>
                  {reExport.typeOnly === true && (
                    <span className="architecture-detail-kind">Type only</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {file.crap === undefined ? (
        <p className="architecture-empty">No CRAP data</p>
      ) : (
        <dl className="architecture-file-metrics">
          <div>
            <dt>Highest CRAP function</dt>
            <dd>{file.crap.functionName}</dd>
          </div>
          <div>
            <dt>CRAP</dt>
            <dd>{file.crap.crap}</dd>
          </div>
          <div>
            <dt>Cyclomatic complexity</dt>
            <dd>{file.crap.cyclomaticComplexity}</dd>
          </div>
          <div>
            <dt>Coverage</dt>
            <dd>{`${Math.round(file.crap.coverage * 100)}% ${file.crap.coverageKind}`}</dd>
          </div>
          <div>
            <dt>Collected</dt>
            <dd>{file.crap.collectedAt}</dd>
          </div>
          <div>
            <dt>Scope</dt>
            <dd>{file.crap.scope}</dd>
          </div>
          {file.crap.freshness !== "current" && (
            <div>
              <dt>Source</dt>
              <dd>{file.crap.freshness === "unknown"
                ? "Source version unknown"
                : "Stale — changed since collection"}</dd>
            </div>
          )}
        </dl>
      )}
    </>
  );
}

interface ExternalCrateDetailsProps {
  readonly crate: BrowserArchitectureExternalCrate;
}

function ExternalCrateDetails({ crate }: ExternalCrateDetailsProps) {
  return (
    <>
      <div className="architecture-detail-title">
        <span title={crate.alias}>{crate.alias}</span>
      </div>
      <dl className="architecture-file-metrics">
        <div>
          <dt>Package</dt>
          <dd>{crate.package}</dd>
        </div>
      </dl>
      <div className="architecture-file-functions">
        <p className="architecture-function-heading">Referenced by</p>
        <ul className="architecture-function-list">
          {crate.referencedBy.map((file) => (
            <li key={file} className="architecture-function-item">
              <code>{file}</code>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

interface ConnectionDetailsProps {
  readonly connection: ArchitectureConnection;
}

function ConnectionDetails({ connection }: ConnectionDetailsProps) {
  return (
    <>
      <div className="architecture-detail-title">
        <span title={connection.from.id}>{connection.from.label}</span>
        <ArrowRight size={14} aria-hidden="true" />
        <span title={connection.to.id}>{connection.to.label}</span>
      </div>
      <p className="architecture-detail-count">{countLabel(connection.files.length, "file")}</p>
      <ul className="architecture-detail-list">
        {connection.files.map((file) => (
          <li
            key={`${file.from}\u0000${file.to}\u0000${file.kind ?? "import"}`}
            className="architecture-detail-item"
          >
            <ArchitectureFilePair file={file} />
            <ArrowRight className="architecture-detail-arrow" size={12} aria-hidden="true" />
            <code>{file.to}</code>
            {file.kind !== undefined && (
              <span className="architecture-detail-kind">{dependencyKindLabel(file.kind)}</span>
            )}
            {file.violation !== undefined && (
              <span className="architecture-detail-violation">
                <AlertTriangle size={12} aria-hidden="true" />
                {`${componentNameOf(file.from)} cannot depend on ${componentNameOf(file.to)}`}
              </span>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function dependencyKindLabel(kind: NonNullable<BrowserArchitectureDependency["kind"]>): string {
  if (kind === "tauri-command") return "Tauri command";
  if (kind === "rust-module") return "Rust module";
  if (kind === "rust-implements") return "Rust implementation";
  return "Rust use";
}

function componentNameOf(filePath: string): string {
  return filePath.split("/")[1] ?? filePath;
}

function resolveScopeId(
  graph: BrowserArchitectureGraph,
  scopeId: string | null,
): string | null {
  let candidate = scopeId;
  while (candidate !== null) {
    if (projectArchitectureLevel(graph, candidate).scopeId === candidate) return candidate;
    candidate = parentScopeIdOf(candidate);
  }
  return null;
}

function parentScopeIdOf(scopeId: string): string | null {
  const separator = scopeId.lastIndexOf("/");
  return separator === -1 ? null : scopeId.slice(0, separator);
}

function clampZoom(value: number): number {
  return Math.min(ARCHITECTURE_MAX_ZOOM, Math.max(ARCHITECTURE_MIN_ZOOM, Number(value.toFixed(2))));
}

function selectionInLevel(
  level: ArchitectureLevel,
  selection: ArchitectureSelection,
): ArchitectureSelection {
  if (selection === null) return null;
  if (selection.kind === "node") {
    return level.nodes.some((node) => node.id === selection.nodeId) ? selection : null;
  }
  return level.connections.some((connection) => connection.key === selection.key) ? selection : null;
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

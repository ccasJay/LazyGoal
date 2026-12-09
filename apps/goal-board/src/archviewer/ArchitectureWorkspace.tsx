import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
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
  BrowserArchitectureReExport,
} from "../../../../packages/web-contracts/src/index";
import { formatCrapScore, projectArchitectureLevel, type ArchitectureConnection, type ArchitectureLevel, type ArchitectureSelection } from "./architecture-graph";
import { firstRowScrollLeft, layoutArchitectureLevel } from "./architecture-layout";
import { ARCHITECTURE_CANVAS_GUTTER, ArchitectureCanvas } from "./ArchitectureCanvas";
import { ArchitectureFilePair } from "./ArchitectureReferenceDialog";
import { useArchitectureMetricsRefresh } from "./architecture-metrics-refresh";
import type { GoalArchitectureApi } from "./goal-architecture";
import {
  ARCHITECTURE_MAX_ZOOM,
  ARCHITECTURE_MIN_ZOOM,
  ARCHITECTURE_ZOOM_STEP,
  architectureViewPreferenceCookieName,
  decodeArchitectureViewState,
  decreaseZoom,
  encodeArchitectureViewState,
  fitArchitectureZoom,
  formatZoomPercent,
  increaseZoom,
  type ArchitectureViewState,
} from "./architecture-view-state";
import { readWorkspaceCookie } from "../workspace-preferences";
import { Button } from "../components/ui/button";

/** 架构画布的当前工作区来源与刷新入口。 */
export interface ArchitectureWorkspaceProps {
  /** 服务端返回的当前 Goal 执行目录源码架构图。 */
  readonly graph: BrowserArchitectureGraph;
  /** 当前 Goal 执行目录；用于按目录保存浏览现场，未就绪时为 `undefined`。 */
  readonly workspaceRoot?: string;
  /** 当前 Goal 的架构数据入口；指标采集与源码预览都通过它请求。 */
  readonly api: GoalArchitectureApi;
  /** 请求上层重新扫描并保留当前画布状态。 */
  readonly onRefresh: () => void;
}

type CanvasScroll = { readonly left: number; readonly top: number };

type PendingCanvasScroll =
  | CanvasScroll
  | { readonly firstRow: true }
  | { readonly graphX: number; readonly graphY: number; readonly clientX: number; readonly clientY: number };

const NO_FOCUSED_NODES: ReadonlySet<string> = new Set();

/**
 * 承载架构层级导航、画布缩放与右侧连接明细。
 *
 * @remarks
 * 当前层级、连接选择与缩放保存在页面状态中；刷新替换图数据时按稳定 `id` 保留仍
 * 存在的层级与连接，连接消失时清除选择，层级消失时回到最近仍存在的父层，缩放、
 * 滚动位置与箭头开关保持不变。层级导航会清除连接选择，并恢复本次页面内该层上次的
 * 缩放与滚动位置。首次进入一层使用 100% 缩放；整图能放进视口时沿用画布居中，
 * 图更宽时若首行卡片完全落在默认视口之外才横向滚动到首行中心。
 * 可采集组件层级额外提供配置采集按钮：采集期间保留当前画布与旧指标，成功后复用
 * `onRefresh` 重新读取图数据，失败与状态查询失败分别提示。
 * 工作区身份就绪后，画布按工作区从独立 Cookie 恢复并回写层级、选择、缩放、箭头
 * 开关与滚动偏移；用户已主动操作时以本次操作为准，身份未就绪时不读写记录。
 * 只有产生过新操作的标签页才回写记录：恢复和程序化滚动不会让未操作的标签页
 * 在重载或卸载时覆盖其他标签页的最新位置。
 * 保存的层级或连接已不存在时沿用同一套回退：层级回到最近仍存在的父层，连接清空，
 * 滚动偏移只在原层级仍存在时恢复。
 * 单击节点立即更新右侧详情并切换依赖聚焦；进入由独立按钮触发。单击空白处或使用
 * **Clear focus** 恢复全图；拖拽画布和查看详情保留聚焦。键盘返回上层将焦点交给
 * 刚离开的节点入口；若入口已不存在则交给当前面包屑。刷新时只保留仍存在的
 * 聚焦节点，切换层级时清空。聚焦仅保存在当前页面内存，右侧详情独立保存。
 * 画布本身不持有扫描数据；层级投影与布局都从同一份 `BrowserArchitectureGraph`
 * 纯派生，刷新由上层重新加载工作区快照。
 *
 * @example
 * ```tsx
 * <ArchitectureWorkspace graph={graph} workspaceRoot={workspaceRoot} api={api} onRefresh={reload} />
 * ```
 */
export function ArchitectureWorkspace({ graph, workspaceRoot, api, onRefresh }: ArchitectureWorkspaceProps) {
  const [scopeId, setScopeId] = useState<string | null>(null);
  const [selection, setSelection] = useState<ArchitectureSelection>(null);
  const [zoom, setZoom] = useState(1);
  const wheelZoomRef = useRef(zoom);
  wheelZoomRef.current = zoom;
  const [showArrows, setShowArrows] = useState(true);
  const [focusedNodeIds, setFocusedNodeIds] = useState(NO_FOCUSED_NODES);
  const [persistReady, setPersistReady] = useState(false);
  const [scrollRestoreToken, setScrollRestoreToken] = useState(0);
  const canvasRef = useRef<HTMLDivElement>(null);
  const pendingScrollRef = useRef<PendingCanvasScroll | null>(null);
  const scrollRef = useRef<CanvasScroll>({ left: 0, top: 0 });
  const scopeViewportsRef = useRef(new Map<string | null, { readonly zoom: number; readonly scroll: CanvasScroll }>());
  const userActedRef = useRef(false);
  const restoredForRef = useRef<string | null>(null);
  const persistReadyRef = useRef(false);
  const workspaceRootRef = useRef<string | undefined>(workspaceRoot);
  const latestStateRef = useRef<Omit<ArchitectureViewState, "scrollLeft" | "scrollTop"> | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const currentBreadcrumbRef = useRef<HTMLSpanElement>(null);
  // 键盘导航记录目的入口；null 表示当前面包屑，指针导航不接管焦点。
  const scopeFocusRef = useRef<string | null | undefined>(undefined);
  const detailsHeadingRef = useRef<HTMLHeadingElement>(null);
  const focusConnectionDetailsRef = useRef(false);

  const activeScopeId = useMemo(() => resolveScopeId(graph, scopeId), [graph, scopeId]);
  const level = useMemo(() => projectArchitectureLevel(graph, activeScopeId), [graph, activeScopeId]);
  const layout = useMemo(() => layoutArchitectureLevel(level), [level]);
  const selectedConnection = selection?.kind === "connection"
    ? level.connections.find((connection) => connection.key === selection.key)
    : undefined;
  const selectedNode = selection?.kind === "node"
    ? level.nodes.find((node) => node.id === selection.nodeId)
    : undefined;
  const visibleConnectionKeys = useMemo(() => {
    if (focusedNodeIds.size === 0) return null;
    return new Set(level.connections.filter(({ from, to }) =>
      focusedNodeIds.has(from.id) || focusedNodeIds.has(to.id)).map(({ key }) => key));
  }, [focusedNodeIds, level.connections]);
  const selectedNodePath = selectedNode === undefined ? undefined
    : selectedNode.kind === "component"
      ? graph.components.find(({ id }) => id === selectedNode.id)?.sourceRoot ?? selectedNode.id
      : selectedNode.id;
  const incoming = selectedNode === undefined ? []
    : level.connections.filter(({ to }) => to.id === selectedNode.id);
  const outgoing = selectedNode === undefined ? []
    : level.connections.filter(({ from }) => from.id === selectedNode.id);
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
    api,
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
    setFocusedNodeIds((current) => {
      if (current.size === 0) return current;
      const remaining = new Set(level.nodes.filter(({ id }) => current.has(id)).map(({ id }) => id));
      return remaining.size === current.size ? current : remaining;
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
        setZoom(saved.zoom);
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
    if ("left" in pending) {
      canvas.scrollTo(pending);
    } else if ("firstRow" in pending) {
      canvas.scrollTo({
        left: firstRowScrollLeft(layout, zoom, {
          clientWidth: canvas.clientWidth,
          scrollWidth: canvas.scrollWidth,
          gutter: ARCHITECTURE_CANVAS_GUTTER,
        }),
        top: 0,
      });
    } else {
      const bounds = canvas.querySelector(".architecture-canvas-surface")?.getBoundingClientRect();
      if (bounds !== undefined) {
        canvas.scrollTo({
          left: canvas.scrollLeft + bounds.left + pending.graphX * zoom - pending.clientX,
          top: canvas.scrollTop + bounds.top + pending.graphY * zoom - pending.clientY,
        });
      }
    }
    scrollRef.current = { left: canvas.scrollLeft, top: canvas.scrollTop };
  }, [scrollRestoreToken, activeScopeId, zoom, layout]);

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

  const resetCanvasScroll = useCallback(() => {
    pendingScrollRef.current = { left: 0, top: 0 };
    setScrollRestoreToken((token) => token + 1);
  }, []);

  const toggleNodeFocus = useCallback((nodeId: string) => {
    setFocusedNodeIds((current) => {
      const next = new Set(current);
      if (!next.delete(nodeId)) next.add(nodeId);
      return next;
    });
  }, []);

  const clearFocus = useCallback(() => {
    setFocusedNodeIds(NO_FOCUSED_NODES);
  }, []);

  const navigate = useCallback((nextScopeId: string | null, focus?: string | null) => {
    if (nextScopeId === activeScopeId) return;
    const canvas = canvasRef.current;
    const viewports = scopeViewportsRef.current;
    if (canvas !== null) {
      viewports.set(activeScopeId, {
        zoom,
        scroll: { left: canvas.scrollLeft, top: canvas.scrollTop },
      });
    }

    const restored = viewports.get(nextScopeId);
    scopeFocusRef.current = focus;
    noteUserAction();
    setScopeId(nextScopeId);
    setSelection(null);
    clearFocus();
    setZoom(restored?.zoom ?? 1);
    pendingScrollRef.current = restored?.scroll ?? { firstRow: true };
    setScrollRestoreToken((token) => token + 1);
  }, [activeScopeId, clearFocus, noteUserAction, zoom]);

  const goBack = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (level.scopeId !== null) {
      navigate(level.parentScopeId, event.detail === 0 ? level.scopeId : undefined);
    }
  }, [level.parentScopeId, level.scopeId, navigate]);

  const enterScope = useCallback((nodeId: string, fromKeyboard: boolean) => {
    navigate(nodeId, fromKeyboard ? null : undefined);
  }, [navigate]);

  useLayoutEffect(() => {
    const focusId = scopeFocusRef.current;
    if (focusId === undefined) return;
    scopeFocusRef.current = undefined;
    const entry = focusId === null ? null : canvasRef.current?.querySelector<HTMLButtonElement>(
      `[data-node-id="${CSS.escape(focusId)}"] > .architecture-node-open`,
    );
    if (entry) entry.focus();
    else currentBreadcrumbRef.current?.focus({ preventScroll: true });
  }, [activeScopeId]);

  const selectNode = useCallback((nodeId: string) => {
    noteUserAction();
    setSelection({ kind: "node", nodeId });
    toggleNodeFocus(nodeId);
  }, [noteUserAction, toggleNodeFocus]);

  const selectConnection = useCallback((key: string) => {
    noteUserAction();
    setSelection({ kind: "connection", key });
  }, [noteUserAction]);

  const inspectNodeConnection = (key: string, fromKeyboard: boolean) => {
    focusConnectionDetailsRef.current = fromKeyboard;
    selectConnection(key);
  };

  useLayoutEffect(() => {
    if (selectedConnection === undefined || !focusConnectionDetailsRef.current) return;
    focusConnectionDetailsRef.current = false;
    detailsHeadingRef.current?.focus({ preventScroll: true });
  }, [selectedConnection]);

  const changeZoom = useCallback((delta: number) => {
    noteUserAction();
    setZoom((value) => (delta > 0 ? increaseZoom(value) : decreaseZoom(value)));
  }, [noteUserAction]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      event.preventDefault();
      const nextZoom = event.deltaY < 0
        ? increaseZoom(wheelZoomRef.current)
        : decreaseZoom(wheelZoomRef.current);
      if (nextZoom === wheelZoomRef.current) return;
      wheelZoomRef.current = nextZoom;
      const bounds = canvas.querySelector(".architecture-canvas-surface")?.getBoundingClientRect();
      if (bounds !== undefined && nextZoom !== zoom) {
        pendingScrollRef.current = {
          graphX: (event.clientX - bounds.left) / zoom,
          graphY: (event.clientY - bounds.top) / zoom,
          clientX: event.clientX,
          clientY: event.clientY,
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

  const focusedNode = focusedNodeIds.size === 1
    ? level.nodes.find(({ id }) => focusedNodeIds.has(id))
    : undefined;

  const fitToCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const fitZoom = fitArchitectureZoom(
      canvas.clientWidth - ARCHITECTURE_CANVAS_GUTTER * 2,
      canvas.clientHeight - ARCHITECTURE_CANVAS_GUTTER * 2,
      layout.width,
      layout.height,
    );
    if (fitZoom === undefined) return;
    noteUserAction();
    setZoom(fitZoom);
    resetCanvasScroll();
  }, [layout.height, layout.width, noteUserAction, resetCanvasScroll]);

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
        ? selectedNode === undefined ? "No node or connection selected"
          : `${selectedNode.label}, ${countLabel(selectedNode.fileCount, "file")}, ${incoming.length} incoming, ${outgoing.length} outgoing`
        : `${selectedFile.path}${selectedFile.crap === undefined
          ? ", no CRAP data"
          : `, ${selectedFile.crap.functionName}, CRAP ${formatCrapScore(selectedFile.crap.crap)}`}`;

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
                  <span className="architecture-breadcrumb-current" aria-current="page" title={entry.label}
                    ref={currentBreadcrumbRef} tabIndex={-1}>
                    {entry.label}
                  </span>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="architecture-breadcrumb-link"
                    type="button"
                    title={entry.label}
                    onClick={(event) => navigate(entry.scopeId,
                      event.detail === 0 ? level.breadcrumb[index + 1]?.scopeId ?? null : undefined)}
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
          <span>{visibleConnectionKeys === null || visibleConnectionKeys.size === level.connections.length
            ? countLabel(level.connections.length, "connection")
            : `${visibleConnectionKeys.size} of ${level.connections.length} connections`}</span>
        </div>

        <div className="architecture-controls">
          {collectableScope !== undefined && metricsRefresh.available === true && (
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
          {collectableScope !== undefined && metricsRefresh.available === false && (
            <span className="architecture-metrics-unavailable" role="status">
              Metrics collection is unavailable in this app.
            </span>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="architecture-focus-toggle"
            type="button"
            title="Show all connections at this level"
            disabled={focusedNodeIds.size === 0}
            onClick={clearFocus}
          >
            <Focus size={14} aria-hidden="true" />
            <span>Clear focus</span>
          </Button>
          {focusedNodeIds.size > 0 && (
            <span className="architecture-focus-target" title={focusedNode?.label}>
              {focusedNode === undefined ? `Focusing ${focusedNodeIds.size} nodes` : `Focusing ${focusedNode.label}`}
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
          <div className="architecture-zoom-controls" role="group" aria-label="Zoom">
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
            <span className="architecture-zoom-value" aria-live="polite">{formatZoomPercent(zoom)}</span>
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
              title="Fit to canvas at a readable scale"
              onClick={fitToCanvas}
              disabled={level.nodes.length === 0}
            >
              <Maximize2 size={14} aria-hidden="true" />
            </Button>
          </div>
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
          focusedNodeIds={focusedNodeIds}
          visibleConnectionKeys={visibleConnectionKeys}
          canvasRef={canvasRef}
          selection={selection}
          onSelectNode={selectNode}
          onClearFocus={clearFocus}
          onOpenScope={enterScope}
          onSelectConnection={selectConnection}
        />

        <aside className="architecture-details" aria-labelledby="architecture-details-heading">
          <h2 id="architecture-details-heading" ref={detailsHeadingRef} tabIndex={-1}>
            {selectedExternal !== undefined ? "External crate"
              : selectedFile !== undefined ? "File details"
              : selectedNode !== undefined ? "Node details" : "Connection details"}
          </h2>
          <p className="sr-only" aria-live="polite">{selectedSummary}</p>
          <div key={selectedNode?.id ?? selectedConnection?.key} className="architecture-detail-scroll">
            {selectedConnection !== undefined ? (
              <ConnectionDetails connection={selectedConnection} readReference={api.readReference} />
            ) : selectedExternal !== undefined ? (
              <ExternalCrateDetails crate={selectedExternal} />
            ) : selectedFile !== undefined ? (
              <FileDetails file={selectedFile} moduleTitle={selectedNode?.moduleSummary?.title} />
            ) : selectedNode !== undefined ? (
              <>
                <div className="architecture-detail-title"><span>{selectedNode.label}</span></div>
                <dl className="architecture-file-metrics ui-fields">
                  <div><dt>Path</dt><dd><code>{selectedNodePath}</code></dd></div>
                  <div><dt>Files</dt><dd>{selectedNode.fileCount}</dd></div>
                </dl>
                {selectedNode.hasChildren && (
                  <div className="architecture-node-entry">
                    <Button type="button" variant="outline" size="sm"
                      aria-label={`Open ${selectedNode.label} in Architecture`}
                      onClick={(event) => enterScope(selectedNode.id, event.detail === 0)}>
                      Open node <ChevronRight aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <p className="architecture-empty">Select a node or connection to inspect it.</p>
            )}
            {selectedNode !== undefined && (
              <div className="architecture-node-dependencies">
                <NodeDependencies direction="Incoming" connections={incoming} onInspect={inspectNodeConnection} />
                <NodeDependencies direction="Outgoing" connections={outgoing} onInspect={inspectNodeConnection} />
              </div>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}

function NodeDependencies({ direction, connections, onInspect }: {
  readonly direction: "Incoming" | "Outgoing";
  readonly connections: readonly ArchitectureConnection[];
  readonly onInspect: (key: string, fromKeyboard: boolean) => void;
}) {
  return (
    <section aria-label={`${direction} dependencies`}>
      <h3>{direction} dependencies <span>({connections.length})</span></h3>
      {connections.length === 0 ? <p>None at this level.</p> : (
        <ul>
          {connections.map((connection) => (
            <li key={connection.key}>
              <Button type="button" variant="ghost" size="sm"
                onClick={(event) => onInspect(connection.key, event.detail === 0)}>
                <span>{direction === "Incoming" ? connection.from.label : connection.to.label}</span>
                <small>{countLabel(connection.files.length, "file pair")}</small>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

interface FileDetailsProps {
  readonly file: BrowserArchitectureFile;
  readonly moduleTitle: string | undefined;
}

function FileDetails({ file, moduleTitle }: FileDetailsProps) {
  const reExportsBySource = new Map<string, BrowserArchitectureReExport[]>();
  for (const reExport of file.members?.reExports ?? []) {
    const group = reExportsBySource.get(reExport.from);
    if (group === undefined) {
      reExportsBySource.set(reExport.from, [reExport]);
    } else {
      group.push(reExport);
    }
  }

  return (
    <>
      <div className="architecture-detail-title">
        <span title={moduleTitle}>{moduleTitle ?? file.path}</span>
      </div>
      {moduleTitle !== undefined && <code className="architecture-file-path ui-code">{file.path}</code>}
      {file.crap === undefined ? (
        <p className="architecture-empty">No CRAP data</p>
      ) : (
        <dl className="architecture-file-metrics ui-fields">
          <div>
            <dt>Highest CRAP function</dt>
            <dd>{file.crap.functionName}</dd>
          </div>
          <div>
            <dt>CRAP</dt>
            <dd>{formatCrapScore(file.crap.crap)}</dd>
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
      {file.publicFunctions !== undefined && file.publicFunctions.length > 0 && (
        <div className="architecture-file-functions">
          <p className="architecture-function-heading">Public functions</p>
          <ul className="architecture-function-list">
            {file.publicFunctions.map((fn) => (
              <li key={`${fn.name}:${fn.line}`} className="architecture-function-item">
                <code>{fn.name}</code>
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
      {reExportsBySource.size > 0 && (
        <div className="architecture-file-members">
          <p className="architecture-member-heading">Re-exports</p>
          <ul className="architecture-member-list architecture-re-export-groups">
            {[...reExportsBySource].map(([source, reExports]) => (
              <li key={source} className="architecture-member architecture-re-export-group">
                <code className="architecture-member-source">{source}</code>
                <ul className="architecture-member-list architecture-member-children">
                  {reExports.map((reExport) => (
                    <li key={`${reExport.name}:${reExport.line}`} className="architecture-member-row">
                      <code>{reExport.name}</code>
                      {reExport.typeOnly === true && (
                        <span className="architecture-detail-kind">Type only</span>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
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
      <dl className="architecture-file-metrics ui-fields">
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
  readonly readReference: GoalArchitectureApi["readReference"];
}

function ConnectionDetails({ connection, readReference }: ConnectionDetailsProps) {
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
            <ArchitectureFilePair file={file} readReference={readReference} />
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

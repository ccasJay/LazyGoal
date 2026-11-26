import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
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
import { projectArchitectureLevel, type ArchitectureConnection } from "./architecture-graph";
import { layoutArchitectureLevel } from "./architecture-layout";
import { ArchitectureCanvas, type ArchitectureSelection } from "./ArchitectureCanvas";
import { ArchitectureFilePair } from "./ArchitectureReferenceDialog";
import { useArchitectureMetricsRefresh } from "./architecture-metrics-refresh";
import { Button } from "../components/ui/button";

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.1;

/** 架构画布的当前工作区来源与刷新入口。 */
export interface ArchitectureWorkspaceProps {
  /** 服务端返回的当前工作区源码架构图。 */
  readonly graph: BrowserArchitectureGraph;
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
 * 画布本身不持有扫描数据；层级投影与布局都从同一份 `BrowserArchitectureGraph`
 * 纯派生，刷新由上层重新加载工作区快照。
 *
 * @example
 * ```tsx
 * <ArchitectureWorkspace graph={graph} onRefresh={reload} />
 * ```
 */
export function ArchitectureWorkspace({ graph, onRefresh }: ArchitectureWorkspaceProps) {
  const [scopeId, setScopeId] = useState<string | null>(null);
  const [selection, setSelection] = useState<ArchitectureSelection>(null);
  const [zoom, setZoom] = useState(1);
  const [showArrows, setShowArrows] = useState(true);
  const canvasRef = useRef<HTMLDivElement>(null);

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

  const navigate = useCallback((nextScopeId: string | null) => {
    setScopeId(nextScopeId);
    setSelection(null);
    setZoom(1);
    canvasRef.current?.scrollTo({ top: 0, left: 0 });
  }, []);

  const goBack = useCallback(() => {
    if (level.scopeId !== null) navigate(level.parentScopeId);
  }, [level.parentScopeId, level.scopeId, navigate]);

  const selectNode = useCallback((nodeId: string) => {
    setSelection({ kind: "node", nodeId });
  }, []);

  const selectConnection = useCallback((key: string) => {
    setSelection({ kind: "connection", key });
  }, []);

  const fitToCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas === null || layout.width <= 0 || layout.height <= 0) return;
    const availableWidth = canvas.clientWidth - 32;
    const availableHeight = canvas.clientHeight - 32;
    if (availableWidth <= 0 || availableHeight <= 0) return;
    setZoom(clampZoom(Math.min(availableWidth / layout.width, availableHeight / layout.height, 1)));
  }, [layout.height, layout.width]);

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
            className="architecture-arrows-toggle"
            type="button"
            aria-pressed={showArrows}
            title={showArrows ? "Hide dependency arrows" : "Show dependency arrows"}
            onClick={() => setShowArrows((value) => !value)}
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
            onClick={() => setZoom((value) => clampZoom(value - ZOOM_STEP))}
            disabled={zoom <= MIN_ZOOM}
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
            onClick={() => setZoom((value) => clampZoom(value + ZOOM_STEP))}
            disabled={zoom >= MAX_ZOOM}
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
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(value.toFixed(2))));
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

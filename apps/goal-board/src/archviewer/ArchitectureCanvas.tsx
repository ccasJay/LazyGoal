import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "../components/ui/context-menu";
import React, { memo, useMemo, useRef, useState, type PointerEvent, type ReactElement, type KeyboardEvent, type RefObject } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, ChevronRight } from "lucide-react";

import type {
  ArchitectureConnection,
  ArchitectureLevel,
  ArchitectureNode,
  ArchitecturePort,
  ArchitectureSelection,
} from "./architecture-graph";
import { QualityMarks } from "./ArchitectureQuality";
import type { ArchitectureLayout, ArchitectureLayoutNode } from "./architecture-layout";
import { Button } from "../components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";

const EMPTY_PORTS: readonly ArchitecturePort[] = [];
const PAN_THRESHOLD = 4;

/** 画布可滚动范围在图的每一侧额外保留的屏幕像素，缩放时保持固定。 */
export const ARCHITECTURE_CANVAS_GUTTER = 16;

/** 架构画布渲染所需的当前层级、布局与选择状态。 */
export interface ArchitectureCanvasProps {
  /** 当前层级投影。 */
  readonly level: ArchitectureLevel;
  /** 当前层级的纯布局结果。 */
  readonly layout: ArchitectureLayout;
  /** 画布表面缩放比例。 */
  readonly zoom: number;
  /** 是否渲染同层依赖箭头；关闭时同层边改为节点菜单。 */
  readonly showArrows: boolean;
  /** 聚焦的可见节点 `id`；只渲染命中任一聚焦节点的连接，集合为空时显示全部。 */
  readonly focusedNodeIds: ReadonlySet<string>;
  /** 聚焦时仍显示的依赖连接；未聚焦时为 `null`。 */
  readonly visibleConnectionKeys: ReadonlySet<string> | null;
  /** 负责滚动与尺寸测量的画布容器。 */
  readonly canvasRef: RefObject<HTMLDivElement | null>;
  /** 当前右侧详情的选择，独立于画布聚焦。 */
  readonly selection: ArchitectureSelection;
  /** 激活卡片时更新详情选择并立即切换依赖聚焦。 */
  readonly onSelectNode: (nodeId: string) => void;
  readonly onDraftTarget?: ((subject: ArchitectureNode | ArchitectureConnection, propose?: true) => void) | undefined;
  readonly canPropose?: boolean | undefined;
  /** 质量角标是独立按钮，打开详情不重写依赖聚焦或节点选择。 */
  readonly onOpenQuality: (nodeId: string, trigger: HTMLButtonElement) => void;
  /** 单击空白画布时清空聚焦。拖拽或取消手势时不调用。 */
  readonly onClearFocus: () => void;
  /** 激活节点的下钻按钮时进入子层；键盘激活后将焦点交给新层级。 */
  readonly onOpenScope: (nodeId: string, fromKeyboard: boolean) => void;
  /** 点击箭头或入口目标时锁定右侧文件明细。 */
  readonly onSelectConnection: (key: string) => void;
}

/**
 * 渲染当前架构层级的节点、聚合箭头与跨层入口。
 *
 * @remarks
 * 激活节点卡片立即更新右侧选择并切换依赖聚焦；连点只应用第一次。可下钻节点
 * 由独立按钮进入子层；点击箭头锁定右侧
 * 文件明细；跨层入口以点击打开的列表提供外部目标，不依赖悬停。关闭箭头后不再
 * 渲染箭头层，每条同层边改为来源节点的出站项和目标节点的入站项，沿用连接键。
 * 有报告的节点在右上角提供独立 C / M 入口，不改变卡片主体的选择行为。
 * 违规计数随连线与入口一起传递，菜单项在箭头隐藏时
 * 仍显示相同提示。画布缩放只改变画布表面尺寸，不改变投影或布局结果。
 * 存在聚焦节点时，按端点匹配筛选同层边、违规徽标与跨层入口；
 * 节点本身与布局位置保持不变，隐藏箭头后的菜单也使用同一批连接键。
 * 同排长边按布局的绕行路径绘制，命中矩形与违规徽标直接使用布局返回的位置和尺寸。
 * 绕行边先于直线边绘制：两者在列间空隙交叉时，短边的指针区在上层，交点处的
 * 点击归属相邻短边，长边仍可从自己的绕行通道选中。命中矩形统一绘制在所有指针
 * 路径之上，锚点不会被其他边的透明点击区覆盖；Tab、Enter 与 Space 仍以矩形为准。
 *
 * @example
 * ```tsx
 * <ArchitectureCanvas level={level} layout={layout} zoom={1} focusedNodeIds={new Set()} visibleConnectionKeys={null} ... />
 * ```
 */
export function ArchitectureCanvas({
  level,
  layout,
  zoom,
  showArrows,
  focusedNodeIds,
  visibleConnectionKeys,
  canvasRef,
  selection,
  onSelectNode,
  onDraftTarget,
  canPropose,
  onOpenQuality,
  onClearFocus,
  onOpenScope,
  onSelectConnection,
}: ArchitectureCanvasProps) {
  const drag = useRef<{ pointerId: number; x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const [panning, setPanning] = useState(false);

  function startPan(event: PointerEvent<HTMLDivElement>) {
    const canvas = event.currentTarget;
    if (event.button !== 0 || drag.current !== null || !(event.target instanceof Element)) return;
    if (!canvas.contains(event.target) || event.target.closest("button, [role='button'], .architecture-edge-pointer")) return;
    drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left: canvas.scrollLeft, top: canvas.scrollTop, moved: false };
    canvas.setPointerCapture(event.pointerId);
  }

  function movePan(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (current === null || current.pointerId !== event.pointerId) return;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    if (!current.moved) {
      if (Math.hypot(dx, dy) < PAN_THRESHOLD) return;
      current.moved = true;
      setPanning(true);
    }
    event.currentTarget.scrollTo({ left: current.left - dx, top: current.top - dy });
  }

  function endPan(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (current?.pointerId !== event.pointerId) return;
    drag.current = null;
    if (current.moved) {
      setPanning(false);
    } else if (event.type === "pointerup" && Math.hypot(event.clientX - current.x, event.clientY - current.y) < PAN_THRESHOLD) {
      onClearFocus();
    }
  }

  const visibleEdges = useMemo(
    () => visibleConnectionKeys === null
      ? layout.edges
      : layout.edges.filter(({ connection }) => visibleConnectionKeys.has(connection.key)),
    [layout.edges, visibleConnectionKeys],
  );

  const edgesInPaintOrder = useMemo(
    () => [...visibleEdges].sort((left, right) => {
      if (left.hitPlacement === right.hitPlacement) return 0;
      return left.hitPlacement === "lane" ? -1 : 1;
    }),
    [visibleEdges],
  );

  const portsByNode = useMemo(() => {
    const grouped = new Map<string, ArchitecturePort[]>();
    const append = (port: ArchitecturePort) => {
      const ports = grouped.get(port.nodeId);
      if (ports === undefined) {
        grouped.set(port.nodeId, [port]);
      } else {
        ports.push(port);
      }
    };
    for (const port of level.ports) {
      if (visibleConnectionKeys !== null && !visibleConnectionKeys.has(port.key)) continue;
      append(port);
    }
    if (!showArrows) {
      for (const edge of level.edges) {
        if (visibleConnectionKeys !== null && !visibleConnectionKeys.has(edge.key)) continue;
        append({
          direction: "out",
          nodeId: edge.from.id,
          key: edge.key,
          target: edge.to,
          files: edge.files,
          violationCount: edge.violationCount,
        });
        append({
          direction: "in",
          nodeId: edge.to.id,
          key: edge.key,
          target: edge.from,
          files: edge.files,
          violationCount: edge.violationCount,
        });
      }
    }
    return grouped;
  }, [level.edges, level.ports, showArrows, visibleConnectionKeys]);

  const selectedConnectionKey = selection?.kind === "connection" ? selection.key : undefined;
  const selectedConnection = selectedConnectionKey === undefined
    ? undefined
    : level.connections.find((connection) => connection.key === selectedConnectionKey);
  const connectedNodeIds = new Set<string>(
    selectedConnection === undefined ? [] : [selectedConnection.from.id, selectedConnection.to.id],
  );
  if (level.nodes.length === 0) {
    return (
      <div className="architecture-canvas" ref={canvasRef} aria-label="Architecture canvas">
        <p className="architecture-empty architecture-canvas-empty">
          {level.scopeKind === "workspace"
            ? "No source components found in the workspace."
            : "No source files at this level."}
        </p>
      </div>
    );
  }

  const width = layout.width * zoom;
  const height = layout.height * zoom;
  const gutters = ARCHITECTURE_CANVAS_GUTTER * 2;
  return (
    <div className="architecture-canvas" ref={canvasRef} aria-label="Architecture canvas"
      data-panning={panning || undefined} onPointerDown={startPan} onPointerMove={movePan}
      onPointerUp={endPan} onPointerCancel={endPan} onLostPointerCapture={endPan}>
      <div
        className="architecture-canvas-board"
        style={{ width: `max(100%, ${width + gutters}px)`, height: `max(100%, ${height + gutters}px)` }}
      >
        <div
          className="architecture-canvas-surface"
          style={{
            width: layout.width,
            height: layout.height,
            left: `calc(50% - ${width / 2}px)`,
            top: `calc(50% - ${height / 2}px)`,
            transform: `scale(${zoom})`,
          }}
        >
          {showArrows && (
            <svg
              className="architecture-edge-layer"
              width={layout.width}
              height={layout.height}
              role="group"
              aria-label="Dependency edges"
            >
              <defs>
                <marker
                  id="architecture-arrow"
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="8"
                  markerHeight="8"
                  orient="auto"
                  markerUnits="userSpaceOnUse"
                >
                  <path d="M 0 0 L 8 4 L 0 8 Z" fill="var(--muted)" />
                </marker>
                <marker
                  id="architecture-arrow-active"
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="8"
                  markerHeight="8"
                  orient="auto"
                  markerUnits="userSpaceOnUse"
                >
                  <path d="M 0 0 L 8 4 L 0 8 Z" fill="var(--accent-ink)" />
                </marker>
                <marker
                  id="architecture-arrow-violation"
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="8"
                  markerHeight="8"
                  orient="auto"
                  markerUnits="userSpaceOnUse"
                >
                  <path d="M 0 0 L 8 4 L 0 8 Z" fill="var(--architecture-violation-color)" />
                </marker>
              </defs>
              {edgesInPaintOrder.map(({ connection, path }) => {
                const active = visibleConnectionKeys !== null || connection.key === selectedConnectionKey;
                return (
                  <ArchitectureEdge
                    key={connection.key}
                    connection={connection}
                    path={path}
                    active={active}
                    onSelect={onSelectConnection}
                    draft={onDraftTarget}
                    canPropose={canPropose}
                  />
                );
              })}
            </svg>
          )}

          {showArrows && edgesInPaintOrder
            .filter(({ connection }) => connection.violationCount > 0)
            .map(({ connection, hitX, hitY, hitPlacement }) => (
              <span
                key={connection.key}
                className="architecture-edge-violation"
                data-placement={hitPlacement}
                style={{ left: hitX, top: hitY }}
                title={countLabel(connection.violationCount, "rule violation")}
                aria-hidden="true"
              >
                <AlertTriangle size={12} aria-hidden="true" />
                {connection.violationCount}
              </span>
            ))}

          {layout.nodes.map((layoutNode) => {
            const ports = portsByNode.get(layoutNode.node.id) ?? EMPTY_PORTS;
            const nodeSelected = focusedNodeIds.has(layoutNode.node.id);
            const nodeActive = nodeSelected || connectedNodeIds.has(layoutNode.node.id);
            return (
              <ArchitectureNodeView
                key={layoutNode.node.id}
                layoutNode={layoutNode}
                ports={ports}
                selected={nodeSelected}
                active={nodeActive}
                selectedConnectionKey={selectedConnectionKey}
                onSelectNode={onSelectNode}
                draft={onDraftTarget}
                canPropose={canPropose}
                onOpenQuality={onOpenQuality}
                onOpenScope={onOpenScope}
                onSelectConnection={onSelectConnection}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

type DraftTarget = ArchitectureCanvasProps["onDraftTarget"];

function GraphActions({ target, draft, canPropose, children }: {
  target: ArchitectureNode | ArchitectureConnection;
  draft?: DraftTarget;
  canPropose?: boolean | undefined;
  children: ReactElement;
}) {
  const trigger = useRef<HTMLButtonElement | SVGPathElement>(null);
  const restoreOnClose = useRef(false);
  if (!draft) return children;
  const keyboard = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
    event.preventDefault();
    const { x, y, width, height } = event.currentTarget.getBoundingClientRect();
    event.currentTarget.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true,
      clientX: x + width / 2, clientY: y + height / 2 }));
  };
  const label = "from" in target ? edgeAriaLabel(target) : nodeAriaLabel(target);
  const itemStyle = "cursor-default select-none rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-accent focus:text-accent-foreground";
  return <ContextMenu modal={false}>
    <ContextMenuTrigger asChild ref={element => { trigger.current = element as HTMLButtonElement | SVGPathElement | null; }}
      onKeyDown={keyboard}>{children}</ContextMenuTrigger>
    <ContextMenuContent aria-label={label}
      onEscapeKeyDown={() => { restoreOnClose.current = true; }}
      onCloseAutoFocus={event => {
        if (!restoreOnClose.current) return;
        restoreOnClose.current = false;
        event.preventDefault();
        if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true });
      }}>
      <ContextMenuItem className={itemStyle} onSelect={() => draft(target)}>Add to Chat</ContextMenuItem>
      {canPropose && <ContextMenuItem className={itemStyle} onSelect={() => draft(target, true)}>Draft proposal</ContextMenuItem>}
    </ContextMenuContent>
  </ContextMenu>;
}

interface ArchitectureEdgeProps {
  readonly connection: ArchitectureConnection;
  readonly path: string;
  readonly active: boolean;
  readonly draft?: DraftTarget;
  readonly canPropose?: boolean | undefined;
  readonly onSelect: (key: string) => void;
}

const ArchitectureEdge = memo(function ArchitectureEdge({ connection, path, active, onSelect, draft, canPropose }: ArchitectureEdgeProps) {
  const violation = connection.violationCount > 0;
  const marker = violation ? "architecture-arrow-violation" : active ? "architecture-arrow-active" : "architecture-arrow";
  return (
    <g
      className="architecture-edge-group"
      data-connection-key={connection.key}
      data-active={active ? "true" : undefined}
      data-violation={violation ? "true" : undefined}
    >
      <GraphActions target={connection} draft={draft} canPropose={canPropose}>
        <path
          className="architecture-edge-pointer"
          d={path}
          vectorEffect="non-scaling-stroke"
          data-connection-key={connection.key}
          tabIndex={0}
          role="button"
          aria-label={edgeAriaLabel(connection)}
          onClick={() => onSelect(connection.key)}
          onKeyDown={(event) => {
            if (event.key === " ") event.preventDefault();
            if (event.key === "Enter") onSelect(connection.key);
          }}
          onKeyUp={(event) => {
            if (event.key === " ") onSelect(connection.key);
          }}
        />
      </GraphActions>
      <path
        className="architecture-edge-line"
        d={path}
        markerEnd={`url(#${marker})`}
        vectorEffect="non-scaling-stroke"
        aria-hidden="true"
      />
    </g>
  );
});

function edgeAriaLabel(connection: ArchitectureConnection): string {
  const files = countLabel(connection.files.length, "file");
  return connection.violationCount > 0
    ? `${connection.from.label} to ${connection.to.label}, ${files}, ${countLabel(connection.violationCount, "rule violation")}`
    : `${connection.from.label} to ${connection.to.label}, ${files}`;
}

interface ArchitectureNodeViewProps {
  readonly layoutNode: ArchitectureLayoutNode;
  readonly ports: readonly ArchitecturePort[];
  readonly selected: boolean;
  readonly active: boolean;
  readonly selectedConnectionKey: string | undefined;
  readonly draft?: DraftTarget;
  readonly canPropose?: boolean | undefined;
  readonly onSelectNode: ArchitectureCanvasProps["onSelectNode"];
  readonly onOpenQuality: ArchitectureCanvasProps["onOpenQuality"];
  readonly onOpenScope: ArchitectureCanvasProps["onOpenScope"];
  readonly onSelectConnection: (key: string) => void;
}

const ArchitectureNodeView = memo(function ArchitectureNodeView({
  layoutNode,
  ports,
  selected,
  active,
  selectedConnectionKey,
  onSelectNode,
  draft,
  canPropose,
  onOpenQuality,
  onOpenScope,
  onSelectConnection,
}: ArchitectureNodeViewProps) {
  const { node } = layoutNode;
  const summary = node.moduleSummary;
  const title = summary?.title ?? node.label;
  const inbound = ports.filter((port) => port.direction === "in");
  const outbound = ports.filter((port) => port.direction === "out");

  return (
    <div
      className="architecture-node-shell"
      data-node-id={node.id}
      style={{
        left: layoutNode.x,
        top: layoutNode.y,
        width: layoutNode.width,
        height: layoutNode.height,
      }}
    >
      <GraphActions target={node} draft={draft} canPropose={canPropose}>
        <button
          type="button"
          className="architecture-node"
          data-kind={node.kind}
          data-active={active ? "true" : undefined}
          aria-pressed={selected}
          aria-label={nodeAriaLabel(node)}
          title={summary?.title ?? node.id}
          onClick={(event) => {
            if (event.detail <= 1) onSelectNode(node.id);
          }}
        >
          <span className="architecture-node-heading">
            <span className="architecture-node-label">{title}</span>
          </span>
          {summary === undefined ? (
            <span className="architecture-node-detail">{node.detail}</span>
          ) : summary.members.length > 0 && (
            <span className="architecture-node-summary">
              {summary.reExports && <span className="architecture-node-summary-caption">Exports</span>}
              {summary.members.map(({ name, nested }, index) => (
                <code className="architecture-node-member" data-nested={nested} key={`${name}:${index}`}>{name}</code>
              ))}
            </span>
          )}
        </button>
      </GraphActions>

      {node.hasChildren && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="architecture-node-open"
          aria-label={`Open ${title}`}
          title={`Open ${title}`}
          onClick={(event) => {
            event.stopPropagation();
            onOpenScope(node.id, event.detail === 0);
          }}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      )}

      {node.quality !== undefined && (
        <QualityMarks summary={node.quality} title={title} onOpen={(trigger) => onOpenQuality(node.id, trigger)} />
      )}

      {inbound.length > 0 && (
        <ArchitecturePortButton
          direction="in"
          nodeLabel={node.label}
          ports={inbound}
          selectedConnectionKey={selectedConnectionKey}
          onSelect={onSelectConnection}
        />
      )}
      {outbound.length > 0 && (
        <ArchitecturePortButton
          direction="out"
          nodeLabel={node.label}
          ports={outbound}
          selectedConnectionKey={selectedConnectionKey}
          onSelect={onSelectConnection}
        />
      )}
    </div>
  );
});

interface ArchitecturePortButtonProps {
  readonly direction: "in" | "out";
  readonly nodeLabel: string;
  readonly ports: readonly ArchitecturePort[];
  readonly selectedConnectionKey: string | undefined;
  readonly onSelect: (key: string) => void;
}

function ArchitecturePortButton({
  direction,
  nodeLabel,
  ports,
  selectedConnectionKey,
  onSelect,
}: ArchitecturePortButtonProps) {
  const [open, setOpen] = useState(false);
  const active = selectedConnectionKey !== undefined
    && ports.some((port) => port.key === selectedConnectionKey);
  const violationCount = ports.reduce((total, port) => total + port.violationCount, 0);
  const action = direction === "out" ? "outbound" : "inbound";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="architecture-port"
          data-direction={direction}
          data-active={active ? "true" : undefined}
          data-violation={violationCount > 0 ? "true" : undefined}
          aria-label={`Show ${action} dependencies for ${nodeLabel}${
            violationCount > 0 ? `, ${countLabel(violationCount, "rule violation")}` : ""
          }`}
        >
          {direction === "out"
            ? <ArrowDown size={11} aria-hidden="true" />
            : <ArrowUp size={11} aria-hidden="true" />}
          <span>{ports.length} {direction}</span>
          {violationCount > 0 && <AlertTriangle size={11} aria-hidden="true" />}
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="architecture-port-popover"
        align="start"
        side={direction === "out" ? "bottom" : "top"}
        sideOffset={6}
      >
        <p className="architecture-port-title">{direction === "out" ? "Outbound to" : "Inbound from"}</p>
        <div className="architecture-port-list">
          {ports.map((port) => (
            <button
              key={port.key}
              type="button"
              className="architecture-port-target"
              onClick={() => {
                onSelect(port.key);
                setOpen(false);
              }}
            >
              <span className="architecture-port-target-name">{port.target.label}</span>
              <span className="architecture-port-target-meta">
                {port.violationCount > 0 && (
                  <span className="architecture-port-target-violation">
                    <AlertTriangle size={11} aria-hidden="true" />
                    Violation
                  </span>
                )}
                <span>{countLabel(port.files.length, "file")}</span>
              </span>
              <span className="architecture-port-target-id" title={port.target.id}>{port.target.id}</span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function nodeAriaLabel(node: ArchitectureNode): string {
  const kind = node.kind.charAt(0).toUpperCase() + node.kind.slice(1);
  const summary = node.moduleSummary;
  if (summary !== undefined) {
    const members = summary.members.length > 0 ? ` ${countLabel(summary.members.length, "member")}.` : "";
    return `Module ${summary.title}.${members}`;
  }
  return `${kind} ${node.label}. ${node.detail}.`;
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

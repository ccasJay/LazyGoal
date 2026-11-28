import type {
  ArchitectureConnection,
  ArchitectureLevel,
  ArchitectureNode,
} from "./architecture-graph";

/** 画布中一个节点的确定位置与尺寸。 */
export interface ArchitectureLayoutNode {
  readonly node: ArchitectureNode;
  /** 拓扑层级：0 为最上层，依赖目标位于更深的层级。 */
  readonly level: number;
  /** 画布表面中的左上角横坐标。 */
  readonly x: number;
  /** 画布表面中的左上角纵坐标。 */
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** 画布中一条聚合边的 SVG 路径与违规徽标的位置。 */
export interface ArchitectureLayoutEdge {
  readonly connection: ArchitectureConnection;
  readonly path: string;
  /** 违规徽标中心的横坐标。 */
  readonly hitX: number;
  /** 违规徽标中心的纵坐标。 */
  readonly hitY: number;
  /** 徽标位置：`line` 为直连边中部，`lane` 为绕行通道中部。 */
  readonly hitPlacement: "line" | "lane";
}

/** 当前层级的完整画布布局。 */
export interface ArchitectureLayout {
  /** 画布逻辑宽度；缩放前尺寸。 */
  readonly width: number;
  /** 画布逻辑高度；缩放前尺寸。 */
  readonly height: number;
  readonly nodes: readonly ArchitectureLayoutNode[];
  readonly edges: readonly ArchitectureLayoutEdge[];
}

const NODE_WIDTH = 220;
const NODE_HEIGHT = 68;
const MODULE_TITLE_AND_PADDING = 48;
const MODULE_SUMMARY_LINE_HEIGHT = 18;
const COLUMN_GAP = 24;
const LEVEL_GAP = 88;
const PADDING = 32;
const EMPTY_WIDTH = 640;
const EMPTY_HEIGHT = 320;

/**
 * 把当前层级投影排列为稳定、自上而下的画布布局。
 *
 * @remarks
 * 依赖图先按强连通分量压缩，再按缩点 DAG 的最长路径分配层级，使依赖目标位于
 * 来源下方；环内节点共享层级。同排节点按投影顺序横向排列并顶部对齐，各自按内容
 * 定高；下一行从当前行最高卡片的底部留出行间距后开始。
 * 同一行的相邻节点继续从侧边直连；若直连段被中间节点遮挡，则从两端侧边进入列间
 * 空隙，沿行上方或下方的空隙绕行，再进入目标侧边。同一行存在反向长边时，左向右
 * 走行上方、右向左走行下方，两个方向各自计算通道、命中点与命中尺寸；其余单行长边
 * 取两侧可用空隙中较大的一侧。命中点放在通道中点的空白位置，并按空隙收缩命中
 * 区域；直线边保持原有中点。同一行的环内边从侧边连接，其余边从来源底部连到目标
 * 顶部。相同输入始终得到相同位置与路径。
 *
 * @param level - 当前层级的节点、聚合边与跨层入口。
 * @returns 画布尺寸、节点矩形和带箭头终点的 SVG 边路径。
 *
 * @example
 * ```ts
 * const layout = layoutArchitectureLevel(projectArchitectureLevel(graph, "apps"));
 * ```
 */
export function layoutArchitectureLevel(level: ArchitectureLevel): ArchitectureLayout {
  if (level.nodes.length === 0) {
    return { width: EMPTY_WIDTH, height: EMPTY_HEIGHT, nodes: [], edges: [] };
  }

  const adjacency = buildAdjacency(level.nodes, level.edges);
  const { componentByNode, components } = findComponents(level.nodes, adjacency);
  const componentLevels = computeComponentLevels(components, level.edges, componentByNode);

  const nodesByLevel = new Map<number, ArchitectureNode[]>();
  const nodeOrder = new Map(level.nodes.map((node, index) => [node.id, index]));
  for (const node of level.nodes) {
    const levelIndex = componentLevels[componentByNode.get(node.id) ?? 0] ?? 0;
    const bucket = nodesByLevel.get(levelIndex);
    if (bucket === undefined) {
      nodesByLevel.set(levelIndex, [node]);
    } else {
      bucket.push(node);
    }
  }
  for (const bucket of nodesByLevel.values()) {
    bucket.sort((left, right) => (nodeOrder.get(left.id) ?? 0) - (nodeOrder.get(right.id) ?? 0));
  }

  const levelIndices = [...nodesByLevel.keys()].sort((left, right) => left - right);
  const levelWidths = levelIndices.map((levelIndex) =>
    rowWidth(nodesByLevel.get(levelIndex)?.length ?? 0));
  const maxLevelWidth = Math.max(...levelWidths, 0);
  const width = maxLevelWidth + PADDING * 2;

  const positionedNodes: ArchitectureLayoutNode[] = [];
  const rowBottoms = new Map<number, number>();
  let currentTop = PADDING;
  for (let index = 0; index < levelIndices.length; index += 1) {
    const levelIndex = levelIndices[index] ?? 0;
    const nodes = nodesByLevel.get(levelIndex) ?? [];
    const levelWidth = levelWidths[index] ?? 0;
    const offsetX = PADDING + (maxLevelWidth - levelWidth) / 2;
    let rowHeight = NODE_HEIGHT;
    for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex += 1) {
      const node = nodes[nodeIndex];
      if (node === undefined) continue;
      const height = moduleCardHeight(node);
      rowHeight = Math.max(rowHeight, height);
      positionedNodes.push({
        node,
        level: levelIndex,
        x: offsetX + nodeIndex * (NODE_WIDTH + COLUMN_GAP),
        y: currentTop,
        width: NODE_WIDTH,
        height,
      });
    }
    const rowBottom = currentTop + rowHeight;
    rowBottoms.set(levelIndex, rowBottom);
    currentTop = rowBottom + LEVEL_GAP;
  }

  const height = currentTop - LEVEL_GAP + PADDING;
  const positionById = new Map(positionedNodes.map((node) => [node.node.id, node]));
  const blockedKeys = new Set<string>();
  for (const connection of level.edges) {
    const from = positionById.get(connection.from.id);
    const to = positionById.get(connection.to.id);
    if (from === undefined || to === undefined) continue;
    if (isBlockedSameRow(from, to, positionedNodes)) blockedKeys.add(connection.key);
  }

  const edges = level.edges
    .map((connection) => {
      const from = positionById.get(connection.from.id);
      const to = positionById.get(connection.to.id);
      if (from === undefined || to === undefined) return undefined;
      const blocked = blockedKeys.has(connection.key);
      const bidirectional = blocked && blockedKeys.has(`${connection.to.id}->${connection.from.id}`);
      const side: DetourSide = bidirectional ? (from.x < to.x ? "above" : "below") : "auto";
      const rowBottom = rowBottoms.get(from.level) ?? (from.y + from.height);
      const geometry = blocked
        ? detourGeometry(from, to, positionedNodes, rowBottom, height, side)
        : directGeometry(from, to, rowBottom);
      return { connection, ...geometry };
    })
    .filter((edge): edge is ArchitectureLayoutEdge => edge !== undefined);

  return { width, height, nodes: positionedNodes, edges };
}

/**
 * 计算首行定位所需的画布视口尺寸。
 *
 * @example
 * ```ts
 * const viewport: ArchitectureFirstRowViewport = { clientWidth: 640, scrollWidth: 2024, gutter: 16 };
 * ```
 */
export interface ArchitectureFirstRowViewport {
  /** 画布可视宽度。 */
  readonly clientWidth: number;
  /** 画布可滚动内容宽度。 */
  readonly scrollWidth: number;
  /** 图每一侧额外保留的屏幕像素。 */
  readonly gutter: number;
}

/**
 * 计算进入新层级时让首行卡片可见所需的横向滚动偏移。
 *
 * @remarks
 * 图连同两侧留白能完整容纳在视口内时不滚动，沿用画布按可用宽度的居中；
 * 图更宽时只有首行完全落在默认视口右侧之外才滚动到首行包围盒中心，
 * 首行部分可见时保持从左侧开始。结果按 `scrollWidth` 收敛；画布尚未布局时
 * （可视宽度为零）不滚动。首行坐标按画布未滚动时的水平原点换算，与画布对
 * 整图的居中方式一致。
 *
 * @param layout - 新层级已计算的布局。
 * @param zoom - 应用缩放；进入层级时为 `1`。
 * @param viewport - 画布可视宽度、可滚动宽度与每侧留白。
 * @returns 应设置的 `scrollLeft`；空层、图可容纳或视口宽度为零时为 `0`。
 *
 * @example
 * ```ts
 * const left = firstRowScrollLeft(layout, 1, { clientWidth: 640, scrollWidth: 2024, gutter: 16 });
 * ```
 */
export function firstRowScrollLeft(
  layout: ArchitectureLayout,
  zoom: number,
  viewport: ArchitectureFirstRowViewport,
): number {
  if (layout.nodes.length === 0 || viewport.clientWidth <= 0) return 0;
  const scaledWidth = layout.width * zoom;
  if (scaledWidth + viewport.gutter * 2 <= viewport.clientWidth) return 0;

  let firstRowTop = Infinity;
  let firstRowLeft = Infinity;
  let firstRowRight = -Infinity;
  for (const node of layout.nodes) {
    if (node.y < firstRowTop) {
      firstRowTop = node.y;
      firstRowLeft = Infinity;
      firstRowRight = -Infinity;
    }
    if (node.y !== firstRowTop) continue;
    firstRowLeft = Math.min(firstRowLeft, node.x);
    firstRowRight = Math.max(firstRowRight, node.x + node.width);
  }

  const origin = Math.max(viewport.gutter, (viewport.clientWidth - scaledWidth) / 2);
  const rowLeft = origin + firstRowLeft * zoom;
  if (rowLeft < viewport.clientWidth) return 0;

  const rowRight = origin + firstRowRight * zoom;
  const maxLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
  const centered = (rowLeft + rowRight) / 2 - viewport.clientWidth / 2;
  return Math.min(Math.max(centered, 0), maxLeft);
}

type DetourSide = "auto" | "above" | "below";

function isSameRow(from: ArchitectureLayoutNode, to: ArchitectureLayoutNode): boolean {
  return from.level === to.level && Math.abs(from.y - to.y) < 0.5;
}

function isBlockedSameRow(
  from: ArchitectureLayoutNode,
  to: ArchitectureLayoutNode,
  nodes: readonly ArchitectureLayoutNode[],
): boolean {
  if (!isSameRow(from, to)) return false;
  const startX = from.x <= to.x ? from.x + from.width : from.x;
  const endX = from.x <= to.x ? to.x : to.x + to.width;
  const upperEndpointY = from.y + Math.min(from.height, to.height) / 2;
  const segmentLeft = Math.min(startX, endX);
  const segmentRight = Math.max(startX, endX);
  return nodes.some((node) =>
    node !== from
    && node !== to
    && node.level === from.level
    && node.y + node.height > upperEndpointY
    && node.x < segmentRight
    && node.x + node.width > segmentLeft);
}

function detourGeometry(
  from: ArchitectureLayoutNode,
  to: ArchitectureLayoutNode,
  nodes: readonly ArchitectureLayoutNode[],
  rowBottom: number,
  layoutHeight: number,
  side: DetourSide,
): Omit<ArchitectureLayoutEdge, "connection"> {
  const rowTop = from.y;
  const startY = from.y + from.height / 2;
  const endY = to.y + to.height / 2;
  const direction = to.x >= from.x ? 1 : -1;
  const startX = direction > 0 ? from.x + from.width : from.x;
  const endX = direction > 0 ? to.x : to.x + to.width;

  let aboveLimit = 0;
  let belowLimit = layoutHeight;
  for (const node of nodes) {
    if (node.level < from.level) {
      aboveLimit = Math.max(aboveLimit, node.y + node.height);
    } else if (node.level > from.level) {
      belowLimit = Math.min(belowLimit, node.y);
    }
  }

  const aboveGap = rowTop - aboveLimit;
  const belowGap = belowLimit - rowBottom;
  const useAbove = side === "above" ? true : side === "below" ? false : aboveGap >= belowGap;
  const laneY = useAbove ? (aboveLimit + rowTop) / 2 : (rowBottom + belowLimit) / 2;
  const channelX = startX + direction * (COLUMN_GAP / 2);
  const approachX = endX - direction * (COLUMN_GAP / 2);

  return {
    path: [
      `M ${format(startX)} ${format(startY)}`,
      `L ${format(channelX)} ${format(startY)}`,
      `L ${format(channelX)} ${format(laneY)}`,
      `L ${format(approachX)} ${format(laneY)}`,
      `L ${format(approachX)} ${format(endY)}`,
      `L ${format(endX)} ${format(endY)}`,
    ].join(" "),
    hitX: Number(((channelX + approachX) / 2).toFixed(1)),
    hitY: Number(laneY.toFixed(1)),
    hitPlacement: "lane",
  };
}

function buildAdjacency(
  nodes: readonly ArchitectureNode[],
  edges: readonly ArchitectureConnection[],
): Map<string, readonly string[]> {
  const adjacency = new Map<string, string[]>(nodes.map((node) => [node.id, []]));
  for (const edge of edges) {
    const targets = adjacency.get(edge.from.id);
    if (targets !== undefined && !targets.includes(edge.to.id)) targets.push(edge.to.id);
  }
  for (const targets of adjacency.values()) targets.sort(compareText);
  return adjacency;
}

function findComponents(
  nodes: readonly ArchitectureNode[],
  adjacency: ReadonlyMap<string, readonly string[]>,
): { componentByNode: Map<string, number>; components: readonly string[][] } {
  let nextIndex = 0;
  const indices = new Map<string, number>();
  const lowlinks = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const components: string[][] = [];

  const visit = (nodeId: string): void => {
    indices.set(nodeId, nextIndex);
    lowlinks.set(nodeId, nextIndex);
    nextIndex += 1;
    stack.push(nodeId);
    onStack.add(nodeId);

    for (const target of adjacency.get(nodeId) ?? []) {
      if (!indices.has(target)) {
        visit(target);
        lowlinks.set(nodeId, Math.min(lowlinks.get(nodeId) ?? 0, lowlinks.get(target) ?? 0));
      } else if (onStack.has(target)) {
        lowlinks.set(nodeId, Math.min(lowlinks.get(nodeId) ?? 0, indices.get(target) ?? 0));
      }
    }

    if (lowlinks.get(nodeId) !== indices.get(nodeId)) return;
    const component: string[] = [];
    while (stack.length > 0) {
      const member = stack.pop();
      if (member === undefined) break;
      onStack.delete(member);
      component.push(member);
      if (member === nodeId) break;
    }
    components.push(component);
  };

  const nodeIds = nodes.map((node) => node.id).sort(compareText);
  for (const nodeId of nodeIds) {
    if (!indices.has(nodeId)) visit(nodeId);
  }

  const componentByNode = new Map<string, number>();
  components.forEach((component, index) => {
    for (const nodeId of component) componentByNode.set(nodeId, index);
  });
  return { componentByNode, components };
}

function computeComponentLevels(
  components: readonly string[][],
  edges: readonly ArchitectureConnection[],
  componentByNode: ReadonlyMap<string, number>,
): number[] {
  const outgoing = components.map(() => new Set<number>());
  const indegree = components.map(() => 0);
  for (const edge of edges) {
    const from = componentByNode.get(edge.from.id);
    const to = componentByNode.get(edge.to.id);
    if (from === undefined || to === undefined || from === to) continue;
    if (outgoing[from]?.has(to) === true) continue;
    outgoing[from]?.add(to);
    indegree[to] = (indegree[to] ?? 0) + 1;
  }

  const levels = components.map(() => 0);
  const remaining = [...indegree];
  const processed = new Set<number>();
  while (processed.size < components.length) {
    let next = -1;
    for (let index = 0; index < components.length; index += 1) {
      if (!processed.has(index) && remaining[index] === 0) {
        next = index;
        break;
      }
    }
    if (next === -1) break;
    processed.add(next);
    for (const target of outgoing[next] ?? []) {
      levels[target] = Math.max(levels[target] ?? 0, (levels[next] ?? 0) + 1);
      remaining[target] = (remaining[target] ?? 1) - 1;
    }
  }
  return levels;
}

function moduleCardHeight(node: ArchitectureNode): number {
  const summary = node.moduleSummary;
  if (summary === undefined) return NODE_HEIGHT;
  const lines = summary.members.length + Number(summary.reExports);
  return Math.max(NODE_HEIGHT, MODULE_TITLE_AND_PADDING + lines * MODULE_SUMMARY_LINE_HEIGHT);
}

function rowWidth(nodeCount: number): number {
  return nodeCount === 0 ? 0 : nodeCount * NODE_WIDTH + (nodeCount - 1) * COLUMN_GAP;
}

function directGeometry(
  from: ArchitectureLayoutNode,
  to: ArchitectureLayoutNode,
  rowBottom: number,
): Omit<ArchitectureLayoutEdge, "connection"> {
  const horizontal = isSameRow(from, to);
  const goesRight = to.x >= from.x;
  const goesDown = to.y >= from.y;
  const startX = from.x + (horizontal ? (goesRight ? from.width : 0) : from.width / 2);
  const endX = to.x + (horizontal ? (goesRight ? 0 : to.width) : to.width / 2);
  const startY = from.y + (horizontal ? from.height / 2 : (goesDown ? from.height : 0));
  const endY = to.y + (horizontal ? to.height / 2 : (goesDown ? 0 : to.height));
  const middleX = (startX + endX) / 2;
  const curveStartY = !horizontal && goesDown ? rowBottom : startY;
  const middleY = (curveStartY + endY) / 2;
  const control1 = horizontal ? [middleX, startY] : [startX, middleY];
  const control2 = horizontal ? [middleX, endY] : [endX, middleY];
  const exit = curveStartY === startY ? "" : ` L ${format(startX)} ${format(curveStartY)}`;
  return {
    path: `M ${format(startX)} ${format(startY)}${exit} C ${control1.map(format).join(" ")}, ${control2.map(format).join(" ")}, ${format(endX)} ${format(endY)}`,
    hitX: middleX,
    hitY: middleY,
    hitPlacement: "line",
  };
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function format(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

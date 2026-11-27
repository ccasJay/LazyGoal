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

/** 画布中一条聚合边的 SVG 路径与可点击中点。 */
export interface ArchitectureLayoutEdge {
  readonly connection: ArchitectureConnection;
  readonly path: string;
  /** 连线中点，用于放置键盘与触屏可点击的命中区域。 */
  readonly hitX: number;
  readonly hitY: number;
  /** 命中区域边长；绕行时按通道空隙收缩，直线边保持默认大小。 */
  readonly hitSize: number;
  /** 命中点位置：`line` 为同层直连的中点，`lane` 为绕行通道上的空白位置。 */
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
const COLUMN_GAP = 24;
const ROW_GAP = 16;
const LEVEL_GAP = 88;
const PADDING = 32;
const MAX_COLUMNS = 5;
const EMPTY_WIDTH = 640;
const EMPTY_HEIGHT = 320;
const DEFAULT_HIT_SIZE = 44;
const MIN_HIT_SIZE = 16;
const HIT_GAP_MARGIN = 8;

/**
 * 把当前层级投影排列为稳定、自上而下的画布布局。
 *
 * @remarks
 * 依赖图先按强连通分量压缩，再按缩点 DAG 的最长路径分配层级，使依赖目标位于
 * 来源下方；环内节点共享层级。每层按节点类型、名称与 `id` 排序，超过五列时换行。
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
  let currentTop = PADDING;
  for (let index = 0; index < levelIndices.length; index += 1) {
    const levelIndex = levelIndices[index] ?? 0;
    const nodes = nodesByLevel.get(levelIndex) ?? [];
    const levelWidth = levelWidths[index] ?? 0;
    const offsetX = PADDING + (maxLevelWidth - levelWidth) / 2;
    for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex += 1) {
      const node = nodes[nodeIndex];
      if (node === undefined) continue;
      const column = nodeIndex % MAX_COLUMNS;
      const row = Math.floor(nodeIndex / MAX_COLUMNS);
      positionedNodes.push({
        node,
        level: levelIndex,
        x: offsetX + column * (NODE_WIDTH + COLUMN_GAP),
        y: currentTop + row * (NODE_HEIGHT + ROW_GAP),
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
      });
    }
    const rows = Math.max(1, Math.ceil(nodes.length / MAX_COLUMNS));
    currentTop += rows * NODE_HEIGHT + (rows - 1) * ROW_GAP + LEVEL_GAP;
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
      return { connection, ...edgeGeometry(from, to, positionedNodes, height, blocked, side) };
    })
    .filter((edge): edge is ArchitectureLayoutEdge => edge !== undefined);

  return { width, height, nodes: positionedNodes, edges };
}

type DetourSide = "auto" | "above" | "below";

function edgeGeometry(
  from: ArchitectureLayoutNode,
  to: ArchitectureLayoutNode,
  nodes: readonly ArchitectureLayoutNode[],
  layoutHeight: number,
  blocked: boolean,
  side: DetourSide,
): Omit<ArchitectureLayoutEdge, "connection"> {
  if (isSameRow(from, to)) {
    const startX = from.x <= to.x ? from.x + from.width : from.x;
    const endX = from.x <= to.x ? to.x : to.x + to.width;
    const centerY = from.y + from.height / 2;
    if (!blocked) {
      return {
        path: edgePath(from, to),
        hitX: (startX + endX) / 2,
        hitY: centerY,
        hitSize: DEFAULT_HIT_SIZE,
        hitPlacement: "line",
      };
    }
    return detourGeometry(from, to, nodes, layoutHeight, side);
  }

  return {
    path: edgePath(from, to),
    hitX: Number(((from.x + from.width / 2 + to.x + to.width / 2) / 2).toFixed(1)),
    hitY: Number(((from.y + from.height / 2 + to.y + to.height / 2) / 2).toFixed(1)),
    hitSize: DEFAULT_HIT_SIZE,
    hitPlacement: "line",
  };
}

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
  const centerY = from.y + from.height / 2;
  const segmentLeft = Math.min(startX, endX);
  const segmentRight = Math.max(startX, endX);
  return nodes.some((node) =>
    node !== from
    && node !== to
    && node.y < centerY
    && node.y + node.height > centerY
    && node.x < segmentRight
    && node.x + node.width > segmentLeft);
}

function detourGeometry(
  from: ArchitectureLayoutNode,
  to: ArchitectureLayoutNode,
  nodes: readonly ArchitectureLayoutNode[],
  layoutHeight: number,
  side: DetourSide,
): Omit<ArchitectureLayoutEdge, "connection"> {
  const rowTop = from.y;
  const rowBottom = from.y + from.height;
  const centerY = from.y + from.height / 2;
  const direction = to.x >= from.x ? 1 : -1;
  const startX = direction > 0 ? from.x + from.width : from.x;
  const endX = direction > 0 ? to.x : to.x + to.width;

  let aboveLimit = 0;
  let belowLimit = layoutHeight;
  for (const node of nodes) {
    if (node === from || node === to) continue;
    if (node.y + node.height <= rowTop) {
      aboveLimit = Math.max(aboveLimit, node.y + node.height);
    }
    if (node.y >= rowBottom) {
      belowLimit = Math.min(belowLimit, node.y);
    }
  }

  const aboveGap = rowTop - aboveLimit;
  const belowGap = belowLimit - rowBottom;
  const useAbove = side === "above" ? true : side === "below" ? false : aboveGap >= belowGap;
  const laneY = useAbove ? (aboveLimit + rowTop) / 2 : (rowBottom + belowLimit) / 2;
  const gap = Math.max(0, useAbove ? aboveGap : belowGap);
  const hitSize = Math.min(DEFAULT_HIT_SIZE, Math.max(MIN_HIT_SIZE, gap - HIT_GAP_MARGIN));
  const channelX = startX + direction * (COLUMN_GAP / 2);
  const approachX = endX - direction * (COLUMN_GAP / 2);

  return {
    path: [
      `M ${format(startX)} ${format(centerY)}`,
      `L ${format(channelX)} ${format(centerY)}`,
      `L ${format(channelX)} ${format(laneY)}`,
      `L ${format(approachX)} ${format(laneY)}`,
      `L ${format(approachX)} ${format(centerY)}`,
      `L ${format(endX)} ${format(centerY)}`,
    ].join(" "),
    hitX: Number(((channelX + approachX) / 2).toFixed(1)),
    hitY: Number(laneY.toFixed(1)),
    hitSize,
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

function rowWidth(nodeCount: number): number {
  const columns = Math.min(nodeCount, MAX_COLUMNS);
  return columns === 0 ? 0 : columns * NODE_WIDTH + (columns - 1) * COLUMN_GAP;
}

function edgePath(
  from: ArchitectureLayoutNode,
  to: ArchitectureLayoutNode,
): string {
  const fromCenterX = from.x + from.width / 2;
  const toCenterX = to.x + to.width / 2;
  const fromCenterY = from.y + from.height / 2;
  const toCenterY = to.y + to.height / 2;

  if (from.level === to.level && Math.abs(from.y - to.y) < 0.5) {
    const points = to.x >= from.x
      ? { startX: from.x + from.width, endX: to.x }
      : { startX: from.x, endX: to.x + to.width };
    const middleX = (points.startX + points.endX) / 2;
    return `M ${format(points.startX)} ${format(fromCenterY)} C ${format(middleX)} ${format(fromCenterY)}, ${format(middleX)} ${format(toCenterY)}, ${format(points.endX)} ${format(toCenterY)}`;
  }

  if (toCenterY >= fromCenterY) {
    const startX = fromCenterX;
    const startY = from.y + from.height;
    const endX = toCenterX;
    const endY = to.y;
    const middleY = (startY + endY) / 2;
    return `M ${format(startX)} ${format(startY)} C ${format(startX)} ${format(middleY)}, ${format(endX)} ${format(middleY)}, ${format(endX)} ${format(endY)}`;
  }

  const startX = fromCenterX;
  const startY = from.y;
  const endX = toCenterX;
  const endY = to.y + to.height;
  const middleY = (startY + endY) / 2;
  return `M ${format(startX)} ${format(startY)} C ${format(startX)} ${format(middleY)}, ${format(endX)} ${format(middleY)}, ${format(endX)} ${format(endY)}`;
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function format(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

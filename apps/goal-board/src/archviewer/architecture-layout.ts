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

/**
 * 把当前层级投影排列为稳定、自上而下的画布布局。
 *
 * @remarks
 * 依赖图先按强连通分量压缩，再按缩点 DAG 的最长路径分配层级，使依赖目标位于
 * 来源下方；环内节点共享层级。每层按节点类型、名称与 `id` 排序，超过五列时换行。
 * 同一行的环内边从侧边连接，其余边从来源底部连到目标顶部。相同输入始终得到
 * 相同位置与路径。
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
  const edges = level.edges
    .map((connection) => {
      const from = positionById.get(connection.from.id);
      const to = positionById.get(connection.to.id);
      if (from === undefined || to === undefined) return undefined;
      return {
        connection,
        path: edgePath(from, to),
        hitX: Number(((from.x + from.width / 2 + to.x + to.width / 2) / 2).toFixed(1)),
        hitY: Number(((from.y + from.height / 2 + to.y + to.height / 2) / 2).toFixed(1)),
      };
    })
    .filter((edge): edge is ArchitectureLayoutEdge => edge !== undefined);

  return { width, height, nodes: positionedNodes, edges };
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

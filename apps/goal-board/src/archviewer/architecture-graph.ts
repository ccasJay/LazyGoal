import type {
  BrowserArchitectureComponent,
  BrowserArchitectureDependency,
  BrowserArchitectureFile,
  BrowserArchitectureGraph,
} from "../../../../packages/web-contracts/src/index";
import { addFileQuality, createQualitySummary, type ArchitectureQualitySummary } from "./quality-summary";

/** 架构画布中可见节点的层级类型。 */
export type ArchitectureNodeKind = "group" | "component" | "directory" | "file" | "external";

/** 当前视口所代表的层级类型。 */
export type ArchitectureScopeKind = "workspace" | "group" | "component" | "directory";

/** 架构层级中的一个可见节点。 */
export interface ArchitectureNode {
  /** 稳定节点身份：分组、组件、目录或源文件的仓库相对路径。 */
  readonly id: string;
  /** 节点原名，用于导航、依赖端点与详情。 */
  readonly label: string;
  /** 节点辅助信息；文件保留原路径，其余显示文件或组件数量。 */
  readonly detail: string;
  /** 文件在画布上的模块名和完整成员列表，类成员缩进。 */
  readonly moduleSummary?: {
    readonly title: string;
    readonly members: readonly { readonly name: string; readonly nested?: true }[];
    /** 卡片只包含转导出条目时显示导出标题。 */
    readonly reExports: boolean;
  };
  /** 节点类型。 */
  readonly kind: ArchitectureNodeKind;
  /** 节点子树包含的源文件数量。 */
  readonly fileCount: number;
  /** 从当前节点的所有源文件派生，不将未核实值混入分数。 */
  readonly quality?: ArchitectureQualitySummary;
  /** 对话框用现有可见层级归属读取该节点的报告文件，不重新扫描或按名称猜测。 */
  readonly qualityFiles?: readonly BrowserArchitectureFile[];
  /** 是否显示进入下一层的按钮。 */
  readonly hasChildren: boolean;
}

/** 连接端点或跨层入口目标的轻量引用。 */
export interface ArchitectureNodeRef {
  /** 节点稳定身份。 */
  readonly id: string;
  /** 节点显示名。 */
  readonly label: string;
  /** 节点类型。 */
  readonly kind: ArchitectureNodeKind;
}

/** 当前层级内两个可见节点之间聚合后的依赖连线。 */
export interface ArchitectureConnection {
  /** 稳定的有向连接键。 */
  readonly key: string;
  readonly from: ArchitectureNodeRef;
  readonly to: ArchitectureNodeRef;
  /** 构成该连线的原始文件依赖，按来源与目标路径排序。 */
  readonly files: readonly BrowserArchitectureDependency[];
  /** 构成该连线的文件中违反应用依赖规则的数量。 */
  readonly violationCount: number;
}

/** 当前层级之外、挂在可见节点上的入站或出站依赖入口。 */
export interface ArchitecturePort {
  /** 依赖相对可见节点的方向。 */
  readonly direction: "in" | "out";
  /** 入口所属的可见节点 `id`。 */
  readonly nodeId: string;
  /** 与 `connections` 中对应连接共享的稳定键。 */
  readonly key: string;
  /** 当前层级之外的组件、目录或文件锚点。 */
  readonly target: ArchitectureNodeRef;
  readonly files: readonly BrowserArchitectureDependency[];
  /** 构成该入口的文件中违反应用依赖规则的数量。 */
  readonly violationCount: number;
}

/** 面包屑中的一层。 */
export interface ArchitectureBreadcrumbEntry {
  /** 根层使用 `null`，其余为对应可见节点 `id`。 */
  readonly scopeId: string | null;
  readonly label: string;
}

/** 当前架构画布的唯一选择状态。 */
export type ArchitectureSelection =
  | { readonly kind: "node"; readonly nodeId: string }
  | { readonly kind: "connection"; readonly key: string }
  | null;

/** 当前层级投影结果。 */
export interface ArchitectureLevel {
  /** 当前层级节点 `id`；工作区根层为 `null`。 */
  readonly scopeId: string | null;
  /** 当前层级类型。 */
  readonly scopeKind: ArchitectureScopeKind;
  readonly title: string;
  /** 返回上一层的节点 `id`；分组层返回根层 `null`。 */
  readonly parentScopeId: string | null;
  readonly breadcrumb: readonly ArchitectureBreadcrumbEntry[];
  readonly nodes: readonly ArchitectureNode[];
  /** 两端都在当前层级内的聚合连线。 */
  readonly edges: readonly ArchitectureConnection[];
  /** 只有一端在当前层级内的入站与出站入口。 */
  readonly ports: readonly ArchitecturePort[];
  /** 当前层级可选的连线与跨层入口目标，用于右侧明细查找。 */
  readonly connections: readonly ArchitectureConnection[];
}

interface HierarchyNode {
  readonly id: string;
  readonly label: string;
  readonly kind: ArchitectureNodeKind;
  readonly parentId: string | null;
  readonly componentId: string | undefined;
  readonly children: Set<string>;
  quality?: ArchitectureQualitySummary;
  /** 外部 crate 显示的包名；其他节点省略。 */
  readonly detailLabel?: string;
  readonly file?: BrowserArchitectureFile;
  fileCount: number;
}

const NODE_KIND_ORDER: Readonly<Record<ArchitectureNodeKind, number>> = {
  group: 0,
  component: 1,
  directory: 2,
  file: 3,
  external: 4,
};
const MODULE_EXTENSION = /(?:\.d\.[cm]?ts|\.[^.]+)$/;

/**
 * 从当前工作区源码图派生一层可见节点、聚合边和跨层入口。
 *
 * @remarks
 * 每一条原始文件依赖只归属一个位置：两端都在当前层时进入聚合边；只有一端在
 * 当前层时进入该可见节点的入站或出站入口；两端属于同一个可见节点时留到下一层。
 * 工作区根层展示顶层分组与直接挂载的根源码组件；分组层展示组件，组件与目录层
 * 逐级展示源码目录和文件。未知或不可下钻的 `scopeId` 回到工作区根层。聚合边与
 * 入口均保留原始文件对。
 *
 * @param graph - 服务端返回的当前工作区源码架构图。
 * @param scopeId - 当前层级节点 `id`；工作区根层为 `null`。
 * @returns 当前层级的节点、箭头、跨层入口、面包屑与明细查找表。
 *
 * @example
 * ```ts
 * const overview = projectArchitectureLevel(graph, null);
 * const apps = projectArchitectureLevel(graph, "apps");
 * ```
 */
export function projectArchitectureLevel(
  graph: BrowserArchitectureGraph,
  scopeId: string | null,
): ArchitectureLevel {
  const { nodes, rootIds } = buildHierarchy(graph);
  const requestedScope = scopeId === null ? undefined : nodes.get(scopeId);
  const scopeNode = requestedScope?.kind === "file" ? undefined : requestedScope;
  const childIds = scopeNode === undefined ? rootIds : [...scopeNode.children];

  const visibleNodes = childIds
    .map((id) => nodes.get(id))
    .filter((node): node is HierarchyNode => node !== undefined)
    .sort(compareHierarchyNodes);
  const visibleNodeIds = new Set(visibleNodes.map((node) => node.id));
  const qualityFilesByNode = new Map<string, BrowserArchitectureFile[]>();
  for (const file of graph.files) {
    if (!file.quality?.length) continue;
    const nodeId = visibleNodeId(file.path, scopeNode, nodes);
    if (nodeId === undefined || !visibleNodeIds.has(nodeId)) continue;
    const files = qualityFilesByNode.get(nodeId);
    if (files === undefined) qualityFilesByNode.set(nodeId, [file]);
    else files.push(file);
  }

  const edgeMap = new Map<string, { from: HierarchyNode; to: HierarchyNode; files: BrowserArchitectureDependency[] }>();
  const portMap = new Map<string, {
    direction: "in" | "out";
    node: HierarchyNode;
    target: HierarchyNode;
    files: BrowserArchitectureDependency[];
  }>();

  for (const dependency of graph.dependencies) {
    const fromVisible = visibleNodeId(dependency.from, scopeNode, nodes);
    const toVisible = visibleNodeId(dependency.to, scopeNode, nodes);

    if (fromVisible !== undefined && toVisible !== undefined) {
      if (fromVisible === toVisible) continue;
      const from = nodes.get(fromVisible);
      const to = nodes.get(toVisible);
      if (from === undefined || to === undefined) continue;
      addFiles(edgeMap, `${fromVisible}->${toVisible}`, from, to, dependency);
      continue;
    }

    if (fromVisible !== undefined && visibleNodeIds.has(fromVisible)) {
      const visible = nodes.get(fromVisible);
      const target = portAnchor(dependency.to, scopeNode, nodes);
      if (visible === undefined || target === undefined) continue;
      addPort(portMap, {
        direction: "out",
        node: visible,
        target,
        key: `${visible.id}->${target.id}`,
        dependency,
      });
      continue;
    }

    if (toVisible !== undefined && visibleNodeIds.has(toVisible)) {
      const visible = nodes.get(toVisible);
      const target = portAnchor(dependency.from, scopeNode, nodes);
      if (visible === undefined || target === undefined) continue;
      addPort(portMap, {
        direction: "in",
        node: visible,
        target,
        key: `${target.id}->${visible.id}`,
        dependency,
      });
    }
  }

  const edges = [...edgeMap.entries()]
    .sort(([left], [right]) => compareText(left, right))
    .map(([key, edge]) => ({
      key,
      from: nodeRef(edge.from),
      to: nodeRef(edge.to),
      files: sortDependencies(edge.files),
      violationCount: violationCountOf(edge.files),
    }));

  const sortedPorts = [...portMap.entries()]
    .sort(([leftKey, left], [rightKey, right]) =>
      comparePortDirection(left.direction, right.direction)
      || compareText(left.node.id, right.node.id)
      || compareText(left.target.id, right.target.id)
      || compareText(leftKey, rightKey))
    .map(([key, port]) => ({
      direction: port.direction,
      nodeId: port.node.id,
      key,
      target: nodeRef(port.target),
      files: sortDependencies(port.files),
      violationCount: violationCountOf(port.files),
    }));

  const portConnections: ArchitectureConnection[] = [...portMap.entries()]
    .sort(([left], [right]) => compareText(left, right))
    .map(([key, port]) => ({
      key,
      from: port.direction === "out" ? nodeRef(port.node) : nodeRef(port.target),
      to: port.direction === "out" ? nodeRef(port.target) : nodeRef(port.node),
      files: sortDependencies(port.files),
      violationCount: violationCountOf(port.files),
    }));

  const ports = sortedPorts;
  const connections = [...edges, ...portConnections]
    .sort((left, right) => compareText(left.key, right.key));

  return {
    scopeId: scopeNode?.id ?? null,
    scopeKind: scopeKindOf(scopeNode),
    title: scopeNode?.label ?? "Workspace",
    parentScopeId: scopeNode?.parentId ?? null,
    breadcrumb: breadcrumbFor(scopeNode, nodes),
    nodes: projectVisibleNodes(visibleNodes, scopeNode?.label ?? "Workspace", qualityFilesByNode),
    edges,
    ports,
    connections,
  };
}

function buildHierarchy(graph: BrowserArchitectureGraph): {
  nodes: Map<string, HierarchyNode>;
  rootIds: string[];
} {
  const nodes = new Map<string, HierarchyNode>();
  const components = new Map<string, BrowserArchitectureComponent>(
    graph.components.map((component) => [component.id, component]),
  );

  for (const component of graph.components) {
    const groupId = component.kind === "workspace" ? undefined : groupIdOf(component.id);
    const parentId = groupId === undefined ? null : ensureGroup(nodes, groupId).id;
    const componentNode: HierarchyNode = {
      id: component.id,
      label: component.name,
      kind: "component",
      parentId,
      componentId: component.id,
      children: new Set(),
      fileCount: 0,
    };
    nodes.set(component.id, componentNode);
    if (parentId !== null) nodes.get(parentId)?.children.add(component.id);
  }

  for (const file of graph.files) {
    const component = components.get(file.componentId);
    if (component === undefined) continue;
    const sourceRoot = component.sourceRoot;
    if (!file.path.startsWith(`${sourceRoot}/`)) continue;

    const relativeSegments = file.path.slice(sourceRoot.length + 1).split("/");
    const fileName = relativeSegments.at(-1);
    if (fileName === undefined || fileName.length === 0) continue;

    let parentId = component.id;
    for (let index = 0; index < relativeSegments.length - 1; index += 1) {
      const directoryId = `${sourceRoot}/${relativeSegments.slice(0, index + 1).join("/")}`;
      let directory = nodes.get(directoryId);
      if (directory === undefined) {
        directory = {
          id: directoryId,
          label: relativeSegments[index] ?? directoryId,
          kind: "directory",
          parentId,
          componentId: component.id,
          children: new Set(),
          fileCount: 0,
        };
        nodes.set(directoryId, directory);
        nodes.get(parentId)?.children.add(directoryId);
      }
      parentId = directoryId;
    }

    const fileNode: HierarchyNode = {
      id: file.path,
      label: fileName,
      kind: "file",
      parentId,
      componentId: component.id,
      children: new Set(),
      file,
      fileCount: 1,
    };
    nodes.set(file.path, fileNode);
    nodes.get(parentId)?.children.add(file.path);
  }

  for (const file of graph.files) {
    const fileNode = nodes.get(file.path);
    const quality = file.quality ?? [];
    if (fileNode !== undefined && quality.length > 0) {
      addFileQuality(fileNode.quality ??= createQualitySummary(), quality);
    }
    let current = fileNode?.parentId;
    while (current !== null && current !== undefined) {
      const node = nodes.get(current);
      if (node === undefined) break;
      node.fileCount += 1;
      if (quality.length > 0) addFileQuality(node.quality ??= createQualitySummary(), quality);
      current = node.parentId;
    }
  }

  for (const externalCrate of graph.externalCrates ?? []) {
    const component = components.get(externalCrate.componentId);
    if (component === undefined) continue;
    const externalNode: HierarchyNode = {
      id: externalCrate.id,
      label: externalCrate.alias,
      kind: "external",
      parentId: component.id,
      componentId: undefined,
      children: new Set(),
      fileCount: 0,
      detailLabel: externalCrate.package,
    };
    nodes.set(externalNode.id, externalNode);
    nodes.get(component.id)?.children.add(externalNode.id);
  }

  const rootIds = [...nodes.values()]
    .filter((node) => node.parentId === null && (node.kind === "group" || node.kind === "component"))
    .sort(compareHierarchyNodes)
    .map((node) => node.id);

  return { nodes, rootIds };
}

function ensureGroup(nodes: Map<string, HierarchyNode>, groupId: string): HierarchyNode {
  const existing = nodes.get(groupId);
  if (existing !== undefined) return existing;
  const group: HierarchyNode = {
    id: groupId,
    label: groupId,
    kind: "group",
    parentId: null,
    componentId: undefined,
    children: new Set(),
    fileCount: 0,
  };
  nodes.set(groupId, group);
  return group;
}

function visibleNodeId(
  filePath: string,
  scopeNode: HierarchyNode | undefined,
  nodes: Map<string, HierarchyNode>,
): string | undefined {
  const fileNode = nodes.get(filePath);
  if (fileNode === undefined) return undefined;

  if (scopeNode === undefined) {
    return rootAncestorOf(fileNode, nodes)?.id;
  }

  let current: HierarchyNode | undefined = fileNode;
  while (current !== undefined && current.parentId !== null) {
    if (current.parentId === scopeNode.id) return current.id;
    current = nodes.get(current.parentId);
  }
  return undefined;
}

function portAnchor(
  filePath: string,
  scopeNode: HierarchyNode | undefined,
  nodes: Map<string, HierarchyNode>,
): HierarchyNode | undefined {
  const fileNode = nodes.get(filePath);
  if (fileNode === undefined) return undefined;

  if (scopeNode === undefined) {
    return rootAncestorOf(fileNode, nodes);
  }

  const fileComponentId = fileNode.componentId;
  if (fileComponentId === undefined) return undefined;

  if (scopeNode.kind === "group") {
    return nodes.get(fileComponentId);
  }

  const scopeComponentId = componentIdOfScope(scopeNode, nodes);
  if (scopeComponentId === undefined) return undefined;
  if (scopeComponentId !== fileComponentId) return nodes.get(fileComponentId);

  let current: HierarchyNode | undefined = fileNode;
  while (current !== undefined && current.parentId !== null && current.parentId !== fileComponentId) {
    current = nodes.get(current.parentId);
  }
  return current;
}

function componentIdOfScope(
  scopeNode: HierarchyNode,
  nodes: Map<string, HierarchyNode>,
): string | undefined {
  let current: HierarchyNode | undefined = scopeNode;
  while (current !== undefined) {
    if (current.kind === "component") return current.id;
    current = current.parentId === null ? undefined : nodes.get(current.parentId);
  }
  return undefined;
}

function rootAncestorOf(
  node: HierarchyNode,
  nodes: Map<string, HierarchyNode>,
): HierarchyNode | undefined {
  let current: HierarchyNode | undefined = node;
  while (current !== undefined && current.parentId !== null) {
    current = nodes.get(current.parentId);
  }
  return current;
}

function breadcrumbFor(
  scopeNode: HierarchyNode | undefined,
  nodes: Map<string, HierarchyNode>,
): readonly ArchitectureBreadcrumbEntry[] {
  const breadcrumb: ArchitectureBreadcrumbEntry[] = [{ scopeId: null, label: "Workspace" }];
  if (scopeNode === undefined) return breadcrumb;

  const chain: ArchitectureBreadcrumbEntry[] = [];
  let current: HierarchyNode | undefined = scopeNode;
  while (current !== undefined) {
    chain.unshift({ scopeId: current.id, label: current.label });
    current = current.parentId === null ? undefined : nodes.get(current.parentId);
  }
  return [...breadcrumb, ...chain];
}

function addFiles(
  edges: Map<string, { from: HierarchyNode; to: HierarchyNode; files: BrowserArchitectureDependency[] }>,
  key: string,
  from: HierarchyNode,
  to: HierarchyNode,
  dependency: BrowserArchitectureDependency,
): void {
  const edge = edges.get(key);
  if (edge === undefined) {
    edges.set(key, { from, to, files: [dependency] });
  } else {
    edge.files.push(dependency);
  }
}

function addPort(
  ports: Map<string, {
    direction: "in" | "out";
    node: HierarchyNode;
    target: HierarchyNode;
    files: BrowserArchitectureDependency[];
  }>,
  port: {
    direction: "in" | "out";
    node: HierarchyNode;
    target: HierarchyNode;
    key: string;
    dependency: BrowserArchitectureDependency;
  },
): void {
  const existing = ports.get(port.key);
  if (existing === undefined) {
    ports.set(port.key, {
      direction: port.direction,
      node: port.node,
      target: port.target,
      files: [port.dependency],
    });
  } else {
    existing.files.push(port.dependency);
  }
}

function projectVisibleNodes(
  nodes: readonly HierarchyNode[],
  scopeName: string,
  qualityFiles: ReadonlyMap<string, readonly BrowserArchitectureFile[]>,
): readonly ArchitectureNode[] {
  const originalNames = new Map(nodes.map((node) => [node.label, node.id]));
  const preferredTitles = new Map<string, HierarchyNode[]>();
  for (const node of nodes) {
    if (node.file === undefined) continue;
    const stem = node.label.replace(MODULE_EXTENSION, "") || node.label;
    const title = stem === "index" ? scopeName : stem;
    const originalOwner = originalNames.get(title);
    if (originalOwner !== undefined && originalOwner !== node.id) continue;
    const candidates = preferredTitles.get(title) ?? [];
    candidates.push(node);
    preferredTitles.set(title, candidates);
  }
  const titleById = new Map<string, string>();
  for (const [title, candidates] of preferredTitles) {
    const entries = candidates.filter((node) => node.label.replace(MODULE_EXTENSION, "") === "index");
    const primary = candidates.length === 1 ? candidates[0] : entries.length === 1 ? entries[0] : undefined;
    if (primary !== undefined) titleById.set(primary.id, title);
  }
  return nodes.map((node) => toVisibleNode(node, titleById.get(node.id) ?? node.label, qualityFiles.get(node.id)));
}

function summarizeModule(file: BrowserArchitectureFile, title: string): NonNullable<ArchitectureNode["moduleSummary"]> {
  const declarations = file.members?.declarations ?? [];
  const reExports = file.members?.reExports ?? [];
  const publicFunctions = file.publicFunctions ?? [];
  const publicDeclarations = declarations.filter((declaration) => declaration.exportName !== undefined);
  const declarationRows = [
    ...publicDeclarations.filter(({ kind }) => kind === "class" || kind === "function"),
    ...publicDeclarations.filter(({ kind }) => kind === "interface" || kind === "type"),
    ...declarations.filter(({ exportName }) => exportName === undefined),
  ].flatMap(({ name, exportName, members }) => [
    { name: exportName ?? name },
    ...(members ?? []).map((member) => ({ name: member.name, nested: true as const })),
  ]);
  const reExportRows = [
    ...reExports.filter(({ typeOnly }) => typeOnly !== true),
    ...reExports.filter(({ typeOnly }) => typeOnly === true),
  ].map(({ name }) => ({ name }));
  const isEntry = file.path.split("/").at(-1)?.replace(MODULE_EXTENSION, "") === "index";
  return {
    title,
    members: [
      ...(isEntry ? [...reExportRows, ...declarationRows] : [...declarationRows, ...reExportRows]),
      ...publicFunctions.map(({ name }) => ({ name })),
    ],
    reExports: reExportRows.length > 0 && declarations.length === 0 && publicFunctions.length === 0,
  };
}

function toVisibleNode(node: HierarchyNode, moduleTitle: string, qualityFiles: readonly BrowserArchitectureFile[] | undefined): ArchitectureNode {
  return {
    id: node.id,
    label: node.label,
    detail: node.detailLabel ?? (node.kind === "file"
      ? node.id
      : node.kind === "group"
        ? countLabel(node.children.size, "component")
        : countLabel(node.fileCount, "file")),
    kind: node.kind,
    fileCount: node.fileCount,
    ...(node.file === undefined ? {} : { moduleSummary: summarizeModule(node.file, moduleTitle) }),
    ...(node.quality === undefined ? {} : { quality: node.quality }),
    ...(qualityFiles === undefined ? {} : { qualityFiles: [...qualityFiles].sort((left, right) => compareText(left.path, right.path)) }),
    hasChildren: node.kind !== "file" && node.kind !== "external" && node.children.size > 0,
  };
}

function nodeRef(node: HierarchyNode): ArchitectureNodeRef {
  return { id: node.id, label: node.label, kind: node.kind };
}

function scopeKindOf(node: HierarchyNode | undefined): ArchitectureScopeKind {
  if (node === undefined || node.kind === "file" || node.kind === "external") return "workspace";
  return node.kind;
}

function violationCountOf(
  dependencies: readonly BrowserArchitectureDependency[],
): number {
  return dependencies.filter((dependency) => dependency.violation !== undefined).length;
}

function sortDependencies(
  dependencies: readonly BrowserArchitectureDependency[],
): readonly BrowserArchitectureDependency[] {
  return [...dependencies].sort(
    (left, right) => compareText(left.from, right.from) || compareText(left.to, right.to),
  );
}

function compareHierarchyNodes(left: HierarchyNode, right: HierarchyNode): number {
  return NODE_KIND_ORDER[left.kind] - NODE_KIND_ORDER[right.kind]
    || compareText(left.label, right.label)
    || compareText(left.id, right.id);
}

function comparePortDirection(left: "in" | "out", right: "in" | "out"): number {
  return (left === "in" ? 0 : 1) - (right === "in" ? 0 : 1);
}

function groupIdOf(componentId: string): string | undefined {
  const separator = componentId.indexOf("/");
  return separator <= 0 ? undefined : componentId.slice(0, separator);
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/**
 * 把 CRAP 分数格式化为固定一位小数。
 *
 * @remarks
 * 画布、文件详情与可访问文本共用同一显示精度。
 *
 * @param score - 文件的最高 CRAP 分数。
 * @returns 四舍五入到一位小数的文本，整数补零。
 *
 * @example
 * ```ts
 * formatCrapScore(12.34); // "12.3"
 * formatCrapScore(9); // "9.0"
 * ```
 */
export function formatCrapScore(score: number): string {
  return score.toFixed(1);
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

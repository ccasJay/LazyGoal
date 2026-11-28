import assert from "node:assert/strict";
import { test } from "node:test";

import { layoutArchitectureLevel } from "../src/archviewer/architecture-layout";
import type {
  ArchitectureConnection,
  ArchitectureLevel,
  ArchitectureNode,
} from "../src/archviewer/architecture-graph";

function groupNode(id: string, label: string): ArchitectureNode {
  return { id, label, detail: "1 component", kind: "group", fileCount: 1, hasChildren: true };
}

function connection(from: ArchitectureNode, to: ArchitectureNode): ArchitectureConnection {
  return {
    key: `${from.id}->${to.id}`,
    from: { id: from.id, label: from.label, kind: from.kind },
    to: { id: to.id, label: to.label, kind: to.kind },
    files: [{ from: `${from.id}/src/a.ts`, to: `${to.id}/src/b.ts` }],
  };
}

function level(nodes: readonly ArchitectureNode[], edges: readonly ArchitectureConnection[]): ArchitectureLevel {
  return {
    scopeId: null,
    scopeKind: "workspace",
    title: "Workspace",
    parentScopeId: null,
    breadcrumb: [{ scopeId: null, label: "Workspace" }],
    nodes,
    edges,
    ports: [],
    connections: edges,
  };
}

test("layout puts targets below sources and is deterministic", () => {
  const apps = groupNode("apps", "apps");
  const packages = groupNode("packages", "packages");
  const current = level([apps, packages], [connection(apps, packages)]);

  const first = layoutArchitectureLevel(current);
  const second = layoutArchitectureLevel(current);
  const source = first.nodes.find((node) => node.node.id === "apps");
  const target = first.nodes.find((node) => node.node.id === "packages");
  assert.ok(source);
  assert.ok(target);
  assert.ok(target.y > source.y);
  assert.equal(first.edges.length, 1);
  assert.match(first.edges[0]?.path ?? "", /^M /);
  assert.deepEqual(
    first.nodes.map((node) => ({ id: node.node.id, x: node.x, y: node.y, level: node.level })),
    second.nodes.map((node) => ({ id: node.node.id, x: node.x, y: node.y, level: node.level })),
  );
});

test("layout places all nodes in a dependency level on one row", () => {
  const nodes = Array.from({ length: 7 }, (_, index) => groupNode(`group-${index}`, `group-${index}`));
  const layout = layoutArchitectureLevel(level(nodes, []));

  assert.equal(layout.nodes.length, 7);
  assert.equal(new Set(layout.nodes.map((node) => node.y)).size, 1);
  assert.deepEqual(layout.nodes.map(({ node }) => node.id), nodes.map(({ id }) => id));
  for (let index = 1; index < layout.nodes.length; index += 1) {
    const previous = layout.nodes[index - 1]!;
    assert.ok(layout.nodes[index]!.x > previous.x + previous.width);
  }
  const last = layout.nodes.at(-1)!;
  assert.ok(layout.width > last.x + last.width);
});

test("module summaries expand their dependency row and keep arrows attached to the new bounds", () => {
  const module: ArchitectureNode = {
    id: "src/index.ts",
    label: "index.ts",
    detail: "src/index.ts",
    kind: "file",
    fileCount: 1,
    hasChildren: false,
    moduleSummary: { title: "src", members: [{ name: "open" }, { name: "read" }, { name: "close" }, { name: "reset" }, { name: "dispose" }], reExports: true },
  };
  const peer = groupNode("peer", "peer");
  const target = groupNode("target", "target");
  const layout = layoutArchitectureLevel(level(
    [module, peer, target],
    [connection(module, peer), connection(peer, module), connection(module, target), connection(peer, target)],
  ));
  const moduleBox = layout.nodes.find(({ node }) => node.id === module.id);
  const peerBox = layout.nodes.find(({ node }) => node.id === peer.id);
  const targetBox = layout.nodes.find(({ node }) => node.id === target.id);
  assert.ok(moduleBox && peerBox && targetBox);
  assert.equal(moduleBox.y, peerBox.y);
  assert.ok(moduleBox.height > peerBox.height);
  const peerEdge = requireEdge(layout, `${module.id}->${peer.id}`);
  const peerPoints = pathPoints(peerEdge.path);
  assert.equal(peerPoints[0]?.y, moduleBox.y + moduleBox.height / 2);
  assert.equal(peerPoints.at(-1)?.y, peerBox.y + peerBox.height / 2);
  assert.equal(peerEdge.hitY, (peerPoints[0]!.y + peerPoints.at(-1)!.y) / 2);
  assert.ok(moduleBox.height > targetBox.height);
  assert.ok(targetBox.y > moduleBox.y + moduleBox.height);
  const points = pathPoints(requireEdge(layout, `${module.id}->${target.id}`).path);
  assert.equal(points[0]?.y, moduleBox.y + moduleBox.height);
  assert.equal(points.at(-1)?.y, targetBox.y);
  const shortToNextRow = pathPoints(requireEdge(layout, `${peer.id}->${target.id}`).path);
  const peerCenterX = peerBox.x + peerBox.width / 2;
  assert.deepEqual(shortToNextRow[0], { x: peerCenterX, y: peerBox.y + peerBox.height });
  assert.deepEqual(shortToNextRow[1], { x: peerCenterX, y: moduleBox.y + moduleBox.height });
});

test("a same-row edge with a blocking node routes above or below the row", () => {
  const a = groupNode("a", "a");
  const b = groupNode("b", "b");
  const c = groupNode("c", "c");
  const edges = [connection(a, b), connection(b, c), connection(c, a)];
  const layout = layoutArchitectureLevel(level([a, b, c], edges));
  const first = requireProjected(layout, ["a", "b", "c"]);

  assert.equal(first.layout.a.y, first.layout.b.y);
  assert.equal(first.layout.b.y, first.layout.c.y);

  const shortEdge = requireEdge(layout, "a->b");
  const secondShortEdge = requireEdge(layout, "b->c");
  const longEdge = requireEdge(layout, "c->a");
  const rowCenter = first.layout.a.y + first.layout.a.height / 2;

  assert.equal(shortEdge.hitPlacement, "line");
  assert.equal(shortEdge.hitY, rowCenter);
  assert.ok(shortEdge.hitX > first.layout.a.x + first.layout.a.width);
  assert.ok(shortEdge.hitX < first.layout.b.x);
  assert.equal(secondShortEdge.hitPlacement, "line");

  assert.equal(longEdge.hitPlacement, "lane");
  assert.ok(longEdge.hitY < first.layout.a.y, "long edge routes outside the row");
  for (const node of first.nodes) {
    assert.equal(insideNode(node, longEdge.hitX, longEdge.hitY), false);
  }
  for (const point of pathPoints(longEdge.path)) {
    assert.equal(first.nodes.some((node) => insideNode(node, point.x, point.y)), false);
  }

  const start = pathPoints(longEdge.path)[0];
  const end = pathPoints(longEdge.path).at(-1);
  assert.deepEqual(start, { x: first.layout.c.x, y: rowCenter });
  assert.deepEqual(end, { x: first.layout.a.x + first.layout.a.width, y: rowCenter });

  const again = layoutArchitectureLevel(level([a, b, c], edges));
  assert.deepEqual(edgeSignature(again, "c->a"), edgeSignature(layout, "c->a"));
  assert.deepEqual(
    again.nodes.map((node) => ({ id: node.node.id, x: node.x, y: node.y })),
    layout.nodes.map((node) => ({ id: node.node.id, x: node.x, y: node.y })),
  );
});

test("routed edges use the gap between dependency levels", () => {
  const nodes = Array.from({ length: 8 }, (_, index) => groupNode(`group-${index}`, `group-${index}`));
  const edges = [
    ...nodes.slice(0, -1).map((node, index) => connection(node, nodes[index + 1]!)),
    connection(nodes[3]!, nodes[0]!),
    connection(nodes[7]!, nodes[4]!),
    connection(nodes[0]!, nodes[2]!),
    connection(nodes[5]!, nodes[7]!),
  ];
  const layout = layoutArchitectureLevel(level(nodes, edges));
  const projected = requireProjected(layout, nodes.map((node) => node.id));
  const firstRow = projected.layout["group-0"]!;
  const secondRow = projected.layout["group-5"]!;
  assert.ok(secondRow.y > firstRow.y);

  const topEdge = requireEdge(layout, "group-0->group-2");
  const bottomEdge = requireEdge(layout, "group-5->group-7");
  assert.equal(topEdge.hitPlacement, "lane");
  assert.equal(bottomEdge.hitPlacement, "lane");
  for (const edge of [topEdge, bottomEdge]) {
    assert.ok(edge.hitY > firstRow.y + firstRow.height);
    assert.ok(edge.hitY < secondRow.y);
    for (const point of pathPoints(edge.path)) {
      assert.equal(projected.nodes.some((node) => insideNode(node, point.x, point.y)), false);
    }
  }
});

test("bidirectional long edges clear the tallest card and meet each endpoint at its midpoint", () => {
  const a = groupNode("a", "a");
  const b: ArchitectureNode = {
    ...groupNode("b", "b"),
    moduleSummary: { title: "b", members: Array.from({ length: 12 }, () => ({ name: "member" })), reExports: false },
  };
  const c: ArchitectureNode = {
    ...groupNode("c", "c"),
    moduleSummary: { title: "c", members: Array.from({ length: 4 }, () => ({ name: "member" })), reExports: false },
  };
  const edges = [connection(a, b), connection(b, c), connection(c, a), connection(a, c)];
  const layout = layoutArchitectureLevel(level([a, b, c], edges));
  const projected = requireProjected(layout, ["a", "b", "c"]);
  const rowTop = projected.layout.a!.y;
  const aCenter = rowTop + projected.layout.a!.height / 2;
  const cCenter = rowTop + projected.layout.c!.height / 2;
  const rowBottom = rowTop + projected.layout.b!.height;
  assert.ok(aCenter < cCenter);
  assert.ok(projected.layout.c!.height < projected.layout.b!.height);

  const leftToRight = requireEdge(layout, "a->c");
  const rightToLeft = requireEdge(layout, "c->a");
  assert.ok(leftToRight.hitY < rowTop, "left-to-right long edge uses the upper lane");
  assert.ok(rightToLeft.hitY > rowBottom, "right-to-left long edge uses the lower lane");

  for (const edge of [leftToRight, rightToLeft]) {
    assert.equal(edge.hitPlacement, "lane");
    for (const point of pathPoints(edge.path)) {
      assert.equal(projected.nodes.some((node) => insideNode(node, point.x, point.y)), false);
    }
  }

  const forwardPoints = pathPoints(leftToRight.path);
  assert.deepEqual(forwardPoints[0], { x: projected.layout.a!.x + projected.layout.a!.width, y: aCenter });
  assert.deepEqual(forwardPoints.at(-1), { x: projected.layout.c!.x, y: cCenter });
  const backwardPoints = pathPoints(rightToLeft.path);
  assert.deepEqual(backwardPoints[0], { x: projected.layout.c!.x, y: cCenter });
  assert.deepEqual(backwardPoints.at(-1), { x: projected.layout.a!.x + projected.layout.a!.width, y: aCenter });

  const reordered = layoutArchitectureLevel(level([a, b, c], [rightToLeft.connection, leftToRight.connection, edges[1]!, edges[0]!]));
  assert.deepEqual(edgeSignature(reordered, "a->c"), edgeSignature(layout, "a->c"));
  assert.deepEqual(edgeSignature(reordered, "c->a"), edgeSignature(layout, "c->a"));
});

test("bidirectional long edges in a wide single row fit within the canvas padding", () => {
  const nodes = Array.from({ length: 12 }, (_, index) => groupNode(`group-${index}`, `group-${index}`));
  const edges = [
    ...nodes.slice(0, -1).map((node, index) => connection(node, nodes[index + 1]!)),
    connection(nodes[11]!, nodes[0]!),
    connection(nodes[5]!, nodes[7]!),
    connection(nodes[7]!, nodes[5]!),
  ];
  const layout = layoutArchitectureLevel(level(nodes, edges));
  const projected = requireProjected(layout, nodes.map((node) => node.id));
  const row = projected.layout["group-5"]!;
  const rowTop = row.y;
  const rowBottom = row.y + row.height;

  const leftToRight = requireEdge(layout, "group-5->group-7");
  const rightToLeft = requireEdge(layout, "group-7->group-5");
  assert.ok(leftToRight.hitY < rowTop);
  assert.ok(rightToLeft.hitY > rowBottom);

  for (const edge of [leftToRight, rightToLeft]) {
    for (const point of pathPoints(edge.path)) {
      assert.equal(projected.nodes.some((node) => insideNode(node, point.x, point.y)), false);
    }
  }
});

function requireProjected(
  layout: ReturnType<typeof layoutArchitectureLevel>,
  ids: readonly string[],
): {
  readonly nodes: ReturnType<typeof layoutArchitectureLevel>["nodes"];
  readonly layout: Record<string, ReturnType<typeof layoutArchitectureLevel>["nodes"][number]>;
} {
  const map: Record<string, ReturnType<typeof layoutArchitectureLevel>["nodes"][number]> = {};
  for (const id of ids) {
    const node = layout.nodes.find((candidate) => candidate.node.id === id);
    assert.ok(node !== undefined, `node ${id} is laid out`);
    map[id] = node;
  }
  return { nodes: layout.nodes, layout: map };
}

function requireEdge(
  layout: ReturnType<typeof layoutArchitectureLevel>,
  key: string,
): ReturnType<typeof layoutArchitectureLevel>["edges"][number] {
  const edge = layout.edges.find((candidate) => candidate.connection.key === key);
  assert.ok(edge !== undefined, `edge ${key} is laid out`);
  return edge;
}

function insideNode(
  node: ReturnType<typeof layoutArchitectureLevel>["nodes"][number],
  x: number,
  y: number,
): boolean {
  return x > node.x && x < node.x + node.width && y > node.y && y < node.y + node.height;
}

function pathPoints(path: string): { readonly x: number; readonly y: number }[] {
  const numbers = path.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  const points: { x: number; y: number }[] = [];
  for (let index = 0; index + 1 < numbers.length; index += 2) {
    points.push({ x: numbers[index]!, y: numbers[index + 1]! });
  }
  return points;
}

function edgeSignature(
  layout: ReturnType<typeof layoutArchitectureLevel>,
  key: string,
): { path: string; hitX: number; hitY: number; hitPlacement: string } {
  const edge = requireEdge(layout, key);
  return {
    path: edge.path,
    hitX: edge.hitX,
    hitY: edge.hitY,
    hitPlacement: edge.hitPlacement,
  };
}

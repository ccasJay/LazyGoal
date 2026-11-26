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

test("layout wraps large levels into stable rows", () => {
  const nodes = Array.from({ length: 7 }, (_, index) => groupNode(`group-${index}`, `group-${index}`));
  const layout = layoutArchitectureLevel(level(nodes, []));

  assert.equal(layout.nodes.length, 7);
  assert.equal(layout.nodes[4]?.y, layout.nodes[0]?.y);
  assert.ok((layout.nodes[5]?.y ?? 0) > (layout.nodes[0]?.y ?? 0));
  assert.equal(layout.nodes[5]?.x, layout.nodes[0]?.x);
  assert.ok(layout.width >= 5 * (layout.nodes[0]?.width ?? 0));
});

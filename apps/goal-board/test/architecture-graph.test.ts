import assert from "node:assert/strict";
import { test } from "node:test";

import { formatCrapScore, projectArchitectureLevel } from "../src/archviewer/architecture-graph";
import { crapStatistics, mutationRatio } from "../src/archviewer/quality-summary";
import type { BrowserArchitectureGraph } from "../../../packages/web-contracts/src/index";

test("CRAP scores display exactly one decimal place", () => {
  assert.equal(formatCrapScore(9), "9.0");
  assert.equal(formatCrapScore(12.56), "12.6");
});

const GRAPH: BrowserArchitectureGraph = {
  sourceRevision: "fixture-source-1",
  components: [
    { id: "apps/goal-board", name: "goal-board", kind: "app", sourceRoot: "apps/goal-board/src", collectable: true },
    { id: "apps/other", name: "other", kind: "app", sourceRoot: "apps/other/src", collectable: false },
    { id: "packages/web-contracts", name: "web-contracts", kind: "package", sourceRoot: "packages/web-contracts/src", collectable: true },
    { id: "packages/other", name: "other-package", kind: "package", sourceRoot: "packages/other/src", collectable: true },
  ],
  files: [
    { path: "apps/goal-board/src/api.ts", componentId: "apps/goal-board" },
    { path: "apps/goal-board/src/local.ts", componentId: "apps/goal-board" },
    { path: "apps/goal-board/src/components/Button.tsx", componentId: "apps/goal-board" },
    { path: "apps/other/src/index.ts", componentId: "apps/other" },
    { path: "packages/web-contracts/src/index.ts", componentId: "packages/web-contracts" },
    { path: "packages/other/src/index.ts", componentId: "packages/other" },
  ],
  dependencies: [
    { from: "apps/goal-board/src/api.ts", to: "apps/goal-board/src/local.ts" },
    { from: "apps/goal-board/src/api.ts", to: "packages/web-contracts/src/index.ts" },
    { from: "packages/web-contracts/src/index.ts", to: "apps/goal-board/src/components/Button.tsx" },
    { from: "apps/goal-board/src/local.ts", to: "apps/goal-board/src/components/Button.tsx" },
  ],
};

test("overview aggregates group edges and defers edges inside one visible node", () => {
  const level = projectArchitectureLevel(GRAPH, null);

  assert.equal(level.scopeId, null);
  assert.equal(level.scopeKind, "workspace");
  assert.equal(level.title, "Workspace");
  assert.equal(level.parentScopeId, null);
  assert.deepEqual(level.breadcrumb, [{ scopeId: null, label: "Workspace" }]);
  assert.deepEqual(level.nodes, [
    { id: "apps", label: "apps", detail: "2 components", kind: "group", fileCount: 4, hasChildren: true },
    { id: "packages", label: "packages", detail: "2 components", kind: "group", fileCount: 2, hasChildren: true },
  ]);
  assert.deepEqual(level.edges.map(({ key, from, to, files, violationCount }) => ({
    key,
    from,
    to,
    files,
    violationCount,
  })), [
    {
      key: "apps->packages",
      from: { id: "apps", label: "apps", kind: "group" },
      to: { id: "packages", label: "packages", kind: "group" },
      files: [{ from: "apps/goal-board/src/api.ts", to: "packages/web-contracts/src/index.ts" }],
      violationCount: 0,
    },
    {
      key: "packages->apps",
      from: { id: "packages", label: "packages", kind: "group" },
      to: { id: "apps", label: "apps", kind: "group" },
      files: [{ from: "packages/web-contracts/src/index.ts", to: "apps/goal-board/src/components/Button.tsx" }],
      violationCount: 0,
    },
  ]);
  assert.deepEqual(level.ports, []);
  assert.equal(
    level.connections.some((connection) => connection.files.some(
      (file) => file.from === "apps/goal-board/src/api.ts" && file.to === "apps/goal-board/src/local.ts",
    )),
    false,
  );
});

const WORKSPACE_SOURCE_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: "fixture-source-1",
  components: [
    { id: "src", name: "src", kind: "workspace", sourceRoot: "src", collectable: false },
    { id: "apps/goal-board", name: "goal-board", kind: "app", sourceRoot: "apps/goal-board/src", collectable: true },
    { id: "packages/web-contracts", name: "web-contracts", kind: "package", sourceRoot: "packages/web-contracts/src", collectable: true },
  ],
  files: [
    { path: "src/main.ts", componentId: "src" },
    { path: "src/value.ts", componentId: "src" },
    { path: "apps/goal-board/src/api.ts", componentId: "apps/goal-board" },
    { path: "packages/web-contracts/src/index.ts", componentId: "packages/web-contracts" },
  ],
  dependencies: [
    { from: "src/main.ts", to: "src/value.ts" },
    { from: "src/main.ts", to: "apps/goal-board/src/api.ts" },
    { from: "src/main.ts", to: "packages/web-contracts/src/index.ts" },
  ],
};

test("workspace overview keeps a root src component alongside groups", () => {
  const overview = projectArchitectureLevel(WORKSPACE_SOURCE_GRAPH, null);

  assert.deepEqual(overview.nodes, [
    { id: "apps", label: "apps", detail: "1 component", kind: "group", fileCount: 1, hasChildren: true },
    { id: "packages", label: "packages", detail: "1 component", kind: "group", fileCount: 1, hasChildren: true },
    { id: "src", label: "src", detail: "2 files", kind: "component", fileCount: 2, hasChildren: true },
  ]);
  assert.deepEqual(overview.edges.map(({ key, from, to, files }) => ({ key, from, to, files })), [
    {
      key: "src->apps",
      from: { id: "src", label: "src", kind: "component" },
      to: { id: "apps", label: "apps", kind: "group" },
      files: [{ from: "src/main.ts", to: "apps/goal-board/src/api.ts" }],
    },
    {
      key: "src->packages",
      from: { id: "src", label: "src", kind: "component" },
      to: { id: "packages", label: "packages", kind: "group" },
      files: [{ from: "src/main.ts", to: "packages/web-contracts/src/index.ts" }],
    },
  ]);
  assert.deepEqual(overview.ports, []);

  const rootSource = projectArchitectureLevel(WORKSPACE_SOURCE_GRAPH, "src");
  assert.equal(rootSource.scopeKind, "component");
  assert.equal(rootSource.parentScopeId, null);
  assert.deepEqual(rootSource.breadcrumb, [
    { scopeId: null, label: "Workspace" },
    { scopeId: "src", label: "src" },
  ]);
  assert.deepEqual(rootSource.nodes, [
    { id: "src/main.ts", label: "main.ts", detail: "src/main.ts", moduleSummary: { title: "main", members: [], reExports: false }, kind: "file", fileCount: 1, hasChildren: false },
    { id: "src/value.ts", label: "value.ts", detail: "src/value.ts", moduleSummary: { title: "value", members: [], reExports: false }, kind: "file", fileCount: 1, hasChildren: false },
  ]);
  assert.deepEqual(rootSource.edges, [
    {
      key: "src/main.ts->src/value.ts",
      from: { id: "src/main.ts", label: "main.ts", kind: "file" },
      to: { id: "src/value.ts", label: "value.ts", kind: "file" },
      files: [{ from: "src/main.ts", to: "src/value.ts" }],
      violationCount: 0,
    },
  ]);
});

test("group view turns off-group edges into inbound and outbound ports", () => {
  const level = projectArchitectureLevel(GRAPH, "apps");

  assert.equal(level.scopeKind, "group");
  assert.equal(level.parentScopeId, null);
  assert.deepEqual(level.breadcrumb, [
    { scopeId: null, label: "Workspace" },
    { scopeId: "apps", label: "apps" },
  ]);
  assert.deepEqual(level.nodes, [
    { id: "apps/goal-board", label: "goal-board", detail: "3 files", kind: "component", fileCount: 3, hasChildren: true },
    { id: "apps/other", label: "other", detail: "1 file", kind: "component", fileCount: 1, hasChildren: true },
  ]);
  assert.deepEqual(level.edges, []);
  assert.deepEqual(level.ports, [
    {
      direction: "in",
      nodeId: "apps/goal-board",
      key: "packages/web-contracts->apps/goal-board",
      target: { id: "packages/web-contracts", label: "web-contracts", kind: "component" },
      files: [{ from: "packages/web-contracts/src/index.ts", to: "apps/goal-board/src/components/Button.tsx" }],
      violationCount: 0,
    },
    {
      direction: "out",
      nodeId: "apps/goal-board",
      key: "apps/goal-board->packages/web-contracts",
      target: { id: "packages/web-contracts", label: "web-contracts", kind: "component" },
      files: [{ from: "apps/goal-board/src/api.ts", to: "packages/web-contracts/src/index.ts" }],
      violationCount: 0,
    },
  ]);
});

test("component view expands internal edges and keeps off-view edges as ports", () => {
  const level = projectArchitectureLevel(GRAPH, "apps/goal-board");

  assert.equal(level.scopeKind, "component");
  assert.equal(level.parentScopeId, "apps");
  assert.deepEqual(level.breadcrumb, [
    { scopeId: null, label: "Workspace" },
    { scopeId: "apps", label: "apps" },
    { scopeId: "apps/goal-board", label: "goal-board" },
  ]);
  assert.deepEqual(level.nodes, [
    {
      id: "apps/goal-board/src/components",
      label: "components",
      detail: "1 file",
      kind: "directory",
      fileCount: 1,
      hasChildren: true,
    },
    {
      id: "apps/goal-board/src/api.ts",
      label: "api.ts",
      detail: "apps/goal-board/src/api.ts",
      moduleSummary: { title: "api", members: [], reExports: false },
      kind: "file",
      fileCount: 1,
      hasChildren: false,
    },
    {
      id: "apps/goal-board/src/local.ts",
      label: "local.ts",
      detail: "apps/goal-board/src/local.ts",
      moduleSummary: { title: "local", members: [], reExports: false },
      kind: "file",
      fileCount: 1,
      hasChildren: false,
    },
  ]);
  assert.deepEqual(level.edges, [
    {
      key: "apps/goal-board/src/api.ts->apps/goal-board/src/local.ts",
      from: { id: "apps/goal-board/src/api.ts", label: "api.ts", kind: "file" },
      to: { id: "apps/goal-board/src/local.ts", label: "local.ts", kind: "file" },
      files: [{ from: "apps/goal-board/src/api.ts", to: "apps/goal-board/src/local.ts" }],
      violationCount: 0,
    },
    {
      key: "apps/goal-board/src/local.ts->apps/goal-board/src/components",
      from: { id: "apps/goal-board/src/local.ts", label: "local.ts", kind: "file" },
      to: { id: "apps/goal-board/src/components", label: "components", kind: "directory" },
      files: [{ from: "apps/goal-board/src/local.ts", to: "apps/goal-board/src/components/Button.tsx" }],
      violationCount: 0,
    },
  ]);
  assert.deepEqual(level.ports, [
    {
      direction: "in",
      nodeId: "apps/goal-board/src/components",
      key: "packages/web-contracts->apps/goal-board/src/components",
      target: { id: "packages/web-contracts", label: "web-contracts", kind: "component" },
      files: [{ from: "packages/web-contracts/src/index.ts", to: "apps/goal-board/src/components/Button.tsx" }],
      violationCount: 0,
    },
    {
      direction: "out",
      nodeId: "apps/goal-board/src/api.ts",
      key: "apps/goal-board/src/api.ts->packages/web-contracts",
      target: { id: "packages/web-contracts", label: "web-contracts", kind: "component" },
      files: [{ from: "apps/goal-board/src/api.ts", to: "packages/web-contracts/src/index.ts" }],
      violationCount: 0,
    },
  ]);
});

test("directory view anchors same-component outside edges on the component-level child", () => {
  const level = projectArchitectureLevel(GRAPH, "apps/goal-board/src/components");

  assert.equal(level.scopeKind, "directory");
  assert.equal(level.parentScopeId, "apps/goal-board");
  assert.deepEqual(level.breadcrumb, [
    { scopeId: null, label: "Workspace" },
    { scopeId: "apps", label: "apps" },
    { scopeId: "apps/goal-board", label: "goal-board" },
    { scopeId: "apps/goal-board/src/components", label: "components" },
  ]);
  assert.deepEqual(level.nodes, [
    {
      id: "apps/goal-board/src/components/Button.tsx",
      label: "Button.tsx",
      detail: "apps/goal-board/src/components/Button.tsx",
      moduleSummary: { title: "Button", members: [], reExports: false },
      kind: "file",
      fileCount: 1,
      hasChildren: false,
    },
  ]);
  assert.deepEqual(level.ports, [
    {
      direction: "in",
      nodeId: "apps/goal-board/src/components/Button.tsx",
      key: "apps/goal-board/src/local.ts->apps/goal-board/src/components/Button.tsx",
      target: { id: "apps/goal-board/src/local.ts", label: "local.ts", kind: "file" },
      files: [{ from: "apps/goal-board/src/local.ts", to: "apps/goal-board/src/components/Button.tsx" }],
      violationCount: 0,
    },
    {
      direction: "in",
      nodeId: "apps/goal-board/src/components/Button.tsx",
      key: "packages/web-contracts->apps/goal-board/src/components/Button.tsx",
      target: { id: "packages/web-contracts", label: "web-contracts", kind: "component" },
      files: [{ from: "packages/web-contracts/src/index.ts", to: "apps/goal-board/src/components/Button.tsx" }],
      violationCount: 0,
    },
  ]);
});

const VIOLATION_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: "fixture-source-1",
  ...GRAPH,
  dependencies: GRAPH.dependencies.map((dependency) =>
    dependency.from === "apps/goal-board/src/api.ts"
      && dependency.to === "packages/web-contracts/src/index.ts"
      ? { ...dependency, violation: "app_dependency_not_allowed" as const }
      : dependency),
};

test("violation counts follow file edges into connections and ports", () => {
  const overview = projectArchitectureLevel(VIOLATION_GRAPH, null);
  const outgoing = overview.edges.find((edge) => edge.key === "apps->packages");
  assert.equal(outgoing?.violationCount, 1);
  assert.equal(
    overview.edges.find((edge) => edge.key === "packages->apps")?.violationCount,
    0,
  );

  const apps = projectArchitectureLevel(VIOLATION_GRAPH, "apps");
  const outbound = apps.ports.find((port) => port.key === "apps/goal-board->packages/web-contracts");
  assert.equal(outbound?.violationCount, 1);
  assert.equal(
    apps.connections.find((connection) => connection.key === outbound?.key)?.violationCount,
    1,
  );

  const component = projectArchitectureLevel(VIOLATION_GRAPH, "apps/goal-board");
  const filePort = component.ports.find(
    (port) => port.key === "apps/goal-board/src/api.ts->packages/web-contracts",
  );
  assert.equal(filePort?.violationCount, 1);
  assert.equal(
    component.connections.find((connection) => connection.key === filePort?.key)?.violationCount,
    1,
  );
});

test("architecture quality pools child operations without scoring stale or unverified reports", () => {
  const graph: BrowserArchitectureGraph = {
    sourceRevision: "quality",
    components: [{ id: "src", name: "source", kind: "workspace", sourceRoot: "src", collectable: false }],
    files: [{
      path: "src/table.ts",
      componentId: "src",
      quality: [
        { name: "a", line: 1, coverage: { tool: "c8", freshness: "current", complexity: 2, crap: 2 },
          mutation: { freshness: "current", killed: 8, survived: 2, uncovered: 10, sites: 20 } },
        { name: "b", line: 2, coverage: { tool: "crapper", freshness: "unknown", complexity: 23, crap: 70 },
          mutation: { freshness: "stale", killed: 1, survived: 0, uncovered: 0, sites: 1 } },
      ],
    }, {
      path: "src/helpers/conversion.ts",
      componentId: "src",
      quality: [{ name: "c", line: 1, coverage: { tool: "c8", freshness: "current", complexity: 6, crap: 6 },
        mutation: { freshness: "current", killed: 0, survived: 0, uncovered: 0, sites: 0 } }],
    }],
    dependencies: [],
  };
  const root = projectArchitectureLevel(graph, null).nodes[0];
  assert.deepEqual(root?.qualityFiles?.map(({ path }) => path), ["src/helpers/conversion.ts", "src/table.ts"]);
  const source = projectArchitectureLevel(graph, "src").nodes;
  assert.deepEqual(source.find(({ id }) => id === "src/helpers")?.qualityFiles?.map(({ path }) => path), ["src/helpers/conversion.ts"]);
  assert.deepEqual(source.find(({ id }) => id === "src/table.ts")?.qualityFiles?.map(({ path }) => path), ["src/table.ts"]);
  const summary = root?.quality;
  assert.ok(summary);
  assert.equal(summary.operations, 3);
  assert.equal(summary.files, 2);
  assert.equal(summary.crap.functions, 2);
  assert.equal(summary.crap.unverified, 1);
  assert.equal(summary.mutation.stale, 1);
  assert.equal(summary.mutation.killed, 8);
  assert.equal(summary.mutation.uncovered, 10);
  assert.deepEqual(crapStatistics(summary.crap), { mean: 4, deviation: 2, risk: 6, maximum: 6 });
  assert.equal(mutationRatio(summary.mutation), 0.8);
});

import type {
  BrowserArchitectureGraph,
  BrowserArchitectureReferencePreview,
} from "../../../../../packages/web-contracts/src/index";
import type { FixtureScenario } from "../fixture-types";
import { FIXTURE_SOURCE_REVISION } from "../default-fixtures";
import { boardPopulatedScenario } from "./board-scenarios";

const VIOLATION_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "apps/goal-board", name: "goal-board", kind: "app", sourceRoot: "apps/goal-board/src", collectable: true },
    { id: "packages/web-contracts", name: "web-contracts", kind: "package", sourceRoot: "packages/web-contracts/src", collectable: true },
    { id: "packages/runtime", name: "runtime", kind: "package", sourceRoot: "packages/runtime/src", collectable: true },
  ],
  files: [
    { path: "apps/goal-board/src/api.ts", componentId: "apps/goal-board" },
    { path: "apps/goal-board/src/local.ts", componentId: "apps/goal-board" },
    { path: "packages/web-contracts/src/index.ts", componentId: "packages/web-contracts" },
    { path: "packages/runtime/src/index.ts", componentId: "packages/runtime" },
  ],
  dependencies: [
    { from: "apps/goal-board/src/api.ts", to: "apps/goal-board/src/local.ts" },
    { from: "apps/goal-board/src/api.ts", to: "packages/web-contracts/src/index.ts" },
    {
      from: "apps/goal-board/src/api.ts",
      to: "packages/runtime/src/index.ts",
      violation: "app_dependency_not_allowed",
    },
  ],
};

/** 含一条合法与一条违规应用依赖的架构场景。 */
export const architectureViolationsScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-violations",
  description: "Architecture with an allowed and a disallowed app dependency",
  architecture: { data: VIOLATION_GRAPH },
};

const PACKAGE_VIOLATION_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "packages/contracts", name: "contracts", kind: "package", sourceRoot: "packages/contracts/src", collectable: true },
    { id: "packages/runtime", name: "runtime", kind: "package", sourceRoot: "packages/runtime/src", collectable: true },
    { id: "packages/web-contracts", name: "web-contracts", kind: "package", sourceRoot: "packages/web-contracts/src", collectable: true },
  ],
  files: [
    { path: "packages/web-contracts/src/index.ts", componentId: "packages/web-contracts" },
    { path: "packages/web-contracts/src/helper.ts", componentId: "packages/web-contracts" },
    { path: "packages/contracts/src/index.ts", componentId: "packages/contracts" },
    { path: "packages/runtime/src/index.ts", componentId: "packages/runtime" },
  ],
  dependencies: [
    { from: "packages/web-contracts/src/index.ts", to: "packages/contracts/src/index.ts" },
    {
      from: "packages/web-contracts/src/index.ts",
      to: "packages/runtime/src/index.ts",
      violation: "package_dependency_not_allowed",
    },
    { from: "packages/web-contracts/src/index.ts", to: "packages/web-contracts/src/helper.ts" },
  ],
};

/** 含一条合法与一条违规包间依赖的架构场景。 */
export const architecturePackageViolationsScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-package-violations",
  description: "Architecture with an allowed and a disallowed package dependency",
  architecture: { data: PACKAGE_VIOLATION_GRAPH },
};

const WORKSPACE_SOURCE_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "apps/goal-board", name: "goal-board", kind: "app", sourceRoot: "apps/goal-board/src", collectable: true },
    { id: "packages/web-contracts", name: "web-contracts", kind: "package", sourceRoot: "packages/web-contracts/src", collectable: true },
    { id: "src", name: "src", kind: "workspace", sourceRoot: "src", collectable: false },
  ],
  files: [
    { path: "apps/goal-board/src/api.ts", componentId: "apps/goal-board" },
    { path: "packages/web-contracts/src/index.ts", componentId: "packages/web-contracts" },
    { path: "src/main.ts", componentId: "src" },
    { path: "src/value.ts", componentId: "src" },
  ],
  dependencies: [
    { from: "apps/goal-board/src/api.ts", to: "packages/web-contracts/src/index.ts" },
    { from: "src/main.ts", to: "apps/goal-board/src/api.ts" },
    { from: "src/main.ts", to: "src/value.ts" },
  ],
};

const WORKSPACE_SOURCE_PREVIEW: BrowserArchitectureReferencePreview = {
  startLine: 1,
  referenceLine: 2,
  lines: [
    "const first = 0;",
    'import { value } from "./value.js";',
    "export const result = first + value;",
  ],
};

/** 含根 src 组件与跨根依赖的混合工作区架构场景。 */
export const architectureWorkspaceSourceScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-workspace-sources",
  description: "Architecture with a root src component and cross-root imports",
  architecture: { data: WORKSPACE_SOURCE_GRAPH },
  architectureReference: { data: WORKSPACE_SOURCE_PREVIEW },
};

const CRAP_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "packages/runtime", name: "runtime", kind: "package", sourceRoot: "packages/runtime/src", collectable: true },
  ],
  files: [
    {
      path: "packages/runtime/src/service.ts",
      componentId: "packages/runtime",
      members: {
        declarations: [{ name: "expensivePath", kind: "function", line: 1 }],
        reExports: [],
      },
      crap: {
        functionName: "expensivePath",
        crap: 12.54,
        cyclomaticComplexity: 5,
        coverage: 0.5,
        coverageKind: "branch",
        collectedAt: "2026-01-01T12:00:00.000Z",
        scope: "packages/runtime",
        freshness: "current",
      },
    },
    { path: "packages/runtime/src/other.ts", componentId: "packages/runtime" },
  ],
  dependencies: [],
};

/** 含 stale 与 unknown 新鲜度的架构图。 */
export const STALE_CRAP_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "packages/runtime", name: "runtime", kind: "package", sourceRoot: "packages/runtime/src", collectable: true },
  ],
  files: [
    {
      path: "packages/runtime/src/service.ts",
      componentId: "packages/runtime",
      crap: {
        functionName: "expensivePath",
        crap: 12.5,
        cyclomaticComplexity: 5,
        coverage: 0.5,
        coverageKind: "branch",
        collectedAt: "2026-01-01T12:00:00.000Z",
        scope: "packages/runtime",
        freshness: "stale",
      },
    },
    {
      path: "packages/runtime/src/legacy.ts",
      componentId: "packages/runtime",
      crap: {
        functionName: "legacyPath",
        crap: 7.5,
        cyclomaticComplexity: 3,
        coverage: 0.4,
        coverageKind: "line",
        collectedAt: "2025-12-01T00:00:00.000Z",
        scope: "packages/runtime",
        freshness: "unknown",
      },
    },
    { path: "packages/runtime/src/other.ts", componentId: "packages/runtime" },
  ],
  dependencies: [],
};

/** 含 stale 与 unknown 新鲜度的架构场景。 */
export const architectureCrapStaleScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-crap-stale",
  description: "Architecture with stale and unknown CRAP freshness",
  architecture: { data: STALE_CRAP_GRAPH },
};

/** 含 CRAP 文件指标与无指标文件的架构场景。 */
export const architectureCrapScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-crap",
  description: "Architecture with one CRAP file and one file without metrics",
  architecture: { data: CRAP_GRAPH },
};

/** 采集完成后的架构图，{@link architectureCrapScenario} 的同一文件带新指标。 */
export const UPDATED_CRAP_GRAPH: BrowserArchitectureGraph = {
  ...CRAP_GRAPH,
  files: [
    {
      path: "packages/runtime/src/service.ts",
      componentId: "packages/runtime",
      crap: {
        functionName: "expensivePath",
        crap: 9.5,
        cyclomaticComplexity: 4,
        coverage: 0.75,
        coverageKind: "branch",
        collectedAt: "2026-02-02T00:00:00.000Z",
        scope: "packages/runtime",
        freshness: "current",
      },
    },
    { path: "packages/runtime/src/other.ts", componentId: "packages/runtime" },
  ],
};

const MEMBERS_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    {
      id: "packages/model-catalog",
      name: "model-catalog",
      kind: "package",
      sourceRoot: "packages/model-catalog/src",
      collectable: true,
    },
  ],
  files: [
    {
      path: "packages/model-catalog/src/index.ts",
      componentId: "packages/model-catalog",
      members: {
        declarations: [],
        reExports: [
          { name: "DefaultLlmModelCatalog", from: "./model-catalog", line: 1 },
          { name: "createLlmModelCatalog", from: "./model-catalog", line: 2 },
          { name: "LlmModelCatalog", from: "./model-catalog", line: 6, typeOnly: true },
          { name: "LlmModelCatalogOptions", from: "./catalog-options", line: 7, typeOnly: true },
        ],
      },
    },
    {
      path: "packages/model-catalog/src/model-catalog.ts",
      componentId: "packages/model-catalog",
      members: {
        declarations: [
          {
            name: "DefaultLlmModelCatalog",
            kind: "class",
            line: 341,
            exportName: "DefaultLlmModelCatalog",
            members: [
              { name: "constructor", kind: "constructor", line: 344 },
              { name: "list", kind: "method", line: 349 },
              { name: "shouldDegrade", kind: "method", line: 409 },
            ],
          },
          {
            name: "createLlmModelCatalog",
            kind: "function",
            line: 556,
            exportName: "createLlmModelCatalog",
          },
          {
            name: "legacyCatalog",
            kind: "function",
            line: 570,
            exportName: "legacyCatalogFactory",
          },
          { name: "localHelper", kind: "function", line: 580 },
        ],
        reExports: [],
      },
    },
  ],
  dependencies: [{ from: "packages/model-catalog/src/index.ts", to: "packages/model-catalog/src/model-catalog.ts" }],
};

/** 同时含转导出与本地声明（含类方法）的 TypeScript 架构场景。 */
export const architectureMembersScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-members",
  description: "Architecture with TypeScript re-exports and class members",
  architecture: { data: MEMBERS_GRAPH },
};

const LONG_CRAP_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "packages/runtime", name: "runtime", kind: "package", sourceRoot: "packages/runtime/src", collectable: true },
  ],
  files: [
    {
      path: "packages/runtime/src/long-file-name-that-should-be-truncated-in-the-canvas-node.ts",
      componentId: "packages/runtime",
      crap: {
        functionName: "longFunction",
        crap: 289.24270010005137,
        cyclomaticComplexity: 97,
        coverage: 0.7266187050359713,
        coverageKind: "branch",
        collectedAt: "2026-01-01T12:00:00.000Z",
        scope: "packages/runtime",
        freshness: "current",
      },
    },
  ],
  dependencies: [],
};

/** 含长文件名与接近实际高分 CRAP 的架构场景。 */
export const architectureCrapLongLabelScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-crap-long-label",
  description: "Architecture with a long file name and a high CRAP score",
  architecture: { data: LONG_CRAP_GRAPH },
};

/**
 * 提供横纵溢出空间的组件源码图：一层五列，另有五个依赖层级。
 *
 * @remarks
 * 用于验证浏览现场保存与恢复；11 个文件直接位于 `packages/runtime/src`，
 * 进入 `packages/runtime` 组件层级即可看到全部节点。
 */
export const ARCHITECTURE_VIEW_STATE_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "packages/runtime", name: "runtime", kind: "package", sourceRoot: "packages/runtime/src", collectable: true },
  ],
  files: [
    { path: "packages/runtime/src/a1.ts", componentId: "packages/runtime" },
    { path: "packages/runtime/src/a2.ts", componentId: "packages/runtime" },
    { path: "packages/runtime/src/a3.ts", componentId: "packages/runtime" },
    { path: "packages/runtime/src/a4.ts", componentId: "packages/runtime" },
    { path: "packages/runtime/src/a5.ts", componentId: "packages/runtime" },
    { path: "packages/runtime/src/b1.ts", componentId: "packages/runtime" },
    { path: "packages/runtime/src/b2.ts", componentId: "packages/runtime" },
    { path: "packages/runtime/src/b3.ts", componentId: "packages/runtime" },
    { path: "packages/runtime/src/c1.ts", componentId: "packages/runtime" },
    { path: "packages/runtime/src/d1.ts", componentId: "packages/runtime" },
    { path: "packages/runtime/src/e1.ts", componentId: "packages/runtime" },
    { path: "packages/runtime/src/f1.ts", componentId: "packages/runtime" },
  ],
  dependencies: [
    { from: "packages/runtime/src/a1.ts", to: "packages/runtime/src/b1.ts" },
    { from: "packages/runtime/src/a2.ts", to: "packages/runtime/src/b2.ts" },
    { from: "packages/runtime/src/a3.ts", to: "packages/runtime/src/b3.ts" },
    { from: "packages/runtime/src/a4.ts", to: "packages/runtime/src/b1.ts" },
    { from: "packages/runtime/src/b1.ts", to: "packages/runtime/src/c1.ts" },
    { from: "packages/runtime/src/c1.ts", to: "packages/runtime/src/d1.ts" },
    { from: "packages/runtime/src/d1.ts", to: "packages/runtime/src/e1.ts" },
    { from: "packages/runtime/src/e1.ts", to: "packages/runtime/src/f1.ts" },
  ],
};

/** 含宽深组件层级的架构场景，用于验证浏览现场保存与恢复。 */
export const architectureViewStateScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-view-state",
  description: "Architecture with a wide and deep component level for viewport restoration",
  architecture: { data: ARCHITECTURE_VIEW_STATE_GRAPH },
};

/** 同一图改用另一工作区根目录，用于验证工作区之间的浏览记录隔离。 */
export const architectureViewStateOtherWorkspaceScenario: FixtureScenario = {
  ...architectureViewStateScenario,
  id: "architecture-view-state-other-workspace",
  description: "Architecture view state under a different workspace root",
  workspace: {
    data: {
      workspaceRoot: "/Users/dev/project/other-workspace",
      worktreeRoot: null,
      branch: "main",
    },
  },
};

/**
 * 含可滚动目录层级的组件源码图，用于验证层级消失后的回退。
 *
 * @remarks
 * `apps/goal-board/src/archviewer` 目录内有 8 个链式文件，纵向可滚动；
 * 移除这些文件后该目录不再存在，恢复时应回到 `goal-board` 组件层级。
 */
export const ARCHITECTURE_NESTED_VIEW_STATE_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "apps/goal-board", name: "goal-board", kind: "app", sourceRoot: "apps/goal-board/src", collectable: true },
  ],
  files: [
    { path: "apps/goal-board/src/api.ts", componentId: "apps/goal-board" },
    { path: "apps/goal-board/src/local.ts", componentId: "apps/goal-board" },
    { path: "apps/goal-board/src/archviewer/f1.ts", componentId: "apps/goal-board" },
    { path: "apps/goal-board/src/archviewer/f2.ts", componentId: "apps/goal-board" },
    { path: "apps/goal-board/src/archviewer/f3.ts", componentId: "apps/goal-board" },
    { path: "apps/goal-board/src/archviewer/f4.ts", componentId: "apps/goal-board" },
    { path: "apps/goal-board/src/archviewer/f5.ts", componentId: "apps/goal-board" },
    { path: "apps/goal-board/src/archviewer/f6.ts", componentId: "apps/goal-board" },
    { path: "apps/goal-board/src/archviewer/f7.ts", componentId: "apps/goal-board" },
    { path: "apps/goal-board/src/archviewer/f8.ts", componentId: "apps/goal-board" },
  ],
  dependencies: [
    { from: "apps/goal-board/src/archviewer/f1.ts", to: "apps/goal-board/src/archviewer/f2.ts" },
    { from: "apps/goal-board/src/archviewer/f2.ts", to: "apps/goal-board/src/archviewer/f3.ts" },
    { from: "apps/goal-board/src/archviewer/f3.ts", to: "apps/goal-board/src/archviewer/f4.ts" },
    { from: "apps/goal-board/src/archviewer/f4.ts", to: "apps/goal-board/src/archviewer/f5.ts" },
    { from: "apps/goal-board/src/archviewer/f5.ts", to: "apps/goal-board/src/archviewer/f6.ts" },
    { from: "apps/goal-board/src/archviewer/f6.ts", to: "apps/goal-board/src/archviewer/f7.ts" },
    { from: "apps/goal-board/src/archviewer/f7.ts", to: "apps/goal-board/src/archviewer/f8.ts" },
  ],
};

/** 移除 `archviewer` 目录后的同一组件图。 */
export const ARCHITECTURE_NESTED_PARENT_GRAPH: BrowserArchitectureGraph = {
  ...ARCHITECTURE_NESTED_VIEW_STATE_GRAPH,
  files: ARCHITECTURE_NESTED_VIEW_STATE_GRAPH.files.filter(
    (file) => !file.path.includes("/archviewer/"),
  ),
  dependencies: [],
};

/** 含可滚动目录层级的架构场景。 */
export const architectureNestedViewStateScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-nested-view-state",
  description: "Architecture with a scrollable nested directory",
  architecture: { data: ARCHITECTURE_NESTED_VIEW_STATE_GRAPH },
};

/**
 * 首行只有一张卡片、下一行很宽的组件源码图。
 *
 * @remarks
 * `root.ts` 依赖 `t1.ts` 至 `t8.ts`；组件层级首行只有一张卡片，布局按最宽的
 * 下一行水平居中，默认视口从左侧看不到这张卡片。
 */
export const ARCHITECTURE_FIRST_ROW_HIDDEN_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "packages/deep", name: "deep", kind: "package", sourceRoot: "packages/deep/src", collectable: true },
  ],
  files: [
    { path: "packages/deep/src/root.ts", componentId: "packages/deep" },
    { path: "packages/deep/src/t1.ts", componentId: "packages/deep" },
    { path: "packages/deep/src/t2.ts", componentId: "packages/deep" },
    { path: "packages/deep/src/t3.ts", componentId: "packages/deep" },
    { path: "packages/deep/src/t4.ts", componentId: "packages/deep" },
    { path: "packages/deep/src/t5.ts", componentId: "packages/deep" },
    { path: "packages/deep/src/t6.ts", componentId: "packages/deep" },
    { path: "packages/deep/src/t7.ts", componentId: "packages/deep" },
    { path: "packages/deep/src/t8.ts", componentId: "packages/deep" },
  ],
  dependencies: [
    { from: "packages/deep/src/root.ts", to: "packages/deep/src/t1.ts" },
    { from: "packages/deep/src/root.ts", to: "packages/deep/src/t2.ts" },
    { from: "packages/deep/src/root.ts", to: "packages/deep/src/t3.ts" },
    { from: "packages/deep/src/root.ts", to: "packages/deep/src/t4.ts" },
    { from: "packages/deep/src/root.ts", to: "packages/deep/src/t5.ts" },
    { from: "packages/deep/src/root.ts", to: "packages/deep/src/t6.ts" },
    { from: "packages/deep/src/root.ts", to: "packages/deep/src/t7.ts" },
    { from: "packages/deep/src/root.ts", to: "packages/deep/src/t8.ts" },
  ],
};

/** 首行卡片默认落在视口外的架构场景。 */
export const architectureFirstRowHiddenScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-first-row-hidden",
  description: "Architecture with a single-card first row above a wide row",
  architecture: { data: ARCHITECTURE_FIRST_ROW_HIDDEN_GRAPH },
};

/**
 * 首行七张卡片、下一行八张卡片的组件源码图。
 *
 * @remarks
 * 两行都超出视口宽度；首行按最宽的下一行居中后仍有卡片落在默认视口内，
 * 用于验证进入层级时保持从左侧开始。
 */
export const ARCHITECTURE_FIRST_ROW_VISIBLE_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "packages/reach", name: "reach", kind: "package", sourceRoot: "packages/reach/src", collectable: true },
  ],
  files: [
    { path: "packages/reach/src/a1.ts", componentId: "packages/reach" },
    { path: "packages/reach/src/a2.ts", componentId: "packages/reach" },
    { path: "packages/reach/src/a3.ts", componentId: "packages/reach" },
    { path: "packages/reach/src/a4.ts", componentId: "packages/reach" },
    { path: "packages/reach/src/a5.ts", componentId: "packages/reach" },
    { path: "packages/reach/src/a6.ts", componentId: "packages/reach" },
    { path: "packages/reach/src/a7.ts", componentId: "packages/reach" },
    { path: "packages/reach/src/t1.ts", componentId: "packages/reach" },
    { path: "packages/reach/src/t2.ts", componentId: "packages/reach" },
    { path: "packages/reach/src/t3.ts", componentId: "packages/reach" },
    { path: "packages/reach/src/t4.ts", componentId: "packages/reach" },
    { path: "packages/reach/src/t5.ts", componentId: "packages/reach" },
    { path: "packages/reach/src/t6.ts", componentId: "packages/reach" },
    { path: "packages/reach/src/t7.ts", componentId: "packages/reach" },
    { path: "packages/reach/src/t8.ts", componentId: "packages/reach" },
  ],
  dependencies: [
    { from: "packages/reach/src/a1.ts", to: "packages/reach/src/t1.ts" },
    { from: "packages/reach/src/a1.ts", to: "packages/reach/src/t8.ts" },
    { from: "packages/reach/src/a2.ts", to: "packages/reach/src/t2.ts" },
    { from: "packages/reach/src/a3.ts", to: "packages/reach/src/t3.ts" },
    { from: "packages/reach/src/a4.ts", to: "packages/reach/src/t4.ts" },
    { from: "packages/reach/src/a5.ts", to: "packages/reach/src/t5.ts" },
    { from: "packages/reach/src/a6.ts", to: "packages/reach/src/t6.ts" },
    { from: "packages/reach/src/a7.ts", to: "packages/reach/src/t7.ts" },
  ],
};

/** 首行卡片默认可见的宽架构场景。 */
export const architectureFirstRowVisibleScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-first-row-visible",
  description: "Architecture with a wide first row that stays partially visible",
  architecture: { data: ARCHITECTURE_FIRST_ROW_VISIBLE_GRAPH },
};

const FIT_WIDE_FILES = Array.from(
  { length: 56 },
  (_, index) => `packages/wide/src/w${String(index + 1).padStart(2, "0")}.ts`,
);
const FIT_TALL_FILES = Array.from(
  { length: 60 },
  (_, index) => `packages/tall/src/t${String(index + 1).padStart(2, "0")}.ts`,
);

/**
 * 同一工作区内一张超宽图与一张超高图，用于验证 Fit to canvas。
 *
 * @remarks
 * `wide` 的 56 个文件互不依赖，全部排在首行；`tall` 的 60 个文件为单链，
 * 每行一张卡片。两张图在 1280×900 视口下都需要低于 10% 的倍率才能完整显示。
 */
export const ARCHITECTURE_FIT_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "packages/wide", name: "wide", kind: "package", sourceRoot: "packages/wide/src", collectable: false },
    { id: "packages/tall", name: "tall", kind: "package", sourceRoot: "packages/tall/src", collectable: false },
  ],
  files: [
    ...FIT_WIDE_FILES.map((path) => ({ path, componentId: "packages/wide" })),
    ...FIT_TALL_FILES.map((path) => ({ path, componentId: "packages/tall" })),
  ],
  dependencies: FIT_TALL_FILES.slice(0, -1).map((path, index) => ({
    from: path,
    to: FIT_TALL_FILES[index + 1] ?? path,
  })),
};

/** 含超宽与超高源码层的架构场景。 */
export const architectureFitScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-fit",
  description: "Architecture with an ultra-wide row and an ultra-tall chain",
  architecture: { data: ARCHITECTURE_FIT_GRAPH },
};

/**
 * 含三条同层依赖与 A、B 各自跨层依赖的源码图。
 *
 * @remarks
 * `a → b`、`c → a`、`b → c` 构成同层环；`a`、`b` 分别引用 `web-contracts`，
 * 用于验证聚焦时只保留被聚焦节点的一跳依赖。
 */
export const ARCHITECTURE_FOCUS_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "packages/runtime", name: "runtime", kind: "package", sourceRoot: "packages/runtime/src", collectable: true },
    { id: "packages/web-contracts", name: "web-contracts", kind: "package", sourceRoot: "packages/web-contracts/src", collectable: true },
  ],
  files: [
    { path: "packages/runtime/src/a.ts", componentId: "packages/runtime" },
    { path: "packages/runtime/src/b.ts", componentId: "packages/runtime" },
    { path: "packages/runtime/src/c.ts", componentId: "packages/runtime" },
    { path: "packages/web-contracts/src/index.ts", componentId: "packages/web-contracts" },
  ],
  dependencies: [
    { from: "packages/runtime/src/a.ts", to: "packages/runtime/src/b.ts" },
    { from: "packages/runtime/src/c.ts", to: "packages/runtime/src/a.ts" },
    { from: "packages/runtime/src/b.ts", to: "packages/runtime/src/c.ts" },
    { from: "packages/runtime/src/a.ts", to: "packages/web-contracts/src/index.ts" },
    { from: "packages/runtime/src/b.ts", to: "packages/web-contracts/src/index.ts" },
  ],
};

const FOCUS_REFERENCE_PREVIEW: BrowserArchitectureReferencePreview = {
  startLine: 1,
  referenceLine: 2,
  lines: ["// a.ts", 'import { b } from "./b.js";', "export const a = b;"],
};

/** 用于验证聚焦一跳依赖的架构场景。 */
export const architectureFocusScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-focus",
  description: "Architecture with one-hop focus dependencies and cross-level ports",
  architecture: { data: ARCHITECTURE_FOCUS_GRAPH },
  architectureReference: { data: FOCUS_REFERENCE_PREVIEW },
};

/** 刷新后的聚焦场景图：新增 `d.ts` 与 `a → d`，被聚焦节点仍存在。 */
export const ARCHITECTURE_FOCUS_REFRESHED_GRAPH: BrowserArchitectureGraph = {
  ...ARCHITECTURE_FOCUS_GRAPH,
  files: [
    ...ARCHITECTURE_FOCUS_GRAPH.files,
    { path: "packages/runtime/src/d.ts", componentId: "packages/runtime" },
  ],
  dependencies: [
    ...ARCHITECTURE_FOCUS_GRAPH.dependencies,
    { from: "packages/runtime/src/a.ts", to: "packages/runtime/src/d.ts" },
  ],
};

/** 移除被聚焦文件后的聚焦场景图。 */
export const ARCHITECTURE_FOCUS_WITHOUT_A_GRAPH: BrowserArchitectureGraph = {
  ...ARCHITECTURE_FOCUS_GRAPH,
  files: ARCHITECTURE_FOCUS_GRAPH.files.filter((file) => file.path !== "packages/runtime/src/a.ts"),
  dependencies: ARCHITECTURE_FOCUS_GRAPH.dependencies.filter(
    (dependency) => dependency.from !== "packages/runtime/src/a.ts"
      && dependency.to !== "packages/runtime/src/a.ts",
  ),
};

/**
 * 三节点环加上反向长边 `a → c`，用于验证双向绕行通道分离。
 *
 * @remarks
 * `a → c` 与 `c → a` 同排跨过 `b`；按方向分别走行上方与下方通道，
 * 点击两个通道应分别得到自己的文件对方向。
 */
export const ARCHITECTURE_BIDIRECTIONAL_GRAPH: BrowserArchitectureGraph = {
  ...ARCHITECTURE_FOCUS_GRAPH,
  dependencies: [
    ...ARCHITECTURE_FOCUS_GRAPH.dependencies,
    { from: "packages/runtime/src/a.ts", to: "packages/runtime/src/c.ts" },
  ],
};

/** 含双向长边的三节点架构场景。 */
export const architectureBidirectionalScenario: FixtureScenario = {
  ...architectureFocusScenario,
  id: "architecture-bidirectional",
  description: "Three files in one row with bidirectional long edges",
  architecture: { data: ARCHITECTURE_BIDIRECTIONAL_GRAPH },
};

/**
 * 三个同级组件同排成环，其中一条长边带违规。
 *
 * @remarks
 * `packages` 分组下的组件按名称排为 contracts、runtime、web-contracts；
 * `web-contracts → contracts` 跨过中间的 runtime，用于验证绕行与违规徽标。
 */
export const ARCHITECTURE_COMPONENT_CYCLE_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "packages/contracts", name: "contracts", kind: "package", sourceRoot: "packages/contracts/src", collectable: false },
    { id: "packages/runtime", name: "runtime", kind: "package", sourceRoot: "packages/runtime/src", collectable: false },
    { id: "packages/web-contracts", name: "web-contracts", kind: "package", sourceRoot: "packages/web-contracts/src", collectable: false },
  ],
  files: [
    { path: "packages/contracts/src/index.ts", componentId: "packages/contracts" },
    { path: "packages/runtime/src/index.ts", componentId: "packages/runtime" },
    { path: "packages/web-contracts/src/index.ts", componentId: "packages/web-contracts" },
  ],
  dependencies: [
    { from: "packages/runtime/src/index.ts", to: "packages/web-contracts/src/index.ts" },
    {
      from: "packages/web-contracts/src/index.ts",
      to: "packages/contracts/src/index.ts",
      violation: "package_dependency_not_allowed",
    },
    { from: "packages/contracts/src/index.ts", to: "packages/runtime/src/index.ts" },
  ],
};

/** 含同排长边与违规标记的组件环架构场景。 */
export const architectureComponentCycleScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-component-cycle",
  description: "Three sibling components in one row with a violating long edge",
  architecture: { data: ARCHITECTURE_COMPONENT_CYCLE_GRAPH },
};

const TAURI_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "src", name: "src", kind: "workspace", sourceRoot: "src", collectable: false },
    {
      id: "src-tauri/src",
      name: "src-tauri/src",
      kind: "workspace",
      sourceRoot: "src-tauri/src",
      collectable: false,
    },
  ],
  files: [
    { path: "src-tauri/src/commands.rs", componentId: "src-tauri/src" },
    { path: "src/main.ts", componentId: "src" },
  ],
  dependencies: [
    { from: "src/main.ts", to: "src-tauri/src/commands.rs", kind: "tauri-command" },
  ],
};

const TAURI_CALL_PREVIEW: BrowserArchitectureReferencePreview = {
  startLine: 1,
  referenceLine: 2,
  lines: [
    'import { invoke } from "@tauri-apps/api/core";',
    'export const run = () => invoke<string>("read_text");',
  ],
};

/** 含一条 Tauri 调用边的双根工作区架构场景。 */
export const architectureTauriScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-tauri",
  description: "Architecture with a Tauri command invocation",
  architecture: { data: TAURI_GRAPH },
  architectureReference: { data: TAURI_CALL_PREVIEW },
};

const RUST_MODULE_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "src", name: "src", kind: "workspace", sourceRoot: "src", collectable: false },
    {
      id: "src-tauri/src",
      name: "src-tauri/src",
      kind: "workspace",
      sourceRoot: "src-tauri/src",
      collectable: false,
    },
  ],
  files: [
    { path: "src-tauri/src/commands.rs", componentId: "src-tauri/src" },
    { path: "src-tauri/src/lib.rs", componentId: "src-tauri/src" },
    { path: "src/main.ts", componentId: "src" },
  ],
  dependencies: [
    { from: "src-tauri/src/lib.rs", to: "src-tauri/src/commands.rs", kind: "rust-module" },
    { from: "src/main.ts", to: "src-tauri/src/commands.rs", kind: "tauri-command" },
  ],
};

const RUST_MODULE_PREVIEW: BrowserArchitectureReferencePreview = {
  startLine: 1,
  referenceLine: 1,
  lines: ["pub mod commands;"],
};

/** 同时含 Tauri 调用与 Rust 模块声明的双根工作区场景。 */
export const architectureRustModuleScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-rust-module",
  description: "Architecture with a Rust module declaration",
  architecture: { data: RUST_MODULE_GRAPH },
  architectureReference: { data: RUST_MODULE_PREVIEW },
};

const RUST_USE_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "src", name: "src", kind: "workspace", sourceRoot: "src", collectable: false },
    {
      id: "src-tauri/src",
      name: "src-tauri/src",
      kind: "workspace",
      sourceRoot: "src-tauri/src",
      collectable: false,
    },
  ],
  files: [
    { path: "src-tauri/src/commands.rs", componentId: "src-tauri/src" },
    { path: "src-tauri/src/commands/io.rs", componentId: "src-tauri/src" },
  ],
  dependencies: [
    { from: "src-tauri/src/commands.rs", to: "src-tauri/src/commands/io.rs", kind: "rust-module" },
    { from: "src-tauri/src/commands.rs", to: "src-tauri/src/commands/io.rs", kind: "rust-use" },
  ],
};

const RUST_USE_PREVIEW: BrowserArchitectureReferencePreview = {
  startLine: 1,
  referenceLine: 1,
  lines: ["use self::io::read;"],
};

/** 同一文件对同时含 `mod` 与 `use` 关系的架构场景。 */
export const architectureRustUseScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-rust-use",
  description: "Architecture with mod and use relations between the same files",
  architecture: { data: RUST_USE_GRAPH },
  architectureReference: { data: RUST_USE_PREVIEW },
};

const RUST_MEMBERS_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "src", name: "src", kind: "workspace", sourceRoot: "src", collectable: false },
  ],
  files: [
    {
      path: "src/storage.rs",
      componentId: "src",
      publicFunctions: [
        { name: "open", line: 1 },
        { name: "read_text", line: 6, tauriCommand: true },
      ],
    },
    { path: "src/store.rs", componentId: "src" },
  ],
  dependencies: [
    { from: "src/storage.rs", to: "src/store.rs", kind: "rust-implements" },
  ],
};

const RUST_MEMBERS_PREVIEW: BrowserArchitectureReferencePreview = {
  startLine: 1,
  referenceLine: 3,
  lines: ["pub fn open() {}", "", "impl crate::store::Store for DiskStore {}"],
};

/** 含公开函数与 trait 实现边的 Rust 架构场景。 */
export const architectureRustMembersScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-rust-members",
  description: "Architecture with public functions and a trait implementation",
  architecture: { data: RUST_MEMBERS_GRAPH },
  architectureReference: { data: RUST_MEMBERS_PREVIEW },
};

const RUST_MEMBER_PANEL_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "src", name: "src", kind: "workspace", sourceRoot: "src", collectable: false },
  ],
  files: [
    {
      path: "src/storage.rs",
      componentId: "src",
      members: {
        declarations: [
          { name: "open", kind: "function", line: 12, exportName: "open" },
          { name: "read_text", kind: "function", line: 30, exportName: "read_text" },
        ],
        reExports: [],
      },
    },
  ],
  dependencies: [],
};

/** 用共享成员列表渲染 Rust 声明的架构场景。 */
export const architectureRustMemberPanelScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-rust-member-panel",
  description: "Architecture with Rust declarations rendered through the shared member list",
  architecture: { data: RUST_MEMBER_PANEL_GRAPH },
};

const RUST_EXTERNAL_GRAPH: BrowserArchitectureGraph = {
  sourceRevision: FIXTURE_SOURCE_REVISION,
  components: [
    { id: "src", name: "src", kind: "workspace", sourceRoot: "src", collectable: false },
  ],
  files: [
    { path: "src/config.rs", componentId: "src" },
    { path: "src/lib.rs", componentId: "src" },
  ],
  dependencies: [
    { from: "src/lib.rs", to: "src/config.rs", kind: "rust-module" },
  ],
  externalCrates: [
    {
      id: "external:src:wire",
      componentId: "src",
      alias: "wire",
      package: "serde",
      referencedBy: ["src/config.rs"],
    },
  ],
};

/** 含带别名外部依赖的 Rust 架构场景。 */
export const architectureRustExternalScenario: FixtureScenario = {
  ...boardPopulatedScenario,
  id: "architecture-rust-external",
  description: "Architecture with a renamed external dependency",
  architecture: { data: RUST_EXTERNAL_GRAPH },
};

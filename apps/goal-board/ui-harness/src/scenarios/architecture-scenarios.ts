import type {
  BrowserArchitectureGraph,
  BrowserArchitectureReferencePreview,
} from "../../../../../packages/web-contracts/src/index";
import type { FixtureScenario } from "../fixture-types";
import { boardPopulatedScenario } from "./board-scenarios";

const VIOLATION_GRAPH: BrowserArchitectureGraph = {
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
        freshness: "current",
      },
    },
    { path: "packages/runtime/src/other.ts", componentId: "packages/runtime" },
  ],
  dependencies: [],
};

/** 含 stale 与 unknown 新鲜度的架构图。 */
export const STALE_CRAP_GRAPH: BrowserArchitectureGraph = {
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

const LONG_CRAP_GRAPH: BrowserArchitectureGraph = {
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

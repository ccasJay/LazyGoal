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

const TAURI_GRAPH: BrowserArchitectureGraph = {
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

const RUST_EXTERNAL_GRAPH: BrowserArchitectureGraph = {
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

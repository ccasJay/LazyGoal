import type { BrowserArchitectureGraph } from "../../../../../packages/web-contracts/src/index";
import type { FixtureScenario } from "../fixture-types";
import { boardPopulatedScenario } from "./board-scenarios";

const VIOLATION_GRAPH: BrowserArchitectureGraph = {
  components: [
    { id: "apps/goal-board", name: "goal-board", kind: "app" },
    { id: "packages/web-contracts", name: "web-contracts", kind: "package" },
    { id: "packages/runtime", name: "runtime", kind: "package" },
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
    { id: "packages/contracts", name: "contracts", kind: "package" },
    { id: "packages/runtime", name: "runtime", kind: "package" },
    { id: "packages/web-contracts", name: "web-contracts", kind: "package" },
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

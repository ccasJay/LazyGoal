import type { FixtureScenario } from "../fixture-types";
import {
  boardEmptyScenario,
  boardErrorScenario,
  boardLoadingScenario,
  boardPopulatedScenario,
} from "./board-scenarios";
import { sessionContextMetricsScenario, sessionContextUnavailableScenario, sessionWaitingScenario } from "./session-scenarios";
import { sessionCommandScenario } from "./session-command-scenario";
import { trajectoryScenario } from "./trajectory-scenarios";
import { settingsPresetUnconfiguredScenario, settingsScenario } from "./settings-scenarios";
import { planModeBaseline, planModeScenario } from "./plan-mode-scenarios";

export * from "./board-scenarios";
export * from "./session-scenarios";
export * from "./session-command-scenario";
export * from "./trajectory-scenarios";
export * from "./settings-scenarios";
export * from "./plan-mode-scenarios";

/** 全部预设场景集合。 */
export const allScenarios: Record<string, FixtureScenario> = {
  "board-populated": boardPopulatedScenario,
  "board-empty": boardEmptyScenario,
  "board-loading": boardLoadingScenario,
  "board-error": boardErrorScenario,
  "session-waiting": sessionWaitingScenario,
  "session-context-metrics": sessionContextMetricsScenario,
  "session-context-unavailable": sessionContextUnavailableScenario,
  "session-command": sessionCommandScenario,
  "trajectory-default": trajectoryScenario,
  "settings-default": settingsScenario,
  "settings-preset-unconfigured": settingsPresetUnconfiguredScenario,
  "plan-mode-reservation": planModeScenario(planModeBaseline),
};

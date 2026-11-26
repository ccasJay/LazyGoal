import type { FixtureScenario } from "../fixture-types";
import {
  architecturePackageViolationsScenario,
  architectureViolationsScenario,
} from "./architecture-scenarios";
import {
  boardEmptyScenario,
  boardErrorScenario,
  boardLoadingScenario,
  boardPopulatedScenario,
} from "./board-scenarios";
import { sessionContextMetricsScenario, sessionContextUnavailableScenario, sessionWaitingApprovalScenario, sessionWaitingInterruptionScenario, sessionWaitingRecordingScenario, sessionWaitingRuntimeScenario, sessionWaitingScenario } from "./session-scenarios";
import { sessionCommandScenario } from "./session-command-scenario";
import { createSessionRecoveryScenario } from "./session-recovery-scenario";
import { createSessionModelScenario } from "./session-model-scenario";
import { sessionOlderActivityScenario, sessionPagedActivityScenario } from "./session-paged-activity-scenario";
import { trajectoryScenario } from "./trajectory-scenarios";
import { settingsPresetUnconfiguredScenario, settingsScenario } from "./settings-scenarios";

export * from "./architecture-scenarios";
export * from "./board-scenarios";
export * from "./session-scenarios";
export * from "./session-command-scenario";
export * from "./session-recovery-scenario";
export * from "./session-model-scenario";
export * from "./session-paged-activity-scenario";
export * from "./trajectory-scenarios";
export * from "./settings-scenarios";

/** 全部预设场景集合。 */
export const allScenarios: Record<string, FixtureScenario> = {
  "architecture-package-violations": architecturePackageViolationsScenario,
  "architecture-violations": architectureViolationsScenario,
  "board-populated": boardPopulatedScenario,
  "board-empty": boardEmptyScenario,
  "board-loading": boardLoadingScenario,
  "board-error": boardErrorScenario,
  "session-waiting": sessionWaitingScenario,
  "session-waiting-runtime": sessionWaitingRuntimeScenario,
  "session-waiting-recording": sessionWaitingRecordingScenario,
  "session-waiting-approval": sessionWaitingApprovalScenario,
  "session-waiting-interruption": sessionWaitingInterruptionScenario,
  "session-recovery-created": createSessionRecoveryScenario("created"),
  "session-recovery-running": createSessionRecoveryScenario("running"),
  "session-model": createSessionModelScenario(),
  "session-context-metrics": sessionContextMetricsScenario,
  "session-context-unavailable": sessionContextUnavailableScenario,
  "session-command": sessionCommandScenario,
  "session-paged-activity": sessionPagedActivityScenario,
  "session-older-activity": sessionOlderActivityScenario,
  "trajectory-default": trajectoryScenario,
  "settings-default": settingsScenario,
  "settings-preset-unconfigured": settingsPresetUnconfiguredScenario,
};

export {
    createBrowserSessionAccess,
    hasValidBearerToken,
    type BrowserSessionAccess,
} from "./browser-session-access";
export {
    createBrowserGoalRoutes,
    createBrowserHostSettingsRoutes,
    type BrowserGoalApiPort,
    type BrowserGoalWorkspaceMount,
    type BrowserGoalWorkspaceUnmountedError,
    type BrowserProviderActionPort,
    type BrowserSettingsPort,
} from "./browser-goal-routes";
export {
    createBrowserProjectGoalRoutes,
    createBrowserProjectRoutes,
    type BrowserProjectCloseResult,
    type BrowserProjectExtraRoute,
    type BrowserProjectGoalRoutesOptions,
    type BrowserProjectListResult,
    type BrowserProjectOpenErrorCode,
    type BrowserProjectOpenResult,
    type BrowserProjectPort,
    type BrowserProjectSummary,
    type BrowserUnreadableGoal,
} from "./browser-project-routes";
export {
    createBrowserProjectRegistryRoutes,
    type BrowserProjectRegistryListResult,
    type BrowserProjectRegistryMutationError,
    type BrowserProjectRegistryMutationResult,
    type BrowserProjectRegistryOpenResult,
    type BrowserProjectRegistryPort,
    type BrowserRegisteredProject,
    type BrowserRegisteredProjectFolder,
    type BrowserRegisteredProjectState,
} from "./browser-project-registry-routes";
export { createBrowserWorkspaceRoutes, type BrowserWorkspaceContext } from "./browser-workspace";
export {
    ArchitectureSourceTooLarge,
    architectureContextBinding,
    createBrowserArchitectureRoutes,
    createBrowserGoalArchitectureRoutes,
    readArchitectureReference,
    scanWorkspaceArchitecture,
    type ArchitectureReferencePreviewResult,
    type ArchitectureRouteOptions,
    type ArchitectureScanOptions,
    type GoalArchitectureRouteOptions,
} from "./archviewer/browser-architecture";
export {
    refreshArchitectureCrap,
    type CrapRefreshFailure,
    type CrapRefreshOptions,
    type CrapRefreshResult,
    type CrapRefreshSuccess,
    isCollectableScope,
} from "./archviewer/crap-refresh";
export {
    projectBrowserModelCatalog,
    resolveBrowserDraftModelCatalog,
    type BrowserModelCatalog,
    type BrowserModelCatalogError,
    type BrowserModelCatalogReadResult,
    type BrowserModelOption,
    type BrowserModelSource,
    type BrowserModelSourceRef,
} from "./browser-model-catalog";
export {
    BrowserGoalCommandService,
    toBrowserInteractionDetail,
    toBrowserPermissionExemptions,
    type BrowserGoalCommandDependencies,
    type BrowserGoalCoordinator,
    type BrowserModelSelectionCommand,
    type BrowserModelSelectionResult,
    type BrowserActionDetailsResult,
    type BrowserPermissionExemptionResult,
    type BrowserPermissionExemptionRevokeCommand,
    type BrowserPermissionExemptionSummary,
    type BrowserPermissionProfile,
    type BrowserPermissionProfileCommand,
    type BrowserPermissionProfileResult,
} from "./browser-goal-command-service";
export type { BrowserGoalEvent } from "../../web-contracts/src/index";
export type {
    BrowserArchitectureComponent,
    BrowserArchitectureCrapSummary,
    BrowserArchitectureDependency,
    BrowserArchitectureFile,
    BrowserArchitectureGraph,
    BrowserArchitectureReferencePreview,
} from "../../web-contracts/src/index";
export {
    createBrowserGoalSessionPort,
    createBrowserSessionFeed,
    LiveEventQueue,
    projectGenerationActivity,
    projectInputOutcome,
    projectSessionInputReceipt,
    projectSessionState,
    readBrowserControlSnapshot,
    type BrowserGoalLiveFeed,
    type BrowserGoalSessionPort,
    type BrowserGoalSessionPortDependencies,
    type BrowserSessionEventsResult,
} from "./browser-session-port";
export {
    listBrowserGoals,
    projectBrowserGoalList,
    readBrowserGoalActivity,
    readBrowserGoalSession,
    readBrowserGoalSessionState,
    type BrowserGoalListItem,
    type BrowserGoalList,
    type BrowserGoalPlan,
    type BrowserGoalSession,
    type BrowserGoalSessionState,
    type BrowserBashExecutionDetail,
    type BrowserSessionMessage,
    type BrowserSessionRun,
    type BrowserSessionStep,
    type BrowserRunStageGroup,
} from "./browser-projection";

export { createBrowserTrajectoryRoutes, type BrowserTrajectoryRun, type BrowserTrajectoryEntry, type BrowserTrajectoryPage, type BrowserTrajectoryDetail, type BrowserTrajectoryTimeline, type BrowserExecutionUnitPage } from "./browser-trajectory";

export { createBrowserModelInputRoutes, type BrowserModelInputSummary, type BrowserModelInputDetail } from "./browser-model-input";
export { createBrowserRunSpecRoutes } from "./browser-run-spec";
export { createBrowserRunChangeRoutes } from "./browser-run-changes";
export { createBrowserRunArtifactRoutes, projectRunArtifactPaths } from "./browser-run-artifacts";

export { createBrowserGoalFiles, resolveGoalFileScope, type GoalFileRoot } from "./browser-goal-files";
export {
    checkRelativePath, decodeGoalText, GoalFileError, GOAL_TEXT_MAX_BYTES, protectedFilePath,
    listBoundedDirectories, readGoalText, type BoundGoalFileRoot,
} from "./goal-file-reader";
export { createBrowserSkillRoutes } from "./browser-skills";

export { createBrowserGoalVerificationRoutes, readGoalVerification } from "./browser-goal-verification";

export { describeArchitectureTarget, scanArchitectureEvidence } from "./archviewer/architecture-collaboration";

export { approvedArchitectureGroupingText, buildArchitectureProposal, readPublishedArchitectureProposal, reviewArchitectureProposal, type ReviewedProposal } from "./archviewer/architecture-proposal";

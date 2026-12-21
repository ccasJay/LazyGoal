export {
    createWorkspaceSandbox,
    matchesWorkspaceRoot,
    normalizeToWorkspaceRelative,
    resolveWorkspaceRootPaths,
    EXECUTION_ABORTED_ERROR_CODE,
    SandboxAbortedError,
    type AdditionalWorkspaceRoots,
    type DomainFailureMessages,
    type OutsideMessageRenderer,
    type RelativePathViolation,
    type SandboxAbortControl,
    type SandboxFailure,
    type SandboxResolveResult,
    type ValidateRelativePathOptions,
    type WorkspaceSandbox,
    type WorkspaceSandboxOptions,
} from "./workspace-sandbox";

export {
    buildSeatbeltPolicy,
    buildProgramSeatbeltPolicy,
    cleanupPrivateTmpDir,
    createPrivateTmpDir,
    filterSandboxEnvironment,
    getSandboxProtectionStatus,
    isSeatbeltSupported,
    resolveGitProtectionPaths,
    SANDBOX_EXEC_PATH,
    type SandboxProtectionStatus,
    type SeatbeltPolicyOptions,
} from "./macos-seatbelt";

export {
    runProgramSandbox,
    programWorkerHash,
    ProgramSandboxAbortedError,
    type ProgramToolCall,
} from "./program-sandbox";

export {
    RESTRICTED_PROCESS_TERMINATION_GRACE_MS,
    killProcessGroup,
    sendSignalToProcessGroup,
    spawnRestrictedCommand,
    type SpawnRestrictedCommandOptions,
} from "./restricted-process";

export {
    discoverGitRepository,
    runRestrictedGit,
    runRestrictedGitWrite,
    validateSafeGitArgs,
    validateSafeGitWriteArgs,
    GitMutex,
    GIT_DEFAULT_TIMEOUT_MS,
    GIT_MAX_OUTPUT_CHARS,
    type GitRepositoryInfo,
    type RestrictedGitExecutionResult,
    type RunRestrictedGitOptions,
    type RunRestrictedGitWriteOptions,
    type GitSandboxAuthorization,
    isGitSandboxPlanValid,
} from "./git-runner";

export {
    resolveEffectiveSandboxScope,
    isEffectiveSandboxScopeWithin,
    type DerivedSandboxAccess,
    type EffectiveExtraFile,
    type EffectiveSandboxScope,
    type SandboxAccessRequest,
    type SandboxExecutionPlan,
    type SandboxFileAccessRequest,
    type SandboxMode,
    type SandboxNetworkAccessRequest,
} from "./capability";

export {
    WORKSPACE_FILE_RECOVERY_DIRECTORY,
    containsPrivateKeyText,
    decodeWorkspaceUtf8,
    protectedFilePath,
    validRelativePath,
} from "./protected-workspace-file";
export {
    WorkspaceEntryError,
    readVerifiedWorkspaceBytes,
    readVerifiedWorkspaceTextFile,
    verifyWorkspaceRoot,
    withVerifiedWorkspaceEntry,
    type VerifiedWorkspaceEntry,
    type VerifiedWorkspaceRoot,
} from "./verified-workspace-entry";

export { readVerificationWorkspace, type VerificationWorkspace } from "./verification-workspace";

export {
    WORKSPACE_DELTA_MAX_ENTRIES,
    WORKSPACE_DELTA_MAX_REASONS,
    aggregateProgramWorkspaceDelta,
    captureWorkspaceBaseline,
    collectWorkspaceDelta,
    workspaceDeltaValidationError,
    type WorkspaceBaseline,
    type WorkspaceChangeHintQuery,
    type WorkspaceChangeHintSource,
    type WorkspaceChangeKind,
    type WorkspaceDelta,
    type WorkspaceDeltaAttribution,
    type WorkspaceDeltaCollectOptions,
    type WorkspaceDeltaContent,
    type WorkspaceDeltaCoverage,
    type WorkspaceDeltaEntry,
    type WorkspaceDeltaReason,
    type WorkspaceDeltaScope,
    type WorkspaceDeltaSource,
    type WorkspaceExactChangeRef,
    type WorkspaceObservationHints,
    type WorkspaceObservationLimits,
    type WorkspaceObservationOptions,
} from "./workspace-delta";

import { supportsParallelRead, ToolDispatcher } from "./tool-dispatcher";
import { isNonAdvancingFeedback, repairStopReason } from "./model-repair-policy";
import { runAgentLoop, type LoopOperations } from "./agent-loop";
import type { GoalTextAttachment } from "./trigger";
import type { ModelContextFrameForStage, PublicTextBlock } from "./step-executor";
import {
    applyPendingSessionInputs,
    clearPendingSessionInputs,
    findSessionInputRecord,
    nextSessionInputSequence,
    pauseQueuedMessagesForTerminalRun,
    removeQueuedMessage,
    withQueuePause,
    type SessionInputDigest,
    type SessionInputRecord,
} from "./session-input";
import { createHash, randomUUID } from "node:crypto";
import { resolve as resolvePath } from "node:path";
import { ProgramSandboxAbortedError, programWorkerHash, runProgramSandbox } from "../../sandbox/src/index";

import type {
    AgentDecision,
    PendingActionBatch,
    ExecutionErrorCode,
    Goal,
    GoalState,
    JsonValue,
    RunInput,
    RunExecutionOptions,
    RunRef,
    RunState,
    RunInterruption,
    RunSteerInput,
    ToolCallAction,
    WorkingMemoryPatch,
    GoalProtocolValidator,
    AskUserQuestion,
    PendingInteractionAskUser,
    PendingThink,
    PendingModelRepair,
    PendingSpecSubmission,
    RunSpecArtifact,
    AssistantMessagePurpose,
    GoalMessageSource,
} from "./domain";
import { isRunEnded, isSkillSelection, resolveWaitingFor } from "./domain";
import {
    appendGoalMessage,
    appendGoalMessageTextDelta,
    createModelTextSource,
    createStageOutputSource,
    findGoalMessageBySource,
    goalMessageSourceKey,
} from "./goal-message";
import { validateAndReduceContextNotes, type RuntimeContextNote, type ContextNoteSource } from "./context-notes";
import type { ModelContextCheckpointResult } from "./domain";
import type { GoalStore } from "./goal-store";
import type {
    DecideStageResult,
    StepExecutionInput,
    StepExecutor,
    ThinkExchange,
    ThinkStageResult,
} from "./step-executor";
import type {
    ExecutionStreamEventDraft,
    ExecutionStreamPublisher,
    StreamJsonValue,
} from "../../execution-stream/src/index";
import {
    CONTEXT_LOOKUP_CHAIN_LIMIT_CODE,
    CONTEXT_LOOKUP_PROTOCOL_ERROR_CODE,
    ContextLookupProtocolError,
    assertContextLookupResultOwnership,
    createContextLookupId,
    getCommittedRunBoundaries,
    invokeContextLookup,
    normalizeContextLookupRequest,
    normalizeContextLookupResult,
    type ContextLookupPort,
    type ContextLookupResult,
} from "./context-retrieval";
import { canonicalJson, isJsonValue, isRecord } from "../../contracts/src/index";
import {
    decodeBoundAgentDecision,
    modelOutputBindings,
    normalizeAskUserRequest,
    omitOptionalNullPlaceholders,
    validateModelOutputSemantics,
} from "../../model-contracts/src/index";

import type {
    AnyBoundToolDefinition,
    FileChangeRef,
    ToolExecutionContext,
    ToolObservation,
    ToolStreamEvent,
    PreparedToolAction as PreparedToolResult,
    ToolRegistration,
    ToolRegistry,
} from "../../tool-core/src/index";
import { TransientToolExecutionFailure } from "../../tool-core/src/index";
import type { ToolPolicy } from "./tool";
import { hasCommittedWritableToolAttempt, isRunToolAllowed, resolveAuthorizedToolDefinitions } from "./tool";
import {
    aggregateProgramWorkspaceDelta,
    captureWorkspaceBaseline,
    collectWorkspaceDelta,
    resolveEffectiveSandboxScope,
    type DerivedSandboxAccess,
    type EffectiveSandboxScope,
    type SandboxAccessRequest,
    type SandboxExecutionPlan,
    type WorkspaceBaseline,
    type WorkspaceChangeHintSource,
    type WorkspaceDelta,
    type WorkspaceObservationHints,
} from "../../sandbox/src/index";
import {
    SpecDraftConflictError,
    SpecDraftUnavailableError,
    type RunSpecStore,
    type SpecDraftChecker,
    type SpecDraftValidation,
} from "./spec-writing";
import {
    DEFAULT_PERMISSION_PROFILE,
    evaluatePermissionBoundary,
    isDestructiveCommand,
    type PermissionProfile,
} from "../../permission/src/index";

/**
 * 沙箱执行计划解析器接口。
 *
 * @remarks
 * Runner 在受限 Action 执行前调用该函数以获取核准的执行计划。
 *
 * @example
 * ```ts
 * const resolver: SandboxPlanResolver = async ({ workspaceRoot, action, effectiveScope }) => plan;
 * ```
 */
export type SandboxPlanResolver = (query: {
    readonly workspaceRoot: string;
    readonly action: ToolCallAction;
    readonly effectiveScope?: EffectiveSandboxScope | undefined;
}) => Promise<SandboxExecutionPlan | undefined> | SandboxExecutionPlan | undefined;
import {
    ContextWindowRejectedError,
    ExecutionAbortedError,
    isExecutionAbortedError,
    isModelRequestDeadlineError,
    ModelRequestDeadlineError,
    readModelRequestDeadline,
    throwIfAborted,
    TransientModelRequestFailure,
    ModelRequestFailure,
    withModelRequestDeadline,
    type ExecutionControl,
} from "../../execution-control/src/index";
import {
    MAX_MODEL_REQUEST_ATTEMPTS,
    ModelRequestRetriesExhaustedError,
    sanitizeModelFailureDetail,
    type ModelRequestAttemptFailure,
} from "./model-request-failure";
import {
    createRuntimeFeedback,
    createMemoryPatchFeedback,
    MODEL_OUTPUT_TRUNCATED,
    ModelStageFeedbackError,
    readModelOutputTruncationKind,
    type RuntimeFeedback,
    type RuntimeFeedbackOrigin,
    type RuntimeFeedbackStage,
    type RuntimeFeedbackIssue,
} from "./runtime-feedback";
import {
    classifyGenerationReplayability,
    classifyTruncationTermination,
    planTruncationRecovery,
} from "./generation-policy";
import { transition } from "./transition";
import {
    createProgramCallEnvelope,
    resolveActionExecutionAction,
    resolveProgramCallRevision,
    type ProgramCallRevision,
} from "./action-approval";
import { findTools, type ToolDiscoveryResult } from "./tool-discovery";
import {
    createInitialRunStage,
    reviseRunStage,
    acceptCurrentRunStage,
    RunStageTransitionError,
    type RunStageState,
} from "./run-stage";
import {
    createEmptyGoalPlan,
    reduceGoalPlan,
} from "./goal-plan";
import {
    recordToolInputDiagnostic,
    type ToolInputDiagnostic,
} from "./tool-input-diagnostic";
import {
    TrajectoryAppendError,
    TrajectoryCommitMarkerError,
    allocateDiagnosticTraceRecord,
    recordsFileChanges,
    trajectoryVisibility,
    trajectoryWatermark,
    type DiagnosticTraceSink,
    type TrajectoryEvent,
    type TrajectoryEventDraft,
    type ModelContextFramePayload,
    type ModelContextStage,
    type TrajectoryStore,
} from "./trajectory";
import {
    createSupersedeScopeOperation,
    normalizeMemoryPatch,
    WorkingMemoryPatchError,
    type NormalizedWorkingMemoryPatch,
    type WorkingMemoryLimitsInput,
    validateMemoryPatchPhase,
} from "../../working-memory/src/index";
import { completionReview, summarizeProgressGaps } from "./completion-review";
import { readGoalVerification } from "./verification-report";
import {
    collectRunDeliverables,
    deriveRunFinalization,
    type RunFinalizationEvidence,
    type RunFinalizationTerminationHint,
} from "./run-finalization";
import {
    deriveFinalizationGuidance,
    deriveResumeBriefing,
    type FinalizationGuidance,
    type ResumeBriefing,
} from "./finalization-guidance";
import {
    decisionProgress,
    executionProgressFromEvents,
    type ExecutionProgress,
} from "./execution-progress";
import { assessProgress, assessProgressRisk } from "./progress-assessment";
import {
    ExecutionLifecycleEmitter,
    type ExecutionLifecycleEvent,
    type ExecutionLifecycleObserver,
    type ExecutionLifecycleReport,
    type ModelResponseLifecyclePort,
    type ToolExecutionOutcome,
} from "./execution-lifecycle";
import {
    deriveResumeSupervisionState,
    ExecutionSupervisor,
} from "./execution-supervisor";
import {
    summarizeExecutionProgress,
    type SupervisionBatchContext,
    type SupervisionContext,
    type SupervisionDecision,
    type SupervisionPolicy,
} from "./supervision-policy";
import { createDecisionSession, stageReviewFeedback } from "./model-session";
import {
    deriveExecutionBudgetSnapshot,
    ExecutionBudgetExhaustedError,
    type ExecutionBudgetPolicy,
    type ExecutionBudgetSnapshot,
    type ExecutionBudgetStopReason,
    type ExecutionBudgetUsage,
    type ModelRequestGrant,
    type ModelRequestMeter,
} from "./execution-budget";
import {
    generationBudgetStopReason,
    planGenerationBudget,
    type GenerationBudgetAllocation,
    type GenerationCapabilityFacts,
    type GenerationFailureHistory,
    type GenerationProgressFacts,
} from "./generation-budget";
import { WorkingMemorySession } from "./working-memory-session";
import { resolveEvidenceObservation, EvidenceGateError } from "./evidence-gate";
import {
    buildCommittedEvidenceIndex,
    validateContextLookupSourceReferences,
} from "./evidence-gate";
import type { CommittedEvidenceIndex } from "./evidence-gate";
import {
    TrajectoryCheckpointCommitter,
    withLatestSessionState,
    type AcceptedMemoryPatchInput,
    type TrajectoryCheckpointCommitResult,
    type TrajectoryCheckpointCommitterPort,
} from "./trajectory-checkpoint-committer";
import {
    advanceContextEpoch,
    selectLatestConversationStart,
    toEpochRange,
} from "./context-epoch";
import {
    evaluateCompactionBody,
    measureToolObservationCompactionCharacters,
    renderCompactionTranscript,
    renderToolObservationCompactionTranscript,
    selectCompactionWindow,
    selectToolTrajectoryCompactionWindow,
    type ContextCompactionPort,
    type ContextCompactionTrigger,
} from "./context-compaction";
import { withGoalMutationGate } from "./goal-mutation-gate";
import { RunRecoveryReader } from "./run-recovery-reader";
import {
    createSandboxGrantMatcher,
    type ProjectPermissionProfileStore,
    type SandboxGrantLookup,
} from "./tool-grant";

const EMPTY_TOOL_REGISTRY: ToolRegistry = {
    get: () => undefined,
};

const ALLOW_ALL_TOOL_POLICY: ToolPolicy = {
    evaluate: () => "allow",
};

class RunnerExecutionError extends Error {
    readonly code: ExecutionErrorCode;

    /**
     * 抛出该错误时已经提交、但尚未被失败收尾采纳的 Goal。
     *
     * @remarks
     * 失败收尾默认基于"进入本次阶段调用之前"的 Goal 提交检查点；若阶段调用中途已提交了
     * 额外事实（例如零调用 Assistant 消息），必须用该字段指明应当被采纳的已提交 Goal，
     * 否则那些事实会被旧快照覆盖。省略时沿用调用方的 Goal。
     */
    readonly committedGoal?: Goal | undefined;

    constructor(
        code: ExecutionErrorCode,
        message: string,
        readonly issues?: readonly RuntimeFeedbackIssue[],
        committedGoal?: Goal,
    ) {
        super(message.trim().length > 0 ? message : code);
        this.name = "RunnerExecutionError";
        this.code = code;
        this.committedGoal = committedGoal;
    }
}

class ProgramWaitingError extends Error {}

class ProgramReservationError extends Error {
    constructor(cause: unknown) {
        super("PTC_TIME_RESERVATION_FAILED", { cause });
    }
}

class ProgramResourceError extends Error {
    constructor(readonly code: "PTC_FRAME_LIMIT" | "PTC_LOG_LIMIT" | "PTC_TIME_LIMIT") {
        super(code);
    }
}

class PendingSteerAcceptedError extends Error {}
class SupervisionStopError extends Error {
    constructor(
        readonly goal: Goal,
        readonly decision: Extract<SupervisionDecision, { readonly kind: "Stop" }>,
        readonly context: SupervisionContext,
    ) {
        super("Execution stopped by supervision policy");
        this.name = "SupervisionStopError";
    }
}
class StaleStageRequestError extends Error {
    constructor(readonly goal: Goal) {
        super("Stage state changed while the model request was in flight; the call was not applied.");
    }
}

function stageRequestKey(goal: Goal): string {
    const { id, currentStage } = goal.state.run;
    return JSON.stringify({
        runId: id,
        stage: currentStage === undefined ? null : [currentStage.stageId, currentStage.revision, currentStage.status],
    });
}

function modelCallIdFromStageValue(value: unknown): string | undefined {
    if (typeof value !== "object" || value === null) return undefined;
    const record = value as {
        readonly modelContextFrame?: { readonly modelCallId?: unknown };
        readonly result?: { readonly modelContextFrame?: { readonly modelCallId?: unknown } };
    };
    const direct = record.modelContextFrame?.modelCallId;
    if (typeof direct === "string") return direct;
    const nested = record.result?.modelContextFrame?.modelCallId;
    return typeof nested === "string" ? nested : undefined;
}
class RunInterruptAcceptedError extends Error {}

/**
 * Steer 命令已保存或被明确拒绝的 Runtime 结果。
 *
 * @remarks `ok: true` 只确认消息已持久化受理，不代表已进入模型输入。
 * @example
 * ```ts
 * const result: SteerInputResult = { ok: true, goalId: "goal-1", runId: "run-1", messageId: "message-1", existing: false };
 * ```
 */
export type SteerInputResult =
    | { readonly ok: true; readonly goalId: string; readonly runId: string; readonly messageId: string; readonly existing: boolean }
    | {
        readonly ok: false;
        readonly error:
            | "RUN_NOT_FOUND"
            | "RUN_NOT_RUNNING"
            | "STEER_CONFLICT"
            | "QUEUE_REVISION_MISMATCH"
            | "QUEUED_MESSAGE_NOT_FOUND"
            | "RUN_CONTROL_UNAVAILABLE";
    };

/** Run Interrupt 命令已持久化受理或被明确拒绝的结果。 */
export type InterruptRunResult =
    | { readonly ok: true; readonly goalId: string; readonly runId: string; readonly requestId: string; readonly existing: boolean }
    | { readonly ok: false; readonly error: "RUN_NOT_FOUND" | "RUN_NOT_RUNNING" | "INTERRUPT_CONFLICT" };

class StageExecutionFailure extends Error {
    constructor(
        readonly original: unknown,
        /** 包装前已被采纳的已提交 Goal，用于失败收尾保留阶段中途提交的事实。 */
        readonly committedGoal?: Goal,
    ) {
        super(original instanceof Error ? original.message : String(original));
        this.name = "StageExecutionFailure";
    }
}

/** 一轮提炼的内部结论；`goal` 只在确实提交新 Epoch 时携带。 */
type ContextCompactionStep =
    | { readonly kind: "compacted"; readonly goal: Goal }
    | {
        readonly kind: "skipped";
        readonly reason:
            | "unsupported"
            | "not_running"
            | "pending"
            | "capacity_unavailable"
            | "below_threshold"
            | "no_window"
            | "empty"
            | "invalid"
            | "not_reduced"
            | "failed"
            | "source_unavailable";
        /** 已准入模型请求但未提交新 Epoch 时保留已记账的 Goal。 */
        readonly goal?: Goal;
    };

/**
 * 用户命令触发的上下文整理结果。
 *
 * @remarks
 * `compacted` 携带新 Epoch 的序号与窗口起点；`unavailable` 用稳定原因说明为何本次
 * 没有推进窗口，调用方据此生成面向用户的反馈。
 *
 * @example
 * ```ts
 * const outcome = await runner.compactContextNow({ goalId: "goal-1", runId: "run-1" });
 * if (outcome.kind === "unavailable") console.log(outcome.reason);
 * ```
 */
export type ContextCompactionCommandOutcome =
    | {
        readonly kind: "compacted";
        readonly epochNumber: number;
        readonly conversationStartIndex: number;
    }
    | {
        readonly kind: "unavailable";
        readonly reason:
            | "unsupported"
            | "goal_not_found"
            | "run_mismatch"
            | "not_at_safe_boundary"
            | "empty_window"
            | "not_reduced";
    };

class StageCheckpointFailure extends Error {
    constructor(readonly original: unknown) {
        super(original instanceof Error ? original.message : String(original));
        this.name = "StageCheckpointFailure";
    }
}

type NormalizedExecution = {
    readonly decision: AgentDecision;
    readonly thought?: string;
    readonly preparedToolAction?: PreparedToolAction;
    readonly rejectedTool?: RunnerExecutionError;
    readonly acceptedContextNotes?: readonly RuntimeContextNote[];
    /** 本次 Decide 实际产生的模型调用身份；缺省表示执行方没有报告。 */
    readonly modelCallId?: string;
};

function extractExistingContextNotesFromEvents(events: readonly TrajectoryEvent[]): readonly RuntimeContextNote[] {
    const notesMap = new Map<string, RuntimeContextNote>();
    for (const event of events) {
        if (event.eventType === "context_note_declared") {
            const p = event.payload;
            notesMap.set(p.noteId, {
                noteId: p.noteId,
                revision: p.revision,
                category: p.category,
                content: p.content,
                ...(p.reason !== undefined ? { reason: p.reason } : {}),
                ...(p.stageId !== undefined ? { stageId: p.stageId } : {}),
                source: p.source as ContextNoteSource,
                ...(p.supersedesNoteId !== undefined ? { supersedesNoteId: p.supersedesNoteId } : {}),
            });
        }
    }
    return [...notesMap.values()];
}

function toContextNoteEventDrafts(
    notes: readonly RuntimeContextNote[] | undefined,
    goalId: string,
    runId: string,
    executionUnitId: string,
): readonly TrajectoryEventDraft[] {
    if (!notes || notes.length === 0) return [];
    return notes.map((note) => ({
        goalId,
        runId,
        phase: "executing",
        executionUnitId,
        eventType: "context_note_declared",
        payload: {
            type: "context_note_declared",
            noteId: note.noteId,
            revision: note.revision,
            category: note.category,
            content: note.content,
            ...(note.reason !== undefined ? { reason: note.reason } : {}),
            ...(note.stageId !== undefined ? { stageId: note.stageId } : {}),
            source: note.source,
            ...(note.supersedesNoteId !== undefined ? { supersedesNoteId: note.supersedesNoteId } : {}),
        },
    }));
}

let executionUnitCounter = 0;

function createExecutionUnitId(): string {
    executionUnitCounter += 1;
    return `execution-unit-${Date.now().toString(36)}-${executionUnitCounter.toString(36)}`;
}

async function waitForRetry(delayMs: number, control?: ExecutionControl): Promise<void> {
    throwIfAborted(control);
    if (delayMs === 0) return;
    await new Promise<void>((resolve, reject) => {
        const signal = control?.signal;
        const timer = setTimeout(() => {
            signal?.removeEventListener("abort", onAbort);
            resolve();
        }, delayMs);
        const onAbort = () => {
            clearTimeout(timer);
            signal?.removeEventListener("abort", onAbort);
            reject(new ExecutionAbortedError());
        };
        signal?.addEventListener("abort", onAbort, { once: true });
        if (signal?.aborted) onAbort();
    });
    throwIfAborted(control);
}

function createThinkInputBoundary(
    input: StepExecutionInput,
    stepOrdinal: number,
): `sha256:${string}` {
    const goal = input.goal;
    const workingMemoryInput = input.workingMemory;
    let workingMemory: Omit<NonNullable<StepExecutionInput["workingMemory"]>, "derivedThroughSequence"> | undefined;
    if (workingMemoryInput !== undefined) {
        const { derivedThroughSequence: _derivedThroughSequence, ...stableMemory } = workingMemoryInput;
        workingMemory = stableMemory;
    }
    const boundary = {
        goalId: goal.id,
        stepOrdinal,
        definition: goal.definition,
        messages: goal.state.messages,
        run: {
            id: goal.state.run.id,
            stepCount: goal.state.run.stepCount,
            lastStep: goal.state.run.lastStep,
            contextEpoch: goal.state.run.contextEpoch,
            stageBinding: stageRequestKey(goal),
        },
        modelSelection: goal.state.modelSelection,
        goalPlan: goal.state.goalPlan,
        authorizedTools: input.authorizedTools,
        workingMemory,
        contextLookupResult: input.contextLookupResult,
    };
    const serialized = canonicalJson(boundary);
    return `sha256:${createHash("sha256").update(serialized, "utf8").digest("hex")}`;
}

function isStreamDeltaKind(kind: string): boolean {
    return kind.endsWith("_delta");
}

function streamCoalescingKey(
    executionUnitId: string | undefined,
    actionId: string | undefined,
    kind: string,
): string {
    return `${kind}:${executionUnitId ?? actionId ?? "run"}`;
}

function resolveExecutionControl(
    options: RunExecutionOptions,
    control?: ExecutionControl,
): ExecutionControl | undefined {
    if (control?.signal !== undefined) {
        return control;
    }

    if (options.signal !== undefined) {
        return options.authorizedActionId === undefined
            ? options
            : { signal: options.signal };
    }

    return control;
}

function hasOnlyKeys(
    value: Record<string, unknown>,
    keys: readonly string[],
): boolean {
    const allowed = new Set(keys);
    return Object.keys(value).every((key) => allowed.has(key));
}

function isNonEmptyText(value: unknown): value is string {
    return typeof value === "string" && value.trim().length > 0;
}

function invalidAgentDecision(message: string): never {
    throw new RunnerExecutionError("INVALID_AGENT_DECISION", message);
}

function createRunnerFeedbackError(
    error: unknown,
    goal: Goal,
    executionUnitId: string,
    stage: RuntimeFeedbackStage,
    origin: RuntimeFeedbackOrigin,
    constraints: readonly string[] = [],
): ModelStageFeedbackError {
    const code = error instanceof RunnerExecutionError ? error.code : "INVALID_AGENT_DECISION";
    const toolInputError = origin === "tool_input" && error instanceof RunnerExecutionError ? error : undefined;
    const message = origin === "tool_selection"
        ? "Select a Tool listed as available in this request."
        : origin === "tool_input"
            ? toolInputError?.message ?? "Correct the Tool input to match its supplied schema and constraints."
            : origin === "completion_evidence"
                ? "Use only committed evidence that satisfies every completion criterion."
                : "Return a decision that satisfies the active output contract and semantic rules.";
    return new ModelStageFeedbackError(createRuntimeFeedback({
        goalId: goal.id,
        runId: goal.state.run.id,
        executionUnitId,
        stepOrdinal: goal.state.run.stepCount + 1,
        stage,
        origin,
        code,
        attempt: 1,
        issues: toolInputError?.issues?.length
            ? toolInputError.issues.map((issue) => ({
                ...issue,
                path: ["result", "action", "input", ...issue.path],
            }))
            : [{
                code,
                path: origin === "tool_selection"
                    ? ["result", "action", "toolId"]
                    : origin === "tool_input"
                        ? ["result", "action", "input"]
                        : origin === "completion_evidence"
                            ? ["result", "evidenceSequences"]
                            : ["result"],
                message,
            }],
        constraints,
    }),
    `${stage} decision failed ${origin} validation`,
    error);
}

function validateAgentDecision(
    value: unknown,
): AgentDecision {
    let decision: AgentDecision;
    try {
        decision = decodeBoundAgentDecision(value, modelOutputBindings);
    } catch (error) {
        if (error instanceof ExecutionAbortedError || isExecutionAbortedError(error)) throw error;
        return invalidAgentDecision(
            `AgentDecision 不符合生成绑定: ${formatDecisionBindingIssues(error)}`,
        );
    }
    const semanticIssues = validateModelOutputSemantics(decision);
    if (semanticIssues.length > 0) {
        return invalidAgentDecision(
            `AgentDecision 不符合语义规则: ${semanticIssues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ")}`,
        );
    }
    if (decision.kind === "context_lookup") {
        return normalizeContextLookupRequest(decision);
    }
    return decision;
}

function formatDecisionBindingIssues(error: unknown): string {
    if (isRecord(error) && Array.isArray(error.issues)) {
        return error.issues
            .map(issue => isRecord(issue)
                ? `${Array.isArray(issue.path) ? issue.path.join(".") : ""}: ${String(issue.message ?? issue.code)}`
                : String(issue))
            .join(", ");
    }
    return error instanceof Error ? error.message : String(error);
}

function isProtocolError(error: unknown): boolean {
    return isRecord(error) && error.code === "INVALID_LLM_RESPONSE";
}

/**
 * 判断错误是否来自分层模型上下文的来源投影或输入预算。
 *
 * @remarks
 * `ModelContextSourceError` 属于 `model-context`，该包单向依赖 Runtime，因此 Runtime 按它导出的
 * 稳定 `code` 判别而不是引用错误类。它表示已提交事实无法形成合法上下文来源，
 * 重新请求同一阶段不会改变结果。
 */
function isModelContextAssemblyError(error: unknown): boolean {
    return isRecord(error) && (error.code === "MODEL_CONTEXT_SOURCE_ERROR" || error.code === "SKILL_UNAVAILABLE"
        || error.code === "MODEL_CONTEXT_HARD_OVERFLOW");
}

function toStableExecutionError(error: unknown): RunnerExecutionError | undefined {
    if (error instanceof RunnerExecutionError) {
        return error;
    }

    if (isModelContextAssemblyError(error)) {
        return new RunnerExecutionError(
            "CONTEXT_ASSEMBLY_FAILED",
            error instanceof Error ? error.message : "Model context assembly failed",
        );
    }

    if (error instanceof ModelStageFeedbackError) {
        const code = error.feedback.origin === "tool_selection"
            ? "TOOL_NOT_AUTHORIZED"
            : error.feedback.origin === "tool_input"
                ? "INVALID_TOOL_INPUT"
                : "INVALID_AGENT_DECISION";
        return new RunnerExecutionError(code, error.feedback.issues[0]?.message ?? error.feedback.code);
    }

    if (isProtocolError(error)) {
        return new RunnerExecutionError(
            "INVALID_AGENT_DECISION",
            error instanceof Error ? error.message : "AgentDecision 协议无效",
        );
    }

    if (error instanceof ModelRequestRetriesExhaustedError || error instanceof ModelRequestFailure
        || isModelRequestDeadlineError(error)) {
        return new RunnerExecutionError("MODEL_REQUEST_FAILED", error.message);
    }

    return undefined;
}

interface WorkspaceObservationWindow {
    concurrent: boolean;
}

/** 进程内按工作区根目录共享观察窗口，使重叠动作的双侧都能标记 batch 归属。 */
const activeWorkspaceObservations = new Map<string, Set<WorkspaceObservationWindow>>();

function beginWorkspaceObservationWindow(root: string): WorkspaceObservationWindow {
    const key = resolvePath(root);
    const window: WorkspaceObservationWindow = { concurrent: false };
    const existing = activeWorkspaceObservations.get(key);
    if (existing !== undefined && existing.size > 0) {
        window.concurrent = true;
        for (const other of existing) other.concurrent = true;
        existing.add(window);
    } else {
        activeWorkspaceObservations.set(key, new Set([window]));
    }
    return window;
}

function endWorkspaceObservationWindow(root: string, window: WorkspaceObservationWindow): void {
    const key = resolvePath(root);
    const existing = activeWorkspaceObservations.get(key);
    if (existing === undefined) return;
    existing.delete(window);
    if (existing.size === 0) activeWorkspaceObservations.delete(key);
}

interface PreparedToolAction {
    readonly registration: ToolRegistration;
    readonly prewriteFailureVersion: Extract<PreparedToolResult, { ok: true }>["prewriteFailureVersion"];
    readonly fileChanges: FileChangeRef[];
    /** 本次尝试的精确引用采集曾报告不可用；重置尝试时清除。 */
    readonly fileChangesIncomplete: boolean;
    /** 清除上一尝试的精确引用与不可用标记，避免挂到新的 Observation。 */
    resetFileChanges(): void;
    readonly action: ToolCallAction;
    readonly policy: "allow" | "require_approval";
    readonly plan?: SandboxExecutionPlan;
    readonly inputDiagnostic?: ToolInputDiagnostic;
    resolveSandboxAccess?(control?: ExecutionControl): Promise<DerivedSandboxAccess | undefined> | DerivedSandboxAccess | undefined;
    execute(control?: ExecutionControl, plan?: SandboxExecutionPlan): Promise<ToolObservation>;
    stream?(control?: ExecutionControl, plan?: SandboxExecutionPlan): AsyncIterable<ToolStreamEvent>;
}

/** 只认同一 Run 最近一次真实调度；缺少最终输入、工具返回或已提交收据时不推断结果。 */
function previousPrewriteFailure(events: Iterable<TrajectoryEvent>, action: ToolCallAction) {
    let started: Extract<TrajectoryEvent, { eventType: "tool_started" }> | undefined;
    let finished: Extract<TrajectoryEvent, { eventType: "tool_finished" }> | undefined;
    let receipt: Extract<TrajectoryEvent, { eventType: "observation_recorded" }> | undefined;
    for (const event of events) {
        if (event.eventType === "tool_started" && event.payload.toolId === action.toolId) {
            started = event;
            finished = undefined;
            receipt = undefined;
        } else if (started !== undefined && event.actionId === started.actionId) {
            if (event.eventType === "tool_finished") finished = event;
            if (event.eventType === "observation_recorded") receipt = event;
        }
    }
    if (started === undefined || finished?.prewriteFailureKey === undefined || receipt === undefined
        || started.actionId === undefined || started.actionId === action.actionId || started.executionUnitId === undefined
        || [started, finished, receipt].some(event => event.payload.actionId !== event.actionId
            || event.executionUnitId !== started.executionUnitId || event.programId !== started.programId
            || event.callIndex !== started.callIndex)
        || started.sequence >= finished.sequence || finished.sequence >= receipt.sequence
        || finished.payload.toolId !== action.toolId || finished.fileChanges !== undefined
        || finished.payload.observation.kind !== "failure" || finished.payload.observation.retryable
        || canonicalJson(started.payload.input) !== canonicalJson(action.input)
        || canonicalJson(finished.payload.observation) !== canonicalJson(receipt.payload.observation)) return undefined;
    return { key: finished.prewriteFailureKey, failure: finished.payload.observation };
}

/** 绑定实际授权范围而非每次不同的 Action ID。目标核验失败不能改变工具的真实结果。 */
async function prewriteFailureKey(
    prepared: PreparedToolAction,
    observation: ToolObservation,
    binding: { readonly workspaceRoot: string | undefined; readonly scope: EffectiveSandboxScope | undefined },
    control?: ExecutionControl,
): Promise<string | undefined> {
    if (prepared.prewriteFailureVersion === undefined || prepared.action.toolId !== "apply_patch"
        || prepared.fileChanges.length > 0 || observation.kind !== "failure"
        || observation.code !== "PATCH_PARSE_FAILED" || observation.retryable || observation.details !== undefined) return undefined;
    const version = await prepared.prewriteFailureVersion(observation, control);
    throwIfAborted(control);
    if (version === undefined) return undefined;
    return createHash("sha256").update(canonicalJson({ version, ...binding })).digest("hex");
}

/**
 * 一次待执行 Action 的权限判定结果。
 *
 * @remarks
 * 三种结果都携带派生出的 `effectiveSandboxScope`：`allow` 直接暂存并执行，
 * `approval` 暂存为等待人工裁决，`deny` 只向模型回灌失败 Observation，不执行 Tool。
 */
type ActionAuthorization =
    | { readonly kind: "allow"; readonly effectiveSandboxScope: EffectiveSandboxScope }
    | {
        readonly kind: "approval";
        readonly approvalKind: "tool" | "sandbox";
        readonly effectiveSandboxScope: EffectiveSandboxScope;
        readonly reason: string;
    }
    | {
        readonly kind: "deny";
        readonly effectiveSandboxScope: EffectiveSandboxScope;
        readonly reason: string;
    };



function resolveCommittedProgramCallRevision(
    events: readonly TrajectoryEvent[],
    program: Pick<NonNullable<RunState["pendingProgram"]>, "programId" | "executionUnitId">,
    callIndex: number,
    actionId: string,
): ProgramCallRevision | undefined {
    let latestDecision: Extract<TrajectoryEvent, { readonly eventType: "action_revised" }> | undefined;
    const executionUnitId = `${program.executionUnitId}:call:${callIndex}`;
    for (const event of events) {
        if (
            event.actionId !== actionId
            || (event.programId !== program.programId || event.callIndex !== callIndex)
                && event.executionUnitId !== executionUnitId
        ) {
            continue;
        }
        if (event.eventType === "action_revised") {
            latestDecision = event;
        } else if (
            event.eventType === "action_approved"
            || event.eventType === "action_rejected"
        ) {
            latestDecision = undefined;
        }
    }
    if (latestDecision === undefined) return undefined;
    return {
        reviewRef: latestDecision.payload.reviewRef,
        originalInput: latestDecision.payload.originalInput,
        finalInput: latestDecision.payload.finalInput,
        source: latestDecision.payload.revisionSource ?? "user",
    };
}

const ARCHITECTURE_PROPOSAL_DECISIONS = new Set<AgentDecision["kind"]>([
    "tool_call", "tool_discovery", "context_lookup", "ask_user", "complete", "fail", "context_checkpoint",
]);

function prepareToolAction(
    goal: Goal,
    action: Extract<AgentDecision, { readonly kind: "tool_call" }>['action'],
    registry: ToolRegistry,
    policy: ToolPolicy,
    evaluatePolicy = true,
    control?: ExecutionControl,
    plan?: SandboxExecutionPlan,
    traceSink?: DiagnosticTraceSink,
    inputSource: "canonical" | "program" = "canonical",
): PreparedToolAction {
    throwIfAborted(control);

    if (!goal.definition.profile.toolIds.includes(action.toolId)) {
        throw new RunnerExecutionError(
            "TOOL_NOT_AUTHORIZED",
            `Tool "${action.toolId}" is not authorized by the frozen Profile`,
        );
    }

    const goalAuthorization = goal.definition.triggerContext?.authorization;
    if (goalAuthorization !== undefined && !goalAuthorization.toolIds.includes(action.toolId)) {
        throw new RunnerExecutionError(
            "TOOL_NOT_AUTHORIZED",
            `Tool "${action.toolId}" is outside the frozen Goal authorization`,
        );
    }

    if (!goal.state.run.exposedToolIds.includes(action.toolId)) {
        throw new RunnerExecutionError(
            "TOOL_NOT_AUTHORIZED",
            `Tool "${action.toolId}" has not been exposed to this Run`,
        );
    }

    let registration: ToolRegistration | undefined;

    try {
        registration = registry.get(action.toolId);
        throwIfAborted(control);
    } catch (error) {
        if (isExecutionAbortedError(error)) {
            throw error;
        }

        throwIfAborted(control);

        throw new RunnerExecutionError(
            "TOOL_EXECUTION_ERROR",
            error instanceof Error ? error.message : String(error),
        );
    }

    if (registration === undefined) {
        throw new RunnerExecutionError(
            "TOOL_NOT_FOUND",
            `Authorized Tool "${action.toolId}" is not registered`,
        );
    }

    if (!isRunToolAllowed(goal.state.run.purpose, registration.definition)) {
        throw new RunnerExecutionError("TOOL_NOT_AUTHORIZED", `Tool "${action.toolId}" cannot run for this purpose`);
    }

    let prepared: PreparedToolResult;

    try {
        const input = inputSource === "program"
            ? omitOptionalNullPlaceholders(action.input, registration.definition.inputBinding?.schema)
            : action.input;
        prepared = registration.prepare(input, control);
        throwIfAborted(control);
    } catch (error) {
        if (isExecutionAbortedError(error)) {
            throw error;
        }

        throwIfAborted(control);

        throw new RunnerExecutionError(
            "TOOL_EXECUTION_ERROR",
            error instanceof Error ? error.message : String(error),
        );
    }

    if (!isRecord(prepared) || (prepared.ok !== true && prepared.ok !== false)) {
        throw new RunnerExecutionError(
            "TOOL_EXECUTION_ERROR",
            "Tool prepare returned an invalid result",
        );
    }

    if (prepared.ok === false) {
        if (
            !isRecord(prepared.error)
            || prepared.error.code !== "INVALID_TOOL_INPUT"
            || !isNonEmptyText(prepared.error.message)
        ) {
            throw new RunnerExecutionError(
                "TOOL_EXECUTION_ERROR",
                "Tool prepare returned an invalid error",
            );
        }

        throw new RunnerExecutionError(
            "INVALID_TOOL_INPUT",
            prepared.error.message,
            prepared.error.issues,
        );
    }

    if (
        !isJsonValue(prepared.input)
        || typeof prepared.execute !== "function"
        || (prepared.stream !== undefined && typeof prepared.stream !== "function")
    ) {
        throw new RunnerExecutionError(
            "TOOL_EXECUTION_ERROR",
            "Tool prepare returned an invalid success result",
        );
    }

    const canonicalAction: ToolCallAction = {
        ...action,
        input: prepared.input,
    };

    const fileChanges: FileChangeRef[] = [];
    let fileChangesIncomplete = false;
    const executionContext: ToolExecutionContext = {
        goalId: goal.id,
        runId: goal.state.run.id,
        ...(recordsFileChanges(action.toolId) && !registration.definition.isReadOnly
            ? {
                recordFileChange: (ref: FileChangeRef) => { fileChanges.push(ref); },
                recordFileChangeUnavailable: () => { fileChangesIncomplete = true; },
            }
            : {}),
    };
    const resetFileChanges = (): void => {
        fileChanges.length = 0;
        fileChangesIncomplete = false;
    };

    if (evaluatePolicy && prepared.inputDiagnostic !== undefined) {
        recordToolInputDiagnostic(traceSink, goal, prepared.inputDiagnostic);
    }

    if (!evaluatePolicy) {
        return {
            registration,
            fileChanges,
            get fileChangesIncomplete() { return fileChangesIncomplete; },
            resetFileChanges,
            action: canonicalAction,
            prewriteFailureVersion: prepared.prewriteFailureVersion,
            policy: "allow",
            ...(prepared.inputDiagnostic === undefined
                ? {}
                : { inputDiagnostic: prepared.inputDiagnostic }),
            ...(plan !== undefined ? { plan } : {}),
            ...(prepared.resolveSandboxAccess === undefined
                ? {}
                : {
                    resolveSandboxAccess: (resolveControl?: ExecutionControl) =>
                        prepared.resolveSandboxAccess!(resolveControl),
                }),
            execute: (executeControl, execPlan) =>
                prepared.execute(canonicalAction.actionId, executionContext, executeControl, execPlan ?? plan),
            ...(prepared.stream === undefined
                ? {}
                : {
                    stream: (executeControl?: ExecutionControl, streamPlan?: SandboxExecutionPlan) =>
                        prepared.stream!(canonicalAction.actionId, executionContext, executeControl, streamPlan ?? plan),
                }),
        };
    }

    let policyResult: "allow" | "require_approval";

    try {
        policyResult = policy.evaluate({
            goal,
            action: canonicalAction,
            tool: registration.definition,
        });
        throwIfAborted(control);
    } catch (error) {
        if (isExecutionAbortedError(error)) {
            throw error;
        }

        throwIfAborted(control);

        throw new RunnerExecutionError(
            "TOOL_EXECUTION_ERROR",
            error instanceof Error ? error.message : String(error),
        );
    }

    if (policyResult !== "allow" && policyResult !== "require_approval") {
        throw new RunnerExecutionError(
            "TOOL_EXECUTION_ERROR",
            `Unsupported Tool policy result "${String(policyResult)}"`,
        );
    }

    return {
        registration,
        fileChanges,
        get fileChangesIncomplete() { return fileChangesIncomplete; },
        resetFileChanges,
        action: canonicalAction,
        prewriteFailureVersion: prepared.prewriteFailureVersion,
        policy: policyResult,
        ...(prepared.inputDiagnostic === undefined
            ? {}
            : { inputDiagnostic: prepared.inputDiagnostic }),
        ...(plan !== undefined ? { plan } : {}),
        ...(prepared.resolveSandboxAccess === undefined
            ? {}
            : {
                resolveSandboxAccess: (resolveControl?: ExecutionControl) =>
                    prepared.resolveSandboxAccess!(resolveControl),
            }),
        execute: (executeControl, execPlan) =>
            prepared.execute(canonicalAction.actionId, executionContext, executeControl, execPlan ?? plan),
        ...(prepared.stream === undefined
            ? {}
            : {
                stream: (executeControl?: ExecutionControl, streamPlan?: SandboxExecutionPlan) =>
                    prepared.stream!(canonicalAction.actionId, executionContext, executeControl, streamPlan ?? plan),
            }),
    };
}

/** 单条入参违规原因保留在失败消息中的最大字符数。 */
const TOOL_INPUT_ISSUE_MESSAGE_CHARS = 160;

/** 一条失败消息最多列出的入参违规条目数。 */
const TOOL_INPUT_ISSUE_LIMIT = 6;

/** 一条失败消息的最大字符数；超出时截断并保留省略标记。 */
const TOOL_INPUT_MESSAGE_CHARS = 1_200;

/** 把违规定位渲染成 `$.a[0].b` 形式。 */
function formatToolInputIssuePath(path: readonly (string | number)[]): string {
    return path.reduce<string>((current, segment) =>
        typeof segment === "number" ? `${current}[${segment}]` : `${current}.${segment}`, "$");
}

/** 渲染单条违规的定位与原因。 */
function describeToolInputIssue(issue: RuntimeFeedbackIssue): string {
    return `${formatToolInputIssuePath(issue.path)}: ${issue.message.slice(0, TOOL_INPUT_ISSUE_MESSAGE_CHARS)}`;
}

/**
 * 构造程序内子工具入参失败的 Observation 消息。
 *
 * @remarks
 * 单条违规保持既有句式；多条违规在一次失败内列出全部定位与原因，超出条目或字符上限时
 * 标注未列出的条数。调用方传入的 `issues` 已由校验边界按全部违规收集。
 *
 * @param toolId - 被拒绝的子工具标识。
 * @param issues - 本次校验的违规明细；缺省表示只有稳定错误码、没有可定位原因。
 * @returns 供模型修正入参的单行消息。
 * @example
 * ```ts
 * toolInputIssueMessage("read_file", [{ code: "type", path: ["startLine"], message: "Expected a number" }]);
 * // 'Invalid input for read_file at $.startLine: Expected a number'
 * ```
 */
function toolInputIssueMessage(toolId: string, issues?: readonly RuntimeFeedbackIssue[]): string {
    const first = issues?.[0];
    if (issues === undefined || first === undefined) return `Invalid input for ${toolId}.`;
    if (issues.length === 1) return `Invalid input for ${toolId} at ${describeToolInputIssue(first)}`;
    const listed = issues.slice(0, TOOL_INPUT_ISSUE_LIMIT).map(describeToolInputIssue);
    const omitted = issues.length - listed.length;
    const message = `Invalid input for ${toolId} at ${issues.length} fields: ${listed.join("; ")}`
        + (omitted === 0 ? "" : `; ${omitted} more`);
    return message.length <= TOOL_INPUT_MESSAGE_CHARS
        ? message
        : `${message.slice(0, TOOL_INPUT_MESSAGE_CHARS - 3)}...`;
}

function validateToolObservation(value: unknown): ToolObservation {
    if (!isRecord(value) || !isNonEmptyText(value.kind)) {
        throw new RunnerExecutionError(
            "TOOL_EXECUTION_ERROR",
            "Tool returned an invalid Observation",
        );
    }

    if (value.kind === "success") {
        if (
            !hasOnlyKeys(value, ["kind", "output", "summary"])
            || !isJsonValue(value.output)
            || !isNonEmptyText(value.summary)
        ) {
            throw new RunnerExecutionError(
                "TOOL_EXECUTION_ERROR",
                "Tool success Observation does not match the protocol",
            );
        }

        return value as unknown as ToolObservation;
    }

    if (value.kind === "failure") {
        if (
            !hasOnlyKeys(value, ["kind", "code", "message", "retryable", "details"])
            || !isNonEmptyText(value.code)
            || !isNonEmptyText(value.message)
            || typeof value.retryable !== "boolean"
            || (value.details !== undefined && !isJsonValue(value.details))
        ) {
            throw new RunnerExecutionError(
                "TOOL_EXECUTION_ERROR",
                "Tool failure Observation does not match the protocol",
            );
        }

        return value as unknown as ToolObservation;
    }

    throw new RunnerExecutionError(
        "TOOL_EXECUTION_ERROR",
        `Unsupported Tool Observation kind: ${value.kind}`,
    );
}

function validateActionLifecycle(
    goal: Goal,
    action: Extract<AgentDecision, { readonly kind: "tool_call" }>['action'],
): void {
    if (goal.state.run.pendingAction !== undefined) {
        throw new RunnerExecutionError(
            "INVALID_AGENT_DECISION",
            "Cannot request a new Action while another Action is pending",
        );
    }

    const lastStep = goal.state.run.lastStep;

    if (
        lastStep?.kind === "action"
        && lastStep.action.actionId === action.actionId
    ) {
        throw new RunnerExecutionError(
            "INVALID_AGENT_DECISION",
            `Action ID "${action.actionId}" repeats the latest completed Action`,
        );
    }
}

/** Runner 的公开结果；其中 state 是 Run 状态，不是模型原始输出。 */
export type RunnerResult =
    | { readonly ok: true; readonly state: RunState }
    | {
        readonly ok: false;
        readonly error: {
            readonly code:
                | "RUN_NOT_FOUND"
                | "ACTION_NOT_AUTHORIZED"
                | "INVALID_CONTEXT_LOOKUP"
                | "CONTEXT_LOOKUP_CHAIN_LIMIT";
            readonly message: string;
        };
    };

/**
 * 创建 {@link Runner} 所需的持久化与单步执行依赖。
 *
 * @remarks
 * Step 上限来自每个 Goal 冻结的 executionPolicy，不属于 Runner 实例配置。
 *
 * @example
 * ```ts
 * const runner = new Runner({ store, executor });
 * ```
 */
/**
 * 结算执行所有者已退出的 blocked Run 的结果。
 *
 * @remarks
 * `alreadySettled` 表示该 Run 已是 `cancelled`，调用方只需完成后续清理，不应重复提交。
 * 拒绝只说明当前 Goal/Run 状态不再满足结算条件，不改变任何已保存内容。
 *
 * @example
 * ```ts
 * const result: SettleExitedBlockedRunResult = { ok: true, goalId: "goal-1", runId: "run-1", alreadySettled: false };
 * ```
 */
export type SettleExitedBlockedRunResult =
    | { readonly ok: true; readonly goalId: string; readonly runId: string; readonly alreadySettled: boolean }
    | { readonly ok: false; readonly error: "RUN_NOT_FOUND" | "RUN_NOT_WAITING" | "RUN_NOT_BLOCKED" };

/**
 * 创建 Runner 所需的快照存储、执行器与可选执行端口。
 *
 * @remarks
 * 生命周期观察者与监督策略都只影响旁路观察或既有执行路径的受限决定，
 * 不会为普通执行制造额外模型请求或业务工具调用。
 *
 * @example
 * ```ts
 * const dependencies: RunnerDependencies = { store, executor };
 * ```
 */
export interface RunnerDependencies {
    /** 无人值守时投影执行进展并省略问卷。始终检查显式证据引用。 */
    readonly unattended?: boolean;
    /** 普通 Run 在每次组装时直接暴露其中已授权的工具，省略时仅使用已发现目录。 */
    readonly coreToolIds?: readonly string[];
    /** 完整 Goal 的最新快照存储。 */
    readonly store: GoalStore;
    /** 返回 AgentDecision 的单步执行器。 */
    readonly executor: StepExecutor;
    /**
     * 按 Tool ID 查找实现；省略时视为空 Registry，所有 Tool Action 都会
     * 以 `TOOL_NOT_FOUND` 拒绝。
     */
    readonly toolRegistry?: ToolRegistry;
    /**
     * Tool 执行前的策略边界；省略时使用允许策略。
     *
     * @remarks
     * Policy 只决定 Tool 自身是否可用于该 Action，不再产生审批等待；越界裁决由
     * 工作区权限档位的边界判定负责。
     */
    readonly toolPolicy?: ToolPolicy;
    /** 读取会话或 Workspace 级持续 Sandbox 授权；缺省时所有越界沙箱能力仍需审批。 */
    readonly sandboxGrantLookup?: SandboxGrantLookup;
    /** 用于隔离 Workspace 授权的稳定身份；必须与授权账本位置一致。 */
    readonly workspaceId?: string;
    /** 文件 Tool 授权身份解析时使用的 Workspace 根目录。 */
    readonly workspaceRoot?: string;
    /**
     * 可选的宿主范围提示来源，用于把 Shell 等动作的工作区观测收窄到受控路径。
     *
     * @remarks
     * 提示只缩小元数据核对范围，不授予文件访问、审批或执行权限；实现抛错、
     * 请求取消或给出非法路径时回退完整工作区扫描并记录原因，不影响工具结果。
     */
    readonly workspaceChangeHints?: WorkspaceChangeHintSource;
    /**
     * 可选后台活动探测：存在运行中的受管长进程时返回 true。
     *
     * @remarks
     * 后台可能继续写入工作区，使本次动作无法独占变化归属；探测失败按无后台处理，
     * 不改变工具执行或结算。宿主通常用进程管理器当前运行数装配。
     */
    readonly backgroundWorkspaceActivity?: (goalId: string) => boolean | Promise<boolean>;
    /** 可选 Domain Event 追加与 Snapshot 边界读取端口；省略时只保存 Snapshot。 */
    readonly trajectoryStore?: TrajectoryStore;
    /** 可选诊断记录边界；诊断故障不得改变 Snapshot 或 Domain Event 语义。 */
    readonly traceSink?: DiagnosticTraceSink;
    /**
     * 可选的阈值压缩调度。
     *
     * @remarks
     * 省略时不调度压缩。`readOccupancy` 返回当次已结算的工作窗口占用与容量；
     * `compact` 只执行一次提炼调用。Runtime 负责候选选择、有效性判断与提交边界。
     */
    readonly contextCompaction?: {
        readonly readOccupancy: (goal: Goal) => Promise<{
            readonly occupiedTokens: number;
            readonly capacityTokens: number;
            readonly thresholdPercent: number;
        } | null>;
        readonly compact: ContextCompactionPort["compact"];
    };
    /** structured@1 Patch 接受时使用的 Working Memory 限制。 */
    readonly workingMemoryLimits?: WorkingMemoryLimitsInput;
    /**
     * 可选 Prompt/Memory 协议校验器；Composition Root 可用它在运行前执行
     * 额外的协议边界校验。
     */
    readonly protocolValidator?: GoalProtocolValidator;
    /** 可选共享提交器；省略时由 Runner 按当前依赖创建。 */
    readonly checkpointCommitter?: TrajectoryCheckpointCommitterPort;
    /** 只读 committed Trajectory 检索端口；缺失时 lookup 产生 unavailable 结果。 */
    readonly contextLookupPort?: ContextLookupPort;
    /** 可选的 Goal/Run 实时事件发布端口；发布故障不得改变执行语义。 */
    readonly executionStream?: ExecutionStreamPublisher;
    /** 可选的统一执行生命周期观察者；只接收身份、计时与结果事实，故障不影响执行。 */
    readonly lifecycleObserver?: ExecutionLifecycleObserver;
    /** 可选的内部监督策略；省略时使用保守 Continue 策略，不改变默认执行行为。 */
    readonly supervisionPolicy?: SupervisionPolicy;
    /**
     * 可选的沙箱执行计划解析器。
     *
     * @remarks
     * Runner 在受限 Action 获准执行前调用此解析器以生成或验证沙箱执行计划。
     */
    readonly sandboxPlanResolver?: SandboxPlanResolver;
    /**
     * 当前工作区的权限档位存储；省略或缺少 `workspaceId` 时使用默认档位。
     *
     * @remarks
     * 每个待判定 Action 都在决策期重新读取档位；读取失败向上抛出，不回退默认档位。
     */
    /** 可选的固定上游草案校验器；省略时 Spec Run 无法提交草案。 */
    readonly specDraftChecker?: SpecDraftChecker;
    /** 可选的 Run 草案发布与读取边界；省略时 Spec Run 无法提交草案。 */
    readonly runSpecStore?: RunSpecStore;
    readonly permissionProfileStore?: ProjectPermissionProfileStore;
    /** 宿主确认实施附件的提交证明、授权目录和当前源码版本。缺失时拒绝开启实施。 */
    readonly verifyArchitectureApproval?: (goalId: string, attachment: GoalTextAttachment, signal?: AbortSignal) => Promise<boolean>;
}

/**
 * 持有单次活动执行的最新已提交 Goal，并推进 Run 直到 waiting 或终态。
 *
 * @remarks
 * RunExecutor 是状态推进与持久化顺序的拥有者。启动、恢复和每个 Step 完成后，
 * 都会先保存最新完整 Goal，再继续下一步。阶段化 Executor 可在一个 Step 内返回
 * 多个 Decide/Think 结果；每次 Think 的请求与输出先提交 Trajectory 和 Snapshot，
 * Snapshot 的 `pendingThink` 指向当前 Step 最近一个已提交输出。恢复会校验 Goal、Run、
 * Step、执行单元、输入摘要及事件父链，复用该链并只重试 Decide；最终有效 AgentDecision
 * 才进入状态转换。正数 `maxSteps` 使用快照中的累计 `stepCount`；`0` 表示不按 Step 数终止。
 *
 * `execute()` 兼容实现返回的 AgentDecision 会先做运行时严格校验；阶段化实现由
 * `decide()` 返回业务决策、Think 请求或普通正文。普通 Run 的无工具正文结束成为最终答复；
 * 可选阶段的完成由 Runtime 直接记录，不额外调用模型审查。Think 不增加
 * Step、不执行 Tool。`tool_call` 按冻结 Profile、Registry、输入协议和 Policy 顺序校验，自动允许
 * 的 Action 会先保存 pendingAction，再调用 Tool，最后保存 Observation；需要
 * 批准的 Action 会保存为 `awaiting_approval` 并返回 waiting，不调用 Tool。收到
 * 匹配的瞬时 `authorizedActionId` 后，Runner 才会执行已批准的同一 Action。
 * 进程恢复时，`safe` Tool 会沿用原 `actionId` 自动重放；`manual` Tool 会转为
 * `outcome_unknown` waiting，等待 Coordinator 再次批准或拒绝。领域 failure 会
 * 继续下一轮；Tool 异常会保存 `outcome_unknown` execution_error。
 *
 * 旧式 Executor 抛出的非协议异常会规范化为当前 `fail` Decision 并持久化；阶段化
 * Executor 的模型阶段错误按类别结算：阶段反馈回到原阶段纠错，模型请求失败写入
 * `MODEL_REQUEST_FAILED`，上下文来源投影失败写入 `CONTEXT_ASSEMBLY_FAILED`，其余未归类
 * 错误以 `INVALID_AGENT_DECISION` 结算，都不把 Run 留在 `running`。取消在结算前传播，
 * 保留运行中的 Step 与已提交的 Think／纠错检查点供调用方继续，且不伪造 AgentDecision。
 * Store 的读取或写入异常原样传播，写入失败后不会继续执行下一阶段或 Step。
 */
class RunExecutor {
    private readonly store: GoalStore;
    private readonly recoveryReader: RunRecoveryReader;
    private readonly executor: StepExecutor;
    private readonly toolRegistry: ToolRegistry;
    private readonly toolPolicy: ToolPolicy;
    private readonly sandboxGrantLookup: SandboxGrantLookup | undefined;
    private readonly workspaceId: string | undefined;
    private readonly workspaceRoot: string | undefined;
    private readonly workspaceChangeHints: WorkspaceChangeHintSource | undefined;
    private readonly backgroundWorkspaceActivity: RunnerDependencies["backgroundWorkspaceActivity"];
    private readonly checkpointCommitter: TrajectoryCheckpointCommitterPort;
    private readonly trajectoryStore: TrajectoryStore | undefined;
    private readonly workingMemoryLimits: WorkingMemoryLimitsInput | undefined;
    private readonly protocolValidator: GoalProtocolValidator | undefined;
    private readonly contextLookupPort: ContextLookupPort | undefined;
    private readonly executionStream: ExecutionStreamPublisher | undefined;
    private readonly traceSink: DiagnosticTraceSink | undefined;
    private readonly contextCompaction: RunnerDependencies["contextCompaction"];
    private readonly lifecycle: ExecutionLifecycleEmitter;
    private readonly supervisionPolicy: SupervisionPolicy | undefined;
    private readonly unattended: boolean;
    private readonly coreToolIds: ReadonlySet<string>;
    private readonly budgetSessions = new Map<string, {
        baseElapsedMs?: number;
        sessionElapsedMs: number;
        lastAccountedAt: number;
        recentRequestDurationsMs: number[];
    }>();
    private readonly sandboxPlanResolver: SandboxPlanResolver | undefined;
    private readonly permissionProfileStore: ProjectPermissionProfileStore | undefined;
    private readonly verifyArchitectureApproval: RunnerDependencies["verifyArchitectureApproval"];
    private readonly specDraftChecker: SpecDraftChecker | undefined;
    private readonly runSpecStore: RunSpecStore | undefined;
    private readonly activeRunControllers = new Map<string, AbortController>();
    /** 当前 Run 的瞬时导航投影；Goal 字段已定义时优先使用 Goal 上的增量结果。 */
    private navigationProjection:
        | {
            readonly goalId: string;
            readonly runId: string;
            readonly stages: readonly RunStageState[];
            readonly notes: readonly RuntimeContextNote[];
        }
        | undefined;

    /** @param dependencies - GoalStore、Executor 与可选 Tool 边界依赖。 */
    constructor(dependencies: RunnerDependencies) {
        this.store = dependencies.store;
        this.recoveryReader = new RunRecoveryReader({
            store: dependencies.store,
            ...(dependencies.trajectoryStore === undefined
                ? {}
                : { trajectoryStore: dependencies.trajectoryStore }),
        });
        this.executor = dependencies.executor;
        this.toolRegistry = dependencies.toolRegistry ?? EMPTY_TOOL_REGISTRY;
        this.toolPolicy = dependencies.toolPolicy ?? ALLOW_ALL_TOOL_POLICY;
        this.sandboxGrantLookup = dependencies.sandboxGrantLookup;
        this.permissionProfileStore = dependencies.permissionProfileStore;
        this.verifyArchitectureApproval = dependencies.verifyArchitectureApproval;
        this.specDraftChecker = dependencies.specDraftChecker;
        this.runSpecStore = dependencies.runSpecStore;
        this.workspaceId = dependencies.workspaceId;
        this.workspaceRoot = dependencies.workspaceRoot;
        this.workspaceChangeHints = dependencies.workspaceChangeHints;
        this.backgroundWorkspaceActivity = dependencies.backgroundWorkspaceActivity;
        this.sandboxPlanResolver = dependencies.sandboxPlanResolver;
        this.trajectoryStore = dependencies.trajectoryStore;
        this.workingMemoryLimits = dependencies.workingMemoryLimits;
        this.protocolValidator = dependencies.protocolValidator;
        this.contextLookupPort = dependencies.contextLookupPort;
        this.executionStream = dependencies.executionStream;
        this.traceSink = dependencies.traceSink;
        this.contextCompaction = dependencies.contextCompaction;
        this.lifecycle = new ExecutionLifecycleEmitter({
            ...(dependencies.lifecycleObserver === undefined ? {} : { observer: dependencies.lifecycleObserver }),
        });
        this.supervisionPolicy = dependencies.supervisionPolicy;
        this.unattended = dependencies.unattended === true;
        this.coreToolIds = new Set(dependencies.coreToolIds);
        this.checkpointCommitter = dependencies.checkpointCommitter
            ?? new TrajectoryCheckpointCommitter({
                store: dependencies.store,
                ...(dependencies.trajectoryStore === undefined
                    ? {}
                    : { trajectoryStore: dependencies.trajectoryStore }),
                ...(dependencies.traceSink === undefined
                    ? {}
                    : { traceSink: dependencies.traceSink }),
            });
    }

    /** 发布一次旁路执行事件；发布端故障不得覆盖 Runtime 结果。 */
    private publishExecutionEvent(
        target: Goal | { readonly goalId: string; readonly runId: string },
        event: Omit<ExecutionStreamEventDraft, "goalId" | "runId">,
    ): void {
        if (this.executionStream === undefined) return;
        const goalId = "goalId" in target ? target.goalId : target.id;
        const runId = "runId" in target ? target.runId : target.state.run.id;
        try {
            this.executionStream.publish({
                goalId,
                runId,
                ...event,
            });
        } catch {
            // Stream 是旁路观察面，不能改变 Goal 状态机或持久化语义。
        }
    }

    private createSupervisor(): ExecutionSupervisor {
        return new ExecutionSupervisor({
            ...(this.supervisionPolicy === undefined ? {} : { policy: this.supervisionPolicy }),
        });
    }

    private reportLifecycle(
        supervision: ExecutionSupervisor | undefined,
        report: ExecutionLifecycleReport,
    ): ExecutionLifecycleEvent {
        const event = this.lifecycle.report(report);
        supervision?.observe(event);
        return event;
    }

    private createModelLifecyclePort(supervision: ExecutionSupervisor): ModelResponseLifecyclePort {
        return {
            started: (identity) => {
                this.reportLifecycle(supervision, {
                    kind: "ModelResponseStarted",
                    ...identity,
                });
            },
            progress: (identity, progress) => {
                this.reportLifecycle(supervision, {
                    kind: "ModelResponseProgress",
                    ...identity,
                    ...progress,
                });
            },
        };
    }

    private deriveDecideGuidance(
        goal: Goal,
        progress: ExecutionProgress | undefined,
        budget: ExecutionBudgetSnapshot | undefined,
        events: Iterable<TrajectoryEvent>,
        supervision?: ExecutionSupervisor,
    ): {
        readonly supervision?: NonNullable<StepExecutionInput["supervision"]>;
        readonly finalizationGuidance?: FinalizationGuidance;
        readonly resumeBriefing?: ResumeBriefing;
    } {
        const requestBudget = budget === undefined || progress === undefined
            ? undefined
            : this.generationBudgetAllocation(goal, {
                progress,
                ...(supervision === undefined ? {} : { supervision }),
            });
        const deliverables = collectRunDeliverables(goal.state.run, [...events]);
        const finalization = deriveFinalizationGuidance({
            ...(progress === undefined ? {} : { progress }),
            ...(budget === undefined ? {} : { budget }),
            ...(requestBudget === undefined ? {} : { requestBudget }),
            ...(deliverables.length === 0 ? {} : { deliverables }),
        });
        const resume = deriveResumeBriefing(goal);
        const directive = supervision?.takeDirective();
        return {
            ...(directive === undefined ? {} : { supervision: directive }),
            ...(finalization === undefined ? {} : { finalizationGuidance: finalization }),
            ...(resume === undefined ? {} : { resumeBriefing: resume }),
        };
    }

    private attachProgressRisk(
        goal: Goal,
        progress: ExecutionProgress,
        options: {
            readonly supervision?: ExecutionSupervisor;
            readonly budget?: ExecutionBudgetSnapshot;
            readonly requestBudget?: GenerationBudgetAllocation;
        } = {},
    ): ExecutionProgress {
        const assessment = progress.assessment;
        if (assessment === undefined) return progress;
        const budget = options.budget ?? this.executionBudgetSnapshot(goal);
        const requestBudget = options.requestBudget ?? this.generationBudgetAllocation(goal, {
            progress,
            ...(options.supervision === undefined ? {} : { supervision: options.supervision }),
        });
        return {
            ...progress,
            risk: assessProgressRisk({ assessment, progress, budget, requestBudget }),
        };
    }

    private async progressAfterToolCommit(
        goal: Goal,
        priorEvents: Iterable<TrajectoryEvent> | undefined,
        committedEvents: readonly Readonly<TrajectoryEvent>[],
        control?: ExecutionControl,
    ): Promise<ExecutionProgress | undefined> {
        const merged = new Map<number, Readonly<TrajectoryEvent>>();
        if (priorEvents !== undefined) {
            for (const event of priorEvents) merged.set(event.sequence, event);
        }
        for (const event of committedEvents) merged.set(event.sequence, event);
        let ordered = [...merged.values()].sort((left, right) => left.sequence - right.sequence);
        if (this.trajectoryStore !== undefined) {
            if (priorEvents === undefined) {
                try {
                    ordered = (await this.recoveryReader.readTrajectory(
                        { goalId: goal.id, runId: goal.state.run.id },
                        trajectoryVisibility(goal, goal.state.run.id),
                        control,
                    )).committed as Readonly<TrajectoryEvent>[];
                } catch (error) {
                    if (isExecutionAbortedError(error)) throw error;
                }
            }
            if (ordered.length > 0) {
                const index = buildCommittedEvidenceIndex({
                    goalId: goal.id,
                    runId: goal.state.run.id,
                    committedThroughSequence: goal.state.run.committedThroughSequence,
                    events: [...ordered],
                });
                return decisionProgress(goal, index, this.trajectoryStore, this.workspaceRoot, control?.signal);
            }
        }
        if (ordered.length === 0) return undefined;
        const base = executionProgressFromEvents(ordered);
        return {
            ...base,
            assessment: assessProgress({ goal, evidence: ordered, progress: base }),
        };
    }

    private async progressAtCommittedBoundary(
        goal: Goal,
        control?: ExecutionControl,
    ): Promise<ExecutionProgress | undefined> {
        if (this.trajectoryStore === undefined) return undefined;
        try {
            const { committed } = await this.recoveryReader.readTrajectory(
                { goalId: goal.id, runId: goal.state.run.id },
                trajectoryVisibility(goal, goal.state.run.id),
                control,
            );
            const index = buildCommittedEvidenceIndex({
                goalId: goal.id,
                runId: goal.state.run.id,
                committedThroughSequence: goal.state.run.committedThroughSequence,
                events: [...committed],
            });
            return await decisionProgress(goal, index, this.trajectoryStore, this.workspaceRoot, control?.signal);
        } catch (error) {
            if (isExecutionAbortedError(error)) throw error;
            return undefined;
        }
    }

    private supervisionContext(
        goal: Goal,
        options: {
            readonly executionUnitId?: string;
            readonly stage?: ModelContextStage;
            readonly progress?: ExecutionProgress;
            readonly batch?: SupervisionBatchContext;
            readonly recovery?: boolean;
        } = {},
        supervision?: ExecutionSupervisor,
    ): SupervisionContext {
        const run = goal.state.run;
        const pendingSteerCount = (run.steerInputs ?? []).filter((input) => input.status === "pending").length;
        const budget = this.executionBudgetSnapshot(goal);
        const batch = options.batch;
        const requestBudget = this.generationBudgetAllocation(goal, {
            ...(options.progress === undefined ? {} : { progress: options.progress }),
            ...(supervision === undefined ? {} : { supervision }),
            ...(options.recovery === undefined ? {} : { recovery: options.recovery }),
        });
        const progress = options.progress === undefined
            ? undefined
            : this.attachProgressRisk(goal, options.progress, { budget, requestBudget, ...(supervision === undefined ? {} : { supervision }) });
        return {
            goalId: goal.id,
            runId: run.id,
            stepIndex: run.stepCount + 1,
            stepCount: run.stepCount,
            status: run.status,
            ...(options.executionUnitId === undefined ? {} : { executionUnitId: options.executionUnitId }),
            ...(options.stage === undefined ? {} : { stage: options.stage }),
            budget,
            requestBudget,
            pendingSteerCount,
            interruptionPending: run.interruption?.status === "requested",
            ...(batch === undefined ? {} : { batch }),
            ...(progress === undefined
                ? {}
                : { progress: summarizeExecutionProgress(progress) }),
            ...(progress?.assessment === undefined ? {} : { assessment: progress.assessment }),
            ...(progress?.risk === undefined ? {} : { risk: progress.risk }),
        };
    }

    private async isSupervisionStageCurrent(
        goal: Goal,
        control?: ExecutionControl,
    ): Promise<boolean> {
        throwIfAborted(control);
        if (goal.state.run.interruption?.status === "requested") return false;
        if ((goal.state.run.steerInputs ?? []).some((input) => input.status === "pending")) return false;
        try {
            const latest = await this.store.restore(goal.id);
            throwIfAborted(control);
            if (latest === undefined || latest.state.run.id !== goal.state.run.id) return false;
            if (latest.state.run.status !== goal.state.run.status) return false;
            if (latest.state.run.interruption?.status === "requested") return false;
            if ((latest.state.run.steerInputs ?? []).some((input) => input.status === "pending")) return false;
            return true;
        } catch (error) {
            if (isExecutionAbortedError(error)) throw error;
            return false;
        }
    }

    private async assessLifecycle(
        supervision: ExecutionSupervisor,
        report: ExecutionLifecycleReport,
        goal: Goal,
        contextOptions: {
            readonly executionUnitId?: string;
            readonly stage?: ModelContextStage;
            readonly progress?: ExecutionProgress;
            readonly batch?: SupervisionBatchContext;
            readonly recovery?: boolean;
        },
        control?: ExecutionControl,
    ): Promise<{
        readonly event: ExecutionLifecycleEvent;
        readonly decision: SupervisionDecision;
        readonly context: SupervisionContext;
    }> {
        throwIfAborted(control);
        const event = this.reportLifecycle(supervision, report);
        const context = this.supervisionContext(goal, contextOptions, supervision);
        const decision = await supervision.assess(
            event,
            context,
            control,
            async () => this.isSupervisionStageCurrent(goal, control),
        );
        return { event, decision, context };
    }

    private async superviseOrThrow(
        supervision: ExecutionSupervisor,
        report: ExecutionLifecycleReport,
        goal: Goal,
        contextOptions: {
            readonly executionUnitId?: string;
            readonly stage?: ModelContextStage;
            readonly progress?: ExecutionProgress;
            readonly batch?: SupervisionBatchContext;
            readonly recovery?: boolean;
        },
        control?: ExecutionControl,
    ): Promise<{
        readonly event: ExecutionLifecycleEvent;
        readonly context: SupervisionContext;
    }> {
        const assessed = await this.assessLifecycle(supervision, report, goal, contextOptions, control);
        if (assessed.decision.kind === "Stop") {
            throw new SupervisionStopError(goal, assessed.decision, assessed.context);
        }
        return { event: assessed.event, context: assessed.context };
    }

    private stopWithSupervision(
        goal: Goal,
        decision: Extract<SupervisionDecision, { readonly kind: "Stop" }>,
        context: SupervisionContext,
        control: ExecutionControl | undefined,
        supervision: ExecutionSupervisor | undefined,
    ): Promise<RunnerResult> {
        throwIfAborted(control);
        const requestBudgetDenial = context.requestBudget?.admission.kind === "deny"
            ? context.requestBudget.admission.reason
            : undefined;
        const reachedLimit: ExecutionBudgetStopReason | undefined =
            context.budget.remainingTimeMs === 0
                ? "time_limit_exceeded"
                : context.budget.remainingSteps === 0
                    ? "max_steps_exceeded"
                    : context.budget.remainingModelRequests === 0
                        ? "max_model_requests_exceeded"
                        : requestBudgetDenial === undefined
                            ? undefined
                            : generationBudgetStopReason(requestBudgetDenial);
        if (reachedLimit !== undefined
            && (decision.reason === undefined || decision.reason === reachedLimit)) {
            return this.stopWithBudgetExhausted(goal, reachedLimit, control, supervision);
        }
        if (decision.reason === "output_truncation") {
            return this.stopWithExecutionError(
                goal,
                new RunnerExecutionError(
                    "INVALID_AGENT_DECISION",
                    "Model output limit correction did not produce a usable decision",
                ),
                control,
                supervision,
            );
        }
        return this.stopWithExecutionError(
            goal,
            new RunnerExecutionError(
                "INVALID_AGENT_DECISION",
                "Execution stopped by supervision policy",
            ),
            control,
            supervision,
        );
    }

    private async stopForSupervisionStopError(
        error: SupervisionStopError,
        control: ExecutionControl | undefined,
        supervision: ExecutionSupervisor,
    ): Promise<RunnerResult> {
        throwIfAborted(control);
        return this.stopWithSupervision(
            error.goal,
            error.decision,
            error.context,
            control,
            supervision,
        );
    }

    /** 在同一模型阶段内执行一次调用与最多五次自动重试；只有适配器分类的暂时故障或请求期限超时会重试。 */
    private async executeModelStage<T>(
        operation: () => Promise<T>,
        control?: ExecutionControl,
        onTransientFailure?: (
            attempt: number,
            error: TransientModelRequestFailure | ModelRequestDeadlineError,
            willRetry: boolean,
            durationMs: number,
        ) => Promise<void>,
        beforeRetry?: () => void | Promise<void>,
        canRetry?: (attempt: number) => { readonly retry: true } | { readonly retry: false; readonly error: unknown },
    ): Promise<T> {
        const failures: ModelRequestAttemptFailure[] = [];
        for (let attempt = 1; attempt <= MAX_MODEL_REQUEST_ATTEMPTS; attempt += 1) {
            throwIfAborted(control);
            const attemptStartedAt = performance.now();
            try {
                return await operation();
            } catch (error) {
                if (isExecutionAbortedError(error) || control?.signal?.aborted) {
                    throwIfAborted(control);
                    throw error;
                }
                const failure = error instanceof TransientModelRequestFailure || error instanceof ModelRequestDeadlineError
                    ? error : undefined;
                if (failure === undefined) throw error;
                const deadline = failure instanceof ModelRequestDeadlineError;
                const detail = deadline ? undefined : sanitizeModelFailureDetail(failure.detail);
                failures.push({
                    attempt,
                    reason: deadline ? "timeout" : failure.reason,
                    ...(deadline || failure.status === undefined ? {} : { status: failure.status }),
                    ...(detail === undefined ? {} : { detail }),
                });
                const decision = attempt === MAX_MODEL_REQUEST_ATTEMPTS
                    ? { retry: false as const, error: new ModelRequestRetriesExhaustedError(failures) }
                    : canRetry?.(attempt) ?? { retry: true as const };
                await onTransientFailure?.(
                    attempt,
                    failure,
                    decision.retry,
                    Math.max(0, Math.round(performance.now() - attemptStartedAt)),
                );
                if (!decision.retry) throw decision.error;
                throwIfAborted(control);
                await beforeRetry?.();
                const exponentialDelay = 250 * 2 ** (attempt - 1);
                const retryAfterMs = deadline ? undefined : failure.retryAfterMs;
                await waitForRetry(Math.min(30_000, Math.max(exponentialDelay, retryAfterMs ?? 0)), control);
            }
        }
        throw new Error("Unreachable model retry state");
    }

    private async recordModelRequestFailure(
        goal: Goal,
        input: StepExecutionInput,
        stage: ModelContextStage,
        attempt: number,
        error: TransientModelRequestFailure | ModelRequestDeadlineError,
        control?: ExecutionControl,
        supervision?: ExecutionSupervisor,
        willRetry = attempt < MAX_MODEL_REQUEST_ATTEMPTS,
        durationMs?: number,
    ): Promise<Goal> {
        const deadline = error instanceof ModelRequestDeadlineError;
        const detail = deadline ? undefined : sanitizeModelFailureDetail(error.detail);
        const reason = deadline ? "timeout" as const : error.reason;
        const status = deadline ? undefined : error.status;
        const draft: TrajectoryEventDraft = {
            goalId: goal.id,
            runId: goal.state.run.id,
            phase: "executing",
            ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
            stepIndex: goal.state.run.stepCount + 1,
            eventType: "model_request_retry_recorded",
            payload: {
                type: "model_request_retry_recorded",
                stage,
                attempt,
                reason,
                ...(status === undefined ? {} : { status }),
                ...(detail === undefined ? {} : { detail }),
            },
        };
        const event = await this.checkpointCommitter.append(draft, control);
        if (event?.eventType !== "model_request_retry_recorded") {
            throw new TrajectoryAppendError("Model request retries require an enabled Trajectory sink");
        }
        const savedGoal = await this.commitStageCheckpoint(goal, [], control);
        const committed = { goal: savedGoal, events: [event] };
        this.publishCommittedEvents(committed);
        this.publishCheckpointCommitted(committed, [draft]);
        if (supervision !== undefined) {
            await this.superviseOrThrow(supervision, {
                kind: "ModelRequestFailed",
                goalId: savedGoal.id,
                runId: savedGoal.state.run.id,
                stepIndex: savedGoal.state.run.stepCount + 1,
                ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
                stage,
                attempt,
                failureKind: deadline ? "timeout" : "transient",
                reason,
                ...(status === undefined ? {} : { status }),
                willRetry,
                ...(durationMs === undefined ? {} : { durationMs }),
            }, savedGoal, {
                ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
                stage,
                ...(input.progress === undefined ? {} : { progress: input.progress }),
                recovery: true,
            }, control);
        }
        return savedGoal;
    }

    /**
     * @deprecated 请使用与 RunScheduler 契约一致的 {@link runUntilBlocked}。
     */
    async run(
        ref: RunRef,
        options: RunExecutionOptions = {},
        control?: ExecutionControl,
    ): Promise<RunnerResult> {
        return this.runUntilBlocked(ref, options, control);
    }

    /**
     * 启动或继续一个已经保存的 Goal，推进直到 waiting 或终态。
     *
     * @remarks
     * `created` 会先转换并保存为 `running`；`running` 会继续执行；waiting
     * 和终态直接返回且不产生副作用。当前 workflow 只有 executing 阶段，
     * 因此没有其它阶段需要启动 Run 或消费 Step。Goal 不存在或 runId 不匹配时
     * 返回 `RUN_NOT_FOUND`。
     *
     * @param ref - 目标 Goal 与 Run 的关联键。
     * @param options - 可选的本次调用瞬时 Action 授权；有授权时只接受与已批准
     *   `pendingAction` 相同的 `actionId`，不会写入快照；无授权恢复已批准 Action
     *   时按 Tool 的 `replayPolicy` 分流。
     * @param control - 当前 Run 推进调用共享的中止控制。
     * @returns Run 到达 waiting 或终态时的结果。
     * @throws GoalStore/Trajectory 读取或保存错误；有已提交阶段检查点时阶段调用错误
     *   原样传播且保留恢复指针；中止时抛出 `ExecutionAbortedError`。
     */
    async runUntilBlocked(
        ref: RunRef,
        options: RunExecutionOptions = {},
        control?: ExecutionControl,
    ): Promise<RunnerResult> {
        const key = `${ref.goalId}:${ref.runId}`;
        const ownsBudgetSession = !this.budgetSessions.has(key);
        if (ownsBudgetSession) {
            this.budgetSessions.set(key, {
                sessionElapsedMs: 0,
                lastAccountedAt: performance.now(),
                recentRequestDurationsMs: [],
            });
        }
        try {
            const runController = new AbortController();
            if (this.activeRunControllers.has(key)) {
                return await this.runUntilBlockedCore(ref, options, control);
            }
            this.activeRunControllers.set(key, runController);
            const parentSignal = control?.signal ?? options.signal;
            const abortFromParent = () => runController.abort(parentSignal?.reason);
            if (parentSignal?.aborted) abortFromParent();
            else parentSignal?.addEventListener("abort", abortFromParent, { once: true });
            try {
                try {
                    return await this.runUntilBlockedCore(ref, options, { signal: runController.signal });
                } catch (error) {
                    if (parentSignal?.aborted) throw error;
                    const latest = await this.restore(ref);
                    if (latest?.state.run.interruption !== undefined) {
                        return this.resumeInterruptedRun(latest, control);
                    }
                    throw error;
                }
            } finally {
                parentSignal?.removeEventListener("abort", abortFromParent);
                if (this.activeRunControllers.get(key) === runController) this.activeRunControllers.delete(key);
            }
        } finally {
            if (ownsBudgetSession) this.budgetSessions.delete(key);
        }
    }

    private async runUntilBlockedCore(
        ref: RunRef,
        options: RunExecutionOptions = {},
        control?: ExecutionControl,
    ): Promise<RunnerResult> {
        const effectiveControl = resolveExecutionControl(options, control);
        const supervisor = this.createSupervisor();
        if (effectiveControl?.signal?.aborted
            && effectiveControl.signal.reason === "user_cancel_program") {
            const pending = await this.restore(ref);
            if (pending?.state.run.pendingProgram !== undefined) {
                const stopped = await this.stopProgram(pending, "PTC_CANCELLED", "Program cancelled.");
                return { ok: true, state: stopped.state.run };
            }
        }
        throwIfAborted(effectiveControl);
        const goal = await this.restore(ref, effectiveControl);
        throwIfAborted(effectiveControl);

        if (goal === undefined) {
            return this.runNotFound(ref);
        }

        if (goal.state.run.interruption !== undefined) {
            return this.resumeInterruptedRun(goal, control, supervisor);
        }

        this.validateGoalProtocol(goal);

        if (goal.state.run.status === "running") {
            const resumeState = await this.restoreSupervisionState(goal, effectiveControl);
            supervisor.restore(resumeState);
            const facts = resumeState.facts;
            const resumeProgress = await this.progressAtCommittedBoundary(goal, effectiveControl);
            const assessed = await this.assessLifecycle(supervisor, {
                kind: "OnResume",
                goalId: facts.goalId,
                runId: facts.runId,
                stepIndex: facts.stepCount + 1,
                resumeKind: facts.resumeKind,
                committedThroughSequence: facts.committedThroughSequence,
                stepCount: facts.stepCount,
                pendingSteerCount: facts.pendingSteerCount,
                interruptionPending: facts.interruptionPending,
                ...(facts.pendingActionId === undefined ? {} : { pendingActionId: facts.pendingActionId }),
                ...(facts.pendingActionStatus === undefined ? {} : { pendingActionStatus: facts.pendingActionStatus }),
                ...(facts.pendingBatchId === undefined ? {} : { pendingBatchId: facts.pendingBatchId }),
                ...(facts.pendingProgramId === undefined ? {} : { pendingProgramId: facts.pendingProgramId }),
            }, goal, resumeProgress === undefined ? {} : { progress: resumeProgress }, effectiveControl);
            if (assessed.decision.kind === "Stop") {
                return this.stopWithSupervision(goal, assessed.decision, assessed.context, effectiveControl, supervisor);
            }
            const blocked = await this.checkArchitectureApproval(goal, effectiveControl);
            if (blocked !== undefined) return blocked;
        }

        if (
            goal.state.run.status === "running"
            && goal.state.run.pendingSpecSubmission !== undefined
        ) {
            return this.resumePendingSpecSubmission(goal, effectiveControl, supervisor);
        }

        if (
            goal.state.run.status === "running"
            && goal.state.run.pendingAction?.status === "approved"
            && options.authorizedActionId === undefined
        ) {
            return this.recoverPendingAction(goal, effectiveControl, supervisor);
        }

        if (!this.hasMatchingTransientAuthorization(goal, options)) {
            return this.actionNotAuthorized(ref, options.authorizedActionId);
        }

        if (goal.state.run.status === "created") {
            const start = await withGoalMutationGate(this.store, goal.id, async () => {
                throwIfAborted(effectiveControl);
                const latestGoal = await this.restore(ref, effectiveControl);
                throwIfAborted(effectiveControl);
                if (latestGoal === undefined) return { kind: "missing" as const };
                this.validateGoalProtocol(latestGoal);
                if (latestGoal.state.run.status !== "created") {
                    return { kind: "already_started" as const, goal: latestGoal };
                }
                if (!this.hasMatchingTransientAuthorization(latestGoal, options)) {
                    return {
                        kind: "unauthorized" as const,
                        result: this.actionNotAuthorized(ref, options.authorizedActionId),
                    };
                }

                const runningGoal = this.withRun(
                    latestGoal,
                    this.applyTransition(latestGoal.state.run, { kind: "start" }),
                );
                const committed = await this.checkpointCommitter.commit(runningGoal, {
                    facts: [{
                        goalId: latestGoal.id,
                        runId: latestGoal.state.run.id,
                        phase: "executing",
                        eventType: "run_started",
                        payload: { type: "run_started" },
                    }],
                    ...(effectiveControl === undefined ? {} : { control: effectiveControl }),
                });
                this.publishCommittedEvents(committed);
                return { kind: "started" as const, goal: committed.goal };
            });

            if (start.kind === "missing") return this.runNotFound(ref);
            if (start.kind === "unauthorized") return start.result;
            if (start.kind === "already_started") return { ok: true, state: start.goal.state.run };

            const blocked = await this.checkArchitectureApproval(start.goal, effectiveControl);
            if (blocked !== undefined) return blocked;
            const contextLookupResult = options.contextLookupResult
                ?? await this.restoreContextLookupResult(start.goal, effectiveControl);
            return this.runLoop(
                start.goal,
                options.authorizedActionId,
                effectiveControl,
                contextLookupResult,
                undefined,
                options.sandboxExecutionPlan,
                supervisor,
            );
        }

        const contextLookupResult = options.contextLookupResult
            ?? await this.restoreContextLookupResult(goal, effectiveControl);

        return this.runLoop(
            goal,
            options.authorizedActionId,
            effectiveControl,
            contextLookupResult,
            undefined,
            options.sandboxExecutionPlan,
            supervisor,
        );
    }

    private async restoreSupervisionState(
        goal: Goal,
        control?: ExecutionControl,
    ) {
        const run = goal.state.run;
        const needsTrajectory = this.trajectoryStore !== undefined
            && run.committedThroughSequence > 0
            && (run.pendingAction !== undefined
                || run.pendingActionBatch !== undefined
                || run.pendingProgram !== undefined);
        const committed = needsTrajectory
            ? (await this.recoveryReader.readTrajectory(
                { goalId: goal.id, runId: run.id },
                trajectoryVisibility(goal, run.id),
                control,
            )).committed
            : [];
        return deriveResumeSupervisionState(goal, committed);
    }

    /**
     * 持久化受理当前活动 Run 的 Steer；执行器在下一个模型边界应用。
     *
     * @remarks
     * 提供 `ledger.queueBinding` 时，同一提交会验证并消费指定队列消息，再写入
     * Steer；队列修订过期、消息不存在或正文不同会明确拒绝。
     *
     * @param ref - 目标 Goal 与 Run 的稳定关联身份。
     * @param messageId - 新 Steer 的幂等身份。
     * @param content - 非空的补充或修正文本。
     * @param ledger - 可选去重摘要及原队列消息绑定。
     * @returns 已持久化受理、幂等重试或稳定拒绝结果。
     * @example
     * ```ts
     * await runner.steer({ goalId, runId }, "steer-1", "聚焦这一项");
     * ```
     */
    async steer(
        ref: RunRef,
        messageId: string,
        content: string,
        ledger?: {
            readonly digest: SessionInputDigest;
            readonly queueBinding?: { readonly messageId: string; readonly queueRevision: number };
        },
    ): Promise<SteerInputResult> {
        if (messageId.trim().length === 0 || content.trim().length === 0 || content.length > 64_000) {
            return { ok: false, error: "STEER_CONFLICT" };
        }
        return withGoalMutationGate(this.store, ref.goalId, async () => {
            const goal = await this.restore(ref);
            if (goal === undefined || goal.state.run.id !== ref.runId) {
                return { ok: false, error: "RUN_NOT_FOUND" };
            }
            const run = goal.state.run;
            const ledgerRecord = ledger === undefined
                ? undefined
                : findSessionInputRecord(goal, messageId);
            if (ledgerRecord !== undefined && ledger !== undefined && ledgerRecord.digest !== ledger.digest) {
                return { ok: false, error: "STEER_CONFLICT" };
            }
            const existing = (run.steerInputs ?? []).find((input) => input.messageId === messageId);
            if (existing !== undefined) {
                const existingContent = existing.status === "pending"
                    ? existing.content
                    : goal.state.messages[existing.messageIndex]?.content;
                return existingContent === content
                    ? { ok: true, goalId: goal.id, runId: run.id, messageId, existing: true }
                    : { ok: false, error: "STEER_CONFLICT" };
            }
            if (run.status !== "running") return { ok: false, error: "RUN_NOT_RUNNING" };
            if (run.interruption !== undefined) return { ok: false, error: "RUN_NOT_RUNNING" };

            const queueBinding = ledger?.queueBinding;
            const queue = goal.state.messageQueue ?? { revision: 0, items: [] };
            const queueRemoval = queueBinding === undefined
                ? undefined
                : removeQueuedMessage(queue, queueBinding.messageId);
            const queuedMessage = queueRemoval?.item;
            if (queueBinding !== undefined && queue.revision !== queueBinding.queueRevision) {
                return { ok: false, error: "QUEUE_REVISION_MISMATCH" };
            }
            if (queueBinding !== undefined && (
                queuedMessage === undefined
                || queuedMessage.content !== content
                || findSessionInputRecord(goal, queueBinding.messageId)?.status !== "pending"
            )) {
                return { ok: false, error: queuedMessage !== undefined && queuedMessage.content !== content
                    ? "STEER_CONFLICT"
                    : "QUEUED_MESSAGE_NOT_FOUND" };
            }
            // Skill 绑定属于完整的下一次用户输入；把该消息变成当前 Run 的普通 Steer 会丢失或提前应用绑定。
            if (queuedMessage?.skillSelection !== undefined) return { ok: false, error: "STEER_CONFLICT" };
            const steerInputs: readonly RunSteerInput[] = [
                ...(run.steerInputs ?? []),
                { messageId, status: "pending", content },
            ];
            const ledgerEntry: SessionInputRecord | undefined = ledger === undefined || ledgerRecord !== undefined
                ? undefined
                : {
                    inputId: messageId,
                    kind: "steer",
                    digest: ledger.digest,
                    sequence: nextSessionInputSequence(goal),
                    status: "pending",
                    admittedAtRevision: (goal.state.commitRevision ?? 0) + 1,
                    targetRunId: run.id,
                };
            const inputLedger = queueBinding === undefined
                ? goal.state.inputLedger ?? []
                : clearPendingSessionInputs(
                    goal.state.inputLedger ?? [],
                    new Set([queueBinding.messageId]),
                ) ?? [];
            const nextInputLedger = queueBinding === undefined && ledgerEntry === undefined
                ? undefined
                : [...inputLedger, ...(ledgerEntry === undefined ? [] : [ledgerEntry])];
            const nextGoal: Goal = {
                ...goal,
                state: {
                    ...goal.state,
                    run: { ...run, steerInputs },
                    ...(queueRemoval === undefined ? {} : { messageQueue: queueRemoval.queue }),
                    ...(nextInputLedger === undefined ? {} : { inputLedger: nextInputLedger }),
                },
            };
            const fact: TrajectoryEventDraft = {
                goalId: goal.id,
                runId: run.id,
                phase: "executing",
                eventType: "steer_input_received",
                payload: { type: "steer_input_received", messageId },
            };
            const committed = await this.checkpointCommitter.commit(nextGoal, {
                facts: [fact],
                ...(ledgerEntry === undefined ? {} : { sessionState: "caller" as const }),
            });
            this.publishCommittedEvents(committed);
            this.publishCheckpointCommitted(committed, [fact]);
            return { ok: true, goalId: goal.id, runId: run.id, messageId, existing: false };
        });
    }

    async interrupt(
        ref: RunRef,
        requestId: string,
        ledger?: { readonly digest: SessionInputDigest },
    ): Promise<InterruptRunResult> {
        if (requestId.trim().length === 0) return { ok: false, error: "INTERRUPT_CONFLICT" };
        const result = await withGoalMutationGate(this.store, ref.goalId, async (): Promise<InterruptRunResult> => {
            const goal = await this.restore(ref);
            if (goal === undefined || goal.state.run.id !== ref.runId) return { ok: false, error: "RUN_NOT_FOUND" };
            const existing = goal.state.run.interruption;
            if (existing !== undefined) {
                return existing.requestId === requestId
                    ? { ok: true, goalId: goal.id, runId: ref.runId, requestId, existing: true }
                    : { ok: false, error: "INTERRUPT_CONFLICT" };
            }
            if (goal.state.run.status !== "running" && goal.state.run.status !== "waiting") {
                return { ok: false, error: "RUN_NOT_RUNNING" };
            }
            if (ledger !== undefined) {
                const existingRecord = findSessionInputRecord(goal, requestId);
                if (existingRecord !== undefined && existingRecord.digest !== ledger.digest) {
                    return { ok: false, error: "INTERRUPT_CONFLICT" };
                }
            }
            const interruption: RunInterruption = { requestId, status: "requested" };
            const ledgerEntry: SessionInputRecord | undefined = ledger === undefined
                ? undefined
                : {
                    // 中断意图在同一提交中生效；收据直接记录为已应用。
                    inputId: requestId,
                    kind: "interrupt",
                    digest: ledger.digest,
                    sequence: nextSessionInputSequence(goal),
                    status: "applied",
                    admittedAtRevision: (goal.state.commitRevision ?? 0) + 1,
                    targetRunId: ref.runId,
                    appliedRunId: ref.runId,
                };
            const nextGoal: Goal = {
                ...goal,
                state: {
                    ...goal.state,
                    ...(ledgerEntry === undefined
                        ? {}
                        : { inputLedger: [...(goal.state.inputLedger ?? []), ledgerEntry] }),
                    // 中断意图与队列暂停在同一提交边界生效。
                    messageQueue: withQueuePause(goal.state.messageQueue, {
                        reason: "user_interrupt",
                        runId: ref.runId,
                    }),
                    run: { ...goal.state.run, interruption },
                },
            };
            const fact: TrajectoryEventDraft = {
                goalId: goal.id,
                runId: ref.runId,
                phase: "executing",
                eventType: "run_interrupt_requested",
                payload: { type: "run_interrupt_requested", requestId },
            };
            const committed = await this.checkpointCommitter.commit(nextGoal, {
                facts: [fact],
                sessionState: "caller",
            });
            this.publishCommittedEvents(committed);
            this.publishCheckpointCommitted(committed, [fact]);
            return { ok: true, goalId: goal.id, runId: ref.runId, requestId, existing: false };
        });
        if (!result.ok) return result;
        if (result.existing) return result;
        const controller = this.activeRunControllers.get(`${ref.goalId}:${ref.runId}`);
        if (controller !== undefined) controller.abort("user_interrupt");
        else {
            const goal = await this.restore(ref);
            if (goal !== undefined) await this.resumeInterruptedRun(goal);
        }
        return result;
    }

    /**
     * 结算执行所有者已确认退出、处于无交互 blocked 等待的 Run。
     *
     * @remarks
     * 只接受当前 `waiting` 且没有待处理问答、审批或恢复决定的 Run。取消在同一提交中
     * 清除等待、按既有取消规则暂停消息队列，并写入带原因的 `run_cancelled` 事实；
     * 已提交的历史与产物保持不变。已结算的同一 Run 重复调用返回 `alreadySettled`，
     * 使调用方可以重试后续清理而不重复提交。
     *
     * @param ref - 目标 Goal 与 Run 的稳定身份。
     * @param reason - 写入取消事实的稳定原因编码。
     * @returns 已结算的引用，或当前状态不再适合结算的稳定拒绝。
     * @throws Snapshot 或 Trajectory 提交失败时传播原始错误。
     * @example
     * ```ts
     * await runner.settleExitedBlockedRun({ goalId, runId }, "execution_owner_exited");
     * ```
     */
    async settleExitedBlockedRun(ref: RunRef, reason: string): Promise<SettleExitedBlockedRunResult> {
        return withGoalMutationGate(this.store, ref.goalId, async (): Promise<SettleExitedBlockedRunResult> => {
            const goal = await this.restore(ref);
            if (goal === undefined || goal.state.run.id !== ref.runId) return { ok: false, error: "RUN_NOT_FOUND" };
            const run = goal.state.run;
            if (run.status === "cancelled") return { ok: true, goalId: goal.id, runId: run.id, alreadySettled: true };
            if (run.status !== "waiting") return { ok: false, error: "RUN_NOT_WAITING" };
            if (resolveWaitingFor(run) !== "blocked") return { ok: false, error: "RUN_NOT_BLOCKED" };
            const cancelled = this.withRun(goal, this.applyTransition(run, { kind: "cancel" }));
            const settledGoal: Goal = {
                ...cancelled,
                state: {
                    ...cancelled.state,
                    messageQueue: withQueuePause(cancelled.state.messageQueue, {
                        reason: "user_interrupt",
                        runId: run.id,
                    }),
                },
            };
            const closed = this.contextEpochClosedFact(settledGoal, "run_cancelled");
            const facts: TrajectoryEventDraft[] = [
                {
                    goalId: goal.id,
                    runId: run.id,
                    phase: "executing",
                    eventType: "run_cancelled",
                    payload: { type: "run_cancelled", reason },
                },
                ...(closed === undefined ? [] : [closed]),
            ];
            this.reportLifecycle(undefined, {
                kind: "BeforeTermination",
                goalId: goal.id,
                runId: run.id,
                stepIndex: run.stepCount + 1,
                outcome: "cancelled",
                reason: "blocked_run_settled",
            });
            const finalizedGoal = await this.attachTerminalFinalization(settledGoal, {
                reason: "blocked_run_settled",
                code: "BLOCKED_RUN_SETTLED",
                summary: reason,
            });
            const committed = await this.checkpointCommitter.commit(finalizedGoal, { facts });
            this.publishCommittedEvents(committed);
            this.publishCheckpointCommitted(committed, facts);
            return { ok: true, goalId: goal.id, runId: run.id, alreadySettled: false };
        });
    }

    async settleExitedInterruptedRun(ref: RunRef, requestId: string): Promise<boolean> {
        return withGoalMutationGate(this.store, ref.goalId, async () => {
            const goal = await this.restore(ref);
            if (goal === undefined || goal.state.run.id !== ref.runId) return false;
            const run = goal.state.run;
            const interruption = run.interruption;
            if (interruption?.requestId !== requestId) return false;
            if (run.status === "cancelled" && interruption.status === "finished") return true;
            if (interruption.status !== "requested" || (run.status !== "running" && run.status !== "waiting")
                || this.activeRunControllers.has(`${ref.goalId}:${ref.runId}`)) return false;
            const result = await this.resumeInterruptedRun(goal);
            return result.ok && result.state.status === "cancelled" && result.state.interruption?.status === "finished";
        });
    }

    private async resumeInterruptedRun(
        goal: Goal,
        control?: ExecutionControl,
        supervision?: ExecutionSupervisor,
    ): Promise<RunnerResult> {
        return withGoalMutationGate(this.store, goal.id, async () => {
            const latest = await this.restore({ goalId: goal.id, runId: goal.state.run.id }, control);
            if (latest === undefined) return { ok: true, state: goal.state.run };
            const interruption = latest.state.run.interruption;
            if (interruption === undefined) return { ok: true, state: latest.state.run };
            if (interruption.status === "finished" || latest.state.run.status === "cancelled") {
                return { ok: true, state: latest.state.run };
            }
            if (interruption.status === "requested") {
                const pending = latest.state.run.pendingAction;
                const program = latest.state.run.pendingProgram;
                const unknownActions = [
                    ...(pending?.status === "approved" && (pending.attemptsStarted ?? 0) > 0 ? [pending.action] : []),
                    ...(program === undefined ? [] : [program.action]),
                ].filter((action, index, actions) => actions.findIndex((candidate) => candidate.actionId === action.actionId) === index);
                if (unknownActions.length === 0) return this.cancelInterruptedRun(latest, control, [], supervision);
                const attempt = pending?.attemptsStarted ?? Math.max(1, program?.nextCallIndex ?? 1);
                const nextInterruption: RunInterruption = {
                    ...interruption,
                    interruptedActions: unknownActions,
                    outcomeUnknown: true,
                };
                const nextGoalWithRun = this.withRun(latest, {
                    ...latest.state.run,
                    interruption: nextInterruption,
                });
                const facts: TrajectoryEventDraft[] = unknownActions.flatMap((action) => {
                    const unknownObservation: ToolObservation = {
                        kind: "failure",
                        code: "TOOL_INTERRUPTED_OUTCOME_UNKNOWN",
                        message: `Tool ${action.toolId} was interrupted; its external effect is unknown. The operation was not replayed.`,
                        retryable: false,
                        details: { actionId: action.actionId, requestId: interruption.requestId, outcome: "unknown" },
                    };
                    return [
                        {
                            goalId: latest.id, runId: latest.state.run.id, phase: "executing", actionId: action.actionId,
                            eventType: "tool_attempt_failed",
                            payload: { type: "tool_attempt_failed", actionId: action.actionId, attempt, reason: "outcome_unknown" },
                        },
                        {
                            goalId: latest.id, runId: latest.state.run.id, phase: "executing", actionId: action.actionId,
                            eventType: "observation_recorded",
                            payload: { type: "observation_recorded", actionId: action.actionId, observation: unknownObservation },
                        },
                        {
                            goalId: latest.id, runId: latest.state.run.id, phase: "executing", actionId: action.actionId,
                            eventType: "run_interrupted_action_unknown",
                            payload: { type: "run_interrupted_action_unknown", requestId: interruption.requestId, actionId: action.actionId, toolId: action.toolId },
                        },
                    ];
                });
                return this.cancelInterruptedRun(nextGoalWithRun, control, facts, supervision);
            }
            return this.cancelInterruptedRun(latest, control, [], supervision);
        });
    }

    private async cancelInterruptedRun(
        goal: Goal,
        control?: ExecutionControl,
        interruptedFacts: readonly TrajectoryEventDraft[] = [],
        supervision?: ExecutionSupervisor,
    ): Promise<RunnerResult> {
        const interruption = goal.state.run.interruption;
        if (interruption === undefined) return { ok: true, state: goal.state.run };
        if (goal.state.run.status === "cancelled" || interruption.status === "finished") {
            return { ok: true, state: goal.state.run };
        }
        const cancelledRun = this.applyTransition(goal.state.run, { kind: "cancel" });
        const cancelledGoal = this.withRun(goal, {
            ...cancelledRun,
            interruption: { ...interruption, status: "finished" },
        });
        const closed = this.contextEpochClosedFact(cancelledGoal, "run_cancelled");
        const facts: TrajectoryEventDraft[] = [
            ...interruptedFacts,
            { goalId: goal.id, runId: goal.state.run.id, phase: "executing", eventType: "run_cancelled", payload: { type: "run_cancelled", reason: "user_interrupt" } },
            ...(closed === undefined ? [] : [closed]),
        ];
        this.reportLifecycle(supervision, {
            kind: "BeforeTermination",
            goalId: goal.id,
            runId: goal.state.run.id,
            stepIndex: goal.state.run.stepCount + 1,
            outcome: "cancelled",
            reason: "user_interrupt",
        });
        const finalizedGoal = await this.attachTerminalFinalization(cancelledGoal, {
            reason: "user_interrupt",
            code: "USER_INTERRUPT",
            summary: "Run interrupted by the user.",
        });
        const committed = await this.checkpointCommitter.commit(finalizedGoal, {
            facts,
            ...(control === undefined ? {} : { control }),
        });
        this.publishCommittedEvents(committed);
        this.publishCheckpointCommitted(committed, facts);
        return { ok: true, state: committed.goal.state.run };
    }

    private async restore(
        ref: RunRef,
        control?: ExecutionControl,
    ): Promise<Goal | undefined> {
        return this.recoveryReader.restoreGoal(ref, control);
    }

    private async restoreContextLookupResult(
        goal: Goal,
        control?: ExecutionControl,
    ): Promise<ContextLookupResult | undefined> {
        const trajectoryStore = this.trajectoryStore;
        const boundary = goal.state.run.committedThroughSequence;
        const lastStep = goal.state.run.lastStep;
        if (
            trajectoryStore === undefined
            || boundary <= 0
            || lastStep?.kind !== "decision"
            || lastStep.result.kind !== "context_lookup"
        ) {
            return undefined;
        }

        throwIfAborted(control);
        const raw = await this.recoveryReader.readTrajectory(
            { goalId: goal.id, runId: goal.state.run.id },
            trajectoryVisibility(goal, goal.state.run.id),
            control,
        );
        throwIfAborted(control);
        const committed = [...raw.committed]
            .filter((event) => event.goalId === goal.id && event.runId === goal.state.run.id)
            .sort((left, right) => right.sequence - left.sequence);
        const runBoundaries = getCommittedRunBoundaries(goal);
        const currentEvidenceIndex = buildCommittedEvidenceIndex({
            goalId: goal.id,
            runId: goal.state.run.id,
            committedThroughSequence: boundary,
            events: raw.committed,
        });
        const historicalEvidenceIndexes: CommittedEvidenceIndex[] = [];
        for (const source of runBoundaries) {
            if (source.runId === goal.state.run.id) continue;
            const sourceRaw = await this.recoveryReader.readTrajectory(
                { goalId: goal.id, runId: source.runId },
                trajectoryVisibility(goal, source.runId),
                control,
            );
            historicalEvidenceIndexes.push(buildCommittedEvidenceIndex({
                goalId: goal.id,
                runId: source.runId,
                committedThroughSequence: source.committedThroughSequence,
                events: sourceRaw.committed,
            }));
        }
        const lookupBoundary = Math.max(...runBoundaries.map((source) => source.committedThroughSequence));

        const request = normalizeContextLookupRequest(lastStep.result);
        const expectedLookupId = createContextLookupId(
            goal.id,
            goal.state.run.id,
            request,
        );
        const lastFact = committed.find((event) =>
            (event.eventType === "context_lookup_completed"
                || event.eventType === "context_lookup_not_found"
                || event.eventType === "context_lookup_failed")
            && event.payload.lookupId === expectedLookupId,
        );
        if (lastFact === undefined) return undefined;

        const normalizeRestoredResult = (value: unknown): ContextLookupResult => {
            const result = normalizeContextLookupResult(
                value,
                expectedLookupId,
                lookupBoundary,
                request,
            );
            if (result.status === "found") {
                assertContextLookupResultOwnership(
                    result,
                    goal.id,
                    goal.state.run.id,
                    runBoundaries,
                );
                validateContextLookupSourceReferences(
                    result,
                    currentEvidenceIndex,
                    historicalEvidenceIndexes,
                );
            }
            return result;
        };
        if (
            (lastFact.eventType !== "context_lookup_completed"
                && lastFact.eventType !== "context_lookup_not_found"
                && lastFact.eventType !== "context_lookup_failed")
            || lastFact.payload.lookupId !== expectedLookupId
        ) {
            return undefined;
        }

        const requested = committed.find((event) =>
            event.eventType === "context_lookup_requested"
            && event.payload.lookupId === expectedLookupId
            && event.sequence < lastFact.sequence,
        );
        if (requested === undefined) {
            throw new ContextLookupProtocolError(
                "committed lookup result has no preceding requested fact",
            );
        }

        if (lastFact.eventType === "context_lookup_completed") {
            return normalizeRestoredResult(lastFact.payload.result);
        }
        if (lastFact.eventType === "context_lookup_not_found") {
            return normalizeRestoredResult(lastFact.payload.result);
        }

        return normalizeRestoredResult(
            {
                status: "lookup_error",
                lookupId: expectedLookupId,
                code: lastFact.payload.code,
                message: lastFact.payload.message,
                committedThroughSequence: boundary,
            },
        );
    }

    /** 从 committed Trajectory 尾部恢复本次连续 Lookup 链长度。 */
    private async restoreContextLookupChainCount(
        goal: Goal,
        control?: ExecutionControl,
    ): Promise<number> {
        const trajectoryStore = this.trajectoryStore;
        const boundary = goal.state.run.committedThroughSequence;
        if (trajectoryStore === undefined || boundary <= 0) return 0;
        throwIfAborted(control);
        const raw = await this.recoveryReader.readTrajectory(
            { goalId: goal.id, runId: goal.state.run.id },
            trajectoryVisibility(goal, goal.state.run.id),
            control,
        );
        throwIfAborted(control);
        const facts = [...raw.committed]
            .filter((event) => event.goalId === goal.id && event.runId === goal.state.run.id)
            .filter((event) => event.eventType === "context_lookup_requested"
                || event.eventType === "context_lookup_completed"
                || event.eventType === "context_lookup_not_found"
                || event.eventType === "context_lookup_failed")
            .sort((left, right) => left.sequence - right.sequence);
        let count = 0;
        for (let index = facts.length - 1; index >= 1;) {
            const result = facts[index];
            const requested = facts[index - 1];
            if (
                result === undefined
                || requested === undefined
                ||
                (result.eventType !== "context_lookup_completed"
                    && result.eventType !== "context_lookup_not_found"
                    && result.eventType !== "context_lookup_failed")
                || requested.eventType !== "context_lookup_requested"
                || !("lookupId" in result.payload)
                || !("lookupId" in requested.payload)
                || result.payload.lookupId !== requested.payload.lookupId
            ) {
                break;
            }
            count += 1;
            index -= 2;
        }
        return count;
    }

    /**
     * 恢复并填充运行时 Goal 的历史阶段和 notes，用于支持模型请求中的工作导航投影。
     *
     * @remarks
     * 每个 `(goalId, runId)` 只读取自身 Snapshot 提交边界内的事实；读取失败或非零
     * 水位缺少提交边界时抛出 `RunNavigationRecoveryError`，停止本次依赖该导航的模型推进。
     */
    /**
     * 在完成交互与已结算执行单元的边界上按阈值执行一轮提炼。
     *
     * @remarks
     * 占用严格超过阈值才触发；正文无效、未缩减或提炼失败时保持旧窗口并继续执行。
     * 提交点唯一：把压缩正文与来源范围写入 Epoch 切换事件，并在同一提交中保存新 Epoch。
     */
    private async maybeCompactContext(
        goal: Goal,
        control?: ExecutionControl,
        supervision?: ExecutionSupervisor,
    ): Promise<Goal> {
        const step = await this.compactContext(goal, "threshold", control, {
            ...(supervision === undefined ? {} : { supervision }),
        });
        return step.kind === "compacted" ? step.goal : step.goal ?? goal;
    }

    /**
     * 在工作窗口边界执行一轮提炼并提交新 Epoch。
     *
     * @remarks
     * `threshold` 只在占用严格超过阈值时触发；`context_window` 与 `command` 忽略占用阈值，
     * 但沿用同一套候选选择、有效性与提交规则。超窗恢复由供应商拒绝产生且尚未产生任何模型
     * 输出，因此允许在待修复的模型阶段内切换窗口；其它触发仍要求没有待处理执行事实。
     * 提交点唯一：把压缩正文与来源范围写入 Epoch 切换事件，并在同一提交中保存新 Epoch。
     */
    private async compactContext(
        goal: Goal,
        trigger: ContextCompactionTrigger,
        control?: ExecutionControl,
        options: {
            readonly progress?: ExecutionProgress;
            readonly supervision?: ExecutionSupervisor;
        } = {},
    ): Promise<ContextCompactionStep> {
        const scheduler = this.contextCompaction;
        if (scheduler === undefined) return { kind: "skipped", reason: "unsupported" };
        const status = goal.state.run.status;
        const ended = status === "completed" || status === "failed" || status === "cancelled";
        if (status !== "running" && status !== "waiting" && !(trigger === "command" && ended)) {
            return { kind: "skipped", reason: "not_running" };
        }
        if (goal.state.run.pendingAction !== undefined
            || goal.state.run.pendingActionBatch !== undefined
            || goal.state.run.pendingInteraction !== undefined
            || goal.state.run.pendingThink !== undefined
            || goal.state.run.pendingProgram !== undefined
            || (goal.state.run.pendingModelRepair !== undefined && trigger !== "context_window")) {
            return { kind: "skipped", reason: "pending" };
        }
        if (trigger === "threshold") {
            const occupancy = await scheduler.readOccupancy(goal);
            if (occupancy === null) return { kind: "skipped", reason: "capacity_unavailable" };
            if (occupancy.occupiedTokens * 100 <= occupancy.thresholdPercent * occupancy.capacityTokens) {
                return { kind: "skipped", reason: "below_threshold" };
            }
        }

        const epoch = goal.state.run.contextEpoch;
        const candidates = await this.resolveCompactionCandidates(goal, control);
        if (candidates === null) return { kind: "skipped", reason: "source_unavailable" };
        if (candidates === undefined) return { kind: "skipped", reason: "no_window" };
        if (candidates.evictedTranscript.length === 0) return { kind: "skipped", reason: "empty" };

        const minimumRequests = trigger === "context_window" ? 2 : 1;
        const granted = await this.grantModelRequest(goal, {
            ...(options.progress === undefined ? {} : { progress: options.progress }),
            ...(options.supervision === undefined ? {} : { supervision: options.supervision }),
            recovery: trigger === "context_window",
            minimumRequests,
        }, control);
        goal = granted.goal;
        const lease = withModelRequestDeadline(control, granted.allocation.availableGenerationTimeMs);
        let body: string | undefined;
        const startedAt = performance.now();
        try {
            throwIfAborted(control);
            body = await scheduler.compact({
                trigger,
                intent: goal.definition.intent,
                ...(goal.state.modelSelection === undefined ? {} : { modelSelection: goal.state.modelSelection }),
                ...(candidates.previousSummary === undefined ? {} : { previousSummary: candidates.previousSummary }),
                evictedTranscript: candidates.evictedTranscript,
                recentTranscript: candidates.recentTranscript,
                evictedCharacters: candidates.evictedCharacters,
            }, lease.control);
        } catch (error) {
            if (control?.signal?.aborted) throwIfAborted(control);
            const deadline = readModelRequestDeadline(lease.control)
                ?? (isModelRequestDeadlineError(error) ? error : undefined);
            if (deadline === undefined && isExecutionAbortedError(error)) throw error;
            if (deadline === undefined && lease.control?.signal?.aborted === true) throwIfAborted(lease.control);
            await this.recordCompactionFailure(goal, deadline ?? error);
            return { kind: "skipped", reason: "failed", goal };
        } finally {
            lease.dispose();
            this.recordModelRequestDuration(goal, Math.max(0, performance.now() - startedAt));
        }
        throwIfAborted(control);
        const result = evaluateCompactionBody(body, candidates.evictedCharacters, candidates.sourceReferences);
        if (result.kind !== "compacted") return { kind: "skipped", reason: result.reason, goal };

        const source = await this.readCompactionSource(goal, epoch.openedAtSequence, control);
        if (source === undefined) return { kind: "skipped", reason: "source_unavailable", goal };
        const openedAtSequence = source.nextSequence;
        const nextEpoch = advanceContextEpoch(
            epoch,
            goal.state.messages,
            candidates.retainedStartIndex,
            openedAtSequence,
            { sourceRunId: goal.state.run.id },
        );
        const closedEpoch = toEpochRange(
            epoch,
            goal.state.messages.length,
            goal.state.run.committedThroughSequence,
        );
        const nextGoal = this.withRun(goal, {
            ...goal.state.run,
            exposedToolIds: [],
            contextEpoch: nextEpoch,
        });
        const reason = trigger === "threshold"
            ? "threshold_compaction" as const
            : trigger === "context_window"
                ? "context_window_recovery" as const
                : "command_compaction" as const;
        const committed = await this.commitDecision(nextGoal, [{
            goalId: goal.id,
            runId: goal.state.run.id,
            phase: "executing",
            eventType: "context_epoch_advanced",
            payload: {
                type: "context_epoch_advanced",
                closedEpoch,
                openedEpoch: nextEpoch,
                reason,
                compaction: {
                    body: result.body,
                    sourceRunId: goal.state.run.id,
                    firstSequence: source.firstSequence,
                    lastSequence: source.lastSequence,
                    eventIds: source.eventIds,
                },
            },
        }], undefined, control);
        return { kind: "compacted", goal: committed };
    }

    /**
     * 按用户命令整理当前 Goal 的工作窗口。
     *
     * @remarks
     * 绑定 Goal 的当前 Epoch，不创建业务 Run，也不写入对话。已进入终态的 Run 仍可追加
     * 上下文事件，保留原终态与 Step 计数；正在等待外部动作且无法切换时返回稳定原因。
     *
     * @param ref - 目标 Goal 与 Run 的关联键。
     * @returns 整理结果与原因；不会抛出可预期的不满足边界条件。
     * @example
     * ```ts
     * const outcome = await runner.compactContextNow({ goalId: "goal-1", runId: "run-1" });
     * ```
     */
    async compactContextNow(ref: RunRef, control?: ExecutionControl): Promise<ContextCompactionCommandOutcome> {
        throwIfAborted(control);
        const goal = await this.store.restore(ref.goalId);
        if (goal === undefined) return { kind: "unavailable", reason: "goal_not_found" };
        if (goal.state.run.id !== ref.runId) return { kind: "unavailable", reason: "run_mismatch" };
        const step = await this.compactContext(goal, "command", control);
        if (step.kind === "compacted") {
            const epoch = step.goal.state.run.contextEpoch;
            return {
                kind: "compacted",
                epochNumber: epoch.number,
                conversationStartIndex: epoch.conversationStartIndex,
            };
        }
        return {
            kind: "unavailable",
            reason: step.reason === "unsupported"
                ? "unsupported"
                : step.reason === "not_running"
                    ? "not_at_safe_boundary"
                    : step.reason === "pending"
                        ? "not_at_safe_boundary"
                        : step.reason === "no_window" || step.reason === "empty"
                            ? "empty_window"
                            : "not_reduced",
        };
    }

    /**
     * 在供应商明确以超窗拒绝后执行一次工作窗口整理。
     *
     * @remarks
     * 只在 Epoch 确实推进时返回新 Goal；提炼端口缺失、候选不足、正文无效或提交未推进时
     * 返回 `undefined`，由调用方按恢复失败结束本次 Run。
     */
    private async recoverContextWindow(
        goal: Goal,
        control?: ExecutionControl,
        options: {
            readonly progress?: ExecutionProgress;
            readonly supervision?: ExecutionSupervisor;
        } = {},
    ): Promise<{ readonly goal: Goal; readonly compacted?: Goal }> {
        const step = await this.compactContext(goal, "context_window", control, options);
        if (step.kind === "compacted") return { goal: step.goal, compacted: step.goal };
        return { goal: step.goal ?? goal };
    }

    /** 构造一次已用尽超窗恢复机会的稳定执行错误。 */
    private contextWindowExceeded(goal: Goal): RunnerExecutionError {
        return new RunnerExecutionError(
            "CONTEXT_WINDOW_EXCEEDED",
            "Provider rejected the retried request because it still exceeds the model context window",
            undefined,
            goal,
        );
    }

    /**
     * 读取被移出历史对应的已提交事件范围。
     *
     * @remarks
     * 当前 Epoch 的 `openedAtSequence` 与提交边界定义被移出范围；代表事件身份只用于
     * 恢复时核验，不参与正文。没有可读的 Trajectory 时不提交压缩。
     */
    private async resolveCompactionCandidates(
        goal: Goal,
        control?: ExecutionControl,
    ): Promise<{
        readonly evictedTranscript: string;
        readonly recentTranscript: string;
        readonly retainedStartIndex: number;
        readonly evictedCharacters: number;
        readonly previousSummary?: string;
        readonly sourceReferences: readonly string[];
    } | undefined | null> {
        const epoch = goal.state.run.contextEpoch;
        const epochEvents = await this.readCurrentEpochCommittedEvents(goal, control);
        // 只读当前快照引用的已提交边界，不把被移出的原始记录重放成新交互。
        const opening = epoch.compactionSourceRunId === undefined ? undefined : epochEvents.find((event) =>
            event.runId === epoch.compactionSourceRunId
            && event.sequence === (epoch.originOpenedAtSequence ?? epoch.openedAtSequence)
            && event.payload.type === "context_epoch_advanced"
            && event.payload.openedEpoch.number === epoch.number);
        const previousSummary = opening?.payload.type === "context_epoch_advanced"
            ? opening.payload.compaction?.body : undefined;
        if (epoch.compactionSourceRunId !== undefined && previousSummary === undefined) return null;
        const sourceReferences = [
            ...epochEvents.filter(event => event.eventType === "observation_recorded")
                .map(event => `event:${event.runId}:${event.sequence}`),
            ...(previousSummary?.match(/\bevent:[A-Za-z0-9_-]+:[1-9][0-9]*\b/gu) ?? []),
        ];
        const carry = { sourceReferences, ...(previousSummary === undefined ? {} : { previousSummary }) };
        const carriedCharacters = previousSummary?.length ?? 0;
        const toolTranscript = renderToolObservationCompactionTranscript(epochEvents);
        const observationChars = measureToolObservationCompactionCharacters(epochEvents);

        const window = selectCompactionWindow(goal.state.messages, epoch.conversationStartIndex);
        if (window !== undefined) {
            const conversationTranscript = renderCompactionTranscript(window.evicted);
            const evictedTranscript = toolTranscript.length === 0
                ? conversationTranscript
                : `${conversationTranscript}\n${toolTranscript}`;
            return {
                ...carry,
                evictedTranscript,
                recentTranscript: renderCompactionTranscript(window.retained),
                retainedStartIndex: window.retainedStartIndex,
                evictedCharacters: carriedCharacters + Math.max(evictedTranscript.length, conversationTranscript.length + observationChars),
            };
        }
        const fallback = selectToolTrajectoryCompactionWindow(
            goal.state.messages,
            epoch.conversationStartIndex,
            toolTranscript,
        );
        if (fallback === undefined) return undefined;
        return {
            ...fallback,
            ...carry,
            evictedCharacters: carriedCharacters + Math.max(fallback.evictedTranscript.length, observationChars),
        };
    }

    private async readCurrentEpochCommittedEvents(
        goal: Goal,
        control?: ExecutionControl,
    ): Promise<readonly TrajectoryEvent[]> {
        const store = this.trajectoryStore;
        if (store === undefined) return [];
        const prior = await this.readArchivedEpochEvents(store, goal, control);
        const current = await this.readRunEpochSlice(
            store,
            goal.id,
            goal.state.run.id,
            goal.state.run.committedThroughSequence,
            goal.state.run.excludedFactSequences,
            goal.state.run.contextEpoch.openedAtSequence,
            control,
        );
        return [...prior, ...current];
    }

    private async readArchivedEpochEvents(
        store: TrajectoryStore,
        goal: Goal,
        control?: ExecutionControl,
    ): Promise<readonly TrajectoryEvent[]> {
        const completed = goal.state.completedRuns ?? [];
        const startIndex = resolvePriorEpochStartIndex(goal, completed);
        if (startIndex < 0) return [];
        const epoch = goal.state.run.contextEpoch;
        const events: TrajectoryEvent[] = [];
        for (let index = startIndex; index < completed.length; index += 1) {
            const record = completed[index]!;
            const floor = epoch.number > 0 && index === startIndex
                ? (epoch.originOpenedAtSequence ?? 0)
                : 0;
            const slice = await this.readRunEpochSlice(
                store,
                goal.id,
                record.runId,
                record.committedThroughSequence,
                record.excludedFactSequences,
                floor,
                control,
            );
            events.push(...slice);
        }
        return events;
    }

    private async readRunEpochSlice(
        store: TrajectoryStore,
        goalId: string,
        runId: string,
        boundary: number,
        excludedSequences: readonly number[] | undefined,
        minSequence: number,
        control?: ExecutionControl,
    ): Promise<readonly TrajectoryEvent[]> {
        if (boundary <= 0 || minSequence > boundary) return [];
        const read = await store.readWithBoundary(
            {
                goalId,
                runId,
                ...(excludedSequences === undefined ? {} : { excludedSequences }),
            },
            boundary,
        );
        throwIfAborted(control);
        return minSequence <= 0
            ? read.committed
            : read.committed.filter((event) => event.sequence >= minSequence);
    }

    private async readCompactionSource(
        goal: Goal,
        firstSequence: number,
        control?: ExecutionControl,
    ): Promise<{
        readonly firstSequence: number;
        readonly lastSequence: number;
        readonly eventIds: readonly string[];
        readonly nextSequence: number;
    } | undefined> {
        const store = this.trajectoryStore;
        if (store === undefined) return undefined;
        const lastSequence = goal.state.run.committedThroughSequence;
        if (lastSequence < firstSequence) return undefined;
        const committed = await store.readWithBoundary(
            {
                goalId: goal.id,
                runId: goal.state.run.id,
                ...(goal.state.run.excludedFactSequences === undefined
                    ? {}
                    : { excludedSequences: goal.state.run.excludedFactSequences }),
            },
            lastSequence,
        );
        const inRange = committed.committed.filter((event) =>
            event.sequence >= firstSequence && event.sequence <= lastSequence);
        if (inRange.length === 0) return undefined;
        throwIfAborted(control);
        const tailMaxSequence = committed.uncommittedTail.at(-1)?.sequence ?? 0;
        const nextSequence = Math.max(lastSequence, tailMaxSequence) + 1;
        return Object.freeze({
            firstSequence: inRange[0]!.sequence,
            lastSequence: inRange[inRange.length - 1]!.sequence,
            eventIds: Object.freeze([inRange[0]!.eventId, inRange[inRange.length - 1]!.eventId]
                .filter((id, index, ids) => ids.indexOf(id) === index)),
            nextSequence,
        });
    }

    /** @returns 提炼失败的诊断已尽力写入后的 Promise；诊断故障不改变执行结果。 */
    private async recordCompactionFailure(goal: Goal, error: unknown): Promise<void> {
        if (this.traceSink === undefined) return;
        try {
            await this.traceSink.append(allocateDiagnosticTraceRecord({
                goalId: goal.id,
                runId: goal.state.run.id,
                kind: "context_compaction_failed",
                payload: {
                    message: error instanceof Error ? error.message : String(error),
                },
            }));
        } catch {
            // 诊断失败不得改变执行结果。
        }
    }

    private async populateHistoricalContext(goal: Goal, control?: ExecutionControl): Promise<Goal> {
        if (goal.state.historicalStages !== undefined && goal.state.notes !== undefined) {
            return goal;
        }

        const cached = this.navigationProjection;
        if (cached !== undefined && cached.goalId === goal.id && cached.runId === goal.state.run.id) {
            return this.withNavigationProjection(goal, cached.stages, cached.notes);
        }

        const trajectoryStore = this.trajectoryStore;
        if (trajectoryStore === undefined) {
            const stages = Object.freeze([]) as readonly RunStageState[];
            const notes = Object.freeze([]) as readonly RuntimeContextNote[];
            this.navigationProjection = { goalId: goal.id, runId: goal.state.run.id, stages, notes };
            return this.withNavigationProjection(goal, stages, notes);
        }

        const runIds = [
            ...(goal.state.completedRuns ?? []).map((r) => r.runId),
            goal.state.run.id,
        ];

        const stagesList: RunStageState[] = [];
        const notesMap = new Map<string, RuntimeContextNote>();

        for (const runId of runIds) {
            throwIfAborted(control);
            const events = await this.recoveryReader.readNavigationHistory(
                { goalId: goal.id, runId },
                trajectoryVisibility(goal, runId),
                control,
            );

            const stagesByStageId = new Map<string, RunStageState>();
            for (const event of events) {
                if (event.eventType === "run_stage_declared") {
                    const p = event.payload as any;
                    stagesByStageId.set(p.stageId, {
                        stageId: p.stageId,
                        revision: p.revision,
                        status: "executing",
                        target: p.target,
                        acceptanceCriteria: p.acceptanceCriteria,
                        ...(p.previousStageResultRef !== undefined ? { previousStageResultRef: p.previousStageResultRef } : {}),
                        runId,
                    });
                } else if (event.eventType === "run_stage_accepted") {
                    const p = event.payload as any;
                    const existing = stagesByStageId.get(p.stageId);
                    if (existing !== undefined) {
                        stagesByStageId.set(p.stageId, {
                            ...existing,
                            revision: p.revision,
                            status: "accepted",
                            acceptedSequence: event.sequence,
                            ...(p.summary !== undefined ? { summary: p.summary } : {}),
                            runId,
                        });
                    }
                } else if (event.eventType === "context_note_declared") {
                    const p = event.payload as any;
                    const noteKey = `${runId}:${p.noteId}`;
                    notesMap.set(noteKey, {
                        noteId: p.noteId,
                        revision: p.revision,
                        category: p.category,
                        content: p.content,
                        ...(p.reason !== undefined ? { reason: p.reason } : {}),
                        ...(p.stageId !== undefined ? { stageId: p.stageId } : {}),
                        source: p.source as ContextNoteSource,
                        ...(p.supersedesNoteId !== undefined ? { supersedesNoteId: p.supersedesNoteId } : {}),
                    });
                }
            }

            for (const stage of stagesByStageId.values()) {
                if (stage.status === "accepted") {
                    stagesList.push(stage);
                }
            }
        }

        const stages = Object.freeze(stagesList);
        const notes = Object.freeze([...notesMap.values()]);
        this.navigationProjection = { goalId: goal.id, runId: goal.state.run.id, stages, notes };
        return this.withNavigationProjection(goal, stages, notes);
    }

    private withNavigationProjection(
        goal: Goal,
        stages: readonly RunStageState[],
        notes: readonly RuntimeContextNote[],
    ): Goal {
        const historicalStages = goal.state.historicalStages ?? stages;
        const projectedNotes = goal.state.notes ?? notes;
        if (historicalStages.length === 0 && projectedNotes.length === 0) {
            return goal;
        }
        return {
            ...goal,
            state: {
                ...goal.state,
                historicalStages,
                notes: projectedNotes,
            },
        };
    }

    private validateGoalProtocol(goal: Goal): void {
        if (this.protocolValidator === undefined) return;

        this.protocolValidator.validate({
            promptBundleVersion: goal.definition.promptBundleVersion,
            memoryProtocol: goal.definition.memoryProtocol,
            modelContextProtocol: goal.definition.modelContextProtocol,
            contextRetrievalProtocol: goal.definition.contextRetrievalProtocol,
        });
    }

    private async saveCheckpoint(
        goal: Goal,
        control?: ExecutionControl,
    ): Promise<Goal> {
        return this.checkpointCommitter.saveCheckpoint(goal, control);
    }

    private async appendTrajectory(
        draft: TrajectoryEventDraft,
        control?: ExecutionControl,
        countAsFact = true,
    ): Promise<Readonly<TrajectoryEvent> | undefined> {
        const event = await this.checkpointCommitter.append(draft, control, countAsFact);
        this.publishExecutionEvent(
            draft,
            {
                ...(event?.executionUnitId ?? draft.executionUnitId) === undefined
                    ? {}
                    : { executionUnitId: event?.executionUnitId ?? draft.executionUnitId },
                ...(event?.actionId ?? draft.actionId) === undefined
                    ? {}
                    : { actionId: event?.actionId ?? draft.actionId },
                kind: event?.payload.type ?? draft.eventType,
                visibility: "public",
                durability: event?.payload.type === "state_committed"
                    ? "checkpoint"
                    : event === undefined ? "live" : "trajectory",
                delivery: isStreamDeltaKind(event?.payload.type ?? draft.eventType)
                    ? "delta"
                    : "control",
                ...(isStreamDeltaKind(event?.payload.type ?? draft.eventType)
                    ? { coalescingKey: streamCoalescingKey(event?.executionUnitId ?? draft.executionUnitId, event?.actionId ?? draft.actionId, event?.payload.type ?? draft.eventType) }
                    : {}),
                payload: (event?.payload ?? draft.payload) as unknown as StreamJsonValue,
            },
        );
        return event;
    }

    private async openWorkingMemorySession(
        goal: Goal,
        control?: ExecutionControl,
    ): Promise<WorkingMemorySession> {
        throwIfAborted(control);
        const session = await WorkingMemorySession.restore(goal, {
            ...(this.trajectoryStore === undefined
                ? {}
                : { trajectoryStore: this.trajectoryStore }),
            ...(this.workingMemoryLimits === undefined
                ? {}
                : { limits: this.workingMemoryLimits }),
        });
        throwIfAborted(control);
        return session;
    }

    private validateDecisionPatchForStage(
        goal: Goal,
        decision: AgentDecision,
        session: WorkingMemorySession,
        executionUnitId: string,
    ): void {
        if (!("memoryPatch" in decision) || decision.memoryPatch === undefined) return;
        const workingMemory = session.workingMemory;
        try {
            validateMemoryPatchPhase(decision.memoryPatch, "executing", {
                workingMemory,
                ...(this.workingMemoryLimits === undefined ? {} : { limits: this.workingMemoryLimits }),
            });
            session.validatePatch(decision.memoryPatch, "execution");
            // 试归约只检验冲突和容量；阶段检查点后按实际序号重新生成条目身份。
            normalizeMemoryPatch(decision.memoryPatch, {
                phase: "executing", originSequence: goal.state.run.committedThroughSequence + 1,
                workingMemory,
                ...(this.workingMemoryLimits === undefined ? {} : { limits: this.workingMemoryLimits }),
            });
        } catch (error) {
            if (!(error instanceof WorkingMemoryPatchError) && !(error instanceof EvidenceGateError)) throw error;
            throw new ModelStageFeedbackError(createMemoryPatchFeedback(error, {
                goalId: goal.id, runId: goal.state.run.id, executionUnitId,
                stepOrdinal: goal.state.run.stepCount + 1,
            }, session.evidenceIndex), "Decide Memory proposal failed validation", error);
        }
    }

    private normalizeDecisionPatch(
        goal: Goal,
        decision: AgentDecision,
        session: WorkingMemorySession,
        factCount: number,
    ): AcceptedMemoryPatchInput | undefined {
        const memoryPatch = "memoryPatch" in decision
            ? decision.memoryPatch
            : undefined;

        const workingMemory = session.workingMemory;
        try {
            let normalized: NormalizedWorkingMemoryPatch = {
                protocolVersion: 1,
                operations: [],
                suppressed: [],
            };
            if (memoryPatch !== undefined) {
                const validationSession: WorkingMemorySession = session;
                validateMemoryPatchPhase(memoryPatch, "executing", {
                    workingMemory,
                    ...(this.workingMemoryLimits === undefined
                        ? {}
                        : { limits: this.workingMemoryLimits }),
                });
                validationSession.validatePatch(memoryPatch, "execution");
                normalized = normalizeMemoryPatch(memoryPatch, {
                    phase: "executing",
                    originSequence: Math.max(
                        1,
                        goal.state.run.committedThroughSequence + factCount + 1,
                    ),
                    workingMemory,
                    ...(this.workingMemoryLimits === undefined
                        ? {}
                        : { limits: this.workingMemoryLimits }),
                });
            }
            const terminalLifecycle = decision.kind === "complete" || decision.kind === "fail"
                ? [createSupersedeScopeOperation("phase", {
                    phase: "executing",
                    kinds: ["hypothesis", "blocker"],
                })]
                : [];
            const operations = [...normalized.operations, ...terminalLifecycle];
            if (operations.length === 0) return undefined;
            return {
                phase: "executing",
                producers: [
                    ...(normalized.operations.length === 0 ? [] : ["model" as const]),
                    ...(terminalLifecycle.length === 0 ? [] : ["runtime_lifecycle" as const]),
                ],
                operations,
                ...(memoryPatch === undefined ? {} : {
                    operationsAtSequence: (originSequence: number) => [
                        ...normalizeMemoryPatch(memoryPatch, {
                            phase: "executing", originSequence, workingMemory,
                            ...(this.workingMemoryLimits === undefined ? {} : { limits: this.workingMemoryLimits }),
                        }).operations,
                        ...terminalLifecycle,
                    ],
                }),
            };
        } catch (error) {
            if (error instanceof RunnerExecutionError) throw error;
            throw new RunnerExecutionError(
                "INVALID_MEMORY_PATCH",
                error instanceof Error ? error.message : String(error),
            );
        }
    }

    private async createTerminalLifecyclePatch(
        goal: Goal,
        factCount: number,
        control?: ExecutionControl,
    ): Promise<AcceptedMemoryPatchInput | undefined> {
        const session = await this.openWorkingMemorySession(goal, control);
        try {
            return this.normalizeDecisionPatch(
                goal,
                { kind: "fail", error: "Runtime terminal lifecycle cleanup" },
                session,
                factCount,
            );
        } finally {
            session.close();
        }
    }

    /**
     * 校验当前 Run 的写作目的允许的决策集合。
     *
     * @remarks
     * Spec Run 只接受只读调查、问答、失败、上下文查询与草案提交；普通 Run 不接受
     * 草案提交。违规输出按现有 Decide 纠错预算反馈，不执行任何副作用。
     */
    private assertRunPurposeDecision(
        goal: Goal,
        decision: AgentDecision,
        executionUnitId: string,
    ): void {
        const specRun = goal.state.run.purpose === "spec";
        const allowedSpecDecisions = new Set<AgentDecision["kind"]>([
            "tool_call",
            "tool_discovery",
            "context_lookup",
            "ask_user",
            "fail",
            "submit_spec",
            "context_checkpoint",
        ]);
        if (specRun && !allowedSpecDecisions.has(decision.kind)) {
            throw new ModelStageFeedbackError(createRuntimeFeedback({
                goalId: goal.id,
                runId: goal.state.run.id,
                executionUnitId,
                stepOrdinal: goal.state.run.stepCount + 1,
                stage: "decide",
                origin: "decision_semantics",
                code: "SPEC_DECISION_UNAVAILABLE",
                attempt: 1,
                issues: [{
                    code: "SPEC_DECISION_UNAVAILABLE",
                    path: ["result", "kind"],
                    message: `A Spec Writing Run cannot use "${decision.kind}". Use read-only business tools, ask_user, or system_submit_spec.`,
                }],
                constraints: ["Do not request completion, plan updates, run stages, waits, or other writes. Submit the draft with system_submit_spec."],
            }), "Spec Writing Run decision is not allowed");
        }
        if (goal.state.run.purpose === "architecture-proposal" && !ARCHITECTURE_PROPOSAL_DECISIONS.has(decision.kind)) {
            throw new ModelStageFeedbackError(createRuntimeFeedback({
                goalId: goal.id, runId: goal.state.run.id, executionUnitId, stepOrdinal: goal.state.run.stepCount + 1,
                stage: "decide", origin: "decision_semantics", code: "ARCHITECTURE_PROPOSAL_DECISION_UNAVAILABLE", attempt: 1,
                issues: [{ code: "ARCHITECTURE_PROPOSAL_DECISION_UNAVAILABLE", path: ["result", "kind"],
                    message: "Review architecture evidence or submit a virtual proposal without updating the Goal plan or Run stages." }],
            }), "Architecture proposal decision is not allowed");
        }
        if (!specRun && decision.kind === "submit_spec") {
            throw new ModelStageFeedbackError(createRuntimeFeedback({
                goalId: goal.id,
                runId: goal.state.run.id,
                executionUnitId,
                stepOrdinal: goal.state.run.stepCount + 1,
                stage: "decide",
                origin: "decision_semantics",
                code: "SPEC_RUN_REQUIRED",
                attempt: 1,
                issues: [{
                    code: "SPEC_RUN_REQUIRED",
                    path: ["result", "kind"],
                    message: "system_submit_spec is only available in a Spec Writing Run.",
                }],
            }), "Spec draft submission requires a Spec Writing Run");
        }
    }

    private validateDecisionForStage(
        goal: Goal,
        candidate: unknown,
        executionUnitId: string,
        control?: ExecutionControl,
        session?: WorkingMemorySession,
        batch = false,
    ): NormalizedExecution {
        let decision: AgentDecision;
        try {
            decision = validateAgentDecision(candidate);
        } catch (error) {
            if (error instanceof RunnerExecutionError && error.code === "INVALID_AGENT_DECISION") {
                throw createRunnerFeedbackError(error, goal, executionUnitId, "decide", "decision_semantics");
            }
            throw error;
        }
        this.assertRunPurposeDecision(goal, decision, executionUnitId);

        let acceptedContextNotes: readonly RuntimeContextNote[] | undefined;
        if ("contextNotes" in decision && Array.isArray(decision.contextNotes) && decision.contextNotes.length > 0) {
            try {
                const existingNotes = goal.state.notes ?? (
                    session === undefined
                        ? []
                        : extractExistingContextNotesFromEvents([...session.evidenceIndex.events.values()])
                );
                const committedMessages = goal.state.messages.map((m, idx) => {
                    const steerInput = (goal.state.run.steerInputs ?? []).find(
                        (s) => s.status === "applied" && s.messageIndex === idx,
                    );
                    const messageId = steerInput?.messageId ?? (idx === 0 ? "msg-0" : `msg-${idx}`);
                    return {
                        messageId,
                        role: m.role,
                        content: m.content,
                    };
                });
                const reduction = validateAndReduceContextNotes(decision.contextNotes, {
                    goalId: goal.id,
                    runId: goal.state.run.id,
                    ...(goal.state.run.currentStage?.stageId !== undefined
                        ? { currentStageId: goal.state.run.currentStage.stageId }
                        : {}),
                    committedMessages,
                    existingNotes,
                });
                acceptedContextNotes = reduction.acceptedEvents;
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                throw new ModelStageFeedbackError(createRuntimeFeedback({
                    goalId: goal.id,
                    runId: goal.state.run.id,
                    executionUnitId,
                    stepOrdinal: goal.state.run.stepCount + 1,
                    stage: "decide",
                    origin: "decision_semantics",
                    code: "INVALID_AGENT_DECISION",
                    attempt: 1,
                    issues: [{
                        code: "INVALID_AGENT_DECISION",
                        path: ["result", "contextNotes"],
                        message,
                    }],
                    constraints: ["Provide valid contextNotes citing verified sources and matching current revisions."],
                }), message);
            }
        }

        if (decision.kind === "run_stage_update") {
            try {
                if (decision.stageId === undefined) {
                    const previousStage = goal.state.run.currentStage;
                    const stageOrdinal = previousStage !== undefined
                        ? parseInt(previousStage.stageId.replace("stage-", ""), 10) + 1
                        : 1;
                    createInitialRunStage(
                        { target: decision.target, acceptanceCriteria: decision.acceptanceCriteria },
                        stageOrdinal,
                        previousStage,
                    );
                } else {
                    if (goal.state.run.currentStage === undefined) {
                        throw new RunStageTransitionError("Cannot revise stage: no active stage exists");
                    }
                    if (decision.baseRevision === undefined) {
                        throw new RunStageTransitionError("baseRevision is required when revising a stage");
                    }
                    if (decision.reason === undefined || decision.reason.trim().length === 0) {
                        throw new RunStageTransitionError("reason is required when revising a stage");
                    }
                    reviseRunStage(goal.state.run.currentStage, {
                        stageId: decision.stageId,
                        baseRevision: decision.baseRevision,
                        reason: decision.reason,
                        target: decision.target,
                        acceptanceCriteria: decision.acceptanceCriteria,
                    });
                }
            } catch (error) {
                if (error instanceof RunStageTransitionError) {
                    throw new ModelStageFeedbackError(createRuntimeFeedback({
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        executionUnitId,
                        stepOrdinal: goal.state.run.stepCount + 1,
                        stage: "decide",
                        origin: "decision_semantics",
                        code: "INVALID_STAGE_PROPOSAL",
                        attempt: 1,
                        issues: [{
                            code: "INVALID_STAGE_PROPOSAL",
                            path: ["result"],
                            message: error.message,
                        }],
                        constraints: [goal.state.run.currentStage?.status === "executing"
                            ? "The call was not applied. Use system_revise_run_stage with target, acceptanceCriteria and reason, or system_complete_run_stage with summary and evidenceSequences. Runtime binds the active stage."
                            : "The call was not applied. No executing stage exists. Use system_start_run_stage with target and acceptanceCriteria; Runtime allocates its identity. Do not supply stageId, baseRevision or memoryPatch."],
                    }), error.message);
                }
                throw error;
            }
            return {
                decision,
                ...(acceptedContextNotes !== undefined ? { acceptedContextNotes } : {}),
            };
        }

        if (decision.kind === "run_stage_complete") {
            if (goal.state.run.currentStage === undefined || goal.state.run.currentStage.status !== "executing") {
                throw new ModelStageFeedbackError(createRuntimeFeedback({
                    goalId: goal.id,
                    runId: goal.state.run.id,
                    executionUnitId,
                    stepOrdinal: goal.state.run.stepCount + 1,
                    stage: "decide",
                    origin: "decision_semantics",
                    code: "INVALID_STAGE_COMPLETION",
                    attempt: 1,
                    issues: [{
                        code: "INVALID_STAGE_COMPLETION",
                        path: ["result"],
                        message: "Cannot submit stage completion without an active executing stage.",
                    }],
                    constraints: ["Declare a stage before completing it."],
                }), "No active stage to complete");
            }
            if (goal.state.run.currentStage.stageId !== decision.stageId) {
                throw new ModelStageFeedbackError(createRuntimeFeedback({
                    goalId: goal.id,
                    runId: goal.state.run.id,
                    executionUnitId,
                    stepOrdinal: goal.state.run.stepCount + 1,
                    stage: "decide",
                    origin: "decision_semantics",
                    code: "INVALID_STAGE_COMPLETION",
                    attempt: 1,
                    issues: [{
                        code: "INVALID_STAGE_COMPLETION",
                        path: ["result", "stageId"],
                        message: `stageId mismatch: active stage is "${goal.state.run.currentStage.stageId}", got "${decision.stageId}"`,
                    }],
                    constraints: ["Use the declared system_complete_run_stage with summary and evidenceSequences. Runtime binds the active stage; do not supply stageId."],
                }), "stageId mismatch in stage completion candidate");
            }
            return {
                decision,
                ...(acceptedContextNotes !== undefined ? { acceptedContextNotes } : {}),
            };
        }

        if (decision.kind !== "tool_call") {
            return {
                decision,
                ...(acceptedContextNotes !== undefined ? { acceptedContextNotes } : {}),
            };
        }

        const isSystemTool = decision.action.toolId.startsWith("system_");
        let prepared: PreparedToolAction;
        try {
            prepared = prepareToolAction(
                goal,
                decision.action,
                this.toolRegistry,
                this.toolPolicy,
                true,
                control,
                undefined,
                this.traceSink,
            );
            validateActionLifecycle(goal, prepared.action);
        } catch (error) {
            if (isExecutionAbortedError(error)) throw error;
            if (error instanceof RunnerExecutionError
                && (error.code === "TOOL_NOT_AUTHORIZED"
                    || error.code === "TOOL_NOT_FOUND"
                    || error.code === "INVALID_TOOL_INPUT")) {
                if (batch && !isSystemTool) {
                    validateActionLifecycle(goal, decision.action);
                    return { decision, rejectedTool: error };
                }
                throw createRunnerFeedbackError(
                    error,
                    goal,
                    executionUnitId,
                    "decide",
                    error.code === "INVALID_TOOL_INPUT" ? "tool_input" : "tool_selection",
                );
            }
            if (error instanceof RunnerExecutionError && error.code === "INVALID_AGENT_DECISION") {
                throw createRunnerFeedbackError(error, goal, executionUnitId, "decide", "decision_semantics");
            }
            throw error;
        }
        return {
            decision: { ...decision, action: prepared.action },
            preparedToolAction: prepared,
            ...(acceptedContextNotes !== undefined ? { acceptedContextNotes } : {}),
        };
    }

    private validateEvidenceForStage(
        goal: Goal,
        decision: AgentDecision,
        session: WorkingMemorySession,
        executionUnitId: string,
    ): void {
        try {
            this.validateCompletionEvidence(goal, decision, session);
        } catch (error) {
            if (!(error instanceof RunnerExecutionError) || error.code !== "INVALID_AGENT_DECISION") throw error;
            if (decision.kind !== "complete" && decision.kind !== "run_stage_complete") {
                throw createRunnerFeedbackError(error, goal, executionUnitId, "decide", "decision_semantics");
            }
            const validSequences = [...session.evidenceIndex.events.entries()]
                .filter(([, event]) => event.eventType === "tool_finished" || event.eventType === "observation_recorded")
                .map(([sequence]) => sequence);
            throw createRunnerFeedbackError(
                error,
                goal,
                executionUnitId,
                "decide",
                "completion_evidence",
                [`Valid committed evidence sequences: ${validSequences.join(", ") || "none"}.`],
            );
        }
    }

    private validateCompletionEvidence(
        goal: Goal,
        decision: AgentDecision,
        session: WorkingMemorySession,
    ): void {
        if (decision.kind === "run_stage_complete") {
            if (decision.evidenceSequences && decision.evidenceSequences.length > 0) {
                try {
                    session.validateEvidence(decision.evidenceSequences);
                } catch (error) {
                    throw new RunnerExecutionError(
                        "INVALID_AGENT_DECISION",
                        error instanceof Error ? error.message : String(error),
                    );
                }
            }
            return;
        }

        if (decision.kind !== "complete") return;

        if (decision.evidenceSequences !== undefined && decision.evidenceSequences.length > 0) {
            try {
                session.validateEvidence(decision.evidenceSequences);
            } catch (error) {
                throw new RunnerExecutionError(
                    "INVALID_AGENT_DECISION",
                    error instanceof Error ? error.message : String(error),
                );
            }
        }

    }

    private async commitDecision(
        goal: Goal,
        facts: readonly TrajectoryEventDraft[],
        acceptedPatch: AcceptedMemoryPatchInput | undefined,
        control?: ExecutionControl,
        modelContextFrame?: ModelContextFrameForStage & {
            readonly executionUnitId?: string;
            readonly stepIndex?: number;
        },
        expectedStageKey?: string,
        options?: {
            readonly verifyLatest?: (latest: Goal | undefined) => void;
            readonly claimUncommittedFact?: (
                draft: TrajectoryEventDraft,
                event: Readonly<TrajectoryEvent>,
            ) => boolean;
        },
    ): Promise<Goal> {
        const terminalSessionState = goal.state.run.status === "failed" || goal.state.run.status === "cancelled";
        return withGoalMutationGate(this.store, goal.id, async () => {
            const result = await this.checkpointCommitter.commit(goal, {
                facts,
                ...(options?.claimUncommittedFact === undefined
                    ? {}
                    : { claimUncommittedFact: options.claimUncommittedFact }),
                ...(acceptedPatch === undefined ? {} : { acceptedPatch }),
                ...(terminalSessionState ? { sessionState: "caller" as const } : {}),
                prepare: (latest) => {
                    const latestForRun = latest?.state.run.id === goal.state.run.id
                        ? latest
                        : undefined;
                    if (expectedStageKey !== undefined
                        && latestForRun !== undefined
                        && stageRequestKey(latestForRun) !== expectedStageKey) {
                        throw new StaleStageRequestError(latestForRun);
                    }
                    if (latestForRun?.state.run.interruption?.status === "requested") {
                        throw new RunInterruptAcceptedError("Run Interrupt was accepted before the model checkpoint");
                    }
                    if (latestForRun !== undefined
                        && (latestForRun.state.run.steerInputs ?? []).some(input => input.status === "pending")) {
                        throw new PendingSteerAcceptedError();
                    }
                    options?.verifyLatest?.(latest);
                    if (!terminalSessionState || latest === undefined) return goal;
                    const latestSessionGoal = withLatestSessionState(goal, latest);
                    if (latestForRun === undefined) return latestSessionGoal;
                    const messageQueue = pauseQueuedMessagesForTerminalRun(
                        latestForRun.state.messageQueue,
                        goal.state.run,
                    );
                    return messageQueue === undefined
                        ? latestSessionGoal
                        : { ...latestSessionGoal, state: { ...latestSessionGoal.state, messageQueue } };
                },
                ...(control === undefined ? {} : { control }),
                ...(modelContextFrame === undefined ? {} : { modelContextFrame }),
            });
            this.publishCommittedEvents(result);
            this.publishCheckpointCommitted(result, facts);

            let nextHistStages = goal.state.historicalStages ?? [];
            let nextNotes = goal.state.notes ?? [];

            for (const fact of facts) {
                if (fact.eventType === "run_stage_accepted") {
                    const p = fact.payload as any;
                    const current = goal.state.run.currentStage;
                    if (current !== undefined && current.stageId === p.stageId) {
                        const acceptedItem: RunStageState = {
                            ...current,
                            revision: p.revision,
                            status: "accepted",
                            ...(p.summary !== undefined ? { summary: p.summary } : {}),
                            ...(goal.state.run.id !== undefined ? { runId: goal.state.run.id } : {}),
                        };
                        const filtered = nextHistStages.filter(s => !(s.stageId === acceptedItem.stageId && s.runId === acceptedItem.runId));
                        nextHistStages = [...filtered, acceptedItem];
                    }
                } else if (fact.eventType === "context_note_declared") {
                    const p = fact.payload as any;
                    const noteItem: RuntimeContextNote = {
                        noteId: p.noteId,
                        revision: p.revision,
                        category: p.category,
                        content: p.content,
                        ...(p.reason !== undefined ? { reason: p.reason } : {}),
                        ...(p.stageId !== undefined ? { stageId: p.stageId } : {}),
                        source: p.source,
                        ...(p.supersedesNoteId !== undefined ? { supersedesNoteId: p.supersedesNoteId } : {}),
                    };
                    const filtered = nextNotes.filter(n => n.noteId !== noteItem.noteId);
                    nextNotes = [...filtered, noteItem];
                }
            }

            const shouldSetHist = nextHistStages.length > 0 || goal.state.historicalStages !== undefined;
            const shouldSetNotes = nextNotes.length > 0 || goal.state.notes !== undefined;

            if (!shouldSetHist && !shouldSetNotes) {
                return result.goal;
            }

            return {
                ...result.goal,
                state: {
                    ...result.goal.state,
                    ...(shouldSetHist ? { historicalStages: Object.freeze(nextHistStages) } : {}),
                    ...(shouldSetNotes ? { notes: Object.freeze(nextNotes) } : {}),
                },
            };
        });
    }

    /**
     * 在提交草案前按固定上游规则校验正文。
     *
     * @remarks
     * 正文问题作为 Decide 阶段反馈返回，由模型修正后重试；校验依赖缺失以明确的
     * 执行失败结束，不写入文件或终态。
     */
    private async validateSpecDraftForStage(
        goal: Goal,
        decision: Extract<AgentDecision, { readonly kind: "submit_spec" }>,
        executionUnitId: string,
    ): Promise<void> {
        const checker = this.specDraftChecker;
        if (checker === undefined) {
            throw new RunnerExecutionError(
                "SPEC_WRITING_UNAVAILABLE",
                "Spec draft validation is not available in this Runtime composition",
                undefined,
                goal,
            );
        }
        let result: SpecDraftValidation;
        try {
            result = await checker.validate({ feature: decision.feature, content: decision.content });
        } catch (error) {
            if (error instanceof SpecDraftUnavailableError) {
                throw new RunnerExecutionError(
                    "SPEC_WRITING_UNAVAILABLE",
                    error.message,
                    undefined,
                    goal,
                );
            }
            throw error;
        }
        if (result.ok) return;
        throw new ModelStageFeedbackError(createRuntimeFeedback({
            goalId: goal.id,
            runId: goal.state.run.id,
            executionUnitId,
            stepOrdinal: goal.state.run.stepCount + 1,
            stage: "decide",
            origin: "decision_semantics",
            code: "SPEC_DRAFT_INVALID",
            attempt: 1,
            issues: result.issues.map((issue) => ({
                code: issue.code,
                path: ["result", "content"],
                message: issue.message,
            })),
            constraints: ["Correct the listed issues in the complete draft, then call system_submit_spec again."],
        }), "Spec draft violates the fixed upstream plan contract");
    }

    /**
     * 记录、发布并结算一次草案提交。
     *
     * @remarks
     * 正文与摘要先随 Snapshot 提交，再交给共用结算流程以不覆盖方式写入当前 Run；
     * 写入成功后在同一终态提交中写入 Run 完成、产物引用与上下文收尾。
     */
    private async settleSpecSubmission(
        goal: Goal,
        decision: Extract<AgentDecision, { readonly kind: "submit_spec" }>,
        executionUnitId: string,
        control?: ExecutionControl,
        supervision?: ExecutionSupervisor,
    ): Promise<
        | { readonly kind: "completed"; readonly goal: Goal }
        | { readonly kind: "failed"; readonly result: RunnerResult }
    > {
        const store = this.runSpecStore;
        if (store === undefined) {
            return {
                kind: "failed",
                result: await this.specWritingUnavailable(goal, control),
            };
        }
        const submissionId = executionUnitId;
        const digest = `sha256:${createHash("sha256").update(decision.content, "utf8").digest("hex")}`;
        const pending: PendingSpecSubmission = {
            submissionId,
            feature: decision.feature,
            content: decision.content,
            digest,
        };
        const recorded = await this.commitDecision(
            this.withRun(goal, { ...goal.state.run, pendingSpecSubmission: pending }),
            [{
                goalId: goal.id,
                runId: goal.state.run.id,
                phase: "executing",
                executionUnitId,
                eventType: "decision_received",
                payload: { type: "decision_received", decision },
            }],
            undefined,
            control,
        );
        return this.settlePendingSpecSubmission(store, recorded, pending, control, supervision);
    }

    /**
     * 重启后恢复一份已记录但未结算的草案提交。
     *
     * @remarks
     * 只按 Snapshot 中记录的身份和正文摘要认领文件；内容一致时复用原结果并提交终态，
     * 冲突时保留原文件并明确失败。首次提交与恢复共用同一结算流程。
     */
    private async resumePendingSpecSubmission(
        goal: Goal,
        control?: ExecutionControl,
        supervision?: ExecutionSupervisor,
    ): Promise<RunnerResult> {
        const pending = goal.state.run.pendingSpecSubmission;
        if (pending === undefined) {
            return { ok: true, state: goal.state.run };
        }
        const store = this.runSpecStore;
        if (store === undefined) {
            return this.specWritingUnavailable(goal, control);
        }
        const settled = await this.settlePendingSpecSubmission(store, goal, pending, control, supervision);
        return settled.kind === "failed"
            ? settled.result
            : { ok: true, state: settled.goal.state.run };
    }

    /** 发布或认领当前 Run 的草案，并在摘要一致时提交终态。 */
    private async settlePendingSpecSubmission(
        store: RunSpecStore,
        goal: Goal,
        pending: PendingSpecSubmission,
        control?: ExecutionControl,
        supervision?: ExecutionSupervisor,
    ): Promise<
        | { readonly kind: "completed"; readonly goal: Goal }
        | { readonly kind: "failed"; readonly result: RunnerResult }
    > {
        let published;
        try {
            published = await store.publish({
                goalId: goal.id,
                runId: goal.state.run.id,
                feature: pending.feature,
                content: pending.content,
            });
        } catch (error) {
            return {
                kind: "failed",
                result: await this.stopWithExecutionError(
                    this.withoutPendingSpecSubmission(goal),
                    new RunnerExecutionError(
                        error instanceof SpecDraftConflictError ? "SPEC_ARTIFACT_CONFLICT" : "TOOL_EXECUTION_ERROR",
                        error instanceof Error ? error.message : String(error),
                    ),
                    control,
                ),
            };
        }
        if (published.digest !== pending.digest) {
            return {
                kind: "failed",
                result: await this.stopWithExecutionError(
                    this.withoutPendingSpecSubmission(goal),
                    new RunnerExecutionError(
                        "SPEC_ARTIFACT_CONFLICT",
                        "The spec draft on disk does not match the recorded submission digest",
                    ),
                    control,
                ),
            };
        }
        return {
            kind: "completed",
            goal: await this.commitCompletedSpecDraft(goal, pending, published, control, supervision),
        };
    }

    /** 以共用终态提交写入产物引用并清理待发布记录。 */
    private async commitCompletedSpecDraft(
        goal: Goal,
        pending: PendingSpecSubmission,
        published: { readonly digest: string; readonly bytes: number },
        control?: ExecutionControl,
        supervision?: ExecutionSupervisor,
    ): Promise<Goal> {
        const { pendingSpecSubmission: _pending, ...run } = goal.state.run;
        const artifact: RunSpecArtifact = {
            submissionId: pending.submissionId,
            feature: pending.feature,
            digest: published.digest,
            bytes: published.bytes,
        };
        const summary = `Spec draft saved: ${pending.feature}.`;
        const terminalRun = this.applyTransition(run, {
            kind: "decision",
            decision: {
                kind: "complete",
                summary,
                evidenceSequences: [],
            },
        });
        const completedGoal = this.appendDecisionMessage(
            this.withRun(goal, { ...terminalRun, specArtifact: artifact }),
            { kind: "submit_spec", feature: pending.feature, content: pending.content },
            pending.submissionId,
        );
        const facts: TrajectoryEventDraft[] = [{
            goalId: goal.id,
            runId: goal.state.run.id,
            phase: "executing",
            executionUnitId: pending.submissionId,
            eventType: "run_completed",
            payload: { type: "run_completed", summary },
        }];
        const closed = this.contextEpochClosedFact(completedGoal, "run_completed");
        if (closed !== undefined) {
            facts.push({ ...closed, executionUnitId: pending.submissionId });
        }
        const claimUncommittedFact = (
            draft: TrajectoryEventDraft,
            event: Readonly<TrajectoryEvent>,
        ): boolean => draft.executionUnitId !== undefined
            && event.executionUnitId === draft.executionUnitId
            && event.eventType === draft.eventType;
        this.reportLifecycle(supervision, {
            kind: "BeforeTermination",
            goalId: goal.id,
            runId: goal.state.run.id,
            stepIndex: goal.state.run.stepCount + 1,
            outcome: "completed",
            reason: "run_completed",
        });
        const finalizedGoal = await this.attachTerminalFinalization(
            completedGoal,
            { reason: "spec_completed" },
            {
                workspaceEvidence: true,
                ...(control === undefined ? {} : { control }),
            },
        );
        try {
            return await this.commitDecision(finalizedGoal, facts, undefined, control, undefined, undefined, {
                claimUncommittedFact,
                verifyLatest: (latest) => this.verifySpecTerminalCommit(latest, goal, pending.submissionId),
            });
        } catch (error) {
            const verdict = await this.readCommittedSpecSubmission(finalizedGoal, pending.submissionId);
            if (verdict.status === "committed") return verdict.goal;
            throw error;
        }
    }

    /** 在终态提交的快照写入门禁内核对同一 Run、待提交身份与取消状态。 */
    private verifySpecTerminalCommit(
        latest: Goal | undefined,
        goal: Goal,
        submissionId: string,
    ): void {
        const latestRun = latest?.state.run;
        if (latestRun === undefined || latestRun.id !== goal.state.run.id) {
            throw new RunnerExecutionError(
                "SPEC_ARTIFACT_CONFLICT",
                "The current Run changed before the spec draft could be committed",
                undefined,
                goal,
            );
        }
        if (latestRun.interruption !== undefined) {
            throw new RunInterruptAcceptedError("Run Interrupt was accepted before the spec draft could be committed");
        }
        if (latestRun.status !== "running") {
            throw new RunnerExecutionError(
                "SPEC_ARTIFACT_CONFLICT",
                `The Run is ${latestRun.status} and cannot commit a spec draft`,
                undefined,
                goal,
            );
        }
        if (latestRun.pendingSpecSubmission?.submissionId !== submissionId) {
            throw new RunnerExecutionError(
                "SPEC_ARTIFACT_CONFLICT",
                "The recorded spec draft submission is no longer pending",
                undefined,
                goal,
            );
        }
    }

    /** 将缺少草案持久化依赖的 Spec Run 结算为明确的执行失败。 */
    private specWritingUnavailable(goal: Goal, control?: ExecutionControl): Promise<RunnerResult> {
        return this.stopWithExecutionError(
            this.withoutPendingSpecSubmission(goal),
            new RunnerExecutionError(
                "SPEC_WRITING_UNAVAILABLE",
                "Spec draft persistence is not available in this Runtime composition",
            ),
            control,
        );
    }

    /** 按 Run 身份与提交身份回读草案终态。 */
    private async readCommittedSpecSubmission(
        goal: Goal,
        submissionId: string,
    ): Promise<
        | { readonly status: "committed"; readonly goal: Goal }
        | { readonly status: "not-committed" }
        | { readonly status: "unknown" }
    > {
        let restored: Goal | undefined;
        try {
            restored = await this.store.restore(goal.id);
        } catch {
            return { status: "unknown" };
        }
        if (restored === undefined) return { status: "unknown" };
        if (restored.state.run.id !== goal.state.run.id) return { status: "unknown" };
        const artifact = restored.state.run.specArtifact;
        if (restored.state.run.status === "completed" && artifact?.submissionId === submissionId) {
            return { status: "committed", goal: restored };
        }
        return { status: "not-committed" };
    }

    /** 从 Run 状态中移除未结算草案指针。 */
    private withoutPendingSpecSubmission(goal: Goal): Goal {
        const { pendingSpecSubmission: _pending, ...run } = goal.state.run;
        return this.withRun(goal, run);
    }

    private async commitToolProgressPreservingSteers(
        goal: Goal,
        facts: readonly TrajectoryEventDraft[],
        control?: ExecutionControl,
    ): Promise<TrajectoryCheckpointCommitResult> {
        const committed = await this.checkpointCommitter.commit(goal, {
            facts,
            prepare: (latest) => {
                const latestForRun = latest?.state.run.id === goal.state.run.id
                    ? latest
                    : undefined;
                if (latestForRun?.state.run.interruption?.status === "requested") {
                    throw new RunInterruptAcceptedError("Run Interrupt was accepted before a new Tool attempt");
                }
                const steerInputs = latestForRun?.state.run.steerInputs;
                return steerInputs === undefined
                    ? goal
                    : this.withRun(goal, { ...goal.state.run, steerInputs });
            },
            ...(control === undefined ? {} : { control }),
        });
        this.publishCommittedEvents(committed);
        this.publishCheckpointCommitted(committed, facts);
        if (goal.state.historicalStages === undefined && goal.state.notes === undefined) {
            return committed;
        }
        const nextState: GoalState = {
            ...committed.goal.state,
            ...(goal.state.historicalStages !== undefined ? { historicalStages: goal.state.historicalStages } : {}),
            ...(goal.state.notes !== undefined ? { notes: goal.state.notes } : {}),
        };
        return {
            ...committed,
            goal: {
                ...committed.goal,
                state: nextState,
            },
        };
    }

    private async applyPendingSteers(goal: Goal, control?: ExecutionControl): Promise<Goal> {
        return withGoalMutationGate(this.store, goal.id, async (): Promise<Goal> => {
            const latest = await this.restore({ goalId: goal.id, runId: goal.state.run.id }, control);
            if (latest === undefined || latest.state.run.status !== "running") return latest ?? goal;
            const pending = (latest.state.run.steerInputs ?? []).filter(
                (input): input is Extract<RunSteerInput, { readonly status: "pending" }> => input.status === "pending",
            );
            if (pending.length === 0) {
                if (goal.state.historicalStages === undefined && goal.state.notes === undefined) {
                    return latest;
                }
                const nextState: GoalState = {
                    ...latest.state,
                    ...(goal.state.historicalStages !== undefined ? { historicalStages: goal.state.historicalStages } : {}),
                    ...(goal.state.notes !== undefined ? { notes: goal.state.notes } : {}),
                };
                return {
                    ...latest,
                    state: nextState,
                };
            }
            let messages = latest.state.messages;
            const steerInputs = [...(latest.state.run.steerInputs ?? [])];
            const facts: TrajectoryEventDraft[] = [];
            const appliedPositions = new Map<string, number>();
            for (const input of pending) {
                const messageIndex = messages.length;
                const appended = appendGoalMessage({
                    ...latest,
                    state: { ...latest.state, messages },
                }, {
                    role: "user",
                    content: input.content,
                    runId: latest.state.run.id,
                    source: { kind: "user_input", inputId: input.messageId },
                });
                messages = appended.goal.state.messages;
                appliedPositions.set(input.messageId, messageIndex);
                const index = steerInputs.findIndex(item => item.messageId === input.messageId);
                steerInputs[index] = { messageId: input.messageId, status: "applied", messageIndex };
                facts.push({
                    goalId: latest.id,
                    runId: latest.state.run.id,
                    phase: "executing",
                    eventType: "steer_input_applied",
                    payload: { type: "steer_input_applied", messageId: input.messageId, messageIndex },
                });
            }
            // 统一账本同步标记为已应用；没有账本条目的旧路径不凭空创建收据。
            const inputLedger = applyPendingSessionInputs(
                latest.state.inputLedger,
                [...appliedPositions].map(([inputId, messageIndex]) => ({
                    inputId,
                    appliedRunId: latest.state.run.id,
                    messageIndex,
                })),
            );
            const nextState: GoalState = {
                ...latest.state,
                messages,
                ...(inputLedger === undefined ? {} : { inputLedger }),
                ...(goal.state.historicalStages !== undefined ? { historicalStages: goal.state.historicalStages } : {}),
                ...(goal.state.notes !== undefined ? { notes: goal.state.notes } : {}),
                run: (() => {
                    const {
                        pendingThink: _pendingThink,
                        pendingModelRepair: _pendingModelRepair,
                        ...runWithoutStaleStage
                    } = latest.state.run;
                    return { ...runWithoutStaleStage, steerInputs };
                })(),
            };
            const nextGoal: Goal = {
                ...latest,
                state: nextState,
            };
            const committed = await this.checkpointCommitter.commit(nextGoal, {
                facts,
                sessionState: "caller",
                ...(control === undefined ? {} : { control }),
            });
            this.publishCommittedEvents(committed);
            this.publishCheckpointCommitted(committed, facts);
            const finalState: GoalState = {
                ...committed.goal.state,
                ...(goal.state.historicalStages !== undefined ? { historicalStages: goal.state.historicalStages } : {}),
                ...(goal.state.notes !== undefined ? { notes: goal.state.notes } : {}),
            };
            return {
                ...committed.goal,
                state: finalState,
            };
        });
    }

    private async commitStageCheckpoint(
        goal: Goal,
        facts: readonly TrajectoryEventDraft[],
        control: ExecutionControl | undefined,
        modelContextFrame?: ModelContextFrameForStage & {
            readonly executionUnitId?: string;
            readonly stepIndex?: number;
        },
        expectedStageKey?: string,
    ): Promise<Goal> {
        try {
            if (this.trajectoryStore === undefined
                && facts.some((fact) => fact.eventType === "think_requested")) {
                throw new TrajectoryAppendError("Think checkpoints require an enabled Trajectory sink");
            }
            return await this.commitDecision(
                goal,
                facts,
                undefined,
                control,
                modelContextFrame,
                expectedStageKey,
            );
        } catch (error) {
            if (isExecutionAbortedError(error)) throw error;
            if (error instanceof StaleStageRequestError) throw error;
            throw new StageCheckpointFailure(error);
        }
    }

    private async appendRepairAttempt(
        goal: Goal,
        input: StepExecutionInput,
        stage: ModelContextStage,
        inputBoundary: PendingThink["inputBoundary"],
        thinkRequestId: string | undefined,
        feedback: RuntimeFeedback | undefined,
        control?: ExecutionControl,
    ): Promise<{ readonly goal: Goal; readonly pending: PendingModelRepair }> {
        const previous = goal.state.run.pendingModelRepair;
        if (previous !== undefined && (
            previous.goalId !== goal.id
            || previous.runId !== goal.state.run.id
            || previous.stepOrdinal !== goal.state.run.stepCount + 1
            || previous.executionUnitId !== input.executionUnitId
            || previous.stage !== stage
            || previous.inputBoundary !== inputBoundary
            || previous.thinkRequestId !== thinkRequestId
        )) {
            throw new RunnerExecutionError("INVALID_AGENT_DECISION", "Pending model repair identity does not match the current stage");
        }
        const isContinuation = previous?.latestFailureClass === "non_advancing";
        const attempt = isContinuation ? (previous?.attemptsStarted ?? 0) : (previous?.attemptsStarted ?? 0) + 1;
        const continuationAttempt = isContinuation ? (previous?.continuationsStarted ?? 0) + 1 : (previous?.continuationsStarted ?? 0);
        if (feedback?.code === MODEL_OUTPUT_TRUNCATED && (attempt !== feedback.attempt + 1 || continuationAttempt !== 0)) {
            throw new RunnerExecutionError("INVALID_AGENT_DECISION", "Cannot replay a model output limit correction");
        }
        if (attempt > 3 || continuationAttempt > 3) {
            throw new RunnerExecutionError("INVALID_AGENT_DECISION",
                isContinuation
                    ? "Model output continuation exhausted after three calls"
                    : "Model output correction exhausted after three calls");
        }
        if (this.trajectoryStore === undefined) {
            throw new RunnerExecutionError("INVALID_AGENT_DECISION", "Model output correction requires a Trajectory store");
        }
        // 恢复可重复使用旧反馈，续写可沿用尝试序号。只有紧接上次协议拒绝的调用是输出纠错。
        const outputRetry = previous?.latestFailureClass === "protocol"
            && previous.latestFeedbackEventId !== undefined
            && feedback !== undefined && !isNonAdvancingFeedback(feedback)
            && feedback.attempt === previous.attemptsStarted
            ? { feedbackEventId: previous.latestFeedbackEventId, code: feedback.code }
            : undefined;
        const draft: TrajectoryEventDraft = {
            goalId: goal.id,
            runId: goal.state.run.id,
            phase: "executing",
            ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
            stepIndex: goal.state.run.stepCount + 1,
            eventType: "model_repair_attempt_started",
            payload: {
                type: "model_repair_attempt_started",
                stage,
                attempt,
                ...(outputRetry === undefined ? {} : { outputRetry }),
                inputBoundary,
                ...(thinkRequestId === undefined ? {} : { thinkRequestId }),
            },
        };
        const event = await this.checkpointCommitter.append(draft, control);
        if (event?.eventType !== "model_repair_attempt_started") {
            throw new TrajectoryAppendError("Model repair attempts require an enabled Trajectory sink");
        }
        const pending: PendingModelRepair = {
            goalId: goal.id,
            runId: goal.state.run.id,
            stepOrdinal: goal.state.run.stepCount + 1,
            executionUnitId: input.executionUnitId ?? "unbound",
            stage,
            inputBoundary,
            attemptsStarted: attempt,
            ...(continuationAttempt === 0 ? {} : { continuationsStarted: continuationAttempt }),
            ...(previous?.latestFailureClass === undefined ? {} : { latestFailureClass: previous.latestFailureClass }),
            latestAttemptEventId: event.eventId,
            ...(previous?.latestFeedbackEventId === undefined
                ? {}
                : { latestFeedbackEventId: previous.latestFeedbackEventId }),
            ...(thinkRequestId === undefined ? {} : { thinkRequestId }),
        };
        const nextGoal = this.withRun(goal, {
            ...goal.state.run,
            pendingModelRepair: pending,
        });
        const savedGoal = await this.commitStageCheckpoint(nextGoal, [], control);
        const committed = { goal: savedGoal, events: [event] };
        this.publishCommittedEvents(committed);
        this.publishCheckpointCommitted(committed, [draft]);
        return { goal: savedGoal, pending };
    }

    private async appendRepairFeedback(
        goal: Goal,
        pending: PendingModelRepair,
        feedback: RuntimeFeedback,
        control?: ExecutionControl,
    ): Promise<Goal> {
        const draft: TrajectoryEventDraft = {
            goalId: goal.id,
            runId: goal.state.run.id,
            phase: "executing",
            executionUnitId: pending.executionUnitId,
            stepIndex: pending.stepOrdinal,
            eventType: "model_repair_feedback_recorded",
            payload: {
                type: "model_repair_feedback_recorded",
                stage: pending.stage,
                attempt: feedback.attempt,
                feedback,
            },
        };
        const event = await this.checkpointCommitter.append(draft, control);
        if (event?.eventType !== "model_repair_feedback_recorded") {
            throw new TrajectoryAppendError("Model repair feedback requires an enabled Trajectory sink");
        }
        const nextPending: PendingModelRepair = {
            ...pending,
            latestFeedbackEventId: event.eventId,
            latestFailureClass: isNonAdvancingFeedback(feedback) ? "non_advancing" : "protocol",
        };
        const nextGoal = this.withRun(goal, {
            ...goal.state.run,
            pendingModelRepair: nextPending,
        });
        const savedGoal = await this.commitStageCheckpoint(nextGoal, [], control);
        const committed = { goal: savedGoal, events: [event] };
        this.publishCommittedEvents(committed);
        this.publishCheckpointCommitted(committed, [draft]);
        return savedGoal;
    }

    private async readRepairFeedback(
        goal: Goal,
        pending: PendingModelRepair | undefined,
        control?: ExecutionControl,
    ): Promise<RuntimeFeedback | undefined> {
        if (pending?.latestFeedbackEventId === undefined) return undefined;
        if (this.trajectoryStore === undefined) {
            throw new RunnerExecutionError("INVALID_AGENT_DECISION", "Cannot restore model repair feedback without Trajectory");
        }
        const result = await this.recoveryReader.readTrajectory(
            { goalId: goal.id, runId: goal.state.run.id },
            trajectoryVisibility(goal, goal.state.run.id),
            control,
        );
        const matches = result.committed.filter((event) =>
            event.eventType === "model_repair_feedback_recorded"
            && event.eventId === pending.latestFeedbackEventId,
        );
        if (matches.length !== 1) {
            throw new RunnerExecutionError("INVALID_AGENT_DECISION", "Pending model repair feedback is missing or duplicated");
        }
        const event = matches[0]!;
        if (event.eventType !== "model_repair_feedback_recorded"
            || event.goalId !== goal.id
            || event.runId !== goal.state.run.id
            || event.executionUnitId !== pending.executionUnitId
            || event.stepIndex !== pending.stepOrdinal
            || event.payload.stage !== pending.stage
            || event.payload.feedback.goalId !== goal.id
            || event.payload.feedback.runId !== goal.state.run.id
            || event.payload.feedback.executionUnitId !== pending.executionUnitId
            || event.payload.feedback.stepOrdinal !== pending.stepOrdinal
            || event.payload.feedback.stage !== pending.stage) {
            throw new RunnerExecutionError("INVALID_AGENT_DECISION", "Pending model repair feedback identity is invalid");
        }
        throwIfAborted(control);
        return event.payload.feedback;
    }

    /**
     * 计算暂存队首后应写入的批次指针。
     *
     * @param goal - 暂存前的 Goal，用于读取当前队列。
     * @param batch - 本次 Decide 新建的批次剩余项；来自队列时省略。
     * @param consumedFromBatch - 队首是否取自既有队列。
     * @returns 应合并进 run 状态的批次补丁；队列为空时显式清空。
     * @remarks
     * 指针与 `pendingAction` 在同一次提交写入，避免"Action 已暂存但队列未推进"导致恢复后重放。
     * @example
     * ```ts
     * Object.assign(stagedRun, runner.pendingBatchPatch(goal, undefined, true));
     * ```
     */
    private pendingBatchPatch(
        goal: Goal,
        batch: PendingActionBatch | undefined,
        consumedFromBatch: boolean,
    ): { readonly pendingActionBatch?: PendingActionBatch | undefined } {
        const current = goal.state.run.pendingActionBatch;
        const next = batch !== undefined
            ? batch.remaining
            : consumedFromBatch && current !== undefined
                ? current.remaining.slice(1)
                : undefined;
        if (next === undefined) return {};
        if (next.length === 0) return { pendingActionBatch: undefined };
        const batchId = current?.batchId ?? batch?.batchId ?? "batch";
        return { pendingActionBatch: { batchId, remaining: next } };
    }

    /**
     * 提交零调用且正文非空的 Assistant 消息。
     *
     * @remarks
     * 该消息只作为 Goal 消息持久化：不推进 Step、不执行 Tool、不构成完成语义。
     * 调用方在提交后按"不推进类决策"抛出反馈，让 Decide 在同 stage 的有界修复链内继续。
     *
     * @param goal - 当前已提交的 Goal。
     * @param result - Executor 返回的 assistant_message 结果。
     * @param executionUnitId - 当前执行单元标识；缺省时不写入事件归属。
     * @param control - 共享取消控制；提交过程中止时抛出。
     * @returns 含新消息的已提交 Goal。
     * @throws 提交失败或取消时抛出。
     * @example
     * ```ts
     * const committed = await runner.commitAssistantMessage(goal, result, "exec-1");
     * ```
     */
    private async commitAssistantMessage(
        goal: Goal,
        result: Extract<DecideStageResult, { readonly kind: "assistant_message" }>,
        executionUnitId: string,
        control?: ExecutionControl,
    ): Promise<Goal> {
        const modelCallId = result.modelCallId ?? result.modelContextFrame?.modelCallId;
        const nextGoal: Goal = appendGoalMessage(goal, {
            role: "assistant",
            content: result.text,
            runId: goal.state.run.id,
            purpose: "process",
            profileId: goal.definition.profile.id,
            source: modelCallId === undefined
                ? createStageOutputSource(executionUnitId, 0)
                : createModelTextSource(modelCallId, 0),
        }).goal;
        const committed = await this.checkpointCommitter.commit(
            nextGoal,
            { facts: [], ...(control === undefined ? {} : { control }) },
        );
        this.publishCommittedEvents(committed);
        return committed.goal;
    }

    /**
     * 把混合工具响应中的公开正文块按块顺序追加为过程消息。
     *
     * @remarks
     * 每条正文保留原块下标与模型调用来源；空白块不产生消息。追加只改变内存中的
     * Goal，调用方在随后的决策或修复反馈提交边界保存。未成功解码的响应不由此方法处理。
     *
     * @param goal - 当前已提交的 Goal。
     * @param blocks - 本次已解码响应中的公开正文块。
     * @param modelCallId - 产生该正文的模型调用身份；缺省时不虚构模型调用。
     * @param executionUnitId - 当前执行单元身份；仅在没有模型调用身份时作为来源。
     * @returns 含过程消息的新 Goal；不修改输入对象。
     */
    private appendProcessTextMessages(
        goal: Goal,
        blocks: readonly PublicTextBlock[],
        modelCallId: string | undefined,
        executionUnitId: string,
    ): Goal {
        let next = goal;
        for (const block of blocks) {
            if (block.text.trim().length === 0) continue;
            next = appendGoalMessage(next, {
                role: "assistant",
                content: block.text,
                runId: goal.state.run.id,
                purpose: "process",
                profileId: goal.definition.profile.id,
                source: modelCallId === undefined
                    ? createStageOutputSource(executionUnitId, block.index)
                    : createModelTextSource(modelCallId, block.index),
            }).goal;
        }
        return next;
    }

    private finalizeModelTextAnswer(
        goal: Goal,
        blocks: readonly PublicTextBlock[],
        modelCallId: string | undefined,
        executionUnitId: string,
        summary: string,
    ): { readonly goal: Goal; readonly source: GoalMessageSource } {
        const blockIndex = blocks[0]?.index ?? 0;
        const source = modelCallId === undefined
            ? createStageOutputSource(executionUnitId, blockIndex)
            : createModelTextSource(modelCallId, blockIndex);
        const existing = findGoalMessageBySource(goal.state.messages, source);
        if (existing !== undefined && existing.role === "assistant") {
            const promoted = { ...existing, content: summary, purpose: "answer" as const };
            const messages = goal.state.messages
                .filter((message) => !(message.role === "assistant"
                    && message.runId === goal.state.run.id
                    && message.purpose === "process"
                    && message.source.kind === "model_text"
                    && modelCallId !== undefined
                    && message.source.modelCallId === modelCallId
                    && message.messageId !== existing.messageId))
                .map((message) => message.messageId === existing.messageId ? promoted : message);
            return {
                goal: { ...goal, state: { ...goal.state, messages } },
                source: promoted.source,
            };
        }

        let next = goal;
        if (modelCallId !== undefined) {
            next = {
                ...next,
                state: {
                    ...next.state,
                    messages: next.state.messages.filter((message) => !(message.role === "assistant"
                        && message.runId === goal.state.run.id
                        && message.purpose === "process"
                        && message.source.kind === "model_text"
                        && message.source.modelCallId === modelCallId)),
                },
            };
        }
        const appended = appendGoalMessage(next, {
            role: "assistant",
            content: summary,
            runId: goal.state.run.id,
            purpose: "answer",
            profileId: goal.definition.profile.id,
            source,
        });
        return { goal: appended.goal, source: appended.message.source };
    }

    /** 移除指定模型调用已提交的未完成过程正文，避免截断或重试重复或误当终答。 */
    private discardPartialModelText(goal: Goal, modelCallId: string): Goal {
        const messages = goal.state.messages.filter(message => !(message.role === "assistant"
            && message.purpose === "process" && message.runId === goal.state.run.id
            && message.source.kind === "model_text" && message.source.modelCallId === modelCallId));
        if (messages.length === goal.state.messages.length) return goal;
        return { ...goal, state: { ...goal.state, messages } };
    }

    private async persistStreamedTextDelta(
        goal: Goal,
        delta: { readonly modelCallId: string; readonly blockIndex: number; readonly startOffset: number; readonly text: string },
        control?: ExecutionControl,
    ): Promise<Goal> {
        if (delta.text.length === 0) return goal;
        const appended = appendGoalMessageTextDelta(goal, {
            runId: goal.state.run.id,
            modelCallId: delta.modelCallId,
            blockIndex: delta.blockIndex,
            startOffset: delta.startOffset,
            text: delta.text,
            profileId: goal.definition.profile.id,
        });
        if (appended.goal === goal) return goal;
        return this.commitDecision(appended.goal, [], undefined, control);
    }

    private async executeRepairableModelStage<T, U>(
        goal: Goal,
        input: StepExecutionInput,
        stage: ModelContextStage,
        inputBoundary: PendingThink["inputBoundary"],
        thinkRequestId: string | undefined,
        operation: (
            goal: Goal,
            feedback: RuntimeFeedback | undefined,
            persistStreamedText: NonNullable<StepExecutionInput["persistStreamedText"]>,
            meter: ModelRequestMeter,
        ) => Promise<T>,
        validate: (goal: Goal, value: T) => U | Promise<U>,
        control?: ExecutionControl,
        preserveRejectedText?: (goal: Goal, value: T) => Goal,
        supervision?: ExecutionSupervisor,
    ): Promise<{ readonly goal: Goal; readonly result: U }> {
        const activeSupervision = supervision ?? this.createSupervisor();
        let currentGoal = goal;
        let pending = currentGoal.state.run.pendingModelRepair;
        if (pending !== undefined && pending.stage !== stage) {
            throw new RunnerExecutionError("INVALID_AGENT_DECISION", "Pending model repair stage does not match the requested stage");
        }
        let feedback = await this.readRepairFeedback(currentGoal, pending, control);
        // 同一阶段的连续模型调用最多消耗一次超窗整理，避免反复压缩退化为无界重试。
        let contextRecoveryUsed = false;
        let requestRecovering = feedback !== undefined;
        const persistStreamedText: NonNullable<StepExecutionInput["persistStreamedText"]> = async (delta) => {
            currentGoal = await this.persistStreamedTextDelta(currentGoal, delta, control);
        };
        const stageContextOptions = (recovery: boolean) => ({
            ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
            stage,
            ...(input.progress === undefined ? {} : { progress: input.progress }),
            recovery,
        } as const);
        const requestMeter: ModelRequestMeter = {
            admit: async () => {
                currentGoal = await this.admitModelRequest(currentGoal, control);
            },
            admitRequest: async (): Promise<ModelRequestGrant> => {
                const granted = await this.grantModelRequest(currentGoal, {
                    ...(input.progress === undefined ? {} : { progress: input.progress }),
                    supervision: activeSupervision,
                    recovery: requestRecovering,
                    minimumRequests: 1,
                }, control);
                currentGoal = granted.goal;
                return granted.allocation.availableGenerationTimeMs === undefined
                    ? {}
                    : { deadlineMs: granted.allocation.availableGenerationTimeMs };
            },
            recordDuration: (durationMs) => {
                this.recordModelRequestDuration(currentGoal, durationMs);
            },
        };
        while (true) {
            throwIfAborted(control);
            const queuedBatch = stage === "decide"
                && currentGoal.state.run.pendingAction === undefined
                && currentGoal.state.run.pendingActionBatch?.remaining[0] !== undefined;
            if (queuedBatch) {
                // 已接受的队列项只结算工具结果，不生成新的模型尝试或纠错记录。
                const value = await operation(currentGoal, undefined, persistStreamedText, requestMeter);
                return { goal: currentGoal, result: await validate(currentGoal, value) };
            }
            const requestBudget = this.generationBudgetAllocation(currentGoal, {
                ...(input.progress === undefined ? {} : { progress: input.progress }),
                supervision: activeSupervision,
                recovery: requestRecovering,
                minimumRequests: 1,
            });
            if (requestBudget.admission.kind === "deny") {
                throw new StageExecutionFailure(
                    new ExecutionBudgetExhaustedError(generationBudgetStopReason(requestBudget.admission.reason)),
                    currentGoal,
                );
            }
            const budget = this.executionBudgetSnapshot(currentGoal);
            if (budget.prioritizeVerification) {
                await this.superviseOrThrow(activeSupervision, {
                    kind: "BudgetPressure",
                    goalId: currentGoal.id,
                    runId: currentGoal.state.run.id,
                    stepIndex: currentGoal.state.run.stepCount + 1,
                    ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
                    ...(budget.remainingSteps === undefined ? {} : { remainingSteps: budget.remainingSteps }),
                    ...(budget.remainingModelRequests === undefined ? {} : { remainingModelRequests: budget.remainingModelRequests }),
                    ...(budget.remainingTimeMs === undefined ? {} : { remainingTimeMs: budget.remainingTimeMs }),
                    ...(budget.estimatedRemainingRequests === undefined ? {} : { estimatedRemainingRequests: budget.estimatedRemainingRequests }),
                    prioritizeVerification: budget.prioritizeVerification,
                }, currentGoal, stageContextOptions(requestRecovering), control);
            }
            await this.superviseOrThrow(activeSupervision, {
                kind: "BeforeModelRequest",
                goalId: currentGoal.id,
                runId: currentGoal.state.run.id,
                stepIndex: currentGoal.state.run.stepCount + 1,
                ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
                stage,
                repair: feedback !== undefined,
            }, currentGoal, stageContextOptions(requestRecovering), control);
            const started = await this.appendRepairAttempt(
                currentGoal,
                input,
                stage,
                inputBoundary,
                thinkRequestId,
                feedback,
                control,
            );
            currentGoal = started.goal;
            pending = started.pending;
            const requestAttempt = started.pending.attemptsStarted;
            let rejectedValue: { readonly value: T } | undefined;
            const correctingTruncation = feedback?.code === MODEL_OUTPUT_TRUNCATED;
            const previousTruncationTermination = correctingTruncation && feedback !== undefined
                ? classifyTruncationTermination(readModelOutputTruncationKind(feedback))
                : undefined;
            try {
                const requestStartedAt = performance.now();
                let value: T;
                try {
                    // 这次纠错只发一次请求，不叠加网络退避重试或超窗重发。
                    value = correctingTruncation
                        ? await operation(currentGoal, feedback, persistStreamedText, requestMeter)
                        : await this.executeModelStage(
                            async () => {
                                try {
                                    return await operation(currentGoal, feedback, persistStreamedText, requestMeter);
                                } catch (error) {
                                    if (!(error instanceof ContextWindowRejectedError)) throw error;
                                    if (contextRecoveryUsed) throw this.contextWindowExceeded(currentGoal);
                                    contextRecoveryUsed = true;
                                    requestRecovering = true;
                                    await this.superviseOrThrow(activeSupervision, {
                                        kind: "ModelRequestFailed",
                                        goalId: currentGoal.id,
                                        runId: currentGoal.state.run.id,
                                        stepIndex: currentGoal.state.run.stepCount + 1,
                                        ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
                                        stage,
                                        attempt: requestAttempt,
                                        failureKind: "context_window",
                                        ...(error.status === undefined ? {} : { status: error.status }),
                                        willRetry: true,
                                        durationMs: Math.max(0, Math.round(performance.now() - requestStartedAt)),
                                    }, currentGoal, stageContextOptions(true), control);
                                    const recovery = await this.recoverContextWindow(currentGoal, control, {
                                        ...(input.progress === undefined ? {} : { progress: input.progress }),
                                        supervision: activeSupervision,
                                    });
                                    currentGoal = recovery.goal;
                                    if (recovery.compacted === undefined) {
                                        throw new RunnerExecutionError(
                                            "CONTEXT_WINDOW_RECOVERY_FAILED",
                                            "Provider rejected the request because it exceeds the context window, and the working window could not be compacted",
                                            undefined,
                                            currentGoal,
                                        );
                                    }
                                    currentGoal = recovery.compacted;
                                    await this.superviseOrThrow(activeSupervision, {
                                        kind: "BeforeModelRequest",
                                        goalId: currentGoal.id,
                                        runId: currentGoal.state.run.id,
                                        stepIndex: currentGoal.state.run.stepCount + 1,
                                        ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
                                        stage,
                                        repair: feedback !== undefined,
                                    }, currentGoal, stageContextOptions(true), control);
                                    try {
                                        return await operation(currentGoal, feedback, persistStreamedText, requestMeter);
                                    } catch (retryError) {
                                        if (retryError instanceof ContextWindowRejectedError) {
                                            await this.superviseOrThrow(activeSupervision, {
                                                kind: "ModelRequestFailed",
                                                goalId: currentGoal.id,
                                                runId: currentGoal.state.run.id,
                                                stepIndex: currentGoal.state.run.stepCount + 1,
                                                ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
                                                stage,
                                                attempt: requestAttempt,
                                                failureKind: "context_window",
                                                ...(retryError.status === undefined ? {} : { status: retryError.status }),
                                                willRetry: false,
                                            }, currentGoal, stageContextOptions(true), control);
                                            throw this.contextWindowExceeded(currentGoal);
                                        }
                                        throw retryError;
                                    }
                                }
                            },
                            control,
                            async (attempt, error, willRetry, durationMs) => {
                                requestRecovering = true;
                                currentGoal = await this.recordModelRequestFailure(
                                    currentGoal,
                                    input,
                                    stage,
                                    attempt,
                                    error,
                                    control,
                                    activeSupervision,
                                    willRetry,
                                    durationMs,
                                );
                            },
                            async () => {
                                const failedGeneration = activeSupervision.currentGeneration;
                                if (failedGeneration?.modelCallId !== undefined
                                    && failedGeneration.termination === "request_failed") {
                                    const outputObserved = failedGeneration.reasoningStartedAt !== undefined
                                        || failedGeneration.visibleTextStartedAt !== undefined
                                        || failedGeneration.toolArgumentsStartedAt !== undefined;
                                    const partialTextPersisted = currentGoal.state.messages.some(message =>
                                        message.role === "assistant"
                                        && message.purpose === "process"
                                        && message.runId === currentGoal.state.run.id
                                        && message.source.kind === "model_text"
                                        && message.source.modelCallId === failedGeneration.modelCallId);
                                    const replay = classifyGenerationReplayability({
                                        termination: "request_failed",
                                        outputObserved,
                                        partialTextPersisted,
                                    });
                                    if (replay.replayability === "cleanup_then_replay") {
                                        currentGoal = this.discardPartialModelText(currentGoal, failedGeneration.modelCallId);
                                    }
                                }
                                this.assertModelRequestBudget(currentGoal, 1, control);
                                await this.superviseOrThrow(activeSupervision, {
                                    kind: "BeforeModelRequest",
                                    goalId: currentGoal.id,
                                    runId: currentGoal.state.run.id,
                                    stepIndex: currentGoal.state.run.stepCount + 1,
                                    ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
                                    stage,
                                    repair: feedback !== undefined,
                                }, currentGoal, stageContextOptions(true), control);
                            },
                            () => {
                                const allocation = this.generationBudgetAllocation(currentGoal, {
                                    ...(input.progress === undefined ? {} : { progress: input.progress }),
                                    supervision: activeSupervision,
                                    recovery: true,
                                    minimumRequests: 1,
                                });
                                return allocation.admission.kind === "admit"
                                    ? { retry: true as const }
                                    : {
                                        retry: false as const,
                                        error: new ExecutionBudgetExhaustedError(
                                            generationBudgetStopReason(allocation.admission.reason),
                                        ),
                                    };
                            },
                        );
                } catch (error) {
                    if (control?.signal?.aborted) throwIfAborted(control);
                    if (isExecutionAbortedError(error)) throw error;
                    if (error instanceof ExecutionBudgetExhaustedError) throw error;
                    if (error instanceof SupervisionStopError
                        || error instanceof ModelStageFeedbackError
                        || error instanceof ModelRequestRetriesExhaustedError
                        || error instanceof RunnerExecutionError
                        || error instanceof TrajectoryAppendError
                        || error instanceof TrajectoryCommitMarkerError
                        || error instanceof StageCheckpointFailure
                        || error instanceof StaleStageRequestError) {
                        throw error;
                    }
                    if (isModelRequestDeadlineError(error)) {
                        const allocation = this.generationBudgetAllocation(currentGoal, {
                            ...(input.progress === undefined ? {} : { progress: input.progress }),
                            supervision: activeSupervision,
                            recovery: true,
                        });
                        await this.superviseOrThrow(activeSupervision, {
                            kind: "ModelRequestFailed",
                            goalId: currentGoal.id,
                            runId: currentGoal.state.run.id,
                            stepIndex: currentGoal.state.run.stepCount + 1,
                            ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
                            stage,
                            attempt: requestAttempt,
                            failureKind: "timeout",
                            reason: "timeout",
                            willRetry: false,
                            durationMs: Math.max(0, Math.round(performance.now() - requestStartedAt)),
                        }, currentGoal, stageContextOptions(true), control);
                        if (allocation.admission.kind === "deny") {
                            throw new ExecutionBudgetExhaustedError(
                                generationBudgetStopReason(allocation.admission.reason),
                            );
                        }
                        throw error;
                    }
                    const failureKind = error instanceof ContextWindowRejectedError
                        ? "context_window"
                        : error instanceof ModelRequestFailure
                            ? "request_failure"
                            : "unknown";
                    await this.superviseOrThrow(activeSupervision, {
                        kind: "ModelRequestFailed",
                        goalId: currentGoal.id,
                        runId: currentGoal.state.run.id,
                        stepIndex: currentGoal.state.run.stepCount + 1,
                        ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
                        stage,
                        attempt: requestAttempt,
                        failureKind,
                        ...(error instanceof ContextWindowRejectedError && error.status !== undefined ? { status: error.status } : {}),
                        willRetry: false,
                        durationMs: Math.max(0, Math.round(performance.now() - requestStartedAt)),
                    }, currentGoal, stageContextOptions(requestRecovering), control);
                    throw error;
                }
                // 模型调用可能在用户中断已经落下后才返回；提交任何事实前必须再次观察取消。
                throwIfAborted(control);
                const modelCallId = modelCallIdFromStageValue(value);
                await this.superviseOrThrow(activeSupervision, {
                    kind: "AfterModelResponse",
                    goalId: currentGoal.id,
                    runId: currentGoal.state.run.id,
                    stepIndex: currentGoal.state.run.stepCount + 1,
                    ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
                    stage,
                    ...(modelCallId === undefined ? {} : { modelCallId }),
                    repair: feedback !== undefined,
                    durationMs: Math.max(0, Math.round(performance.now() - requestStartedAt)),
                }, currentGoal, stageContextOptions(requestRecovering), control);
                let result: U;
                try {
                    result = await this.executeModelStage(
                        async () => validate(currentGoal, value),
                        control,
                        async (attempt, error, _willRetry, durationMs) => {
                            currentGoal = await this.recordModelRequestFailure(
                                currentGoal,
                                input,
                                stage,
                                attempt,
                                error,
                                control,
                                activeSupervision,
                                attempt < MAX_MODEL_REQUEST_ATTEMPTS,
                                durationMs,
                            );
                        },
                    );
                } catch (error) {
                    if (error instanceof ModelStageFeedbackError) rejectedValue = { value };
                    throw error;
                }
                throwIfAborted(control);
                return { goal: currentGoal, result };
            } catch (error) {
                if (control?.signal?.aborted) throwIfAborted(control);
                if (isExecutionAbortedError(error)) throw error;
                if (error instanceof SupervisionStopError) throw error;
                if (error instanceof StageCheckpointFailure) throw error;
                if (error instanceof StaleStageRequestError) throw error;
                if (!(error instanceof ModelStageFeedbackError)) {
                    throw new StageExecutionFailure(
                        error,
                        error instanceof RunnerExecutionError && error.committedGoal !== undefined
                            ? error.committedGoal
                            : currentGoal,
                    );
                }
                if (error.feedback.stage !== stage
                    || error.feedback.goalId !== currentGoal.id
                    || error.feedback.runId !== currentGoal.state.run.id
                    || error.feedback.stepOrdinal !== currentGoal.state.run.stepCount + 1
                    || error.feedback.executionUnitId !== input.executionUnitId) {
                    throw new RunnerExecutionError("INVALID_AGENT_DECISION", "Model repair feedback identity does not match the current stage");
                }
                const isContinuationFailure = isNonAdvancingFeedback(error.feedback);
                const truncated = error.feedback.code === MODEL_OUTPUT_TRUNCATED;
                const truncationKind = truncated ? readModelOutputTruncationKind(error.feedback) : undefined;
                if (truncated && error.modelCallId !== undefined) {
                    currentGoal = this.discardPartialModelText(currentGoal, error.modelCallId);
                }
                requestRecovering = true;
                let recoveryAction: RuntimeFeedback["recoveryAction"];
                if (truncated) {
                    const allocation = this.generationBudgetAllocation(currentGoal, {
                        ...(input.progress === undefined ? {} : { progress: input.progress }),
                        supervision: activeSupervision,
                        recovery: true,
                    });
                    const plan = planTruncationRecovery({
                        termination: classifyTruncationTermination(truncationKind),
                        unresolvedTruncation: stage === "decide" && input.progress?.assessment?.recovery !== undefined,
                        ...(previousTruncationTermination === undefined
                            ? {}
                            : { previousTermination: previousTruncationTermination }),
                        attemptsStarted: pending.attemptsStarted,
                        budgetAvailable: allocation.admission.kind === "admit",
                        requestIdentified: error.modelCallId !== undefined,
                    });
                    await this.superviseOrThrow(activeSupervision, {
                        kind: "ModelRequestFailed",
                        goalId: currentGoal.id,
                        runId: currentGoal.state.run.id,
                        stepIndex: currentGoal.state.run.stepCount + 1,
                        ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
                        stage,
                        attempt: requestAttempt,
                        failureKind: "output_truncated",
                        ...(error.modelCallId === undefined ? {} : { modelCallId: error.modelCallId }),
                        ...(truncationKind === undefined ? {} : { outputKind: truncationKind }),
                        ...(error.outputTokens === undefined ? {} : { outputTokens: error.outputTokens }),
                        recoveryPlan: plan,
                        willRetry: plan.retryable,
                    }, currentGoal, stageContextOptions(true), control);
                    if (plan.action !== "stop") recoveryAction = plan.action;
                    if (!plan.retryable) {
                        if (plan.reason === "budget_unavailable" && allocation.admission.kind === "deny") {
                            throw new ExecutionBudgetExhaustedError(
                                generationBudgetStopReason(allocation.admission.reason),
                            );
                        }
                        throw new RunnerExecutionError(
                            "INVALID_AGENT_DECISION",
                            "Model output limit correction did not produce a usable decision",
                            undefined,
                            currentGoal,
                        );
                    }
                }
                feedback = createRuntimeFeedback({
                    ...error.feedback,
                    ...(recoveryAction === undefined ? {} : { recoveryAction }),
                    ...(correctingTruncation && truncated ? {
                        constraints: [
                            ...(error.feedback.constraints ?? []),
                            "Both responses were cut off. Nothing from either was applied. Use only committed results.",
                            "Return one minimal complete action now. Omit explanations, plans and full file rewrites. If finished, give a concise verified result.",
                        ],
                    } : {}),
                    attempt: isContinuationFailure
                        ? (pending.continuationsStarted ?? 0) + 1
                        : pending.attemptsStarted,
                });
                if (rejectedValue !== undefined && preserveRejectedText !== undefined) {
                    currentGoal = preserveRejectedText(currentGoal, rejectedValue.value);
                }
                currentGoal = await this.appendRepairFeedback(currentGoal, pending, feedback, control);
                if (error.assistantMessageText !== undefined) {
                    currentGoal = await this.commitAssistantMessage(
                        currentGoal,
                        {
                            kind: "assistant_message",
                            text: error.assistantMessageText,
                            ...(error.modelCallId === undefined ? {} : { modelCallId: error.modelCallId }),
                        },                        pending.executionUnitId,
                        control,
                    );
                }
                const exhausted = repairStopReason(pending, feedback, correctingTruncation, error.modelCallId);
                if (exhausted !== undefined) {
                    throw new RunnerExecutionError("INVALID_AGENT_DECISION", exhausted, undefined, currentGoal);
                }
            }
        }
    }

    private createRepairInputBoundary(
        baseBoundary: string,
        stage: ModelContextStage,
        thinkRequestId?: string,
        thinkGoal?: string,
    ): PendingThink["inputBoundary"] {
        const identity = canonicalJson({
            baseBoundary,
            stage,
            thinkRequestId,
            thinkGoal,
        });
        return ("sha256:" + createHash("sha256").update(identity, "utf8").digest("hex")) as PendingThink["inputBoundary"];
    }

    private async commitThinkRequestForRepair(
        goal: Goal,
        fact: Extract<TrajectoryEventDraft, { readonly eventType: "think_requested" }>,
        input: StepExecutionInput,
        baseBoundary: string,
        modelContextFrame: ModelContextFrameForStage & {
            readonly executionUnitId?: string;
            readonly stepIndex?: number;
        } | undefined,
        control?: ExecutionControl,
    ): Promise<{ readonly goal: Goal; readonly requestEventId: string }> {
        if (this.trajectoryStore === undefined) {
            throw new RunnerExecutionError("INVALID_AGENT_DECISION", "Think recovery requires an enabled Trajectory store");
        }
        const event = await this.checkpointCommitter.append(fact, control);
        if (event?.eventType !== "think_requested") {
            throw new TrajectoryAppendError("Think repair requires a committed Think request event");
        }
        const boundary = this.createRepairInputBoundary(
            baseBoundary,
            "think",
            event.payload.requestId,
            event.payload.goal,
        );
        const pending: PendingModelRepair = {
            goalId: goal.id,
            runId: goal.state.run.id,
            stepOrdinal: goal.state.run.stepCount + 1,
            executionUnitId: input.executionUnitId ?? "unbound",
            stage: "think",
            inputBoundary: boundary,
            attemptsStarted: 0,
            latestAttemptEventId: event.eventId,
            thinkRequestId: event.payload.requestId,
        };
        const checkpointGoal = this.withRun(goal, {
            ...goal.state.run,
            pendingModelRepair: pending,
        });
        const savedGoal = await this.commitStageCheckpoint(
            checkpointGoal,
            [],
            control,
            modelContextFrame,
        );
        const committed = { goal: savedGoal, events: [event] };
        this.publishCommittedEvents(committed);
        this.publishCheckpointCommitted(committed, [fact]);
        return { goal: savedGoal, requestEventId: event.payload.requestId };
    }

    private async restoreThinkRequest(
        goal: Goal,
        pending: PendingModelRepair,
        baseBoundary: PendingThink["inputBoundary"],
        control?: ExecutionControl,
    ): Promise<Extract<TrajectoryEvent, { readonly eventType: "think_requested" }>> {
        if (this.trajectoryStore === undefined || pending.thinkRequestId === undefined) {
            throw new RunnerExecutionError("INVALID_AGENT_DECISION", "Pending Think repair has no restorable request");
        }
        const result = await this.recoveryReader.readTrajectory(
            { goalId: goal.id, runId: goal.state.run.id },
            trajectoryVisibility(goal, goal.state.run.id),
            control,
        );
        const matches = result.committed.filter((event) =>
            event.eventType === "think_requested"
            && event.payload.requestId === pending.thinkRequestId,
        );
        if (matches.length !== 1) {
            throw new RunnerExecutionError("INVALID_AGENT_DECISION", "Pending Think request is missing or duplicated");
        }
        const event = matches[0]!;
        if (event.eventType !== "think_requested"
            || event.goalId !== goal.id
            || event.runId !== goal.state.run.id
            || event.executionUnitId !== pending.executionUnitId
            || event.stepIndex !== pending.stepOrdinal
            || event.payload.stepOrdinal !== pending.stepOrdinal
            || event.payload.requestId !== pending.thinkRequestId
            || pending.inputBoundary !== this.createRepairInputBoundary(
                baseBoundary,
                "think",
                event.payload.requestId,
                event.payload.goal,
            )) {
            throw new RunnerExecutionError("INVALID_AGENT_DECISION", "Pending Think request identity is invalid");
        }
        throwIfAborted(control);
        return event;
    }

    private async executeThinkRepair(
        goal: Goal,
        input: StepExecutionInput,
        request: Extract<TrajectoryEvent, { readonly eventType: "think_requested" }>,
        baseBoundary: PendingThink["inputBoundary"],
        thinkHistory: ThinkExchange[],
        control?: ExecutionControl,
        supervision?: ExecutionSupervisor,
    ): Promise<{ readonly goal: Goal; readonly exchange: ThinkExchange }> {
        const repairBoundary = this.createRepairInputBoundary(
            baseBoundary,
            "think",
            request.payload.requestId,
            request.payload.goal,
        );
        const executed = await this.executeRepairableModelStage(
            goal,
            input,
            "think",
            repairBoundary,
            request.payload.requestId,
            (activeGoal, runtimeFeedback, _persistStreamedText, meter) => this.executor.think!({
                ...input,
                goal: activeGoal,
                thinkGoal: request.payload.goal,
                thinkHistory,
                modelRequestMeter: meter,
                ...(runtimeFeedback === undefined ? {} : { runtimeFeedback }),
            }),
            (activeGoal, result) => {
                if (result.goal.trim() !== request.payload.goal
                    || (result.modelContextFrame?.stage !== undefined
                        && result.modelContextFrame.stage !== "think")
                    || result.output.trim().length === 0) {
                    throw createRunnerFeedbackError(
                        new RunnerExecutionError("INVALID_AGENT_DECISION", "Think output does not satisfy the requested goal contract"),
                        activeGoal,
                        input.executionUnitId ?? "unbound",
                        "think",
                        "output_contract",
                    );
                }
                return result;
            },
            control,
            undefined,
            supervision,
        );
        const output = executed.result.output.trim();
        const completedFact: TrajectoryEventDraft = {
            goalId: executed.goal.id,
            runId: executed.goal.state.run.id,
            phase: "executing",
            executionUnitId: input.executionUnitId ?? "unbound",
            stepIndex: request.payload.stepOrdinal,
            ...(executed.goal.state.run.pendingThink === undefined
                ? {}
                : { parentEventId: executed.goal.state.run.pendingThink.latestThinkEventId }),
            eventType: "think_completed",
            payload: {
                type: "think_completed",
                requestId: request.payload.requestId,
                stepOrdinal: request.payload.stepOrdinal,
                goal: request.payload.goal,
                output,
            },
        };
        const nextGoal = await this.commitThinkCompletion(
            executed.goal,
            completedFact as Extract<TrajectoryEventDraft, { readonly eventType: "think_completed" }>,
            request.payload.stepOrdinal,
            request.executionUnitId ?? "unbound",
            baseBoundary,
            control,
            executed.result.modelContextFrame === undefined
                ? undefined
                : {
                    ...executed.result.modelContextFrame,
                    executionUnitId: input.executionUnitId ?? "unbound",
                    stepIndex: request.payload.stepOrdinal,
                },
        );
        return {
            goal: nextGoal,
            exchange: {
                requestId: request.payload.requestId,
                goal: request.payload.goal,
                output,
            },
        };
    }

    private async commitThinkCompletion(
        goal: Goal,
        fact: Extract<TrajectoryEventDraft, { readonly eventType: "think_completed" }>,
        stepOrdinal: number,
        executionUnitId: string,
        inputBoundary: `sha256:${string}`,
        control: ExecutionControl | undefined,
        modelContextFrame?: ModelContextFrameForStage & {
            readonly executionUnitId?: string;
            readonly stepIndex?: number;
        },
    ): Promise<Goal> {
        try {
            const event = await this.checkpointCommitter.append(fact, control);
            if (event?.eventType !== "think_completed") {
                throw new TrajectoryAppendError("Think checkpoints require an enabled Trajectory sink");
            }
            const pendingThink: PendingThink = {
                goalId: goal.id,
                runId: goal.state.run.id,
                stepOrdinal,
                executionUnitId,
                inputBoundary,
                latestThinkEventId: event.eventId,
            };
            const { pendingModelRepair: _pendingModelRepair, ...runWithoutRepair } = goal.state.run;
            const checkpointGoal = this.withRun(goal, {
                ...runWithoutRepair,
                pendingThink,
            });
            const savedGoal = await this.commitStageCheckpoint(
                checkpointGoal,
                [],
                control,
                modelContextFrame,
            );
            const committed = { goal: savedGoal, events: [event] };
            this.publishCommittedEvents(committed);
            this.publishCheckpointCommitted(committed, [fact]);
            return savedGoal;
        } catch (error) {
            if (error instanceof StageCheckpointFailure) throw error;
            if (isExecutionAbortedError(error)) throw error;
            throw new StageCheckpointFailure(error);
        }
    }

    private async restoreThinkHistory(
        goal: Goal,
        stepOrdinal: number,
        executionUnitId: string,
        inputBoundary: `sha256:${string}`,
        control?: ExecutionControl,
    ): Promise<ThinkExchange[]> {
        const pendingThink = goal.state.run.pendingThink;
        if (this.trajectoryStore === undefined) {
            if (pendingThink !== undefined) {
                invalidAgentDecision("Cannot restore a Think chain without its Trajectory store");
            }
            return [];
        }

        let committed: readonly TrajectoryEvent[];
        try {
            throwIfAborted(control);
            const result = await this.recoveryReader.readTrajectory(
                { goalId: goal.id, runId: goal.state.run.id },
                trajectoryVisibility(goal, goal.state.run.id),
                control,
            );
            if (result.committed.some((event) =>
                event.goalId !== goal.id || event.runId !== goal.state.run.id,
            )) {
                invalidAgentDecision("Committed Think history contains a foreign Goal or Run event");
            }
            committed = result.committed.filter((event) =>
                event.sequence <= goal.state.run.committedThroughSequence,
            );
            throwIfAborted(control);
        } catch (error) {
            if (isExecutionAbortedError(error)) throw error;
            if (error instanceof RunnerExecutionError) throw error;
            throw new StageCheckpointFailure(error);
        }

        const stepCompletions = committed.filter((event): event is Extract<
            TrajectoryEvent,
            { readonly eventType: "think_completed" }
        > =>
            event.eventType === "think_completed"
            && event.payload.stepOrdinal === stepOrdinal,
        );
        if (pendingThink === undefined) {
            // Without a Snapshot pointer, no output may seed a resumed stage chain.
            // This also excludes an append-only tail that a later commit may have crossed.
            return [];
        }

        const pendingThinkMismatch = [
            pendingThink.goalId !== goal.id ? "Goal" : undefined,
            pendingThink.runId !== goal.state.run.id ? "Run" : undefined,
            pendingThink.stepOrdinal !== stepOrdinal ? "Step" : undefined,
            pendingThink.executionUnitId !== executionUnitId ? "execution unit" : undefined,
            pendingThink.inputBoundary !== inputBoundary ? "input boundary" : undefined,
        ].filter((value): value is string => value !== undefined);
        if (pendingThinkMismatch.length > 0) {
            invalidAgentDecision(`Pending Think identity does not match the current execution: ${pendingThinkMismatch.join(", ")}`);
        }

        const completions = stepCompletions.filter((event) =>
            event.executionUnitId === executionUnitId && event.stepIndex === stepOrdinal,
        );
        const completionById = new Map(completions.map((event) => [event.eventId, event]));
        const requests = committed.filter((event): event is Extract<
            TrajectoryEvent,
            { readonly eventType: "think_requested" }
        > =>
            event.eventType === "think_requested"
            && event.executionUnitId === executionUnitId
            && event.stepIndex === stepOrdinal
            && event.payload.stepOrdinal === stepOrdinal,
        );
        const requestById = new Map<string, typeof requests>();
        for (const request of requests) {
            if (requestById.has(request.payload.requestId)) {
                invalidAgentDecision("Think request ID is duplicated inside the committed Step chain");
            }
            requestById.set(request.payload.requestId, [request]);
            if (request.parentEventId !== undefined && !completionById.has(request.parentEventId)) {
                invalidAgentDecision("Think request points outside its committed Step chain");
            }
        }

        const reverseChain: Extract<TrajectoryEvent, { readonly eventType: "think_completed" }>[] = [];
        const visited = new Set<string>();
        let currentEventId: string | undefined = pendingThink.latestThinkEventId;
        while (currentEventId !== undefined) {
            if (visited.has(currentEventId)) {
                invalidAgentDecision("Committed Think chain contains a parent cycle");
            }
            visited.add(currentEventId);
            const completion = completionById.get(currentEventId);
            if (completion === undefined) {
                invalidAgentDecision("Pending Think pointer references a missing or uncommitted output");
            }
            const matchingRequests = requestById.get(completion.payload.requestId);
            if (matchingRequests === undefined || matchingRequests.length !== 1) {
                invalidAgentDecision("Committed Think output has no unique matching request");
            }
            const request = matchingRequests[0]!;
            if (
                completion.goalId !== goal.id
                || completion.runId !== goal.state.run.id
                || completion.phase !== "executing"
                || completion.payload.stepOrdinal !== stepOrdinal
                || completion.stepIndex !== stepOrdinal
                || request.goalId !== completion.goalId
                || request.runId !== completion.runId
                || request.phase !== completion.phase
                || request.payload.goal !== completion.payload.goal
                || request.payload.stepOrdinal !== completion.payload.stepOrdinal
                || request.parentEventId !== completion.parentEventId
                || request.sequence >= completion.sequence
            ) {
                invalidAgentDecision("Think request and output identities do not match");
            }
            reverseChain.push(completion);
            if (completion.parentEventId !== undefined) {
                const parent = completionById.get(completion.parentEventId);
                if (parent === undefined || parent.sequence >= completion.sequence) {
                    invalidAgentDecision("Think output parent is missing or out of order");
                }
            }
            currentEventId = completion.parentEventId;
        }

        // Only the Snapshot pointer's parent chain is recoverable. Disconnected facts can
        // be append-only tails from an interrupted attempt and never seed this history.
        return reverseChain.reverse().map((completion) => ({
            requestId: completion.payload.requestId,
            goal: completion.payload.goal,
            output: completion.payload.output,
        }));
    }

    /**
     * 按 Goal、Run 与正式答复来源回读权威快照，判定一次最终完成是否已保存。
     *
     * @remarks
     * 只在提交调用自身无法给出结论时使用：已保存答复的存在是提交成功的充分证据，
     * 与 Trajectory marker 或返回值是否完整无关。读回失败时结论未知，调用方必须
     * 保留待核验状态，不得据此重新生成或提交同一完成。
     *
     * @param goal - 本次提交的 Goal 身份及其 Run。
     * @param answerSource - 写入正式答复的稳定来源。
     * @returns 已提交时返回权威快照；确定未写入时返回 `not-committed`；无法判定时返回 `unknown`。
     */
    private async readCommittedCompletion(
        goal: Goal,
        answerSource: GoalMessageSource,
    ): Promise<
        | { readonly status: "committed"; readonly goal: Goal }
        | { readonly status: "not-committed" }
        | { readonly status: "unknown" }
    > {
        let restored: Goal | undefined;
        try {
            restored = await this.store.restore(goal.id);
        } catch {
            return { status: "unknown" };
        }
        if (restored === undefined) return { status: "unknown" };
        const sourceKey = goalMessageSourceKey(answerSource);
        const committed = restored.state.messages.some((message) => message.runId === goal.state.run.id
            && message.role === "assistant"
            && message.purpose === "answer"
            && goalMessageSourceKey(message.source) === sourceKey);
        if (!committed) {
            return { status: "not-committed" };
        }
        return { status: "committed", goal: restored };
    }

    private publishCommittedEvents(result: TrajectoryCheckpointCommitResult): void {        for (const event of result.events) {
            const executionUnitId = event.executionUnitId;
            const actionId = event.actionId;
            this.publishExecutionEvent(result.goal, {
                ...(executionUnitId === undefined ? {} : { executionUnitId }),
                ...(actionId === undefined ? {} : { actionId }),
                kind: event.eventType,
                visibility: "public",
                durability: "checkpoint",
                delivery: isStreamDeltaKind(event.eventType) ? "delta" : "control",
                ...(isStreamDeltaKind(event.eventType)
                    ? { coalescingKey: streamCoalescingKey(executionUnitId, actionId, event.eventType) }
                    : {}),
                payload: event.payload as unknown as StreamJsonValue,
            });
        }
    }

    private publishCheckpointCommitted(
        result: TrajectoryCheckpointCommitResult,
        facts: readonly TrajectoryEventDraft[],
    ): void {
        const firstFact = facts.find((fact) => fact.executionUnitId !== undefined);
        if (firstFact === undefined) return;
        this.publishExecutionEvent(result.goal, {
            ...(firstFact.executionUnitId === undefined ? {} : { executionUnitId: firstFact.executionUnitId }),
            ...(firstFact.actionId === undefined ? {} : { actionId: firstFact.actionId }),
            kind: "step_committed",
            visibility: "public",
            durability: "checkpoint",
            delivery: "control",
            payload: {
                committedThroughSequence: result.goal.state.run.committedThroughSequence,
                eventIds: result.events.map((event) => event.eventId),
                eventTypes: result.events.map((event) => event.eventType),
            },
        });
    }

    private runNotFound(ref: RunRef): RunnerResult {
        return {
            ok: false,
            error: {
                code: "RUN_NOT_FOUND",
                message: `Run "${ref.runId}" for Goal "${ref.goalId}" was not found`,
            },
        };
    }

    private actionNotAuthorized(
        ref: RunRef,
        actionId: string | undefined,
    ): RunnerResult {
        return {
            ok: false,
            error: {
                code: "ACTION_NOT_AUTHORIZED",
                message: actionId === undefined
                    ? `Run "${ref.runId}" requires a matching transient Action authorization`
                    : `Action "${actionId}" is not the approved pending Action for Run "${ref.runId}"`,
            },
        };
    }

    private invalidContextLookup(message: string): RunnerResult {
        return {
            ok: false,
            error: {
                code: "INVALID_CONTEXT_LOOKUP",
                message,
            },
        };
    }

    private async recoverPendingAction(
        goal: Goal,
        control?: ExecutionControl,
        supervision?: ExecutionSupervisor,
    ): Promise<RunnerResult> {
        throwIfAborted(control);
        const pendingAction = goal.state.run.pendingAction;

        if (pendingAction === undefined || pendingAction.status !== "approved") {
            return { ok: true, state: goal.state.run };
        }

        let validated;

        try {
            validated = prepareToolAction(
                goal,
                resolveActionExecutionAction(pendingAction),
                this.toolRegistry,
                this.toolPolicy,
                false,
                control,
                undefined,
                this.traceSink,
            );
        } catch (error) {
            if (isExecutionAbortedError(error)) {
                throw error;
            }

            throwIfAborted(control);

            const stableError = toStableExecutionError(error)
                ?? new RunnerExecutionError(
                    "TOOL_EXECUTION_ERROR",
                    error instanceof Error ? error.message : String(error),
                );

            return this.stopWithExecutionError(goal, stableError, control);
        }

        if (goal.state.run.pendingProgram !== undefined && pendingAction.attemptsStarted === undefined) {
            return this.runLoop(goal, pendingAction.action.actionId, control, undefined, undefined, undefined, supervision);
        }

        if (validated.registration.replayPolicy === "safe"
            && (goal.state.run.pendingProgram === undefined || validated.registration.definition.isReadOnly)) {
            return this.runLoop(
                goal,
                pendingAction.action.actionId,
                control,
                undefined,
                validated,
                undefined,
                supervision,
            );
        }

        throwIfAborted(control);
        await this.appendTrajectory({
            goalId: goal.id,
            runId: goal.state.run.id,
            phase: "executing",
            actionId: pendingAction.action.actionId,
            eventType: "action_recovered",
            payload: {
                type: "action_recovered",
                actionId: pendingAction.action.actionId,
                replayPolicy: validated.registration.replayPolicy,
            },
        }, control);
        const recoveredRun = this.applyTransition(goal.state.run, {
            kind: "recover_action",
            actionId: pendingAction.action.actionId,
        });
        const recoveredGoal = this.withRun(goal, recoveredRun);

        const checkpoint = await this.saveCheckpoint(recoveredGoal, control);
        return { ok: true, state: checkpoint.state.run };
    }

    private hasMatchingTransientAuthorization(
        goal: Goal,
        options: RunExecutionOptions,
    ): boolean {
        const pendingAction = goal.state.run.pendingAction;

        if (pendingAction === undefined) {
            return options.authorizedActionId === undefined;
        }

        if (pendingAction.status !== "approved") {
            return options.authorizedActionId === undefined;
        }

        return options.authorizedActionId === pendingAction.action.actionId;
    }

    private getAuthorizedToolDefinitions(
        goal: Goal,
        control?: ExecutionControl,
    ): readonly AnyBoundToolDefinition[] {
        try {
            throwIfAborted(control);
            const definitions = resolveAuthorizedToolDefinitions(
                goal,
                this.toolRegistry,
            );
            throwIfAborted(control);
            const skillAllowed = goal.state.run.purpose === undefined
                && (goal.definition.triggerContext?.authorization.toolIds.includes("load_skill") ?? true);
            return definitions.filter(definition => definition.id !== "load_skill" || skillAllowed);
        } catch (error) {
            if (isExecutionAbortedError(error)) {
                throw error;
            }
            throwIfAborted(control);
            throw new RunnerExecutionError(
                "TOOL_EXECUTION_ERROR",
                error instanceof Error ? error.message : String(error),
            );
        }
    }

    private async stopWithExecutionError(
        goal: Goal,
        error: RunnerExecutionError,
        control?: ExecutionControl,
        supervision?: ExecutionSupervisor,
    ): Promise<RunnerResult> {
        throwIfAborted(control);
        const lifecyclePatch = await this.createTerminalLifecyclePatch(
            goal,
            1,
            control,
        );
        const executionErrorFact: TrajectoryEventDraft = {
            goalId: goal.id,
            runId: goal.state.run.id,
            phase: goal.state.workflow.phase,
            ...(goal.state.run.pendingAction === undefined
                ? {}
                : { actionId: goal.state.run.pendingAction.action.actionId }),
            eventType: "execution_error",
            payload: {
                type: "execution_error",
                code: error.code,
                message: error.message,
                ...(goal.state.run.pendingAction === undefined
                    ? {}
                    : { actionId: goal.state.run.pendingAction.action.actionId }),
            },
        };
        const failedRun = this.applyTransition(goal.state.run, {
            kind: "execution_error",
            code: error.code,
            message: error.message,
        });
        const failedGoal = this.withRun(goal, failedRun);
        const closedEpochFact = this.contextEpochClosedFact(failedGoal, "run_failed");
        throwIfAborted(control);
        this.reportLifecycle(supervision, {
            kind: "BeforeTermination",
            goalId: goal.id,
            runId: goal.state.run.id,
            stepIndex: goal.state.run.stepCount + 1,
            outcome: "failed",
            reason: error.code,
        });
        const finalizedGoal = await this.attachTerminalFinalization(
            failedGoal,
            { reason: "execution_error", code: error.code, summary: error.message },
            control === undefined ? {} : { control },
        );

        const checkpoint = await this.commitDecision(
            finalizedGoal,
            [
                executionErrorFact,
                ...(closedEpochFact === undefined ? [] : [closedEpochFact]),
            ],
            lifecyclePatch,
            control,
        );
        return { ok: true, state: checkpoint.state.run };
    }

    private contextEpochClosedFact(
        goal: Goal,
        reason: "run_completed" | "run_failed" | "run_cancelled",
    ): TrajectoryEventDraft | undefined {
        const epoch = goal.state.run.contextEpoch;
        return {
            goalId: goal.id,
            runId: goal.state.run.id,
            phase: goal.state.workflow.phase,
            eventType: "context_epoch_closed",
            payload: {
                type: "context_epoch_closed",
                epoch: toEpochRange(
                    epoch,
                    goal.state.messages.length,
                    goal.state.run.committedThroughSequence,
                ),
                reason,
            },
        };
    }

    private async checkArchitectureApproval(goal: Goal, control?: ExecutionControl): Promise<RunnerResult | undefined> {
        const attachment = goal.state.messages.flatMap(message => message.role === "user" && message.runId === goal.state.run.id
            ? message.textAttachments ?? [] : []).find(item => item.architectureImplementation !== undefined);
        if (attachment === undefined) return undefined;
        const { committed } = await this.recoveryReader.readTrajectory(
            { goalId: goal.id, runId: goal.state.run.id }, trajectoryVisibility(goal, goal.state.run.id), control);
        // 工具可能已写入但尚未提交 Observation。已持久化的真实尝试交回原有恢复边界，
        // 不抢先宣称零变更；只有 PTC 父开始、只读或未开始首写仍需验版本。
        if (hasCommittedWritableToolAttempt(committed, this.toolRegistry)) return undefined;
        const approved = await this.verifyArchitectureApproval?.(goal.id, attachment, control?.signal);
        throwIfAborted(control);
        if (approved) return undefined;
        // stopWithExecutionError 通过终态 checkpoint 原子暂停最新队列；不自动提交普通后续 Run。
        return this.stopWithExecutionError(goal, new RunnerExecutionError("TOOL_NOT_AUTHORIZED",
            "Architecture approval expired before implementation. Re-scan and confirm a new proposal. This Run did not edit the workspace."), control);
    }

    private async superviseToolCompletion(
        supervision: ExecutionSupervisor | undefined,
        goal: Goal,
        details: {
            readonly executionUnitId: string;
            readonly actionId: string;
            readonly toolId: string;
            readonly outcome: ToolExecutionOutcome;
            readonly code?: string;
            readonly retryable?: boolean;
            readonly attemptsStarted?: number;
            readonly durationMs?: number;
            readonly sourceSequence?: number;
            readonly program?: { readonly programId: string; readonly callIndex: number };
        },
        control?: ExecutionControl,
        options: { readonly allowSupervisionStop?: boolean; readonly progress?: ExecutionProgress } = {},
    ): Promise<SupervisionStopError | undefined> {
        if (supervision === undefined) return undefined;
        const stepIndex = Math.max(1, goal.state.run.stepCount);
        const toolContext = {
            executionUnitId: details.executionUnitId,
            ...(options.progress === undefined ? {} : { progress: options.progress }),
        };
        const assessed = await this.assessLifecycle(supervision, {
            kind: "AfterToolExecution",
            goalId: goal.id,
            runId: goal.state.run.id,
            stepIndex,
            executionUnitId: details.executionUnitId,
            actionId: details.actionId,
            toolId: details.toolId,
            outcome: details.outcome,
            ...(details.code === undefined ? {} : { code: details.code }),
            ...(details.retryable === undefined ? {} : { retryable: details.retryable }),
            ...(details.attemptsStarted === undefined ? {} : { attemptsStarted: details.attemptsStarted }),
            ...(details.durationMs === undefined ? {} : { durationMs: details.durationMs }),
            ...(details.sourceSequence === undefined ? {} : { sourceSequence: details.sourceSequence }),
            ...(details.program === undefined ? {} : { program: details.program }),
        }, goal, toolContext, control);
        if (assessed.decision.kind === "Stop" && options.allowSupervisionStop !== false) {
            return new SupervisionStopError(goal, assessed.decision, assessed.context);
        }
        const summary = supervision.recordToolOutcome(details.actionId, details.outcome);
        if (summary === undefined) return undefined;
        const batchAssessed = await this.assessLifecycle(supervision, {
            kind: "AfterToolBatch",
            goalId: goal.id,
            runId: goal.state.run.id,
            stepIndex,
            executionUnitId: details.executionUnitId,
            batchId: summary.batchId,
            toolCallCount: summary.toolCallCount,
            outcomes: summary.outcomes,
        }, goal, {
            ...toolContext,
            batch: {
                batchId: summary.batchId,
                toolCallCount: summary.toolCallCount,
                settledCount: summary.toolCallCount,
            },
        }, control);
        if (batchAssessed.decision.kind === "Stop" && options.allowSupervisionStop !== false) {
            return new SupervisionStopError(goal, batchAssessed.decision, batchAssessed.context);
        }
        return undefined;
    }

    private async readWorkspaceChangeHints(
        goal: Goal,
        prepared: PreparedToolAction,
        control?: ExecutionControl,
    ): Promise<WorkspaceObservationHints | undefined> {
        const source = this.workspaceChangeHints;
        if (source === undefined || control?.signal?.aborted) return undefined;
        try {
            const paths = await source.paths({
                goalId: goal.id,
                runId: goal.state.run.id,
                actionId: prepared.action.actionId,
                toolId: prepared.action.toolId,
                input: prepared.action.input,
                ...(control?.signal === undefined ? {} : { signal: control.signal }),
            });
            if (!Array.isArray(paths)) return undefined;
            const usable = paths.filter((path): path is string => typeof path === "string");
            return usable.length === 0 ? undefined : { paths: usable };
        } catch {
            return undefined;
        }
    }

    private async collectToolWorkspaceDelta(
        goal: Goal,
        prepared: PreparedToolAction,
        input: {
            readonly baseline?: WorkspaceBaseline | undefined;
            readonly window?: WorkspaceObservationWindow | undefined;
            readonly program?: { readonly programId: string; readonly callIndex: number } | undefined;
            readonly signal?: AbortSignal | undefined;
        },
    ): Promise<WorkspaceDelta> {
        let backgroundActivity = false;
        if (this.backgroundWorkspaceActivity !== undefined) {
            try {
                backgroundActivity = await this.backgroundWorkspaceActivity(goal.id) === true;
            } catch {
                backgroundActivity = false;
            }
        }
        const common = {
            ...(input.signal === undefined ? {} : { signal: input.signal }),
            ...(input.window?.concurrent === true ? { concurrentActivity: true } : {}),
            ...(backgroundActivity ? { backgroundActivity: true } : {}),
            ...(input.program === undefined ? {} : { program: true }),
        };
        try {
            if (prepared.registration.exactFileChanges === true) {
                if (prepared.fileChanges.length === 0 && prepared.fileChangesIncomplete) {
                    return await collectWorkspaceDelta(undefined, {
                        ...common,
                        exactChanges: "unavailable",
                    });
                }
                return await collectWorkspaceDelta(undefined, {
                    ...common,
                    exactChanges: prepared.fileChanges,
                    ...(prepared.fileChangesIncomplete ? { exactChangesIncomplete: true } : {}),
                });
            }
            return await collectWorkspaceDelta(input.baseline, common);
        } catch {
            return await collectWorkspaceDelta(undefined, {
                ...common,
                exactChanges: "unavailable",
            });
        }
    }

    private async executeToolAndObserve(
        goal: Goal,
        prepared: PreparedToolAction,
        executionUnitId: string,
        control?: ExecutionControl,
        plan?: SandboxExecutionPlan,
        program?: { readonly programId: string; readonly callIndex: number },
        committedEvents?: Iterable<TrajectoryEvent>,
        supervision?: ExecutionSupervisor,
        options: { readonly allowSupervisionStop?: boolean } = {},
    ): Promise<
        | {
            readonly kind: "observed";
            readonly goal: Goal;
            readonly observation: ToolObservation;
            readonly sourceSequence?: number;
            readonly revision?: ProgramCallRevision | undefined;
        }
        | { readonly kind: "stopped"; readonly result: RunnerResult }
    > {
        if (!prepared.registration.definition.isReadOnly) {
            const blocked = await this.checkArchitectureApproval(goal, control);
            if (blocked !== undefined) return { kind: "stopped", result: blocked };
        }
        const association = program === undefined ? {} : {
            programId: program.programId,
            callIndex: program.callIndex,
        };
        // 修订说明在执行前从已获批版本派生：实际执行的参数与原请求同时可见。
        const revision = resolveProgramCallRevision(goal.state.run.pendingAction);
        let observation: ToolObservation | undefined;
        let startedEvent: Readonly<TrajectoryEvent> | undefined;
        let finishedEvent: Readonly<TrajectoryEvent> | undefined;
        const replaySafe = prepared.registration.replayPolicy === "safe"
            && (program === undefined || prepared.registration.definition.isReadOnly);
        const effectivePlan = plan ?? prepared.plan;
        const binding = {
            workspaceRoot: effectivePlan?.workspaceRoot ?? this.workspaceRoot,
            scope: effectivePlan?.scope ?? goal.state.run.pendingAction?.effectiveSandboxScope,
        };
        const executionStartedAt = performance.now();
        let attemptsStarted: number | undefined;
        let workspaceDelta: WorkspaceDelta | undefined;
        while (observation === undefined) {
            throwIfAborted(control);
            startedEvent = undefined;
            finishedEvent = undefined;
            const pending = goal.state.run.pendingAction;
            if (pending === undefined || pending.status !== "approved"
                || pending.action.actionId !== prepared.action.actionId) {
                throw new RunnerExecutionError("INVALID_AGENT_DECISION", "Tool attempt lost its approved pending Action");
            }
            // 仅在新 Action 已获批准后核验，不接管未知结果恢复或瞬时故障重试。
            if (pending.attemptsStarted === undefined && prepared.prewriteFailureVersion !== undefined) {
                const events = committedEvents ?? (await this.recoveryReader.readTrajectory(
                    { goalId: goal.id, runId: goal.state.run.id },
                    trajectoryVisibility(goal, goal.state.run.id),
                    control,
                )).committed;
                const prior = previousPrewriteFailure(events, prepared.action);
                if (prior !== undefined && prior.key === await prewriteFailureKey(prepared, prior.failure, binding, control)) {
                    observation = {
                        kind: "failure",
                        code: "REPEATED_PATCH_BLOCKED",
                        message: `Not executed. This identical patch already failed before any write (PATCH_PARSE_FAILED). ${prior.failure.message}`,
                        retryable: false,
                    };
                    break;
                }
            }
            const attempt = (pending.attemptsStarted ?? 0) + 1;
            if (attempt > 3) {
                return {
                    kind: "stopped",
                    result: await this.stopWithExecutionError(
                        goal,
                        new RunnerExecutionError("TOOL_EXECUTION_ERROR", "Safe Tool retry limit exhausted after three calls"),
                        control,
                    ),
                };
            }
            const attemptFact: TrajectoryEventDraft = {
                goalId: goal.id,
                runId: goal.state.run.id,
                phase: "executing",
                executionUnitId,
                actionId: prepared.action.actionId,
                ...association,
                eventType: "tool_attempt_started",
                payload: { type: "tool_attempt_started", actionId: prepared.action.actionId, attempt },
            };
            const attemptGoal = this.withRun(goal, {
                ...goal.state.run,
                pendingAction: { ...pending, attemptsStarted: attempt },
            });
            const attemptCommit = await this.commitToolProgressPreservingSteers(attemptGoal, [attemptFact], control);
            goal = attemptCommit.goal;
            attemptsStarted = attempt;

            let observationRoot: string | undefined;
            let observationWindow: WorkspaceObservationWindow | undefined;
            try {
                startedEvent = await this.appendTrajectory({
                    goalId: goal.id,
                    runId: goal.state.run.id,
                    phase: "executing",
                    executionUnitId,
                    actionId: prepared.action.actionId,
                    ...association,
                    eventType: "tool_started",
                    payload: {
                        type: "tool_started",
                        actionId: prepared.action.actionId,
                        toolId: prepared.action.toolId,
                        input: prepared.action.input,
                        ...(revision === undefined ? {} : {
                            revision: {
                                reviewRef: revision.reviewRef,
                                originalInput: revision.originalInput,
                            },
                        }),
                    },
                }, control);
                // 重试沿用准备结果，但不能把上次未结算的写入挂到这次 Observation。
                prepared.resetFileChanges();
                workspaceDelta = undefined;
                const mutating = !prepared.registration.definition.isReadOnly;
                if (mutating && binding.workspaceRoot !== undefined) {
                    observationRoot = binding.workspaceRoot;
                    observationWindow = beginWorkspaceObservationWindow(observationRoot);
                }
                let baseline: WorkspaceBaseline | undefined;
                let hints: WorkspaceObservationHints | undefined;
                if (mutating && prepared.registration.exactFileChanges !== true && observationRoot !== undefined) {
                    hints = await this.readWorkspaceChangeHints(goal, prepared, control);
                    baseline = await captureWorkspaceBaseline(observationRoot, {
                        ...(control?.signal === undefined ? {} : { signal: control.signal }),
                        ...(hints === undefined ? {} : { hints }),
                    });
                }
                const rawObservation = prepared.stream === undefined
                    ? await prepared.execute(control, effectivePlan)
                    : await this.consumeToolStream(goal, prepared, executionUnitId, control, effectivePlan);
                throwIfAborted(control);
                observation = validateToolObservation(rawObservation);
                if (mutating) {
                    workspaceDelta = await this.collectToolWorkspaceDelta(goal, prepared, {
                        baseline,
                        ...(observationWindow === undefined ? {} : { window: observationWindow }),
                        ...(program === undefined ? {} : { program }),
                        ...(control?.signal === undefined ? {} : { signal: control.signal }),
                    });
                }
            } catch (error) {
                if (isExecutionAbortedError(error)) throw error;
                if (error instanceof TrajectoryAppendError) throw error;
                throwIfAborted(control);
                if (error instanceof TransientToolExecutionFailure && replaySafe) {
                    const failedFact: TrajectoryEventDraft = {
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        phase: "executing",
                        executionUnitId,
                        actionId: prepared.action.actionId,
                        eventType: "tool_attempt_failed",
                        payload: {
                            type: "tool_attempt_failed",
                            actionId: prepared.action.actionId,
                            attempt,
                            reason: error.reason.slice(0, 120),
                            ...(error.retryAfterMs === undefined
                                ? {}
                                : { retryAfterMs: Math.min(30_000, Math.max(0, error.retryAfterMs)) }),
                        },
                    };
                    const failedCommit = await this.commitToolProgressPreservingSteers(goal, [failedFact], control);
                    goal = failedCommit.goal;
                    if (attempt === 3) {
                        return {
                            kind: "stopped",
                            result: await this.stopWithExecutionError(
                                goal,
                                new RunnerExecutionError("TOOL_EXECUTION_ERROR", "Safe Tool retry limit exhausted after three calls"),
                                control,
                            ),
                        };
                    }
                    const delay = Math.min(30_000, Math.max(250 * 2 ** (attempt - 1), error.retryAfterMs ?? 0));
                    await waitForRetry(delay, control);
                    continue;
                }

                const message = error instanceof TransientToolExecutionFailure
                    ? error.reason
                    : error instanceof Error ? error.message : String(error);
                const toolError = error instanceof RunnerExecutionError
                    ? error
                    : new RunnerExecutionError("TOOL_EXECUTION_ERROR", message);
                if (!replaySafe) {
                    const failedFact: TrajectoryEventDraft = {
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        phase: "executing",
                        executionUnitId,
                        actionId: prepared.action.actionId,
                        eventType: "tool_attempt_failed",
                        payload: {
                            type: "tool_attempt_failed",
                            actionId: prepared.action.actionId,
                            attempt,
                            reason: "outcome_unknown",
                        },
                    };
                    const waitingRun = this.applyTransition(goal.state.run, {
                        kind: "tool_outcome_unknown",
                        actionId: prepared.action.actionId,
                    });
                    const waitingGoal = this.withRun(goal, waitingRun);
                    const waitingCommit = await this.commitDecision(waitingGoal, [failedFact], undefined, control);
                    return { kind: "stopped", result: { ok: true, state: waitingCommit.state.run } };
                }
                return {
                    kind: "stopped",
                    result: await this.stopWithExecutionError(goal, toolError, control),
                };
            } finally {
                if (observationWindow !== undefined && observationRoot !== undefined) {
                    endWorkspaceObservationWindow(observationRoot, observationWindow);
                }
            }
        }

        let programResultBytes = 0;
        if (program !== undefined) {
            const current = goal.state.run.pendingProgram;
            if (current === undefined) throw new Error("PTC_REPLAY_MISMATCH");
            const bytes = Buffer.byteLength(JSON.stringify(
                createProgramCallEnvelope(observation, 0, revision),
            ));
            if (bytes > 16 * 1024 * 1024) throw new ProgramResourceError("PTC_FRAME_LIMIT");
            if (current.resultBytes + bytes > 256 * 1024 * 1024) {
                throw new ProgramResourceError("PTC_LOG_LIMIT");
            }
            programResultBytes = bytes;
        }

        throwIfAborted(control);
        const attempted = (goal.state.run.pendingAction?.attemptsStarted ?? 0) > 0;
        const failureKey = attempted && prepared.prewriteFailureVersion !== undefined
            ? await prewriteFailureKey(prepared, observation, binding, control)
            : undefined;
        const observationFact: TrajectoryEventDraft = {
            goalId: goal.id,
            runId: goal.state.run.id,
            phase: "executing",
            executionUnitId,
            actionId: prepared.action.actionId,
            ...association,
            eventType: "observation_recorded",
            payload: { type: "observation_recorded", actionId: prepared.action.actionId, observation },
        };
        const committed = await this.checkpointCommitter.commit(goal, {
            facts: [observationFact],
            prepare: async (latest) => {
                if (latest === undefined || latest.state.run.id !== goal.state.run.id) {
                    throw new RunnerExecutionError("TOOL_EXECUTION_ERROR", "Run disappeared before Observation commit");
                }
                finishedEvent = attempted ? await this.appendTrajectory({
                    goalId: latest.id,
                    runId: latest.state.run.id,
                    phase: "executing",
                    executionUnitId,
                    actionId: prepared.action.actionId,
                    ...association,
                    eventType: "tool_finished",
                    readOnly: prepared.registration.definition.isReadOnly,
                    ...(failureKey === undefined ? {} : { prewriteFailureKey: failureKey }),
                    ...(prepared.fileChanges.length === 0 ? {} : { fileChanges: prepared.fileChanges }),
                    ...(workspaceDelta === undefined ? {} : { workspaceDelta }),
                    payload: { type: "tool_finished", actionId: prepared.action.actionId, toolId: prepared.action.toolId, observation },
                }, control) : undefined;
                const observedRun = program === undefined
                    ? this.applyTransition(latest.state.run, {
                        kind: "observe_action",
                        actionId: prepared.action.actionId,
                        observation,
                    })
                    : (() => {
                        const { pendingAction: _pendingAction, ...run } = latest.state.run;
                        const current = run.pendingProgram;
                        if (current?.programId !== program.programId
                            || current.nextCallIndex !== program.callIndex) {
                            throw new RunnerExecutionError("TOOL_EXECUTION_ERROR", "PTC_REPLAY_MISMATCH");
                        }
                        return {
                            ...run,
                            pendingProgram: {
                                ...current,
                                nextCallIndex: current.nextCallIndex + 1,
                                resultBytes: current.resultBytes + programResultBytes,
                            },
                        };
                    })();
                const observed = this.withRun(latest, observedRun);
                if (prepared.action.toolId === "load_skill" && observation.kind === "success") {
                    const ref = observation.output;
                    const input = prepared.action.input;
                    if (!isSkillSelection(input) || !isRecord(ref) || ref.source !== "agent"
                        || ref.id !== input.id || ref.version !== input.version) {
                        throw new RunnerExecutionError("TOOL_EXECUTION_ERROR", "Invalid Skill receipt.");
                    }
                    if (observed.state.activeSkill?.source === "user") return observed;
                    return { ...observed, state: { ...observed.state,
                        activeSkill: { id: input.id, version: input.version, source: "agent" } } };
                }
                return observed;
            },
            ...(control === undefined ? {} : { control }),
        });
        this.publishCommittedEvents(committed);
        this.publishCheckpointCommitted(committed, [observationFact]);
        const checkpoint = committed.goal;
        const sourceSequence = committed.events.find((event) =>
            event.eventType === "observation_recorded"
            && event.actionId === prepared.action.actionId)?.sequence;
        const progress = await this.progressAfterToolCommit(checkpoint, committedEvents, [
            ...committed.events,
            ...(startedEvent === undefined ? [] : [startedEvent]),
            ...(finishedEvent === undefined ? [] : [finishedEvent]),
        ], control);
        const stop = await this.superviseToolCompletion(supervision, checkpoint, {
            executionUnitId,
            actionId: prepared.action.actionId,
            toolId: prepared.action.toolId,
            outcome: observation.kind === "success" ? "success" : "failure",
            ...(observation.kind === "failure"
                ? { code: observation.code, retryable: observation.retryable }
                : {}),
            ...(attemptsStarted === undefined ? {} : { attemptsStarted }),
            durationMs: Math.max(0, Math.round(performance.now() - executionStartedAt)),
            ...(sourceSequence === undefined ? {} : { sourceSequence }),
            ...(program === undefined ? {} : { program }),
        }, control, {
            ...options,
            ...(progress === undefined ? {} : { progress }),
        });
        if (stop !== undefined) throw stop;
        return {
            kind: "observed",
            ...(revision === undefined ? {} : { revision }),
            goal: checkpoint,
            observation,
            ...(sourceSequence === undefined ? {} : { sourceSequence }),
        };
    }

    private async consumeToolStream(
        goal: Goal,
        prepared: PreparedToolAction,
        executionUnitId: string,
        control?: ExecutionControl,
        plan?: SandboxExecutionPlan,
    ): Promise<ToolObservation> {
        const stream = prepared.stream;
        if (stream === undefined) {
            return prepared.execute(control, plan);
        }

        let observation: ToolObservation | undefined;
        for await (const event of stream(control, plan)) {
            throwIfAborted(control);
            if (event.kind === "output") {
                if (event.text.length === 0) continue;
                this.publishExecutionEvent(goal, {
                    executionUnitId,
                    actionId: prepared.action.actionId,
                    kind: "tool_output_delta",
                    visibility: "diagnostic",
                    durability: "live",
                    delivery: "delta",
                    coalescingKey: `tool:${prepared.action.actionId}:${event.channel}`,
                    payload: {
                        channel: event.channel,
                        text: event.text,
                    },
                });
                continue;
            }

            if (observation !== undefined) {
                throw new RunnerExecutionError(
                    "TOOL_EXECUTION_ERROR",
                    "Tool stream returned more than one completed Observation",
                );
            }
            observation = validateToolObservation(event.observation);
        }

        if (observation === undefined) {
            throw new RunnerExecutionError(
                "TOOL_EXECUTION_ERROR",
                "Tool stream completed without an Observation",
            );
        }
        return observation;
    }

    private async runLoop(
        initialGoal: Goal,
        authorizedActionId?: string,
        control?: ExecutionControl,
        initialContextLookupResult?: ContextLookupResult,
        initialPreparedAction?: PreparedToolAction,
        initialSandboxPlan?: SandboxExecutionPlan,
        supervision?: ExecutionSupervisor,
    ): Promise<RunnerResult> {
        const activeSupervision = supervision ?? this.createSupervisor();
        const snapshot = this.executionBudgetSnapshot(initialGoal);
        if (snapshot.remainingTimeMs === 0) {
            return this.stopWithBudgetExhausted(initialGoal, "time_limit_exceeded", undefined, activeSupervision);
        }
        if (snapshot.remainingTimeMs === undefined) {
            return this.runLoopBody(
                initialGoal,
                authorizedActionId,
                control,
                initialContextLookupResult,
                initialPreparedAction,
                initialSandboxPlan,
                activeSupervision,
            );
        }
        const parentSignal = control?.signal;
        const budgetController = new AbortController();
        const timer = setTimeout(() => budgetController.abort("budget_time"), snapshot.remainingTimeMs);
        const activeControl: ExecutionControl = parentSignal === undefined
            ? { signal: budgetController.signal }
            : { signal: AbortSignal.any([parentSignal, budgetController.signal]) };
        try {
            return await this.runLoopBody(
                initialGoal,
                authorizedActionId,
                activeControl,
                initialContextLookupResult,
                initialPreparedAction,
                initialSandboxPlan,
                activeSupervision,
            );
        } catch (error) {
            const hostDeadline = parentSignal?.reason instanceof ExecutionBudgetExhaustedError
                && parentSignal.reason.reason === "time_limit_exceeded";
            if (hostDeadline || (budgetController.signal.aborted && !parentSignal?.aborted)) {
                const latest = await this.restore({
                    goalId: initialGoal.id,
                    runId: initialGoal.state.run.id,
                }).catch(() => undefined);
                return this.stopWithBudgetExhausted(latest ?? initialGoal, "time_limit_exceeded", undefined, activeSupervision);
            }
            if (error instanceof ExecutionBudgetExhaustedError) {
                return this.stopWithBudgetExhausted(initialGoal, error.reason, undefined, activeSupervision);
            }
            if (error instanceof StageExecutionFailure && error.original instanceof ExecutionBudgetExhaustedError) {
                return this.stopWithBudgetExhausted(error.committedGoal ?? initialGoal, error.original.reason, undefined, activeSupervision);
            }
            throw error;
        } finally {
            clearTimeout(timer);
        }
    }

    private async runLoopBody(
        initialGoal: Goal,
        authorizedActionId?: string,
        control?: ExecutionControl,
        initialContextLookupResult?: ContextLookupResult,
        initialPreparedAction?: PreparedToolAction,
        initialSandboxPlan?: SandboxExecutionPlan,
        supervision: ExecutionSupervisor = this.createSupervisor(),
    ): Promise<RunnerResult> {
        let transientAuthorization = authorizedActionId;
        let transientSandboxPlan = initialSandboxPlan;
        let contextLookupResult = initialContextLookupResult;
        let toolDiscoveryResult: ToolDiscoveryResult | undefined;
        let preparedAction = initialPreparedAction;
        let contextLookupChainCount = await this.restoreContextLookupChainCount(initialGoal, control);

        const dispatcher = new ToolDispatcher();
        // 当次决定已完成授权、监督及批次绑定。只在本次持有执行权期间复用；
        // 进程重建时没有这份临时能力，必须走已提交 Action 的恢复策略。
        let admitted: {
            plan: SandboxExecutionPlan | undefined;
            events: Iterable<TrajectoryEvent>;
        } | undefined;
        const recovery: Pick<LoopOperations, "resumeProgram" | "resumeAction"> = {
            resumeProgram: async (goal, pendingProgram) => {
                try {
                    goal = await this.continueProgram(goal, control, supervision);
                } catch (error) {
                    if (error instanceof SupervisionStopError) throw error;
                    if (!(error instanceof Error) || error.message !== "PTC_REPLAY_MISMATCH") {
                        throw error;
                    }
                    const latest = await this.restore(
                        { goalId: goal.id, runId: goal.state.run.id },
                        control,
                    );
                    if (latest === undefined) throw error;
                    if (latest.state.run.status !== "running") {
                        return { ok: true, state: latest.state.run };
                    }
                    if (latest.state.run.pendingProgram?.programId !== pendingProgram.programId) return latest;
                    return this.stopWithExecutionError(
                        latest,
                        error instanceof RunnerExecutionError
                            ? error
                            : new RunnerExecutionError("TOOL_EXECUTION_ERROR", "PTC_REPLAY_MISMATCH"),
                        control,
                    );
                }
                if (control?.signal?.aborted && control.signal.reason === "user_cancel_program"
                    && goal.state.run.pendingProgram === undefined) {
                    return { ok: true, state: goal.state.run };
                }
                return goal;
            },
            resumeAction: async (goal, pendingAction) => {
                if (transientAuthorization !== pendingAction.action.actionId) {
                    return this.actionNotAuthorized(
                        { goalId: goal.id, runId: goal.state.run.id },
                        transientAuthorization,
                    );
                }

                const executionAction = resolveActionExecutionAction(pendingAction);

                const admittedAction = admitted;
                admitted = undefined;
                let effectivePlan: SandboxExecutionPlan | undefined = undefined;
                if (admittedAction) {
                    effectivePlan = admittedAction.plan;
                } else if (
                    transientSandboxPlan !== undefined
                    && (transientSandboxPlan.actionId === undefined || transientSandboxPlan.actionId === pendingAction.action.actionId)
                    && (this.workspaceRoot === undefined || transientSandboxPlan.workspaceRoot === this.workspaceRoot)
                ) {
                    effectivePlan = transientSandboxPlan;
                } else if (this.sandboxPlanResolver !== undefined && this.workspaceRoot !== undefined) {
                    effectivePlan = await this.sandboxPlanResolver({
                        workspaceRoot: this.workspaceRoot,
                        action: executionAction,
                        effectiveScope: pendingAction.effectiveSandboxScope,
                    });
                }

                let validated: PreparedToolAction;

                try {
                    validated = preparedAction === undefined
                        ? prepareToolAction(
                            goal,
                            executionAction,
                            this.toolRegistry,
                            this.toolPolicy,
                            false,
                            control,
                            effectivePlan,
                            this.traceSink,
                        )
                        : preparedAction;
                    preparedAction = undefined;
                } catch (error) {
                    if (isExecutionAbortedError(error)) {
                        throw error;
                    }

                    throwIfAborted(control);

                    const stableError = toStableExecutionError(error)
                        ?? new RunnerExecutionError(
                            "TOOL_EXECUTION_ERROR",
                            error instanceof Error ? error.message : String(error),
                        );

                    return this.stopWithExecutionError(goal, stableError, control);
                }

                if (validated.registration.kind === "program") {
                    const executionUnitId = await this.findProgramExecutionUnit(goal, validated.action.actionId, control);
                    // 审批等待检查点已经消费该批次项；此处只接手已暂存的程序。
                    const blocked = await this.checkArchitectureApproval(goal, control);
                    if (blocked !== undefined) return blocked;
                    await this.superviseOrThrow(supervision, {
                        kind: "BeforeToolExecution",
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        stepIndex: goal.state.run.stepCount + 1,
                        executionUnitId,
                        actionId: validated.action.actionId,
                        toolId: validated.action.toolId,
                        ...(goal.state.run.pendingActionBatch === undefined
                            ? {}
                            : { batchId: goal.state.run.pendingActionBatch.batchId }),
                        ...(pendingAction.attemptsStarted === undefined
                            ? {}
                            : { attempt: pendingAction.attemptsStarted + 1 }),
                    }, goal, { executionUnitId }, control);
                    goal = await this.beginProgram(goal, validated.action, executionUnitId, undefined, control);
                    transientAuthorization = undefined;
                    return goal;
                }

                const executionUnitId = pendingAction.executionUnitId ?? createExecutionUnitId();
                if (!admittedAction) {
                    await this.superviseOrThrow(supervision, {
                        kind: "BeforeToolExecution",
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        stepIndex: goal.state.run.stepCount + 1,
                        executionUnitId,
                        actionId: validated.action.actionId,
                        toolId: validated.action.toolId,
                        ...(goal.state.run.pendingActionBatch === undefined
                            ? {}
                            : { batchId: goal.state.run.pendingActionBatch.batchId }),
                        ...(pendingAction.attemptsStarted === undefined
                            ? {}
                            : { attempt: pendingAction.attemptsStarted + 1 }),
                    }, goal, { executionUnitId }, control);
                }
                const outcome = await this.executeToolAndObserve(
                    goal,
                    validated,
                    executionUnitId,
                    control,
                    effectivePlan,
                    undefined,
                    admittedAction?.events,
                    supervision,
                );
                transientAuthorization = undefined;
                transientSandboxPlan = undefined;

                if (outcome.kind === "stopped") {
                    return outcome.result;
                }

                goal = outcome.goal;
                contextLookupResult = undefined;
                contextLookupChainCount = 0;
                return goal;
            },
        };

        const decideAndDispatch = async (goal: Goal): Promise<Goal | RunnerResult> => {
            const executionUnitId = goal.state.run.pendingThink?.executionUnitId
                ?? goal.state.run.pendingModelRepair?.executionUnitId
                ?? createExecutionUnitId();
            const session = await this.openWorkingMemorySession(goal, control);

            this.publishExecutionEvent(goal, {
                executionUnitId,
                kind: "step_started",
                visibility: "public",
                durability: "live",
                delivery: "control",
                payload: {
                    stepCount: goal.state.run.stepCount + 1,
                },
            });

            let expectedStageKey: string | undefined;

            try {
                let normalized: NormalizedExecution;
                let answerFromModelText: GoalMessageSource | undefined;
                /** 本次 Decide 新建的批次剩余项；来自队列时为 undefined。 */
                let decidedBatch: PendingActionBatch | undefined;
                /** 队首是否取自既有队列。 */
                let consumedFromBatch = false;
                try {
                    throwIfAborted(control);
                    const tools = this.getAuthorizedToolDefinitions(goal, control);
                    if (goal.state.run.purpose === undefined && this.coreToolIds.size > 0) {
                        const run = goal.state.run;
                        const missing = tools.map(tool => tool.id).filter(id =>
                            this.coreToolIds.has(id) && !run.exposedToolIds.includes(id));
                        if (missing.length) {
                            goal = this.withRun(goal, { ...run, exposedToolIds: [...run.exposedToolIds, ...missing] });
                        }
                    }
                    const stageFeedback = stageReviewFeedback(goal, executionUnitId);
                    const refreshProgress = async () => {
                        const progress = await decisionProgress(goal, session.evidenceIndex, this.trajectoryStore,
                            this.workspaceRoot, control?.signal);
                        return this.attachProgressRisk(goal, progress, { supervision });
                    };
                    const stepInput: StepExecutionInput = {
                        goal,
                        unattended: this.unattended,
                        ...(!goal.state.run.pendingActionBatch ? {
                            progress: await refreshProgress(),
                        } : {}),
                        authorizedTools: tools,
                        exposedToolIds: goal.state.run.exposedToolIds,
                        ...(stageFeedback === undefined ? {} : { runtimeFeedback: stageFeedback }),
                        workingMemory: session.workingMemory,
                        ...(control === undefined ? {} : { control }),
                        ...(contextLookupResult === undefined
                            ? {}
                            : { contextLookupResult }),
                        ...(toolDiscoveryResult === undefined
                            ? {}
                            : { toolDiscoveryResult }),
                        executionUnitId,
                        modelLifecycle: this.createModelLifecyclePort(supervision),
                        ...(this.executionStream === undefined
                            ? {}
                            : { executionStream: this.executionStream }),
                    };
                    const stepOrdinal = goal.state.run.stepCount + 1;
                    const thinkInputBoundary = createThinkInputBoundary(stepInput, stepOrdinal);
                    const thinkHistory = await this.restoreThinkHistory(
                        goal, stepOrdinal, executionUnitId, thinkInputBoundary, control,
                    );
                    const decide = createDecisionSession({
                        executor: this.executor,
                        input: stepInput,
                        refreshProgress,
                        thinkHistory,
                        budget: active => this.hasExecutionBudgetPolicy(active) ? this.executionBudgetSnapshot(active) : undefined,
                        guidanceFor: (activeGoal, progress, budget) => this.deriveDecideGuidance(
                            activeGoal,
                            progress,
                            budget,
                            session.evidenceIndex.events.values(),
                            supervision,
                        ),
                    });
                        const pendingRepair = goal.state.run.pendingModelRepair;
                        if (pendingRepair?.stage === "think") {
                            const request = await this.restoreThinkRequest(
                                goal,
                                pendingRepair,
                                thinkInputBoundary,
                                control,
                            );
                            const recoveredThink = await this.executeThinkRepair(
                                goal,
                                stepInput,
                                request,
                                thinkInputBoundary,
                                thinkHistory,
                                control,
                                supervision,
                            );
                            goal = recoveredThink.goal;
                            thinkHistory.push(recoveredThink.exchange);
                        }

                        while (true) {
                            throwIfAborted(control);
                            const decideBoundary = this.createRepairInputBoundary(
                                thinkInputBoundary,
                                "decide",
                                goal.state.run.pendingThink?.latestThinkEventId,
                            );
                            const decided = await this.executeRepairableModelStage(
                                goal,
                                stepInput,
                                "decide",
                                decideBoundary,
                                undefined,
                                decide,
                                async (activeGoal, operationResult: { readonly result: DecideStageResult; readonly fromBatch?: boolean }) => {
                                    const result = operationResult.result;
                                    if (result.kind === "decision" && (result.decision.kind === "run_stage_update" || result.decision.kind === "run_stage_complete")) {
                                        expectedStageKey = stageRequestKey(activeGoal);
                                        const latest = await this.restore({ goalId: activeGoal.id, runId: activeGoal.state.run.id }, control);
                                        if (latest !== undefined && stageRequestKey(latest) !== expectedStageKey) {
                                            throw new StaleStageRequestError(latest);
                                        }
                                    }
                                    const fromBatch = operationResult.fromBatch === true;
                                    if (result.modelContextFrame !== undefined
                                        && result.modelContextFrame.stage !== "decide") {
                                        throw createRunnerFeedbackError(
                                            new RunnerExecutionError("INVALID_AGENT_DECISION", "Decide frame stage is invalid"),
                                            activeGoal,
                                            executionUnitId,
                                            "decide",
                                            "output_contract",
                                        );
                                    }
                                    if (result.kind === "request_think") {
                                        const thinkGoal = result.goal.trim();
                                        if (thinkGoal.length === 0) {
                                            throw createRunnerFeedbackError(
                                                new RunnerExecutionError("INVALID_AGENT_DECISION", "Think goal must not be blank"),
                                                activeGoal,
                                                executionUnitId,
                                                "decide",
                                                "decision_semantics",
                                            );
                                        }
                                        return { stageResult: { ...result, goal: thinkGoal } };
                                    }
                                    if (result.kind === "assistant_message") {
                                        throw new ModelStageFeedbackError(createRuntimeFeedback({
                                            goalId: activeGoal.id,
                                            runId: activeGoal.state.run.id,
                                            executionUnitId,
                                            stepOrdinal: activeGoal.state.run.stepCount + 1,
                                            stage: "decide",
                                            origin: "output_contract",
                                            code: "NO_USABLE_RESULT",
                                            attempt: 1,
                                            issues: [{
                                                code: "no_usable_result",
                                                path: ["toolCalls"],
                                                message: "Return one declared tool call, or a non-empty text answer.",
                                            }],
                                            constraints: ["A text-only answer is accepted as an assistant message but does not advance the task. Continue the original task with one declared tool call."],
                                        }), "A text-only answer does not advance the task.", undefined,
                                        result.modelContextFrame?.nativeIdentity?.provider === "openai-compatible" ? undefined : result.text,
                                        result.modelContextFrame?.modelCallId);
                                    }
                                    const queue = result.kind === "batch" ? result.decisions.slice(1) : [];
                                    if (result.kind === "batch" && result.decisions.some(decision => decision.kind !== "tool_call")) {
                                        throw new ModelStageFeedbackError(createRuntimeFeedback({
                                            goalId: activeGoal.id, runId: activeGoal.state.run.id, executionUnitId,
                                            stepOrdinal, stage: "decide", origin: "output_contract", code: "INVALID_AGENT_DECISION", attempt: 1,
                                            issues: [{ code: "multiple_tool_calls", path: ["toolCalls"], message: "This batch was not applied. Call exactly one declared system tool, such as one system_find_tools query, then wait for its result." }],
                                            constraints: ["System control calls cannot be batched. Continue the original task with one declared tool call."],
                                        }), "System calls cannot be batched");
                                    }
                                    const businessQueue = queue.flatMap(decision => decision.kind === "tool_call" ? [decision.action] : []);
                                    const normalizedDecision = this.validateDecisionForStage(
                                        activeGoal,
                                        result.kind === "batch" ? result.decisions[0]! : result.decision,
                                        executionUnitId,
                                        control,
                                        session,
                                        fromBatch || result.kind === "batch",
                                    );
                                    if (normalizedDecision.decision.kind === "tool_call" && session !== undefined) {
                                        const seen = new Set([...session.evidenceIndex.events.values()]
                                            .flatMap(event => event.eventType === "action_staged" ? [event.actionId] : []));
                                        const conflict = [normalizedDecision.decision.action, ...businessQueue].find(action => {
                                            if (seen.has(action.actionId)) return true;
                                            seen.add(action.actionId);
                                            return false;
                                        });
                                        if (conflict) {
                                            const actionId = conflict.actionId;
                                            throw createRunnerFeedbackError(
                                                new RunnerExecutionError(
                                                    "INVALID_AGENT_DECISION",
                                                    `Action ${actionId} is duplicated or already committed and must not be replayed`,
                                                ),
                                                activeGoal,
                                                executionUnitId,
                                                "decide",
                                                "output_contract",
                                                ["Continue with a new Action that has not been committed yet."],
                                            );
                                        }
                                    }
                                    this.validateEvidenceForStage(
                                        activeGoal,
                                        normalizedDecision.decision,
                                        session,
                                        executionUnitId,
                                    );
                                    this.validateDecisionPatchForStage(
                                        activeGoal, normalizedDecision.decision, session, executionUnitId,
                                    );
                                    if (normalizedDecision.decision.kind === "complete") {
                                        const latest = await refreshProgress();
                                        await this.superviseOrThrow(supervision, {
                                            kind: "BeforeCompletion",
                                            goalId: activeGoal.id,
                                            runId: activeGoal.state.run.id,
                                            stepIndex: activeGoal.state.run.stepCount + 1,
                                            executionUnitId,
                                            decisionKind: "complete",
                                        }, activeGoal, {
                                            executionUnitId,
                                            stage: "decide",
                                            progress: latest,
                                        }, control);
                                        const review = completionReview(activeGoal, executionUnitId, latest,
                                            session.evidenceIndex, this.executionBudgetSnapshot(activeGoal));
                                        if (review) throw new ModelStageFeedbackError(review, "Review unresolved checks");
                                    }
                                    if (normalizedDecision.decision.kind === "submit_spec") {
                                        await this.validateSpecDraftForStage(
                                            activeGoal,
                                            normalizedDecision.decision,
                                            executionUnitId,
                                        );
                                    }
                                    return {
                                        stageResult: {
                                            ...result,
                                            kind: "decision" as const,
                                            decision: normalizedDecision.decision,
                                        },
                                        rejectedTool: normalizedDecision.rejectedTool,
                                        ...(normalizedDecision.preparedToolAction === undefined
                                            ? {}
                                            : { preparedToolAction: normalizedDecision.preparedToolAction }),
                                        ...(normalizedDecision.acceptedContextNotes === undefined
                                            ? {}
                                            : { acceptedContextNotes: normalizedDecision.acceptedContextNotes }),
                                        ...(queue.length === 0 || normalizedDecision.decision.kind !== "tool_call"
                                            ? {}
                                            : { pendingBatch: { batchId: randomUUID(), remaining: businessQueue } }),
                                        ...(fromBatch ? { batchConsumed: true } : {}),
                                    };
                                },
                                control,
                                (activeGoal, operationResult) => {
                                    const rejected = operationResult.result;
                                    if (!("publicTextBlocks" in rejected) || rejected.publicTextBlocks === undefined) {
                                        return activeGoal;
                                    }
                                    return this.appendProcessTextMessages(
                                        activeGoal,
                                        rejected.publicTextBlocks,
                                        rejected.modelContextFrame?.modelCallId,
                                        executionUnitId,
                                    );
                                },
                                supervision,
                            );
                            goal = decided.goal;
                            const stageResult = decided.result.stageResult;
                            decidedBatch = "pendingBatch" in decided.result ? decided.result.pendingBatch : undefined;
                            consumedFromBatch = "batchConsumed" in decided.result && decided.result.batchConsumed === true;
                            if (decidedBatch !== undefined && "decision" in stageResult) {
                                // 记录一次模型响应产生的多调用批次，供 Trajectory/界面与单调用、零调用、无可用结果区分。
                                await this.appendTrajectory({
                                    goalId: goal.id,
                                    runId: goal.state.run.id,
                                    phase: "executing",
                                    executionUnitId,
                                    eventType: "decide_batch_accepted",
                                    payload: {
                                        type: "decide_batch_accepted",
                                        batchId: decidedBatch.batchId,
                                        callIds: [stageResult.decision.kind === "tool_call"
                                            ? stageResult.decision.action.actionId : "",
                                            ...decidedBatch.remaining.map(action => action.actionId)].filter(id => id.length > 0),
                                        remainingCount: decidedBatch.remaining.length,
                                    },
                                }, control);
                            }

                            if (stageResult.kind === "request_think") {
                                const requestId = randomUUID();
                                const requestedFact: TrajectoryEventDraft = {
                                    goalId: goal.id,
                                    runId: goal.state.run.id,
                                    phase: "executing",
                                    executionUnitId,
                                    stepIndex: stepOrdinal,
                                    ...(goal.state.run.pendingThink === undefined
                                        ? {}
                                        : { parentEventId: goal.state.run.pendingThink.latestThinkEventId }),
                                    eventType: "think_requested",
                                    payload: {
                                        type: "think_requested",
                                        requestId,
                                        stepOrdinal,
                                        goal: stageResult.goal,
                                    },
                                };
                                const requested = await this.commitThinkRequestForRepair(
                                    goal,
                                    requestedFact as Extract<TrajectoryEventDraft, { readonly eventType: "think_requested" }>,
                                    stepInput,
                                    thinkInputBoundary,
                                    stageResult.modelContextFrame === undefined
                                        ? undefined
                                        : {
                                            ...stageResult.modelContextFrame,
                                            executionUnitId,
                                            stepIndex: stepOrdinal,
                                        },
                                    control,
                                );
                                goal = requested.goal;
                                const request = await this.restoreThinkRequest(
                                    goal,
                                    goal.state.run.pendingModelRepair!,
                                    thinkInputBoundary,
                                    control,
                                );
                                const completedThink = await this.executeThinkRepair(
                                    goal,
                                    stepInput,
                                    request,
                                    thinkInputBoundary,
                                    thinkHistory,
                                    control,
                                    supervision,
                                );
                                goal = completedThink.goal;
                                thinkHistory.push(completedThink.exchange);
                                continue;
                            }

                            if (stageResult.modelContextFrame !== undefined) {
                                goal = await this.commitStageCheckpoint(
                                    goal,
                                    [],
                                    control,
                                    {
                                        ...stageResult.modelContextFrame,
                                        // 流式过程消息已在模型生成期间提交；本次已接受的 frame
                                        // 以包含这些消息的 Conversation 为后续 diff 基线。
                                        conversationPosition: goal.state.messages.length,
                                        executionUnitId,
                                        stepIndex: stepOrdinal,
                                    },
                                    expectedStageKey,
                                );
                            }
                            normalized = {
                                decision: stageResult.decision,
                                ...(stageResult.modelContextFrame?.modelCallId === undefined
                                    ? {}
                                    : { modelCallId: stageResult.modelContextFrame.modelCallId }),
                                ...(!("rejectedTool" in decided.result) || decided.result.rejectedTool === undefined ? {} : { rejectedTool: decided.result.rejectedTool }),
                                ...(!("preparedToolAction" in decided.result)
                                    || decided.result.preparedToolAction === undefined
                                    ? {}
                                    : { preparedToolAction: decided.result.preparedToolAction }),
                                ...(!("acceptedContextNotes" in decided.result)
                                    || decided.result.acceptedContextNotes === undefined
                                    ? {}
                                    : { acceptedContextNotes: decided.result.acceptedContextNotes }),
                            };
                            // 普通模型正文在生成时已经持久化；无工具响应结束时提升为同源正式答复。
                            const publicTextBlocks = "publicTextBlocks" in stageResult
                                ? stageResult.publicTextBlocks
                                : undefined;
                            if (publicTextBlocks !== undefined && publicTextBlocks.length > 0) {
                                if (normalized.decision.kind === "complete") {
                                    const finalized = this.finalizeModelTextAnswer(
                                        goal,
                                        publicTextBlocks,
                                        normalized.modelCallId,
                                        executionUnitId,
                                        normalized.decision.summary,
                                    );
                                    goal = finalized.goal;
                                    answerFromModelText = finalized.source;
                                } else {
                                    goal = this.appendProcessTextMessages(
                                        goal,
                                        publicTextBlocks,
                                        normalized.modelCallId,
                                        executionUnitId,
                                    );
                                }
                            }
                            break;
                        }
                } catch (error) {
                    // 阶段调用中途已提交的 Goal 必须优先于进入调用前的快照，否则已提交事实会被旧快照覆盖。
                    if (error instanceof RunnerExecutionError && error.committedGoal !== undefined) {
                        goal = error.committedGoal;
                    }
                    if (isExecutionAbortedError(error)) {
                        throw error;
                    }
                    if (error instanceof SupervisionStopError) {
                        throw error;
                    }

                    if (error instanceof StageCheckpointFailure) {
                        throw error.original;
                    }
                    if (error instanceof TrajectoryCommitMarkerError) {
                        throw error;
                    }
                    if (error instanceof StaleStageRequestError) throw error;
                    if (error instanceof ExecutionBudgetExhaustedError) {
                        return this.stopWithBudgetExhausted(goal, error.reason);
                    }

                    throwIfAborted(control);

                    const stableError = toStableExecutionError(error);
                    if (stableError !== undefined) {
                        return this.stopWithExecutionError(goal, stableError, control);
                    }
                    if (error instanceof ContextLookupProtocolError) {
                        return this.invalidContextLookup(error.message);
                    }
                    if (error instanceof StageExecutionFailure) {
                        if (error.original instanceof TrajectoryCommitMarkerError) {
                            throw error.original;
                        }
                        // Steer 在模型流内打断了提交：已提交的正文增量先采纳，再交回
                        // 同一个 pending Steer 处理器重采样，信号不得退化为阶段终态。
                        if (error.original instanceof PendingSteerAcceptedError) {
                            if (error.committedGoal !== undefined) {
                                goal = error.committedGoal;
                            }
                            goal = await this.applyPendingSteers(goal, control);
                            return goal;
                        }
                        if (error.committedGoal !== undefined) {
                            goal = error.committedGoal;
                        }
                        if (error.original instanceof ExecutionBudgetExhaustedError) {
                            return this.stopWithBudgetExhausted(goal, error.original.reason);
                        }
                        const stageError = toStableExecutionError(error.original);
                        if (stageError !== undefined) {
                            return this.stopWithExecutionError(goal, stageError, control);
                        }
                        // 未归类的阶段错误无法通过重试同一阶段修复；必须收敛为终态，
                        // 否则 Run 会无限停留在 running 且除取消外没有出口。
                        return this.stopWithExecutionError(
                            goal,
                            new RunnerExecutionError(
                                "INVALID_AGENT_DECISION",
                                error.message,
                            ),
                            control,
                        );
                    }

                    // 非协议 Executor 异常规范化为当前 fail Decision；错误文本保持
                    // 用户可见内容。
                    const failureMessage = error instanceof Error ? error.message : String(error);
                    const decision: AgentDecision = {
                        kind: "fail",
                        error: failureMessage,
                    };
                    await this.appendTrajectory({
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        phase: "executing",
                        executionUnitId,
                        eventType: "execution_error",
                        payload: {
                            type: "execution_error",
                            code: "EXECUTOR_FAILURE",
                            message: failureMessage,
                        },
                    }, control);

                    const nextRun = this.applyTransition(goal.state.run, {
                        kind: "decision",
                        decision,
                    });
                    const nextGoal = this.appendDecisionMessage(
                        this.withRun(goal, nextRun),
                        decision,
                        executionUnitId,
                    );

                    const closedEpochFact = this.contextEpochClosedFact(nextGoal, "run_failed");
                    this.reportLifecycle(supervision, {
                        kind: "BeforeTermination",
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        stepIndex: goal.state.run.stepCount + 1,
                        executionUnitId,
                        outcome: "failed",
                        reason: "EXECUTOR_FAILURE",
                    });
                    const finalizedGoal = await this.attachTerminalFinalization(
                        nextGoal,
                        {
                            reason: "execution_error",
                            code: "EXECUTOR_FAILURE",
                            summary: failureMessage,
                        },
                        control === undefined ? {} : { control },
                    );
                    goal = await this.commitDecision(
                        finalizedGoal,
                        [
                            ...(closedEpochFact === undefined ? [] : [closedEpochFact]),
                        ],
                        undefined,
                        control,
                    );
                    contextLookupResult = undefined;
                    return goal;
                }

                toolDiscoveryResult = undefined;
                const contextNoteDrafts = toContextNoteEventDrafts(
                    normalized.acceptedContextNotes,
                    goal.id,
                    goal.state.run.id,
                    executionUnitId,
                );
                let acceptedPatch: AcceptedMemoryPatchInput | undefined;
                try {
                    acceptedPatch = this.normalizeDecisionPatch(
                        goal,
                        normalized.decision,
                        session,
                        2,
                    );
                } catch (error) {
                    if (isExecutionAbortedError(error)) {
                        throw error;
                    }

                    throwIfAborted(control);
                    const stableError = toStableExecutionError(error)
                        ?? new RunnerExecutionError(
                            "INVALID_MEMORY_PATCH",
                            error instanceof Error ? error.message : String(error),
                        );
                    return this.stopWithExecutionError(goal, stableError, control);
                }

                if (normalized.decision.kind === "tool_discovery") {
                    const discovered = findTools(
                        normalized.decision.query,
                        this.getAuthorizedToolDefinitions(goal, control),
                    );
                    const nextRun = this.applyTransition(goal.state.run, {
                        kind: "tool_discovery",
                        decision: normalized.decision,
                        matchedToolIds: discovered.tools.map((tool) => tool.id),
                    });
                    const nextGoal = this.withRun(goal, nextRun);
                    goal = await this.commitDecision(
                        nextGoal,
                        [{
                            goalId: goal.id,
                            runId: goal.state.run.id,
                            phase: "executing",
                            executionUnitId,
                            eventType: "decision_received",
                            payload: {
                                type: "decision_received",
                                decision: normalized.decision,
                                ...(normalized.thought !== undefined ? { thought: normalized.thought } : {}),
                            },
                        }, ...contextNoteDrafts],
                        acceptedPatch,
                        control,
                    );
                    toolDiscoveryResult = discovered;
                    contextLookupResult = undefined;
                    return goal;
                }

                if (normalized.decision.kind === "context_lookup") {
                    if (contextLookupChainCount >= 3) {
                        return {
                            ok: false,
                            error: {
                                code: "CONTEXT_LOOKUP_CHAIN_LIMIT",
                                message: `${CONTEXT_LOOKUP_CHAIN_LIMIT_CODE}: Executing lookup chain exceeds 3 queries`,
                            },
                        };
                    }

                    throwIfAborted(control);
                    let invocation;
                    try {
                        invocation = await invokeContextLookup({
                            goal,
                            request: normalized.decision,
                            phase: "executing",
                            ...(this.contextLookupPort === undefined
                                ? {}
                                : { port: this.contextLookupPort }),
                            ...(this.trajectoryStore === undefined ? {} : { trajectoryStore: this.trajectoryStore }),
                            executionUnitId,
                            ...(control === undefined ? {} : { control }),
                        });
                    } catch (error) {
                        if (error instanceof ContextLookupProtocolError) {
                            return this.invalidContextLookup(error.message);
                        }
                        throw error;
                    }
                    throwIfAborted(control);

                    const nextRun = this.applyTransition(goal.state.run, {
                        kind: "context_lookup",
                        request: invocation.request,
                    });
                    const nextGoal = this.withRun(goal, nextRun);
                    goal = await this.commitDecision(
                        nextGoal,
                        [
                            {
                                goalId: goal.id,
                                runId: goal.state.run.id,
                                phase: "executing",
                                executionUnitId,
                                eventType: "decision_received",
                                payload: {
                                    type: "decision_received",
                                    decision: invocation.request,
                                    ...(normalized.thought !== undefined ? { thought: normalized.thought } : {}),
                                },
                            },
                            ...contextNoteDrafts,
                            ...invocation.facts,
                        ],
                        undefined,
                        control,
                    );
                    contextLookupResult = invocation.result;
                    contextLookupChainCount += 1;
                    return goal;
                }

                if (normalized.decision.kind === "context_checkpoint") {
                    if (goal.state.run.pendingAction !== undefined) {
                        return this.stopWithExecutionError(
                            goal,
                            new RunnerExecutionError(
                                "INVALID_AGENT_DECISION",
                                "context_checkpoint cannot advance with a pending Action",
                            ),
                            control,
                        );
                    }
                    const currentEpoch = goal.state.run.contextEpoch;
                    const messages = goal.state.messages;
                    const newStart = selectLatestConversationStart(
                        messages,
                        currentEpoch.conversationStartIndex,
                    );
                    const nextEpoch = advanceContextEpoch(
                        currentEpoch,
                        messages,
                        newStart,
                        goal.state.run.committedThroughSequence + 1,
                        { originRunId: goal.state.run.id },
                    );
                    const closedEpoch = toEpochRange(
                        currentEpoch,
                        messages.length,
                        goal.state.run.committedThroughSequence,
                    );
                    const {
                        pendingThink: _pendingThink,
                        pendingModelRepair: _pendingModelRepair,
                        ...runWithoutPendingThink
                    } = goal.state.run;
                    const nextGoal = this.withRun(goal, {
                        ...runWithoutPendingThink,
                        exposedToolIds: [],
                        contextEpoch: nextEpoch,
                    });
                    goal = await this.commitDecision(nextGoal, [{
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        phase: "executing",
                        executionUnitId,
                        eventType: "context_epoch_advanced",
                        payload: {
                            type: "context_epoch_advanced",
                            closedEpoch,
                            openedEpoch: nextEpoch,
                            reason: "input_threshold",
                        },
                    }, ...contextNoteDrafts], acceptedPatch, control);
                    contextLookupResult = undefined;
                    contextLookupChainCount = 0;
                    return goal;
                }

                if (normalized.decision.kind === "ask_user") {
                    const normalizedReq = normalizeAskUserRequest(normalized.decision.questions);
                    const pendingInteraction: PendingInteractionAskUser = {
                        kind: "ask_user",
                        requestId: normalizedReq.requestId,
                        questions: normalizedReq.questions,
                    };

                    const nextRun = this.applyTransition(goal.state.run, {
                        kind: "stage_interaction",
                        interaction: pendingInteraction,
                    });
                    const transitionedGoal = this.withRun(goal, nextRun);
                    const formattedContent = this.formatAskUserQuestions(normalizedReq.questions);
                    const nextGoal = this.appendAssistantContent(transitionedGoal, formattedContent, {
                        purpose: "notice",
                        source: { kind: "runtime_notice", noticeId: `ask_user:${normalizedReq.requestId}` },
                    });

                    const decisionFact: TrajectoryEventDraft = {
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        phase: "executing",
                        executionUnitId,
                        eventType: "decision_received",
                        payload: {
                            type: "decision_received",
                            decision: normalized.decision,
                            ...(normalized.thought !== undefined ? { thought: normalized.thought } : {}),
                        },
                    };

                    const waitingFact: TrajectoryEventDraft = {
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        phase: "executing",
                        executionUnitId,
                        eventType: "run_waiting",
                        payload: {
                            type: "run_waiting",
                            reason: "ask_user",
                            requestId: normalizedReq.requestId,
                        },
                    };

                    goal = await this.commitDecision(
                        nextGoal,
                        [decisionFact, ...contextNoteDrafts, waitingFact],
                        acceptedPatch,
                        control,
                    );
                    contextLookupResult = undefined;
                    contextLookupChainCount = 0;
                    return goal;
                }

                if (normalized.decision.kind === "tool_call") {
                    const validated = normalized.preparedToolAction;
                    const action = normalized.decision.action;
                    await this.appendTrajectory({
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        phase: "executing",
                        executionUnitId,
                        eventType: "decision_received",
                        payload: {
                            type: "decision_received",
                            decision: {
                                ...normalized.decision,
                                action,
                            },
                            ...(normalized.thought !== undefined ? { thought: normalized.thought } : {}),
                        },
                    }, control);

                    const actionBatchId = decidedBatch?.batchId
                        ?? (consumedFromBatch ? goal.state.run.pendingActionBatch?.batchId : undefined);
                    await this.superviseOrThrow(supervision, {
                        kind: "BeforeToolExecution",
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        stepIndex: goal.state.run.stepCount + 1,
                        executionUnitId,
                        actionId: action.actionId,
                        toolId: action.toolId,
                        ...(actionBatchId === undefined ? {} : { batchId: actionBatchId }),
                    }, goal, { executionUnitId }, control);
                    if (decidedBatch !== undefined) {
                        supervision.registerToolBatch({
                            batchId: decidedBatch.batchId,
                            actionIds: [
                                action.actionId,
                                ...decidedBatch.remaining.map((action) => action.actionId),
                            ],
                        });
                    }

                    if (normalized.rejectedTool !== undefined) {
                        goal = (await this.settleDeniedToolAction({
                            goal,
                            prepared: { action },
                            executionUnitId,
                            code: normalized.rejectedTool.code,
                            reason: normalized.rejectedTool.message,
                            control,
                            batchPatch: this.pendingBatchPatch(goal, decidedBatch, consumedFromBatch),
                            acceptedPatch,
                            extraFacts: contextNoteDrafts,
                            supervision,
                        })).goal;
                        contextLookupResult = undefined;
                        contextLookupChainCount = 0;
                        return goal;
                    }
                    if (validated === undefined) {
                        return this.stopWithExecutionError(
                            goal,
                            new RunnerExecutionError("INVALID_AGENT_DECISION", "Tool Action passed validation without a prepared Action"),
                            control,
                        );
                    }

                    try {
                        validateActionLifecycle(goal, validated.action);
                    } catch (error) {
                        if (isExecutionAbortedError(error)) {
                            throw error;
                        }

                        throwIfAborted(control);

                        const stableError = toStableExecutionError(error)
                            ?? new RunnerExecutionError(
                                "INVALID_AGENT_DECISION",
                                error instanceof Error ? error.message : String(error),
                            );

                        return this.stopWithExecutionError(goal, stableError, control);
                    }

                    if (validated.registration.kind === "program") {
                        if (this.trajectoryStore === undefined) {
                            return this.stopWithExecutionError(goal, new RunnerExecutionError(
                                "TOOL_EXECUTION_ERROR", "PTC requires a Trajectory store",
                            ), control);
                        }
                        const authorization = await this.authorizeToolAction(goal, validated, control);
                        if (authorization.kind === "deny") {
                            goal = (await this.settleDeniedToolAction({
                                goal,
                                prepared: validated,
                                executionUnitId,
                                reason: authorization.reason,
                                control,
                                batchPatch: this.pendingBatchPatch(goal, decidedBatch, consumedFromBatch),
                                acceptedPatch,
                                extraFacts: contextNoteDrafts,
                                supervision,
                            })).goal;
                            return goal;
                        }
                        if (authorization.kind === "approval") {
                            const stagedRun = this.applyTransition(goal.state.run, {
                                kind: "stage_action",
                                action: validated.action,
                                executionUnitId,
                                status: "awaiting_approval",
                                approvalKind: authorization.approvalKind,
                            });
                            Object.assign(stagedRun, this.pendingBatchPatch(goal, decidedBatch, consumedFromBatch));
                            goal = await this.commitDecision(this.withRun(goal, stagedRun), [{
                                goalId: goal.id,
                                runId: goal.state.run.id,
                                phase: "executing",
                                actionId: validated.action.actionId,
                                eventType: "action_staged",
                                payload: {
                                    type: "action_staged",
                                    action: validated.action,
                                    approvalStatus: "awaiting_approval",
                                    approvalKind: authorization.approvalKind,
                                },
                            }, ...contextNoteDrafts], acceptedPatch, control);
                            return goal;
                        }
                        const blocked = await this.checkArchitectureApproval(goal, control);
                        if (blocked !== undefined) return blocked;
                        goal = await this.beginProgram(
                            goal,
                            validated.action,
                            executionUnitId,
                            acceptedPatch,
                            control,
                            contextNoteDrafts,
                            { decided: decidedBatch, consumed: consumedFromBatch },
                        );
                        return goal;
                    }

                    const authorization = await this.authorizeToolAction(goal, validated, control);
                    const { effectiveSandboxScope } = authorization;

                    if (authorization.kind === "deny") {
                        goal = (await this.settleDeniedToolAction({
                            goal,
                            prepared: validated,
                            executionUnitId,
                            reason: authorization.reason,
                            control,
                            batchPatch: this.pendingBatchPatch(goal, decidedBatch, consumedFromBatch),
                            acceptedPatch,
                            extraFacts: contextNoteDrafts,
                            supervision,
                        })).goal;
                        contextLookupResult = undefined;
                        contextLookupChainCount = 0;
                        return goal;
                    }

                    if (authorization.kind === "approval") {
                        throwIfAborted(control);
                        const hasCustomSandboxScope = effectiveSandboxScope.extraFiles.length > 0 || effectiveSandboxScope.network !== "none";
                        const approvalKind = authorization.approvalKind;
                        const stagedRun = this.applyTransition(goal.state.run, {
                            kind: "stage_action",
                            action: validated.action,
                            executionUnitId,
                            status: "awaiting_approval",
                            approvalKind,
                            ...(hasCustomSandboxScope ? { effectiveSandboxScope } : {}),
                        });
                        Object.assign(stagedRun, this.pendingBatchPatch(goal, decidedBatch, consumedFromBatch));
                        const stagedGoal = this.withRun(goal, stagedRun);

                        goal = await this.commitDecision(
                            stagedGoal,
                            [{
                                goalId: goal.id,
                                runId: goal.state.run.id,
                                phase: "executing",
                                executionUnitId,
                                actionId: validated.action.actionId,
                                eventType: "action_staged",
                                payload: {
                                    type: "action_staged",
                                    action: validated.action,
                                    approvalStatus: "awaiting_approval",
                                    approvalKind,
                                    ...(hasCustomSandboxScope ? { effectiveSandboxScope } : {}),
                                },
                            }, ...contextNoteDrafts],
                            acceptedPatch,
                            control,
                        );
                        return goal;
                    }

                    throwIfAborted(control);
                    const hasCustomSandboxScope = effectiveSandboxScope.extraFiles.length > 0 || effectiveSandboxScope.network !== "none";
                    const stagedRun = this.applyTransition(goal.state.run, {
                        kind: "stage_action",
                        action: validated.action,
                        executionUnitId,
                        status: "approved",
                        ...(hasCustomSandboxScope ? { effectiveSandboxScope } : {}),
                    });
                    Object.assign(stagedRun, this.pendingBatchPatch(goal, decidedBatch, consumedFromBatch));
                    const stagedGoal = this.withRun(goal, stagedRun);

                    // Durable intent must exist before the Tool can produce an effect.
                    const stagedCheckpoint = await this.commitDecision(
                        stagedGoal,
                        [{
                            goalId: goal.id,
                            runId: goal.state.run.id,
                            phase: "executing",
                            executionUnitId,
                            actionId: validated.action.actionId,
                            eventType: "action_staged",
                            payload: {
                                type: "action_staged",
                                action: validated.action,
                                approvalStatus: "approved",
                            },
                        }, ...contextNoteDrafts],
                        acceptedPatch,
                        control,
                    );

                    let effectivePlan: SandboxExecutionPlan | undefined = undefined;
                    if (this.sandboxPlanResolver !== undefined && this.workspaceRoot !== undefined) {
                        effectivePlan = await this.sandboxPlanResolver({
                            workspaceRoot: this.workspaceRoot,
                            action: validated.action,
                            effectiveScope: effectiveSandboxScope,
                        });
                    }

                    const queued = stagedCheckpoint.state.run.pendingActionBatch?.remaining ?? [];
                    const remainingSteps = this.executionBudgetSnapshot(stagedCheckpoint).remainingSteps;
                    const candidates = remainingSteps === undefined ? queued : queued.slice(0, Math.max(0, remainingSteps - 1));
                    const dispatched = await dispatcher.bind(validated, effectivePlan, candidates, async action => {
                        if (hasCustomSandboxScope) return undefined;
                        if ([...session.evidenceIndex.events.values()].some(event =>
                            event.eventType === "action_staged" && event.actionId === action.actionId)) return undefined;
                        return this.prepareParallelRead(goal, action, control);
                    });
                    transientAuthorization = validated.action.actionId;
                    preparedAction = dispatched;
                    admitted = { plan: effectivePlan, events: session.evidenceIndex.events.values() };
                    return stagedCheckpoint;
                }

                if (normalized.decision.kind === "run_stage_update") {
                    const stageDecision = normalized.decision;
                    let nextStage: RunStageState;
                    if (stageDecision.stageId === undefined) {
                        const previousStage = goal.state.run.currentStage;
                        const stageOrdinal = previousStage !== undefined
                            ? parseInt(previousStage.stageId.replace("stage-", ""), 10) + 1
                            : 1;
                        nextStage = createInitialRunStage(
                            {
                                target: stageDecision.target,
                                acceptanceCriteria: stageDecision.acceptanceCriteria,
                            },
                            stageOrdinal,
                            previousStage,
                        );
                    } else {
                        nextStage = reviseRunStage(
                            goal.state.run.currentStage!,
                            {
                                stageId: stageDecision.stageId,
                                baseRevision: stageDecision.baseRevision!,
                                reason: stageDecision.reason!,
                                target: stageDecision.target,
                                acceptanceCriteria: stageDecision.acceptanceCriteria,
                            },
                        );
                    }

                    const nextRun = this.applyTransition(goal.state.run, {
                        kind: "stage_update",
                        stage: nextStage,
                        decision: normalized.decision,
                    });
                    const nextGoal = this.withRun(goal, nextRun);

                    goal = await this.commitDecision(
                        nextGoal,
                        [
                            {
                                goalId: goal.id,
                                runId: goal.state.run.id,
                                phase: "executing",
                                executionUnitId,
                                eventType: "decision_received",
                                payload: {
                                    type: "decision_received",
                                    decision: normalized.decision,
                                    ...(normalized.thought !== undefined ? { thought: normalized.thought } : {}),
                                },
                            },
                            {
                                goalId: goal.id,
                                runId: goal.state.run.id,
                                phase: "executing",
                                executionUnitId,
                                eventType: "run_stage_declared",
                                payload: {
                                    type: "run_stage_declared",
                                    stageId: nextStage.stageId,
                                    revision: nextStage.revision,
                                    target: nextStage.target,
                                    acceptanceCriteria: nextStage.acceptanceCriteria,
                                    ...(nextStage.previousStageResultRef !== undefined
                                        ? { previousStageResultRef: nextStage.previousStageResultRef }
                                        : {}),
                                    ...(stageDecision.reason !== undefined ? { reason: stageDecision.reason } : {}),
                                },
                            },
                            ...contextNoteDrafts,
                        ],
                        acceptedPatch,
                        control,
                        undefined,
                        expectedStageKey,
                    );
                    contextLookupResult = undefined;
                    contextLookupChainCount = 0;
                    return goal;
                }

                if (normalized.decision.kind === "goal_plan_update") {
                    if (goal.state.goalPlan === undefined && normalized.decision.baseRevision !== 0) {
                        return this.stopWithExecutionError(
                            goal,
                            new RunnerExecutionError(
                                "INVALID_AGENT_DECISION",
                                "goal_plan_update requires baseRevision 0 before the first GoalPlan write",
                            ),
                            control,
                        );
                    }

                    try {
                        for (const operation of normalized.decision.operations) {
                            if (operation.type !== "update") continue;
                            if (operation.status === "completed") {
                                if (
                                    operation.evidenceSequences === undefined
                                    || operation.evidenceSequences.length === 0
                                ) {
                                    throw new RunnerExecutionError(
                                        "INVALID_AGENT_DECISION",
                                        "completed Todo update must cite current Run evidence",
                                    );
                                }
                                session.validateEvidence(operation.evidenceSequences);
                            } else if (operation.evidenceSequences !== undefined) {
                                throw new RunnerExecutionError(
                                    "INVALID_AGENT_DECISION",
                                    "GoalPlan evidence is only valid when completing a Todo",
                                );
                            }
                        }
                    } catch (error) {
                        return this.stopWithExecutionError(
                            goal,
                            error instanceof RunnerExecutionError
                                ? error
                                : new RunnerExecutionError(
                                    "INVALID_AGENT_DECISION",
                                    error instanceof Error ? error.message : String(error),
                                ),
                            control,
                        );
                    }

                    const reduced = reduceGoalPlan(
                        goal.state.goalPlan ?? createEmptyGoalPlan(),
                        {
                            baseRevision: normalized.decision.baseRevision,
                            operations: normalized.decision.operations,
                        },
                    );
                    if (!reduced.ok) {
                        return this.stopWithExecutionError(
                            goal,
                            new RunnerExecutionError(
                                "INVALID_AGENT_DECISION",
                                reduced.error.message,
                            ),
                            control,
                        );
                    }

                    const nextRun = this.applyTransition(goal.state.run, {
                        kind: "plan_update",
                        decision: normalized.decision,
                    });
                    const nextGoal = this.withRun(
                        {
                            ...goal,
                            state: {
                                ...goal.state,
                                goalPlan: reduced.plan,
                            },
                        },
                        nextRun,
                    );

                    goal = await this.commitDecision(
                        nextGoal,
                        [
                            {
                                goalId: goal.id,
                                runId: goal.state.run.id,
                                phase: "executing",
                                executionUnitId,
                                eventType: "decision_received",
                                payload: {
                                    type: "decision_received",
                                    decision: normalized.decision,
                                    ...(normalized.thought !== undefined ? { thought: normalized.thought } : {}),
                                },
                            },
                            {
                                goalId: goal.id,
                                runId: goal.state.run.id,
                                phase: "executing",
                                executionUnitId,
                                eventType: "goal_plan_updated",
                                payload: {
                                    type: "goal_plan_updated",
                                    revision: reduced.plan.revision,
                                    operations: normalized.decision.operations,
                                },
                            },
                            ...contextNoteDrafts,
                        ],
                        acceptedPatch,
                        control,
                    );
                    contextLookupResult = undefined;
                    contextLookupChainCount = 0;
                    return goal;
                }

                if (normalized.decision.kind === "run_stage_complete") {
                    const stageDecision = normalized.decision;
                    if (goal.state.run.currentStage === undefined) {
                        return this.stopWithExecutionError(
                            goal,
                            new RunnerExecutionError(
                                "INVALID_AGENT_DECISION",
                                "run_stage_complete requires an active RunStageState",
                            ),
                            control,
                        );
                    }
                    const acceptedSequence = goal.state.run.committedThroughSequence + 2;
                    const acceptedStage = acceptCurrentRunStage(goal.state.run.currentStage, acceptedSequence);
                    const nextRun = this.applyTransition(goal.state.run, {
                        kind: "stage_settle",
                        stage: acceptedStage,
                        decision: stageDecision,
                    });
                    const nextGoal = this.withRun(goal, nextRun);
                    goal = await this.commitDecision(
                        nextGoal,
                        [
                            {
                                goalId: goal.id,
                                runId: goal.state.run.id,
                                phase: "executing",
                                executionUnitId,
                                eventType: "decision_received",
                                payload: {
                                    type: "decision_received",
                                    decision: stageDecision,
                                    ...(normalized.thought !== undefined ? { thought: normalized.thought } : {}),
                                },
                            },
                            {
                                goalId: goal.id,
                                runId: goal.state.run.id,
                                phase: "executing",
                                executionUnitId,
                                eventType: "run_stage_accepted",
                                payload: {
                                    type: "run_stage_accepted",
                                    stageId: acceptedStage.stageId,
                                    revision: acceptedStage.revision,
                                    summary: stageDecision.summary,
                                    ...(stageDecision.evidenceSequences !== undefined
                                        ? { evidenceSequences: stageDecision.evidenceSequences }
                                        : {}),
                                },
                            },
                            ...contextNoteDrafts,
                        ],
                        acceptedPatch,
                        control,
                        undefined,
                        expectedStageKey,
                    );
                    contextLookupResult = undefined;
                    contextLookupChainCount = 0;
                    return goal;
                }

                if (normalized.decision.kind === "submit_spec") {
                    const settled = await this.settleSpecSubmission(
                        goal,
                        normalized.decision,
                        executionUnitId,
                        control,
                        supervision,
                    );
                    if (settled.kind === "failed") return settled.result;
                    goal = settled.goal;
                    contextLookupResult = undefined;
                    contextLookupChainCount = 0;
                    return goal;
                }

                let acceptedStage: RunStageState | undefined;
                if (normalized.decision.kind === "complete" && goal.state.run.currentStage !== undefined) {
                    if (goal.state.run.currentStage.status === "executing") {
                        const acceptedSequence = goal.state.run.committedThroughSequence + 2;
                        acceptedStage = acceptCurrentRunStage(goal.state.run.currentStage, acceptedSequence);
                    }
                }

                await this.appendTrajectory({
                    goalId: goal.id,
                    runId: goal.state.run.id,
                    phase: "executing",
                    executionUnitId,
                    eventType: "decision_received",
                    payload: {
                        type: "decision_received",
                        decision: normalized.decision,
                        ...(normalized.thought !== undefined ? { thought: normalized.thought } : {}),
                    },
                }, control);

                throwIfAborted(control);
                const transitionedRun = this.applyTransition(goal.state.run, {
                    kind: "decision",
                    decision: normalized.decision,
                    ...(acceptedStage !== undefined ? { stage: acceptedStage } : {}),
                });
                const decisionIdentity = normalized.modelCallId ?? executionUnitId;
                let nextGoal = normalized.decision.kind === "complete" && answerFromModelText !== undefined
                    ? this.withRun(goal, transitionedRun)
                    : this.appendDecisionMessage(
                        this.withRun(goal, transitionedRun),
                        normalized.decision,
                        decisionIdentity,
                    );

                let terminalFact: TrajectoryEventDraft;
                if (normalized.decision.kind === "complete") {
                    terminalFact = {
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        phase: "executing",
                        executionUnitId,
                        eventType: "run_completed",
                        payload: { type: "run_completed", summary: normalized.decision.summary },
                    };
                } else if (normalized.decision.kind === "wait") {
                    terminalFact = {
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        phase: "executing",
                        executionUnitId,
                        eventType: "run_waiting",
                        payload: { type: "run_waiting", reason: normalized.decision.reason },
                    };
                } else if (normalized.decision.kind === "fail") {
                    // 失败通知正文已在统一决策提交处追加；此处只补充终态事实。
                    terminalFact = {
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        phase: "executing",
                        executionUnitId,
                        eventType: "run_failed",
                        payload: {
                            type: "run_failed",
                            code: "AGENT_DECISION_FAILED",
                            message: normalized.decision.error,
                        },
                    };
                } else {
                    return this.stopWithExecutionError(
                        goal,
                        new RunnerExecutionError(
                            "INVALID_AGENT_DECISION",
                            "Unsupported non-terminal AgentDecision",
                        ),
                        control,
                    );
                }
                const stageAcceptedFact: TrajectoryEventDraft | undefined = acceptedStage !== undefined
                    ? {
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        phase: "executing",
                        executionUnitId,
                        eventType: "run_stage_accepted",
                        payload: {
                            type: "run_stage_accepted",
                            stageId: acceptedStage.stageId,
                            revision: acceptedStage.revision,
                            summary: normalized.decision.kind === "complete" ? normalized.decision.summary : undefined,
                            ...(normalized.decision.kind === "complete" && "evidenceSequences" in normalized.decision && normalized.decision.evidenceSequences !== undefined
                                ? { evidenceSequences: normalized.decision.evidenceSequences }
                                : {}),
                        },
                    }
                    : undefined;
                if (normalized.decision.kind === "complete" || normalized.decision.kind === "fail") {
                    const assessed = await this.assessLifecycle(supervision, {
                        kind: "BeforeTermination",
                        goalId: goal.id,
                        runId: goal.state.run.id,
                        stepIndex: goal.state.run.stepCount + 1,
                        executionUnitId,
                        outcome: normalized.decision.kind === "complete" ? "completed" : "failed",
                        reason: normalized.decision.kind === "complete" ? "run_completed" : "AGENT_DECISION_FAILED",
                    }, goal, { executionUnitId }, control);
                    if (assessed.decision.kind === "Stop") {
                        return this.stopWithSupervision(
                            goal,
                            assessed.decision,
                            assessed.context,
                            control,
                            supervision,
                        );
                    }
                    nextGoal = await this.attachTerminalFinalization(
                        nextGoal,
                        normalized.decision.kind === "complete"
                            ? { reason: "completed" }
                            : {
                                reason: "agent_failed",
                                code: "AGENT_DECISION_FAILED",
                                summary: normalized.decision.error,
                            },
                        {
                            workspaceEvidence: normalized.decision.kind === "complete",
                            ...(control === undefined ? {} : { control }),
                        },
                    );
                }
                try {
                    goal = await this.commitDecision(
                        nextGoal,
                        [
                            ...contextNoteDrafts,
                            ...(stageAcceptedFact !== undefined ? [stageAcceptedFact] : []),
                            terminalFact,
                            ...(normalized.decision.kind === "complete" || normalized.decision.kind === "fail"
                                ? (() => {
                                    const closed = this.contextEpochClosedFact(
                                        nextGoal,
                                        normalized.decision.kind === "complete" ? "run_completed" : "run_failed",
                                    );
                                    return closed === undefined ? [] : [closed];
                                })()
                                : []),
                        ],
                        acceptedPatch,
                        control,
                    );
                } catch (error) {
                    // 最终答复的保存结果不能用异常本身判定：按 Goal、Run 与答复来源回读权威快照。
                    const verdict = normalized.decision.kind === "complete"
                        ? await this.readCommittedCompletion(nextGoal, answerFromModelText
                            ?? { kind: "completion_candidate", candidateId: decisionIdentity })
                        : { status: "not-committed" as const };
                    if (verdict.status === "committed") {
                        goal = verdict.goal;
                    } else {
                        throw error;
                    }
                }
                contextLookupResult = undefined;
                contextLookupChainCount = 0;
            } catch (error) {
                if (error instanceof StaleStageRequestError) {
                    const { pendingModelRepair: _repair, pendingThink: _think, ...run } = error.goal.state.run;
                    goal = await this.commitStageCheckpoint(this.withRun(error.goal, run), [], control);
                    contextLookupResult = undefined;
                    toolDiscoveryResult = undefined;
                    return goal;
                }
                if (error instanceof RunInterruptAcceptedError) {
                    throw error;
                }
                if (error instanceof PendingSteerAcceptedError) {
                    goal = await this.applyPendingSteers(goal, control);
                    return goal;
                }
                throw error;
            } finally {
                session?.close();
            }
            return goal;
        };

        try {
            return await runAgentLoop(initialGoal, {
                budget: goal => this.executionBudgetSnapshot(goal),
                stop: (goal, reason) => this.stopWithBudgetExhausted(
                    goal,
                    reason,
                    reason === "time_limit_exceeded" ? undefined : control,
                    supervision,
                ),
                steer: goal => this.applyPendingSteers(goal, control),
                prepareContext: async goal => this.maybeCompactContext(await this.populateHistoricalContext(goal, control), control, supervision),
                ...recovery,
                decideAndDispatch,
            }, control);
        } catch (error) {
            if (error instanceof SupervisionStopError) {
                return this.stopForSupervisionStopError(error, control, supervision);
            }
            throw error;
        }
    }

    private async findProgramExecutionUnit(goal: Goal, actionId: string, control?: ExecutionControl): Promise<string> {
        if (this.trajectoryStore === undefined) {
            throw new RunnerExecutionError("TOOL_EXECUTION_ERROR", "PTC requires a Trajectory store");
        }
        const history = await this.recoveryReader.readTrajectory(
            { goalId: goal.id, runId: goal.state.run.id },
            trajectoryVisibility(goal, goal.state.run.id),
            control,
        );
        const decisions = history.committed.filter((event) =>
            event.eventType === "decision_received"
            && event.payload.decision.kind === "tool_call"
            && event.payload.decision.action.actionId === actionId);
        if (decisions.length !== 1 || decisions[0]?.executionUnitId === undefined) {
            throw new RunnerExecutionError("TOOL_EXECUTION_ERROR", "PTC_REPLAY_MISMATCH");
        }
        return decisions[0].executionUnitId;
    }

    private async beginProgram(
        goal: Goal,
        action: ToolCallAction,
        executionUnitId: string,
        acceptedPatch?: AcceptedMemoryPatchInput,
        control?: ExecutionControl,
        contextNoteDrafts: readonly TrajectoryEventDraft[] = [],
        batch?: {
            readonly decided: PendingActionBatch | undefined;
            readonly consumed: boolean;
        },
    ): Promise<Goal> {
        if (this.trajectoryStore === undefined || goal.state.run.pendingProgram !== undefined) {
            throw new RunnerExecutionError("TOOL_EXECUTION_ERROR", "PTC requires a fresh program and Trajectory store");
        }
        const code = (action.input as { readonly code: string }).code;
        const pendingProgram = {
            programId: randomUUID(),
            action,
            executionUnitId,
            codeHash: createHash("sha256").update(code).digest("hex"),
            workerHash: programWorkerHash(),
            nodeVersion: process.version,
            fixedTime: Date.now(),
            seed: Math.floor(Math.random() * 0xffffffff),
            nextCallIndex: 0,
            resultBytes: 0,
        };
        const {
            pendingAction: _pendingAction,
            pendingActionBatch: _pendingActionBatch,
            pendingModelRepair: _pendingModelRepair,
            pendingThink: _pendingThink,
            ...runForProgram
        } = goal.state.run;
        // 程序开始与消费批次队首共用同一检查点，恢复时剩余 Action 仍按原顺序继续。
        const nextBatch = batch === undefined
            ? goal.state.run.pendingActionBatch
            : this.pendingBatchPatch(goal, batch.decided, batch.consumed).pendingActionBatch;
        return this.commitDecision(this.withRun(goal, {
            ...runForProgram,
            ...(nextBatch === undefined ? {} : { pendingActionBatch: nextBatch }),
            pendingProgram,
        }), [{
            goalId: goal.id,
            runId: goal.state.run.id,
            phase: "executing",
            executionUnitId,
            actionId: action.actionId,
            eventType: "action_staged",
            payload: { type: "action_staged", action, approvalStatus: "approved" },
        }, ...contextNoteDrafts, {
            goalId: goal.id,
            runId: goal.state.run.id,
            phase: "executing",
            executionUnitId,
            actionId: action.actionId,
            eventType: "tool_started",
            payload: {
                type: "tool_started",
                actionId: action.actionId,
                toolId: action.toolId,
                input: action.input,
            },
        }, {
            goalId: goal.id,
            runId: goal.state.run.id,
            phase: "executing",
            executionUnitId,
            actionId: action.actionId,
            eventType: "program_started",
            payload: {
                type: "program_started",
                programId: pendingProgram.programId,
                parentActionId: action.actionId,
                codeHash: pendingProgram.codeHash,
                workerHash: pendingProgram.workerHash,
                nodeVersion: pendingProgram.nodeVersion,
            },
        }], acceptedPatch, control);
    }

    private async continueProgram(
        goal: Goal,
        control?: ExecutionControl,
        supervision?: ExecutionSupervisor,
    ): Promise<Goal> {
        if (goal.state.run.purpose === "architecture-proposal") {
            throw new RunnerExecutionError("TOOL_NOT_AUTHORIZED", "Programs cannot run in an architecture proposal");
        }
        const program = goal.state.run.pendingProgram;
        if (program === undefined) throw new Error("Missing pending program");
        if (program.pendingStop !== undefined) {
            const pending = goal.state.run.pendingAction;
            if (pending?.status === "approved") {
                const executionAction = resolveActionExecutionAction(pending);
                const prepared = prepareToolAction(
                    goal, executionAction, this.toolRegistry, this.toolPolicy, false, control,
                    undefined, this.traceSink,
                );
                const callIndex = program.nextCallIndex;
                let plan: SandboxExecutionPlan | undefined;
                if (this.sandboxPlanResolver !== undefined && this.workspaceRoot !== undefined) {
                    plan = await this.sandboxPlanResolver({
                        workspaceRoot: this.workspaceRoot,
                        action: executionAction,
                        effectiveScope: pending.effectiveSandboxScope,
                    });
                }
                let outcome: { readonly kind: "observed"; readonly goal: Goal }
                    | { readonly kind: "stopped"; readonly result: RunnerResult };
                try {
                    outcome = await this.executeToolAndObserve(
                        goal, prepared, `${program.executionUnitId}:call:${callIndex}`,
                        control, plan, { programId: program.programId, callIndex },
                        undefined, supervision, { allowSupervisionStop: false },
                    );
                } catch (error) {
                    if (error instanceof ProgramResourceError) {
                        return this.stopProgram(
                            goal,
                            program.pendingStop.code,
                            program.pendingStop.message,
                            control,
                        );
                    }
                    throw error;
                }
                if (outcome.kind === "stopped") {
                    const latest = await this.restore({ goalId: goal.id, runId: goal.state.run.id }, control);
                    if (latest === undefined) throw new Error("PTC_REPLAY_MISMATCH");
                    return latest;
                }
                goal = outcome.goal;
            } else if (pending !== undefined) {
                return goal;
            }
            return this.settleProgram(goal, {
                kind: "failure",
                code: program.pendingStop.code,
                message: program.pendingStop.message,
                retryable: false,
            }, control, supervision);
        }
        const code = (program.action.input as { readonly code: string }).code;
        if (program.codeHash !== createHash("sha256").update(code).digest("hex")
            || program.workerHash !== programWorkerHash()
            || program.nodeVersion !== process.version) {
            throw new RunnerExecutionError("TOOL_EXECUTION_ERROR", "PTC_REPLAY_MISMATCH");
        }
        if (this.trajectoryStore === undefined) {
            throw new RunnerExecutionError("TOOL_EXECUTION_ERROR", "PTC_REPLAY_MISMATCH");
        }
        const ledger = await this.recoveryReader.readTrajectory(
            { goalId: goal.id, runId: goal.state.run.id },
            trajectoryVisibility(goal, goal.state.run.id),
            control,
        );
        const starts = ledger.committed.filter((event) => event.eventType === "program_started"
            && event.payload.programId === program.programId);
        if (starts.length !== 1 || starts[0]?.eventType !== "program_started"
            || starts[0].payload.parentActionId !== program.action.actionId
            || starts[0].payload.codeHash !== program.codeHash
            || starts[0].payload.workerHash !== program.workerHash
            || starts[0].payload.nodeVersion !== program.nodeVersion
            || starts[0].executionUnitId !== program.executionUnitId) {
            throw new RunnerExecutionError("TOOL_EXECUTION_ERROR", "PTC_REPLAY_MISMATCH");
        }
        const reservations = [...ledger.committed, ...ledger.uncommittedTail]
            .filter((event) => event.eventType === "program_time_reserved"
                && event.payload.programId === program.programId);
        for (let index = 0; index < reservations.length; index += 1) {
            const reservation = reservations[index];
            if (reservation?.eventType !== "program_time_reserved"
                || reservation.payload.sliceIndex !== index
                || reservation.executionUnitId !== program.executionUnitId
                || reservation.actionId !== program.action.actionId) {
                throw new RunnerExecutionError("TOOL_EXECUTION_ERROR", "PTC_REPLAY_MISMATCH");
            }
        }
        let reservedSlices = reservations.length;
        const committed = ledger.committed.filter((event) =>
            event.sequence <= goal.state.run.committedThroughSequence);
        const actionIdAt = (index: number): string => `${program.programId}:${index}`;
        let committedResultBytes = 0;
        for (let index = 0; index < program.nextCallIndex; index += 1) {
            const actionId = actionIdAt(index);
            const staged = committed.filter((event) => event.eventType === "action_staged"
                && event.actionId === actionId && event.programId === program.programId
                && event.callIndex === index);
            const observed = committed.filter((event) => event.eventType === "observation_recorded"
                && event.actionId === actionId && event.programId === program.programId
                && event.callIndex === index);
            if (staged.length !== 1 || observed.length !== 1) {
                throw new RunnerExecutionError("TOOL_EXECUTION_ERROR", "PTC_REPLAY_MISMATCH");
            }
            const result = observed[0];
            if (result?.eventType !== "observation_recorded"
                || staged[0]!.sequence >= result.sequence) {
                throw new RunnerExecutionError("TOOL_EXECUTION_ERROR", "PTC_REPLAY_MISMATCH");
            }
            const revision = resolveCommittedProgramCallRevision(
                committed,
                program,
                index,
                actionId,
            );
            committedResultBytes += Buffer.byteLength(JSON.stringify(
                createProgramCallEnvelope(
                    result.payload.observation,
                    0,
                    revision,
                ),
            ));
        }
        if (committedResultBytes !== program.resultBytes) {
            throw new RunnerExecutionError("TOOL_EXECUTION_ERROR", "PTC_REPLAY_MISMATCH");
        }
        let issued = 0;
        let inputFailureMessage: string | undefined;
        let observation: ToolObservation;
        try {
            const value = await runProgramSandbox({
                code,
                fixedTime: program.fixedTime,
                seed: program.seed,
                ...(control?.signal === undefined ? {} : { signal: control.signal }),
                onReserveTime: async () => {
                    if (reservedSlices >= 120) throw new ProgramResourceError("PTC_TIME_LIMIT");
                    try {
                        await this.trajectoryStore!.append({
                            goalId: goal.id,
                            runId: goal.state.run.id,
                            phase: "executing",
                            executionUnitId: program.executionUnitId,
                            actionId: program.action.actionId,
                            eventType: "program_time_reserved",
                            payload: {
                                type: "program_time_reserved",
                                programId: program.programId,
                                sliceIndex: reservedSlices,
                                milliseconds: 1000,
                            },
                        });
                    } catch (error) {
                        throw new ProgramReservationError(error);
                    }
                    reservedSlices += 1;
                },
                onToolCall: async (call, workerSignal) => {
                    const toolControl: ExecutionControl = {
                        signal: control?.signal === undefined
                            ? workerSignal
                            : AbortSignal.any([control.signal, workerSignal]),
                    };
                    const callIndex = issued++;
                    if (callIndex >= 128) throw new Error("PTC_CALL_LIMIT");
                    if (call.toolId === "execute_program" || call.toolId.startsWith("system_")
                        || !isJsonValue(call.input)) {
                        throw new Error("PTC_INVALID_TOOL_CALL");
                    }
                    const actionId = actionIdAt(callIndex);
                    const action: ToolCallAction = {
                        actionId,
                        toolId: call.toolId,
                        input: call.input,
                    };
                    const replay = callIndex < goal.state.run.pendingProgram!.nextCallIndex;
                    let prepared: PreparedToolAction;
                    try {
                        prepared = prepareToolAction(
                            goal, action, this.toolRegistry, this.toolPolicy,
                            !replay && goal.state.run.pendingAction?.action.actionId !== actionId,
                            toolControl,
                            undefined,
                            this.traceSink,
                            "program",
                        );
                    } catch (error) {
                        if (error instanceof RunnerExecutionError && error.code === "INVALID_TOOL_INPUT") {
                            inputFailureMessage = toolInputIssueMessage(call.toolId, error.issues);
                        }
                        throw error;
                    }
                    if (prepared.registration.kind === "program") {
                        throw new Error("PTC_INVALID_TOOL_CALL");
                    }
                    if (replay) {
                        const stage = committed.find((event) =>
                            event.eventType === "action_staged"
                            && event.actionId === actionId
                            && event.programId === program.programId
                            && event.callIndex === callIndex);
                        const result = committed.find((event) =>
                            event.eventType === "observation_recorded"
                            && event.actionId === actionId
                            && event.programId === program.programId
                            && event.callIndex === callIndex);
                        if (stage?.eventType !== "action_staged"
                            || result?.eventType !== "observation_recorded"
                            || stage.payload.action.toolId !== prepared.action.toolId
                            || JSON.stringify(stage.payload.action.input) !== JSON.stringify(prepared.action.input)) {
                            throw new Error("PTC_REPLAY_MISMATCH");
                        }
                        // 已结算子调用只返回保存结果；修订说明与首次执行保持一致。
                        const revision = resolveCommittedProgramCallRevision(
                            committed,
                            program,
                            callIndex,
                            actionId,
                        );
                        return createProgramCallEnvelope(
                            result.payload.observation,
                            result.sequence,
                            revision,
                        );
                    }
                    if (callIndex !== goal.state.run.pendingProgram!.nextCallIndex) {
                        throw new Error("PTC_REPLAY_MISMATCH");
                    }
                    const childExecutionUnitId = `${program.executionUnitId}:call:${callIndex}`;
                    if (supervision !== undefined) {
                        await this.superviseOrThrow(supervision, {
                            kind: "BeforeToolExecution",
                            goalId: goal.id,
                            runId: goal.state.run.id,
                            stepIndex: goal.state.run.stepCount + 1,
                            executionUnitId: childExecutionUnitId,
                            actionId,
                            toolId: prepared.action.toolId,
                            program: { programId: program.programId, callIndex },
                        }, goal, { executionUnitId: childExecutionUnitId }, toolControl);
                    }
                    let pending = goal.state.run.pendingAction;
                    if (pending !== undefined && pending.action.actionId !== actionId) {
                        throw new Error("PTC_REPLAY_MISMATCH");
                    }
                    if (pending === undefined) {
                        const authorization = await this.authorizeToolAction(goal, prepared, toolControl);
                        if (authorization.kind === "deny") {
                            const denied = await this.settleDeniedToolAction({
                                goal,
                                prepared,
                                executionUnitId: childExecutionUnitId,
                                reason: authorization.reason,
                                control: toolControl,
                                program: { programId: program.programId, callIndex },
                                supervision,
                                allowSupervisionStop: false,
                            });
                            goal = denied.goal;
                            return createProgramCallEnvelope(
                                denied.observation,
                                denied.sourceSequence ?? 0,
                                undefined,
                            );
                        }
                        const awaitingApproval = authorization.kind === "approval";
                        const hasCustomScope = authorization.effectiveSandboxScope.extraFiles.length > 0
                            || authorization.effectiveSandboxScope.network !== "none";
                        const stagedRun = this.applyTransition(goal.state.run, {
                            kind: "stage_action",
                            action: prepared.action,
                            executionUnitId: childExecutionUnitId,
                            status: awaitingApproval ? "awaiting_approval" : "approved",
                            ...(authorization.kind === "approval" ? { approvalKind: authorization.approvalKind } : {}),
                            ...(hasCustomScope ? { effectiveSandboxScope: authorization.effectiveSandboxScope } : {}),
                        });
                        goal = await this.commitDecision(this.withRun(goal, stagedRun), [{
                            goalId: goal.id,
                            runId: goal.state.run.id,
                            phase: "executing",
                            executionUnitId: childExecutionUnitId,
                            actionId,
                            programId: program.programId,
                            callIndex,
                            eventType: "action_staged",
                            payload: {
                                type: "action_staged",
                                action: prepared.action,
                                approvalStatus: awaitingApproval ? "awaiting_approval" : "approved",
                                ...(authorization.kind === "approval" ? { approvalKind: authorization.approvalKind } : {}),
                                ...(hasCustomScope ? { effectiveSandboxScope: authorization.effectiveSandboxScope } : {}),
                            },
                        }], undefined, toolControl);
                        pending = goal.state.run.pendingAction;
                        if (awaitingApproval) throw new ProgramWaitingError();
                    }
                    if (pending?.status !== "approved") throw new ProgramWaitingError();
                    const childExecutionAction = resolveActionExecutionAction(pending);
                    if (JSON.stringify(childExecutionAction.input) !== JSON.stringify(prepared.action.input)) {
                        prepared = prepareToolAction(
                            goal,
                            childExecutionAction,
                            this.toolRegistry,
                            this.toolPolicy,
                            false,
                            toolControl,
                            undefined,
                            this.traceSink,
                        );
                        if (prepared.registration.kind === "program") {
                            throw new Error("PTC_INVALID_TOOL_CALL");
                        }
                    }
                    let plan: SandboxExecutionPlan | undefined;
                    if (this.sandboxPlanResolver !== undefined && this.workspaceRoot !== undefined) {
                        plan = await this.sandboxPlanResolver({
                            workspaceRoot: this.workspaceRoot,
                            action: childExecutionAction,
                            effectiveScope: pending.effectiveSandboxScope,
                        });
                    }
                    const outcome = await this.executeToolAndObserve(
                        goal,
                        prepared,
                        childExecutionUnitId,
                        toolControl,
                        plan,
                        { programId: program.programId, callIndex },
                        undefined,
                        supervision,
                        { allowSupervisionStop: false },
                    );
                    if (outcome.kind === "stopped") {
                        const restored = await this.restore(
                            { goalId: goal.id, runId: goal.state.run.id }, toolControl,
                        );
                        if (restored === undefined) throw new Error("PTC_REPLAY_MISMATCH");
                        goal = restored;
                        throw new ProgramWaitingError();
                    }
                    goal = outcome.goal;
                    return createProgramCallEnvelope(
                        outcome.observation,
                        outcome.sourceSequence ?? 0,
                        outcome.revision,
                    );
                },
            });
            observation = { kind: "success", output: value as JsonValue, summary: "Program returned a result." };
        } catch (error) {
            if (error instanceof ProgramWaitingError) return goal;
            if (error instanceof ProgramReservationError) throw error;
            if (error instanceof SupervisionStopError) throw error;
            if (error instanceof ProgramSandboxAbortedError || control?.signal?.aborted) {
                if (control?.signal?.reason === "user_cancel_program") {
                    return this.stopProgram(goal, "PTC_CANCELLED", "Program cancelled.");
                }
                throw new ExecutionAbortedError();
            }
            if (isExecutionAbortedError(error)) throw error;
            if (error instanceof ProgramResourceError) {
                return this.stopProgram(goal, error.code, "Program resource limit exceeded.", control);
            }
            if (error instanceof Error && [
                "PTC_TIME_LIMIT", "PTC_MEMORY_LIMIT", "PTC_FRAME_LIMIT",
                "PTC_RETURN_LIMIT", "PTC_DIAGNOSTIC_LIMIT", "PTC_CODE_LIMIT",
            ].includes(error.message)) {
                return this.stopProgram(goal, error.message, "Program resource limit exceeded.", control);
            }
            const knownProgramCodes = new Set([
                "PTC_UNAWAITED_CALL", "PTC_INVALID_RETURN", "PTC_INVALID_TOOL_INPUT",
                "PTC_CALL_LIMIT", "PTC_INVALID_TOOL_CALL", "PTC_REPLAY_MISMATCH",
                "PTC_PROTOCOL_ERROR", "PTC_SANDBOX_UNAVAILABLE",
            ]);
            observation = {
                kind: "failure",
                code: error instanceof RunnerExecutionError ? error.code
                    : error instanceof Error && knownProgramCodes.has(error.message)
                        ? error.message : "PTC_EXECUTION_ERROR",
                message: error instanceof RunnerExecutionError && error.code === "INVALID_TOOL_INPUT"
                    ? inputFailureMessage ?? "Program execution failed."
                    : "Program execution failed.",
                retryable: false,
            };
        }
        return this.settleProgram(goal, observation, control, supervision);
    }

    private async stopProgram(
        currentGoal: Goal,
        code: string,
        message: string,
        control?: ExecutionControl,
    ): Promise<Goal> {
        const latest = await this.restore({
            goalId: currentGoal.id,
            runId: currentGoal.state.run.id,
        });
        if (latest?.state.run.pendingProgram === undefined) {
            throw new Error("PTC_REPLAY_MISMATCH");
        }
        const program = latest.state.run.pendingProgram;
        const pending = latest.state.run.pendingAction;
        if (pending !== undefined && pending.attemptsStarted !== undefined
            && !this.toolRegistry.get(pending.action.toolId)?.definition.isReadOnly) {
            const waitingRun = pending.status === "outcome_unknown"
                ? latest.state.run
                : this.applyTransition(latest.state.run, {
                    kind: "tool_outcome_unknown",
                    actionId: pending.action.actionId,
                });
            return this.commitDecision(this.withRun(latest, {
                ...waitingRun,
                pendingProgram: {
                    ...program,
                    pendingStop: { code, message },
                },
            }), [{
                goalId: latest.id,
                runId: latest.state.run.id,
                phase: "executing",
                executionUnitId: `${program.executionUnitId}:call:${program.nextCallIndex}`,
                actionId: pending.action.actionId,
                programId: program.programId,
                callIndex: program.nextCallIndex,
                eventType: "tool_attempt_failed",
                payload: {
                    type: "tool_attempt_failed",
                    actionId: pending.action.actionId,
                    attempt: pending.attemptsStarted,
                    reason: "outcome_unknown",
                },
            }], undefined, control);
        }
        const { pendingAction: _pendingAction, ...runWithoutChild } = latest.state.run;
        return this.settleProgram(this.withRun(latest, {
            ...runWithoutChild,
            status: "running",
        }), {
            kind: "failure",
            code,
            message,
            retryable: false,
        }, control);
    }

    private async settleProgram(
        goal: Goal,
        observation: ToolObservation,
        control?: ExecutionControl,
        supervision?: ExecutionSupervisor,
    ): Promise<Goal> {
        const program = goal.state.run.pendingProgram;
        if (program === undefined || goal.state.run.pendingAction !== undefined) {
            throw new Error("PTC_REPLAY_MISMATCH");
        }
        const { pendingProgram: _pendingProgram, ...run } = goal.state.run;
        const settled = this.withRun(goal, {
            ...run,
            stepCount: run.stepCount + 1,
            lastStep: { kind: "action", action: program.action, observation },
        });
        let programDelta: WorkspaceDelta | undefined;
        try {
            const ledger = await this.recoveryReader.readTrajectory(
                { goalId: goal.id, runId: run.id },
                trajectoryVisibility(goal, run.id),
                control,
            );
            const childDeltas = ledger.committed
                .filter((event): event is Extract<TrajectoryEvent, { readonly eventType: "tool_finished" }> =>
                    event.eventType === "tool_finished"
                    && event.programId === program.programId
                    && event.callIndex !== undefined
                    && event.workspaceDelta !== undefined)
                .sort((left, right) => (left.callIndex ?? 0) - (right.callIndex ?? 0))
                .map((event) => event.workspaceDelta!);
            programDelta = aggregateProgramWorkspaceDelta(childDeltas);
        } catch {
            programDelta = undefined;
        }
        const committed = await this.commitDecision(settled, [{
            goalId: goal.id,
            runId: run.id,
            phase: "executing",
            executionUnitId: program.executionUnitId,
            actionId: program.action.actionId,
            eventType: "program_settled",
            payload: {
                type: "program_settled",
                programId: program.programId,
                parentActionId: program.action.actionId,
                outcome: observation.kind,
            },
        }, {
            goalId: goal.id,
            runId: run.id,
            phase: "executing",
            executionUnitId: program.executionUnitId,
            actionId: program.action.actionId,
            eventType: "tool_finished",
            readOnly: false,
            ...(programDelta === undefined ? {} : { workspaceDelta: programDelta }),
            payload: {
                type: "tool_finished",
                actionId: program.action.actionId,
                toolId: program.action.toolId,
                observation,
            },
        }, {
            goalId: goal.id,
            runId: run.id,
            phase: "executing",
            executionUnitId: program.executionUnitId,
            actionId: program.action.actionId,
            eventType: "observation_recorded",
            payload: {
                type: "observation_recorded",
                actionId: program.action.actionId,
                observation,
            },
        }], undefined, control);
        const stop = await this.superviseToolCompletion(supervision, committed, {
            executionUnitId: program.executionUnitId,
            actionId: program.action.actionId,
            toolId: program.action.toolId,
            outcome: observation.kind === "success" ? "success" : "failure",
            ...(observation.kind === "failure"
                ? { code: observation.code, retryable: observation.retryable }
                : {}),
        }, control);
        if (stop !== undefined) throw stop;
        return committed;
    }

    private async prepareParallelRead(goal: Goal, action: ToolCallAction, control?: ExecutionControl) {
        try {
            if (!this.toolRegistry.get(action.toolId)?.parallelRead) return undefined;
            const tool = prepareToolAction(goal, action, this.toolRegistry, this.toolPolicy, true, control);
            validateActionLifecycle(goal, tool.action);
            if (!supportsParallelRead(tool)) return undefined;
            const authorization = await this.authorizeToolAction(goal, tool, control);
            if (authorization.kind !== "allow") return undefined;
            const effectiveScope = authorization.effectiveSandboxScope;
            if (effectiveScope.extraFiles.length || effectiveScope.network !== "none") return undefined;
            const plan = this.workspaceRoot === undefined ? undefined : await this.sandboxPlanResolver?.({
                workspaceRoot: this.workspaceRoot, action: tool.action, effectiveScope,
            });
            return { tool, plan };
        } catch (error) {
            if (isExecutionAbortedError(error)) throw error;
            throwIfAborted(control);
            // 后续项预检失败只终止预读，正式调度到该项时重新校验并报告错误。
            return undefined;
        }
    }

    /**
     * 判定一次待执行 Action 是否越过当前工作区权限边界。
     *
     * @remarks
     * 每个待判定 Action 都在决策期重新读取工作区档位。边界内的 Action 仍受
     * ToolPolicy 约束：策略要求审批时以 `tool` 审批等待，不能被沙箱边界或已有豁免
     * 直接放行。越界 Action 在已有匹配的边界豁免时放行，否则按档位的 `approvals`
     * 与 `reviewer` 得到人工裁决或拒绝。档位读取失败向上抛出，不回退默认档位。
     * 得到人工裁决或拒绝。档位读取失败向上抛出，不回退默认档位。
     *
     * @param goal - 当前已提交的 Goal。
     * @param validated - 已校验并 canonical 化的待执行 Action。
     * @param control - 共享取消控制。
     * @returns 放行、等待审批或拒绝的判定结果及其实际能力范围。
     * @throws 档位读取失败、能力范围解析失败或取消时抛出。
     */
    private async authorizeToolAction(
        goal: Goal,
        validated: PreparedToolAction,
        control?: ExecutionControl,
    ): Promise<ActionAuthorization> {
        throwIfAborted(control);
        const profile = await this.readPermissionProfile();
        throwIfAborted(control);
        let effectiveSandboxScope: EffectiveSandboxScope;
        try {
            effectiveSandboxScope = await this.deriveEffectiveSandboxScope(validated, control);
        } catch (error) {
            if (isExecutionAbortedError(error)) throw error;
            throwIfAborted(control);
            // 能力申请本身被沙箱拒绝（例如 `.lazygoal` 内部状态）时按拒绝边界处理，
            // 不把权限拒绝降级为执行错误。
            return {
                kind: "deny",
                effectiveSandboxScope: { extraFiles: [], network: "none" },
                reason: error instanceof Error ? error.message : String(error),
            };
        }
        throwIfAborted(control);

        // 权限边界以工作区根目录为基准；未绑定工作区时没有可判定的边界。
        if (this.workspaceRoot === undefined) {
            return validated.policy === "require_approval"
                ? {
                    kind: "approval",
                    approvalKind: "tool",
                    effectiveSandboxScope,
                    reason: "Tool policy requires approval.",
                }
                : { kind: "allow", effectiveSandboxScope };
        }

        const action = validated.action;
        const decision = evaluatePermissionBoundary({
            profile,
            request: {
                toolId: action.toolId,
                effectiveScope: effectiveSandboxScope,
                workspaceRoot: this.workspaceRoot,
                ...(action.toolId === "bash"
                    && isRecord(action.input)
                    && typeof action.input.command === "string"
                    ? { destructiveCommand: isDestructiveCommand(action.input.command) }
                    : {}),
            },
        });

        if (decision.kind === "deny") {
            return { kind: "deny", effectiveSandboxScope, reason: decision.reason };
        }

        if (validated.policy === "require_approval") {
            return {
                kind: "approval",
                approvalKind: "tool",
                effectiveSandboxScope,
                reason: "Tool policy requires approval.",
            };
        }

        if (decision.kind === "allow") {
            return { kind: "allow", effectiveSandboxScope };
        }

        if (await this.hasMatchingSandboxGrant(goal, action, effectiveSandboxScope)) {
            return { kind: "allow", effectiveSandboxScope };
        }

        return {
            kind: "approval",
            approvalKind: "sandbox",
            effectiveSandboxScope,
            reason: decision.reason,
        };
    }

    private async readPermissionProfile(): Promise<PermissionProfile> {
        if (this.permissionProfileStore === undefined || this.workspaceId === undefined) {
            return DEFAULT_PERMISSION_PROFILE;
        }
        const current = await this.permissionProfileStore.get(this.workspaceId);
        return current.profile;
    }

    private async deriveEffectiveSandboxScope(
        validated: PreparedToolAction,
        control?: ExecutionControl,
    ): Promise<EffectiveSandboxScope> {
        const rawInput = validated.action.input;
        let sandboxAccessRequest: SandboxAccessRequest | undefined;
        if (typeof validated.resolveSandboxAccess === "function") {
            const derived = await validated.resolveSandboxAccess(control);
            if (derived !== undefined) {
                sandboxAccessRequest = derived;
            }
        } else if (isRecord(rawInput) && isRecord(rawInput.sandboxAccess)) {
            sandboxAccessRequest = rawInput.sandboxAccess as SandboxAccessRequest;
        }

        if (this.workspaceRoot === undefined || sandboxAccessRequest === undefined) {
            return { extraFiles: [], network: "none" };
        }

        return resolveEffectiveSandboxScope(this.workspaceRoot, sandboxAccessRequest);
    }

    private async hasMatchingSandboxGrant(
        goal: Goal,
        action: ToolCallAction,
        effectiveSandboxScope: EffectiveSandboxScope,
    ): Promise<boolean> {
        if (this.sandboxGrantLookup === undefined || this.workspaceId === undefined) {
            return false;
        }
        const matcher = createSandboxGrantMatcher(
            action.toolId,
            action.input,
            effectiveSandboxScope,
        );
        return await this.sandboxGrantLookup.findActiveMatching({
            workspaceId: this.workspaceId,
            goalId: goal.id,
            matcher,
        }) !== undefined;
    }

    /**
     * 以一次失败 Observation 结算被校验或权限边界拒绝的 Action。
     *
     * @remarks
     * 拒绝发生在 Tool 执行之前：调用本方法的路径不会调用 Tool，也不产生
     * `tool_started`、`tool_attempt_started` 或 `tool_finished`。`action_staged` 与
     * `observation_recorded` 在同一提交写入，Observation 的 `code` 保留原始拒绝原因，缺省为
     * `TOOL_NOT_AUTHORIZED`，Run 保持 running，模型在下一步读取该反馈。
     *
     * @param input - 被拒绝的 Action、实际拒绝依据与同一提交的附加内容。
     * @returns 结算后的 Goal、失败 Observation 与它在 Trajectory 中的序号。
     * @throws 提交失败、PTC 结果额度超限或取消时抛出。
     */
    private async settleDeniedToolAction(input: {
        readonly goal: Goal;
        readonly prepared: Pick<PreparedToolAction, "action">;
        readonly code?: ExecutionErrorCode;
        readonly executionUnitId: string;
        readonly reason: string;
        readonly control?: ExecutionControl | undefined;
        readonly program?: { readonly programId: string; readonly callIndex: number } | undefined;
        readonly batchPatch?: { readonly pendingActionBatch?: PendingActionBatch | undefined } | undefined;
        readonly acceptedPatch?: AcceptedMemoryPatchInput | undefined;
        readonly extraFacts?: readonly TrajectoryEventDraft[] | undefined;
        readonly supervision?: ExecutionSupervisor | undefined;
        readonly allowSupervisionStop?: boolean | undefined;
    }): Promise<{
        readonly goal: Goal;
        readonly observation: ToolObservation;
        readonly sourceSequence?: number;
    }> {
        const actionId = input.prepared.action.actionId;
        const association = input.program === undefined
            ? {}
            : { programId: input.program.programId, callIndex: input.program.callIndex };
        const observation: ToolObservation = {
            kind: "failure",
            code: input.code ?? "TOOL_NOT_AUTHORIZED",
            message: input.reason,
            retryable: false,
        };

        let programResultBytes = 0;
        if (input.program !== undefined) {
            const current = input.goal.state.run.pendingProgram;
            if (current === undefined) throw new Error("PTC_REPLAY_MISMATCH");
            programResultBytes = Buffer.byteLength(JSON.stringify(
                createProgramCallEnvelope(observation, 0, undefined),
            ));
            if (programResultBytes > 16 * 1024 * 1024) throw new ProgramResourceError("PTC_FRAME_LIMIT");
            if (current.resultBytes + programResultBytes > 256 * 1024 * 1024) {
                throw new ProgramResourceError("PTC_LOG_LIMIT");
            }
        }

        throwIfAborted(input.control);
        const settleFact: TrajectoryEventDraft = {
            goalId: input.goal.id,
            runId: input.goal.state.run.id,
            phase: "executing",
            executionUnitId: input.executionUnitId,
            actionId,
            ...association,
            eventType: "observation_recorded",
            payload: { type: "observation_recorded", actionId, observation },
        };
        const stagedFact: TrajectoryEventDraft = {
            goalId: input.goal.id,
            runId: input.goal.state.run.id,
            phase: "executing",
            executionUnitId: input.executionUnitId,
            actionId,
            ...association,
            eventType: "action_staged",
            payload: {
                type: "action_staged",
                action: input.prepared.action,
                approvalStatus: "approved",
            },
        };

        const committed = await this.checkpointCommitter.commit(input.goal, {
            facts: [stagedFact, settleFact, ...(input.extraFacts ?? [])],
            ...(input.acceptedPatch === undefined ? {} : { acceptedPatch: input.acceptedPatch }),
            prepare: (latest) => {
                if (latest === undefined || latest.state.run.id !== input.goal.state.run.id) {
                    throw new RunnerExecutionError(
                        "TOOL_EXECUTION_ERROR",
                        "Run disappeared before Observation commit",
                    );
                }
                const staged = this.applyTransition(latest.state.run, {
                    kind: "stage_action",
                    action: input.prepared.action,
                    executionUnitId: input.executionUnitId,
                    status: "approved",
                });
                if (input.program === undefined) {
                    const settled = this.applyTransition(staged, {
                        kind: "observe_action",
                        actionId,
                        observation,
                    });
                    if (input.batchPatch !== undefined) Object.assign(settled, input.batchPatch);
                    return this.withRun(latest, settled);
                }

                const { pendingAction: _pendingAction, ...run } = staged;
                const current = run.pendingProgram;
                if (current?.programId !== input.program.programId
                    || current.nextCallIndex !== input.program.callIndex) {
                    throw new RunnerExecutionError("TOOL_EXECUTION_ERROR", "PTC_REPLAY_MISMATCH");
                }
                return this.withRun(latest, {
                    ...run,
                    pendingProgram: {
                        ...current,
                        nextCallIndex: current.nextCallIndex + 1,
                        resultBytes: current.resultBytes + programResultBytes,
                    },
                });
            },
            ...(input.control === undefined ? {} : { control: input.control }),
        });
        this.publishCommittedEvents(committed);
        this.publishCheckpointCommitted(committed, [stagedFact, settleFact]);
        const sourceSequence = committed.events.find((event) =>
            event.eventType === "observation_recorded" && event.actionId === actionId)?.sequence;
        const stop = await this.superviseToolCompletion(input.supervision, committed.goal, {
            executionUnitId: input.executionUnitId,
            actionId,
            toolId: input.prepared.action.toolId,
            outcome: "rejected",
            code: input.code ?? "TOOL_NOT_AUTHORIZED",
            retryable: false,
            ...(sourceSequence === undefined ? {} : { sourceSequence }),
            ...(input.program === undefined ? {} : { program: input.program }),
        }, input.control, input.allowSupervisionStop === undefined
            ? {}
            : { allowSupervisionStop: input.allowSupervisionStop });
        if (stop !== undefined) throw stop;
        return {
            goal: committed.goal,
            observation,
            ...(sourceSequence === undefined ? {} : { sourceSequence }),
        };
    }

    private formatAskUserQuestions(questions: readonly AskUserQuestion[]): string {
        const blocks: string[] = [];
        for (const q of questions) {
            const lines: string[] = [
                `### ${q.header}`,
                q.question,
                q.options.length === 0 ? "Free-text answer:" : `Options (${q.multiSelect ? "multiple choice" : "single choice"}):`,
            ];
            for (const opt of q.options) {
                const desc = opt.description ? ` - ${opt.description}` : "";
                lines.push(`- [${opt.id}] ${opt.label}${desc}`);
            }
            blocks.push(lines.join("\n"));
        }
        return blocks.join("\n\n");
    }

    private budgetSessionKey(goal: Goal): string {
        return `${goal.id}:${goal.state.run.id}`;
    }

    private usesPersistedExecutionBudget(goal: Goal): boolean {
        const policy = goal.definition.executionPolicy;
        return policy.maxModelRequests !== undefined || policy.timeoutMs !== undefined;
    }

    private hasExecutionBudgetPolicy(goal: Goal): boolean {
        const policy = goal.definition.executionPolicy;
        return policy.maxSteps > 0 || policy.maxModelRequests !== undefined || policy.timeoutMs !== undefined;
    }

    private readBudgetPolicy(goal: Goal): ExecutionBudgetPolicy {
        const policy = goal.definition.executionPolicy;
        return {
            ...(policy.maxSteps > 0 ? { maxSteps: policy.maxSteps } : {}),
            ...(policy.maxModelRequests === undefined ? {} : { maxModelRequests: policy.maxModelRequests }),
            ...(policy.timeoutMs === undefined ? {} : { timeoutMs: policy.timeoutMs }),
        };
    }

    private ensureBudgetBaseline(
        session: { baseElapsedMs?: number; sessionElapsedMs: number; lastAccountedAt: number },
        elapsedMs: number,
    ): void {
        if (session.baseElapsedMs !== undefined) return;
        const now = performance.now();
        session.baseElapsedMs = elapsedMs;
        session.sessionElapsedMs += Math.max(0, now - session.lastAccountedAt);
        session.lastAccountedAt = now;
    }

    private readBudgetUsage(goal: Goal): ExecutionBudgetUsage {
        const persisted = goal.state.run.executionBudgetUsage;
        const session = this.budgetSessions.get(this.budgetSessionKey(goal));
        let elapsedMs = persisted?.elapsedMs ?? 0;
        let recentRequestDurationsMs: readonly number[] = [];
        if (session !== undefined) {
            this.ensureBudgetBaseline(session, elapsedMs);
            const live = session.sessionElapsedMs + Math.max(0, performance.now() - session.lastAccountedAt);
            elapsedMs = (session.baseElapsedMs ?? 0) + Math.floor(live);
            recentRequestDurationsMs = [...session.recentRequestDurationsMs];
        }
        return {
            steps: goal.state.run.stepCount,
            modelRequests: persisted?.modelRequests ?? 0,
            elapsedMs,
            recentRequestDurationsMs,
        };
    }

    private executionBudgetSnapshot(goal: Goal): ExecutionBudgetSnapshot {
        return deriveExecutionBudgetSnapshot(this.readBudgetPolicy(goal), this.readBudgetUsage(goal));
    }

    private recordModelRequestDuration(goal: Goal, durationMs: number): void {
        if (!Number.isFinite(durationMs) || durationMs < 0 || !this.hasExecutionBudgetPolicy(goal)) return;
        const session = this.budgetSessions.get(this.budgetSessionKey(goal));
        if (session === undefined) return;
        session.recentRequestDurationsMs.push(durationMs);
        if (session.recentRequestDurationsMs.length > 3) session.recentRequestDurationsMs.shift();
    }

    private generationProgressFacts(progress: ExecutionProgress | undefined): GenerationProgressFacts | undefined {
        if (progress === undefined) return undefined;
        return {
            verification: progress.verification,
            ...summarizeProgressGaps(progress),
        };
    }

    private generationFailureHistory(supervision: ExecutionSupervisor | undefined): GenerationFailureHistory | undefined {
        if (supervision === undefined) return undefined;
        const history = supervision.generationHistory;
        let consecutiveFailures = 0;
        let recentTruncations = 0;
        for (let index = history.length - 1; index >= 0; index -= 1) {
            const termination = history[index]?.termination;
            if (termination === undefined || termination === "complete" || termination === "cancelled") break;
            consecutiveFailures += 1;
            if (termination === "reasoning_truncated" || termination === "tool_arguments_truncated"
                || termination === "text_truncated" || termination === "unknown_truncated") {
                recentTruncations += 1;
            }
        }
        return { consecutiveFailures, recentTruncations };
    }

    private generationCapabilityFacts(goal: Goal): GenerationCapabilityFacts | undefined {
        const selection = goal.state.modelSelection;
        if (selection === undefined) return undefined;
        const contextWindowTokens = selection.contextWindowTokens;
        const maxOutputTokens = selection.maxOutputTokens;
        if (contextWindowTokens === undefined && maxOutputTokens === undefined) return undefined;
        return {
            ...(contextWindowTokens === undefined ? {} : { contextWindowTokens }),
            ...(maxOutputTokens === undefined ? {} : { maxOutputTokens }),
        };
    }

    private generationBudgetAllocation(
        goal: Goal,
        options: {
            readonly progress?: ExecutionProgress;
            readonly supervision?: ExecutionSupervisor;
            readonly recovery?: boolean;
            readonly minimumRequests?: 1 | 2;
        } = {},
    ): GenerationBudgetAllocation {
        const progress = this.generationProgressFacts(options.progress);
        const failures = this.generationFailureHistory(options.supervision);
        const capabilities = this.generationCapabilityFacts(goal);
        return planGenerationBudget({
            policy: this.readBudgetPolicy(goal),
            usage: this.readBudgetUsage(goal),
            ...(progress === undefined ? {} : { progress }),
            ...(failures === undefined ? {} : { failures }),
            ...(capabilities === undefined ? {} : { capabilities }),
            ...(options.recovery === undefined ? {} : { recovery: options.recovery }),
            ...(options.minimumRequests === undefined ? {} : { minimumRequests: options.minimumRequests }),
        });
    }

    private generationBudgetOrThrow(
        goal: Goal,
        options: {
            readonly progress?: ExecutionProgress;
            readonly supervision?: ExecutionSupervisor;
            readonly recovery?: boolean;
            readonly minimumRequests?: 1 | 2;
        },
        control?: ExecutionControl,
    ): GenerationBudgetAllocation {
        throwIfAborted(control);
        const allocation = this.generationBudgetAllocation(goal, options);
        if (allocation.admission.kind === "deny") {
            throw new ExecutionBudgetExhaustedError(generationBudgetStopReason(allocation.admission.reason));
        }
        return allocation;
    }

    private assertModelRequestBudget(goal: Goal, minimum: 1 | 2, control?: ExecutionControl): void {
        throwIfAborted(control);
        const snapshot = this.executionBudgetSnapshot(goal);
        if (snapshot.remainingTimeMs === 0) throw new ExecutionBudgetExhaustedError("time_limit_exceeded");
        if (snapshot.remainingModelRequests !== undefined && snapshot.remainingModelRequests < minimum) {
            throw new ExecutionBudgetExhaustedError("max_model_requests_exceeded");
        }
    }

    private async persistModelRequestAdmitted(goal: Goal, control?: ExecutionControl): Promise<Goal> {
        if (!this.usesPersistedExecutionBudget(goal)) return goal;
        const previous = goal.state.run.executionBudgetUsage;
        const admittedGoal = this.withRun(goal, {
            ...goal.state.run,
            executionBudgetUsage: {
                modelRequests: (previous?.modelRequests ?? 0) + 1,
                elapsedMs: previous?.elapsedMs ?? 0,
            },
        });
        return await this.commitStageCheckpoint(admittedGoal, [], control);
    }

    private async admitModelRequest(
        goal: Goal,
        control?: ExecutionControl,
        minimum: 1 | 2 = 1,
    ): Promise<Goal> {
        this.assertModelRequestBudget(goal, minimum, control);
        return await this.persistModelRequestAdmitted(goal, control);
    }

    private async grantModelRequest(
        goal: Goal,
        options: {
            readonly progress?: ExecutionProgress;
            readonly supervision?: ExecutionSupervisor;
            readonly recovery?: boolean;
            readonly minimumRequests?: 1 | 2;
        },
        control?: ExecutionControl,
    ): Promise<{ readonly goal: Goal; readonly allocation: GenerationBudgetAllocation }> {
        const allocation = this.generationBudgetOrThrow(goal, options, control);
        const admittedGoal = await this.persistModelRequestAdmitted(goal, control);
        return { goal: admittedGoal, allocation };
    }

    private accountExecutionBudget(goalId: string, run: RunState): RunState {
        const session = this.budgetSessions.get(`${goalId}:${run.id}`);
        if (session === undefined) return run;
        const previous = run.executionBudgetUsage;
        this.ensureBudgetBaseline(session, previous?.elapsedMs ?? 0);
        const now = performance.now();
        session.sessionElapsedMs += Math.max(0, now - session.lastAccountedAt);
        session.lastAccountedAt = now;
        const elapsedMs = (session.baseElapsedMs ?? 0) + Math.floor(session.sessionElapsedMs);
        if (previous?.elapsedMs === elapsedMs) return run;
        return {
            ...run,
            executionBudgetUsage: {
                modelRequests: previous?.modelRequests ?? 0,
                elapsedMs,
            },
        };
    }

    private async stopWithBudgetExhausted(
        goal: Goal,
        reason: ExecutionBudgetStopReason,
        control?: ExecutionControl,
        supervision?: ExecutionSupervisor,
    ): Promise<RunnerResult> {
        const effective = control?.signal?.aborted ? undefined : control;
        if (effective !== undefined) throwIfAborted(effective);
        const lifecyclePatch = await this.createTerminalLifecyclePatch(goal, 1, effective);
        const failedGoal = this.withRun(
            goal,
            this.applyTransition(goal.state.run, { kind: "budget_exhausted", reason }),
        );
        const closedEpochFact = this.contextEpochClosedFact(failedGoal, "run_failed");
        const detail = reason === "max_steps_exceeded"
            ? { code: "MAX_STEPS_EXCEEDED", message: "The configured maximum step count was exceeded" }
            : reason === "max_model_requests_exceeded"
                ? { code: "MAX_MODEL_REQUESTS_EXCEEDED", message: "The configured maximum model request count was exceeded" }
                : { code: "EXECUTION_TIME_LIMIT_EXCEEDED", message: "The configured execution time budget was exceeded" };
        const budget = this.executionBudgetSnapshot(goal);
        if (budget.prioritizeVerification) {
            this.reportLifecycle(supervision, {
                kind: "BudgetPressure",
                goalId: goal.id,
                runId: goal.state.run.id,
                stepIndex: goal.state.run.stepCount + 1,
                ...(budget.remainingSteps === undefined ? {} : { remainingSteps: budget.remainingSteps }),
                ...(budget.remainingModelRequests === undefined ? {} : { remainingModelRequests: budget.remainingModelRequests }),
                ...(budget.remainingTimeMs === undefined ? {} : { remainingTimeMs: budget.remainingTimeMs }),
                ...(budget.estimatedRemainingRequests === undefined ? {} : { estimatedRemainingRequests: budget.estimatedRemainingRequests }),
                prioritizeVerification: budget.prioritizeVerification,
            });
        }
        this.reportLifecycle(supervision, {
            kind: "BeforeTermination",
            goalId: goal.id,
            runId: goal.state.run.id,
            stepIndex: goal.state.run.stepCount + 1,
            outcome: "failed",
            reason,
        });
        const finalizedGoal = await this.attachTerminalFinalization(
            failedGoal,
            { reason, code: detail.code, summary: detail.message },
            effective === undefined ? {} : { control: effective },
        );
        const checkpoint = await this.commitDecision(
            finalizedGoal,
            [{
                goalId: goal.id,
                runId: goal.state.run.id,
                phase: "executing",
                eventType: "run_failed",
                payload: { type: "run_failed", ...detail },
            }, ...(closedEpochFact === undefined ? [] : [closedEpochFact])],
            lifecyclePatch,
            effective,
        );
        return { ok: true, state: checkpoint.state.run };
    }

    /**
     * 在终态 Snapshot 提交前生成统一终结报告并附加到候选 Run。
     *
     * @remarks
     * 只读取当前 Run 已提交边界内的事实；正常完成可额外使用已授权工作区的只读
     * 验收证据，失败、终止与取消路径只使用已提交事实。任何证据读取或派生失败都
     * 降级为仅基于 Goal 快照的终态报告，不阻止终态提交或取消结算，也不追加事实。
     */
    private async attachTerminalFinalization(
        goal: Goal,
        termination: RunFinalizationTerminationHint,
        options: { readonly workspaceEvidence?: boolean; readonly control?: ExecutionControl } = {},
    ): Promise<Goal> {
        if (!isRunEnded(goal.state.run.status)) return goal;
        const attach = (finalization: ReturnType<typeof deriveRunFinalization>): Goal => ({
            ...goal,
            state: {
                ...goal.state,
                run: { ...goal.state.run, finalization },
            },
        });
        try {
            let events: readonly Readonly<TrajectoryEvent>[] = [];
            let currentIndex: CommittedEvidenceIndex | undefined;
            if (this.trajectoryStore !== undefined) {
                try {
                    const read = await this.recoveryReader.readTrajectory(
                        { goalId: goal.id, runId: goal.state.run.id },
                        trajectoryVisibility(goal, goal.state.run.id),
                    );
                    events = read.committed;
                    if (events.length > 0) {
                        currentIndex = buildCommittedEvidenceIndex({
                            goalId: goal.id,
                            runId: goal.state.run.id,
                            committedThroughSequence: goal.state.run.committedThroughSequence,
                            events: [...events],
                        });
                    }
                } catch {
                    events = [];
                }
                let evidence: RunFinalizationEvidence | undefined;
                const workspaceRoot = options.workspaceEvidence === true
                    && options.control?.signal?.aborted !== true
                    ? this.workspaceRoot
                    : undefined;
                try {
                    const signal = workspaceRoot === undefined
                        ? new AbortController().signal
                        : (options.control?.signal ?? new AbortController().signal);
                    const report = await readGoalVerification(
                        goal,
                        this.trajectoryStore,
                        async () => workspaceRoot === undefined
                            ? { ok: false as const }
                            : { ok: true as const, root: workspaceRoot },
                        signal,
                        currentIndex,
                    );
                    evidence = {
                        ledger: report.ledger,
                        verificationEvidence: report.verificationEvidence,
                    };
                } catch {
                    evidence = undefined;
                }
                return attach(deriveRunFinalization({
                    goal,
                    events,
                    termination,
                    ...(evidence === undefined ? {} : { evidence }),
                }));
            }
            return attach(deriveRunFinalization({ goal, events, termination }));
        } catch {
            try {
                return attach(deriveRunFinalization({ goal, events: [], termination }));
            } catch {
                return goal;
            }
        }
    }

    private withRun(goal: Goal, run: RunState): Goal {
        return {
            ...goal,
            state: {
                ...goal.state,
                run: this.usesPersistedExecutionBudget(goal)
                    ? this.accountExecutionBudget(goal.id, run)
                    : run,
            },
        };
    }

    private appendDecisionMessage(
        goal: Goal,
        decision: Exclude<
            AgentDecision,
            { readonly kind: "tool_call" }
                | { readonly kind: "context_lookup" }
                | { readonly kind: "tool_discovery" }
                | { readonly kind: "context_checkpoint" }
                | { readonly kind: "ask_user" }
                | { readonly kind: "goal_plan_update" }
                | { readonly kind: "run_stage_update" }
                | { readonly kind: "run_stage_complete" }
        >,
        candidateId: string,
    ): Goal {
        if (decision.kind === "complete") {
            // 只有 Runtime 真正结算当前 Run 的最终答复才标记为 answer。
            return this.appendAssistantContent(goal, decision.summary, {
                purpose: "answer",
                source: { kind: "completion_candidate", candidateId },
            });
        }
        if (decision.kind === "submit_spec") {
            return this.appendAssistantContent(goal, `Spec draft saved: ${decision.feature}.`, {
                purpose: "answer",
                source: { kind: "runtime_notice", noticeId: `submit_spec:${candidateId}` },
            });
        }
        const content = decision.kind === "wait" ? decision.reason : decision.error;
        return this.appendAssistantContent(goal, content, {
            purpose: "notice",
            source: { kind: "runtime_notice", noticeId: `${decision.kind}:${candidateId}` },
        });
    }

    private appendAssistantContent(
        goal: Goal,
        content: string,
        identity: {
            readonly purpose: AssistantMessagePurpose;
            readonly source: GoalMessageSource;
        },
    ): Goal {
        return appendGoalMessage(goal, {
            role: "assistant",
            content,
            runId: goal.state.run.id,
            purpose: identity.purpose,
            profileId: goal.definition.profile.id,
            source: identity.source,
        }).goal;
    }

    private applyTransition(state: RunState, input: RunInput): RunState {
        const result = transition(state, input);

        if (!result.ok) {
            throw new Error(`Runner invariant violated: ${result.error.message}`);
        }

        return result.state;
    }
}

/**
 * 保持原调度入口的 Run 执行门面。
 *
 * @remarks
 * Runner 将执行推进委派给唯一的 RunExecutor；调用方仍通过原有方法启动或恢复 Run。
 * 恢复读取使用只读 RunRecoveryReader，执行检查点仍由共享提交器管理。
 *
 * @example
 * ```ts
 * const runner = new Runner({ store, executor });
 * await runner.runUntilBlocked({ goalId, runId });
 * ```
 */
export class Runner {
    private readonly executor: RunExecutor;

    /** @param dependencies - GoalStore、Executor 与可选 Tool 边界依赖。 */
    constructor(dependencies: RunnerDependencies) {
        this.executor = new RunExecutor(dependencies);
    }

    /**
     * @deprecated 请使用与 RunScheduler 契约一致的 `runUntilBlocked`。
     */
    run(
        ref: RunRef,
        options: RunExecutionOptions = {},
        control?: ExecutionControl,
    ): Promise<RunnerResult> {
        return this.executor.runUntilBlocked(ref, options, control);
    }

    /**
     * 启动或继续一个已保存的 Run，直到等待点或终态。
     *
     * @param ref - 目标 Goal 与 Run 的关联键。
     * @param options - 本次调用的瞬时 Action 授权及恢复上下文。
     * @param control - 当前推进调用的取消控制。
     * @returns Run 到达等待点或终态时的结果。
     * @throws 快照/轨迹读取或提交错误、或调用级中止。
     */
    runUntilBlocked(
        ref: RunRef,
        options: RunExecutionOptions = {},
        control?: ExecutionControl,
    ): Promise<RunnerResult> {
        return this.executor.runUntilBlocked(ref, options, control);
    }

    /**
     * 按用户命令整理当前 Goal 的工作窗口。
     *
     * @remarks
     * 绑定 Goal 的当前 Epoch，不创建业务 Run，也不写入对话。已进入终态的 Run 仍可追加
     * 上下文事件，保留原终态与 Step 计数；无法推进窗口时返回带原因的稳定结果。
     *
     * @param ref - 目标 Goal 与 Run 的关联键。
     * @param control - 当前调用的取消控制。
     * @returns 整理结果与原因。
     * @example
     * ```ts
     * const outcome = await runner.compactContextNow({ goalId: "goal-1", runId: "run-1" });
     * ```
     */
    compactContextNow(
        ref: RunRef,
        control?: ExecutionControl,
    ): Promise<ContextCompactionCommandOutcome> {
        return this.executor.compactContextNow(ref, control);
    }

    /**
     * 将用户输入持久化受理为当前 Run 的 Steer。
     *
     * @remarks
     * 消息不会中断当前模型调用或工具；执行器在下一模型边界按受理顺序应用。
     * 同一消息身份与正文的重试幂等，身份复用但正文不同会拒绝。
     *
     * @param ref - 目标 Goal 与 Run 的关联身份。
     * @param messageId - 客户端为该次发送分配的稳定身份，同时作为统一输入账本身份。
     * @param content - 非空 Steer 正文。
     * @param ledger - 提供时在同一提交中写入统一输入账本条目。
     * @returns 已持久化受理、幂等重试或稳定拒绝结果。
     * @throws Snapshot 或 Trajectory 保存失败时传播原始错误；失败时不报告受理。
     * @example
     * ```ts
     * const accepted = await runner.steer({ goalId, runId }, "steer-1", "保留当前 API");
     * ```
     */
    steer(
        ref: RunRef,
        messageId: string,
        content: string,
        ledger?: { readonly digest: SessionInputDigest },
    ): Promise<SteerInputResult> {
        return this.executor.steer(ref, messageId, content, ledger);
    }

    /**
     * 受理并中止指定 Run；同一 Run 执行器记录未知工具结果并直接结算取消，不再调用模型。
     *
     * @param ref - Goal 与目标 Run 的稳定身份。
     * @param requestId - 客户端稳定请求身份。
     * @returns 已持久化受理或明确拒绝。
     * @throws Snapshot 或 Trajectory 保存失败时传播原始错误。
     * @example
     * ```ts
     * await runner.interrupt({ goalId, runId }, "interrupt-1");
     * ```
     */
    interrupt(
        ref: RunRef,
        requestId: string,
        ledger?: { readonly digest: SessionInputDigest },
    ): Promise<InterruptRunResult> {
        return this.executor.interrupt(ref, requestId, ledger);
    }

    /**
     * 结算执行所有者已确认退出、处于无交互 blocked 等待的 Run。
     *
     * @remarks
     * 取消原 Run、按既有取消规则暂停队列并写入带原因的 `run_cancelled` 事实；已提交的
     * 历史与产物保留。已结算的同一 Run 重复调用返回 `alreadySettled`。
     *
     * @param ref - 目标 Goal 与 Run 的稳定身份。
     * @param reason - 写入取消事实的稳定原因编码。
     * @returns 已结算引用或稳定拒绝。
     * @throws Snapshot 或 Trajectory 提交失败时传播原始错误。
     * @example
     * ```ts
     * await runner.settleExitedBlockedRun({ goalId, runId }, "execution_owner_exited");
     * ```
     */
    settleExitedBlockedRun(ref: RunRef, reason: string): Promise<SettleExitedBlockedRunResult> {
        return this.executor.settleExitedBlockedRun(ref, reason);
    }

    /**
     * 结算已确认执行者退出且仍匹配的持久化 Stop。不会派发 Run、模型或工具。
     * @param ref - 当前 Goal/Run；调用方须已确认旧执行者退出且没有新执行者。
     * @param requestId - 当前 Run 已受理的停止身份。
     * @returns 已结算、或同一停止已结算时返回 true；身份或执行事实不匹配时不写入。
     * @example
     * ```ts
     * await runner.settleExitedInterruptedRun({ goalId, runId }, requestId);
     * ```
     */
    settleExitedInterruptedRun(ref: RunRef, requestId: string): Promise<boolean> {
        return this.executor.settleExitedInterruptedRun(ref, requestId);
    }
}

function resolvePriorEpochStartIndex(
    goal: Goal,
    completed: readonly NonNullable<Goal["state"]["completedRuns"]>[number][],
): number {
    if (completed.length === 0) return -1;
    const epoch = goal.state.run.contextEpoch;
    if (epoch.number === 0) return 0;
    const originRunId = epoch.originRunId ?? epoch.compactionSourceRunId ?? goal.state.run.id;
    if (originRunId === goal.state.run.id) return -1;
    return completed.findIndex((record) => record.runId === originRunId);
}

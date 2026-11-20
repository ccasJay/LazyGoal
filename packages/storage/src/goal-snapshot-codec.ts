import { isRecord } from "../../contracts/src/index";
import { goalSnapshotFileBinding } from "./generated/goal-snapshot-binding";
import type {
    ExecutingWorkingMemoryPatch,
} from "../../model-contracts/src/index";
import type {
    AgentProfile,
    CompletionAcceptance,
    CompletionCriterion,
    CompletedRunRecord,
    Goal,
    GoalPlan,
    GoalPlanItem,
    GoalPlanPatchOperation,
    GoalMessage,
    GoalModelSelection,
    GoalTask,
    RunPlanRouteState,
    GoalWorkflowState,
    Observation,
    PendingAction,
    PendingProgram,
    PendingInteraction,
    PendingThink,
    PendingModelRepair,
    SessionInputDigest,
    SessionInputRecord,
    SessionMessageQueue,
    StepRecord,
    ToolCallAction,
} from "../../runtime/src/index";
import {
    GoalSnapshotProtocolError,
    assertGoalSnapshotSemantics,
    type GoalSnapshotCompletionAcceptanceV1,
    type GoalSnapshotCompletionCriterionV1,
    type GoalSnapshotCompletedRunV1,
    type GoalSnapshotDecisionResultV1,
    type GoalSnapshotGoalPlanItemV1,
    type GoalSnapshotGoalPlanPatchOperationV1,
    type GoalSnapshotGoalPlanV1,
    type GoalSnapshotMessageV1,
    type GoalSnapshotModelSelectionV1,
    type GoalSnapshotObservationV1,
    type GoalSnapshotExecutionVersionV1,
    type GoalSnapshotPendingActionV1,
    type GoalSnapshotPendingProgramV1,
    type GoalSnapshotPendingInteractionV1,
    type GoalSnapshotPendingThinkV1,
    type GoalSnapshotPendingModelRepairV1,
    type GoalSnapshotPlanRouteStageV1,
    type GoalSnapshotPlanRouteV1,
    type GoalSnapshotProfileV1,
    type GoalSnapshotSessionInputV1,
    type GoalSnapshotMessageQueueV1,
    type GoalSnapshotStepRecordV1,
    type GoalSnapshotTaskV1,
    type GoalSnapshotToolCallActionV1,
    type GoalSnapshotV1,
    type GoalSnapshotWorkflowV1,
} from "./goal-snapshot";

/**
 * Runtime Goal 与当前 Goal Snapshot v1 之间的双向转换边界。
 *
 * @remarks
 * Codec 只接受当前 Snapshot schemaVersion 1。历史快照、未知版本和非法结构
 * 会立即失败；decode 不执行迁移、删除或写回。编码和解码均深复制边界数据，
 * 防止 Runtime 对象与 DTO 共享可变引用。
 *
 * @example
 * ```ts
 * const snapshot = goalSnapshotCodec.encode(goal);
 * const restored = goalSnapshotCodec.decode(snapshot);
 * ```
 */
export interface GoalSnapshotCodec {
    /**
     * @param goal - 完整的 Runtime Goal 聚合。
     * @returns 通过当前 v1 Schema 与跨字段校验的 Snapshot DTO。
     * @throws GoalSnapshotProtocolError 当 Goal 不符合当前快照协议时抛出。
     */
    encode(goal: Goal): GoalSnapshotV1;

    /**
     * @param input - 已解析的 Snapshot JSON 值。
     * @returns 与输入隔离的 Runtime Goal。
     * @throws GoalSnapshotProtocolError 当版本或结构不受支持时抛出；不会产生 I/O。
     */
    decode(input: unknown): Goal;
}

function readSchemaVersion(input: unknown): unknown {
    if (!isRecord(input) || !isRecord(input.metadata)) {
        return undefined;
    }

    return input.metadata.schemaVersion;
}

function protocolError(message: string, cause?: unknown): GoalSnapshotProtocolError {
    return new GoalSnapshotProtocolError(message, cause === undefined
        ? undefined
        : { cause } as ErrorOptions);
}

function encodeProfile(profile: AgentProfile): GoalSnapshotProfileV1 {
    return {
        id: profile.id,
        ...(profile.name === undefined ? {} : { name: profile.name }),
        ...(profile.description === undefined ? {} : { description: profile.description }),
        systemPrompt: profile.systemPrompt,
        instructions: [...profile.instructions],
        toolIds: [...profile.toolIds],
    };
}

function encodeAcceptance(
    acceptance: CompletionAcceptance,
): GoalSnapshotCompletionAcceptanceV1 {
    return {
        expectToolId: acceptance.expectToolId,
        expectOutcome: acceptance.expectOutcome,
    };
}

function encodeCriterion(criterion: CompletionCriterion): GoalSnapshotCompletionCriterionV1 {
    return {
        text: criterion.text,
        ...(criterion.acceptance === undefined
            ? {}
            : { acceptance: encodeAcceptance(criterion.acceptance) }),
    };
}

function encodeTask(task: GoalTask): GoalSnapshotTaskV1 {
    return {
        objective: task.objective,
        completionCriteria: task.completionCriteria.map(encodeCriterion),
    };
}

function encodePlanRoute(route: RunPlanRouteState): GoalSnapshotPlanRouteV1 {
    return {
        revision: route.revision,
        ...(route.revisionReason === undefined ? {} : { revisionReason: route.revisionReason }),
        nextStageIndex: route.nextStageIndex,
        nextStageOrdinal: route.nextStageOrdinal,
        stages: route.stages.map((stage): GoalSnapshotPlanRouteStageV1 => ({
            stageId: stage.stageId,
            revision: stage.revision,
            status: stage.status,
            target: stage.target,
            acceptanceCriteria: [...stage.acceptanceCriteria],
            ...(stage.acceptedSequence === undefined ? {} : { acceptedSequence: stage.acceptedSequence }),
        })),
    };
}

function encodeWorkflow(workflow: GoalWorkflowState): GoalSnapshotWorkflowV1 {
    return { phase: workflow.phase };
}

function encodePendingInteraction(
    interaction: PendingInteraction,
): GoalSnapshotPendingInteractionV1 {
    switch (interaction.kind) {
        case "ask_user":
            return {
                kind: "ask_user",
                requestId: interaction.requestId,
                mode: interaction.mode,
                questions: interaction.questions.map((q) => ({
                    id: q.id,
                    header: q.header,
                    question: q.question,
                    options: q.options.map((opt) => ({
                        id: opt.id,
                        label: opt.label,
                        ...(opt.description === undefined ? {} : { description: opt.description }),
                    })),
                    multiSelect: q.multiSelect,
                })),
                ...(interaction.routeRevision === undefined ? {} : {
                    routeRevision: {
                        baseRevision: interaction.routeRevision.baseRevision,
                        candidate: {
                            stages: interaction.routeRevision.candidate.stages.map((stage) => ({
                                target: stage.target,
                                acceptanceCriteria: [...stage.acceptanceCriteria],
                            })),
                        },
                        reason: interaction.routeRevision.reason,
                        approvalRequest: interaction.routeRevision.approvalRequest,
                        approvalOptionId: interaction.routeRevision.approvalOptionId,
                    },
                }),
            };
        case "task_approval":
            return {
                kind: "task_approval",
                requestId: interaction.requestId,
                proposal: encodeTask(interaction.proposal),
                planRouteCandidate: {
                    stages: interaction.planRouteCandidate.stages.map((stage) => ({
                        target: stage.target,
                        acceptanceCriteria: [...stage.acceptanceCriteria],
                    })),
                },
                approvalRequest: interaction.approvalRequest,
            };
    }
}

function encodeAction(action: ToolCallAction): GoalSnapshotToolCallActionV1 {
    return {
        actionId: action.actionId,
        toolId: action.toolId,
        input: structuredClone(action.input),
    };
}

function encodePendingThink(pendingThink: PendingThink): GoalSnapshotPendingThinkV1 {
    return {
        goalId: pendingThink.goalId,
        runId: pendingThink.runId,
        stepOrdinal: pendingThink.stepOrdinal,
        executionUnitId: pendingThink.executionUnitId,
        inputBoundary: pendingThink.inputBoundary,
        latestThinkEventId: pendingThink.latestThinkEventId,
    };
}

function encodePendingModelRepair(pending: PendingModelRepair): GoalSnapshotPendingModelRepairV1 {
    return {
        goalId: pending.goalId,
        runId: pending.runId,
        stepOrdinal: pending.stepOrdinal,
        executionUnitId: pending.executionUnitId,
        stage: pending.stage,
        inputBoundary: pending.inputBoundary,
        attemptsStarted: pending.attemptsStarted,
        ...(pending.continuationsStarted === undefined ? {} : { continuationsStarted: pending.continuationsStarted }),
        ...(pending.latestFailureClass === undefined ? {} : { latestFailureClass: pending.latestFailureClass }),
        latestAttemptEventId: pending.latestAttemptEventId,
        ...(pending.latestFeedbackEventId === undefined ? {} : { latestFeedbackEventId: pending.latestFeedbackEventId }),
        ...(pending.thinkRequestId === undefined ? {} : { thinkRequestId: pending.thinkRequestId }),
    };
}

function encodeObservation(observation: Observation): GoalSnapshotObservationV1 {
    switch (observation.kind) {
        case "success":
            return {
                kind: "success",
                output: structuredClone(observation.output),
                summary: observation.summary,
            };
        case "failure":
            return {
                kind: "failure",
                code: observation.code,
                message: observation.message,
                retryable: observation.retryable,
                ...(observation.details !== undefined
                    ? { details: structuredClone(observation.details) }
                    : {}),
            };
        case "rejected":
            return { kind: "rejected", reason: observation.reason };
    }
}

function encodeDecision(result: Exclude<StepRecord, { readonly kind: "action" }> ["result"]): GoalSnapshotDecisionResultV1 {
    switch (result.kind) {
        case "complete":
            return {
                kind: "complete",
                summary: result.summary,
                ...( "completionEvidence" in result
                    ? {
                        completionEvidence: result.completionEvidence.map((evidence) => ({
                            criterionIndex: evidence.criterionIndex,
                            evidenceSequences: [...evidence.evidenceSequences],
                        })),
                    }
                    : { evidenceSequences: [...result.evidenceSequences] }),
                ...(result.memoryPatch === undefined
                    ? {}
                    : { memoryPatch: structuredClone(result.memoryPatch) }),
            };
        case "wait":
            return {
                kind: "wait",
                reason: result.reason,
                ...(result.memoryPatch === undefined
                    ? {}
                    : { memoryPatch: structuredClone(result.memoryPatch) }),
            };
        case "fail":
            return {
                kind: "fail",
                error: result.error,
                ...(result.memoryPatch === undefined
                    ? {}
                    : { memoryPatch: structuredClone(result.memoryPatch) }),
            };
        case "context_lookup":
            return {
                kind: "context_lookup",
                ...(result.operation !== undefined ? { operation: result.operation } : {}),
                ...(result.need !== undefined ? { need: result.need } : {}),
                ...(result.question !== undefined ? { question: result.question } : {}),
                ...(result.filters === undefined
                    ? {}
                    : { filters: structuredClone(result.filters) }),
                ...(result.query !== undefined ? { query: result.query } : {}),
                ...(result.cursor !== undefined ? { cursor: result.cursor } : {}),
                ...(result.limit !== undefined ? { limit: result.limit } : {}),
                ...(result.category !== undefined ? { category: result.category } : {}),
                ...(result.sourceRef !== undefined ? { sourceRef: result.sourceRef } : {}),
                ...(result.offset !== undefined ? { offset: result.offset } : {}),
            };
        case "tool_discovery":
            return { kind: "tool_discovery", query: result.query };
        case "goal_plan_update":
            return {
                kind: "goal_plan_update",
                baseRevision: result.baseRevision,
                operations: result.operations.map(encodeGoalPlanOperation),
                ...(result.memoryPatch === undefined
                    ? {}
                    : { memoryPatch: structuredClone(result.memoryPatch) }),
            };
        case "run_stage_update":
            return {
                kind: "run_stage_update",
                ...(result.stageId !== undefined ? { stageId: result.stageId } : {}),
                ...(result.baseRevision !== undefined ? { baseRevision: result.baseRevision } : {}),
                ...(result.reason !== undefined ? { reason: result.reason } : {}),
                target: result.target,
                acceptanceCriteria: [...result.acceptanceCriteria],
                ...(result.memoryPatch === undefined
                    ? {}
                    : { memoryPatch: structuredClone(result.memoryPatch) }),
            };
        case "run_stage_complete":
            return {
                kind: "run_stage_complete",
                stageId: result.stageId,
                summary: result.summary,
                ...(result.evidenceSequences !== undefined
                    ? { evidenceSequences: [...result.evidenceSequences] }
                    : {}),
                ...(result.memoryPatch === undefined
                    ? {}
                    : { memoryPatch: structuredClone(result.memoryPatch) }),
            };
        case "run_plan_route_update":
            return {
                kind: "run_plan_route_update",
                baseRevision: result.baseRevision,
                reason: result.reason,
                route: {
                    stages: result.route.stages.map((stage) => ({
                        target: stage.target,
                        acceptanceCriteria: [...stage.acceptanceCriteria],
                    })),
                },
                ...(result.approvalRequest === undefined ? {} : { approvalRequest: result.approvalRequest }),
                ...(result.memoryPatch === undefined
                    ? {}
                    : { memoryPatch: structuredClone(result.memoryPatch) }),
            };
    }
}

function encodeStep(step: StepRecord): GoalSnapshotStepRecordV1 {
    return step.kind === "action"
        ? {
            kind: "action",
            action: encodeAction(step.action),
            observation: encodeObservation(step.observation),
        }
        : { kind: "decision", result: encodeDecision(step.result) };
}

function encodeMessage(message: GoalMessage): GoalSnapshotMessageV1 {
    return message.role === "user"
        ? {
            role: "user",
            content: message.content,
            messageId: message.messageId,
            runId: message.runId,
            position: { ...message.position },
            source: { ...message.source },
        }
        : {
            role: "assistant",
            assistant: { profileId: message.assistant.profileId },
            content: message.content,
            messageId: message.messageId,
            runId: message.runId,
            position: { ...message.position },
            purpose: message.purpose,
            source: { ...message.source },
        };
}

function encodeModelSelection(selection: GoalModelSelection): GoalSnapshotModelSelectionV1 {
    return {
        provider: selection.provider,
        ...(selection.name === undefined ? {} : { name: selection.name }),
        modelId: selection.modelId,
        ...(selection.protocol === undefined ? {} : { protocol: selection.protocol }),
        ...(selection.contextWindowTokens !== undefined ? { contextWindowTokens: selection.contextWindowTokens } : {}),
        ...(selection.maxOutputTokens !== undefined ? { maxOutputTokens: selection.maxOutputTokens } : {}),
        ...(selection.reasoning !== undefined ? { reasoning: selection.reasoning } : {}),
        ...(selection.reasoningEffort !== undefined ? { reasoningEffort: selection.reasoningEffort } : {}),
        ...(selection.vision !== undefined ? { vision: selection.vision } : {}),
        ...(selection.supportsRequiredToolChoice !== undefined
            ? { supportsRequiredToolChoice: selection.supportsRequiredToolChoice }
            : {}),
        inputEstimator: selection.inputEstimator.kind === "character-v1"
            ? { kind: "character-v1" }
            : { kind: "token-encoding", encoding: selection.inputEstimator.encoding },
    };
}

function encodeGoalPlanItem(item: GoalPlanItem): GoalSnapshotGoalPlanItemV1 {
    return {
        id: item.id,
        content: item.content,
        position: item.position,
        status: item.status,
    };
}

function encodeGoalPlanOperation(
    operation: GoalPlanPatchOperation,
): GoalSnapshotGoalPlanPatchOperationV1 {
    switch (operation.type) {
        case "add":
            return {
                type: "add",
                content: operation.content,
                ...(operation.position === undefined ? {} : { position: operation.position }),
            };
        case "update":
            return {
                type: "update",
                id: operation.id,
                ...(operation.content === undefined ? {} : { content: operation.content }),
                ...(operation.status === undefined ? {} : { status: operation.status }),
                ...(operation.evidenceSequences === undefined
                    ? {}
                    : { evidenceSequences: [...operation.evidenceSequences] }),
            };
        case "reorder":
            return { type: "reorder", id: operation.id, position: operation.position };
        case "cancel":
            return { type: "cancel", id: operation.id };
    }
}

function encodeGoalPlan(plan: GoalPlan): GoalSnapshotGoalPlanV1 {
    return {
        revision: plan.revision,
        items: plan.items.map(encodeGoalPlanItem),
    };
}

function encodeCompletedRun(record: CompletedRunRecord): GoalSnapshotCompletedRunV1 {
    return {
        runId: record.runId,
        status: record.status,
        stepCount: record.stepCount,
        committedThroughSequence: record.committedThroughSequence,
        messageRange: { ...record.messageRange },
        ...(record.continuation === undefined ? {} : { continuation: { ...record.continuation } }),
    };
}

function encodeSessionInputRecord(record: SessionInputRecord): GoalSnapshotSessionInputV1 {
    return {
        inputId: record.inputId,
        kind: record.kind,
        digest: record.digest,
        sequence: record.sequence,
        status: record.status,
        admittedAtRevision: record.admittedAtRevision,
        ...(record.targetRunId === undefined ? {} : { targetRunId: record.targetRunId }),
        ...(record.appliedRunId === undefined ? {} : { appliedRunId: record.appliedRunId }),
        ...(record.messageIndex === undefined ? {} : { messageIndex: record.messageIndex }),
    };
}

function encodeMessageQueue(queue: SessionMessageQueue): GoalSnapshotMessageQueueV1 {
    return {
        revision: queue.revision,
        items: queue.items.map((item) => ({
            inputId: item.inputId,
            content: item.content,
            sequence: item.sequence,
        })),
        ...(queue.pause === undefined ? {} : { pause: { ...queue.pause } }),
    };
}

function encodeSnapshot(goal: Goal): GoalSnapshotV1 {
    if (
        goal.definition.promptBundleVersion !== 1
        || goal.definition.memoryProtocol.kind !== "structured"
        || goal.definition.memoryProtocol.version !== 1
        || goal.definition.modelContextProtocol.kind !== "trajectory-layered"
        || goal.definition.modelContextProtocol.version !== 1
        || goal.definition.contextRetrievalProtocol.kind !== "bm25-lite"
        || goal.definition.contextRetrievalProtocol.version !== 1
    ) {
        throw protocolError("Goal definition uses an unsupported current protocol combination");
    }

    const run = goal.state.run;
    if (run.committedThroughSequence === undefined || run.contextEpoch === undefined) {
        throw protocolError("Goal Run is missing current recovery state");
    }

    const candidate = {
        id: goal.id,
        metadata: { schemaVersion: 1 as const },
        definition: {
            ...(goal.definition.triggerContext === undefined ? {} : { triggerContext: structuredClone(goal.definition.triggerContext) }),
            intent: goal.definition.intent,
            promptBundleVersion: 1 as const,
            memoryProtocol: { kind: "structured" as const, version: 1 as const },
            modelContextProtocol: {
                kind: "trajectory-layered" as const,
                version: 1 as const,
            },
            contextRetrievalProtocol: {
                kind: "bm25-lite" as const,
                version: 1 as const,
            },
            profile: encodeProfile(goal.definition.profile),
            ...(goal.definition.supervisor === undefined ? {} : {
                supervisor: {
                    promotedAt: goal.definition.supervisor.promotedAt,
                    promotedBy: goal.definition.supervisor.promotedBy,
                    baseProfile: encodeProfile(goal.definition.supervisor.baseProfile),
                },
            }),
            executionPolicy: { maxSteps: goal.definition.executionPolicy.maxSteps },
        },
        state: {
            ...(goal.state.nextRunMode === undefined ? {} : { nextRunMode: goal.state.nextRunMode }),
            ...(goal.state.commitRevision === undefined ? {} : { commitRevision: goal.state.commitRevision }),
            ...(goal.state.inputLedger === undefined
                ? {}
                : { inputLedger: goal.state.inputLedger.map(encodeSessionInputRecord) }),
            ...(goal.state.messageQueue === undefined
                ? {}
                : { messageQueue: encodeMessageQueue(goal.state.messageQueue) }),
            workflow: encodeWorkflow(goal.state.workflow),
            messages: goal.state.messages.map(encodeMessage),
            run: {
                id: run.id,
                mode: run.mode,
                ...(run.approvedTask === undefined ? {} : { approvedTask: encodeTask(run.approvedTask) }),
                status: run.status,
                stepCount: run.stepCount,
                exposedToolIds: [...run.exposedToolIds],
                committedThroughSequence: run.committedThroughSequence,
                ...(run.memoryRevision === undefined
                    ? {}
                    : {
                        memoryRevision: {
                            eventId: run.memoryRevision.eventId,
                            sequence: run.memoryRevision.sequence,
                        },
                    }),
                ...(run.currentStage === undefined
                    ? {}
                    : {
                        currentStage: {
                            stageId: run.currentStage.stageId,
                            revision: run.currentStage.revision,
                            status: run.currentStage.status,
                            target: run.currentStage.target,
                            acceptanceCriteria: [...run.currentStage.acceptanceCriteria],
                            ...(run.currentStage.previousStageResultRef === undefined
                                ? {}
                                : {
                                    previousStageResultRef: {
                                        stageId: run.currentStage.previousStageResultRef.stageId,
                                        sequence: run.currentStage.previousStageResultRef.sequence,
                                    },
                                }),
                            ...(run.currentStage.latestReviewRejection === undefined
                                ? {}
                                : {
                                    latestReviewRejection: {
                                        feedback: run.currentStage.latestReviewRejection.feedback,
                                        ...(run.currentStage.latestReviewRejection.rejectedAtSequence === undefined
                                            ? {}
                                            : { rejectedAtSequence: run.currentStage.latestReviewRejection.rejectedAtSequence }),
                                    },
                                }),
                            ...(run.currentStage.acceptedSequence === undefined
                                ? {}
                                : { acceptedSequence: run.currentStage.acceptedSequence }),
                        },
                    }),
                ...(run.planRoute === undefined ? {} : { planRoute: encodePlanRoute(run.planRoute) }),
                ...(run.lastStep === undefined ? {} : { lastStep: encodeStep(run.lastStep) }),
                ...(run.pendingAction === undefined
                    ? {}
                    : {
                        pendingAction: {
                            action: encodeAction(run.pendingAction.action),
                            status: run.pendingAction.status,
                            ...(run.pendingAction.executionUnitId === undefined
                                ? {}
                                : { executionUnitId: run.pendingAction.executionUnitId }),
                            ...(run.pendingAction.attemptsStarted === undefined
                                ? {}
                                : { attemptsStarted: run.pendingAction.attemptsStarted }),
                            ...(run.pendingAction.approvalScope === undefined
                                ? {}
                                : { approvalScope: run.pendingAction.approvalScope }),
                            ...(run.pendingAction.grantId === undefined
                                ? {}
                                : { grantId: run.pendingAction.grantId }),
                            ...(run.pendingAction.approvalKind === undefined
                                ? {}
                                : { approvalKind: run.pendingAction.approvalKind }),
                            ...(run.pendingAction.effectiveSandboxScope === undefined
                                ? {}
                                : { effectiveSandboxScope: structuredClone(run.pendingAction.effectiveSandboxScope) }),
                            ...(run.pendingAction.approvalInputId === undefined
                                ? {}
                                : { approvalInputId: run.pendingAction.approvalInputId }),
                            ...(run.pendingAction.executionVersion === undefined
                                ? {}
                                : { executionVersion: encodeExecutionVersion(run.pendingAction.executionVersion) }),
                            ...(run.pendingAction.recoveryRef === undefined
                                ? {}
                                : { recoveryRef: run.pendingAction.recoveryRef }),
                        },
                    }),
                ...(run.pendingActionBatch === undefined
                    ? {}
                    : { pendingActionBatch: {
                        batchId: run.pendingActionBatch.batchId,
                        remaining: run.pendingActionBatch.remaining.map(action => encodeAction(action)),
                    } }),
                ...(run.pendingProgram === undefined
                    ? {}
                    : { pendingProgram: {
                        ...run.pendingProgram,
                        action: encodeAction(run.pendingProgram.action),
                    } }),
                ...(run.pendingInteraction === undefined
                    ? {}
                    : { pendingInteraction: encodePendingInteraction(run.pendingInteraction) }),
                ...(run.pendingThink === undefined
                    ? {}
                    : { pendingThink: encodePendingThink(run.pendingThink) }),
                ...(run.pendingModelRepair === undefined
                    ? {}
                    : { pendingModelRepair: encodePendingModelRepair(run.pendingModelRepair) }),
                ...(run.steerInputs === undefined
                    ? {}
                    : { steerInputs: structuredClone(run.steerInputs) }),
                ...(run.interruption === undefined ? {} : { interruption: structuredClone(run.interruption) }),
                ...(run.stopReason === undefined ? {} : { stopReason: structuredClone(run.stopReason) }),
                contextEpoch: structuredClone(run.contextEpoch),
            },
            modelSelection: encodeModelSelection(goal.state.modelSelection),
            ...(goal.state.goalPlan === undefined ? {} : { goalPlan: encodeGoalPlan(goal.state.goalPlan) }),
            completedRuns: (goal.state.completedRuns ?? []).map(encodeCompletedRun),
        },
    };

    const validation = goalSnapshotFileBinding.read(candidate, "reject");
    if (!validation.ok) {
        throw protocolError("Goal does not satisfy the current snapshot schema", validation.issues);
    }

    try {
        assertGoalSnapshotSemantics(validation.data);
    } catch (error) {
        throw protocolError("Goal does not satisfy the current snapshot schema", error);
    }
    return validation.data;
}

function decodeProfile(profile: GoalSnapshotProfileV1): AgentProfile {
    return {
        id: profile.id,
        ...(profile.name === undefined ? {} : { name: profile.name }),
        ...(profile.description === undefined ? {} : { description: profile.description }),
        systemPrompt: profile.systemPrompt,
        instructions: [...profile.instructions],
        toolIds: [...profile.toolIds],
    };
}

function decodeAcceptance(
    acceptance: GoalSnapshotCompletionAcceptanceV1,
): CompletionAcceptance {
    return {
        expectToolId: acceptance.expectToolId,
        expectOutcome: acceptance.expectOutcome,
    };
}

function decodeCriterion(
    criterion: GoalSnapshotCompletionCriterionV1,
): CompletionCriterion {
    return {
        text: criterion.text,
        ...(criterion.acceptance === undefined
            ? {}
            : { acceptance: decodeAcceptance(criterion.acceptance) }),
    };
}

function decodeTask(task: GoalSnapshotTaskV1): GoalTask {
    return {
        objective: task.objective,
        completionCriteria: task.completionCriteria.map(decodeCriterion),
    };
}

function decodePlanRoute(route: GoalSnapshotPlanRouteV1): RunPlanRouteState {
    return {
        revision: route.revision,
        ...(route.revisionReason === undefined ? {} : { revisionReason: route.revisionReason }),
        nextStageIndex: route.nextStageIndex,
        nextStageOrdinal: route.nextStageOrdinal,
        stages: route.stages.map((stage) => ({
            stageId: stage.stageId,
            revision: stage.revision,
            status: stage.status,
            target: stage.target,
            acceptanceCriteria: [...stage.acceptanceCriteria],
            ...(stage.acceptedSequence === undefined ? {} : { acceptedSequence: stage.acceptedSequence }),
        })),
    };
}

function decodeWorkflow(workflow: GoalSnapshotWorkflowV1): GoalWorkflowState {
    return { phase: workflow.phase };
}

function decodePendingInteraction(
    interaction: GoalSnapshotPendingInteractionV1,
): PendingInteraction {
    switch (interaction.kind) {
        case "ask_user":
            return {
                kind: "ask_user",
                requestId: interaction.requestId,
                mode: interaction.mode,
                questions: interaction.questions.map((q) => ({
                    id: q.id,
                    header: q.header,
                    question: q.question,
                    options: q.options.map((opt) => ({
                        id: opt.id,
                        label: opt.label,
                        ...(opt.description === undefined ? {} : { description: opt.description }),
                    })),
                    multiSelect: q.multiSelect,
                })),
                ...(interaction.routeRevision === undefined ? {} : {
                    routeRevision: {
                        baseRevision: interaction.routeRevision.baseRevision,
                        candidate: {
                            stages: interaction.routeRevision.candidate.stages.map((stage) => ({
                                target: stage.target,
                                acceptanceCriteria: [...stage.acceptanceCriteria],
                            })),
                        },
                        reason: interaction.routeRevision.reason,
                        approvalRequest: interaction.routeRevision.approvalRequest,
                        approvalOptionId: interaction.routeRevision.approvalOptionId,
                    },
                }),
            };
        case "task_approval":
            return {
                kind: "task_approval",
                requestId: interaction.requestId,
                proposal: decodeTask(interaction.proposal),
                planRouteCandidate: {
                    stages: interaction.planRouteCandidate.stages.map((stage) => ({
                        target: stage.target,
                        acceptanceCriteria: [...stage.acceptanceCriteria],
                    })),
                },
                approvalRequest: interaction.approvalRequest,
            };
    }
}

function decodeAction(action: GoalSnapshotToolCallActionV1): ToolCallAction {
    return {
        actionId: action.actionId,
        toolId: action.toolId,
        input: structuredClone(action.input),
    };
}

function decodeObservation(observation: GoalSnapshotObservationV1): Observation {
    switch (observation.kind) {
        case "success":
            return {
                kind: "success",
                output: structuredClone(observation.output),
                summary: observation.summary,
            };
        case "failure":
            return {
                kind: "failure",
                code: observation.code,
                message: observation.message,
                retryable: observation.retryable,
                ...(observation.details !== undefined
                    ? { details: structuredClone(observation.details) }
                    : {}),
            };
        case "rejected":
            return { kind: "rejected", reason: observation.reason };
    }
}

function decodeDecision(result: GoalSnapshotDecisionResultV1): Exclude<StepRecord, { readonly kind: "action" }> ["result"] {
    switch (result.kind) {
        case "complete":
            return {
                kind: "complete",
                summary: result.summary,
                ...( "completionEvidence" in result
                    ? {
                        completionEvidence: result.completionEvidence.map((evidence) => ({
                            criterionIndex: evidence.criterionIndex,
                            evidenceSequences: [...evidence.evidenceSequences],
                        })),
                    }
                    : { evidenceSequences: [...result.evidenceSequences] }),
                ...(result.memoryPatch === undefined
                    ? {}
                    : { memoryPatch: structuredClone(result.memoryPatch) as ExecutingWorkingMemoryPatch }),
            };
        case "wait":
            return {
                kind: "wait",
                reason: result.reason,
                ...(result.memoryPatch === undefined
                    ? {}
                    : { memoryPatch: structuredClone(result.memoryPatch) as ExecutingWorkingMemoryPatch }),
            };
        case "fail":
            return {
                kind: "fail",
                error: result.error,
                ...(result.memoryPatch === undefined
                    ? {}
                    : { memoryPatch: structuredClone(result.memoryPatch) as ExecutingWorkingMemoryPatch }),
            };
        case "context_lookup":
            return {
                kind: "context_lookup",
                ...(result.operation !== undefined ? { operation: result.operation } : {}),
                ...(result.need !== undefined ? { need: result.need } : {}),
                ...(result.question !== undefined ? { question: result.question } : {}),
                ...(result.filters === undefined
                    ? {}
                    : { filters: structuredClone(result.filters) }),
                ...(result.query !== undefined ? { query: result.query } : {}),
                ...(result.cursor !== undefined ? { cursor: result.cursor } : {}),
                ...(result.limit !== undefined ? { limit: result.limit } : {}),
                ...(result.category !== undefined ? { category: result.category } : {}),
                ...(result.sourceRef !== undefined ? { sourceRef: result.sourceRef } : {}),
                ...(result.offset !== undefined ? { offset: result.offset } : {}),
            };
        case "tool_discovery":
            return { kind: "tool_discovery", query: result.query };
        case "goal_plan_update":
            return {
                kind: "goal_plan_update",
                baseRevision: result.baseRevision,
                operations: result.operations.map((operation) => ({
                    ...operation,
                })) as GoalPlanPatchOperation[],
                ...(result.memoryPatch === undefined
                    ? {}
                    : { memoryPatch: structuredClone(result.memoryPatch) as ExecutingWorkingMemoryPatch }),
            };
        case "run_stage_update":
            return {
                kind: "run_stage_update",
                ...(result.stageId !== undefined ? { stageId: result.stageId } : {}),
                ...(result.baseRevision !== undefined ? { baseRevision: result.baseRevision } : {}),
                ...(result.reason !== undefined ? { reason: result.reason } : {}),
                target: result.target,
                acceptanceCriteria: [...result.acceptanceCriteria],
                ...(result.memoryPatch === undefined
                    ? {}
                    : { memoryPatch: structuredClone(result.memoryPatch) as ExecutingWorkingMemoryPatch }),
            };
        case "run_stage_complete":
            return {
                kind: "run_stage_complete",
                stageId: result.stageId,
                summary: result.summary,
                ...(result.evidenceSequences !== undefined
                    ? { evidenceSequences: [...result.evidenceSequences] }
                    : {}),
                ...(result.memoryPatch === undefined
                    ? {}
                    : { memoryPatch: structuredClone(result.memoryPatch) as ExecutingWorkingMemoryPatch }),
            };
        case "run_plan_route_update":
            return {
                kind: "run_plan_route_update",
                baseRevision: result.baseRevision,
                reason: result.reason,
                route: {
                    stages: result.route.stages.map((stage) => ({
                        target: stage.target,
                        acceptanceCriteria: [...stage.acceptanceCriteria],
                    })),
                },
                ...(result.approvalRequest === undefined ? {} : { approvalRequest: result.approvalRequest }),
                ...(result.memoryPatch === undefined
                    ? {}
                    : { memoryPatch: structuredClone(result.memoryPatch) as ExecutingWorkingMemoryPatch }),
            };
    }
}

function decodeStep(step: GoalSnapshotStepRecordV1): StepRecord {
    return step.kind === "action"
        ? {
            kind: "action",
            action: decodeAction(step.action),
            observation: decodeObservation(step.observation),
        }
        : { kind: "decision", result: decodeDecision(step.result) };
}

/** 编码已获批 Action 的最终执行版本；原请求引用与最终参数同时保留。 */
function encodeExecutionVersion(
    version: NonNullable<PendingAction["executionVersion"]>,
): GoalSnapshotExecutionVersionV1 {
    return {
        original: {
            actionId: version.original.actionId,
            toolId: version.original.toolId,
            input: structuredClone(version.original.input),
        },
        input: structuredClone(version.input),
        reviewRef: version.reviewRef,
        scope: version.scope,
        ...(version.revision === undefined ? {} : { revision: { source: version.revision.source } }),
    };
}

/** 解码已获批 Action 的最终执行版本。 */
function decodeExecutionVersion(
    version: GoalSnapshotExecutionVersionV1,
): NonNullable<PendingAction["executionVersion"]> {
    return {
        original: {
            actionId: version.original.actionId,
            toolId: version.original.toolId,
            input: structuredClone(version.original.input),
        },
        input: structuredClone(version.input),
        reviewRef: version.reviewRef,
        scope: version.scope,
        ...(version.revision === undefined ? {} : { revision: { source: version.revision.source } }),
    };
}

function decodePendingAction(pendingAction: GoalSnapshotPendingActionV1): PendingAction {
    return {
        action: decodeAction(pendingAction.action),
        status: pendingAction.status,
        ...(pendingAction.executionUnitId === undefined ? {} : { executionUnitId: pendingAction.executionUnitId }),
        ...(pendingAction.attemptsStarted === undefined ? {} : { attemptsStarted: pendingAction.attemptsStarted }),
        ...(pendingAction.approvalScope === undefined ? {} : { approvalScope: pendingAction.approvalScope }),
        ...(pendingAction.grantId === undefined ? {} : { grantId: pendingAction.grantId }),
        ...(pendingAction.approvalKind === undefined ? {} : { approvalKind: pendingAction.approvalKind }),
        ...(pendingAction.effectiveSandboxScope === undefined ? {} : { effectiveSandboxScope: structuredClone(pendingAction.effectiveSandboxScope) }),
        ...(pendingAction.approvalInputId === undefined ? {} : { approvalInputId: pendingAction.approvalInputId }),
        ...(pendingAction.executionVersion === undefined ? {} : { executionVersion: decodeExecutionVersion(pendingAction.executionVersion) }),
        ...(pendingAction.recoveryRef === undefined ? {} : { recoveryRef: pendingAction.recoveryRef }),
    };
}

function decodePendingProgram(program: GoalSnapshotPendingProgramV1): PendingProgram {
    return { ...program, action: decodeAction(program.action) };
}

function decodePendingThink(pendingThink: GoalSnapshotPendingThinkV1): PendingThink {
    return {
        goalId: pendingThink.goalId,
        runId: pendingThink.runId,
        stepOrdinal: pendingThink.stepOrdinal,
        executionUnitId: pendingThink.executionUnitId,
        inputBoundary: pendingThink.inputBoundary as `sha256:${string}`,
        latestThinkEventId: pendingThink.latestThinkEventId,
    };
}

function decodePendingModelRepair(pending: GoalSnapshotPendingModelRepairV1): PendingModelRepair {
    return {
        goalId: pending.goalId,
        runId: pending.runId,
        stepOrdinal: pending.stepOrdinal,
        executionUnitId: pending.executionUnitId,
        stage: pending.stage,
        inputBoundary: pending.inputBoundary as `sha256:${string}`,
        attemptsStarted: pending.attemptsStarted,
        ...(pending.continuationsStarted === undefined ? {} : { continuationsStarted: pending.continuationsStarted }),
        ...(pending.latestFailureClass === undefined ? {} : { latestFailureClass: pending.latestFailureClass }),
        latestAttemptEventId: pending.latestAttemptEventId,
        ...(pending.latestFeedbackEventId === undefined ? {} : { latestFeedbackEventId: pending.latestFeedbackEventId }),
        ...(pending.thinkRequestId === undefined ? {} : { thinkRequestId: pending.thinkRequestId }),
    };
}

function decodeModelSelection(selection: GoalSnapshotModelSelectionV1): GoalModelSelection {
    return {
        provider: selection.provider,
        ...(selection.name === undefined ? {} : { name: selection.name }),
        modelId: selection.modelId,
        ...(selection.protocol === undefined ? {} : { protocol: selection.protocol }),
        ...(selection.contextWindowTokens !== undefined ? { contextWindowTokens: selection.contextWindowTokens } : {}),
        ...(selection.maxOutputTokens !== undefined ? { maxOutputTokens: selection.maxOutputTokens } : {}),
        ...(selection.reasoning !== undefined ? { reasoning: selection.reasoning } : {}),
        ...(selection.reasoningEffort !== undefined ? { reasoningEffort: selection.reasoningEffort } : {}),
        ...(selection.vision !== undefined ? { vision: selection.vision } : {}),
        ...(selection.supportsRequiredToolChoice !== undefined
            ? { supportsRequiredToolChoice: selection.supportsRequiredToolChoice }
            : {}),
        inputEstimator: selection.inputEstimator.kind === "character-v1"
            ? { kind: "character-v1" }
            : { kind: "token-encoding", encoding: selection.inputEstimator.encoding },
    };
}

function decodeGoalPlanItem(item: GoalSnapshotGoalPlanItemV1): GoalPlanItem {
    return {
        id: item.id,
        content: item.content,
        position: item.position,
        status: item.status,
    };
}

function decodeGoalPlan(plan: GoalSnapshotGoalPlanV1): GoalPlan {
    return {
        revision: plan.revision,
        items: plan.items.map(decodeGoalPlanItem),
    };
}

function decodeCompletedRun(record: GoalSnapshotCompletedRunV1): CompletedRunRecord {
    return {
        runId: record.runId,
        status: record.status,
        stepCount: record.stepCount,
        committedThroughSequence: record.committedThroughSequence,
        messageRange: { ...record.messageRange },
        ...(record.continuation === undefined ? {} : { continuation: { ...record.continuation } }),
    };
}

function decodeSessionInputDigest(value: string): SessionInputDigest {
    if (!/^sha256:[0-9a-f]{64}$/.test(value)) {
        throw protocolError("Session input digest must be a sha256 digest");
    }
    return value as SessionInputDigest;
}

function decodeSessionInputRecord(record: GoalSnapshotSessionInputV1): SessionInputRecord {
    return {
        inputId: record.inputId,
        kind: record.kind,
        digest: decodeSessionInputDigest(record.digest),
        sequence: record.sequence,
        status: record.status,
        admittedAtRevision: record.admittedAtRevision,
        ...(record.targetRunId === undefined ? {} : { targetRunId: record.targetRunId }),
        ...(record.appliedRunId === undefined ? {} : { appliedRunId: record.appliedRunId }),
        ...(record.messageIndex === undefined ? {} : { messageIndex: record.messageIndex }),
    };
}

function decodeMessageQueue(queue: GoalSnapshotMessageQueueV1): SessionMessageQueue {
    return {
        revision: queue.revision,
        items: queue.items.map((item) => ({
            inputId: item.inputId,
            content: item.content,
            sequence: item.sequence,
        })),
        ...(queue.pause === undefined ? {} : { pause: { ...queue.pause } }),
    };
}

function decodeSnapshot(snapshot: GoalSnapshotV1): Goal {
    const run = snapshot.state.run;
    return {
        id: snapshot.id,
        definition: {
            ...(snapshot.definition.triggerContext === undefined ? {} : { triggerContext: structuredClone(snapshot.definition.triggerContext) }),
            intent: snapshot.definition.intent,
            promptBundleVersion: 1,
            memoryProtocol: { kind: "structured", version: 1 },
            modelContextProtocol: { kind: "trajectory-layered", version: 1 },
            contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
            profile: decodeProfile(snapshot.definition.profile),
            ...(snapshot.definition.supervisor === undefined ? {} : {
                supervisor: {
                    promotedAt: snapshot.definition.supervisor.promotedAt,
                    promotedBy: snapshot.definition.supervisor.promotedBy,
                    baseProfile: decodeProfile(snapshot.definition.supervisor.baseProfile),
                },
            }),
            executionPolicy: { maxSteps: snapshot.definition.executionPolicy.maxSteps },
        },
        state: {
            ...(snapshot.state.nextRunMode === undefined ? {} : { nextRunMode: snapshot.state.nextRunMode }),
            ...(snapshot.state.commitRevision === undefined ? {} : { commitRevision: snapshot.state.commitRevision }),
            ...(snapshot.state.inputLedger === undefined
                ? {}
                : { inputLedger: snapshot.state.inputLedger.map(decodeSessionInputRecord) }),
            ...(snapshot.state.messageQueue === undefined
                ? {}
                : { messageQueue: decodeMessageQueue(snapshot.state.messageQueue) }),
            workflow: decodeWorkflow(snapshot.state.workflow),
            messages: snapshot.state.messages.map((message): GoalMessage =>
                message.role === "user"
                    ? {
                        role: "user",
                        content: message.content,
                        messageId: message.messageId,
                        runId: message.runId,
                        position: { ...message.position },
                        source: { ...message.source },
                    }
                    : {
                        role: "assistant",
                        assistant: { profileId: message.assistant.profileId },
                        content: message.content,
                        messageId: message.messageId,
                        runId: message.runId,
                        position: { ...message.position },
                        purpose: message.purpose,
                        source: { ...message.source },
                    }
            ),
            run: {
                id: run.id,
                mode: run.mode,
                ...(run.approvedTask === undefined ? {} : { approvedTask: decodeTask(run.approvedTask) }),
                status: run.status,
                stepCount: run.stepCount,
                exposedToolIds: [...run.exposedToolIds],
                committedThroughSequence: run.committedThroughSequence,
                ...(run.memoryRevision === undefined
                    ? {}
                    : {
                        memoryRevision: {
                            eventId: run.memoryRevision.eventId,
                            sequence: run.memoryRevision.sequence,
                        },
                    }),
                ...(run.currentStage === undefined
                    ? {}
                    : {
                        currentStage: {
                            stageId: run.currentStage.stageId,
                            revision: run.currentStage.revision,
                            status: run.currentStage.status,
                            target: run.currentStage.target,
                            acceptanceCriteria: [...run.currentStage.acceptanceCriteria],
                            ...(run.currentStage.previousStageResultRef === undefined
                                ? {}
                                : {
                                    previousStageResultRef: {
                                        stageId: run.currentStage.previousStageResultRef.stageId,
                                        sequence: run.currentStage.previousStageResultRef.sequence,
                                    },
                                }),
                            ...(run.currentStage.latestReviewRejection === undefined
                                ? {}
                                : {
                                    latestReviewRejection: {
                                        feedback: run.currentStage.latestReviewRejection.feedback,
                                        ...(run.currentStage.latestReviewRejection.rejectedAtSequence === undefined
                                            ? {}
                                            : { rejectedAtSequence: run.currentStage.latestReviewRejection.rejectedAtSequence }),
                                    },
                                }),
                            ...(run.currentStage.acceptedSequence === undefined
                                ? {}
                                : { acceptedSequence: run.currentStage.acceptedSequence }),
                        },
                    }),
                ...(run.planRoute === undefined ? {} : { planRoute: decodePlanRoute(run.planRoute) }),
                ...(run.lastStep === undefined ? {} : { lastStep: decodeStep(run.lastStep) }),
                ...(run.pendingAction === undefined
                    ? {}
                    : { pendingAction: decodePendingAction(run.pendingAction) }),
                ...(run.pendingActionBatch === undefined
                    ? {}
                    : { pendingActionBatch: {
                        batchId: run.pendingActionBatch.batchId,
                        remaining: run.pendingActionBatch.remaining.map(action => decodeAction(action)),
                    } }),
                ...(run.pendingProgram === undefined
                    ? {}
                    : { pendingProgram: decodePendingProgram(run.pendingProgram) }),
                ...(run.pendingInteraction === undefined
                    ? {}
                    : { pendingInteraction: decodePendingInteraction(run.pendingInteraction) }),
                ...(run.pendingThink === undefined
                    ? {}
                    : { pendingThink: decodePendingThink(run.pendingThink) }),
                ...(run.pendingModelRepair === undefined
                    ? {}
                    : { pendingModelRepair: decodePendingModelRepair(run.pendingModelRepair) }),
                ...(run.steerInputs === undefined
                    ? {}
                    : { steerInputs: structuredClone(run.steerInputs) }),
                ...(run.interruption === undefined ? {} : { interruption: structuredClone(run.interruption) }),
                ...(run.stopReason === undefined ? {} : { stopReason: structuredClone(run.stopReason) }),
                contextEpoch: structuredClone(run.contextEpoch),
            },
            modelSelection: decodeModelSelection(snapshot.state.modelSelection),
            ...(snapshot.state.goalPlan === undefined ? {} : { goalPlan: decodeGoalPlan(snapshot.state.goalPlan) }),
            completedRuns: snapshot.state.completedRuns.map(decodeCompletedRun),
        },
    };
}

/**
 * 检查快照中是否残留旧版 Preparation 工作流并给出明确错误。
 *
 * @remarks
 * 移除独立 preparation phase 后，旧的 `gathering_context`、`planning` 阶段
 * 以及旧的 `preparation` 对象均不再支持，fail-closed 拒绝并指引重建。
 */
function assertNoLegacyPreparationWorkflow(input: unknown): void {
    if (!isRecord(input) || !isRecord(input.state) || !isRecord(input.state.workflow)) {
        return;
    }

    const workflow = input.state.workflow;
    if (
        workflow.phase === "gathering_context"
        || workflow.phase === "planning"
        || "preparation" in workflow
    ) {
        throw protocolError(
            "Invalid Goal snapshot: legacy preparation workflows are no longer supported; delete and recreate the Goal",
        );
    }
}

/**
 * 检查快照中是否残留旧版 `string[]` 完成条件并给出明确错误。
 *
 * @remarks
 * 开发期不保证旧快照兼容；旧形态 criteria 无法安全读取时必须 fail fast，
 * 指引用户删除或重建 Goal 而不是猜测迁移。
 */
function assertNoLegacyStringCriteria(input: unknown): void {
    if (!isRecord(input) || !isRecord(input.state)) {
        return;
    }

    const workflowTask = isRecord(input.state.workflow) ? input.state.workflow.task : undefined;
    const runTask = isRecord(input.state.run) ? input.state.run.approvedTask : undefined;
    const pending = isRecord(input.state.run) && isRecord(input.state.run.pendingInteraction)
        ? input.state.run.pendingInteraction
        : undefined;
    const pendingTask = pending?.kind === "task_approval" && isRecord(pending.proposal)
        ? pending.proposal
        : undefined;
    for (const task of [workflowTask, runTask, pendingTask]) {
        if (isRecord(task) && Array.isArray(task.completionCriteria)
            && task.completionCriteria.some((criterion) => typeof criterion === "string")) {
            throw protocolError(
                "Invalid Goal snapshot: legacy string completionCriteria are no longer supported; delete and recreate the Goal",
            );
        }
    }
}

/**
 * 拒绝携带旧具名选择层标识的模型选择并给出重新选择指引。
 *
 * @remarks
 * 模型选择的来源已从受管档案标识改为 `(家族, 连接名, 模型)`；旧快照即使其余字段可读，
 * 也无法确定选择指向哪个连接，因此不迁移、不猜测，直接要求用户重新选择。
 */
function assertNoLegacyModelSelectionProfile(input: unknown): void {
    if (!isRecord(input) || !isRecord(input.state) || !isRecord(input.state.modelSelection)) return;
    if ("profileId" in input.state.modelSelection) {
        throw protocolError(
            "Invalid Goal snapshot: model selections no longer carry a provider profile identifier; "
            + "reload the Goal and choose its model again",
        );
    }
}

/** 拒绝已迁移出当前 Snapshot 契约的 Goal 级模式与 Todo/Run 绑定字段。 */
function assertNoLegacyRunAndTodoBindings(input: unknown): void {
    if (!isRecord(input) || !isRecord(input.state)) return;
    const state = input.state;
    if ("mode" in state) {
        throw protocolError(
            "Invalid Goal snapshot: Goal-level mode is no longer supported; store mode on state.run",
        );
    }
    if (isRecord(state.workflow) && "task" in state.workflow) {
        throw protocolError(
            "Invalid Goal snapshot: workflow.task is no longer supported; store an approved task on state.run",
        );
    }
    if (isRecord(state.run) && "todoId" in state.run) {
        throw protocolError(
            "Invalid Goal snapshot: Run-to-Todo binding is no longer supported",
        );
    }
    if (isRecord(state.goalPlan) && Array.isArray(state.goalPlan.items)) {
        if (state.goalPlan.items.some((item) => isRecord(item) && "activeRunId" in item)) {
            throw protocolError(
                "Invalid Goal snapshot: GoalPlan items cannot persist activeRunId",
            );
        }
    }
    if (Array.isArray(state.completedRuns)) {
        if (state.completedRuns.some((run) => isRecord(run) && "todoId" in run)) {
            throw protocolError(
                "Invalid Goal snapshot: completed Runs cannot persist Todo bindings",
            );
        }
    }
}

/** 共享的无状态 Codec 实例。 */
export const goalSnapshotCodec: GoalSnapshotCodec = new (class implements GoalSnapshotCodec {
    encode(goal: Goal): GoalSnapshotV1 {
        return encodeSnapshot(goal);
    }

    decode(input: unknown): Goal {
        const schemaVersion = readSchemaVersion(input);
        if (schemaVersion !== 1) {
            throw protocolError(
                `Invalid Goal snapshot: unsupported schemaVersion ${String(schemaVersion)}`,
            );
        }

        assertNoLegacyPreparationWorkflow(input);
        assertNoLegacyStringCriteria(input);
        assertNoLegacyRunAndTodoBindings(input);
        assertNoLegacyModelSelectionProfile(input);

        const validation = goalSnapshotFileBinding.read(input, "reject");
        if (!validation.ok) {
            throw protocolError("Invalid Goal snapshot", validation.issues);
        }

        assertGoalSnapshotSemantics(validation.data);
        return decodeSnapshot(validation.data);
    }
});

/** 便于需要显式类实例的调用方使用的 Codec 实现。 */
export class DefaultGoalSnapshotCodec implements GoalSnapshotCodec {
    encode(goal: Goal): GoalSnapshotV1 {
        return encodeSnapshot(goal);
    }

    decode(input: unknown): Goal {
        return goalSnapshotCodec.decode(input);
    }
}

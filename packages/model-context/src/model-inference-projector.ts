import { deepFreeze } from "../../contracts/src/index";
import {
    type Goal,
    type GoalMessageSource,
    type ModelContextEpochState,
    type StepRecord,
} from "../../runtime/src/domain";
import type { AnyBoundToolDefinition } from "../../tool-core/src/index";
import type { WorkingMemory } from "../../working-memory/src/index";
import type { ContextLookupResult } from "../../runtime/src/context-retrieval";
import type {
    ModelConversationMessage,
    ModelInferenceView,
    ModelMessageSource,
    ModelWorkingMemory,
    ModelPendingAction,
    ModelProfileView,
    ModelSpecWritingSection,
    ModelStepRecord,
    ModelToolDefinition,
    ModelWorkingContext,
    ModelMemoryProtocol,
    ModelContextProtocol,
    ModelContextRetrievalProtocol,
    ModelTrajectoryContext,
    ModelContextLookupResult,
    ModelGoalPlan,
    ModelDynamicContext,
    PromptContext,
    PromptStage,
} from "../../model-view/src/index";
import { projectContextLookupResult } from "./context-lookup-projection";
import { compareCodeUnits } from "../../context-budget/src/index";
import { buildGoalContextNavigation } from "./goal-context-navigation";

/**
 * 从 Runtime State 派生 LLM Input View 的单向投影边界。
 *
 * @remarks
 * 只有本模块同时感知 Runtime 领域类型与 View DTO，并负责逐字段复制，保证
 * 两个 View 之间不共享可变对象。它不修改 Goal、不写入消息历史，也不序列化
 * Snapshot；固定 PromptContext 与动态运行状态分开投影，Storage schemaVersion
 * 与瞬时执行资源不会进入模型 View。业务工具列表按调用方传入的当前可用工具逐项投影；
 * 工具授权、模式过滤和 `isReadOnly` 门控由 Runtime 负责。
 *
 * @example
 * ```ts
 * const view = new ModelInferenceProjector().project(goal, tools, workingMemory);
 * ```
 */
export class ModelInferenceProjector {
    /**
     * 将 Goal 完整投影为单轮推理所需的不可变输入视图。
     *
     * @param goal - 当前处于 running executing 的完整 Goal。
     * @param tools - 本次请求已暴露的授权 Tool 描述列表。
     * @param workingMemory - 当前 Goal 的即时 Working Memory。
     * @param trajectoryContext - 可选的分层历史轨迹上下文。
     * @param contextLookupResult - 上一轮已提交的历史 Lookup 结果。
     * @param stage - 当前推理职责；省略时投影 Decide 阶段。
     * @param omitToolInputSchema - 原生路径下是否省略授权 Section 中的 Tool inputSchema 以消除重复 Schema。
     * @param specWritingSection - 仅 Spec Run 提供的固定上游写作片段；普通 Run 省略。
     * @param unexposedToolCount - 当前有效授权目录中未暴露的工具数；不从 Profile 或历史 Run 推断。
     * @returns 与当前状态对应的全新 ModelInferenceView。
     * @throws Goal 当前状态不允许调用模型时抛出 Error。
     */
    project(
        goal: Goal,
        tools: readonly AnyBoundToolDefinition[] = [],
        workingMemory?: WorkingMemory,
        trajectoryContext?: ModelTrajectoryContext,
        contextLookupResult?: ContextLookupResult,
        stage: PromptStage = "decide",
        omitToolInputSchema = false,
        specWritingSection?: ModelSpecWritingSection,
        unexposedToolCount = 0,
    ): ModelInferenceView {
        const memoryProtocol = goal.definition.memoryProtocol;
        const modelContextProtocol = goal.definition.modelContextProtocol;
        const contextRetrievalProtocol = goal.definition.contextRetrievalProtocol;

        if (workingMemory === undefined) {
            throw new Error(
                "Structured Memory protocol requires a WorkingMemory projection",
            );
        }
        const projectedWorkingMemory = deepFreeze(projectWorkingMemory(workingMemory));

        if (
            trajectoryContext !== undefined
            && trajectoryContext.measuredAs !== "token"
            && trajectoryContext.measuredAs !== "character"
        ) {
            throw new Error("Trajectory Context measurement unit is invalid");
        }

        const projectedContextLookupResult = contextLookupResult === undefined
            ? undefined
            : projectContextLookupResult(contextLookupResult);

        const workingContext = this.projectWorkingContext(goal);

        const projectedGoalPlan = goal.state.goalPlan !== undefined
            ? projectGoalPlan(goal.state.goalPlan)
            : undefined;

        const prompt: PromptContext = deepFreeze({
            promptBundleVersion: goal.definition.promptBundleVersion,
            phase: "executing",
            stage,
            profile: projectProfile(goal),
            memoryProtocol: projectMemoryProtocol(memoryProtocol),
            modelContextProtocol: projectModelContextProtocol(modelContextProtocol),
            contextRetrievalProtocol: projectContextRetrievalProtocol(contextRetrievalProtocol),
            ...(specWritingSection === undefined || goal.state.run.purpose !== "spec"
                ? {}
                : { specWriting: specWritingSection }),
        });
        const conversationMessages = projectConversation(goal);
        const historicalStages = goal.state.historicalStages;
        const notes = goal.state.notes;
        const projectedNavigation = buildGoalContextNavigation({
            currentStage: goal.state.run.currentStage,
            currentRunId: goal.state.run.id,
            historicalStages,
            notes,
            currentMessages: conversationMessages,
            currentRequestText: goal.state.messages?.at(-1)?.content,
        });

        const dynamicContext: ModelDynamicContext = deepFreeze({
            authorizedTools: projectTools(tools, omitToolInputSchema),
            ...(unexposedToolCount > 0 ? { unexposedToolCount } : {}),
            ...(projectedGoalPlan === undefined ? {} : { goalPlan: projectedGoalPlan }),
            ...(projectedNavigation !== undefined ? { goalContextNavigation: projectedNavigation } : {}),
        });

        return {
            prompt,
            dynamicContext,
            conversation: projectConversation(goal),
            workingContext,
            workingMemory: projectedWorkingMemory,
            ...(trajectoryContext === undefined
                ? {}
                : { trajectoryContext: deepFreeze(structuredClone(trajectoryContext)) }),
            ...(projectedContextLookupResult === undefined
                ? {}
                : { contextLookupResult: projectedContextLookupResult }),
            contextEpoch: projectContextEpoch(goal.state.run.contextEpoch),
        };
    }

    /**
     * 将已经完成 Conversation 裁剪的基础 View 与本轮分层上下文合并。
     *
     * @remarks
     * 该方法供 Context Assembler 在异步读取 Trajectory 后调用，避免在读取完成前
     * 伪造一个不完整的 `trajectory-layered@1` View。输入 View 和上下文都会被复制
     * 并深冻结，原始 Goal、Working Memory 与 Trajectory 不会被修改。
     *
     * @param view - 已由 {@link project} 产生且完成 Conversation 裁剪的基础 View。
     * @param trajectoryContext - 当前调用选择出的 Hot/Warm 与预算报告。
     * @returns 带分层上下文的新 View。
     * @throws 当 View 不是 `trajectory-layered@1` 时抛出 Error。
     * @example
     * ```ts
     * const assembled = projector.withTrajectoryContext(baseView, context);
     * ```
     */
    withTrajectoryContext(
        view: ModelInferenceView,
        trajectoryContext: ModelTrajectoryContext,
    ): ModelInferenceView {
        if (view.prompt.modelContextProtocol.kind !== "trajectory-layered") {
            throw new Error(
                "Trajectory Context projection requires trajectory-layered model context",
            );
        }

        const pressureReached = trajectoryContext.budget.fixedInput.count
            >= Math.floor((trajectoryContext.budget.modelInputBudget - trajectoryContext.budget.responseReserve) * 0.85);
        const suppressPressure = view.contextEpoch.epochNumber > 0
            && view.contextEpoch.conversationStartIndex
                >= Math.max(0, view.conversation.length - 2);
        const contextEpochStatus = suppressPressure
            ? "active" as const
            : pressureReached
                ? "checkpoint_required" as const
                : "active" as const;

        return deepFreeze({
            ...structuredClone(view),
            trajectoryContext: structuredClone(trajectoryContext),
            contextEpoch: {
                ...structuredClone(view.contextEpoch),
                control: {
                    status: contextEpochStatus,
                    ...(contextEpochStatus === "checkpoint_required"
                        ? { reason: "input_threshold" as const }
                        : {}),
                },
            },
        });
    }

    /**
     * 将 Runtime Lookup Result 投影为带历史时效边界的模型 DTO。
     *
     * @param result - 当前调用级的 Context Lookup Result。
     * @returns 不共享输入、可安全交给模型渲染的结果投影。
     * @throws ContextLookupProtocolError 当 Result 不符合有界协议时。
     * @example
     * ```ts
     * const modelResult = projector.projectContextLookupResult(result);
     * ```
     */
    projectContextLookupResult(
        result: ContextLookupResult,
    ): ModelContextLookupResult {
        return projectContextLookupResult(result);
    }

    /** @param goal - 见 {@link project}。 */
    projectWorkingContext(goal: Goal): ModelWorkingContext {
        const workflow = goal.state.workflow;

        if (workflow.phase !== "executing") {
            throw new Error("Goal must be in executing phase");
        }

        if (goal.state.run.status !== "running") {
            throw new Error("Step request requires a running executing Goal");
        }

        const maxSteps = goal.definition.executionPolicy.maxSteps;

        return {
            phase: "executing",
            intent: goal.definition.intent,
            ...(goal.state.run.supergoalResult === undefined ? {} : { supergoalResult: { ...goal.state.run.supergoalResult } }),
            execution: {
                stepCount: goal.state.run.stepCount,
                ...(maxSteps > 0 ? { maxSteps } : {}),
                ...(goal.state.run.purpose === "spec" ? { runPurpose: "spec" as const } : {}),
                ...(goal.state.run.lastStep === undefined
                    ? {}
                    : { previousStep: projectStepRecord(goal.state.run.lastStep) }),
                ...(goal.state.run.pendingAction === undefined
                    ? {}
                    : {
                        pendingAction: projectPendingAction(
                            goal.state.run.pendingAction,
                        ),
                    }),
                ...(goal.state.run.currentStage === undefined
                    ? {}
                    : {
                        currentStage: {
                            stageId: goal.state.run.currentStage.stageId,
                            revision: goal.state.run.currentStage.revision,
                            status: goal.state.run.currentStage.status,
                            target: goal.state.run.currentStage.target,
                            acceptanceCriteria: goal.state.run.currentStage.acceptanceCriteria,
                            ...(goal.state.run.currentStage.previousStageResultRef !== undefined
                                ? { previousStageResultRef: goal.state.run.currentStage.previousStageResultRef }
                                : {}),
                            ...(goal.state.run.currentStage.latestReviewRejection !== undefined
                                ? { latestReviewRejection: goal.state.run.currentStage.latestReviewRejection }
                                : {}),
                        },
                    }),
            },
        };
    }
}

function isNonNegativeInteger(value: unknown): value is number {
    return Number.isSafeInteger(value) && (value as number) >= 0;
}

function hasValidEpochOrigin(state: ModelContextEpochState): boolean {
    const hasRun = state.originRunId !== undefined;
    const hasSeq = state.originOpenedAtSequence !== undefined;
    if (hasRun !== hasSeq) return false;
    if (!hasRun) return true;
    return state.originRunId!.length > 0 && isNonNegativeInteger(state.originOpenedAtSequence);
}

function projectContextEpoch(
    epoch: ModelContextEpochState,
): import("../../model-view/src/index").ModelContextEpochView {
    const isValidCore = epoch.version === 1
        && isNonNegativeInteger(epoch.number)
        && isNonNegativeInteger(epoch.conversationStartIndex)
        && isNonNegativeInteger(epoch.openedAtSequence);
    if (!isValidCore || !hasValidEpochOrigin(epoch)) {
        throw new Error("Invalid Model Context Epoch state");
    }
    const origin = epoch.originRunId === undefined
        ? {}
        : { originRunId: epoch.originRunId, originOpenedAtSequence: epoch.originOpenedAtSequence! };
    const compaction = epoch.compactionSourceRunId === undefined
        ? {}
        : { compactionSourceRunId: epoch.compactionSourceRunId };
    return deepFreeze({
        protocolVersion: 1 as const,
        epochNumber: epoch.number,
        conversationStartIndex: epoch.conversationStartIndex,
        openedAtSequence: epoch.openedAtSequence,
        ...origin,
        ...compaction,
        control: { status: "active" as const },
    });
}

function projectProfile(goal: Goal): ModelProfileView {
    const profile = goal.definition.profile;

    return {
        id: profile.id,
        ...(profile.name === undefined ? {} : { name: profile.name }),
        ...(profile.description === undefined
            ? {}
            : { description: profile.description }),
        systemPrompt: profile.systemPrompt,
        instructions: [...profile.instructions],
    };
}

function projectConversation(
    goal: Goal,
): readonly ModelConversationMessage[] {
    return goal.state.messages.map((message, sourceMessageIndex) => message.role === "user"
        ? {
            role: "user",
            content: message.content,
            sourceMessageIndex,
            source: projectMessageSource(message.source),
        }
        : {
            role: "assistant",
            assistant: { profileId: message.assistant.profileId },
            content: message.content,
            sourceMessageIndex,
            source: projectMessageSource(message.source),
        });
}

/** 把 Runtime 领域来源投影为模型视图的只读来源镜像。 */
function projectMessageSource(source: GoalMessageSource): ModelMessageSource {
    switch (source.kind) {
        case "goal_intent":
            return { kind: "goal_intent", goalId: source.goalId };
        case "user_input":
            return { kind: "user_input", inputId: source.inputId };
        case "interaction_response":
            return { kind: "interaction_response", requestId: source.requestId };
        case "model_text":
            return { kind: "model_text", modelCallId: source.modelCallId, blockIndex: source.blockIndex };
        case "stage_output":
            return { kind: "stage_output", executionUnitId: source.executionUnitId };
        case "completion_candidate":
            return { kind: "completion_candidate", candidateId: source.candidateId };
        case "host_execution":
            return { kind: "host_execution", actionId: source.actionId };
        case "runtime_notice":
            return { kind: "runtime_notice", noticeId: source.noticeId };
    }
}

function projectTools(
    tools: readonly AnyBoundToolDefinition[],
    omitInputSchema = false,
): readonly ModelToolDefinition[] {
    const seen = new Set<string>();
    const projected: ModelToolDefinition[] = tools.map((tool) => {
        if (seen.has(tool.id)) {
            throw new Error(`重复的 Tool ID：${tool.id}`);
        }

        seen.add(tool.id);

        if (omitInputSchema) {
            return {
                id: tool.id,
                description: tool.description,
            };
        }

        const { $schema: _schema, ...inputSchema } = tool.inputBinding.modelProjection().schema;

        return {
            id: tool.id,
            description: tool.description,
            inputSchema,
        };
    });

    projected.sort((a, b) => compareCodeUnits(a.id, b.id));

    return projected;
}

function projectGoalPlan(
    plan: Goal["state"]["goalPlan"],
): ModelGoalPlan {
    if (plan === undefined) {
        throw new Error("GoalPlan projection requires a GoalPlan");
    }

    return {
        revision: plan.revision,
        items: plan.items.map((item) => ({
            id: item.id,
            content: item.content,
            position: item.position,
            status: item.status,
        })),
    };
}

function projectStepRecord(step: StepRecord): ModelStepRecord {
    return structuredClone(step);
}

function projectPendingAction(
    pendingAction: NonNullable<Goal["state"]["run"]["pendingAction"]>,
): ModelPendingAction {
    return structuredClone(pendingAction);
}

function projectMemoryProtocol(
    protocol: ModelMemoryProtocol,
): ModelMemoryProtocol {
    return {
        kind: protocol.kind,
        version: protocol.version,
    };
}

function projectModelContextProtocol(
    protocol: ModelContextProtocol,
): ModelContextProtocol {
    return { kind: protocol.kind, version: protocol.version };
}

function projectContextRetrievalProtocol(
    protocol: ModelContextRetrievalProtocol,
): ModelContextRetrievalProtocol {
    return { kind: protocol.kind, version: protocol.version };
}

function projectWorkingMemory(
    memory: WorkingMemory,
): ModelWorkingMemory {
    return structuredClone(memory);
}

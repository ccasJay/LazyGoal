import { isModelAssistantMessage, sameNativeIdentity } from "../../model-contracts/src/index";
import type { ModelInputStore, ModelInputRecord } from "../../runtime/src/model-input";
import { randomUUID } from "node:crypto";

import type { LLMAdapter } from "../../llm-core/src/index";
import { ModelBindingNotEstablishedError } from "./model-execution-binding";
import type {
    AgentDecision,
    Goal,
} from "../../runtime/src/domain";
import type { DecideOutput, SystemToolDeclaration } from "../../model-contracts/src/index";
import type {
    DecideStageResult,
    StepExecutionInput,
    StepExecutor,
    ThinkExchange,
    ThinkStageResult,
} from "../../runtime/src/step-executor";
import type { ContextCompactor } from "../../context-budget/src/index";
import type { ModelConversationMessage } from "../../model-view/src/index";
import { buildStepRequest, type RequestSkills } from "../../model-request/src/index";
import { LLMResponseProtocolError } from "../../model-response/src/index";
import { withModelRequestDeadline } from "../../execution-control/src/index";
import type { PromptBundleRenderer } from "../../prompt-renderer/src/index";
import type { TrajectoryModelContextAssembler } from "../../model-context/src/index";
import type {
    DiagnosticTraceSink,
    ModelCallMetricsRecorder,
    ModelResponseForm,
} from "../../runtime/src/index";
import {
    createDefaultModelContextBudgetPolicy,
    CharacterModelInputEstimator,
    DEFAULT_LLM_CONVERSATION_CHAR_BUDGET,
    DropOldestContextCompactor,
    type ModelCapabilities,
} from "../../context-budget/src/index";
import {
    callModel,
    type ModelCallContextEstimator,
    type ModelCallContextObserver,
    type ModelCallContextState,
    type ModelCallInput,
    recordLlmDiagnosticTrace,
    recordLlmError,
} from "../../model-call/src/index";
import {
    MutableModelBinding,
    type ModelExecutionBinding,
    type ModelExecutionBindingProvider,
} from "./model-execution-binding";
import {
    assertNativeResponseIdentity,
    classifyDecideResponse,
    decodeThinkResponse,
    decodeToolCallOutcome,
    nativeResponseMessage,
    normalizeRequestThinkGoal,
    readPublicTextBlocks,
    type DecideResponseOutcome,
} from "../../model-response/src/index";
import type { LLMRequest, LLMResponse, LLMToolDefinition, LLMToolCall } from "../../llm-core/src/index";
import { toModelStageFeedback } from "./stage-feedback";

/**
 * 创建 {@link LLMStepExecutor} 所需的供应商无关依赖。
 *
 * @example
 * ```ts
 * const dependencies: LLMStepExecutorDependencies = {
 *     adapter,
 *     renderer,
 *     contextCompactor,
 * };
 * ```
 */
export interface LLMStepExecutorDependencies {
    /** 从当前 Goal 的授权根加载本轮 Skill，目录可见性独立于工具执行授权。 */
    readonly readSkills?: (goal: Goal, allowDiscovery: boolean) => Promise<RequestSkills | undefined>;
    readonly adapter?: LLMAdapter;
    /** 由 Composition Root 创建、供统一执行流使用的 Prompt Bundle Renderer。 */
    readonly renderer: PromptBundleRenderer;
    /** 由 Composition Root 创建、供模型请求共享的 Conversation 裁剪策略。 */
    readonly contextCompactor: ContextCompactor<ModelConversationMessage>;
    /** 可选的独立诊断通道；写入失败不会改变执行结果。 */
    readonly traceSink?: DiagnosticTraceSink;
    /** 完整模型输入查看日志；配置后写入失败阻止此次 Adapter 调用，不改变上下文比较基线。 */
    readonly modelInputStore?: ModelInputStore;
    /** 可选的独立指标事实 Store；写入失败不会改变执行结果。 */
    readonly metricsRecorder?: ModelCallMetricsRecorder;
    /** 可选的上下文估算观察通道；失败不会改变模型调用结果。 */
    readonly contextObserver?: ModelCallContextObserver;
    /** 当前 trajectory-layered@1 调用级上下文组装器。 */
    readonly trajectoryContextAssembler?: TrajectoryModelContextAssembler;
    /** 模型能力；配置后会向 Provider 透传 maxOutputTokens。 */
    readonly modelCapabilities?: ModelCapabilities;
    /** 可替换的模型执行绑定提供者；每次 Decide 或 Think 阶段开始时读取当前绑定。 */
    readonly bindingProvider?: ModelExecutionBindingProvider;
    /**
     * 发送模型调用前校验 Epoch 工作窗口；不可确定容量时抛出配置错误。
     *
     * @remarks
     * 在编号模型输入、写入指标与调用 Adapter 之前执行，因此被拒绝的请求不产生任何
     * 调用副作用。
     */
    readonly assertEpochCapacity?: (goal: Goal) => void;
}

function resolveStageCompactor(
    compactor: ContextCompactor<ModelConversationMessage>,
    binding: ModelExecutionBinding,
): ContextCompactor<ModelConversationMessage> {
    if (binding.modelCapabilities !== undefined || binding.selection.contextWindowTokens === undefined) {
        return compactor;
    }
    if (!(compactor instanceof DropOldestContextCompactor)
        || compactor.characterBudget !== DEFAULT_LLM_CONVERSATION_CHAR_BUDGET) {
        return compactor;
    }
    const available = Math.max(1, binding.modelContextPolicy.modelInputBudget - binding.modelContextPolicy.responseReserve);
    return new DropOldestContextCompactor(available);
}

/**
 * 使用阶段绑定的 Adapter 执行 Decide 与 Think 请求。
 *
 * @remarks
 * 执行器从冻结 Profile、历史消息、授权 ToolDefinition 与当前 Run 构造请求。`execute()`
 * 保留单次直接 Decide 入口；Runtime Runner 使用 `decide()`/`think()` 驱动模型提出的阶段循环。
 * Decide 按绑定选择供应商支持的结构化模式，Think 始终使用 prompt_only 且不挂载工具。
 * Working Context、阶段消息和模型协议 JSON 都不是面向用户的真实 Conversation；状态
 * 推进、阶段检查点和 Tool 执行由 Runtime Runner 负责。执行器不会修改传入 Goal。
 *
 * ToolDefinition 由 Runtime 在调用时传入；执行器不根据 Profile 自行解析 Tool，
 * 也不把未授权 Tool 暴露给模型。
 */
export class LLMStepExecutor implements StepExecutor {
    private readonly readSkills: LLMStepExecutorDependencies["readSkills"];
    private readonly bindingProvider: ModelExecutionBindingProvider;
    private readonly renderer: PromptBundleRenderer;
    private readonly contextCompactor: ContextCompactor<ModelConversationMessage>;
    private readonly traceSink: DiagnosticTraceSink | undefined;
    private readonly modelInputStore: ModelInputStore | undefined;
    private readonly metricsRecorder: ModelCallMetricsRecorder | undefined;
    private readonly contextObserver: ModelCallContextObserver | undefined;
    private readonly trajectoryContextAssembler: TrajectoryModelContextAssembler | undefined;
    private readonly assertEpochCapacity: ((goal: Goal) => void) | undefined;
    /** @param dependencies - 阶段绑定或单 Adapter Decide 入口、共享 Renderer 与共享裁剪策略。 */
    constructor(dependencies: LLMStepExecutorDependencies) {
        this.readSkills = dependencies.readSkills;
        this.renderer = dependencies.renderer;
        this.contextCompactor = dependencies.contextCompactor;
        this.traceSink = dependencies.traceSink;
        this.modelInputStore = dependencies.modelInputStore;
        this.metricsRecorder = dependencies.metricsRecorder;
        this.contextObserver = dependencies.contextObserver;
        this.assertEpochCapacity = dependencies.assertEpochCapacity;
        this.trajectoryContextAssembler = dependencies.trajectoryContextAssembler;
        if (dependencies.bindingProvider !== undefined) {
            this.bindingProvider = dependencies.bindingProvider;
        } else if (dependencies.adapter !== undefined) {
            const fallbackBinding: ModelExecutionBinding = {
                generation: 1,
                selection: {
                    provider: "unknown",
                    modelId: "unknown",
                    inputEstimator: { kind: "character-v1" },
                },
                thinkAdapter: dependencies.adapter,
                decideAdapter: dependencies.adapter,
                modelCapabilities: dependencies.modelCapabilities,
                modelContextPolicy: createDefaultModelContextBudgetPolicy(),
                trajectoryContextAssembler: dependencies.trajectoryContextAssembler as TrajectoryModelContextAssembler,
            };
            this.bindingProvider = new MutableModelBinding(fallbackBinding);
        } else {
            throw new Error("Either bindingProvider or adapter must be provided to LLMStepExecutor");
        }
    }

    /** @param input - 执行入参；此兼容入口始终执行单次 Decide，不启用 Think 控制分支。 */
    async execute(input: StepExecutionInput): Promise<AgentDecision> {
        try {
            const result = await this.executeDecideStage(input, false, input.thinkHistory ?? []);
        if (result.kind !== "decision") {
            throw new LLMResponseProtocolError(result.kind === "request_think"
                ? "request_think is not available through execute()"
                : "An assistant message decision is not available through execute()");
        }
            return result.decision;
        } catch (error) {
            throw toModelStageFeedback(error, input, "decide");
        }
    }

    /**
     * 使用唯一解码实现解码工具调用，并在失败时以同一 callId 记录最小诊断。
     *
     * @param toolCall - 模型返回的单个调用。
     * @param declarations - 本次请求暴露的声明集合。
     * @param input - 当前 Step 输入，用于判定业务输入路径归属。
     * @param goal - 当前 Goal，仅用于诊断记录。
     * @param startedAt - 本次模型调用起始时间。
     * @param callId - 本次模型调用标识。
     * @param adapter - 当前 Decide 适配器，用于分配原生动作身份。
     * @returns 解码并绑定动作身份的决策；批量的每个调用各调用一次。
     * @throws 参数不是合法 JSON 或不符合声明契约时抛协议错误。
     */
    private async decodeToolCallWithRecording(
        toolCall: LLMToolCall,
        declarations: readonly SystemToolDeclaration<unknown>[],
        input: StepExecutionInput,
        goal: Goal,
        startedAt: number,
        callId: string,
        adapter: LLMAdapter,
    ): Promise<DecideOutput> {
        const diagnostics: unknown[] = [];
        try {
            let output = decodeToolCallOutcome(
                toolCall,
                declarations,
                input.authorizedTools.map((tool) => tool.id),
                { onDiagnostic: diagnostic => diagnostics.push(diagnostic) },
            );
            if (output.kind === "tool_call") {
                const actionId = adapter.nativeConversationIdentity !== undefined
                    ? `action-${randomUUID()}`
                    : toolCall.callId && toolCall.callId.trim().length > 0 && toolCall.callId !== toolCall.toolId
                        ? toolCall.callId : output.action.actionId;
                output = { ...output, action: { ...output.action, actionId } };
            }
            return output;
        } catch (error) {
            await recordLlmError(this.traceSink, traceIdentity(goal), error, Date.now() - startedAt, "response_parse", callId);
            throw error;
        } finally {
            if (diagnostics.length > 0) {
                await recordLlmDiagnosticTrace({
                    sink: this.traceSink,
                    identity: traceIdentity(goal),
                    kind: "model_output_diagnostic",
                    payload: { callId, toolId: toolCall.toolId, diagnostics },
                });
            }
        }
    }

    /**
     * 执行一次允许模型选择 Think 或直接决策的 Decide。
     *
     * @param input - 当前 Step 输入及先前已提交的 Think 目标/输出。
     * @returns 控制请求或业务决策，以及本次请求的模型上下文 frame。
     * @throws 模型调用失败或输出契约无效时抛出。
     * @example
     * ```ts
     * const result = await executor.decide({ ...input, thinkHistory: [] });
     * ```
     */
    async decide(input: StepExecutionInput & { readonly thinkHistory: readonly ThinkExchange[] }): Promise<DecideStageResult> {
        try {
            return await this.executeDecideStage(input, true, input.thinkHistory);
        } catch (error) {
            throw toModelStageFeedback(error, input, "decide");
        }
    }

    /**
     * 以 prompt_only 调用同一模型的 Think Adapter，拒绝工具调用与空文本。
     *
     * @param input - 当前 Step、明确推演目标和已提交的 Think 历史。
     * @returns 待 Runner 提交的自由文本与本次请求 frame。
     * @throws 输出为空、包含工具调用、模型请求失败或被中止时抛出。
     * @example
     * ```ts
     * const result = await executor.think({ ...input, thinkGoal: "比较方案", thinkHistory: [] });
     * ```
     */
    async think(input: StepExecutionInput & {
        readonly thinkGoal: string;
        readonly thinkHistory: readonly ThinkExchange[];
    }): Promise<ThinkStageResult> {
        try {
            return await this.executeThinkStage(input);
        } catch (error) {
            throw toModelStageFeedback(error, input, "think");
        }
    }

    private async executeThinkStage(input: StepExecutionInput & {
        readonly thinkGoal: string;
        readonly thinkHistory: readonly ThinkExchange[];
    }): Promise<ThinkStageResult> {
        const { goal, control } = input;
        const binding = this.bindingProvider.current();
        const adapter = binding.thinkAdapter;
        const plan = await buildStepRequest<DecideOutput>(
            goal,
            input.authorizedTools,
            this.renderer,
            resolveStageCompactor(this.contextCompactor, binding),
            control?.signal,
            input.workingMemory,
            binding.trajectoryContextAssembler,
            input.contextLookupResult,
            binding.modelCapabilities,
            "think",
            {
                thinkGoal: input.thinkGoal,
                thinkHistory: input.thinkHistory,
                ...(input.runtimeFeedback === undefined ? {} : { runtimeFeedback: input.runtimeFeedback }),
            },
            adapter.nativeConversationIdentity,
            input.exposedToolIds,
            this.readSkills && (() => this.readSkills!(goal, input.authorizedTools.some(tool => tool.id === "load_skill"))),
            binding.modelContextPolicy,
        );
        const { response, startedAt, callId } = await this.callModelForStage(
            adapter,
            plan.request,
            input,
            binding.modelCapabilities,
            "think",
            plan.modelContextFrame.sections.map(section => section.content),
            input.thinkHistory.map(exchange => exchange.output),
            plan.diagnosticReplacements,
            contextEstimatorFor(binding),
            plan.contextState,
        );
        let output: string;
        try {
            output = decodeThinkResponse(response);
        } catch (error) {
            await recordLlmError(this.traceSink, traceIdentity(goal), error, Date.now() - startedAt, "response_parse", callId);
            throw error;
        }
        return {
            goal: input.thinkGoal.trim(),
            output,
            modelContextFrame: { ...plan.modelContextFrame, modelCallId: callId, ...(response.continuation === undefined
                ? {}
                : { modelResponse: { message: nativeResponseMessage(response), form: "text_answer" } }) },
        };
    }

    private async executeDecideStage(
        input: StepExecutionInput,
        allowThink: boolean,
        thinkHistory: readonly ThinkExchange[],
    ): Promise<DecideStageResult> {
        const { goal, authorizedTools: tools, control } = input;
        const binding = this.bindingProvider.current();
        const adapter = binding.decideAdapter;
        const executionBudget = input.executionBudget;
        const plan = await buildStepRequest<DecideOutput>(
            goal,
            tools,
            this.renderer,
            resolveStageCompactor(this.contextCompactor, binding),
            control?.signal,
            input.workingMemory,
            binding.trajectoryContextAssembler,
            input.contextLookupResult,
            binding.modelCapabilities,
            "decide",
            {
                allowThink: allowThink && !input.unattended,
                unattended: input.unattended === true,
                thinkHistory,
                ...(executionBudget === undefined ? {} : { executionBudget }),
                ...(input.supervision === undefined ? {} : { supervision: input.supervision }),
                ...(input.finalizationGuidance === undefined ? {} : { finalization: input.finalizationGuidance }),
                ...(input.resumeBriefing === undefined ? {} : { resume: input.resumeBriefing }),
                ...(input.progress === undefined ? {} : { progress: input.progress }),
                ...(input.toolDiscoveryResult === undefined ? {} : { toolDiscoveryResult: input.toolDiscoveryResult }),
                ...(input.runtimeFeedback === undefined ? {} : { runtimeFeedback: input.runtimeFeedback }),
            },
            adapter.nativeConversationIdentity,
            input.exposedToolIds,
            this.readSkills && (() => this.readSkills!(goal, input.authorizedTools.some(tool => tool.id === "load_skill"))),
            binding.modelContextPolicy,
        );
        const { response, startedAt, callId } = await this.callModelForStage(
            adapter,
            plan.request,
            input,
            binding.modelCapabilities,
            "decide",
            plan.modelContextFrame.sections.map(section => section.content),
            thinkHistory.map(exchange => exchange.output),
            plan.diagnosticReplacements,
            contextEstimatorFor(binding),
            plan.contextState,
        );
        let classified: DecideResponseOutcome;
        try {
            classified = classifyDecideResponse(response);
        } catch (error) {
            await recordLlmError(this.traceSink, traceIdentity(goal), error, Date.now() - startedAt, "response_parse", callId);
            throw error;
        }

        // 形态取本次分级结果；回放直接读取它，不再从消息块推断响应形状。
        const responseForm: ModelResponseForm = classified.kind === "assistant_message" ? "text_answer" : "tool_calls";
        const nativeModelResponse = response.continuation === undefined
            ? {}
            : { modelResponse: { message: nativeResponseMessage(response), form: responseForm } };

        if (classified.kind === "assistant_message") {
            if (goal.state.run.purpose !== "spec") {
                return {
                    kind: "decision",
                    decision: {
                        kind: "complete",
                        summary: classified.text,
                        evidenceSequences: [],
                    },
                    publicTextBlocks: readPublicTextBlocks(response),
                    modelContextFrame: { ...plan.modelContextFrame, modelCallId: callId, ...nativeModelResponse },
                };
            }
            return {
                kind: "assistant_message",
                text: classified.text,
                publicTextBlocks: readPublicTextBlocks(response),
                modelContextFrame: { ...plan.modelContextFrame, modelCallId: callId, ...nativeModelResponse },
            };
        }
        // 混合响应的公开正文：与工具调用同在一次响应内，按块顺序交给 Runtime 保存为过程正文。
        const publicTextBlocks = readPublicTextBlocks(response);
        if (classified.kind === "batch") {
            const decisions: DecideOutput[] = [];
            for (const call of classified.calls) {
                decisions.push(await this.decodeToolCallWithRecording(call, plan.toolDeclarations, input, goal, startedAt, callId, adapter));
            }
            return {
                kind: "batch",
                decisions,
                ...(publicTextBlocks.length === 0 ? {} : { publicTextBlocks }),
                modelContextFrame: { ...plan.modelContextFrame, modelCallId: callId, ...nativeModelResponse },
            };
        }
        const toolCall = classified.call;

        if (adapter.nativeConversationIdentity !== undefined) {
            try {
                assertNativeResponseIdentity(response, adapter.nativeConversationIdentity);
            } catch (error) {
                await recordLlmError(this.traceSink, traceIdentity(goal), error, Date.now() - startedAt, "response_parse", callId);
                throw error;
            }
        }

        let output = await this.decodeToolCallWithRecording(toolCall!, plan.toolDeclarations, input, goal, startedAt, callId, adapter);

        if (output.kind === "request_think") {
            let thinkGoal: string;
            try {
                thinkGoal = normalizeRequestThinkGoal(output);
            } catch (error) {
                await recordLlmError(this.traceSink, traceIdentity(input.goal), error, Date.now() - startedAt, "response_parse", callId);
                throw error;
            }
            output = { ...output, goal: thinkGoal };
        }

        return output.kind === "request_think"
            ? { kind: "request_think", goal: output.goal, modelContextFrame: { ...plan.modelContextFrame, modelCallId: callId, ...nativeModelResponse } }
            : {
                kind: "decision",
                decision: output,
                ...(publicTextBlocks.length === 0 ? {} : { publicTextBlocks }),
                modelContextFrame: { ...plan.modelContextFrame, modelCallId: callId, ...nativeModelResponse },
            };
    }

    /**
     * 以收窄上下文执行一次模型调用；记录、流收集与发布由调用包负责。
     *
     * @param adapter - 当前阶段 Adapter。
     * @param request - 已准备完成的最终请求。
     * @param input - 当前 Step 输入；只投影调用记录所需身份。
     * @param modelCapabilities - 当前绑定模型能力；配置后透传输出上限。
     * @param stage - 调用所属阶段。
     * @param sections - 本次请求实际发送的动态 Section 正文。
     * @param stageOutputs - 本 Step 已提交的阶段输出正文。
     * @returns 最终响应、起始时间与调用标识。
     * @throws 取消、输入写入失败或流协议错误时按原语义抛出。
     */
    private async callModelForStage(
        adapter: LLMAdapter,
        request: LLMRequest,
        input: StepExecutionInput,
        modelCapabilities: ModelCapabilities | undefined,
        stage: ModelInputRecord["stage"],
        sections: readonly string[],
        stageOutputs: readonly string[],
        diagnosticReplacements: NonNullable<ModelCallInput["diagnosticReplacements"]>,
        contextEstimator: ModelCallContextEstimator,
        contextState: ModelCallContextState | undefined,
    ): Promise<{ readonly response: LLMResponse; readonly startedAt: number; readonly callId: string }> {
        const { goal, control } = input;
        const selection = goal.state.modelSelection;
        if (selection === undefined) {
            throw new ModelBindingNotEstablishedError();
        }
        const reasoningEffort = selection.reasoningEffort;
        this.assertEpochCapacity?.(goal);
        const meter = input.modelRequestMeter;
        const grant = meter === undefined
            ? undefined
            : meter.admitRequest !== undefined
                ? await meter.admitRequest()
                : (await meter.admit(), undefined);
        const requestStartedAt = performance.now();
        const deadline = withModelRequestDeadline(control, grant?.deadlineMs);
        try {
            return await callModel({
                adapter,
                ...(this.traceSink === undefined ? {} : { traceSink: this.traceSink }),
                ...(this.modelInputStore === undefined ? {} : { modelInputStore: this.modelInputStore }),
                ...(this.metricsRecorder === undefined ? {} : { metricsRecorder: this.metricsRecorder }),
                ...(this.contextObserver === undefined ? {} : { contextObserver: this.contextObserver }),
                contextEstimator,
                ...(input.executionStream === undefined ? {} : { executionStream: input.executionStream }),
                estimateInputTokens: (request) => {
                    const estimator = modelCapabilities?.tokenEstimator;
                    if (estimator?.unit === "token") return estimator.estimate(request);
                    // 没有 tokenizer 时按 ASCII 约 4 字符/token 的保守换算；仅用于缺失用量样本的估算标记。
                    const characters = new CharacterModelInputEstimator().estimate(request);
                    return Math.max(1, Math.ceil(characters / 4));
                },
            }, {
                diagnosticReplacements,
                ...(input.runtimeFeedback === undefined ? {} : { repairAttempt: input.runtimeFeedback.attempt }),
                context: {
                    goalId: goal.id,
                    runId: goal.state.run.id,
                    stepIndex: goal.state.run.stepCount + 1,
                    modelId: selection.modelId,
                    conversationMessages: goal.state.messages,
                    conversationOrigins: goal.state.messages.map(message =>
                        message.role === "user" && message.source.kind === "goal_intent" ? "task" as const : "history" as const),
                    ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
                    sections,
                    ...(stageOutputs.length === 0 ? {} : { stageOutputs }),
                },
                ...(contextState === undefined ? {} : { contextState }),
                request: reasoningEffort === undefined ? request : { ...request, reasoningEffort },
                stage,
                ...(selection.maxOutputTokens === undefined ? {} : { maxOutputTokens: selection.maxOutputTokens }),
                ...(deadline.control === undefined ? {} : { control: deadline.control }),
                ...(input.persistStreamedText === undefined ? {} : { persistPublicTextDelta: input.persistStreamedText }),
                ...(input.modelLifecycle === undefined ? {} : { modelLifecycle: input.modelLifecycle }),
            });
        } finally {
            deadline.dispose();
            meter?.recordDuration(Math.max(0, performance.now() - requestStartedAt));
        }
    }
}

function traceIdentity(goal: Goal): { readonly goalId: string; readonly runId: string } {
    return { goalId: goal.id, runId: goal.state.run.id };
}

function contextEstimatorFor(binding: ModelExecutionBinding): ModelCallContextEstimator {
    const estimator = binding.modelContextPolicy.estimator;
    return {
        method: binding.selection.inputEstimator.kind === "token-encoding" ? "token-encoding" : "character-v1",
        unit: estimator.unit,
        ...(estimator.encoding === undefined ? {} : { encoding: estimator.encoding }),
        estimate: (input: unknown) => estimator.estimate(input),
    };
}

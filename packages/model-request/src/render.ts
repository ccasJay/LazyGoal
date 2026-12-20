import { readModelMessageText, type LLMMessage, type LLMRequest } from "../../llm-core/src/index";
import type {
    ModelInferenceView,
    ModelTrajectoryContext,
    ModelWorkingContext,
    ModelContextLookupResult,
    ModelContextEpochView,
} from "../../model-view/src/index";
import type { PromptBundleRenderer } from "../../prompt-renderer/src/index";
import type { DynamicSectionUpdateMessage } from "./dynamic-section-diff";

/**
 * 只依赖 View DTO 与注入 Renderer 的纯 Prompt 请求组装。
 *
 * @remarks
 * 本模块不读取 Runtime State，不产生 I/O，也不修改任何输入对象。固定 system 消息由
 * 注入的 `PromptBundleRenderer` 依据 `PromptContext` 生成；动态状态按 section 独立
 * 渲染；真实会话与 Working Context 不进入模板环境。Trajectory Context 作为本轮
 * 控制消息的独立字段追加。
 */

/**
 * 构造 Working Context 控制消息。
 *
 * @param context - 已投影的阶段化 Working Context。
 * @param trajectoryContext - trajectory-layered@1 的即时 Hot/Warm。
 * @param contextLookupResult - 上一轮已提交的历史 Lookup 结果；没有结果时省略。
 * @param contextEpoch - 可选的 Context Epoch 视图。
 * @param responseShapeGuide - 可选的 prompt-only 结构指引文本；strict 模式时完全省略。
 * @param latestSteer - 当前 Run 最近一次已应用的 Steer 原文，仅在 Decide 中投影。
 * @returns 只供本轮请求使用、绝不写入真实消息的 user 消息。
 */
export function renderWorkingContextMessage(
    context: ModelWorkingContext,
    trajectoryContext?: ModelTrajectoryContext,
    contextLookupResult?: ModelContextLookupResult,
    contextEpoch?: ModelContextEpochView,
    responseShapeGuide?: string,
    latestSteer?: string,
): Extract<LLMMessage, { readonly role: "user" }> {
    return {
        role: "user",
        content: JSON.stringify(createWorkingContextPayload(
            context,
            trajectoryContext,
            contextLookupResult,
            contextEpoch,
            responseShapeGuide,
            latestSteer,
        )),
    };
}

function createWorkingContextPayload(
    context: ModelWorkingContext,
    trajectoryContext?: ModelTrajectoryContext,
    contextLookupResult?: ModelContextLookupResult,
    contextEpoch?: ModelContextEpochView,
    responseShapeGuide?: string,
    latestSteer?: string,
): Record<string, unknown> {
    const payload: Record<string, unknown> = {
        phase: "executing",
        execution: context.execution,
        ...(context.progress === undefined ? {} : { progress: context.progress }),
    };

    if (trajectoryContext !== undefined) {
        payload.trajectoryContext = {
            hot: trajectoryContext.hot,
            ...(trajectoryContext.warm.length > 0 ? { warm: trajectoryContext.warm } : {}),
            ...(trajectoryContext.compaction === undefined ? {} : { compaction: trajectoryContext.compaction }),
        };
    }

    if (contextLookupResult !== undefined) {
        payload.contextLookupResult = contextLookupResult;
    }

    if (contextEpoch?.control.status === "checkpoint_required") {
        payload.checkpointRequired = true;
        payload.checkpointReason = contextEpoch.control.reason ?? "input_threshold";
    }

    if (responseShapeGuide !== undefined) {
        payload.responseShapeGuide = responseShapeGuide;
    }

    if (latestSteer !== undefined) {
        payload.latestSteer = {
            content: latestSteer,
            instruction: "Act on this latest user instruction for the current Run. Keep compatible earlier requirements and include any added request in the final answer. If it changes the current stage target or acceptance criteria, revise the stage before continuing. Follow the existing authorization and approval rules.",
        };
    }

    return payload;
}

function stripNativeTrajectoryPayload(
    trajectoryContext: NonNullable<ModelInferenceView["trajectoryContext"]>,
): Omit<NonNullable<ModelInferenceView["trajectoryContext"]>, "priorRunExchanges" | "retainedEpochExchanges"> {
    const { priorRunExchanges: _, retainedEpochExchanges: __, ...rest } = trajectoryContext;
    return {
        ...rest,
        hot: rest.hot.map(({ nativeExchanges: __, ...unit }) => unit),
    };
}

function renderViewWorkingContextMessage(
    view: ModelInferenceView,
    responseShapeGuide?: string,
    latestSteer?: string,
): Extract<LLMMessage, { readonly role: "user" }> {
    const native = view.trajectoryContext?.hot.flatMap(unit => unit.nativeExchanges ?? []) ?? [];
    const toolResults = native.flatMap(exchange => exchange.messages.filter(message => message.role === "tool"));
    const previous = view.workingContext.execution.previousStep;
    const previousCovered = previous?.kind === "action" && toolResults.some(message => {
        const result = JSON.parse(message.content) as { actionId?: string };
        return result.actionId === previous.action.actionId;
    });
    const lookupCovered = native.some(exchange => exchange.messages.some(message => message.role === "tool" && message.toolId === "system_context_lookup"));
    const { previousStep: _, ...execution } = view.workingContext.execution;
    const payload = createWorkingContextPayload(
        previousCovered ? { ...view.workingContext, execution } : view.workingContext,
        view.trajectoryContext === undefined
            ? undefined
            : stripNativeTrajectoryPayload(view.trajectoryContext),
        lookupCovered ? undefined : view.contextLookupResult,
        view.contextEpoch,
        responseShapeGuide,
        latestSteer,
    );
    const hasPriorRunToolExchanges = (view.trajectoryContext?.priorRunExchanges ?? [])
        .some(exchange => exchange.form === "tool_calls");
    return {
        role: "user",
        content: JSON.stringify(
            hasPriorRunToolExchanges
                ? {
                    ...payload,
                    priorRunContextNote: "Earlier Run tool outputs in conversation history are historical memory only; completion claims require current-Run tool evidence.",
                }
                : payload,
        ),
    };
}

/**
 * 将完整 View 渲染为一轮 LLM 请求。
 *
 * @remarks
 * 使用注入的 `PromptBundleRenderer` 生成固定 system 消息；已结算原生交换按提交时的
 * Conversation 位置插入真实会话，再追加阶段输入、动态 section 与 JSON Working Context。
 * 已由原生结果表达的 Think 输出与运行事实不重复展开；调用和结果始终相邻。
 *
 * @param view - 已投影好的 ModelInferenceView。
 * @param renderer - 由 Composition Root 创建并与 Executor 共享的 Bundle Renderer。
 * @param responseShapeGuide - 可选的 prompt-only 结构指引文本；strict 模式时省略。
 * @param latestSteer - 当前 Run 最近一次已应用的 Steer 原文。
 * @param skillMessage - 本次主请求已重新核验的资料。它不属于历史或可重放的动态 section。
 * @returns 固定 system、原生历史、阶段输入、动态 section、Working Context 和末尾纠错反馈；反馈不进入真实会话。
 * @throws 渲染失败时抛出。
 */
export function renderRequest(
    view: ModelInferenceView,
    renderer: PromptBundleRenderer,
    responseShapeGuide?: string,
    dynamicSections?: readonly DynamicSectionUpdateMessage[],
    stageMessages: readonly LLMMessage[] = [],
    latestSteer?: string,
    skillMessage?: LLMMessage,
): LLMRequest {
    const priorExchanges = view.trajectoryContext?.priorRunExchanges ?? [];
    const retainedExchanges = view.trajectoryContext?.retainedEpochExchanges ?? [];
    const currentExchanges = (view.trajectoryContext?.hot.flatMap(unit => unit.nativeExchanges ?? []) ?? [])
        .sort((a, b) => a.responseSequence - b.responseSequence);
    const exchanges = [...priorExchanges, ...retainedExchanges, ...currentExchanges];
    const history: LLMMessage[] = [];
    let cursor = 0;
    for (const message of view.conversation) {
        while (cursor < exchanges.length && exchanges[cursor]!.conversationPosition <= message.sourceMessageIndex) {
            history.push(...exchanges[cursor++]!.messages);
        }
        history.push(message.role === "user"
            ? { role: "user", content: message.content }
            : { role: "assistant", content: message.content });
    }
    for (; cursor < exchanges.length; cursor++) history.push(...exchanges[cursor]!.messages);
    const thinkOutputs = new Set(exchanges.flatMap(exchange => exchange.messages.flatMap(message => {
        if (message.role !== "tool" || message.toolId !== "system_request_think") return [];
        return [(JSON.parse(message.content) as { output: string }).output];
    })));
    const filteredStageMessages = stageMessages.filter((message, index) => {
        if (message.role === "assistant" && thinkOutputs.has(readModelMessageText(message))) return false;
        const next = stageMessages[index + 1];
        return !(message.role === "user" && readModelMessageText(message).includes('"source":"runtime_think_request"')
            && next?.role === "assistant" && thinkOutputs.has(readModelMessageText(next)));
    });
    return {
        messages: [
            {
                role: "system",
                content: renderer.render(view.prompt),
            },
            ...history,
            ...filteredStageMessages.filter(message => !readModelMessageText(message).startsWith('{"source":"runtime_feedback",')),
            ...(dynamicSections ?? renderer.renderDynamicSections(view)).map((section) => ({
                role: section.role,
                content: section.content,
            })),
            ...(skillMessage ? [skillMessage] : []),
            renderViewWorkingContextMessage(view, responseShapeGuide, latestSteer),
            ...filteredStageMessages.filter(message => readModelMessageText(message).startsWith('{"source":"runtime_feedback",')),
        ],
    };
}

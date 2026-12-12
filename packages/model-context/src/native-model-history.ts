import { ModelContextSourceError } from "./trajectory-execution-unit-adapter";
import {
    readModelToolCalls,
    sameNativeIdentity,
    type ModelAssistantMessage,
    type NativeConversationIdentity,
    type ModelToolCall,
} from "../../model-contracts/src/index";
import type { TrajectoryEvent } from "../../runtime/src/trajectory";
import type {
    NativeModelExchange,
    NativeTextAnswerExchange,
    NativeToolCallExchange,
} from "../../model-view/src/index";
import { readExpandableContextObservation } from "../../runtime/src/context-observation-source";
import { TrajectoryEventProjector } from "./trajectory-event-projector";

/**
 * 从已提交事实派生同身份且已结算的原生调用交换；未结算调用不进入请求。
 * @remarks 当前 Run 内最后一次身份变更结束此前续接；不读取诊断日志或执行工具。
 * @param events - 同一 Goal/Run 且已按 Snapshot 提交边界筛选的轨迹。
 * @param identity - 本轮 Adapter 的原生对话身份。
 * @param projector - 现有大型输出预览投影器。
 * @returns 以执行单元分组、按响应顺序排列的完整交换；正文回答只含该 assistant 消息，工具调用回答连同已结算结果。
 * @example
 * ```ts
 * const exchanges = collectNativeModelExchanges(committed, adapter.nativeConversationIdentity, projector);
 * ```
 */
/**
 * 判断给定轨迹事件序列中是否存在与目标原生对话身份不匹配的 Decide 响应或上下文帧。
 *
 * @param events - 同一 Run 内按序排列的已提交事件。
 * @param identity - 当前模型适配器的原生对话身份。
 * @returns 存在身份不匹配事件时返回 `true`。
 * @example
 * ```ts
 * if (hasNativeIdentityMismatch(events, identity)) { ... }
 * ```
 */
export function hasNativeIdentityMismatch(
    events: readonly TrajectoryEvent[],
    identity: NativeConversationIdentity,
): boolean {
    return lastNativeIdentityMismatchSequence(events, identity) > 0;
}

function isNativeIdentityMismatchEvent(
    event: TrajectoryEvent,
    identity: NativeConversationIdentity,
): boolean {
    if (event.eventType === "model_response_received" && event.payload.stage === "decide") {
        return !sameNativeIdentity(event.payload.message.continuation!.identity, identity);
    }
    if (event.eventType === "model_context_frame" && event.payload.stage === "decide"
        && event.payload.nativeIdentity !== undefined) {
        return event.payload.nativeIdentity === null
            || !sameNativeIdentity(event.payload.nativeIdentity, identity);
    }
    return false;
}

function lastNativeIdentityMismatchSequence(
    events: readonly TrajectoryEvent[],
    identity: NativeConversationIdentity,
): number {
    for (let index = events.length - 1; index >= 0; index -= 1) {
        const event = events[index]!;
        if (isNativeIdentityMismatchEvent(event, identity)) return event.sequence;
    }
    return 0;
}

export function collectNativeModelExchanges(
    events: readonly TrajectoryEvent[],
    identity: NativeConversationIdentity,
    projector: TrajectoryEventProjector,
): ReadonlyMap<string, readonly NativeModelExchange[]> {
    const responses = events.filter((event): event is Extract<TrajectoryEvent, { eventType: "model_response_received" }> => event.eventType === "model_response_received" && event.payload.stage === "decide");
    const lastMismatch = lastNativeIdentityMismatchSequence(events, identity);
    const groups = new Map<string, NativeModelExchange[]>();
    for (const response of responses) {
        if (response.sequence <= lastMismatch || !sameNativeIdentity(response.payload.message.continuation!.identity, identity)) continue;
        const unitId = response.executionUnitId;
        if (unitId === undefined) throw new ModelContextSourceError("Native response has no execution unit identity");
        const message = response.payload.message;
        const exchange = response.payload.form === "text_answer"
            ? textAnswerExchange(response, message)
            : toolCallExchange(response, message, events, projector);
        if (exchange === undefined) continue;
        const existing = groups.get(unitId) ?? [];
        existing.push(exchange);
        groups.set(unitId, existing);
    }
    return groups;
}

/** 正文回答只回放该 assistant 消息；它没有工具结果，提交时即已结算。 */
function textAnswerExchange(
    response: Extract<TrajectoryEvent, { readonly eventType: "model_response_received" }>,
    message: ModelAssistantMessage,
): NativeTextAnswerExchange {
    if (readModelToolCalls(message).length !== 0) {
        throw new ModelContextSourceError("Committed text answer carries native tool calls");
    }
    return {
        form: "text_answer",
        conversationPosition: response.payload.conversationPosition,
        responseSequence: response.sequence,
        settledThroughSequence: response.sequence,
        modelCallId: response.payload.modelCallId,
        messages: [message],
    };
}

/** 工具调用回答在全部调用结算后连同结果一起回放；任一调用未结算时不进入请求。 */
function toolCallExchange(
    response: Extract<TrajectoryEvent, { readonly eventType: "model_response_received" }>,
    message: ModelAssistantMessage,
    events: readonly TrajectoryEvent[],
    projector: TrajectoryEventProjector,
): NativeToolCallExchange | undefined {
    const calls = readModelToolCalls(message);
    if (calls.length === 0) throw new ModelContextSourceError("Committed tool-call response has no native tool call");
    const unitEvents = events.filter(event => event.executionUnitId === response.executionUnitId);
    const settlements = calls.length === 1
        ? [settle(calls[0]!, response.sequence, unitEvents, projector, events)]
        : settleBatch(calls, response.sequence, unitEvents, projector, events);
    if (settlements === undefined || settlements.some(settlement => settlement === undefined)) return undefined;
    return {
        form: "tool_calls",
        conversationPosition: response.payload.conversationPosition,
        responseSequence: response.sequence,
        settledThroughSequence: Math.max(...settlements.map(settlement => settlement!.sequence)),
        modelCallId: response.payload.modelCallId,
        messages: [message, ...calls.map((call, index) => ({
            role: "tool" as const,
            callId: call.callId,
            toolId: call.toolId,
            content: JSON.stringify(settlements[index]!.result),
        }))],
    };
}

/** 模型可见的修订说明上限；超出部分明确截断。 */
const MODEL_REVISION_SUMMARY_LIMIT = 512;

function boundedRevisionSummary(value: unknown): { readonly text: string; readonly truncated: boolean } {
    const text = JSON.stringify(value) ?? "null";
    return text.length <= MODEL_REVISION_SUMMARY_LIMIT
        ? { text, truncated: false }
        : { text: `${text.slice(0, MODEL_REVISION_SUMMARY_LIMIT - 3)}...`, truncated: true };
}

function settle(
    call: ModelToolCall,
    responseSequence: number,
    events: readonly TrajectoryEvent[],
    projector: TrajectoryEventProjector,
    allEvents: readonly TrajectoryEvent[],
): { sequence: number; result: unknown } | undefined {
    if (call.toolId === "system_request_think") {
        const request = events.filter(event => event.eventType === "think_requested" && event.sequence < responseSequence).at(-1);
        if (request?.eventType !== "think_requested") throw new ModelContextSourceError("Native Think call is missing its committed request");
        const completed = events.find(event => event.eventType === "think_completed" && event.payload.requestId === request.payload.requestId);
        if (completed?.eventType !== "think_completed") return undefined;
        return { sequence: completed.sequence, result: { kind: "think_completed", output: completed.payload.output } };
    }
    const decisionEvent = events.find(event => event.eventType === "decision_received" && event.sequence > responseSequence);
    if (decisionEvent?.eventType !== "decision_received") return undefined;
    // 已接受但尚未关联领域决策的响应可能在崩溃恢复后被重新生成；只回放实际决策前最后一次响应。
    if (events.some(event => event.eventType === "model_response_received" && event.payload.stage === "decide"
        && event.sequence > responseSequence && event.sequence < decisionEvent.sequence)) return undefined;
    const decision = decisionEvent.payload.decision;
    if (decision.kind === "tool_call") {
        if (decision.action.toolId !== call.toolId) throw new ModelContextSourceError("Native call and committed action disagree");
        return settleAction(decision.action.actionId, events, projector, allEvents);
    }
    if (decision.kind === "context_lookup") {
        const request = events.find(event => event.eventType === "context_lookup_requested");
        if (request?.eventType !== "context_lookup_requested") return undefined;
        const completed = events.find(event => (event.eventType === "context_lookup_completed" || event.eventType === "context_lookup_not_found" || event.eventType === "context_lookup_failed") && event.payload.lookupId === request.payload.lookupId);
        if (completed === undefined) return undefined;
        return { sequence: completed.sequence, result: projector.project(completed).payload };
    }
    const terminal = events.find(event => ["run_waiting", "run_completed", "run_failed"].includes(event.eventType) && event.sequence > decisionEvent.sequence);
    if (["wait", "ask_user", "complete", "fail"].includes(decision.kind) && terminal === undefined) return undefined;
    // 非工具系统决策的接受确认不宣称任何外部工具执行成功。
    return { sequence: terminal?.sequence ?? decisionEvent.sequence, result: {
        kind: "decision_accepted", decisionKind: decision.kind,
        ...(terminal === undefined ? {} : { state: terminal.eventType }),
    } };
}

function settleBatch(
    calls: readonly ModelToolCall[],
    responseSequence: number,
    unitEvents: readonly TrajectoryEvent[],
    projector: TrajectoryEventProjector,
    allEvents: readonly TrajectoryEvent[],
) {
    const decisionEvent = unitEvents.find(event => event.eventType === "decision_received" && event.sequence > responseSequence);
    if (decisionEvent?.eventType !== "decision_received" || decisionEvent.payload.decision.kind !== "tool_call") return undefined;
    const firstActionId = decisionEvent.payload.decision.action.actionId;
    const batch = unitEvents.find(event => event.eventType === "decide_batch_accepted"
        && event.sequence < responseSequence && event.payload.callIds[0] === firstActionId);
    if (batch?.eventType !== "decide_batch_accepted") return undefined;
    if (unitEvents.some(event => event.eventType === "model_response_received"
        && event.sequence > responseSequence && event.sequence < decisionEvent.sequence)) return undefined;
    if (batch.payload.callIds.length !== calls.length) throw new ModelContextSourceError("Native calls and committed batch disagree");
    return batch.payload.callIds.map(actionId => settleAction(actionId, allEvents, projector, allEvents));
}

function settleAction(
    actionId: string,
    events: readonly TrajectoryEvent[],
    projector: TrajectoryEventProjector,
    allEvents: readonly TrajectoryEvent[],
) {
    const observation = events.find(event => event.eventType === "observation_recorded" && event.payload.actionId === actionId);
    if (observation?.eventType !== "observation_recorded") return undefined;
    const projected = projector.project(observation).payload as { observation: unknown };
    // 实际执行的参数与原请求差异随结果一起给出；原生调用本身保持原文。
    const started = events.find(event => event.eventType === "tool_started"
        && event.payload.actionId === actionId);
    const revision = started?.eventType === "tool_started" ? started.payload.revision : undefined;
    const programRevisions = collectProgramRevisions(
        events.filter(event => event.executionUnitId === observation.executionUnitId), allEvents,
    );
    return {
        sequence: observation.sequence,
        result: {
            actionId,
            sourceSequence: observation.sequence,
            ...(started?.eventType === "tool_started" && started.payload.toolId === "read_file"
                && readExpandableContextObservation(events, observation) !== undefined
                ? { sourceRef: `event:${observation.runId}:${observation.sequence}` }
                : {}),
            observation: projected.observation,
            ...(revision === undefined ? {} : {
                revision: {
                    reviewRef: revision.reviewRef,
                    originalInput: boundedRevisionSummary(revision.originalInput),
                    executedInput: boundedRevisionSummary(
                        started?.eventType === "tool_started" ? started.payload.input : undefined,
                    ),
                },
            }),
            ...(programRevisions.length === 0 ? {} : { programRevisions }),
        },
    };
}


/**
 * 收集程序子调用的有界修订说明。
 *
 * @remarks 程序未显式返回修订元数据时，父程序结果仍提供一次有界说明；只包含
 * 修订身份、最终参数摘要与事实引用，不展开完整输入。
 */
function collectProgramRevisions(
    unitEvents: readonly TrajectoryEvent[],
    allEvents: readonly TrajectoryEvent[],
): readonly {
    readonly actionId: string;
    readonly reviewRef: string;
    readonly finalInput: { readonly text: string; readonly truncated: boolean };
    readonly sourceSequence: number;
}[] {
    const program = unitEvents.find(event => event.eventType === "program_started");
    if (program?.eventType !== "program_started") return [];
    return allEvents
        .filter(event => event.eventType === "action_revised"
            && event.programId === program.payload.programId)
        .map(event => event.eventType === "action_revised" ? {
            actionId: event.payload.actionId,
            reviewRef: event.payload.reviewRef,
            finalInput: boundedRevisionSummary(event.payload.finalInput),
            sourceSequence: event.sequence,
        } : undefined)
        .filter((entry): entry is NonNullable<typeof entry> => entry !== undefined);
}

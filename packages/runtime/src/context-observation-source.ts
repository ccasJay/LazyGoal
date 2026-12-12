import { isRecord } from "../../contracts/src/index";
import { containsPrivateKeyText, protectedFilePath, validRelativePath } from "../../sandbox/src/index";
import type { GoalContextExpandedSource } from "../../context-retrieval/src/types";
import { parseContextSourceRef } from "../../context-retrieval/src/context-protocol";
import type { TrajectoryEvent } from "./trajectory";

/**
 * 只读取已结算、非 PTC 的工作区 read_file 观察正文。
 *
 * @remarks 不展开任意事件、审批输入、失败或未知结果、Shell 输出或 PTC 子调用。
 * 调用方必须传入同一 Goal/Run 的可见已提交事件；不重新打开工作区文件。
 * @param events - 同一 Run 在来源水位内的事实。
 * @param source - 模型提供的来源序号指向的事件。
 * @returns 可回读的已留存正文，或 undefined 表示没有可展开观察。
 * @example
 * ```ts
 * const text = readExpandableContextObservation(committed, observation);
 * ```
 */
export function readExpandableContextObservation(
    events: readonly Readonly<TrajectoryEvent>[],
    source: Readonly<TrajectoryEvent>,
): string | undefined {
    if (source.programId !== undefined || source.phase !== "executing"
        || source.actionId === undefined || source.executionUnitId === undefined
        || (source.eventType !== "observation_recorded" && source.eventType !== "tool_finished")) return undefined;
    const belongsToAction = (event: Readonly<TrajectoryEvent>) => event.goalId === source.goalId
        && event.runId === source.runId && event.phase === "executing" && event.programId === undefined
        && event.executionUnitId === source.executionUnitId && event.actionId === source.actionId;
    const finished = source.eventType === "tool_finished" ? source : events.find(event =>
        event.eventType === "tool_finished" && event.sequence < source.sequence && belongsToAction(event));
    const observed = source.eventType === "observation_recorded" ? source : events.find(event =>
        event.eventType === "observation_recorded" && event.sequence > source.sequence && belongsToAction(event));
    if (finished?.eventType !== "tool_finished" || observed?.eventType !== "observation_recorded"
        || finished.payload.actionId !== source.actionId || observed.payload.actionId !== source.actionId
        || finished.readOnly !== true || finished.payload.toolId !== "read_file"
        || finished.payload.observation.kind !== "success" || observed.payload.observation.kind !== "success") {
        return undefined;
    }
    const output = observed.payload.observation.output;
    const finishedOutput = finished.payload.observation.output;
    if (!isRecord(output) || !isRecord(finishedOutput)
        || output.path !== finishedOutput.path || output.text !== finishedOutput.text || typeof output.path !== "string" || typeof output.text !== "string"
        || output.text.length > 50_000 || containsPrivateKeyText(output.text)) return undefined;
    const path = output.path.replace(/^(?:\.\/)+/u, "");
    return validRelativePath(path, false) && !protectedFilePath(path) ? output.text : undefined;
}

/**
 * 核对分页事件结果是否确实来自已提交的可回读观察；不以引用或摘要代替内容。
 *
 * @param result - 已通过结构、分页和来源范围校验的展开结果。
 * @param events - 引用 Run 在查询时的可见已提交事实。
 * @returns 原始事件身份、内容范围及正文切片是否都一致。
 * @example
 * ```ts
 * const ok = matchesExpandedContextObservation(result, committed);
 * ```
 */
export function matchesExpandedContextObservation(
    result: GoalContextExpandedSource,
    events: readonly Readonly<TrajectoryEvent>[],
): boolean {
    const ref = parseContextSourceRef(result.sourceRef);
    if (ref.kind !== "event") return false;
    const event = events.find(item => item.runId === ref.runId && item.sequence === ref.sequence);
    if (event === undefined || result.metadata?.eventId !== event.eventId
        || result.metadata?.eventType !== event.eventType) return false;
    const content = readExpandableContextObservation(events, event);
    if (content === undefined || result.totalLength !== content.length) return false;
    const end = result.nextOffset ?? result.totalLength;
    return end >= result.content.length && content.slice(end - result.content.length, end) === result.content;
}

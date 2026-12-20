import { isRecord } from "../../contracts/src/index";
import { parseNodeTestInvocation, readNodeTestResult } from "../../runtime/src/index";
import type { TrajectoryEvent } from "../../runtime/src/index";
import type { ModelCompactionEvidence } from "../../model-view/src/index";

const MAX_FILE_CHANGES = 24;
const MAX_CHECKS = 8;
const MAX_FAILURES = 8;
const MAX_DETAIL_LENGTH = 512;

/**
 * 从已提交轨迹派生压缩前的工作证据。
 *
 * @remarks
 * 仅使用工具记录的文件版本、实际测试结果和失败。后续变更使先前检查标记为过时，
 * 原始证据仍可按 Run 与序号定位。输出有界，不写入独立存储。
 *
 * @param source - 压缩来源 Run 的已提交事件，按序排列。
 * @param cutoff - 压缩切换事件的序号。
 * @param later - 来源 Run 结束后当前 Run 已提交的事件。
 * @returns 最近的文件变更、检查和失败证据。
 * @example
 * ```ts
 * const evidence = projectCompactionEvidence(events, 42, []);
 * ```
 */
export function projectCompactionEvidence(
    source: readonly TrajectoryEvent[],
    cutoff: number,
    later: readonly TrajectoryEvent[],
): readonly ModelCompactionEvidence[] {
    const started = new Map<string, Extract<TrajectoryEvent, { eventType: "tool_started" }>>();
    const files = new Map<string, ModelCompactionEvidence>();
    const checks: Extract<ModelCompactionEvidence, { kind: "check" }>[] = [];
    const failures: ModelCompactionEvidence[] = [];
    const ordered: ModelCompactionEvidence[] = [];
    let lastChange = -1;
    for (const [index, event] of [...source, ...later].entries()) {
        if (event.eventType === "tool_finished" && (event.fileChanges?.length ?? 0) > 0) lastChange = index;
    }
    for (let index = 0; index < source.length; index++) {
        const event = source[index]!;
        if (event.sequence >= cutoff) break;
        if (event.eventType === "tool_started") {
            started.set(event.payload.actionId, event);
            continue;
        }
        if (event.eventType !== "tool_finished") continue;
        const sourceRef = `event:${event.runId}:${event.sequence}`;
        for (const change of event.fileChanges ?? []) {
            const evidence: ModelCompactionEvidence = { kind: "file_change", sourceRef, ...change };
            files.delete(change.path);
            files.set(change.path, evidence);
        }
        const observation = event.payload.observation;
        const start = started.get(event.payload.actionId);
        const command = start?.payload.toolId === "bash" && isRecord(start.payload.input)
            && typeof start.payload.input.command === "string" ? start.payload.input.command : undefined;
        if (command !== undefined && parseNodeTestInvocation(command) !== undefined) {
            const result = readNodeTestResult(observation);
            if (result !== undefined) {
                const counts = result.counts === null ? undefined : {
                    tests: result.counts.tests, passed: result.counts.passed, failed: result.counts.failed,
                };
                checks.push({
                    kind: "check", sourceRef, command: command.slice(0, MAX_DETAIL_LENGTH),
                    exitCode: result.exitCode, ...(counts === undefined ? {} : { counts }),
                    workspaceStamp: result.stamp, laterChange: lastChange > index,
                });
            }
        }
        if (observation.kind === "failure") {
            failures.push({
                kind: "failure", sourceRef, toolId: event.payload.toolId,
                code: observation.code, message: observation.message.slice(0, MAX_DETAIL_LENGTH),
            });
        }
    }
    for (const event of [...source.filter(event => event.sequence >= cutoff), ...later]) {
        if (event.eventType !== "tool_finished") continue;
        for (const change of event.fileChanges ?? []) files.delete(change.path);
    }
    ordered.push(...[...files.values()].slice(-MAX_FILE_CHANGES));
    ordered.push(...checks.slice(-MAX_CHECKS), ...failures.slice(-MAX_FAILURES));
    return Object.freeze(ordered);
}

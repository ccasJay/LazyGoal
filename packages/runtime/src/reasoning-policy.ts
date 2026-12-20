import { MODEL_OUTPUT_TRUNCATED, type RuntimeFeedback } from "./runtime-feedback";
import type { TrajectoryEvent } from "./trajectory";
import type { GoalModelSelection } from "./domain";

type Effort = NonNullable<GoalModelSelection["reasoningEffort"]>;
const levels: readonly Effort[] = ["low", "medium", "high", "xhigh", "max"];

/** 仅返回用户所选档位以下且连接支持的推理档位，由高到低。降档不关闭推理。 */
export function lowerReasoningEfforts(selection: GoalModelSelection | undefined): readonly Effort[] {
    if (!selection || selection.reasoningPolicy === "fixed") return [];
    const { reasoningEffort, reasoningEfforts } = selection;
    if (!reasoningEffort || reasoningEffort === "none" || !reasoningEfforts) return [];
    return levels.slice(0, levels.indexOf(reasoningEffort)).filter(level => reasoningEfforts.includes(level)).reverse();
}

/**
 * 根据一次模型反馈更新当前推理降档幅度。
 *
 * @remarks 只有 Decide 的纯推理截断增加降档幅度。工具参数截断和其它错误保留当前档位。
 * @param reduction - 已由当前 Run 确认的降档幅度。
 * @param feedback - 已提交的模型阶段反馈。
 * @param limit - 本次模型可下降的档数，降至最低档后不再累积。
 * @returns 相对用户所选档位的降档幅度。
 * @example
 * ```ts
 * const next = reasoningReductionAfterFeedback(0, feedback);
 * ```
 */
export function reasoningReductionAfterFeedback(
    reduction: number, feedback: RuntimeFeedback, limit = levels.length - 1,
): number {
    return feedback.stage === "decide" && feedback.code === MODEL_OUTPUT_TRUNCATED
        && feedback.issues.some(issue => issue.code === "output_limit_reasoning_only")
        ? Math.min(limit, reduction + 1)
        : reduction;
}

interface ToolResults {
    readonly batches: Map<string, { remaining: Set<string>; failed: boolean }>;
    readonly settled: Set<string>;
}

function registerBatch(results: ToolResults, actionIds: readonly string[]): void {
    const batch = { remaining: new Set(actionIds), failed: false };
    for (const actionId of batch.remaining) results.batches.set(actionId, batch);
}

function settleTool(
    results: ToolResults,
    actionId: string,
    succeeded: boolean,
): "success" | "failure" | undefined {
    if (results.settled.has(actionId)) return undefined;
    results.settled.add(actionId);
    const batch = results.batches.get(actionId);
    if (batch === undefined) return succeeded ? "success" : "failure";
    results.batches.delete(actionId);
    batch.remaining.delete(actionId);
    batch.failed ||= !succeeded;
    if (!succeeded) return "failure";
    if (batch.remaining.size > 0 || batch.failed) return undefined;
    return "success";
}

/**
 * 从当前 Run 已提交的轨迹推导下一次决定的推理降档幅度。
 *
 * @remarks 每四次连续成功的工具决定恢复一档。一次模型批次的全部工具成功后计一次，
 * 任一工具失败或模型反馈均重置恢复计数。恢复时从提交事实重建该策略。
 * @param events - 当前 Run 的已提交轨迹事件。
 * @param limit - 用户选择与连接能力共同允许的最大降幅。
 * @returns 相对用户选择档位的降档幅度。
 * @example
 * ```ts
 * const reduction = reasoningReduction(index.events.values());
 * ```
 */
export function reasoningReduction(
    events: Iterable<Readonly<TrajectoryEvent>>, limit = levels.length - 1,
): number {
    let reduction = 0;
    let successfulDecisions = 0;
    const toolResults: ToolResults = { batches: new Map(), settled: new Set() };
    const ordered = [...events].sort((a, b) => a.sequence - b.sequence);
    for (const event of ordered) {
        if (event.eventType === "model_repair_feedback_recorded" && event.payload.stage === "decide") {
            successfulDecisions = 0;
            reduction = reasoningReductionAfterFeedback(reduction, event.payload.feedback, limit);
            continue;
        }
        if (event.eventType === "decide_batch_accepted") {
            registerBatch(toolResults, event.payload.callIds);
            continue;
        }
        if (event.eventType !== "tool_finished") continue;
        const { actionId, observation } = event.payload;
        const outcome = settleTool(toolResults, actionId, observation.kind === "success");
        if (outcome === undefined) continue;
        successfulDecisions = outcome === "success" ? successfulDecisions + 1 : 0;
        if (successfulDecisions === 4) {
            reduction = Math.max(0, reduction - 1);
            successfulDecisions = 0;
        }
    }
    return reduction;
}

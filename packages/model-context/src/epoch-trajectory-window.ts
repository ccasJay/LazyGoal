import type { ModelInputEstimator } from "../../context-budget/src/index";
import type { NativeModelExchange } from "../../model-view/src/index";
import type { CompletedRunRecord, Goal } from "../../runtime/src/domain";

/**
 * 归属于当前 Epoch 窗口的一个已归档 Run 轨迹读取切片。
 *
 * @example
 * ```ts
 * const slice: EpochPriorRunSlice = {
 *     runId: "run-1",
 *     committedThroughSequence: 12,
 *     excludedFactSequences: [],
 *     minSequence: 0,
 * };
 * ```
 */
export interface EpochPriorRunSlice {
    /** 已归档 Run 的稳定标识。 */
    readonly runId: string;
    /** 该归档 Run 的已提交水位上限。 */
    readonly committedThroughSequence: number;
    /** 该归档 Run 中需要排除的放弃事实序号。 */
    readonly excludedFactSequences: readonly number[];
    /** 当前 Epoch 在该 Run 内的最小可见事件序号（含）。 */
    readonly minSequence: number;
}

function toPriorRunSlice(
    record: CompletedRunRecord,
    minSequence: number,
): EpochPriorRunSlice {
    return Object.freeze({
        runId: record.runId,
        committedThroughSequence: record.committedThroughSequence,
        excludedFactSequences: record.excludedFactSequences ?? [],
        minSequence,
    });
}

function collectArchivedSlices(
    records: readonly CompletedRunRecord[],
    firstMinSequence: number,
): readonly EpochPriorRunSlice[] {
    const slices: EpochPriorRunSlice[] = [];
    for (let index = 0; index < records.length; index += 1) {
        const record = records[index]!;
        const minSequence = index === 0 ? firstMinSequence : 0;
        if (record.committedThroughSequence <= 0 || minSequence > record.committedThroughSequence) {
            continue;
        }
        slices.push(toPriorRunSlice(record, minSequence));
    }
    return Object.freeze(slices);
}

function resolveEpochOriginRunId(goal: Goal): string {
    const epoch = goal.state.run.contextEpoch;
    return epoch.originRunId ?? epoch.compactionSourceRunId ?? goal.state.run.id;
}

/**
 * 解析当前 Epoch 窗口内需要纳入的前序归档 Run 轨迹切片。
 *
 * @remarks
 * - `number === 0` 时纳入全部有已提交事实的归档 Run（`minSequence = 0`）。
 * - `number > 0` 且原点位于当前 Run 时返回空数组，彻底切断更早 Run 的旧工具轨迹。
 * - `number > 0` 且原点位于某一归档 Run 时，仅纳入该原点 Run（从 `originOpenedAtSequence` 起）
 *   及其之后归档的 Run。
 *
 * @param goal - 当前完整 Goal 快照。
 * @returns 按执行时间顺序排列的归档 Run 切片列表。
 * @example
 * ```ts
 * const slices = resolveEpochPriorRunSlices(goal);
 * ```
 */
export function resolveEpochPriorRunSlices(
    goal: Goal,
): readonly EpochPriorRunSlice[] {
    const completed = goal.state.completedRuns ?? [];
    if (completed.length === 0) return [];
    const epoch = goal.state.run.contextEpoch;
    if (epoch.number === 0) return collectArchivedSlices(completed, 0);

    const originRunId = resolveEpochOriginRunId(goal);
    if (originRunId === goal.state.run.id) return [];

    const originIndex = completed.findIndex((record) => record.runId === originRunId);
    if (originIndex < 0) return [];
    return collectArchivedSlices(completed.slice(originIndex), epoch.originOpenedAtSequence ?? 0);
}

/**
 * 在给定剩余历史预算内，从最新向最旧连续保留前序 Run 的原生交换后缀。
 *
 * @remarks
 * 保持原始执行顺序返回；遇到首个超出剩余预算的交换即停止，保证前缀连续性且不饿死当前 Run。
 *
 * @param exchanges - 按执行顺序排列的前序 Run 原生交换。
 * @param estimator - 与当前预算策略一致的计量器。
 * @param budget - 可分配给前序 Run 交换的剩余历史预算。
 * @returns 预算内保留的冻结交换列表。
 * @example
 * ```ts
 * const kept = selectPriorRunExchangesForBudget(exchanges, policy.estimator, 50_000);
 * ```
 */
export function selectPriorRunExchangesForBudget(
    exchanges: readonly NativeModelExchange[],
    estimator: ModelInputEstimator,
    budget: number,
): readonly NativeModelExchange[] {
    if (exchanges.length === 0 || budget <= 0) return [];
    let used = 0;
    let startIndex = exchanges.length;
    for (let index = exchanges.length - 1; index >= 0; index -= 1) {
        const size = estimator.estimate(exchanges[index]!);
        if (used + size > budget) break;
        used += size;
        startIndex = index;
    }
    return Object.freeze(exchanges.slice(startIndex));
}

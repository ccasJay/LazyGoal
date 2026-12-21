import type { Goal } from "../../runtime/src/domain";
import type { GoalStore } from "../../runtime/src/goal-store";
import type {
    MetricsStore,
    ModelCallFinishedMetricRecord,
    ModelCallStartedMetricRecord,
    ModelCallMetricsCoverageStore,
    ModelCallMetricsGap,
    ModelCallMetricsRecorder,
    ModelCallMetricRecord,
} from "../../runtime/src/model-call-metrics";
import type {
    MetricsCoverage,
    RunSessionMetrics,
    SessionMetricsContextCapacity,
    SessionMetricsSnapshot,
} from "../../web-contracts/src/index";

export type {
    MetricsCoverage,
    RunSessionMetrics,
    SessionMetricsContextCapacity,
    SessionMetricsSnapshot,
};

/**
 * 实时指标订阅中的快照或可恢复读取错误。
 *
 * @example
 * ```ts
 * const update: SessionMetricsWatchEvent = { kind: "snapshot", snapshot };
 * ```
 */
export type SessionMetricsWatchEvent =
    | { readonly kind: "snapshot"; readonly snapshot: SessionMetricsSnapshot }
    | { readonly kind: "error"; readonly error: unknown };

interface SettledContextUsageRecord {
    readonly modelId: string;
    readonly inputTokens: number;
    readonly outputTokens: number;
    readonly estimated: boolean;
}

type RunContextUsageOutcome =
    | ({ readonly kind: "settled" } & SettledContextUsageRecord)
    | { readonly kind: "unavailable" }
    | { readonly kind: "none" };

/**
 * 阈值压缩读取的当前 Run 严格已结算工作窗口占用。
 *
 * @example
 * ```ts
 * const occupancy = await service.readSettledContextOccupancy("goal-1");
 * ```
 */
export interface SettledContextOccupancy {
    /** 当前 Run 最近一次已结算成功调用的输入与输出 token 总和。 */
    readonly occupiedTokens: number;
    /** 当前工作窗口容量基数（Token）。 */
    readonly capacityTokens: number;
    /** 自动阈值压缩百分比。 */
    readonly thresholdPercent: number;
    /** 容量基数来源：模型标称窗口或用户配置。 */
    readonly source: "model" | "configured";
    /** 占用是否来自本地估算而不是供应商上报。 */
    readonly estimated: boolean;
}

interface RunProjection {
    readonly runId: string;
    readonly metrics: RunSessionMetrics;
    readonly strictContextUsage: SettledContextUsageRecord | null;
    readonly settledContextUsage: RunContextUsageOutcome;
    readonly throughputOutputTokens: number;
    readonly requestDurationMs: number;
}

/**
 * 计算 Goal 工作窗口容量的宿主回调。
 *
 * @remarks
 * 由 Composition Root 提供，以便指标投影与发送前校验共用同一套容量判定；
 * 容量解析不依赖模型调用是否已结算。无法确定容量时返回 `undefined`，投影将
 * `contextCapacity` 设为 `null`；已知容量仍会显示，即使当前用量不可用。
 *
 * @example
 * ```ts
 * const resolve: SessionMetricsContextCapacityResolver = (goal) =>
 *     resolveEpochCapacity({ modelContextWindowTokens: goal.state.modelSelection.contextWindowTokens });
 * ```
 */
export type SessionMetricsContextCapacityResolver = (goal: Goal) => {
    readonly capacityTokens: number;
    readonly thresholdPercent: number;
    readonly source: "model" | "configured";
} | undefined;

/**
 * 会话指标查询服务。
 *
 * @remarks
 * 每次读取都以 GoalStore 的最新快照提供 Run 与 Step 权威，再从独立指标
 * Store 读取事实并重新归约；本服务不缓存累计值，也不修改 Goal。
 *
 * @example
 * ```ts
 * const service = new SessionMetricsService(goalStore, metricsStore);
 * const snapshot = await service.read("goal-1");
 * ```
 */
export class SessionMetricsService implements ModelCallMetricsRecorder {
    private readonly activeCalls = new Set<string>();
    private readonly externalActiveCalls = new Map<string, Set<string>>();
    private readonly processGaps = new Map<string, Map<string, ModelCallMetricsGap>>();
    private readonly revisions = new Map<string, number>();
    private readonly waiters = new Map<string, Set<() => void>>();
    /**
     * @param goals - 当前及已完成 Goal 快照的读取边界。
     * @param metrics - 每个 Goal/Run 调用事实的读取边界。
     * @param coverageStore - 历史覆盖与缺口标记的读取边界。
     * @param resolveCapacity - 可选的 Goal 工作窗口容量解析；省略时 Context 占用始终不可用。
     */
    constructor(
        private readonly goals: Pick<GoalStore, "restore">,
        private readonly metrics: MetricsStore,
        private readonly coverageStore: ModelCallMetricsCoverageStore,
        private readonly resolveCapacity?: SessionMetricsContextCapacityResolver,
    ) {}

    /**
     * 为新建 Goal 持久化完整采集起点。
     *
     * @param goalId - 新 Goal 的稳定标识。
     * @returns 标记持久化后 resolve；已有标记不会被覆盖。
     * @throws 覆盖标记写入失败时 reject。
     */
    async initializeNewGoal(goalId: string): Promise<void> {
        await this.coverageStore.initializeGoal(goalId, true);
        this.signalChange(goalId);
    }

    /**
     * 为首次恢复的 Goal 建立保守的历史覆盖状态。
     *
     * @remarks
     * 已存在的标记不会被覆盖；旧 Goal 缺少标记时会记录为历史未覆盖。调用方
     * 可捕获该方法的存储错误并继续恢复，后续指标查询会再次尝试。
     *
     * @param goalId - 正在恢复的 Goal 标识。
     * @throws 覆盖标记写入失败时 reject。
     */
    async initializeExistingGoal(goalId: string): Promise<void> {
        await this.coverageStore.initializeGoal(goalId, false);
        this.signalChange(goalId);
    }

    /**
     * 将一次模型调用事实写入 Store 并通知当前订阅者。
     *
     * @remarks
     * 开始事实在写入前进入当前进程的活动集合，避免查询把正在进行的调用误报
     * 为缺失用量。追加失败会尽力持久化缺口并保留进程内缺口状态，然后 reject；
     * Agent 会隔离该错误，不影响 Goal 执行。
     *
     * @param fact - 调用开始或结束事实。
     * @throws 指标事实写入失败；缺口标记失败也不覆盖原始写入错误。
     */
    async record(fact: ModelCallMetricRecord): Promise<void> {
        const key = callKey(fact.goalId, fact.runId, fact.callId);
        if (fact.recordType === "call_started") this.activeCalls.add(key);
        try {
            await this.metrics.append(fact);
        } catch (error) {
            if (fact.recordType === "call_finished") this.activeCalls.delete(key);
            this.rememberGap(fact);
            try {
                await this.coverageStore.recordGap({
                    goalId: fact.goalId,
                    runId: fact.runId,
                    callId: fact.callId,
                });
            } catch {
                // 进程内缺口仍用于当前查询；持久化失败后重启将无法获知该缺口。
            }
            this.signalChange(fact.goalId);
            throw error;
        }
        if (fact.recordType === "call_finished") this.activeCalls.delete(key);
        this.signalChange(fact.goalId);
    }

    /**
     * 在 Goal 快照成功提交后唤醒订阅者重新读取。
     *
     * @param goalId - 已保存快照所属的 Goal。
     */
    notifyGoalSaved(goalId: string): void {
        this.signalChange(goalId);
    }

    /**
     * 注册外部 Worker 进程刚发起的活跃模型调用并唤醒订阅者。
     *
     * @remarks
     * 用于主进程与独立 Worker 进程之间的只读指标同步，避免进行中的调用在
     * 主进程读盘时被误判为缺失用量。
     *
     * @param goalId - 所属 Goal 标识。
     * @param runId - 所属 Run 标识。
     * @param callId - 模型调用标识。
     * @example
     * ```ts
     * service.notifyModelCallStarted("goal-1", "run-1", "call-1");
     * ```
     */
    notifyModelCallStarted(goalId: string, runId: string, callId: string): void {
        let active = this.externalActiveCalls.get(goalId);
        if (active === undefined) {
            active = new Set<string>();
            this.externalActiveCalls.set(goalId, active);
        }
        active.add(callKey(goalId, runId, callId));
        this.signalChange(goalId);
    }

    /**
     * 移除外部 Worker 进程已结束的模型调用活跃标记并唤醒订阅者重新读盘。
     *
     * @param goalId - 所属 Goal 标识。
     * @param runId - 所属 Run 标识。
     * @param callId - 模型调用标识。
     * @example
     * ```ts
     * service.notifyModelCallFinished("goal-1", "run-1", "call-1");
     * ```
     */
    notifyModelCallFinished(goalId: string, runId: string, callId: string): void {
        const active = this.externalActiveCalls.get(goalId);
        if (active !== undefined && active.delete(callKey(goalId, runId, callId)) && active.size === 0) {
            this.externalActiveCalls.delete(goalId);
        }
        this.signalChange(goalId);
    }

    /**
     * 清理指定 Goal 在外部 Worker 中残留的所有活跃调用标记并唤醒订阅者。
     *
     * @remarks
     * 当 Worker 退出或 Run 终态释放时调用，确保异常崩溃遗留的未结束调用恢复计入
     * `missingCalls`。不存在外部活跃调用时不触发额外刷新。
     *
     * @param goalId - 所属 Goal 标识。
     * @example
     * ```ts
     * service.clearExternalActiveCalls("goal-1");
     * ```
     */
    clearExternalActiveCalls(goalId: string): void {
        if (this.externalActiveCalls.delete(goalId)) {
            this.signalChange(goalId);
        }
    }

    /**
     * 读取当前 Run 用于自动阈值压缩判定的严格已结算上下文占用。
     *
     * @remarks
     * 仅检验当前 `goal.state.run.id` 的最后一条模型调用记录：当该调用已成功结算、
     * 属于当前模型选型且容量可解析时返回精确 token 占用；调用进行中、失败/取消、
     * 用量不可用、模型不匹配或当前 Run 尚无调用时一律返回 `null`，绝不回退到更早步骤
     * 或历史 Run。
     *
     * @param goalId - Session 的稳定标识。
     * @returns 严格已结算的占用与容量信息；不满足严格条件时返回 `null`。
     * @example
     * ```ts
     * const occupancy = await service.readSettledContextOccupancy("goal-1");
     * ```
     */
    async readSettledContextOccupancy(goalId: string): Promise<SettledContextOccupancy | null> {
        const goal = await this.goals.restore(goalId);
        if (goal === undefined || this.resolveCapacity === undefined) return null;
        const capacity = this.resolveCapacity(goal);
        if (capacity === undefined) return null;
        const runId = goal.state.run.id;
        const [records, runGaps] = await Promise.all([
            this.metrics.read({ goalId: goal.id, runId }),
            this.readRunGaps(goal.id, runId),
        ]);
        const calls = collectRunCalls(goal.id, runId, records, runGaps);
        const strictUsage = extractSettledUsage([...calls.values()].at(-1));
        if (strictUsage === null || strictUsage.modelId !== goal.state.modelSelection?.modelId) {
            return null;
        }
        return Object.freeze({
            occupiedTokens: sumSafe(
                [strictUsage.inputTokens, strictUsage.outputTokens],
                "latest context usage",
            ),
            capacityTokens: capacity.capacityTokens,
            thresholdPercent: capacity.thresholdPercent,
            source: capacity.source,
            estimated: strictUsage.estimated,
        });
    }

    private async readRunGaps(goalId: string, runId: string): Promise<readonly ModelCallMetricsGap[]> {
        const coverage = await this.coverageStore.readCoverage(goalId);
        const storedGaps = coverage === undefined ? [] : coverage.gaps;
        const localGaps = this.processGaps.get(goalId);
        const combined = localGaps === undefined ? storedGaps : [...storedGaps, ...localGaps.values()];
        return combined.filter((gap) => gap.runId === runId);
    }

    /**
     * 读取一个 Goal 的会话汇总与逐 Run 指标。
     *
     * @param goalId - Session 的稳定标识。
     * @returns 指标快照；Goal 不存在时返回 `undefined`。
     * @throws Goal 快照或指标读取失败、事实身份矛盾、重复 Run ID 或安全整数溢出时抛出错误。
     */
    async read(goalId: string): Promise<SessionMetricsSnapshot | undefined> {
        const goal = await this.goals.restore(goalId);
        if (goal === undefined) return undefined;

        let coverage = await this.coverageStore.readCoverage(goal.id);
        if (coverage === undefined) {
            await this.coverageStore.initializeGoal(goal.id, false);
            coverage = await this.coverageStore.readCoverage(goal.id);
        }
        const gaps = [
            ...(coverage?.gaps ?? []),
            ...(this.processGaps.get(goal.id)?.values() ?? []),
        ];
        const allGaps = new Map(gaps.map((gap) => [callKey(gap.goalId, gap.runId, gap.callId), gap]));

        const externalActive = this.externalActiveCalls.get(goal.id);
        const activeForGoal = this.mergedActiveCalls(externalActive);
        const runs = this.runsFor(goal);
        const projections = await Promise.all(runs.map(async ({ runId, stepCount }) => {
            const records = await this.metrics.read({ goalId: goal.id, runId });
            const runGaps = [...allGaps.values()].filter((gap) => gap.runId === runId);
            return projectRunMetrics(
                goal.id,
                runId,
                stepCount,
                records,
                runGaps,
                activeForGoal,
                coverage?.historyCovered ?? false,
            );
        }));
        const runMetrics = projections.map(({ metrics }) => metrics);
        const reportedCalls = sumSafe(runMetrics.map((run) => run.reportedCalls), "reportedCalls");
        const missingCalls = sumSafe(runMetrics.map((run) => run.missingCalls), "missingCalls");
        const reportedRuns = runMetrics.filter((run) => run.inputTokens !== null);
        const inputTokens = reportedRuns.length === 0
            ? null
            : sumSafe(reportedRuns.map((run) => run.inputTokens!), "inputTokens");
        const outputTokens = reportedRuns.length === 0
            ? null
            : sumSafe(reportedRuns.map((run) => run.outputTokens!), "outputTokens");
        const totalCalls = sumSafe(runMetrics.map((run) => run.reportedCalls + run.missingCalls), "callCount");
        const cacheCandidates = sumSafe(runMetrics.map((run) => run.cacheMeasuredCalls), "cacheMeasuredCalls");
        const throughputCandidates = sumSafe(runMetrics.map((run) => run.throughputMeasuredCalls), "throughputMeasuredCalls");
        const cacheMeasuredInputTokens = sumOptional(runMetrics.map((run) => run.cacheMeasuredInputTokens ?? 0));
        const cachedInputTokens = sumOptional(runMetrics.map((run) => run.cachedInputTokens ?? 0));
        const hasCacheMeasurement = cacheCandidates > 0
            && cacheMeasuredInputTokens !== undefined && cachedInputTokens !== undefined;
        const cacheMeasuredCalls = hasCacheMeasurement ? cacheCandidates : 0;
        const cacheExcludedCalls = totalCalls - cacheMeasuredCalls;
        const cacheHitRate = hasCacheMeasurement ? safeRatio(cachedInputTokens, cacheMeasuredInputTokens) : null;
        const throughputOutputTokens = sumOptional(projections.map((projection) => projection.throughputOutputTokens));
        const requestDurationMs = sumFinite(projections.map((projection) => projection.requestDurationMs));
        const throughputAggregateValid = throughputOutputTokens !== undefined && requestDurationMs !== undefined;
        const throughputMeasuredCalls = throughputAggregateValid ? throughputCandidates : 0;
        const throughputExcludedCalls = throughputAggregateValid ? totalCalls - throughputCandidates : totalCalls;
        const tokensPerSecond = !throughputAggregateValid || throughputCandidates === 0
            ? null
            : safeRatio(throughputOutputTokens, requestDurationMs / 1000);
        const capacity = this.resolveCapacity?.(goal);
        const workingModelId = goal.state.modelSelection?.modelId;
        const displayUsage = capacity === undefined || workingModelId === undefined
            ? null
            : selectDisplayContextUsage(
                projections,
                workingModelId,
                resolveDisplayEpochBoundary(goal),
            );
        const contextUsage = capacity === undefined || displayUsage === null
            ? null
            : Object.freeze({
                usedPercent: Math.min(1, sumSafe(
                    [displayUsage.inputTokens, displayUsage.outputTokens],
                    "latest context usage",
                ) / capacity.capacityTokens),
                capacityTokens: capacity.capacityTokens,
                source: capacity.source,
                estimated: displayUsage.estimated,
            });
        const contextCapacity: SessionMetricsContextCapacity | null = capacity === undefined
            ? null
            : Object.freeze({
                capacityTokens: capacity.capacityTokens,
                source: capacity.source,
            });

        return Object.freeze({
            goalId: goal.id,
            roundCount: runMetrics.filter((run) => run.stepCount > 0).length,
            stepCount: sumSafe(runMetrics.map((run) => run.stepCount), "stepCount"),
            reportedCalls,
            missingCalls,
            inputTokens,
            outputTokens,
            ...generationTotals(inputTokens, outputTokens, reportedRuns.map(run => run.reasoningTokens)),
            coverage: coverageOf(reportedCalls, missingCalls, coverage?.historyCovered ?? false, allGaps.size > 0),
            cacheMeasuredCalls,
            cacheExcludedCalls,
            cachedInputTokens: hasCacheMeasurement ? cachedInputTokens : null,
            cacheMeasuredInputTokens: hasCacheMeasurement ? cacheMeasuredInputTokens : null,
            cacheHitRate,
            throughputMeasuredCalls,
            throughputExcludedCalls,
            tokensPerSecond,
            contextCapacity,
            contextUsage,
            runs: Object.freeze(runMetrics),
        });
    }

    /**
     * 订阅 Goal 的初始快照与后续变化。
     *
     * @remarks
     * 在读取首份快照前注册更新监听器；读取期间发生变化会在首份快照后触发再次
     * 读取。后续读取错误以 `error` 事件发送，新的通知仍可恢复订阅。提前关闭
     * AsyncIterator 会移除监听和等待回调；HTTP 宿主可传入请求 AbortSignal，
     * 客户端断开时立即结束等待。
     *
     * @param goalId - 需要订阅的 Goal 标识。
     * @param signal - 可选的订阅取消信号。
     * @returns 快照更新或读取错误事件；Goal 不存在时结束且不产生快照。
     * @example
     * ```ts
     * for await (const update of service.watch("goal-1")) {
     *     if (update.kind === "snapshot") render(update.snapshot);
     * }
     * ```
     */
    async *watch(goalId: string, signal?: AbortSignal): AsyncGenerator<SessionMetricsWatchEvent> {
        const initialRevision = this.revisions.get(goalId) ?? 0;
        let cancelWait: (() => void) | undefined;
        const waiters = this.waiters.get(goalId) ?? new Set<() => void>();
        this.waiters.set(goalId, waiters);
        try {
            if (signal?.aborted) return;
            let initial: SessionMetricsSnapshot | undefined;
            try {
                initial = await this.read(goalId);
            } catch (error) {
                yield { kind: "error", error };
                return;
            }
            if (initial === undefined || signal?.aborted) return;
            yield { kind: "snapshot", snapshot: initial };

            let observedRevision = initialRevision;
            while (true) {
                const currentRevision = this.revisions.get(goalId) ?? 0;
                if (currentRevision <= observedRevision) {
                    const wait = this.waitForChange(goalId, signal);
                    cancelWait = wait.cancel;
                    await wait.promise;
                    cancelWait = undefined;
                }
                if (signal?.aborted) return;
                observedRevision = this.revisions.get(goalId) ?? observedRevision;
                try {
                    const snapshot = await this.read(goalId);
                    if (snapshot === undefined) return;
                    yield { kind: "snapshot", snapshot };
                } catch (error) {
                    yield { kind: "error", error };
                }
            }
        } finally {
            cancelWait?.();
            if (waiters.size === 0) this.waiters.delete(goalId);
        }
    }

    private waitForChange(
        goalId: string,
        signal?: AbortSignal,
    ): { readonly promise: Promise<void>; readonly cancel: () => void } {
        let resolve!: () => void;
        const promise = new Promise<void>((done) => { resolve = done; });
        const waiters = this.waiters.get(goalId)!;
        const wake = () => {
            waiters.delete(wake);
            signal?.removeEventListener("abort", wake);
            resolve();
        };
        waiters.add(wake);
        if (signal?.aborted) wake();
        else signal?.addEventListener("abort", wake, { once: true });
        return {
            promise,
            cancel: () => {
                waiters.delete(wake);
                signal?.removeEventListener("abort", wake);
            },
        };
    }

    private signalChange(goalId: string): void {
        this.revisions.set(goalId, (this.revisions.get(goalId) ?? 0) + 1);
        for (const wake of [...(this.waiters.get(goalId) ?? [])]) wake();
    }

    private rememberGap(fact: ModelCallMetricRecord): void {
        const gapsForGoal = this.processGaps.get(fact.goalId) ?? new Map<string, ModelCallMetricsGap>();
        const gap = { goalId: fact.goalId, runId: fact.runId, callId: fact.callId };
        gapsForGoal.set(callKey(gap.goalId, gap.runId, gap.callId), gap);
        this.processGaps.set(fact.goalId, gapsForGoal);
    }

    private mergedActiveCalls(externalActive: ReadonlySet<string> | undefined): ReadonlySet<string> {
        if (externalActive === undefined || externalActive.size === 0) return this.activeCalls;
        if (this.activeCalls.size === 0) return externalActive;
        const combined = new Set(this.activeCalls);
        for (const key of externalActive) combined.add(key);
        return combined;
    }

    private runsFor(goal: Goal): readonly { readonly runId: string; readonly stepCount: number }[] {
        const runs = [
            ...(goal.state.completedRuns ?? []).map((run) => ({ runId: run.runId, stepCount: run.stepCount })),
            { runId: goal.state.run.id, stepCount: goal.state.run.stepCount },
        ];
        const ids = new Set<string>();
        for (const run of runs) {
            if (ids.has(run.runId)) {
                throw new SessionMetricsProjectionError(`Duplicate Run ID in Goal snapshot: ${run.runId}`);
            }
            ids.add(run.runId);
        }
        return runs;
    }
}

/**
 * 调用事实不能构成一致指标投影时抛出的错误。
 *
 * @example
 * ```ts
 * try {
 *     await service.read("goal-1");
 * } catch (error) {
 *     if (error instanceof SessionMetricsProjectionError) console.error(error.code);
 * }
 * ```
 */
export class SessionMetricsProjectionError extends Error {
    readonly code = "SESSION_METRICS_PROJECTION_ERROR" as const;

    constructor(message: string) {
        super(message);
        this.name = "SessionMetricsProjectionError";
    }
}

interface IndexedRunCall {
    started?: { readonly serialized: string; readonly record: ModelCallStartedMetricRecord };
    finished?: { readonly serialized: string; readonly record: ModelCallFinishedMetricRecord };
}

function recordRunCallFact(
    calls: Map<string, IndexedRunCall>,
    goalId: string,
    runId: string,
    record: ModelCallMetricRecord,
): void {
    if (record.goalId !== goalId || record.runId !== runId) {
        throw new SessionMetricsProjectionError(
            `Metric fact identity mismatch for Goal ${goalId} Run ${runId}`,
        );
    }
    const call = calls.get(record.callId) ?? {};
    const serialized = JSON.stringify(record);
    if (record.recordType === "call_started") {
        if (call.started !== undefined && call.started.serialized !== serialized) {
            throw new SessionMetricsProjectionError(`Conflicting start facts for call ${record.callId}`);
        }
        call.started = { serialized, record };
    } else {
        if (call.finished !== undefined && call.finished.serialized !== serialized) {
            throw new SessionMetricsProjectionError(`Conflicting finish facts for call ${record.callId}`);
        }
        call.finished = { serialized, record };
    }
    calls.set(record.callId, call);
}

function collectRunCalls(
    goalId: string,
    runId: string,
    records: readonly ModelCallMetricRecord[],
    gaps: readonly ModelCallMetricsGap[],
): Map<string, IndexedRunCall> {
    const calls = new Map<string, IndexedRunCall>();
    for (const record of records) {
        recordRunCallFact(calls, goalId, runId, record);
    }
    for (const gap of gaps) {
        calls.set(gap.callId, calls.get(gap.callId) ?? {});
    }
    return calls;
}

/**
 * 单次模型调用在指标事实中的逐条投影。
 *
 * @remarks
 * 同一 `callId` 的重复相同事实只保留一次，互相冲突的同类事实按
 * `SessionMetricsProjectionError` 拒绝；`gap` 表示该调用只有写入失败的缺口标记。
 * 与汇总投影共享读取、去重和身份核验规则。
 *
 * @example
 * ```ts
 * const details = projectModelCallDetails("goal-1", "run-1", records, gaps);
 * ```
 */
export interface ModelCallMetricDetail {
    /** 调用稳定标识。 */
    readonly callId: string;
    /** 开始事实；只有缺口或只记录结束时省略。 */
    readonly started?: ModelCallStartedMetricRecord;
    /** 结束事实；调用尚未收束或只有缺口时省略。 */
    readonly finished?: ModelCallFinishedMetricRecord;
    /** 是否记录了指标写入缺口。 */
    readonly gap: boolean;
}

/**
 * 按会话指标的同一去重与身份规则投影逐调用明细。
 *
 * @param goalId - Goal 稳定标识；事实中的身份必须与之一致。
 * @param runId - Run 稳定标识；仅返回该 Run 的缺口标记。
 * @param records - 持久化的调用开始与结束事实，按追加顺序传入。
 * @param gaps - 该 Goal 的指标缺口标记，其他 Run 的缺口会被忽略。
 * @returns 按 `callId` 首次出现顺序排列的明细。
 * @throws SessionMetricsProjectionError 事实身份不匹配或同类事实互相冲突时抛出。
 * @example
 * ```ts
 * const details = projectModelCallDetails("goal-1", "run-1", records, gaps);
 * ```
 */
export function projectModelCallDetails(
    goalId: string,
    runId: string,
    records: readonly ModelCallMetricRecord[],
    gaps: readonly ModelCallMetricsGap[],
): readonly ModelCallMetricDetail[] {
    const calls = new Map<string, IndexedRunCall>();
    for (const record of records) {
        recordRunCallFact(calls, goalId, runId, record);
    }
    const gapIds = new Set<string>();
    for (const gap of gaps) {
        if (gap.goalId !== goalId || gap.runId !== runId) continue;
        gapIds.add(gap.callId);
        if (!calls.has(gap.callId)) calls.set(gap.callId, {});
    }
    return Object.freeze([...calls].map(([callId, call]) => Object.freeze({
        callId,
        ...(call.started === undefined ? {} : { started: call.started.record }),
        ...(call.finished === undefined ? {} : { finished: call.finished.record }),
        gap: gapIds.has(callId),
    })));
}

function projectRunMetrics(
    goalId: string,
    runId: string,
    stepCount: number,
    records: readonly ModelCallMetricRecord[],
    gaps: readonly ModelCallMetricsGap[],
    activeCallIds: ReadonlySet<string>,
    historyCovered: boolean,
): RunProjection {
    const calls = collectRunCalls(goalId, runId, records, gaps);

    let reportedCalls = 0;
    let missingCalls = 0;
    let inputTokens = 0;
    let outputTokens = 0;
    const reasoning: (number | undefined)[] = [];
    const cacheValues: { readonly inputTokens: number; readonly cachedInputTokens: number }[] = [];
    const throughputValues: { readonly outputTokens: number; readonly requestDurationMs: number }[] = [];
    const callCount = calls.size;
    let throughputCallCount = 0;
    for (const [callId, call] of calls) {
        const finished = call.finished?.record;
        const unfinishedActiveCall = finished === undefined
            && activeCallIds.has(callKey(goalId, runId, callId));
        if (!unfinishedActiveCall) throughputCallCount += 1;
        if (finished?.usage.source === "provider_reported") {
            reportedCalls += 1;
            inputTokens = sumSafe([inputTokens, finished.usage.inputTokens], `inputTokens for ${callId}`);
            outputTokens = sumSafe([outputTokens, finished.usage.outputTokens], `outputTokens for ${callId}`);
            const usage = finished.usage;
            reasoning.push(usage.reasoningTokens);
            if (
                usage.cachedInputTokens !== undefined
                && Number.isSafeInteger(usage.cachedInputTokens)
                && usage.cachedInputTokens >= 0
                && usage.inputTokens > 0
                && usage.cachedInputTokens <= usage.inputTokens
            ) {
                cacheValues.push({ inputTokens: usage.inputTokens, cachedInputTokens: usage.cachedInputTokens });
            }
            if (
                finished.outcome === "completed"
                && finished.requestDurationMs !== undefined
                && Number.isFinite(finished.requestDurationMs)
                && finished.requestDurationMs > 0
            ) {
                throughputValues.push({ outputTokens: usage.outputTokens, requestDurationMs: finished.requestDurationMs });
            }
        } else {
            if (!activeCallIds.has(callKey(goalId, runId, callId))) missingCalls += 1;
        }
    }
    const cacheMeasuredInputTokens = sumOptional(cacheValues.map(({ inputTokens }) => inputTokens));
    const cachedInputTokens = sumOptional(cacheValues.map((usage) => usage.cachedInputTokens));
    const hasCacheMeasurement = cacheValues.length > 0
        && cacheMeasuredInputTokens !== undefined && cachedInputTokens !== undefined;
    const cacheMeasuredCalls = hasCacheMeasurement ? cacheValues.length : 0;
    const cacheHitRate = hasCacheMeasurement ? safeRatio(cachedInputTokens, cacheMeasuredInputTokens) : null;
    const summedThroughputOutputs = sumOptional(throughputValues.map(({ outputTokens }) => outputTokens));
    const summedRequestDurations = sumFinite(throughputValues.map(({ requestDurationMs }) => requestDurationMs));
    const throughputAggregateValid = summedThroughputOutputs !== undefined && summedRequestDurations !== undefined;
    const throughputMeasuredCalls = throughputAggregateValid ? throughputValues.length : 0;
    const tokensPerSecond = !throughputAggregateValid || throughputMeasuredCalls === 0
        ? null
        : safeRatio(summedThroughputOutputs, summedRequestDurations / 1000);
    const windowCalls = [...calls.values()];
    const strictContextUsage = extractSettledUsage(windowCalls.at(-1));
    const settledContextUsage = resolveRunSettledContextUsage(windowCalls);

    return Object.freeze({
        runId,
        metrics: Object.freeze({
            runId,
            stepCount,
            reportedCalls,
            missingCalls,
            inputTokens: reportedCalls === 0 ? null : inputTokens,
            outputTokens: reportedCalls === 0 ? null : outputTokens,
            ...generationTotals(inputTokens, reportedCalls === 0 ? null : outputTokens, reasoning),
            coverage: coverageOf(reportedCalls, missingCalls, historyCovered, gaps.length > 0),
            cacheMeasuredCalls,
            cacheExcludedCalls: callCount - cacheMeasuredCalls,
            cachedInputTokens: hasCacheMeasurement ? cachedInputTokens : null,
            cacheMeasuredInputTokens: hasCacheMeasurement ? cacheMeasuredInputTokens : null,
            cacheHitRate,
            throughputMeasuredCalls,
            throughputExcludedCalls: throughputCallCount - throughputMeasuredCalls,
            tokensPerSecond,
        }),
        strictContextUsage,
        settledContextUsage,
        throughputOutputTokens: throughputAggregateValid ? summedThroughputOutputs : 0,
        requestDurationMs: throughputAggregateValid ? summedRequestDurations : 0,
    });
}

function resolveRunSettledContextUsage(calls: readonly IndexedRunCall[]): RunContextUsageOutcome {
    for (let index = calls.length - 1; index >= 0; index -= 1) {
        const call = calls[index];
        if (call === undefined || call.finished === undefined) continue;
        if (call.finished.record.outcome !== "completed") continue;
        const settled = extractSettledUsage(call);
        return settled === null ? { kind: "unavailable" } : { kind: "settled", ...settled };
    }
    return { kind: "none" };
}

function extractSettledUsage(call: IndexedRunCall | undefined): SettledContextUsageRecord | null {
    if (call === undefined || call.started === undefined || call.finished === undefined) return null;
    const modelId = call.started.record.modelId;
    const finished = call.finished.record;
    if (modelId === undefined || finished.outcome !== "completed") return null;
    return toSettledContextUsage(modelId, finished.usage);
}

function toSettledContextUsage(
    modelId: string,
    usage: ModelCallFinishedMetricRecord["usage"],
): SettledContextUsageRecord | null {
    if (usage.source === "provider_reported") {
        return { modelId, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, estimated: false };
    }
    if (usage.source === "estimated") {
        return { modelId, inputTokens: usage.inputTokens, outputTokens: 0, estimated: true };
    }
    return null;
}

interface DisplayEpochBoundary {
    readonly originRunId: string | undefined;
    readonly allowOriginRunUsage: boolean;
}

function resolveDisplayEpochBoundary(goal: Goal): DisplayEpochBoundary {
    const epoch = goal.state.run.contextEpoch;
    const originRunId = epoch.originRunId ?? epoch.compactionSourceRunId;
    if (originRunId === undefined || originRunId === goal.state.run.id) {
        return { originRunId, allowOriginRunUsage: false };
    }
    const archived = (goal.state.completedRuns ?? []).find((entry) => entry.runId === originRunId);
    const allowOriginRunUsage = archived !== undefined
        && epoch.originOpenedAtSequence !== undefined
        && archived.committedThroughSequence > epoch.originOpenedAtSequence;
    return { originRunId, allowOriginRunUsage };
}

function selectDisplayContextUsage(
    projections: readonly RunProjection[],
    currentModelId: string,
    boundary: DisplayEpochBoundary,
): SettledContextUsageRecord | null {
    for (let index = projections.length - 1; index >= 0; index -= 1) {
        const projection = projections[index]!;
        const isArchivedOrigin = index < projections.length - 1 && boundary.originRunId === projection.runId;
        if (isArchivedOrigin && !boundary.allowOriginRunUsage) {
            return null;
        }
        const outcome = projection.settledContextUsage;
        if (outcome.kind === "settled") {
            return outcome.modelId === currentModelId ? outcome : null;
        }
        if (outcome.kind === "unavailable" || isArchivedOrigin) {
            return null;
        }
    }
    return null;
}

function coverageOf(
    reportedCalls: number,
    missingCalls: number,
    historyCovered: boolean,
    hasGaps: boolean,
): MetricsCoverage {
    if (reportedCalls === 0 && (missingCalls > 0 || !historyCovered)) return "unavailable";
    if (missingCalls > 0 || !historyCovered || hasGaps) return "partial";
    return "complete";
}

function callKey(goalId: string, runId: string, callId: string): string {
    return `${goalId}\u0000${runId}\u0000${callId}`;
}

function sumSafe(values: readonly number[], label: string): number {
    const total = values.reduce((sum, value) => sum + value, 0);
    if (!Number.isSafeInteger(total)) {
        throw new SessionMetricsProjectionError(`Unsafe integer total for ${label}`);
    }
    return total;
}

function safeRatio(numerator: number, denominator: number): number | null {
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
        return null;
    }
    const ratio = numerator / denominator;
    return Number.isFinite(ratio) ? ratio : null;
}

function sumOptional(values: readonly number[]): number | undefined {
    const total = values.reduce((sum, value) => sum + value, 0);
    return Number.isSafeInteger(total) ? total : undefined;
}

function sumFinite(values: readonly number[]): number | undefined {
    const total = values.reduce((sum, value) => sum + value, 0);
    return Number.isFinite(total) && total > 0 ? total : values.length === 0 ? 0 : undefined;
}

function generationTotals(input: number | null, output: number | null, details: readonly (number | null | undefined)[]) {
    const reasoningTokens = details.length > 0 && details.every(value => value != null)
        ? sumSafe(details, "reasoningTokens") : null;
    return {
        totalGenerationTokens: output,
        reasoningTokens,
        nonReasoningOutputTokens: reasoningTokens === null || output === null ? null : output - reasoningTokens,
        totalTokens: input === null || output === null ? null : sumSafe([input, output], "totalTokens"),
    };
}

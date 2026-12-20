import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { createGoal, DEFAULT_GOAL_MODEL_SELECTION } from "../../runtime/src/domain";
import type {
    MetricsStore,
    ModelCallMetricsCoverage,
    ModelCallMetricsCoverageStore,
    ModelCallMetricRecord,
} from "../../runtime/src/model-call-metrics";
import { JsonFileMetricsStore } from "../../storage/src/index";
import {
    SessionMetricsProjectionError,
    SessionMetricsService,
    type SessionMetricsContextCapacityResolver,
} from "../src/index";

const profile = {
    id: "metrics-profile",
    systemPrompt: "测试指标投影。",
    instructions: ["返回完成"],
    toolIds: [],
};
const protocols = {
    memoryProtocol: { kind: "structured" as const, version: 1 as const },
    modelContextProtocol: { kind: "trajectory-layered" as const, version: 1 as const },
    contextRetrievalProtocol: { kind: "bm25-lite" as const, version: 1 as const },
};

function goalWithRuns(goalId = "goal-projection") {
    const goal = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        id: goalId,
        intent: "验证会话指标",
        promptBundleVersion: 1,
        ...protocols,
        profile,
        runId: "run-current",
    });
    return {
        ...goal,
        state: {
            ...goal.state,
            completedRuns: [
                { runId: "run-history", status: "completed" as const, stepCount: 2, committedThroughSequence: 2, messageRange: { start: 0, end: 1 } },
                { runId: "run-empty", status: "completed" as const, stepCount: 0, committedThroughSequence: 0, messageRange: { start: 0, end: 0 } },
            ],
            run: { ...goal.state.run, stepCount: 0 },
        },
    };
}

function start(
    goalId: string,
    runId: string,
    callId: string,
    modelId?: string,
    stage?: "think" | "decide",
): ModelCallMetricRecord {
    return {
        recordType: "call_started",
        goalId,
        runId,
        callId,
        ...(modelId === undefined ? {} : { modelId }),
        ...(stage === undefined ? {} : { stage }),
        occurredAt: "2026-09-25T00:00:00.000Z",
    };
}

function finish(
    goalId: string,
    runId: string,
    callId: string,
    usage: Extract<ModelCallMetricRecord, { recordType: "call_finished" }>["usage"],
    decodeDurationMs?: number,
    requestDurationMs?: number,
): ModelCallMetricRecord {
    return {
        recordType: "call_finished",
        goalId,
        runId,
        callId,
        occurredAt: "2026-09-25T00:00:01.000Z",
        outcome: "completed",
        usage,
        ...(decodeDurationMs === undefined ? {} : { decodeDurationMs }),
        ...(requestDurationMs === undefined ? {} : { requestDurationMs }),
    };
}

function serviceFor(
    recordsByRun: ReadonlyMap<string, readonly ModelCallMetricRecord[]>,
    goal = goalWithRuns(),
    resolveCapacity?: SessionMetricsContextCapacityResolver,
) {
    const goals = { async restore(goalId: string) { return goalId === goal.id ? goal : undefined; } };
    const metrics: MetricsStore = {
        async append() {},
        async read({ runId }) { return recordsByRun.get(runId) ?? []; },
    };
    let coverage: ModelCallMetricsCoverage | undefined = {
        goalId: goal.id,
        historyCovered: true,
        gaps: [],
    };
    const coverageStore: ModelCallMetricsCoverageStore = {
        async initializeGoal(goalId, historyCovered) {
            coverage ??= { goalId, historyCovered, gaps: [] };
        },
        async recordGap(gap) {
            const current = coverage ?? { goalId: gap.goalId, historyCovered: false, gaps: [] };
            if (!current.gaps.some((item) => item.runId === gap.runId && item.callId === gap.callId)) {
                coverage = { ...current, gaps: [...current.gaps, gap] };
            }
        },
        async readCoverage() { return coverage; },
    };
    return new SessionMetricsService(goals, metrics, coverageStore, resolveCapacity);
}

test("SessionMetricsService combines active and completed Run snapshots with deduplicated facts", async () => {
    const goalId = "goal-projection";
    const historyRecords = [
        start(goalId, "run-history", "call-1"),
        finish(goalId, "run-history", "call-1", {
            source: "provider_reported",
            inputTokens: 10,
            outputTokens: 4,
        }),
    ];
    const emptyRunRecords = [
        start(goalId, "run-empty", "call-2"),
        finish(goalId, "run-empty", "call-2", { source: "unavailable" }),
    ];
    const service = serviceFor(new Map([
        ["run-history", [...historyRecords, ...historyRecords]],
        ["run-empty", emptyRunRecords],
    ]));

    const first = await service.read(goalId);
    const second = await service.read(goalId);

    assert.ok(first);
    assert.deepEqual(second, first);
    assert.equal(first.roundCount, 1);
    assert.equal(first.stepCount, 2);
    assert.equal(first.reportedCalls, 1);
    assert.equal(first.missingCalls, 1);
    assert.equal(first.inputTokens, 10);
    assert.equal(first.outputTokens, 4);
    assert.equal(first.coverage, "partial");
    assert.deepEqual(first.runs.map(({ runId, stepCount }) => ({ runId, stepCount })), [
        { runId: "run-history", stepCount: 2 },
        { runId: "run-empty", stepCount: 0 },
        { runId: "run-current", stepCount: 0 },
    ]);
});

test("SessionMetricsService counts recovered unfinished calls as missing and leaves totals unavailable", async () => {
    const service = serviceFor(new Map([
        ["run-history", [start("goal-projection", "run-history", "interrupted-call")]],
    ]));

    const snapshot = await service.read("goal-projection");

    assert.ok(snapshot);
    assert.equal(snapshot.reportedCalls, 0);
    assert.equal(snapshot.missingCalls, 1);
    assert.equal(snapshot.inputTokens, null);
    assert.equal(snapshot.outputTokens, null);
    assert.equal(snapshot.coverage, "unavailable");
});

test("SessionMetricsService rejects conflicting facts and distinguishes a missing Goal", async () => {
    const goalId = "goal-projection";
    const firstFinish = finish(goalId, "run-history", "call-conflict", {
        source: "provider_reported", inputTokens: 10, outputTokens: 4,
    });
    const secondFinish = finish(goalId, "run-history", "call-conflict", {
        source: "provider_reported", inputTokens: 11, outputTokens: 4,
    });
    const service = serviceFor(new Map([
        ["run-history", [firstFinish, secondFinish]],
    ]));

    await assert.rejects(service.read(goalId), SessionMetricsProjectionError);
    assert.equal(await service.read("missing-goal"), undefined);
});

test("SessionMetricsService derives cache hit rate and end-to-end output rate from eligible calls only", async () => {
    const goalId = "goal-projection";
    const service = serviceFor(new Map([
        ["run-history", [
            start(goalId, "run-history", "cache-speed"),
            finish(goalId, "run-history", "cache-speed", {
                source: "provider_reported", inputTokens: 100, outputTokens: 50, cachedInputTokens: 40,
            }, 500, 2000),
            start(goalId, "run-history", "no-cache-or-speed"),
            finish(goalId, "run-history", "no-cache-or-speed", {
                source: "provider_reported", inputTokens: 50, outputTokens: 10,
            }, undefined, 500),
            start(goalId, "run-history", "zero-input"),
            finish(goalId, "run-history", "zero-input", {
                source: "provider_reported", inputTokens: 0, outputTokens: 20, cachedInputTokens: 0,
            }, 1000, 1000),
            start(goalId, "run-history", "cache-over-input"),
            finish(goalId, "run-history", "cache-over-input", {
                source: "provider_reported", inputTokens: 20, outputTokens: 10, cachedInputTokens: 21,
            }, 1000, 1000),
            start(goalId, "run-history", "missing-usage"),
            finish(goalId, "run-history", "missing-usage", { source: "unavailable" }),
            start(goalId, "run-history", "decode-only"),
            finish(goalId, "run-history", "decode-only", {
                source: "provider_reported", inputTokens: 10, outputTokens: 3,
            }, 300),
            start(goalId, "run-history", "zero-output"),
            finish(goalId, "run-history", "zero-output", {
                source: "provider_reported", inputTokens: 0, outputTokens: 0,
            }, undefined, 1000),
        ]],
    ]));

    const snapshot = await service.read(goalId);

    assert.ok(snapshot);
    const run = snapshot.runs[0]!;
    assert.equal(run.cacheHitRate, 0.4);
    assert.equal(run.cacheMeasuredCalls, 1);
    assert.equal(run.cacheExcludedCalls, 6);
    assert.equal(run.tokensPerSecond, 90 / 5.5);
    assert.equal(run.throughputMeasuredCalls, 5);
    assert.equal(run.throughputExcludedCalls, 2);
    assert.equal(snapshot.cacheHitRate, 0.4);
    assert.equal(snapshot.cachedInputTokens, 40);
    assert.equal(snapshot.cacheMeasuredInputTokens, 100);
    assert.equal(snapshot.tokensPerSecond, 90 / 5.5);
});

test("cache token counts cover only measured input across Runs without counting replayed facts twice", async () => {
    const goalId = "goal-projection";
    const measured = [
        start(goalId, "run-history", "measured"),
        finish(goalId, "run-history", "measured", {
            source: "provider_reported", inputTokens: 100, outputTokens: 10, cachedInputTokens: 40,
        }),
    ];
    const current = [
        start(goalId, "run-current", "without-cache"),
        finish(goalId, "run-current", "without-cache", {
            source: "provider_reported", inputTokens: 900, outputTokens: 10,
        }),
    ];
    const service = serviceFor(new Map([
        ["run-history", [...measured, ...measured]],
        ["run-current", current],
    ]));

    const partialCache = await service.read(goalId);
    assert.ok(partialCache);
    assert.equal(partialCache.coverage, "complete");
    assert.equal(partialCache.reportedCalls, 2);
    assert.equal(partialCache.inputTokens, 1_000);
    assert.equal(partialCache.outputTokens, 20);
    assert.equal(partialCache.cachedInputTokens, 40);
    assert.equal(partialCache.cacheMeasuredInputTokens, 100);
    assert.equal(partialCache.cacheMeasuredCalls, 1);
    assert.equal(partialCache.cacheHitRate, 0.4);
    assert.equal(partialCache.runs.at(-1)?.cachedInputTokens, null);
    assert.equal(partialCache.runs.at(-1)?.cacheMeasuredInputTokens, null);

    current.push(
        start(goalId, "run-current", "zero-cache"),
        finish(goalId, "run-current", "zero-cache", {
            source: "provider_reported", inputTokens: 100, outputTokens: 0, cachedInputTokens: 0,
        }),
    );
    const withZero = await service.read(goalId);
    assert.ok(withZero);
    assert.equal(withZero.runs.at(-1)?.cachedInputTokens, 0);
    assert.equal(withZero.runs.at(-1)?.cacheHitRate, 0);
    assert.equal(withZero.cachedInputTokens, 40);
    assert.equal(withZero.cacheMeasuredInputTokens, 200);
    assert.equal(withZero.cacheMeasuredCalls, 2);
    assert.equal(withZero.cacheHitRate, 0.2);
});

test("SessionMetricsService reports context capacity independently from settled model usage", async () => {
    const base = goalWithRuns();
    const goal = {
        ...base,
        state: {
            ...base.state,
            modelSelection: { ...base.state.modelSelection!, modelId: "current-model", contextWindowTokens: 200 },
        },
    };
    const resolveCapacity: SessionMetricsContextCapacityResolver = (current) => {
        const window = current.state.modelSelection?.contextWindowTokens;
        return window === undefined
            ? undefined
            : { capacityTokens: window, thresholdPercent: 80, source: "model" };
    };
    const current = [
        start(goal.id, "run-current", "first", "current-model"),
        finish(goal.id, "run-current", "first", { source: "provider_reported", inputTokens: 100, outputTokens: 20 }),
    ];
    const confirmed = await serviceFor(new Map([["run-current", current]]), goal, resolveCapacity).read(goal.id);
    assert.deepEqual(confirmed?.contextCapacity, { capacityTokens: 200, source: "model" });
    assert.equal(confirmed?.contextUsage?.usedPercent, 0.6);
    assert.equal(confirmed?.contextUsage?.capacityTokens, 200);
    assert.equal(confirmed?.contextUsage?.source, "model");
    assert.equal(confirmed?.contextUsage?.estimated, false);

    const estimated = await serviceFor(new Map([["run-current", [
        ...current,
        start(goal.id, "run-current", "estimate", "current-model"),
        finish(goal.id, "run-current", "estimate", { source: "estimated", inputTokens: 60 }),
    ]]]), goal, resolveCapacity).read(goal.id);
    assert.deepEqual(estimated?.contextCapacity, { capacityTokens: 200, source: "model" });
    assert.equal(estimated?.contextUsage?.usedPercent, 0.3);
    assert.equal(estimated?.contextUsage?.estimated, true);

    const configured = await serviceFor(new Map([["run-current", current]]), goal, () =>
        ({ capacityTokens: 400, thresholdPercent: 70, source: "configured" })).read(goal.id);
    assert.deepEqual(configured?.contextCapacity, { capacityTokens: 400, source: "configured" });
    assert.equal(configured?.contextUsage?.usedPercent, 0.3);
    assert.equal(configured?.contextUsage?.source, "configured");

    const switched = await serviceFor(new Map([["run-current", [
        ...current,
        start(goal.id, "run-current", "next", "other-model"),
        finish(goal.id, "run-current", "next", { source: "provider_reported", inputTokens: 50, outputTokens: 10 }),
    ]]]), goal, resolveCapacity).read(goal.id);
    assert.deepEqual(switched?.contextCapacity, { capacityTokens: 200, source: "model" });
    assert.equal(switched?.contextUsage, null);

    const pending = await serviceFor(new Map([["run-current", [
        ...current,
        start(goal.id, "run-current", "pending", "current-model"),
    ]]]), goal, resolveCapacity).read(goal.id);
    assert.deepEqual(pending?.contextCapacity, { capacityTokens: 200, source: "model" });
    assert.equal(pending?.contextUsage?.usedPercent, 0.6);
    assert.equal(pending?.contextUsage?.estimated, false);

    const failed = await serviceFor(new Map([["run-current", [
        ...current,
        start(goal.id, "run-current", "failed-call", "current-model"),
        {
            recordType: "call_finished",
            goalId: goal.id,
            runId: "run-current",
            callId: "failed-call",
            occurredAt: "2026-09-25T00:00:01.000Z",
            outcome: "failed",
            usage: { source: "unavailable" },
        },
    ]]]), goal, resolveCapacity).read(goal.id);
    assert.equal(failed?.contextUsage?.usedPercent, 0.6);

    const crossRunFallback = await serviceFor(new Map([
        ["run-history", [
            start(goal.id, "run-history", "hist", "current-model"),
            finish(goal.id, "run-history", "hist", { source: "provider_reported", inputTokens: 80, outputTokens: 20 }),
        ]],
        ["run-current", [
            start(goal.id, "run-current", "pending", "current-model"),
        ]],
    ]), goal, resolveCapacity).read(goal.id);
    assert.equal(crossRunFallback?.contextUsage?.usedPercent, 0.5);

    const compactedGoal = {
        ...goal,
        state: {
            ...goal.state,
            run: {
                ...goal.state.run,
                contextEpoch: { ...goal.state.run.contextEpoch, compactionSourceRunId: "run-history" },
            },
        },
    };
    const compactedNoFallback = await serviceFor(new Map([
        ["run-history", [
            start(goal.id, "run-history", "hist", "current-model"),
            finish(goal.id, "run-history", "hist", { source: "provider_reported", inputTokens: 80, outputTokens: 20 }),
        ]],
        ["run-current", [
            start(goal.id, "run-current", "pending", "current-model"),
        ]],
    ]), compactedGoal, resolveCapacity).read(goal.id);
    assert.equal(compactedNoFallback?.contextUsage, null);

    // 若 run-history 在 Compact 之后（committedThroughSequence > originOpenedAtSequence）继续结算了新 Epoch 调用，
    // 后继 Run 尚未结算前可承接显示该压缩后的新窗口占用。
    const compactedContinuedGoal = {
        ...goal,
        state: {
            ...goal.state,
            completedRuns: goal.state.completedRuns!.map((entry) =>
                entry.runId === "run-history"
                    ? { ...entry, committedThroughSequence: 12 }
                    : entry),
            run: {
                ...goal.state.run,
                contextEpoch: {
                    ...goal.state.run.contextEpoch,
                    number: 1,
                    originRunId: "run-history",
                    originOpenedAtSequence: 6,
                    compactionSourceRunId: "run-history",
                },
            },
        },
    };
    const compactedContinuedFallback = await serviceFor(new Map([
        ["run-history", [
            start(goal.id, "run-history", "hist-post-compact", "current-model"),
            finish(goal.id, "run-history", "hist-post-compact", { source: "provider_reported", inputTokens: 40, outputTokens: 10 }),
        ]],
        ["run-current", [
            start(goal.id, "run-current", "pending", "current-model"),
        ]],
    ]), compactedContinuedGoal, resolveCapacity).read(goal.id);
    assert.equal(compactedContinuedFallback?.contextUsage?.usedPercent, 0.25);

    const unavailable = await serviceFor(new Map([["run-current", [
        ...current,
        start(goal.id, "run-current", "next", "current-model"),
        finish(goal.id, "run-current", "next", { source: "unavailable" }),
    ]]]), goal, resolveCapacity).read(goal.id);
    assert.deepEqual(unavailable?.contextCapacity, { capacityTokens: 200, source: "model" });
    assert.equal(unavailable?.contextUsage, null);

    const noCapacity = await serviceFor(new Map([["run-current", current]]), goal).read(goal.id);
    assert.equal(noCapacity?.contextCapacity, null);
    assert.equal(noCapacity?.contextUsage, null);
});

test("SessionMetricsService readSettledContextOccupancy enforces strict current-Run settlement semantics", async () => {
    const base = goalWithRuns();
    const goal = {
        ...base,
        state: {
            ...base.state,
            modelSelection: { ...base.state.modelSelection!, modelId: "current-model", contextWindowTokens: 200 },
        },
    };
    const resolveCapacity: SessionMetricsContextCapacityResolver = (current) => {
        const window = current.state.modelSelection?.contextWindowTokens;
        return window === undefined
            ? undefined
            : { capacityTokens: window, thresholdPercent: 80, source: "model" };
    };
    const current = [
        start(goal.id, "run-current", "first", "current-model"),
        finish(goal.id, "run-current", "first", { source: "provider_reported", inputTokens: 100, outputTokens: 20 }),
    ];

    const confirmed = await serviceFor(new Map([["run-current", current]]), goal, resolveCapacity)
        .readSettledContextOccupancy(goal.id);
    assert.deepEqual(confirmed, {
        occupiedTokens: 120,
        capacityTokens: 200,
        thresholdPercent: 80,
        source: "model",
        estimated: false,
    });

    const estimated = await serviceFor(new Map([["run-current", [
        ...current,
        start(goal.id, "run-current", "est", "current-model"),
        finish(goal.id, "run-current", "est", { source: "estimated", inputTokens: 60 }),
    ]]]), goal, resolveCapacity).readSettledContextOccupancy(goal.id);
    assert.deepEqual(estimated, {
        occupiedTokens: 60,
        capacityTokens: 200,
        thresholdPercent: 80,
        source: "model",
        estimated: true,
    });

    const configured = await serviceFor(new Map([["run-current", current]]), goal, () =>
        ({ capacityTokens: 400, thresholdPercent: 70, source: "configured" }))
        .readSettledContextOccupancy(goal.id);
    assert.deepEqual(configured, {
        occupiedTokens: 120,
        capacityTokens: 400,
        thresholdPercent: 70,
        source: "configured",
        estimated: false,
    });

    const pending = await serviceFor(new Map([["run-current", [
        ...current,
        start(goal.id, "run-current", "pending", "current-model"),
    ]]]), goal, resolveCapacity).readSettledContextOccupancy(goal.id);
    assert.equal(pending, null);

    const failed = await serviceFor(new Map([["run-current", [
        ...current,
        start(goal.id, "run-current", "failed", "current-model"),
        {
            recordType: "call_finished",
            goalId: goal.id,
            runId: "run-current",
            callId: "failed",
            occurredAt: "2026-09-25T00:00:01.000Z",
            outcome: "failed",
            usage: { source: "unavailable" },
        },
    ]]]), goal, resolveCapacity).readSettledContextOccupancy(goal.id);
    assert.equal(failed, null);

    const unavailable = await serviceFor(new Map([["run-current", [
        ...current,
        start(goal.id, "run-current", "unavail", "current-model"),
        finish(goal.id, "run-current", "unavail", { source: "unavailable" }),
    ]]]), goal, resolveCapacity).readSettledContextOccupancy(goal.id);
    assert.equal(unavailable, null);

    const switched = await serviceFor(new Map([["run-current", [
        ...current,
        start(goal.id, "run-current", "other", "other-model"),
        finish(goal.id, "run-current", "other", { source: "provider_reported", inputTokens: 50, outputTokens: 10 }),
    ]]]), goal, resolveCapacity).readSettledContextOccupancy(goal.id);
    assert.equal(switched, null);

    const historyOnly = await serviceFor(new Map([
        ["run-history", [
            start(goal.id, "run-history", "hist", "current-model"),
            finish(goal.id, "run-history", "hist", { source: "provider_reported", inputTokens: 80, outputTokens: 20 }),
        ]],
    ]), goal, resolveCapacity).readSettledContextOccupancy(goal.id);
    assert.equal(historyOnly, null);

    const noCapacity = await serviceFor(new Map([["run-current", current]]), goal)
        .readSettledContextOccupancy(goal.id);
    assert.equal(noCapacity, null);

    const missingGoal = await serviceFor(new Map([["run-current", current]]), goal, resolveCapacity)
        .readSettledContextOccupancy("missing-goal");
    assert.equal(missingGoal, null);
});

test("SessionMetricsService tracks external active Worker calls and wakes watch subscribers on completion", async () => {
    const base = goalWithRuns();
    const goal = {
        ...base,
        state: {
            ...base.state,
            modelSelection: { ...base.state.modelSelection!, modelId: "current-model", contextWindowTokens: 200 },
        },
    };
    const records: ModelCallMetricRecord[] = [];
    const metrics: MetricsStore = {
        async append(record) { records.push(record); },
        async read({ runId }) { return records.filter((record) => record.runId === runId); },
    };
    const coverage: ModelCallMetricsCoverage = { goalId: goal.id, historyCovered: true, gaps: [] };
    const coverageStore: ModelCallMetricsCoverageStore = {
        async initializeGoal() {},
        async recordGap() {},
        async readCoverage() { return coverage; },
    };
    const service = new SessionMetricsService(
        { async restore(goalId) { return goalId === goal.id ? goal : undefined; } },
        metrics,
        coverageStore,
        () => ({ capacityTokens: 200, thresholdPercent: 80, source: "model" }),
    );

    const abort = new AbortController();
    const iterator = service.watch(goal.id, abort.signal)[Symbol.asyncIterator]();
    const initial = await iterator.next();
    assert.equal(initial.value?.kind, "snapshot");

    records.push(start(goal.id, "run-current", "worker-call-1", "current-model"));
    service.notifyModelCallStarted(goal.id, "run-current", "worker-call-1");
    const startedUpdate = await iterator.next();
    assert.equal(startedUpdate.value?.kind, "snapshot");
    if (startedUpdate.value?.kind !== "snapshot") assert.fail("expected started snapshot");
    assert.equal(startedUpdate.value.snapshot.missingCalls, 0);
    assert.equal(startedUpdate.value.snapshot.coverage, "complete");

    records.push(finish(goal.id, "run-current", "worker-call-1", {
        source: "provider_reported",
        inputTokens: 90,
        outputTokens: 10,
    }, undefined, 1000));
    service.notifyModelCallFinished(goal.id, "run-current", "worker-call-1");
    const finishedUpdate = await iterator.next();
    assert.equal(finishedUpdate.value?.kind, "snapshot");
    if (finishedUpdate.value?.kind !== "snapshot") assert.fail("expected finished snapshot");
    assert.equal(finishedUpdate.value.snapshot.inputTokens, 90);
    assert.equal(finishedUpdate.value.snapshot.contextUsage?.usedPercent, 0.5);

    records.push(start(goal.id, "run-current", "worker-call-crashed", "current-model"));
    service.notifyModelCallStarted(goal.id, "run-current", "worker-call-crashed");
    const activeCrashedUpdate = await iterator.next();
    assert.equal(activeCrashedUpdate.value?.kind, "snapshot");
    if (activeCrashedUpdate.value?.kind !== "snapshot") assert.fail("expected active crash snapshot");
    assert.equal(activeCrashedUpdate.value.snapshot.missingCalls, 0);

    service.clearExternalActiveCalls(goal.id);
    const clearedUpdate = await iterator.next();
    assert.equal(clearedUpdate.value?.kind, "snapshot");
    if (clearedUpdate.value?.kind !== "snapshot") assert.fail("expected cleared snapshot");
    assert.equal(clearedUpdate.value.snapshot.missingCalls, 1);

    abort.abort();
    await iterator.return?.(undefined);
});

test("SessionMetricsService returns unavailable efficiency values when no call qualifies", async () => {
    const service = serviceFor(new Map([
        ["run-history", [
            start("goal-projection", "run-history", "missing-cache"),
            finish("goal-projection", "run-history", "missing-cache", {
                source: "provider_reported", inputTokens: 10, outputTokens: 5,
            }, 800),
        ]],
    ]));

    const snapshot = await service.read("goal-projection");

    assert.ok(snapshot);
    assert.equal(snapshot.cacheHitRate, null);
    assert.equal(snapshot.cachedInputTokens, null);
    assert.equal(snapshot.cacheMeasuredInputTokens, null);
    assert.equal(snapshot.cacheMeasuredCalls, 0);
    assert.equal(snapshot.cacheExcludedCalls, 1);
    assert.equal(snapshot.tokensPerSecond, null);
    assert.equal(snapshot.throughputMeasuredCalls, 0);
    assert.equal(snapshot.throughputExcludedCalls, 1);
});

test("SessionMetricsService excludes active calls and publishes facts and Goal snapshot updates", async () => {
    let goal = goalWithRuns();
    const records: ModelCallMetricRecord[] = [];
    let coverage: ModelCallMetricsCoverage = { goalId: goal.id, historyCovered: true, gaps: [] };
    const metrics: MetricsStore = {
        async append(record) { records.push(record); },
        async read({ runId }) { return records.filter((record) => record.runId === runId); },
    };
    const coverageStore: ModelCallMetricsCoverageStore = {
        async initializeGoal(goalId, historyCovered) {
            coverage ??= { goalId, historyCovered, gaps: [] };
        },
        async recordGap(gap) { coverage = { ...coverage, gaps: [...coverage.gaps, gap] }; },
        async readCoverage() { return coverage; },
    };
    const service = new SessionMetricsService(
        { async restore(goalId) { return goalId === goal.id ? goal : undefined; } },
        metrics,
        coverageStore,
    );
    const abort = new AbortController();
    const iterator = service.watch(goal.id, abort.signal)[Symbol.asyncIterator]();
    const initial = await iterator.next();
    assert.equal(initial.value?.kind, "snapshot");

    await service.record(start(goal.id, "run-current", "active-call"));
    const activeUpdate = await iterator.next();
    assert.equal(activeUpdate.value?.kind, "snapshot");
    if (activeUpdate.value?.kind !== "snapshot") assert.fail("expected active-call snapshot");
    assert.equal(activeUpdate.value.snapshot.missingCalls, 0);
    assert.equal(activeUpdate.value.snapshot.runs.at(-1)?.cacheExcludedCalls, 1);
    assert.equal(activeUpdate.value.snapshot.runs.at(-1)?.tokensPerSecond, null);
    assert.equal(activeUpdate.value.snapshot.runs.at(-1)?.throughputMeasuredCalls, 0);
    assert.equal(activeUpdate.value.snapshot.runs.at(-1)?.throughputExcludedCalls, 0);

    await service.record(finish(goal.id, "run-current", "active-call", {
        source: "provider_reported", inputTokens: 12, outputTokens: 6,
    }, undefined, 2000));
    const completedUpdate = await iterator.next();
    assert.equal(completedUpdate.value?.kind, "snapshot");
    if (completedUpdate.value?.kind !== "snapshot") assert.fail("expected completed-call snapshot");
    assert.equal(completedUpdate.value.snapshot.inputTokens, 12);
    assert.equal(completedUpdate.value.snapshot.runs.at(-1)?.tokensPerSecond, 3);
    assert.equal(completedUpdate.value.snapshot.runs.at(-1)?.throughputMeasuredCalls, 1);
    assert.equal(completedUpdate.value.snapshot.runs.at(-1)?.throughputExcludedCalls, 0);

    goal = {
        ...goal,
        state: { ...goal.state, run: { ...goal.state.run, stepCount: 1 } },
    };
    service.notifyGoalSaved(goal.id);
    const goalUpdate = await iterator.next();
    assert.equal(goalUpdate.value?.kind, "snapshot");
    if (goalUpdate.value?.kind !== "snapshot") assert.fail("expected Goal-saved snapshot");
    assert.equal(goalUpdate.value.snapshot.stepCount, 3);
    const waitingUpdate = iterator.next();
    abort.abort();
    assert.equal((await waitingUpdate).done, true);
});

test("SessionMetricsService catches updates that arrive while the initial snapshot is loading", async () => {
    const goal = goalWithRuns();
    let releaseRestore!: (goal: ReturnType<typeof goalWithRuns>) => void;
    let signalRestoreStarted!: () => void;
    const restoreStarted = new Promise<void>((resolve) => { signalRestoreStarted = resolve; });
    const pendingGoal = new Promise<ReturnType<typeof goalWithRuns>>((resolve) => { releaseRestore = resolve; });
    const records: ModelCallMetricRecord[] = [];
    const metrics: MetricsStore = {
        async append(record) { records.push(record); },
        async read({ runId }) { return records.filter((record) => record.runId === runId); },
    };
    const coverage: ModelCallMetricsCoverage = { goalId: goal.id, historyCovered: true, gaps: [] };
    const coverageStore: ModelCallMetricsCoverageStore = {
        async initializeGoal() {},
        async recordGap() {},
        async readCoverage() { return coverage; },
    };
    const service = new SessionMetricsService({
        async restore() {
            signalRestoreStarted();
            return pendingGoal;
        },
    }, metrics, coverageStore);
    const iterator = service.watch(goal.id)[Symbol.asyncIterator]();
    const initialResult = iterator.next();
    await restoreStarted;
    await service.record(start(goal.id, "run-current", "handoff-call"));
    await service.record(finish(goal.id, "run-current", "handoff-call", {
        source: "provider_reported", inputTokens: 8, outputTokens: 3,
    }));
    releaseRestore(goal);

    const initial = await initialResult;
    assert.equal(initial.value?.kind, "snapshot");
    if (initial.value?.kind !== "snapshot") assert.fail("expected initial snapshot");
    assert.equal(initial.value.snapshot.inputTokens, 8);
    const handedOffUpdate = await iterator.next();
    assert.equal(handedOffUpdate.value?.kind, "snapshot");
    if (handedOffUpdate.value?.kind !== "snapshot") assert.fail("expected handoff update");
    assert.equal(handedOffUpdate.value.snapshot.inputTokens, 8);
    await iterator.return?.(undefined);
});

test("SessionMetricsService marks legacy history and persists a detectable cross-store write gap", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-session-metrics-gap-"));

    try {
        const goal = goalWithRuns();
        const records: ModelCallMetricRecord[] = [];
        let failFinishedAppend = false;
        const metrics: MetricsStore = {
            async append(record) {
                if (failFinishedAppend && record.recordType === "call_finished") {
                    throw new Error("metric write failed");
                }
                records.push(record);
            },
            async read({ runId }) { return records.filter((record) => record.runId === runId); },
        };
        const coverageStore = new JsonFileMetricsStore(directory);
        const goals = { async restore(goalId: string) { return goalId === goal.id ? goal : undefined; } };
        const service = new SessionMetricsService(goals, metrics, coverageStore);
        const oldSnapshot = await service.read(goal.id);
        assert.equal(oldSnapshot?.coverage, "unavailable");

        const newGoal = goalWithRuns("goal-new");
        const newService = new SessionMetricsService(
            { async restore(goalId: string) { return goalId === newGoal.id ? newGoal : undefined; } },
            metrics,
            coverageStore,
        );
        await newService.initializeNewGoal(newGoal.id);
        await newService.record(start(newGoal.id, "run-current", "failed-finish"));
        failFinishedAppend = true;
        await assert.rejects(
            newService.record(finish(newGoal.id, "run-current", "failed-finish", {
                source: "provider_reported", inputTokens: 10, outputTokens: 5,
            })),
            /metric write failed/,
        );

        const afterFault = await newService.read(newGoal.id);
        assert.equal(afterFault?.missingCalls, 1);
        assert.equal(afterFault?.coverage, "unavailable");
        const restartedService = new SessionMetricsService(
            { async restore(goalId: string) { return goalId === newGoal.id ? newGoal : undefined; } },
            metrics,
            new JsonFileMetricsStore(directory),
        );
        const afterRestart = await restartedService.read(newGoal.id);
        assert.equal(afterRestart?.missingCalls, 1);
        assert.equal(afterRestart?.coverage, "unavailable");
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("供应商报告的失败调用用量计入总量，但不计入成功调用速率", async () => {
    const goalId = "goal-projection";
    const failed = finish(goalId, "run-history", "failed", {
        source: "provider_reported", inputTokens: 100, outputTokens: 16_384, cachedInputTokens: 20,
    }, undefined, 5000);
    assert.equal(failed.recordType, "call_finished");
    if (failed.recordType !== "call_finished") return;
    const service = serviceFor(new Map([["run-history", [
        start(goalId, "run-history", "failed"), { ...failed, outcome: "failed" },
    ]]]));
    const snapshot = await service.read(goalId);
    assert.ok(snapshot);
    assert.equal(snapshot.reportedCalls, 1);
    assert.equal(snapshot.missingCalls, 0);
    assert.equal(snapshot.inputTokens, 100);
    assert.equal(snapshot.outputTokens, 16_384);
    assert.equal(snapshot.cachedInputTokens, 20);
    assert.equal(snapshot.throughputMeasuredCalls, 0);
});

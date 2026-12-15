import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createGoal,
    DEFAULT_GOAL_MODEL_SELECTION,
} from "../../../packages/runtime/src/index";
import type {
    MetricsStore,
    ModelCallMetricsCoverage,
    ModelCallMetricsCoverageStore,
    ModelCallMetricRecord,
    ModelInputRecord,
} from "../../../packages/runtime/src/index";
import { SessionMetricsService } from "../../../packages/session-metrics/src/index";
import { buildModelCallRows } from "../src/headless-diagnostics";

const protocol = {
    memoryProtocol: { kind: "structured" as const, version: 1 as const },
    modelContextProtocol: { kind: "trajectory-layered" as const, version: 1 as const },
    contextRetrievalProtocol: { kind: "bm25-lite" as const, version: 1 as const },
};

function started(callId: string, overrides: Partial<ModelCallMetricRecord> = {}): ModelCallMetricRecord {
    return {
        recordType: "call_started",
        goalId: "goal-1",
        runId: "run-1",
        callId,
        modelId: "fixture-model",
        stage: "decide",
        occurredAt: "2026-01-01T00:00:00.000Z",
        ...overrides,
    } as ModelCallMetricRecord;
}

function finished(callId: string, record: Record<string, unknown>): ModelCallMetricRecord {
    return {
        recordType: "call_finished",
        goalId: "goal-1",
        runId: "run-1",
        callId,
        occurredAt: "2026-01-01T00:00:01.000Z",
        outcome: "completed",
        ...record,
    } as ModelCallMetricRecord;
}

function input(callId: string, stepIndex: number): ModelInputRecord {
    return {
        goalId: "goal-1",
        runId: "run-1",
        callId,
        stepIndex,
        stage: "decide",
        occurredAt: "2026-01-01T00:00:00.000Z",
        messages: [],
    };
}

async function metricsSnapshot(records: readonly ModelCallMetricRecord[], gaps: ModelCallMetricsCoverage["gaps"]) {
    const goal = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        id: "goal-1",
        intent: "fixture",
        promptBundleVersion: 1,
        ...protocol,
        profile: { id: "fixture", systemPrompt: "Fixture.", instructions: [], toolIds: [] },
        runId: "run-1",
    });
    const coverage: ModelCallMetricsCoverage = { goalId: "goal-1", historyCovered: true, gaps };
    const metrics: MetricsStore = {
        async append() { /* 本测试只读已有事实。 */ },
        async read({ runId }) { return records.filter(record => record.runId === runId); },
    };
    const coverageStore: ModelCallMetricsCoverageStore = {
        async initializeGoal() { /* 快照已预置覆盖状态。 */ },
        async recordGap() { /* 本测试不由外部写入缺口。 */ },
        async readCoverage() { return coverage; },
    };
    const service = new SessionMetricsService({ async restore(id) { return id === goal.id ? goal : undefined; } }, metrics, coverageStore);
    return service.read("goal-1");
}

test("model-calls 导出去重重试并保留不完整事实，与 Session Metrics 汇总对账", async () => {
    const records: ModelCallMetricRecord[] = [
        started("call-a"),
        finished("call-a", {
            usage: { source: "provider_reported", inputTokens: 100, cachedInputTokens: 40, outputTokens: 20 },
            requestDurationMs: 1000, decodeDurationMs: 200,
        }),
        // 同一事实重复写入只计一次。
        finished("call-a", {
            usage: { source: "provider_reported", inputTokens: 100, cachedInputTokens: 40, outputTokens: 20 },
            requestDurationMs: 1000, decodeDurationMs: 200,
        }),
        started("call-retry"),
        finished("call-retry", {
            usage: { source: "provider_reported", inputTokens: 200, cachedInputTokens: 0, outputTokens: 10 },
            requestDurationMs: 2000,
        }),
        started("call-no-cache"),
        finished("call-no-cache", {
            usage: { source: "provider_reported", inputTokens: 100, outputTokens: 5 },
        }),
        started("call-estimated"),
        finished("call-estimated", { usage: { source: "estimated", inputTokens: 50 } }),
        started("call-unavailable"),
        finished("call-unavailable", { usage: { source: "unavailable" } }),
        started("call-failed"),
        finished("call-failed", {
            outcome: "failed", usage: { source: "unavailable" }, requestDurationMs: 500,
        }),
        started("call-unresolved"),
    ];
    const gaps = [{ goalId: "goal-1", runId: "run-1", callId: "call-gap" }];
    const rows = buildModelCallRows({
        goalId: "goal-1", runId: "run-1", records, gaps,
        modelInputs: [input("call-a", 1), input("call-retry", 2)],
    });
    const byId = new Map(rows.map(row => [row.callId, row]));
    assert.deepEqual([...byId.keys()], [
        "call-a", "call-retry", "call-no-cache", "call-estimated",
        "call-unavailable", "call-failed", "call-unresolved", "call-gap",
    ]);
    assert.equal(byId.get("call-a")?.cachedInputTokens, 40);
    assert.equal(byId.get("call-a")?.stepIndex, 1);
    assert.equal(byId.get("call-retry")?.cachedInputTokens, 0, "已测得零缓存与缺失缓存可区分");
    assert.equal(byId.get("call-retry")?.stepIndex, 2);
    assert.equal(byId.get("call-no-cache")?.cachedInputTokens, null);
    assert.deepEqual(
        [byId.get("call-estimated")?.usageSource, byId.get("call-estimated")?.inputTokens,
            byId.get("call-estimated")?.estimatedInputTokens, byId.get("call-estimated")?.outputTokens],
        ["estimated", null, 50, null],
    );
    assert.equal(byId.get("call-unavailable")?.usageSource, "unavailable");
    assert.equal(byId.get("call-unavailable")?.inputTokens, null);
    assert.equal(byId.get("call-failed")?.outcome, "failed");
    assert.equal(byId.get("call-failed")?.requestDurationMs, 500);
    assert.equal(byId.get("call-unresolved")?.outcome, "unresolved");
    assert.equal(byId.get("call-unresolved")?.usageSource, null);
    assert.equal(byId.get("call-gap")?.gap, true);
    assert.equal(byId.get("call-gap")?.outcome, "unresolved");
    assert.equal(byId.get("call-gap")?.model, null);

    const summary = await metricsSnapshot(records, gaps);
    assert.ok(summary);
    const reported = rows.filter(row => row.usageSource === "provider_reported" && row.outcome === "completed");
    assert.equal(summary.reportedCalls, reported.length);
    assert.equal(summary.missingCalls, rows.length - reported.length);
    assert.equal(summary.inputTokens, reported.reduce((sum, row) => sum + (row.inputTokens ?? 0), 0));
    assert.equal(summary.outputTokens, reported.reduce((sum, row) => sum + (row.outputTokens ?? 0), 0));
    assert.equal(summary.cachedInputTokens, 40);
    assert.equal(summary.cacheMeasuredCalls, 2);
    assert.equal(rows.reduce((sum, row) => sum + (row.inputTokens ?? 0), 0), summary.inputTokens);
});

test("model-calls 拒绝冲突事实与其他 Goal/Run 记录", () => {
    const conflicting = [
        started("call-a"),
        finished("call-a", { usage: { source: "provider_reported", inputTokens: 100, outputTokens: 1 } }),
        finished("call-a", { usage: { source: "provider_reported", inputTokens: 101, outputTokens: 1 } }),
    ];
    assert.throws(
        () => buildModelCallRows({ goalId: "goal-1", runId: "run-1", records: conflicting, gaps: [] }),
        /Conflicting finish facts/,
    );
    assert.throws(
        () => buildModelCallRows({ goalId: "goal-1", runId: "run-1", records: [started("call-a", { runId: "run-2" })], gaps: [] }),
        /identity mismatch/,
    );
});

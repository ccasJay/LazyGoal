import { createRuntimeCompositionWithAgentFixture as createRuntimeComposition } from "./profile-fixture";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type { LLMAdapter, LLMRequest, LLMResponse } from "../../../packages/llm-core/src/index";
import { textResponse, toolCallResponse } from "../../../packages/llm-core/test/response-fixtures";
import { callModel } from "../../../packages/model-call/src/index";
import type { ModelContextObservation } from "../../../packages/model-call/src/index";
import type { Tool } from "../../../packages/tool-core/src/index";
import { InMemoryToolRegistry } from "../../../packages/tool-core/src/index";
import { createTestBinding, objectInputSchema } from "../../../packages/tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../../packages/tool-core/test/helpers";

import { TransientModelRequestFailure } from "../../../packages/execution-control/src/index";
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
import { buildContextRows, buildModelCallRows, buildToolCallRows, observeHeadlessAdapter, writeTrialDiagnostics } from "../src/headless-diagnostics";
import { MAX_DIAGNOSTIC_FILE_BYTES } from "../src/headless-diagnostics";
import type { TrajectoryEvent } from "../../../packages/runtime/src/index";

test("headless reads a single remaining request count across streamed and non-streamed calls", async () => {
    const controller = new AbortController();
    let entered = 0;
    const response = textResponse("done");
    const adapter: LLMAdapter = {
        async generate() { entered++; return response; },
        async *stream() { entered++; yield { kind: "completed", response }; },
    };
    const scoped = observeHeadlessAdapter(adapter, { limit: 2, controller });
    const request = { messages: [{ role: "user", content: "Check the count." }] } as const;
    assert.equal(scoped.readAverageRequestMs(), undefined);
    assert.equal(scoped.readRemainingRequests(), 2);
    await scoped.adapter.generate(request);
    assert.ok(scoped.readAverageRequestMs()! > 0);
    assert.equal(scoped.readRemainingRequests(), 1);
    for await (const event of scoped.adapter.stream!(request)) assert.equal(event.kind, "completed");
    assert.equal(scoped.readRemainingRequests(), 0);
    await assert.rejects(scoped.adapter.generate(request), { name: "AbortError" });
    assert.equal(controller.signal.reason, "request_limit");
    assert.equal(entered, 2);
    assert.equal(observeHeadlessAdapter(adapter).readRemainingRequests(), undefined);
});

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

function probeTool(id: string, description = `Probe tool ${id}`, output = "Probed"): Tool<{ value: string }> {
    return {
        definition: {
            id,
            description,
            inputBinding: createTestBinding("test." + id, objectInputSchema({ value: { type: "string" } })),
            isReadOnly: true,
        },
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute() {
            return { kind: "success", output: { text: output }, summary: "Probed" };
        },
    };
}

async function observeNativeGoal(options: {
    readonly intent: string;
    readonly toolIds: readonly string[];
    readonly tools: readonly Tool<any>[];
    readonly toolValues?: readonly string[];
}) {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-context-observation-"));
    const home = join(root, "home"), cwd = join(root, "workspace");
    await Promise.all([mkdir(home), mkdir(cwd)]);
    const observations: ModelContextObservation[] = [];
    const requests: unknown[] = [];
    let count = 0;
    const server = createServer(async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk);
        requests.push(JSON.parse(Buffer.concat(chunks).toString()));
        const index = count++;
        const toolValue = options.toolValues === undefined ? undefined : options.toolValues[index - 1];
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        const emit = (value: unknown) => res.write("data: " + JSON.stringify(value) + "\n\n");
        const toolCall = (toolId: string, args: Record<string, unknown>) => emit({
            id: "msg-" + index, model: "fixture-model",
            choices: [{ index: 0, delta: {
                role: "assistant",
                tool_calls: [{ type: "function", index: 0, id: "probe-" + index,
                    function: { name: toolId, arguments: JSON.stringify(args) } }],
            }, finish_reason: "tool_calls" }],
        });
        if (options.toolValues !== undefined && index === 0) {
            toolCall("system_find_tools", { query: "probe" });
        } else if (toolValue !== undefined) {
            toolCall("probe", { value: toolValue });
        } else {
            emit({
                id: "msg-" + index, model: "fixture-model",
                choices: [{ index: 0, delta: { role: "assistant", content: "Finished fixture." }, finish_reason: "stop" }],
            });
        }
        emit({
            id: "msg-" + index, model: "fixture-model", choices: [],
            usage: { prompt_tokens: 100, completion_tokens: 10, prompt_tokens_details: { cached_tokens: 20 } },
        });
        res.end("data: [DONE]\n\n");
    });
    await new Promise<void>((ok, err) => { server.once("error", err); server.listen(0, "127.0.0.1", ok); });
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const runtime = await createRuntimeComposition({
        cwd, dataDirectory: join(root, "data"),
        env: {
            HOME: home, LAZYGOAL_HOME: home,
            LLM_PROVIDER: "openai-compatible", LLM_MODEL: "fixture-model",
            LLM_BASE_URL: "http://127.0.0.1:" + address.port + "/v1", LLM_API_KEY: "loopback-only",
            LLM_CONTEXT_WINDOW_TOKENS: "128000", LLM_MAX_OUTPUT_TOKENS: "4096",
        },
        profile: { id: "context-test", systemPrompt: "Follow the fixture task.", instructions: [], toolIds: [...options.toolIds] },
        toolRegistry: new InMemoryToolRegistry(options.tools.map(createTestToolRegistration)),
        onModelContextObservation: (observation) => { observations.push(observation); },
    });
    try {
        await runtime.commands.launch({ goalId: "goal-context", intent: options.intent });
        const goal = await runtime.workspaceGoalStore.restore("goal-context");
        return { observations, requests, goal };
    } finally {
        await runtime.resources.closeAll();
        await new Promise<void>(ok => server.close(() => ok()));
        await rm(root, { recursive: true, force: true });
    }
}

test("context 行按实际请求互斥分段，仅工具结果长度不同时只改变工具观察分项", async () => {
    const short = await observeNativeGoal({
        intent: "Use the probe tool.", toolIds: ["probe"], tools: [probeTool("probe", undefined, "short")],
        toolValues: ["same"],
    });
    const long = await observeNativeGoal({
        intent: "Use the probe tool.", toolIds: ["probe"],
        tools: [probeTool("probe", undefined, "a much longer observed value")],
        toolValues: ["same"],
    });
    for (const run of [short, long]) {
        assert.equal(run.goal?.state.run.status, "completed", JSON.stringify(run.goal?.state.run.stopReason));
        assert.equal(run.observations.length, 3);
    }
    const shortRow = buildContextRows(short.observations)[2]!;
    const longRow = buildContextRows(long.observations)[2]!;
    assert.deepEqual({
        systemPrompt: shortRow.parts.systemPrompt, toolDefinitions: shortRow.parts.toolDefinitions,
        currentTask: shortRow.parts.currentTask, historyMessages: shortRow.parts.historyMessages,
    }, {
        systemPrompt: longRow.parts.systemPrompt, toolDefinitions: longRow.parts.toolDefinitions,
        currentTask: longRow.parts.currentTask, historyMessages: longRow.parts.historyMessages,
    });
    assert.ok(shortRow.parts.toolObservations > 0, "工具结果计入工具观察分项");
    assert.ok(longRow.parts.toolObservations > shortRow.parts.toolObservations);
    assert.equal(
        longRow.total - shortRow.total,
        (longRow.parts.toolObservations - shortRow.parts.toolObservations) + (longRow.parts.other - shortRow.parts.other),
    );
    assert.equal(shortRow.messageCount, longRow.messageCount);
    assert.equal(shortRow.toolCount, longRow.toolCount);
    assert.ok(shortRow.toolCount > 0);
    assert.equal(shortRow.method, "character-v1");
    assert.equal(shortRow.unit, "character");
});

test("context 行在仅工具定义变化时改变工具定义分项，发送前失败不产生虚构行", async () => {
    const observe = async (toolCount: number) => {
        const observations: ModelContextObservation[] = [];
        const tools = [
            { id: "probe", description: "Probe tool", parametersSchema: { type: "object" } },
            ...(toolCount === 2 ? [{ id: "other", description: "Another probe tool with a longer description.", parametersSchema: { type: "object" } }] : []),
        ];
        await callModel({
            adapter: { async generate() { return textResponse("ok"); } },
            contextObserver: (observation) => { observations.push(observation); },
            contextEstimator: {
                method: "character-v1", unit: "character",
                estimate: (input) => typeof input === "string" ? input.length : JSON.stringify(input).length,
            },
        }, {
            context: {
                goalId: "goal-1", runId: "run-1", stepIndex: 1, modelId: "fixture-model",
                conversationMessages: [{ role: "user", content: "Task" }],
                conversationOrigins: ["task"], sections: [],
            },
            request: {
                messages: [{ role: "system", content: "sys" }, { role: "user", content: "Task" }],
                tools,
            },
            stage: "decide",
        });
        return observations[0]!;
    };
    const one = await observe(1);
    const two = await observe(2);
    assert.equal(one.toolCount, 1);
    assert.equal(two.toolCount, 2);
    assert.ok(two.parts.toolDefinitions > one.parts.toolDefinitions);
    assert.equal(two.total - one.total, two.parts.toolDefinitions - one.parts.toolDefinitions);
    assert.deepEqual(
        [one.parts.systemPrompt, one.parts.currentTask, one.parts.historyMessages, one.parts.toolObservations, one.parts.other],
        [two.parts.systemPrompt, two.parts.currentTask, two.parts.historyMessages, two.parts.toolObservations, two.parts.other],
    );

    const failed = await observeNativeGoal({
        intent: "超长输入无法装入固定预算".repeat(80_000), toolIds: ["probe"], tools: [probeTool("probe")],
    });
    assert.equal(failed.goal?.state.run.status, "failed");
    assert.equal(failed.requests.length, 0);
    assert.equal(failed.observations.length, 0, "无实际请求不生成零用量上下文");
});

test("观察通道隔离回调与计量错误，未知压缩截断状态写 null", async () => {
    const messages = [
        { role: "system" as const, content: "sys" },
        { role: "user" as const, content: "same" },
        { role: "user" as const, content: "other input" },
    ];
    const tools = [{ id: "probe", description: "d", parametersSchema: { type: "object" } }];
    const make = async (observer: (observation: ModelContextObservation) => void, estimateFails = false) => {
        const received: { request: LLMRequest | null } = { request: null };
        const response = await callModel({
            adapter: { async generate(request) { received.request = request; return textResponse("ok"); } },
            contextObserver: observer,
            contextEstimator: {
                method: "character-v1", unit: "character",
                estimate(input) {
                    if (estimateFails) throw new Error("estimate failed");
                    return typeof input === "string" ? input.length : JSON.stringify(input).length;
                },
            },
        }, {
            context: {
                goalId: "goal-1", runId: "run-1", stepIndex: 1, modelId: "fixture-model",
                conversationMessages: [{ role: "user", content: "same" }, { role: "user", content: "same" }],
                conversationOrigins: ["task", "history"], sections: [],
            },
            contextState: { compaction: null, truncation: null },
            request: { messages, tools },
            stage: "decide",
        });
        assert.deepEqual(received.request?.messages, messages, "观察不修改模型消息");
        assert.deepEqual(received.request?.tools, tools, "观察不修改工具定义");
        return response;
    };
    const observations: ModelContextObservation[] = [];
    const response = await make(observation => { observations.push(observation); });
    assert.equal(response.response.blocks[0]?.type, "text");
    assert.equal(observations.length, 1);
    const observation = observations[0]!;
    assert.equal(observation.compaction, null);
    assert.equal(observation.truncation, null);
    assert.equal(observation.parts.systemPrompt > 0, true);
    assert.ok(observation.parts.other > 0, "重复身份无法归类时计入其他");
    assert.equal(observation.parts.currentTask, 0, "混合历史不将歧义内容计作当前任务");
    assert.equal(observation.total, Object.values(observation.parts).reduce((sum, value) => sum + value, 0));
    assert.equal(observation.toolCount, 1);

    const ignored: ModelContextObservation[] = [];
    await make(() => { throw new Error("observer failed"); });
    assert.equal((await make(observation => { ignored.push(observation); }, true)).response.blocks[0]?.type, "text");
    assert.equal(ignored.length, 0, "计量失败不生成行也不影响调用");
});

test("重试沿用内容仍产生独立上下文行", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-context-retry-"));
    const home = join(root, "home"), cwd = join(root, "workspace");
    await Promise.all([mkdir(home), mkdir(cwd)]);
    const observations: ModelContextObservation[] = [];
    let calls = 0;
    const adapter: LLMAdapter = {
        async generate(): Promise<LLMResponse> {
            calls += 1;
            if (calls === 1) throw new TransientModelRequestFailure("timeout", { retryAfterMs: 0 });
            return textResponse("Finished.");
        },
    };
    const runtime = await createRuntimeComposition({
        cwd, dataDirectory: join(root, "data"),
        env: { HOME: home, LAZYGOAL_HOME: home },
        adapter,
        profile: { id: "retry-test", systemPrompt: "Follow.", instructions: [], toolIds: [] },
        onModelContextObservation: (observation) => { observations.push(observation); },
    });
    try {
        await runtime.commands.launch({ goalId: "retry-goal", intent: "Retry once." });
        const rows = buildContextRows(observations);
        assert.equal(rows.length, 2, "重试沿用内容仍分行");
        assert.notEqual(rows[0]!.callId, rows[1]!.callId);
        assert.deepEqual(rows[0]!.parts, rows[1]!.parts);
        assert.equal(rows[0]!.total, rows[1]!.total);
    } finally {
        await runtime.resources.closeAll();
        await rm(root, { recursive: true, force: true });
    }
});

test("context 行拒绝重复冲突与跨 Run 观察", () => {
    const base: ModelContextObservation = {
        goalId: "goal-1", runId: "run-1", callId: "call-1", stepIndex: 1, stage: "decide",
        occurredAt: "2026-01-01T00:00:00.000Z", method: "character-v1", unit: "character",
        total: 10, messageCount: 1, toolCount: 0,
        parts: { systemPrompt: 0, toolDefinitions: 0, currentTask: 10, historyMessages: 0, toolObservations: 0, other: 0 },
        compaction: false, truncation: false,
    };
    assert.equal(buildContextRows([base, base]).length, 1);
    assert.throws(
        () => buildContextRows([base, { ...base, parts: { ...base.parts, currentTask: 11 } }]),
        /Conflicting context observations/,
    );
    assert.throws(
        () => buildContextRows([base, { ...base, callId: "call-2", runId: "run-2" }]),
        /identity/,
    );
});

function traceEvent(sequence: number, type: string, fields: {
    actionId?: string;
    executionUnitId?: string;
    stepIndex?: number;
    payload?: Record<string, unknown>;
    occurredAt?: string;
    goalId?: string;
    runId?: string;
} = {}): TrajectoryEvent {
    const { payload, ...envelope } = fields;
    return {
        eventSchemaVersion: 1,
        eventId: "event-" + sequence,
        sequence,
        occurredAt: fields.occurredAt ?? new Date(Date.UTC(2026, 0, 1, 0, 0, sequence)).toISOString(),
        goalId: fields.goalId ?? "goal-1",
        runId: fields.runId ?? "run-1",
        phase: "executing",
        eventType: type,
        payload: { type, ...payload },
        ...(envelope.actionId === undefined ? {} : { actionId: envelope.actionId }),
        ...(envelope.executionUnitId === undefined ? {} : { executionUnitId: envelope.executionUnitId }),
        ...(envelope.stepIndex === undefined ? {} : { stepIndex: envelope.stepIndex }),
    } as unknown as TrajectoryEvent;
}

test("tool-calls 从已提交事件重建同名交错动作、重试与中文字节数", () => {
    const chineseInput = { command: "echo 中文" };
    const inputJson = JSON.stringify(chineseInput);
    const observationA = { kind: "success", output: { text: "done", truncated: true }, summary: "ok" };
    const events: TrajectoryEvent[] = [
        traceEvent(1, "action_staged", { actionId: "raw-a", payload: { action: { actionId: "raw-a", toolId: "bash" }, approvalStatus: "approved" } }),
        traceEvent(2, "tool_attempt_started", { actionId: "raw-a", payload: { actionId: "raw-a", attempt: 1 } }),
        traceEvent(3, "tool_started", { actionId: "raw-a", executionUnitId: "unit-1", stepIndex: 2,
            payload: { actionId: "raw-a", toolId: "bash", input: chineseInput } }),
        traceEvent(4, "action_staged", { actionId: "raw-b", payload: { action: { actionId: "raw-b", toolId: "bash" }, approvalStatus: "approved" } }),
        traceEvent(5, "tool_attempt_started", { actionId: "raw-b", payload: { actionId: "raw-b", attempt: 1 } }),
        traceEvent(6, "tool_started", { actionId: "raw-b", payload: { actionId: "raw-b", toolId: "bash", input: { command: "false" } } }),
        traceEvent(7, "tool_attempt_failed", { actionId: "raw-a", payload: { actionId: "raw-a", attempt: 1, reason: "timeout" } }),
        traceEvent(8, "tool_attempt_started", { actionId: "raw-a", payload: { actionId: "raw-a", attempt: 2 } }),
        traceEvent(9, "tool_started", { actionId: "raw-a", payload: { actionId: "raw-a", toolId: "bash", input: chineseInput } }),
        traceEvent(10, "tool_finished", { actionId: "raw-b", payload: { actionId: "raw-b", toolId: "bash",
            observation: { kind: "failure", code: "TOOL_EXECUTION_ERROR", message: "free canary", retryable: false } } }),
        traceEvent(11, "observation_recorded", { actionId: "raw-b", payload: { actionId: "raw-b",
            observation: { kind: "failure", code: "TOOL_EXECUTION_ERROR", message: "free canary", retryable: false } } }),
        traceEvent(12, "tool_finished", { actionId: "raw-a", payload: { actionId: "raw-a", toolId: "bash", observation: observationA } }),
        traceEvent(13, "observation_recorded", { actionId: "raw-a", payload: { actionId: "raw-a", observation: observationA } }),
    ];
    const rows = buildToolCallRows({ goalId: "goal-1", runId: "run-1", events });
    assert.equal(rows.length, 2);
    const [rowA, rowB] = rows;
    assert.equal(rowA!.actionId, "raw-a");
    assert.equal(rowB!.actionId, "raw-b");
    assert.equal(rowA!.toolId, "bash");
    assert.equal(rowA!.attempts, 2);
    assert.deepEqual([rowA!.sequenceStart, rowA!.sequenceEnd], [1, 13]);
    assert.deepEqual([rowB!.sequenceStart, rowB!.sequenceEnd], [4, 11]);
    assert.equal(rowA!.executionUnitId, "unit-1");
    assert.equal(rowA!.stepIndex, 2);
    assert.equal(rowA!.inputBytes, Buffer.byteLength(inputJson, "utf8"));
    assert.ok(rowA!.inputBytes! > inputJson.length, "中文字符按 UTF-8 字节计量");
    assert.equal(rowA!.outputBytes, Buffer.byteLength(JSON.stringify(observationA), "utf8"));
    assert.equal(rowA!.outputTruncated, true);
    assert.equal(rowA!.outcome, "success");
    assert.equal(rowB!.outcome, "failure");
    assert.equal(rowB!.errorCode, "TOOL_EXECUTION_ERROR");
    assert.equal(rowA!.durationMs, 10_000);
    assert.equal(rowA!.startedAt, events[2]!.occurredAt);
    assert.equal(rowA!.endedAt, events[12]!.occurredAt);
    assert.ok(!JSON.stringify(rows).includes("free canary"));
    assert.ok(!JSON.stringify(rows).includes("echo 中文"));
});

test("tool-calls 区分有证据取消与未知结果，且不使用未提交尾部事件", () => {
    const toolInput = { command: "sleep 20" };
    const interrupted: TrajectoryEvent[] = [
        traceEvent(20, "tool_attempt_started", { actionId: "raw-c", payload: { actionId: "raw-c", attempt: 1 } }),
        traceEvent(21, "tool_started", { actionId: "raw-c", payload: { actionId: "raw-c", toolId: "bash", input: toolInput } }),
        traceEvent(22, "run_interrupt_requested", { payload: { requestId: "r-1" } }),
        traceEvent(23, "run_interrupted_action_unknown", { actionId: "raw-c", payload: { requestId: "r-1", actionId: "raw-c", toolId: "bash" } }),
        traceEvent(24, "run_cancelled", { payload: { reason: "user_interrupt" } }),
    ];
    const cancelled = buildToolCallRows({ goalId: "goal-1", runId: "run-1", events: interrupted });
    assert.equal(cancelled.length, 1);
    assert.equal(cancelled[0]!.outcome, "cancelled");
    assert.equal(cancelled[0]!.startedAt, interrupted[1]!.occurredAt);
    assert.equal(cancelled[0]!.endedAt, null);
    assert.equal(cancelled[0]!.durationMs, null);
    assert.equal(cancelled[0]!.outputBytes, null);
    assert.equal(cancelled[0]!.attempts, 1);

    const unfinished = [
        traceEvent(30, "tool_attempt_started", { actionId: "raw-d", payload: { actionId: "raw-d", attempt: 1 } }),
        traceEvent(31, "tool_started", { actionId: "raw-d", payload: { actionId: "raw-d", toolId: "bash", input: toolInput } }),
    ];
    // 尾部事件不传入：只使用已提交事件，不用下一动作或尾部推算。
    const tail = [traceEvent(32, "tool_finished", { actionId: "raw-d", payload: { actionId: "raw-d", toolId: "bash",
        observation: { kind: "success", output: "late", summary: "late" } } })];
    assert.equal(tail.length, 1);
    const unknown = buildToolCallRows({ goalId: "goal-1", runId: "run-1", events: unfinished });
    assert.equal(unknown.length, 1);
    assert.equal(unknown[0]!.outcome, "unknown");
    assert.equal(unknown[0]!.endedAt, null);
    assert.equal(unknown[0]!.durationMs, null);
    assert.equal(unknown[0]!.outputBytes, null);
    assert.notEqual(unknown[0]!.outcome, cancelled[0]!.outcome);
    assert.throws(
        () => buildToolCallRows({ goalId: "goal-1", runId: "run-1", events: [traceEvent(40, "tool_started", {
            actionId: "raw-e", goalId: "other-goal", payload: { actionId: "raw-e", toolId: "bash", input: {} },
        })] }),
        /Cross-run/,
    );
});

test("无法安全匹配的外部标识按 Trial 内局部编号投影", () => {
    const rawActionId = "外部 / 自由标识 canary";
    const events: TrajectoryEvent[] = [
        traceEvent(1, "tool_attempt_started", { actionId: rawActionId, payload: { actionId: rawActionId, attempt: 1 } }),
        traceEvent(2, "tool_started", { actionId: rawActionId, payload: { actionId: rawActionId, toolId: "bash", input: { command: "true" } } }),
    ];
    const rows = buildToolCallRows({ goalId: "goal-1", runId: "run-1", events });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.actionId, "action-1");
    assert.ok(!JSON.stringify(rows).includes("canary"));
});

function contextObservation(callId: string): ModelContextObservation {
    return {
        goalId: "goal-1", runId: "run-1", callId, stepIndex: 1, stage: "decide",
        occurredAt: "2026-01-01T00:00:00.000Z", method: "character-v1", unit: "character",
        total: 10, messageCount: 1, toolCount: 0,
        parts: { systemPrompt: 0, toolDefinitions: 0, currentTask: 10, historyMessages: 0, toolObservations: 0, other: 0 },
        compaction: false, truncation: false,
    };
}

test("调用指标不可读时跳过用量明细，不影响上下文或工具明细", async () => {
    const dir = await mkdtemp(join(tmpdir(), "lazygoal-diag-missing-metrics-"));
    try {
        const status = await writeTrialDiagnostics({
            outputDir: dir, goalId: "goal-1", runId: "run-1",
            modelCalls: null, observations: [contextObservation("call-1")], events: [],
        });
        assert.deepEqual(status, { modelCalls: "skipped", context: "written", toolCalls: "written" });
        await assert.rejects(readFile(join(dir, "model-calls.jsonl"), "utf8"), /ENOENT/);
        assert.match(await readFile(join(dir, "context.jsonl"), "utf8"), /"callId":"call-1"/);
        assert.equal(await readFile(join(dir, "tool-calls.jsonl"), "utf8"), "");
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
});

test("writeTrialDiagnostics 隔离单文件导出失败与超限且不抛错", async () => {
    const dir = await mkdtemp(join(tmpdir(), "lazygoal-diag-export-"));
    try {
        // 让 model-calls.jsonl 路径不可写（已存在的目录），其余文件仍应正常写出。
        await mkdir(join(dir, "model-calls.jsonl"));
        const status = await writeTrialDiagnostics({
            outputDir: dir, goalId: "goal-1", runId: "run-1",
            modelCalls: { records: [], gaps: [] }, observations: [contextObservation("call-1")], events: [],
        });
        assert.equal(status.modelCalls, "skipped");
        assert.equal(status.context, "written");
        assert.equal(status.toolCalls, "written");
        assert.equal((await readFile(join(dir, "context.jsonl"), "utf8")).trimEnd().split("\n").length, 1);
        assert.equal(await readFile(join(dir, "tool-calls.jsonl"), "utf8"), "");

        const big = await mkdtemp(join(tmpdir(), "lazygoal-diag-export-big-"));
        try {
            const observations = Array.from({ length: 8000 }, (_, index) => contextObservation("call-" + index));
            const oversized = await writeTrialDiagnostics({
                outputDir: big, goalId: "goal-1", runId: "run-1",
                modelCalls: { records: [], gaps: [] }, observations, events: [],
            });
            assert.ok(observations.length > 0);
            assert.equal(oversized.context, "skipped", "超过 2 MiB 的明细文件被跳过");
            assert.equal(oversized.modelCalls, "written");
            assert.equal(oversized.toolCalls, "written");
            await assert.rejects(readFile(join(big, "context.jsonl"), "utf8"), /ENOENT/);
            const sample = JSON.stringify(buildContextRows([contextObservation("call-0")])[0]);
            assert.ok(Buffer.byteLength(sample) * 8000 > MAX_DIAGNOSTIC_FILE_BYTES);
        } finally {
            await rm(big, { recursive: true, force: true });
        }
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
});

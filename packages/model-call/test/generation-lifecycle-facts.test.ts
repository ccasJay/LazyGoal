import assert from "node:assert/strict";
import { test } from "node:test";

import {
    ModelOutputTruncatedError,
    type LLMAdapter,
    type LLMRequest,
    type LLMResponse,
    type LLMStreamEvent,
} from "../../llm-core/src/index";
import { blockResponse, textResponse } from "../../llm-core/test/response-fixtures";
import type {
    ModelCallMetricRecord,
    ModelCallMetricsRecorder,
} from "../../runtime/src/index";
import type { ModelResponseProgressFact } from "../../runtime/src/execution-lifecycle";
import { callModel, type ModelCallContext } from "../src/index";

const REQUEST: LLMRequest = { messages: [{ role: "user", content: "hello" }] };

function context(): ModelCallContext {
    return {
        goalId: "goal-generation",
        runId: "run-generation",
        stepIndex: 1,
        modelId: "test-model",
        conversationMessages: [],
        sections: [],
    };
}

class CaptureMetrics implements ModelCallMetricsRecorder {
    readonly records: ModelCallMetricRecord[] = [];
    async record(record: ModelCallMetricRecord): Promise<void> {
        this.records.push(record);
    }
}

test("协议截断原因经调用层绑定 modelCallId 并保留用量与输出分类", async () => {
    const cause = new ModelOutputTruncatedError(
        { inputTokens: 10, outputTokens: 20, cachedInputTokens: 2 },
        undefined,
        { outputKind: "tool_arguments" },
    );
    const adapter: LLMAdapter = {
        async generate(): Promise<never> {
            throw new Error("Chat Completions response reached its output limit", { cause });
        },
    };
    const metrics = new CaptureMetrics();
    let callId: string | undefined;
    await assert.rejects(callModel({ adapter, metricsRecorder: metrics }, {
        context: context(),
        request: REQUEST,
        stage: "decide",
        modelLifecycle: {
            started(identity) { callId = identity.modelCallId; },
            progress() {},
        },
    }), (error: unknown) => {
        assert.ok(error instanceof ModelOutputTruncatedError);
        assert.equal(error.modelCallId, callId);
        assert.ok(error.modelCallId !== undefined);
        assert.equal(error.outputKind, "tool_arguments");
        assert.deepEqual(error.usage, { inputTokens: 10, outputTokens: 20, cachedInputTokens: 2 });
        assert.ok(error.cause instanceof Error);
        return true;
    });
    const finished = metrics.records.find(record => record.recordType === "call_finished");
    assert.ok(finished?.recordType === "call_finished");
    assert.equal(finished.outcome, "failed");
    assert.deepEqual(finished.usage, {
        source: "provider_reported", inputTokens: 10, outputTokens: 20, cachedInputTokens: 2,
    });
});

test("响应完成进度携带供应商实报输出 Token，缺失时保持未定义", async () => {
    for (const [name, response] of [
        ["provider reported", { ...textResponse("done"), providerMetadata: {
            usage: { inputTokens: 5, outputTokens: 7 },
        } }],
        ["missing usage", textResponse("done")],
    ] as const) {
        const adapter: LLMAdapter = {
            async generate(): Promise<LLMResponse> { return response; },
        };
        const progress: ModelResponseProgressFact[] = [];
        await callModel({ adapter }, {
            context: context(),
            request: REQUEST,
            stage: "decide",
            modelLifecycle: { started() {}, progress(_identity, fact) { progress.push(fact); } },
        });
        const completed = progress.find(fact => fact.phase === "response_completed");
        assert.ok(completed, name);
        assert.equal(completed.outputTokens, name === "provider reported" ? 7 : undefined, name);
    }

    const streamAdapter: LLMAdapter = {
        async generate(): Promise<never> { throw new Error("stream adapter must not call generate"); },
        async *stream(): AsyncIterable<LLMStreamEvent> {
            const response = blockResponse({ type: "text", format: "plain", text: "done" });
            const usageResponse: LLMResponse = {
                ...response,
                providerMetadata: { usage: { inputTokens: 3, outputTokens: 11 } },
            };
            yield { kind: "started" };
            yield { kind: "content_block_started", index: 0, blockType: "text", delivery: "incremental", format: "plain" };
            yield { kind: "content_block_delta", index: 0, deltaKind: "text", delta: "done" };
            yield { kind: "content_block_completed", delivery: "incremental", block: response.blocks[0]! };
            yield { kind: "completed", response: usageResponse };
        },
    };
    const streamProgress: ModelResponseProgressFact[] = [];
    await callModel({ adapter: streamAdapter }, {
        context: context(),
        request: REQUEST,
        stage: "decide",
        modelLifecycle: { started() {}, progress(_identity, fact) { streamProgress.push(fact); } },
    });
    const streamedCompleted = streamProgress.find(fact => fact.phase === "response_completed");
    assert.equal(streamedCompleted?.outputTokens, 11);
});

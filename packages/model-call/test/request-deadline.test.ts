import assert from "node:assert/strict";
import { test } from "node:test";

import { ModelRequestDeadlineError, withModelRequestDeadline } from "../../execution-control/src/index";
import {
    ModelOutputTruncatedError,
    type LLMAdapter,
    type LLMRequest,
    type LLMResponse,
    type LLMStreamEvent,
} from "../../llm-core/src/index";
import type { ModelCallMetricRecord, ModelCallMetricsRecorder } from "../../runtime/src/index";
import { callModel, type ModelCallContext } from "../src/index";

const REQUEST: LLMRequest = { messages: [{ role: "user", content: "hello" }] };

function context(): ModelCallContext {
    return {
        goalId: "goal-deadline",
        runId: "run-deadline",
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

test("请求期限中止以独立错误传播，指标记为失败且不伪造用量", async () => {
    const lease = withModelRequestDeadline(undefined, 15);
    const metrics = new CaptureMetrics();
    let started = false;
    const adapter: LLMAdapter = {
        async generate(_request, control): Promise<LLMResponse> {
            started = true;
            return new Promise((_, reject) => {
                const signal = control?.signal;
                signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
            });
        },
    };
    try {
        await assert.rejects(
            callModel({ adapter, metricsRecorder: metrics }, {
                context: context(),
                request: REQUEST,
                stage: "decide",
                ...(lease.control === undefined ? {} : { control: lease.control }),
            }),
            (error: unknown) => error === lease.control?.signal?.reason
                && error instanceof ModelRequestDeadlineError,
        );
    } finally {
        lease.dispose();
    }
    assert.equal(started, true);
    const finished = metrics.records.find(record => record.recordType === "call_finished");
    assert.ok(finished?.recordType === "call_finished");
    assert.equal(finished.outcome, "failed");
    assert.deepEqual(finished.usage, { source: "unavailable" });
    assert.equal(finished.requestDurationMs !== undefined && finished.requestDurationMs >= 0, true);
});

test("流式请求期限中止同样以期限错误传播，外部取消仍为 ExecutionAbortedError", async () => {
    const lease = withModelRequestDeadline(undefined, 15);
    const streamAdapter: LLMAdapter = {
        async generate(): Promise<never> { throw new Error("stream adapter must not call generate"); },
        async *stream(_request, control): AsyncIterable<LLMStreamEvent> {
            yield { kind: "started" };
            await new Promise<void>((resolve) => {
                control?.signal?.addEventListener("abort", () => resolve(), { once: true });
            });
            throw new DOMException("Aborted", "AbortError");
        },
    };
    try {
        await assert.rejects(
            callModel({ adapter: streamAdapter }, {
                context: context(),
                request: REQUEST,
                stage: "decide",
                ...(lease.control === undefined ? {} : { control: lease.control }),
            }),
            (error: unknown) => error instanceof ModelRequestDeadlineError,
        );
    } finally {
        lease.dispose();
    }

    const parent = new AbortController();
    const cancelledLease = withModelRequestDeadline({ signal: parent.signal }, 5_000);
    const hanging: LLMAdapter = {
        async generate(_request, control): Promise<LLMResponse> {
            return new Promise((_, reject) => {
                control?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
                parent.abort("user_cancel");
            });
        },
    };
    try {
        await assert.rejects(
            callModel({ adapter: hanging }, {
                context: context(),
                request: REQUEST,
                stage: "decide",
                ...(cancelledLease.control === undefined ? {} : { control: cancelledLease.control }),
            }),
            (error: unknown) => error instanceof Error && error.name === "ExecutionAbortedError",
        );
    } finally {
        cancelledLease.dispose();
    }
});

test("模型截断错误仍优先于普通失败分类", async () => {
    const adapter: LLMAdapter = {
        async generate(): Promise<LLMResponse> {
            throw new ModelOutputTruncatedError({ inputTokens: 1, outputTokens: 2 }, undefined, { outputKind: "visible_text" });
        },
    };
    await assert.rejects(
        callModel({ adapter }, { context: context(), request: REQUEST, stage: "decide" }),
        (error: unknown) => error instanceof ModelOutputTruncatedError,
    );
});

import assert from "node:assert/strict";
import { test } from "node:test";

import { readNormalizedUsage } from "../../llm-core/src/index";
import { toGenerateContentResponse } from "../src/events";

test("Gemini 生成量包含候选和有效推理计数，缺失或异常明细不污染总量", () => {
    function measure(thoughtsTokenCount?: number) {
        const response = toGenerateContentResponse({
            candidates: [{ finishReason: "STOP", content: { parts: [{ text: "OK" }] } }],
            usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 3, thoughtsTokenCount },
        }, {
            identity: { provider: "google", endpoint: "https://example.com", model: "test", protocol: "gemini-content" },
            request: { messages: [{ role: "user", content: "A" }] }, textFormat: "plain",
        });
        return readNormalizedUsage(response.providerMetadata);
    }
    assert.deepEqual(measure(4), { inputTokens: 12, outputTokens: 7, reasoningTokens: 4 });
    assert.deepEqual(measure(0), { inputTokens: 12, outputTokens: 3, reasoningTokens: 0 });
    assert.deepEqual(measure(), { inputTokens: 12, outputTokens: 3 });
    assert.deepEqual(measure(0.5), measure());
});

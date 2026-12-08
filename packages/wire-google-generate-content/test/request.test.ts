import assert from "node:assert/strict";
import { test } from "node:test";

import { buildGenerateContentRequest } from "../src/request";
import { restoreGeminiResponseProjection } from "../src/schema";
import type { LLMRequest, NativeConversationIdentity } from "../../llm-core/src/index";

test("Gemini 沿用隐式缓存，亲和标识与断点不修改请求体", () => {
    const model = "gemini-2.5-flash";
    const identity: NativeConversationIdentity = {
        provider: "google",
        endpoint: "https://generativelanguage.googleapis.com/v1beta",
        model,
        protocol: "gemini-content",
    };
    const request: LLMRequest = {
        messages: [{ role: "system", content: "固定系统指令" }, { role: "user", content: "动态正文" }],
    };
    const options = { model, identity };
    assert.deepEqual(buildGenerateContentRequest({
        ...request,
        promptCacheAffinity: "goal-1",
        promptCacheBreakpoints: [{ after: "system" }],
    }, options), buildGenerateContentRequest(request, options));
});


test("Gemini compact evidence does not coerce strings in another union or undeclared result branch", () => {
    const array = { type: "array", items: { type: "integer", minimum: 0 } };
    const schema = {
        type: "object",
        properties: {
            result: { anyOf: [
                {
                    type: "object",
                    properties: { kind: { enum: ["nullable"] }, evidenceSequences: { anyOf: [array, { type: "null" }] } },
                    required: ["kind", "evidenceSequences"],
                    additionalProperties: false,
                },
                {
                    type: "object",
                    properties: { kind: { enum: ["string"] }, evidenceSequences: { anyOf: [array, { type: "string" }] } },
                    required: ["kind", "evidenceSequences"],
                    additionalProperties: false,
                },
            ] },
        },
    };
    for (const [kind, wireValue, expected] of [
        ["nullable", "12,15", [12, 15]],
        ["nullable", null, null],
        ["nullable", "__lazygoal_absent__", "__lazygoal_absent__"],
        ["string", "12,15", "12,15"],
        ["unknown", "12,15", "12,15"],
    ] as const) {
        const text = JSON.stringify({ result: { kind, evidenceSequences: wireValue } });
        assert.deepEqual(JSON.parse(restoreGeminiResponseProjection(text, schema)), {
            result: { kind, evidenceSequences: expected },
        });
    }
});

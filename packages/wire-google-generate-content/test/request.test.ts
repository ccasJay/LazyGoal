import assert from "node:assert/strict";
import { test } from "node:test";

import { buildGenerateContentRequest } from "../src/request";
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

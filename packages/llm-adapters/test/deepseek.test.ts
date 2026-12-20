import assert from "node:assert/strict";
import test from "node:test";

import type { LLMConfig } from "../../llm-core/src/index";
import {
    ChatCompletionsAdapter,
    DEFAULT_DEEPSEEK_BASE_URL,
    createDeepSeekAdapter,
    createDeepSeekProviderAdapter,
} from "../src/index";

const CONFIG: LLMConfig = {
    provider: "deepseek",
    apiKey: "deepseek-key",
    model: "deepseek-chat",
};

test("DeepSeek 适配器声明固定端点、目录与 Chat Completions 协议", () => {
    const definition = createDeepSeekProviderAdapter();
    assert.equal(definition.id, "deepseek");
    assert.equal(definition.protocol, "chat-completions");
    assert.equal(definition.catalog.provider, "deepseek");
    assert.equal(definition.catalog.protocol, "chat-completions");
    assert.equal(typeof definition.catalog.discover, "function");
    assert.ok(definition.createAdapter(CONFIG) instanceof ChatCompletionsAdapter);
});

test("DeepSeek 请求发往官方端点并只带 Bearer 认证", async () => {
    let captured: { readonly url: string; readonly headers: Record<string, string>; readonly body: Record<string, any> } | undefined;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
        captured = {
            url: String(url),
            headers: init?.headers as Record<string, string>,
            body: JSON.parse(String(init?.body)) as Record<string, any>,
        };
        return new Response(JSON.stringify({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
        });
    }) as typeof fetch;
    try {
        await createDeepSeekAdapter({ ...CONFIG, model: "deepseek-flash", reasoningEfforts: ["high", "max"] }).generate({
            reasoningEffort: "high",
            messages: [{ role: "user", content: "hi" }],
            structuredOutput: { name: "answer", schema: { type: "object" } },
        });
    } finally {
        globalThis.fetch = originalFetch;
    }
    assert.ok(captured);
    assert.equal(captured.url, `${DEFAULT_DEEPSEEK_BASE_URL}/chat/completions`);
    assert.equal(captured.headers.Authorization, "Bearer deepseek-key");
    assert.equal(captured.headers["User-Agent"], undefined);
    assert.equal(captured.body.response_format, undefined);
    assert.equal(captured.body.reasoning_effort, "high");
});

test("DeepSeek 流式请求显式请求用量以保留截断计量", async () => {
    const originalFetch = globalThis.fetch;
    let request: Record<string, unknown> | undefined;
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
        request = JSON.parse(String(init?.body)) as Record<string, unknown>;
        const chunk = {
            id: "call", model: "deepseek-chat",
            choices: [{ index: 0, delta: { content: "done" }, finish_reason: "stop" }],
            usage: { prompt_tokens: 10, completion_tokens: 5 },
        };
        return new Response("data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n", {
            headers: { "Content-Type": "text/event-stream" },
        });
    }) as typeof fetch;
    try {
        const adapter = createDeepSeekAdapter(CONFIG);
        for await (const _event of adapter.stream!({ messages: [{ role: "user", content: "hi" }] })) {}
    } finally {
        globalThis.fetch = originalFetch;
    }
    assert.deepEqual(request?.stream_options, { include_usage: true });
});

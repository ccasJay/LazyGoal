import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { createOpenAIAdapter, createOpenAIChatGPTPlanAdapter } from "../../llm-adapters/src/index";
import type { LLMStreamEvent } from "../../llm-core/src/index";
import { nativeResponseMessage } from "../../model-response/src/index";
import { isModelAssistantMessage } from "../../model-contracts/src/index";

test("Responses streams text and replays committed function calls with matching outputs", async t => {
    const requests: Record<string, unknown>[] = [];
    const calls = ["a", "b"].map(id => ({
        type: "function_call", id: `fc_${id}`, call_id: `call_${id}`,
        name: "read_file", arguments: JSON.stringify({ path: id }), status: "completed",
    }));
    const reasoning = { type: "reasoning", id: "rs_1", summary: [], encrypted_content: "opaque" };
    const message = { type: "message", id: "msg_1", role: "assistant", status: "completed",
        content: [{ type: "output_text", text: "Reading files", annotations: [] }] };
    const terminal = (output: unknown[]) => ({ type: "response.completed", response: {
        id: "resp_1", status: "completed", output,
        usage: { input_tokens: 7, output_tokens: 4, input_tokens_details: { cached_tokens: 0 } },
    } });
    const server = createServer(async (request, response) => {
        let body = "";
        for await (const chunk of request) body += chunk;
        requests.push({ url: request.url, ...JSON.parse(body) });
        response.writeHead(200, { "Content-Type": "text/event-stream" });
        const send = (event: unknown) => response.write(`data: ${JSON.stringify(event)}\n\n`);
        if (requests.length === 1) {
            send({ type: "response.output_text.delta", output_index: 1, content_index: 0, delta: "Reading files" });
            send(terminal([reasoning, message, ...calls]));
        } else if (requests.length === 2) {
            send(terminal([{ ...message, content: [{ type: "output_text", text: "Done", annotations: [] }] }]));
        } else {
            send({ type: "response.output_item.added", output_index: 0, item: calls[0] });
        }
        response.end();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    const address = server.address();
    assert.ok(address !== null && typeof address !== "string");
    const adapter = createOpenAIAdapter({ provider: "openai", model: "test", apiKey: "fixture",
        protocol: "responses", baseURL: `http://127.0.0.1:${address.port}/v1` });
    const user = { role: "user", content: "Read a and b" } as const;
    const events: LLMStreamEvent[] = [];
    for await (const event of adapter.stream!({ messages: [user], tools: [{
        id: "read_file", description: "Read a file", parametersSchema: { type: "object" },
    }] })) events.push(event);
    assert.equal(requests[0]?.url, "/v1/responses");
    assert.equal(requests[0]?.store, false);
    assert.equal(requests[0]?.stream, true);
    assert.ok(events.some(event => event.kind === "content_block_delta" && event.delta === "Reading files"));
    const completed = events.at(-1);
    assert.ok(completed?.kind === "completed");
    assert.deepEqual(completed.response.providerMetadata, { requestId: "resp_1", usage: {
        inputTokens: 7, outputTokens: 4, cachedInputTokens: 0,
    } });
    const assistant = nativeResponseMessage(completed.response);
    assert.ok(isModelAssistantMessage(assistant));
    await adapter.generate({ messages: [user, assistant, ...calls.map(call => ({
        role: "tool" as const, callId: call.call_id, toolId: call.name, content: "found",
    }))] });
    assert.deepEqual(requests[1]?.input, [user, reasoning, message, ...calls,
        ...calls.map(call => ({ type: "function_call_output", call_id: call.call_id, output: "found" }))]);
    await assert.rejects(adapter.generate({ messages: [user] }), /ended without completion/);
});

test("ChatGPT plan inference uses the current bearer and the hosted preview request shape", async t => {
    const tokens = ["access-1", "access-2"];
    const seen: Request[] = [];
    t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
        seen.push(new Request(url, init));
        const payload = { type: "response.completed", response: { status: "completed", output: [{
            type: "message", role: "assistant", content: [{ type: "output_text", text: "Done" }],
        }] } };
        return new Response(`data: ${JSON.stringify(payload)}\n\n`);
    });
    const adapter = createOpenAIChatGPTPlanAdapter("fixture", async () => tokens.shift()!);
    const request = {
        messages: [{ role: "system" as const, content: "Follow the task." }],
        maxOutputTokens: 200,
        tools: [{ id: "read_file", description: "Read a file", parametersSchema: { type: "object" } }],
    };
    await adapter.generate(request);
    await adapter.generate(request);
    assert.deepEqual(seen.map(item => item.url), Array(2).fill("https://api.openai.com/v1/responses"));
    assert.deepEqual(seen.map(item => item.headers.get("Authorization")), ["Bearer access-1", "Bearer access-2"]);
    const body = await seen[0]!.json() as { input: unknown; tools: { type: string; tools: { name: string }[] }[] };
    assert.deepEqual(body.input, [{ role: "developer", content: "Follow the task." }]);
    assert.equal(body.tools[0]?.type, "namespace");
    assert.equal(body.tools[0]?.tools[0]?.name, "read_file");
    assert.equal(Object.hasOwn(body, "max_output_tokens"), false);
    assert.equal(Object.hasOwn(body, "previous_response_id"), false);
});

test("ChatGPT plan distinguishes quota exhaustion and temporary unavailability in HTTP and SSE", async t => {
    let preStream = false;
    let code = "subscription_sharing_usage_limit_exceeded";
    t.mock.method(globalThis, "fetch", async () => {
        const error = { code, message: "Private provider response" };
        if (preStream) return Response.json({ error }, { status: code.endsWith("exceeded") ? 429 : 503 });
        return new Response(`data: ${JSON.stringify({ type: "response.failed", response: { error } })}\n\n`);
    });
    const adapter = createOpenAIChatGPTPlanAdapter("fixture", async () => "access");
    for (preStream of [false, true]) {
        code = "subscription_sharing_usage_limit_exceeded";
        await assert.rejects(adapter.generate({ messages: [] }), {
            name: "ModelRequestFailure", message: /ChatGPT plan usage limit reached/,
        });
        code = "subscription_sharing_usage_unavailable";
        await assert.rejects(adapter.generate({ messages: [] }), {
            kind: "transient_model_request", reason: "service_unavailable",
            message: /ChatGPT plan usage is temporarily unavailable/,
        });
    }
});

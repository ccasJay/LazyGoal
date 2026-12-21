import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { createOpenAIAdapter, createOpenAIChatGPTPlanAdapter, createOpenCodeGoAdapter } from "../../llm-adapters/src/index";
import { createContentBlockStreamTracker, type LLMStreamEvent } from "../../llm-core/src/index";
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
        usage: { input_tokens: 7, output_tokens: 4, output_tokens_details: { reasoning_tokens: 0 }, input_tokens_details: { cached_tokens: 0 } },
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
        inputTokens: 7, outputTokens: 4, reasoningTokens: 0, cachedInputTokens: 0,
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

test("ChatGPT plan streams only the requested reasoning summary and preserves its terminal item", async t => {
    let requestBody: Record<string, unknown> | undefined;
    const summary = "Checking the file and its caller.";
    const finalReasoning = {
        type: "reasoning", id: "rs_summary", summary: [{ type: "summary_text", text: summary }],
        encrypted_content: "opaque-reasoning",
    };
    const finalMessage = {
        type: "message", id: "msg_summary", role: "assistant", status: "completed",
        content: [{ type: "output_text", text: "Review complete.", annotations: [] }],
    };
    t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
        requestBody = JSON.parse(String(init.body)) as Record<string, unknown>;
        const events = [
            { type: "response.output_item.added", output_index: 0,
                item: { type: "reasoning", id: "rs_summary", summary: [], encrypted_content: null } },
            { type: "response.reasoning_text.delta", output_index: 0, content_index: 0,
                item_id: "rs_summary", delta: "private raw reasoning" },
            { type: "response.reasoning_summary_text.delta", output_index: 0, summary_index: 0,
                item_id: "rs_summary", delta: summary.slice(0, 12) },
            { type: "response.reasoning_summary_text.delta", output_index: 0, summary_index: 0,
                item_id: "rs_summary", delta: summary.slice(12) },
            { type: "response.completed", response: {
                id: "resp_summary", status: "completed", output: [finalReasoning, finalMessage],
            } },
        ];
        return new Response(events.map(event => `data: ${JSON.stringify(event)}\n\n`).join(""));
    });
    const adapter = createOpenAIChatGPTPlanAdapter("fixture", async () => "access");
    const events: LLMStreamEvent[] = [];
    for await (const event of adapter.stream!({
        messages: [{ role: "user", content: "Review the file." }],
        reasoningEffort: "high",
    })) events.push(event);

    assert.deepEqual(requestBody?.reasoning, { effort: "high", summary: "auto" });
    assert.deepEqual(requestBody?.include, ["reasoning.encrypted_content"]);
    const tracker = createContentBlockStreamTracker();
    for (const event of events) tracker.accept(event);
    assert.deepEqual(tracker.result().blocks, [
        { index: 0, type: "reasoning", text: summary },
        { index: 1, type: "text", format: "plain", text: "Review complete." },
    ]);
    const deltas = events.filter(event => event.kind === "content_block_delta");
    assert.deepEqual(deltas.map(event => event.kind === "content_block_delta" ? [event.deltaKind, event.delta] : []), [
        ["reasoning", summary.slice(0, 12)], ["reasoning", summary.slice(12)],
    ]);
    assert.equal(JSON.stringify(events).includes("private raw reasoning"), false);
    const completed = events.at(-1);
    assert.ok(completed?.kind === "completed");
    assert.deepEqual(completed.response.continuation?.responseItems?.[0], finalReasoning);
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

/** 起一条只回放给定 SSE 事件的本地 Responses 端点。 */
async function withResponsesServer(
    t: { after: (fn: () => void) => void },
    script: (send: (event: unknown) => void) => void | Promise<void>,
): Promise<string> {
    const server = createServer(async (request, response) => {
        for await (const chunk of request) void chunk;
        response.writeHead(200, { "Content-Type": "text/event-stream" });
        const send = (event: unknown): void => { response.write(`data: ${JSON.stringify(event)}\n\n`); };
        await script(send);
        response.end();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    const address = server.address();
    assert.ok(address !== null && typeof address !== "string");
    return `http://127.0.0.1:${address.port}/v1`;
}

function responsesAdapter(baseURL: string) {
    return createOpenAIAdapter({
        provider: "openai", model: "test", apiKey: "fixture",
        protocol: "responses", baseURL,
    });
}

function functionItem(callId: string, name: string, args: string) {
    return {
        type: "function_call", id: `fc_${callId}`, call_id: callId, name,
        arguments: args, status: "completed",
    };
}

function functionStart(outputIndex: number, callId: string, name: string) {
    return {
        type: "response.output_item.added", output_index: outputIndex,
        item: { type: "function_call", id: `fc_${callId}`, call_id: callId, name, arguments: "", status: "in_progress" },
    };
}

function argumentDelta(outputIndex: number, callId: string, delta: string) {
    return {
        type: "response.function_call_arguments.delta", output_index: outputIndex,
        item_id: `fc_${callId}`, delta,
    };
}

function completedResponse(output: unknown[]) {
    return { type: "response.completed", response: { id: "resp_args", status: "completed", output } };
}

const reasoningItem = (text: string, summary = "", id = "rs_1") => ({
    type: "reasoning", id,
    summary: summary ? [{ type: "summary_text", text: summary }] : [],
    content: [{ type: "reasoning_text", text }],
    encrypted_content: "replay-only",
});
const reasoningStart = (output_index = 0, id = "rs_1") => ({
    type: "response.output_item.added", output_index, item: { type: "reasoning", id, summary: [] },
});
const rawDelta = (delta: string, output_index = 0, item_id = "rs_1", content_index = 0) => ({
    type: "response.reasoning_text.delta", output_index, item_id, content_index, delta,
});
const summaryDelta = (delta: string) => ({
    type: "response.reasoning_summary_text.delta", output_index: 0, item_id: "rs_1", summary_index: 0, delta,
});
const answer = { type: "message", role: "assistant", content: [{ type: "output_text", text: "Done" }] };
const answerDelta = { type: "response.output_text.delta", output_index: 1, content_index: 0, delta: "Done" };

async function readEvents(events: readonly unknown[], plan = false) {
    const adapter = plan
        ? createOpenAIChatGPTPlanAdapter("fixture", async () => "fixture")
        : createOpenCodeGoAdapter({
            provider: "opencode-go", apiKey: "fixture", model: "subq-savant-1.4-free",
            protocol: "responses", reasoningEfforts: ["max"],
        });
    const tracker = createContentBlockStreamTracker();
    const received: LLMStreamEvent[] = [];
    const original = globalThis.fetch;
    try {
        globalThis.fetch = async () => new Response(events.map(event => "data: " + JSON.stringify(event) + "\n\n").join(""));
        for await (const event of adapter.stream!({ messages: [], reasoningEffort: "max" })) {
            tracker.accept(event);
            received.push(event);
        }
        return { response: tracker.result(), received };
    } finally {
        globalThis.fetch = original;
    }
}

test("Go Responses publishes actual reasoning deltas once and preserves the original items for replay", async () => {
    const text = "R".repeat(35_188);
    const item = reasoningItem(text);
    const { response, received } = await readEvents([
        reasoningStart(), rawDelta(text.slice(0, 10)), rawDelta(text.slice(10)),
        answerDelta, completedResponse([item, answer]),
    ]);
    assert.deepEqual(received.flatMap(event => event.kind === "content_block_delta" ? [event.delta] : []),
        [text.slice(0, 10), text.slice(10), "Done"]);
    assert.deepEqual(response.blocks, [
        { index: 0, type: "reasoning", text }, { index: 1, type: "text", format: "plain", text: "Done" },
    ]);
    assert.deepEqual(response.continuation?.responseItems, [item, answer]);
    assert.ok(isModelAssistantMessage(nativeResponseMessage(response)));
});

test("terminal-only reasoning keeps its position ahead of streamed text and calls without fabricating a delta", async () => {
    const call = functionItem("a", "read_file", "{}");
    for (const start of [[], [reasoningStart()]]) {
        const { response, received } = await readEvents([
            ...start, answerDelta, functionStart(2, "a", "read_file"), argumentDelta(2, "a", "{}"),
            completedResponse([reasoningItem("Late"), answer, call]),
        ]);
        assert.deepEqual(response.blocks.map(block => block.type), ["reasoning", "text", "tool_call"]);
        assert.deepEqual(received.flatMap(event => event.kind === "content_block_delta" ? [event.delta] : []), ["Done", "{}"]);
        assert.deepEqual(received.flatMap(event => event.kind === "content_block_completed" ? [event.delivery] : []),
            ["whole", "incremental", "incremental"]);
    }
});

test("one visible source per reasoning item, including mixed raw and summary streams", async () => {
    const item = reasoningItem("Full", "Short");
    for (const [script, expected] of [
        [[rawDelta("Fu"), summaryDelta("Short"), rawDelta("ll")], "Full"],
        [[rawDelta(""), summaryDelta("Short"), rawDelta("Full")], "Short"],
        [[], "Short"],
    ] as const) {
        const { response, received } = await readEvents([
            reasoningStart(), ...script, reasoningStart(1, "rs_2"), rawDelta("Next", 1, "rs_2"),
            completedResponse([item, reasoningItem("Next", "", "rs_2"), answer]),
        ]);
        assert.deepEqual(response.blocks.slice(0, 2), [
            { index: 0, type: "reasoning", text: expected }, { index: 1, type: "reasoning", text: "Next" },
        ]);
        assert.equal(received.flatMap(event => event.kind === "content_block_delta" ? [event.delta] : []).join(""),
            (script.length > 0 ? expected : "") + "Next");
    }
});

test("ChatGPT Plan ignores raw reasoning in deltas and terminal content, including an empty summary", async () => {
    for (const summary of ["", "Public"]) {
        const item = reasoningItem("hidden", summary);
        const { response, received } = await readEvents([
            reasoningStart(), rawDelta("hidden"), answerDelta, completedResponse([item, answer]),
        ], true);
        assert.deepEqual(response.blocks.flatMap(block => block.type === "reasoning" ? [block.text] : []), summary ? [summary] : []);
        assert.doesNotMatch(JSON.stringify(received.filter(event => event.kind !== "completed")), /hidden|replay-only/);
        assert.deepEqual(response.continuation?.responseItems, [item, answer]);
    }
});

test("a complete reasoning item releases the following live text before response.completed", async t => {
    for (const preview of ["", "Visible"]) {
        const item = reasoningItem(preview);
        let release!: () => void;
        const released = new Promise<void>(resolve => { release = resolve; });
        let completed = false;
        const baseURL = await withResponsesServer(t, async send => {
            send(reasoningStart());
            send({ type: "response.output_item.done", output_index: 0, item });
            send(answerDelta);
            await released;
            completed = true;
            send(completedResponse([item, answer]));
        });
        const timer = setTimeout(release, 2_000);
        const observed: string[] = [];
        const tracker = createContentBlockStreamTracker();
        try {
            for await (const event of responsesAdapter(baseURL).stream!({ messages: [] })) {
                tracker.accept(event);
                if (event.kind === "content_block_completed" && event.block.type === "reasoning") {
                    assert.equal(event.delivery, "whole");
                    observed.push(event.block.text);
                }
                if (event.kind !== "content_block_delta") continue;
                assert.equal(completed, false);
                observed.push(event.delta);
                release();
            }
            assert.deepEqual(observed, preview ? [preview, "Done"] : ["Done"]);
            assert.equal(tracker.result().blocks.length, observed.length);
        } finally {
            clearTimeout(timer);
            release();
        }
    }
});

test("terminal-only reasoning preserves interleaved tool argument fragments and their block identities", async () => {
    const { received } = await readEvents([
        functionStart(1, "a", "read_file"), functionStart(2, "b", "read_file"),
        argumentDelta(1, "a", "{"), argumentDelta(2, "b", "{"), argumentDelta(1, "a", "}"), argumentDelta(2, "b", "}"),
        completedResponse([reasoningItem("Late"), functionItem("a", "read_file", "{}"), functionItem("b", "read_file", "{}")]),
    ]);
    assert.deepEqual(received.flatMap(event => event.kind === "content_block_delta" ? [[event.index, event.delta]] : []),
        [[1, "{"], [2, "{"], [1, "}"], [2, "}"]]);
});

test("Responses rejects mismatched reasoning identity, part, text, unsupported content and reordered blocks", async () => {
    const item = reasoningItem("Visible");
    for (const script of [
        [rawDelta("Visible"), completedResponse([item])],
        [reasoningStart(), rawDelta("Visible", 0, "unknown"), completedResponse([item])],
        [reasoningStart(), rawDelta("Visible", 0, "rs_1", 1), completedResponse([item])],
        [reasoningStart(), rawDelta("Visible"), completedResponse([reasoningItem("Different")])],
        [reasoningStart(), completedResponse([{ ...item, id: "changed" }])],
        [reasoningStart(), { type: "response.output_item.done", output_index: 0, item: { ...item, id: "changed" } },
            completedResponse([item])],
        [reasoningStart(), { type: "response.output_item.done", output_index: 0, item },
            completedResponse([reasoningItem("Changed")])],
        [reasoningStart(), { type: "response.output_item.done", output_index: 0, item },
            rawDelta("Visible"), completedResponse([item])],
        [reasoningStart(), completedResponse([answer])],
        [completedResponse([item, item])],
        [completedResponse([{ ...item, content: [{ type: "output_text", text: "Unexpected" }] }])],
        [completedResponse([{ ...item, content: [{ type: "reasoning_text", text: 1 }] }])],
        [answerDelta, completedResponse([answer, answer])],
        [answerDelta, reasoningStart(), rawDelta("Visible"), completedResponse([item, answer])],
    ]) {
        await assert.rejects(readEvents(script), { code: "OPENAI_RESPONSES_PROTOCOL_ERROR" });
    }
});

const READ_TOOLS = [{ id: "read_file", description: "Read a file", parametersSchema: { type: "object" } }];

test("Responses 把交错到达的函数参数片段映射为按调用独立的 tool_arguments 增量", async t => {
    const argsA = JSON.stringify({ path: "README.md" });
    const argsB = JSON.stringify({ summary: "完成正文", evidenceSequences: [] });
    const baseURL = await withResponsesServer(t, async send => {
        send({ type: "response.output_text.delta", output_index: 0, content_index: 0, delta: "先去读文件。" });
        send(functionStart(1, "call_a", "read_file"));
        send(functionStart(2, "call_b", "system_complete_task"));
        // 两个调用交错到达：片段必须回到各自的块索引，不能串段。
        send(argumentDelta(1, "call_a", argsA.slice(0, 9)));
        send(argumentDelta(2, "call_b", argsB.slice(0, 13)));
        send(argumentDelta(1, "call_a", argsA.slice(9)));
        send(argumentDelta(2, "call_b", argsB.slice(13)));
        send(completedResponse([
            { type: "message", id: "msg_1", role: "assistant", status: "completed",
                content: [{ type: "output_text", text: "先去读文件。", annotations: [] }] },
            functionItem("call_a", "read_file", argsA),
            functionItem("call_b", "system_complete_task", argsB),
        ]));
    });
    const adapter = responsesAdapter(baseURL);
    const tracker = createContentBlockStreamTracker();
    const events: LLMStreamEvent[] = [];
    for await (const event of adapter.stream!({ messages: [{ role: "user", content: "go" }], tools: READ_TOOLS })) {
        tracker.accept(event);
        events.push(event);
    }
    // 正文与两个工具调用的已发片段都与终态逐字一致，块流契约由追踪器核验通过。
    assert.deepEqual(tracker.result().blocks.map(block => block.type), ["text", "tool_call", "tool_call"]);
    assert.deepEqual(events.flatMap(event => event.kind === "content_block_started" ? [event] : []).map(event => [
        event.index, event.blockType, event.delivery,
    ]), [[0, "text", "incremental"], [1, "tool_call", "incremental"], [2, "tool_call", "incremental"]]);
    const deltas = events.flatMap(event => event.kind === "content_block_delta" ? [event] : []);
    assert.deepEqual(deltas.map(event => [event.index, event.toolId ?? event.deltaKind]), [
        [0, "text"], [1, "read_file"], [2, "system_complete_task"], [1, "read_file"], [2, "system_complete_task"],
    ]);
    assert.equal(deltas.filter(event => event.index === 1).map(event => event.delta).join(""), argsA);
    assert.equal(deltas.filter(event => event.index === 2).map(event => event.delta).join(""), argsB);
    const completed = events.at(-1);
    assert.ok(completed?.kind === "completed");
    assert.deepEqual(completed.response.blocks, [
        { index: 0, type: "text", format: "plain", text: "先去读文件。" },
        { index: 1, type: "tool_call", callId: "call_a", toolId: "read_file", argumentsJson: argsA },
        { index: 2, type: "tool_call", callId: "call_b", toolId: "system_complete_task", argumentsJson: argsB },
    ]);
});

test("Responses 对只在终态出现的函数调用保持整块交付", async t => {
    const args = JSON.stringify({ summary: "只在终态出现" });
    const baseURL = await withResponsesServer(t, async send => {
        send(completedResponse([functionItem("call_late", "system_complete_task", args)]));
    });
    const adapter = responsesAdapter(baseURL);
    const tracker = createContentBlockStreamTracker();
    const events: LLMStreamEvent[] = [];
    for await (const event of adapter.stream!({ messages: [{ role: "user", content: "go" }], tools: READ_TOOLS })) {
        tracker.accept(event);
        events.push(event);
    }
    assert.deepEqual(events.map(event => event.kind), ["started", "content_block_started", "content_block_completed", "completed"]);
    const started = events[1];
    assert.ok(started?.kind === "content_block_started");
    assert.equal(started.delivery, "whole");
    const ended = events[2];
    assert.ok(ended?.kind === "content_block_completed");
    assert.equal(ended.delivery, "whole");
    assert.deepEqual(ended.block, { index: 0, type: "tool_call", callId: "call_late", toolId: "system_complete_task", argumentsJson: args });
    assert.equal(events.some(event => event.kind === "content_block_delta"), false);
});

test("Responses 在片段与终态不一致时拒绝本次调用", async t => {
    const cases = [
        {
            name: "参数不同",
            script: async (send: (event: unknown) => void) => {
                send(functionStart(0, "call_x", "read_file"));
                send(argumentDelta(0, "call_x", '{"path":"a.md"}'));
                send(completedResponse([functionItem("call_x", "read_file", '{"path":"b.md"}')]));
            },
            pattern: /function call disagrees/,
        },
        {
            // 调用身份在片段阶段就已登记，终态换了身份说明流本身不可信。
            name: "调用身份不同",
            script: async (send: (event: unknown) => void) => {
                send(functionStart(0, "call_y", "read_file"));
                send(argumentDelta(0, "call_y", '{"path":"a.md"}'));
                send(completedResponse([functionItem("call_z", "read_file", '{"path":"a.md"}')]));
            },
            pattern: /function call disagrees/,
        },
        {
            name: "片段指向未开始的调用",
            script: async (send: (event: unknown) => void) => {
                send(argumentDelta(3, "call_missing", '{"path":"a.md"}'));
                send(completedResponse([functionItem("call_missing", "read_file", '{"path":"a.md"}')]));
            },
            pattern: /Invalid Responses function arguments delta/,
        },
    ] as const;
    for (const current of cases) {
        const baseURL = await withResponsesServer(t, current.script);
        await assert.rejects(
            responsesAdapter(baseURL).generate({ messages: [{ role: "user", content: "go" }], tools: READ_TOOLS }),
            current.pattern,
            current.name,
        );
    }
});

test("Responses 在片段之后失败、断流或取消时不产出成功完成", async t => {
    const args = JSON.stringify({ summary: "会被中断的正文" });
    const failedBase = await withResponsesServer(t, async send => {
        send(functionStart(0, "call_fail", "system_complete_task"));
        send(argumentDelta(0, "call_fail", args.slice(0, 12)));
        send({ type: "response.failed", response: { error: { code: "server_error" } } });
    });
    await assert.rejects(
        responsesAdapter(failedBase).generate({ messages: [{ role: "user", content: "go" }], tools: READ_TOOLS }),
        /ended in failure/,
    );

    const truncatedBase = await withResponsesServer(t, async send => {
        send(functionStart(0, "call_cut", "system_complete_task"));
        send(argumentDelta(0, "call_cut", args.slice(0, 12)));
    });
    await assert.rejects(
        responsesAdapter(truncatedBase).generate({ messages: [{ role: "user", content: "go" }], tools: READ_TOOLS }),
        /ended without completion/,
    );

    const cancelledBase = await withResponsesServer(t, async send => {
        send(functionStart(0, "call_abort", "system_complete_task"));
        send(argumentDelta(0, "call_abort", args.slice(0, 12)));
        send(argumentDelta(0, "call_abort", args.slice(12)));
        send(completedResponse([functionItem("call_abort", "system_complete_task", args)]));
    });
    const controller = new AbortController();
    const received: LLMStreamEvent[] = [];
    await assert.rejects(async () => {
        for await (const event of responsesAdapter(cancelledBase).stream!(
            { messages: [{ role: "user", content: "go" }], tools: READ_TOOLS },
            { signal: controller.signal },
        )) {
            received.push(event);
            if (event.kind === "content_block_delta") controller.abort();
        }
    }, { name: "ExecutionAbortedError" });
    // 取消前已发出的片段只用于观察，调用方不会拿到成功完成。
    assert.equal(received.some(event => event.kind === "completed"), false);
    assert.ok(received.some(event => event.kind === "content_block_delta"));
});

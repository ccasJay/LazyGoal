import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";

import { createOpenAIAdapter } from "../../llm-adapters/src/index";
import {
    ModelOutputTruncatedError,
    readModelOutputTruncation,
    type LLMStreamEvent,
} from "../../llm-core/src/index";

async function withResponsesServer(
    script: (send: (event: unknown) => void) => void | Promise<void>,
    run: (adapter: ReturnType<typeof createOpenAIAdapter>) => Promise<void>,
): Promise<void> {
    const server = createServer(async (request, response) => {
        for await (const _ of request) { /* drain */ }
        response.writeHead(200, { "Content-Type": "text/event-stream" });
        const send = (event: unknown) => response.write(`data: ${JSON.stringify(event)}\n\n`);
        await script(send);
        response.end();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address !== null && typeof address !== "string");
    try {
        await run(createOpenAIAdapter({
            provider: "openai", model: "test", apiKey: "fixture",
            protocol: "responses", baseURL: `http://127.0.0.1:${address.port}/v1`,
        }));
    } finally {
        server.closeAllConnections();
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
}

const incomplete = (output: readonly unknown[]) => ({
    type: "response.incomplete",
    response: {
        id: "resp_1",
        status: "incomplete",
        incomplete_details: { reason: "max_output_tokens" },
        output,
        usage: { input_tokens: 7, output_tokens: 4, input_tokens_details: { cached_tokens: 0 } },
    },
});

test("Responses 的 max_output_tokens 不完整响应成为类型化截断并保留分类与用量", async () => {
    const cases: readonly {
        readonly name: string;
        readonly script: (send: (event: unknown) => void) => void;
        readonly outputKind: "tool_arguments" | "visible_text" | "reasoning_only" | undefined;
    }[] = [
        {
            name: "函数调用项已开始",
            script: send => {
                send({ type: "response.output_item.added", output_index: 0,
                    item: { type: "function_call", id: "fc_1", call_id: "call_1", name: "bash", arguments: "" } });
                send(incomplete([]));
            },
            outputKind: "tool_arguments",
        },
        {
            name: "可见正文增量",
            script: send => {
                send({ type: "response.output_text.delta", output_index: 0, content_index: 0, delta: "partial" });
                send(incomplete([]));
            },
            outputKind: "visible_text",
        },
        {
            name: "推理项",
            script: send => {
                send({ type: "response.output_item.added", output_index: 0,
                    item: { type: "reasoning", id: "rs_1", summary: [] } });
                send({ type: "response.reasoning_summary_text.delta", output_index: 0, summary_index: 0,
                    item_id: "rs_1", delta: "thinking" });
                send(incomplete([]));
            },
            outputKind: "reasoning_only",
        },
        {
            name: "没有输出",
            script: send => { send(incomplete([])); },
            outputKind: undefined,
        },
    ];

    for (const current of cases) {
        await withResponsesServer(current.script, async adapter => {
            await assert.rejects(adapter.generate({ messages: [{ role: "user", content: "work" }] }), (error: unknown) => {
                assert.ok(error instanceof ModelOutputTruncatedError, current.name);
                assert.equal(error.outputKind, current.outputKind, current.name);
                assert.deepEqual(error.usage, { inputTokens: 7, outputTokens: 4, cachedInputTokens: 0 }, current.name);
                return true;
            });
        });
    }
});

test("Responses 内容过滤与其他不完整原因仍为普通请求失败", async () => {
    await withResponsesServer(send => {
        send({ type: "response.incomplete", response: {
            status: "incomplete", incomplete_details: { reason: "content_filter" }, output: [],
        } });
    }, async adapter => {
        await assert.rejects(adapter.generate({ messages: [{ role: "user", content: "work" }] }), (error: unknown) =>
            error instanceof Error
            && readModelOutputTruncation(error) === undefined
            && /content filter|incomplete/i.test(error.message));
    });

    const events: LLMStreamEvent[] = [];
    await withResponsesServer(send => {
        send({ type: "response.output_item.added", output_index: 0,
            item: { type: "function_call", id: "fc_1", call_id: "call_1", name: "bash", arguments: "{" } });
        send({ type: "response.incomplete", response: {
            status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output: [],
        } });
    }, async adapter => {
        await assert.rejects(async () => {
            for await (const event of adapter.stream!({ messages: [{ role: "user", content: "work" }] })) events.push(event);
        }, (error: unknown) => error instanceof ModelOutputTruncatedError && error.outputKind === "tool_arguments");
    });
    assert.equal(events.some(event => event.kind === "completed"), false);
});

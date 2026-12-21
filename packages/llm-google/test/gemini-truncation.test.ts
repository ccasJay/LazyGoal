import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { test } from "node:test";

import { Gemini, GeminiIncompleteResponseError } from "../src/index";
import {
    readModelOutputTruncation,
    type LLMRequest,
} from "../../llm-core/src/index";

async function withServer(
    handler: (request: IncomingMessage, response: ServerResponse) => void | Promise<void>,
    run: (baseURL: string) => Promise<void>,
): Promise<void> {
    const server = createServer((request, response) => { void handler(request, response); });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address !== null && typeof address !== "string");
    try {
        await run(`http://127.0.0.1:${address.port}`);
    } finally {
        server.closeAllConnections();
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
}

function sse(chunks: readonly unknown[]): string {
    return chunks.map(chunk => `data: ${JSON.stringify(chunk)}\n\n`).join("");
}

function candidate(parts: readonly unknown[], finishReason: string): Record<string, unknown> {
    return {
        candidates: [{ content: { role: "model", parts }, finishReason }],
        usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 23 },
    };
}

const request: LLMRequest = { messages: [{ role: "user", content: "work" }] };

test("Gemini MAX_TOKENS 非流式与流式都保留类型化截断、输出分类和用量", async () => {
    const cases: readonly {
        readonly name: string;
        readonly parts: readonly Record<string, unknown>[];
        readonly outputKind: "tool_arguments" | "visible_text" | "reasoning_only" | undefined;
    }[] = [
        {
            name: "函数调用",
            parts: [{ functionCall: { id: "call-1", name: "bash", args: {} } }],
            outputKind: "tool_arguments",
        },
        {
            name: "可见正文",
            parts: [{ text: "partial" }],
            outputKind: "visible_text",
        },
        {
            name: "仅推理",
            parts: [{ text: "thinking", thought: true }],
            outputKind: "reasoning_only",
        },
        {
            name: "无内容",
            parts: [],
            outputKind: undefined,
        },
    ];

    for (const current of cases) {
        let mode: "generate" | "stream" = "generate";
        await withServer(async (incoming, outgoing) => {
            for await (const _ of incoming) { /* drain */ }
            if (mode === "generate") {
                outgoing.writeHead(200, { "Content-Type": "application/json" });
                outgoing.end(JSON.stringify(candidate(current.parts, "MAX_TOKENS")));
            } else {
                outgoing.writeHead(200, { "Content-Type": "text/event-stream" });
                outgoing.end(sse([{ candidates: [{ content: { role: "model", parts: current.parts }, finishReason: "MAX_TOKENS" }],
                    usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 23 } }]));
            }
        }, async baseURL => {
            const adapter = new Gemini({ apiKey: "test-key", baseURL, model: "gemini-2.5-flash" });
            mode = "generate";
            await assert.rejects(adapter.generate(request), (error: unknown) => {
                assert.ok(error instanceof GeminiIncompleteResponseError, current.name);
                const truncation = readModelOutputTruncation(error);
                assert.equal(truncation?.outputKind, current.outputKind, `${current.name} generate`);
                assert.deepEqual(truncation?.usage, { inputTokens: 12, outputTokens: 23 }, `${current.name} generate`);
                return true;
            });
            mode = "stream";
            await assert.rejects(async () => {
                for await (const _ of adapter.stream!(request)) { /* drain */ }
            }, (error: unknown) => {
                assert.ok(error instanceof GeminiIncompleteResponseError, current.name);
                const truncation = readModelOutputTruncation(error);
                assert.equal(truncation?.outputKind, current.outputKind, `${current.name} stream`);
                assert.deepEqual(truncation?.usage, { inputTokens: 12, outputTokens: 23 }, `${current.name} stream`);
                return true;
            });
        });
    }

    await withServer(async (incoming, outgoing) => {
        for await (const _ of incoming) { /* drain */ }
        outgoing.writeHead(200, { "Content-Type": "application/json" });
        outgoing.end(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: "partial" }] }, finishReason: "SAFETY" }] }));
    }, async baseURL => {
        const adapter = new Gemini({ apiKey: "test-key", baseURL, model: "gemini-2.5-flash" });
        await assert.rejects(adapter.generate(request), (error: unknown) =>
            error instanceof GeminiIncompleteResponseError && readModelOutputTruncation(error) === undefined);
    });
});

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import {
    ChatCompletionsIncompleteError,
    generateChatCompletions,
    streamChatCompletions,
    type ChatCompletionsConnection,
} from "../src/index";
import {
    readModelOutputTruncation,
    readNormalizedUsage,
    type LLMRequest,
    type LLMStreamEvent,
    type NativeConversationIdentity,
} from "../../llm-core/src/index";

const identity: NativeConversationIdentity = {
    provider: "openai",
    endpoint: "http://127.0.0.1:1/v1",
    model: "test-model",
    protocol: "openai-chat",
};

function connection(baseURL: string): ChatCompletionsConnection {
    return {
        url: `${baseURL}/chat/completions`,
        headers: {},
        model: "test-model",
        identity,
        toolCallIds: { generateMissing: "keep", streamMissing: "allocate" },
    };
}

function sse(chunks: readonly unknown[]): string {
    return chunks.map(chunk => `data: ${JSON.stringify(chunk)}\n\n`).join("") + "data: [DONE]\n\n";
}

function chunk(delta: Record<string, unknown>, finishReason?: string) {
    return {
        id: "chatcmpl-truncation",
        model: "test-model",
        choices: [{ index: 0, delta, ...(finishReason === undefined ? {} : { finish_reason: finishReason }) }],
    };
}

const usage = { prompt_tokens: 11, completion_tokens: 9 };

describe("Chat Completions 截断输出分类", () => {
    let server: Server;
    let baseURL: string;
    let nextBody: unknown;
    let nextStream: string | undefined;

    before(async () => {
        server = createServer(async (request, response) => {
            for await (const _ of request) { /* drain */ }
            if (nextStream !== undefined) {
                response.writeHead(200, { "Content-Type": "text/event-stream" });
                response.end(nextStream);
            } else {
                response.writeHead(200, { "Content-Type": "application/json" });
                response.end(JSON.stringify(nextBody));
            }
        });
        await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
        baseURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    after(async () => { server.close(); });

    const request: LLMRequest = { messages: [{ role: "user", content: "work" }] };

    test("非流式按已开始工具调用、可见正文、仅推理与未知分类并保留用量", async () => {
        const cases: readonly {
            readonly name: string;
            readonly message: Record<string, unknown>;
            readonly outputKind: "tool_arguments" | "visible_text" | "reasoning_only" | undefined;
        }[] = [
            {
                name: "工具调用块只有空参数",
                message: { role: "assistant", content: null, tool_calls: [
                    { id: "call-1", type: "function", function: { name: "bash", arguments: "" } },
                ] },
                outputKind: "tool_arguments",
            },
            {
                name: "只有可见正文",
                message: { role: "assistant", content: "partial answer" },
                outputKind: "visible_text",
            },
            {
                name: "只有推理",
                message: { role: "assistant", content: null, reasoning_content: "thinking" },
                outputKind: "reasoning_only",
            },
            {
                name: "没有确认的内容",
                message: { role: "assistant", content: "" },
                outputKind: undefined,
            },
        ];
        for (const current of cases) {
            nextStream = undefined;
            nextBody = {
                id: "chatcmpl-1", model: "test-model", created: 1, usage,
                choices: [{ index: 0, message: current.message, finish_reason: "length" }],
            };
            await assert.rejects(generateChatCompletions(connection(baseURL), request), (error: unknown) => {
                assert.ok(error instanceof ChatCompletionsIncompleteError, current.name);
                assert.equal(error.reason, "length", current.name);
                const truncation = readModelOutputTruncation(error);
                assert.equal(truncation?.outputKind, current.outputKind, current.name);
                assert.deepEqual(readNormalizedUsage({ usage: truncation?.usage }), {
                    inputTokens: 11, outputTokens: 9,
                }, current.name);
                return true;
            });
        }
    });

    test("流式按已开始工具调用块（含空参数）、可见正文、仅推理与未知分类", async () => {
        const cases: readonly {
            readonly name: string;
            readonly chunks: readonly unknown[];
            readonly outputKind: "tool_arguments" | "visible_text" | "reasoning_only" | undefined;
        }[] = [
            {
                name: "工具调用块已开始且参数为空",
                chunks: [
                    chunk({ role: "assistant", tool_calls: [
                        { index: 0, id: "call-empty", type: "function", function: { name: "bash" } },
                    ] }),
                    chunk({}, "length"),
                ],
                outputKind: "tool_arguments",
            },
            {
                name: "可见正文增量后截断",
                chunks: [
                    chunk({ content: "partial" }),
                    chunk({}, "length"),
                ],
                outputKind: "visible_text",
            },
            {
                name: "仅推理增量后截断",
                chunks: [
                    chunk({ reasoning_content: "thinking" }),
                    chunk({}, "length"),
                ],
                outputKind: "reasoning_only",
            },
            {
                name: "空流分片后截断",
                chunks: [
                    chunk({ role: "assistant" }),
                    chunk({}, "length"),
                ],
                outputKind: undefined,
            },
        ];
        for (const current of cases) {
            nextStream = sse(current.chunks);
            const events: LLMStreamEvent[] = [];
            await assert.rejects(async () => {
                for await (const event of streamChatCompletions(connection(baseURL), request)) events.push(event);
            }, (error: unknown) => {
                assert.ok(error instanceof ChatCompletionsIncompleteError, current.name);
                assert.equal(error.reason, "length", current.name);
                assert.equal(readModelOutputTruncation(error)?.outputKind, current.outputKind, current.name);
                return true;
            });
            assert.equal(events.some(event => event.kind === "completed"), false, current.name);
        }
    });
});

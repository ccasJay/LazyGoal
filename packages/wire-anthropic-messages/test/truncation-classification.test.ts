import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { generateAnthropicMessages, streamAnthropicMessages, type AnthropicMessagesConnection } from "../src/client";
import { AnthropicMessagesIncompleteError } from "../src/errors";
import {
    readModelOutputTruncation,
    type LLMRequest,
    type NativeConversationIdentity,
} from "../../llm-core/src/index";

const identity: NativeConversationIdentity = {
    provider: "anthropic",
    endpoint: "https://api.anthropic.com/v1",
    model: "claude-sonnet-4-5",
    protocol: "anthropic-messages",
};

const usage = { input_tokens: 12, output_tokens: 23 };

function frames(events: readonly Record<string, unknown>[]): string[] {
    return events.map(event => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
}

const BLOCK_START = (index: number, block: Record<string, unknown>) => ({ type: "content_block_start", index, content_block: block });
const BLOCK_DELTA = (index: number, delta: Record<string, unknown>) => ({ type: "content_block_delta", index, delta });
const BLOCK_STOP = (index: number) => ({ type: "content_block_stop", index });
const MESSAGE_START = { type: "message_start", message: { id: "msg_1", model: "claude-sonnet-4-5", usage } };
const MESSAGE_DELTA = { type: "message_delta", delta: { stop_reason: "max_tokens", stop_sequence: null }, usage: { output_tokens: 23 } };
const MESSAGE_STOP = { type: "message_stop" };

describe("Anthropic Messages 截断错误保留类型化截断事实", () => {
    let server: Server;
    let baseURL: string;
    let nextBody: unknown;
    let nextFrames: string[] | undefined;

    before(async () => {
        server = createServer(async (request, response) => {
            for await (const _ of request) { /* drain */ }
            if (nextFrames !== undefined) {
                response.writeHead(200, { "Content-Type": "text/event-stream" });
                for (const frame of nextFrames) response.write(frame);
                response.end();
            } else {
                response.writeHead(200, { "Content-Type": "application/json" });
                response.end(JSON.stringify(nextBody));
            }
        });
        await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
        baseURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    after(async () => { server.close(); });

    function connection(): AnthropicMessagesConnection {
        return { url: `${baseURL}/v1/messages`, headers: {}, model: "claude-sonnet-4-5", maxOutputTokens: 1024, identity };
    }

    const request: LLMRequest = { messages: [{ role: "user", content: "work" }] };

    test("非流式 max_tokens 按工具调用、正文、推理与未知分类并保留用量", async () => {
        const cases: readonly {
            readonly name: string;
            readonly content: readonly Record<string, unknown>[];
            readonly outputKind: "tool_arguments" | "visible_text" | "reasoning_only" | undefined;
        }[] = [
            {
                name: "工具调用块无输入",
                content: [{ type: "tool_use", id: "toolu_1", name: "bash", input: {} }],
                outputKind: "tool_arguments",
            },
            {
                name: "可见正文",
                content: [{ type: "text", text: "partial" }],
                outputKind: "visible_text",
            },
            {
                name: "仅有推理",
                content: [{ type: "thinking", thinking: "thinking", signature: "sig" }],
                outputKind: "reasoning_only",
            },
            {
                name: "无内容",
                content: [],
                outputKind: undefined,
            },
        ];
        for (const current of cases) {
            nextFrames = undefined;
            nextBody = { id: "msg_1", model: "claude-sonnet-4-5", content: current.content, stop_reason: "max_tokens", usage };
            await assert.rejects(generateAnthropicMessages(connection(), request), (error: unknown) => {
                assert.ok(error instanceof AnthropicMessagesIncompleteError, current.name);
                assert.equal(error.reason, "max_tokens", current.name);
                const truncation = readModelOutputTruncation(error);
                assert.equal(truncation?.outputKind, current.outputKind, current.name);
                assert.deepEqual(truncation?.usage, { inputTokens: 12, outputTokens: 23 }, current.name);
                return true;
            });
        }
    });

    test("流式 max_tokens 分类并保留用量，其他失败仍为普通不完整错误", async () => {
        const cases: readonly {
            readonly name: string;
            readonly events: readonly Record<string, unknown>[];
            readonly outputKind: "tool_arguments" | "visible_text" | "reasoning_only" | undefined;
        }[] = [
            {
                name: "工具调用块已开始但无参数增量",
                events: [
                    MESSAGE_START,
                    BLOCK_START(0, { type: "tool_use", id: "toolu_1", name: "bash", input: {} }),
                    MESSAGE_DELTA,
                    MESSAGE_STOP,
                ],
                outputKind: "tool_arguments",
            },
            {
                name: "可见正文增量",
                events: [
                    MESSAGE_START,
                    BLOCK_START(0, { type: "text", text: "" }),
                    BLOCK_DELTA(0, { type: "text_delta", text: "partial" }),
                    MESSAGE_DELTA,
                    MESSAGE_STOP,
                ],
                outputKind: "visible_text",
            },
            {
                name: "仅推理",
                events: [
                    MESSAGE_START,
                    BLOCK_START(0, { type: "thinking", thinking: "" }),
                    BLOCK_DELTA(0, { type: "thinking_delta", thinking: "thinking" }),
                    MESSAGE_DELTA,
                    MESSAGE_STOP,
                ],
                outputKind: "reasoning_only",
            },
            {
                name: "无内容",
                events: [MESSAGE_START, MESSAGE_DELTA, MESSAGE_STOP],
                outputKind: undefined,
            },
        ];
        for (const current of cases) {
            nextFrames = frames(current.events);
            await assert.rejects(async () => {
                for await (const _ of streamAnthropicMessages(connection(), request)) { /* drain */ }
            }, (error: unknown) => {
                assert.ok(error instanceof AnthropicMessagesIncompleteError, current.name);
                assert.equal(error.reason, "max_tokens", current.name);
                const truncation = readModelOutputTruncation(error);
                assert.equal(truncation?.outputKind, current.outputKind, current.name);
                assert.deepEqual(truncation?.usage, { inputTokens: 12, outputTokens: 23 }, current.name);
                return true;
            });
        }

        nextFrames = frames([
            { type: "message_start", message: { id: "msg_1", model: "claude-sonnet-4-5" } },
            { type: "message_delta", delta: { stop_reason: "pause_turn", stop_sequence: null } },
            { type: "message_stop" },
        ]);
        await assert.rejects(async () => {
            for await (const _ of streamAnthropicMessages(connection(), request)) { /* drain */ }
        }, (error: unknown) => error instanceof AnthropicMessagesIncompleteError
            && error.reason !== "max_tokens"
            && readModelOutputTruncation(error) === undefined);
    });
});

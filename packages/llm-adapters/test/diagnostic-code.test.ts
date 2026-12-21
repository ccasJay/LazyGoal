import assert from "node:assert/strict";
import { test } from "node:test";

import { ModelOutputTruncatedError } from "../../llm-core/src/index";
import { AnthropicMessagesIncompleteError } from "../../wire-anthropic-messages/src/index";
import { ChatCompletionsIncompleteError } from "../../wire-chat-completions/src/index";
import { GeminiIncompleteResponseError } from "../../wire-google-generate-content/src/index";
import { classifyModelAdapterFailure } from "../src/index";

test("适配诊断码保留既有 Chat 截断码，并把其他类型化截断归为 MODEL_OUTPUT_TRUNCATED", () => {
    assert.equal(classifyModelAdapterFailure(new ChatCompletionsIncompleteError("limit", "length", {
        cause: new ModelOutputTruncatedError({ inputTokens: 1, outputTokens: 2 }, undefined, { outputKind: "visible_text" }),
    })), "CHAT_STREAM_LENGTH");
    const anthropic = new AnthropicMessagesIncompleteError("limit", "max_tokens", {
        cause: new ModelOutputTruncatedError({ inputTokens: 1, outputTokens: 2 }, undefined, { outputKind: "reasoning_only" }),
    });
    assert.equal(classifyModelAdapterFailure(anthropic), "MODEL_OUTPUT_TRUNCATED");
    const gemini = new GeminiIncompleteResponseError("limit", {
        cause: new ModelOutputTruncatedError({ inputTokens: 1, outputTokens: 2 }, undefined, { outputKind: "tool_arguments" }),
    });
    assert.equal(classifyModelAdapterFailure(gemini), "MODEL_OUTPUT_TRUNCATED");
    assert.equal(classifyModelAdapterFailure(new ModelOutputTruncatedError(undefined, undefined)), "MODEL_OUTPUT_TRUNCATED");
    assert.equal(classifyModelAdapterFailure(new AnthropicMessagesIncompleteError("blocked", "provider_error")), "ADAPTER_ERROR");
});

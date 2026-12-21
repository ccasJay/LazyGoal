import assert from "node:assert/strict";
import { test } from "node:test";

import {
    classifyModelOutputTruncation,
    ModelOutputTruncatedError,
    readModelOutputTruncation,
} from "../src/index";

test("截断输出分类按工具参数、可见正文、推理证据优先级判定", () => {
    assert.equal(classifyModelOutputTruncation({
        toolCallsStarted: true, visibleText: true, reasoning: true,
    }), "tool_arguments");
    assert.equal(classifyModelOutputTruncation({
        visibleText: true, reasoning: true,
    }), "visible_text");
    assert.equal(classifyModelOutputTruncation({
        reasoning: true,
    }), "reasoning_only");
    assert.equal(classifyModelOutputTruncation({}), undefined);
    assert.equal(classifyModelOutputTruncation({
        toolCallsStarted: false, visibleText: false, reasoning: false,
    }), undefined);
});

test("ModelOutputTruncatedError 保留实报用量、调用身份与可见正文分类", () => {
    const error = new ModelOutputTruncatedError(
        { inputTokens: 12, outputTokens: 34, cachedInputTokens: 3 },
        "call-1",
        { outputKind: "visible_text" },
    );
    assert.equal(error.outputKind, "visible_text");
    assert.equal(error.modelCallId, "call-1");
    assert.deepEqual(error.usage, { inputTokens: 12, outputTokens: 34, cachedInputTokens: 3 });
    const wrapper = new Error("protocol", { cause: error });
    assert.equal(readModelOutputTruncation(wrapper), error);
});

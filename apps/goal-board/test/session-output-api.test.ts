import assert from "node:assert/strict";
import { test } from "node:test";

import { isLiveEvent } from "../../../packages/web-contracts/src/index";

test("会话输出 wire 守卫接受新的类型化事件", () => {
    const state = {
        goalId: "goal-1",
        runId: "run-1",
        runStatus: "running",
        mode: "normal",
        commitRevision: 3,
        queueRevision: 0,
        queuePaused: false,
        pendingMessageCount: 0,
        pendingSteerCount: 0,
        needsRecovery: false,
        executionOwner: true,
        messages: { count: 0, recent: [] },
    };
    assert.equal(isLiveEvent({ type: "state_sync", goalId: "goal-1", state }), true);
    assert.equal(isLiveEvent({
        type: "message_committed",
        goalId: "goal-1",
        runId: "run-1",
        message: {
            messageId: "msg-1",
            role: "assistant",
            runId: "run-1",
            purpose: "answer",
            position: { afterSequence: 3, order: 0 },
            commitRevision: 4,
        },
    }), true);
    assert.equal(isLiveEvent({
        type: "interaction_opened",
        goalId: "goal-1",
        runId: "run-1",
        interactionId: "question:ask-1",
        kind: "question",
    }), true);
    assert.equal(isLiveEvent({
        type: "activity",
        goalId: "goal-1",
        runId: "run-1",
        activity: {
            kind: "assistant_reasoning_delta",
            sourceEventId: "event-1",
            sourceCursor: 1,
            sourceKey: "reasoning:call-1",
            startOffset: 0,
            text: "Checking the file.",
            truncated: false,
        },
    }), true);
});

test("会话输出 wire 守卫拒绝缺少身份或位置的事件", () => {
    assert.equal(isLiveEvent({
        type: "message_committed",
        goalId: "goal-1",
        runId: "run-1",
        message: { role: "assistant", runId: "run-1", commitRevision: 1 },
    }), false);
    assert.equal(isLiveEvent({
        type: "interaction_opened",
        goalId: "goal-1",
        runId: "run-1",
        interactionId: "question:ask-1",
        kind: "unknown",
    }), false);
});

test("removed temporary completion preview events are rejected", () => {
    assert.equal(isLiveEvent({
        type: "activity",
        goalId: "goal-1",
        runId: "run-1",
        activity: {
            kind: "candidate_preview",
            sourceEventId: "event-1",
            sourceCursor: 1,
            candidateId: "candidate-1",
            text: "Must not be public before commit",
            startOffset: 0,
            truncated: false,
            complete: false,
        },
    }), false);
});

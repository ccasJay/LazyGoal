import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type { LLMAdapter } from "../../../packages/llm-core/src/index";
import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    projectGoalSessionState,
    type Session,
    type SessionOutputEvent,
    type SessionOutputStream,
} from "../../../packages/runtime/src/index";
import type { Goal } from "../../../packages/runtime/src/domain";
import { InMemoryToolRegistry } from "../../../packages/tool-core/src/index";
import { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import { SupervisorOwnership } from "../../../packages/storage/src/supervisor-ownership";
import { TriggerStore } from "../../../packages/storage/src/trigger-store";
import { currentProtocols } from "../../../packages/runtime/test/current-fixtures";
import type { RuntimeComposition } from "../src/runtime";
import type { WorkerScheduler } from "../src/runtime/worker-scheduler";
import type { BrowserGoalEvent } from "../../../packages/web-contracts/src/index";
import { createTriggerBrowserSessionPort } from "../src/browser-session-port";
import { ProjectInstance } from "../src/project-instance";
import { committedAnswerPush } from "../src/runtime/worker-scheduler";

const profile = {
    id: "committed-event",
    systemPrompt: "Deliver.",
    instructions: [],
    toolIds: [],
};

function goalFixture(goalId: string, runId: string): Goal {
    return createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: goalId,
        runId,
        intent: "推送已保存的最终答复",
        promptBundleVersion: 1,
        profile,
    });
}

test("已保存快照的最终答复投影携带身份、位置、修订与有界正文", () => {
    const base = goalFixture("goal-projection", "run-projection");
    const answer = (content: string) => ({
        messageId: "message-answer",
        role: "assistant" as const,
        content,
        runId: "run-projection",
        purpose: "answer" as const,
        assistant: { profileId: "profile-1" },
        source: { kind: "completion_candidate" as const, candidateId: "call-answer" },
        position: { afterSequence: 7, order: 0 },
    });
    const goal: Goal = {
        ...base,
        state: {
            ...base.state,
            commitRevision: 9,
            messages: [...base.state.messages, answer("完整答复")],
        },
    };
    assert.deepEqual(committedAnswerPush(goal), {
        kind: "committed_answer",
        runId: "run-projection",
        message: {
            messageId: "message-answer",
            role: "assistant",
            runId: "run-projection",
            position: { afterSequence: 7, order: 0 },
            purpose: "answer",
            commitRevision: 9,
            content: "完整答复",
            contentLength: 4,
            truncated: false,
        },
    });

    const long = "x".repeat(64_001);
    const truncated = committedAnswerPush({
        ...goal,
        state: { ...goal.state, messages: [...base.state.messages, answer(long)] },
    });
    assert.equal(truncated?.message.content.length, 64_000);
    assert.equal(truncated?.message.contentLength, 64_001);
    assert.equal(truncated?.message.truncated, true);

    const streamed = committedAnswerPush({
        ...goal,
        state: {
            ...goal.state,
            messages: [...base.state.messages, {
                ...answer("流式答复"),
                source: { kind: "model_text", modelCallId: "call-stream", blockIndex: 0 },
            }],
        },
    });
    assert.equal(streamed?.message.content, "流式答复");
    assert.equal(streamed?.message.sourceKey, "model_text:call-stream:0");
    const stageOutput = committedAnswerPush({
        ...goal,
        state: {
            ...goal.state,
            messages: [...base.state.messages, {
                ...answer("阶段正文答复"),
                source: { kind: "stage_output", executionUnitId: "unit-1", blockIndex: 0 },
            }],
        },
    });
    assert.equal(stageOutput?.message.content, "阶段正文答复");
    assert.equal(stageOutput?.message.sourceKey, "stage_output:unit-1:0");
    assert.equal(committedAnswerPush({
        ...goal,
        state: {
            ...goal.state,
            messages: [...base.state.messages, {
                ...answer("仍在执行"),
                purpose: "process",
                source: { kind: "model_text", modelCallId: "call-process", blockIndex: 0 },
            }],
        },
    }), undefined);

    // 没有完成候选消息或该消息属于其它 Run 时不推送。
    assert.equal(committedAnswerPush(base), undefined);
    assert.equal(committedAnswerPush({
        ...goal,
        state: {
            ...goal.state,
            messages: [...base.state.messages, { ...answer("其它 Run"), runId: "run-other" }],
        },
    }), undefined);
});

test("Goal 订阅转发 Supervisor 成功保存后的正式答复推送", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-committed-event-"));
    const dataDirectory = join(workspaceRoot, "data");
    await mkdir(dataDirectory, { recursive: true });
    const owner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
    const triggers = new TriggerStore(join(dataDirectory, "triggers.db"));
    const goals = new JsonFileGoalStore(join(dataDirectory, "goals"));
    const goal = goalFixture("goal-committed", "run-committed");
    await goals.save(goal);

    const listeners = new Set<(event: { readonly goalId: string; readonly payload: unknown }) => void>();
    const scheduler = {
        subscribeLiveActivity(targetGoalId: string, listener: (event: { readonly goalId: string; readonly payload: unknown }) => void) {
            if (targetGoalId !== goal.id) return () => undefined;
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        async pump() { /* Worker dispatch is outside this test's boundary. */ },
        assignments() { return []; },
        actionPermissionStatuses() { return []; },
    } as unknown as WorkerScheduler;
    const sessionState = projectGoalSessionState({ goal, executionOwner: true });
    let detached = false;
    const session = {
        events(): SessionOutputStream {
            const closed = Promise.withResolvers<IteratorResult<SessionOutputEvent>>();
            let isClosed = false;
            return {
                get closed() { return isClosed; },
                get closeReason() { return isClosed ? "closed" : undefined; },
                close() {
                    isClosed = true;
                    closed.resolve({ done: true, value: undefined });
                },
                [Symbol.asyncIterator]() { return { next: () => closed.promise }; },
            };
        },
        detach() { detached = true; },
    } as unknown as Session;
    const sessions = {
        open: async () => ({ ok: true as const, state: sessionState, session }),
        readSessionState: async () => sessionState,
    } as unknown as RuntimeComposition["sessions"];
    const root = {
        abortController: new AbortController(),
        adapter: { async generate() { throw new Error("Model calls are outside this test's boundary."); } } satisfies LLMAdapter,
        workspaceRoot,
        dataDirectory,
        toolRegistry: new InMemoryToolRegistry(),
        sessions,
    } as unknown as RuntimeComposition;
    const project = new ProjectInstance({
        projectId: "test-project",
        runtime: root,
        owner,
        triggers,
        goals,
        scheduler,
        externalId: "browser-owner",
    });
    const port = createTriggerBrowserSessionPort({
        externalId: "browser-owner",
        root,
        project,
        triggers,
        scheduler,
        goals,
        resolveModelSelection: async () => ({
            ok: true,
            selection: {
                family: "openai",
                provider: "openai",
                modelId: "test-model",
                contextWindowTokens: 16_000,
                maxOutputTokens: 4_096,
                inputEstimator: { kind: "token-encoding", encoding: "cl100k_base" },
            },
        }),
    });

    try {
        const subscription = await project.subscribeGoal(goal.id);
        assert.ok(subscription !== undefined);
        try {
            for await (const event of subscription.events) {
                assert.equal(event.type, "state_sync");
                assert.equal(listeners.size, 1);
                break;
            }
            assert.equal(listeners.size, 0);
            assert.equal(detached, true);
        } finally {
            subscription.close();
        }

        const opened = await port.openEvents(goal.id);
        assert.equal(opened.ok, true);
        if (!opened.ok) return;
        const iterator = opened.feed.events[Symbol.asyncIterator]();
        const first = await iterator.next();
        assert.equal(first.done, false);
        assert.equal(first.value?.type, "state_sync");

        const internal = committedAnswerPush({
            ...goalFixture("goal-committed", "run-committed"),
            state: {
                ...goal.state,
                commitRevision: 5,
                messages: [...goal.state.messages, {
                    messageId: "message-committed",
                    role: "assistant" as const,
                    content: "已保存的正式答复",
                    runId: "run-committed",
                    purpose: "answer" as const,
                    assistant: { profileId: profile.id },
                    source: { kind: "completion_candidate" as const, candidateId: "call-committed" },
                    position: { afterSequence: 3, order: 0 },
                }],
            },
        });
        assert.ok(internal !== undefined);
        if (internal === undefined) return;
        for (const listener of listeners) listener({ goalId: goal.id, payload: internal });

        const next = await iterator.next();
        assert.equal(next.done, false);
        assert.deepEqual(next.value, {
            type: "message_committed",
            goalId: goal.id,
            runId: "run-committed",
            message: {
                messageId: "message-committed",
                role: "assistant",
                runId: "run-committed",
                position: { afterSequence: 3, order: 0 },
                purpose: "answer",
                commitRevision: 5,
                content: "已保存的正式答复",
                contentLength: 8,
                truncated: false,
            },
        } satisfies BrowserGoalEvent);
        await iterator.return?.();
        opened.feed.close();
    } finally {
        triggers.close();
        await owner.close();
        await rm(workspaceRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }
});

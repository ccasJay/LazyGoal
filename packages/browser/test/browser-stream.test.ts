import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";

import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    GoalSessionStream,
    projectGoalSessionState,
    projectInteractionView,
    readInteractionDetail,
    Session,
    type Goal,
    type GoalStore,
    type SessionHandlePort,
    type SessionOutputStream,
} from "../../runtime/src/index";
import { InMemoryExecutionStreamPublisher } from "../../execution-stream/src/index";
import type { LLMAdapter, LLMResponse, LLMStreamEvent } from "../../llm-core/src/index";
import { blockResponse } from "../../llm-core/test/response-fixtures";
import { createHttpService } from "../../http/src/index";
import {
    createBrowserGoalRoutes,
    createBrowserSessionAccess,
    createBrowserSessionFeed,
    readBrowserControlSnapshot,
    type BrowserGoalEvent,
    type BrowserGoalLiveFeed,
    type BrowserGoalSessionPort,
} from "../src/index";

const protocols = {
    memoryProtocol: { kind: "structured", version: 1 } as const,
    modelContextProtocol: { kind: "trajectory-layered", version: 1 } as const,
    contextRetrievalProtocol: { kind: "bm25-lite", version: 1 } as const,
};

class MemoryStore implements GoalStore {
    private readonly goals = new Map<string, Goal>();

    async save(goal: Goal): Promise<void> {
        this.goals.set(goal.id, goal);
    }

    async restore(goalId: string): Promise<Goal | undefined> {
        return this.goals.get(goalId);
    }
}

function goalFor(goalId: string, runId = "run-1"): Goal {
    return createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...protocols,
        id: goalId,
        intent: "观察实时流",
        promptBundleVersion: 1,
        profile: { id: "default", systemPrompt: "test", instructions: [], toolIds: [] },
        runId,
    });
}

const CONTROL_ONLY_EVENT_TYPES = new Set([
    "state_committed",
    "run_status_changed",
    "run_result",
    "interaction_opened",
    "interaction_settled",
    "tool_activity",
    "stream_fault",
    "closed",
]);

function nextEvent<T>(iterator: AsyncIterator<T>): Promise<IteratorResult<T>> {
    return (async () => {
        while (true) {
            const result = await iterator.next();
            if (result.done) return result;
            const type = (result.value as { readonly type?: unknown } | undefined)?.type;
            if (typeof type === "string" && CONTROL_ONLY_EVENT_TYPES.has(type)) continue;
            return result;
        }
    })();
}

function nextControlEvent<T>(iterator: AsyncIterator<T>): Promise<IteratorResult<T>> {
    return (async () => {
        while (true) {
            const result = await iterator.next();
            if (result.done) return result;
            const type = (result.value as { readonly type?: unknown } | undefined)?.type;
            if (typeof type === "string" && CONTROL_ONLY_EVENT_TYPES.has(type)) return result;
        }
    })();
}

/** 打开一个覆盖整个 Goal 的浏览器安全事件流。 */
function openFeed(store: GoalStore, publisher: InMemoryExecutionStreamPublisher, goalId: string) {
    const stream = new GoalSessionStream({
        publisher,
        goalId,
        readState: async (target) => {
            const goal = await store.restore(target);
            return goal === undefined ? undefined : projectGoalSessionState({ goal, executionOwner: true });
        },
    });
    const port: SessionHandlePort = {
        readSessionState: async (target) => {
            const goal = await store.restore(target);
            return goal === undefined ? undefined : projectGoalSessionState({ goal, executionOwner: true });
        },
        readSessionInteraction: async (target) => {
            const goal = await store.restore(target);
            return goal === undefined ? undefined : projectInteractionView(goal);
        },
        readSessionInteractionDetail: async (target, ref) => {
            const goal = await store.restore(target);
            return goal === undefined
                ? { ok: false, code: "INTERACTION_NOT_WAITING", message: `Goal "${target}" was not found` }
                : readInteractionDetail(goal, ref);
        },
        attachSessionInteractionHandlers: () => ({ ok: false, code: "HANDLER_CONFLICT", message: "unused" }),
        detachSessionInteractionHandlers: () => undefined,
        sendSessionInput: async () => ({ ok: false, code: "RUN_CONTROL_UNAVAILABLE", message: "unused" }),
        querySessionInput: async () => ({ ok: true, found: false }),
        readSessionMessages: async () => ({ ok: true, messages: [], total: 0 }),
        readSessionMessageBody: async () => ({ ok: false, code: "MESSAGE_NOT_FOUND" as const, message: "not found" }),
        openSessionEvents: () => stream,
        consumeSessionInputs: async () => ({ reason: "completed" }),
        detachSession: () => undefined,
    };
    let detached = false;
    const session = new Session(goalId, "session-stream-test", {
        ...port,
        detachSession: () => { detached = true; },
    });
    return {
        feed: createBrowserSessionFeed(session, stream, (target) => readBrowserControlSnapshot(target, store, () => false)),
        detached: () => detached,
    };
}

/** 读取若干条事件，直到观察到指定数量的公开活动；同步与刷新通知单独归类。 */
async function collectActivities(
    iterator: AsyncIterator<BrowserGoalEvent>,
    observed: BrowserGoalEvent[],
    expected: number,
): Promise<BrowserGoalEvent[]> {
    const activities: BrowserGoalEvent[] = [];
    while (activities.length < expected) {
        const next = await nextEvent(iterator);
        if (next.done === true) break;
        observed.push(next.value);
        if (next.value.type === "activity") activities.push(next.value);
    }
    return activities;
}

test("Goal 范围事件流先同步状态，再按白名单投影活动并覆盖后继 Run", async () => {
    const goal = goalFor("goal-stream-1");
    const store = new MemoryStore();
    await store.save(goal);
    const publisher = new InMemoryExecutionStreamPublisher();
    // 订阅建立前发布的旧 Run 暂时增量必须丢弃，不能重放为当前回复。
    publisher.publish({
        goalId: goal.id,
        runId: "old-run",
        kind: "model_block_delta",
        visibility: "public",
        durability: "live",
        delivery: "delta",
        coalescingKey: "model-block:old:0",
        payload: { blockIndex: 0, deltaKind: "text", delta: "旧 Run" },
    });
    const opened = openFeed(store, publisher, goal.id);
    const iterator = opened.feed.events[Symbol.asyncIterator]();

    const sync = (await nextEvent(iterator)).value;
    assert.equal(sync?.type, "state_sync");
    assert.equal(sync?.type === "state_sync" ? sync.state.runId : undefined, goal.state.run.id);
    assert.equal(sync?.type === "state_sync" ? sync.state.commitRevision : undefined, 0);
    const observed: BrowserGoalEvent[] = [sync!];

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "model_block_delta",
        visibility: "restricted",
        durability: "live",
        delivery: "delta",
        coalescingKey: "model-block:step:2",
        payload: { blockIndex: 2, deltaKind: "reasoning", delta: "private reasoning" },
    });
    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "tool_output_delta",
        visibility: "diagnostic",
        durability: "live",
        delivery: "delta",
        coalescingKey: "tool:secret",
        payload: { text: "private tool output" },
    });
    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "decision_received",
        visibility: "public",
        durability: "trajectory",
        delivery: "control",
        payload: { thought: "private detail", decision: { kind: "tool_call" } },
    });
    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "model_block_delta",
        visibility: "public",
        durability: "live",
        delivery: "delta",
        coalescingKey: "model-block:step:0",
        payload: { modelCallId: "call-stream", blockIndex: 0, deltaKind: "text", delta: "x".repeat(2_500), thought: "do not leak" },
    });
    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "model_block_delta",
        visibility: "diagnostic",
        durability: "live",
        delivery: "delta",
        coalescingKey: "model-block:step:1",
        payload: { blockIndex: 1, deltaKind: "text", delta: '{"result":"private"}' },
    });
    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "model_block_completed",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: { modelCallId: "call-stream", blockIndex: 0, blockType: "text", delivery: "whole", format: "plain", text: "整块正文" },
    });
    const activities = await collectActivities(iterator, observed, 2);
    assert.deepEqual(activities, [{
        type: "activity",
        goalId: goal.id,
        runId: goal.state.run.id,
        activity: {
            kind: "assistant_text_delta",
            text: "x".repeat(2_000),
            truncated: true,
            sourceEventId: "event-4",
            sourceCursor: 4,
            sourceKey: "model_text:call-stream:0",
            startOffset: 0,
        },
    }, {
        // 诊断 JSON 增量不产生公开活动；整块交付只呈现一次正文。
        type: "activity",
        goalId: goal.id,
        runId: goal.state.run.id,
        activity: {
            kind: "assistant_text_delta",
            text: "整块正文",
            truncated: false,
            sourceEventId: "event-6",
            sourceCursor: 6,
            sourceKey: "model_text:call-stream:0",
            startOffset: 0,
        },
    }]);
    assert.equal(JSON.stringify(observed).includes("旧 Run"), false);

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "step_committed",
        visibility: "public",
        durability: "checkpoint",
        delivery: "control",
        payload: { eventIds: ["secret-id"], eventTypes: ["decision_received"] },
    });
    const committed = (await nextControlEvent(iterator)).value;
    assert.equal(committed?.type, "state_committed");
    assert.deepEqual(committed?.type === "state_committed" ? committed.changed : [], ["activity", "trajectory"]);

    // 后继 Run 的公开活动仍由同一个 Goal 订阅覆盖，不关闭、不遗漏。
    let modelStartedAt: string | undefined;
    const rawModel = publisher.subscribe({ goalId: goal.id, runId: "run-2" });
    rawModel.onEvent(event => { modelStartedAt = event.occurredAt; });
    publisher.publish({
        goalId: goal.id,
        runId: "run-2",
        executionUnitId: "model-unit-2",
        kind: "model_started",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: { stage: "completion_review", modelCallId: "model-call-2", privatePrompt: "PRIVATE_MODEL_PROMPT" },
    });
    assert.deepEqual((await nextEvent(iterator)).value, {
        type: "activity",
        goalId: goal.id,
        runId: "run-2",
        activity: { kind: "model_started", occurredAt: modelStartedAt, stage: "completion_review", modelCallId: "model-call-2", executionUnitId: "model-unit-2" },
    });
    rawModel.close();

    publisher.closeGoal(goal.id, "publisher_closed");
    while (true) {
        const next = await iterator.next();
        if (next.done === true) break;
        observed.push(next.value);
    }
    assert.equal(observed.some((event) => event.type === "closed" && event.reason === "publisher_closed"), true);
});

test("实时工具活动携带独立来源身份并仅投影白名单输入摘要", async () => {
    const goal = goalFor("goal-stream-tools");
    const store = new MemoryStore();
    await store.save(goal);
    const publisher = new InMemoryExecutionStreamPublisher();
    const opened = openFeed(store, publisher, goal.id);
    const iterator = opened.feed.events[Symbol.asyncIterator]();
    await nextEvent(iterator);

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        executionUnitId: "unit-1",
        actionId: "action-1",
        kind: "tool_started",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: { toolId: "read_file", input: { path: "src/example.ts", secret: "never expose" } },
    });
    const started = (await nextEvent(iterator)).value;
    assert.deepEqual(started, {
        type: "activity",
        goalId: goal.id,
        runId: goal.state.run.id,
        activity: {
            kind: "tool_started",
            sourceEventId: "event-1",
            sourceCursor: 1,
            actionId: "action-1",
            executionUnitId: "unit-1",
            toolId: "read_file",
            inputSummary: "src/example.ts",
        },
    });
    assert.equal(JSON.stringify(started).includes("never expose"), false);

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        actionId: "action-1",
        kind: "tool_attempt_failed",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: { attempt: 1, reason: "retryable error" },
    });
    assert.deepEqual((await nextEvent(iterator)).value, {
        type: "activity", goalId: goal.id, runId: goal.state.run.id,
        activity: { kind: "tool_attempt_failed", sourceEventId: "event-2", sourceCursor: 2, actionId: "action-1", attempt: 1, reason: "retryable error" },
    });
    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        actionId: "action-1",
        kind: "tool_finished",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: { toolId: "read_file", observation: { kind: "success", output: "secret content", summary: "Read file" } },
    });
    assert.deepEqual((await nextEvent(iterator)).value, {
        type: "activity", goalId: goal.id, runId: goal.state.run.id,
        activity: { kind: "tool_finished", sourceEventId: "event-3", sourceCursor: 3, actionId: "action-1", toolId: "read_file", outcome: "success", summary: "Read file" },
    });
    opened.feed.close();
    assert.equal(opened.detached(), true);
});

test("实时公开回复与 Run 控制事实分别投影为内容与显式事件", async () => {
    const goal = goalFor("goal-stream-boundaries");
    const store = new MemoryStore();
    await store.save(goal);
    const publisher = new InMemoryExecutionStreamPublisher();
    const opened = openFeed(store, publisher, goal.id);
    const iterator = opened.feed.events[Symbol.asyncIterator]();
    await nextEvent(iterator);

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "decision_received",
        visibility: "public",
        durability: "trajectory",
        delivery: "control",
        payload: { decision: { kind: "complete" } },
    });
    assert.deepEqual((await nextEvent(iterator)).value, {
        type: "activity", goalId: goal.id, runId: goal.state.run.id,
        activity: { kind: "activity_boundary", sourceEventId: "event-1", sourceCursor: 1, reason: "assistant_reply" },
    });

    const cases = [
        ["run_waiting", { type: "run_status_changed", status: "waiting" }],
        ["run_stage_declared", { type: "run_status_changed", status: "running" }],
        ["run_completed", { type: "run_result", result: "completed" }],
        ["execution_error", { type: "run_status_changed", status: "failed" }],
        ["future_public_event", { type: "run_status_changed", status: "running" }],
    ] as const;
    for (const [kind, expected] of cases) {
        publisher.publish({
            goalId: goal.id,
            runId: goal.state.run.id,
            kind,
            visibility: "public",
            durability: "trajectory",
            delivery: "control",
            payload: {},
        });
        const event = (await nextControlEvent(iterator)).value;
        assert.equal(event?.type, expected.type, kind);
        assert.deepEqual(event, { ...expected, goalId: goal.id, runId: goal.state.run.id }, kind);
    }
    opened.feed.close();
});

test("控制事实以显式事件发布，而不是压扁为通用活动边界", async () => {
    const goal = goalFor("goal-stream-control-events");
    const store = new MemoryStore();
    await store.save(goal);
    const publisher = new InMemoryExecutionStreamPublisher();
    const opened = openFeed(store, publisher, goal.id);
    const iterator = opened.feed.events[Symbol.asyncIterator]();
    await nextEvent(iterator);

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "run_waiting",
        visibility: "public",
        durability: "trajectory",
        delivery: "control",
        payload: {},
    });
    assert.deepEqual((await iterator.next()).value, {
        type: "run_status_changed",
        goalId: goal.id,
        runId: goal.state.run.id,
        status: "waiting",
    });

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "run_completed",
        visibility: "public",
        durability: "trajectory",
        delivery: "control",
        payload: {},
    });
    assert.deepEqual((await nextControlEvent(iterator)).value, {
        type: "run_result",
        goalId: goal.id,
        runId: goal.state.run.id,
        result: "completed",
    });

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "step_committed",
        visibility: "public",
        durability: "trajectory",
        delivery: "control",
        payload: {},
    });
    const committed = (await nextControlEvent(iterator)).value;
    assert.equal(committed?.type, "state_committed");
    assert.deepEqual(committed?.type === "state_committed" ? committed.changed : [], ["session"]);

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        actionId: "action-control-1",
        executionUnitId: "unit-control-1",
        kind: "tool_started",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: { toolId: "read_file", input: { path: "src/a.ts" } },
    });
    const tool = (await nextControlEvent(iterator)).value;
    assert.equal(tool?.type, "tool_activity");
    assert.equal(tool?.type === "tool_activity" ? tool.activity.phase : undefined, "started");
    opened.feed.close();
});

test("提交边界只声明实际变化的投影作用域", async () => {
    const goal = goalFor("goal-stream-scopes");
    const store = new MemoryStore();
    await store.save(goal);
    const publisher = new InMemoryExecutionStreamPublisher();
    const opened = openFeed(store, publisher, goal.id);
    const iterator = opened.feed.events[Symbol.asyncIterator]();
    await nextEvent(iterator);

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "step_committed",
        visibility: "public",
        durability: "trajectory",
        delivery: "control",
        payload: { eventTypes: ["observation_recorded", "tool_finished"] },
    });
    const activityCommit = (await nextControlEvent(iterator)).value;
    assert.equal(activityCommit?.type, "state_committed");
    assert.deepEqual(activityCommit?.type === "state_committed" ? activityCommit.changed : [], ["activity", "trajectory"]);

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "step_committed",
        visibility: "public",
        durability: "checkpoint",
        delivery: "control",
        payload: { eventTypes: ["tool_grant_revoked"] },
    });
    const grantCommit = (await nextControlEvent(iterator)).value;
    assert.equal(grantCommit?.type, "state_committed");
    assert.deepEqual(grantCommit?.type === "state_committed" ? grantCommit.changed : [], ["grants"]);

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "state_committed",
        visibility: "public",
        durability: "checkpoint",
        delivery: "control",
        payload: {},
    });
    const sessionCommit = (await nextControlEvent(iterator)).value;
    assert.equal(sessionCommit?.type, "state_committed");
    assert.deepEqual(sessionCommit?.type === "state_committed" ? sessionCommit.changed : [], ["session"]);
    opened.feed.close();
});

test("Observation 提交事实把工具活动结算为 observed_committed", async () => {
    const goal = goalFor("goal-stream-observed");
    const store = new MemoryStore();
    await store.save(goal);
    const publisher = new InMemoryExecutionStreamPublisher();
    const opened = openFeed(store, publisher, goal.id);
    const iterator = opened.feed.events[Symbol.asyncIterator]();
    await nextEvent(iterator);

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        actionId: "action-observed-1",
        executionUnitId: "unit-observed-1",
        kind: "tool_started",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: { toolId: "write_file", input: { path: "a.ts" } },
    });
    const started = (await nextControlEvent(iterator)).value;
    assert.equal(started?.type === "tool_activity" ? started.activity.phase : undefined, "started");

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        actionId: "action-observed-1",
        executionUnitId: "unit-observed-1",
        kind: "tool_finished",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: { toolId: "write_file", observation: { kind: "success", summary: "written" } },
    });
    const returned = (await nextControlEvent(iterator)).value;
    assert.equal(returned?.type === "tool_activity" ? returned.activity.phase : undefined, "result_pending");

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        actionId: "action-observed-1",
        executionUnitId: "unit-observed-1",
        kind: "observation_recorded",
        visibility: "public",
        durability: "checkpoint",
        delivery: "control",
        payload: { observation: { kind: "success" } },
    });
    const observed = (await nextControlEvent(iterator)).value;
    assert.equal(observed?.type, "tool_activity");
    assert.equal(observed?.type === "tool_activity" ? observed.activity.phase : undefined, "observed_committed");
    assert.equal(observed?.type === "tool_activity" ? observed.activity.executionUnitId : undefined, "unit-observed-1");
    opened.feed.close();
});

test("事件缺口与同步读取失败都只要求刷新，不伪装运行终态", async () => {
    const goal = goalFor("goal-stream-2");
    const store = new MemoryStore();
    await store.save(goal);
    const publisher = new InMemoryExecutionStreamPublisher();
    const opened = openFeed(store, publisher, goal.id);
    const iterator = opened.feed.events[Symbol.asyncIterator]();
    await nextEvent(iterator);

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "live_gap",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: {},
    });
    // 发现缺口时重新读取最新 Snapshot，输出新的同步状态而不是猜测缺失增量。
    const resynced = (await nextEvent(iterator)).value;
    assert.equal(resynced?.type, "state_sync");
    assert.equal(resynced?.type === "state_sync" ? resynced.state.runId : undefined, goal.state.run.id);

    // 同步读取失败报告流故障，不伪造 Run 终态。
    const missing = openFeed(store, publisher, "goal-absent");
    const missingIterator = missing.feed.events[Symbol.asyncIterator]();
    const event = (await nextControlEvent(missingIterator)).value;
    assert.deepEqual(event, { type: "stream_fault", goalId: "goal-absent", code: "read_failed", resync: ["session"] });
    missing.feed.close();
    opened.feed.close();
});

test("末次提交通知丢失后仍以权威读取结算等待，公开同步不含决定内容", async () => {
    const store = new MemoryStore();
    const publisher = new InMemoryExecutionStreamPublisher();
    const created = goalFor("goal-stream-settle");
    const waiting: Goal = {
        ...created,
        state: {
            ...created.state,
            run: {
                ...created.state.run,
                status: "waiting",
                pendingInteraction: {
                    kind: "ask_user",
                    requestId: "ask-settle-1",
                    questions: [{
                        id: "source",
                        header: "Choose a source",
                        question: "Which notes should I include?",
                        multiSelect: false,
                        options: [{ id: "approved", label: "Approved notes" }],
                    }],
                },
            },
        },
    };
    await store.save(waiting);
    const opened = openFeed(store, publisher, waiting.id);
    const iterator = opened.feed.events[Symbol.asyncIterator]();
    const sync = (await nextEvent(iterator)).value;
    assert.equal(sync?.type, "state_sync");
    assert.equal(sync?.type === "state_sync" ? sync.state.waitingFor : undefined, "ask_user");
    // 公开同步只包含等待种类，不镜像问题选项或任何答案内容。
    assert.equal(JSON.stringify(sync).includes("Approved notes"), false);
    assert.equal(JSON.stringify(sync).includes("optionIds"), false);

    // 其他客户端结算并提交：通知丢失，只有权威快照变化。
    const { pendingInteraction: _clearedInteraction, ...settledRun } = waiting.state.run;
    await store.save({
        ...waiting,
        state: { ...waiting.state, run: { ...settledRun, status: "completed" } },
    });
    publisher.publish({
        goalId: waiting.id,
        runId: waiting.state.run.id,
        kind: "live_gap",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: {},
    });
    const resynced = (await nextEvent(iterator)).value;
    assert.equal(resynced?.type, "state_sync");
    assert.equal(resynced?.type === "state_sync" ? resynced.state.runStatus : undefined, "completed");
    assert.equal(resynced?.type === "state_sync" ? resynced.state.waitingFor : undefined, undefined);
    // 重新同步只报告真实等待已解除，不宣称工具已完成或镜像已提交内容。
    assert.equal(JSON.stringify(resynced).includes("Approved notes"), false);
    opened.feed.close();
});

test("释放观察只关闭本连接的资源，其它 Goal 订阅不受影响", async () => {
    const goal = goalFor("goal-stream-successor");
    const store = new MemoryStore();
    await store.save(goal);
    const publisher = new InMemoryExecutionStreamPublisher();
    const opened = openFeed(store, publisher, goal.id);
    const iterator = opened.feed.events[Symbol.asyncIterator]();
    assert.equal((await nextEvent(iterator)).value?.type, "state_sync");

    const other = openFeed(store, publisher, goal.id);
    const otherIterator = other.feed.events[Symbol.asyncIterator]();
    assert.equal((await nextEvent(otherIterator)).value?.type, "state_sync");

    // 关闭一个观察只释放它自己的订阅与句柄。
    opened.feed.close();
    assert.equal(opened.detached(), true);
    assert.equal(other.detached(), false);

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "model_started",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: {},
    });
    const stillObserved = (await nextEvent(otherIterator)).value;
    assert.equal(stillObserved?.type, "activity");
    assert.equal(stillObserved?.type === "activity" ? stillObserved.runId : undefined, goal.state.run.id);
    other.feed.close();
});

test("HTTP 事件流是 Goal 范围事件，拒绝 run 绑定参数并在取消时清理订阅", async () => {
    const events: BrowserGoalEvent[] = [{
        type: "activity",
        goalId: "goal-stream-3",
        runId: "run-1",
        activity: { kind: "model_started" },
    }];
    let closeCalls = 0;
    const routes = createBrowserGoalRoutes({
        async list() { return { goals: [], unreadableCount: 0 }; },
        async read() { return undefined; },
        async models() { return { ok: false as const, error: "model_catalog_unavailable" as const }; },
        setModelPreference: async () => ({ ok: false as const, error: "model_catalog_unavailable" as const }),
        async selectModel() { return { ok: false as const, error: "model_selection_failed" as const }; },
        session: {
            async create() { return { ok: false as const, error: "create_failed" as const }; },
            async submit() { return { ok: false as const, error: "session_unavailable" as const }; },
            async readInput() { return { ok: true as const, found: false as const }; },
            async readState() { return undefined; },
            async openEvents(goalId: string) {
                if (goalId !== "goal-stream-3") return { ok: false as const, error: "goal_not_found" as const };
                return {
                    ok: true as const,
                    feed: {
                        events: {
                            async *[Symbol.asyncIterator]() {
                                for (const event of events) yield event;
                            },
                        },
                        close() { closeCalls += 1; },
                    },
                };
            },
            async listMessages() { return { ok: true as const, messages: [], total: 0 }; },
            async readMessage() { return { ok: false as const, error: "message_not_found" as const }; },
        },
    });

    const bound = await routes.request("http://localhost/api/goals/goal-stream-3/events?runId=run-1");
    assert.equal(bound.status, 400);
    const missing = await routes.request("http://localhost/api/goals/goal-not-found/events");
    assert.equal(missing.status, 404);

    const response = await routes.request("http://localhost/api/goals/goal-stream-3/events");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /text\/event-stream/);
    const reader = response.body?.getReader();
    assert.ok(reader);
    const first = await reader.read();
    assert.equal(new TextDecoder().decode(first.value),
        `event: update\ndata: ${JSON.stringify(events[0])}\n\n`);
    assert.equal((await reader.read()).done, true);
    assert.equal(closeCalls, 1);
});

test("HTTP 消息入口按稳定身份返回有界列表与正文，并区分不存在与非法参数", async () => {
    const entry = {
        messageId: "msg-1",
        role: "assistant" as const,
        runId: "run-1",
        position: { afterSequence: 0, order: 0 },
        purpose: "answer" as const,
        sourceKind: "completion_candidate",
        sourceId: "candidate-1",
        content: "正式答复",
        contentLength: 4,
        truncated: false,
    };
    const routes = createBrowserGoalRoutes({
        async list() { return { goals: [], unreadableCount: 0 }; },
        async read() { return undefined; },
        async models() { return { ok: false as const, error: "model_catalog_unavailable" as const }; },
        setModelPreference: async () => ({ ok: false as const, error: "model_catalog_unavailable" as const }),
        async selectModel() { return { ok: false as const, error: "model_selection_failed" as const }; },
        session: {
            async create() { return { ok: false as const, error: "create_failed" as const }; },
            async submit() { return { ok: false as const, error: "session_unavailable" as const }; },
            async readInput() { return { ok: true as const, found: false as const }; },
            async readState() { return undefined; },
            async openEvents() { return { ok: false as const, error: "goal_not_found" as const }; },
            async listMessages() {
                return { ok: true as const, messages: [entry], total: 1, throughMessageId: "msg-1" };
            },
            async readMessage(_goalId: string, messageId: string) {
                if (messageId !== "msg-1") return { ok: false as const, error: "message_not_found" as const };
                return { ok: true as const, message: entry };
            },
        },
    });

    const list = await routes.request("http://localhost/api/goals/goal-1/messages?limit=50");
    assert.equal(list.status, 200);
    const listBody = await list.json() as { ok: boolean; messages: unknown[]; total: number };
    assert.equal(listBody.ok, true);
    assert.equal(listBody.messages.length, 1);
    assert.equal(listBody.total, 1);

    const invalidLimit = await routes.request("http://localhost/api/goals/goal-1/messages?limit=1000");
    assert.equal(invalidLimit.status, 400);

    const detail = await routes.request("http://localhost/api/goals/goal-1/messages/msg-1");
    assert.equal(detail.status, 200);
    const detailBody = await detail.json() as { ok: boolean; message: { messageId: string } };
    assert.equal(detailBody.ok, true);
    assert.equal(detailBody.message.messageId, "msg-1");

    const missing = await routes.request("http://localhost/api/goals/goal-1/messages/msg-unknown");
    assert.equal(missing.status, 404);
});

/** 由测试显式推进的 Goal 事件流：关闭后迭代结束，并记录释放与消费次数。 */
interface ControlledFeed {
    readonly feed: BrowserGoalLiveFeed;
    push(event: BrowserGoalEvent): void;
    end(): void;
    fail(error: Error): void;
    closeCalls(): number;
    consumed(): number;
}

function createControlledFeed(): ControlledFeed {
    const queued: BrowserGoalEvent[] = [];
    let pending: (() => void) | undefined;
    let ended = false;
    let failure: Error | undefined;
    let closeCalls = 0;
    let consumed = 0;
    const wake = () => {
        const resolve = pending;
        pending = undefined;
        resolve?.();
    };
    return {
        feed: {
            events: {
                async *[Symbol.asyncIterator]() {
                    while (true) {
                        const event = queued.shift();
                        if (event !== undefined) {
                            consumed += 1;
                            yield event;
                            continue;
                        }
                        if (failure !== undefined) throw failure;
                        if (ended) return;
                        await new Promise<void>((resolve) => { pending = resolve; });
                    }
                },
            },
            close() {
                closeCalls += 1;
                ended = true;
                wake();
            },
        },
        push(event) { queued.push(event); wake(); },
        end() { ended = true; wake(); },
        fail(error) { failure = error; wake(); },
        closeCalls: () => closeCalls,
        consumed: () => consumed,
    };
}

/** 只提供事件订阅的最小白名单端口，用于真实 HTTP 下的写出与释放断言。 */
function streamRoutes(
    openEvents: BrowserGoalSessionPort["openEvents"],
    withSession = true,
) {
    return createBrowserGoalRoutes({
        async list() { return { goals: [], unreadableCount: 0 }; },
        async read() { return undefined; },
        async models() { return { ok: false as const, error: "model_catalog_unavailable" as const }; },
        setModelPreference: async () => ({ ok: false as const, error: "model_catalog_unavailable" as const }),
        async selectModel() { return { ok: false as const, error: "model_selection_failed" as const }; },
        ...(withSession ? {
            session: {
                async create() { return { ok: false as const, error: "create_failed" as const }; },
                async submit() { return { ok: false as const, error: "session_unavailable" as const }; },
                async readInput() { return { ok: true as const, found: false as const }; },
                async readState() { return undefined; },
                openEvents,
                async listMessages() { return { ok: true as const, messages: [], total: 0 }; },
                async readMessage() { return { ok: false as const, error: "message_not_found" as const }; },
            } satisfies BrowserGoalSessionPort,
        } : {}),
    });
}

async function waitForCondition(predicate: () => boolean): Promise<void> {
    const startedAt = Date.now();
    while (!predicate()) {
        if (Date.now() - startedAt > 2_000) throw new Error("timed out waiting for condition");
        await delay(10);
    }
}

test("真实 HTTP Goal 事件流以 streamSSE 写出首事件并在正常结束时释放一次订阅", async () => {
    const access = createBrowserSessionAccess();
    const service = createHttpService({ middleware: access.middleware });
    const ending = createControlledFeed();
    const other = createControlledFeed();
    const feeds = new Map([["goal-http-end", ending], ["goal-http-other", other]]);
    service.mount("/", streamRoutes(async (goalId) => {
        const controlled = feeds.get(goalId);
        return controlled === undefined
            ? { ok: false as const, error: "goal_not_found" as const }
            : { ok: true as const, feed: controlled.feed };
    }));
    const address = await service.start(0);
    access.bindOrigin(address.origin);
    const token = new URL(access.createLaunchUrl(address.origin)).hash.slice(1);
    const event: BrowserGoalEvent = {
        type: "activity",
        goalId: "goal-http-end",
        runId: "run-1",
        activity: { kind: "model_started" },
    };
    try {
        ending.push(event);
        const response = await fetch(`${address.origin}/api/goals/goal-http-end/events`, {
            headers: { authorization: `Bearer ${token}` },
        });
        assert.equal(response.status, 200);
        assert.match(response.headers.get("content-type") ?? "", /^text\/event-stream/);
        assert.equal(response.headers.get("cache-control"), "no-cache, no-transform");
        assert.equal(response.headers.get("x-accel-buffering"), "no");
        const reader = response.body?.getReader();
        assert.ok(reader);
        const first = await reader.read();
        assert.equal(new TextDecoder().decode(first.value),
            `event: update\ndata: ${JSON.stringify(event)}\n\n`);
        ending.end();
        assert.equal((await reader.read()).done, true);
        assert.equal(ending.closeCalls(), 1);

        // 另一条连接不受影响：结束第一条订阅只释放它自己的资源。
        other.push({ ...event, goalId: "goal-http-other" });
        const otherResponse = await fetch(`${address.origin}/api/goals/goal-http-other/events`, {
            headers: { authorization: `Bearer ${token}` },
        });
        const otherReader = otherResponse.body?.getReader();
        assert.ok(otherReader);
        assert.match(new TextDecoder().decode((await otherReader.read()).value), /^event: update\n/);
        other.end();
        assert.equal((await otherReader.read()).done, true);
        assert.equal(other.closeCalls(), 1);
        assert.equal(ending.closeCalls(), 1);
    } finally {
        await service.close();
    }
});

test("真实 HTTP Goal 事件流在客户端取消与 feed 抛错时结束响应并只释放一次订阅", async () => {
    const access = createBrowserSessionAccess();
    const service = createHttpService({ middleware: access.middleware });
    const cancellable = createControlledFeed();
    const failing = createControlledFeed();
    const unreadable = createControlledFeed();
    service.mount("/", streamRoutes(async (goalId) => {
        if (goalId === "goal-http-unreadable") throw new Error("snapshot unreadable");
        const controlled = goalId === "goal-http-cancel" ? cancellable
            : goalId === "goal-http-fail" ? failing
                : undefined;
        return controlled === undefined
            ? { ok: false as const, error: "goal_not_found" as const }
            : { ok: true as const, feed: controlled.feed };
    }));
    service.mount("/offline", streamRoutes(async () => ({ ok: false as const, error: "goal_not_found" as const }), false));
    const address = await service.start(0);
    access.bindOrigin(address.origin);
    const token = new URL(access.createLaunchUrl(address.origin)).hash.slice(1);
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => { unhandled.push(reason); };
    process.on("unhandledRejection", onUnhandled);
    const authorize = { authorization: `Bearer ${token}` };
    try {
        const cancelledEvent: BrowserGoalEvent = {
            type: "activity", goalId: "goal-http-cancel", runId: "run-1", activity: { kind: "model_started" },
        };
        cancellable.push(cancelledEvent);
        const abort = new AbortController();
        const response = await fetch(`${address.origin}/api/goals/goal-http-cancel/events`, {
            headers: authorize,
            signal: abort.signal,
        });
        const reader = response.body?.getReader();
        assert.ok(reader);
        assert.match(new TextDecoder().decode((await reader.read()).value), /^event: update\n/);
        abort.abort();
        await waitForCondition(() => cancellable.closeCalls() === 1);
        assert.equal(cancellable.consumed(), 1);
        cancellable.push({ ...cancelledEvent, activity: { kind: "model_completed" } });
        await delay(50);
        assert.equal(cancellable.consumed(), 1, "取消后不再消费后续事件");
        assert.equal(cancellable.closeCalls(), 1, "取消只释放一次订阅");

        const failingEvent: BrowserGoalEvent = {
            type: "activity", goalId: "goal-http-fail", runId: "run-1", activity: { kind: "model_started" },
        };
        failing.push(failingEvent);
        const failingResponse = await fetch(`${address.origin}/api/goals/goal-http-fail/events`, {
            headers: authorize,
        });
        const failingReader = failingResponse.body?.getReader();
        assert.ok(failingReader);
        assert.match(new TextDecoder().decode((await failingReader.read()).value), /^event: update\n/);
        failing.fail(new Error("feed iteration failed"));
        assert.equal((await failingReader.read()).done, true, "feed 抛错结束响应而不是伪造事件");
        assert.equal(failing.closeCalls(), 1);

        const invalidIdentity = await fetch(`${address.origin}/api/goals/bad%20id/events`, { headers: authorize });
        assert.equal(invalidIdentity.status, 400);
        assert.deepEqual(await invalidIdentity.json(), { error: "invalid_stream_identity" });
        assert.equal(invalidIdentity.headers.get("content-type")?.includes("text/event-stream"), false);

        const boundRun = await fetch(`${address.origin}/api/goals/goal-http-cancel/events?runId=run-1`, { headers: authorize });
        assert.equal(boundRun.status, 400);
        assert.deepEqual(await boundRun.json(), { error: "invalid_stream_identity" });

        const missingGoal = await fetch(`${address.origin}/api/goals/goal-http-missing/events`, { headers: authorize });
        assert.equal(missingGoal.status, 404);
        assert.deepEqual(await missingGoal.json(), { error: "goal_not_found" });
        assert.equal(missingGoal.headers.get("content-type")?.includes("text/event-stream"), false);

        const unreadableGoal = await fetch(`${address.origin}/api/goals/goal-http-unreadable/events`, { headers: authorize });
        assert.equal(unreadableGoal.status, 500);
        assert.deepEqual(await unreadableGoal.json(), { error: "stream_unavailable" });
        assert.equal(unreadable.closeCalls(), 0);

        const noSession = await fetch(`${address.origin}/offline/api/goals/goal-http-cancel/events`, { headers: authorize });
        assert.equal(noSession.status, 503);
        assert.deepEqual(await noSession.json(), { error: "session_unavailable" });

        await delay(50);
        assert.deepEqual(unhandled, []);
    } finally {
        process.off("unhandledRejection", onUnhandled);
        await service.close();
    }
});

test("真实模型调用链下的浏览器活动只包含公开正文与调用提示", async () => {
    const goal = goalFor("goal-stream-real");
    const store = new MemoryStore();
    await store.save(goal);
    const publisher = new InMemoryExecutionStreamPublisher();
    const opened = openFeed(store, publisher, goal.id);
    const iterator = opened.feed.events[Symbol.asyncIterator]();
    await nextEvent(iterator);

    const PLAIN_MARKER = "PUBLIC_ANSWER";
    const JSON_MARKER = "PRIVATE_JSON";
    const ARGUMENT_MARKER = "PRIVATE_ARGUMENT";
    const REASONING_MARKER = "PRIVATE_REASONING";
    const METADATA_MARKER = "PRIVATE_METADATA";
    const adapter: LLMAdapter = {
        async generate(): Promise<LLMResponse> { throw new Error("stream adapter must not call generate"); },
        async *stream(): AsyncIterable<LLMStreamEvent> {
            yield { kind: "started" };
            yield { kind: "content_block_started", index: 0, blockType: "text", delivery: "incremental", format: "plain" };
            yield { kind: "content_block_delta", index: 0, deltaKind: "text", delta: PLAIN_MARKER };
            yield { kind: "content_block_completed", delivery: "incremental", block: { index: 0, type: "text", format: "plain", text: PLAIN_MARKER } };
            yield { kind: "content_block_started", index: 1, blockType: "text", delivery: "whole", format: "json" };
            yield { kind: "content_block_completed", delivery: "whole", block: { index: 1, type: "text", format: "json", text: `{"summary":"${JSON_MARKER}"}` } };
            yield { kind: "content_block_started", index: 2, blockType: "tool_call", delivery: "whole" };
            yield { kind: "content_block_completed", delivery: "whole", block: { index: 2, type: "tool_call", callId: "call-1", toolId: "read_file", argumentsJson: `{"path":"${ARGUMENT_MARKER}"}` } };
            yield { kind: "content_block_started", index: 3, blockType: "reasoning", delivery: "whole" };
            yield { kind: "content_block_completed", delivery: "whole", block: { index: 3, type: "reasoning", text: REASONING_MARKER } };
            yield { kind: "completed", response: { ...blockResponse(
                { type: "text", text: PLAIN_MARKER },
                { type: "text", format: "json", text: `{"summary":"${JSON_MARKER}"}` },
                { type: "tool_call", callId: "call-1", toolId: "read_file", argumentsJson: `{"path":"${ARGUMENT_MARKER}"}` },
                { type: "reasoning", text: REASONING_MARKER },
            ), providerMetadata: { marker: METADATA_MARKER } } };
        },
    };

    const { callModel } = await import("../../model-call/src/index");
    await callModel({ adapter, executionStream: publisher }, {
        context: {
            goalId: goal.id, runId: goal.state.run.id, stepIndex: 1, modelId: "test-model",
            conversationMessages: [], sections: [],
        },
        request: { messages: [{ role: "user", content: "hi" }] },
        stage: "decide",
    });

    const activities: BrowserGoalEvent[] = [];
    while (true) {
        const next = await nextEvent(iterator);
        if (next.done === true) break;
        activities.push(next.value);
        if (next.value.type === "activity" && next.value.activity.kind === "model_completed") break;
    }
    opened.feed.close();

    const projected = activities.filter((event): event is Extract<BrowserGoalEvent, { type: "activity" }> => event.type === "activity");
    assert.deepEqual(projected.map(event => event.activity.kind), [
        "model_started",
        "assistant_text_delta",
        "assistant_reasoning_delta",
        "model_completed",
    ]);
    const text = projected.find(event => event.activity.kind === "assistant_text_delta");
    assert.equal(text?.activity.kind === "assistant_text_delta" ? text.activity.text : undefined, PLAIN_MARKER);
    assert.match(text?.activity.kind === "assistant_text_delta" ? text.activity.sourceKey : "", /^model_text:/);
    assert.equal(text?.activity.kind === "assistant_text_delta" ? text.activity.startOffset : undefined, 0);
    const reasoning = projected.find(event => event.activity.kind === "assistant_reasoning_delta");
    assert.equal(reasoning?.activity.kind === "assistant_reasoning_delta" ? reasoning.activity.text : undefined, REASONING_MARKER);
    assert.match(reasoning?.activity.kind === "assistant_reasoning_delta" ? reasoning.activity.sourceKey : "", /^model_reasoning:/);
    assert.equal(reasoning?.activity.kind === "assistant_reasoning_delta" ? reasoning.activity.startOffset : undefined, 0);
    for (const marker of [JSON_MARKER, ARGUMENT_MARKER, METADATA_MARKER]) {
        assert.equal(JSON.stringify(activities).includes(marker), false, marker);
    }
});

test("正文来源作废投影为独立活动事件并携带来源键", async () => {
    const goal = goalFor("goal-stream-invalidated");
    const store = new MemoryStore();
    await store.save(goal);
    const publisher = new InMemoryExecutionStreamPublisher();
    const opened = openFeed(store, publisher, goal.id);
    const iterator = opened.feed.events[Symbol.asyncIterator]();
    await nextEvent(iterator);

    publisher.publish({
        goalId: goal.id,
        runId: goal.state.run.id,
        kind: "model_block_invalidated",
        visibility: "public",
        durability: "live",
        delivery: "control",
        payload: { modelCallId: "call-1", blockIndex: 0, reason: "discarded" },
    });

    const activities = await collectActivities(iterator, [], 1);
    opened.feed.close();
    assert.deepEqual(activities, [{
        type: "activity",
        goalId: goal.id,
        runId: goal.state.run.id,
        activity: {
            kind: "assistant_text_invalidated",
            sourceEventId: "event-1",
            sourceCursor: 1,
            sourceKey: "model_text:call-1:0",
            reason: "discarded",
        },
    }]);
});

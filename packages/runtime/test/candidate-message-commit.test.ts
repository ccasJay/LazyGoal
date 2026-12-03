import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    GoalSessionStream,
    projectGoalSessionState,
    Runner,
    type AgentDecision,
    type DecideStageResult,
    type Goal,
    type GoalStore,
    type SessionOutputEvent,
    type StepExecutor,
} from "../src/index";
import { InMemoryExecutionStreamPublisher } from "../../execution-stream/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { currentProtocols, InMemoryTrajectoryStore } from "./current-fixtures";

/**
 * 构造一个只返回完成候选、并携带稳定模型调用身份的 Decide 执行器。
 */
function createCandidateExecutor(options: {
    readonly modelCallId: string;
    readonly summaries: readonly string[];
    readonly review: (attempt: number) => { readonly kind: "accept" | "reject"; readonly feedback?: string };
}): StepExecutor {
    let decideCalls = 0;
    let reviewCalls = 0;
    return {
        async reviewCompletion() {
            reviewCalls += 1;
            return options.review(reviewCalls) as never;
        },
        async decide(input): Promise<DecideStageResult> {
            decideCalls += 1;
            const summary = options.summaries[Math.min(decideCalls - 1, options.summaries.length - 1)]!;
            const decision: AgentDecision = { kind: "complete", summary, evidenceSequences: [] };
            return {
                kind: "decision",
                decision,
                modelContextFrame: {
                    stage: "decide",
                    epochNumber: input.goal.state.run.contextEpoch.number,
                    conversationPosition: input.goal.state.messages.length,
                    sections: [],
                    modelCallId: options.modelCallId,
                },
            };
        },
        async think() {
            throw new Error("unexpected Think call");
        },
    };
}

function createGoalFor(goalId: string): Goal {
    return createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: goalId,
        runId: "run-1",
        intent: "交付最终答复",
        promptBundleVersion: 1,
        maxSteps: 8,
        profile: { id: "candidate-test", systemPrompt: "Deliver.", instructions: [], toolIds: [] },
    });
}

test("完成候选在审查接受并保存消息后才成为正式答复", async () => {
    const initial = createGoalFor("candidate-accepted");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const publisher = new InMemoryExecutionStreamPublisher();
    await store.save(initial);
    const executor = createCandidateExecutor({
        modelCallId: "call-accepted",
        summaries: ["最终答复正文"],
        review: () => ({ kind: "accept" }),
    });
    const result = await new Runner({
        store,
        trajectoryStore: trajectory,
        executor,
        executionStream: publisher,
    }).run({ goalId: initial.id, runId: "run-1" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");

    const saved = (await store.restore(initial.id))!;
    const answers = saved.state.messages.filter((message) => message.role === "assistant");
    assert.equal(answers.length, 1);
    const answer = answers[0]!;
    assert.equal(answer.role === "assistant" && answer.purpose, "answer");
    assert.equal(answer.content, "最终答复正文");
    assert.equal(answer.runId, "run-1");
    assert.deepEqual(answer.source, { kind: "completion_candidate", candidateId: "call-accepted" });
    const completedFact = trajectory.events.find((event) => event.payload.type === "run_completed");
    assert.ok(completedFact);
    assert.deepEqual(answer.position, { afterSequence: completedFact.sequence, order: 0 });
});

test("确定性校验拒绝的候选按同一身份作废且不产生正式答复", async () => {
    const initial = createGoalFor("candidate-rejected");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const publisher = new InMemoryExecutionStreamPublisher();
    await store.save(initial);
    const invalidations: { readonly candidateId: string; readonly reason: string }[] = [];
    const subscription = publisher.subscribe({ goalId: initial.id, runId: initial.state.run.id });
    subscription.onEvent((event) => {
        if (event.kind === "candidate_invalidated") {
            invalidations.push(event.payload as never);
        }
    });

    let decideCalls = 0;
    let reviewCalls = 0;
    const executor: StepExecutor = {
        async reviewCompletion() {
            reviewCalls += 1;
            return { kind: "accept" };
        },
        async decide(input): Promise<DecideStageResult> {
            decideCalls += 1;
            const modelCallId = `call-rejected-${decideCalls}`;
            return {
                kind: "decision",
                decision: { kind: "complete", summary: "无效证据的候选", evidenceSequences: [9999] },
                candidatePreview: {
                    candidateId: modelCallId, modelCallId, blockIndex: 0,
                    text: "无效证据的候选", truncated: false, complete: true,
                },
                modelContextFrame: {
                    stage: "decide",
                    epochNumber: input.goal.state.run.contextEpoch.number,
                    conversationPosition: input.goal.state.messages.length,
                    sections: [],
                    modelCallId,
                },
            };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const result = await new Runner({
        store,
        trajectoryStore: trajectory,
        executor,
        executionStream: publisher,
    }).run({ goalId: initial.id, runId: "run-1" });
    subscription.close();
    assert.equal(result.ok, true);
    if (!result.ok) return;
    // 候选作废不等同于 Run 失败：Run 仍按既有纠错预算结束。
    assert.equal(result.state.status, "failed");
    assert.equal(decideCalls, 3);
    assert.equal(reviewCalls, 0);
    // 每次纠错都作废本次模型调用的候选身份，新尝试使用新的调用身份。
    assert.deepEqual(invalidations.map((entry) => entry.candidateId),
        ["call-rejected-1", "call-rejected-2", "call-rejected-3"]);
    assert.equal(invalidations.every((entry) => entry.reason === "failed"), true);
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.messages.some((message) => message.role === "assistant"
        && message.content === "无效证据的候选"), false);
    assert.equal(trajectory.events.some((event) => event.eventType === "run_completed"), false);
});

test("提交门内的 Steer 冲突先作废旧候选，同一 Run 用新身份完成", async () => {
    const initial = createGoalFor("candidate-steer-race");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const publisher = new InMemoryExecutionStreamPublisher();
    await store.save(initial);
    const invalidations: { readonly candidateId: string; readonly reason: string }[] = [];
    const subscription = publisher.subscribe({ goalId: initial.id, runId: initial.state.run.id });
    subscription.onEvent((event) => {
        if (event.kind === "candidate_invalidated") invalidations.push(event.payload as never);
    });

    let entered!: () => void;
    const enteredGate = new Promise<void>((resolve) => { entered = resolve; });
    let release!: () => void;
    const releaseGate = new Promise<void>((resolve) => { release = resolve; });
    let decideCalls = 0;
    const executor: StepExecutor = {
        async reviewCompletion() { return { kind: "accept" }; },
        async decide(input): Promise<DecideStageResult> {
            decideCalls += 1;
            const modelCallId = `call-steer-${decideCalls}`;
            if (decideCalls === 1) {
                entered();
                await releaseGate;
            }
            return {
                kind: "decision",
                decision: { kind: "complete", summary: "候选答复", evidenceSequences: [] },
                candidatePreview: {
                    candidateId: modelCallId, modelCallId, blockIndex: 0,
                    text: "候选答复", truncated: false, complete: true,
                },
                modelContextFrame: {
                    stage: "decide",
                    epochNumber: input.goal.state.run.contextEpoch.number,
                    conversationPosition: input.goal.state.messages.length,
                    sections: [], modelCallId,
                },
            };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({ store, trajectoryStore: trajectory, executor, executionStream: publisher });
    const execution = runner.runUntilBlocked({ goalId: initial.id, runId: initial.state.run.id });
    await enteredGate;
    const steered = await runner.steer(
        { goalId: initial.id, runId: initial.state.run.id },
        "steer-race-1",
        "先保留当前接口",
    );
    assert.equal(steered.ok, true, JSON.stringify(steered));
    release();
    const result = await execution;
    subscription.close();
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    // 旧候选在提交门内作废；新尝试使用新的模型调用身份。
    assert.deepEqual(invalidations.map((entry) => entry.candidateId), ["call-steer-1"]);
    assert.equal(invalidations[0]!.reason, "replaced");
    assert.equal(decideCalls, 2);
    const saved = (await store.restore(initial.id))!;
    const answers = saved.state.messages.filter((message) => message.role === "assistant");
    assert.equal(answers.length, 1);
    assert.deepEqual(answers[0]!.source, { kind: "completion_candidate", candidateId: "call-steer-2" });
    assert.equal(saved.state.messages.some((message) => message.role === "user"
        && message.content === "先保留当前接口"), true);
});

test("终态 Snapshot 先保存后，迟到的 Interrupt 不能撤回答复", async () => {
    const initial = createGoalFor("candidate-late-interrupt");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);
    const executor: StepExecutor = {
        async reviewCompletion() { return { kind: "accept" }; },
        async decide(input): Promise<DecideStageResult> {
            const modelCallId = "call-late-interrupt";
            return {
                kind: "decision",
                decision: { kind: "complete", summary: "已提交的答复", evidenceSequences: [] },
                candidatePreview: {
                    candidateId: modelCallId, modelCallId, blockIndex: 0,
                    text: "已提交的答复", truncated: false, complete: true,
                },
                modelContextFrame: {
                    stage: "decide",
                    epochNumber: input.goal.state.run.contextEpoch.number,
                    conversationPosition: input.goal.state.messages.length,
                    sections: [], modelCallId,
                },
            };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({ store, trajectoryStore: trajectory, executor });
    const result = await runner.run({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    const late = await runner.interrupt({ goalId: initial.id, runId: initial.state.run.id }, "interrupt-late-1");
    assert.equal(late.ok, false);
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.run.status, "completed");
    assert.equal(saved.state.messages.filter((message) => message.role === "assistant"
        && message.content === "已提交的答复").length, 1);
});

test("保存已写入后返回失败时按已保存快照结算", async () => {
    const initial = createGoalFor("candidate-save-ack-failure");
    const backing = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await backing.save(initial);
    const store: GoalStore = {
        restore: (id) => backing.restore(id),
        async save(value) {
            await backing.save(value);
            if (value.state.run.status === "completed") throw new Error("save acknowledged then failed");
        },
    };
    const executor = createPreviewExecutor("call-save-ack", "保存后的答复");
    const result = await new Runner({ store, trajectoryStore: trajectory, executor })
        .run({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    const saved = (await backing.restore(initial.id))!;
    const answers = saved.state.messages.filter((message) => message.role === "assistant"
        && message.content === "保存后的答复");
    assert.equal(answers.length, 1);
    assert.deepEqual(answers[0]!.source, { kind: "completion_candidate", candidateId: "call-save-ack" });
});

test("回读失败时保持待核验，不重新生成同一完成", async () => {
    const initial = createGoalFor("candidate-readback-failure");
    const backing = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const publisher = new InMemoryExecutionStreamPublisher();
    await backing.save(initial);
    let failNextRestore = false;
    const store: GoalStore = {
        async restore(id) {
            if (failNextRestore) {
                failNextRestore = false;
                throw new Error("restore unavailable");
            }
            return backing.restore(id);
        },
        async save(value) {
            if (value.state.run.status === "completed") {
                failNextRestore = true;
                throw new Error("save outcome unknown");
            }
            await backing.save(value);
        },
    };
    const invalidations: { readonly candidateId: string; readonly reason: string }[] = [];
    const subscription = publisher.subscribe({ goalId: initial.id, runId: initial.state.run.id });
    subscription.onEvent((event) => {
        if (event.kind === "candidate_invalidated") invalidations.push(event.payload as never);
    });
    let decideCalls = 0;
    const executor = createPreviewExecutor("call-readback", "未确定是否保存的答复", () => { decideCalls += 1; });
    await assert.rejects(
        new Runner({ store, trajectoryStore: trajectory, executor, executionStream: publisher })
            .run({ goalId: initial.id, runId: initial.state.run.id }),
        /save outcome unknown/,
    );
    subscription.close();
    // 结论不明时进入待核验，不得作废为重试，也不得再次生成同一完成。
    assert.equal(decideCalls, 1);
    assert.deepEqual(invalidations, [{ candidateId: "call-readback", reason: "ambiguous" }]);
});

function createPreviewExecutor(
    modelCallId: string,
    summary: string,
    onDecide?: () => void,
): StepExecutor {
    return {
        async reviewCompletion() { return { kind: "accept" }; },
        async decide(input): Promise<DecideStageResult> {
            onDecide?.();
            return {
                kind: "decision",
                decision: { kind: "complete", summary, evidenceSequences: [] },
                candidatePreview: {
                    candidateId: modelCallId, modelCallId, blockIndex: 0,
                    text: summary, truncated: false, complete: true,
                },
                modelContextFrame: {
                    stage: "decide",
                    epochNumber: input.goal.state.run.contextEpoch.number,
                    conversationPosition: input.goal.state.messages.length,
                    sections: [], modelCallId,
                },
            };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
}

test("保存后 marker 失败时按已保存快照结算，不重复回答", async () => {
    const initial = createGoalFor("candidate-marker-failure");
    const backingStore = new InMemoryGoalStore();
    const backing = new InMemoryTrajectoryStore();
    await backingStore.save(initial);
    // 只在终态快照已写入后让下一次 marker 追加失败，复现“Snapshot 已保存、提交标记失败”。
    let armMarkerFailure = false;
    const store: GoalStore = {
        restore: (id) => backingStore.restore(id),
        async save(value) {
            await backingStore.save(value);
            if (value.state.run.status === "completed") armMarkerFailure = true;
        },
    };
    const trajectory = {
        async append(draft: Parameters<InMemoryTrajectoryStore["append"]>[0]) {
            if (armMarkerFailure && draft.eventType === "state_committed") {
                armMarkerFailure = false;
                throw new Error("marker sink unavailable");
            }
            return backing.append(draft);
        },
        read: (query: Parameters<InMemoryTrajectoryStore["read"]>[0]) => backing.read(query),
        readWithBoundary: (query: Parameters<InMemoryTrajectoryStore["readWithBoundary"]>[0], boundary: number) =>
            backing.readWithBoundary(query, boundary),
    };
    const executor = createPreviewExecutor("call-marker", "marker 失败后的答复");
    const result = await new Runner({ store, trajectoryStore: trajectory, executor })
        .run({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.messages.filter((message) => message.role === "assistant"
        && message.content === "marker 失败后的答复").length, 1);
    assert.equal(backing.events.filter((event) => event.eventType === "run_completed").length, 1);
});

test("正式消息通知关联被其替换的预览来源", async () => {
    const initial = createGoalFor("candidate-notify");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);
    const publisher = new InMemoryExecutionStreamPublisher();
    const executor = createCandidateExecutor({
        modelCallId: "call-notify",
        summaries: ["正式答复"],
        review: () => ({ kind: "accept" }),
    });
    const stream = new GoalSessionStream({
        publisher,
        goalId: initial.id,
        readState: async (target) => {
            const goal = await store.restore(target);
            return goal === undefined ? undefined : projectGoalSessionState({ goal, executionOwner: true });
        },
    });
    const events: SessionOutputEvent[] = [];
    const consumed = (async () => {
        for await (const event of stream) events.push(event);
    })();
    await new Promise((resolve) => setImmediate(resolve));
    // 初始同步只建立基线：订阅前已保存的消息由状态范围表达，不重复通知。
    assert.equal(events.filter((event) => event.type === "message_committed").length, 0);

    const runner = new Runner({ store, trajectoryStore: trajectory, executor, executionStream: publisher });
    await runner.run({ goalId: initial.id, runId: "run-1" });
    await stream.resync();
    await new Promise((resolve) => setImmediate(resolve));

    const committed = events.filter((event) => event.type === "message_committed");
    assert.equal(committed.length, 1);
    const committedEvent = committed[0]!;
    assert.equal(committedEvent.type === "message_committed" ? committedEvent.event.previewId : "", "call-notify");
    assert.equal(committedEvent.type === "message_committed" ? committedEvent.event.purpose : "", "answer");
    const saved = (await store.restore(initial.id))!;
    const answer = saved.state.messages.find((message) => message.role === "assistant");
    assert.equal(committedEvent.type === "message_committed" ? committedEvent.event.messageId : "", answer?.messageId);
    stream.close();
    await consumed;
});

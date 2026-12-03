import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
    askUserSettlementFacts,
    ASK_USER_SKIP_MESSAGE,
    claimsAskUserFact,
    isAskUserDecisionAction,
    planAskUserDecision,
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    GoalCoordinator,
    rebuildWorkingMemory,
    Runner,
    trajectoryVisibility,
    type AgentProfile,
    type Goal,
    type RunRef,
    type RunnerResult,
    type RunScheduler,
    type StepExecutionInput,
    type StepExecutor,
    type TrajectoryEvent,
    type TrajectoryEventDraft,
    type TrajectoryReadQuery,
    type TrajectoryStore,
} from "../src/index";
import {
    InMemoryGoalStore,
    JsonFileGoalStore,
    JsonFileTrajectoryStore,
} from "../../storage/src/index";
import { currentProtocols, InMemoryTrajectoryStore } from "./current-fixtures";

const profile: AgentProfile = {
    id: "ask-user-settlement-profile",
    systemPrompt: "Ask the user before deciding.",
    instructions: [],
    toolIds: [],
};

const ANSWER_CONTENT = "### 选择数据库\nWhich database should be used?\nAnswer: PostgreSQL";
const SKIP_CONTENT =
    "The user did not answer this question and asked to continue the current task without an answer to it.";

function waitingGoal(goalId: string): Goal {
    const goal = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        promptBundleVersion: 1,
        id: goalId,
        intent: "选择数据库并继续",
        profile,
        runId: "run-1",
    });
    return {
        ...goal,
        state: {
            ...goal.state,
            workflow: { phase: "executing" },
            run: {
                ...goal.state.run,
                status: "waiting",
                pendingInteraction: {
                    kind: "ask_user",
                    requestId: "ask-1",
                    questions: [
                        {
                            id: "q-1",
                            header: "选择数据库",
                            question: "Which database should be used?",
                            options: [
                                { id: "opt-1", label: "PostgreSQL" },
                                { id: "opt-2", label: "MySQL" },
                            ],
                            multiSelect: false,
                        },
                    ],
                },
            },
        },
    };
}

class RecordingScheduler implements RunScheduler {
    calls = 0;

    async schedule(): Promise<RunnerResult> {
        this.calls += 1;
        return { ok: false, error: { code: "RUN_NOT_FOUND", message: "stub scheduler" } };
    }
}

/** 在指定次数的追加上注入一次故障，用于模拟进程在两事实之间中断。 */
class FailingAppendTrajectory implements TrajectoryStore {
    private appends = 0;

    constructor(
        private readonly delegate: TrajectoryStore,
        private readonly failAt: number,
    ) {}

    async append(draft: TrajectoryEventDraft): Promise<Readonly<TrajectoryEvent>> {
        this.appends += 1;
        if (this.appends === this.failAt) {
            throw new Error("injected append failure");
        }
        return this.delegate.append(draft);
    }

    async read(query: TrajectoryReadQuery): Promise<readonly TrajectoryEvent[]> {
        return this.delegate.read(query);
    }

    async readWithBoundary(
        query: TrajectoryReadQuery,
        committedThroughSequence: number,
    ): Promise<{ readonly committed: readonly TrajectoryEvent[]; readonly uncommittedTail: readonly TrajectoryEvent[] }> {
        return this.delegate.readWithBoundary(query, committedThroughSequence);
    }
}

/** 问答结算提交后的第一次 Snapshot 写入失败。 */
class AskUserFaultGoalStore extends JsonFileGoalStore {
    failNextSettlement = true;

    override async save(goal: Goal): Promise<void> {
        if (this.failNextSettlement
            && goal.state.run.pendingInteraction === undefined
            && goal.state.run.status === "running") {
            this.failNextSettlement = false;
            throw new Error("injected failure before settlement save");
        }
        await super.save(goal);
    }
}

function answerDecision() {
    return {
        kind: "answer_ask_user" as const,
        requestId: "ask-1",
        answers: [{ questionId: "q-1", optionIds: ["opt-1"] }],
    };
}

function skipDecision() {
    return { kind: "skip_question" as const, requestId: "ask-1" };
}

function committedFor(goal: Goal, events: readonly Readonly<TrajectoryEvent>[]) {
    const visibility = trajectoryVisibility(goal, goal.state.run.id);
    const excluded = new Set(visibility.excludedSequences);
    return events.filter((event) => event.sequence <= visibility.committedThroughSequence
        && !excluded.has(event.sequence));
}

test("a retry after a partially appended settlement claims the existing resume fact", async () => {
    const initial = waitingGoal("goal-ask-partial");
    const store = new InMemoryGoalStore();
    await store.save(initial);
    const delegate = new InMemoryTrajectoryStore();
    const trajectory = new FailingAppendTrajectory(delegate, 2);
    const scheduler = new RecordingScheduler();
    const ref: RunRef = { goalId: initial.id, runId: "run-1" };

    await assert.rejects(
        new GoalCoordinator({ store, trajectoryStore: trajectory, scheduler }).resume({
            ref,
            action: answerDecision(),
        }),
        /injected append failure/,
    );

    assert.deepEqual(delegate.events.map((event) => event.eventType), ["run_resumed"]);
    assert.equal(scheduler.calls, 0);
    const afterFailure = (await store.restore(initial.id))!;
    assert.equal(afterFailure.state.run.status, "waiting");
    assert.equal(afterFailure.state.messages.length, initial.state.messages.length);

    const resumedScheduler = new RecordingScheduler();
    await new GoalCoordinator({ store, trajectoryStore: trajectory, scheduler: resumedScheduler }).resume({
        ref,
        action: answerDecision(),
    });

    assert.equal(resumedScheduler.calls, 1);
    const saved = (await store.restore(initial.id))!;
    assert.deepEqual(saved.state.messages.at(-1), {
        ...saved.state.messages.at(-1)!,
        role: "user",
        content: ANSWER_CONTENT,
    });
    assert.deepEqual(
        committedFor(saved, delegate.events).map((event) => event.eventType),
        ["run_resumed", "ask_user_answered"],
    );

    const duplicate = await new GoalCoordinator({
        store,
        trajectoryStore: trajectory,
        scheduler: resumedScheduler,
    }).resume({ ref, action: answerDecision() });
    assert.equal(duplicate.ok, false);
    assert.equal(resumedScheduler.calls, 1);
    assert.equal(delegate.events.filter((event) => event.eventType === "ask_user_answered").length, 1);
});

test("a retry after a failed settlement snapshot keeps one message and one decision fact", async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-ask-user-retry-"));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const initial = waitingGoal("goal-ask-file-retry");
    const store = new AskUserFaultGoalStore(directory);
    await store.save(initial);
    const ref: RunRef = { goalId: initial.id, runId: "run-1" };

    await assert.rejects(
        new GoalCoordinator({
            store,
            trajectoryStore: new JsonFileTrajectoryStore(directory),
            scheduler: new RecordingScheduler(),
        }).resume({ ref, action: answerDecision() }),
        /injected failure before settlement save/,
    );

    const stale = (await new JsonFileGoalStore(directory).restore(initial.id))!;
    assert.equal(stale.state.run.status, "waiting");
    assert.equal(stale.state.run.pendingInteraction?.requestId, "ask-1");
    const raw = await new JsonFileTrajectoryStore(directory).readWithBoundary(ref, 0);
    assert.deepEqual(raw.committed, []);
    assert.deepEqual(raw.uncommittedTail.map((event) => event.eventType), [
        "run_resumed",
        "ask_user_answered",
    ]);

    const scheduler = new RecordingScheduler();
    await new GoalCoordinator({
        store,
        trajectoryStore: new JsonFileTrajectoryStore(directory),
        scheduler,
    }).resume({ ref, action: answerDecision() });

    assert.equal(scheduler.calls, 1);
    const saved = (await new JsonFileGoalStore(directory).restore(initial.id))!;
    assert.equal(saved.state.run.status, "running");
    assert.equal(saved.state.run.excludedFactSequences, undefined);
    assert.equal(saved.state.messages.filter((message) => message.content === ANSWER_CONTENT).length, 1);
    const reopened = await new JsonFileTrajectoryStore(directory).readWithBoundary(
        ref,
        saved.state.run.committedThroughSequence,
    );
    assert.deepEqual(reopened.committed.map((event) => event.eventType), [
        "run_resumed",
        "ask_user_answered",
    ]);
});

test("a changed decision after a failed write excludes the abandoned answer", async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-ask-user-changed-"));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const initial = waitingGoal("goal-ask-changed");
    const store = new AskUserFaultGoalStore(directory);
    await store.save(initial);
    const ref: RunRef = { goalId: initial.id, runId: "run-1" };

    await assert.rejects(
        new GoalCoordinator({
            store,
            trajectoryStore: new JsonFileTrajectoryStore(directory),
            scheduler: new RecordingScheduler(),
        }).resume({ ref, action: answerDecision() }),
        /injected failure before settlement save/,
    );

    const abandoned = (await new JsonFileTrajectoryStore(directory).readWithBoundary(ref, 0))
        .uncommittedTail.filter((event) => event.executionUnitId !== undefined)
        .map((event) => event.sequence);
    assert.deepEqual(abandoned, [1, 2]);

    const scheduler = new RecordingScheduler();
    await new GoalCoordinator({
        store,
        trajectoryStore: new JsonFileTrajectoryStore(directory),
        scheduler,
    }).resume({ ref, action: skipDecision() });

    assert.equal(scheduler.calls, 1);
    const saved = (await new JsonFileGoalStore(directory).restore(initial.id))!;
    assert.equal(saved.state.run.status, "running");
    assert.deepEqual(saved.state.run.excludedFactSequences, abandoned);
    assert.deepEqual(saved.state.messages.at(-1)?.content, SKIP_CONTENT);
    assert.equal(saved.state.messages.some((message) => message.content === ANSWER_CONTENT), false);

    const reopened = await new JsonFileTrajectoryStore(directory).readWithBoundary(
        { ...ref, excludedSequences: saved.state.run.excludedFactSequences },
        saved.state.run.committedThroughSequence,
    );
    assert.deepEqual(reopened.committed.map((event) => event.eventType), [
        "run_resumed",
        "ask_user_skipped",
    ]);
    const physical = await new JsonFileTrajectoryStore(directory).read(ref);
    assert.deepEqual(
        physical.filter((event) => event.eventType === "ask_user_answered")
            .map((event) => event.sequence),
        [2],
    );

    const rebuilt = await rebuildWorkingMemory(saved, {
        trajectoryStore: new JsonFileTrajectoryStore(directory),
    });
    assert.equal(rebuilt.committedThroughSequence, saved.state.run.committedThroughSequence);
    assert.equal(rebuilt.memory.derivedThroughSequence, saved.state.run.committedThroughSequence);
});

test("cancellation after a failed settlement hides the abandoned answer", async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-ask-user-cancel-"));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const initial = waitingGoal("goal-ask-cancel");
    const store = new AskUserFaultGoalStore(directory);
    await store.save(initial);
    const ref: RunRef = { goalId: initial.id, runId: "run-1" };

    await assert.rejects(
        new GoalCoordinator({
            store,
            trajectoryStore: new JsonFileTrajectoryStore(directory),
            scheduler: new RecordingScheduler(),
        }).resume({ ref, action: answerDecision() }),
        /injected failure before settlement save/,
    );

    const abandoned = (await new JsonFileTrajectoryStore(directory).readWithBoundary(ref, 0))
        .uncommittedTail.filter((event) => event.executionUnitId !== undefined)
        .map((event) => event.sequence);
    assert.deepEqual(abandoned, [1, 2]);

    const executor: StepExecutor = {
        async think() {
            throw new Error("unexpected think");
        },
        async decide(_input: StepExecutionInput) {
            throw new Error("unexpected decide");
        },
        async reviewCompletion() {
            return { kind: "accept" };
        },
        async execute() {
            throw new Error("unexpected execute");
        },
    };
    await new Runner({
        store,
        trajectoryStore: new JsonFileTrajectoryStore(directory),
        executor,
    }).interrupt(ref, "stop-1");

    const saved = (await new JsonFileGoalStore(directory).restore(initial.id))!;
    assert.equal(saved.state.run.status, "cancelled");
    assert.deepEqual(saved.state.run.excludedFactSequences, abandoned);
    const reopened = await new JsonFileTrajectoryStore(directory).readWithBoundary(
        { ...ref, excludedSequences: saved.state.run.excludedFactSequences },
        saved.state.run.committedThroughSequence,
    );
    const committedTypes = reopened.committed.map((event) => event.eventType);
    assert.equal(committedTypes.includes("run_interrupt_requested"), true);
    assert.equal(committedTypes.includes("run_cancelled"), true);
    assert.equal(committedTypes.includes("ask_user_answered"), false);
    assert.equal(saved.state.messages.some((message) => message.content === ANSWER_CONTENT), false);
});

const twoQuestionPending = {
    kind: "ask_user" as const,
    requestId: "ask-1",
    questions: [
        {
            id: "q-1",
            header: "选择数据库",
            question: "Which database should be used?",
            options: [
                { id: "o-1", label: "PostgreSQL" },
                { id: "o-2", label: "MySQL" },
            ],
            multiSelect: false as const,
        },
        {
            id: "q-2",
            header: "附加说明",
            question: "Anything else?",
            options: [
                { id: "o-3", label: "Yes" },
                { id: "o-4", label: "No" },
            ],
            multiSelect: true as const,
        },
    ],
};

test("planAskUserDecision 拒绝过期请求与非法答案并保持载荷一致", () => {
    const blankRequest = planAskUserDecision(twoQuestionPending, {
        kind: "skip_question",
        requestId: "   ",
    });
    assert.deepEqual(blankRequest, { ok: false, message: "requestId must not be empty" });

    const stale = planAskUserDecision(twoQuestionPending, {
        kind: "skip_question",
        requestId: "ask-0",
    });
    assert.equal(stale.ok, false);
    assert.match(stale.ok ? "" : stale.message, /ask-0.*ask-1/);

    const blankReply = planAskUserDecision(twoQuestionPending, {
        kind: "reply_to_question",
        requestId: "ask-1",
        content: "   ",
    });
    assert.deepEqual(blankReply, { ok: false, message: "Question reply must not be empty" });

    const blankOther = planAskUserDecision(twoQuestionPending, {
        kind: "answer_ask_user",
        requestId: "ask-1",
        answers: [{ questionId: "q-1", optionIds: [], otherText: "  " }],
    });
    assert.equal(blankOther.ok, false);

    const unknownOption = planAskUserDecision(twoQuestionPending, {
        kind: "answer_ask_user",
        requestId: "ask-1",
        answers: [{ questionId: "q-1", optionIds: ["o-9"] }],
    });
    assert.equal(unknownOption.ok, false);
    assert.match(unknownOption.ok ? "" : unknownOption.message, /not valid/);

    const singleConflict = planAskUserDecision(twoQuestionPending, {
        kind: "answer_ask_user",
        requestId: "ask-1",
        answers: [{ questionId: "q-1", optionIds: ["o-1", "o-2"] }],
    });
    assert.equal(singleConflict.ok, false);
    assert.match(singleConflict.ok ? "" : singleConflict.message, /exactly one selection/);

    const partial = planAskUserDecision(twoQuestionPending, {
        kind: "answer_ask_user",
        requestId: "ask-1",
        answers: [
            { questionId: "q-1", optionIds: ["o-1"] },
            { questionId: "q-2", optionIds: [], otherText: "A" },
        ],
    });
    assert.equal(partial.ok, true);
    if (!partial.ok) return;
    assert.equal(partial.content, [
        "### 选择数据库",
        "Which database should be used?",
        "Answer: PostgreSQL",
        "",
        "### 附加说明",
        "Anything else?",
        "Answer: Other: A",
    ].join("\n"));
    assert.deepEqual(partial.fact, {
        eventType: "ask_user_answered",
        payload: {
            type: "ask_user_answered",
            requestId: "ask-1",
            answers: [
                { questionId: "q-1", optionIds: ["o-1"] },
                { questionId: "q-2", optionIds: [], otherText: "A" },
            ],
        },
    });

    const unanswered = planAskUserDecision(twoQuestionPending, {
        kind: "answer_ask_user",
        requestId: "ask-1",
        answers: [{ questionId: "q-1", optionIds: [] }],
    });
    assert.equal(unanswered.ok, true);
    if (!unanswered.ok) return;
    assert.match(unanswered.content, /Answer: Not answered/);
    assert.deepEqual(
        unanswered.fact.eventType === "ask_user_answered" ? unanswered.fact.payload.answers : [],
        [],
    );

    const reply = planAskUserDecision(twoQuestionPending, {
        kind: "reply_to_question",
        requestId: "ask-1",
        content: "用 SQLite",
    });
    assert.deepEqual(reply, {
        ok: true,
        content: "用 SQLite",
        fact: {
            eventType: "ask_user_replied",
            payload: { type: "ask_user_replied", requestId: "ask-1", content: "用 SQLite" },
        },
    });

    const skip = planAskUserDecision(twoQuestionPending, { kind: "skip_question", requestId: "ask-1" });
    assert.deepEqual(skip, {
        ok: true,
        content: ASK_USER_SKIP_MESSAGE,
        fact: {
            eventType: "ask_user_skipped",
            payload: { type: "ask_user_skipped", requestId: "ask-1" },
        },
    });
});

test("claimsAskUserFact 只认领同种事实的同一载荷", () => {
    const facts = askUserSettlementFacts(
        "goal-ask-claim",
        "run-1",
        "executing",
        {
            eventType: "ask_user_answered",
            payload: {
                type: "ask_user_answered",
                requestId: "ask-1",
                answers: [{ questionId: "q-1", optionIds: ["o-1"] }],
            },
        },
        "ask-user:test-attempt",
    );
    const resumed = facts[0]!;
    const answered = facts[1]!;
    assert.deepEqual(facts.map((fact) => fact.eventType), ["run_resumed", "ask_user_answered"]);
    const resumedEvent = {
        ...resumed,
        eventId: "e-1",
        eventSchemaVersion: 1 as const,
        sequence: 1,
        occurredAt: new Date(0).toISOString(),
    };
    const answeredEvent = {
        ...answered,
        eventId: "e-2",
        eventSchemaVersion: 1 as const,
        sequence: 2,
        occurredAt: new Date(0).toISOString(),
    };

    assert.equal(claimsAskUserFact(resumed, resumedEvent), true);
    assert.equal(claimsAskUserFact(answered, answeredEvent), true);
    assert.equal(claimsAskUserFact(resumed, answeredEvent), false);
    assert.equal(claimsAskUserFact(answered, resumedEvent), false);

    const otherPayload = {
        goalId: "goal-ask-claim",
        runId: "run-1",
        phase: "executing" as const,
        eventType: "ask_user_answered" as const,
        payload: { type: "ask_user_answered" as const, requestId: "ask-2", answers: [] },
    };
    assert.equal(claimsAskUserFact(otherPayload, answeredEvent), false);
});

test("isAskUserDecisionAction 只接受三种问答决定", () => {
    assert.equal(isAskUserDecisionAction({ kind: "answer_ask_user", requestId: "ask-1", answers: [] }), true);
    assert.equal(isAskUserDecisionAction({ kind: "reply_to_question", requestId: "ask-1", content: "继续" }), true);
    assert.equal(isAskUserDecisionAction({ kind: "skip_question", requestId: "ask-1" }), true);
    assert.equal(isAskUserDecisionAction({ kind: "message", content: "继续" }), false);
    assert.equal(isAskUserDecisionAction({ kind: "approve_action", actionId: "action-1" }), false);
    assert.equal(isAskUserDecisionAction({ kind: "approve", requestId: "ask-1" }), false);
});

test("Stop after only the resume fact was appended hides the partial attempt", async () => {
    const initial = waitingGoal("goal-ask-stop-partial");
    const store = new InMemoryGoalStore();
    await store.save(initial);
    const trajectory = new InMemoryTrajectoryStore();
    const failing = new FailingAppendTrajectory(trajectory, 2);
    const scheduler = new RecordingScheduler();
    const ref: RunRef = { goalId: initial.id, runId: "run-1" };

    await assert.rejects(
        new GoalCoordinator({ store, trajectoryStore: failing, scheduler }).resume({
            ref,
            action: answerDecision(),
        }),
        /injected append failure/,
    );
    assert.deepEqual(trajectory.events.map((event) => event.eventType), ["run_resumed"]);

    const executor: StepExecutor = {
        async think() { throw new Error("unexpected think"); },
        async decide() { throw new Error("unexpected decide"); },
        async reviewCompletion() { return { kind: "accept" }; },
        async execute() { throw new Error("unexpected execute"); },
    };
    await new Runner({ store, trajectoryStore: failing, executor }).interrupt(ref, "stop-partial");

    assert.equal(scheduler.calls, 0);
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.run.status, "cancelled");
    assert.deepEqual(saved.state.run.excludedFactSequences, [1]);
    const reopened = await trajectory.readWithBoundary(
        {
            goalId: initial.id,
            runId: "run-1",
            excludedSequences: saved.state.run.excludedFactSequences,
        },
        saved.state.run.committedThroughSequence,
    );
    assert.deepEqual(
        reopened.committed.filter((event) => event.eventType !== "state_committed"
            && event.eventType !== "context_epoch_closed").map((event) => event.eventType),
        ["run_interrupt_requested", "run_cancelled"],
    );
    assert.equal(reopened.uncommittedTail.every((event) =>
        event.sequence > saved.state.run.committedThroughSequence), true);
});

test("Stop after a committed answer keeps the accepted pair visible", async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-ask-user-stop-after-commit-"));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const initial = waitingGoal("goal-ask-stop-after-commit");
    const store = new JsonFileGoalStore(directory);
    await store.save(initial);
    const ref: RunRef = { goalId: initial.id, runId: "run-1" };

    await new GoalCoordinator({
        store,
        trajectoryStore: new JsonFileTrajectoryStore(directory),
        scheduler: new RecordingScheduler(),
    }).resume({ ref, action: answerDecision() });

    const executor: StepExecutor = {
        async think() { throw new Error("unexpected think"); },
        async decide() { throw new Error("unexpected decide"); },
        async reviewCompletion() { return { kind: "accept" }; },
        async execute() { throw new Error("unexpected execute"); },
    };
    await new Runner({
        store,
        trajectoryStore: new JsonFileTrajectoryStore(directory),
        executor,
    }).interrupt(ref, "stop-after-commit");

    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.run.status, "cancelled");
    assert.equal(saved.state.run.excludedFactSequences, undefined);
    const reopened = await new JsonFileTrajectoryStore(directory).readWithBoundary(
        ref,
        saved.state.run.committedThroughSequence,
    );
    assert.deepEqual(
        reopened.committed.filter((event) => event.eventType !== "state_committed"
            && event.eventType !== "context_epoch_closed").map((event) => event.eventType),
        ["run_resumed", "ask_user_answered", "run_interrupt_requested", "run_cancelled"],
    );
    assert.equal(saved.state.messages.some((message) => message.content === ANSWER_CONTENT), true);
});

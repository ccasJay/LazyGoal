import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
    createGoal,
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

    const abandonedSequence = (await new JsonFileTrajectoryStore(directory).readWithBoundary(ref, 0))
        .uncommittedTail.find((event) => event.eventType === "ask_user_answered")!.sequence;

    const scheduler = new RecordingScheduler();
    await new GoalCoordinator({
        store,
        trajectoryStore: new JsonFileTrajectoryStore(directory),
        scheduler,
    }).resume({ ref, action: skipDecision() });

    assert.equal(scheduler.calls, 1);
    const saved = (await new JsonFileGoalStore(directory).restore(initial.id))!;
    assert.equal(saved.state.run.status, "running");
    assert.deepEqual(saved.state.run.excludedFactSequences, [abandonedSequence]);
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
        [abandonedSequence],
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

    const abandonedSequence = (await new JsonFileTrajectoryStore(directory).readWithBoundary(ref, 0))
        .uncommittedTail.find((event) => event.eventType === "ask_user_answered")!.sequence;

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
    assert.deepEqual(saved.state.run.excludedFactSequences, [abandonedSequence]);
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

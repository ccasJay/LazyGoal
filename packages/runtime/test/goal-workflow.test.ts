import assert from "node:assert/strict";
import { test } from "node:test";
import {
    GoalCoordinator,
    InlineScheduler,
    launch,
    Runner,
} from "../src/index";
import {
    createToolRegistration,
    InMemoryToolRegistry,
    type Tool,
} from "../../tool-core/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { BaseTestStepExecutor, committedToolEvidenceSequence, InMemoryTrajectoryStore, trajectoryStoreFor, withDiscoveredProfileTools } from "./current-fixtures";
import type {
    AgentDecision,
    AgentProfile,
    AgentProfileRegistry,
    Goal,
    GoalProgressResult,
    GoalStore,
    LaunchResult,
    StepExecutionInput,
    StepExecutor,
} from "../src/index";
import { createTestBinding, objectInputSchema, openObjectSchema, sandboxCommandSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";

const profile: AgentProfile = {
    id: "profile-1",
    systemPrompt: "You are a focused coding agent.",
    instructions: ["Clarify with ask_user, propose task, then execute continuously."],
    toolIds: ["read_file"],
};

const readFileTool: Tool = {
    definition: {
        id: "read_file",
        description: "Read a file",
        inputBinding: createTestBinding("test.tool", objectInputSchema({ path: { type: "string" } })),
        isReadOnly: true,
    },
    replayPolicy: "safe",
    validate: () => ({ ok: true }),
    async execute({ input }) {
        return {
            kind: "success",
            output: { path: (input as { readonly path: string }).path, content: "workflow facts" },
            summary: "Read workflow facts",
        };
    },
};

class SingleProfileRegistry implements AgentProfileRegistry {
    get(profileId: string): AgentProfile | undefined {
        return profileId === profile.id ? profile : undefined;
    }
}

class WorkflowStore implements GoalStore {
    private readonly delegate = new InMemoryGoalStore();

    constructor(private readonly events: string[]) {}

    async save(goal: Goal): Promise<void> {
        this.events.push([
            "save",
            goal.state.workflow.phase,
            goal.state.run.status,
            goal.state.run.stepCount,
        ].join(":"));
        await this.delegate.save(goal);
    }

    async restore(goalId: string): Promise<Goal | undefined> {
        this.events.push(`restore:${goalId}`);
        return this.delegate.restore(goalId);
    }
}

class WorkflowStepExecutor extends BaseTestStepExecutor {
    private readonly decisions: readonly (AgentDecision | ((goal: Goal) => AgentDecision))[] = [
        {
            kind: "ask_user",
            questions: [
                {
                    header: "持久化后端",
                    question: "Which persistence backend should be used?",
                    options: [
                        { label: "JSON" },
                        { label: "SQLite" },
                    ],
                    multiSelect: false,
                },
            ],
        },
        {
            kind: "tool_call",
            action: {
                actionId: "workflow-read-1",
                toolId: "read_file",
                input: { path: "README.md" },
            },
        },
        {
            kind: "wait",
            reason: "Write permission required",
        },
        (goal) => ({
            kind: "complete",
            summary: "Persistence implemented",
            evidenceSequences: [
                committedToolEvidenceSequence(this.trajectory, goal.state.run.committedThroughSequence),
            ],
        }),
    ];
    private callCount = 0;

    constructor(
        private readonly events: string[],
        private readonly trajectory: InMemoryTrajectoryStore,
    ) {
        super();
    }

    async execute({ goal }: StepExecutionInput): Promise<AgentDecision> {
        this.events.push(`step:${goal.state.run.stepCount}`);
        const entry = this.decisions[this.callCount];
        this.callCount += 1;

        if (entry === undefined) {
            throw new Error("Unexpected StepExecutor call");
        }

        return typeof entry === "function" ? entry(goal) : entry;
    }
}

function requireSuccess(
    result: LaunchResult,
): Extract<LaunchResult, { readonly ok: true }> {
    if (!result.ok) {
        assert.fail(`${result.error.code}: ${result.error.message}`);
    }

    return result;
}

test("runs the complete ask_user, ordinary read, blocked resume, and execution flow", async () => {
    const events: string[] = [];
    const store = new WorkflowStore(events);
    const trajectory = trajectoryStoreFor(store);
    const runner = new Runner({
        trajectoryStore: trajectory,
        store,
        executor: new WorkflowStepExecutor(events, trajectory),
        toolRegistry: new InMemoryToolRegistry([
            createTestToolRegistration(readFileTool),
        ]),
    });
    const coordinator = new GoalCoordinator({
        trajectoryStore: trajectory,
        store,
        scheduler: new InlineScheduler(runner),
    });
    const ref = { goalId: "goal-e2e", runId: "run-e2e" };

    const launched = requireSuccess(await launch(
        {
            goalId: ref.goalId,
            intent: "Build resumable persistence",
            profileId: profile.id,
        },
        {
            profiles: new SingleProfileRegistry(),
            runIdGenerator: () => ref.runId,
            store,
            coordinator,
        },
    ));

    assert.equal(launched.kind, "waiting");
    assert.equal(launched.phase, "executing");
    assert.equal(launched.waitingFor, "ask_user");
    assert.equal(launched.goal.state.run.stepCount, 0);
    assert.equal(launched.goal.state.run.pendingInteraction?.kind, "ask_user");

    await store.save(withDiscoveredProfileTools(launched.goal));

    const askUserInteraction = launched.goal.state.run.pendingInteraction;
    assert.equal(askUserInteraction.kind, "ask_user");
    const question = askUserInteraction.questions[0]!;
    const option = question.options[0]!;

    const proposed = requireSuccess(await coordinator.resume({
        ref,
        action: {
            kind: "answer_ask_user",
            requestId: askUserInteraction.requestId,
            answers: [
                {
                    questionId: question.id,
                    optionIds: [option.id],
                },
            ],
        },
    }));

    assert.equal(proposed.kind, "waiting");
    assert.equal(proposed.phase, "executing");
    assert.equal(proposed.waitingFor, "blocked");
    assert.equal(proposed.goal.state.run.stepCount, 2);
    assert.equal(proposed.goal.state.run.lastStep?.kind, "decision");

    const trajectoryEvents = await trajectory.read({ goalId: ref.goalId, runId: ref.runId });
    assert.ok(trajectoryEvents.some((event) => event.eventType === "action_staged"));
    assert.ok(trajectoryEvents.some((event) => event.eventType === "observation_recorded"));

    events.length = 0;
    const completed = requireSuccess(await coordinator.resume({
        ref,
        action: { kind: "message", content: "Permission granted" },
    }));

    assert.equal(completed.kind, "terminal");
    assert.equal(completed.phase, "executing");
    assert.equal(completed.goal.state.run.status, "completed");
    assert.equal(completed.goal.state.run.stepCount, 3);
});

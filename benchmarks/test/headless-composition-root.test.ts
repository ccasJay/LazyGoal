import { toolResponseFixture } from "../../packages/agent/test/tool-response-fixture";
import { readAssistantText, readToolCalls } from "../../packages/llm-core/src/index";
import { blockResponse, textResponse, toolCallResponse } from "../../packages/llm-core/test/response-fixtures";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
    ExecutionAbortedError,
    isExecutionAbortedError,
} from "../../packages/execution-control/src/index.js";
import {
    allocateImmutableEvent,
    classifyTrajectoryTail,
    TrajectoryAppendError,
    type AgentProfile,
    type Goal,
    type GoalStore,
    type TrajectoryEvent,
    type TrajectoryReadQuery,
    type TrajectoryReadResult,
    type TrajectoryStore,
} from "../../packages/runtime/src/index.js";
import {
    createToolRegistration,
    type Tool,
} from "../../packages/tool-core/src/index.js";
import type { JsonValue } from "../../packages/contracts/src/index.js";
import { createTestBinding, objectInputSchema } from "../../packages/tool-core/test/binding-fixtures.js";
import { InMemoryGoalStore } from "../../packages/storage/src/index.js";
import {
    HeadlessCompositionRoot,
    HeadlessEpisodeCleanupError,
    validateTaskDescriptor,
    type BenchmarkAdapter,
    type BenchmarkPersistenceAdapter,
    type BenchmarkTaskDescriptor,
    type HeadlessCompositionRootDependencies,
} from "../src/headless-composition-root.js";
import { createTestToolRegistration } from "../../packages/tool-core/test/helpers";

const profile: AgentProfile = {
    id: "fake-profile",
    systemPrompt: "You are a test agent.",
    instructions: ["Use the available tools."],
    toolIds: ["benchmark_evidence"],
};
const EMPTY_INPUT_SCHEMA = objectInputSchema();

const evidenceTool: Tool = {
    definition: {
        id: "benchmark_evidence",
        description: "Produce a committed benchmark fact.",
        inputBinding: createTestBinding<JsonValue>("test.benchmark_evidence", EMPTY_INPUT_SCHEMA),
        isReadOnly: true,
    },
    replayPolicy: "safe",
    validate: () => ({ ok: true }),
    execute: async () => ({
        kind: "success",
        output: "benchmark evidence",
        summary: "benchmark evidence recorded",
    }),
};
const evidenceRegistration = createTestToolRegistration(evidenceTool);

class InMemoryTrajectoryStore implements TrajectoryStore {
    readonly events: TrajectoryEvent[] = [];

    async append(draft: Parameters<TrajectoryStore["append"]>[0]): Promise<Readonly<TrajectoryEvent>> {
        const event = allocateImmutableEvent(draft, this.events.length + 1);
        this.events.push(event);
        return event;
    }

    async read(query: TrajectoryReadQuery): Promise<readonly TrajectoryEvent[]> {
        return this.events.filter((event) =>
            event.goalId === query.goalId
            && event.runId === query.runId
            && (query.fromSequence === undefined || event.sequence >= query.fromSequence)
            && (query.toSequence === undefined || event.sequence <= query.toSequence),
        );
    }

    async readWithBoundary(
        query: TrajectoryReadQuery,
        committedThroughSequence: number,
    ): Promise<Readonly<TrajectoryReadResult>> {
        return classifyTrajectoryTail(
            await this.read(query),
            committedThroughSequence,
        );
    }
}

function createDependencies<TTask, TOutcome>(
    adapter: BenchmarkAdapter<TTask, TOutcome>,
    trajectoryStore: InMemoryTrajectoryStore,
    discoverEvidenceTool = true,
): HeadlessCompositionRootDependencies<TTask, TOutcome> {
    const goalStore = new InMemoryGoalStore();
    const persistence: BenchmarkPersistenceAdapter<TTask> = {
        namespaceFor: () => "fake-task",
        open: async () => ({
            goalStore,
            trajectoryStore,
            locator: {
                goalSnapshot: "memory://fake/goal",
                trajectory: "memory://fake/trajectory",
            },
        }),
    };
    let modelCalls = 0;
    return {
        benchmarkId: "fake-benchmark",
        workspaceRoot: "/workspace",
        profile,
        llmAdapter: {
            generate: async (request) => {
                modelCalls += 1;
                if (modelCalls === 1) {
                    return {
                        ...toolResponseFixture(JSON.stringify({
                            result: {
                                kind: "tool_discovery",
                                query: discoverEvidenceTool ? "benchmark evidence" : "no relevant tool",
                            },
                        })),
                    };
                }
                if (!discoverEvidenceTool && modelCalls === 2) {
                    return {
                        ...toolResponseFixture(JSON.stringify({
                            result: {
                                kind: "complete",
                                summary: "done",
                                evidenceSequences: [],
                                memoryPatch: null,
                                contextNotes: null,
                            },
                        })),
                    };
                }
                if (modelCalls === 2) {
                    return {
                        ...toolResponseFixture(JSON.stringify({
                            result: {
                                kind: "run_stage_update",
                                stageId: null,
                                baseRevision: null,
                                reason: null,
                                target: "Execute benchmark task",
                                acceptanceCriteria: ["Benchmark evidence obtained"],
                                memoryPatch: null,
                                contextNotes: null,
                            },
                        })),
                    };
                }
                if (modelCalls === 3) {
                    return {
                        ...toolResponseFixture(JSON.stringify({
                            result: {
                                kind: "tool_call",
                                action: {
                                    actionId: "benchmark-evidence-1",
                                    toolId: "benchmark_evidence",
                                    input: {},
                                },
                                memoryPatch: null,
                            },
                        })),
                    };
                }
                return {
                    ...toolResponseFixture(JSON.stringify({
                        result: {
                            kind: "complete",
                            summary: "done",
                            evidenceSequences: [latestObservationSequence(trajectoryStore)],
                            memoryPatch: null,
                            contextNotes: null,
                        },
                    })),
                };
            },
        },
        renderer: {
            render: () => "system",
            renderDynamicSections: () => [],
            dynamicSectionIdentities: () => [],
        },
        contextCompactor: { compact: async (units) => units },
        adapter: {
            describeTask: (task) => adapter.describeTask(task),
            createEpisode: async (task, context) => {
                const episode = await adapter.createEpisode(task, context);
                return {
                    ...episode,
                    registry: {
                        get(toolId: string) {
                            return toolId === evidenceTool.definition.id
                                ? evidenceRegistration
                                : episode.registry.get(toolId);
                        },
                    },
                };
            },
        },
        persistence,
        goalIdGenerator: () => "goal-fake",
        runIdGenerator: () => "run-fake",
    };
}

function latestObservationSequence(
    trajectoryStore: InMemoryTrajectoryStore,
): number {
    const observation = [...trajectoryStore.events]
        .reverse()
        .find((event) => event.eventType === "observation_recorded");
    assert.ok(observation, "the benchmark completion must follow a committed observation");
    return observation.sequence;
}

test("runs a normal Run with benchmark context and no task proposal approval", async () => {
    type Task = { readonly prompt: string };
    type Outcome = { readonly answer: number };
    let created = 0;
    let closed = 0;
    const adapter: BenchmarkAdapter<Task, Outcome> = {
        describeTask: (task) => ({
            intent: task.prompt,
            objective: "Return the expected answer",
            completionCriteria: [
                "The test environment confirms the answer",
                "A second criterion remains context rather than a Runtime gate",
            ],
            maxSteps: 5,
        }),
        createEpisode: async (_task, context) => {
            assert.equal(context.workspaceRoot, "/workspace");
            assert.equal(context.profile.id, profile.id);
            created += 1;
            return {
                registry: { get: () => undefined },
                readOutcome: () => ({ answer: 42 }),
                close: async () => {
                    closed += 1;
                },
            };
        },
    };
    const trajectoryStore = new InMemoryTrajectoryStore();
    const root = new HeadlessCompositionRoot(
        createDependencies(adapter, trajectoryStore),
    );

    const result = await root.run({ prompt: "Solve the test task" });

    assert.equal(created, 1);
    assert.equal(closed, 1);
    assert.equal(result.progress.ok, true);
    assert.equal(result.progress.kind, "terminal");
    assert.equal(result.goal.state.workflow.phase, "executing");
    assert.equal(result.goal.state.run.id, "run-fake");
    assert.equal(result.goal.state.run.status, "completed");
    assert.equal(result.goal.state.run.pendingInteraction, undefined);
    assert.equal(result.goal.state.goalPlan, undefined);
    assert.deepEqual(result.goal.state.completedRuns, []);
    assert.deepEqual(new Set(trajectoryStore.events.map((event) => event.runId)), new Set(["run-fake"]));
    assert.equal(result.model.completed, true);
    assert.equal(result.model.runStatus, "completed");
    assert.deepEqual(result.outcome, { answer: 42 });
    assert.equal(result.runner?.ok, true);
    const benchmarkMessage = result.goal.state.messages.find((message) => message.role === "user");
    assert.ok(benchmarkMessage);
    assert.match(benchmarkMessage.content, /Return the expected answer/);
    assert.match(benchmarkMessage.content, /The test environment confirms the answer/);
    assert.match(benchmarkMessage.content, /A second criterion remains context rather than a Runtime gate/);
    assert.equal(trajectoryStore.events.some((event) => event.eventType === "task_approved"), false);
    assert.equal(trajectoryStore.events.filter((event) =>
        event.eventType === "decision_received" && event.payload.decision.kind === "task_proposal").length, 0);
    assert.deepEqual(
        trajectoryStore.events
            .filter((event) => event.eventType === "task_approved")
            .map((event) => event.payload.type),
        [],
    );
});

test("the same Root contract supports a different task and outcome shape", async () => {
    type Task = { readonly values: readonly number[] };
    type Outcome = { readonly accepted: boolean; readonly count: number };
    const adapter: BenchmarkAdapter<Task, Outcome> = {
        describeTask: (task) => ({
            intent: `Process ${task.values.length} values`,
            objective: "Process all values",
            completionCriteria: ["The environment accepts the values"],
            maxSteps: 2,
        }),
        createEpisode: async () => ({
            registry: { get: () => undefined },
            readOutcome: () => ({ accepted: true, count: 3 }),
            close: async () => undefined,
        }),
    };
    const root = new HeadlessCompositionRoot(
        createDependencies(adapter, new InMemoryTrajectoryStore(), false),
    );

    const result = await root.run({ values: [1, 2, 3] });

    assert.equal(result.model.completed, true);
    assert.deepEqual(result.outcome, { accepted: true, count: 3 });
});

test("aggregates normalized usage across model calls and counts missing usage calls", async () => {
    const adapter: BenchmarkAdapter<{ readonly id: string }, { readonly ok: boolean }> = {
        describeTask: () => ({
            intent: "Run a usage aggregation test",
            objective: "Aggregate model usage",
            completionCriteria: ["The environment accepts completion"],
            maxSteps: 5,
        }),
        createEpisode: async () => ({
            registry: { get: () => undefined },
            readOutcome: () => ({ ok: true }),
            close: async () => undefined,
        }),
    };
    const trajectoryStore = new InMemoryTrajectoryStore();
    const dependencies = createDependencies(adapter, trajectoryStore);
    let modelCalls = 0;
    dependencies.llmAdapter.generate = async (request) => {
        modelCalls += 1;
        if (modelCalls === 1) {
            return {
                ...toolResponseFixture(JSON.stringify({
                    result: { kind: "tool_discovery", query: "benchmark evidence" },
                })),
            };
        }
        if (modelCalls === 2) {
            return {
                ...toolResponseFixture(JSON.stringify({
                    result: {
                        kind: "run_stage_update",
                        stageId: null,
                        baseRevision: null,
                        reason: null,
                        target: "Execute benchmark task",
                        acceptanceCriteria: ["Benchmark evidence obtained"],
                        memoryPatch: null,
                        contextNotes: null,
                    },
                })),
            };
        }
        if (modelCalls === 3) {
            return {
                ...toolResponseFixture(JSON.stringify({
                    result: {
                        kind: "tool_call",
                        action: { actionId: "benchmark-evidence-1", toolId: "benchmark_evidence", input: {} },
                        memoryPatch: null,
                    },
                })),
            };
        }
        if (modelCalls === 4) {
            return {
                ...toolResponseFixture(JSON.stringify({
                    result: {
                        kind: "tool_call",
                        action: {
                            actionId: `benchmark-evidence-${modelCalls - 2}`,
                            toolId: "benchmark_evidence",
                            input: {},
                        },
                        memoryPatch: null,
                    },
                })),
                providerMetadata: {
                    usage: { inputTokens: 100, outputTokens: 20, cachedInputTokens: 10 },
                },
            };
        }
        if (modelCalls === 5) {
            return {
                ...toolResponseFixture(JSON.stringify({
                    result: {
                        kind: "complete",
                        summary: "done",
                        evidenceSequences: [latestObservationSequence(trajectoryStore)],
                        memoryPatch: null,
                        contextNotes: null,
                    },
                })),
                providerMetadata: {
                    usage: { inputTokens: 50, outputTokens: 5 },
                },
            };
        };
        throw new Error("unexpected model call");
    };
    const root = new HeadlessCompositionRoot(dependencies);

    const result = await root.run({ id: "usage-aggregation" });

    assert.equal(result.model.completed, true);
    assert.equal(modelCalls, 5);
    assert.deepEqual(result.model.usage, {
        inputTokens: 150,
        outputTokens: 25,
        missingCalls: 3,
    });
});

test("does not record usage when the model call fails", async () => {
    const modelError = new Error("model unavailable");
    const adapter: BenchmarkAdapter<{ readonly id: string }, { readonly ok: boolean }> = {
        describeTask: () => ({
            intent: "Run a usage failure test",
            objective: "Fail before usage is recorded",
            completionCriteria: ["The failure is reported"],
            maxSteps: 2,
        }),
        createEpisode: async () => ({
            registry: { get: () => undefined },
            readOutcome: () => ({ ok: false }),
            close: async () => undefined,
        }),
    };
    const dependencies = createDependencies(adapter, new InMemoryTrajectoryStore());
    dependencies.llmAdapter.generate = async () => {
        throw modelError;
    };
    const root = new HeadlessCompositionRoot(dependencies);

    const result = await root.run({ id: "usage-failure" });

    assert.equal(result.model.runStatus, "failed");
    assert.equal(result.model.completed, false);
    assert.equal(result.model.usage, undefined);
});

test("reports a cleanup failure without changing a successful outcome", async () => {
    const cleanupError = new Error("environment close failed");
    const adapter: BenchmarkAdapter<{ readonly id: string }, { readonly ok: boolean }> = {
        describeTask: () => ({
            intent: "Run a cleanup test",
            objective: "Finish the cleanup test",
            completionCriteria: ["The test environment accepts completion"],
            maxSteps: 2,
        }),
        createEpisode: async () => ({
            registry: { get: () => undefined },
            readOutcome: () => ({ ok: true }),
            close: async () => {
                throw cleanupError;
            },
        }),
    };
    const root = new HeadlessCompositionRoot(
        createDependencies(adapter, new InMemoryTrajectoryStore(), false),
    );

    const result = await root.run({ id: "cleanup" });

    assert.equal(result.model.completed, true);
    assert.strictEqual(result.cleanupError, cleanupError);
    assert.deepEqual(result.outcome, { ok: true });
});

test("preserves the primary failure when execution and cleanup both fail", async () => {
    const primaryError = new Error("model failed");
    const cleanupError = new Error("environment close failed");
    const goalStore = new InMemoryGoalStore();
    let saveCalls = 0;
    const failingGoalStore: GoalStore = {
        save: async (goal: Goal) => {
            saveCalls += 1;
            if (saveCalls === 2) throw primaryError;
            await goalStore.save(goal);
        },
        restore: (goalId) => goalStore.restore(goalId),
    };
    const adapter: BenchmarkAdapter<{ readonly id: string }, { readonly ok: boolean }> = {
        describeTask: () => ({
            intent: "Run a failure test",
            objective: "Reach the failure boundary",
            completionCriteria: ["The failure is reported"],
            maxSteps: 1,
        }),
        createEpisode: async () => ({
            registry: { get: () => undefined },
            readOutcome: () => ({ ok: false }),
            close: async () => {
                throw cleanupError;
            },
        }),
    };
    const dependencies = createDependencies(
        adapter,
        new InMemoryTrajectoryStore(),
    );
    dependencies.persistence.open = async () => ({
        goalStore: failingGoalStore,
        trajectoryStore: new InMemoryTrajectoryStore(),
        locator: {
            goalSnapshot: "memory://fake/goal",
            trajectory: "memory://fake/trajectory",
        },
    });
    dependencies.llmAdapter.generate = async () => (blockResponse({ type: "text", format: "json", text: JSON.stringify({
            kind: "complete",
            summary: "done",
            evidenceSequences: [],
        }) }));
    const root = new HeadlessCompositionRoot(dependencies);

    await assert.rejects(
        () => root.run({ id: "failure" }),
        (error: unknown) => {
            assert.ok(error instanceof HeadlessEpisodeCleanupError);
            assert.strictEqual(error.primaryError, primaryError);
            assert.strictEqual(error.cleanupError, cleanupError);
            return true;
        },
    );
});

test("keeps abort semantics and closes an episode exactly once", async () => {
    const controller = new AbortController();
    let closed = 0;
    const adapter: BenchmarkAdapter<{ readonly id: string }, { readonly ok: boolean }> = {
        describeTask: () => ({
            intent: "Run an abort test",
            objective: "Stop after cancellation",
            completionCriteria: ["The call reports an abort"],
            maxSteps: 1,
        }),
        createEpisode: async () => ({
            registry: { get: () => undefined },
            readOutcome: () => ({ ok: false }),
            close: async () => {
                closed += 1;
            },
        }),
    };
    const dependencies = createDependencies(
        adapter,
        new InMemoryTrajectoryStore(),
    );
    dependencies.llmAdapter.generate = async () => {
        controller.abort();
        return blockResponse({ type: "text", format: "json", text: JSON.stringify({
                kind: "complete",
                summary: "should not commit",
                evidenceSequences: [],
            }) });
    };
    const root = new HeadlessCompositionRoot(dependencies);

    await assert.rejects(
        () => root.run({ id: "abort" }, { signal: controller.signal }),
        (error: unknown) => {
            assert.equal(isExecutionAbortedError(error), true);
            assert.ok(error instanceof ExecutionAbortedError);
            return true;
        },
    );
    assert.equal(closed, 1);
});

test("does not create an Episode or call the model when persistence cannot open", async () => {
    const openError = new Error("persistence unavailable");
    let created = 0;
    const adapter: BenchmarkAdapter<{ readonly id: string }, { readonly ok: boolean }> = {
        describeTask: () => ({
            intent: "Run an open failure test",
            objective: "Do not start",
            completionCriteria: ["The persistence error is visible"],
            maxSteps: 1,
        }),
        createEpisode: async () => {
            created += 1;
            return {
                registry: { get: () => undefined },
                readOutcome: () => ({ ok: false }),
                close: async () => undefined,
            };
        },
    };
    const dependencies = createDependencies(adapter, new InMemoryTrajectoryStore());
    dependencies.persistence.open = async () => {
        throw openError;
    };
    let modelCalls = 0;
    dependencies.llmAdapter.generate = async () => {
        modelCalls += 1;
        return blockResponse({ type: "text", format: "json", text: "{}" });
    };
    const root = new HeadlessCompositionRoot(dependencies);

    await assert.rejects(() => root.run({ id: "open-failure" }), openError);
    assert.equal(created, 0);
    assert.equal(modelCalls, 0);
});

test("reports a required Goal Snapshot write failure and closes the Episode", async () => {
    const saveError = new Error("snapshot write failed");
    let closed = 0;
    const adapter: BenchmarkAdapter<{ readonly id: string }, { readonly ok: boolean }> = {
        describeTask: () => ({
            intent: "Run a snapshot failure test",
            objective: "Stop when the snapshot cannot be saved",
            completionCriteria: ["The write failure is reported"],
            maxSteps: 1,
        }),
        createEpisode: async () => ({
            registry: { get: () => undefined },
            readOutcome: () => ({ ok: false }),
            close: async () => {
                closed += 1;
            },
        }),
    };
    const dependencies = createDependencies(adapter, new InMemoryTrajectoryStore());
    const failingStore: GoalStore = {
        save: async () => {
            throw saveError;
        },
        restore: async () => undefined,
    };
    dependencies.persistence.open = async () => ({
        goalStore: failingStore,
        trajectoryStore: new InMemoryTrajectoryStore(),
        locator: {
            goalSnapshot: "memory://failure/goal",
            trajectory: "memory://failure/trajectory",
        },
    });
    const root = new HeadlessCompositionRoot(dependencies);

    await assert.rejects(() => root.run({ id: "snapshot-failure" }), saveError);
    assert.equal(closed, 1);
});

test("stops before the model when the first Trajectory append fails", async () => {
    const trajectoryStore = new InMemoryTrajectoryStore();
    const trajectoryError = new Error("trajectory unavailable");
    trajectoryStore.append = async () => {
        throw trajectoryError;
    };
    let modelCalls = 0;
    let closed = 0;
    const adapter: BenchmarkAdapter<{ readonly id: string }, { readonly ok: boolean }> = {
        describeTask: () => ({
            intent: "Run a trajectory failure test",
            objective: "Stop before execution",
            completionCriteria: ["The trajectory failure is reported"],
            maxSteps: 1,
        }),
        createEpisode: async () => ({
            registry: { get: () => undefined },
            readOutcome: () => ({ ok: false }),
            close: async () => {
                closed += 1;
            },
        }),
    };
    const dependencies = createDependencies(adapter, trajectoryStore);
    dependencies.llmAdapter.generate = async () => {
        modelCalls += 1;
        return blockResponse({ type: "text", format: "json", text: "{}" });
    };
    const root = new HeadlessCompositionRoot(dependencies);

    await assert.rejects(
        () => root.run({ id: "trajectory-failure" }),
        (error: unknown) => {
            assert.ok(error instanceof TrajectoryAppendError);
            assert.equal(error.cause, trajectoryError);
            return true;
        },
    );
    assert.equal(modelCalls, 0);
    assert.equal(closed, 1);
});

test("isolates a Trace sink failure from the successful Runtime result", async () => {
    const traceError = new Error("trace unavailable");
    const trajectoryStore = new InMemoryTrajectoryStore();
    const dependencies = createDependencies(
        {
            describeTask: () => ({
                intent: "Run a trace failure test",
                objective: "Complete while trace is unavailable",
                completionCriteria: ["The Runtime completes"],
                maxSteps: 2,
            }),
            createEpisode: async () => ({
                registry: { get: () => undefined },
                readOutcome: () => ({ ok: true }),
                close: async () => undefined,
            }),
        },
        trajectoryStore,
        false,
    );
    dependencies.persistence.open = async () => ({
        goalStore: new InMemoryGoalStore(),
        trajectoryStore,
        traceSink: {
            append: async () => {
                throw traceError;
            },
        },
        locator: {
            goalSnapshot: "memory://trace/goal",
            trajectory: "memory://trace/trajectory",
            diagnosticTrace: "memory://trace/diagnostic",
        },
    });
    const root = new HeadlessCompositionRoot(dependencies);

    const result = await root.run({ id: "trace-failure" });

    assert.equal(result.model.completed, true);
    assert.equal(result.cleanupError, undefined);
});

test("validateTaskDescriptor normalizes string and structured criteria and validates tools against profile", () => {
    const validDescriptor = {
        intent: "Test intent",
        objective: "Test objective",
        completionCriteria: [
            "String criterion",
            { text: "Plain structured criterion" },
            {
                text: "Structured with acceptance",
                acceptance: {
                    expectToolId: "benchmark_evidence",
                    expectOutcome: "success" as const,
                },
            },
        ],
        maxSteps: 10,
    };

    const normalized = validateTaskDescriptor(validDescriptor, profile);
    assert.deepEqual(normalized.completionCriteria, [
        { text: "String criterion" },
        { text: "Plain structured criterion" },
        {
            text: "Structured with acceptance",
            acceptance: {
                expectToolId: "benchmark_evidence",
                expectOutcome: "success",
            },
        },
    ]);

    // Unauthorized tool in profile
    assert.throws(
        () => validateTaskDescriptor({
            ...validDescriptor,
            completionCriteria: [{
                text: "Requires unauthorized tool",
                acceptance: {
                    expectToolId: "unauthorized_tool",
                    expectOutcome: "success",
                },
            }],
        }, profile),
        (error: unknown) => {
            assert.ok(error instanceof TypeError);
            assert.match(error.message, /not present in agent profile/);
            return true;
        },
    );

    // Invalid expectOutcome
    assert.throws(
        () => validateTaskDescriptor({
            ...validDescriptor,
            completionCriteria: [{
                text: "Invalid outcome",
                acceptance: {
                    expectToolId: "benchmark_evidence",
                    expectOutcome: "invalid" as unknown as "success",
                },
            }],
        }),
        (error: unknown) => {
            assert.ok(error instanceof TypeError);
            assert.match(error.message, /expectOutcome must be "success" or "failure"/);
            return true;
        },
    );

    // Invalid acceptance shape
    assert.throws(
        () => validateTaskDescriptor({
            ...validDescriptor,
            completionCriteria: [{
                text: "Invalid acceptance",
                acceptance: "not-an-object" as unknown as { expectToolId: string; expectOutcome: "success" },
            }],
        }),
        (error: unknown) => {
            assert.ok(error instanceof TypeError);
            assert.match(error.message, /acceptance must be an object/);
            return true;
        },
    );
});

test("passes structured benchmark criteria as context without making them Runtime completion gates", async () => {
    type Task = { readonly prompt: string };
    type Outcome = { readonly ok: boolean };

    const adapter: BenchmarkAdapter<Task, Outcome> = {
        describeTask: (task) => ({
            intent: task.prompt,
            objective: "Complete task with verifiable evidence",
            completionCriteria: [
                "String criterion",
                {
                    text: "Evidence produced by tool",
                    acceptance: {
                        expectToolId: "benchmark_evidence",
                        expectOutcome: "success",
                    },
                },
            ],
            maxSteps: 5,
        }),
        createEpisode: async () => ({
            registry: { get: () => undefined },
            readOutcome: () => ({ ok: true }),
            close: async () => undefined,
        }),
    };

    const trajectoryStore = new InMemoryTrajectoryStore();
    const dependencies = createDependencies(adapter, trajectoryStore);

    // One committed Observation satisfies Runtime completion even though both descriptor criteria remain context.
    let modelCalls = 0;
    dependencies.llmAdapter.generate = async (request) => {
        modelCalls += 1;
        if (modelCalls === 1) {
            return {
                ...toolResponseFixture(JSON.stringify({
                    result: { kind: "tool_discovery", query: "benchmark evidence" },
                })),
            };
        }
        if (modelCalls === 2) {
            return {
                ...toolResponseFixture(JSON.stringify({
                    result: {
                        kind: "run_stage_update",
                        stageId: null,
                        baseRevision: null,
                        reason: null,
                        target: "Verify structured criteria injection",
                        acceptanceCriteria: ["Benchmark evidence obtained"],
                        memoryPatch: null,
                        contextNotes: null,
                    },
                })),
            };
        }
        if (modelCalls === 3) {
            return {
                ...toolResponseFixture(JSON.stringify({
                    result: {
                        kind: "tool_call",
                        action: { actionId: "benchmark-evidence-1", toolId: "benchmark_evidence", input: {} },
                        memoryPatch: null,
                    },
                })),
            };
        }
        const obsSeq = latestObservationSequence(trajectoryStore);
        return {
            ...toolResponseFixture(JSON.stringify({
                result: {
                    kind: "complete",
                    summary: "done",
                    evidenceSequences: [obsSeq],
                    memoryPatch: null,
                    contextNotes: null,
                },
            })),
        };
    };

    const root = new HeadlessCompositionRoot(dependencies);
    const result = await root.run({ prompt: "Verify structured criteria injection" });

    assert.equal(result.model.completed, true);
    assert.equal(result.goal.state.run.pendingInteraction, undefined);
    const benchmarkMessage = result.goal.state.messages.find((message) => message.role === "user");
    assert.ok(benchmarkMessage);
    assert.match(benchmarkMessage.content, /String criterion/);
    assert.match(benchmarkMessage.content, /Evidence produced by tool/);
    assert.match(benchmarkMessage.content, /expectToolId/);
    assert.equal(modelCalls, 4);
});

test("fails before creating episode when task descriptor requires an unauthorized tool", async () => {
    let episodeCreated = 0;
    const adapter: BenchmarkAdapter<{ readonly prompt: string }, { readonly ok: boolean }> = {
        describeTask: () => ({
            intent: "Run unauthorized tool test",
            objective: "Expect fast failure",
            completionCriteria: [
                {
                    text: "Requires missing tool",
                    acceptance: {
                        expectToolId: "unauthorized_tool",
                        expectOutcome: "success",
                    },
                },
            ],
            maxSteps: 5,
        }),
        createEpisode: async () => {
            episodeCreated += 1;
            return {
                registry: { get: () => undefined },
                readOutcome: () => ({ ok: false }),
                close: async () => undefined,
            };
        },
    };

    const root = new HeadlessCompositionRoot(
        createDependencies(adapter, new InMemoryTrajectoryStore()),
    );

    await assert.rejects(
        () => root.run({ prompt: "unauthorized" }),
        (error: unknown) => {
            assert.ok(error instanceof TypeError);
            assert.match(error.message, /not present in agent profile/);
            return true;
        },
    );
    assert.equal(episodeCreated, 0);
});


test("provider-reported usage counts toward benchmark totals", async () => {
    const { createServer } = await import("node:http");
    const { once } = await import("node:events");
    const { createLlmAdapter } = await import("../../packages/llm/src/index.js");
    const { readLLMConfig } = await import("../../packages/config/src/index.js");
    const trajectoryStore = new InMemoryTrajectoryStore();
    const dependencies = createDependencies({
        describeTask: () => ({ intent: "Verify provider usage", objective: "Record evidence", completionCriteria: ["Record evidence"], maxSteps: 4 }),
        createEpisode: async () => ({ registry: { get: () => undefined }, readOutcome: () => true, close: async () => undefined }),
    }, trajectoryStore);
    let calls = 0;
    let fixtureError: unknown;
    const server = createServer((req, res) => {
        let body = "";
        req.setEncoding("utf8");
        req.on("data", (chunk) => { body += chunk; });
        req.on("end", () => {
            try {
                calls += 1;
                if (calls > 4) throw new Error(`Unexpected fake provider request ${calls}`);
                const result = calls === 1
                    ? { kind: "tool_discovery", query: "benchmark evidence" }
                    : calls === 2
                        ? {
                            kind: "run_stage_update",
                            stageId: null,
                            baseRevision: null,
                            reason: null,
                            target: "Record evidence",
                            acceptanceCriteria: ["Evidence recorded"],
                            memoryPatch: null,
                            contextNotes: null,
                        }
                        : calls === 3
                            ? { kind: "tool_call", action: { actionId: "pi-evidence", toolId: "benchmark_evidence", input: {} }, memoryPatch: null }
                            : { kind: "complete", summary: "done", evidenceSequences: [latestObservationSequence(trajectoryStore)], memoryPatch: null, contextNotes: null };
                const response = toolResponseFixture(JSON.stringify({ result }));
                const [call] = readToolCalls(response);
                const text = readAssistantText(response);
                if ((calls <= 3 && call === undefined) || (calls === 4 && (call !== undefined || text.trim() === ""))) {
                    throw new Error(`Unexpected fake provider response at request ${calls}`);
                }
                const tool = call === undefined ? undefined
                    : { id: call.callId, type: "function", function: { name: call.toolId, arguments: call.argumentsJson } };
                const finishReason = tool === undefined ? "stop" : "tool_calls";
                const usage = { prompt_tokens: 100, completion_tokens: 20 };
                if (JSON.parse(body).stream === true) {
                    const delta = tool === undefined
                        ? { role: "assistant", content: text }
                        : { role: "assistant", tool_calls: [{ index: 0, ...tool }] };
                    res.setHeader("Content-Type", "text/event-stream");
                    res.end(`data: ${JSON.stringify({
                        id: "pi-usage", model: "local-model",
                        choices: [{ index: 0, delta, finish_reason: finishReason }],
                        usage,
                    })}\n\ndata: [DONE]\n\n`);
                    return;
                }
                const message = tool === undefined
                    ? { role: "assistant", content: text }
                    : { role: "assistant", content: "", tool_calls: [tool] };
                res.setHeader("Content-Type", "application/json");
                res.end(JSON.stringify({
                    id: "pi-usage", model: "local-model", created: 1,
                    choices: [{ index: 0, message, finish_reason: finishReason }],
                    usage,
                }));
            } catch (error) {
                // Never throw out of the event listener: the requesting test would stay
                // blocked on an unanswered socket and prevent the suite from exiting.
                fixtureError ??= error;
                res.writeHead(500).end("Invalid fake provider exchange");
            }
        });
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    try {
        const llmAdapter = createLlmAdapter(readLLMConfig({
            LLM_PROVIDER: "openai-compatible", LLM_API_KEY: "test-key", LLM_MODEL: "local-model",
            LLM_BASE_URL: `http://127.0.0.1:${address.port}/v1`,
            LLM_CONTEXT_WINDOW_TOKENS: "8192", LLM_MAX_OUTPUT_TOKENS: "1024",
        }, { acceptsEndpointOverride: () => true }));
        const root = new HeadlessCompositionRoot({ ...dependencies, llmAdapter });
        const result = await root.run({ id: "pi-usage" });
        assert.equal(fixtureError, undefined);
        assert.equal(result.model.completed, true);
        assert.equal(calls, 4);
        assert.deepEqual(result.model.usage, { inputTokens: 400, outputTokens: 80, missingCalls: 0 });
    } finally {
        const closed = new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
        server.closeAllConnections();
        await closed;
    }
});

test("persistent sessions keep a Goal across continue and close exactly once", async () => {
    let closed = 0;
    const dependencies = createDependencies({
        describeTask: () => ({ intent: "First stage", objective: "Collect evidence", completionCriteria: ["Follow the current message"], maxSteps: 1 }),
        createEpisode: async () => ({
            registry: { get: () => undefined },
            readOutcome: () => true,
            close: async () => { closed += 1; },
        }),
    }, new InMemoryTrajectoryStore());
    dependencies.llmAdapter.generate = async () => ({ ...toolResponseFixture(JSON.stringify({ result: { kind: "fail", error: "Expected stage failure", memoryPatch: null, contextNotes: null } })) });
    let nextRun = 0;
    const session = await new HeadlessCompositionRoot({ ...dependencies, runIdGenerator: () => `session-run-${++nextRun}` }).openSession({ id: "session" });
    try {
        const first = await session.launch();
        assert.equal(first.goal.state.run.status, "failed");
        const second = await session.continue("Retry with the same workspace.");
        assert.equal(second.goal.id, first.goal.id);
        assert.notEqual(second.goal.state.run.id, first.goal.state.run.id);
        assert.equal(second.goal.state.completedRuns?.length, 1);
        assert.ok(second.goal.state.messages.some(message => message.role === "user" && message.content === "Retry with the same workspace."));
        assert.equal(closed, 0);
        assert.equal((await session.restore()).state.run.id, second.goal.state.run.id);
    } finally {
        await session.close();
        await session.close();
    }
    assert.equal(closed, 1);
});

test("a rebuilt file-backed session resumes waiting in the same Run and records every model input", async () => {
    const { mkdtemp, rm } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { JsonFileBenchmarkPersistenceAdapter } = await import("../src/file-persistence-adapter.js");
    const directory = await mkdtemp(join(tmpdir(), "headless-resume-"));
    const persistence = new JsonFileBenchmarkPersistenceAdapter<{ id: string }>({ rootDirectory: directory, namespaceFor: task => task.id });
    const dependencies = createDependencies({
        describeTask: () => ({ intent: "Wait for retry count", objective: "Follow user instructions", completionCriteria: ["Follow the current message"], maxSteps: 5 }),
        createEpisode: async () => ({ registry: { get: () => undefined }, readOutcome: () => true, close: async () => undefined }),
    }, new InMemoryTrajectoryStore());
    let fileRun = 0;
    const fileDependencies = { ...dependencies, persistence, runIdGenerator: () => `file-run-${++fileRun}` };
    dependencies.llmAdapter.generate = async () => ({ ...toolResponseFixture(JSON.stringify({ result: { kind: "wait", reason: "Provide retry count", memoryPatch: null, contextNotes: null } })) });
    try {
        const first = await new HeadlessCompositionRoot(fileDependencies).openSession({ id: "waiting" });
        const waiting = await first.launch();
        assert.equal(waiting.progress.ok && waiting.progress.kind, "waiting", JSON.stringify(waiting.goal.state.run));
        const ref = { goalId: waiting.goal.id, runId: waiting.goal.state.run.id };
        await first.close();
        const bindings = await persistence.open({ benchmarkId: dependencies.benchmarkId, namespace: "waiting", ...ref });
        const before = await bindings.modelInputStore!.read(ref.goalId, ref.runId);
        assert.equal(before.length, 1);
        assert.ok(before[0]!.messages.length > 0);
        dependencies.llmAdapter.generate = async () => ({ ...toolResponseFixture(JSON.stringify({ result: { kind: "fail", error: "Expected end of probe", memoryPatch: null, contextNotes: null } })) });
        let latestRef = ref;
        const rebuilt = await new HeadlessCompositionRoot(fileDependencies).openSession({ id: "waiting" }, { restoreRef: ref });
        try {
            const resumed = await rebuilt.resume({ kind: "message", content: "3 retries" });
            assert.equal(resumed.goal.state.run.id, ref.runId);
            assert.ok(resumed.goal.state.messages.some(message => message.role === "user" && message.content === "3 retries"));
            const after = await bindings.modelInputStore!.read(ref.goalId, ref.runId);
            assert.equal(after.length, 2);
            assert.ok(after[1]!.messages.some(message => message.content.includes("3 retries")));
            const continued = await rebuilt.continue("Start another stage");
            latestRef = { goalId: continued.goal.id, runId: continued.goal.state.run.id };
            const lookup = await bindings.contextLookupPort!.lookup({
                goal: continued.goal, lookupId: "cross-run-probe",
                committedThroughSequence: continued.goal.state.run.committedThroughSequence,
                request: { kind: "context_lookup", need: "conversation_history", question: "3 retries" },
            });
            assert.equal(lookup.status, "found", JSON.stringify(lookup));
            assert.ok(JSON.stringify(lookup).includes(ref.runId));

        } finally { await rebuilt.close(); }
        const incompatible = { ...fileDependencies, profile: { ...dependencies.profile, systemPrompt: "Changed" } };
        await assert.rejects(() => new HeadlessCompositionRoot(incompatible).openSession({ id: "waiting" }, { restoreRef: latestRef }), /Profile mismatch/);
    } finally { await rm(directory, { recursive: true, force: true }); }
});

test("usage recording preserves native identity and committed provider call/result history", async () => {
    const identity = { provider: "google" as const, endpoint: "https://provider.test/v1", model: "native-test", protocol: "gemini-content" as const };
    let calls = 0;
    const dependencies = createDependencies({
        describeTask: () => ({ intent: "Inspect", objective: "Inspect", completionCriteria: ["Inspect"], maxSteps: 4 }),
        createEpisode: async () => ({ registry: { get: () => undefined }, readOutcome: () => null, close: async () => undefined }),
    }, new InMemoryTrajectoryStore());
    const nativeAdapter: import("../../packages/llm-core/src/index.js").LLMAdapter = {
        nativeConversationIdentity: identity,
        async generate(request) {
            calls++;
            assert.equal(request.structuredOutput, undefined);
            if (calls === 2) {
                assert.ok(request.messages.some(message => message.role === "tool"));
                assert.ok(request.messages.some(message => message.role === "assistant" && "continuation" in message));
            }
            const name = calls === 1 ? "system_find_tools" : "system_fail_goal";
            const args = calls === 1 ? { query: "benchmark evidence" } : { error: "Expected probe end", memoryPatch: null };
            return {
                ...blockResponse(
                    { type: "tool_call", callId: "provider-call-" + calls, toolId: name, argumentsJson: JSON.stringify(args) },
                ),
                continuation: { identity, parts: [{ functionCall: { name, args }, thoughtSignature: "signature-" + calls }] },
            };
        },
    };
    const result = await new HeadlessCompositionRoot({ ...dependencies, llmAdapter: nativeAdapter }).run(null);
    assert.equal(result.goal.state.run.status, "failed");
    assert.equal(calls, 2);
});

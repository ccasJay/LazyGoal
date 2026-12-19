import assert from "node:assert/strict";
import { test } from "node:test";

import { ExecutionAbortedError } from "../../execution-control/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { createTestToolRegistration } from "../../tool-core/test/helpers";
import { createTestBinding, openObjectSchema } from "../../tool-core/test/binding-fixtures";
import {
    createGoal,
    DEFAULT_GOAL_MODEL_SELECTION,
    Runner,
    transition,
    type AgentProfile,
    type DecideStageResult,
    type Goal,
    type StepExecutionInput,
    type StepExecutor,
    type ThinkStageResult,
} from "../src/index";
import { currentProtocols, trajectoryStoreFor, withDiscoveredProfileTools } from "./current-fixtures";

const profile: AgentProfile = {
    id: "budget-profile",
    systemPrompt: "Test budget behavior.",
    instructions: ["Follow the task."],
    toolIds: ["probe"],
};

function createBudgetGoal(
    id: string,
    options: { readonly maxSteps?: number; readonly maxModelRequests?: number; readonly timeoutMs?: number } = {},
): Goal {
    const goal = createGoal({
        ...currentProtocols,
        promptBundleVersion: 1,
        id,
        intent: "Exercise Runtime execution budgets.",
        profile,
        runId: `${id}-run`,
        maxSteps: options.maxSteps ?? 6,
        ...(options.maxModelRequests === undefined ? {} : { maxModelRequests: options.maxModelRequests }),
        ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    });
    return withDiscoveredProfileTools(goal);
}

class MeteredExecutor implements StepExecutor {
    calls = 0;

    constructor(
        private readonly next: (input: StepExecutionInput, call: number) => Promise<DecideStageResult> | DecideStageResult,
        private readonly before?: () => Promise<void>,
    ) {}

    async decide(input: StepExecutionInput): Promise<DecideStageResult> {
        await input.modelRequestMeter?.admit();
        this.calls += 1;
        const result = await this.next(input, this.calls);
        return result;
    }

    async think(): Promise<ThinkStageResult> {
        throw new Error("unexpected Think call");
    }
}

function probeRegistration(onExecute: () => void) {
    return createTestToolRegistration({
        definition: {
            id: "probe",
            description: "Budget probe tool",
            inputBinding: createTestBinding("test.budget.probe", openObjectSchema()),
            isReadOnly: true,
        },
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute() {
            onExecute();
            return { kind: "success", output: "probed", summary: "probe completed" };
        },
    });
}

test("stops before a second model request and persists consumed request budget", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const initial = createBudgetGoal("request-budget-goal", { maxModelRequests: 1 });
    await store.save(initial);
    const executor = new MeteredExecutor(() => ({
        kind: "decision",
        decision: { kind: "tool_discovery", query: "probe" },
    }));
    const runner = new Runner({ store, trajectoryStore: trajectory, executor });
    const result = await runner.runUntilBlocked({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(result.ok, true);
    const saved = await store.restore(initial.id);
    assert.equal(saved?.state.run.status, "failed");
    assert.deepEqual(saved?.state.run.stopReason, { kind: "max_model_requests_exceeded" });
    assert.equal(executor.calls, 1);
    assert.equal(saved?.state.run.stepCount, 1);
    assert.deepEqual(saved?.state.run.executionBudgetUsage, {
        modelRequests: 1,
        elapsedMs: saved?.state.run.executionBudgetUsage?.elapsedMs,
    });
    assert.ok((saved?.state.run.executionBudgetUsage?.elapsedMs ?? -1) >= 0);
});

test("recovered Run keeps prior request consumption and cannot regain quota", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const initial = createBudgetGoal("recovered-request-goal", { maxModelRequests: 1 });
    const seeded: Goal = {
        ...initial,
        state: {
            ...initial.state,
            run: {
                ...initial.state.run,
                executionBudgetUsage: { modelRequests: 1, elapsedMs: 25 },
            },
        },
    };
    await store.save(seeded);
    const executor = new MeteredExecutor(() => ({
        kind: "decision",
        decision: { kind: "complete", summary: "must not run", evidenceSequences: [] },
    }));
    const runner = new Runner({ store, trajectoryStore: trajectory, executor });
    const result = await runner.runUntilBlocked({ goalId: seeded.id, runId: seeded.state.run.id });
    assert.equal(result.ok, true);
    const saved = await store.restore(seeded.id);
    assert.equal(saved?.state.run.status, "failed");
    assert.deepEqual(saved?.state.run.stopReason, { kind: "max_model_requests_exceeded" });
    assert.equal(executor.calls, 0);
    assert.equal(saved?.state.run.executionBudgetUsage?.modelRequests, 1);
});

test("last accepted request can finish its legal tool batch after the request cap is reached", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const initial = createBudgetGoal("batch-budget-goal", { maxModelRequests: 1, maxSteps: 8 });
    await store.save(initial);
    let toolExecutions = 0;
    const executor = new MeteredExecutor((_input, call) => {
        if (call === 1) {
            return {
                kind: "batch",
                decisions: [
                    { kind: "tool_call", action: { actionId: "action-batch-1", toolId: "probe", input: {} } },
                    { kind: "tool_call", action: { actionId: "action-batch-2", toolId: "probe", input: {} } },
                ],
            };
        }
        return { kind: "decision", decision: { kind: "complete", summary: "unexpected", evidenceSequences: [] } };
    });
    const toolRegistry = { get: (id: string) => id === "probe" ? probeRegistration(() => { toolExecutions += 1; }) : undefined };
    const runner = new Runner({ store, trajectoryStore: trajectory, executor, toolRegistry });
    const result = await runner.runUntilBlocked({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(result.ok, true);
    const saved = await store.restore(initial.id);
    assert.equal(toolExecutions, 2);
    assert.equal(saved?.state.run.status, "failed");
    assert.deepEqual(saved?.state.run.stopReason, { kind: "max_model_requests_exceeded" });
    assert.equal(saved?.state.run.stepCount, 2);
    assert.equal(executor.calls, 1);
});

test("active execution time budget aborts a stalled request with an explicit terminal reason", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const initial = createBudgetGoal("time-budget-goal", { timeoutMs: 60 });
    await store.save(initial);
    const executor = new MeteredExecutor(async (input) => {
        await new Promise<never>((_resolve, reject) => {
            const signal = input.control?.signal;
            if (signal?.aborted) {
                reject(new ExecutionAbortedError());
                return;
            }
            signal?.addEventListener("abort", () => reject(new ExecutionAbortedError()), { once: true });
        });
        return { kind: "decision", decision: { kind: "complete", summary: "unreachable", evidenceSequences: [] } };
    });
    const runner = new Runner({ store, trajectoryStore: trajectory, executor });
    const result = await runner.runUntilBlocked({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(result.ok, true);
    const saved = await store.restore(initial.id);
    assert.equal(saved?.state.run.status, "failed");
    assert.deepEqual(saved?.state.run.stopReason, { kind: "time_limit_exceeded" });
    assert.equal(executor.calls, 1);
    assert.equal(saved?.state.run.executionBudgetUsage?.modelRequests, 1);
    assert.ok((saved?.state.run.executionBudgetUsage?.elapsedMs ?? 0) >= 60);
});

test("recovered elapsed time resumes the remaining active time budget", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const initial = createBudgetGoal("recovered-time-goal", { timeoutMs: 120 });
    const seeded: Goal = {
        ...initial,
        state: {
            ...initial.state,
            run: {
                ...initial.state.run,
                executionBudgetUsage: { modelRequests: 0, elapsedMs: 100 },
            },
        },
    };
    await store.save(seeded);
    const executor = new MeteredExecutor(async (input) => {
        await new Promise<never>((_resolve, reject) => {
            const signal = input.control?.signal;
            if (signal?.aborted) {
                reject(new ExecutionAbortedError());
                return;
            }
            signal?.addEventListener("abort", () => reject(new ExecutionAbortedError()), { once: true });
        });
        return { kind: "decision", decision: { kind: "complete", summary: "unreachable", evidenceSequences: [] } };
    });
    const runner = new Runner({ store, trajectoryStore: trajectory, executor });
    const started = performance.now();
    const result = await runner.runUntilBlocked({ goalId: seeded.id, runId: seeded.state.run.id });
    const elapsed = performance.now() - started;
    assert.equal(result.ok, true);
    const saved = await store.restore(seeded.id);
    assert.equal(saved?.state.run.status, "failed");
    assert.deepEqual(saved?.state.run.stopReason, { kind: "time_limit_exceeded" });
    assert.ok(elapsed < 110, `remaining 20ms timeout should stop promptly, took ${elapsed}ms`);
    assert.ok((saved?.state.run.executionBudgetUsage?.elapsedMs ?? 0) >= 120);
});

test("waiting for external input does not consume active execution time", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const initial = createBudgetGoal("waiting-time-goal", { timeoutMs: 300 });
    await store.save(initial);
    const waitingExecutor = new MeteredExecutor(() => ({
        kind: "decision",
        decision: { kind: "wait", reason: "await external input" },
    }));
    const first = new Runner({ store, trajectoryStore: trajectory, executor: waitingExecutor });
    const firstResult = await first.runUntilBlocked({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(firstResult.ok, true);
    const waiting = await store.restore(initial.id);
    assert.equal(waiting?.state.run.status, "waiting");
    const elapsedAtWait = waiting?.state.run.executionBudgetUsage?.elapsedMs ?? 0;
    assert.ok(elapsedAtWait < 300);

    const resumed = transition(waiting!.state.run, { kind: "resume" });
    assert.equal(resumed.ok, true);
    if (!resumed.ok) return;
    await store.save({ ...waiting!, state: { ...waiting!.state, run: resumed.state } });
    await new Promise((resolve) => setTimeout(resolve, 350));

    const completing = new MeteredExecutor(() => ({
        kind: "decision",
        decision: { kind: "complete", summary: "completed after wait", evidenceSequences: [] },
    }));
    const second = new Runner({ store, trajectoryStore: trajectory, executor: completing });
    const secondResult = await second.runUntilBlocked({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(secondResult.ok, true);
    const completed = await store.restore(initial.id);
    assert.equal(completed?.state.run.status, "completed");
    assert.ok((completed?.state.run.executionBudgetUsage?.elapsedMs ?? 0) < 300);
    assert.ok((completed?.state.run.executionBudgetUsage?.elapsedMs ?? 0) >= elapsedAtWait);
});


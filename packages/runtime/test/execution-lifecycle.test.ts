import assert from "node:assert/strict";
import { test } from "node:test";

import type { LLMAdapter, LLMRequest, LLMResponse, LLMStreamEvent } from "../../llm-core/src/index";
import { blockResponse } from "../../llm-core/test/response-fixtures";
import { DropOldestContextCompactor } from "../../context-budget/src/index";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { LLMStepExecutor } from "../../model-execution/src/index";
import {
    createCurrentContextAssembler,
    currentWorkingMemory,
} from "../../agent/test/current-fixtures";
import { InMemoryGoalStore } from "../../storage/src/index";
import { createTestBinding, openObjectSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";
import { TransientModelRequestFailure } from "../../execution-control/src/index";
import {
    createGoal,
    DEFAULT_GOAL_MODEL_SELECTION,
    Runner,
    type AgentProfile,
    type Goal,
    type StepExecutor,
} from "../src/index";
import {
    ExecutionLifecycleEmitter,
    type ExecutionLifecycleEvent,
    type ExecutionLifecycleReport,
    type ModelResponseLifecyclePort,
} from "../src/execution-lifecycle";
import { currentProtocols, trajectoryStoreFor, withDiscoveredProfileTools } from "./current-fixtures";

const profile: AgentProfile = {
    id: "lifecycle-profile",
    systemPrompt: "Test lifecycle observations.",
    instructions: ["Follow the task."],
    toolIds: ["probe"],
};

function createLifecycleGoal(id: string, options: { readonly maxSteps?: number } = {}): Goal {
    return withDiscoveredProfileTools(createGoal({
        ...currentProtocols,
        promptBundleVersion: 1,
        id,
        intent: "Exercise execution lifecycle observations.",
        profile,
        runId: `${id}-run`,
        maxSteps: options.maxSteps ?? 6,
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    }));
}

function probeRegistration(executed: string[]) {
    return createTestToolRegistration({
        definition: {
            id: "probe",
            description: "Lifecycle probe",
            inputBinding: createTestBinding("test.lifecycle.probe", openObjectSchema()),
            isReadOnly: true,
        },
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute({ input }) {
            executed.push(JSON.stringify(input));
            return { kind: "success", output: "TOOL_OUTPUT_SECRET", summary: "TOOL_SUMMARY_SECRET" };
        },
    });
}

test("生命周期事件发射器分配单调序号与时间并隔离观察者故障", () => {
    let now = 100;
    const received: ExecutionLifecycleEvent[] = [];
    const emitter = new ExecutionLifecycleEmitter({
        clock: () => {
            now += 5;
            return now;
        },
        observer: (event) => {
            received.push(event);
        },
    });
    const first = emitter.report({
        kind: "BeforeModelRequest",
        goalId: "goal-1",
        runId: "run-1",
        stepIndex: 1,
        stage: "decide",
        repair: false,
    });
    const second = emitter.report({
        kind: "AfterModelResponse",
        goalId: "goal-1",
        runId: "run-1",
        stepIndex: 1,
        stage: "decide",
        durationMs: 12,
        repair: false,
    });
    assert.equal(first.sequence, 1);
    assert.equal(second.sequence, 2);
    assert.equal(first.occurredAt, 105);
    assert.equal(second.occurredAt, 110);
    assert.deepEqual(received.map((event) => event.kind), ["BeforeModelRequest", "AfterModelResponse"]);

    const failing = new ExecutionLifecycleEmitter({
        observer: () => {
            throw new Error("observer failure must stay isolated");
        },
    });
    const emitted = failing.report({
        kind: "BeforeModelRequest",
        goalId: "goal-1",
        runId: "run-1",
        stepIndex: 1,
        stage: "decide",
        repair: false,
    });
    assert.equal(emitted.kind, "BeforeModelRequest");
});

test("模型调用只通过窄端口发布开始与进度事实，不携带正文、推理或工具参数", async () => {
    const events: ExecutionLifecycleReport[] = [];
    const port: ModelResponseLifecyclePort = {
        started(identity) {
            events.push({ kind: "ModelResponseStarted", ...identity });
        },
        progress(identity, progress) {
            events.push({ kind: "ModelResponseProgress", ...identity, ...progress });
        },
    };
    const adapter: LLMAdapter = {
        async generate(): Promise<LLMResponse> {
            throw new Error("stream adapter must not call generate");
        },
        async *stream(): AsyncIterable<LLMStreamEvent> {
            yield { kind: "started" };
            yield { kind: "content_block_started", index: 0, blockType: "reasoning", delivery: "incremental" };
            yield { kind: "content_block_delta", index: 0, deltaKind: "reasoning", delta: "REASONING_SECRET" };
            yield { kind: "content_block_completed", delivery: "incremental", block: { index: 0, type: "reasoning", text: "REASONING_SECRET" } };
            yield { kind: "content_block_started", index: 1, blockType: "text", delivery: "incremental", format: "plain" };
            yield { kind: "content_block_delta", index: 1, deltaKind: "text", delta: "TEXT_SECRET" };
            yield { kind: "content_block_completed", delivery: "incremental", block: { index: 1, type: "text", format: "plain", text: "TEXT_SECRET" } };
            yield { kind: "completed", response: blockResponse({ type: "reasoning", text: "REASONING_SECRET" }, { type: "text", format: "plain", text: "TEXT_SECRET" }) };
        },
    };
    const renderer = await createDefaultPromptBundleRenderer();
    const executor = new LLMStepExecutor({
        adapter,
        renderer,
        contextCompactor: new DropOldestContextCompactor(),
        trajectoryContextAssembler: createCurrentContextAssembler(),
    });
    const initial = createLifecycleGoal("goal-model-lifecycle");
    const goal: Goal = {
        ...initial,
        state: { ...initial.state, run: { ...initial.state.run, status: "running" } },
    };
    await executor.decide({
        goal,
        authorizedTools: [],
        workingMemory: currentWorkingMemory,
        thinkHistory: [],
        modelLifecycle: port,
    });
    assert.equal(events.filter((event) => event.kind === "ModelResponseStarted").length, 1);
    assert.deepEqual(events.map((event) => event.kind), [
        "ModelResponseStarted",
        ...Array(7).fill("ModelResponseProgress"),
    ]);
    const serialized = JSON.stringify(events);
    assert.equal(serialized.includes("REASONING_SECRET"), false);
    assert.equal(serialized.includes("TEXT_SECRET"), false);
    assert.deepEqual(events.filter((event) => event.kind === "ModelResponseProgress").map((event) =>
        event.kind === "ModelResponseProgress" ? event.phase : ""), [
        "block_started",
        "block_delta",
        "block_completed",
        "block_started",
        "block_delta",
        "block_completed",
        "response_completed",
    ]);
});

test("Runner 经执行器转发模型开始与内容无关进度事件", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const goal = createLifecycleGoal("goal-runner-model-lifecycle");
    await store.save(goal);
    const events: ExecutionLifecycleEvent[] = [];
    const adapter: LLMAdapter = {
        async generate(): Promise<LLMResponse> {
            throw new Error("stream adapter must not call generate");
        },
        async *stream(): AsyncIterable<LLMStreamEvent> {
            yield { kind: "started" };
            yield { kind: "content_block_started", index: 0, blockType: "reasoning", delivery: "incremental" };
            yield { kind: "content_block_delta", index: 0, deltaKind: "reasoning", delta: "RUNNER_REASONING_SECRET" };
            yield { kind: "content_block_completed", delivery: "incremental", block: { index: 0, type: "reasoning", text: "RUNNER_REASONING_SECRET" } };
            yield { kind: "content_block_started", index: 1, blockType: "text", delivery: "incremental", format: "plain" };
            yield { kind: "content_block_delta", index: 1, deltaKind: "text", delta: "RUNNER_TEXT_SECRET" };
            yield { kind: "content_block_completed", delivery: "incremental", block: { index: 1, type: "text", format: "plain", text: "RUNNER_TEXT_SECRET" } };
            yield { kind: "completed", response: blockResponse({ type: "reasoning", text: "RUNNER_REASONING_SECRET" }, { type: "text", format: "plain", text: "RUNNER_TEXT_SECRET" }) };
        },
    };
    const renderer = await createDefaultPromptBundleRenderer();
    const executor = new LLMStepExecutor({
        adapter,
        renderer,
        contextCompactor: new DropOldestContextCompactor(),
        trajectoryContextAssembler: createCurrentContextAssembler(),
    });
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor,
        lifecycleObserver: (event) => events.push(event),
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(result.ok && result.state.status, "completed");
    assert.ok(events.some((event) => event.kind === "ModelResponseStarted"));
    assert.ok(events.some((event) => event.kind === "ModelResponseProgress"));
    assert.ok(events.some((event) => event.kind === "AfterModelResponse"));
    const serialized = JSON.stringify(events);
    assert.equal(serialized.includes("RUNNER_REASONING_SECRET"), false);
    assert.equal(serialized.includes("RUNNER_TEXT_SECRET"), false);
});

test("Runner 按序发布生命周期且事件载荷不包含模型正文或工具参数与输出", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const events: ExecutionLifecycleEvent[] = [];
    const goal = createLifecycleGoal("goal-lifecycle-order");
    await store.save(goal);
    const executed: string[] = [];
    let calls = 0;
    const executor: StepExecutor = {
        async decide() {
            calls += 1;
            if (calls === 1) {
                return {
                    kind: "decision",
                    decision: {
                        kind: "tool_call",
                        action: {
                            actionId: "action-probe-1",
                            toolId: "probe",
                            input: { secret: "TOOL_INPUT_SECRET" },
                        },
                    },
                };
            }
            return {
                kind: "decision",
                decision: { kind: "complete", summary: "MODEL_SUMMARY_SECRET", evidenceSequences: [] },
            };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor,
        toolRegistry: { get: (id) => id === "probe" ? probeRegistration(executed) : undefined },
        lifecycleObserver: (event) => events.push(event),
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.deepEqual(events.map((event) => event.kind), [
        "BeforeModelRequest",
        "AfterModelResponse",
        "BeforeToolExecution",
        "AfterToolExecution",
        "BeforeModelRequest",
        "AfterModelResponse",
        "BeforeCompletion",
        "BeforeTermination",
    ]);
    assert.deepEqual(executed, [JSON.stringify({ secret: "TOOL_INPUT_SECRET" })]);
    assert.deepEqual(events.map((event) => event.sequence), [1, 2, 3, 4, 5, 6, 7, 8]);
    const serialized = JSON.stringify(events);
    for (const secret of ["TOOL_INPUT_SECRET", "TOOL_OUTPUT_SECRET", "TOOL_SUMMARY_SECRET", "MODEL_SUMMARY_SECRET"]) {
        assert.equal(serialized.includes(secret), false, secret);
    }
    const terminal = events.at(-1);
    assert.ok(terminal?.kind === "BeforeTermination");
    if (terminal?.kind === "BeforeTermination") {
        assert.equal(terminal.outcome, "completed");
    }
});

test("模型请求失败发布脱敏失败事实并保留后续修复请求", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const events: ExecutionLifecycleEvent[] = [];
    const goal = createLifecycleGoal("goal-model-failure-lifecycle");
    await store.save(goal);
    let calls = 0;
    const executor: StepExecutor = {
        async decide() {
            calls += 1;
            if (calls === 1) {
                throw new TransientModelRequestFailure("service_unavailable", {
                    status: 503,
                    detail: "PROVIDER_DETAIL_SECRET",
                });
            }
            return {
                kind: "decision",
                decision: { kind: "complete", summary: "Done", evidenceSequences: [] },
            };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor,
        lifecycleObserver: (event) => events.push(event),
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    const kinds = events.map((event) => event.kind);
    assert.deepEqual(kinds.slice(0, 4), [
        "BeforeModelRequest",
        "ModelRequestFailed",
        "BeforeModelRequest",
        "AfterModelResponse",
    ]);
    const failed = events.find((event) => event.kind === "ModelRequestFailed");
    assert.ok(failed?.kind === "ModelRequestFailed");
    if (failed?.kind === "ModelRequestFailed") {
        assert.equal(failed.failureKind, "transient");
        assert.equal(failed.reason, "service_unavailable");
        assert.equal(failed.status, 503);
        assert.equal(failed.willRetry, true);
        assert.equal(failed.attempt, 1);
    }
    assert.equal(JSON.stringify(events).includes("PROVIDER_DETAIL_SECRET"), false);
    assert.equal(calls, 2);
});

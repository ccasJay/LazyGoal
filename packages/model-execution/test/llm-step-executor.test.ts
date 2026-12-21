import { toolResponseFixture } from "../../agent/test/tool-response-fixture";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { test } from "node:test";

import type { LLMAdapter } from "../../llm-core/src/index";
import type { LLMRequest, LLMResponse, LLMStreamEvent } from "../../llm-core/src/index";
import { readAssistantText, readModelMessageText, readModelToolCalls } from "../../llm-core/src/index";
import { readToolCalls } from "../../llm-core/src/index";
import { ExecutionAbortedError, ModelRequestDeadlineError } from "../../execution-control/src/index";
import { blockResponse, textResponse } from "../../llm-core/test/response-fixtures";
import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    ModelStageFeedbackError,
    Runner,
} from "../../runtime/src/index";
import {
    createToolRegistration,
    InMemoryToolRegistry,
    type BoundToolDefinition,
} from "../../tool-core/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { InMemoryExecutionStreamPublisher } from "../../execution-stream/src/index";
import type { AgentProfile } from "../../runtime/src/agent-profile";
import type {
    Goal,
    GoalMessage,
} from "../../runtime/src/domain";
import {
    LLMStepExecutor,
    createModelExecutionBinding,
    MutableModelBinding,
} from "../src/index";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { createDefaultModelContextBudgetPolicy, DropOldestContextCompactor, EpochCapacityError } from "../../context-budget/src/index";
import { buildStepRequest } from "../../model-request/src/index";
import { TrajectoryModelContextAssembler } from "../../model-context/src/index";
import { createCurrentContextAssembler, createInMemoryTrajectoryStore, currentProtocols, currentWorkingMemory } from "../../agent/test/current-fixtures";
import { bindMessagesToRun, messageOutline, testAssistantMessage, testUserMessage } from "../../runtime/test/current-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";
import { createTestToolDefinition, objectInputSchema } from "../../tool-core/test/binding-fixtures";

const renderer = await createDefaultPromptBundleRenderer();
const contextCompactor = new DropOldestContextCompactor();

const goalId = "goal-1";
const task = {
    objective: "完成单步执行",
    completionCriteria: [{ text: "返回结构化结果" }],
};

const profile: AgentProfile = {
    id: "profile-1",
    systemPrompt: "你是一个执行代理。",
    instructions: ["检查当前上下文"],
    toolIds: [],
};

function createExecutingGoal(
    runId: string,
    runProfile: AgentProfile,
    messages: readonly GoalMessage[],
    runTask = task,
): Goal {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        promptBundleVersion: 1,
        id: goalId,
        intent: task.objective,
        ...currentProtocols,
        profile: runProfile,
        runId,
    });

    return {
        ...created,
        state: {
            ...created.state,
            workflow: {
                phase: "executing",
            },
            run: {
                ...created.state.run,
                exposedToolIds: [...runProfile.toolIds],
            },
            messages: bindMessagesToRun(messages, runId),
        },
    };
}

function createTestGoal(
    runId = "run-1",
    runProfile: AgentProfile = profile,
    messages: readonly GoalMessage[] = [],
): Goal {
    const currentGoal = createExecutingGoal(runId, runProfile, messages);

    return {
        ...currentGoal,
        state: {
            ...currentGoal.state,
            run: { ...currentGoal.state.run, status: "running" },
        },
    };
}

class FakeAdapter implements LLMAdapter {
    readonly requests: LLMRequest[] = [];

    constructor(
        private readonly content: string = "strict",
    ) {}

    async generate(request: LLMRequest): Promise<LLMResponse> {
        this.requests.push(request);
        const fixture = toolResponseFixture(this.content);
        if (readToolCalls(fixture).length === 0) return fixture;
        return {
            blocks: [
                { index: 0, type: "text", format: "plain", text: "Accompanying response text." },
                ...fixture.blocks.map((block, index) => ({ ...block, index: index + 1 })),
            ],
        };
    }
}

class RejectingAdapter implements LLMAdapter {
    readonly requests: LLMRequest[] = [];

    constructor(private readonly failure: unknown) {}

    async generate(request: LLMRequest): Promise<never> {
        this.requests.push(request);
        throw this.failure;
    }
}

class SequenceAdapter implements LLMAdapter {
    readonly requests: LLMRequest[] = [];

    constructor(private readonly contents: readonly string[]) {}

    async generate(request: LLMRequest): Promise<LLMResponse> {
        this.requests.push(request);
        const content = this.contents[this.requests.length - 1];

        if (content === undefined) {
            throw new Error("fake adapter responses exhausted");
        }

        return toolResponseFixture(content);
    }
}

class StreamingAdapter implements LLMAdapter {
    generateCalls = 0;

    async generate(): Promise<LLMResponse> {
        this.generateCalls += 1;
        throw new Error("stream adapter should not call generate");
    }

    async *stream(): AsyncIterable<LLMStreamEvent> {
        yield { kind: "started" };
        yield { kind: "content_block_started", index: 0, blockType: "reasoning", delivery: "incremental" };
        yield { kind: "content_block_delta", index: 0, deltaKind: "reasoning", delta: "Checking context..." };
        yield { kind: "content_block_completed", delivery: "incremental", block: { index: 0, type: "reasoning", text: "Checking context..." } };
        yield { kind: "content_block_started", index: 1, blockType: "text", delivery: "incremental", format: "plain" };
        yield { kind: "content_block_delta", index: 1, deltaKind: "text", delta: "streamed" };
        yield { kind: "content_block_completed", delivery: "incremental", block: { index: 1, type: "text", format: "plain", text: "streamed" } };
        yield {
            kind: "completed",
            response: blockResponse(
                { type: "reasoning", text: "Checking context..." },
                { type: "text", format: "plain", text: "streamed" },
            ),
        };
    }
}

function createExecutor(adapter: LLMAdapter): LLMStepExecutor {
    return new LLMStepExecutor({
        adapter,
        renderer,
        contextCompactor,
        trajectoryContextAssembler: createCurrentContextAssembler(),
    });
}

test("Decide 连续三次推理截断后仍发送所选推理档位", async () => {
    const original = createTestGoal("effort-stable");
    const modelSelection = { ...original.state.modelSelection!, reasoningEffort: "max" as const,
        reasoningEfforts: ["low", "high", "max"] as const };
    const goal = { ...original, state: { ...original.state, modelSelection } };
    const input = { goal, authorizedTools: [], workingMemory: currentWorkingMemory, thinkHistory: [] };
    const adapter = new SequenceAdapter(["first", "second", "third", "final"]);
    const executor = createExecutor(adapter);
    for (const attempt of [1, 2, 3]) {
        await executor.decide({ ...input, runtimeFeedback: {
            goalId: goal.id, runId: goal.state.run.id, executionUnitId: "unit-1", stepOrdinal: 1,
            stage: "decide", origin: "response_parse", code: "MODEL_OUTPUT_TRUNCATED", attempt,
            issues: [{ code: "output_limit_reasoning_only", path: [], message: "Output limit" }],
        } });
    }
    await executor.decide(input);
    assert.deepEqual(adapter.requests.map(request => request.reasoningEffort), ["max", "max", "max", "max"]);
});

test("Decide 只使用本轮 Runtime 传入的预算快照，不将剩余时间带入 Think 或 Goal 状态", async () => {
    const goal = createTestGoal("run-time-budget");
    const original = JSON.stringify(goal);
    const input = { goal, authorizedTools: [], workingMemory: currentWorkingMemory, thinkHistory: [] };
    const adapter = new SequenceAdapter(["first", "thought", "corrected"]);
    let now = 1_000;
    let reads = 0;
    const executor = new LLMStepExecutor({
        adapter,
        renderer,
        contextCompactor,
        trajectoryContextAssembler: createCurrentContextAssembler(),
    });
    const budget = () => ({ remainingTimeMs: 4_000 - now, remainingModelRequests: 5 - ++reads, prioritizeVerification: false });

    await executor.decide({ ...input, executionBudget: budget() });
    now = 1_550;
    await executor.think({ ...input, thinkGoal: "Check the remaining task" });
    now = 2_200;
    await executor.decide({
        ...input,
        executionBudget: budget(),
        runtimeFeedback: {
            goalId: goal.id, runId: goal.state.run.id, executionUnitId: "unit-1", stepOrdinal: 1,
            stage: "decide", origin: "response_parse", code: "MODEL_OUTPUT_TRUNCATED",
            attempt: 1, issues: [],
        },
    });

    const contextTimes = adapter.requests.map(request => {
        const control = request.messages.map(readModelMessageText)
            .find(text => text.startsWith('{"phase":"executing"'));
        assert.ok(control);
        const execution = JSON.parse(control).execution;
        return [execution.remainingTimeMs, execution.remainingModelRequests];
    });
    assert.deepEqual(contextTimes, [[3_000, 4], [undefined, undefined], [1_800, 3]]);
    assert.equal(reads, 2);
    assert.equal(JSON.stringify(goal), original);
});

test("Epoch 容量不可确定时不调用 Adapter 并给出配置提示", async () => {
    let generateCalls = 0;
    const adapter: LLMAdapter = {
        async generate(): Promise<LLMResponse> {
            generateCalls += 1;
            return textResponse("never called");
        },
    };
    const executor = new LLMStepExecutor({
        adapter,
        renderer,
        contextCompactor,
        trajectoryContextAssembler: createCurrentContextAssembler(),
        assertEpochCapacity: () => {
            throw new EpochCapacityError(
                "The model context window is unknown; configure [context].epoch_limit_tokens",
            );
        },
    });

    await assert.rejects(
        () => executor.execute({
            goal: createTestGoal("run-capacity"),
            authorizedTools: [],
            workingMemory: currentWorkingMemory,
        }),
        (error: unknown) => error instanceof EpochCapacityError
            && /epoch_limit_tokens/.test(error.message),
    );
    assert.equal(generateCalls, 0);
});

test("LLMStepExecutor 只调用一次 Adapter 并返回解析后的 AgentDecision", async () => {
    const goal = createTestGoal("run-1", profile, [
        testUserMessage("已恢复的历史输入"),
        testAssistantMessage("已恢复的历史响应", { profileId: "profile-1" }),
    ]);
    const currentGoal: Goal = {
        ...goal,
        state: { ...goal.state, modelSelection: { ...goal.state.modelSelection!, reasoningEffort: "high" } },
    };
    const adapter = new FakeAdapter("继续执行");
    const executor = createExecutor(adapter);

    const result = await executor.execute({
        goal: currentGoal,
        authorizedTools: [],
        workingMemory: currentWorkingMemory,
    });

    assert.deepEqual(result, {
        kind: "complete",
        summary: "继续执行",
        evidenceSequences: [],
    });
    assert.equal(adapter.requests.length, 1);
    const expectedPlan = await buildStepRequest(
        currentGoal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        createCurrentContextAssembler(),
    );
    assert.deepEqual(adapter.requests[0], {
        ...expectedPlan.request,
        maxOutputTokens: 8192,
        sessionId: currentGoal.id,
        promptCacheAffinity: currentGoal.id,
        reasoningEffort: "high",
    });
    assert.deepEqual(
        adapter.requests[0]?.messages.slice(1, 3),
        currentGoal.state.messages.map(({ role, content }) => ({ role, content })),
    );
    assert.equal(adapter.requests[0]?.messages[0]?.role, "system");
    assert.equal(adapter.requests[0]?.messages.at(-1)?.role, "user");
    const systemMessage = adapter.requests[0]?.messages[0];
    const systemContent = systemMessage === undefined ? "" : readModelMessageText(systemMessage);
    assert.match(systemContent, /Global Overview:/);
    assert.match(systemContent, /Profile System Prompt:\n你是一个执行代理。/);
    assert.match(systemContent, /Profile Instructions:\n1\. 检查当前上下文/);
    assert.match(systemContent, /call a declared tool or batch independent actions/);
    const dynamicContent = adapter.requests[0]?.messages.slice(3, -1).map(readModelMessageText).join("\n") ?? "";
    assert.match(dynamicContent, /0 exposed of 0 authorized/);
    assert.match(dynamicContent, /Dynamic section: goal_plan/);
    const workingContext = JSON.parse(
        readModelMessageText(adapter.requests[0]!.messages.at(-1)!),
    ) as Record<string, unknown>;
    assert.deepEqual(workingContext.phase, "executing");
    assert.equal("intent" in workingContext, false);
    assert.equal("task" in workingContext, false);
    assert.equal("contextEpoch" in workingContext, false);
    assert.deepEqual(workingContext.execution, { stepCount: 0 });
    assert.equal("workingMemory" in workingContext, false);
    assert.match(dynamicContent, /Current structured@1 Working Memory:/);
    assert.match(dynamicContent, /"derivedThroughSequence": 0/);
    assert.equal(typeof workingContext.trajectoryContext, "object");
});

test("LLMStepExecutor 归一化 Provider 流并按可见性发布模型事件", async () => {
    const currentGoal = createTestGoal("run-stream", profile);
    const adapter = new StreamingAdapter();
    const publisher = new InMemoryExecutionStreamPublisher();
    const subscription = publisher.subscribe(
        { goalId: currentGoal.id, runId: currentGoal.state.run.id },
        { minimumVisibility: "restricted", includeReasoning: true },
    );
    const events: string[] = [];
    subscription.onEvent((event) => events.push(`${event.kind}:${event.visibility}`));
    const executor = createExecutor(adapter);

    const result = await executor.execute({
        goal: currentGoal,
        authorizedTools: [],
        workingMemory: currentWorkingMemory,
        executionUnitId: "execution-unit-stream",
        executionStream: publisher,
    });

    assert.equal(result.kind, "complete");
    assert.equal(adapter.generateCalls, 0);
    assert.ok(events.includes("model_started:public"));
    assert.ok(events.includes("model_block_started:public"));
    assert.ok(events.includes("model_block_delta:public"));
    assert.ok(events.includes("model_block_completed:public"));
    assert.equal(events.some(event => event.includes(":diagnostic")), false);
    assert.ok(events.includes("model_completed:public"));
});

test("LLMStepExecutor 对不支持流式的 Adapter 使用整块普通正文并结束 Run", async () => {
    const currentGoal = createTestGoal("run-fallback", profile);
    const adapter = new FakeAdapter("fallback");
    const publisher = new InMemoryExecutionStreamPublisher();
    const subscription = publisher.subscribe(
        { goalId: currentGoal.id, runId: currentGoal.state.run.id },
    );
    const events: string[] = [];
    subscription.onEvent((event) => {
        events.push(event.kind);
    });

    const result = await createExecutor(adapter).execute({
        goal: currentGoal,
        authorizedTools: [],
        workingMemory: currentWorkingMemory,
        executionUnitId: "execution-unit-fallback",
        executionStream: publisher,
    });

    assert.equal(result.kind, "complete");
    assert.equal(adapter.requests.length, 1);
    assert.deepEqual(events, [
        "model_started",
        "model_block_started",
        "model_block_completed",
        "model_completed",
    ]);
});

test("LLMStepExecutor 不修改传入的 Goal", async () => {
    const baseGoal = createTestGoal("run-2", profile, [
        testUserMessage("已有消息"),
    ]);
    const currentGoal: Goal = {
        ...baseGoal,
        state: {
            ...baseGoal.state,
            run: {
                ...baseGoal.state.run,
                status: "running",
                stepCount: 3,
                lastStep: {
                    kind: "decision",
                    result: {
                        kind: "wait",
                        reason: "已有进度",
                    },
                },
            },
        },
    };
    const before = JSON.stringify(currentGoal);
    const executor = createExecutor(new FakeAdapter("已完成"));

    await executor.execute({
        goal: currentGoal,
        authorizedTools: [],
        workingMemory: currentWorkingMemory,
    });

    assert.equal(JSON.stringify(currentGoal), before);
});

test("LLMStepExecutor 在未知 Prompt Bundle 版本时不调用 Adapter", async () => {
    const goal = createTestGoal("run-unknown-prompt");
    const unsupportedGoal = {
        ...goal,
        definition: {
            ...goal.definition,
            promptBundleVersion: 99,
        },
    } as unknown as Goal;
    const adapter = new FakeAdapter(JSON.stringify({
        result: {
            kind: "complete",
            summary: "不应生成",
            evidenceSequences: [],
            memoryPatch: null,
            contextNotes: null,
        },
    }));
    const executor = createExecutor(adapter);

    await assert.rejects(
        executor.execute({
            goal: unsupportedGoal,
            authorizedTools: [],
            workingMemory: currentWorkingMemory,
        }),
        /不支持的 Prompt Bundle 版本 99/,
    );
    assert.equal(adapter.requests.length, 0);
});

test("LLMStepExecutor 使用传入的授权 ToolDefinition 生成 Tool Action", async () => {
    const currentGoal = createTestGoal("run-3", {
        ...profile,
        toolIds: ["read_file"],
    });
    const adapter = new FakeAdapter(JSON.stringify({
        result: {
            kind: "tool_call",
            action: {
                actionId: "action-1",
                toolId: "read_file",
                input: { path: "README.md" },
            },
            memoryPatch: null,
        },
    }));
    const executor = createExecutor(adapter);
    const readFileTool: BoundToolDefinition = createTestToolDefinition("read_file", objectInputSchema({
        path: { type: "string" },
    }), { description: "读取工作区文件", isReadOnly: true });

    assert.deepEqual(
        await executor.execute({
            goal: currentGoal,
            authorizedTools: [readFileTool],
            workingMemory: currentWorkingMemory,
        }),
        {
            kind: "tool_call",
            action: {
                actionId: "action-1",
                toolId: "read_file",
                input: { path: "README.md" },
            },
        },
    );
    assert.equal(adapter.requests.length, 1);
    const authorizedToolsMessage = adapter.requests[0]?.messages.find(message =>
        readModelMessageText(message).includes("Dynamic section: authorized_tools"));
    assert.match(authorizedToolsMessage === undefined ? "" : readModelMessageText(authorizedToolsMessage), /read_file/);
});

test("Adapter 原始异常会原样传播且不会重试", async () => {
    const currentGoal = createTestGoal("run-4");
    const adapterError = new Error("供应商连接失败");
    const adapter = new RejectingAdapter(adapterError);
    const executor = createExecutor(adapter);

    await assert.rejects(
        executor.execute({
            goal: currentGoal,
            authorizedTools: [],
            workingMemory: currentWorkingMemory,
        }),
        (error: unknown) => error === adapterError,
    );
    assert.equal(adapter.requests.length, 1);
});

test("普通文本不会再按完成 JSON 协议解析", async () => {
    const currentGoal = createTestGoal("run-5");
    const adapter = new FakeAdapter("不是合法 JSON");
    const executor = createExecutor(adapter);

    const result = await executor.execute({ goal: currentGoal, authorizedTools: [], workingMemory: currentWorkingMemory });
    assert.equal(result.kind, "complete");
    assert.equal(result.kind === "complete" && result.summary, "不是合法 JSON");
    assert.equal(adapter.requests.length, 1);
});

test("LLMStepExecutor 收到非 executing 分支时生成输出契约 RuntimeFeedback", async () => {
    const currentGoal = createTestGoal("run-exclusive");
    const adapter = new FakeAdapter(JSON.stringify({
        result: {
            kind: "task_proposal",
            planRoute: { stages: [{ target: "Complete the proposed task", acceptanceCriteria: ["The task outcome is verified"] }] },
            task: { objective: "不属于 executing", completionCriteria: [] },
            approvalRequest: "请批准",
            memoryPatch: null,
        },
    }));
    const executor = createExecutor(adapter);

    await assert.rejects(
        executor.execute({
            goal: currentGoal,
            authorizedTools: [],
            workingMemory: currentWorkingMemory,
        }),
        (error: unknown) => {
            assert.ok(error instanceof ModelStageFeedbackError);
            assert.equal(error.feedback.origin, "output_contract");
            assert.equal(error.feedback.stage, "decide");
            return true;
        },
    );
    assert.equal(adapter.requests.length, 1);
});

function createStoredGoal(
    store: InMemoryGoalStore,
    runId: string,
    runProfile: AgentProfile = profile,
    messages: readonly GoalMessage[] = [],
    runTask = task,
): Promise<void> {
    return store.save(createExecutingGoal(runId, runProfile, messages, runTask));
}

test("Runner 通过 LLMStepExecutor 兼容持久化终止 AgentDecision", async () => {
    const store = new InMemoryGoalStore();
    const adapter = new SequenceAdapter(["完成"]);
    const executor = createExecutor(adapter);
    const trajectoryStore = createInMemoryTrajectoryStore();
    const runner = new Runner({
        store,
        executor,
        trajectoryStore,
    });

    const initialMessages: readonly GoalMessage[] = [
        testUserMessage("恢复后的历史输入"),
        testAssistantMessage("恢复后的历史响应", { profileId: "profile-1" }),
    ];
    await createStoredGoal(store, "run-loop", profile, initialMessages, {
        ...task,
        completionCriteria: [],
    });
    const result = await runner.run({ goalId: goalId, runId: "run-loop" });
    const persisted = await store.restore(goalId);

    assert.equal(result.ok, true);
    if (!result.ok) {
        return;
    }

    assert.equal(result.state.status, "completed");
    assert.equal(result.state.stepCount, 1);
    assert.deepEqual(result.state.lastStep, {
        kind: "decision",
        result: {
            kind: "complete",
            summary: "完成",
            evidenceSequences: [],
        },
    });
    assert.deepEqual(persisted?.state.run, result.state);
    assert.equal(adapter.requests.length, 1);
    assert.deepEqual(
        adapter.requests[0]?.messages.slice(1, 3),
        initialMessages.map(({ role, content }) => ({ role, content })),
    );
    assert.deepEqual(messageOutline(persisted?.state.messages ?? []), [
        ...messageOutline(initialMessages),
        {
            role: "assistant",
            content: "完成",
            purpose: "answer",
        },
    ]);
});

test("Decide 逐项核对用户验收条件时能同时看到阶段范围、实测结果和未覆盖项", async () => {
    const store = new InMemoryGoalStore();
    const trajectoryStore = createInMemoryTrajectoryStore();
    const runId = "run-criteria";
    const request = "Use only the release report. Acceptance criteria: unit and integration tests pass; signature is valid.";
    const acceptanceCriteria = ["Inspect both test suites in the report"];
    const report = { unit: "12 passed", integration: "1 failed" };
    const toolRegistry = new InMemoryToolRegistry([createTestToolRegistration({
        definition: createTestToolDefinition("release_report", objectInputSchema(), { isReadOnly: true }),
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute() {
            return { kind: "success", output: report, summary: "Report retrieved" };
        },
    })]);
    const answer = "12 unit tests passed, 1 integration test failed. The report does not cover the signature.";
    const adapter = new SequenceAdapter([
        JSON.stringify({ result: { kind: "run_stage_update", target: "Read test results", acceptanceCriteria } }),
        JSON.stringify({ result: { kind: "tool_call", action: { actionId: "read-report", toolId: "release_report", input: {} } } }),
        answer,
    ]);
    const executor = new LLMStepExecutor({
        adapter, renderer, contextCompactor,
        trajectoryContextAssembler: new TrajectoryModelContextAssembler({
            trajectoryStore, policy: createDefaultModelContextBudgetPolicy(),
        }),
    });
    await createStoredGoal(store, runId, { ...profile, toolIds: ["release_report"] }, [testUserMessage(request)]);
    const result = await new Runner({ store, trajectoryStore, executor, toolRegistry }).run({ goalId, runId });
    assert.ok(result.ok);
    assert.equal(result.state.status, "completed");
    assert.equal(adapter.requests.length, 3);
    const { messages } = adapter.requests[2]!;
    const instructions = messages.find(message => message.role === "system")!.content;
    assert.match(instructions, /explicit acceptance criteria.*each.*current, verifiable evidence/i);
    assert.match(instructions, /failed.*unverified/i);
    assert.match(instructions, /ending a Run.*does not verify the Goal/i);
    assert.ok(messages.some(message => message.role === "user" && message.content === request));
    const { execution } = JSON.parse(readModelMessageText(messages.at(-1)!));
    assert.deepEqual(execution.currentStage.acceptanceCriteria, acceptanceCriteria);
    assert.equal(execution.previousStep.action.toolId, "release_report");
    assert.deepEqual(execution.previousStep.observation.output, report);
    assert.deepEqual(result.state.lastStep, {
        kind: "decision", result: { kind: "complete", summary: answer, evidenceSequences: [] },
    });
    assert.equal((await store.restore(goalId))?.state.goalPlan, undefined);
});

test("普通对话与无证据的自述都只结束 Run，不触发额外验收调用或生成证据", async () => {
    for (const [request, answer] of [
        ["Hello", "Hi!"],
        ["Acceptance criterion: the release signature is valid.", "I verified the signature."],
    ] as const) {
        const store = new InMemoryGoalStore();
        const trajectoryStore = createInMemoryTrajectoryStore();
        const runId = "run-direct";
        const adapter = new SequenceAdapter([answer]);
        await createStoredGoal(store, runId, profile, [testUserMessage(request)]);
        const runner = new Runner({ store, trajectoryStore, executor: createExecutor(adapter) });
        const result = await runner.run({ goalId, runId });
        assert.ok(result.ok);
        assert.equal(adapter.requests.length, 1);
        assert.equal(result.state.status, "completed");
        assert.equal(result.state.currentStage, undefined);
        assert.deepEqual(result.state.lastStep, {
            kind: "decision", result: { kind: "complete", summary: answer, evidenceSequences: [] },
        });
        const events = await trajectoryStore.read({ goalId, runId });
        assert.equal(events.some(event => event.eventType === "observation_recorded"), false);
    }
});

test("Runner 对未授权 Tool 保存稳定执行错误且不消费 Step", async () => {
    const store = new InMemoryGoalStore();
    const invalidDecision = JSON.stringify({
        result: {
            kind: "tool_call",
            action: {
                actionId: "action-1",
                toolId: "read_file",
                input: { path: "README.md" },
            },
        },
    });
    const adapter = new SequenceAdapter([invalidDecision, invalidDecision, invalidDecision]);
    const executor = createExecutor(adapter);
    const trajectoryStore = createInMemoryTrajectoryStore();
    const runner = new Runner({
        store,
        executor,
        trajectoryStore,
    });

    await createStoredGoal(store, "run-tool", {
        ...profile,
        toolIds: ["read_file"],
    });
    const result = await runner.run({ goalId: goalId, runId: "run-tool" });

    assert.equal(result.ok, true);
    if (!result.ok) {
        return;
    }

    assert.equal(result.state.status, "failed");
    assert.equal(result.state.stepCount, 0);
    assert.equal(result.state.lastStep, undefined);
    assert.deepEqual(result.state.stopReason, {
        kind: "execution_error",
        code: "INVALID_AGENT_DECISION",
        message: "Model output correction exhausted after three decide attempts (INVALID_LLM_RESPONSE)",
    });
    assert.equal(adapter.requests.length, 3);
    assert.deepEqual((await store.restore(goalId))?.state.run, result.state);
});

test("Runner 将无工具普通正文直接保存为完成答复", async () => {
    const store = new InMemoryGoalStore();
    const adapter = new SequenceAdapter(["不是合法 JSON", "不是合法 JSON", "不是合法 JSON"]);
    const executor = createExecutor(adapter);
    const trajectoryStore = createInMemoryTrajectoryStore();
    const runner = new Runner({
        store,
        executor,
        trajectoryStore,
    });

    await createStoredGoal(store, "run-protocol");
    const result = await runner.run({ goalId: goalId, runId: "run-protocol" });

    assert.equal(result.ok, true);
    if (!result.ok) {
        return;
    }

    assert.equal(result.state.status, "completed");
    assert.equal(result.state.stepCount, 1);
    assert.equal(result.state.stopReason, undefined);
    assert.equal(adapter.requests.length, 1);
    assert.deepEqual((await store.restore(goalId))?.state.run, result.state);
});

test("Runner 结算 Adapter 硬失败并保留原始诊断，不伪造 Decision", async () => {
    const store = new InMemoryGoalStore();
    const adapterError = new Error("供应商连接失败");
    const adapter = new RejectingAdapter(adapterError);
    const trajectoryStore = createInMemoryTrajectoryStore();
    const runner = new Runner({ store, executor: createExecutor(adapter), trajectoryStore });
    const runId = "run-adapter";
    await createStoredGoal(store, runId);

    const result = await runner.run({ goalId, runId });

    assert.ok(result.ok);
    assert.equal(result.state.status, "failed");
    assert.equal(result.state.stepCount, 0);
    assert.equal(result.state.lastStep, undefined);
    assert.equal(result.state.pendingModelRepair, undefined);
    assert.deepEqual(result.state.stopReason, {
        kind: "execution_error", code: "INVALID_AGENT_DECISION", message: adapterError.message,
    });
    assert.equal(adapter.requests.length, 1);
    const snapshot = await store.restore(goalId);
    assert.deepEqual(snapshot?.state.run, result.state);
    assert.equal(snapshot?.state.messages.some(message => message.content === adapterError.message), false);
    const errors = (await trajectoryStore.read({ goalId, runId })).filter(event => event.eventType === "execution_error");
    assert.equal(errors.length, 1);
    assert.deepEqual(errors[0]?.payload, {
        type: "execution_error", code: "INVALID_AGENT_DECISION", message: adapterError.message,
    });
});

test("Runner 传播 Adapter 中止并保留仍在运行的阶段恢复点", async () => {
    const store = new InMemoryGoalStore();
    const interruption = new ExecutionAbortedError("Adapter interrupted");
    const adapter = new RejectingAdapter(interruption);
    const trajectoryStore = createInMemoryTrajectoryStore();
    const runner = new Runner({ store, executor: createExecutor(adapter), trajectoryStore });
    const runId = "run-adapter-aborted";
    await createStoredGoal(store, runId);

    await assert.rejects(runner.run({ goalId, runId }), (error: unknown) => error === interruption);

    assert.equal(adapter.requests.length, 1);
    const snapshot = await store.restore(goalId);
    assert.equal(snapshot?.state.run.status, "running");
    assert.equal(snapshot?.state.run.stepCount, 0);
    assert.equal(snapshot?.state.run.lastStep, undefined);
    assert.ok(snapshot?.state.run.pendingModelRepair);
    assert.equal(snapshot?.state.messages.some(message => message.content === interruption.message), false);
    assert.equal((await trajectoryStore.read({ goalId, runId })).some(event => event.eventType === "execution_error"), false);
});

test("LLMStepExecutor: 连续调用能感知 bindingProvider 发布的新 generation 和新 Adapter", async () => {
    const trajectoryStore = createInMemoryTrajectoryStore();
    const adapter1 = new FakeAdapter("第一代完成");
    const adapter2 = new FakeAdapter("第二代完成");

    const initialBinding = createModelExecutionBinding({
        generation: 1,
        selection: {
            provider: "openai",
            modelId: "model-v1",
            contextWindowTokens: 100_000,
            maxOutputTokens: 4000,
            inputEstimator: { kind: "token-encoding", encoding: "o200k_base" },
        },
        thinkAdapter: new FakeAdapter(""),
        decideAdapter: adapter1,
        trajectoryStore,
    });
    const bindingManager = new MutableModelBinding(initialBinding);

    const executor = new LLMStepExecutor({
        bindingProvider: bindingManager,
        renderer,
        contextCompactor,
    });

    const currentGoal = createTestGoal("run-switch-1");

    // 第一次调用
    const decision1 = await executor.execute({
        goal: currentGoal,
        authorizedTools: [],
        workingMemory: currentWorkingMemory,
    });
    assert.equal(decision1.kind, "complete");
    assert.equal((decision1 as any).summary, "第一代完成");
    assert.equal(adapter1.requests.length, 1);
    assert.equal(adapter2.requests.length, 0);

    // 外部切换并发布新 generation
    const candidateBinding = bindingManager.createCandidate({
        selection: {
            provider: "openai",
            modelId: "model-v2",
            contextWindowTokens: 120_000,
            maxOutputTokens: 8000,
            inputEstimator: { kind: "token-encoding", encoding: "o200k_base" },
        },
        thinkAdapter: new FakeAdapter(""),
        decideAdapter: adapter2,
        trajectoryStore,
    });
    bindingManager.publish(candidateBinding);

    // 第二次调用，应使用 adapter2
    const decision2 = await executor.execute({
        goal: currentGoal,
        authorizedTools: [],
        workingMemory: currentWorkingMemory,
    });
    assert.equal(decision2.kind, "complete");
    assert.equal((decision2 as any).summary, "第二代完成");
    assert.equal(adapter1.requests.length, 1);
    assert.equal(adapter2.requests.length, 1);
});

test("LLMStepExecutor: 进行中的 execute 调用保持旧 generation，外部发布不会中途换模", async () => {
    const trajectoryStore = createInMemoryTrajectoryStore();
    let resolveAdapter1!: (val: LLMResponse) => void;
    const adapter1Promise = new Promise<LLMResponse>((resolve) => {
        resolveAdapter1 = resolve;
    });

    const adapter1: LLMAdapter = {
        async generate() {
            return adapter1Promise.then(response => toolResponseFixture(readAssistantText(response)));
        },
    };
    const adapter2 = new FakeAdapter("第二代");

    const initialBinding = createModelExecutionBinding({
        generation: 1,
        selection: {
            provider: "openai",
            modelId: "model-v1",
            contextWindowTokens: 100_000,
            maxOutputTokens: 4000,
            inputEstimator: { kind: "token-encoding", encoding: "o200k_base" },
        },
        thinkAdapter: new FakeAdapter(""),
        decideAdapter: adapter1,
        trajectoryStore,
    });
    const bindingManager = new MutableModelBinding(initialBinding);

    const executor = new LLMStepExecutor({
        bindingProvider: bindingManager,
        renderer,
        contextCompactor,
    });

    const currentGoal = createTestGoal("run-switch-inflight");

    // 发起 execute 调用，此时卡在 adapter1 generate
    const executePromise = executor.execute({
        goal: currentGoal,
        authorizedTools: [],
        workingMemory: currentWorkingMemory,
    });

    // 外部在中途发布新 Binding
    const candidateBinding = bindingManager.createCandidate({
        selection: {
            provider: "openai",
            modelId: "model-v2",
            contextWindowTokens: 100_000,
            maxOutputTokens: 4000,
            inputEstimator: { kind: "token-encoding", encoding: "o200k_base" },
        },
        thinkAdapter: new FakeAdapter(""),
        decideAdapter: adapter2,
        trajectoryStore,
    });
    bindingManager.publish(candidateBinding);

    // 释放 adapter1
    resolveAdapter1(blockResponse({ type: "text", format: "plain", text: "第一代挂起完成" }));

    const decision = await executePromise;
    assert.equal(decision.kind, "complete");
    assert.equal((decision as any).summary, "第一代挂起完成");
    assert.equal(adapter2.requests.length, 0); // adapter2 绝未被调用
});


{
    test(`读取参数错误在 工具调用中保留字段级安全反馈`, async () => {
        const adapter: LLMAdapter = {
            async generate() {
                const input = { command: "PRIVATE_INPUT_VALUE", timeoutMs: null, sandboxAccess: null };
                return blockResponse({ type: "tool_call", callId: "read-1", toolId: "read_file", argumentsJson: JSON.stringify(input) });
            },
        };
        await assert.rejects(createExecutor(adapter).execute({
            goal: createTestGoal("run-read-feedback", { ...profile, toolIds: ["read_file"] }), workingMemory: currentWorkingMemory,
            authorizedTools: [createTestToolDefinition("read_file", objectInputSchema({
                path: { type: "string" },
            }), { description: "Read a file", isReadOnly: true })],
        }), (error: unknown) => {
            assert.ok(error instanceof ModelStageFeedbackError);
            assert.equal(error.feedback.origin, "tool_input");
            assert.ok(error.feedback.issues.some(issue => issue.code === "missing_field" && issue.path.at(-1) === "path" && /Supply/.test(issue.message)));
            assert.equal(JSON.stringify(error.feedback).includes("PRIVATE_INPUT_VALUE"), false);
            assert.ok(error.feedback.constraints?.some(text => /continue the original task/.test(text)));
            return true;
        });
    });
}

test("Runner 在读取请求纠错后继续取证，反馈和无效调用不进入 Conversation 或 Tool 执行", async () => {
    const store = new InMemoryGoalStore();
    const trajectoryStore = createInMemoryTrajectoryStore();
    const executed: string[] = [];
    const definitions: BoundToolDefinition[] = [
        createTestToolDefinition("bash", objectInputSchema({ command: { type: "string" } }), { description: "List files", isReadOnly: true }),
        createTestToolDefinition("read_file", objectInputSchema({ path: { type: "string" } }), { description: "Read a file", isReadOnly: true }),
    ];
    const registry = new InMemoryToolRegistry(definitions.map(definition => createTestToolRegistration({
        definition, replayPolicy: "safe", validate: () => ({ ok: true }),
        async execute({ input }: any) {
            executed.push(definition.id);
            assert.deepEqual(input, definition.id === "bash" ? { command: "ls -la" } : { path: "AGENTS.md" });
            return { kind: "success", output: { text: definition.id === "bash" ? "AGENTS.md" : "Read source and report evidence." }, summary: "Observed" };
        },
    })));
    const requests: LLMRequest[] = [];
    const adapter: LLMAdapter = {
        async generate(request) {
            requests.push(request);
            const call = (toolId: string, args: unknown): LLMResponse => (blockResponse({ type: "tool_call", callId: `call-${requests.length}`, toolId, argumentsJson: JSON.stringify(args) }));
            if (requests.length === 1) return call("bash", { command: "ls -la" });
            if (requests.length === 2) return call("read_file", { command: "" });
            if (requests.length === 3) {
                const feedback = request.messages.find(message => readModelMessageText(message).includes('"source":"runtime_feedback"'));
                assert.ok(feedback);
                assert.match(readModelMessageText(feedback), /missing_field/);
                assert.match(readModelMessageText(feedback), /continue the original task/);
                assert.deepEqual(executed, ["bash"]);
                return call("read_file", { path: "AGENTS.md" });
            }
            if (requests.length === 5) {
                throw new Error("final completion must not make another model call");
            }
            assert.equal(requests.length, 4);
            return blockResponse({ type: "text", format: "plain", text: "The rules require source inspection and evidence." });
        },
    };
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, ...currentProtocols, id: goalId, runId: "run-repair-read", intent: "Evaluate repository rules", promptBundleVersion: 1,
        profile: { ...profile, toolIds: definitions.map(tool => tool.id) } });
    const initial = {
        ...created,
        state: {
            ...created.state,
            run: {
                ...created.state.run,
                exposedToolIds: definitions.map((tool) => tool.id),
                currentStage: {
                    stageId: "stage-1",
                    revision: 1,
                    status: "executing" as const,
                    target: "Evaluate repository rules",
                    acceptanceCriteria: ["Rule evaluated"],
                },
            },
        },
    };
    await store.save(initial);
    const runner = new Runner({ store, trajectoryStore, executor: createExecutor(adapter), toolRegistry: registry });
    const result = await runner.run({ goalId, runId: "run-repair-read" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed", JSON.stringify({ state: result.state, calls: requests.length, executed }));
    assert.equal(requests.length, 4);
    assert.deepEqual(executed, ["bash", "read_file"]);
    const messages = (await store.restore(goalId))!.state.messages;
    assert.equal(messages.some(message => /runtime_feedback|invalid-read|__lazygoal_null__/.test(readModelMessageText(message))), false);
    const events = await trajectoryStore.read({ goalId, runId: "run-repair-read" });
    assert.equal(events.filter(event => event.payload.type === "model_repair_feedback_recorded").length, 1);
    assert.equal(events.filter(event => event.payload.type === "tool_started").length, 2);
});

{
    test(`Decide treats a normal text response as the completed Run answer`, async () => {
        const adapter: LLMAdapter = { async generate() {
            return blockResponse({ type: "text", format: "json", text: '{"result":{"kind":"complete","summary":"done","completionEvidence":[],"memoryPatch":null}}' });
        } };
        const jsonLike = await createExecutor(adapter).decide({ goal: createTestGoal(), authorizedTools: [], workingMemory: currentWorkingMemory, thinkHistory: [] });
        assert.equal(jsonLike.kind, "decision");
        assert.equal(jsonLike.kind === "decision" && jsonLike.decision.kind, "complete");

        const traceAdapter: LLMAdapter = { async generate() {
            return blockResponse({ type: "text", format: "plain", text: 'I need to read the workspace.\n{"result":{"kind":"tool_call","action":{"toolId":"read_file","input":{"path":"README.md"}}}}' });
        } };
        const traceShaped = await createExecutor(traceAdapter).decide({ goal: createTestGoal(), authorizedTools: [], workingMemory: currentWorkingMemory, thinkHistory: [] });
        assert.equal(traceShaped.kind, "decision");
        assert.equal(traceShaped.kind === "decision" && traceShaped.decision.kind, "complete");
    });

    test(`Decide accepts multiple calls as an ordered batch preserving callId order`, async () => {
        const adapter: LLMAdapter = { async generate() {
            return blockResponse(...([1, 2, 3].map(i => ({ callId: `call-${i}`, toolId: "read_file", argumentsJson: JSON.stringify({ path: `file-${i}.md` }) }))).map(call => ({ type: "tool_call" as const, ...call })));
        } };
        const result = await createExecutor(adapter).decide({
            goal: createTestGoal("run-batch-order", { ...profile, toolIds: ["read_file"] }),
            workingMemory: currentWorkingMemory,
            thinkHistory: [],
            authorizedTools: [createTestToolDefinition("read_file", objectInputSchema({
                path: { type: "string" },
            }), { description: "Read a file", isReadOnly: true })],
        });
        assert.equal(result.kind, "batch");
        assert.equal(result.kind === "batch" && result.decisions.length, 3);
        assert.deepEqual(
            result.kind === "batch" ? result.decisions.map(decision => decision.kind === "tool_call" ? decision.action.input : undefined) : [],
            [{ path: "file-1.md" }, { path: "file-2.md" }, { path: "file-3.md" }],
        );
    });

    test(`Decide ignores accompanying text and decodes only a declared control call`, async () => {
        const adapter: LLMAdapter = { async generate() {
            return blockResponse(
                { type: "text", format: "plain", text: 'not JSON or a decision' },
                { type: "tool_call", callId: "trace-valid", toolId: "system_wait_for_input", argumentsJson: '{"reason":"Declared result","memoryPatch":null}' },
            );
        } };
        const result = await createExecutor(adapter).execute({ goal: createTestGoal(), authorizedTools: [], workingMemory: currentWorkingMemory });
        assert.equal(result.kind, "wait");
        assert.equal(result.kind === "wait" && result.reason, "Declared result");
    });
}

test("invalid wait memory patch retains field feedback in the tool protocol", async () => {
    const adapter: LLMAdapter = { async generate() {
        return blockResponse({ type: "tool_call", callId: "bad-patch", toolId: "system_wait_for_input", argumentsJson: '{"reason":"done","memoryPatch":"__lazygoal_null__"}' });
    } };
    await assert.rejects(createExecutor(adapter).execute({ goal: createTestGoal(), authorizedTools: [], workingMemory: currentWorkingMemory }), (error: unknown) => {
        assert.ok(error instanceof ModelStageFeedbackError);
        assert.ok(error.feedback.issues.some(issue => issue.path.join(".") === "result.memoryPatch"));
        return true;
    });
});

{
    test(`Decide maps zero-tool plain text to a final answer`, async () => {
        const adapter: LLMAdapter = { async generate() {
            return blockResponse({ type: "text", format: "plain", text: "我已看完目录结构，先说明我的判断，再决定下一步。" });
        } };
        const result = await createExecutor(adapter).decide({ goal: createTestGoal(), authorizedTools: [], workingMemory: currentWorkingMemory, thinkHistory: [] });
        assert.equal(result.kind, "decision");
        assert.equal(result.kind === "decision" && result.decision.kind, "complete");
        assert.equal(result.kind === "decision" && result.decision.kind === "complete" && result.decision.summary, "我已看完目录结构，先说明我的判断，再决定下一步。");
    });

    test(`Decide classifies empty or reasoning-only output as no usable result`, async () => {
        const adapter: LLMAdapter = { async generate() {
            return blockResponse({ type: "reasoning", text: "only thinking, no answer" });
        } };
        await assert.rejects(createExecutor(adapter).decide({ goal: createTestGoal(), authorizedTools: [], workingMemory: currentWorkingMemory, thinkHistory: [] }), (error: unknown) => {
            assert.ok(error instanceof ModelStageFeedbackError);
            assert.equal(error.feedback.origin, "output_contract");
            assert.equal(error.feedback.issues[0]?.code, "no_usable_result");
            return true;
        });
    });
}

test("Runner 把零工具普通正文流式提交为最终答复并结束 Run", async () => {
    const store = new InMemoryGoalStore();
    const trajectoryStore = createInMemoryTrajectoryStore();
    const executed: string[] = [];
    const definitions: BoundToolDefinition[] = [
        createTestToolDefinition("bash", objectInputSchema({ command: { type: "string" } }), { description: "List files", isReadOnly: true }),
    ];
    const registry = new InMemoryToolRegistry(definitions.map(definition => createTestToolRegistration({
        definition, replayPolicy: "safe", validate: () => ({ ok: true }),
        async execute() { executed.push(definition.id); return { kind: "success", output: { text: "ok" }, summary: "Observed" }; },
    })));
    const requests: LLMRequest[] = [];
    const adapter: LLMAdapter = {
        async generate(request) {
            requests.push(request);
            return blockResponse({ type: "text", format: "plain", text: `我先说明判断，这是第 ${requests.length} 次只说话。` });
        },
    };
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, ...currentProtocols, id: goalId, runId: "run-assistant-text", intent: "Explain the workspace", promptBundleVersion: 1,
        profile: { ...profile, toolIds: ["bash"] } });
    await store.save(created);
    const runner = new Runner({ store, trajectoryStore, executor: createExecutor(adapter), toolRegistry: registry });
    const result = await runner.run({ goalId, runId: "run-assistant-text" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    assert.deepEqual(executed, [], "零调用正文不得触发工具执行");
    assert.equal(result.state.stepCount, 1, "普通正文终答结算一个 Step");
    const messages = (await store.restore(goalId))!.state.messages;
    const committed = messages.filter(message => message.role === "assistant" && message.purpose === "answer" && readModelMessageText(message).startsWith("我先说明判断"));
    assert.equal(committed.length, 1, "正常结束的普通正文应保存为单条答复");
    const events = await trajectoryStore.read({ goalId, runId: "run-assistant-text" });
    const feedback = events.filter(event => event.payload.type === "model_repair_feedback_recorded");
    assert.equal(feedback.length, 0, "普通正文终答不应被当作零调用错误修复");
});

test("Runner 执行 Think 后接受普通正文终答", async () => {
    const store = new InMemoryGoalStore();
    const trajectoryStore = createInMemoryTrajectoryStore();
    const registry = new InMemoryToolRegistry([createTestToolRegistration({
        definition: createTestToolDefinition("read_file", objectInputSchema({ path: { type: "string" } }), {
            description: "Read a file", isReadOnly: true }),
        replayPolicy: "safe", validate: () => ({ ok: true }),
        async execute() { return { kind: "success", output: { text: "ok" }, summary: "Observed" }; },
    })]);
    const requests: LLMRequest[] = [];
    const adapter: LLMAdapter = {
        async generate(request) {
            requests.push(request);
            if (requests.length === 1) {
                return blockResponse({ type: "tool_call", callId: "think-1", toolId: "system_request_think", argumentsJson: JSON.stringify({ goal: "比较两种修复方案" }) });
            }
            return blockResponse({ type: "text", format: "plain", text: "检查完成，以下是结果。" });
        },
    };
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, ...currentProtocols, id: goalId, runId: "run-think-reset", intent: "Explain the workspace", promptBundleVersion: 1,
        profile: { ...profile, toolIds: ["read_file"] } });
    await store.save(created);
    const runner = new Runner({ store, trajectoryStore, executor: createExecutor(adapter), toolRegistry: registry });
    const result = await runner.run({ goalId, runId: "run-think-reset" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    assert.equal(requests.length, 3);
    const events = await trajectoryStore.read({ goalId, runId: "run-think-reset" });
    assert.equal(events.filter(event => event.payload.type === "think_requested").length, 1);
});

test("Runner 按模型返回顺序执行多调用批次，各计一次 Step 且 Observation 独立归属", async () => {
    const store = new InMemoryGoalStore();
    const trajectoryStore = createInMemoryTrajectoryStore();
    const executed: string[] = [];
    const registry = new InMemoryToolRegistry(["a.md", "b.md", "c.md"].map(name => createTestToolRegistration({
        definition: createTestToolDefinition(`read_${name[0]}`, objectInputSchema({ path: { type: "string" } }), {
            description: `Read ${name}`, isReadOnly: true }),
        replayPolicy: "safe", validate: () => ({ ok: true }),
        async execute({ input }: any) {
            executed.push((input as { path: string }).path);
            return { kind: "success", output: { text: `content of ${(input as { path: string }).path}` }, summary: "Observed" };
        },
    })));
    const requests: LLMRequest[] = [];
    const adapter: LLMAdapter = {
        async generate(request) {
            requests.push(request);
            if (requests.length === 1) {
                return blockResponse(
                    { type: "tool_call", callId: "call-a", toolId: "read_a", argumentsJson: '{"path":"a.md"}' },
                    { type: "tool_call", callId: "call-b", toolId: "read_b", argumentsJson: '{"path":"b.md"}' },
                    { type: "tool_call", callId: "call-c", toolId: "read_c", argumentsJson: '{"path":"c.md"}' },
                );
            }
            return blockResponse({ type: "text", format: "plain", text: "已完成全部读取。" });
        },
    };
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, ...currentProtocols, id: goalId, runId: "run-batch-order", intent: "Read three files", promptBundleVersion: 1,
        profile: { ...profile, toolIds: ["read_a", "read_b", "read_c"] } });
    await store.save({
        ...created,
        state: {
            ...created.state,
            run: {
                ...created.state.run,
                exposedToolIds: ["read_a", "read_b", "read_c"],
                currentStage: {
                    stageId: "stage-1",
                    revision: 1,
                    status: "executing" as const,
                    target: "Read three files",
                    acceptanceCriteria: ["All three files read"],
                },
            },
        },
    });
    const runner = new Runner({ store, trajectoryStore, executor: createExecutor(adapter), toolRegistry: registry });
    const result = await runner.run({ goalId, runId: "run-batch-order" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    // 工具批次执行后，普通正文响应结束 Run。
    assert.equal(result.state.status, "completed");
    assert.deepEqual(executed, ["a.md", "b.md", "c.md"], "必须按模型返回顺序执行");
    assert.equal(result.state.stepCount, 4, "三个 Action 和最终答复各计一次 Step");
    const events = await trajectoryStore.read({ goalId, runId: "run-batch-order" });
    const observations = events.filter(event => event.payload.type === "observation_recorded");
    assert.equal(observations.length, 3);
    assert.deepEqual(
        observations.map(event => event.payload.type === "observation_recorded"
            && event.payload.observation.kind === "success"
            ? (event.payload.observation.output as { text: string }).text : ""),
        ["content of a.md", "content of b.md", "content of c.md"],
        "每个 Action 的 Observation 必须独立归属",
    );
});

test("Runner 顺序执行两调用批次后回到模型并正常终止", async () => {
    const store = new InMemoryGoalStore();
    const trajectoryStore = createInMemoryTrajectoryStore();
    const executed: string[] = [];
    const registry = new InMemoryToolRegistry(["read_a", "read_b"].map(id => createTestToolRegistration({
        definition: createTestToolDefinition(id, objectInputSchema({ path: { type: "string" } }), {
            description: id, isReadOnly: true }),
        replayPolicy: "safe", validate: () => ({ ok: true }),
        async execute({ input }: any) { executed.push((input as { path: string }).path); return { kind: "success", output: { text: "ok" }, summary: "Observed" }; },
    })));
    const requests: LLMRequest[] = [];
    const adapter: LLMAdapter = {
        async generate() {
            requests.push({ messages: [] });
            // 只在对第一次请求返回批次，之后返回普通文本，验证批次结束后不再自增循环。
            return requests.length === 1
                ? blockResponse(
                    { type: "tool_call", callId: "call-a", toolId: "read_a", argumentsJson: '{"path":"a.md"}' },
                    { type: "tool_call", callId: "call-b", toolId: "read_b", argumentsJson: '{"path":"b.md"}' },
                )
                : blockResponse({ type: "text", format: "plain", text: "批次已完成。" });
        },
    };
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, ...currentProtocols, id: goalId, runId: "run-batch-two", intent: "Read two files", promptBundleVersion: 1,
        profile: { ...profile, toolIds: ["read_a", "read_b"] } });
    await store.save({
        ...created,
        state: { ...created.state, run: { ...created.state.run,
            exposedToolIds: ["read_a", "read_b"],
            currentStage: { stageId: "stage-1", revision: 1, status: "executing" as const, target: "Read two files", acceptanceCriteria: ["done"] } } },
    });
    const runner = new Runner({ store, trajectoryStore, executor: createExecutor(adapter), toolRegistry: registry });
    const result = await runner.run({ goalId, runId: "run-batch-two" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(executed, ["a.md", "b.md"]);
    assert.equal(result.state.stepCount, 3);
});

test("OpenAI-compatible Decide executes a multi-call response in order and preserves tool call history", async () => {
    const store = new InMemoryGoalStore();
    const trajectoryStore = createInMemoryTrajectoryStore();
    const executed: string[] = [];
    const runProfile: AgentProfile = { ...profile, toolIds: ["read_a", "read_b"] };
    const registry = new InMemoryToolRegistry(["read_a", "read_b"].map(id => createTestToolRegistration({
        definition: createTestToolDefinition(id, objectInputSchema({ path: { type: "string" } }), { description: id, isReadOnly: true }),
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute({ input }: any) {
            executed.push(input.path);
            return { kind: "success", output: { text: input.path }, summary: "Observed" };
        },
    })));
    const identity = {
        provider: "openai-compatible" as const,
        endpoint: "https://gateway.example/v1",
        model: "model",
        protocol: "openai-chat" as const,
    };
    const requests: LLMRequest[] = [];
    const adapter: LLMAdapter = {
        nativeConversationIdentity: identity,
        async generate(request) {
            requests.push(request);
            const response = requests.length === 1
                ? blockResponse(
                    { type: "tool_call", callId: "call-a", toolId: "read_a", argumentsJson: '{"path":"a.md"}' },
                    { type: "tool_call", callId: "call-b", toolId: "read_b", argumentsJson: '{"path":"b.md"}' },
                )
                : requests.length === 2
                        ? blockResponse({ type: "tool_call", callId: "call-invalid", toolId: "read_a", argumentsJson: "{}" })
                        : blockResponse({ type: "tool_call", callId: "wait-1", toolId: "system_wait_for_input", argumentsJson: '{"reason":"等待外部信息"}' });
            return { ...response, continuation: { identity } };
        },
    };
    const created = createTestGoal("run-openai-multiple-calls", runProfile);
    await store.save({
        ...created,
        state: {
            ...created.state,
            run: {
                ...created.state.run,
                currentStage: {
                    stageId: "stage-1",
                    revision: 1,
                    status: "executing",
                    target: "Read both files",
                    acceptanceCriteria: ["Both files have been read"],
                },
            },
        },
    });
    const executor = new LLMStepExecutor({
        adapter,
        renderer,
        contextCompactor,
        trajectoryContextAssembler: new TrajectoryModelContextAssembler({
            trajectoryStore,
            policy: createDefaultModelContextBudgetPolicy(),
        }),
    });
    const runner = new Runner({ store, trajectoryStore, executor, toolRegistry: registry });
    const result = await runner.run({ goalId, runId: "run-openai-multiple-calls" });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "waiting");
    assert.deepEqual(executed, ["a.md", "b.md"]);
    assert.equal(requests.length, 3);
    assert.equal(requests[0]?.toolChoice, "auto");
    assert.equal(requests[1]?.toolChoice, "auto");
    assert.equal(requests[2]?.toolChoice, "auto");
    const batchMessage = requests[1]?.messages.find(message => message.role === "assistant"
        && readModelToolCalls(message).some(call => call.callId === "call-a"));
    assert.ok(batchMessage?.role === "assistant");
    assert.deepEqual(readModelToolCalls(batchMessage).map(call => call.callId), ["call-a", "call-b"]);
    assert.deepEqual(requests[1]?.messages.flatMap(message => message.role === "tool"
        ? [[message.callId, JSON.parse(message.content).observation.output.value.text]]
        : []), [["call-a", "a.md"], ["call-b", "b.md"]]);
    assert.equal(requests[2]?.messages.some(message => message.role === "assistant"
        && readModelToolCalls(message).some(call => call.callId === "call-invalid")), false);
    const parseFeedback = (request: LLMRequest | undefined, code: string) => request?.messages
        .filter((message): message is Extract<typeof message, { readonly role: "user" }> => message.role === "user")
        .map(message => {
            try { return JSON.parse(message.content) as { readonly source?: string; readonly issues?: readonly { readonly code: string }[] }; }
            catch { return undefined; }
        })
        .find(message => message?.source === "runtime_feedback" && message.issues?.some(issue => issue.code === code));
    assert.ok(parseFeedback(requests[2], "missing_field"));
});

test("Runner 在批次中途需要审批时停止后续执行并保留已执行结果与剩余队列", async () => {
    const store = new InMemoryGoalStore();
    const trajectoryStore = createInMemoryTrajectoryStore();
    const executed: string[] = [];
    const definitions: BoundToolDefinition[] = [
        createTestToolDefinition("read_a", objectInputSchema({ path: { type: "string" } }), { description: "Read a", isReadOnly: true }),
        createTestToolDefinition("write_b", objectInputSchema({ path: { type: "string" } }), { description: "Write b", isReadOnly: false }),
        createTestToolDefinition("read_c", objectInputSchema({ path: { type: "string" } }), { description: "Read c", isReadOnly: true }),
    ];
    const registry = new InMemoryToolRegistry(definitions.map(definition => createTestToolRegistration({
        definition, replayPolicy: "safe", validate: () => ({ ok: true }),
        ...(definition.id === "write_b" ? { resolveSandboxAccess: () => ({ files: [{ path: ".git/index", access: "write" as const, kind: "file" as const, purpose: "审批覆盖一次越界写入" }] }) } : {}),
        async execute({ input }: any) { executed.push((input as { path: string }).path); return { kind: "success", output: { text: "ok" }, summary: "Observed" }; },
    })));
    const requests: LLMRequest[] = [];
    const adapter: LLMAdapter = {
        async generate() {
            requests.push({ messages: [] });
            // 仅第一次请求返回批次；后续返回文本，避免用恒定桩制造无限批次。
            return requests.length === 1
                ? blockResponse(
                    { type: "tool_call", callId: "call-a", toolId: "read_a", argumentsJson: '{"path":"a.md"}' },
                    { type: "tool_call", callId: "call-b", toolId: "write_b", argumentsJson: '{"path":"b.md"}' },
                    { type: "tool_call", callId: "call-c", toolId: "read_c", argumentsJson: '{"path":"c.md"}' },
                )
                : blockResponse({ type: "text", format: "plain", text: "等待审批。" });
        },
    };
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, ...currentProtocols, id: goalId, runId: "run-batch-approval", intent: "Read and write", promptBundleVersion: 1,
        profile: { ...profile, toolIds: ["read_a", "write_b", "read_c"] } });
    await store.save({
        ...created,
        state: { ...created.state, run: { ...created.state.run,
            exposedToolIds: ["read_a", "write_b", "read_c"],
            currentStage: { stageId: "stage-1", revision: 1, status: "executing" as const, target: "Read and write", acceptanceCriteria: ["done"] } } },
    });
    const runner = new Runner({
        store, trajectoryStore, workspaceRoot: tmpdir(), executor: createExecutor(adapter), toolRegistry: registry,
    });
    const result = await runner.run({ goalId, runId: "run-batch-approval" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const restored = (await store.restore(goalId))!;
    assert.equal(result.state.status, "waiting", JSON.stringify({ status: result.state.status, executed, pending: restored.state.run.pendingAction?.action.actionId }));
    assert.deepEqual(executed, ["a.md"], "等待前只执行第一个 Action，后续不得执行");
    assert.equal(restored.state.run.pendingAction?.action.actionId, "call-b");
    assert.deepEqual(restored.state.run.pendingActionBatch?.remaining.map(call => call.actionId), ["call-c"], "未执行的后续 Action 必须保留在批次队列中");
});

test("Runner 拒绝重放已提交结果的 Action，并在有界尝试后终止", async () => {
    const store = new InMemoryGoalStore();
    const trajectoryStore = createInMemoryTrajectoryStore();
    const executed: string[] = [];
    const registry = new InMemoryToolRegistry(["read_a", "read_b"].map(id => createTestToolRegistration({
        definition: createTestToolDefinition(id, objectInputSchema({ path: { type: "string" } }), {
            description: id, isReadOnly: true }),
        replayPolicy: "safe", validate: () => ({ ok: true }),
        async execute({ input }: any) { executed.push(`${id}:${(input as { path: string }).path}`); return { kind: "success", output: { text: "ok" }, summary: "Observed" }; },
    })));
    const requests: LLMRequest[] = [];
    const adapter: LLMAdapter = {
        async generate() {
            requests.push({ messages: [] });
            // 恒定返回同一批次：第一批执行后再次提交相同 actionId 必须被拒绝，而不是重放。
            return blockResponse(
                { type: "tool_call", callId: "call-a", toolId: "read_a", argumentsJson: '{"path":"a.md"}' },
                { type: "tool_call", callId: "call-b", toolId: "read_b", argumentsJson: '{"path":"b.md"}' },
            );
        },
    };
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, ...currentProtocols, id: goalId, runId: "run-batch-replay", intent: "Read twice", promptBundleVersion: 1,
        profile: { ...profile, toolIds: ["read_a", "read_b"] } });
    await store.save({
        ...created,
        state: { ...created.state, run: { ...created.state.run,
            exposedToolIds: ["read_a", "read_b"],
            currentStage: { stageId: "stage-1", revision: 1, status: "executing" as const, target: "Read twice", acceptanceCriteria: ["done"] } } },
    });
    const runner = new Runner({ store, trajectoryStore, executor: createExecutor(adapter), toolRegistry: registry });
    const result = await runner.run({ goalId, runId: "run-batch-replay" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(executed, ["read_a:a.md", "read_b:b.md"], "每次 Action 只允许执行一次，不得重放");
    const events = await trajectoryStore.read({ goalId, runId: "run-batch-replay" });
    const repairs = events.filter(event => event.payload.type === "model_repair_feedback_recorded");
    assert.equal(repairs.length, 3, "重复提交必须被有界拒绝（三次尝试），而不是执行");
    assert.equal(result.state.status, "failed");
});

test("Runner 在批次执行中被取消时不再启动后续 Action", async () => {
    const store = new InMemoryGoalStore();
    const trajectoryStore = createInMemoryTrajectoryStore();
    const controller = new AbortController();
    const executed: string[] = [];
    const registry = new InMemoryToolRegistry(["read_a", "read_b"].map(id => createTestToolRegistration({
        definition: createTestToolDefinition(id, objectInputSchema({ path: { type: "string" } }), {
            description: id, isReadOnly: true }),
        replayPolicy: "safe", validate: () => ({ ok: true }),
        async execute({ input }: any) {
            executed.push((input as { path: string }).path);
            // 第一个 Action 执行期间取消：后续 Action 与后续模型调用都不得开始。
            if (executed.length === 1) controller.abort();
            return { kind: "success", output: { text: "ok" }, summary: "Observed" };
        },
    })));
    const adapter: LLMAdapter = {
        async generate() {
            return blockResponse(
                { type: "tool_call", callId: "call-a", toolId: "read_a", argumentsJson: '{"path":"a.md"}' },
                { type: "tool_call", callId: "call-b", toolId: "read_b", argumentsJson: '{"path":"b.md"}' },
            );
        },
    };
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, ...currentProtocols, id: goalId, runId: "run-batch-cancel", intent: "Read two files", promptBundleVersion: 1,
        profile: { ...profile, toolIds: ["read_a", "read_b"] } });
    await store.save({
        ...created,
        state: { ...created.state, run: { ...created.state.run,
            exposedToolIds: ["read_a", "read_b"],
            currentStage: { stageId: "stage-1", revision: 1, status: "executing" as const, target: "Read two files", acceptanceCriteria: ["done"] } } },
    });
    const runner = new Runner({ store, trajectoryStore, executor: createExecutor(adapter), toolRegistry: registry });
    const outcome = await runner.run({ goalId, runId: "run-batch-cancel" }, {}, { signal: controller.signal })
        .then(() => "returned", (error: unknown) => error);
    assert.deepEqual(executed, ["a.md"], "取消后不得启动后续 Action");
    assert.equal(outcome === "returned" || outcome instanceof Error, true);
    // 取消不终止 Run：停在最后一次提交边界，保持可恢复（R6-1）。
    const restored = (await store.restore(goalId))!;
    assert.equal(restored.state.run.status, "running");
    assert.equal(restored.state.run.pendingAction?.action.actionId, "call-a", "取消点仍是已暂存且未完成的 Action");
    assert.deepEqual(restored.state.run.pendingActionBatch?.remaining.map(call => call.actionId), ["call-b"],
        "未启动的 Action 必须保留在批次队列中，未被视为已完成");
});

test("Trajectory 记录多调用批次事实，可与单调用、零调用区分", async () => {
    const store = new InMemoryGoalStore();
    const trajectoryStore = createInMemoryTrajectoryStore();
    const registry = new InMemoryToolRegistry(["read_a", "read_b"].map(id => createTestToolRegistration({
        definition: createTestToolDefinition(id, objectInputSchema({ path: { type: "string" } }), {
            description: id, isReadOnly: true }),
        replayPolicy: "safe", validate: () => ({ ok: true }),
        async execute() { return { kind: "success", output: { text: "ok" }, summary: "Observed" }; },
    })));
    const requests: LLMRequest[] = [];
    const adapter: LLMAdapter = {
        async generate() {
            requests.push({ messages: [] });
            return requests.length === 1
                ? blockResponse(
                    { type: "tool_call", callId: "call-a", toolId: "read_a", argumentsJson: '{"path":"a.md"}' },
                    { type: "tool_call", callId: "call-b", toolId: "read_b", argumentsJson: '{"path":"b.md"}' },
                )
                : blockResponse({ type: "text", format: "plain", text: "只有文本，没有工具调用。" });
        },
    };
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, ...currentProtocols, id: goalId, runId: "run-batch-event", intent: "Read two files", promptBundleVersion: 1,
        profile: { ...profile, toolIds: ["read_a", "read_b"] } });
    await store.save({
        ...created,
        state: { ...created.state, run: { ...created.state.run,
            exposedToolIds: ["read_a", "read_b"],
            currentStage: { stageId: "stage-1", revision: 1, status: "executing" as const, target: "Read two files", acceptanceCriteria: ["done"] } } },
    });
    const runner = new Runner({ store, trajectoryStore, executor: createExecutor(adapter), toolRegistry: registry });
    const result = await runner.run({ goalId, runId: "run-batch-event" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const events = await trajectoryStore.read({ goalId, runId: "run-batch-event" });
    const batches = events.filter(event => event.payload.type === "decide_batch_accepted");
    assert.equal(batches.length, 1, "一次多调用模型响应必须记录一次批次事实");
    const payload = batches[0]!.payload;
    assert.equal(payload.type === "decide_batch_accepted" && payload.callIds.join(","), "call-a,call-b", "批次事实必须保留模型返回顺序");
    assert.equal(payload.type === "decide_batch_accepted" && payload.remainingCount, 1);
    // 三类事实可区分：批次事实、零调用正文的 Assistant 消息、单调用不产生批次事实。
    assert.equal(events.filter(event => event.eventType === "action_staged").length, 2);
    const messages = (await store.restore(goalId))!.state.messages;
    assert.equal(messages.some(message => message.role === "assistant" && message.content.includes("只有文本")), true,
        "零调用正文必须作为 Assistant 消息可见");
});


test("阶段请求在进入适配器前准入，并在成功、流式与失败时记录耗时", async () => {
    const events: string[] = [];
    const meter = {
        admit: async () => { events.push("admit"); },
        recordDuration: (durationMs: number) => { assert.ok(durationMs >= 0); events.push("duration"); },
    };
    const input = {
        goal: createTestGoal("run-request-meter"),
        authorizedTools: [],
        workingMemory: currentWorkingMemory,
        thinkHistory: [],
        modelRequestMeter: meter,
    };
    const generateAdapter: LLMAdapter = {
        async generate() {
            events.push("generate");
            return textResponse("generate done");
        },
    };
    const generated = await createExecutor(generateAdapter).decide(input);
    assert.equal(generated.kind, "decision");
    assert.deepEqual(events, ["admit", "generate", "duration"]);

    events.length = 0;
    const streamEvents: string[] = [];
    const streamingAdapter: LLMAdapter = {
        async generate(): Promise<LLMResponse> {
            throw new Error("stream adapter should not call generate");
        },
        async *stream() {
            streamEvents.push("stream");
            yield { kind: "started" as const };
            yield { kind: "content_block_started" as const, index: 0, blockType: "text" as const, delivery: "incremental" as const, format: "plain" as const };
            yield { kind: "content_block_delta" as const, index: 0, deltaKind: "text" as const, delta: "stream done" };
            yield { kind: "content_block_completed" as const, delivery: "incremental" as const, block: { index: 0, type: "text" as const, format: "plain" as const, text: "stream done" } };
            yield { kind: "completed" as const, response: blockResponse({ type: "text", format: "plain", text: "stream done" }) };
        },
    };
    const streamed = await createExecutor(streamingAdapter).decide({
        ...input,
        modelRequestMeter: {
            admit: async () => { events.push("admit"); },
            recordDuration: meter.recordDuration,
        },
    });
    assert.equal(streamed.kind, "decision");
    assert.deepEqual(streamEvents, ["stream"]);
    assert.deepEqual(events, ["admit", "duration"]);

    events.length = 0;
    const failingAdapter: LLMAdapter = {
        async generate() {
            events.push("generate-error");
            throw new Error("adapter exploded");
        },
    };
    await assert.rejects(
        createExecutor(failingAdapter).decide({
            ...input,
            modelRequestMeter: {
                admit: async () => { events.push("admit"); },
                recordDuration: meter.recordDuration,
            },
        }),
        /adapter exploded/,
    );
    assert.deepEqual(events, ["admit", "generate-error", "duration"]);
});

test("预算准入拒绝时不调用适配器且不记录请求耗时", async () => {
    let adapterCalls = 0;
    let durations = 0;
    const adapter: LLMAdapter = {
        async generate() {
            adapterCalls += 1;
            return textResponse("unexpected");
        },
    };
    await assert.rejects(
        createExecutor(adapter).decide({
            goal: createTestGoal("run-meter-rejected"),
            authorizedTools: [],
            workingMemory: currentWorkingMemory,
            thinkHistory: [],
            modelRequestMeter: {
                admit: async () => { throw new Error("budget exhausted"); },
                recordDuration: () => { durations += 1; },
            },
        }),
        /budget exhausted/,
    );
    assert.equal(adapterCalls, 0);
    assert.equal(durations, 0);
});

test("admitRequest 的请求期限只中止当次调用并保留推理档位与输出上限", async () => {
    const original = createTestGoal("run-request-deadline");
    const goal = {
        ...original,
        state: {
            ...original.state,
            modelSelection: {
                ...original.state.modelSelection!,
                reasoningEffort: "max" as const,
                reasoningEfforts: ["low", "high", "max"] as const,
                maxOutputTokens: 2_048,
            },
        },
    };
    const events: string[] = [];
    let observedRequest: LLMRequest | undefined;
    const adapter: LLMAdapter = {
        async generate(request, control): Promise<LLMResponse> {
            observedRequest = request;
            events.push("generate");
            return new Promise((_resolve, reject) => {
                const signal = control?.signal;
                assert.ok(signal);
                signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
            });
        },
    };
    await assert.rejects(
        createExecutor(adapter).decide({
            goal,
            authorizedTools: [],
            workingMemory: currentWorkingMemory,
            thinkHistory: [],
            modelRequestMeter: {
                admit: async () => { events.push("admit"); },
                recordDuration: (durationMs) => { assert.ok(durationMs >= 0); events.push("duration"); },
                admitRequest: async () => { events.push("grant"); return { deadlineMs: 20 }; },
            },
        }),
        (error: unknown) => error instanceof ModelRequestDeadlineError,
    );
    assert.deepEqual(events, ["grant", "generate", "duration"]);
    assert.equal(observedRequest?.reasoningEffort, "max");
    assert.equal(observedRequest?.maxOutputTokens, 2_048);
});

test("admitRequest 拒绝时不调用适配器也不记录耗时", async () => {
    let adapterCalls = 0;
    let durations = 0;
    const adapter: LLMAdapter = {
        async generate() {
            adapterCalls += 1;
            return textResponse("unexpected");
        },
    };
    await assert.rejects(
        createExecutor(adapter).decide({
            goal: createTestGoal("run-request-denied"),
            authorizedTools: [],
            workingMemory: currentWorkingMemory,
            thinkHistory: [],
            modelRequestMeter: {
                admit: async () => { throw new Error("legacy admit should not run"); },
                recordDuration: () => { durations += 1; },
                admitRequest: async () => { throw new Error("request budget denied"); },
            },
        }),
        /request budget denied/u,
    );
    assert.equal(adapterCalls, 0);
    assert.equal(durations, 0);
});

test("Decide 与 Think 始终使用所选推理档位，未配置时省略字段", async () => {
    const original = createTestGoal("session-effort");
    class RecordingTextAdapter implements LLMAdapter {
        readonly requests: LLMRequest[] = [];
        async generate(request: LLMRequest): Promise<LLMResponse> {
            this.requests.push(request);
            return textResponse("done");
        }
    }
    for (const effort of ["max", undefined] as const) {
        const modelSelection = {
            ...original.state.modelSelection!,
            ...(effort === undefined ? {} : { reasoningEffort: effort }),
            reasoningEfforts: ["low", "high", "max"] as const,
        };
        const goal = { ...original, state: { ...original.state, modelSelection } };
        const adapter = new RecordingTextAdapter();
        const executor = createExecutor(adapter);
        const input = { goal, authorizedTools: [], workingMemory: currentWorkingMemory, thinkHistory: [] };
        await executor.decide(input);
        await executor.think({ ...input, thinkGoal: "Check the plan" });
        assert.deepEqual(adapter.requests.map(request => request.reasoningEffort), [effort, effort]);
        if (effort === undefined) assert.equal("reasoningEffort" in adapter.requests[0]!, false);
    }
});

test("Decide 提前收尾与恢复简报不改变推理档位、输出上限或 Think 请求", async () => {
    const original = createTestGoal("run-finalization-guidance");
    const modelSelection = {
        ...original.state.modelSelection!,
        reasoningEffort: "max" as const,
        reasoningEfforts: ["low", "high", "max"] as const,
        maxOutputTokens: 2_048,
    };
    const goal = { ...original, state: { ...original.state, modelSelection } };
    const before = JSON.stringify(goal);
    const progress = {
        consecutiveReadOnlyTurns: 1,
        verification: "failed" as const,
    };
    const finalizationGuidance = {
        priority: "verify_and_preserve" as const,
        remainingTimeMs: 5_000,
        estimatedRemainingRequests: 1,
        deliverables: { requirement: "required" as const, status: "present" as const, count: 1, paths: ["src/app.ts"] },
        verification: {
            status: "failed" as const,
            unresolvedChecks: 1,
            unmetAcceptance: 1,
            unmetConditions: [{ label: "npm test", status: "failed" as const }],
        },
    };
    const resumeBriefing = {
        deliveryStatus: "partial" as const,
        outcome: "failed" as const,
        terminationReason: "time_limit_exceeded" as const,
        deliverables: { count: 1, paths: ["src/prior.ts"] },
        unmetAcceptance: { count: 1, items: [{ label: "npm test", status: "unverified" as const }] },
    };
    const adapter = new SequenceAdapter(["finished", "thought"]);
    const executor = createExecutor(adapter);
    const input = { goal, authorizedTools: [], workingMemory: currentWorkingMemory, thinkHistory: [] };
    await executor.decide({ ...input, progress, finalizationGuidance, resumeBriefing });
    await executor.think({ ...input, progress, finalizationGuidance, resumeBriefing, thinkGoal: "Check the remaining plan" });

    assert.equal(adapter.requests.length, 2);
    assert.deepEqual(adapter.requests.map(request => request.reasoningEffort), ["max", "max"]);
    assert.deepEqual(adapter.requests.map(request => request.maxOutputTokens), [2_048, 2_048]);
    const decideText = adapter.requests[0]!.messages.map(readModelMessageText).join("\n");
    assert.match(decideText, /verify_and_preserve/);
    assert.match(decideText, /src\/prior\.ts/);
    const control = JSON.parse(readModelMessageText(adapter.requests[0]!.messages.at(-1)!));
    assert.deepEqual(control.execution.finalization, finalizationGuidance);
    assert.deepEqual(control.execution.resume, resumeBriefing);
    const thinkText = adapter.requests[1]!.messages.map(readModelMessageText).join("\n");
    assert.equal(JSON.stringify(adapter.requests[1]).includes("verify_and_preserve"), false);
    assert.equal(thinkText.includes("src/prior.ts"), false);
    const thinkControl = JSON.parse(readModelMessageText(adapter.requests[1]!.messages.at(-1)!));
    assert.equal(thinkControl.progress, undefined);
    assert.equal(thinkControl.execution.finalization, undefined);
    assert.equal(thinkControl.execution.resume, undefined);
    assert.equal(JSON.stringify(goal), before);
});

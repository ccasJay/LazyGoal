import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
    classifyTrajectoryTail,
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    Runner,
    TrajectoryCheckpointCommitter,
    type AgentProfile,
    type Goal,
    type GoalMessage,
    type TrajectoryEvent,
    type TrajectoryEventDraft,
} from "../src/index";
import { JsonFileGoalStore, JsonFileTrajectoryStore } from "../../storage/src/index";
import { InMemoryToolRegistry, type BoundToolDefinition } from "../../tool-core/src/index";
import { createTestBinding, objectInputSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";
import {
    blockResponse,
    contentBlocks,
    type ContentBlockDraft,
} from "../../llm-core/test/response-fixtures";
import { createModelExecutionBinding, LLMStepExecutor } from "../../model-execution/src/index";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { DropOldestContextCompactor } from "../../context-budget/src/index";
import type { LLMAdapter, LLMRequest, LLMResponse } from "../../llm-core/src/index";
import type { NativeConversationIdentity } from "../../model-contracts/src/index";
import { currentProtocols, withDiscoveredProfileTools } from "./current-fixtures";

const identity: NativeConversationIdentity = {
    provider: "google",
    endpoint: "https://generativelanguage.googleapis.com/v1beta",
    model: "test",
    protocol: "gemini-content",
};
const profile: AgentProfile = {
    id: "process-anchoring-profile",
    systemPrompt: "Test",
    instructions: [],
    toolIds: [],
};
const renderer = await createDefaultPromptBundleRenderer();

function createGoalFixture(goalId: string, runId: string): Goal {
    return createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: goalId,
        runId,
        intent: "总结结果",
        promptBundleVersion: 1,
        profile,
    });
}

/** 构造带原生续接的响应，正文与完成决定保持块顺序。 */
function nativeResponse(...drafts: readonly ContentBlockDraft[]): LLMResponse {
    const blocks = contentBlocks(...drafts);
    return {
        blocks,
        continuation: {
            identity,
            parts: blocks.map(block => block.type === "text"
                ? { text: block.text }
                : block.type === "tool_call"
                    ? { functionCall: { name: block.toolId, args: JSON.parse(block.argumentsJson) } }
                    : { text: "" }),
        },
    };
}

interface Harness {
    readonly runner: Runner;
    readonly store: JsonFileGoalStore;
    readonly trajectoryStore: JsonFileTrajectoryStore;
    readonly requests: LLMRequest[];
}

function createHarness(options: {
    readonly directory: string;
    readonly native: boolean;
    readonly respond: (request: LLMRequest, decideCallIndex: number) => LLMResponse;
}): Harness {
    const store = new JsonFileGoalStore(join(options.directory, "goals"));
    const trajectoryStore = new JsonFileTrajectoryStore(join(options.directory, "trajectory"));
    const committer = new TrajectoryCheckpointCommitter({ store, trajectoryStore });
    const requests: LLMRequest[] = [];
    let decideCalls = 0;
    const adapter: LLMAdapter = {
        ...(options.native ? { nativeConversationIdentity: identity } : {}),
        async generate(request) {
            requests.push(request);
            decideCalls += 1;
            return options.respond(request, decideCalls);
        },
    };
    const binding = createModelExecutionBinding({
        generation: 1,
        selection: {
            provider: "google",
            modelId: "test",
            inputEstimator: { kind: "character-v1" },
        },
        decideAdapter: adapter,
        thinkAdapter: { async generate() { throw new Error("unexpected Think call"); } },
        trajectoryStore,
    });
    const executor = new LLMStepExecutor({
        bindingProvider: { current: () => binding },
        renderer,
        contextCompactor: new DropOldestContextCompactor(),
    });
    const runner = new Runner({
        store,
        trajectoryStore,
        executor,
        checkpointCommitter: committer,
        workspaceRoot: options.directory,
        toolRegistry: new InMemoryToolRegistry([]),
    });
    return { runner, store, trajectoryStore, requests };
}

function assistantMessages(goal: Goal): Extract<GoalMessage, { readonly role: "assistant" }>[] {
    return goal.state.messages.filter((message): message is Extract<GoalMessage, { readonly role: "assistant" }> =>
        message.role === "assistant" && message.runId === goal.state.run.id);
}

async function readEvents(harness: Harness, goalId: string, runId: string) {
    return harness.trajectoryStore.read({ goalId, runId });
}

test("多块过程正文锚定在该调用先于决定提交的上下文帧，终答锚定在自己的调用帧", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-process-anchoring-"));
    try {
        const goalId = "process-anchoring-goal";
        const runId = "process-anchoring-run";
        const harness = createHarness({
            directory,
            native: false,
            // 第一次调用是非终态系统调用：同一响应内的两段正文按块顺序保存为过程正文。
            // 第二次调用只有普通正文：Runtime 把它转换为内部 complete 并保存为终答。
            respond: (_request, callIndex) => callIndex === 1
                ? blockResponse(
                    { type: "text", text: "正在核对结果" },
                    { type: "text", text: "准备收尾" },
                    { type: "tool_call", callId: "call-1", toolId: "system_start_run_stage", argumentsJson: JSON.stringify({ target: "核对结果", acceptanceCriteria: ["结论可引用已提交事实"] }) },
                )
                : blockResponse({ type: "text", text: "完成" }),
        });
        await harness.store.save(createGoalFixture(goalId, runId));
        const result = await harness.runner.run({ goalId, runId });
        assert.equal(result.ok, true);

        const persisted = await harness.store.restore(goalId);
        assert.ok(persisted);
        assert.equal(persisted.state.run.status, "completed");
        const messages = assistantMessages(persisted);
        const processMessages = messages.filter((message) => message.purpose === "process");
        const answers = messages.filter((message) => message.purpose === "answer");
        assert.deepEqual(processMessages.map((message) => message.content), ["正在核对结果", "准备收尾"]);
        assert.equal(answers.length, 1);
        assert.equal(answers[0]?.content, "完成");

        const modelCallId = processMessages[0]?.source.kind === "model_text"
            ? processMessages[0].source.modelCallId
            : undefined;
        assert.ok(modelCallId);
        const events = await readEvents(harness, goalId, runId);
        const frameFact = events.find((event) =>
            event.payload.type === "model_context_frame" && event.payload.modelCallId === modelCallId);
        assert.ok(frameFact);
        assert.deepEqual(processMessages.map((message) => message.position), [
            { afterSequence: frameFact.sequence, order: 0 },
            { afterSequence: frameFact.sequence, order: 1 },
        ]);
        // 终答来自另一次调用，按它自己的上下文帧锚定，且严格晚于过程正文。
        const answerSource = answers[0]?.source;
        assert.ok(answerSource?.kind === "model_text");
        if (answerSource?.kind !== "model_text") return;
        assert.notEqual(answerSource.modelCallId, modelCallId);
        const answerFrameFact = events.find((event) =>
            event.payload.type === "model_context_frame" && event.payload.modelCallId === answerSource.modelCallId);
        assert.ok(answerFrameFact);
        assert.equal(answers[0]?.position.afterSequence, answerFrameFact.sequence);
        assert.ok(frameFact.sequence < answerFrameFact.sequence);
        const completionFact = events.find((event) => event.payload.type === "run_completed");
        assert.ok(completionFact);
        assert.ok(answerFrameFact.sequence < completionFact.sequence);
        const positions = messages.map((message) => message.position.afterSequence);
        for (let index = 1; index < positions.length; index++) {
            assert.ok(positions[index]! >= positions[index - 1]!, JSON.stringify(positions));
        }

        const restored = await new JsonFileGoalStore(join(directory, "goals")).restore(goalId);
        assert.ok(restored);
        assert.deepEqual(
            assistantMessages(restored).map((message) => [message.messageId, message.position]),
            messages.map((message) => [message.messageId, message.position]),
        );
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("原生响应事实存在时过程正文与终答按各自调用的响应事实保存", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-process-anchoring-native-"));
    try {
        const goalId = "process-anchoring-native-goal";
        const runId = "process-anchoring-native-run";
        const harness = createHarness({
            directory,
            native: true,
            respond: (_request, callIndex) => callIndex === 1
                ? nativeResponse(
                    { type: "text", text: "正在核对结果" },
                    { type: "tool_call", callId: "call-1", toolId: "system_start_run_stage", argumentsJson: JSON.stringify({ target: "核对结果", acceptanceCriteria: ["结论可引用已提交事实"] }) },
                )
                : nativeResponse({ type: "text", text: "完成" }),
        });
        await harness.store.save(createGoalFixture(goalId, runId));
        const result = await harness.runner.run({ goalId, runId });
        assert.equal(result.ok, true);

        const persisted = await harness.store.restore(goalId);
        assert.ok(persisted);
        assert.equal(persisted.state.run.status, "completed");
        const messages = assistantMessages(persisted);
        const processMessages = messages.filter((message) => message.purpose === "process");
        const answers = messages.filter((message) => message.purpose === "answer");
        assert.deepEqual(processMessages.map((message) => message.content), ["正在核对结果"]);
        assert.equal(answers.length, 1);

        const modelCallId = processMessages[0]?.source.kind === "model_text"
            ? processMessages[0].source.modelCallId
            : undefined;
        const events = await readEvents(harness, goalId, runId);
        const responseFact = events.find((event) =>
            event.payload.type === "model_response_received" && event.payload.modelCallId === modelCallId);
        assert.ok(responseFact);
        assert.equal(processMessages[0]?.position.afterSequence, responseFact.sequence);
        const answerSource = answers[0]?.source;
        assert.ok(answerSource?.kind === "model_text");
        if (answerSource?.kind !== "model_text") return;
        assert.notEqual(answerSource.modelCallId, modelCallId);
        const answerResponseFact = events.find((event) =>
            event.payload.type === "model_response_received" && event.payload.modelCallId === answerSource.modelCallId);
        assert.ok(answerResponseFact);
        // 公开正文按同一次调用先行提交的响应事实锚定，答复是随后提交的另一条同源正文。
        assert.equal(answers[0]?.position.afterSequence, answerResponseFact.sequence);
        assert.ok(responseFact.sequence < answerResponseFact.sequence);
        const completionFact = events.find((event) => event.payload.type === "run_completed");
        assert.ok(completionFact);
        assert.ok(answerResponseFact.sequence < completionFact.sequence);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

class TerminalFaultGoalStore extends JsonFileGoalStore {
    private failTerminal = true;

    override async save(goal: Goal): Promise<void> {
        if (this.failTerminal && goal.state.run.status === "completed") {
            this.failTerminal = false;
            throw new Error("injected terminal snapshot failure");
        }
        await super.save(goal);
    }
}

class MarkerFaultTrajectoryStore extends JsonFileTrajectoryStore {
    failNextMarker = false;

    override async append(draft: TrajectoryEventDraft): Promise<Readonly<TrajectoryEvent>> {
        if (this.failNextMarker && draft.eventType === "state_committed") {
            this.failNextMarker = false;
            throw new Error("injected marker failure");
        }
        return super.append(draft);
    }
}

class MarkerArmingGoalStore extends JsonFileGoalStore {
    constructor(directory: string, private readonly trajectory: MarkerFaultTrajectoryStore) {
        super(directory);
    }

    override async save(goal: Goal): Promise<void> {
        await super.save(goal);
        if (goal.state.run.status === "completed") this.trajectory.failNextMarker = true;
    }
}

function createBindingFor(
    trajectoryStore: JsonFileTrajectoryStore,
    requests: LLMRequest[],
    respond: (request: LLMRequest, callIndex: number) => LLMResponse,
) {
    let calls = 0;
    const adapter: LLMAdapter = {
        async generate(request) {
            requests.push(request);
            calls += 1;
            return respond(request, calls);
        },
    };
    return createModelExecutionBinding({
        generation: 1,
        selection: { provider: "google", modelId: "test", inputEstimator: { kind: "character-v1" } },
        decideAdapter: adapter,
        thinkAdapter: { async generate() { throw new Error("unexpected Think call"); } },
        trajectoryStore,
    });
}

test("终态事实已追加而快照写入失败时，恢复只结算一次终态与答复", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-process-terminal-failure-"));
    try {
        const goalId = "process-terminal-failure-goal";
        const runId = "process-terminal-failure-run";
        const readTool: BoundToolDefinition = {
            id: "read_file",
            description: "Read a file",
            isReadOnly: true,
            inputBinding: createTestBinding("test.tool", objectInputSchema({ path: { type: "string" } })),
        };
        const toolProfile: AgentProfile = {
            id: "process-terminal-failure-profile",
            systemPrompt: "Test",
            instructions: [],
            toolIds: ["read_file"],
        };
        const goal = withDiscoveredProfileTools(createGoal({
            modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
            ...currentProtocols,
            id: goalId,
            runId,
            intent: "读取并总结",
            promptBundleVersion: 1,
            profile: toolProfile,
        }));
        const store = new TerminalFaultGoalStore(join(directory, "goals"));
        const trajectoryStore = new JsonFileTrajectoryStore(join(directory, "trajectory"));
        const requests: LLMRequest[] = [];
        const binding = createBindingFor(trajectoryStore, requests, (_request, callIndex) => callIndex === 1
            ? blockResponse(
                { type: "text", text: "先检查配置" },
                { type: "tool_call", callId: "call-1", toolId: "read_file", argumentsJson: JSON.stringify({ path: "README.md" }) },
            )
            // 无工具调用的普通正文即终答，不需要额外的完成工具。
            : blockResponse({ type: "text", text: "完成" }));
        const executor = new LLMStepExecutor({
            bindingProvider: { current: () => binding },
            renderer,
            contextCompactor: new DropOldestContextCompactor(),
        });
        const registry = new InMemoryToolRegistry([createTestToolRegistration({
            definition: readTool,
            replayPolicy: "safe",
            validate: () => ({ ok: true }),
            async execute() {
                return { kind: "success", output: "文件内容", summary: "读取完成" };
            },
        })]);
        await store.save(goal);
        const runner = new Runner({
            store,
            executor,
            trajectoryStore,
            checkpointCommitter: new TrajectoryCheckpointCommitter({ store, trajectoryStore }),
            workspaceRoot: directory,
            toolRegistry: registry,
        });
        await assert.rejects(runner.run({ goalId, runId }), /injected terminal snapshot failure/);
        const failedSnapshot = await new JsonFileGoalStore(join(directory, "goals")).restore(goalId);
        assert.ok(failedSnapshot);
        assert.equal(failedSnapshot.state.run.status, "running");
        assert.equal(failedSnapshot.state.messages.some((message) =>
            message.role === "assistant" && message.purpose === "answer"), false);

        const resumedRequests: LLMRequest[] = [];
        const resumedTrajectory = new JsonFileTrajectoryStore(join(directory, "trajectory"));
        const resumedStore = new JsonFileGoalStore(join(directory, "goals"));
        const resumedBinding = createBindingFor(resumedTrajectory, resumedRequests, () =>
            blockResponse({ type: "text", text: "完成" }));
        const resumedExecutor = new LLMStepExecutor({
            bindingProvider: { current: () => resumedBinding },
            renderer,
            contextCompactor: new DropOldestContextCompactor(),
        });
        const resumedRegistry = new InMemoryToolRegistry([createTestToolRegistration({
            definition: readTool,
            replayPolicy: "safe",
            validate: () => ({ ok: true }),
            async execute() {
                return { kind: "success", output: "文件内容", summary: "读取完成" };
            },
        })]);
        const resumed = await new Runner({
            store: resumedStore,
            executor: resumedExecutor,
            trajectoryStore: resumedTrajectory,
            workspaceRoot: directory,
            toolRegistry: resumedRegistry,
        }).run({ goalId, runId });
        assert.equal(resumed.ok, true);
        assert.equal(resumedRequests.length, 1);
        assert.match(JSON.stringify(resumedRequests[0]?.messages ?? []), /文件内容/);

        const saved = await resumedStore.restore(goalId);
        assert.ok(saved);
        assert.equal(saved.state.run.status, "completed");
        const answers = saved.state.messages.filter((message) =>
            message.role === "assistant" && message.purpose === "answer");
        assert.deepEqual(answers.map((message) => message.content), ["完成"]);
        const committed = classifyTrajectoryTail(
            await resumedTrajectory.read({ goalId, runId }),
            saved.state.run.committedThroughSequence,
            saved.state.run.excludedFactSequences ?? [],
        ).committed;
        assert.equal(committed.filter((event) => event.payload.type === "observation_recorded").length, 1);
        assert.deepEqual(
            [...new Set(committed
                .filter((event) => event.eventType === "run_completed"
                    || event.eventType === "run_failed"
                    || event.eventType === "run_cancelled")
                .map((event) => event.eventType))],
            ["run_completed"],
        );
        const positions = saved.state.messages.map((message) => message.position.afterSequence);
        for (let index = 1; index < positions.length; index++) {
            assert.ok(positions[index]! >= positions[index - 1]!, JSON.stringify(positions));
        }
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("快照写入成功而确认标记丢失时按已保存快照完成，不重复调用模型", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-process-marker-loss-"));
    try {
        const goalId = "process-marker-loss-goal";
        const runId = "process-marker-loss-run";
        const trajectoryStore = new MarkerFaultTrajectoryStore(join(directory, "trajectory"));
        const store = new MarkerArmingGoalStore(join(directory, "goals"), trajectoryStore);
        const requests: LLMRequest[] = [];
        // 第一次调用留下过程正文（非终态系统调用），第二次调用用普通正文结束 Run。
        const binding = createBindingFor(trajectoryStore, requests, (_request, callIndex) => callIndex === 1
            ? blockResponse(
                { type: "text", text: "正在核对结果" },
                { type: "tool_call", callId: "call-1", toolId: "system_start_run_stage", argumentsJson: JSON.stringify({ target: "核对结果", acceptanceCriteria: ["结论可引用已提交事实"] }) },
            )
            : blockResponse({ type: "text", text: "完成" }));
        const executor = new LLMStepExecutor({
            bindingProvider: { current: () => binding },
            renderer,
            contextCompactor: new DropOldestContextCompactor(),
        });
        await store.save(createGoalFixture(goalId, runId));
        const result = await new Runner({
            store,
            executor,
            trajectoryStore,
            checkpointCommitter: new TrajectoryCheckpointCommitter({ store, trajectoryStore }),
        }).run({ goalId, runId });
        assert.equal(result.ok, true);
        assert.equal(requests.length, 2);

        const saved = await new JsonFileGoalStore(join(directory, "goals")).restore(goalId);
        assert.ok(saved);
        assert.equal(saved.state.run.status, "completed");
        const answers = saved.state.messages.filter((message) =>
            message.role === "assistant" && message.purpose === "answer");
        assert.deepEqual(answers.map((message) => message.content), ["完成"]);
        const processMessages = saved.state.messages.filter((message) =>
            message.role === "assistant" && message.purpose === "process");
        assert.deepEqual(processMessages.map((message) => message.content), ["正在核对结果"]);
        const restoredPositions = saved.state.messages.map((message) => [message.messageId, message.position]);

        const reopenedTrajectory = new JsonFileTrajectoryStore(join(directory, "trajectory"));
        const reopenedStore = new JsonFileGoalStore(join(directory, "goals"));
        const reopenedRequests: LLMRequest[] = [];
        const reopenedBinding = createBindingFor(reopenedTrajectory, reopenedRequests, () => {
            throw new Error("model must not be called after a saved completion");
        });
        const reopenedExecutor = new LLMStepExecutor({
            bindingProvider: { current: () => reopenedBinding },
            renderer,
            contextCompactor: new DropOldestContextCompactor(),
        });
        const reopened = await new Runner({
            store: reopenedStore,
            executor: reopenedExecutor,
            trajectoryStore: reopenedTrajectory,
        }).run({ goalId, runId });
        assert.equal(reopened.ok, true);
        assert.equal(reopenedRequests.length, 0);
        const reopenedSaved = await reopenedStore.restore(goalId);
        assert.ok(reopenedSaved);
        assert.equal(reopenedSaved.state.run.status, "completed");
        assert.deepEqual(
            reopenedSaved.state.messages.map((message) => [message.messageId, message.position]),
            restoredPositions,
        );
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

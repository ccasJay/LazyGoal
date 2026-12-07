import { ExecutionAbortedError } from "../../execution-control/src/index";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
    readModelAssistantReasoning,
    readModelAssistantText,
    readModelMessageText,
    readModelToolCalls,
    type ModelBlockAssistantMessage,
    type ModelLegacyAssistantMessage,
    type NativeConversationIdentity,
} from "../../model-contracts/src/index";
import { allocateImmutableEvent, createGoal, DEFAULT_GOAL_MODEL_SELECTION, Runner, GoalCoordinator, InlineScheduler, type TrajectoryEvent, type TrajectoryEventDraft, type TrajectoryEventPayload } from "../../runtime/src/index";
import { createToolRegistration, InMemoryToolRegistry } from "../../tool-core/src/index";
import { JsonFileGoalStore, JsonFileTrajectoryStore, InMemoryGoalStore } from "../../storage/src/index";
import { blockResponse, textResponse } from "../../llm-core/test/response-fixtures";
import { collectNativeModelExchanges } from "../src/native-model-history";
import { TrajectoryEventProjector } from "../src/trajectory-event-projector";
import { ModelInferenceProjector, ModelContextSourceError, TrajectoryModelContextAssembler } from "../src/index";
import { createModelExecutionBinding, LLMStepExecutor } from "../../model-execution/src/index";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { createDefaultModelContextBudgetPolicy, createModelContextBudgetPolicy, DropOldestContextCompactor } from "../../context-budget/src/index";
import { buildStepRequest } from "../../model-request/src/index";
import type { LLMAdapter, LLMRequest, LLMResponse } from "../../llm-core/src/index";
import { currentProtocols, currentWorkingMemory, createInMemoryTrajectoryStore } from "./current-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";
import { createTestBinding, createTestToolDefinition, objectInputSchema } from "../../tool-core/test/binding-fixtures";

const identity: NativeConversationIdentity = { provider: "google", endpoint: "https://generativelanguage.googleapis.com/v1beta", model: "test", protocol: "gemini-content" };
const projector = new TrajectoryEventProjector({ previewLimit: 100 });
const DIRECT_ANSWER = "No files need changes";
const profile = { id: "native", systemPrompt: "Follow task", instructions: [], toolIds: ["read_file"] };
const renderer = await createDefaultPromptBundleRenderer();
const compactor = new DropOldestContextCompactor();
const initial = () => {
    const goal = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, ...currentProtocols, id: "native-goal", runId: "native-run", intent: "Read files", promptBundleVersion: 1, profile });
    return {
        ...goal,
        state: {
            ...goal.state,
            run: {
                ...goal.state.run,
                exposedToolIds: [...profile.toolIds],
                currentStage: {
                    stageId: "stage-1",
                    revision: 1,
                    status: "executing" as const,
                    target: "Read files",
                    acceptanceCriteria: ["Files read"],
                },
            },
        },
    };
};
function message(toolId = "read_file", args: Record<string, unknown> = {}, signature = "signature"): ModelLegacyAssistantMessage {
    return { role: "assistant", content: "Checking", reasoning: "Summary", toolCalls: [{ callId: "provider-call", toolId, argumentsJson: JSON.stringify(args) }],
        continuation: { identity, parts: [{ text: "Checking" }, { functionCall: { name: toolId, args }, thoughtSignature: signature }] } };
}
function fixtures() {
    const events: TrajectoryEvent[] = [];
    const add = (payload: TrajectoryEventPayload, unit = "unit-1") => {
        const event = allocateImmutableEvent({ goalId: "native-goal", runId: "native-run", phase: "executing", executionUnitId: unit, eventType: payload.type, payload } as any, events.length + 1);
        events.push(event); return event;
    };
    const response = (toolId = "read_file", unit = "unit-1", signature = "signature", args: Record<string, unknown> = {}) => add({ type: "model_response_received", stage: "decide", form: "tool_calls", modelCallId: `call-${events.length}`, epochNumber: 0, conversationPosition: 0, message: message(toolId, args, signature) }, unit);
    const textAnswer = (content: string, unit = "unit-1") => add({
        type: "model_response_received", stage: "decide", form: "text_answer",
        modelCallId: `call-${events.length}`, epochNumber: 0, conversationPosition: 0,
        message: { role: "assistant", content, continuation: { identity, parts: [{ text: content }] } },
    }, unit);
    return { events, add, response, textAnswer };
}
function actionFixture(kind: "success" | "failure" | "rejected" = "success", signature = "signature", args: Record<string, unknown> = {}) {
    const fixture = fixtures();
    const action = { actionId: "runtime-action", toolId: "read_file", input: args as any };
    const observation = kind === "success" ? { kind, output: "x".repeat(1000), summary: "Observed" } : kind === "failure" ? { kind, error: "Failed", retryable: false } : { kind, reason: "Denied" };
    fixture.response("read_file", "unit-1", signature, args);
    fixture.add({ type: "decision_received", decision: { kind: "tool_call", action } });
    fixture.add({ type: "action_staged", action, approvalStatus: "approved" });
    if (kind !== "rejected") {
        fixture.add({ type: "tool_started", actionId: action.actionId, toolId: action.toolId, input: args as any });
        fixture.add({ type: "tool_finished", actionId: action.actionId, toolId: action.toolId, observation } as any);
    }
    fixture.add({ type: "observation_recorded", actionId: action.actionId, observation } as any);
    return fixture;
}

for (const kind of ["success", "failure", "rejected"] as const) test(`native history returns committed ${kind} observation with independent IDs`, () => {
    const { events } = actionFixture(kind);
    const exchange = collectNativeModelExchanges(events, identity, projector).get("unit-1")![0]!;
    const tool = exchange.messages[1]!;
    assert.equal(tool.role, "tool");
    if (tool.role !== "tool") return;
    assert.equal(tool.callId, "provider-call");
    const result = JSON.parse(tool.content);
    assert.equal(result.actionId, "runtime-action");
    assert.equal(result.observation.kind, kind);
    if (kind === "success") assert.equal(result.observation.output.truncated, true);
});

test("pending approval and unfinished execution never fabricate tool results", () => {
    const { events } = actionFixture();
    const pending = events.slice(0, 3);
    assert.equal(collectNativeModelExchanges(pending, identity, projector).size, 0);
});

test("settled Think within unfinished step returns once through its native call", () => {
    const { events, add, response } = fixtures();
    add({ type: "think_requested", requestId: "think-1", stepOrdinal: 1, goal: "Inspect" });
    response("system_request_think");
    add({ type: "think_completed", requestId: "think-1", stepOrdinal: 1, goal: "Inspect", output: "Think output" });
    const exchanges = collectNativeModelExchanges(events, identity, projector).get("unit-1")!;
    assert.equal(exchanges.length, 1);
    assert.deepEqual(JSON.parse(readModelMessageText(exchanges[0]!.messages[1]!)), { kind: "think_completed", output: "Think output" });
});

for (const kind of ["wait", "ask_user", "task_proposal", "complete", "fail"] as const) test(`system ${kind} returns an accepted-state acknowledgement`, () => {
    const { events, add, response } = fixtures();
    response(`system_${kind}`);
    add({ type: "decision_received", decision: { kind, reason: "Wait", summary: "Done", error: "Failed" } } as any);
    add(kind === "complete" ? { type: "run_completed", summary: "Done" } as any
        : kind === "fail" ? { type: "run_failed", error: "Failed" } as any
        : { type: "run_waiting", reason: "agent_wait" });
    const exchange = collectNativeModelExchanges(events, identity, projector).get("unit-1")![0]!;
    assert.equal(JSON.parse(readModelMessageText(exchange.messages[1]!)).kind, "decision_accepted");
});

test("lookup result closes its system call", () => {
    const { events, add, response } = fixtures();
    response("system_context_lookup");
    add({ type: "decision_received", decision: { kind: "context_lookup", need: "historical_execution", question: "Find" } });
    add({ type: "context_lookup_requested", lookupId: "lookup", request: { need: "historical_execution", question: "Find" } } as any);
    add({ type: "context_lookup_not_found", lookupId: "lookup", result: { status: "not_found", lookupId: "lookup" } });
    const exchange = collectNativeModelExchanges(events, identity, projector).get("unit-1")![0]!;
    const result = JSON.parse(readModelMessageText(exchange.messages[1]!)).result;
    assert.equal(result.status, "not_found");
    assert.equal(result.sourceScope, "goal_history");
    assert.match(result.limitations, /does not prove/);
});

test("provider/model/endpoint changes and a semantic interlude terminate the native segment", () => {
    const { events, add } = actionFixture();
    for (const changed of [{ ...identity, model: "other" }, { ...identity, endpoint: "https://other.test/v1beta" }, { ...identity, provider: "openai" as const, protocol: "openai-chat" as const }]) {
        assert.equal(collectNativeModelExchanges(events, changed, projector).size, 0);
    }
    add({ type: "model_context_frame", stage: "decide", nativeIdentity: null, epochNumber: 0, conversationPosition: 0, sections: [] }, "semantic-step");
    assert.equal(collectNativeModelExchanges(events, identity, projector).size, 0);
});

test("OpenAI-compatible history replays only a committed same-identity shared block exchange", () => {
    const compatibleIdentity: NativeConversationIdentity = {
        provider: "openai-compatible",
        endpoint: "https://gateway.example/v1",
        model: "model-a",
        protocol: "openai-chat",
    };
    const message: ModelBlockAssistantMessage = {
        role: "assistant",
        blocks: [
            { index: 0, type: "text", format: "plain", text: "Read the file." },
            { index: 1, type: "reasoning", source: "reasoning_content", text: "Preserve this opaque continuation." },
            { index: 2, type: "reasoning", source: "thought", text: "Do not send this extension." },
            { index: 3, type: "tool_call", callId: "compatible-call", toolId: "read_file", argumentsJson: '{"path":"README.md"}' },
        ],
        continuation: { identity: compatibleIdentity },
    };
    const makeEvents = (settled: boolean): TrajectoryEvent[] => {
        const events: TrajectoryEvent[] = [];
        const add = (payload: TrajectoryEventPayload): void => {
            events.push(allocateImmutableEvent({
                goalId: "compatible-goal", runId: "compatible-run", phase: "executing",
                executionUnitId: "compatible-unit", eventType: payload.type, payload,
            } as never, events.length + 1));
        };
        const action = { actionId: "runtime-action", toolId: "read_file", input: { path: "README.md" } };
        add({ type: "model_response_received", stage: "decide", form: "tool_calls", modelCallId: "model-call", epochNumber: 0,
            conversationPosition: 0, message });
        add({ type: "decision_received", decision: { kind: "tool_call", action } });
        if (settled) add({ type: "observation_recorded", actionId: action.actionId,
            observation: { kind: "success", output: "README contents", summary: "Read README" } });
        return events;
    };

    const committed = collectNativeModelExchanges(makeEvents(true), compatibleIdentity, projector).get("compatible-unit")![0]!;
    const assistant = committed.messages[0]!;
    assert.equal(assistant.role, "assistant");
    if (assistant.role !== "assistant" || !("blocks" in assistant)) throw new Error("Expected shared-block assistant history");
    assert.deepEqual(assistant.blocks, message.blocks);
    assert.deepEqual(readModelToolCalls(assistant), [{ callId: "compatible-call", toolId: "read_file", argumentsJson: '{"path":"README.md"}' }]);
    assert.equal(readModelAssistantText(assistant), "Read the file.");
    assert.equal(readModelAssistantReasoning(assistant, "reasoning_content"), "Preserve this opaque continuation.");
    assert.equal(readModelAssistantReasoning(assistant, "thought"), "Do not send this extension.");
    const tool = committed.messages[1]!;
    assert.equal(tool.role, "tool");
    if (tool.role === "tool") assert.equal(tool.callId, "compatible-call");

    assert.equal(collectNativeModelExchanges(makeEvents(true), { ...compatibleIdentity, model: "model-b" }, projector).size, 0);
    assert.equal(collectNativeModelExchanges(makeEvents(false), compatibleIdentity, projector).size, 0);
});

async function assembledRequest(fixture: ReturnType<typeof actionFixture>, budget = 100000, boundary = fixture.events.length) {
    const store = createInMemoryTrajectoryStore();
    for (const event of fixture.events) { const { eventId: _, occurredAt: __, sequence: ___, ...draft } = event; await store.append(draft as any); }
    const goal = initial();
    const running = { ...goal, state: { ...goal.state, run: { ...goal.state.run, status: "running" as const, committedThroughSequence: boundary } } };
    return buildStepRequest(running, [], renderer, compactor, undefined, currentWorkingMemory,
        new TrajectoryModelContextAssembler({ trajectoryStore: store, policy: createModelContextBudgetPolicy({ modelInputBudget: budget }) }), undefined, undefined, "decide", undefined, identity);
}

test("assembler uses only committed exchanges, strips duplicate Hot payload, and keeps signed messages atomic", async () => {
    const fixture = actionFixture();
    const plan = await assembledRequest(fixture);
    assert.equal(plan.request.structuredOutput, undefined);
    assert.equal(plan.request.messages.filter(message => message.role === "tool").length, 1);
    assert.equal(JSON.stringify(plan.request.messages.at(-1)).includes("provider-call"), false);
    const tail = await assembledRequest(fixture, 100000, fixture.events.length - 1);
    assert.equal(tail.request.messages.some(message => message.role === "tool"), false);
    const large = await assembledRequest(actionFixture("success", "s".repeat(1000000)), 100000);
    assert.equal(large.request.messages.some(message => message.role === "tool" || message.role === "assistant" && message.continuation !== undefined), false);
    const warm = JSON.parse(readModelMessageText(large.request.messages.at(-1)!)).trajectoryContext.warm;
    assert.ok(warm.some((entry: { evidenceSequences: number[] }) => entry.evidenceSequences.includes(fixture.events.at(-1)!.sequence)));
    assert.equal(JSON.stringify(warm).includes("thoughtSignature"), false);
});

/** 构造一次只含正文回答的已提交 Decide 事实：响应与 complete 决策同批提交。 */
function textAnswerFixture() {
    const fixture = fixtures();
    fixture.textAnswer(DIRECT_ANSWER);
    fixture.add({ type: "decision_received", decision: { kind: "complete", summary: DIRECT_ANSWER, evidenceSequences: [] } });
    return fixture;
}

for (const form of ["text_answer", "tool_calls"] as const) test(`committed ${form} Decide response replays as one settled exchange`, async () => {
    const fixture = form === "text_answer" ? textAnswerFixture() : actionFixture();
    const exchange = collectNativeModelExchanges(fixture.events, identity, projector).get("unit-1")![0]!;
    assert.equal(exchange.form, form);
    assert.deepEqual(exchange.messages.map(message => message.role),
        form === "text_answer" ? ["assistant"] : ["assistant", "tool"]);
    assert.equal(exchange.settledThroughSequence,
        form === "text_answer" ? exchange.responseSequence : fixture.events.at(-1)!.sequence);

    const plan = await assembledRequest(fixture);
    const toolMessages = plan.request.messages.filter(message => message.role === "tool");
    if (form === "text_answer") {
        assert.equal(toolMessages.length, 0);
        // 正文回答只回放自身：既不被丢弃，也不与同源过程正文重复。
        assert.equal(plan.request.messages.filter(message => readModelMessageText(message) === DIRECT_ANSWER).length, 1);
        return;
    }
    assert.equal(toolMessages.length, 1);
    const toolIndex = plan.request.messages.findIndex(message => message.role === "tool");
    const assistant = plan.request.messages[toolIndex - 1]!;
    assert.equal(assistant.role, "assistant");
    // 调用与结果保持相邻。
    if (assistant.role === "assistant") assert.equal(readModelMessageText(assistant), "Checking");
});

test("continuation assembles a prior Run text-only Decide answer exactly once", async () => {
    const store = createInMemoryTrajectoryStore();
    const archived = (sequence: number, payload: TrajectoryEventPayload) => allocateImmutableEvent({
        goalId: "native-goal", runId: "prior-run", phase: "executing", executionUnitId: "prior-unit",
        eventType: payload.type, payload,
    } as TrajectoryEventDraft, sequence);
    for (const event of [
        archived(1, {
            type: "model_response_received", stage: "decide", form: "text_answer",
            modelCallId: "prior-call", epochNumber: 0, conversationPosition: 0,
            message: { role: "assistant", content: DIRECT_ANSWER, continuation: { identity, parts: [{ text: DIRECT_ANSWER }] } },
        }),
        archived(2, { type: "decision_received", decision: { kind: "complete", summary: DIRECT_ANSWER, evidenceSequences: [] } }),
    ]) {
        const { eventId: _eventId, occurredAt: _occurredAt, sequence: _sequence, ...draft } = event;
        await store.append(draft as never);
    }
    const goal = initial();
    const continuation = {
        ...goal,
        state: {
            ...goal.state,
            completedRuns: [{
                runId: "prior-run", status: "completed" as const, stepCount: 1,
                committedThroughSequence: 2, messageRange: { start: 0, end: 1 },
            }],
            run: { ...goal.state.run, status: "running" as const },
        },
    };
    const plan = await buildStepRequest(continuation, [], renderer, compactor, undefined, currentWorkingMemory,
        new TrajectoryModelContextAssembler({ trajectoryStore: store, policy: createModelContextBudgetPolicy({ modelInputBudget: 100000 }) }),
        undefined, undefined, "decide", undefined, identity);

    assert.equal(plan.request.messages.filter(message => readModelMessageText(message) === DIRECT_ANSWER).length, 1);
});

for (const corrupted of [
    { form: "tool_calls" as const, message: { role: "assistant" as const, content: DIRECT_ANSWER, continuation: { identity, parts: [{ text: DIRECT_ANSWER }] } } },
    { form: "text_answer" as const, message: message() },
]) test(`persisted ${corrupted.form} response contradicting its blocks fails fast`, () => {
    const event = {
        goalId: "native-goal", runId: "native-run", phase: "executing", executionUnitId: "unit-1",
        eventType: "model_response_received", payload: {
            type: "model_response_received", stage: "decide", form: corrupted.form,
            modelCallId: "call-1", epochNumber: 0, conversationPosition: 0, message: corrupted.message,
        },
    } as unknown as TrajectoryEvent;

    assert.throws(() => collectNativeModelExchanges([event], identity, projector), ModelContextSourceError);
});

test("native Decide accepts multiple calls as an ordered batch", async () => {
    const adapter: LLMAdapter = { nativeConversationIdentity: identity, async generate() {
        const call = readModelToolCalls(message("read_file", { path: "README.md" }))[0]!;
        return blockResponse(
            { type: "tool_call", ...call },
            { type: "tool_call", ...call, callId: "provider-call-2" },
        );
    } };
    const executor = new LLMStepExecutor({ adapter, renderer, contextCompactor: compactor, trajectoryContextAssembler: new TrajectoryModelContextAssembler({ trajectoryStore: createInMemoryTrajectoryStore(), policy: createDefaultModelContextBudgetPolicy() }) });
    const goal = initial();
    const result = await executor.decide({
        goal: { ...goal, state: { ...goal.state, run: { ...goal.state.run, status: "running" } } },
        authorizedTools: [createTestToolDefinition("read_file", objectInputSchema({
            path: { type: "string" },
        }), { description: "Read a file", isReadOnly: true })],
        workingMemory: currentWorkingMemory,
        thinkHistory: [],
    });
    assert.equal(result.kind, "batch");
    assert.equal(result.kind === "batch" && result.decisions.length, 2);
});

test("native Decide classifies zero calls with empty content as no usable result", async () => {
    const adapter: LLMAdapter = { nativeConversationIdentity: identity, async generate() { return { blocks: [] }; } };
    const executor = new LLMStepExecutor({ adapter, renderer, contextCompactor: compactor, trajectoryContextAssembler: new TrajectoryModelContextAssembler({ trajectoryStore: createInMemoryTrajectoryStore(), policy: createDefaultModelContextBudgetPolicy() }) });
    const goal = initial();
    await assert.rejects(executor.decide({ goal: { ...goal, state: { ...goal.state, run: { ...goal.state.run, status: "running" } } }, authorizedTools: [], workingMemory: currentWorkingMemory, thinkHistory: [] }), (error: unknown) => {
        assert.ok(error instanceof Error && error.cause instanceof Error);
        assert.match(error.cause.message, /no usable decision/);
        return true;
    });
});

function nativeAdapter(generate: (request: LLMRequest) => Promise<LLMResponse>): LLMAdapter {
    return { nativeConversationIdentity: identity, generate };
}
const responseFor = (toolId: string, args: Record<string, unknown>, callId = "provider-call"): LLMResponse => {
    const saved = message(toolId, args);
    return {
        ...blockResponse(
            { type: "text", text: readModelAssistantText(saved) },
            { type: "reasoning", text: readModelAssistantReasoning(saved)! },
            { type: "tool_call", ...readModelToolCalls(saved)[0]!, callId },
        ),
        ...(saved.continuation === undefined ? {} : { continuation: saved.continuation }),
    };
};
function executorFor(adapter: LLMAdapter, trajectoryStore: ReturnType<typeof createInMemoryTrajectoryStore>, thinkAdapter?: LLMAdapter) {
    const binding = createModelExecutionBinding({ generation: 1,
        selection: { provider: "google", modelId: "test", inputEstimator: { kind: "character-v1" } },
        decideAdapter: adapter,
        thinkAdapter: thinkAdapter ?? { async generate() { throw new Error("Unexpected Think"); } },
        trajectoryStore,
    });
    return new LLMStepExecutor({ bindingProvider: { current: () => binding }, renderer, contextCompactor: compactor });
}

test("file-backed Runner restores native history after two tool steps without repeating tools", async () => {
    const directory = await mkdtemp(join(tmpdir(), "native-history-"));
    try {
        const store = new JsonFileGoalStore(join(directory, "goals"));
        const trajectory = new JsonFileTrajectoryStore(join(directory, "trajectory"));
        await store.save(initial());
        let executed = 0;
        const inputBinding = createTestBinding("test.read_file", objectInputSchema());
        const registry = new InMemoryToolRegistry([createTestToolRegistration({ definition: { id: "read_file", description: "Read", isReadOnly: true, inputBinding }, replayPolicy: "safe", validate: () => ({ ok: true }),
            async execute() { executed++; return { kind: "success", output: { text: `file-${executed}` }, summary: "Observed" }; } })]);
        const requests: LLMRequest[] = [];
        const adapter = nativeAdapter(async request => {
            requests.push(request);
            if (requests.length === 3) throw new ExecutionAbortedError();
            assert.equal(request.messages.filter(message => message.role === "tool").length, requests.length - 1);
            return responseFor("read_file", {}, `provider-${requests.length}`);
        });
        await assert.rejects(new Runner({ store, trajectoryStore: trajectory, executor: executorFor(adapter, trajectory), toolRegistry: registry, toolPolicy: { evaluate: () => "allow" } })
            .run({ goalId: "native-goal", runId: "native-run" }), ExecutionAbortedError);
        assert.equal(executed, 2);
        const restoredStore = new JsonFileGoalStore(join(directory, "goals"));
        const restoredTrajectory = new JsonFileTrajectoryStore(join(directory, "trajectory"));
        const resumed = nativeAdapter(async request => {
            assert.deepEqual(request.messages.filter(message => message.role === "tool" || message.role === "assistant" && message.continuation !== undefined),
                requests[2]!.messages.filter(message => message.role === "tool" || message.role === "assistant" && message.continuation !== undefined));
            return responseFor("system_wait_for_input", { reason: "Await user", memoryPatch: null }, "wait-call");
        });
        const result = await new Runner({ store: restoredStore, trajectoryStore: restoredTrajectory, executor: executorFor(resumed, restoredTrajectory), toolRegistry: registry })
            .run({ goalId: "native-goal", runId: "native-run" });
        assert.equal(result.ok, true);
        if (result.ok) assert.equal(result.state.status, "waiting");
        assert.equal(executed, 2);
        const persisted = await restoredStore.restore("native-goal");
        const events = await restoredTrajectory.read({ goalId: "native-goal", runId: "native-run", toSequence: persisted!.state.run.committedThroughSequence });
        assert.equal(events.filter(event => event.eventType === "model_response_received").length, 3);
    } finally { await rm(directory, { recursive: true, force: true }); }
});

test("Runner restores a settled Think before final decision and sends its output only as tool result", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = createInMemoryTrajectoryStore();
    await store.save(initial());
    let calls = 0, thoughts = 0;
    const adapter = nativeAdapter(async () => {
        if (++calls === 1) return responseFor("system_request_think", { goal: "Inspect" });
        throw new ExecutionAbortedError();
    });
    const thinkAdapter: LLMAdapter = { async generate(request) {
        thoughts++;
        assert.equal(request.messages.some(message => message.role === "tool"), false);
        return textResponse("Think output");
    } };
    await assert.rejects(new Runner({ store, trajectoryStore: trajectory, executor: executorFor(adapter, trajectory, thinkAdapter) })
        .run({ goalId: "native-goal", runId: "native-run" }), ExecutionAbortedError);
    const resumed = nativeAdapter(async request => {
        const tools = request.messages.filter(message => message.role === "tool");
        assert.equal(tools.length, 1);
        assert.equal(JSON.parse(tools[0]!.content).output, "Think output");
        assert.equal(request.messages.filter(message => message.role === "assistant" && readModelMessageText(message) === "Think output").length, 0);
        return responseFor("system_wait_for_input", { reason: "Await user", memoryPatch: null }, "wait-call");
    });
    const result = await new Runner({ store, trajectoryStore: trajectory, executor: executorFor(resumed, trajectory, thinkAdapter) })
        .run({ goalId: "native-goal", runId: "native-run" });
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.state.status, "waiting");
    assert.equal(thoughts, 1);
});

test("accepted response checkpoint interrupted before decision does not bind a stale response to the recovered action", async () => {
    const inner = new InMemoryGoalStore();
    const trajectory = createInMemoryTrajectoryStore();
    await inner.save(initial());
    let interrupted = false;
    const store = { restore: (goalId: string) => inner.restore(goalId), async save(goal: ReturnType<typeof initial>) {
        await inner.save(goal);
        const events = await trajectory.read({ goalId: goal.id, runId: goal.state.run.id, toSequence: goal.state.run.committedThroughSequence });
        if (!interrupted && events.some(event => event.eventType === "model_response_received") && !events.some(event => event.eventType === "decision_received")) {
            interrupted = true; throw new ExecutionAbortedError();
        }
    } };
    let executed = 0;
    const registry = new InMemoryToolRegistry([createTestToolRegistration({ definition: { id: "read_file", description: "Read", isReadOnly: true, inputBinding: createTestBinding("test.read_file", objectInputSchema()) }, replayPolicy: "safe", validate: () => ({ ok: true }),
        async execute() { executed++; return { kind: "success", output: "Read", summary: "Observed" }; } })]);
    await assert.rejects(new Runner({ store, trajectoryStore: trajectory, executor: executorFor(nativeAdapter(async () => responseFor("read_file", {}, "stale-call")), trajectory), toolRegistry: registry, toolPolicy: { evaluate: () => "allow" } })
        .run({ goalId: "native-goal", runId: "native-run" }), ExecutionAbortedError);
    assert.equal(executed, 0);
    let calls = 0;
    const resumed = nativeAdapter(async request => {
        if (++calls === 1) { assert.equal(request.messages.some(message => message.role === "tool"), false); return responseFor("read_file", {}, "recovered-call"); }
        const results = request.messages.filter(message => message.role === "tool");
        assert.equal(results.length, 1);
        assert.equal(results[0]!.callId, "recovered-call");
        return responseFor("system_wait_for_input", { reason: "Await user", memoryPatch: null });
    });
    const result = await new Runner({ store: inner, trajectoryStore: trajectory, executor: executorFor(resumed, trajectory), toolRegistry: registry, toolPolicy: { evaluate: () => "allow" } })
        .run({ goalId: "native-goal", runId: "native-run" });
    assert.equal(result.ok, true);
    assert.equal(executed, 1);
});

test("approval waiting restores the same native call ID and executes the approved action once", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = createInMemoryTrajectoryStore();
    await store.save(initial());
    let executed = 0;
    const registry = new InMemoryToolRegistry([createTestToolRegistration({ definition: { id: "read_file", description: "Read", isReadOnly: true, inputBinding: createTestBinding("test.read_file", objectInputSchema()) }, replayPolicy: "safe", validate: () => ({ ok: true }), resolveSandboxAccess: () => ({ files: [{ path: ".git/index", access: "write", kind: "file", purpose: "审批覆盖一次越界写入" }] }),
        async execute() { executed++; return { kind: "success", output: "Read", summary: "Observed" }; } })]);
    const waiting = await new Runner({ store, trajectoryStore: trajectory, workspaceRoot: tmpdir(), executor: executorFor(nativeAdapter(async () => responseFor("read_file", {})), trajectory), toolRegistry: registry })
        .run({ goalId: "native-goal", runId: "native-run" });
    assert.equal(waiting.ok, true);
    if (!waiting.ok) return;
    assert.equal(waiting.state.status, "waiting");
    assert.equal(executed, 0);
    const pending = waiting.state.pendingAction!;
    const resumed = nativeAdapter(async request => {
        const results = request.messages.filter(message => message.role === "tool");
        assert.equal(results.length, 1);
        assert.equal(results[0]!.callId, "provider-call");
        assert.equal(JSON.parse(results[0]!.content).actionId, pending.action.actionId);
        return responseFor("system_wait_for_input", { reason: "Await user", memoryPatch: null }, "wait-call");
    });
    const runner = new Runner({ store, trajectoryStore: trajectory, workspaceRoot: tmpdir(), executor: executorFor(resumed, trajectory), toolRegistry: registry });
    const coordinator = new GoalCoordinator({ store, trajectoryStore: trajectory, scheduler: new InlineScheduler(runner) });
    const result = await coordinator.resume({ ref: { goalId: "native-goal", runId: "native-run" }, action: { kind: "approve_action", actionId: pending.action.actionId } });
    assert.equal(result.ok, true);
    assert.equal(executed, 1);
});

test("已保留原生交换只含一次动作参数，Hot 投影不再重复包含对应 action_staged 与 tool_started 动作参数，且保留操作身份", async () => {
    const actionArgs = { path: "src/deep/nested/file.ts", limit: 100 };
    const fixtureWithArgs = actionFixture("success", "signature", actionArgs);

    const plan = await assembledRequest(fixtureWithArgs);
    const lastUserMessage = plan.request.messages.at(-1)!;
    const workingContextPayload = JSON.parse(readModelMessageText(lastUserMessage));
    const hotUnits = workingContextPayload.trajectoryContext.hot;
    assert.equal(hotUnits.length, 1);
    const events = hotUnits[0].events;
    const stagedEvent = events.find((e: any) => e.eventType === "action_staged");
    assert.ok(stagedEvent, "action_staged should be preserved");
    assert.equal(stagedEvent.payload.action.actionId, "runtime-action");
    assert.equal(stagedEvent.payload.action.toolId, "read_file");
    assert.equal(stagedEvent.payload.action.input, undefined, "action_staged must not repeat action input parameters");
    assert.equal(stagedEvent.payload.approvalStatus, "approved");

    const startedEvent = events.find((e: any) => e.eventType === "tool_started");
    assert.ok(startedEvent, "tool_started should be preserved");
    assert.equal(startedEvent.payload.actionId, "runtime-action");
    assert.equal(startedEvent.payload.toolId, "read_file");
    assert.equal(startedEvent.payload.input, undefined, "tool_started must not repeat action input parameters");

    const hotJson = JSON.stringify(workingContextPayload.trajectoryContext.hot);
    assert.equal(hotJson.includes("src/deep/nested/file.ts"), false, "Hot 投影中绝不得重复包含动作参数");

    // 动作参数仅存在于原生 assistant 消息中，未被 Hot 投影或 Working Context 重复发送
    const nonAssistantMessages = plan.request.messages.filter(m => m.role !== "assistant");
    assert.equal(JSON.stringify(nonAssistantMessages).includes("src/deep/nested/file.ts"), false, "非 assistant 消息不得重复出现动作参数");
});

test("对同一提交边界记录去重前后输入计量，原生去重后输入计量降低且原始事件内容摘要完全相同", async () => {
    const actionArgs = { query: "large_query_string".repeat(10), verbose: true };
    const fixture = actionFixture("success", "signature", actionArgs);

    const { createHash } = await import("node:crypto");
    const rawEventsJson = JSON.stringify(fixture.events);
    const rawDigestBefore = createHash("sha256").update(rawEventsJson, "utf8").digest("hex");

    const nativePlan = await assembledRequest(fixture);
    const nativeSize = JSON.stringify(nativePlan.request).length;

    const rawDigestAfter = createHash("sha256").update(JSON.stringify(fixture.events), "utf8").digest("hex");
    assert.equal(rawDigestBefore, rawDigestAfter, "原始事件不可变，内容摘要必须100%完全相同");

    const store = createInMemoryTrajectoryStore();
    for (const event of fixture.events) {
        const { eventId: _, occurredAt: __, sequence: ___, ...draft } = event;
        await store.append(draft as any);
    }
    const goal = initial();
    const running = { ...goal, state: { ...goal.state, run: { ...goal.state.run, status: "running" as const, committedThroughSequence: fixture.events.length } } };
    const semanticPlan = await buildStepRequest(running, [], renderer, compactor, undefined, currentWorkingMemory,
        new TrajectoryModelContextAssembler({ trajectoryStore: store, policy: createModelContextBudgetPolicy({ modelInputBudget: 100000 }) }),
        undefined, undefined, "decide", undefined, undefined);
    const semanticSize = JSON.stringify(semanticPlan.request).length;

    assert.ok(nativeSize < semanticSize, `原生去重后的输入计量 (${nativeSize}) 应该严格小于语义路径 (${semanticSize})`);
});

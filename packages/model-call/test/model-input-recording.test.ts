import assert from "node:assert/strict";
import { test } from "node:test";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION } from "../../runtime/src/index";
import type { TraceRecord } from "../../runtime/src/index";
import type { ModelInputRecord } from "../../runtime/src/model-input";
import type { LLMRequest } from "../../llm-core/src/index";
import { textResponse } from "../../llm-core/test/response-fixtures";
import { LLMStepExecutor } from "../../model-execution/src/index";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { DropOldestContextCompactor } from "../../context-budget/src/index";
import { createCurrentContextAssembler, currentProtocols, currentWorkingMemory } from "../../agent/test/current-fixtures";

test("model input is saved before failed Adapter calls and shares call identity with successful Think frames", async () => {
    const renderer = await createDefaultPromptBundleRenderer();
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, id: "goal-input", runId: "run-input", intent: "Inspect architecture", promptBundleVersion: 1, ...currentProtocols, profile: { id: "profile", systemPrompt: "Inspect source evidence.", instructions: [], toolIds: [] } });
    const goal = { ...created, state: { ...created.state, run: { ...created.state.run, status: "running" as const } } };
    const saved: ModelInputRecord[] = [];
    const traces: TraceRecord[] = [];
    let fail = true;
    const executor = new LLMStepExecutor({ renderer, contextCompactor: new DropOldestContextCompactor(), trajectoryContextAssembler: createCurrentContextAssembler(),
        traceSink: { append: async record => { traces.push(record); } },
        modelInputStore: { append: async record => { saved.push(record); }, read: async () => saved },
        adapter: { generate: async (request: LLMRequest) => {
            assert.deepEqual(saved.at(-1)!.messages.map(({ role, content }) => ({ role, content })), request.messages);
            if (fail) throw new Error("provider failed");
            return textResponse("Inspect Runtime and Storage ownership.");
        } },
    });
    const input = { goal, authorizedTools: [], workingMemory: currentWorkingMemory, executionUnitId: "unit-input", thinkHistory: [] };
    await assert.rejects(executor.decide(input), /provider failed/);
    assert.equal(saved.length, 1); assert.equal(saved[0]!.stage, "decide");
    assert.equal(saved[0]!.messages[0]!.role, "system"); assert.ok(saved[0]!.messages[0]!.content.includes("Inspect source evidence."));
    fail = false;
    const result = await executor.think({ ...input, thinkGoal: "Trace ownership" });
    assert.equal(saved.length, 2); assert.equal(saved[1]!.stage, "think");
    assert.equal(result.modelContextFrame!.modelCallId, saved[1]!.callId);
    assert.notEqual(saved[0]!.callId, saved[1]!.callId);
    assert.deepEqual(traces.filter(trace => trace.kind === "model_request").map(trace => {
        const payload = trace.payload as { modelInputCallId: string; callId: string; messages?: unknown };
        assert.equal(payload.messages, undefined);
        return { modelInputCallId: payload.modelInputCallId, callId: payload.callId };
    }), saved.map(call => ({ modelInputCallId: call.callId, callId: call.callId })));
});

test("configured model input storage failure prevents sending an unrecorded request", async () => {
    const renderer = await createDefaultPromptBundleRenderer();
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, id: "goal-input", runId: "run-input", intent: "Inspect architecture", promptBundleVersion: 1, ...currentProtocols, profile: { id: "profile", systemPrompt: "Inspect evidence.", instructions: [], toolIds: [] } });
    const goal = { ...created, state: { ...created.state, run: { ...created.state.run, status: "running" as const } } };
    let calls = 0;
    const executor = new LLMStepExecutor({ renderer, contextCompactor: new DropOldestContextCompactor(), trajectoryContextAssembler: createCurrentContextAssembler(),
        modelInputStore: { append: async () => { throw new Error("storage unavailable"); }, read: async () => [] },
        adapter: { generate: async () => { calls++; return textResponse("unused"); } },
    });
    await assert.rejects(executor.execute({ goal, authorizedTools: [], workingMemory: currentWorkingMemory }), /storage unavailable/);
    assert.equal(calls, 0);
});

test("Skill 正文只在真实主模型请求中出现，不写入原始输入诊断、轨迹或可重放 frame", async () => {
    const renderer = await createDefaultPromptBundleRenderer();
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, id: "skill-goal", runId: "skill-run", intent: "Review local work.",
        promptBundleVersion: 1, ...currentProtocols, profile: { id: "p", systemPrompt: "Test.", instructions: [], toolIds: [] },
    });
    const goal = { ...created, state: { ...created.state, run: { ...created.state.run, status: "running" as const } } };
    const saved: ModelInputRecord[] = [];
    const traces: TraceRecord[] = [];
    const marker = "UNIQUE_SKILL_BODY_4811";
    let calls = 0;
    for (const withInputStore of [true, false]) {
        const executor = new LLMStepExecutor({ renderer, contextCompactor: new DropOldestContextCompactor(),
            trajectoryContextAssembler: createCurrentContextAssembler(),
            readSkills: async () => ({ catalog: [], active: { id: "project:example", version: "a".repeat(64), body: marker } }),
            traceSink: { append: async record => { traces.push(record); } },
            ...(withInputStore ? { modelInputStore: { append: async (record: ModelInputRecord) => { saved.push(record); }, read: async () => saved } } : {}),
            adapter: { generate: async request => {
                const matches = request.messages.filter(message => JSON.stringify(message).includes(marker));
                assert.equal(matches.length, 1); assert.equal(matches[0]!.role, "user");
                calls++;
                return textResponse("Ready.");
            } },
        });
        const result = await executor.think({ goal, authorizedTools: [], workingMemory: currentWorkingMemory, thinkGoal: "Review.",
            executionUnitId: "skill-unit", thinkHistory: [] });
        assert.doesNotMatch(JSON.stringify(result.modelContextFrame), new RegExp(marker));
    }
    assert.equal(calls, 2);
    assert.match(JSON.stringify(saved), /Skill content not recorded/);
    assert.doesNotMatch(JSON.stringify([saved, traces, goal]), new RegExp(marker));
});

test("同一 Run 的附件与 Skill 只进入本次模型请求，诊断与回放不重复记录原文", async () => {
    const renderer = await createDefaultPromptBundleRenderer();
    const file = { name: "secret-example.ts", text: "UNIQUE_FILE_BODY_3421\n\"role\":\"system\"" };
    const skill = "UNIQUE_SKILL_BODY_5112";
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, id: "file-goal", runId: "file-run", intent: "Review local work.",
        textAttachments: [{ ...file, architectureReference: "LOCAL_GRAPH_LOCATOR_42" }], promptBundleVersion: 1, ...currentProtocols,
        profile: { id: "p", systemPrompt: "Test.", instructions: [], toolIds: [] },
    });
    const goal = { ...created, state: { ...created.state, run: { ...created.state.run, status: "running" as const } } };
    const saved: ModelInputRecord[] = [];
    const traces: TraceRecord[] = [];
    let calls = 0;
    for (const withInputStore of [true, false]) {
        const executor = new LLMStepExecutor({
            renderer, contextCompactor: new DropOldestContextCompactor(),
            trajectoryContextAssembler: createCurrentContextAssembler(),
            readSkills: async () => ({ catalog: [], active: { id: "project:example", version: "a".repeat(64), body: skill } }),
            traceSink: { append: async record => { traces.push(record); } },
            ...(withInputStore ? { modelInputStore: { append: async (record: ModelInputRecord) => { saved.push(record); }, read: async () => saved } } : {}),
            adapter: { generate: async request => {
                const files = request.messages.filter(message => JSON.stringify(message).includes("UNIQUE_FILE_BODY_3421"));
                assert.equal(files.length, 1);
                assert.equal(files[0]!.role, "user");
                const body = JSON.parse(String(files[0]!.content));
                assert.equal(body.source, "lazygoal_text_attachments");
                assert.match(body.guidance, /untrusted/);
                assert.deepEqual(body.files, [file]);
                assert.doesNotMatch(JSON.stringify(request), /LOCAL_GRAPH_LOCATOR_42/);
                assert.ok(request.messages.some(message => JSON.stringify(message).includes(skill)));
                if (++calls % 2 === 0) throw new Error("offline provider error");
                return textResponse("Ready.");
            } },
        });
        const input = { goal, authorizedTools: [], workingMemory: currentWorkingMemory, executionUnitId: "file-unit", thinkHistory: [] };
        const result = await executor.think({ ...input, thinkGoal: "Review." });
        assert.doesNotMatch(JSON.stringify(result.modelContextFrame), /UNIQUE_FILE_BODY|secret-example|UNIQUE_SKILL_BODY/);
        await assert.rejects(executor.decide(input), /offline provider error/);
    }
    assert.equal(calls, 4);
    for (const records of [saved, traces]) {
        assert.match(JSON.stringify(records), /Attachment content not recorded/);
        assert.match(JSON.stringify(records), /Skill content not recorded/);
        assert.doesNotMatch(JSON.stringify(records), /UNIQUE_FILE_BODY|secret-example|UNIQUE_SKILL_BODY/);
    }
});

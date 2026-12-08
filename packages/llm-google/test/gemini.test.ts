import assert from "node:assert/strict";
import { test, afterEach } from "node:test";
import { bashInputBinding, editFileInputBinding, readFileInputBinding, writeFileInputBinding } from "../../tools/src/index";
import {
    createBoundModelOutputContractBundle,
    modelOutputBindings,
    type AgentDecision,
    type BoundModelOutputRequest,
    type DecideOutput,
    type ModelOutputBundle,
} from "../../model-contracts/src/index";
import { createTestToolDefinition, objectInputSchema } from "../../tool-core/test/binding-fixtures";

function createModelOutputContractBundle<Result extends DecideOutput = AgentDecision>(
    request: BoundModelOutputRequest,
): ModelOutputBundle<Result> {
    return createBoundModelOutputContractBundle<Result>(request, modelOutputBindings);
}

import { ExecutionAbortedError, TransientModelRequestFailure } from "../../execution-control/src/index";
import { Gemini, GeminiIncompleteResponseError } from "../src/index";
import {
    LLMRequestModeMismatchError,
    readAssistantText,
    type LLMRequest,
    type LLMStreamEvent,
} from "../../llm-core/src/index";

const dummySchema = {
    type: "object" as const,
    properties: {
        summary: { type: "string" as const },
    },
    required: ["summary"],
    additionalProperties: false,
};

test("Gemini SDK preserves unified executing and checkpoint schemas", async () => {
    const originalFetch = globalThis.fetch;
    const sent: any[] = [];
    globalThis.fetch = async (input, init) => {
        const request = new Request(input, init);
        sent.push(JSON.parse(await request.text()));
        return new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: "{}" }] }, finishReason: "STOP" }] }), {
            headers: { "Content-Type": "application/json" },
        });
    };
    try {
        for (const request of [
            {
                kind: "executing" as const,
                authorizedTools: [
                    { id: "bash", description: "Bash", inputBinding: bashInputBinding },
                    { id: "read_file", description: "Read file", inputBinding: readFileInputBinding },
                    { id: "write_file", description: "Write file", inputBinding: writeFileInputBinding },
                    { id: "edit_file", description: "Edit file", inputBinding: editFileInputBinding },
                ],
            },
            {
                kind: "executing" as const,
                authorizedTools: [
                    { id: "bash", description: "Bash", inputBinding: bashInputBinding },
                    { id: "read_file", description: "Read file", inputBinding: readFileInputBinding },
                    { id: "write_file", description: "Write file", inputBinding: writeFileInputBinding },
                    { id: "edit_file", description: "Edit file", inputBinding: editFileInputBinding },
                ],
            },
            { kind: "checkpoint" as const },
        ]) {
            const bundle = createModelOutputContractBundle(request);
            const before = JSON.stringify(bundle.jsonSchema);
            await createAdapter().generate({ messages: [{ role: "user", content: "Return JSON" }], structuredOutput: { name: bundle.name, schema: bundle.jsonSchema } });
            assert.equal(JSON.stringify(bundle.jsonSchema), before, "conversion must not mutate the shared contract");
            const config = sent.at(-1).generationConfig;
            assert.equal(config.responseJsonSchema, undefined);
            assert.ok(config.responseSchema);
            assert.equal(config.responseSchema.type, "OBJECT");

        }
    } finally {
        globalThis.fetch = originalFetch;
    }
});

function createAdapter() {
    return new Gemini({
        apiKey: "test-api-key",
        model: "gemini-2.5-flash",
    });
}

/**
 * 把旧 SDK client mock 协议转录为 HTTP 层拦截，并在 afterEach 统一还原。
 *
 * @param adapter - 被测适配器；其连接事实提供模型名。
 * @param impl - 收到旧 SDK 形状的 `{model, contents, config}`，返回 `{text}`/`{candidates...}`/抛出异常。
 */
function mockClient(adapter: Gemini, impl: (params: { model: string; contents: unknown; config: Record<string, unknown> }) => unknown): void {
    fetchRestorers.push(installMockedClient(adapter, impl));
}

const fetchRestorers: (() => void)[] = [];
afterEach(() => { while (fetchRestorers.length > 0) fetchRestorers.pop()!(); });

function installMockedClient(adapter: Gemini, impl: (params: { model: string; contents: unknown; config: Record<string, unknown> }) => unknown): () => void {
    const originalFetch = globalThis.fetch;
    const model = (adapter as unknown as { connection: { model: string } }).connection.model;
    globalThis.fetch = async (_input, init) => {
        const bodyText = init?.body === undefined ? "{}" : String(init.body);
        const body = JSON.parse(bodyText) as Record<string, any>;
        const generation = body.generationConfig as Record<string, unknown> | undefined;
        const config: Record<string, unknown> = {
            ...(body.systemInstruction === undefined ? {} : { systemInstruction: body.systemInstruction }),
            ...(generation === undefined ? {} : {
                maxOutputTokens: generation.maxOutputTokens,
                responseMimeType: generation.responseMimeType,
                responseSchema: generation.responseSchema,
            }),
            ...(body.tools === undefined ? {} : { tools: body.tools }),
            ...(body.toolConfig === undefined ? {} : { toolConfig: body.toolConfig }),
        };
        for (const key of Object.keys(config)) {
            if (config[key] === undefined) delete config[key];
        }
        const legacy = { model, contents: body.contents, config };
        const outcome = await impl(legacy);
        if (outcome instanceof Error) throw outcome;
        const result = (outcome ?? {}) as Record<string, any>;
        if (result.candidates !== undefined || result.promptFeedback !== undefined) {
            return new Response(JSON.stringify(result), { headers: { "Content-Type": "application/json" } });
        }
        const parts: unknown[] = typeof result.text === "string" ? [{ text: result.text }] : [];
        return new Response(JSON.stringify({
            candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }],
            ...(result.usageMetadata === undefined ? {} : { usageMetadata: result.usageMetadata }),
        }), {
            headers: { "Content-Type": "application/json" },
        });
    };
    return () => { globalThis.fetch = originalFetch; };
}

test("Gemini 构造与导入零网络请求", () => {
    createAdapter();
});

test("Gemini classifies a temporary HTTP failure without SDK retries", async () => {
    const originalFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = async () => {
        calls += 1;
        return new Response(JSON.stringify({ error: { code: 503, message: "temporarily unavailable" } }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
        });
    };
    try {
        const adapter = createAdapter();
        await assert.rejects(
            adapter.generate({ messages: [{ role: "user", content: "hello" }] }),
            (error: unknown) => error instanceof TransientModelRequestFailure && error.reason === "service_unavailable",
        );
        assert.equal(calls, 1);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test("Gemini in strict mode maps structuredOutput to responseMimeType and responseSchema", async () => {
    const adapter = createAdapter();
    let capturedInput: any = undefined;
    let callCount = 0;

    mockClient(adapter as Gemini, async (params: any) => {
                callCount += 1;
                capturedInput = params;
                return {
                    text: JSON.stringify({ summary: "done" }),
                };
            });

    const request: LLMRequest = {
        messages: [{ role: "user", content: "hi" }],
        structuredOutput: {
            name: "test_output",
            schema: dummySchema,
        },
    };

    const response = await adapter.generate(request);

    assert.equal(callCount, 1);
    assert.equal(readAssistantText(response), JSON.stringify({ summary: "done" }));
    assert.equal(capturedInput.model, "gemini-2.5-flash");
    assert.equal(capturedInput.config?.responseMimeType, "application/json");
    assert.deepEqual(capturedInput.config?.responseSchema, {
        type: "OBJECT",
        properties: { summary: { type: "STRING" } },
        required: ["summary"],
    });
});

test("Gemini preserves valid decision evidence without rewriting", async () => {
    const bundle = createModelOutputContractBundle({ kind: "executing", authorizedTools: [] });
    // 新协议没有完成分支；仍携带 summary 与证据序号的声明分支是阶段完成。
    const value = { result: { kind: "run_stage_complete", stageId: "stage-1", summary: "Verified fix", memoryPatch: null,
        evidenceSequences: [96], contextNotes: null } };
    const adapter = createAdapter();
    const text = JSON.stringify(value);
    mockClient(adapter as Gemini, async () => ({ text }));
    const response = await adapter.generate({ messages: [], structuredOutput: { name: bundle.name, schema: bundle.jsonSchema } });
    assert.equal(readAssistantText(response), text);
    const decoded = bundle.decode(JSON.parse(readAssistantText(response)));
    assert.equal(decoded.kind, "run_stage_complete");
    assert.deepEqual(decoded.kind === "run_stage_complete" ? decoded.evidenceSequences : undefined, [96]);
});

test("Gemini restores compact evidence and rejects invalid formats", async () => {
    const bundle = createModelOutputContractBundle({
        kind: "executing",
        authorizedTools: [{ id: "read_file", description: "Read file", inputBinding: readFileInputBinding }],
    });
    const adapter = createAdapter();
    let responseValue: { result: Record<string, unknown> };
    mockClient(adapter as Gemini, async () => ({ text: JSON.stringify(responseValue) }));

    for (const evidenceSequences of [
        [96],
        null,
        "0,96",
    ]) {
        responseValue = {
            result: {
                kind: "run_stage_complete",
                stageId: "stage-1",
                summary: "Task completed with verified evidence.",
                evidenceSequences,
                contextNotes: null,
                memoryPatch: null,
            },
        };
        const response = await adapter.generate({
            messages: [],
            structuredOutput: { name: bundle.name, schema: bundle.jsonSchema },
        });
        const wire = JSON.parse(readAssistantText(response));
        const expectedEvidence = typeof evidenceSequences === "string" ? [0, 96] : evidenceSequences;
        assert.deepEqual(wire, { result: { ...responseValue.result, evidenceSequences: expectedEvidence } });
        const decision = bundle.decode(wire);
        assert.ok(decision.kind === "run_stage_complete");
        assert.deepEqual(decision.evidenceSequences, expectedEvidence ?? undefined);
    }

    for (const evidenceSequences of [
        "0:96",
        "12,,15",
        "-1,12",
        "9007199254740992,12",
        ["96"],
        [-1],
        [1.5],
    ]) {
        responseValue = {
            result: {
                kind: "run_stage_complete",
                stageId: "stage-1",
                summary: "Task completed with verified evidence.",
                evidenceSequences,
                contextNotes: null,
                memoryPatch: null,
            },
        };
        const response = await adapter.generate({
            messages: [],
            structuredOutput: { name: bundle.name, schema: bundle.jsonSchema },
        });
        assert.deepEqual(JSON.parse(readAssistantText(response)), responseValue, JSON.stringify(evidenceSequences));
        assert.throws(() => bundle.decode(JSON.parse(readAssistantText(response))), JSON.stringify(evidenceSequences));
    }
});

test("Gemini normalizes tool call and removes extraneous summary field", async () => {
    const bundle = createModelOutputContractBundle({
        kind: "executing",
        authorizedTools: [{ id: "read_file", description: "Read file", inputBinding: readFileInputBinding }],
    });
    const adapter = createAdapter();
    const responseValue = {
        result: {
            kind: "tool_call",
            action: { actionId: "act-1", toolId: "read_file", input: { path: "README.md" } },
            summary: "a complete-only field",
        },
    };
    mockClient(adapter as Gemini, async () => ({ text: JSON.stringify(responseValue) }));

    const response = await adapter.generate({
        messages: [],
        structuredOutput: { name: bundle.name, schema: bundle.jsonSchema },
    });
    const decoded = bundle.decode(JSON.parse(readAssistantText(response)));
    assert.equal(decoded.kind, "tool_call");
});

test("Gemini does not fabricate a declared decision for a tool call without an action", async () => {
    const bundle = createModelOutputContractBundle({ kind: "executing", authorizedTools: [] });
    const text = JSON.stringify({
        result: { kind: "tool_call", summary: "Task completed with verified evidence.", memoryPatch: "__lazygoal_null__", evidenceSequences: [] },
    });
    const adapter = createAdapter();
    mockClient(adapter as Gemini, async () => ({ text }));
    const response = await adapter.generate({ messages: [], structuredOutput: { name: bundle.name, schema: bundle.jsonSchema } });
    const wire = JSON.parse(readAssistantText(response));
    // 新协议没有完成分支：缺少 action 的调用不得被补造成任何可解码决策。
    assert.equal("action" in wire.result, false);
    assert.throws(() => bundle.decode(wire));
});

test("Gemini leaves malformed JSON and missing non-nullable fields unchanged", async () => {
    const adapter = createAdapter();
    let content = "not-json";
    mockClient(adapter as Gemini, async () => ({ text: content }));
    const request = { messages: [], structuredOutput: { name: "answer", schema: dummySchema } };
    assert.equal(readAssistantText(await adapter.generate(request)), content);

    content = "{}";
    assert.equal(readAssistantText(await adapter.generate(request)), content);
});

test("Gemini omits native schema when the request has none", async () => {
    const adapter = createAdapter();
    let capturedInput: any = undefined;
    mockClient(adapter as Gemini, async (params: any) => {
                capturedInput = params;
                return { candidates: [{ content: { role: "model", parts: [{ text: "plain" }] }, finishReason: "STOP" }] };
            });
    await adapter.generate({ messages: [{ role: "user", content: "hi" }] });
    assert.equal(capturedInput.config?.responseMimeType, undefined);
    assert.equal(capturedInput.config?.responseSchema, undefined);
});

test("Gemini in prompt_only mode does not send native schema parameters", async () => {
    const adapter = createAdapter();
    let capturedInput: any = undefined;
    let callCount = 0;

    mockClient(adapter as Gemini, async (params: any) => {
                callCount += 1;
                capturedInput = params;
                return {
                    text: "plain text response",
                };
            });

    const request: LLMRequest = {
        messages: [{ role: "user", content: "hi" }],
    };

    const response = await adapter.generate(request);

    assert.equal(callCount, 1);
    assert.equal(readAssistantText(response), "plain text response");
    assert.equal(capturedInput.config?.responseMimeType, undefined);
    assert.equal(capturedInput.config?.responseJsonSchema, undefined);
    assert.equal(capturedInput.config?.responseSchema, undefined);
});

test("Gemini maps request structuredOutput to native schema", async () => {
    const adapter = createAdapter();
    let capturedInput: any = undefined;
    mockClient(adapter as Gemini, async (params: any) => {
                capturedInput = params;
                return { candidates: [{ content: { role: "model", parts: [{ text: "{}" }] }, finishReason: "STOP" }] };
            });
    const request: LLMRequest = {
        messages: [{ role: "user", content: "hi" }],
        structuredOutput: { name: "answer", schema: dummySchema },
    };
    const response = await adapter.generate(request);
    assert.equal(readAssistantText(response), "{}");
    assert.equal(capturedInput.config?.responseMimeType, "application/json");
    assert.notEqual(capturedInput.config?.responseSchema, undefined);
});

test("Gemini propagates SDK error directly without retry or fallback to prompt_only", async () => {
    const adapter = createAdapter();
    let callCount = 0;
    const sdkError = new Error("Google Gen AI API Error: Schema compilation failure");

    mockClient(adapter as Gemini, async () => {
                callCount += 1;
                throw sdkError;
            });

    const request: LLMRequest = {
        messages: [{ role: "user", content: "hi" }],
        structuredOutput: {
            name: "test_output",
            schema: dummySchema,
        },
    };

    await assert.rejects(
        () => adapter.generate(request),
        (error: unknown) => error === sdkError,
    );

    assert.equal(callCount, 1, "Must never retry or degrade upon SDK failure");
});

test("Gemini normalizes usageMetadata into providerMetadata.usage", async () => {
    const adapter = createAdapter();

    mockClient(adapter as Gemini, async () => ({
                text: "ok",
                usageMetadata: {
                    promptTokenCount: 120,
                    candidatesTokenCount: 34,
                    totalTokenCount: 154,
                    cachedContentTokenCount: 50,
                },
            }));

    const response = await adapter.generate({
        messages: [{ role: "user", content: "hi" }],
    });

    assert.deepEqual(
        (response.providerMetadata as Record<string, unknown> | undefined)?.usage,
        {
            inputTokens: 120,
            outputTokens: 34,
            cachedInputTokens: 50,
        },
    );
});

test("Gemini omits cachedInputTokens when cachedContentTokenCount is absent", async () => {
    const adapter = createAdapter();

    mockClient(adapter as Gemini, async () => ({
                text: "ok",
                usageMetadata: {
                    promptTokenCount: 10,
                    candidatesTokenCount: 4,
                    totalTokenCount: 14,
                },
            }));

    const response = await adapter.generate({
        messages: [{ role: "user", content: "hi" }],
    });

    assert.deepEqual(
        (response.providerMetadata as Record<string, unknown> | undefined)?.usage,
        {
            inputTokens: 10,
            outputTokens: 4,
        },
    );
});

test("Gemini omits providerMetadata.usage when response has no usageMetadata", async () => {
    const adapter = createAdapter();

    mockClient(adapter as Gemini, async () => ({
                text: "ok",
            }));

    const response = await adapter.generate({
        messages: [{ role: "user", content: "hi" }],
    });

    assert.equal(
        (response.providerMetadata as Record<string, unknown> | undefined)?.usage,
        undefined,
    );
});

test("Gemini omits providerMetadata.usage when core token counts are non-finite or negative", async () => {
    const adapter = createAdapter();

    mockClient(adapter as Gemini, async () => ({
                text: "ok",
                usageMetadata: {
                    promptTokenCount: Number.POSITIVE_INFINITY,
                    candidatesTokenCount: -3,
                    totalTokenCount: 0,
                },
            }));

    const response = await adapter.generate({
        messages: [{ role: "user", content: "hi" }],
    });

    assert.equal(
        (response.providerMetadata as Record<string, unknown> | undefined)?.usage,
        undefined,
    );
});

test("Gemini passes abort signal to the wire request and handles abort cleanly", async () => {
    const adapter = createAdapter();
    const controller = new AbortController();
    const captured: { signal?: AbortSignal }[] = [];

    const originalFetch = globalThis.fetch;
    fetchRestorers.push(() => { globalThis.fetch = originalFetch; });
    globalThis.fetch = async (_input, init) => {
        const signal = init?.signal ?? undefined;
        if (signal !== undefined) captured.push({ signal });
        return new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: "ok" }] }, finishReason: "STOP" }] }), {
            headers: { "Content-Type": "application/json" },
        });
    };

    const request: LLMRequest = {
        messages: [{ role: "user", content: "hi" }],
        structuredOutput: {
            name: "test_output",
            schema: dummySchema,
        },
    };

    await adapter.generate(request, { signal: controller.signal });
    assert.equal(captured[0]?.signal, controller.signal);

    controller.abort();
    await assert.rejects(
        () => adapter.generate(request, { signal: controller.signal }),
        (error: unknown) => error instanceof ExecutionAbortedError,
    );
});

test("Gemini native adapter applies configured output limit unless request overrides it", async () => {
    const adapter = new Gemini({ apiKey: "key", model: "model", maxOutputTokens: 512 });
    const limits: number[] = [];
    mockClient(adapter as Gemini, async (params: any) => {
        limits.push(params.config.maxOutputTokens);
        return { text: "{}" };
    });
    const request = { messages: [{ role: "user" as const, content: "hi" }], structuredOutput: { name: "answer", schema: dummySchema } };
    await adapter.generate(request);
    await adapter.generate({ ...request, maxOutputTokens: 128 });
    assert.deepEqual(limits, [512, 128]);
});


test("Gemini preserves executing Working Memory updates and rejects task-planning-only operations", async () => {
    const bundle = createModelOutputContractBundle({ kind: "executing", authorizedTools: [{ id: "bash", description: "Bash", inputBinding: bashInputBinding }] });
    const result = { kind: "tool_call", action: { actionId: "a", toolId: "bash", input: { command: "true", timeoutMs: null, sandboxAccess: null } },
        memoryPatch: { protocolVersion: 1, operations: [{ type: "upsert_fact", fact: {
            subject: "test", predicate: "status", value: "passed", stability: "stable", evidenceSequences: [5], scope: null,
        } }] }, contextNotes: null };
    const text = JSON.stringify({ result });
    const adapter = createAdapter();
    mockClient(adapter as Gemini, async () => ({ text }));
    const response = await adapter.generate({ messages: [], structuredOutput: { name: bundle.name, schema: bundle.jsonSchema } });
    assert.equal(readAssistantText(response), text);
    const decoded = bundle.decode(JSON.parse(readAssistantText(response)));
    assert.equal(decoded.kind, "tool_call");
    if (decoded.kind === "tool_call") assert.equal(decoded.memoryPatch?.operations[0]?.type, "upsert_fact");
    assert.ok(!JSON.stringify(bundle.jsonSchema).includes("create_plan_item"));
    assert.throws(() => bundle.decode({ result: { ...result, memoryPatch: { protocolVersion: 1, operations: [{ type: "create_plan_item" }] } } }));
});

test("Gemini strict Schema generates nullable required properties and unconstrained summary", async () => {
    const originalFetch = globalThis.fetch;
    const sent: any[] = [];
    globalThis.fetch = async (input, init) => {
        const request = new Request(input, init);
        sent.push(JSON.parse(await request.text()));
        return new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: "{}" }] }, finishReason: "STOP" }] }), {
            headers: { "Content-Type": "application/json" },
        });
    };
    try {
        const bundle = createModelOutputContractBundle({
            kind: "executing",
            authorizedTools: [{ id: "read_file", description: "Read file", inputBinding: readFileInputBinding }],
        });
        const adapter = createAdapter();
        await adapter.generate({
            messages: [{ role: "user", content: "hi" }],
            structuredOutput: { name: bundle.name, schema: bundle.jsonSchema },
        });

        const config = sent.at(-1).generationConfig;
        const schema = config.responseSchema;
        assert.ok(schema);
        const resultSchema = schema.properties.result;
        assert.ok(resultSchema);
        // 新协议没有完成分支：联合投影的 kind 枚举只列出声明分支。
        assert.equal((resultSchema.properties.kind.enum as string[]).includes("complete"), false);

        // 验证 Req 1.1: 阶段完成分支的必填字段由本地契约声明；Gemini 投影取并集字段与并集必填。
        const localResult = (bundle.jsonSchema as any).properties.result as any;
        const localStageComplete = (localResult.anyOf as any[]).find((branch) => branch.properties?.kind?.enum?.includes("run_stage_complete"));
        assert.ok(localStageComplete);
        const localRequired = localStageComplete.required as string[];
        assert.ok(localRequired.includes("summary"));
        assert.ok(localRequired.includes("evidenceSequences"));
        assert.ok(Array.isArray(resultSchema.required));
        assert.ok((resultSchema.required as string[]).includes("kind"));
        assert.ok((resultSchema.required as string[]).includes("summary"));

        // 验证 Req 1.1: action 为 nullable
        assert.equal(resultSchema.properties.action.nullable, true);

        // 验证 Req 1.2: summary 为 nullable 且无枚举
        assert.equal(resultSchema.properties.summary.nullable, true);
        assert.equal(resultSchema.properties.summary.enum, undefined);

        // 验证 Req 1.3: 保留 action 内部 AST 约束 (如 read_file 的 path)
        assert.ok(resultSchema.properties.action.properties.input.properties.path);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test("Gemini restores response and strips null properties for branched decisions", async () => {
    const bundle = createModelOutputContractBundle({
        kind: "executing",
        authorizedTools: [{ id: "read_file", description: "Read file", inputBinding: readFileInputBinding }],
    });
    const adapter = createAdapter();

    // 1. wait 响应中附带 action: null
    const waitWithNullAction = {
        result: {
            kind: "wait",
            action: null,
            reason: "Waiting for the administrator to grant access",
            memoryPatch: null,
            contextNotes: null,
        },
    };
    mockClient(adapter as Gemini, async () => ({ text: JSON.stringify(waitWithNullAction) }));
    const res1 = await adapter.generate({ messages: [], structuredOutput: { name: bundle.name, schema: bundle.jsonSchema } });
    const parsed1 = JSON.parse(readAssistantText(res1));
    assert.equal("action" in parsed1.result, false);
    const decoded1 = bundle.decode(parsed1);
    assert.equal(decoded1.kind, "wait");

    // 2. tool_call 响应中附带 summary: null, reason: null, error: null
    const toolCallWithNulls = {
        result: {
            kind: "tool_call",
            action: { actionId: "a1", toolId: "read_file", input: { path: "a.txt" } },
            summary: null,
            reason: null,
            error: null,
            memoryPatch: null,
        },
    };
    mockClient(adapter as Gemini, async () => ({ text: JSON.stringify(toolCallWithNulls) }));
    const res2 = await adapter.generate({ messages: [], structuredOutput: { name: bundle.name, schema: bundle.jsonSchema } });
    const parsed2 = JSON.parse(readAssistantText(res2));
    assert.equal("summary" in parsed2.result, false);
    assert.equal("reason" in parsed2.result, false);
    assert.equal("error" in parsed2.result, false);
    const decoded2 = bundle.decode(parsed2);
    assert.equal(decoded2.kind, "tool_call");
});

test("Gemini strips ask_user residue from a tool_call before restoring sentinels", async () => {
    const bundle = createModelOutputContractBundle({
        kind: "executing",
        authorizedTools: [{ id: "submit_answer", description: "Submit answer", inputBinding: createTestToolDefinition("submit_answer", objectInputSchema({ answer: { type: "string" } })).inputBinding }],
    });
    const adapter = createAdapter();
    const modelResponse = {
        result: {
            kind: "tool_call",
            action: {
                actionId: "submit_guava",
                toolId: "submit_answer",
                input: { answer: "Guava" },
            },
            memoryPatch: "__lazygoal_null__",
            questions: [],
        },
    };
    mockClient(adapter as Gemini, async () => ({ text: JSON.stringify(modelResponse) }));

    const response = await adapter.generate({ messages: [], structuredOutput: { name: bundle.name, schema: bundle.jsonSchema } });
    const wire = JSON.parse(readAssistantText(response));
    assert.equal("questions" in wire.result, false);
    assert.equal(wire.result.memoryPatch, null);
    const decoded = bundle.decode(wire);
    assert.equal(decoded.kind, "tool_call");
    assert.equal(decoded.action.toolId, "submit_answer");
});

test("Gemini does not rollback on a sentinel value and keeps corrupted output transparent", async () => {
    const bundle = createModelOutputContractBundle({
        kind: "executing",
        authorizedTools: [{ id: "read_file", description: "Read file", inputBinding: readFileInputBinding }],
    });
    const adapter = createAdapter();

    // 响应包含哨兵值，反向模式匹配成功，不回退
    const validWithSentinel = {
        result: {
            kind: "tool_call",
            action: { actionId: "a1", toolId: "read_file", input: { path: "a.txt" } },
            memoryPatch: "__lazygoal_null__",
        },
    };
    mockClient(adapter as Gemini, async () => ({ text: JSON.stringify(validWithSentinel) }));
    const res = await adapter.generate({ messages: [], structuredOutput: { name: bundle.name, schema: bundle.jsonSchema } });
    assert.equal(JSON.parse(readAssistantText(res)).result.memoryPatch, null);
    assert.equal(bundle.decode(JSON.parse(readAssistantText(res))).kind, "tool_call");

    // 响应严重违背契约（缺少 action 且无 summary），原样输出，严禁制造假数据，由 bundle.decode 明确抛出异常
    const invalidDecision = {
        result: {
            kind: "tool_call",
            action: null,
        },
    };
    mockClient(adapter as Gemini, async () => ({ text: JSON.stringify(invalidDecision) }));
    const resInvalid = await adapter.generate({ messages: [], structuredOutput: { name: bundle.name, schema: bundle.jsonSchema } });
    assert.throws(() => bundle.decode(JSON.parse(readAssistantText(resInvalid))));
});

test("Gemini restores sentinel values on a declared stage branch when structuredOutput is provided", async () => {
    const bundle = createModelOutputContractBundle({ kind: "executing", authorizedTools: [] });
    const text = JSON.stringify({
        result: { kind: "run_stage_update", stageId: "stage-1", baseRevision: 1, reason: "Start inspection",
            target: "Inspect architecture", acceptanceCriteria: ["Read source"], memoryPatch: "__lazygoal_null__", contextNotes: null },
    });
    const adapter = createAdapter();
    mockClient(adapter as Gemini, async () => ({ text }));
    const response = await adapter.generate({ messages: [], structuredOutput: { name: bundle.name, schema: bundle.jsonSchema } });
    const wire = JSON.parse(readAssistantText(response));
    assert.equal(wire.result.memoryPatch, null);
    const decoded = bundle.decode(wire);
    assert.equal(decoded.kind, "run_stage_update");
    assert.equal(decoded.memoryPatch, undefined);
});

test("Gemini restores a normal wait decision with request_think field residue", async () => {
    const bundle = createModelOutputContractBundle({
        kind: "executing",
        allowThink: true,
        authorizedTools: [{ id: "bash", description: "Bash", inputBinding: bashInputBinding }],
    });
    const adapter = createAdapter();
    const text = JSON.stringify({
        result: {
            kind: "wait",
            reason: "The latest commit was inspected; release approval is still pending.",
            memoryPatch: "__lazygoal_null__",
            contextNotes: null,
            goal: "",
        },
    });
    mockClient(adapter as Gemini, async () => ({ text }));

    const response = await adapter.generate({
        messages: [],
        structuredOutput: { name: bundle.name, schema: bundle.jsonSchema },
    });
    const wire = JSON.parse(readAssistantText(response));
    assert.equal("goal" in wire.result, false);
    assert.equal(wire.result.memoryPatch, null);
    assert.equal(bundle.decode(wire).kind, "wait");
});

test("Gemini preserves authorized Tool calls", async () => {
    const bundle = createModelOutputContractBundle({
        kind: "executing",
        authorizedTools: [{
            id: "bash",
            description: "Bash",
            inputBinding: bashInputBinding,
        }],
    });
    const text = JSON.stringify({
        result: {
            kind: "tool_call",
            action: { actionId: "read-1", toolId: "bash", input: { command: "rg --line-number --no-heading --color never -- spec ." } },
            memoryPatch: "__lazygoal_null__",
        },
    });
    const adapter = createAdapter();
    mockClient(adapter as Gemini, async () => ({ text }));
    const response = await adapter.generate({ messages: [], structuredOutput: { name: bundle.name, schema: bundle.jsonSchema } });
    const wire = JSON.parse(readAssistantText(response));
    assert.equal(wire.result.kind, "tool_call");
    assert.equal(wire.result.memoryPatch, null);
    const decoded = bundle.decode(wire);
    assert.equal(decoded.kind, "tool_call");
    assert.equal(decoded.memoryPatch, undefined);
});

test("Gemini strips evidenceSequences residue from a tool_call in normal mode", async () => {
    const bundle = createModelOutputContractBundle({
        kind: "executing",
        authorizedTools: [{
            id: "read_file",
            description: "Read file",
            inputBinding: readFileInputBinding,
        }],
    });
    const text = JSON.stringify({
        result: {
            kind: "tool_call",
            action: { actionId: "act_read_question", toolId: "read_file", input: { path: "question.txt" } },
            memoryPatch: "__lazygoal_null__",
            evidenceSequences: "__lazygoal_absent__",
            summary: null,
        },
    });
    const adapter = createAdapter();
    mockClient(adapter as Gemini, async () => ({ text }));
    const response = await adapter.generate({ messages: [], structuredOutput: { name: bundle.name, schema: bundle.jsonSchema } });
    const wire = JSON.parse(readAssistantText(response));
    assert.equal(wire.result.kind, "tool_call");
    assert.equal(wire.result.memoryPatch, null);
    assert.equal(wire.result.evidenceSequences, undefined);
    assert.equal(wire.result.summary, undefined);
    const decoded = bundle.decode(wire);
    assert.equal(decoded.kind, "tool_call");
    assert.equal(decoded.memoryPatch, undefined);
});

test("Gemini native adapter rejects truncated, blocked and unsupported completions before returning decisions", async () => {
    const adapter = createAdapter();
    for (const finishReason of ["MAX_TOKENS", "SAFETY", "PROHIBITED_CONTENT", "MALFORMED_FUNCTION_CALL"] as const) {
        mockClient(adapter as Gemini, async () => ({
            candidates: [{ content: { role: "model", parts: [{ text: "部分正文" }] }, finishReason }],
        }));
        await assert.rejects(
            adapter.generate({ messages: [{ role: "user", content: "hi" }] }),
            (error: unknown) => error instanceof GeminiIncompleteResponseError && error.code === "GEMINI_INCOMPLETE_RESPONSE",
            finishReason,
        );
    }

    mockClient(adapter as Gemini, async () => ({ promptFeedback: { blockReason: "PROHIBITED_CONTENT" } }));
    await assert.rejects(
        adapter.generate({ messages: [{ role: "user", content: "hi" }] }),
        (error: unknown) => error instanceof GeminiIncompleteResponseError,
    );

    mockClient(adapter as Gemini, async () => ({
        candidates: [{ content: { role: "model", parts: [{ inlineData: { mimeType: "image/png", data: "AAAA" } }] }, finishReason: "STOP" }],
    }));
    await assert.rejects(
        adapter.generate({ messages: [{ role: "user", content: "hi" }] }),
        (error: unknown) => error instanceof LLMRequestModeMismatchError,
    );
});

test("Gemini 转换复杂嵌套 anyOf 工具 Schema 时完全消除 anyOf 并保留平坦结构", async () => {
    const adapter = createAdapter();
    let capturedConfig: any;
    mockClient(adapter as Gemini, async (params: any) => {
        capturedConfig = params.config;
        return {
            candidates: [{
                content: { role: "model", parts: [{ text: "done" }] },
                finishReason: "STOP",
            }],
        };
    });

    const complexToolSchema = {
        type: "object",
        properties: {
            target: { type: "string" },
            memoryPatch: {
                anyOf: [
                    {
                        type: "object",
                        properties: {
                            protocolVersion: { enum: [1] },
                            operations: {
                                type: "array",
                                items: {
                                    anyOf: [
                                        { type: "object", properties: { type: { enum: ["upsert_fact"] }, key: { type: "string" } }, required: ["type", "key"] },
                                        { type: "object", properties: { type: { enum: ["retire_fact"] }, id: { type: "string" } }, required: ["type", "id"] },
                                    ],
                                },
                            },
                        },
                        required: ["protocolVersion", "operations"],
                    },
                    { type: "null" },
                ],
            },
        },
        required: ["target", "memoryPatch"],
    };

    await adapter.generate({
        messages: [{ role: "user", content: "test complex schema" }],
        tools: [{
            id: "system_complete_task",
            description: "complete task",
            parametersSchema: complexToolSchema as any,
        }],
        toolChoice: "required",
    });

    assert.ok(capturedConfig.tools);
    const serialized = JSON.stringify(capturedConfig.tools);
    assert.equal(serialized.includes("anyOf"), false, "Gemini parametersSchema must never contain anyOf");
    assert.equal(capturedConfig.tools[0].functionDeclarations[0].name, "system_complete_task");
    assert.equal(capturedConfig.tools[0].functionDeclarations[0].parameters.type, "OBJECT");
});

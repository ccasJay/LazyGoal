import { CONTEXT_LOOKUP_SOURCE_SCOPE } from "../../model-context/src/index";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readModelMessageText } from "../../llm-core/src/index";

import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import type {
    ModelInferenceView,
    ModelContextLookupResult,
    ModelProfileView,
    ModelToolDefinition,
    ModelWorkingContext,
    ModelContextEpochView,
    NativeModelExchange,
} from "../../model-view/src/index";
import {
    renderRequest,
    renderWorkingContextMessage,
} from "../src/render";
import { omitCoveredProcessMessages } from "../src/process-message-dedup";

const renderer = await createDefaultPromptBundleRenderer();

const profile: ModelProfileView = {
    id: "profile-1",
    name: "示例 Profile",
    systemPrompt: "你是一个严谨的执行代理。",
    instructions: ["先检查输入", "再给出下一步"],
};

const conversation: ModelInferenceView["conversation"] = [
    { role: "user", content: "补充的真实输入", sourceMessageIndex: 0, source: { kind: "user_input", inputId: "input-1" } },
    {
        role: "assistant",
        assistant: { profileId: "profile-1" },
        content: "真实响应",
        sourceMessageIndex: 1,
        source: { kind: "stage_output", executionUnitId: "unit-1" },
    },
];

const readFileTool: ModelToolDefinition = {
    id: "read_file",
    description: "读取工作区内文本文件",
    inputSchema: {
        type: "object",
        properties: { path: { type: "string" } },
    },
};

function buildView(
    workingContext: ModelWorkingContext,
    options: {
        readonly promptBundleVersion?: number;
        readonly conversation?: ModelInferenceView["conversation"];
        readonly authorizedTools?: readonly ModelToolDefinition[];
        readonly contextLookupResult?: ModelContextLookupResult;
    } = {},
): ModelInferenceView {
    return {
        prompt: {
            promptBundleVersion: (options.promptBundleVersion ?? 1) as 1,
            phase: "executing",
            stage: "decide",
            profile,
            memoryProtocol: { kind: "structured" as const, version: 1 as const },
            modelContextProtocol: {
                kind: "trajectory-layered" as const,
                version: 1 as const,
            },
            contextRetrievalProtocol: {
                kind: "bm25-lite" as const,
                version: 1 as const,
            },
        },
        dynamicContext: {
            authorizedTools: options.authorizedTools ?? [],
        },
        conversation: options.conversation ?? conversation,
        workingContext,
        workingMemory: {
            protocolVersion: 1,
            derivedThroughSequence: 0,
            facts: [],
            hypotheses: [],
            blockers: [],
        },
        contextEpoch: {
            protocolVersion: 1,
            epochNumber: 0,
            conversationStartIndex: 0,
            openedAtSequence: 0,
            control: {
                status: "active",
            },
        },
        ...(options.contextLookupResult === undefined
            ? {}
            : { contextLookupResult: options.contextLookupResult }),
    };
}

test("renderRequest 按固定 system → Conversation → 动态 section → 本轮输入组装", () => {
    const workingContext: ModelWorkingContext = {
        phase: "executing",
        intent: "完成示例任务",
        execution: { stepCount: 0 },
    };
    const view = buildView(workingContext);
    const request = renderRequest(view, renderer);

    assert.equal(request.messages.length, 8);
    assert.equal(request.messages[0]?.role, "system");
    assert.equal(readModelMessageText(request.messages[0]!), renderer.render(view.prompt));
    assert.deepEqual(
        request.messages.slice(1, 3),
        conversation.map(({ role, content }) => ({ role, content })),
    );
    assert.ok(request.messages.slice(3, 7).every((message) => message.role === "user"));
    assert.match(readModelMessageText(request.messages[3]!), /section: run_mode/);
    assert.match(readModelMessageText(request.messages[4]!), /section: goal_plan/);
    assert.match(readModelMessageText(request.messages[5]!), /section: authorized_tools/);
    assert.match(readModelMessageText(request.messages[6]!), /section: working_memory/);
    assert.equal(request.messages.at(-1)?.role, "user");
    assert.deepEqual(
        JSON.parse(readModelMessageText(request.messages.at(-1)!)),
        {
            phase: "executing",
            execution: { stepCount: 0 },
        },
    );
});

test("executing 请求使用授权 ToolDefinition 渲染且不授予未授权能力", () => {
    const workingContext: ModelWorkingContext = {
        phase: "executing",
        intent: "完成示例任务",
        execution: { stepCount: 0 },
    };
    const view = buildView(workingContext, {
        authorizedTools: [readFileTool],
    });
    const request = renderRequest(view, renderer);
    const systemContent = readModelMessageText(request.messages[0]!);
    const dynamicText = request.messages.slice(1, -1).map(readModelMessageText).join("\n");

    assert.match(systemContent, /Active Decide Instructions:/);
    assert.doesNotMatch(systemContent, /Plan Phase|probe/i);
    assert.match(systemContent, /trajectory-layered@1/);
    assert.doesNotMatch(systemContent, /read_file/);
    assert.match(dynamicText, /read_file/);
    assert.match(dynamicText, /读取工作区内文本文件/);

    const control = JSON.parse(readModelMessageText(request.messages.at(-1)!));
    assert.equal("preparationInputEvidence" in control, false);
    assert.equal("visibleConversationMessageMap" in control, false);
});

test("Conversation 与 Working Context 保持原始内容，不执行 Nunjucks 语法", () => {
    const view = buildView(
        { phase: "executing", intent: "{% if true %}x{% endif %}", execution: { stepCount: 0 } },
        {
            conversation: [{
                role: "user",
                content: "{{ profile.systemPrompt }}",
                sourceMessageIndex: 0,
                source: { kind: "user_input", inputId: "input-1" },
            }],
        },
    );
    const request = renderRequest(view, renderer);

    assert.equal(readModelMessageText(request.messages[1]!), "{{ profile.systemPrompt }}");
    assert.deepEqual(
        JSON.parse(readModelMessageText(request.messages.at(-1)!)),
        {
            phase: "executing",
            execution: { stepCount: 0 },
        },
    );
});

test("未知 Prompt Bundle 版本在渲染时抛出且不产生任何请求", () => {
    const view = buildView(
        { phase: "executing", intent: "完成示例任务", execution: { stepCount: 0 } },
        { promptBundleVersion: 99 },
    );

    assert.throws(
        () => renderRequest(view, renderer),
        /不支持的 Prompt Bundle 版本 99/,
    );
});

test("工作上下文使用紧凑 JSON，不为控制消息的缩进消耗输入预算", () => {
    const workingContext: ModelWorkingContext = {
        phase: "executing",
        intent: "完成示例任务",
        execution: { stepCount: 0 },
    };

    assert.deepEqual(renderWorkingContextMessage(workingContext), {
        role: "user",
        content: JSON.stringify({ phase: "executing", execution: { stepCount: 0 } }),
    });
});

test("Working Memory 在独立动态 section 中注入，不重复进入本轮控制消息", () => {
    const workingContext: ModelWorkingContext = {
        phase: "executing",
        intent: "完成示例任务",
        execution: { stepCount: 0 },
    };
    const target = buildView(workingContext);
    const request = renderRequest(target, renderer);
    const messages = renderer.renderDynamicSections(target);
    assert.equal(messages.find((message) => message.sectionId === "working_memory")?.role, "user");
    assert.equal("workingMemory" in JSON.parse(readModelMessageText(request.messages.at(-1)!)), false);
});

test("当前请求在控制消息中携带带时效边界的历史 Lookup Result", () => {
    const workingContext: ModelWorkingContext = {
        phase: "executing",
        intent: "完成示例任务",
        execution: { stepCount: 1 },
    };
    const contextLookupResult: ModelContextLookupResult = {
        ...CONTEXT_LOOKUP_SOURCE_SCOPE,
        status: "not_found",
        lookupId: "lookup-1",
        committedThroughSequence: 12,
        reason: "no_context_match",
    };
    const rendered = renderWorkingContextMessage(
        workingContext,
        undefined,
        contextLookupResult,
    );

    assert.deepEqual(JSON.parse(rendered.content), {
        phase: "executing",
        execution: { stepCount: 1 },
        contextLookupResult,
    });
});

test("Epoch-stable 前缀隔离微观 Token 水位并在需要时注入离散检查点信号", () => {
    const workingContext: ModelWorkingContext = {
        phase: "executing",
        intent: "完成示例任务",
        execution: { stepCount: 1 },
    };
    const activeEpoch: ModelContextEpochView = {
        protocolVersion: 1,
        epochNumber: 1,
        conversationStartIndex: 0,
        openedAtSequence: 5,
        control: { status: "active" },
    };
    const renderedActive = renderWorkingContextMessage(
        workingContext,
        undefined,
        undefined,
        activeEpoch,
    );
    const parsedActive = JSON.parse(renderedActive.content);
    assert.equal("intent" in parsedActive, false);
    assert.equal("task" in parsedActive, false);
    assert.equal("contextEpoch" in parsedActive, false);
    assert.equal("checkpointRequired" in parsedActive, false);

    const checkpointEpoch: ModelContextEpochView = {
        ...activeEpoch,
        control: { status: "checkpoint_required", reason: "input_threshold" },
    };
    const renderedCheckpoint = renderWorkingContextMessage(
        workingContext,
        undefined,
        undefined,
        checkpointEpoch,
    );
    const parsedCheckpoint = JSON.parse(renderedCheckpoint.content);
    assert.equal(parsedCheckpoint.checkpointRequired, true);
    assert.equal(parsedCheckpoint.checkpointReason, "input_threshold");
});

test("Step-dynamic 尾部控制消息精简为纯动态增量且剥离冗余 budget", () => {
    const workingContext: ModelWorkingContext = {
        phase: "executing",
        intent: "完成示例任务",
        execution: {
            stepCount: 2,
            previousStep: {
                kind: "action" as const,
                action: {
                    actionId: "act_1",
                    toolId: "test_tool",
                    input: {},
                },
                observation: {
                    kind: "success",
                    output: { text: "ok" },
                },
            },
        },
    };
    const trajectoryContext = {
        measuredAs: "character" as const,
        softOverflow: false,
        hot: [
            {
                executionUnitId: "unit-1",
                goalId: "goal-1",
                runId: "run-1",
                phase: "executing" as const,
                firstSequence: 1,
                lastSequence: 2,
                events: [],
            },
        ],
        warm: [],
        budget: {
            measuredAs: "character" as const,
            modelInputBudget: 100000,
            responseReserve: 10000,
            fixedInput: { unit: "character" as const, count: 5000 },
            historyBudget: 85000,
            warmBudget: 20000,
            hotBudget: 65000,
            softOverflow: false,
        },
    };

    const rendered = renderWorkingContextMessage(
        workingContext,
        trajectoryContext,
    );
    const parsed = JSON.parse(rendered.content);

    assert.equal(parsed.phase, "executing");
    assert.equal(parsed.execution.stepCount, 2);
    assert.equal(parsed.execution.previousStep.action.toolId, "test_tool");
    assert.equal(parsed.trajectoryContext.hot.length, 1);
    assert.equal("budget" in parsed.trajectoryContext, false);
    assert.equal("intent" in parsed, false);
    assert.equal("task" in parsed, false);
});

test("renderRequest 将 runtime_feedback 置于请求末尾，且原生交换被正确嵌入会话历史", () => {
    const workingContext: ModelWorkingContext = {
        phase: "executing",
        intent: "完成示例任务",
        execution: { stepCount: 0 },
    };
    const view = buildView(workingContext);
    const feedbackMsg = {
        role: "user" as const,
        content: JSON.stringify({
            source: "runtime_feedback",
            stage: "decide",
            origin: "review",
            code: "semantic_gap",
            attempt: 1,
            issues: ["缺口"],
        }),
    };
    const otherStageMsg = {
        role: "user" as const,
        content: JSON.stringify({
            source: "runtime_tool_discovery_result",
            tools: [],
        }),
    };

    const request = renderRequest(
        view,
        renderer,
        undefined,
        undefined,
        [otherStageMsg, feedbackMsg],
    );

    const lastMessage = request.messages.at(-1);
    assert.ok(lastMessage);
    assert.equal(lastMessage.role, "user");
    assert.match(lastMessage.content, /"source":\s*"runtime_feedback"/);
});

test("renderRequest 按 Run 顺序交错 priorRunExchanges 与当前 Run 交换，且不倒灌进 WorkingContext JSON", () => {
    const workingContext: ModelWorkingContext = {
        phase: "executing",
        intent: "完成示例任务",
        execution: { stepCount: 1 },
    };
    const baseView = buildView(workingContext);
    const view: ModelInferenceView = {
        ...baseView,
        conversation: [
            { role: "user", content: "先读文件", sourceMessageIndex: 0, source: { kind: "goal_intent", goalId: "goal-1" } },
            { role: "assistant", assistant: { profileId: "profile-1" }, content: "我来检查", sourceMessageIndex: 1, source: { kind: "model_text", modelCallId: "mc-r1", blockIndex: 0 } },
            { role: "assistant", assistant: { profileId: "profile-1" }, content: "已读完，结论如下", sourceMessageIndex: 2, source: { kind: "completion_candidate", candidateId: "cand-1" } },
            { role: "user", content: "继续改它", sourceMessageIndex: 3, source: { kind: "user_input", inputId: "inp-2" } },
        ],
        trajectoryContext: {
            measuredAs: "character",
            softOverflow: false,
            priorRunExchanges: [
                {
                    form: "tool_calls",
                    conversationPosition: 1,
                    responseSequence: 10,
                    settledThroughSequence: 15,
                    modelCallId: "mc-r1",
                    messages: [
                        { role: "assistant", blocks: [{ index: 0, type: "text", format: "plain", text: "我来检查" }, { index: 1, type: "tool_call", callId: "c1", toolId: "read_file", argumentsJson: JSON.stringify({ path: "a.ts" }) }] },
                        { role: "tool", callId: "c1", toolId: "read_file", content: "{\"ok\":true}" },
                    ],
                },
            ],
            hot: [
                {
                    executionUnitId: "unit-r2",
                    goalId: "goal-1",
                    runId: "run-2",
                    phase: "executing",
                    firstSequence: 1,
                    lastSequence: 5,
                    events: [],
                    nativeExchanges: [
                        {
                            form: "tool_calls",
                            conversationPosition: 4,
                            responseSequence: 2,
                            settledThroughSequence: 5,
                            modelCallId: "mc-r2",
                            messages: [
                                { role: "assistant", blocks: [{ index: 0, type: "tool_call", callId: "c2", toolId: "edit_file", argumentsJson: JSON.stringify({ path: "a.ts" }) }] },
                                { role: "tool", callId: "c2", toolId: "edit_file", content: "{\"edited\":true}" },
                            ],
                        },
                    ],
                },
            ],
            warm: [],
            budget: {
                measuredAs: "character",
                modelInputBudget: 100000,
                responseReserve: 10000,
                fixedInput: { unit: "character", count: 5000 },
                historyBudget: 85000,
                warmBudget: 20000,
                hotBudget: 65000,
                softOverflow: false,
            },
        },
    };

    const deduped = omitCoveredProcessMessages(view);
    assert.equal(deduped.conversation.length, 3, "被 priorRunExchanges 覆盖的过程正文应去重");

    const request = renderRequest(deduped, renderer);
    const historyMessages = request.messages.slice(1, 8).map((msg) =>
        msg.role === "tool" ? `tool:${msg.callId}` : `${msg.role}:${readModelMessageText(msg)}`,
    );
    assert.deepEqual(historyMessages, [
        "user:先读文件",
        "assistant:我来检查",
        "tool:c1",
        "assistant:已读完，结论如下",
        "user:继续改它",
        "assistant:",
        "tool:c2",
    ]);

    const workingContextMsg = request.messages.at(-1)!;
    assert.equal(workingContextMsg.role, "user");
    const parsedWorking = JSON.parse(workingContextMsg.content);
    assert.equal("priorRunExchanges" in parsedWorking.trajectoryContext, false);
});

test("renderRequest 只在存在前序 Run 工具交换时提示历史工具，正文回答按位置交错", () => {
    const workingContext: ModelWorkingContext = {
        phase: "executing",
        intent: "继续上一轮结论",
        execution: { stepCount: 1 },
    };
    const baseView = buildView(workingContext);
    const trajectoryContext = (
        priorRunExchanges: readonly NativeModelExchange[],
    ): NonNullable<ModelInferenceView["trajectoryContext"]> => ({
        measuredAs: "character",
        softOverflow: false,
        priorRunExchanges,
        hot: [],
        warm: [],
        budget: {
            measuredAs: "character",
            modelInputBudget: 100000,
            responseReserve: 10000,
            fixedInput: { unit: "character", count: 5000 },
            historyBudget: 85000,
            warmBudget: 20000,
            hotBudget: 65000,
            softOverflow: false,
        },
    });
    const textAnswerExchange: NativeModelExchange = {
        form: "text_answer",
        conversationPosition: 1,
        responseSequence: 10,
        settledThroughSequence: 10,
        modelCallId: "mc-text-answer",
        messages: [{ role: "assistant", blocks: [{ index: 0, type: "text", format: "plain", text: "上一轮结论" }] }],
    };
    const toolExchange: NativeModelExchange = {
        form: "tool_calls",
        conversationPosition: 1,
        responseSequence: 20,
        settledThroughSequence: 24,
        modelCallId: "mc-tool",
        messages: [
            { role: "assistant", blocks: [{ index: 0, type: "tool_call", callId: "c1", toolId: "read_file", argumentsJson: "{}" }] },
            { role: "tool", callId: "c1", toolId: "read_file", content: "{\"ok\":true}" },
        ],
    };

    const textAnswerRequest = renderRequest({
        ...baseView,
        trajectoryContext: trajectoryContext([textAnswerExchange]),
    }, renderer);
    const textAnswerHistory = textAnswerRequest.messages.slice(1, 4).map((message) =>
        message.role === "tool" ? `tool:${message.callId}` : `${message.role}:${readModelMessageText(message)}`,
    );
    assert.deepEqual(textAnswerHistory, [
        "user:补充的真实输入",
        "assistant:上一轮结论",
        "assistant:真实响应",
    ]);
    const textAnswerPayload = JSON.parse(readModelMessageText(textAnswerRequest.messages.at(-1)!));
    assert.equal("priorRunContextNote" in textAnswerPayload, false);

    const toolRequest = renderRequest({ ...baseView, trajectoryContext: trajectoryContext([toolExchange]) }, renderer);
    const toolPayload = JSON.parse(readModelMessageText(toolRequest.messages.at(-1)!));
    assert.match(toolPayload.priorRunContextNote, /historical memory only/);
});

test("Working Context 序列化有界验收条件摘要并保留来源、修订与证据计数", () => {
    const workingContext: ModelWorkingContext = {
        phase: "executing",
        intent: "完成示例任务",
        execution: { stepCount: 1 },
        progress: {
            consecutiveReadOnlyTurns: 0,
            verification: "unknown",
            acceptance: [
                {
                    id: "u_1", source: "user", kind: "metric", label: "latency <= 20ms", status: "failed",
                    assessment: "mandatory", revision: 2, evidenceCount: 1, latestSequence: 8,
                },
                {
                    id: "p_1", source: "project", kind: "command", label: "package.json script \"test\"",
                    status: "unverified", assessment: "advisory", revision: 1, evidenceCount: 0,
                },
            ],
        },
    };
    const payload = JSON.parse(readModelMessageText(renderWorkingContextMessage(workingContext)));
    assert.deepEqual(payload.progress.acceptance, workingContext.progress?.acceptance);
    assert.equal(payload.progress.acceptance[1].assessment, "advisory");
});

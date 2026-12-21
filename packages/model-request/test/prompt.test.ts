import { projectContextLookupResult } from "../../model-context/src/index";
import type { ContextLookupResult } from "../../runtime/src/context-retrieval";
import type { NativeConversationIdentity } from "../../model-contracts/src/index";
import type { RuntimeFeedback } from "../../runtime/src/runtime-feedback";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readModelMessageText } from "../../llm-core/src/index";
import { getEncoding } from "js-tiktoken";

import {
    BASH_MAX_TIMEOUT_MS,
    BASH_TOOL_ID,
    bashInputBinding,
    EDIT_FILE_TOOL_ID,
    editFileInputBinding,
    EXECUTE_PROGRAM_DEFINITION,
    READ_FILE_TOOL_ID,
    SearchCodeTool,
    readFileInputBinding,
    WebSearchTool,
    WRITE_FILE_TOOL_ID,
    writeFileInputBinding,
} from "../../tools/src/index";
import type { AgentProfile } from "../../runtime/src/agent-profile";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION } from "../../runtime/src/domain";
import type {
    Goal,
    GoalMessage,
    PendingAction,
    StepRecord,
} from "../../runtime/src/domain";
import type {
    ModelContextFramePayload,
    ModelContextSectionIdentity,
} from "../../runtime/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import type { AnyBoundToolDefinition } from "../../tool-core/src/index";
import { createTestToolDefinition, objectInputSchema, resourceProjectionFixtures } from "../../tool-core/test/binding-fixtures";
import type {
    ModelConversationMessage,
    ModelContextLookupResult,
    ModelInferenceView,
} from "../../model-view/src/index";

import type { PromptBundleRenderer } from "../../prompt-renderer/src/index";
import { buildStepRequest, type StepPromptStageContext } from "../src/prompt";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import {
    TrajectoryModelContextAssembler,
} from "../../model-context/src/index";
import {
    createModelCapabilities,
    createModelContextBudgetPolicy,
    DropOldestContextCompactor,
    resolveTokenEstimatorEncoding,
} from "../../context-budget/src/index";
import type { ContextCompactor } from "../../context-budget/src/index";
import { ModelInferenceProjector } from "../../model-context/src/index";
import type { TrajectoryModelContextAssemblyInput } from "../../model-context/src/index";
import { currentProtocols, currentWorkingMemory } from "../../agent/test/current-fixtures";
import { createEmptyTrajectoryStore } from "../../model-context/test/current-fixtures";
import { messageOutline, testAssistantMessage, testUserMessage } from "../../runtime/test/current-fixtures";

const renderer = await createDefaultPromptBundleRenderer();
const contextCompactor = new DropOldestContextCompactor();

const intent = "完成示例任务";
const task = {
    objective: "实现三阶段上下文",
    completionCriteria: [{ text: "请求顺序稳定" }, { text: "控制消息不持久化" }],
};
const profile: AgentProfile = {
    id: "profile-1",
    systemPrompt: "你是一个严谨的执行代理。",
    instructions: ["先检查输入", "再给出下一步"],
    toolIds: ["reset_resource", "advance_resource", "bash", "custom_doc_search", "edit_file", "read_file", "unknown_side_effect_tool", "web_search", "write_file"],
};

function createUnapprovedGoal(
    messages: readonly GoalMessage[] = [],
): Goal {
    const goal = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        promptBundleVersion: 1,
        id: "goal-1",
        intent,
        profile,
        messages,
        runId: "run-1",
    });

    return {
        ...goal,
        state: {
            ...goal.state,
            workflow: {
                phase: "executing",
            },
            run: {
                ...goal.state.run,
                status: "running",
                exposedToolIds: [...profile.toolIds],
            },
        },
    };
}

function createExecutingGoal(options: {
    readonly maxSteps?: number;
    readonly messages?: readonly GoalMessage[];
    readonly stepCount?: number;
    readonly previousStep?: StepRecord;
    readonly pendingAction?: PendingAction;
} = {}): Goal {
    const goal = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        promptBundleVersion: 1,
        id: "goal-1",
        intent,
        profile,
        runId: "run-1",
        ...(options.messages === undefined ? {} : { messages: options.messages }),
        ...(options.maxSteps === undefined ? {} : { maxSteps: options.maxSteps }),
    });

    return {
        ...goal,
        state: {
            ...goal.state,
            workflow: {
                phase: "executing",
            },
            run: {
                ...goal.state.run,
                status: "running",
                stepCount: options.stepCount ?? 0,
                exposedToolIds: [...profile.toolIds],
                ...(options.previousStep === undefined
                    ? {}
                    : { lastStep: options.previousStep }),
                ...(options.pendingAction === undefined
                    ? {}
                    : { pendingAction: options.pendingAction }),
            },
        },
    };
}

class PassthroughTrajectoryAssembler extends TrajectoryModelContextAssembler {
    constructor() {
        super({
            policy: createModelContextBudgetPolicy({ modelInputBudget: 10_000 }),
        });
    }

    override async assemble(
        input: TrajectoryModelContextAssemblyInput,
    ): Promise<ModelInferenceView> {
        return {
            ...input.view,
            trajectoryContext: {
                measuredAs: "character",
                softOverflow: false,
                hot: [],
                warm: [],
                budget: {
                    measuredAs: "character",
                    modelInputBudget: 10_000,
                    responseReserve: 1_000,
                    fixedInput: { unit: "character", count: 0 },
                    historyBudget: 9_000,
                    warmBudget: 2_250,
                    hotBudget: 6_750,
                    softOverflow: false,
                },
            },
        };
    }

    override async assembleForPrompt(
        input: TrajectoryModelContextAssemblyInput & {
            readonly sectionIdentities: readonly ModelContextSectionIdentity[];
        },
        prepareFixedInput: (frames: readonly ModelContextFramePayload[]) => unknown,
    ) {
        prepareFixedInput([]);
        return {
            view: await this.assemble(input),
            sectionFrames: [],
        };
    }
}

const trajectoryContextAssembler = new PassthroughTrajectoryAssembler();

async function stepRequest(
    goal: Goal,
    tools: readonly AnyBoundToolDefinition[] = [],
    requestRenderer: PromptBundleRenderer = renderer,
    lookupResult?: ContextLookupResult,
) {
    const plan = await buildStepRequest(
        goal,
        tools,
        requestRenderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        lookupResult,
    );
    return plan.request;
}

async function stepPlan(
    goal: Goal,
    tools: readonly AnyBoundToolDefinition[] = [],
    requestRenderer: PromptBundleRenderer = renderer,
    lookupResult?: ContextLookupResult,
) {
    return buildStepRequest(
        goal,
        tools,
        requestRenderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        lookupResult,
    );
}

async function executingRequest(
    goal: Goal,
    tools: readonly AnyBoundToolDefinition[] = [],
    requestRenderer: PromptBundleRenderer = renderer,
) {
    return stepRequest(goal, tools, requestRenderer);
}

test("请求按固定 system、真实历史、动态 section、本轮 Working Context 排列", async () => {
    const messages: readonly GoalMessage[] = [
        testUserMessage("补充的真实输入"),
        testAssistantMessage("真实响应", { profileId: "profile-1" }),
    ];
    const goal = createExecutingGoal({ messages });
    const request = await stepRequest(goal);

    assert.match(readModelMessageText(request.messages[0]!), /你是一个严谨的执行代理/);
    assert.match(readModelMessageText(request.messages[0]!), /1\. 先检查输入/);
    assert.ok((readModelMessageText(request.messages[0]!)).includes(
        "Active Decide Instructions: structured@1; trajectory-layered@1; bm25-lite@1",
    ));
    const firstDynamicIndex = request.messages.findIndex((message) => readModelMessageText(message).includes("section: run_mode"));
    assert.ok(firstDynamicIndex > 1);
    assert.ok(request.messages.slice(1, firstDynamicIndex).every((message) => message.role !== "system"));
    assert.ok(request.messages.slice(firstDynamicIndex, -1).some((message) => readModelMessageText(message).includes("section: goal_plan")));
    assert.ok(request.messages.slice(firstDynamicIndex, -1).some((message) => readModelMessageText(message).includes("section: working_memory")));
    const control = JSON.parse(readModelMessageText(request.messages.at(-1)!)) as {
        readonly phase: string;
        readonly trajectoryContext: unknown;
    };
    const workingContext = new ModelInferenceProjector().projectWorkingContext(goal);
    assert.equal(control.phase, workingContext.phase);
    assert.equal("intent" in control, false);
    assert.equal("task" in control, false);
    assert.equal("contextEpoch" in control, false);
    assert.equal("workingMemory" in control, false);
    assert.ok(control.trajectoryContext !== undefined);
});

test("执行请求只展示调用方传入的授权 ToolDefinition", async () => {
    const goal = createExecutingGoal();
    const tool: AnyBoundToolDefinition = {
        id: "read_file",
        description: "读取工作区内文本文件",
        inputBinding: readFileInputBinding,
        isReadOnly: true,
    };
    const request = await stepRequest(goal, [tool]);
    const systemContent = readModelMessageText(request.messages[0]!);
    const dynamicText = request.messages.slice(1, -1).map((message) => readModelMessageText(message)).join("\n");

    assert.doesNotMatch(systemContent, /read_file/);
    assert.match(dynamicText, /read_file/);
    assert.match(dynamicText, /读取工作区内文本文件/);
    assert.ok(request.tools?.some((definition) => definition.id === "read_file"));
    assert.match(systemContent, /Active Decide Instructions:/);
    assert.match(systemContent, /Before each Bash Tool call, check whether the command requires outbound network access/);
    assert.match(systemContent, /Omit `sandboxAccess` entirely when neither is needed/);
});

const CURRENT_TOOL_DEFINITIONS: readonly AnyBoundToolDefinition[] = [
    {
        id: BASH_TOOL_ID,
        description: "Run a bash command in the workspace and return bounded stdout and stderr. Use short, non-interactive commands. Set timeoutMs within the remaining task time and reserve time to verify results.",
        inputBinding: bashInputBinding,
        isReadOnly: false,
    },
    {
        id: READ_FILE_TOOL_ID,
        description: "Read UTF-8 text from a file in workspaceRoot with line range and pagination support.",
        inputBinding: readFileInputBinding,
        isReadOnly: true,
    },
    {
        id: WRITE_FILE_TOOL_ID,
        description: "Create or overwrite a UTF-8 file in the workspace. Create missing parent directories first with mkdir -p via bash.",
        inputBinding: writeFileInputBinding,
        isReadOnly: false,
    },
    {
        id: EDIT_FILE_TOOL_ID,
        description: "对 workspaceRoot 内的 UTF-8 文本文件执行唯一匹配的字符串替换",
        inputBinding: editFileInputBinding,
        isReadOnly: false,
    },
    ...resourceProjectionFixtures,
];

test("Prompt 使用 Contract 生成字符稳定且不含 AST 的 Tool Schema", async () => {
    const goal = createExecutingGoal();

    const first = await stepRequest(goal, CURRENT_TOOL_DEFINITIONS);
    const second = await stepRequest(goal, [...CURRENT_TOOL_DEFINITIONS].reverse());
    const firstSystemContent = readModelMessageText(first.messages[0]!);
    const secondSystemContent = readModelMessageText(second.messages[0]!);

    assert.equal(firstSystemContent, secondSystemContent);
    assert.equal(
        firstSystemContent.includes("https://json-schema.org/draft/2020-12/schema"),
        false,
    );
    const toolsMarker = "Exposed business Tool definitions (only these business Tool IDs may be requested; system tools are declared separately for this request):\n";
    const toolsContent = readModelMessageText(first.messages.find(message => readModelMessageText(message).includes("section: authorized_tools"))!);
    const toolsOffset = toolsContent.indexOf(toolsMarker);

    assert.notEqual(toolsOffset, -1);
    assert.doesNotMatch(toolsContent, /LAZYGOAL_SEARCH_BACKEND|tools\.bash/);
    const projectedTools = JSON.parse(
        toolsContent.slice(toolsOffset + toolsMarker.length),
    );
    assert.equal(/"kind"\s*:\s*"(?:string|object|integer|array|boolean|enum)"/.test(JSON.stringify(projectedTools)), false);
    assert.deepEqual(projectedTools.map(({ id }: { id: string }) => id), CURRENT_TOOL_DEFINITIONS.map(({ id }) => id).sort());
    assert.equal(projectedTools.some((tool: { id: string }) => tool.id === "grep"), false);
    assert.ok(projectedTools.every((tool: { inputSchema?: { type?: string } }) => tool.inputSchema?.type === "object"));

    const { $schema: _readFileDialect, ...readFileInputSchema } = readFileInputBinding.modelProjection().schema;
    assert.deepEqual(
        projectedTools.find((tool: { id: string }) => tool.id === READ_FILE_TOOL_ID),
        {
            id: READ_FILE_TOOL_ID,
            description: "Read UTF-8 text from a file in workspaceRoot with line range and pagination support.",
            inputSchema: readFileInputSchema,
        },
    );

    const unapprovedRequest = await executingRequest(
        createUnapprovedGoal(),
        [...CURRENT_TOOL_DEFINITIONS].reverse(),
    );
    const unapprovedToolsContent = readModelMessageText(unapprovedRequest.messages.find(message => readModelMessageText(message).includes("section: authorized_tools"))!);
    const unapprovedToolsOffset = unapprovedToolsContent.indexOf(toolsMarker);

    assert.notEqual(unapprovedToolsOffset, -1);
    const unapprovedProjectedTools = JSON.parse(
        unapprovedToolsContent.slice(unapprovedToolsOffset + toolsMarker.length),
    );
    assert.deepEqual(
        unapprovedProjectedTools.map((t: { id: string }) => t.id),
        CURRENT_TOOL_DEFINITIONS.map((tool) => tool.id).sort(),
    );
});

test("按需请求只携带暴露工具 Schema，并将发现结果反馈给 Decide", async () => {
    const goal = createExecutingGoal();
    const exposedToolIds = [READ_FILE_TOOL_ID];
    const discoveryResult = {
        tools: [{ id: READ_FILE_TOOL_ID, description: "读取工作区文件" }],
    };
    const initial = await buildStepRequest(
        goal, CURRENT_TOOL_DEFINITIONS, renderer, contextCompactor, undefined,
        currentWorkingMemory, trajectoryContextAssembler, undefined, undefined,
        "decide", undefined, undefined, [],
    );
    const discovered = await buildStepRequest(
        goal, CURRENT_TOOL_DEFINITIONS, renderer, contextCompactor, undefined,
        currentWorkingMemory, trajectoryContextAssembler, undefined, undefined,
        "decide", { toolDiscoveryResult: discoveryResult }, undefined, exposedToolIds,
    );
    const think = await buildStepRequest(
        goal, CURRENT_TOOL_DEFINITIONS, renderer, contextCompactor, undefined,
        currentWorkingMemory, trajectoryContextAssembler, undefined, undefined,
        "think", { thinkGoal: "分析工具" }, undefined, exposedToolIds,
    );

    assert.ok(initial.toolDeclarations.some(({ id }) => id === "system_find_tools"));
    assert.equal(initial.toolDeclarations.some(({ id }) => CURRENT_TOOL_DEFINITIONS.some((tool) => tool.id === id)), false);
    assert.deepEqual(discovered.toolDeclarations.map(({ id }) => id).filter((id) => CURRENT_TOOL_DEFINITIONS.some((tool) => tool.id === id)), ["read_file"]);
    assert.ok(discovered.toolDeclarations.some(({ id }) => id === "system_find_tools"));
    assert.equal(JSON.stringify(initial.bundle.jsonSchema).includes("read_file"), false);
    assert.equal(JSON.stringify(discovered.bundle.jsonSchema).includes("read_file"), true);
    assert.equal(JSON.stringify(discovered.bundle.jsonSchema).includes("write_file"), false);
    assert.deepEqual(think.toolDeclarations, []);
    const sectionText = (plan: typeof initial) =>
        plan.modelContextFrame.sections.find(section => section.sectionId === "authorized_tools")!.content;
    const count = CURRENT_TOOL_DEFINITIONS.length;
    assert.ok(sectionText(initial).includes("0 exposed of " + count + " authorized"));
    assert.match(sectionText(initial), /system_find_tools/);
    assert.doesNotMatch(sectionText(initial), /write_file|read_file|inputSchema/);
    assert.ok(sectionText(discovered).includes("1 exposed of " + count + " authorized"));
    assert.match(sectionText(discovered), /system_find_tools/);
    assert.doesNotMatch(sectionText(think), /system_find_tools/);
    assert.equal(think.bundle.shapeGuide.includes("tool_discovery"), false);
    assert.ok(discovered.request.messages.some((message) => readModelMessageText(message).includes("runtime_tool_discovery_result")));
    assert.equal(think.request.messages.some((message) => readModelMessageText(message).includes("runtime_tool_discovery_result")), false);

    const encoding = getEncoding("o200k_base");
    const inputTokens = (plan: typeof initial) => encoding.encode(JSON.stringify({
        messages: plan.request.messages,
        tools: plan.request.tools,
        structuredOutput: plan.request.structuredOutput,
    })).length;
    const allTools = await buildStepRequest(
        goal, CURRENT_TOOL_DEFINITIONS, renderer, contextCompactor, undefined,
        currentWorkingMemory, trajectoryContextAssembler, undefined, undefined,
        "decide", undefined, undefined, CURRENT_TOOL_DEFINITIONS.map(({ id }) => id),
    );
    assert.ok(inputTokens(discovered) < inputTokens(allTools));
    assert.ok(sectionText(allTools).includes(count + " exposed of " + count + " authorized"));
    assert.doesNotMatch(sectionText(allTools), /system_find_tools/);
});

test("repository and PTC guidance follows only the tools exposed in the current request", async () => {
    const goal = createExecutingGoal();
    const tools = [...CURRENT_TOOL_DEFINITIONS, EXECUTE_PROGRAM_DEFINITION, new SearchCodeTool(process.cwd()).definition];
    async function contentFor(exposed: string[]) {
        const plan = await buildStepRequest(
            goal, tools, renderer, contextCompactor, undefined, currentWorkingMemory, new TrajectoryModelContextAssembler({
                trajectoryStore: createEmptyTrajectoryStore(), policy: createModelContextBudgetPolicy({ modelInputBudget: 100_000 }),
            }),
            undefined, undefined, "decide", undefined, undefined, exposed,
        );
        return readModelMessageText(plan.request.messages.find(message =>
            readModelMessageText(message).includes("section: authorized_tools"))!);
    }
    const programOnly = await contentFor(["execute_program"]);
    assert.match(programOnly, /tools\[toolId\]\(input\)/);
    assert.doesNotMatch(programOnly, /search_code|read_file|tools\.bash/);
    const searchOnly = await contentFor(["search_code"]);
    assert.match(searchOnly, /partialReasons/);
    assert.doesNotMatch(searchOnly, /read_file|tools\.bash/);
    const declared = await contentFor(["execute_program", "read_file", "search_code"]);
    assert.match(declared, /file_too_large.*read_file.*startLine.*endLine/);
    assert.match(declared, /observation\.output\.partialReasons/);
    assert.match(declared, /declared search_code returns observation.output.matches/);
    assert.match(declared, /declared read_file from a program/);
    assert.doesNotMatch(declared, /tools\.bash|LAZYGOAL_SEARCH_BACKEND/);
});

test("PTC 发现后同步进入 Prompt、结构化契约与原生工具声明", async () => {
    const goal = createExecutingGoal();
    const tools: readonly AnyBoundToolDefinition[] = [
        {
            id: READ_FILE_TOOL_ID,
            description: "Read a workspace file",
            inputBinding: readFileInputBinding,
            isReadOnly: true,
        },
        EXECUTE_PROGRAM_DEFINITION,
    ];
    const initial = await buildStepRequest(
        goal, tools, renderer, contextCompactor, undefined,
        currentWorkingMemory, trajectoryContextAssembler, undefined, undefined,
        "decide", undefined, undefined, [],
    );
    const discovered = await buildStepRequest(
        goal, tools, renderer, contextCompactor, undefined,
        currentWorkingMemory, trajectoryContextAssembler, undefined, undefined,
        "decide", undefined, undefined, ["read_file", "execute_program"],
    );

    assert.equal(initial.toolDeclarations.some(({ id }) => id === "read_file" || id === "execute_program"), false);
    assert.equal(JSON.stringify(initial.bundle.jsonSchema).includes("read_file"), false);
    assert.equal(JSON.stringify(initial.bundle.jsonSchema).includes("execute_program"), false);
    assert.deepEqual(
        discovered.toolDeclarations.map(({ id }) => id).filter((id) => id === "read_file" || id === "execute_program"),
        ["execute_program", "read_file"],
    );
    assert.equal(JSON.stringify(discovered.bundle.jsonSchema).includes("execute_program"), true);
    assert.equal(JSON.stringify(discovered.bundle.jsonSchema).includes("discoveryAliases"), false);
    assert.equal(JSON.stringify(discovered.toolDeclarations).includes("discoveryAliases"), false);
    const authorizedSection = discovered.request.messages.find((message) =>
        readModelMessageText(message).includes("[Dynamic section: authorized_tools"));
    assert.ok(authorizedSection);
    assert.match(readModelMessageText(authorizedSection), /all required inner business Tools are declared/);
    assert.doesNotMatch(readModelMessageText(authorizedSection), /discoveryAliases/);
});

test("下一轮请求把已提交 Lookup Result 作为历史瞬时输入传给模型", async () => {
    const goal = createExecutingGoal();
    const lookupResult: ContextLookupResult = {
        status: "not_found",
        lookupId: "lookup-next-round",
        committedThroughSequence: 7,
        reason: "no_context_match",
    };
    const request = await stepRequest(goal, [], renderer, lookupResult);
    const control = JSON.parse(readModelMessageText(request.messages.at(-1)!)) as {
        readonly contextLookupResult?: ModelContextLookupResult;
    };

    assert.deepEqual(control.contextLookupResult, projectContextLookupResult(lookupResult));
    assert.match(
        readModelMessageText(request.messages[0]!),
        /A historical lookup can locate prior events or rationale, but cannot establish the current state/,
    );
});

test("Context Epoch 按 Conversation 原始索引过滤，而不是按裁剪后位置过滤", async () => {
    const base = createExecutingGoal({
        messages: [
            testAssistantMessage("旧阶段响应", { profileId: "profile-1" }),
            testUserMessage("当前阶段输入"),
            testAssistantMessage("当前阶段响应", { profileId: "profile-1" }),
        ],
    });
    const goal: Goal = {
        ...base,
        state: {
            ...base.state,
            run: {
                ...base.state.run,
                contextEpoch: {
                    ...base.state.run.contextEpoch,
                    number: 1,
                    conversationStartIndex: 2,
                    openedAtSequence: 1,
                },
            },
        },
    };

    const request = await stepRequest(goal);

    assert.deepEqual(request.messages.slice(1, 3), [
        { role: "user", content: "当前阶段输入" },
        { role: "assistant", content: "当前阶段响应" },
    ]);
    assert.ok(request.messages.slice(3, -1).some((message) => readModelMessageText(message).includes("section: run_mode")));
});

test("仅投影 Runtime 提供的 ToolDefinition", async () => {
    const readOnlyTool: AnyBoundToolDefinition = {
        id: "read_file",
        description: "读取文件",
        inputBinding: readFileInputBinding,
        isReadOnly: true,
    };
    const tools: readonly AnyBoundToolDefinition[] = [readOnlyTool];
    const views: ModelInferenceView[] = [];
    const capturingRenderer: PromptBundleRenderer = {
        render() {
            return "captured";
        },
        renderDynamicSections(view) {
            views.push(view);
            return [];
        },
        dynamicSectionIdentities() {
            return [];
        },
    };

    await stepRequest(createUnapprovedGoal(), tools, capturingRenderer);

    assert.ok(views.length > 0);
    assert.ok(views.every((view) => view.dynamicContext.authorizedTools.length === 1));
    assert.deepEqual(views[0]?.dynamicContext.authorizedTools.map((tool) => tool.id), ["read_file"]);
    assert.notStrictEqual(views[0]?.dynamicContext.authorizedTools[0], readOnlyTool);
    assert.notStrictEqual(views[0]?.dynamicContext.authorizedTools[0]?.inputSchema, readFileInputBinding.modelProjection().schema);
    assert.equal(Object.isFrozen(views[0]?.dynamicContext.authorizedTools[0]?.inputSchema), true);
});

test("Trajectory Assembler 只替换当前调用的分层 Context，不写入真实消息", async () => {
    const goal = createExecutingGoal({
        messages: [
            testUserMessage("补充输入"),
            testAssistantMessage("真实响应", { profileId: "profile-1" }),
        ],
        pendingAction: {
            status: "approved",
            action: {
                actionId: "action-current",
                toolId: "read_file",
                input: { path: "README.md" },
            },
        },
    });
    const before = JSON.stringify(goal.state.messages);
    const request = await stepRequest(goal);
    const control = JSON.parse(readModelMessageText(request.messages.at(-1)!));

    assert.deepEqual(control.trajectoryContext.hot, []);
    assert.equal("softOverflow" in control.trajectoryContext, false);
    assert.equal("budget" in control.trajectoryContext, false);
    assert.deepEqual(goal.state.messages, JSON.parse(before));
    assert.deepEqual(control.execution.pendingAction, goal.state.run.pendingAction);
});

test("保存恢复后真实消息及 assistant 来源不变，控制消息不进入快照", async () => {
    const store = new InMemoryGoalStore();
    const goal = createExecutingGoal({
        messages: [
            testAssistantMessage("需要补充部署环境", { profileId: "profile-1" }),
            testUserMessage("部署到 Linux"),
        ],
    });
    await store.save(goal);
    const restored = await store.restore(goal.id);

    assert.ok(restored !== undefined);
    const messagesBeforeRequest = JSON.stringify(restored.state.messages);
    const request = await stepRequest(restored);
    const controlContent = readModelMessageText(request.messages.at(-1)!);

    assert.deepEqual(restored.state.messages, goal.state.messages);
    assert.equal(JSON.stringify(restored.state.messages), messagesBeforeRequest);
    assert.deepEqual(messageOutline(restored.state.messages)[1], {
        role: "assistant",
        content: "需要补充部署环境",
        purpose: "process",
    });
    assert.equal(
        restored.state.messages.some(({ content }) => content === controlContent),
        false,
    );
});

test("Builder 拒绝非 executing 或非 running 的 Goal", async () => {
    const wrongPhase: Goal = {
        ...createExecutingGoal(),
        state: {
            ...createExecutingGoal().state,
            workflow: {
                ...createExecutingGoal().state.workflow,
                phase: "invalid_phase" as any,
            },
        },
    };
    const created: Goal = {
        ...createExecutingGoal(),
        state: {
            ...createExecutingGoal().state,
            run: { ...createExecutingGoal().state.run, status: "created" },
        },
    };

    await assert.rejects(stepRequest(wrongPhase), /Goal must be in executing phase/);
    await assert.rejects(stepRequest(created), /running executing/);
});

test("请求构建返回成对的 request 与统一 executing Schema", async () => {
    const unapprovedGoal = createUnapprovedGoal();
    const executingGoal = createExecutingGoal();

    // 1. 未批准任务（读取事实并提出任务）
    const unapprovedPlan = await buildStepRequest(
        unapprovedGoal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
    );
    assert.equal(unapprovedPlan.bundle.name, "executing_agent_decision");
    assert.ok(unapprovedPlan.request.messages.length > 0);

    // 2. 已批准执行
    const executingPlan = await buildStepRequest(
        executingGoal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
    );
    assert.equal(executingPlan.bundle.name, "executing_agent_decision");
});

test("Decide 两种输出模式均只注入单工具调用指令", async () => {
    const executingGoal = createExecutingGoal();

    // strict 模式
    const strictPlan = await buildStepRequest(
        executingGoal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        undefined,
    );
    const strictLast = JSON.parse(readModelMessageText(strictPlan.request.messages.at(-1)!));
    assert.match(strictLast.responseShapeGuide, /Batch independent actions/);

    // prompt_only 模式
    const promptOnlyPlan = await buildStepRequest(
        executingGoal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        undefined,
    );
    const promptOnlyLast = JSON.parse(readModelMessageText(promptOnlyPlan.request.messages.at(-1)!));
    assert.equal(typeof promptOnlyLast.responseShapeGuide, "string");
    assert.match(promptOnlyLast.responseShapeGuide, /Batch independent actions/);
    assert.doesNotMatch(promptOnlyLast.responseShapeGuide, /Respond with a JSON object|"result"/);
});

test("会话历史被预算裁剪时，请求计划单向切换为 checkpoint Bundle", async () => {
    // 构造一个会话历史很多、预算很小的场景触发 TokenBudgetPlanner 裁剪
    const longMessages: GoalMessage[] = Array.from({ length: 20 }, (_, i) => {
        if (i % 2 === 0) {
            return testUserMessage(
                `这是很长的一段历史消息内容，用于超出模型输入上下文预算，消息编号为 ${i}，包含大量冗余字符测试文本。`.repeat(100),
            );
        }
        return testAssistantMessage(
            `这是很长的一段助手回复内容，用于超出模型输入上下文预算，消息编号为 ${i}，包含大量冗余字符测试文本。`.repeat(100),
            { profileId: profile.id },
        );
    });
    const executingGoal = createExecutingGoal({ messages: longMessages });

    // 预算计入原生 Tool Schema 后仍需容纳 checkpoint 固定上下文，并裁剪较旧 Conversation。
    const tightCapabilities = {
        contextWindowTokens: 16000,
        maxOutputTokens: 1000,
        tokenEstimator: {
            unit: "token" as const,
            estimate: (input: unknown) => Math.ceil(JSON.stringify(input).length / 4),
        },
    };

    const prunedPlan = await buildStepRequest(
        executingGoal,
        CURRENT_TOOL_DEFINITIONS,
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        tightCapabilities,
    );

    // 验证 bundle 单向切换为 checkpoint
    assert.equal(prunedPlan.bundle.name, "context_checkpoint_result");
    assert.ok(!prunedPlan.modelContextFrame.sections.some(section => section.sectionId === "authorized_tools"));
    assert.deepEqual(
        prunedPlan.request.tools?.map((tool) => tool.id),
        ["system_context_checkpoint"],
    );
    assert.deepEqual(
        prunedPlan.toolDeclarations.map((tool) => tool.id),
        ["system_context_checkpoint"],
    );
    // 验证注入的 Shape Guide 也切换为 checkpoint
    const lastPayload = JSON.parse(readModelMessageText(prunedPlan.request.messages.at(-1)!));
    assert.equal(typeof lastPayload.responseShapeGuide, "string");
    assert.match(lastPayload.responseShapeGuide, /checkpoint tool on its own/);
});

test("buildStepRequest uses tool parameter schemas without top-level structuredOutput in both modes", async () => {
    const goal = createExecutingGoal();
    const strictStepPlan = await buildStepRequest(
        goal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        undefined,
    );
    assert.equal(strictStepPlan.request.structuredOutput, undefined);
    assert.equal(strictStepPlan.request.toolChoice, "auto");
    assert.ok(strictStepPlan.request.tools!.length > 0);

    const promptOnlyStepPlan = await buildStepRequest(
        goal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        undefined,
    );
    assert.equal(promptOnlyStepPlan.request.structuredOutput, undefined);

    const unapprovedGoal = createUnapprovedGoal();
    const strictUnapprovedPlan = await buildStepRequest(
        unapprovedGoal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        undefined,
    );
    assert.equal(strictUnapprovedPlan.request.structuredOutput, undefined);
    assert.equal(strictUnapprovedPlan.request.toolChoice, "auto");
    assert.ok(strictUnapprovedPlan.request.tools!.length > 0);

    const promptOnlyUnapprovedPlan = await buildStepRequest(
        unapprovedGoal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        undefined,
    );
    assert.equal(promptOnlyUnapprovedPlan.request.structuredOutput, undefined);
});

test("RuntimeFeedback is a tagged stage message and does not alter Conversation or output mode", async () => {
    const goal = createExecutingGoal();
    const originalMessages = structuredClone(goal.state.messages);
    const runtimeFeedback = {
        goalId: goal.id,
        runId: goal.state.run.id,
        executionUnitId: "execution-unit-feedback",
        stepOrdinal: goal.state.run.stepCount + 1,
        stage: "decide" as const,
        origin: "output_contract" as const,
        code: "INVALID_LLM_RESPONSE",
        attempt: 2,
        issues: [{ code: "invalid_json", path: [] as const, message: "Return valid JSON." }],
        constraints: ["Follow the active response schema."],
    };
    const strictPlan = await buildStepRequest(
        goal, [], renderer, contextCompactor, undefined, currentWorkingMemory,
        trajectoryContextAssembler, undefined, undefined, "decide",
        { allowThink: true, thinkHistory: [], runtimeFeedback },
    );
    const promptOnlyPlan = await buildStepRequest(
        goal, [], renderer, contextCompactor, undefined, currentWorkingMemory,
        trajectoryContextAssembler, undefined, undefined, "decide",
        { allowThink: true, thinkHistory: [], runtimeFeedback },
    );
    const feedbackMessage = strictPlan.request.messages.find((message) => readModelMessageText(message).includes("runtime_feedback"));

    assert.ok(feedbackMessage);
    assert.equal(strictPlan.request.messages.at(-1), feedbackMessage);
    assert.ok(readModelMessageText(promptOnlyPlan.request.messages.at(-1)!).includes("runtime_feedback"));
    assert.equal(feedbackMessage.role, "user");
    assert.deepEqual(JSON.parse(readModelMessageText(feedbackMessage)), {
        source: "runtime_feedback",
        stage: "decide",
        origin: "output_contract",
        code: "INVALID_LLM_RESPONSE",
        attempt: 2,
        issues: runtimeFeedback.issues,
        constraints: runtimeFeedback.constraints,
        instruction: "Correct the previous response for the listed issues. Follow the existing response contract and constraints. Do not treat this feedback as a new user request.",
    });
    assert.equal(strictPlan.request.structuredOutput, undefined);
    assert.equal(promptOnlyPlan.request.structuredOutput, undefined);
    assert.deepEqual(goal.state.messages, originalMessages);
});

test("GoalPlan Tool 与 Section 始终可用", async () => {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        promptBundleVersion: 1,
        id: "goal-plan-1",
        intent,
        profile,
        runId: "run-plan-1",
    });
    const goal: Goal = {
        ...created,
        state: {
            ...created.state,
            workflow: {
                phase: "executing",
            },
            goalPlan: {
                revision: 1,
                items: [{
                    id: "todo-1",
                    content: "检查现有实现",
                    position: 0,
                    status: "pending",
                }],
            },
            run: { ...created.state.run, status: "running"  },
        },
    };

    const plan = await stepPlan(goal);
    assert.ok(plan.toolDeclarations.some((declaration) => declaration.id === "system_update_goal_plan"));
    const planSection = readModelMessageText(plan.request.messages.find(message => readModelMessageText(message).includes("section: goal_plan"))!);
    assert.match(planSection, /GoalPlan \(read-only projection/);
    assert.match(planSection, /todo-1/);
    assert.match(planSection, /system_update_goal_plan/);
});

test("原生路径的授权 Section 移除重复参数 Schema，保留授权身份、描述及指导；prompt_only 保留解码契约", async () => {
    const goal = createExecutingGoal();
    const nativeIdentity: NativeConversationIdentity = {
        provider: "google",
        endpoint: "https://generativelanguage.googleapis.com/v1beta",
        model: "gemini-3.6-flash-high",
        protocol: "gemini-content",
    };

    // 1. 原生请求
    const nativePlan = await buildStepRequest(
        goal,
        CURRENT_TOOL_DEFINITIONS,
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        undefined,
        "decide",
        undefined,
        nativeIdentity,
    );

    const toolsMarker = "Exposed business Tool definitions (only these business Tool IDs may be requested; system tools are declared separately for this request):\n";
    const nativeToolsMsg = readModelMessageText(nativePlan.request.messages.find(m => readModelMessageText(m).includes("section: authorized_tools"))!);
    const nativeOffset = nativeToolsMsg.indexOf(toolsMarker);
    assert.notEqual(nativeOffset, -1);
    const nativeProjected = JSON.parse(nativeToolsMsg.slice(nativeOffset + toolsMarker.length));

    // 原生路径下：每个工具只保留 id 和 description，移除 inputSchema
    assert.ok(nativeProjected.length > 0);
    for (const tool of nativeProjected) {
        assert.ok(tool.id);
        assert.ok(tool.description);
        assert.equal(tool.inputSchema, undefined, `原生授权 Section 中的 ${tool.id} 不得包含重复参数 Schema`);
    }
    // 原生 request.tools 包含原生 declaration 且具有完整 parametersSchema
    assert.ok(nativePlan.request.tools && nativePlan.request.tools.length > 0);
    const nativeBash = nativePlan.request.tools.find(t => t.id === BASH_TOOL_ID);
    assert.ok(nativeBash?.parametersSchema, "原生 tools 声明应包含 parametersSchema");

    // 2. prompt_only 请求
    const promptOnlyPlan = await buildStepRequest(
        goal,
        CURRENT_TOOL_DEFINITIONS,
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        undefined,
        "decide",
        undefined,
        undefined,
    );

    const poToolsMsg = readModelMessageText(promptOnlyPlan.request.messages.find(m => readModelMessageText(m).includes("section: authorized_tools"))!);
    const poOffset = poToolsMsg.indexOf(toolsMarker);
    assert.notEqual(poOffset, -1);
    const poProjected = JSON.parse(poToolsMsg.slice(poOffset + toolsMarker.length));

    // prompt_only 模式下保留解码契约（含 inputSchema）
    for (const tool of poProjected) {
        assert.ok(tool.inputSchema, `prompt_only 模式下 ${tool.id} 必须保留 inputSchema 解码契约`);
    }
});

test("当前 runtime_feedback 始终位于请求末尾，不进入真实 Conversation", async () => {
    const goal = createExecutingGoal();
    const feedback: RuntimeFeedback = {
        goalId: goal.id,
        runId: goal.state.run.id,
        executionUnitId: "unit-1",
        stepOrdinal: 1,
        stage: "decide" as const,
        origin: "completion_evidence" as const,
        code: "semantic_gap",
        attempt: 1,
        issues: [{ code: "gap", path: [], message: "未满足用户要求" }],
    };

    const plan = await buildStepRequest(
        goal,
        CURRENT_TOOL_DEFINITIONS,
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        undefined,
        "decide",
        { runtimeFeedback: feedback },
    );

    const lastMessage = plan.request.messages.at(-1);
    assert.ok(lastMessage, "请求必须包含消息");
    assert.equal(lastMessage.role, "user");
    assert.match(readModelMessageText(lastMessage), /"source":\s*"runtime_feedback"/);
    assert.match(readModelMessageText(lastMessage), /"code":\s*"semantic_gap"/);
});

test("进展评估与风险仅随 Decide Working Context 投影，Think 不携带", async () => {
    const progress: NonNullable<StepPromptStageContext["progress"]> = {
        consecutiveReadOnlyTurns: 2,
        verification: "unknown",
        assessment: {
            information: {
                status: "unchanged",
                distinctObservations: 1,
                repeatedObservations: 1,
                latestObservation: "repeated",
                latestObservationSequence: 2,
                repeatedObservationStreak: 1,
                newPaths: 0,
                newErrorKinds: 0,
                evidenceSequences: [1],
            },
            execution: {
                status: "advanced",
                successfulOperations: 2,
                failedOperations: 0,
                consecutiveFailedOperations: 0,
                workspaceChanges: 0,
                evidenceSequences: [1, 2],
            },
            deliverables: {
                requirement: "not_required",
                status: "not_required",
                presentPaths: 0,
                evidenceSequences: [],
            },
            verification: {
                status: "unknown",
                passedChecks: 0,
                failedChecks: 0,
                unresolvedChecks: 0,
                sourceChanged: false,
                evidenceSequences: [],
            },
            quality: {
                status: "unknown",
                resolvedErrorKinds: 0,
                unresolvedErrorKinds: 0,
                evidenceSequences: [],
            },
        },
        risk: {
            signals: [
                { code: "repeated_observation", evidenceSequences: [2], count: 1 },
                { code: "no_new_evidence", evidenceSequences: [2] },
            ],
            intervention: "inform",
            explicitFailure: false,
        },
    };
    const goal = createExecutingGoal();
    const decide = await buildStepRequest(
        goal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        undefined,
        "decide",
        { progress },
    );
    const payload = JSON.parse(readModelMessageText(decide.request.messages.at(-1)!));
    assert.equal(payload.progress.assessment.information.latestObservation, "repeated");
    assert.equal(payload.progress.assessment.deliverables.requirement, "not_required");
    assert.equal(payload.progress.risk.intervention, "inform");
    assert.deepEqual(payload.progress.risk.signals.map((signal: { code: string }) => signal.code), [
        "repeated_observation",
        "no_new_evidence",
    ]);
    assert.ok(readModelMessageText(decide.request.messages.at(-1)!).length < 4_000);

    const think = await buildStepRequest(
        goal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        undefined,
        "think",
        { thinkGoal: "确认进展", progress },
    );
    const thinkPayload = JSON.parse(readModelMessageText(think.request.messages.at(-1)!));
    assert.equal(thinkPayload.progress, undefined);
});

test("提前收尾事实与恢复简报仅随 Decide Working Context 投影，Think 不携带", async () => {
    const progress: NonNullable<StepPromptStageContext["progress"]> = {
        consecutiveReadOnlyTurns: 1,
        verification: "failed",
        acceptance: [
            {
                id: "c1",
                source: "user",
                kind: "command",
                label: "npm test",
                status: "failed",
                assessment: "mandatory",
                revision: 1,
                evidenceCount: 1,
            },
        ],
        assessment: {
            information: {
                status: "advanced",
                distinctObservations: 1,
                repeatedObservations: 0,
                latestObservation: "new",
                latestObservationSequence: 2,
                repeatedObservationStreak: 0,
                newPaths: 1,
                newErrorKinds: 0,
                evidenceSequences: [2],
            },
            execution: {
                status: "advanced",
                successfulOperations: 1,
                failedOperations: 0,
                consecutiveFailedOperations: 0,
                workspaceChanges: 1,
                evidenceSequences: [2],
            },
            deliverables: {
                requirement: "required",
                status: "present",
                presentPaths: 1,
                evidenceSequences: [2],
            },
            verification: {
                status: "failed",
                passedChecks: 0,
                failedChecks: 1,
                unresolvedChecks: 1,
                sourceChanged: true,
                evidenceSequences: [2],
            },
            quality: {
                status: "unchanged",
                resolvedErrorKinds: 0,
                unresolvedErrorKinds: 0,
                evidenceSequences: [],
            },
        },
        risk: {
            signals: [{ code: "budget_pressure", evidenceSequences: [] }],
            intervention: "none",
            explicitFailure: false,
        },
    };
    const finalization: NonNullable<StepPromptStageContext["finalization"]> = {
        priority: "verify_and_preserve",
        remainingTimeMs: 5_000,
        estimatedRemainingRequests: 1,
        deliverables: { requirement: "required", status: "present", count: 1, paths: ["src/app.ts"] },
        verification: {
            status: "failed",
            unresolvedChecks: 1,
            unmetAcceptance: 1,
            unmetConditions: [{ label: "npm test", status: "failed" }],
        },
    };
    const resume: NonNullable<StepPromptStageContext["resume"]> = {
        deliveryStatus: "partial",
        outcome: "failed",
        terminationReason: "time_limit_exceeded",
        deliverables: { count: 1, paths: ["src/prior.ts"] },
        unmetAcceptance: { count: 1, items: [{ label: "npm test", status: "unverified" }] },
        failure: { code: "EXECUTION_TIME_LIMIT_EXCEEDED", summary: "time budget exhausted" },
    };
    const goal = createExecutingGoal();
    const decide = await buildStepRequest(
        goal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        undefined,
        "decide",
        { progress, finalization, resume },
    );
    const decidePayload = JSON.parse(readModelMessageText(decide.request.messages.at(-1)!));
    assert.deepEqual(decidePayload.execution.finalization, finalization);
    assert.deepEqual(decidePayload.execution.resume, resume);
    assert.equal(decidePayload.progress.verification, "failed");
    assert.ok(readModelMessageText(decide.request.messages.at(-1)!).length < 4_500);
    const systemText = readModelMessageText(decide.request.messages[0]!);
    assert.match(systemText, /execution\.finalization/);
    assert.match(systemText, /execution\.resume/);

    const think = await buildStepRequest(
        goal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        undefined,
        "think",
        { thinkGoal: "确认进展", progress, finalization, resume },
    );
    const thinkPayload = JSON.parse(readModelMessageText(think.request.messages.at(-1)!));
    assert.equal(thinkPayload.progress, undefined);
    assert.equal(thinkPayload.execution.finalization, undefined);
    assert.equal(thinkPayload.execution.resume, undefined);
    const thinkText = JSON.stringify(think.request);
    assert.equal(thinkText.includes("verify_and_preserve"), false);
    assert.equal(thinkText.includes("src/prior.ts"), false);
});

test("16K 小上下文同时携带提前收尾、恢复、验收、进展与证据摘要时仍保持预算内", async () => {
    const progress: NonNullable<StepPromptStageContext["progress"]> = {
        consecutiveReadOnlyTurns: 1,
        verification: "failed",
        acceptance: [
            {
                id: "c1",
                source: "user",
                kind: "command",
                label: "npm test",
                status: "failed",
                assessment: "mandatory",
                revision: 1,
                evidenceCount: 1,
            },
        ],
        assessment: {
            information: {
                status: "advanced",
                distinctObservations: 1,
                repeatedObservations: 0,
                latestObservation: "new",
                latestObservationSequence: 2,
                repeatedObservationStreak: 0,
                newPaths: 1,
                newErrorKinds: 0,
                evidenceSequences: [2],
            },
            execution: {
                status: "advanced",
                successfulOperations: 1,
                failedOperations: 0,
                consecutiveFailedOperations: 0,
                workspaceChanges: 1,
                evidenceSequences: [2],
            },
            deliverables: {
                requirement: "required",
                status: "present",
                presentPaths: 1,
                evidenceSequences: [2],
            },
            verification: {
                status: "failed",
                passedChecks: 0,
                failedChecks: 1,
                unresolvedChecks: 1,
                sourceChanged: true,
                evidenceSequences: [2],
            },
            quality: {
                status: "unchanged",
                resolvedErrorKinds: 0,
                unresolvedErrorKinds: 0,
                evidenceSequences: [],
            },
        },
        risk: {
            signals: [{ code: "verification_debt", evidenceSequences: [2], count: 1 }],
            intervention: "recommend",
            explicitFailure: false,
        },
        evidenceSummary: {
            total: 2,
            current: 1,
            stale: 1,
            unknown: 0,
            passed: 1,
            failed: 1,
            unverified: 0,
            byProofKind: [
                { proofKind: "test_result", count: 1 },
                { proofKind: "build_result", count: 1 },
            ],
        },
    };
    const finalization: NonNullable<StepPromptStageContext["finalization"]> = {
        priority: "verify_and_preserve",
        remainingTimeMs: 5_000,
        estimatedRemainingRequests: 1,
        deliverables: { requirement: "required", status: "present", count: 1, paths: ["src/app.ts"] },
        verification: {
            status: "failed",
            unresolvedChecks: 1,
            unmetAcceptance: 1,
            unmetConditions: [{ label: "npm test", status: "failed" }],
        },
    };
    const resume: NonNullable<StepPromptStageContext["resume"]> = {
        deliveryStatus: "partially_verified",
        outcome: "failed",
        terminationReason: "time_limit_exceeded",
        deliverables: { count: 1, paths: ["src/prior.ts"] },
        unmetAcceptance: { count: 1, items: [{ label: "npm test", status: "unverified" }] },
        failure: { code: "EXECUTION_TIME_LIMIT_EXCEEDED", summary: "time budget exhausted" },
    };
    const goal = createExecutingGoal({ maxSteps: 3 });
    const capabilities = createModelCapabilities({
        contextWindowTokens: 16_000,
        maxOutputTokens: 4_096,
        tokenEstimator: resolveTokenEstimatorEncoding("cl100k_base"),
    });
    const plan = await buildStepRequest(
        goal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        capabilities,
        "decide",
        { progress, finalization, resume },
    );
    assert.equal(plan.bundle.name, "executing_agent_decision");
    const payload = JSON.parse(readModelMessageText(plan.request.messages.at(-1)!));
    assert.deepEqual(payload.execution.finalization, finalization);
    assert.deepEqual(payload.execution.resume, resume);
    assert.deepEqual(payload.progress.acceptance, progress.acceptance);
    assert.deepEqual(payload.progress.assessment, progress.assessment);
    assert.deepEqual(payload.progress.risk, progress.risk);
    assert.deepEqual(payload.progress.evidenceSummary, progress.evidenceSummary);
    assert.equal(payload.progress.assessment.verification.status, "failed");
    const tokens = capabilities.tokenEstimator.estimate(plan.request);
    const inputLimit = Math.floor(16_000 * 0.95) - 4_096;
    assert.ok(tokens <= inputLimit, `tokens ${tokens} exceed ${inputLimit}`);
});

test("没有实质进展或风险事实时省略评估对象但保留基础 progress", async () => {
    const goal = createExecutingGoal();
    const progress: NonNullable<StepPromptStageContext["progress"]> = {
        consecutiveReadOnlyTurns: 0,
        verification: "unknown",
        assessment: {
            information: {
                status: "unknown",
                distinctObservations: 0,
                repeatedObservations: 0,
                repeatedObservationStreak: 0,
                newPaths: 0,
                newErrorKinds: 0,
                evidenceSequences: [],
            },
            execution: {
                status: "unknown",
                successfulOperations: 0,
                failedOperations: 0,
                consecutiveFailedOperations: 0,
                workspaceChanges: 0,
                evidenceSequences: [],
            },
            deliverables: {
                requirement: "unknown",
                status: "unknown",
                presentPaths: 0,
                evidenceSequences: [],
            },
            verification: {
                status: "unknown",
                passedChecks: 0,
                failedChecks: 0,
                unresolvedChecks: 0,
                sourceChanged: false,
                evidenceSequences: [],
            },
            quality: {
                status: "unknown",
                resolvedErrorKinds: 0,
                unresolvedErrorKinds: 0,
                evidenceSequences: [],
            },
        },
        risk: { signals: [], intervention: "none", explicitFailure: false },
    };
    const plan = await buildStepRequest(
        goal,
        [],
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        trajectoryContextAssembler,
        undefined,
        undefined,
        "decide",
        { progress },
    );
    const payload = JSON.parse(readModelMessageText(plan.request.messages.at(-1)!));
    assert.deepEqual(payload.progress, { verification: "unknown", consecutiveReadOnlyTurns: 0 });
});

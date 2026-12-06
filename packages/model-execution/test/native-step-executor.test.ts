import assert from "node:assert/strict";
import { test } from "node:test";
import { validateModelOutputSemantics } from "../../model-contracts/src/index";
import type { LLMAdapter } from "../../llm-core/src/index";
import type { LLMRequest, LLMResponse } from "../../llm-core/src/index";
import { blockResponse, textResponse } from "../../llm-core/test/response-fixtures";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION } from "../../runtime/src/index";
import type { AgentProfile } from "../../runtime/src/agent-profile";
import type { Goal } from "../../runtime/src/domain";
import type { BoundToolDefinition } from "../../tool-core/src/index";
import { createTestToolDefinition, objectInputSchema } from "../../tool-core/test/binding-fixtures";
import {
    LLMStepExecutor,
} from "../src/index";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { DropOldestContextCompactor } from "../../context-budget/src/index";
import {
    createCurrentContextAssembler,
    currentProtocols,
    currentWorkingMemory,
} from "../../agent/test/current-fixtures";

const renderer = await createDefaultPromptBundleRenderer();
const contextCompactor = new DropOldestContextCompactor();

const mockTask = {
    objective: "实现原生双通道调用",
    completionCriteria: [{ text: "验证单步 1 RTT 与工具解析" }],
};

const profile: AgentProfile = {
    id: "profile-1",
    systemPrompt: "系统助手",
    instructions: ["按规范执行"],
    toolIds: [],
};

function createExecutingGoal(): Goal {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        promptBundleVersion: 1,
        id: "goal-native-1",
        intent: mockTask.objective,
        ...currentProtocols,
        profile,
        runId: "run-1",
    });

    return {
        ...created,
        state: {
            ...created.state,
            workflow: {
                phase: "executing",
            },
            run: { ...created.state.run, status: "running", exposedToolIds: ["bash"] },
            messages: [],
        },
    };
}

class ToolCallingAdapter implements LLMAdapter {
    readonly requests: LLMRequest[] = [];

    constructor(private readonly response: LLMResponse) {}

    async generate(request: LLMRequest): Promise<LLMResponse> {
        this.requests.push(request);
        return this.response;
    }
}

test("LLMStepExecutor 允许普通正文自然结束 Run", async () => {
    const goal = createExecutingGoal();
    const mockBashTool: BoundToolDefinition = createTestToolDefinition("bash", objectInputSchema({
        command: { type: "string" },
    }), { description: "执行命令", isReadOnly: false });

    let callCount = 0;
    const adapter: LLMAdapter = {
        async generate(req: LLMRequest): Promise<LLMResponse> {
            callCount++;
            assert.ok(req.tools);
            assert.equal(req.toolChoice, "auto");
            // 模型可在工具调用与普通正文之间自行选择。
            assert.ok(req.tools.some(t => t.id === "bash"));
            assert.equal(req.tools.some(t => t.id === "system_complete_task"), false);
            assert.ok(req.tools.some(t => t.id === "system_wait_for_input"));

            return blockResponse({ type: "text", format: "plain", text: "执行完毕且通过检验" });
        },
    };

    const executor = new LLMStepExecutor({
        adapter,
        renderer,
        contextCompactor,
        trajectoryContextAssembler: createCurrentContextAssembler(),
    });

    const result = await executor.execute({
        goal,
        authorizedTools: [mockBashTool],
        workingMemory: currentWorkingMemory,
    });

    assert.equal(callCount, 1, "单步执行严格发起 1 次网络调用 (1 RTT)");
    assert.equal(result.kind, "complete");
    assert.equal((result as any).summary, "执行完毕且通过检验");
});

test("LLMStepExecutor 单步调用业务工具生成非空合规 actionId 并通过语义校验", async () => {
    const goal = createExecutingGoal();
    const mockBashTool: BoundToolDefinition = createTestToolDefinition("bash", objectInputSchema({
        command: { type: "string" },
    }), { description: "执行命令", isReadOnly: false });

    const adapter: LLMAdapter = {
        async generate(req: LLMRequest): Promise<LLMResponse> {
            return blockResponse(
                { type: "text", text: "分析需要执行 ls 命令查看目录" },
                {
                    type: "tool_call",
                    callId: "call-bash-1",
                    toolId: "bash",
                    argumentsJson: JSON.stringify({ command: "ls -la" }),
                },
            );
        },
    };

    const executor = new LLMStepExecutor({
        adapter,
        renderer,
        contextCompactor,
        trajectoryContextAssembler: createCurrentContextAssembler(),
    });

    const result = await executor.execute({
        goal,
        authorizedTools: [mockBashTool],
        workingMemory: currentWorkingMemory,
    });

    assert.equal(result.kind, "tool_call");
    if (result.kind === "tool_call") {
        assert.equal(result.action.toolId, "bash");
        assert.deepEqual(result.action.input, { command: "ls -la" });
        assert.ok(typeof result.action.actionId === "string" && result.action.actionId.trim().length > 0);
        const issues = validateModelOutputSemantics(result);
        assert.equal(issues.length, 0, "生成的 AgentDecision 必须完全通过领域语义规则校验");
    }
});

test("普通无工具正文被视为最终答复", async () => {
    const goal = createExecutingGoal();
    const adapter: LLMAdapter = {
        async generate(): Promise<LLMResponse> {
            return textResponse("我正在思考，但我没有返回任何工具调用！");
        },
    };

    const executor = new LLMStepExecutor({
        adapter,
        renderer,
        contextCompactor,
        trajectoryContextAssembler: createCurrentContextAssembler(),
    });

    const result = await executor.execute({ goal, authorizedTools: [], workingMemory: currentWorkingMemory });
    assert.equal(result.kind, "complete");
    assert.equal(result.kind === "complete" && result.summary, "我正在思考，但我没有返回任何工具调用！");
});

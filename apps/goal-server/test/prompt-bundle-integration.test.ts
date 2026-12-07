import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { createGoal, type Goal } from "../../../packages/runtime/src/index";
import { goalSnapshotPath } from "../../../packages/storage/src/index";
import { currentProtocols } from "../../../packages/runtime/test/current-fixtures";
import { createCompositionRoot } from "../src/composition-root";
import { writeDefaultProfile } from "./profile-fixture";

type CapturedRequest = {
    readonly tools?: readonly { readonly function: { readonly name: string; readonly parameters: { readonly properties?: Record<string, unknown> } } }[];
    readonly messages: ReadonlyArray<{
        readonly role: string;
        readonly content: string;
    }>;
};

function listen(server: ReturnType<typeof createServer>): Promise<number> {
    return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", () => {
            const address = server.address();

            if (address === null || typeof address === "string") {
                reject(new Error("Fake server did not expose a TCP port"));
                return;
            }

            resolve(address.port);
        });
    });
}

function close(server: ReturnType<typeof createServer>): Promise<void> {
    return new Promise((resolve, reject) => {
        server.close((error) => error === undefined ? resolve() : reject(error));
    });
}

function systemContent(request: CapturedRequest): string {
    const system = request.messages[0];

    if (system?.role !== "system") {
        throw new Error("Expected the first LLM message to be system content");
    }

    return system.content;
}

function controlPayload(request: CapturedRequest): Record<string, any> {
    const control = request.messages.at(-1);

    if (control?.role !== "user") {
        throw new Error("Expected the final LLM message to be Working Context");
    }

    return JSON.parse(control.content) as Record<string, any>;
}

function nativeFixtureMessage(content: string, id: string, request: CapturedRequest) {
    const wire = JSON.parse(content) as { result?: Record<string, any> };
    if (wire.result === undefined) return { role: "assistant", content };
    const { kind, ...args } = wire.result;
    const name = kind === "tool_call" ? args.action.toolId
        : kind === "ask_user" ? "ask_user"
        : kind === "task_proposal" ? "system_propose_task_plan"
        : kind === "tool_discovery" ? "system_find_tools"
        : kind === "run_stage_update" ? "system_start_run_stage"
        : kind === "accept" ? "system_review_completion"
        // 新协议没有完成工具；未列出的决策种类一律编码成未声明工具，由 Runtime 拒绝。
        : "undeclared-fixture-tool";
    return { role: "assistant", content: "", tool_calls: [{ id, type: "function", function: {
        name,
        arguments: JSON.stringify(kind === "tool_call" ? args.action.input
            : kind === "tool_discovery" ? { query: args.query }
            : kind === "run_stage_update" ? (Object.keys(request.tools?.find(tool => tool.function.name === name)?.function.parameters.properties ?? {}).length === 0
                ? {} : { target: args.target, acceptanceCriteria: args.acceptanceCriteria })
            : kind === "accept" ? { result: { kind } } : args),
    } }] };
}

/** 单个 Chat Completions 流式数据帧。 */
function chatChunk(id: string, delta: Record<string, unknown>, finishReason: string | null = null) {
    return {
        id, object: "chat.completion.chunk", created: 0, model: "test-model",
        choices: [{ index: 0, delta, finish_reason: finishReason }],
    };
}

/** 把统一的 conversation fixture 消息编码为真实 Chat Completions SSE 响应。 */
function sseCompletion(
    message: { readonly content: string; readonly tool_calls?: unknown },
    id: string,
): string {
    const calls = Array.isArray(message.tool_calls)
        ? message.tool_calls as readonly { readonly id: string; readonly function: { readonly name: string; readonly arguments: string } }[]
        : [];
    const frames: unknown[] = [];
    if (message.content.length > 0) {
        frames.push(chatChunk(id, { role: "assistant", content: message.content }));
    }
    for (const [index, call] of calls.entries()) {
        frames.push(chatChunk(id, { tool_calls: [{
            index, id: call.id, type: "function",
            function: { name: call.function.name, arguments: call.function.arguments },
        }] }));
    }
    frames.push(chatChunk(id, {}, "stop"));
    return `${frames.map(frame => `data: ${JSON.stringify(frame)}\n\n`).join("")}data: [DONE]\n\n`;
}

/** 等待指定 Goal 的当前 Run 进入等待点或终态集合；受理不等待执行。 */
async function waitForInFlightRun(
    root: { workspaceGoalStore: { restore(goalId: string): Promise<Goal | undefined> } },
    goalId: string,
): Promise<void> {
    for (let attempt = 0; attempt < 750; attempt += 1) {
        const goal = await root.workspaceGoalStore.restore(goalId);
        if (goal !== undefined && goal.state.run.status === "waiting") return;
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.fail(`Goal ${goalId} did not reach a waiting Run`);
}

async function waitForSessionIdle(root: { sessions: { activeGoal: string | undefined } }): Promise<void> {
    for (let attempt = 0; attempt < 750 && root.sessions.activeGoal !== undefined; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.equal(root.sessions.activeGoal, undefined, "Expected the session execution slot to be released");
}

test("端到端非法 wire 响应拒绝调用 Tool 且不产生执行副作用", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "lazygoal-prompt-bundle-invalid-wire-"));
    let root: Awaited<ReturnType<typeof createCompositionRoot>> | undefined;
    await writeDefaultProfile(workspace);
    const responses: string[] = [
        // 新协议不再有 wire 决策 envelope，普通正文是合法终答；非法输出只能表现为
        // 一个 Runtime 从未声明的工具调用，因此这里脚本化一个未列出的决策种类。
        JSON.stringify({ result: { kind: "undeclared_fixture_decision", target: "read default.json" } }),
    ];
    const requests: CapturedRequest[] = [];
    const server = createServer((request, response) => {
        if (request.method !== "POST" || request.url !== "/v1/chat/completions") {
            response.statusCode = 404;
            response.end();
            return;
        }
        const chunks: Buffer[] = [];
        request.on("data", (chunk: Buffer) => chunks.push(chunk));
        request.on("end", () => {
            const responseContent = responses[Math.min(requests.length, responses.length - 1)];
            if (responseContent === undefined) {
                response.statusCode = 500;
                response.end("Unexpected model request");
                return;
            }
            requests.push(JSON.parse(Buffer.concat(chunks).toString("utf8")) as CapturedRequest);
            response.setHeader("Content-Type", "text/event-stream");
            response.end(sseCompletion(nativeFixtureMessage(responseContent, `call-${requests.length}`, requests.at(-1)!), `completion-${requests.length}`));
        });
    });
    const port = await listen(server);

    try {
        root = await createCompositionRoot({
            cwd: workspace,
            env: {
                LLM_PROVIDER: "openai",
                LLM_API_KEY: "test-key",
                LLM_BASE_URL: `http://127.0.0.1:${port}/v1`,
                LLM_MODEL: "test-model",
                LAZYGOAL_HOME: join(workspace, "lazygoal-home"),
            },
            goalIdGenerator: () => "goal-invalid-wire",
            runIdGenerator: () => "run-invalid-wire",
        });

        await root.sessions.create({
            goalId: "goal-invalid-wire",
            inputId: "input-invalid-wire-1",
            content: "Test invalid wire response handling",
            profileId: "default",
            modelSelection: root.defaultModelSelection,
        });

        let failedGoal = await root.workspaceGoalStore.restore("goal-invalid-wire");
        for (let i = 0; i < 750 && failedGoal?.state.run.status !== "failed"; i++) {
            await new Promise((r) => setTimeout(r, 20));
            failedGoal = await root.workspaceGoalStore.restore("goal-invalid-wire");
        }
        assert.ok(failedGoal);
        assert.equal(failedGoal.state.run.status, "failed");
        assert.equal(failedGoal.state.run.stopReason?.kind, "execution_error");
        if (failedGoal.state.run.stopReason?.kind === "execution_error") {
            assert.equal(failedGoal.state.run.stopReason.code, "INVALID_AGENT_DECISION");
            // 未声明工具在响应解码处即被拒绝，纠错预算用尽后明确失败，仍不产生任何 Tool 副作用。
            assert.match(failedGoal.state.run.stopReason.message,
                /correction exhausted after three decide attempts \(INVALID_LLM_RESPONSE\)/);
        }

        const trajectory = await root.readTrajectory({
            goalId: "goal-invalid-wire",
            runId: "run-invalid-wire",
        });
        const eventTypes = trajectory.committed.map((event) => event.eventType);
        assert.equal(eventTypes.includes("action_staged"), false);
        assert.equal(eventTypes.includes("observation_recorded"), false);
    } finally {
        if (root !== undefined) {
            await root.resources.closeAll();
        }
        await close(server);
        await rm(workspace, { recursive: true, force: true, maxRetries: 3 });
    }
});

function assertCurrentDefinition(definition: Goal["definition"]): void {
    if (definition.promptBundleVersion !== 1
        || definition.memoryProtocol.kind !== "structured"
        || definition.memoryProtocol.version !== 1
        || definition.modelContextProtocol.kind !== "trajectory-layered"
        || definition.modelContextProtocol.version !== 1
        || definition.contextRetrievalProtocol.kind !== "bm25-lite"
        || definition.contextRetrievalProtocol.version !== 1) {
        throw new Error("Expected the single current protocol combination");
    }
}

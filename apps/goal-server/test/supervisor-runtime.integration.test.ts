import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type { LLMAdapter, LLMRequest, LLMResponse } from "../../../packages/llm-core/src/index";
import { readModelMessageText } from "../../../packages/llm-core/src/index";
import { textResponse, toolCallResponse } from "../../../packages/llm-core/test/response-fixtures";
import type { AgentProfile, GoalModelSelection } from "../../../packages/runtime/src/index";
import { createToolRegistration, InMemoryToolRegistry } from "../../../packages/tool-core/src/index";
import { BashTool } from "../../../packages/tools/src/index";
import { createRuntimeCompositionWithAgentFixture as createRuntimeComposition } from "./profile-fixture";

const VERIFY_SCRIPT = `import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync("reports", { recursive: true });
writeFileSync("reports/verify.json", JSON.stringify({
  protocol: "lazygoal-verification@1",
  checks: [
    { kind: "behavior", name: "Feature works", status: "passed", scope: { paths: ["src/app.js"] } },
    { kind: "metric", name: "latency", value: 12, unit: "ms", operator: "<=", target: 20, scope: { paths: ["src/app.js"] } },
  ],
}));
writeFileSync("reports/junit.xml",
  '<testsuite tests="1" failures="0" errors="0" skipped="0"><testcase name="unit works"/></testsuite>');
`;

class RecordingAdapter implements LLMAdapter {
    readonly provider = "openai";
    readonly modelId = "supervisor-integration-model";
    readonly requests: LLMRequest[] = [];

    constructor(private readonly replies: readonly LLMResponse[]) {}

    async generate(request: LLMRequest): Promise<LLMResponse> {
        this.requests.push(request);
        const reply = this.replies[this.requests.length - 1];
        if (reply === undefined) throw new Error(`Unexpected model request #${this.requests.length}`);
        return reply;
    }
}

function profile(toolIds: readonly string[] = ["bash"]): AgentProfile {
    return {
        id: "default",
        name: "Supervisor integration",
        description: "Integration fixture",
        systemPrompt: "Follow the test instruction and verify the result.",
        instructions: ["Use the provided tools."],
        toolIds,
    };
}

function bashCall(command: string, callId: string): LLMResponse {
    return toolCallResponse({
        callId,
        toolId: "bash",
        argumentsJson: JSON.stringify({ command }),
    });
}

function waitCall(): LLMResponse {
    return toolCallResponse({
        callId: "wait-call",
        toolId: "system_wait_for_input",
        argumentsJson: JSON.stringify({ reason: "Wait for review" }),
    });
}

function completeCall(summary = "Done"): LLMResponse {
    return textResponse(summary);
}

function workingContextOf(request: LLMRequest): Record<string, any> {
    for (let index = request.messages.length - 1; index >= 0; index -= 1) {
        const text = readModelMessageText(request.messages[index]!);
        if (!text.startsWith("{")) continue;
        try {
            const payload = JSON.parse(text) as Record<string, any>;
            if (payload.phase === "executing") return payload;
        } catch {
            // 诊断或控制消息可能不是 JSON。
        }
    }
    throw new Error("Working Context is missing from the request");
}

async function fixture(t: { after(fn: () => Promise<void>): void }) {
    const root = await mkdtemp(join(tmpdir(), "lg-supervisor-runtime-"));
    t.after(() => rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }));
    const workspace = join(root, "workspace");
    const home = join(root, "home");
    const dataDirectory = join(root, "data");
    await Promise.all([
        mkdir(join(workspace, "scripts"), { recursive: true }),
        mkdir(join(workspace, "src"), { recursive: true }),
        mkdir(home, { recursive: true }),
        mkdir(dataDirectory, { recursive: true }),
    ]);
    await writeFile(join(workspace, "scripts", "verify.mjs"), VERIFY_SCRIPT);
    await writeFile(join(workspace, "src", "app.js"), "export const value = 1;\n");
    const toolRegistry = new InMemoryToolRegistry([
        createToolRegistration(new BashTool(workspace, { enableSeatbelt: false })),
    ]);
    return { root, workspace, home, dataDirectory, toolRegistry };
}

function compositionOptions(
    setup: Awaited<ReturnType<typeof fixture>>,
    adapter: RecordingAdapter,
    runIdGenerator: () => string,
) {
    return {
        cwd: setup.workspace,
        dataDirectory: setup.dataDirectory,
        env: { LAZYGOAL_HOME: setup.home } as NodeJS.ProcessEnv,
        adapter,
        profile: profile(),
        toolRegistry: setup.toolRegistry,
        toolPolicy: { evaluate: () => "allow" as const },
        runIdGenerator,
    };
}

test("Runtime 组装完成验证后提交终结报告，续接 Run 携带归档恢复简报", async t => {
    const setup = await fixture(t);
    const adapter = new RecordingAdapter([
        bashCall("node scripts/verify.mjs", "verify-1"),
        completeCall("Verified"),
        completeCall("Continued"),
    ]);
    let runCounter = 0;
    const runtime = await createRuntimeComposition(compositionOptions(setup, adapter, () => `run-${++runCounter}`));
    try {
        const launched = await runtime.commands.launch({
            goalId: "verified-runtime",
            intent: "check: node scripts/verify.mjs\ncheck: Feature works",
            maxSteps: 6,
        });
        assert.equal(launched.ok, true, JSON.stringify(launched));
        if (!launched.ok) return;
        assert.equal(launched.kind, "terminal");
        assert.equal(launched.goal.state.run.status, "completed");
        const finalization = launched.goal.state.run.finalization;
        assert.ok(finalization);
        assert.equal(finalization.status, "completed");
        assert.equal(finalization.terminationReason, "completed");
        assert.equal(finalization.deliveryStatus, "verified");
        assert.equal(finalization.unmetConditions.length, 0);
        assert.equal(finalization.deliverables.some(item => item.path === "reports/verify.json"), true);
        assert.equal(finalization.evidence.some(item => item.status === "passed" && item.freshness === "current"), true);
        const stored = await runtime.workspaceGoalStore.restore("verified-runtime");
        assert.deepEqual(stored?.state.run.finalization, finalization);
        assert.equal(adapter.requests.length, 2, "验证与完成不增加模型请求");

        const beforeCompletion = workingContextOf(adapter.requests[1]!);
        assert.ok(beforeCompletion.progress?.assessment);
        assert.equal(beforeCompletion.progress?.acceptance.find(
            (item: { label: string }) => item.label === "node scripts/verify.mjs",
        )?.status, "passed");
        assert.ok((beforeCompletion.progress?.evidenceSummary?.current ?? 0) > 0);
        assert.equal(beforeCompletion.execution?.finalization, undefined, "预算充裕时不投影提前收尾");
        assert.equal(beforeCompletion.execution?.resume, undefined);

        const continued = await runtime.commands.continue(
            { goalId: "verified-runtime", runId: launched.goal.state.run.id },
            "Continue with the follow-up",
        );
        assert.equal(continued.ok, true, JSON.stringify(continued));
        if (!continued.ok) return;
        assert.equal(continued.kind, "terminal");
        assert.equal(continued.goal.state.run.status, "completed");
        assert.equal(adapter.requests.length, 3);
        const resumeContext = workingContextOf(adapter.requests[2]!);
        assert.equal(resumeContext.execution?.finalization, undefined);
        const resume = resumeContext.execution?.resume;
        assert.ok(resume);
        assert.equal(resume.deliveryStatus, "verified");
        assert.equal(resume.outcome, "completed");
        assert.equal(resume.terminationReason, "completed");
        assert.equal(resume.unmetAcceptance.count, 0);
        assert.equal(resume.deliverables.paths?.includes("reports/verify.json") ?? false, true);
        assert.equal(continued.goal.state.completedRuns?.[0]?.runId, launched.goal.state.run.id);
        assert.equal(continued.goal.state.completedRuns?.[0]?.finalization?.deliveryStatus, "verified");
    } finally {
        await runtime.lifecycle.close();
    }
});

test("预算压力下 Decide 收到客观提前收尾事实，请求档位与输出上限保持不变", async t => {
    const setup = await fixture(t);
    const adapter = new RecordingAdapter([
        bashCall("node scripts/verify.mjs", "verify-pressure"),
        completeCall("Verified within budget"),
    ]);
    const runtime = await createRuntimeComposition(compositionOptions(setup, adapter, () => "run-pressure"));
    try {
        const selection: GoalModelSelection = {
            provider: "openai",
            modelId: adapter.modelId,
            reasoningEffort: "max",
            reasoningEfforts: ["high", "max"],
            contextWindowTokens: 64_000,
            maxOutputTokens: 2_048,
            inputEstimator: { kind: "character-v1" },
        };
        const launched = await runtime.commands.launch({
            goalId: "pressure-runtime",
            intent: "Write reports/verify.json and verify the result.\ncheck: node scripts/verify.mjs\ncheck: Feature works",
            maxSteps: 3,
            modelSelection: selection,
        });
        assert.equal(launched.ok, true, JSON.stringify(launched));
        if (!launched.ok) return;
        assert.equal(launched.kind, "terminal", JSON.stringify(launched));
        assert.equal(launched.goal.state.run.status, "completed", JSON.stringify(launched.goal.state.run.stopReason) + " " + JSON.stringify(adapter.requests.length),
            "预算压力只提供事实，不强制停止");
        assert.equal(adapter.requests.length, 2, "提前收尾提示不增加模型请求");
        assert.deepEqual(adapter.requests.map(request => request.reasoningEffort), ["max", "max"]);
        assert.deepEqual(adapter.requests.map(request => request.maxOutputTokens), [2_048, 2_048]);
        const guidance = workingContextOf(adapter.requests[1]!).execution?.finalization;
        assert.ok(guidance);
        assert.equal(guidance.priority, "verify_and_preserve");
        assert.equal(guidance.remainingTimeMs, undefined);
        assert.ok(guidance.estimatedRemainingRequests === undefined || guidance.estimatedRemainingRequests >= 1);
        assert.equal(guidance.deliverables?.requirement, "required");
        assert.equal(guidance.deliverables?.status, "present");
        assert.equal(guidance.deliverables?.paths?.includes("reports/verify.json"), true);
        assert.ok(guidance.verification !== undefined);
        const stored = await runtime.workspaceGoalStore.restore("pressure-runtime");
        assert.equal(stored?.state.modelSelection?.reasoningEffort, "max");
        assert.equal(stored?.state.modelSelection?.maxOutputTokens, 2_048);
        assert.equal(stored?.state.run.finalization?.deliveryStatus, "verified");
    } finally {
        await runtime.lifecycle.close();
    }
});

test("重建 Runtime 从快照与轨迹恢复进展、验收证据和终结，且不重放已提交动作", async t => {
    const setup = await fixture(t);
    const goalId = "recovery-runtime";
    let recoveryRunId = "";
    let verificationOutput = "";
    let runCounter = 0;
    const firstAdapter = new RecordingAdapter([
        bashCall("node scripts/verify.mjs", "verify-once"),
        waitCall(),
    ]);
    const first = await createRuntimeComposition(compositionOptions(setup, firstAdapter, () => `run-${++runCounter}`));
    try {
        const launched = await first.commands.launch({
            goalId,
            intent: "check: node scripts/verify.mjs\ncheck: Feature works",
            maxSteps: 8,
        });
        assert.equal(launched.ok, true, JSON.stringify(launched));
        if (!launched.ok) return;
        recoveryRunId = launched.goal.state.run.id;
        assert.equal(launched.kind, "waiting");
        assert.equal(launched.waitingFor, "blocked");
        assert.equal(launched.goal.state.run.finalization, undefined);
        const trajectory = await first.readWorkspaceTrajectory({ goalId, runId: recoveryRunId });
        const finished = trajectory.committed.find((event) =>
            event.eventType === "tool_finished" && event.payload.toolId === "bash");
        assert.ok(finished?.eventType === "tool_finished");
        assert.equal(finished.workspaceDelta?.entries.some((entry) =>
            entry.path === "reports/verify.json" && entry.kind === "created"), true);
        verificationOutput = await readFile(join(setup.workspace, "reports", "verify.json"), "utf8");
        assert.match(verificationOutput, /Feature works/);
    } finally {
        await first.lifecycle.close();
    }

    const secondAdapter = new RecordingAdapter([completeCall("Done after restart")]);
    const second = await createRuntimeComposition(compositionOptions(setup, secondAdapter, () => "run-unused"));
    try {
        const resumed = await second.commands.resume({
            ref: { goalId, runId: recoveryRunId },
            action: { kind: "message", content: "Continue after restart" },
        });
        assert.equal(resumed.ok, true, JSON.stringify(resumed));
        if (!resumed.ok) return;
        assert.equal(resumed.kind, "terminal");
        assert.equal(resumed.goal.state.run.status, "completed");
        assert.equal(secondAdapter.requests.length, 1, "恢复只发起当前决策所需的一次模型请求");
        const context = workingContextOf(secondAdapter.requests[0]!);
        assert.equal(context.progress?.acceptance.find(
            (item: { label: string }) => item.label === "node scripts/verify.mjs",
        )?.status, "passed");
        assert.equal(context.progress?.acceptance.find(
            (item: { label: string }) => item.label === "Feature works",
        )?.status, "passed");
        assert.equal(context.progress?.assessment?.verification.status, "passed");
        assert.ok((context.progress?.evidenceSummary?.current ?? 0) > 0);
        assert.equal(context.progress?.risk?.intervention, "none");
        assert.equal(context.execution?.resume, undefined);
        const finalization = resumed.goal.state.run.finalization;
        assert.ok(finalization);
        assert.equal(finalization.deliveryStatus, "verified");
        const persisted = await second.workspaceGoalStore.restore(goalId);
        assert.equal(persisted?.state.run.finalization?.deliveryStatus, "verified");
        assert.equal(await readFile(join(setup.workspace, "reports", "verify.json"), "utf8"), verificationOutput,
            "恢复不重放已提交的工具动作");
        const events = (await second.readWorkspaceTrajectory({ goalId, runId: recoveryRunId })).committed;
        assert.equal(events.filter((event) => event.eventType === "tool_started").length, 1,
            "恢复后没有追加新的工具动作");
    } finally {
        await second.lifecycle.close();
    }
});

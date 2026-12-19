import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { projectReasoningEfforts } from "../src/browser-session-port";
import { createCompositionRoot } from "../src/composition-root";
import { createDesktopHttpServer } from "../src/desktop-http";
import { classifySessionStreamEvent, MAX_LIVE_TEXT_LENGTH, type GoalModelSelection } from "../../../packages/runtime/src/index";
import { createBrowserTrajectoryRoutes, projectGenerationActivity } from "../../../packages/browser/src/index";

test("桌面目录按连接声明提供 DeepSeek 与兼容端点的推理档位", () => {
    for (const family of ["deepseek", "openai-compatible"]) {
        const target = { family, name: "custom", modelId: "flash" };
        const connection = { provider: "custom", model: "flash", apiKey: "fixture" };
        const root = { providerDeclarations: () => [], resolveModelCatalogConnection: () => connection };
        assert.equal(projectReasoningEfforts(root, target), undefined);
        assert.deepEqual(projectReasoningEfforts({
            ...root,
            resolveModelCatalogConnection: () => ({ ...connection, reasoningEfforts: ["high", "max"] }),
        }, target), ["high", "max"]);
    }
});

function model(id: string, protocol: string, effort: readonly string[], context: number, output: number) {
    return {
        id, type: "chat", recommended_api: protocol,
        modalities: { input: ["text"], output: ["text"] },
        limit: { context, output },
        capabilities: { reasoning: { supported: true, effort }, tools: { supported: true } },
        api: { [protocol]: { capabilities: { tools: { choice: ["auto", "none"] } } } },
    };
}

const models = [
    model("subq-savant-1.4-free", "responses", ["low", "high", "max"], 4_194_304, 4_194_304),
    model("deepseek-v4.1-flash", "chat-completions", ["low", "high", "max"], 1_000_000, 384_000),
    model("hy4-flash", "chat-completions", ["none", "high"], 1_048_576, 65_536),
    model("messages-chat", "messages", ["low"], 1_048_576, 65_536),
    model("unknown-protocol", "unknown", ["low"], 1_048_576, 65_536),
];

const goUrl = "https://opencode.ai/inference/go";
const srcDir = `${goUrl}/v1/models`;
const chatUrl = `${goUrl}/openai/v1/chat/completions`;
const responsesUrl = `${goUrl}/openai/v1/responses`;

const defaultProfile = {
    schemaVersion: 1, id: "default", name: "Test", description: "Test",
    systemPrompt: "Follow the requested interaction.", instructions: [], toolIds: [],
};

async function setup() {
    const home = await mkdtemp(join(tmpdir(), "lg-go-effort-"));
    const project = join(home, "project");
    await mkdir(project);
    await mkdir(join(home, "agent-profiles"));
    await writeFile(join(home, "agent-profiles", "default.json"), JSON.stringify(defaultProfile), { mode: 0o600 });
    await writeFile(join(home, "settings.json"), JSON.stringify({
        providers: { "opencode-go": { "opencode-go": { apiKey: "fixture-not-a-key", models: [] } } },
    }), { mode: 0o600 });
    return { home, project };
}

test("Go 的桌面目录公布已知档位，拒绝未实现协议和无效的档位", async t => {
    const { home, project } = await setup();
    const liveFetch = globalThis.fetch;
    t.mock.method(globalThis, "fetch", async (url: string) => {
        assert.equal(url, srcDir);
        return Response.json({ data: models });
    });
    const server = createDesktopHttpServer({ token: "desktop-fixture", env: { LAZYGOAL_HOME: home } });
    t.after(async () => { await server.close(); await rm(home, { recursive: true, force: true }); });

    const { origin } = await server.start(0);
    const headers = { Authorization: "Bearer desktop-fixture", "Content-Type": "application/json" };
    const call = (path: string, method = "GET", body?: unknown) =>
        liveFetch(`${origin}/api${path}`, { headers, method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const registered = await call("/project-registry", "POST", { name: "Fixture" });
    assert.equal(registered.status, 200);
    const { project: { projectId } } = await registered.json() as { project: { projectId: string } };
    const registry = `/project-registry/${projectId}`;
    const added = await call(`${registry}/folders`, "POST", { directory: project });
    assert.equal(added.status, 200);
    const { project: { folders } } = await added.json() as { project: { folders: [{ folderId: string }] } };
    assert.equal((await call(`${registry}/main-folder`, "PUT", { folderId: folders[0].folderId })).status, 200);
    assert.equal((await call(`${registry}/open`, "POST")).status, 200);
    const prefix = `/projects/${projectId}`;
    const catalog = await call(`${prefix}/models?name=opencode-go`);
    assert.equal(catalog.status, 200);
    const body = await catalog.json() as { models: { id: string; selectable: boolean; reasoningEfforts?: string[] }[] };
    for (const expected of models) {
        const actual = body.models.find(row => row.id === expected.id);
        assert.ok(actual);
        assert.equal(actual.selectable, expected.id !== "unknown-protocol");
        if (actual.selectable) assert.deepEqual(actual.reasoningEfforts, expected.capabilities.reasoning.effort);
    }
    const create = (modelId: string, reasoningEffort?: string) => call(`${prefix}/goals`, "POST", {
        goalId: "fixture-goal", inputId: "fixture-input", intent: "hi", name: "opencode-go", modelId, reasoningEffort,
    });
    assert.equal((await (await create("unknown-protocol")).json() as { error: string }).error, "model_not_selectable");
    assert.equal((await (await create("hy4-flash", "max")).json() as { error: string }).error, "reasoning_effort_unsupported");
});

test("同一 Goal 的 Go 选型保留协议和档位，SubQ 的固定提示词能装入预算", async t => {
    const { home, project } = await setup();
    const sent: { url: string; body: Record<string, unknown>; headers: Headers }[] = [];
    t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
        if (url === srcDir) return Response.json({ data: models });
        assert.ok(url === responsesUrl || url === chatUrl);
        const body = JSON.parse(String(init?.body));
        sent.push({ url, body, headers: new Headers(init?.headers) });
        const event = url === responsesUrl
            ? { type: "response.completed", response: { status: "completed", output: [{
                type: "message", id: "message-1", role: "assistant", status: "completed",
                content: [{ type: "output_text", text: "Hello!" }],
            }] } }
            : { id: "reply-1", choices: [{ index: 0, delta: { role: "assistant", content: "Hello!" }, finish_reason: "stop" }] };
        return new Response(`data: ${JSON.stringify(event)}\n\n${url === chatUrl ? "data: [DONE]\n\n" : ""}`,
            { headers: { "Content-Type": "text/event-stream" } });
    });
    const root = await createCompositionRoot({ allowUnconfiguredModels: true, cwd: project, dataDirectory: join(home, "data"),
        env: { LAZYGOAL_HOME: home } });
    t.after(async () => { await root.resources.closeAll(); await rm(home, { recursive: true, force: true }); });
    const connection = (modelId: string) => root.resolveModelCatalogConnection({ family: "opencode-go", name: "opencode-go", modelId });
    const catalog = await root.modelCatalog.list(connection(models[0]!.id));
    const select = (id: string): GoalModelSelection => {
        const descriptor = catalog.find(row => row.id === id);
        assert.ok(descriptor?.selectable);
        return {
            provider: "opencode-go", name: "opencode-go", modelId: id, protocol: descriptor.protocol,
            contextWindowTokens: descriptor.contextWindowTokens, maxOutputTokens: descriptor.maxOutputTokens,
            reasoning: descriptor.reasoning, supportsRequiredToolChoice: descriptor.supportsRequiredToolChoice,
            ...(descriptor.reasoningEfforts === undefined ? {} : { reasoningEfforts: descriptor.reasoningEfforts }),
            inputEstimator: { kind: "character-v1" },
        };
    };
    const goalId = "go-effort";
    const subq = select("subq-savant-1.4-free");
    assert.equal(subq.protocol, "responses");
    const created = await root.browserLauncher.launch({
        goalId, intent: "hi", modelSelection: { ...subq, reasoningEffort: "high" },
    });
    assert.ok(created.ok);

    async function completed() {
        for (let n = 0; n < 100; n++) {
            const goal = await root.workspaceGoalStore.restore(goalId);
            assert.notEqual(goal?.state.run.status, "failed", JSON.stringify(goal?.state.run.stopReason));
            if (goal?.state.run.status === "completed" && root.sessions.activeGoal === undefined) return goal;
            await delay(20);
        }
        assert.fail("Run did not complete");
    }
    let saved = await completed();
    assert.deepEqual(saved.state.modelSelection?.reasoningEfforts, ["low", "high", "max"]);
    assert.equal(sent[0]?.url, responsesUrl);
    assert.deepEqual(sent[0]?.body.reasoning, { effort: "high" });
    assert.ok(Number(sent[0]?.body.max_output_tokens) < 4_194_304 * 0.95);
    assert.equal(sent[0]?.headers.get("x-opencode-session"), goalId);
    assert.equal(sent[0]?.headers.get("user-agent"), "lazygoal");

    for (const [modelId, effort] of [["deepseek-v4.1-flash", "max"], ["hy4-flash", "none"], ["hy4-flash", undefined]] as const) {
        if (saved.state.modelSelection?.modelId !== modelId) {
            const selection = select(modelId);
            const switched = await root.goalModelSelectionCoordinator.updateModelSelection({
                ref: { goalId, runId: saved.state.run.id }, selection,
            });
            assert.ok(switched.ok);
            root.alignModelBinding(selection);
        }
        const continued = await root.commands.commitContinuation(
            { goalId, runId: saved.state.run.id }, "hi", `go-${modelId}-${effort}`, undefined, effort,
        );
        assert.ok(continued.ok);
        await root.commands.advance({ goalId, runId: continued.runId });
        saved = await completed();
        assert.equal(sent.at(-1)?.url, chatUrl);
        assert.equal(sent.at(-1)?.body.model, modelId);
        assert.equal(sent.at(-1)?.body.reasoning_effort, effort);
    }
    assert.equal(sent.length, 4);

    // 如果传入的持久化配置仍为固定上下文留不出空间，不得将本地失败误称为供应商答复无效。
    const legacy = await root.browserLauncher.launch({
        goalId: "legacy-budget", intent: "hi",
        modelSelection: { ...subq, maxOutputTokens: 4_194_303 },
    });
    assert.ok(legacy.ok);
    const old = await root.workspaceGoalStore.restore("legacy-budget");
    assert.equal(old?.state.run.status, "failed");
    assert.equal(old.state.run.stopReason?.kind, "execution_error");
    assert.equal(old.state.run.stopReason.code, "CONTEXT_ASSEMBLY_FAILED");
    assert.equal(sent.length, 4);
});

test("SubQ 的公开推理先于答复到达，完整内容保留在轨迹", { timeout: 15_000 }, t => checkReasoning(t, true));

test("SubQ 只在终态给出推理时发布有界预览，轨迹保留全文", { timeout: 15_000 }, t => checkReasoning(t, false));

async function checkReasoning(t: TestContext, streamed: boolean) {
    const { home, project } = await setup();
    const goalId = "subq-reasoning";
    const text = "R".repeat(35_188);
    const chunks = text.match(/.{1,1024}/g)!;
    const firstDelta = Promise.withResolvers<void>();
    const finish = Promise.withResolvers<void>();
    t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
        if (url === srcDir) return Response.json({ data: models });
        assert.equal(url, responsesUrl);
        assert.deepEqual(JSON.parse(String(init?.body)).reasoning, { effort: "max" });
        return new Response(new ReadableStream({
            async start(controller) {
                const send = (event: unknown) => controller.enqueue(new TextEncoder().encode("data: " + JSON.stringify(event) + "\n\n"));
                send({ type: "response.output_item.added", output_index: 0, item: { type: "reasoning", id: "rs", summary: [] } });
                if (streamed) {
                    for (const delta of chunks) {
                        send({ type: "response.reasoning_text.delta", output_index: 0, content_index: 0, item_id: "rs", delta });
                    }
                }
                await finish.promise;
                send({ type: "response.output_text.delta", output_index: 1, content_index: 0, delta: "Hello!" });
                send({ type: "response.completed", response: { status: "completed", output: [
                    { type: "reasoning", id: "rs", summary: [], encrypted_content: "replay-only",
                        content: [{ type: "reasoning_text", text }] },
                    { type: "message", role: "assistant", content: [{ type: "output_text", text: "Hello!" }] },
                ] } });
                controller.close();
            },
        }), { headers: { "Content-Type": "text/event-stream" } });
    });
    const root = await createCompositionRoot({ allowUnconfiguredModels: true, cwd: project, dataDirectory: join(home, "data"),
        env: { LAZYGOAL_HOME: home } });
    const subscription = root.executionStream.subscribeGoal(goalId);
    t.after(async () => {
        finish.resolve();
        subscription.close();
        await root.resources.closeAll();
        await rm(home, { recursive: true, force: true });
    });
    const reasoning: { text: string; truncated: boolean }[] = [];
    const answer: string[] = [];
    subscription.onEvent(event => {
        if (event.durability !== "live") return;
        const output = classifySessionStreamEvent(event);
        if (output?.type !== "generation_event") return;
        const { activity } = projectGenerationActivity(goalId, output.event);
        if (activity.kind === "assistant_reasoning_delta") {
            reasoning.push({ text: activity.text, truncated: activity.truncated });
            firstDelta.resolve();
        }
        if (activity.kind === "assistant_text_delta") answer.push(activity.text);
    });
    const launched = root.browserLauncher.launch({
        goalId, intent: "hi", modelSelection: {
            provider: "opencode-go", name: "opencode-go", modelId: models[0]!.id, protocol: "responses",
            contextWindowTokens: 4_194_304, maxOutputTokens: 65_536, reasoning: true,
            reasoningEfforts: ["low", "high", "max"], reasoningEffort: "max", supportsRequiredToolChoice: false,
            inputEstimator: { kind: "character-v1" },
        },
    });
    try {
        if (streamed) {
            await Promise.race([firstDelta.promise, launched, delay(5_000, undefined, { ref: false })]);
            assert.equal(reasoning[0]?.text, chunks[0]);
            assert.deepEqual(answer, []);
        }
    } finally {
        finish.resolve();
    }
    assert.ok((await launched).ok);
    const goal = await root.workspaceGoalStore.restore(goalId);
    assert.equal(goal?.state.run.status, "completed");
    assert.deepEqual(reasoning, streamed ? chunks.map(text => ({ text, truncated: false }))
        : [{ text: text.slice(0, MAX_LIVE_TEXT_LENGTH), truncated: true }]);
    assert.equal(answer.join(""), "Hello!");
    const runId = goal.state.run.id;
    const response = (await root.readWorkspaceTrajectory({ goalId, runId })).committed
        .find(event => event.eventType === "model_response_received");
    assert.ok(response && response.payload.type === "model_response_received");
    assert.equal(response.payload.message.continuation?.responseItems?.[0]?.type, "reasoning");
    const routes = createBrowserTrajectoryRoutes(root.workspaceGoalStore, root.workspaceTrajectoryStore);
    const detail = await routes.request("/api/goals/" + goalId + "/trajectory/events/" + response.sequence + "?runId=" + runId);
    assert.equal(detail.status, 200);
    const json = await detail.text();
    assert.equal(json.split(text).length, 2);
    assert.doesNotMatch(json, /continuation|replay-only|responseItems/);
}

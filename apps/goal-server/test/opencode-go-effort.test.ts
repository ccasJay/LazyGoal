import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { createCompositionRoot } from "../src/composition-root";
import { createDesktopHttpServer } from "../src/desktop-http";
import type { GoalModelSelection } from "../../../packages/runtime/src/index";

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
        goalId, intent: "hi", profileId: "default", modelSelection: { ...subq, reasoningEffort: "high" },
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
        goalId: "legacy-budget", intent: "hi", profileId: "default",
        modelSelection: { ...subq, maxOutputTokens: 4_194_303 },
    });
    assert.ok(legacy.ok);
    const old = await root.workspaceGoalStore.restore("legacy-budget");
    assert.equal(old?.state.run.status, "failed");
    assert.equal(old.state.run.stopReason?.kind, "execution_error");
    assert.equal(old.state.run.stopReason.code, "CONTEXT_ASSEMBLY_FAILED");
    assert.equal(sent.length, 4);
});

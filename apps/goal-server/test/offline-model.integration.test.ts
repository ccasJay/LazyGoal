import { createRuntimeCompositionWithAgentFixture as createRuntimeComposition } from "./profile-fixture";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createOpenAICompatibleAdapter, DefaultProviderModelFetcher } from "../../../packages/llm-adapters/src/index";
import { readAssistantText, readToolCalls } from "../../../packages/llm-core/src/index";
import { ModelRequestFailure } from "../../../packages/execution-control/src/index";
import { InMemoryToolRegistry } from "../../../packages/tool-core/src/index";


test("离线回复器经正式目录、适配器和 Goal Runtime 工作", { timeout: 30_000 }, async t => {
    const program = fileURLToPath(new URL("../../../scripts/offline-model.mjs", import.meta.url));
    const child = spawn(process.execPath, [program], { env: {}, stdio: ["ignore", "pipe", "inherit"] });
    const closed = once(child, "close");
    t.after(async () => { child.kill(); await closed; });
    const lines = createInterface({ input: child.stdout });
    const first = await lines[Symbol.asyncIterator]().next();
    lines.close();
    const baseURL = first.value;
    assert.ok(typeof baseURL === "string");
    assert.match(baseURL, /^http:\/\/127\.0\.0\.1:\d+\/v1$/);
    const config = { provider: "openai-compatible", apiKey: "offline-only", baseURL, model: "offline-reply" };
    const adapter = createOpenAICompatibleAdapter(config);
    const request = { messages: [{ role: "user" as const, content: "Show the fixture reply." }] };

    await t.test("可发现两个模型，流式分片合成一次终答，且等于非流式正文", async () => {
        const models = await new DefaultProviderModelFetcher().fetchModels(config);
        assert.deepEqual(models.map(model => model.id), ["offline-reply", "offline-error"]);
        const text = readAssistantText(await adapter.generate(request));
        assert.match(text, /offline demo reply/i);
        let completed = 0;
        const deltas: string[] = [];
        assert.ok(adapter.stream);
        for await (const event of adapter.stream(request)) {
            if (event.kind === "content_block_delta" && event.deltaKind === "text") deltas.push(event.delta);
            if (event.kind === "completed") {
                completed++;
                assert.equal(readAssistantText(event.response), text);
                assert.deepEqual(readToolCalls(event.response), []);
            }
        }
        assert.ok(deltas.length > 1);
        assert.equal(deltas.join(""), text);
        assert.equal(completed, 1);
    });

    await t.test("固定失败、错误模型及非模拟密钥均不返回成功", async () => {
        const failing = createOpenAICompatibleAdapter({ ...config, model: "offline-error" });
        const isRequestRejection = (error: unknown) => error instanceof ModelRequestFailure
            && error.message === "The model provider rejected the request (HTTP 400).";
        await assert.rejects(failing.generate(request), isRequestRejection);
        assert.ok(failing.stream);
        const stream = failing.stream(request);
        await assert.rejects(async () => {
            for await (const event of stream) assert.notEqual(event.kind, "completed");
        }, isRequestRejection);
        const missing = createOpenAICompatibleAdapter({ ...config, model: "missing" });
        await assert.rejects(missing.generate(request), /HTTP 404/);
        const wrongKey = createOpenAICompatibleAdapter({ ...config, apiKey: "wrong-test-key" });
        await assert.rejects(wrongKey.generate(request), /HTTP 401/);
        const unknownRoute = await fetch(`${baseURL}/responses`, { headers: { Authorization: "Bearer offline-only" } });
        assert.equal(unknownRoute.status, 404);
    });

    await t.test("隔离 Goal 经普通模型调用结束，持久化终答且无工具执行", async () => {
        const root = await mkdtemp(join(tmpdir(), "lazygoal-offline-model-"));
        try {
            const workspace = join(root, "workspace");
            const home = join(root, "home");
            const data = join(root, "data");
            await Promise.all([workspace, home, data].map(path => mkdir(path)));
            const runtime = await createRuntimeComposition({
                cwd: workspace, env: { HOME: home, LAZYGOAL_HOME: home }, dataDirectory: data, adapter,
                profile: { id: "offline", systemPrompt: "Reply with ordinary text.", instructions: [], toolIds: [] },
                toolRegistry: new InMemoryToolRegistry([]),
            });
            try {
                const launch = await runtime.commands.launch({ goalId: "offline-demo", intent: "Demo reply." });
                if (!launch.ok) assert.fail(launch.error.message);
                const saved = await runtime.workspaceGoalStore.restore("offline-demo");
                assert.ok(saved);
                assert.equal(saved.state.run.status, "completed", JSON.stringify(saved.state.run.stopReason));
                const trajectory = await runtime.readWorkspaceTrajectory({ goalId: "offline-demo", runId: saved.state.run.id });
                assert.equal(trajectory.committed.some(event => event.eventType === "action_staged"), false);
                assert.match(JSON.stringify(saved.state.messages), /This is an offline demo reply/);
            } finally {
                await runtime.resources.closeAll();
            }
        } finally {
            await rm(root, { recursive: true, force: true });
        }
    });
});

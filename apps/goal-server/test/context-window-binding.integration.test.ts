import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { getEncoding } from "js-tiktoken";
import { InMemoryToolRegistry } from "../../../packages/tool-core/src/index";
import { type LLMRequest } from "../../../packages/llm-core/src/index";
import { textResponse } from "../../../packages/llm-core/test/response-fixtures";
import { createRuntimeComposition } from "../src/runtime/index";

for (const encoding of ["o200k_base", undefined] as const) {
    test(`真实 Runtime 的 ${encoding ?? "character-v1"} 绑定在发送前检查最终请求`, async (t) => {
        const root = await mkdtemp(join(tmpdir(), "lazygoal-window-"));
        t.after(() => rm(root, { recursive: true, force: true }));
        const home = join(root, "home"), cwd = join(root, "project");
        await Promise.all([mkdir(home), mkdir(cwd)]);
        const calls: LLMRequest[] = [];
        const runtime = await createRuntimeComposition({
            cwd, dataDirectory: join(root, "state"),
            env: { HOME: home, LAZYGOAL_HOME: home, LLM_CONTEXT_WINDOW_TOKENS: "24000",
                LLM_MAX_OUTPUT_TOKENS: "2000", ...(encoding === undefined ? {} : { LLM_TOKENIZER_ENCODING: encoding }) },
            adapter: { async generate(request) { calls.push(request); return textResponse("Offline reply."); } },
            profile: { id: "offline", systemPrompt: "Synthetic fixture.", instructions: [], toolIds: [] },
            toolRegistry: new InMemoryToolRegistry([]),
        });
        t.after(() => runtime.resources.closeAll());
        const selection = runtime.defaultModelSelection!;
        assert.deepEqual(selection.inputEstimator, encoding === undefined ? { kind: "character-v1" } : { kind: "token-encoding", encoding });
        assert.equal(selection.contextWindowTokens, 24_000);
        assert.equal(selection.maxOutputTokens, 2_000);
        const binding = runtime.modelBinding.current();
        const policy = binding.modelContextPolicy;
        assert.equal(policy.estimator.unit, encoding === undefined ? "character" : "token");
        assert.equal(policy.modelInputBudget - policy.responseReserve, encoding === undefined ? 62_400 : 20_800);
        assert.equal(binding.modelCapabilities?.tokenEstimator.encoding, encoding);
        await runtime.commands.launch({ goalId: "large", intent: (encoding === undefined ? "ordinary words " : "🧩 ").repeat(9_000), profileId: "offline" });
        const refused = await runtime.workspaceGoalStore.restore("large");
        assert.equal(refused?.state.run.status, "failed");
        assert.equal(calls.length, 0, "不可裁的固定输入超限时，连第一次供应商调用也不发生");
        await runtime.commands.launch({ goalId: "small", intent: "Return a short offline answer.", profileId: "offline" });
        const accepted = await runtime.workspaceGoalStore.restore("small");
        assert.equal(accepted?.state.run.status, "completed", JSON.stringify({ calls: calls.length, stop: accepted?.state.run.stopReason }));
        assert.deepEqual(accepted.state.modelSelection?.inputEstimator, selection.inputEstimator);
        assert.equal(calls.length, 1);
        assert.equal(calls[0]!.maxOutputTokens, 2_000);
        if (encoding !== undefined) assert.ok(getEncoding(encoding).encode(JSON.stringify(calls[0]), [], []).length < 20_800);
    });
}

test("16K 模型带原生工具的短请求可发送，真正超限的请求不发送", async (t) => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-native-window-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const home = join(root, "home"), cwd = join(root, "workspace");
    await Promise.all([mkdir(home), mkdir(cwd)]);
    let requests = 0;
    const encoder = getEncoding("cl100k_base");
    t.mock.method(globalThis, "fetch", async (url: string | URL | Request, init?: RequestInit) => {
        assert.equal(String(url), "http://127.0.0.1:9/v1/chat/completions");
        const wire = JSON.parse(String(init?.body));
        assert.ok(wire.tools.length > 0, "通过真实适配器携带原生工具参数");
        assert.equal(wire.max_tokens ?? wire.max_completion_tokens, 4_096);
        assert.ok(encoder.encode(JSON.stringify(wire), [], []).length <= 11_104);
        requests++;
        const chunk = (delta: object, finish: string | null) => JSON.stringify({
            id: "native-window", object: "chat.completion.chunk", created: 0, model: "test-model",
            choices: [{ index: 0, delta, finish_reason: finish }],
        });
        return new Response(`data: ${chunk({ content: "Offline confirmation." }, null)}\n\ndata: ${chunk({}, "stop")}\n\ndata: [DONE]\n\n`,
            { headers: { "content-type": "text/event-stream" } });
    });
    const runtime = await createRuntimeComposition({
        cwd, dataDirectory: join(root, "data"), profile: { id: "default", systemPrompt: "Answer the question.",
            instructions: ["Use the requested interaction."], toolIds: ["bash"] },
        env: { HOME: home, LAZYGOAL_HOME: home, LLM_PROVIDER: "openai-compatible", LLM_MODEL: "test-model",
            LLM_BASE_URL: "http://127.0.0.1:9/v1", LLM_API_KEY: "offline-only",
            LLM_CONTEXT_WINDOW_TOKENS: "16000", LLM_MAX_OUTPUT_TOKENS: "4096", LLM_TOKENIZER_ENCODING: "cl100k_base" },
    });
    t.after(() => runtime.resources.closeAll());
    await runtime.commands.launch({ goalId: "short", intent: "Answer this short question.", profileId: "default" });
    const short = await runtime.workspaceGoalStore.restore("short");
    assert.equal(short?.state.run.status, "completed", JSON.stringify(short?.state.run.stopReason));
    assert.equal(requests, 1);
    await runtime.commands.launch({ goalId: "long", intent: "🧩 ".repeat(6_000), profileId: "default" });
    const long = await runtime.workspaceGoalStore.restore("long");
    assert.equal(long?.state.run.status, "failed");
    assert.match(JSON.stringify(long.state.run.stopReason), /MODEL_CONTEXT_HARD_OVERFLOW/);
    assert.equal(requests, 1, "第二个 Goal 在发给供应商之前就拒绝了");
});

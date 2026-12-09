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

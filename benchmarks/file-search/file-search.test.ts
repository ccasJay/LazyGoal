import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ModelRequestFailure } from "../../packages/execution-control/src/index";
import { cases, corpus } from "./file-search.cases";
import { grade } from "./file-search.grade";
import { execute, openPlan } from "./file-search.runtime";

test("correct paths must be complete, exclusive and observed", () => {
    const task = cases.find(item => item.id === "long-line")!;
    const paths = task.targets.map(item => item.path);
    assert.equal(grade(task, JSON.stringify(paths.toReversed()), []).passed, true);
    assert.equal(grade(task, JSON.stringify(paths), paths).passed, false);
    assert.equal(grade(task, JSON.stringify(paths.slice(1)), []).recall, 0.5);
    assert.equal(grade(task, JSON.stringify([...paths, "extra.ts"]), []).passed, false);
    assert.equal(grade(task, paths.join(", "), []).valid, false);
});

test("ChatGPT plan refresh failures abort before inference, then a fixture session measures repeated searches", async t => {
    const home = await mkdtemp(join(tmpdir(), "file-search-test-"));
    t.after(() => rm(home, { recursive: true, force: true }));
    await mkdir(join(home, "chatgpt-plan"));
    const model = "fixture-model";
    await writeFile(join(home, "settings.json"), JSON.stringify({
        providers: { openai: { "chatgpt-plan": {
            chatGPTPlan: true, protocol: "responses", models: [{ id: model, contextWindow: 128000, maxOutputTokens: 4096 }],
        } } },
    }));
    const credentials = join(home, "chatgpt-plan", "credential.json");
    const register = (expiresAt: number) => writeFile(credentials, JSON.stringify({
        clientId: "fixture", credentials: { accessToken: "fixture-access", refreshToken: "fixture-refresh", expiresAt },
    }));
    await register(0);
    const task = cases.find(item => item.id === "error-origin")!;
    const calls = [
        { name: "system_start_run_stage", input: { target: "Find diagnostic", acceptanceCriteria: ["Return the correct path."] } },
        { name: "system_find_tools", input: { query: "search_code" } },
        { name: "search_code", input: { query: "references an undeclared connection" } },
        { name: "search_code", input: { query: "references an undeclared connection" } },
        { name: "system_complete_run_stage", input: { summary: "Found the file." } },
    ];
    let requests = 0;
    t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
        if (url === "https://auth.openai.com/api/accounts/oauth/token") {
            return Response.json({ error: { code: "unsupported_country_region_territory" } }, { status: 403 });
        }
        assert.equal(url, "https://api.openai.com/v1/responses");
        const body = JSON.parse(String(init.body));
        assert.equal(body.model, model);
        assert.equal(JSON.stringify(body).includes("fixture-access"), false);
        if (!requests) assert.equal(JSON.stringify(body).includes(task.targets[0]!.path), false);
        const call = calls[requests++];
        const item = call
            ? { type: "function_call", name: call.name, arguments: JSON.stringify(call.input), call_id: `call-${requests}` }
            : { type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify(task.targets.map(t => t.path)) }] };
        const response = { status: "completed", output: [item], usage: { input_tokens: 100, output_tokens: 10 } };
        return new Response(`data: ${JSON.stringify({ type: "response.completed", response })}\n\n`, {
            headers: { "Content-Type": "text/event-stream" },
        });
    });
    const plan = await openPlan(model, { LAZYGOAL_HOME: home });
    t.after(() => plan.close());
    await assert.rejects(plan.checkAuthorization(), error =>
        error instanceof ModelRequestFailure && error.message === "chatgpt_unsupported_region");
    assert.equal(requests, 0);

    await register(Date.now() + 300_000);
    await plan.checkAuthorization();
    const result = await execute(task, corpus(), plan);
    assert.equal(result.status, "passed", JSON.stringify(result));
    assert.equal(result.search.callsToFirstHit, 1);
    assert.equal(result.search.callsToAllHits, 1);
    assert.equal(result.search.toolCalls, 2);
    assert.equal(result.search.repeatedCalls, 1);
    assert.equal(result.evidence.usage?.reportedCalls, calls.length + 1);
    assert.ok(result.evidence.peakRssBytes > 0);
});

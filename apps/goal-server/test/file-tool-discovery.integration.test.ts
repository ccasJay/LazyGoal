import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { OPENCODE_GO_BASE_URL } from "../../../packages/llm-adapters/src/index";
import { PERMISSION_PRESETS } from "../../../packages/permission/src/index";
import { resolveAuthorizedToolDefinitions } from "../../../packages/runtime/src/index";
import { createRuntimeComposition } from "../src/runtime";

const intent = "帮我画一个骑着自行车的鹈鹕，html展示";
const file = { path: "pelican.html", content: "<!doctype html><meta charset=utf-8><title>鹈鹕</title><p>🚲</p>\n" };

for (const preset of ["ask", "full"] as const) {
    test(`${preset}: a Responses session can write immediately and discover additional tools`, async t => {
        const home = await realpath(await mkdtemp(join(tmpdir(), "lg-discover-write-")));
        const cwd = join(home, "project");
        await mkdir(cwd);
        await writeFile(join(home, "settings.json"), JSON.stringify({
            providers: { "opencode-go": { "opencode-go": { apiKey: "offline-fixture", models: [] } } },
        }));
        const sent: { input: string; names: string[] }[] = [];
        t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
            assert.equal(url, OPENCODE_GO_BASE_URL + "/responses");
            const body = JSON.parse(String(init.body));
            const input = JSON.stringify(body.input);
            const names = body.tools.map((tool: { name: string }) => tool.name);
            sent.push({ input, names });
            const call = (name: string, args: unknown) => ({
                type: "function_call", id: "fc-" + sent.length, call_id: "call-" + sent.length,
                name, arguments: JSON.stringify(args), status: "completed",
            });
            const item = sent.length === 1 && names.includes("write_file")
                ? call("write_file", file)
                : sent.length === 2 && names.includes("system_find_tools")
                    ? call("system_find_tools", { query: "git_log" })
                    : { type: "message", id: "answer", role: "assistant", status: "completed",
                        content: [{ type: "output_text", text: "End of fixture." }] };
            const event = { type: "response.completed", response: { status: "completed", output: [item] } };
            return new Response("data: " + JSON.stringify(event) + "\n\n", { headers: { "Content-Type": "text/event-stream" } });
        });
        const root = await createRuntimeComposition({
            allowUnconfiguredModels: true, cwd, dataDirectory: join(home, "data"), env: { LAZYGOAL_HOME: home },
        });
        t.after(async () => {
            await root.lifecycle.close();
            await rm(home, { recursive: true, force: true });
        });
        if (preset === "full") await root.commands.setPermissionProfile(PERMISSION_PRESETS.full, 0);
        assert.deepEqual((await root.permissionProfileStore.get(root.workspaceId)).profile, PERMISSION_PRESETS[preset]);
        const goalId = "file-discovery";
        const launched = await root.browserLauncher.launch({
            goalId, intent, modelSelection: {
                provider: "opencode-go", name: "opencode-go", modelId: "subq-savant-1.4-free", protocol: "responses",
                contextWindowTokens: 4_194_304, maxOutputTokens: 65_536, supportsRequiredToolChoice: false,
                reasoning: true, reasoningEffort: "max", reasoningEfforts: ["low", "high", "max"],
                inputEstimator: { kind: "character-v1" },
            },
        });
        assert.ok(launched.ok);
        await root.sessions.waitForIdle();
        const saved = await root.workspaceGoalStore.restore(goalId);
        assert.ok(saved);
        assert.equal(saved.state.run.status, "completed", JSON.stringify(saved.state.run.stopReason));
        const authorized = resolveAuthorizedToolDefinitions(saved, root.toolRegistry).map(tool => tool.id);
        assert.equal(sent.length, 4);
        assert.match(sent[3]!.input, /COMPLETION_REVIEW/);
        assert.match(sent[3]!.input, /unknown_coverage/);
        assert.deepEqual(sent[3]!.names, sent[2]!.names);
        assert.ok(sent[0]!.input.includes(intent));
        const direct = sent[0]!.names.filter(name => authorized.includes(name));
        assert.ok(direct.includes("write_file"));
        assert.ok(!direct.includes("git_log"));
        assert.ok(sent[0]!.input.includes(direct.length + " exposed of " + authorized.length + " authorized"));
        assert.ok(sent[2]!.names.includes("git_log"));
        assert.deepEqual(new Set(saved.state.run.exposedToolIds), new Set([...direct, "git_log"]));
        assert.equal(await readFile(join(cwd, file.path), "utf8"), file.content);
    });
}

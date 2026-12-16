import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { OPENCODE_GO_BASE_URL } from "../../../packages/llm-adapters/src/index";
import { createGoal, resolveAuthorizedToolDefinitions, type GoalModelSelection } from "../../../packages/runtime/src/index";
import { currentProtocols } from "../../../packages/runtime/test/current-fixtures";
import { createRuntimeComposition } from "../src/runtime";
import { createArchitectureAccess } from "../src/architecture-access";

test("a default workspace Agent discovers and queries real static architecture without any Board client", async t => {
    const home = await realpath(await mkdtemp(join(tmpdir(), "lg-arch-agent-")));
    t.after(() => rm(home, { recursive: true, force: true }));
    const project = join(home, "project");
    await mkdir(join(project, "packages", "a", "src"), { recursive: true });
    await mkdir(join(project, "packages", "b", "src"), { recursive: true });
    await writeFile(join(project, "packages/a/src/consumer.ts"),
        'import { ONLY_IN_SOURCE } from "../../b/src/index"; export const exported = ONLY_IN_SOURCE;\n'
        + "/*" + " ".repeat(300 * 1024) + "*/");
    await writeFile(join(project, "packages/b/src/index.ts"), "export const ONLY_IN_SOURCE = 1;");
    await writeFile(join(project, "architecture-rules.json"),
        JSON.stringify({ schemaVersion: 1, packageDependencies: { a: [], b: [] } }));
    await writeFile(join(home, "settings.json"), JSON.stringify({
        providers: { "opencode-go": { "opencode-go": { apiKey: "offline-fixture", models: [] } } },
    }));
    const requests: { readonly names: string[]; readonly input: string }[] = [];
    const answer = "a/src/consumer.ts has one static import to b/src/index.ts and the package rule flags it.";
    t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
        assert.equal(url, OPENCODE_GO_BASE_URL + "/responses");
        const body = JSON.parse(String(init.body));
        const input = JSON.stringify(body.input);
        const names = body.tools.map((tool: { name: string }) => tool.name);
        requests.push({ input, names });
        const call = (name: string, args: unknown) => ({
            type: "function_call", id: "fc-" + requests.length, call_id: "call-" + requests.length,
            name, arguments: JSON.stringify(args), status: "completed",
        });
        const output = requests.length === 1 && names.includes("system_find_tools")
            ? call("system_find_tools", { query: "查询架构图" })
            : requests.length === 2 && names.includes("read_architecture")
                ? call("read_architecture", { view: "edge", target: "packages/a", destination: "packages/b" })
                : { type: "message", id: "answer", role: "assistant", status: "completed",
                    content: [{ type: "output_text", text: answer }] };
        const event = { type: "response.completed", response: { status: "completed", output: [output] } };
        return new Response("data: " + JSON.stringify(event) + "\n\n", { headers: { "Content-Type": "text/event-stream" } });
    });
    const root = await createRuntimeComposition({
        allowUnconfiguredModels: true, cwd: project, dataDirectory: join(home, "project-data"), env: { LAZYGOAL_HOME: home },
    });
    try {
        const goalId = "architecture-query";
        const modelSelection: GoalModelSelection = {
            provider: "opencode-go", name: "opencode-go", modelId: "subq-savant-1.4-free", protocol: "responses",
            contextWindowTokens: 4_194_304, maxOutputTokens: 65_536, supportsRequiredToolChoice: false,
            reasoning: true, reasoningEffort: "max", reasoningEfforts: ["low", "high", "max"],
            inputEstimator: { kind: "character-v1" },
        };
        const goal = createGoal({ ...currentProtocols, id: goalId, runId: "arch-run", promptBundleVersion: 1,
            intent: "Is package a allowed to depend on package b? Query the current architecture, then cite one file pair.",
            modelSelection, profile: root.agentDefinition,
        });
        await root.checkpointStore.save({ ...goal, definition: { ...goal.definition, triggerContext: {
            triggerId: "offline-work-trigger", authorization: { toolIds: root.agentDefinition.toolIds,
                workspace: { mode: "shared", projectRoot: project, executionRoot: project } },
        } } });
        await root.alignModelBinding(modelSelection);
        const advanced = await root.commands.advance({ goalId, runId: goal.state.run.id });
        assert.ok(advanced.ok);
        const saved = await root.workspaceGoalStore.restore(goalId);
        assert.ok(saved);
        assert.equal(saved.state.run.status, "completed", JSON.stringify(saved.state.run.stopReason));
        assert.equal(requests.length, 3);
        assert.equal(requests[0]!.names.includes("read_architecture"), false);
        assert.equal(requests[1]!.names.includes("read_architecture"), true);
        assert.equal(resolveAuthorizedToolDefinitions(saved, root.toolRegistry).find(tool => tool.id === "read_architecture")?.isReadOnly, true);
        const observation = (JSON.parse(requests[2]!.input) as { type?: string; output?: string }[])
            .filter(item => item.type === "function_call_output").map(item => item.output ?? "").join("\n");
        assert.match(observation, /packages\/a\/src\/consumer.ts/);
        assert.match(observation, /packages\/b\/src\/index.ts/);
        assert.match(observation, /package_dependency_not_allowed/);
        assert.doesNotMatch(observation, /ONLY_IN_SOURCE|sourceAnchor|lg-arch-agent-/);
        assert.ok(saved.state.messages.some(message => message.role === "assistant" && message.content === answer));

        const late = createArchitectureAccess(project, join(home, "project-data"), root.workspaceGoalStore, async () => {
            assert.fail("A stale Run must never resolve the execution root");
        });
        assert.equal((await late({ goalId, runId: "stale" }, { view: "overview" })).kind, "failure");
        const detached = createArchitectureAccess(project, join(home, "project-data"), root.workspaceGoalStore,
            async () => ({ ok: false, error: "goal_root_unmounted" }));
        assert.equal((await detached({ goalId, runId: saved.state.run.id }, { view: "overview" })).kind, "failure");
    } finally {
        await root.lifecycle.close();
    }
});

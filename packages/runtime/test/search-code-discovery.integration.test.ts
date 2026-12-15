import assert from "node:assert/strict";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { createBoundBusinessToolDeclaration } from "../../model-contracts/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { InMemoryToolRegistry } from "../../tool-core/src/index";
import { createDefaultToolRegistrations, DEFAULT_TOOL_IDS } from "../../tools/src/index";
import { createGoal, createStepExecutor, DEFAULT_GOAL_MODEL_SELECTION, Runner, type Goal } from "../src/index";
import { resolveAuthorizedToolDefinitions } from "../src/tool";
import { findTools } from "../src/tool-discovery";
import { committedToolEvidenceSequence, currentProtocols, InMemoryTrajectoryStore } from "./current-fixtures";

const mixedQuery = "read file, list directory, search code, execute_program ptc";
const registry = (root: string) => new InMemoryToolRegistry(createDefaultToolRegistrations(root));
function makeGoal(root: string, ids?: readonly string[]): Goal {
    const goal = createGoal({
        ...currentProtocols,
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        promptBundleVersion: 1,
        id: "source-discovery",
        runId: "source-discovery-run",
        intent: "Find a committed source declaration",
        profile: { id: "default", systemPrompt: "Inspect files", instructions: [], toolIds: [...DEFAULT_TOOL_IDS] },
        maxSteps: 4,
    });
    if (ids === undefined) return goal;
    return {
        ...goal,
        definition: {
            ...goal.definition,
            triggerContext: {
                triggerId: "frozen-test",
                authorization: {
                    workspace: { mode: "shared", projectRoot: root, executionRoot: root },
                    toolIds: ids,
                },
            },
        },
    };
}

test("default discovery separates code, names, and web across punctuation, aliases and exact IDs", () => {
    const root = process.cwd();
    const tools = resolveAuthorizedToolDefinitions(makeGoal(root), registry(root));
    const find = (query: string) => findTools(query, tools).tools.map(tool => tool.id);
    assert.deepEqual(find(mixedQuery), ["execute_program", "list_directory", "search_code", "read_file"]);
    assert.deepEqual(find("SEARCH CODE!"), ["search_code"]);
    assert.deepEqual(find("请搜索代码"), ["search_code"]);
    assert.deepEqual(find("search filenames"), ["find_files"]);
    assert.deepEqual(find("搜索文件名"), ["find_files"]);
    assert.deepEqual(find("search_code, read_file; find_files"), ["find_files", "search_code", "read_file"]);
    assert.deepEqual(find("search the web"), ["web_search"]);
    assert.deepEqual(find("搜索网页"), ["web_search"]);
    assert.deepEqual(find("search"), ["web_search"]);
    assert.deepEqual(find("search code, web_search"), ["web_search", "search_code"]);
    assert.deepEqual(find("bash"), ["bash"]);
});

test("file operations resolve by intent without turning lookup targets into write requests", () => {
    const root = process.cwd();
    const tools = resolveAuthorizedToolDefinitions(makeGoal(root), registry(root));
    const find = (query: string) => findTools(query, tools).tools.map(tool => tool.id);
    for (const [id, queries] of [
        ["write_file", [
            "写入文件", "保存文件", "创建文件", "写文件", "创建 html 文件", "帮我创建一个 HTML 文件",
            "请新建一个HTML文件", "保存为一个 Markdown 文件", "查找能写文件的工具", "保存到文件",
            "write file", "save file", "create file", "create an HTML file", "write a file", "save the file",
            "create a new HTML file", "write files", "generate a file",
        ]],
        ["edit_file", ["编辑文件", "修改一个 HTML 文件", "edit file", "modify a file"]],
        ["apply_patch", ["应用补丁", "应用一个补丁", "打补丁", "apply patch", "apply a patch", "apply diff"]],
    ] as const) {
        for (const query of queries) assert.equal(find(query)[0], id, query);
    }
    for (const query of [
        "搜索代码中的保存文件", "搜索网页：创建文件", "在文档中查找如何修改文件", "查找文件名：应用补丁",
        "search the web for how to save a file", "search code for create file", "find files named apply-patch",
        "search code for write file, run tests", "find files matching save file, bash", "save file name",
        "创建分支", "保存设置", "HTML", "文件", "创建一个分支并读取文件", "创建文件夹", "保存文件名",
    ]) {
        assert.deepEqual(find(query).filter(id => ["write_file", "edit_file", "apply_patch"].includes(id)), [], query);
    }
    assert.deepEqual(find("搜索代码，创建一个 HTML 文件"), ["search_code", "write_file"]);
    assert.deepEqual(find("create a new HTML file"), ["write_file"]);
    assert.deepEqual(find("save files"), ["write_file"]);
    assert.deepEqual(find("read_file; save file; apply patch"), ["read_file", "write_file", "apply_patch"]);
});

test("authorized command discovery recognizes execution requests, not the text of searches", () => {
    const root = process.cwd();
    const tools = resolveAuthorizedToolDefinitions(makeGoal(root), registry(root));
    const find = (query: string) => findTools(query, tools).tools.map(tool => tool.id);
    for (const query of [
        "run command node --test tests workspace shell", "run shell command node test script in workspace",
        "Please execute a command locally", "Run the tests in apps/web", "run node --test tests/value.test.ts",
        "请在工作区执行命令", "运行测试", "执行测试", "在本地运行单元测试", "执行 shell 命令",
        "查找能运行测试的工具", "find a tool to run tests", "run the test suite", "execute the tests",
    ]) {
        assert.equal(find(query)[0], "bash", query);
    }
    const mixed = find("execute_program run shell command node --test in workspace");
    assert.equal(mixed[0], "execute_program");
    assert.ok(mixed.includes("bash"));
    assert.ok(find("search code, run tests").includes("bash"));
    for (const query of [
        "search code for shell command", "find files named run-tests.ts", "search the web for how to run tests",
        "search documentation for 'run tests'", "look up how to run tests", "在文档中查找“运行测试”",
        "search the web for a tool to run tests", "look up stderr for a shell command",
        "搜索代码中的执行命令", "查找文件名：运行测试", "网页搜索：执行测试", "test", "run", "node", "shell",
    ]) {
        assert.ok(!find(query).includes("bash"), query);
    }
});

async function workspace(t: TestContext): Promise<string> {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lg-discovery-")));
    t.after(() => rm(root, { recursive: true, force: true }));
    await writeFile(join(root, "quality.ts"), "export const attachArchitectureQuality = true;\n");
    return root;
}

test("file discovery preserves frozen authorization, visibility and approval gates", async t => {
    const root = await workspace(t);
    for (const scenario of [
        { ids: ["read_file"], query: "保存文件", exposed: [], status: "failed" },
        { ids: ["read_file", "write_file"], query: "读取文件", exposed: ["read_file"], status: "failed" },
        { ids: ["write_file"], query: "create file", exposed: ["write_file"], status: "waiting" },
    ]) {
        const goal = makeGoal(root, scenario.ids);
        const store = new InMemoryGoalStore();
        const trajectoryStore = new InMemoryTrajectoryStore();
        await store.save(goal);
        let calls = 0;
        const executor = createStepExecutor(async input => {
            if (++calls === 1) return { kind: "tool_discovery", query: scenario.query };
            if (calls === 2) {
                assert.deepEqual(input.toolDiscoveryResult?.tools.map(tool => tool.id), scenario.exposed);
                assert.deepEqual(input.exposedToolIds, scenario.exposed);
                return { kind: "tool_call", action: {
                    actionId: "write", toolId: "write_file", input: { path: "blocked.html", content: "blocked" },
                } };
            }
            assert.equal(input.runtimeFeedback?.code, "TOOL_NOT_AUTHORIZED");
            return { kind: "fail", error: "Writer unavailable." };
        });
        const runner = new Runner({
            workspaceRoot: root, store, trajectoryStore, executor, toolRegistry: registry(root),
            toolPolicy: { evaluate: () => "require_approval" },
        });
        const result = await runner.run({ goalId: goal.id, runId: goal.state.run.id });
        assert.equal(result.ok, true);
        assert.equal(result.state.status, scenario.status);
        assert.equal(result.state.pendingAction?.approvalKind, scenario.status === "waiting" ? "tool" : undefined);
        assert.ok(!trajectoryStore.events.some(event => event.eventType === "tool_started"));
        await assert.rejects(readFile(join(root, "blocked.html")), { code: "ENOENT" });
    }
});

test("Runner discovers and exposes the new binding in one decision, then commits real search evidence", async t => {
    const root = await workspace(t);
    const goal = makeGoal(root);
    const store = new InMemoryGoalStore();
    const trajectoryStore = new InMemoryTrajectoryStore();
    await store.save(goal);

    let calls = 0;
    const executor = createStepExecutor(async (input) => {
        calls += 1;
        if (calls === 1) {
            assert.deepEqual(input.exposedToolIds, []);
            return { kind: "tool_discovery", query: mixedQuery };
        }
        if (calls === 2) {
            assert.deepEqual(input.toolDiscoveryResult?.tools.map(tool => tool.id),
                ["execute_program", "list_directory", "search_code", "read_file"]);
            assert.ok(!input.exposedToolIds?.some(id => id === "web_search" || id === "bash"));
            const tool = input.authorizedTools.find(tool => tool.id === "search_code")!;
            return createBoundBusinessToolDeclaration(tool).decode({ query: "attachArchitectureQuality" });
        }
        assert.equal(calls, 3);
        const evidenceSequence = committedToolEvidenceSequence(trajectoryStore, input.goal.state.run.committedThroughSequence);
        return { kind: "complete", summary: "Located the declaration.", evidenceSequences: [evidenceSequence] };
    });
    const runner = new Runner({ workspaceRoot: root, store, trajectoryStore, executor, toolRegistry: registry(root) });
    const result = await runner.run({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(result.state.status, "completed");
    assert.equal(calls, 3);
    const event = (await trajectoryStore.read({ goalId: goal.id, runId: goal.state.run.id }))
        .find(event => event.eventType === "tool_finished" && event.payload.toolId === "search_code");
    assert.equal(event?.eventType, "tool_finished");
    const observation = event.payload.observation;
    assert.equal(observation.kind, "success");
    assert.deepEqual(observation.output, {
        matches: [{ path: "quality.ts", line: 1, text: "export const attachArchitectureQuality = true;" }],
        scannedEntries: 1, scannedFiles: 1, truncated: false,
    });
});

test("Runner exposes authorized shell commands without bypassing visibility or approval", async t => {
    const root = await workspace(t);
    for (const scenario of [
        { query: "运行测试", authorized: true, exposed: true, status: "completed" },
        { query: "run shell command", authorized: true, exposed: true, status: "waiting" },
        { query: "search code", authorized: true, exposed: false, status: "failed" },
        { query: "run shell command", authorized: false, exposed: false, status: "failed" },
    ]) {
        const goal = makeGoal(root, scenario.authorized ? undefined : ["read_file"]);
        const store = new InMemoryGoalStore();
        const trajectoryStore = new InMemoryTrajectoryStore();
        await store.save(goal);
        let calls = 0;
        let rejected: string | undefined;
        const executor = createStepExecutor(async input => {
            assert.equal(input.authorizedTools.some(tool => tool.id === "bash"), scenario.authorized);
            if (++calls === 1) return { kind: "tool_discovery", query: scenario.query };
            if (calls === 2) {
                assert.equal(input.toolDiscoveryResult?.tools.some(tool => tool.id === "bash"), scenario.exposed);
                assert.equal(input.exposedToolIds?.includes("bash"), scenario.exposed);
                return { kind: "tool_call", action: { actionId: "check", toolId: "bash", input: { command: "printf checked" } } };
            }
            if (input.runtimeFeedback !== undefined) {
                rejected = input.runtimeFeedback.code;
                return { kind: "fail", error: "Command unavailable." };
            }
            return { kind: "complete", summary: "Checked.", evidenceSequences: [] };
        });
        const runner = new Runner({
            workspaceRoot: root, store, trajectoryStore, executor, toolRegistry: registry(root),
            ...(scenario.status === "waiting" ? { toolPolicy: { evaluate: () => "require_approval" as const } } : {}),
        });
        const result = await runner.run({ goalId: goal.id, runId: goal.state.run.id });
        assert.equal(result.ok, true);
        assert.equal(result.state.status, scenario.status);
        assert.equal(rejected, scenario.exposed ? undefined : "TOOL_NOT_AUTHORIZED");
        const started = trajectoryStore.events.filter(event => event.eventType === "tool_started");
        assert.equal(started.length, scenario.status === "completed" ? 1 : 0);
        if (scenario.status === "waiting") assert.equal(result.state.pendingAction?.approvalKind, "tool");
        if (scenario.status === "completed") {
            const observation = trajectoryStore.events.find(event => event.eventType === "tool_finished")?.payload.observation;
            assert.equal(observation?.kind, "success");
            assert.deepEqual(observation.output, { exitCode: 0, stdout: "checked", stderr: "" });
        }
    }
});

test("a frozen Goal cannot discover or execute a tool outside its authorization", async t => {
    const root = await workspace(t);
    const goal = makeGoal(root, ["read_file", "find_files", "web_search"]);
    const toolRegistry = registry(root);
    const defs = resolveAuthorizedToolDefinitions(goal, toolRegistry);
    const ids = defs.map(tool => tool.id);
    assert.deepEqual(ids, ["find_files", "read_file", "web_search"]);
    assert.deepEqual(findTools("搜索代码", defs).tools, []);
    assert.deepEqual(findTools("search code", defs).tools, []);
    assert.deepEqual(findTools("search_code", defs).tools, []);
    assert.deepEqual(findTools("bash", defs).tools, []);
    assert.deepEqual(findTools("web search", defs).tools.map(tool => tool.id), ["web_search"]);

    const store = new InMemoryGoalStore();
    const trajectoryStore = new InMemoryTrajectoryStore();
    await store.save(goal);
    let calls = 0;
    const executor = createStepExecutor(async (input) => {
        if (++calls === 1) return { kind: "tool_discovery", query: "search_code" };
        assert.deepEqual(input.exposedToolIds, []);
        return { kind: "tool_call", action: { actionId: "blocked", toolId: "search_code", input: { query: "attachArchitectureQuality" } } };
    });
    const result = await new Runner({ workspaceRoot: root, store, trajectoryStore, executor, toolRegistry })
        .run({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(result.state.status, "failed");
    const events = await trajectoryStore.read({ goalId: goal.id, runId: goal.state.run.id });
    assert.ok(!events.some(event => event.eventType === "tool_started" && event.payload.toolId === "search_code"));
});

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { DEFAULT_GOAL_MODEL_SELECTION, createGoal, resolveAuthorizedToolDefinitions } from "../../../packages/runtime/src/index";
import type { LLMAdapter } from "../../../packages/llm-core/src/index";
import { createRuntimeComposition } from "../src/runtime";

const offline: LLMAdapter = {
    async generate() {
        return { blocks: [{ index: 0, type: "text", format: "plain", text: "offline fixture" }] };
    },
};

const protocols = {
    promptBundleVersion: 1,
    memoryProtocol: { kind: "structured", version: 1 },
    modelContextProtocol: { kind: "trajectory-layered", version: 1 },
    contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
} as const;

const explicitDefault = {
    schemaVersion: 1, id: "default", name: "Personal", description: "Approved narrow configuration",
    systemPrompt: "Personal synthetic system prompt.", instructions: ["Do not write any files."],
    toolIds: ["read_file"],
} as const;

async function fixture() {
    const dir = await mkdtemp(join(tmpdir(), "lg-agent-definition-"));
    const home = join(dir, "home");
    const profiles = join(home, "agent-profiles");
    const workspace = join(dir, "workspace");
    const prompts: string[] = [];
    await Promise.all([mkdir(profiles, { recursive: true }), mkdir(workspace)]);
    return {
        dir, profiles, prompts,
        start: (agentScope?: "headless" | "file-search") => createRuntimeComposition({
            cwd: workspace, dataDirectory: join(dir, "data"),
            adapter: {
                async generate(request) {
                    prompts.push(JSON.stringify(request.messages));
                    return offline.generate(request);
                },
            },
            env: { LAZYGOAL_HOME: home }, ...(agentScope === undefined ? {} : { agentScope }),
        }),
    };
}

test("new workspace Goals honor only the fixed explicit compatibility file, without scanning other profiles", async () => {
    const files = await fixture();
    try {
        const file = join(files.profiles, "default.json");
        const original = JSON.stringify(explicitDefault);
        await writeFile(file, original);
        await writeFile(join(files.profiles, "former-agent.json"), "{this retired file must not be read");
        const runtime = await files.start();
        try {
            const created = await runtime.sessions.create({
                goalId: "new-goal", inputId: "new-input", content: "Task",
                modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
            });
            assert.equal(created.ok, true);
            await runtime.sessions.waitForIdle();
            const goal = await runtime.workspaceGoalStore.restore("new-goal");
            assert.ok(goal);
            const { schemaVersion: _, ...expected } = explicitDefault;
            assert.deepEqual(goal.definition.profile, expected);
            assert.deepEqual(resolveAuthorizedToolDefinitions(goal, runtime.toolRegistry).map(tool => tool.id), ["read_file"]);
            assert.equal(await readFile(file, "utf8"), original);
        } finally {
            await runtime.lifecycle.close();
        }
    } finally {
        await rm(files.dir, { force: true, recursive: true });
    }
});

test("history keeps its own definition when the bootstrap definition changes", async () => {
    const files = await fixture();
    const historical = { id: "retired-id", systemPrompt: "Previous prompt.", instructions: ["Earlier rule."], toolIds: ["read_file"] };
    const oldGoal = createGoal({
        ...protocols,
        id: "historical", runId: "prior-run", intent: "Persist old agent",
        profile: historical, modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    });
    try {
        let runtime = await files.start("headless");
        try {
            await runtime.store.save(oldGoal);
        } finally {
            await runtime.lifecycle.close();
        }
        await writeFile(join(files.profiles, "default.json"), JSON.stringify(explicitDefault));
        runtime = await files.start();
        try {
            const before = await runtime.workspaceGoalStore.restore(oldGoal.id);
            assert.deepEqual(before?.definition.profile, historical);
            const progressed = await runtime.commands.advance({ goalId: oldGoal.id, runId: oldGoal.state.run.id });
            assert.equal(progressed.ok, true);
            const after = await runtime.workspaceGoalStore.restore(oldGoal.id);
            assert.deepEqual(after?.definition.profile, historical);
            assert.equal(after?.state.run.status, "completed");
            assert.ok(files.prompts.some(prompt => prompt.includes(historical.systemPrompt)
                && prompt.includes("Earlier rule.") && !prompt.includes(explicitDefault.systemPrompt)));
            assert.ok(after.state.messages.some(message => message.role === "assistant"
                && message.assistant.profileId === historical.id));
            assert.deepEqual(resolveAuthorizedToolDefinitions(after, runtime.toolRegistry).map(tool => tool.id), ["read_file"]);
        } finally {
            await runtime.lifecycle.close();
        }
    } finally {
        await rm(files.dir, { force: true, recursive: true });
    }
});

test("a symbolic link or corrupt fixed compatibility definition never falls back to broader tools", async () => {
    const files = await fixture();
    try {
        const path = join(files.profiles, "default.json");
        await writeFile(path, "{not valid JSON");
        await assert.rejects(files.start(), /Invalid Agent Profile "default"/);
        await rm(path);
        await symlink(join(files.dir, "missing-target"), path);
        await assert.rejects(files.start(), /Invalid Agent Profile "default"/);
    } finally {
        await rm(files.dir, { force: true, recursive: true });
    }
});

test("headless and file search keep their exact tool scopes and ignore interactive legacy settings", async () => {
    const files = await fixture();
    try {
        await writeFile(join(files.profiles, "default.json"), "{not an input to these hosts");
        for (const [scope, tools] of [
            ["headless", ["list_directory", "find_files", "search_code", "read_file", "write_file", "edit_file",
                "apply_patch", "bash", "git_status", "git_diff", "git_log", "git_show"]],
            ["file-search", ["list_directory", "find_files", "search_code", "read_file"]],
        ] as const) {
            const runtime = await files.start(scope);
            try {
                const goal = createGoal({
                    ...protocols,
                    id: scope, runId: "fixture-run", intent: "Inspect tool identity", profile: runtime.agentDefinition,
                });
                assert.equal(goal.definition.profile.id, "default");
                assert.deepEqual(resolveAuthorizedToolDefinitions(goal, runtime.toolRegistry).map(tool => tool.id), tools);
            } finally {
                await runtime.lifecycle.close();
            }
        }
    } finally {
        await rm(files.dir, { force: true, recursive: true });
    }
});

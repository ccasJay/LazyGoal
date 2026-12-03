import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import { SupervisorOwnership } from "../../../packages/storage/src/supervisor-ownership";
import { TriggerStore } from "../../../packages/storage/src/trigger-store";
import { createRuntimeComposition } from "../src/runtime/composition";
import { SupervisorWorkerProcess } from "../src/runtime/worker-process";
import {
    createWorkerProcessRegistration,
    listWorkerProcessRegistrations,
} from "../src/runtime/worker-process-registry";
import { additionalFolderRoots, isFolderMounted } from "../src/project-folders";
import { ProjectRegistry } from "../src/project-registry";

interface TestEnvironment {
    readonly root: string;
    readonly home: string;
    readonly alpha: string;
    readonly beta: string;
    readonly gamma: string;
    readonly env: NodeJS.ProcessEnv;
    readonly cleanup: () => Promise<void>;
}

/** 两个同项目目录与一个其他项目目录，各自含可区分的源文件。 */
async function createEnvironment(): Promise<TestEnvironment> {
    const root = await mkdtemp(join(tmpdir(), "lg-additional-roots-"));
    const home = join(root, "home");
    const profileDirectory = join(home, "agent-profiles");
    await mkdir(profileDirectory, { recursive: true });
    await writeFile(join(profileDirectory, "default.json"), JSON.stringify({
        schemaVersion: 1,
        id: "default",
        name: "Test",
        description: "Test",
        systemPrompt: "Additional root test.",
        instructions: ["Read only the requested file."],
        toolIds: ["read_file"],
    }));
    const created: Record<string, string> = {};
    for (const name of ["alpha", "beta", "gamma"]) {
        const directory = join(root, name);
        await mkdir(join(directory, "src"), { recursive: true });
        await writeFile(join(directory, "src", `${name}.ts`), `export const marker = "${name}";\n`);
        created[name] = await realpath(directory);
    }
    return {
        root,
        home,
        alpha: created.alpha!,
        beta: created.beta!,
        gamma: created.gamma!,
        env: {
            ...process.env,
            LAZYGOAL_HOME: home,
            LLM_PROVIDER: "openai-compatible",
            LLM_MODEL: "test-model",
            LLM_API_KEY: "test-key",
            LLM_BASE_URL: "http://127.0.0.1:9/v1",
            LLM_CONTEXT_WINDOW_TOKENS: "16000",
            LLM_MAX_OUTPUT_TOKENS: "4096",
            LLM_TOKENIZER_ENCODING: "cl100k_base",
        },
        cleanup: async () => { await rm(root, { recursive: true, force: true }); },
    };
}

test("登记表把同项目其他目录作为附加根，其他项目的目录不在其中", async () => {
    const environment = await createEnvironment();
    try {
        const registry = new ProjectRegistry(environment.env);
        const project = await registry.create("Two Folders");
        assert.equal(project.ok, true);
        if (!project.ok) return;
        const alpha = await registry.addFolder(project.project.projectId, environment.alpha);
        const beta = await registry.addFolder(project.project.projectId, environment.beta);
        assert.equal(alpha.ok && beta.ok, true);
        if (!alpha.ok || !beta.ok) return;
        await registry.setMainFolder(project.project.projectId, alpha.project.folders[0]!.folderId);

        const other = await registry.create("Other Project");
        assert.equal(other.ok, true);
        if (!other.ok) return;
        await registry.addFolder(other.project.projectId, environment.gamma);

        const registered = await registry.findById(project.project.projectId);
        assert.deepEqual(additionalFolderRoots(registered, environment.alpha), [environment.beta]);
        assert.equal(isFolderMounted(registered, environment.beta), true);
        assert.equal(isFolderMounted(registered, environment.gamma), false);
    } finally {
        await environment.cleanup();
    }
});

test("Supervisor 的工具注册同时覆盖执行根与附加根，并拒绝其他项目目录", async () => {
    const environment = await createEnvironment();
    const runtime = await createRuntimeComposition({
        cwd: environment.alpha,
        dataDirectory: join(environment.home, "project-data"),
        env: environment.env,
        additionalRoots: [environment.beta],
        allowUnconfiguredModels: true,
    });
    try {
        const registration = runtime.toolRegistry.get("read_file");
        assert.ok(registration !== undefined, "the default tool set registers read_file");
        const context = { goalId: "goal-roots", runId: "run-roots" };

        const insidePrimary = registration.prepare({ path: join(environment.alpha, "src", "alpha.ts") });
        assert.equal(insidePrimary.ok, true);
        if (!insidePrimary.ok) return;
        const primaryObservation = await insidePrimary.execute("action-alpha", context);
        assert.equal(primaryObservation.kind, "success");

        const insideAdditional = registration.prepare({ path: join(environment.beta, "src", "beta.ts") });
        assert.equal(insideAdditional.ok, true);
        if (!insideAdditional.ok) return;
        const additionalObservation = await insideAdditional.execute("action-beta", context);
        assert.equal(additionalObservation.kind, "success");

        // 其他项目的目录不在根集合内：工具在准备阶段就拒绝这个绝对路径。
        const otherProject = registration.prepare({ path: join(environment.gamma, "src", "gamma.ts") });
        assert.equal(otherProject.ok, false);
    } finally {
        await runtime.lifecycle.close();
        await environment.cleanup();
    }
});

test("Worker 进程按注册携带的附加根构造工具注册，并拒绝非法根", async () => {
    const environment = await createEnvironment();
    const dataDirectory = join(environment.home, "worker-data");
    const owner = new SupervisorOwnership(join(environment.home, "owner.db"));
    const triggers = new TriggerStore(join(environment.home, "triggers.db"));
    const goals = new JsonFileGoalStore(join(environment.home, "goals"));
    try {
        const registration = await createWorkerProcessRegistration(
            dataDirectory,
            "worker-roots",
            "generation-roots",
            { projectRoot: environment.alpha, executionRoot: environment.alpha },
            [environment.beta],
        );
        assert.deepEqual(registration.additionalRoots, [environment.beta]);
        const persisted = (await listWorkerProcessRegistrations(dataDirectory))
            .find((record) => record.workerId === "worker-roots");
        assert.deepEqual(persisted?.additionalRoots, [environment.beta]);

        const worker = await SupervisorWorkerProcess.start({
            workerId: registration.workerId,
            generation: registration.generation,
            cwd: registration.cwd,
            workspaceIdentityRoot: registration.workspaceIdentityRoot,
            dataDirectory,
            registration,
            env: environment.env,
            owner,
            triggers,
            goals,
        });
        try {
            const created = await worker.createGoal({ goalId: "worker-roots-goal", intent: "Inspect the project" });
            assert.equal(created.id, "worker-roots-goal");
        } finally {
            await worker.close();
        }

        // 相对根无法被工具沙箱接受：Worker 无法完成 Goal 创建，说明根确实进入了它的工具注册。
        const invalid = await createWorkerProcessRegistration(
            dataDirectory,
            "worker-invalid-roots",
            "generation-invalid",
            { projectRoot: environment.alpha, executionRoot: environment.alpha },
            ["relative/root"],
        );
        const invalidWorker = await SupervisorWorkerProcess.start({
            workerId: invalid.workerId,
            generation: invalid.generation,
            cwd: invalid.cwd,
            workspaceIdentityRoot: invalid.workspaceIdentityRoot,
            dataDirectory,
            registration: invalid,
            env: environment.env,
            owner,
            triggers,
            goals,
        });
        try {
            await assert.rejects(
                () => invalidWorker.createGoal({ goalId: "worker-invalid-goal", intent: "Inspect the project" }),
                /creation-failed/,
            );
        } finally {
            await invalidWorker.close();
        }
    } finally {
        triggers.close();
        await owner.close();
        await environment.cleanup();
    }
});

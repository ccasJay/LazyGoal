import test from "node:test";
import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { resolveLazyGoalHomePaths, resolveProjectHomePaths } from "../../../packages/config/src/index";
import { goalSnapshotPath } from "../../../packages/storage/src/goal-workspace-layout";
import { createDesktopHttpServer } from "../src/desktop-http";

const TOKEN = "goal-execution-directory-token";
const ORIGIN = "tauri://localhost";

interface TestEnvironment {
    readonly root: string;
    readonly home: string;
    readonly env: NodeJS.ProcessEnv;
    /** 按目录名创建可区分的源码与项目指令。 */
    readonly folder: (name: string, sourceName: string) => Promise<string>;
    readonly cleanup: () => Promise<void>;
}

/** 创建测试 Home 与两个可区分的项目目录；目录不含 Git 仓库，避免依赖本机 Git 配置。 */
async function createEnvironment(): Promise<TestEnvironment> {
    const root = await mkdtemp(join(tmpdir(), "lg-goal-execution-"));
    const home = join(root, "home");
    const profileDirectory = join(home, "agent-profiles");
    await mkdir(profileDirectory, { recursive: true });
    await writeFile(join(profileDirectory, "default.json"), JSON.stringify({
        schemaVersion: 1,
        id: "default",
        name: "Test",
        description: "Test",
        systemPrompt: "Execution directory test.",
        instructions: ["Do not run any work."],
        toolIds: [],
    }));
    return {
        root,
        home,
        env: {
            ...process.env,
            LAZYGOAL_HOME: home,
            LAZYGOAL_ALLOWED_ORIGINS: ORIGIN,
            LLM_PROVIDER: "openai-compatible",
            LLM_MODEL: "test-model",
            LLM_API_KEY: "test-key",
            LLM_BASE_URL: "http://127.0.0.1:9/v1",
            LLM_CONTEXT_WINDOW_TOKENS: "16000",
            LLM_MAX_OUTPUT_TOKENS: "4096",
            LLM_TOKENIZER_ENCODING: "cl100k_base",
        },
        folder: async (name, sourceName) => {
            const directory = join(root, name);
            await mkdir(join(directory, "src"), { recursive: true });
            await writeFile(join(directory, "AGENTS.md"), `# ${name} instructions\n`);
            await writeFile(join(directory, "src", `${sourceName}.ts`), `export const marker = "${name}";\n`);
            const resolved = await realpath(directory);
            return resolved;
        },
        cleanup: async () => { await rm(root, { recursive: true, force: true }); },
    };
}

interface TestResponse {
    readonly status: number;
    readonly body: Record<string, unknown>;
}

type TestClient = (path: string, init?: {
    readonly method?: string;
    readonly body?: unknown;
}) => Promise<TestResponse>;

function createClient(origin: string): TestClient {
    return async (path, init) => {
        const response = await fetch(`${origin}${path}`, {
            method: init?.method ?? "GET",
            headers: {
                authorization: `Bearer ${TOKEN}`,
                origin: ORIGIN,
                ...(init?.body === undefined ? {} : { "content-type": "application/json" }),
            },
            ...(init?.body === undefined ? {} : { body: JSON.stringify(init.body) }),
        });
        const text = await response.text();
        return { status: response.status, body: text.length === 0 ? {} : JSON.parse(text) as Record<string, unknown> };
    };
}

function readString(body: Record<string, unknown>, key: string): string {
    const value = body[key];
    assert.equal(typeof value, "string", `expected ${key} to be a string`);
    return value as string;
}

/** 项目数据目录；Goal 快照在其 `goals` 子目录下。 */
function projectDataDirectory(env: NodeJS.ProcessEnv, projectId: string): string {
    return resolveProjectHomePaths(resolveLazyGoalHomePaths(env), projectId).projectDirectory;
}

/** 创建项目、登记若干目录并指定主目录。 */
async function registerProject(
    request: TestClient,
    name: string,
    directories: readonly string[],
    mainIndex: number,
): Promise<{ readonly projectId: string; readonly folderIds: readonly string[] }> {
    const created = await request("/api/project-registry", { method: "POST", body: { name } });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const projectId = readString(created.body.project as Record<string, unknown>, "projectId");
    const folderIds: string[] = [];
    for (const directory of directories) {
        const added = await request(`/api/project-registry/${projectId}/folders`, {
            method: "POST",
            body: { directory },
        });
        assert.equal(added.status, 200, JSON.stringify(added.body));
        const folders = (added.body.project as { folders?: readonly Record<string, unknown>[] }).folders ?? [];
        folderIds.push(readString(folders.at(-1) ?? {}, "folderId"));
    }
    const updated = await request(`/api/project-registry/${projectId}/main-folder`, {
        method: "PUT",
        body: { folderId: folderIds[mainIndex] },
    });
    assert.equal(updated.status, 200, JSON.stringify(updated.body));
    return { projectId, folderIds };
}

/** 读取 Goal 快照里冻结的授权工作区。 */
async function readGoalWorkspace(
    env: NodeJS.ProcessEnv,
    projectId: string,
    goalId: string,
): Promise<{ readonly mode: string; readonly projectRoot: string; readonly executionRoot: string }> {
    const path = goalSnapshotPath(join(projectDataDirectory(env, projectId), "goals"), goalId);
    const snapshot = JSON.parse(await readFile(path, "utf8")) as {
        readonly definition?: {
            readonly triggerContext?: {
                readonly authorization?: {
                    readonly workspace?: { readonly mode: string; readonly projectRoot: string; readonly executionRoot: string };
                };
            };
        };
    };
    const workspace = snapshot.definition?.triggerContext?.authorization?.workspace;
    assert.ok(workspace !== undefined, "a created Goal stores its authorized workspace");
    return workspace;
}

async function createGoal(
    request: TestClient,
    projectId: string,
    goalId: string,
    intent: string,
): Promise<string> {
    const created = await request(`/api/projects/${projectId}/api/goals`, {
        method: "POST",
        body: { goalId, inputId: `create-${goalId}`, intent },
    });
    assert.equal(created.status, 202, JSON.stringify(created.body));
    assert.equal(created.body.goalId, goalId);
    return goalId;
}

async function isFileReadable(path: string): Promise<boolean> {
    try {
        await access(path);
        return true;
    } catch {
        return false;
    }
}

test("a new Goal starts from the registered main folder and keeps it when the main folder moves", {
    timeout: 120_000,
}, async () => {
    const environment = await createEnvironment();
    const alpha = await environment.folder("alpha", "alpha-source");
    const beta = await environment.folder("beta", "beta-source");
    const server = createDesktopHttpServer({
        token: TOKEN,
        env: environment.env,
        externalId: "goal-execution-directory-test",
    });
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);
        const { projectId, folderIds } = await registerProject(request, "Two Folders", [alpha, beta], 0);
        const opened = await request(`/api/project-registry/${projectId}/open`, { method: "POST" });
        assert.equal(opened.status, 200, JSON.stringify(opened.body));

        // R5：新建 Goal 的项目根与执行根都是登记表当时的主目录，而不是另一个已挂载目录。
        const alphaGoal = await createGoal(request, projectId, "alpha-goal", "Inspect the alpha folder");
        const alphaWorkspace = await readGoalWorkspace(environment.env, projectId, alphaGoal);
        assert.deepEqual(alphaWorkspace, {
            mode: "shared",
            projectRoot: resolve(alpha),
            executionRoot: resolve(alpha),
        });

        // R6：切换主目录后实例按新状态重开，新 Goal 从新主目录启动，旧 Goal 的快照不变。
        const switched = await request(`/api/project-registry/${projectId}/main-folder`, {
            method: "PUT",
            body: { folderId: folderIds[1] },
        });
        assert.equal(switched.status, 200, JSON.stringify(switched.body));
        assert.equal((switched.body.project as Record<string, unknown>).state, "opened");

        const betaGoal = await createGoal(request, projectId, "beta-goal", "Inspect the beta folder");
        const betaWorkspace = await readGoalWorkspace(environment.env, projectId, betaGoal);
        assert.deepEqual(betaWorkspace, {
            mode: "shared",
            projectRoot: resolve(beta),
            executionRoot: resolve(beta),
        });
        assert.deepEqual(await readGoalWorkspace(environment.env, projectId, alphaGoal), alphaWorkspace);

        // 列表投影按各自快照报告执行位置，不用当前主目录覆盖旧 Goal。
        const listed = await request(`/api/projects/${projectId}/api/goals`);
        assert.equal(listed.status, 200, JSON.stringify(listed.body));
        const entries = listed.body.goals as readonly Record<string, unknown>[];
        const executionOf = (goalId: string): Record<string, unknown> =>
            (entries.find((entry) => entry.goalId === goalId)?.execution ?? {}) as Record<string, unknown>;
        assert.deepEqual(executionOf(alphaGoal).workspace, {
            mode: "shared",
            root: resolve(alpha),
            projectRoot: resolve(alpha),
        });
        assert.deepEqual(executionOf(betaGoal).workspace, {
            mode: "shared",
            root: resolve(beta),
            projectRoot: resolve(beta),
        });

        // R7：移除旧 Goal 的项目目录后历史仍可读，续跑被拒绝并指出原路径。
        const removed = await request(`/api/project-registry/${projectId}/folders/${folderIds[0]}`, { method: "DELETE" });
        assert.equal(removed.status, 200, JSON.stringify(removed.body));
        assert.equal((removed.body.project as Record<string, unknown>).state, "opened");

        const detail = await request(`/api/projects/${projectId}/api/goals/${alphaGoal}`);
        assert.equal(detail.status, 200, JSON.stringify(detail.body));
        const trajectory = await request(`/api/projects/${projectId}/api/goals/${alphaGoal}/activity?limit=10`);
        assert.equal(trajectory.status, 200, JSON.stringify(trajectory.body));

        const runId = readString(detail.body.goal as Record<string, unknown>, "currentRunId");
        const rejected = await request(`/api/projects/${projectId}/api/goals/${alphaGoal}/inputs`, {
            method: "POST",
            body: { kind: "message", inputId: "continue-alpha", content: "Continue the alpha goal", runId },
        });
        assert.equal(rejected.status, 400, JSON.stringify(rejected.body));
        assert.deepEqual(rejected.body, {
            error: "goal_workspace_unmounted",
            directory: resolve(alpha),
        });

        // 控制命令入口对同一 Goal 的续跑输入给出一致的拒绝码。
        const control = await request(`/api/projects/${projectId}/api/control`, {
            method: "POST",
            body: {
                kind: "session_input",
                intentId: "continue-alpha-control",
                goalId: alphaGoal,
                input: { kind: "message", inputId: "continue-alpha-control", content: "Continue", runId },
            },
        });
        assert.equal(control.status, 400, JSON.stringify(control.body));
        assert.equal(control.body.status, "rejected");
        assert.equal(control.body.error, "goal_workspace_unmounted");

        // 重新挂载同一路径后门禁解除：请求进入既有受理判定，而不是继续报告未挂载。
        const readded = await request(`/api/project-registry/${projectId}/folders`, {
            method: "POST",
            body: { directory: alpha },
        });
        assert.equal(readded.status, 200, JSON.stringify(readded.body));
        const readmitted = await request(`/api/projects/${projectId}/api/goals/${alphaGoal}/inputs`, {
            method: "POST",
            body: { kind: "message", inputId: "continue-alpha-again", content: "Continue the alpha goal", runId },
        });
        assert.notEqual(readmitted.body.error, "goal_workspace_unmounted", JSON.stringify(readmitted.body));
    } finally {
        await server.close();
        await environment.cleanup();
    }
});

test("Goal architecture reads the recorded execution directory and reports a deleted one", {
    timeout: 120_000,
}, async () => {
    const environment = await createEnvironment();
    const alpha = await environment.folder("alpha", "alpha-source");
    const beta = await environment.folder("beta", "beta-source");
    const server = createDesktopHttpServer({
        token: TOKEN,
        env: environment.env,
        externalId: "goal-architecture-test",
    });
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);
        const { projectId, folderIds } = await registerProject(request, "Architecture Folders", [alpha, beta], 1);
        const opened = await request(`/api/project-registry/${projectId}/open`, { method: "POST" });
        assert.equal(opened.status, 200, JSON.stringify(opened.body));

        // beta 有两个互相引用的源文件，便于区分扫描根与引用预览。
        await writeFile(
            join(beta, "src", "beta-consumer.ts"),
            'import { marker } from "./beta-source";\nexport const consumed = marker;\n',
        );

        // Goal 在执行目录 beta 创建，随后主目录切到 alpha。
        const goalId = await createGoal(request, projectId, "beta-goal", "Inspect the beta folder");
        const switched = await request(`/api/project-registry/${projectId}/main-folder`, {
            method: "PUT",
            body: { folderId: folderIds[0] },
        });
        assert.equal(switched.status, 200, JSON.stringify(switched.body));

        const architecture = await request(`/api/projects/${projectId}/api/goals/${goalId}/architecture`);
        assert.equal(architecture.status, 200, JSON.stringify(architecture.body));
        const files = architecture.body.files as readonly Record<string, unknown>[];
        assert.deepEqual(files.map((file) => file.path), ["src/beta-consumer.ts", "src/beta-source.ts"]);

        const projectArchitecture = await request(`/api/projects/${projectId}/api/project/architecture`);
        assert.equal(projectArchitecture.status, 200, JSON.stringify(projectArchitecture.body));
        assert.deepEqual(
            (projectArchitecture.body.files as readonly Record<string, unknown>[]).map((file) => file.path),
            ["src/alpha-source.ts"],
        );

        const revision = await request(`/api/projects/${projectId}/api/goals/${goalId}/architecture/source-revision`);
        assert.equal(revision.status, 200, JSON.stringify(revision.body));
        assert.equal(typeof revision.body.sourceRevision, "string");

        const reference = await request(
            `/api/projects/${projectId}/api/goals/${goalId}/architecture/reference?from=src%2Fbeta-consumer.ts&to=src%2Fbeta-source.ts`,
        );
        assert.equal(reference.status, 200, JSON.stringify(reference.body));
        assert.equal(reference.body.referenceLine, 1);
        assert.equal((reference.body.lines as readonly string[])[0], 'import { marker } from "./beta-source";');

        const metricsScope = await request(`/api/projects/${projectId}/api/goals/${goalId}/architecture/metrics/refresh`, {
            method: "POST",
            body: { scope: "packages/nonexistent" },
        });
        assert.equal(metricsScope.status, 400, JSON.stringify(metricsScope.body));
        assert.deepEqual(metricsScope.body, { error: "metrics_scope_invalid" });

        // R9：执行目录被删除后报告原位置，不退化为项目根。
        await rm(beta, { recursive: true, force: true });
        assert.equal(await isFileReadable(beta), false);
        const missing = await request(`/api/projects/${projectId}/api/goals/${goalId}/architecture`);
        assert.equal(missing.status, 503, JSON.stringify(missing.body));
        assert.deepEqual(missing.body, {
            error: "architecture_source_missing",
            directory: resolve(beta),
        });

        const missingRevision = await request(`/api/projects/${projectId}/api/goals/${goalId}/architecture/source-revision`);
        assert.equal(missingRevision.status, 503, JSON.stringify(missingRevision.body));
        assert.deepEqual(missingRevision.body, {
            error: "architecture_source_missing",
            directory: resolve(beta),
        });

        const missingRefresh = await request(
            `/api/projects/${projectId}/api/goals/${goalId}/architecture/metrics/refresh`,
            { method: "POST", body: { scope: "packages/nonexistent" } },
        );
        assert.equal(missingRefresh.status, 503, JSON.stringify(missingRefresh.body));
        assert.deepEqual(missingRefresh.body, {
            error: "architecture_source_missing",
            directory: resolve(beta),
        });

        // 历史仍可读。
        const detail = await request(`/api/projects/${projectId}/api/goals/${goalId}`);
        assert.equal(detail.status, 200, JSON.stringify(detail.body));
    } finally {
        await server.close();
        await environment.cleanup();
    }
});

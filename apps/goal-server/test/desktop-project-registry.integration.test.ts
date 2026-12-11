import test from "node:test";
import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { resolveLazyGoalHomePaths, resolveProjectHomePaths } from "../../../packages/config/src/index";
import { createDesktopHttpServer } from "../src/desktop-http";

const execFile = promisify(execFileCallback);

const TOKEN = "desktop-project-registry-token";
const ORIGIN = "tauri://localhost";

interface TestEnvironment {
    readonly root: string;
    readonly home: string;
    readonly projectA: string;
    readonly projectB: string;
    readonly env: NodeJS.ProcessEnv;
    readonly cleanup: () => Promise<void>;
}

async function createEnvironment(): Promise<TestEnvironment> {
    const root = await mkdtemp(join(tmpdir(), "lg-desktop-project-registry-"));
    const home = join(root, "home");
    const profileDirectory = join(home, "agent-profiles");
    const projectA = join(root, "project-a");
    const projectB = join(root, "project-b");
    await Promise.all([
        mkdir(projectA, { recursive: true }),
        mkdir(projectB, { recursive: true }),
        mkdir(profileDirectory, { recursive: true }),
    ]);
    await writeFile(join(profileDirectory, "default.json"), JSON.stringify({
        schemaVersion: 1,
        id: "default",
        name: "Test",
        description: "Test",
        systemPrompt: "Project registry test.",
        instructions: ["Do not run any work."],
        toolIds: [],
    }));
    const env: NodeJS.ProcessEnv = {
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
    };
    return {
        root,
        home,
        projectA,
        projectB,
        env,
        cleanup: async () => { await rm(root, { recursive: true, force: true }); },
    };
}

type TestClient = (path: string, init?: {
    readonly method?: string;
    readonly body?: unknown;
}) => Promise<{ readonly status: number; readonly body: Record<string, unknown> }>;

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
        return {
            status: response.status,
            body: text.length === 0 ? {} : JSON.parse(text) as Record<string, unknown>,
        };
    };
}

/** 启动一个桌面服务并交给回调；结束时关闭服务，等价于宿主重启后的下一次启动。 */
async function withServer(
    env: NodeJS.ProcessEnv,
    run: (request: TestClient) => Promise<void>,
): Promise<void> {
    const server = createDesktopHttpServer({ token: TOKEN, env, externalId: "desktop-registry-test" });
    try {
        const address = await server.start(0);
        await run(createClient(address.origin));
    } finally {
        await server.close();
    }
}

function readProjects(body: Record<string, unknown>): readonly Record<string, unknown>[] {
    const projects = body.projects;
    assert.ok(Array.isArray(projects), `expected projects array: ${JSON.stringify(body)}`);
    return projects as readonly Record<string, unknown>[];
}

function readProject(body: Record<string, unknown>): Record<string, unknown> {
    const project = body.project;
    assert.ok(typeof project === "object" && project !== null, `expected project: ${JSON.stringify(body)}`);
    return project as Record<string, unknown>;
}

function readString(body: Record<string, unknown>, key: string): string {
    const value = body[key];
    assert.equal(typeof value, "string", `expected ${key} to be a string in ${JSON.stringify(body)}`);
    return value as string;
}

function readFolders(project: Record<string, unknown>): readonly Record<string, unknown>[] {
    const folders = project.folders;
    assert.ok(Array.isArray(folders), `expected folders array: ${JSON.stringify(project)}`);
    return folders as readonly Record<string, unknown>[];
}

/** 读取登记表中的第一个项目及其状态。 */
async function readFirstProject(request: TestClient): Promise<Record<string, unknown>> {
    const [project] = readProjects((await request("/api/project-registry")).body);
    assert.ok(project !== undefined, "expected one registered project");
    return project;
}

function folderIdOf(project: Record<string, unknown>, path: string): string {
    const folder = readFolders(project).find((candidate) => candidate.path === path);
    assert.ok(folder !== undefined, `expected a folder at ${path}: ${JSON.stringify(project)}`);
    return readString(folder, "folderId");
}

/** 创建项目并返回其稳定标识。 */
async function createProject(request: TestClient, name: string): Promise<string> {
    const created = await request("/api/project-registry", { method: "POST", body: { name } });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    return readString(readProject(created.body), "projectId");
}

/** 创建项目、登记一个目录并把它设为主目录。 */
async function registerProject(request: TestClient, name: string, directory: string): Promise<string> {
    const projectId = await createProject(request, name);
    const added = await request(`/api/project-registry/${projectId}/folders`, {
        method: "POST",
        body: { directory },
    });
    assert.equal(added.status, 200, JSON.stringify(added.body));
    const folderId = folderIdOf(readProject(added.body), await realpath(directory));

    const updated = await request(`/api/project-registry/${projectId}/main-folder`, {
        method: "PUT",
        body: { folderId },
    });
    assert.equal(updated.status, 200, JSON.stringify(updated.body));
    assert.equal(readProject(updated.body).mainFolderId, folderId);
    return projectId;
}

test("两个没有目录的项目在重新读取登记表后保持标识与名称", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    try {
        const created: { projectId: string; name: string }[] = [];
        await withServer(environment.env, async (request) => {
            for (const name of ["Desktop Suite", "Backend"]) {
                const response = await request("/api/project-registry", { method: "POST", body: { name } });
                assert.equal(response.status, 200, JSON.stringify(response.body));
                const project = readProject(response.body);
                assert.equal(project.mainFolderId, null);
                assert.deepEqual(readFolders(project), []);
                created.push({ projectId: readString(project, "projectId"), name });
            }
        });

        const stored = JSON.parse(await readFile(join(environment.home, "projects.json"), "utf8")) as {
            readonly schemaVersion: number;
            readonly projects: readonly { readonly projectId: string; readonly name: string }[];
        };
        assert.equal(stored.schemaVersion, 2);
        assert.deepEqual(
            stored.projects.map((project) => ({ projectId: project.projectId, name: project.name })),
            created,
        );

        await withServer(environment.env, async (request) => {
            const projects = readProjects((await request("/api/project-registry")).body);
            assert.deepEqual(
                projects.map((project) => ({ projectId: project.projectId, name: project.name })),
                created,
            );
            for (const project of projects) {
                assert.equal(project.state, "unavailable");
                assert.equal(project.error, "project_main_folder_required");
            }

            const opened = await request(`/api/project-registry/${created[0]?.projectId ?? ""}/open`, {
                method: "POST",
            });
            assert.equal(opened.status, 409, JSON.stringify(opened.body));
            assert.equal(opened.body.error, "project_main_folder_required");
        });
    } finally {
        await environment.cleanup();
    }
});

test("同一个 Git 仓库的两个子目录登记为同一项目的两个目录", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    try {
        const repository = join(environment.root, "repository");
        const firstSubdirectory = join(repository, "apps", "runtime");
        const secondSubdirectory = join(repository, "apps", "browser");
        await Promise.all([
            mkdir(firstSubdirectory, { recursive: true }),
            mkdir(secondSubdirectory, { recursive: true }),
        ]);
        await execFile("git", ["-C", repository, "init", "-q"]);
        const expectedPaths = [await realpath(firstSubdirectory), await realpath(secondSubdirectory)];

        let projectId = "";
        await withServer(environment.env, async (request) => {
            projectId = await createProject(request, "Desktop Suite");
            for (const directory of [firstSubdirectory, secondSubdirectory]) {
                const added = await request(`/api/project-registry/${projectId}/folders`, {
                    method: "POST",
                    body: { directory },
                });
                assert.equal(added.status, 200, JSON.stringify(added.body));
            }

            const folders = readFolders(await readFirstProject(request));
            assert.equal(folders.length, 2);
            assert.deepEqual(folders.map((folder) => folder.path), expectedPaths);
            for (const folder of folders) {
                assert.equal(folder.missing, false);
                // 两个子目录共用同一个 Git 仓库，但各自有独立的目录标识与分支。
                assert.equal(typeof folder.branch, "string");
            }
        });

        // 重启后重新读取登记表：两个子目录各自保留，没有被折叠成同一个工作区身份。
        await withServer(environment.env, async (request) => {
            const project = await readFirstProject(request);
            assert.equal(project.projectId, projectId);
            assert.deepEqual(readFolders(project).map((folder) => folder.path), expectedPaths);
        });
    } finally {
        await environment.cleanup();
    }
});

test("登记表在宿主重启后仍能读取，重复添加同一目录只保留一条", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    try {
        const realProjectA = await realpath(environment.projectA);
        let projectId = "";
        await withServer(environment.env, async (request) => {
            projectId = await createProject(request, "Project A");
            for (let attempt = 0; attempt < 2; attempt++) {
                const added = await request(`/api/project-registry/${projectId}/folders`, {
                    method: "POST",
                    body: { directory: environment.projectA },
                });
                assert.equal(added.status, 200, JSON.stringify(added.body));
                assert.equal(readFolders(readProject(added.body)).length, 1);
            }

            const projects = readProjects((await request("/api/project-registry")).body);
            assert.equal(projects.length, 1);
            assert.equal(projects[0]?.state, "closed");
            assert.equal(projects[0]?.mainFolderId, folderIdOf(projects[0] ?? {}, realProjectA));
            assert.equal(readFolders(projects[0] ?? {})[0]?.path, realProjectA);
        });

        const stored = JSON.parse(await readFile(join(environment.home, "projects.json"), "utf8")) as {
            readonly projects: readonly { readonly projectId: string; readonly folders: readonly unknown[] }[];
        };
        assert.deepEqual(stored.projects.map((project) => project.projectId), [projectId]);
        assert.equal(stored.projects[0]?.folders.length, 1);

        await withServer(environment.env, async (request) => {
            const folderId = folderIdOf(await readFirstProject(request), realProjectA);
            const updated = await request(`/api/project-registry/${projectId}/main-folder`, {
                method: "PUT",
                body: { folderId },
            });
            assert.equal(updated.status, 200, JSON.stringify(updated.body));

            const opened = await request(`/api/project-registry/${projectId}/open`, { method: "POST" });
            assert.equal(opened.status, 200, JSON.stringify(opened.body));
            assert.equal(opened.body.projectId, projectId);
            assert.equal(opened.body.name, "Project A");
            assert.equal(opened.body.mainFolderRoot, realProjectA);

            assert.equal((await readFirstProject(request)).state, "opened");
            assert.deepEqual(readProjects((await request("/api/projects")).body), [{
                projectId,
                name: "Project A",
                mainFolderRoot: realProjectA,
            }]);

            const closed = await request(`/api/projects/${projectId}`, { method: "DELETE" });
            assert.equal(closed.status, 204);
            assert.equal((await readFirstProject(request)).state, "closed");
            assert.deepEqual(readProjects((await request("/api/projects")).body), []);
        });
    } finally {
        await environment.cleanup();
    }
});

test("目录缺失时保留登记项并报告原因", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    try {
        let projectId = "";
        await withServer(environment.env, async (request) => {
            projectId = await registerProject(request, "Project A", environment.projectA);
        });

        await rm(environment.projectA, { recursive: true, force: true });

        await withServer(environment.env, async (request) => {
            const projects = readProjects((await request("/api/project-registry")).body);
            assert.equal(projects.length, 1);
            assert.equal(projects[0]?.state, "unavailable");
            assert.equal(projects[0]?.error, "directory_missing");
            assert.equal(readFolders(projects[0] ?? {})[0]?.missing, true);
            assert.equal(readFolders(projects[0] ?? {})[0]?.branch, null);

            const opened = await request(`/api/project-registry/${projectId}/open`, { method: "POST" });
            assert.equal(opened.status, 400);
            assert.equal(opened.body.error, "project_not_found");
        });
    } finally {
        await environment.cleanup();
    }
});

test("并发创建项目与重复添加同一目录都不会产生重复条目", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    try {
        await withServer(environment.env, async (request) => {
            const created = await Promise.all([
                request("/api/project-registry", { method: "POST", body: { name: "Desktop Suite" } }),
                request("/api/project-registry", { method: "POST", body: { name: "Backend" } }),
            ]);
            for (const response of created) {
                assert.equal(response.status, 200, JSON.stringify(response.body));
            }
            const projects = readProjects((await request("/api/project-registry")).body);
            assert.deepEqual(projects.map((project) => project.name), ["Desktop Suite", "Backend"]);

            const projectId = readString(projects[0] ?? {}, "projectId");
            const added = await Promise.all([
                request(`/api/project-registry/${projectId}/folders`, {
                    method: "POST",
                    body: { directory: environment.projectA },
                }),
                request(`/api/project-registry/${projectId}/folders`, {
                    method: "POST",
                    body: { directory: environment.projectA },
                }),
                request(`/api/project-registry/${projectId}/folders`, {
                    method: "POST",
                    body: { directory: environment.projectA },
                }),
            ]);
            for (const response of added) {
                assert.equal(response.status, 200, JSON.stringify(response.body));
            }
            const additions = added.map(response => response.body.folderAddition as { folderId: string; added: boolean });
            assert.deepEqual(additions.map(receipt => receipt.added).sort(), [false, false, true]);
            assert.equal(new Set(additions.map(receipt => receipt.folderId)).size, 1);
            assert.equal(readFolders(await readFirstProject(request)).length, 1);
        });
    } finally {
        await environment.cleanup();
    }
});

test("打开失败的项目保留在侧栏，另一个项目仍可打开", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    try {
        await withServer(environment.env, async (request) => {
            const projectA = await registerProject(request, "Project A", environment.projectA);
            const projectB = await registerProject(request, "Project B", environment.projectB);

            const projectPaths = resolveProjectHomePaths(resolveLazyGoalHomePaths(environment.env), projectA);
            await mkdir(projectPaths.projectDirectory, { recursive: true });
            await writeFile(
                projectPaths.manifestFile,
                JSON.stringify({ schemaVersion: 1, projectId: "another-project" }),
            );

            const failed = await request(`/api/project-registry/${projectA}/open`, { method: "POST" });
            assert.equal(failed.status, 500, JSON.stringify(failed.body));
            assert.equal(failed.body.error, "project_open_failed");

            const projects = readProjects((await request("/api/project-registry")).body);
            assert.equal(projects.length, 2);
            assert.equal(projects[0]?.state, "failed");
            assert.equal(projects[0]?.error, "project_open_failed");

            const opened = await request(`/api/project-registry/${projectB}/open`, { method: "POST" });
            assert.equal(opened.status, 200, JSON.stringify(opened.body));
            assert.equal(readProjects((await request("/api/project-registry")).body)[1]?.state, "opened");
        });
    } finally {
        await environment.cleanup();
    }
});

test("未登记的标识返回 404，目录不存在返回 400，登记表损坏返回 500", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    try {
        await withServer(environment.env, async (request) => {
            const missing = await request("/api/project-registry/missing-project/open", { method: "POST" });
            assert.equal(missing.status, 404);
            assert.equal(missing.body.error, "project_not_registered");

            const missingFolder = await request("/api/project-registry/missing-project/folders/missing-folder", {
                method: "DELETE",
            });
            assert.equal(missingFolder.status, 404);
            assert.equal(missingFolder.body.error, "project_not_registered");

            const projectId = await createProject(request, "Project A");
            const absentDirectory = await request(`/api/project-registry/${projectId}/folders`, {
                method: "POST",
                body: { directory: join(environment.root, "missing-directory") },
            });
            assert.equal(absentDirectory.status, 400);
            assert.equal(absentDirectory.body.error, "project_not_found");

            const invalidName = await request("/api/project-registry", { method: "POST", body: { name: "   " } });
            assert.equal(invalidName.status, 400);
            assert.equal(invalidName.body.error, "invalid_project_request");

            const unknownFolder = await request(`/api/project-registry/${projectId}/folders/missing-folder`, {
                method: "DELETE",
            });
            assert.equal(unknownFolder.status, 404);
            assert.equal(unknownFolder.body.error, "project_folder_not_found");
        });

        await writeFile(join(environment.home, "projects.json"), "{ not json");

        await withServer(environment.env, async (request) => {
            const listed = await request("/api/project-registry");
            assert.equal(listed.status, 500);
            assert.equal(listed.body.error, "project_registry_invalid");

            const created = await request("/api/project-registry", { method: "POST", body: { name: "Project A" } });
            assert.equal(created.status, 500);
            assert.equal(created.body.error, "project_registry_invalid");

            const projects = await request("/api/projects");
            assert.equal(projects.status, 500);
            assert.equal(projects.body.error, "project_registry_invalid");
        });
    } finally {
        await environment.cleanup();
    }
});

test("移除主目录后项目回到没有主目录的状态", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    try {
        const realProjectA = await realpath(environment.projectA);
        const realProjectB = await realpath(environment.projectB);
        await withServer(environment.env, async (request) => {
            const projectId = await registerProject(request, "Desktop Suite", environment.projectA);
            const secondFolder = await request(`/api/project-registry/${projectId}/folders`, {
                method: "POST",
                body: { directory: environment.projectB },
            });
            assert.equal(secondFolder.status, 200, JSON.stringify(secondFolder.body));

            const removed = await request(
                `/api/project-registry/${projectId}/folders/${folderIdOf(await readFirstProject(request), realProjectA)}`,
                { method: "DELETE" },
            );
            assert.equal(removed.status, 200, JSON.stringify(removed.body));
            const project = readProject(removed.body);
            assert.equal(project.mainFolderId, null);
            assert.deepEqual(readFolders(project).map((folder) => folder.path), [realProjectB]);

            const opened = await request(`/api/project-registry/${projectId}/open`, { method: "POST" });
            assert.equal(opened.status, 409, JSON.stringify(opened.body));
            assert.equal(opened.body.error, "project_main_folder_required");
        });
    } finally {
        await environment.cleanup();
    }
});

test("从目录创建只写入完整的主目录登记；非法目录不创建空项目", async () => {
    const environment = await createEnvironment();
    try {
        await withServer(environment.env, async request => {
            const create = (directory: unknown) => request("/api/project-registry", { method: "POST",
                body: { name: "My work", directory } });
            for (const invalid of [null, "", "relative", join(environment.root, "missing")]) {
                const bad = await create(invalid);
                assert.ok(bad.status >= 400, JSON.stringify(bad.body));
            }
            assert.deepEqual(readProjects((await request("/api/project-registry")).body), []);
            const created = await create(environment.projectA);
            assert.equal(created.status, 200, JSON.stringify(created.body));
            const project = readProject(created.body);
            const main = folderIdOf(project, await realpath(environment.projectA));
            assert.equal(project.mainFolderId, main);
            assert.equal(project.state, "closed");
            const added = await request(`/api/project-registry/${project.projectId}/folders`, {
                method: "POST", body: { directory: environment.projectB },
            });
            assert.equal(readProject(added.body).mainFolderId, main);
            const named = await createProject(request, "Advanced");
            const first = await request(`/api/project-registry/${named}/folders`, { method: "POST", body: { directory: environment.projectA } });
            assert.equal(readProject(first.body).mainFolderId, folderIdOf(readProject(first.body), await realpath(environment.projectA)));
        });
    } finally { await environment.cleanup(); }
});

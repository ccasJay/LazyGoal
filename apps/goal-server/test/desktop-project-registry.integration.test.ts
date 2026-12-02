import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createDesktopHttpServer } from "../src/desktop-http";
import { resolveLocalProjectIdentity } from "../src/project-instance";

const TOKEN = "desktop-project-registry-token";
const ORIGIN = "tauri://localhost";

interface TestProject {
    readonly directory: string;
    readonly workspaceId: string;
}

interface TestEnvironment {
    readonly home: string;
    readonly projectA: TestProject;
    readonly projectB: TestProject;
    readonly env: NodeJS.ProcessEnv;
    readonly cleanup: () => Promise<void>;
}

async function createProject(root: string, name: string, env: NodeJS.ProcessEnv): Promise<TestProject> {
    const directory = join(root, name);
    await mkdir(directory, { recursive: true });
    const identity = await resolveLocalProjectIdentity(directory, env);
    return { directory: identity.workspaceRoot, workspaceId: identity.workspaceId };
}

async function createEnvironment(): Promise<TestEnvironment> {
    const root = await mkdtemp(join(tmpdir(), "lg-desktop-project-registry-"));
    const home = join(root, "home");
    const profileDirectory = join(home, "agent-profiles");
    await mkdir(profileDirectory, { recursive: true });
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
        home,
        projectA: await createProject(root, "project-a", env),
        projectB: await createProject(root, "project-b", env),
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

test("登记表在宿主重启后仍能读取，重复添加同一目录只保留一条", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    try {
        await withServer(environment.env, async (request) => {
            const first = await request("/api/project-registry", {
                method: "POST",
                body: { directory: environment.projectA.directory },
            });
            assert.equal(first.status, 200, JSON.stringify(first.body));

            const duplicate = await request("/api/project-registry", {
                method: "POST",
                body: { directory: environment.projectA.directory },
            });
            assert.equal(duplicate.status, 200, JSON.stringify(duplicate.body));

            const listed = await request("/api/project-registry");
            assert.equal(listed.status, 200);
            const projects = readProjects(listed.body);
            assert.equal(projects.length, 1);
            assert.equal(projects[0]?.workspaceId, environment.projectA.workspaceId);
            assert.equal(projects[0]?.workspaceRoot, environment.projectA.directory);
            assert.equal(projects[0]?.state, "closed");
        });

        const registryFile = join(environment.home, "projects.json");
        const stored = JSON.parse(await readFile(registryFile, "utf8")) as {
            readonly projects: readonly { readonly workspaceId: string }[];
        };
        assert.deepEqual(stored.projects.map((project) => project.workspaceId), [environment.projectA.workspaceId]);

        await withServer(environment.env, async (request) => {
            const listed = await request("/api/project-registry");
            assert.equal(listed.status, 200);
            assert.equal(readProjects(listed.body).length, 1);

            const opened = await request(`/api/project-registry/${environment.projectA.workspaceId}/open`, {
                method: "POST",
            });
            assert.equal(opened.status, 200, JSON.stringify(opened.body));

            const afterOpen = readProjects((await request("/api/project-registry")).body);
            assert.equal(afterOpen[0]?.state, "opened");

            const closed = await request(`/api/projects/${environment.projectA.workspaceId}`, { method: "DELETE" });
            assert.equal(closed.status, 204);
            const afterClose = readProjects((await request("/api/project-registry")).body);
            assert.equal(afterClose.length, 1);
            assert.equal(afterClose[0]?.state, "closed");
        });
    } finally {
        await environment.cleanup();
    }
});

test("目录缺失时保留登记项并报告原因", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    try {
        await withServer(environment.env, async (request) => {
            const added = await request("/api/project-registry", {
                method: "POST",
                body: { directory: environment.projectA.directory },
            });
            assert.equal(added.status, 200, JSON.stringify(added.body));
        });

        await rm(environment.projectA.directory, { recursive: true, force: true });

        await withServer(environment.env, async (request) => {
            const projects = readProjects((await request("/api/project-registry")).body);
            assert.equal(projects.length, 1);
            assert.equal(projects[0]?.state, "unavailable");
            assert.equal(projects[0]?.error, "directory_missing");

            const opened = await request(`/api/project-registry/${environment.projectA.workspaceId}/open`, {
                method: "POST",
            });
            assert.equal(opened.status, 400);
            assert.equal(opened.body.error, "project_not_found");
        });
    } finally {
        await environment.cleanup();
    }
});

test("并发添加不同目录各自登记，同一目录只登记一次", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    try {
        await withServer(environment.env, async (request) => {
            const responses = await Promise.all([
                request("/api/project-registry", { method: "POST", body: { directory: environment.projectA.directory } }),
                request("/api/project-registry", { method: "POST", body: { directory: environment.projectA.directory } }),
                request("/api/project-registry", { method: "POST", body: { directory: environment.projectB.directory } }),
                request("/api/project-registry", { method: "POST", body: { directory: environment.projectB.directory } }),
            ]);
            for (const response of responses) {
                assert.equal(response.status, 200, JSON.stringify(response.body));
            }

            const projects = readProjects((await request("/api/project-registry")).body);
            assert.deepEqual(
                projects.map((project) => project.workspaceId).sort(),
                [environment.projectA.workspaceId, environment.projectB.workspaceId].sort(),
            );
        });
    } finally {
        await environment.cleanup();
    }
});

test("打开失败的项目保留在侧栏，另一个项目仍可打开", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    try {
        const brokenDataDirectory = join(environment.home, "workspaces", environment.projectA.workspaceId);
        await mkdir(brokenDataDirectory, { recursive: true });
        await writeFile(
            join(brokenDataDirectory, "workspace.json"),
            JSON.stringify({ schemaVersion: 1, workspaceRoot: environment.projectB.directory }),
        );

        await withServer(environment.env, async (request) => {
            for (const project of [environment.projectA, environment.projectB]) {
                const added = await request("/api/project-registry", {
                    method: "POST",
                    body: { directory: project.directory },
                });
                assert.equal(added.status, 200, JSON.stringify(added.body));
            }

            const failed = await request(`/api/project-registry/${environment.projectA.workspaceId}/open`, {
                method: "POST",
            });
            assert.equal(failed.status, 500, JSON.stringify(failed.body));
            assert.equal(failed.body.error, "project_open_failed");

            const projects = readProjects((await request("/api/project-registry")).body);
            assert.equal(projects.length, 2);
            assert.equal(projects[0]?.state, "failed");
            assert.equal(projects[0]?.error, "project_open_failed");

            const opened = await request(`/api/project-registry/${environment.projectB.workspaceId}/open`, {
                method: "POST",
            });
            assert.equal(opened.status, 200, JSON.stringify(opened.body));
            const afterOpen = readProjects((await request("/api/project-registry")).body);
            assert.equal(afterOpen[1]?.state, "opened");
        });
    } finally {
        await environment.cleanup();
    }
});

test("未登记的标识返回 404，登记表损坏返回 500", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    try {
        await withServer(environment.env, async (request) => {
            const missing = await request(`/api/project-registry/${"0".repeat(64)}/open`, { method: "POST" });
            assert.equal(missing.status, 404);
            assert.equal(missing.body.error, "project_not_registered");
        });

        await writeFile(join(environment.home, "projects.json"), "{ not json");

        await withServer(environment.env, async (request) => {
            const listed = await request("/api/project-registry");
            assert.equal(listed.status, 500);
            assert.equal(listed.body.error, "project_registry_invalid");

            const added = await request("/api/project-registry", {
                method: "POST",
                body: { directory: environment.projectA.directory },
            });
            assert.equal(added.status, 500);
            assert.equal(added.body.error, "project_registry_invalid");
        });
    } finally {
        await environment.cleanup();
    }
});

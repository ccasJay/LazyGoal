import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { writeCrapSnapshot } from "../../../packages/browser/src/archviewer/crap-snapshot";
import { createDesktopHttpServer } from "../src/desktop-http";
import { resolveLocalProjectIdentity } from "../src/project-instance";

const TOKEN = "desktop-project-routes-token";
const ORIGIN = "tauri://localhost";
const ATTACKER_ORIGIN = "https://attacker.example";

interface TestEnvironment {
    readonly root: string;
    readonly project: string;
    readonly env: NodeJS.ProcessEnv;
    readonly cleanup: () => Promise<void>;
}

async function createEnvironment(): Promise<TestEnvironment> {
    const root = await mkdtemp(join(tmpdir(), "lg-desktop-read-routes-"));
    const project = join(root, "project");
    const home = join(root, "home");
    const profileDirectory = join(home, "agent-profiles");
    await Promise.all([
        mkdir(project, { recursive: true }),
        mkdir(profileDirectory, { recursive: true }),
    ]);
    await writeFile(join(profileDirectory, "default.json"), JSON.stringify({
        schemaVersion: 1,
        id: "default",
        name: "Test",
        description: "Test",
        systemPrompt: "Read-only route test.",
        instructions: ["Do not run any work."],
        toolIds: [],
    }));
    return {
        root,
        project,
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
        cleanup: async () => { await rm(root, { recursive: true, force: true }); },
    };
}

interface TestResponse {
    readonly status: number;
    readonly headers: Headers;
    readonly body: Record<string, unknown>;
}

type TestClient = (path: string, init?: {
    readonly method?: string;
    readonly body?: unknown;
    readonly origin?: string;
}) => Promise<TestResponse>;

function createClient(origin: string): TestClient {
    return async (path, init) => {
        const response = await fetch(`${origin}${path}`, {
            method: init?.method ?? "GET",
            headers: {
                authorization: `Bearer ${TOKEN}`,
                origin: init?.origin ?? ORIGIN,
                ...(init?.body === undefined ? {} : { "content-type": "application/json" }),
            },
            ...(init?.body === undefined ? {} : { body: JSON.stringify(init.body) }),
        });
        const text = await response.text();
        let body: Record<string, unknown> = {};
        if (text.length > 0) {
            try {
                body = JSON.parse(text) as Record<string, unknown>;
            } catch {
                body = { text };
            }
        }
        return { status: response.status, headers: response.headers, body };
    };
}

function readString(body: Record<string, unknown>, key: string): string {
    const value = body[key];
    assert.equal(typeof value, "string", `expected ${key} to be a string`);
    return value as string;
}

test("an opened project exposes every read-only route family", {
    timeout: 120_000,
}, async () => {
    const environment = await createEnvironment();
    const server = createDesktopHttpServer({
        token: TOKEN,
        env: environment.env,
        externalId: "desktop-read-routes-test",
    });
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);

        const unauthorized = await fetch(`${address.origin}/api/projects`, {
            headers: { origin: ORIGIN },
        });
        assert.equal(unauthorized.status, 401);
        assert.equal(unauthorized.headers.get("access-control-allow-origin"), ORIGIN);

        const opened = await request("/api/projects", {
            method: "POST",
            body: { directory: environment.project },
        });
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const workspaceId = readString(opened.body, "workspaceId");
        const base = `/api/projects/${workspaceId}`;

        const listed = await request("/api/projects");
        assert.equal(listed.status, 200, JSON.stringify(listed.body));
        assert.ok(Array.isArray(listed.body.projects));

        const workspace = await request(`${base}/api/project/workspace`);
        assert.equal(workspace.status, 200, JSON.stringify(workspace.body));
        assert.equal(workspace.headers.get("access-control-allow-origin"), ORIGIN);
        assert.equal(workspace.headers.get("vary"), "Origin");
        assert.equal(typeof workspace.body.workspaceRoot, "string");

        await mkdir(join(environment.project, "packages", "runtime", "src"), { recursive: true });
        await writeFile(join(environment.project, "packages", "runtime", "src", "value.ts"), "export const value = 1;\n");
        const identity = await resolveLocalProjectIdentity(environment.project, environment.env);
        await writeCrapSnapshot(identity.dataDirectory, {
            schemaVersion: 1,
            collectedAt: "2026-01-01T12:00:00.000Z",
            scope: "packages/runtime",
            coverage: { tool: "c8", version: "10.1.3", format: "lcov" },
            files: [{
                path: "packages/runtime/src/value.ts",
                functions: [{
                    name: "value",
                    startLine: 1,
                    endLine: 1,
                    cyclomaticComplexity: 1,
                    coverage: 1,
                    coverageKind: "line",
                    crap: 1,
                }],
            }],
        });

        const architecture = await request(`${base}/api/project/architecture`);
        assert.equal(architecture.status, 200, JSON.stringify(architecture.body));
        const architectureFiles = architecture.body.files as Array<Record<string, unknown>>;
        const runtimeFile = architectureFiles.find((file) => file.path === "packages/runtime/src/value.ts");
        assert.deepEqual(runtimeFile?.crap, {
            functionName: "value",
            crap: 1,
            cyclomaticComplexity: 1,
            coverage: 1,
            coverageKind: "line",
            collectedAt: "2026-01-01T12:00:00.000Z",
            scope: "packages/runtime",
            freshness: "unknown",
        });

        const refreshStatus = await request(
            `${base}/api/project/architecture/metrics/refresh?scope=packages%2Fruntime`,
        );
        assert.equal(refreshStatus.status, 503, JSON.stringify(refreshStatus.body));
        assert.deepEqual(refreshStatus.body, { error: "metrics_refresh_unavailable" });

        const refresh = await request(`${base}/api/project/architecture/metrics/refresh`, {
            method: "POST",
            body: { scope: "packages/runtime" },
        });
        assert.equal(refresh.status, 503, JSON.stringify(refresh.body));
        assert.deepEqual(refresh.body, { error: "metrics_refresh_unavailable" });

        const trajectory = await request(`${base}/api/goals/missing-goal/trajectory/runs`);
        assert.equal(trajectory.status, 404, JSON.stringify(trajectory.body));
        assert.deepEqual(trajectory.body, { error: "goal_not_found" });

        const modelInputs = await request(`${base}/api/goals/missing-goal/model-inputs?runId=missing-run`);
        assert.equal(modelInputs.status, 404, JSON.stringify(modelInputs.body));
        assert.deepEqual(modelInputs.body, { error: "goal_not_found" });

        const specDrafts = await request(`${base}/api/goals/missing-goal/spec-drafts/missing-run`);
        assert.equal(specDrafts.status, 404, JSON.stringify(specDrafts.body));
        assert.deepEqual(specDrafts.body, { error: "goal_not_found" });

        const metrics = await request(`${base}/goals/missing-goal/metrics`);
        assert.equal(metrics.status, 404, JSON.stringify(metrics.body));
        assert.deepEqual(metrics.body, { error: "goal_not_found" });

        const shorthand = await request(`${base}/goals/missing-goal/trajectory/runs`);
        assert.equal(shorthand.status, 404, JSON.stringify(shorthand.body));
        assert.deepEqual(shorthand.body, { error: "goal_not_found" });

        const denied = await request(`${base}/api/project/workspace`, { origin: ATTACKER_ORIGIN });
        assert.equal(denied.status, 403, JSON.stringify(denied.body));
        assert.deepEqual(denied.body, { error: "origin_not_allowed" });

        const preflight = await fetch(`${address.origin}${base}/api/project/workspace`, {
            method: "OPTIONS",
            headers: {
                origin: ORIGIN,
                "access-control-request-method": "GET",
                "access-control-request-headers": "authorization",
            },
        });
        assert.equal(preflight.status, 204);
        assert.equal(preflight.headers.get("access-control-allow-origin"), ORIGIN);
        assert.match(preflight.headers.get("access-control-allow-headers") ?? "", /authorization/);

        const unknownProject = await request("/api/projects/missing-project/api/project/workspace");
        assert.equal(unknownProject.status, 404, JSON.stringify(unknownProject.body));
        assert.deepEqual(unknownProject.body, { error: "project_not_open" });
    } finally {
        await server.close();
        await environment.cleanup();
    }
});

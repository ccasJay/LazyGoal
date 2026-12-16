import test from "node:test";
import assert from "node:assert/strict";
import fs, { mkdir, mkdtemp, readFile, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import { allocateGoalWorkspace } from "../src/runtime/index";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import { readCrapSnapshots, writeCrapSnapshot } from "../../../packages/browser/src/archviewer/crap-snapshot";
import { GOAL_FILE_RECOVERY_DIRECTORY } from "../../../packages/browser/src/goal-file-reader";
import { createGoal, transition, type GoalDefinition, type GoalModelSelection } from "../../../packages/runtime/src/index";
import { currentProtocols } from "../../../packages/runtime/test/current-fixtures";
import { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import { resolveLazyGoalHomePaths, resolveProjectHomePaths } from "../../../packages/config/src/index";
import { createDesktopHttpServer } from "../src/desktop-http";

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

/** 读取响应体中的第一段 SSE 帧，用于断言指标流真的推送了快照。 */
async function readFirstSseFrame(response: Response): Promise<string> {
    const reader = response.body?.getReader();
    if (reader === undefined) throw new Error("Metrics stream has no body");
    const decoder = new TextDecoder();
    let buffer = "";
    try {
        while (!buffer.includes("\n\n")) {
            const chunk = await reader.read();
            if (chunk.done) break;
            buffer += decoder.decode(chunk.value, { stream: true });
        }
    } finally {
        await reader.cancel();
    }
    return buffer;
}

/** 写入一个已结束的 Goal 快照，让只读路由能读到成功响应而不是仅有的 404 分支。 */
async function writeSeededGoal(
    dataDirectory: string,
    goalId: string,
    selection: GoalModelSelection,
    workspace?: NonNullable<GoalDefinition["triggerContext"]>["authorization"]["workspace"],
): Promise<void> {
    const created = createGoal({
        ...currentProtocols,
        id: goalId,
        intent: "Read the saved Goal through the project routes",
        runId: `run-${goalId}`,
        promptBundleVersion: 1,
        modelSelection: selection,
        profile: { id: "default", systemPrompt: "Test", instructions: [], toolIds: [] },
    });
    const started = transition(created.state.run, { kind: "start" });
    if (!started.ok) throw new Error("Could not start the seeded Run");
    const completed = transition(started.state, {
        kind: "decision",
        decision: { kind: "complete", summary: "Seeded complete", evidenceSequences: [] },
    });
    if (!completed.ok) throw new Error("Could not complete the seeded Run");
    const store = new JsonFileGoalStore(join(dataDirectory, "goals"));
    await store.save({
        ...created,
        definition: { ...created.definition, ...(workspace === undefined ? {} : { triggerContext: {
            triggerId: "seed", authorization: { workspace, toolIds: [] },
        } }) },
        state: { ...created.state, run: { ...completed.state, status: "completed" } },
    });
}

function readString(body: Record<string, unknown>, key: string): string {
    const value = body[key];
    assert.equal(typeof value, "string", `expected ${key} to be a string`);
    return value as string;
}

/** 项目数据目录；Goal 快照与 CRAP 快照都在其下。 */
function projectDataDirectory(env: NodeJS.ProcessEnv, projectId: string): string {
    return resolveProjectHomePaths(resolveLazyGoalHomePaths(env), projectId).projectDirectory;
}

/** 通过登记表创建项目、登记主目录并把它设为唯一目录。 */
async function registerProject(request: TestClient, name: string, directory: string): Promise<string> {
    const created = await request("/api/project-registry", { method: "POST", body: { name } });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const projectId = readString(created.body.project as Record<string, unknown>, "projectId");

    const added = await request(`/api/project-registry/${projectId}/folders`, {
        method: "POST",
        body: { directory },
    });
    assert.equal(added.status, 200, JSON.stringify(added.body));
    const folders = (added.body.project as { folders?: readonly Record<string, unknown>[] }).folders ?? [];
    const folderId = readString(folders[0] ?? {}, "folderId");

    const updated = await request(`/api/project-registry/${projectId}/main-folder`, {
        method: "PUT",
        body: { folderId },
    });
    assert.equal(updated.status, 200, JSON.stringify(updated.body));
    return projectId;
}

/** 创建项目、登记主目录并打开实例。 */
async function openProject(request: TestClient, name: string, directory: string): Promise<string> {
    const projectId = await registerProject(request, name, directory);
    const opened = await request(`/api/project-registry/${projectId}/open`, { method: "POST" });
    assert.equal(opened.status, 200, JSON.stringify(opened.body));
    return projectId;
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
        const seededGoalId = "seeded-goal";
        const address = await server.start(0);
        const request = createClient(address.origin);

        const unauthorized = await fetch(`${address.origin}/api/projects`, {
            headers: { origin: ORIGIN },
        });
        assert.equal(unauthorized.status, 401);
        assert.equal(unauthorized.headers.get("access-control-allow-origin"), ORIGIN);

        const seedProjectId = await registerProject(request, "Seeded Project", environment.project);
        await writeSeededGoal(projectDataDirectory(environment.env, seedProjectId), seededGoalId, {
            provider: "openai-compatible",
            modelId: "test-model",
            contextWindowTokens: 16_000,
            maxOutputTokens: 4_096,
            inputEstimator: { kind: "token-encoding", encoding: "cl100k_base" },
        });
        const opened = await request(`/api/project-registry/${seedProjectId}/open`, { method: "POST" });
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const base = `/api/projects/${readString(opened.body, "projectId")}`;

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
        await writeCrapSnapshot(projectDataDirectory(environment.env, seedProjectId), {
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
        assert.equal(refreshStatus.status, 200, JSON.stringify(refreshStatus.body));
        assert.deepEqual(refreshStatus.body, { scope: "packages/runtime", state: "idle" });

        const trajectoryRuns = await request(`${base}/api/goals/${seededGoalId}/trajectory/runs?offset=0`);
        assert.equal(trajectoryRuns.status, 200, JSON.stringify(trajectoryRuns.body));
        const modelInputsForGoal = await request(`${base}/api/goals/${seededGoalId}/model-inputs?runId=run-${seededGoalId}&offset=0`);
        assert.equal(modelInputsForGoal.status, 200, JSON.stringify(modelInputsForGoal.body));
        const specDraft = await request(`${base}/api/goals/${seededGoalId}/spec-drafts/run-${seededGoalId}`);
        assert.equal(specDraft.status, 404, JSON.stringify(specDraft.body));
        assert.deepEqual(specDraft.body, { error: "spec_draft_not_found" });
        const goalMetrics = await request(`${base}/goals/${seededGoalId}/metrics`);
        assert.equal(goalMetrics.status, 200, JSON.stringify(goalMetrics.body));
        assert.equal(goalMetrics.body.goalId, seededGoalId);
        assert.equal(typeof goalMetrics.body.roundCount, "number");

        const metricsStream = await fetch(`${address.origin}${base}/goals/${seededGoalId}/metrics/stream`, {
            headers: { authorization: `Bearer ${TOKEN}`, origin: ORIGIN, accept: "text/event-stream" },
        });
        assert.equal(metricsStream.status, 200);
        assert.match(await readFirstSseFrame(metricsStream), /event: snapshot/u);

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

test("Desktop refreshes Goal Board Node coverage without a browser harness and preserves the last snapshot on failure", {
    timeout: 120_000,
}, async () => {
    const environment = await createEnvironment();
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    const scope = "apps/goal-board";
    const appRoot = join(environment.project, scope);
    const sourcePath = join(appRoot, "src", "value.ts");
    const testPath = join(appRoot, "test", "value.test.ts");
    const passingTest = [
        'import assert from "node:assert/strict";',
        'import { test } from "node:test";',
        'import { value } from "../src/value";',
        'test("covers both branches", () => { assert.equal(value(true), 1); assert.equal(value(false), 0); });',
    ].join("\n");

    try {
        await writeFile(join(environment.project, "package.json"), '{"type":"module"}\n');
        await mkdir(join(appRoot, "src"), { recursive: true });
        await mkdir(join(appRoot, "test"), { recursive: true });
        await writeFile(join(appRoot, "package.json"), '{"type":"module","version":"0.1.0"}\n');
        await writeFile(sourcePath, "export function value(flag: boolean): number { return flag ? 1 : 0; }\n");
        await writeFile(testPath, passingTest);
        await symlink(resolve(import.meta.dirname, "../../../node_modules"), join(environment.project, "node_modules"), "junction");

        await assert.rejects(
            readFile(join(appRoot, "ui-harness", "src", "browser-coverage", "coverage.ts")),
            { code: "ENOENT" },
        );

        const request = createClient((await server.start()).origin);
        const projectId = await openProject(request, "Goal Board Project", environment.project);
        const project = `/api/projects/${projectId}`;
        const metricsPath = `${project}/api/project/architecture/metrics/refresh`;
        const start = () => request(metricsPath, { method: "POST", body: { scope } });
        const status = () => request(`${metricsPath}?scope=${encodeURIComponent(scope)}`);
        async function settled(): Promise<TestResponse> {
            for (let attempt = 0; attempt < 200; attempt++) {
                const result = await status();
                assert.equal(result.status, 200, JSON.stringify(result.body));
                if (result.body.state !== "running") return result;
                await delay(50);
            }
            throw new Error("Goal Board metrics collection did not settle");
        }

        assert.equal((await start()).status, 202);
        const completed = await settled();
        assert.equal(completed.body.state, "succeeded", JSON.stringify(completed.body));
        const dataDirectory = projectDataDirectory(environment.env, projectId);
        const [snapshot] = await readCrapSnapshots(dataDirectory);
        assert.equal(snapshot?.scope, scope);
        assert.equal(snapshot?.collectedAt, completed.body.collectedAt);
        assert.equal(snapshot?.coverage.tool, "c8");
        assert.equal(typeof snapshot?.coverage.version, "string");
        const file = snapshot?.files.find((entry) => entry.path === `${scope}/src/value.ts`);
        assert.equal(file?.functions[0]?.coverage, 1);
        assert.equal(file?.functions[0]?.crap, 2);
        const graph = await request(`${project}/api/project/architecture`);
        const graphFiles = graph.body.files as Array<{ path: string; crap?: { collectedAt: string; crap: number } }>;
        const graphCrap = graphFiles.find((entry) => entry.path === `${scope}/src/value.ts`)?.crap;
        assert.equal(graphCrap?.collectedAt, completed.body.collectedAt);
        assert.equal(graphCrap?.crap, 2);

        await writeFile(testPath, passingTest.replace("value(false), 0", "value(false), 5"));
        assert.equal((await start()).status, 202);
        const failed = await settled();
        assert.equal(failed.body.state, "failed");
        assert.match(readString(failed.body, "error"), /CRAP tests failed/);
        assert.deepEqual(await readCrapSnapshots(dataDirectory), [snapshot]);
    } finally {
        await server.close();
        await environment.cleanup();
    }
});

test("desktop refreshes each project's metrics and cancels collection when that project closes", {
    timeout: 60_000,
}, async () => {
    const environment = await createEnvironment();
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    const scope = "packages/demo";
    const passingTest = [
        'import assert from "node:assert/strict";',
        'import { test } from "node:test";',
        'import { value } from "../src/value";',
        'test("covers both branches", () => { assert.equal(value(true), 1); assert.equal(value(false), 0); });',
    ].join("\n");
    const otherProject = join(environment.root, "other");
    async function prepareProject(directory: string): Promise<string> {
        await mkdir(join(directory, scope, "src"), { recursive: true });
        await mkdir(join(directory, scope, "test"), { recursive: true });
        await writeFile(join(directory, "package.json"), '{"type":"module"}\n');
        await writeFile(join(directory, scope, "src", "value.ts"),
            "export function value(flag: boolean): number { return flag ? 1 : 0; }\n");
        const testPath = join(directory, scope, "test", "value.test.ts");
        await writeFile(testPath, passingTest);
        return testPath;
    }

    try {
        const testPath = await prepareProject(environment.project);
        await prepareProject(otherProject);
        await symlink(resolve(import.meta.dirname, "../../../node_modules"), join(environment.project, "node_modules"), "junction");
        const request = createClient((await server.start()).origin);
        const metricsProjectId = await openProject(request, "Metrics Project", environment.project);
        const otherProjectId = await openProject(request, "Other Metrics Project", otherProject);
        const project = `/api/projects/${metricsProjectId}`;
        const other = `/api/projects/${otherProjectId}`;
        const metricsPath = (base: string): string => `${base}/api/project/architecture/metrics/refresh`;
        const start = (base: string) => request(metricsPath(base), { method: "POST", body: { scope } });
        const status = (base: string) => request(`${metricsPath(base)}?scope=${encodeURIComponent(scope)}`);
        async function settled(base: string): Promise<TestResponse> {
            for (let attempt = 0; attempt < 200; attempt++) {
                const result = await status(base);
                assert.equal(result.status, 200, JSON.stringify(result.body));
                if (result.body.state !== "running") return result;
                await delay(50);
            }
            throw new Error("Metrics collection did not settle");
        }

        assert.equal((await start(project)).status, 202);
        assert.equal((await status(other)).body.state, "idle");
        const completed = await settled(project);
        assert.equal(completed.body.state, "succeeded", JSON.stringify(completed.body));
        const dataDirectory = projectDataDirectory(environment.env, metricsProjectId);
        const snapshots = await readCrapSnapshots(dataDirectory);
        assert.equal(snapshots[0]?.collectedAt, completed.body.collectedAt);
        assert.equal(snapshots[0]?.files[0]?.functions[0]?.crap, 2);
        const graph = await request(`${project}/api/project/architecture`);
        const graphFiles = graph.body.files as Array<{ path: string; crap?: { collectedAt: string } }>;
        assert.equal(graphFiles.find((file) => file.path === `${scope}/src/value.ts`)?.crap?.collectedAt,
            completed.body.collectedAt);

        assert.equal((await start(other)).status, 202);
        const unavailableTool = await settled(other);
        assert.equal(unavailableTool.body.state, "failed");
        assert.match(readString(unavailableTool.body, "error"), /Install the project's development dependencies/);
        assert.equal((await status(project)).body.state, "succeeded");

        await writeFile(testPath, passingTest.replace("value(false), 0", "value(false), 5"));
        assert.equal((await start(project)).status, 202);
        const failed = await settled(project);
        assert.equal(failed.body.state, "failed");
        assert.match(readString(failed.body, "error"), /CRAP tests failed/);
        assert.deepEqual(await readCrapSnapshots(dataDirectory), snapshots);

        const marker = join(environment.project, "metrics-test-pid");
        await writeFile(testPath, [
            'import { writeFile } from "node:fs/promises";',
            `await writeFile(${JSON.stringify(marker)}, String(process.pid));`,
            "setInterval(() => {}, 1_000);",
        ].join("\n"));
        assert.equal((await start(project)).status, 202);
        const duplicate = await start(project);
        assert.equal(duplicate.status, 409, JSON.stringify(duplicate.body));
        assert.deepEqual(duplicate.body, { error: "metrics_refresh_in_progress" });
        let pid: number | undefined;
        for (let attempt = 0; attempt < 200 && pid === undefined; attempt++) {
            const text = await readFile(marker, "utf8").catch(() => "");
            if (text.length > 0) pid = Number(text);
            else await delay(50);
        }
        assert.ok(pid !== undefined, "the test process must be running before the project closes");
        assert.equal((await request(project, { method: "DELETE" })).status, 204);
        assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
        assert.equal((await status(project)).status, 404);
        // 关闭后重新打开同一项目：项目标识不变，指标快照仍属于该项目的数据目录。
        const reopened = await request(`/api/project-registry/${metricsProjectId}/open`, { method: "POST" });
        assert.equal(reopened.status, 200, JSON.stringify(reopened.body));
        assert.equal(readString(reopened.body, "projectId"), metricsProjectId);
        assert.equal((await status(project)).body.state, "idle");
        assert.deepEqual(await readCrapSnapshots(dataDirectory), snapshots);
    } finally {
        await server.close();
        await environment.cleanup();
    }
});

test("Desktop Files reads only a recorded mounted execution root and only authentic Goal function anchors", async t => {
    const environment = await createEnvironment();
    const root = await realpath(environment.root);
    const first = await realpath(environment.project), second = join(root, "second");
    const canonicalHome = await realpath(environment.env.LAZYGOAL_HOME!);
    const alias = join(root, "home-alias");
    await symlink(canonicalHome, alias, "dir");
    const env = { ...environment.env, LAZYGOAL_HOME: alias };
    const server = createDesktopHttpServer({ token: TOKEN, env });
    const recoveryOpens: string[] = [];
    const nativeOpen = fs.open;
    const configuredHome = t.mock.method(fs, "open", (...args: Parameters<typeof fs.open>) => {
        const path = args[0];
        if (typeof path === "string" && path.includes(`/${GOAL_FILE_RECOVERY_DIRECTORY}/`)) {
            recoveryOpens.push(path);
            // Linux 的 O_NOFOLLOW 只拒绝末段；保留 Darwin 对配置前缀的拒绝来覆盖此处 HTTP 回归。
            if (process.platform === "linux" && path.startsWith(`${alias}/`)) {
                return Promise.reject(Object.assign(new Error("Non-canonical Home path"), { code: "ELOOP" }));
            }
        }
        return nativeOpen(...args);
    });
    syncBuiltinESMExports();
    const model: GoalModelSelection = { provider: "openai-compatible", modelId: "test-model", contextWindowTokens: 16_000,
        maxOutputTokens: 4096, inputEstimator: { kind: "token-encoding", encoding: "cl100k_base" } };
    try {
        await Promise.all([mkdir(join(first, "src")), mkdir(second)]);
        const path = "src/policies.ts";
        const text = ["export class FeaturePolicy {", "  resolve() { return 1 }", "}", "export class ReleasePolicy {",
            "  resolve() { return 2 }", "}", "export class Ambiguous {", "  get name() { return 1 }", "  set name(x: number) {}", "}"].join("\n");
        await writeFile(join(first, path), text);
        await writeFile(join(second, "other.txt"), "second folder");
        const origin = (await server.start()).origin, request = createClient(origin);
        const projectId = await registerProject(request, "Files", first), data = projectDataDirectory(env, projectId);
        const registry = `/api/project-registry/${projectId}`;
        const added = await request(registry + "/folders", { method: "POST", body: { directory: second } });
        const folders = (added.body.project as { folders: { path: string; folderId: string }[] }).folders;
        const a = folders.find(folder => folder.path === first)!, b = folders.find(folder => folder.path === second)!;
        await writeSeededGoal(data, "original", model, { mode: "shared", projectRoot: first, executionRoot: first });
        await writeSeededGoal(data, "second", model, { mode: "shared", projectRoot: second, executionRoot: second });
        await writeSeededGoal(data, "unassigned", model);
        const git = promisify(execFileCallback);
        await git("git", ["-C", first, "init", "-q", "-b", "fixture"]);
        await git("git", ["-C", first, "add", "src/policies.ts"]);
        await git("git", ["-C", first, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
            "-c", "core.hooksPath=/dev/null", "commit", "-qm", "Synthetic base"]);
        const worktree = await allocateGoalWorkspace(first, data, "isolated", "worktree");
        await writeSeededGoal(data, "isolated", model, worktree);
        await writeFile(join(worktree.executionRoot, path), "Independent worktree");
        assert.equal((await request(registry + "/open", { method: "POST" })).status, 200);
        const goals = `/api/projects/${projectId}/goals`, files = goals + "/original/files";
        assert.equal((await fetch(origin + files + "/directory")).status, 401);
        assert.equal((await request(files + "/directory", { origin: ATTACKER_ORIGIN })).status, 403);
        assert.equal((await request("/api/goals/original/files/directory")).status, 404);
        assert.equal((await request("/api/projects/other/goals/original/files/directory")).status, 404);
        assert.equal((await request(files + "/text?path=" + path, { method: "POST" })).status, 405);
        const isolated = goals + "/isolated/files/text?path=" + path;
        assert.equal((await request(isolated)).body.text, "Independent worktree");
        const worktreeEditor = goals + "/isolated/files/editor?path=" + path;
        assert.equal((await fetch(origin + worktreeEditor)).status, 401);
        assert.equal((await request(worktreeEditor, { origin: ATTACKER_ORIGIN })).status, 403);
        const edit = await request(worktreeEditor);
        assert.equal(edit.status, 200, JSON.stringify(edit.body));
        const put = (version: unknown, text: string) => request(worktreeEditor, { method: "PUT", body: { version, text } });
        const written = await put(edit.body.version, "edited only in the worktree\n");
        assert.equal(written.status, 200, JSON.stringify(written.body));
        assert.equal(await readFile(join(worktree.executionRoot, path), "utf8"), "edited only in the worktree\n");
        assert.equal(await readFile(join(first, path), "utf8"), text);
        assert.equal((await put(edit.body.version, "stale")).status, 409);
        const previousWorktree = goals + "/isolated/files/previous?path=" + path;
        assert.deepEqual((await request(previousWorktree)).body, { path, text: "Independent worktree" });
        assert.ok(recoveryOpens.length > 0);
        assert.ok(recoveryOpens.every(path => path.startsWith(`${canonicalHome}/projects/${projectId}/`)));
        const recovery = join(data, GOAL_FILE_RECOVERY_DIRECTORY), backup = join(root, "recovery-directory");
        await rename(recovery, backup);
        await symlink(backup, recovery, "dir");
        try {
            assert.deepEqual((await request(worktreeEditor)).body, { error: "file_recovery_unavailable" });
            assert.equal((await request(isolated)).body.text, "edited only in the worktree\n");
        } finally {
            await rm(recovery);
            await rename(backup, recovery);
        }
        await git("git", ["-C", first, "worktree", "remove", "--force", worktree.executionRoot]);
        assert.equal((await put(written.body.version, "would write through to main")).status, 503);
        assert.equal(await readFile(join(first, path), "utf8"), text);
        assert.deepEqual((await request(isolated)).body, { error: "goal_root_missing" });
        const original = await request(files + "/text?path=" + path);
        assert.deepEqual(original.body, { path, text });
        assert.equal(original.headers.get("cache-control"), "no-store");
        assert.equal((await request(goals + "/unassigned/files/directory")).body.error, "goal_root_unassigned");
        assert.equal((await request(goals + "/missing/files/directory")).body.error, "goal_not_found");
        assert.equal((await request(registry + "/main-folder", { method: "PUT", body: { folderId: b.folderId } })).status, 200);
        assert.equal((await request(files + "/text?path=" + path)).body.text, text);
        assert.equal((await request(goals + "/second/files/text?path=other.txt")).body.text, "second folder");
        assert.equal((await request(files + "/text?path=other.txt")).body.error, "file_not_found");
        const graph = await request(goals + "/original/architecture");
        assert.equal(graph.status, 200, JSON.stringify(graph.body));
        assert.match(String(graph.body.contextRevision), /^[a-f0-9]{64}$/u);
        const sourceRevision = await request(goals + "/original/architecture/source-revision");
        assert.equal(sourceRevision.status, 200, JSON.stringify(sourceRevision.body));
        assert.equal(sourceRevision.body.sourceRevision, graph.body.sourceRevision);
        type Decl = { name: string; members: { name: string; sourceAnchor?: string }[] };
        const file = (graph.body.files as { path: string; members: { declarations: Decl[] } }[]).find(f => f.path === path);
        assert.ok(file);
        const declarations = file.members.declarations;
        const sourceUrl = (anchor: string) => "/files/function?" + new URLSearchParams({ path, anchor });
        for (const [owner, line] of [["FeaturePolicy", 2], ["ReleasePolicy", 5]] as const) {
            const anchor = declarations.find(d => d.name === owner)?.members[0]?.sourceAnchor;
            assert.ok(anchor);
            const response = await request(goals + "/original" + sourceUrl(anchor));
            assert.deepEqual(response.body, { path, text, line });
            assert.equal((await request(goals + "/second" + sourceUrl(anchor))).body.error, "function_unavailable");
        }
        assert.ok(declarations.find(d => d.name === "Ambiguous")?.members.every(member => member.sourceAnchor === undefined));
        const anchor = declarations[0]!.members[0]!.sourceAnchor!;
        await writeFile(join(first, path), "// moved\n" + text);
        assert.equal((await request(goals + "/original" + sourceUrl(anchor))).body.error, "function_source_changed");
        await request(registry + "/folders/" + a.folderId, { method: "DELETE" });
        for (const target of [files + "/directory", files + "/text?path=" + path, goals + "/original" + sourceUrl(anchor)]) {
            const response = await request(target);
            assert.equal(response.status, 403);
            assert.deepEqual(response.body, { error: "goal_root_unmounted" });
        }
        for (const suffix of ["", "/source-revision", "/reference?from=src/policies.ts&to=src/policies.ts"]) {
            const detached = await request(goals + "/original/architecture" + suffix);
            assert.equal(detached.status, 403, JSON.stringify(detached.body));
            assert.deepEqual(detached.body, { error: "goal_root_unmounted" });
        }
        assert.equal((await request(goals + "/original/trajectory/runs")).status, 200);
        assert.equal(await readFile(join(first, path), "utf8"), "// moved\n" + text);
    } finally {
        configuredHome.mock.restore();
        syncBuiltinESMExports();
        try { await server.close(); } finally { await environment.cleanup(); }
    }
});

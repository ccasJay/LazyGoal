import assert from "node:assert/strict";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { Readable } from "node:stream";

import { SIDECAR_CLOSED_LINE, SIDECAR_READY_PREFIX } from "../src/desktop-sidecar";
import { PACKAGED_DESKTOP_ENTRY, PACKAGED_RIPGREP } from "../src/packaging-paths";
import { RIPGREP_PATH_ENV } from "../../../packages/tools/src/index";
import { buildSidecar } from "./build-sidecar";
import { REPOSITORY_ROOT } from "./sidecar-manifest";

const execFileAsync = promisify(execFile);

const TOKEN = randomBytes(32).toString("base64url");
const QUESTION_GOAL_ID = "smoke-question-goal";
const HANG_GOAL_ID = "smoke-hang-goal";
const QUESTION_INTENT = "Ask the user one question, then wait for input.";
const HANG_INTENT = "Run the hanging smoke goal.";
const DELEGATION_INTENT = "Report from the packaged delegation worker.";
const MODEL_ID = "smoke-model";
const START_TIMEOUT_MS = 20_000;
const GOAL_TIMEOUT_MS = 90_000;
const SHUTDOWN_TIMEOUT_MS = 30_000;

/** Finder 启动的 `.app` 可见的默认 PATH；不带开发机的 Homebrew 与 Node 目录。 */
const FINDER_PATH = "/usr/bin:/bin:/usr/sbin:/sbin";

/** 冒烟过程遇到的第一条 sidecar stderr/stdout，用于失败诊断。 */
let sidecarStdout: OutputLines | undefined;
let sidecarStderr: OutputLines | undefined;
let smokeRoot: string | undefined;

void run().then(
    async () => {
        if (smokeRoot !== undefined) await rm(smokeRoot, { recursive: true, force: true });
        flushAndExit(0);
    },
    (error: unknown) => {
        process.stderr.write(`Sidecar smoke failed: ${error instanceof Error ? error.message : String(error)}\n`);
        if (sidecarStderr !== undefined) process.stderr.write(`--- sidecar stderr ---\n${sidecarStderr.text()}\n`);
        if (sidecarStdout !== undefined) process.stderr.write(`--- sidecar stdout ---\n${sidecarStdout.text()}\n`);
        if (smokeRoot !== undefined) process.stderr.write(`--- artifacts kept at ${smokeRoot} ---\n`);
        flushAndExit(1);
    },
);

/** 一次冒烟使用的 Node、入口与资产目录。 */
interface SidecarTarget {
    readonly node: string;
    readonly entry: string;
    readonly assets: string;
}

function readArgument(name: string): string | undefined {
    const index = process.argv.indexOf(name);
    if (index < 0) return undefined;
    const value = process.argv[index + 1];
    if (value === undefined || value.startsWith("--")) throw new Error(`${name} requires a path`);
    return value;
}

async function resolveTarget(root: string): Promise<SidecarTarget> {
    const debRoot = readArgument("--extracted-deb");
    if (debRoot !== undefined) {
        if (process.platform !== "linux") throw new Error("--extracted-deb requires Linux");
        const bin = resolve(debRoot, "usr", "bin");
        const assets = resolve(debRoot, "usr", "lib", "LazyGoal Desktop", "sidecar");
        return { node: join(bin, "lazygoal-node"), entry: join(assets, PACKAGED_DESKTOP_ENTRY), assets };
    }
    const packagedApp = readArgument("--packaged-app");
    if (packagedApp !== undefined) {
        const app = resolve(packagedApp);
        const assets = join(app, "Contents", "Resources", "sidecar");
        const target: SidecarTarget = {
            node: join(app, "Contents", "MacOS", "lazygoal-node"),
            entry: join(assets, PACKAGED_DESKTOP_ENTRY),
            assets,
        };
        for (const file of [target.node, target.entry]) {
            const stats = await stat(file).catch(() => undefined);
            if (stats?.isFile() !== true) throw new Error(`packaged sidecar file is missing: ${file}`);
        }
        ok(`using the packaged app at ${app}`);
        return target;
    }

    const outputDir = join(root, "artifact", "sidecar");
    assert.equal(
        outputDir.startsWith(`${REPOSITORY_ROOT}${sep}`),
        false,
        "the artifact must be built outside the repository",
    );
    await buildSidecar({ outputDir });
    ok(`built sidecar bundles and assets outside the repository at ${outputDir}`);
    return { node: process.execPath, entry: join(outputDir, PACKAGED_DESKTOP_ENTRY), assets: outputDir };
}

/**
 * 端到端验证 sidecar 产物：用真实 Node 启动 sidecar，经协议握手后打开项目、
 * 完成一个脚本化 Goal，并在第二个 Goal 仍占用 Worker 时关闭宿主。默认构建仓库外
 * 的产物；`--packaged-app` 使用 macOS 应用资源，`--extracted-deb` 使用已解包的
 * Linux 资源。Linux 只验证预览可用、鉴权、拒绝执行业务与优雅关闭。
 */
async function run(): Promise<void> {
    const nodeMajor = Number(process.versions.node.split(".")[0]);
    assert.ok(nodeMajor >= 22, `the sidecar requires Node 22 or newer, found ${process.versions.node}`);

    const root = await mkdtemp(join(tmpdir(), "lg-sidecar-smoke-"));
    smokeRoot = root;
    const target = await resolveTarget(root);

    const project = join(root, "project");
    const home = join(root, "home");
    const hangMarker = join(root, "hang-marker");
    const linuxPreview = process.platform === "linux";
    if (linuxPreview) await mkdir(home, { recursive: true, mode: 0o700 });
    else await createEnvironment(project, home);
    await assertBundledRipgrep(target.assets);

    let child: ChildProcess | undefined;
    try {
        child = spawn(
            target.node,
            ["--disable-warning=ExperimentalWarning", target.entry],
            {
                cwd: root,
                env: linuxPreview
                    ? { HOME: home, PATH: FINDER_PATH, LAZYGOAL_HOME: home, LAZYGOAL_ALLOWED_ORIGINS: "tauri://localhost" }
                    : hostEnvironment(home, hangMarker),
                stdio: ["pipe", "pipe", "pipe"],
            },
        );
        const sidecarPid = child.pid;
        const childStdout = child.stdout;
        const childStderr = child.stderr;
        const childStdin = child.stdin;
        if (sidecarPid === undefined || childStdout === null || childStderr === null || childStdin === null) {
            throw new Error("the sidecar process did not start with piped stdio");
        }
        let spawnError: Error | undefined;
        child.once("error", (error: Error) => { spawnError = error; });
        sidecarStdout = new OutputLines(childStdout);
        sidecarStderr = new OutputLines(childStderr);

        childStdin.write(`${JSON.stringify({ kind: "start", protocol: 1, token: TOKEN })}\n`);
        let readyLine: string;
        try {
            readyLine = await sidecarStdout.waitFor(
                (line) => line.startsWith(SIDECAR_READY_PREFIX),
                START_TIMEOUT_MS,
            );
        } catch (error) {
            throw spawnError ?? error;
        }
        const ready = parseRecord(readyLine.slice(SIDECAR_READY_PREFIX.length), "ready payload");
        assert.equal(ready.protocol, 1);
        assert.equal(ready.pid, sidecarPid);
        const port = ready.port;
        if (typeof port !== "number") throw new Error("READY must report a numeric port");
        const origin = `http://127.0.0.1:${port}`;
        ok(`sidecar reported READY on port ${port}`);

        assert.equal((await api(origin, "/api/projects", { token: null })).status, 401);
        ok("unauthenticated requests are rejected");

        if (linuxPreview) {
            const preview = await fetch(`${origin}/api/preview`, {
                headers: { authorization: `Bearer ${TOKEN}`, origin: "tauri://localhost" },
            });
            assert.equal(preview.status, 200);
            assert.equal(preview.headers.get("access-control-allow-origin"), "tauri://localhost");
            assert.deepEqual(await preview.json(), { mode: "linux-preview" });
            for (const [method, path] of [
                ["GET", "/api/settings"],
                ["POST", "/api/project-registry"],
                ["POST", "/api/project-registry/test/open"],
                ["GET", "/api/projects/test/api/goals"],
                ["POST", "/api/projects/test/api/goals"],
                ["POST", "/api/projects/test/api/project/architecture/metrics/refresh"],
                ["POST", "/api/providers/chatgpt-plan"],
            ] as const) {
                const result = await api(origin, path, { method });
                assert.equal(result.status, 403, `${method} ${path}`);
                assert.equal(result.body.error, "linux_preview_execution_disabled");
            }
            ok("Linux preview authenticates the health check and refuses project, model and execution requests");
            await stopSidecar(child, sidecarStdout);
            assertProtocolStdout(sidecarStdout.lines);
            ok("Linux preview writes CLOSED and exits cleanly");
            return;
        }

        const listed = await api(origin, "/api/projects");
        assert.equal(listed.status, 200, JSON.stringify(listed.body));
        assert.deepEqual(listed.body.projects, []);
        ok("the host starts without an open project");

        const registered = await api(origin, "/api/project-registry", {
            method: "POST",
            body: { name: basename(project) },
        });
        assert.equal(registered.status, 200, JSON.stringify(registered.body));
        const projectId = readString(registered.body.project as Record<string, unknown>, "projectId");
        const folderAdded = await api(origin, `/api/project-registry/${projectId}/folders`, {
            method: "POST",
            body: { directory: project },
        });
        assert.equal(folderAdded.status, 200, JSON.stringify(folderAdded.body));
        const folders = (folderAdded.body.project as { folders?: readonly Record<string, unknown>[] }).folders ?? [];
        const folderId = readString(folders[0] ?? {}, "folderId");
        const mainFolder = await api(origin, `/api/project-registry/${projectId}/main-folder`, {
            method: "PUT",
            body: { folderId },
        });
        assert.equal(mainFolder.status, 200, JSON.stringify(mainFolder.body));
        const opened = await api(origin, `/api/project-registry/${projectId}/open`, { method: "POST" });
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        ok("project open loads every bundled prompt asset");

        const catalog = await api(origin, `/api/projects/${projectId}/models`);
        assert.equal(catalog.status, 200, JSON.stringify(catalog.body));
        assert.equal(catalog.body.currentModelId, MODEL_ID);
        ok("the project model catalog follows the host settings");

        const goals = `/api/projects/${projectId}/goals`;
        await completeQuestionGoal(origin, goals, projectId);
        ok("a scripted Goal completes through the bundled sidecar and Worker");
        await verifyDelegation(origin, projectId, project);
        ok("Assistant completes a delegated Run through the bundled Worker");
        await verifyMacEditorMetadata(origin, goals, project);
        ok("editor preserves supported metadata and rejects unsafe replacements");

        await startHangingGoal(origin, goals, projectId, hangMarker);
        ok("a second Goal is running when shutdown begins");

        const workers = await workerPidsUnder(sidecarPid, target.assets);
        const workerPid = [...workers][0];
        assert.ok(workerPid !== undefined, "a packaged Worker must be running before shutdown");
        await assertWorkerUsesBundledRipgrep(workerPid, target.assets);

        await stopSidecar(child, sidecarStdout);
        ok("shutdown wrote CLOSED and exited 0 while a Worker was running");

        await waitForWorkersGone(workers);
        ok("no Worker process survived host exit");

        assertProtocolStdout(sidecarStdout.lines);
        ok("stdout carried only the two protocol lines");
    } finally {
        if (child !== undefined && child.exitCode === null && child.signalCode === null) {
            child.kill("SIGKILL");
        }
    }
}

async function verifyDelegation(origin: string, projectId: string, project: string) {
    await execFileAsync("git", ["init", "-q", "-b", "main", project]);
    await execFileAsync("git", ["-C", project, "-c", "core.hooksPath=/dev/null", "-c", "user.name=Smoke",
        "-c", "user.email=smoke@localhost", "commit", "--allow-empty", "-qm", "Initial checkout"]);
    const path = `/api/projects/${projectId}/assistant`;
    const requestId = randomUUID();
    const submitted = await api(origin, path, { method: "POST", body: {
        kind: "delegate", requestId, objective: DELEGATION_INTENT, acceptanceCriteria: ["Report received"],
        maxRequests: 1, model: { name: "primary", modelId: MODEL_ID },
    } });
    assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
    const deadline = Date.now() + START_TIMEOUT_MS;
    while (Date.now() < deadline) {
        const result = await api(origin, path);
        assert.equal(result.status, 200);
        const goal = (result.body.goals as Record<string, unknown>[]).find(g => g.goalId === requestId);
        assert.ok(goal);
        assert.notEqual(goal.execution, "needs_attention", JSON.stringify(goal));
        if (goal.execution === "idle" && goal.usedRequests === 1) {
            assert.equal(goal.verdict, "unreviewed");
            assert.equal((goal.workers as Record<string, unknown>[])[0]?.state, "idle");
            return;
        }
        await delay(100);
    }
    throw new Error("Packaged delegation did not finish");
}

async function verifyMacEditorMetadata(origin: string, goals: string, project: string): Promise<void> {
    const filename = "editor-metadata.html";
    const file = join(project, filename);
    const directory = `${goals}/${QUESTION_GOAL_ID}/files`;
    const query = `?path=${encodeURIComponent(filename)}`;
    const editor = directory + "/editor" + query;
    const openEditor = () => api(origin, editor);
    const save = (version: string, text: string) => api(origin, editor, { method: "PUT", body: { version, text } });
    const attr = "com.apple.metadata:_kMDItemUserTags";
    const setAttribute = (name: string, bytes: string) => execFileAsync("/usr/bin/xattr", ["-wx", name, bytes, file]);
    const attributeHex = async (name: string) => (await execFileAsync("/usr/bin/xattr", ["-px", name, file])).stdout
        .replace(/\s+/gu, "").toUpperCase();

    const original = "<!doctype html>\n<p>Before</p>\n";
    const edited = "<!doctype html>\n<p>After</p>\n";
    const tag = "62706C6973743030";
    await writeFile(file, original, { mode: 0o640 });
    assert.equal((await openEditor()).status, 200);
    await setAttribute(attr, tag);

    const tagged = await openEditor();
    assert.equal(tagged.status, 200, JSON.stringify(tagged.body));
    assert.equal(tagged.body.text, original);
    const before = await stat(file);
    const saved = await save(readString(tagged.body, "version"), edited);
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const after = await stat(file);
    assert.notEqual(after.ino, before.ino);
    assert.deepEqual([after.uid, after.gid, after.mode], [before.uid, before.gid, before.mode]);
    assert.equal(await attributeHex(attr), tag);
    const reopened = await openEditor();
    assert.equal(reopened.status, 200);
    assert.equal(reopened.body.text, edited);

    // 只有属性发生变化时，旧编辑授权同样不能覆盖新版本。
    const newTag = "62706C697374303001";
    await setAttribute(attr, newTag);
    const conflict = await save(readString(reopened.body, "version"), original);
    assert.equal(conflict.status, 409, JSON.stringify(conflict.body));
    assert.equal(await readFile(file, "utf8"), edited);
    assert.equal(await attributeHex(attr), newTag);

    // macOS 的 ls 只打印一个后缀。含有受支持属性的文件也不得掩盖 ACL。
    await execFileAsync("/bin/chmod", ["+a", "everyone allow readattr", file]);
    const acl = await openEditor();
    assert.equal(acl.status, 415, JSON.stringify(acl.body));
    assert.equal(acl.body.error, "file_metadata_unsupported");
    await execFileAsync("/bin/chmod", ["-N", file]);
    const afterAcl = await openEditor();
    assert.equal(afterAcl.status, 200, JSON.stringify(afterAcl.body));

    // 临时文件若继承了一条原文件没有的 ACL，不能拿它替换原文件。
    await execFileAsync("/bin/chmod", ["+a", "everyone allow readattr,file_inherit", project]);
    try {
        const beforeFailedSave = await stat(file);
        const refused = await save(readString(afterAcl.body, "version"), original);
        assert.equal(refused.status, 415, JSON.stringify(refused.body));
        assert.equal((await stat(file)).ino, beforeFailedSave.ino);
        assert.equal(await readFile(file, "utf8"), edited);
        assert.equal(await attributeHex(attr), newTag);
    } finally {
        await execFileAsync("/bin/chmod", ["-N", project]);
    }

    const unknown = "com.lazygoal.smoke-unknown";
    await setAttribute(unknown, "CAFE");
    const isolated = await openEditor();
    assert.equal(isolated.status, 415, JSON.stringify(isolated.body));
    assert.equal(isolated.body.error, "file_metadata_unsupported");
    assert.equal((await api(origin, directory + "/text" + query)).body.text, edited);
    assert.equal((await save(readString(afterAcl.body, "version"), original)).status, 409);
    assert.equal(await attributeHex(unknown), "CAFE");
    assert.equal(await readFile(file, "utf8"), edited);
}

async function completeQuestionGoal(origin: string, goals: string, projectId: string): Promise<void> {
    const created = await api(origin, goals, {
        method: "POST",
        body: { goalId: QUESTION_GOAL_ID, inputId: "smoke-question", intent: QUESTION_INTENT, name: "primary", modelId: MODEL_ID },
    });
    assert.equal(created.status, 202, JSON.stringify(created.body));
    const runId = readString(created.body, "runId");

    const waiting = await waitForSession(origin, projectId, QUESTION_GOAL_ID, (session) =>
        session.waitingFor === "ask_user");
    const interaction = readInteraction(waiting);
    const details = await api(
        origin,
        `${goals}/${QUESTION_GOAL_ID}/interaction-details`
        + `?runId=${encodeURIComponent(runId)}&interactionId=${encodeURIComponent(interaction.interactionId)}`,
    );
    assert.equal(details.status, 200, JSON.stringify(details.body));
    const answers = readQuestionAnswers(details.body);

    const answered = await api(origin, `${goals}/${QUESTION_GOAL_ID}/inputs`, {
        method: "POST",
        body: {
            kind: "respond",
            inputId: "smoke-answer",
            runId,
            requestId: interaction.requestId,
            response: { kind: "answer_ask_user", answers },
        },
    });
    assert.equal(answered.status, 202, JSON.stringify(answered.body));

    const completed = await waitForSession(origin, projectId, QUESTION_GOAL_ID, (session) =>
        session.runStatus === "completed");
    assert.equal(completed.runId, runId);

    const messages = await api(origin, `${goals}/${QUESTION_GOAL_ID}/messages?limit=50`);
    assert.equal(messages.status, 200, JSON.stringify(messages.body));
    const list = messages.body.messages;
    assert.ok(Array.isArray(list), "messages must be an array");
    const answer = list.find((message) =>
        isRecord(message) && message.role === "assistant" && typeof message.content === "string"
        && message.content.includes("Option A"));
    assert.ok(answer !== undefined, "the committed answer must be persisted");
}

async function startHangingGoal(
    origin: string,
    goals: string,
    projectId: string,
    hangMarker: string,
): Promise<void> {
    const created = await api(origin, goals, {
        method: "POST",
        body: { goalId: HANG_GOAL_ID, inputId: "smoke-hang", intent: HANG_INTENT, name: "primary", modelId: MODEL_ID },
    });
    assert.equal(created.status, 202, JSON.stringify(created.body));
    await waitForSession(origin, projectId, HANG_GOAL_ID, (session) => session.runStatus === "running");
    await waitForFile(hangMarker);
}

async function assertBundledRipgrep(outputDir: string): Promise<void> {
    const { stdout } = await execFileAsync(join(outputDir, PACKAGED_RIPGREP), ["--version"], {
        encoding: "utf8",
        env: { PATH: FINDER_PATH },
    });
    assert.match(stdout, /^ripgrep /);
    ok("the packaged rg runs without the developer PATH");
}

async function assertWorkerUsesBundledRipgrep(workerPid: number, outputDir: string): Promise<void> {
    if (process.platform === "win32") return;
    const { stdout } = await execFileAsync("ps", ["eww", "-p", String(workerPid)], {
        encoding: "utf8",
        maxBuffer: 4 * 1024 * 1024,
    });
    const expected = `${RIPGREP_PATH_ENV}=${join(outputDir, PACKAGED_RIPGREP)}`;
    assert.ok(stdout.includes(expected), `the Worker environment is missing ${expected}`);
    ok("the Worker inherits the packaged rg path");
}

async function waitForFile(path: string, timeoutMs = GOAL_TIMEOUT_MS): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const stats = await stat(path).catch(() => undefined);
        if (stats?.isFile() === true) return;
        await delay(100);
    }
    throw new Error(`the scripted model never reached the hanging goal (${path})`);
}

async function stopSidecar(child: ChildProcess, stdout: OutputLines): Promise<void> {
    if (child.exitCode !== null) {
        throw new Error(`the sidecar exited with code ${child.exitCode} before shutdown`);
    }
    const exited = new Promise<{ readonly code: number | null; readonly signal: NodeJS.Signals | null }>(
        (resolve) => child.once("exit", (code, signal) => resolve({ code, signal })),
    );
    child.stdin?.write(`${JSON.stringify({ kind: "shutdown" })}\n`);
    await stdout.waitFor((line) => line === SIDECAR_CLOSED_LINE, SHUTDOWN_TIMEOUT_MS);
    const result = await settleWithin(exited, SHUTDOWN_TIMEOUT_MS);
    if (result === "timeout") throw new Error("the sidecar did not exit after CLOSED");
    assert.equal(result.signal, null, `the sidecar exited by signal ${result.signal}`);
    assert.equal(result.code, 0, `the sidecar exited with code ${result.code}`);
}

async function workerPidsUnder(sidecarPid: number, outputDir: string): Promise<ReadonlySet<number>> {
    const deadline = Date.now() + GOAL_TIMEOUT_MS;
    while (Date.now() < deadline) {
        const rows = await listProcesses();
        const descendants = descendantPids(rows, sidecarPid);
        const workers = rows.filter((row) =>
            descendants.has(row.pid)
            && row.command.includes("worker-process-entry.mjs")
            && row.command.includes(outputDir));
        if (workers.length > 0) return new Set(workers.map((row) => row.pid));
        await delay(100);
    }
    throw new Error("no packaged Worker process appeared under the sidecar");
}

async function waitForWorkersGone(pids: ReadonlySet<number>): Promise<void> {
    const deadline = Date.now() + SHUTDOWN_TIMEOUT_MS;
    while (Date.now() < deadline) {
        if ([...pids].every((pid) => !processAlive(pid))) return;
        await delay(100);
    }
    throw new Error(`Worker processes still alive after host exit: ${[...pids].join(", ")}`);
}

async function createEnvironment(project: string, home: string): Promise<void> {
    await mkdir(project, { recursive: true });
    await mkdir(join(home, "agent-profiles"), { recursive: true });
    await writeFile(join(home, "agent-profiles", "default.json"), `${JSON.stringify({
        schemaVersion: 1,
        id: "default",
        name: "Sidecar smoke",
        description: "Profile used by the packaged sidecar smoke test.",
        systemPrompt: QUESTION_INTENT,
        instructions: ["Follow the scripted interaction."],
        toolIds: ["bash"],
    }, null, 2)}\n`);
    await writeFile(join(home, "settings.json"), `${JSON.stringify({
        providers: {
            "openai-compatible": {
                primary: {
                    apiKey: "smoke-key",
                    baseUrl: "http://127.0.0.1:9/v1",
                    models: [{ id: MODEL_ID, contextWindow: 200_000, maxOutputTokens: 4096 }],
                },
            },
        },
        selection: { family: "openai-compatible", name: "primary", model: MODEL_ID },
    }, null, 2)}\n`, { mode: 0o600 });
}

function hostEnvironment(home: string, hangMarker: string): NodeJS.ProcessEnv {
    const preload = fileURLToPath(new URL("../test/support/scripted-model-fetch.cjs", import.meta.url));
    const nodeOptions = [process.env.NODE_OPTIONS, `--require ${preload}`]
        .filter((value): value is string => typeof value === "string" && value.length > 0)
        .join(" ");
    const env: NodeJS.ProcessEnv = {
        ...process.env,
        PATH: FINDER_PATH,
        LAZYGOAL_HOME: home,
        NODE_OPTIONS: nodeOptions,
        SCRIPTED_MODEL_HANG_INTENT: HANG_INTENT,
        SCRIPTED_MODEL_HANG_MARKER: hangMarker,
        SCRIPTED_DELEGATION_INTENT: DELEGATION_INTENT,
    };
    for (const key of Object.keys(env)) {
        if (key.startsWith("LLM_")) delete env[key];
    }
    delete env[RIPGREP_PATH_ENV];
    return env;
}

interface HttpResponse {
    readonly status: number;
    readonly body: Record<string, unknown>;
}

async function api(
    origin: string,
    path: string,
    options: { readonly method?: string; readonly body?: unknown; readonly token?: string | null } = {},
): Promise<HttpResponse> {
    const headers: Record<string, string> = {};
    const token = options.token === undefined ? TOKEN : options.token;
    if (token !== null) headers.authorization = `Bearer ${token}`;
    const body = options.body === undefined ? undefined : JSON.stringify(options.body);
    if (body !== undefined) headers["content-type"] = "application/json";
    const response = await fetch(`${origin}${path}`, {
        method: options.method ?? "GET",
        headers,
        ...(body === undefined ? {} : { body }),
    });
    const text = await response.text();
    return {
        status: response.status,
        body: text.length === 0 ? {} : parseRecord(text, `response body of ${path}`),
    };
}

interface SessionState extends Record<string, unknown> {
    readonly runId?: string;
    readonly runStatus?: string;
    readonly waitingFor?: string;
    readonly interaction?: {
        readonly interactionId?: string;
        readonly requestId?: string;
    };
}

async function waitForSession(
    origin: string,
    projectId: string,
    goalId: string,
    predicate: (session: SessionState) => boolean,
): Promise<SessionState> {
    const path = `/api/projects/${projectId}/goals/${goalId}?view=state`;
    const deadline = Date.now() + GOAL_TIMEOUT_MS;
    let last = "unreadable";
    while (Date.now() < deadline) {
        const response = await api(origin, path);
        if (response.status === 200) {
            const session = response.body.session;
            if (isRecord(session)) {
                last = JSON.stringify(session).slice(0, 2_000);
                if (predicate(session as SessionState)) return session as SessionState;
            }
        } else {
            last = `${response.status} ${JSON.stringify(response.body)}`;
        }
        await delay(100);
    }
    throw new Error(`timed out waiting for goal ${goalId}; last state ${last}`);
}

function readInteraction(session: SessionState): { readonly interactionId: string; readonly requestId: string } {
    const interaction = session.interaction;
    if (interaction === undefined
        || typeof interaction.interactionId !== "string"
        || typeof interaction.requestId !== "string") {
        throw new Error("the waiting session has no pending interaction identity");
    }
    return { interactionId: interaction.interactionId, requestId: interaction.requestId };
}

function readQuestionAnswers(body: Record<string, unknown>): readonly Record<string, unknown>[] {
    const detail = body.detail;
    if (!isRecord(detail) || !Array.isArray(detail.questions)) {
        throw new Error("the interaction detail has no questions");
    }
    const question = detail.questions[0];
    if (!isRecord(question)) throw new Error("the interaction detail has no first question");
    const options = question.options;
    if (!Array.isArray(options) || !isRecord(options[0])) {
        throw new Error("the first question has no options");
    }
    return [{
        questionId: readString(question, "id"),
        optionIds: [readString(options[0], "id")],
    }];
}

interface ProcessRow {
    readonly pid: number;
    readonly ppid: number;
    readonly command: string;
}

async function listProcesses(): Promise<readonly ProcessRow[]> {
    if (process.platform === "win32") return [];
    const { stdout } = await execFileAsync("ps", ["-axo", "pid=,ppid=,command="], {
        encoding: "utf8",
        maxBuffer: 8 * 1024 * 1024,
    });
    const rows: ProcessRow[] = [];
    for (const line of stdout.split("\n")) {
        const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/u.exec(line);
        if (match === null) continue;
        rows.push({ pid: Number(match[1]), ppid: Number(match[2]), command: match[3] ?? "" });
    }
    return rows;
}

function descendantPids(rows: readonly ProcessRow[], rootPid: number): ReadonlySet<number> {
    const found = new Set<number>();
    for (let changed = true; changed;) {
        changed = false;
        for (const row of rows) {
            if (found.has(row.pid)) continue;
            if (row.ppid === rootPid || found.has(row.ppid)) {
                found.add(row.pid);
                changed = true;
            }
        }
    }
    return found;
}

function processAlive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "EPERM";
    }
}

function assertProtocolStdout(lines: readonly string[]): void {
    const protocol = lines.filter((line) => line.length > 0);
    for (const line of protocol) {
        assert.ok(
            line.startsWith(SIDECAR_READY_PREFIX) || line === SIDECAR_CLOSED_LINE,
            `unexpected stdout line: ${line}`,
        );
    }
    assert.equal(protocol.filter((line) => line.startsWith(SIDECAR_READY_PREFIX)).length, 1);
    assert.equal(protocol.filter((line) => line === SIDECAR_CLOSED_LINE).length, 1);
    assert.equal(protocol.indexOf(SIDECAR_CLOSED_LINE) > 0, true, "CLOSED must follow READY");
}

class OutputLines {
    readonly lines: string[] = [];
    private buffer = "";

    constructor(stream: Readable) {
        stream.setEncoding("utf8");
        stream.on("data", (chunk: string) => this.append(chunk));
    }

    async waitFor(predicate: (line: string) => boolean, timeoutMs: number): Promise<string> {
        const deadline = Date.now() + timeoutMs;
        for (;;) {
            const found = this.lines.find(predicate);
            if (found !== undefined) return found;
            if (Date.now() >= deadline) {
                throw new Error(`timed out waiting for a protocol line; received ${JSON.stringify(this.lines)}`);
            }
            await delay(25);
        }
    }

    text(): string {
        return [...this.lines, this.buffer].filter((line) => line.length > 0).join("\n");
    }

    private append(chunk: string): void {
        this.buffer += chunk;
        for (;;) {
            const newline = this.buffer.indexOf("\n");
            if (newline < 0) break;
            this.lines.push(this.buffer.slice(0, newline).replace(/\r$/u, ""));
            this.buffer = this.buffer.slice(newline + 1);
        }
    }
}

function parseRecord(text: string, label: string): Record<string, unknown> {
    const value: unknown = JSON.parse(text);
    if (!isRecord(value)) throw new Error(`${label} is not a JSON object`);
    return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(record: Record<string, unknown>, key: string): string {
    const value = record[key];
    if (typeof value !== "string" || value.length === 0) throw new Error(`expected ${key} to be a non-empty string`);
    return value;
}

function delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function settleWithin<T>(promise: Promise<T>, timeoutMs: number): Promise<T | "timeout"> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            promise,
            new Promise<"timeout">((resolve) => {
                timer = setTimeout(() => resolve("timeout"), timeoutMs);
            }),
        ]);
    } finally {
        if (timer !== undefined) clearTimeout(timer);
    }
}

function ok(label: string): void {
    process.stdout.write(`ok - ${label}\n`);
}

function flushAndExit(code: number): void {
    const stream = code === 0 ? process.stdout : process.stderr;
    stream.write("", () => process.exit(code));
}

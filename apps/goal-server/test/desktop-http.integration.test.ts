import test from "node:test";
import assert from "node:assert/strict";
import type { BrowserControlSnapshot } from "../../../packages/web-contracts/src/index";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { isSeatbeltSupported } from "../../../packages/sandbox/src/index";
import { computeSessionInputDigest, createGoal, DEFAULT_GOAL_MODEL_SELECTION, Runner, SessionInputAdmission, transition, type GoalModelSelection } from "../../../packages/runtime/src/index";
import { currentProtocols } from "../../../packages/runtime/test/current-fixtures";
import { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import { JsonFileTrajectoryStore } from "../../../packages/storage/src/index";
import type { SupervisorOwnership } from "../../../packages/storage/src/supervisor-ownership";
import type { TriggerStore } from "../../../packages/storage/src/trigger-store";
import { cancelTrigger, workTrigger } from "../../../packages/runtime/test/trigger-fixtures";
import { admitTrigger } from "../src/runtime/trigger-admission";
import { WorkerScheduler } from "../src/runtime/worker-scheduler";
import { SupervisorWorkerProcess, type WorkerProgress } from "../src/runtime/worker-process";
import { createWorkerProcessRegistration } from "../src/runtime/worker-process-registry";
import { resolveLazyGoalHomePaths, resolveProjectHomePaths } from "../../../packages/config/src/index";
import { createDesktopHttpServer } from "../src/desktop-http";
import { createRuntimeComposition, resolveAgentDefinition } from "../src/runtime";
import { TOOL_WORKFLOW_WINDOW_TOKENS } from "./support/tool-workflow-window";

const require = createRequire(import.meta.url);
require("./support/scripted-model-fetch.cjs");
const execFileAsync = promisify(execFile);

const TOKEN = "desktop-http-test-token";
const ORIGIN = "tauri://localhost";
const GOAL_ID = "shared-goal";
const QUESTION_INTENT = "Ask the user one question, then wait for input.";
const APPROVAL_INTENT = "Run the approval fixture";
const PRIMARY_MODEL = { name: "primary", modelId: "gpt-4o-mini" } as const;

test("desktop resumes an OpenAI Responses Goal and replays the committed function result", { timeout: 25_000 }, async () => {
    const environment = await createHotReloadEnvironment();
    const requests: Array<{ url: string | undefined; input: Array<Record<string, unknown>> }> = [];
    const modelId = "gpt-4o-mini";
    const model = createServer(async (request, response) => {
        if (request.method === "GET") {
            response.setHeader("Content-Type", "application/json");
            response.end(JSON.stringify({ data: [{ id: modelId }] }));
            return;
        }
        let body = "";
        for await (const part of request) body += part;
        const { input } = JSON.parse(body);
        requests.push({ url: request.url, input });
        const answered = input.some((item: Record<string, unknown>) => item.role === "user"
            && JSON.stringify(item.content).includes("Proceed with the fixture."));
        // 新协议：无工具调用的普通正文就是终答；只有公开提问仍需要工具调用。
        const output = answered
            ? [{ type: "message", id: "msg_complete", role: "assistant", status: "completed",
                content: [{ type: "output_text", text: "Responses goal completed" }] }]
            : [{ type: "function_call", id: "fc_ask", call_id: "call_ask", name: "ask_user",
                arguments: JSON.stringify({ questions: [{
                    header: "Verification", question: "What should I do?", options: [], multiSelect: false,
                }] }), status: "completed" }];
        const event = { type: "response.completed", response: { status: "completed", output } };
        response.writeHead(200, { "Content-Type": "text/event-stream" });
        response.end(`data: ${JSON.stringify(event)}\n\n`);
    });
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    try {
        model.listen(0, "127.0.0.1");
        await once(model, "listening");
        const address = model.address();
        assert.ok(address !== null && typeof address !== "string");
        await environment.writeRawSettings(JSON.stringify({ providers: {
            openai: { primary: { protocol: "responses", apiKey: "fixture",
                baseUrl: `http://127.0.0.1:${address.port}/v1`,
                models: [{ id: modelId, contextWindow: 128_000, maxOutputTokens: 4096 }],
            } },
        } }));
        const request = createClient((await server.start(0)).origin);
        const opened = await openProjectByDirectory(request, environment.project);
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const goals = `/api/projects/${readString(opened.body, "projectId")}/goals`;
        const created = await request(goals, { method: "POST", body: {
            goalId: "responses-goal", inputId: "responses-start", intent: "Run Responses verification.",
            name: "primary", modelId,
        } });
        assert.equal(created.status, 202, JSON.stringify(created.body));
        const path = `${goals}/responses-goal`;
        const waiting = await waitForSession(request, path, session => session.waitingFor === "ask_user", 10_000);
        const answer = await request(`${path}/inputs`, { method: "POST", body: {
            kind: "respond", inputId: "responses-answer", runId: waiting.runId,
            requestId: requireRequestId(readInteraction(waiting)),
            response: { kind: "reply_to_question", content: "Proceed with the fixture." },
        } });
        assert.equal(answer.status, 202, JSON.stringify(answer.body));
        await waitForSession(request, path, session => session.runStatus === "completed", 10_000);
        assert.ok(requests.length >= 2);
        assert.ok(requests.every(request => request.url === "/v1/responses"));
        assert.ok(requests.at(-1)?.input.some(item => item.type === "function_call_output" && item.call_id === "call_ask"));
    } finally {
        try { await server.close(); } finally {
            model.close();
            await environment.cleanup();
        }
    }
});

test("desktop sends text attachment snapshots only to the requested Run", { timeout: 60_000 }, async () => {
    const environment = await createHotReloadEnvironment();
    const inputs: Array<{ role: string; content: string }[]> = [];
    const modelId = "gpt-4o-mini";
    const model = createServer(async (request, response) => {
        let body = "";
        for await (const part of request) body += part;
        if (request.method === "GET") {
            response.writeHead(200, { "Content-Type": "application/json" });
            response.end(JSON.stringify({ data: [{ id: modelId }] }));
            return;
        }
        const { input } = JSON.parse(body);
        inputs.push(input);
        const output = [{ type: "message", id: "msg_attachment_complete", role: "assistant", status: "completed",
            content: [{ type: "output_text", text: "Attachment verification complete." }] }];
        response.writeHead(200, { "Content-Type": "text/event-stream" });
        response.end(`data: ${JSON.stringify({ type: "response.completed", response: { status: "completed", output } })}\n\n`);
    });
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    try {
        model.listen(0, "127.0.0.1");
        await once(model, "listening");
        const address = model.address();
        assert.ok(address !== null && typeof address !== "string");
        await environment.writeRawSettings(JSON.stringify({ providers: {
            openai: { primary: { protocol: "responses", apiKey: "fixture",
                baseUrl: `http://127.0.0.1:${address.port}/v1`,
                models: [{ id: modelId, contextWindow: 128_000, maxOutputTokens: 4096 }],
            } },
        } }));
        const request = createClient((await server.start(0)).origin);
        const opened = await openProjectByDirectory(request, environment.project);
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const httpProject = `/api/projects/${readString(opened.body, "projectId")}`;
        const goalId = "text-attachment-goal";
        const goal = `${httpProject}/goals/${goalId}`;
        const summary = (file: string) => createHash("sha256").update(file).digest("hex");
        const create = {
            kind: "create_session", intentId: "new-attachment-input", inputId: "new-attachment-input",
            goalId, intent: "Review the attached log.", name: "primary", modelId,
            textAttachments: [{ kind: "upload", name: "build.log", text: "ATTACH_FIRST_BODY" }],
        };
        const post = (body: unknown) => request(`${httpProject}/control`, { method: "POST", body });
        const tooLarge = await post({ ...create, textAttachments: [{ kind: "upload", name: "big.txt", text: "字".repeat(11000) }] });
        assert.equal(tooLarge.status, 413, JSON.stringify(tooLarge.body));
        const denied = await post({ ...create, textAttachments: [{ kind: "upload", name: ".env", text: "SECRET=example" }] });
        assert.equal(denied.status, 400, JSON.stringify(denied.body));

        const started = await post(create);
        assert.equal(started.status, 202, JSON.stringify(started.body));
        const firstRun = await waitForSession(request, goal, session => session.runStatus === "completed");
        assert.equal((await post(create)).body.status, "existing");
        assert.equal((await post({ ...create, textAttachments: [{ ...create.textAttachments[0], text: "different" }] })).status, 409);
        assert.ok(inputs.some(input => input.some(message => message.role === "user"
            && message.content?.includes('"source":"lazygoal_text_attachments"')
            && message.content.includes("ATTACH_FIRST_BODY"))));

        const sourcePath = join(environment.project, "sample.ts");
        await writeFile(sourcePath, "const value = 1;");
        const otherDirectory = join(environment.project, "..", "other");
        await mkdir(otherDirectory);
        const wrongScope = await openProjectByDirectory(request, otherDirectory);
        const follow = {
            kind: "session_input", intentId: "next-attachment-input", goalId,
            input: {
                kind: "message", inputId: "next-attachment-input", runId: firstRun.runId, content: "Review both current inputs.",
                textAttachments: [
                    { kind: "workspace-file", path: "sample.ts", digest: summary("ATTACH_PROJECT_BODY") },
                    { kind: "selection", name: "sample.ts", path: "sample.ts", startLine: 1, endLine: 1, text: "ATTACH_DRAFT_BODY" },
                ],
            },
        };
        assert.equal(wrongScope.status, 200, JSON.stringify(wrongScope.body));
        const wrongProject = `/api/projects/${readString(wrongScope.body, "projectId")}`;
        const other = await request(`${wrongProject}/control`, { method: "POST", body: follow });
        assert.equal(other.status, 404, JSON.stringify(other.body));
        for (let elapsed = 0; elapsed < 10_000; elapsed += 100) {
            const detail = await request(goal + "?view=state");
            if ((detail.body.goal as { continuation?: { available?: boolean } } | undefined)?.continuation?.available) break;
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        const stale = await post(follow);
        assert.equal(stale.body.error, "ATTACHMENT_STALE", JSON.stringify(stale.body));
        await writeFile(sourcePath, "ATTACH_PROJECT_BODY");
        const next = await post(follow);
        assert.equal(next.status, 202, JSON.stringify(next.body));
        const secondRun = await waitForSession(request, goal, session => session.runId !== firstRun.runId && session.runStatus === "completed");
        await writeFile(sourcePath, "on-disk source changed");
        assert.equal((await post(follow)).body.status, "existing");
        const providerMessage = inputs.flat().find(message => message.role === "user" && message.content?.includes("ATTACH_DRAFT_BODY"));
        assert.ok(providerMessage?.content.includes("ATTACH_PROJECT_BODY"));
        assert.ok(!providerMessage?.content.includes("ATTACH_FIRST_BODY"));
        assert.notEqual(secondRun.runId, firstRun.runId);
        assert.equal(await readFile(sourcePath, "utf8"), "on-disk source changed");
    } finally {
        try { await server.close(); } finally {
            model.close();
            await environment.cleanup();
        }
    }
});

test("desktop publishes streamed answer text and commits the reply only once the response settles", {
    timeout: 25_000,
}, async () => {
    const environment = await createHotReloadEnvironment();
    const modelId = "gpt-4o-mini";
    const opening = "Responses answer";
    const closing = " committed once";
    const text = opening + closing;
    let openStream!: () => void;
    const streamOpened = new Promise<void>(resolve => { openStream = resolve; });
    let sendOpeningDelta!: () => void;
    const openingDeltaSent = new Promise<void>(resolve => { sendOpeningDelta = resolve; });
    let releaseTerminal!: () => void;
    const terminalReleased = new Promise<void>(resolve => { releaseTerminal = resolve; });
    const model = createServer(async (request, response) => {
        if (request.method === "GET") {
            response.setHeader("Content-Type", "application/json");
            response.end(JSON.stringify({ data: [{ id: modelId }] }));
            return;
        }
        for await (const part of request) void part;
        // 订阅建立后再放行，避免部分正文在观察者挂上之前流失。
        await streamOpened;
        response.writeHead(200, { "Content-Type": "text/event-stream" });
        const send = (event: unknown): void => { response.write(`data: ${JSON.stringify(event)}\n\n`); };
        // 新协议没有可扣留的完成工具参数：终答就是普通正文。开场增量在响应结束前公开，
        // 收尾增量与终态一起到达，答复只在 Run 提交终态时落盘。
        send({ type: "response.output_item.added", output_index: 0, item: {
            type: "message", id: "msg_complete", role: "assistant", status: "in_progress",
            content: [{ type: "output_text", text: "" }],
        } });
        send({
            type: "response.output_text.delta", output_index: 0, content_index: 0,
            item_id: "msg_complete", delta: opening,
        });
        sendOpeningDelta();
        await terminalReleased;
        send({
            type: "response.output_text.delta", output_index: 0, content_index: 0,
            item_id: "msg_complete", delta: closing,
        });
        send({ type: "response.completed", response: { id: "resp_answer", status: "completed", output: [{
            type: "message", id: "msg_complete", role: "assistant", status: "completed",
            content: [{ type: "output_text", text }],
        }] } });
        response.end();
    });
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    let events: SseReader | undefined;
    try {
        model.listen(0, "127.0.0.1");
        await once(model, "listening");
        const address = model.address();
        assert.ok(address !== null && typeof address !== "string");
        await environment.writeRawSettings(JSON.stringify({ providers: {
            openai: { primary: { protocol: "responses", apiKey: "fixture",
                baseUrl: `http://127.0.0.1:${address.port}/v1`,
                models: [{ id: modelId, contextWindow: 128_000, maxOutputTokens: 4096 }],
            } },
        } }));
        const origin = (await server.start(0)).origin;
        const request = createClient(origin);
        const opened = await openProjectByDirectory(request, environment.project);
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const goals = `/api/projects/${readString(opened.body, "projectId")}/goals`;
        const created = await request(goals, { method: "POST", body: {
            goalId: "responses-no-preview-goal", inputId: "responses-no-preview-start",
            intent: "Complete the Responses preview fixture.", name: "primary", modelId,
        } });
        assert.equal(created.status, 202, JSON.stringify(created.body));
        const path = `${goals}/responses-no-preview-goal`;
        events = await openEventStream(origin, `${path}/events`);
        const sync = await events.next(10_000);
        assert.equal(sync?.type, "state_sync");
        openStream();

        await openingDeltaSent;
        await readStreamedAnswerText(events, opening, 10_000);
        await assertNoCommittedAnswer(events, 400);

        releaseTerminal();
        const answers = await readCommittedAnswers(events, 20_000);
        await waitForSession(request, path, session => session.runStatus === "completed", 10_000);
        assert.equal(answers.length, 1, "the formal reply must appear once after it is committed");
        assert.equal(readString(answers[0]!, "content"), text);
    } finally {
        await events?.close();
        try { await server.close(); } finally {
            model.close();
            await environment.cleanup();
        }
    }
});

test("desktop binds a question answer to the model saved before the answer commit", {
    timeout: 65_000,
}, async () => {
    const environment = await createHotReloadEnvironment();
    const projectB = join(dirname(environment.project), "question-project-b");
    await mkdir(projectB);
    const captures = join(dirname(environment.project), "question-model-calls.jsonl");
    const release = join(dirname(environment.project), "release-answered-model");
    const answer = "Use the selected question model.";
    environment.env.SCRIPTED_MODEL_CAPTURE_PATH = captures;
    environment.env.SCRIPTED_MODEL_CAPTURE_INTENT = "Question model order";
    environment.env.SCRIPTED_MODEL_RESUME_CONTENT = answer;
    environment.env.SCRIPTED_MODEL_RESUME_RELEASE = release;
    await environment.writeRawSettings(JSON.stringify({
        providers: { "openai-compatible": { primary: {
            apiKey: "scripted-question-test", baseUrl: "http://127.0.0.1:9/v1",
            models: [
                { id: "gpt-4o-mini", contextWindow: 200_000, maxOutputTokens: 4_096, tools: true },
                { id: "model-next", contextWindow: 200_000, maxOutputTokens: 4_096, tools: true },
            ],
        } } },
        selection: { family: "openai-compatible", name: "primary", model: "gpt-4o-mini" },
    }));
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    try {
        const request = createClient((await server.start(0)).origin);
        async function question(directory: string, label: string) {
            const opened = await openProjectByDirectory(request, directory);
            assert.equal(opened.status, 200, JSON.stringify(opened.body));
            const goals = `/api/projects/${readString(opened.body, "projectId")}/goals`;
            const created = await request(goals, { method: "POST", body: {
                goalId: "shared-question", inputId: `question-${label}`, intent: `Question model order ${label}.`, ...PRIMARY_MODEL,
            } });
            assert.equal(created.status, 202, JSON.stringify(created.body));
            const path = `${goals}/shared-question`;
            const wait = await waitForSession(request, path, session => session.waitingFor === "ask_user");
            const switchModel = (runId = wait.runId) => request(`${path}/model-selection`, { method: "POST", body: {
                runId, commitRevision: wait.commitRevision, name: "primary", modelId: "model-next",
            } });
            const sendAnswer = () => request(`${path}/inputs`, { method: "POST", body: {
                kind: "respond", inputId: `question-answer-${label}`, runId: wait.runId,
                requestId: requireRequestId(readInteraction(wait)), response: { kind: "reply_to_question", content: answer },
            } });
            return { path, wait, switchModel, sendAnswer };
        }
        const a = await question(environment.project, "A");
        const b = await question(projectB, "B");
        assert.equal((await a.switchModel("old-run")).status, 409);
        const switched = await a.switchModel();
        assert.equal(switched.status, 200, JSON.stringify(switched.body));
        const stale = await a.switchModel();
        assert.equal(stale.status, 409, JSON.stringify(stale.body));
        assert.equal(stale.body.error, "stale_revision");
        const unchanged = readSession((await request(`${b.path}?view=state`)).body);
        assert.equal(unchanged.commitRevision, b.wait.commitRevision);
        assert.deepEqual(unchanged.interaction, b.wait.interaction);

        const replies = Promise.all([a.sendAnswer(), b.sendAnswer()]);
        await waitForSession(request, b.path, session => session.runStatus === "running" && session.interaction === undefined);
        const tooLate = await b.switchModel();
        assert.equal(tooLate.status, 409, JSON.stringify(tooLate.body));
        await writeFile(release, "continue");
        for (const reply of await replies) assert.equal(reply.status, 202, JSON.stringify(reply.body));
        for (const goal of [a, b]) {
            await waitForSession(request, goal.path, session => session.runId === goal.wait.runId && session.runStatus === "completed");
        }
        const calls = (await readFile(captures, "utf8")).trim().split("\n")
            .map(line => JSON.parse(line) as { model: string; messages: string });
        assert.equal(calls.find(call => call.messages.includes("Question model order A.") && call.messages.includes(answer))?.model, "model-next");
        assert.equal(calls.find(call => call.messages.includes("Question model order B.") && call.messages.includes(answer))?.model, "gpt-4o-mini");
    } finally {
        await writeFile(release, "continue");
        await server.close();
        await environment.cleanup();
    }
});

test("desktop starts a Spec Run and saves a corrected draft without Python on PATH", {
    timeout: 60_000,
}, async () => {
    const environment = await createHotReloadEnvironment();
    await environment.writeSettings("primary", "gpt-4o-mini", 200_000);
    environment.env.PATH = join(dirname(environment.project), "no-python");
    await mkdir(environment.env.PATH);
    await symlink("/usr/bin/git", join(environment.env.PATH, "git"));
    environment.env.SCRIPTED_MODEL_SPEC_DRAFT = fileURLToPath(new URL("./support/spec-plan-draft.md", import.meta.url));
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    try {
        const request = createClient((await server.start(0)).origin);
        const opened = await openProjectByDirectory(request, environment.project);
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const goals = `/api/projects/${readString(opened.body, "projectId")}/goals`;
        const created = await request(goals, { method: "POST", body: { goalId: "desktop-spec", inputId: "spec-create", intent: QUESTION_INTENT, ...PRIMARY_MODEL } });
        assert.equal(created.status, 202, JSON.stringify(created.body));
        const goalPath = `${goals}/desktop-spec`;
        const waiting = await waitForSession(request, goalPath, session => session.waitingFor === "ask_user" || session.runStatus === "failed", 15_000);
        assert.equal(waiting.waitingFor, "ask_user", JSON.stringify((await request(`${goalPath}?view=state`)).body.goal));
        await answerPendingQuestion(request, goalPath, waiting.runId, readInteraction(waiting), "spec-answer");
        await waitForExecutionInactive(request, goalPath);
        const command = { kind: "spec", inputId: "spec-start", content: "Design a small desktop interaction." };
        const accepted = await request(`${goalPath}/inputs`, { method: "POST", body: command });
        assert.equal(accepted.status, 202, JSON.stringify(accepted.body));
        const completed = await waitForSession(request, goalPath, session =>
            session.runId !== waiting.runId && (session.runStatus === "completed" || session.runStatus === "failed"), 15_000);
        assert.equal(completed.runStatus, "completed", JSON.stringify(completed));
        const draft = await request(`${goalPath}/spec-drafts/${completed.runId}`);
        assert.equal(draft.status, 200, JSON.stringify(draft.body));
        assert.equal(draft.body.feature, "demo-valid");
        assert.equal(draft.body.content, await readFile(environment.env.SCRIPTED_MODEL_SPEC_DRAFT, "utf8"));
    } finally {
        await server.close();
        await environment.cleanup();
    }
});

test("Desktop only settles a committed Stop for an exited Worker, then allows Archive", {
    timeout: 15_000,
}, async t => {
    const environment = await createHotReloadEnvironment();
    const externalId = "recovery-fixture-owner";
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env, externalId });
    let scheduler: WorkerScheduler | undefined;
    const originalPump = WorkerScheduler.prototype.pump;
    t.mock.method(WorkerScheduler.prototype, "pump", function (this: WorkerScheduler) {
        scheduler = this;
        return originalPump.call(this);
    });
    const spawn = t.mock.method(SupervisorWorkerProcess, "start", async () => {
        throw new Error("Finalizing an existing Stop must not start a Worker");
    });
    try {
        const request = createClient((await server.start(0)).origin);
        const opened = await openProjectByDirectory(request, environment.project);
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const projectId = readString(opened.body, "projectId");
        const projectPath = `/api/projects/${projectId}`;
        const dataDirectory = projectDataDirectory(environment.env, projectId);
        const fixture = scheduler as unknown as {
            readonly options: { owner: SupervisorOwnership; triggers: TriggerStore; goals: JsonFileGoalStore };
            readonly workers: Map<string, unknown>;
        };
        const { owner, triggers, goals } = fixture.options;
        const workspace = { mode: "shared" as const, projectRoot: environment.project, executionRoot: environment.project };
        const principal = { role: "user" as const, externalId, mayCreateGoal: true, goalIds: [] };
        const never = { async generate() { throw new Error("The fixture must not call a model"); } };
        const archive = (goalId: string, attempt: string) => request(`${projectPath}/api/control`, {
            method: "POST", body: { kind: "goal_archive", intentId: `archive-${goalId}-${attempt}`, goalId, archived: true },
        });
        const trajectory = new JsonFileTrajectoryStore(join(dataDirectory, "goals"));

        for (const state of ["historic-stop", "new-exit", "no-stop", "unreachable", "legacy-unconfirmed", "live"] as const) {
            const goalId = state;
            const runId = `run-${state}`;
            const workerId = `worker-${state}`;
            const generation = `generation-${state}`;
            const trigger = workTrigger(`start-${state}`, "Check an isolated Run", { role: "external", externalId });
            const accepted = await admitTrigger(owner, triggers, goals, never, trigger, principal, async (intent) => ({
                goal: createGoal({
                    ...currentProtocols, id: goalId, runId, intent, promptBundleVersion: 1,
                    modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
                    profile: { id: "default", systemPrompt: "Test", instructions: [], toolIds: [] },
                }),
                authorization: { workspace, toolIds: [] },
            }));
            assert.equal(accepted.kind, "accepted");
            assert.equal(await triggers.claimNextGoal(owner, workerId, generation, goalId), goalId);
            const created = (await goals.restore(goalId))!;
            const started = transition(created.state.run, { kind: "start" });
            assert.ok(started.ok);
            const requestId = `stop-${state}`;
            if (state !== "no-stop") triggers.receive(cancelTrigger(requestId, goalId, runId));
            await goals.save({ ...created, state: { ...created.state, run: {
                ...started.state,
                ...(state === "no-stop" ? {} : { interruption: { requestId, status: "requested" } }),
                ...(state === "historic-stop" ? { pendingAction: {
                    action: { actionId: "started-action", toolId: "read_file", input: { path: "unfinished.txt" } },
                    status: "approved", attemptsStarted: 1,
                } } : {}),
            } } });
            const exitId = `exit-${state}`;
            const exitConfirmed = state !== "unreachable" && state !== "legacy-unconfirmed";
            triggers.receive({
                id: exitId,
                name: state === "unreachable" ? "Worker unreachable" : "Worker exited",
                type: "lifecycle", source: { role: "supervisor" }, target: "supervisor",
                payload: { action: "exited", outcome: "unexpected",
                    ...(exitConfirmed ? { processExit: { workerId, generation } } : {}),
                }, sentAt: new Date().toISOString(),
            });
            triggers.markRouted(exitId);
            await assert.rejects(triggers.recordWorkerRecovery(owner, {
                goalId, workerId, generation: "wrong-generation", lifecycleTriggerId: exitId,
            }), /active Goal binding/);
            await triggers.recordWorkerRecovery(owner, { goalId, workerId, generation, lifecycleTriggerId: exitId });
            if (state === "live") {
                fixture.workers.set(workerId, { workerId, generation, projectRoot: workspace.projectRoot,
                    executionRoot: workspace.executionRoot, process: {
                        assignedGoalId: goalId, confirmedExit: false, async detach() {}, async terminate() {}, async probe() { return 1234; },
                    } });
            }
            assert.equal((await archive(goalId, "before")).body.error, "goal_not_terminal");
        }

        // Reopen the same project to exercise startup settlement over an existing on-disk checkpoint.
        fixture.workers.delete("worker-live");
        assert.equal((await request(projectPath, { method: "DELETE" })).status, 204);
        await createWorkerProcessRegistration(dataDirectory, "worker-new-exit", "generation-new-exit", workspace, []);
        await createWorkerProcessRegistration(dataDirectory, "worker-live", "generation-live", workspace, []);
        t.mock.method(SupervisorWorkerProcess, "attach", async (options: Parameters<typeof SupervisorWorkerProcess.attach>[0]) => {
            if (options.workerId !== "worker-live") throw new Error("Exited Worker's channel is unavailable");
            return {
                assignedGoalId: "live", confirmedExit: false, remoteOperationActive: true,
                onExit() {}, setOfflineProgressHandler() {}, async replayOfflineMessages() {},
                async detach() {}, async terminate() {}, async probe() { return 1234; },
            } as unknown as SupervisorWorkerProcess;
        });
        assert.equal((await openProjectByDirectory(request, environment.project)).status, 200);
        assert.ok(scheduler);
        await scheduler.pump();
        await scheduler.pump();

        const triggersAfterReopen = () => (scheduler as unknown as { options: { triggers: TriggerStore } }).options.triggers;
        for (const state of ["historic-stop", "new-exit", "no-stop", "unreachable", "legacy-unconfirmed", "live"] as const) {
            const settled = state === "historic-stop" || state === "new-exit";
            const path = `${projectPath}/goals/${state}`;
            const session = readSession((await request(`${path}?view=state`)).body);
            assert.equal(session.runStatus, settled ? "cancelled" : "running", state);
            assert.equal((session.interruption as { status: string } | undefined)?.status,
                settled ? "finished" : state === "no-stop" ? undefined : "requested", state);
            if (state === "no-stop") assert.equal(session.needsRecovery, true);
            const events = await trajectory.read({ goalId: state, runId: `run-${state}` });
            assert.equal(events.filter(event => event.eventType === "run_cancelled").length, settled ? 1 : 0, state);
            assert.equal(events.filter(event => event.eventType === "run_interrupted_action_unknown").length,
                state === "historic-stop" ? 1 : 0, state);
            const archived = await archive(state, "after");
            assert.equal(archived.status, settled ? 200 : 409, JSON.stringify(archived.body));
            if (settled) {
                assert.equal(archived.body.status, "accepted");
                assert.equal(triggersAfterReopen().routeStatus(`stop-${state}`), "routed");
                const listed = await request(`${projectPath}/goals`);
                assert.ok((listed.body.goals as Array<{ goalId: string; archived?: boolean }>)
                    .some(goal => goal.goalId === state && goal.archived === true));
            }
        }
        assert.equal(spawn.mock.callCount(), 0);
    } finally {
        await server.close();
        await environment.cleanup();
    }
});

test("Desktop Stop confirms durable admission while a Worker is stalled, then settles only its original Run", {
    timeout: 15_000,
}, async t => {
    const environment = await createHotReloadEnvironment();
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env, externalId: "stop-fixture-owner" });
    const gate = {
        entered: Promise.withResolvers<void>(),
        deliver: Promise.withResolvers<void>(),
        delivered: Promise.withResolvers<void>(),
        releaseModel: Promise.withResolvers<void>(),
    };
    let scheduler: WorkerScheduler | undefined;
    const originalPump = WorkerScheduler.prototype.pump;
    t.mock.method(WorkerScheduler.prototype, "pump", function (this: WorkerScheduler) {
        scheduler = this;
        return originalPump.call(this);
    });
    try {
        const request = createClient((await server.start(0)).origin);
        const opened = await openProjectByDirectory(request, environment.project);
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const projectId = readString(opened.body, "projectId");
        assert.ok(scheduler);
        const fixture = scheduler as unknown as {
            readonly options: { owner: SupervisorOwnership; triggers: TriggerStore; goals: JsonFileGoalStore };
            readonly workers: Map<string, TestWorkerSlot>;
        };
        const { owner, triggers, goals } = fixture.options;
        type TestWorkerSlot = {
            workerId: string; generation: string; projectRoot: string; executionRoot: string;
            process: {
                assignedGoalId: string | undefined;
                cancel(goalId: string, runId: string, inputId: string): Promise<WorkerProgress>;
                acknowledgeProgress(): void; confirmTerminal(): void;
                close(): Promise<void>; detach(): Promise<void>; terminate(): Promise<void>;
            };
        };
        const workspace = { mode: "shared" as const, projectRoot: environment.project, executionRoot: environment.project };
        const principal = { role: "user" as const, externalId: "stop-fixture-owner", mayCreateGoal: true, goalIds: [] };
        const model = { async generate() { throw new Error("No model is used to create these test Goals"); } };
        let stopCommands = 0;
        let aborts = 0;
        async function bind(goalId: string, stop: TestWorkerSlot["process"]["cancel"]) {
            const runId = "run-" + goalId;
            const trigger = workTrigger("start-" + goalId, "Check an isolated test Run", { role: "external", externalId: principal.externalId });
            const accepted = await admitTrigger(owner, triggers, goals, model, trigger, principal, async (intent) => ({
                goal: createGoal({
                    ...currentProtocols, id: goalId, runId, intent, promptBundleVersion: 1,
                    modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
                    profile: { id: "default", systemPrompt: "Test", instructions: [], toolIds: [] },
                }),
                authorization: { workspace, toolIds: [] },
            }));
            assert.equal(accepted.kind, "accepted");
            const workerId = "worker-" + goalId;
            const generation = "generation-" + goalId;
            assert.equal(await triggers.claimNextGoal(owner, workerId, generation, goalId), goalId);
            const process: TestWorkerSlot["process"] = {
                assignedGoalId: goalId, cancel: stop, acknowledgeProgress() {},
                confirmTerminal() { process.assignedGoalId = undefined; },
                async close() {}, async detach() {}, async terminate() {},
            };
            fixture.workers.set(workerId, { ...workspace, workerId, generation, process });
            return { goalId, runId };
        }
        const trajectory = new JsonFileTrajectoryStore(join(projectDataDirectory(environment.env, projectId), "goals"));
        const runner = new Runner({ store: goals, trajectoryStore: trajectory, executor: {
            async decide({ control }) {
                assert.ok(control?.signal);
                control.signal.addEventListener("abort", () => { aborts++; }, { once: true });
                gate.entered.resolve();
                await gate.releaseModel.promise;
                return { kind: "decision", decision: { kind: "complete", summary: "Late model answer", evidenceSequences: [] } };
            },
            async think() { throw new Error("No Think in this test"); },
        } });
        let execution: ReturnType<Runner["runUntilBlocked"]>;
        const a = await bind("stalled-a", async (goalId, runId, inputId) => {
            stopCommands++;
            await gate.deliver.promise;
            const result = await runner.interrupt({ goalId, runId }, inputId, {
                digest: computeSessionInputDigest({ kind: "interrupt", inputId, runId }),
            });
            assert.ok(result.ok);
            gate.delivered.resolve();
            const settled = await execution;
            assert.ok(settled.ok);
            return { kind: "terminal", status: "cancelled" };
        });
        execution = runner.runUntilBlocked(a);
        await gate.entered.promise;
        const b = await bind("separate-b", async () => ({
            kind: "rejected", code: "INTERRUPT_CONFLICT", message: "The test Worker explicitly declined",
        }));
        const initialB = (await goals.restore(b.goalId))!;
        const startedB = transition(initialB.state.run, { kind: "start" });
        assert.ok(startedB.ok);
        await goals.save({ ...initialB, state: { ...initialB.state, run: startedB.state } });

        const inputs = (goalId: string, id: string) => `/api/projects/${projectId}/goals/${goalId}/inputs/${id}`;
        const command = (goalId: string, runId: string, inputId: string) => ({
            kind: "session_input", goalId, intentId: inputId,
            input: { kind: "interrupt", runId, inputId },
        });
        const send = (goalId: string, runId: string, inputId: string) => request(
            `/api/projects/${projectId}/api/control`, { method: "POST", body: command(goalId, runId, inputId) },
        );
        const first = await send(a.goalId, a.runId, "stop-a");
        assert.equal(first.status, 202, JSON.stringify(first.body));
        assert.equal(first.body.status, "accepted");
        const pending = (await request(inputs(a.goalId, "stop-a"))).body.receipt as Record<string, unknown>;
        assert.equal(pending.status, "pending");
        assert.equal(pending.targetRunId, a.runId);
        assert.equal(pending.appliedRunId, undefined);
        const replay = await send(a.goalId, a.runId, "stop-a");
        assert.equal(replay.status, 200, JSON.stringify(replay.body));
        assert.equal(replay.body.status, "existing");
        assert.equal((await send(a.goalId, "wrong-run", "stop-a")).body.error, "INPUT_CONFLICT");
        assert.equal((await send(b.goalId, b.runId, "stop-a")).body.error, "INPUT_CONFLICT");
        assert.equal((await send(a.goalId, a.runId, "second-stop-a")).body.error, "INTERRUPT_CONFLICT");
        assert.equal((await send(a.goalId, "wrong-run", "new-stale-stop")).body.error, "RUN_NOT_FOUND");

        // 无法得到 A 的进度仍可派发另一个 Goal，明确的拒绝从同一持久收据查询。
        const other = await send(b.goalId, b.runId, "stop-b");
        assert.equal(other.status, 202, JSON.stringify(other.body));
        await scheduler.pump();
        const rejected = await waitForInputReceipt(request, inputs(b.goalId, "stop-b"), receipt => receipt.status === "rejected");
        assert.equal(rejected.rejection, "INTERRUPT_CONFLICT");
        assert.equal((await goals.restore(b.goalId))?.state.run.status, "running");
        assert.equal((await send(b.goalId, b.runId, "stop-b")).status, 200);
        assert.equal(stopCommands, 1);
        assert.equal((await goals.restore(a.goalId))?.state.run.status, "running");

        gate.deliver.resolve();
        await gate.delivered.promise;
        const acknowledged = await waitForInputReceipt(request, inputs(a.goalId, "stop-a"), receipt => receipt.status === "applied");
        assert.equal(acknowledged.appliedRunId, a.runId);
        const stopping = readSession((await request(`/api/projects/${projectId}/goals/${a.goalId}?view=state`)).body);
        assert.equal(stopping.runStatus, "running");
        assert.equal(stopping.queuePauseReason, "user_interrupt");
        assert.equal((stopping.interruption as { readonly status: string } | undefined)?.status, "requested");
        assert.equal(aborts, 1);
        gate.releaseModel.resolve();
        await waitForExecutionInactive(request, `/api/projects/${projectId}/goals/${a.goalId}`);
        const stopped = await goals.restore(a.goalId);
        assert.equal(stopped?.state.run.status, "cancelled");
        assert.equal(stopped?.state.run.interruption?.status, "finished");
        assert.equal(stopped?.state.inputLedger?.filter(record => record.kind === "interrupt").length, 1);
        assert.equal(triggers.routeStatus("stop-a"), "routed");
        assert.equal(stopCommands, 1);

        const failedDelivery = Promise.withResolvers<void>();
        const c = await bind("recover-c", async () => {
            failedDelivery.resolve();
            throw new Error("Worker connection disappeared after durable admission");
        });
        const beforeC = (await goals.restore(c.goalId))!;
        const startC = transition(beforeC.state.run, { kind: "start" });
        assert.ok(startC.ok);
        await goals.save({ ...beforeC, state: { ...beforeC.state, run: startC.state } });
        await createWorkerProcessRegistration(projectDataDirectory(environment.env, projectId), "worker-recover-c", "generation-recover-c", workspace, []);
        const savedC = await send(c.goalId, c.runId, "stop-recover-c");
        assert.equal(savedC.status, 202);
        await failedDelivery.promise;
        assert.equal(triggers.routeStatus("stop-recover-c"), "unrouted");
        assert.equal((await request(inputs(c.goalId, "stop-recover-c"))).body.found, true);

        assert.equal((await request(`/api/projects/${projectId}`, { method: "DELETE" })).status, 204);
        const recoveredStop = Promise.withResolvers<string>();
        t.mock.method(SupervisorWorkerProcess, "attach", async (options: Parameters<typeof SupervisorWorkerProcess.attach>[0]) => {
            assert.equal(options.workerId, "worker-recover-c");
            const resumedRunner = new Runner({ store: options.goals, trajectoryStore: trajectory, executor: {
                async decide() { throw new Error("Recovery must not run the model before replaying Stop"); },
                async think() { throw new Error("Recovery must not run Think"); },
            } });
            const reacquired = {
                assignedGoalId: c.goalId as string | undefined, remoteOperationActive: true,
                onExit() {}, setOfflineProgressHandler() {}, async replayOfflineMessages() {}, async probe() { return 1234; },
                async cancel(goalId: string, runId: string, inputId: string): Promise<WorkerProgress> {
                    assert.deepEqual({ goalId, runId }, c);
                    recoveredStop.resolve(inputId);
                    const applied = await resumedRunner.interrupt(c, inputId, {
                        digest: computeSessionInputDigest({ kind: "interrupt", inputId, runId }),
                    });
                    assert.ok(applied.ok);
                    return { kind: "terminal", status: "cancelled" };
                },
                acknowledgeProgress() {}, confirmTerminal() { reacquired.assignedGoalId = undefined; },
                async close() {}, async detach() {}, async terminate() {},
            };
            return reacquired as unknown as SupervisorWorkerProcess;
        });
        const reopened = await openProjectByDirectory(request, environment.project);
        assert.equal(reopened.status, 200, JSON.stringify(reopened.body));
        assert.equal(await recoveredStop.promise, "stop-recover-c");
        await waitForExecutionInactive(request, `/api/projects/${projectId}/goals/${c.goalId}`);
        const recovered = await request(inputs(c.goalId, "stop-recover-c"));
        assert.equal((recovered.body.receipt as Record<string, unknown>)?.appliedRunId, c.runId);
        assert.equal((await send(c.goalId, c.runId, "stop-recover-c")).status, 200);
        const recoveredGoalStore = (scheduler as unknown as { options: { goals: JsonFileGoalStore } }).options.goals;
        const afterC = (await recoveredGoalStore.restore(c.goalId))!;
        const successor = createGoal({ ...currentProtocols, id: c.goalId, runId: "next-run", intent: "New work",
            promptBundleVersion: 1, profile: afterC.definition.profile, modelSelection: DEFAULT_GOAL_MODEL_SELECTION });
        await recoveredGoalStore.save({
            ...afterC,
            state: {
                ...afterC.state,
                run: successor.state.run,
                completedRuns: [{
                    runId: c.runId, status: "cancelled", stepCount: afterC.state.run.stepCount,
                    committedThroughSequence: afterC.state.run.committedThroughSequence,
                    messageRange: { start: 0, end: afterC.state.messages.length },
                }],
            },
        });
        const old = await send(c.goalId, c.runId, "stop-recover-c");
        assert.equal(old.status, 200);
        const oldReceipt = await waitForInputReceipt(request, inputs(c.goalId, "stop-recover-c"), receipt => receipt.status === "applied");
        assert.equal(oldReceipt.appliedRunId, c.runId);
        assert.equal((await send(c.goalId, c.runId, "too-late")).body.error, "RUN_NOT_FOUND");
        assert.deepEqual((await recoveredGoalStore.restore(c.goalId))?.state.run, successor.state.run);
    } finally {
        gate.deliver.resolve();
        gate.releaseModel.resolve();
        await server.close();
        await environment.cleanup();
    }
});

test("desktop pauses queue draining after failure or cancellation and replays a committed successor after reopen", {
    timeout: 65_000,
}, async () => {
    const environment = await createHotReloadEnvironment();
    await environment.writeSettings("primary", "gpt-4o-mini", 200_000);
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    try {
        const request = createClient((await server.start(0)).origin);
        const open = () => openProjectByDirectory(request, environment.project);
        const opened = await open();
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const projectId = readString(opened.body, "projectId");
        const base = `/api/projects/${projectId}`;
        const goals = `${base}/goals`;
        async function pauseQueue(goalId: string, finish: "cancel" | "fail"): Promise<{ path: string; run: SessionState; inputId: string; content: string }> {
            const created = await request(goals, { method: "POST", body: { goalId, inputId: `${goalId}-create`, intent: BLOCKED_INTENT, ...PRIMARY_MODEL } });
            assert.equal(created.status, 202, JSON.stringify(created.body));
            const path = `${goals}/${goalId}`;
            const send = (body: unknown) => request(`${path}/inputs`, { method: "POST", body });
            const waiting = await waitForSession(request, path, session => session.waitingFor === "blocked");
            const inputId = `${goalId}-queued`;
            const content = `Desktop queued follow-up for ${goalId}`;
            const queued = await send({ kind: "message", delivery: "queue", inputId, runId: waiting.runId, content });
            assert.equal(queued.status, 202, JSON.stringify(queued.body));
            const withQueue = readSession((await request(`${path}?view=state`)).body);
            const stopped = await send(finish === "cancel"
                ? { kind: "interrupt", inputId: `${goalId}-stop`, runId: waiting.runId }
                : { kind: "resume", inputId: `${goalId}-fail`, runId: waiting.runId, commitRevision: withQueue.commitRevision,
                    content: "Fail this Desktop Run after the wait." });
            assert.equal(stopped.status, 202, JSON.stringify(stopped.body));
            await waitForExecutionInactive(request, path);
            const run = readSession((await request(`${path}?view=state`)).body);
            assert.equal(run.runId, waiting.runId);
            assert.equal(run.runStatus, finish === "cancel" ? "cancelled" : "failed");
            assert.equal(run.queuePaused, true);
            assert.equal(run.queuePauseReason, finish === "cancel" ? "user_interrupt" : "run_failed");
            assert.equal(run.pendingMessageCount, 1);
            const direct = await send({ kind: "message", runId: run.runId, inputId: `${goalId}-direct`, content: "Skip the queue" });
            assert.equal(direct.status, 409);
            assert.equal(direct.body.error, "QUEUE_PAUSED");
            const spec = await send({ kind: "spec", inputId: `${goalId}-spec`, content: "Design the queue" });
            assert.equal(spec.status, 409);
            assert.equal(spec.body.error, "QUEUE_PAUSED");
            return { path, run, inputId, content };
        }

        const paused = await pauseQueue("continue-queue", "fail");
        const continued = await request(`${paused.path}/inputs`, { method: "POST", body: {
            kind: "queue_control", inputId: "continue-paused", action: "continue", queueRevision: paused.run.queueRevision,
        } });
        assert.equal(continued.status, 202, JSON.stringify(continued.body));
        const applied = await waitForInputReceipt(request, `${paused.path}/inputs/${paused.inputId}`, receipt => receipt.status === "applied");
        assert.notEqual(applied.appliedRunId, paused.run.runId);
        await waitForExecutionInactive(request, paused.path);

        const interrupted = await pauseQueue("recover-queue", "cancel");
        const closed = await request(base, { method: "DELETE" });
        assert.equal(closed.status, 204, JSON.stringify(closed.body));
        const runtime = await createRuntimeComposition({
            cwd: environment.project,
            dataDirectory: projectDataDirectory(environment.env, projectId),
            env: environment.env,
            allowUnconfiguredModels: true,
        });
        let nextRunId: string;
        try {
            const admission = new SessionInputAdmission({ store: runtime.checkpointStore, committer: runtime.checkpointCommitter });
            const unpaused = await admission.admit("recover-queue", {
                kind: "queue_control", action: "continue", inputId: "continue-before-reopen", queueRevision: Number(interrupted.run.queueRevision),
            });
            assert.equal(unpaused.ok, true);
            const stored = await runtime.store.restore("recover-queue");
            assert.ok(stored?.state.messageQueue !== undefined);
            // 只提交领域快照，保留终态派发记录来模拟进程在两次写入之间退出。
            const committed = await runtime.commands.commitContinuation(
                { goalId: "recover-queue", runId: interrupted.run.runId }, interrupted.content, interrupted.inputId,
                undefined, undefined, undefined,
                { binding: { inputId: interrupted.inputId, queueRevision: stored.state.messageQueue.revision } },
            );
            assert.equal(committed.ok, true, committed.ok ? "" : committed.message);
            nextRunId = committed.runId;
        } finally {
            await runtime.lifecycle.close();
        }
        assert.equal((await open()).status, 200);
        const recovered = await waitForSession(request, interrupted.path, session =>
            session.runId === nextRunId && session.runStatus === "completed");
        assert.equal(recovered.pendingMessageCount, 0);
        await waitForExecutionInactive(request, interrupted.path);
        assert.equal((await request(base, { method: "DELETE" })).status, 204);
        assert.equal((await open()).status, 200);
        const reopened = readSession((await request(`${interrupted.path}?view=state`)).body);
        assert.equal(reopened.runId, nextRunId);
        assert.equal(reopened.runStatus, "completed");
    } finally {
        await server.close();
        await environment.cleanup();
    }
});

test("desktop queues independent FIFO messages during execution and text waits", { timeout: 75_000 }, async () => {
    const environment = await createHotReloadEnvironment();
    await environment.writeSettings("primary", "gpt-4o-mini", 200_000);
    const gate = join(environment.project, "allow-first-queue-run");
    environment.env.SCRIPTED_MODEL_QUEUE_GATE = gate;
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    try {
        const request = createClient((await server.start(0)).origin);
        const opened = await openProjectByDirectory(request, environment.project);
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const goals = `/api/projects/${readString(opened.body, "projectId")}/goals`;
        async function create(goalId: string, intent: string): Promise<{ path: string; runId: string }> {
            const created = await request(goals, { method: "POST", body: { goalId, inputId: `${goalId}-create`, intent, ...PRIMARY_MODEL } });
            assert.equal(created.status, 202, JSON.stringify(created.body));
            return { path: `${goals}/${goalId}`, runId: readString(created.body, "runId") };
        }
        const send = (path: string, body: unknown) => request(`${path}/inputs`, { method: "POST", body });
        const queueInput = (runId: string, inputId: string) => ({
            kind: "message", delivery: "queue", runId, inputId, content: `Desktop queued follow-up ${inputId}`,
        });
        const blocked = await create("fifo-blocked", BLOCKED_INTENT);
        const running = await waitForSession(request, blocked.path, session => session.runStatus === "running" || session.runStatus === "failed", 15_000);
        assert.equal(running.runStatus, "running", JSON.stringify((await request(`${blocked.path}?view=state`)).body.goal));
        await waitForFile(`${gate}.started`, 15_000);
        const first = queueInput(blocked.runId, "queue-first");
        assert.equal((await send(blocked.path, first)).status, 202);
        const duplicate = await send(blocked.path, first);
        assert.equal(duplicate.status, 200, JSON.stringify(duplicate.body));
        assert.equal(duplicate.body.existing, true);
        const conflict = await send(blocked.path, { ...first, content: "Changed text" });
        assert.equal(conflict.status, 409);
        await writeFile(gate, "go");
        const waiting = await waitForSession(request, blocked.path, session => session.waitingFor === "blocked", 15_000);
        assert.equal((await send(blocked.path, queueInput(blocked.runId, "queue-second"))).status, 202);
        assert.equal((await send(blocked.path, queueInput(blocked.runId, "queue-remove"))).status, 202);
        let current = readSession((await request(`${blocked.path}?view=state`)).body);
        assert.equal(current.pendingMessageCount, 3);
        assert.equal(current.waitingFor, "blocked");
        const remove = { kind: "queue_control", action: "remove", messageId: "queue-remove", inputId: "queue-remove-command" };
        const stale = await send(blocked.path, { ...remove, queueRevision: waiting.queueRevision });
        assert.equal(stale.status, 409);
        assert.equal(stale.body.error, "QUEUE_REVISION_MISMATCH");
        assert.equal((await send(blocked.path, { ...remove, queueRevision: current.queueRevision })).status, 202);
        current = readSession((await request(`${blocked.path}?view=state`)).body);
        const resumed = await send(blocked.path, {
            kind: "resume", inputId: "resume-before-fifo", runId: blocked.runId,
            commitRevision: current.commitRevision, content: BLOCKED_RESUME_CONTENT,
        });
        assert.equal(resumed.status, 202, JSON.stringify(resumed.body));
        const firstApplied = await waitForInputReceipt(request, `${blocked.path}/inputs/queue-first`, receipt => receipt.status === "applied");
        const secondApplied = await waitForInputReceipt(request, `${blocked.path}/inputs/queue-second`, receipt => receipt.status === "applied");
        assert.notEqual(firstApplied.appliedRunId, blocked.runId);
        assert.notEqual(secondApplied.appliedRunId, firstApplied.appliedRunId);
        const ending = await waitForSession(request, blocked.path, session => session.runStatus === "completed"
            && session.runId === secondApplied.appliedRunId);
        assert.equal(ending.pendingMessageCount, 0);
        const removed = await waitForInputReceipt(request, `${blocked.path}/inputs/queue-remove`, receipt => receipt.status === "cleared");
        assert.equal(removed.appliedRunId, undefined);

        const question = await create("fifo-question", QUESTION_INTENT);
        const asking = await waitForSession(request, question.path, session => session.waitingFor === "ask_user", 15_000);
        assert.equal((await send(question.path, queueInput(question.runId, "queue-from-question"))).status, 202);
        const queuedDuringQuestion = readSession((await request(`${question.path}?view=state`)).body);
        assert.deepEqual(queuedDuringQuestion.interaction, asking.interaction);
        assert.equal(queuedDuringQuestion.pendingMessageCount, 1);
        const cleared = await send(question.path, {
            kind: "queue_control", action: "clear", inputId: "queue-clear-command", queueRevision: queuedDuringQuestion.queueRevision,
        });
        assert.equal(cleared.status, 202, JSON.stringify(cleared.body));
        assert.equal(readSession((await request(`${question.path}?view=state`)).body).pendingMessageCount, 0);
    } finally {
        await server.close();
        await environment.cleanup();
    }
});

test("a desktop HTTP server answers a questionnaire in one project without touching the other", {
    timeout: 120_000,
}, async () => {
    const environment = await createEnvironment();
    environment.env.LAZYGOAL_ALLOWED_ORIGINS = ORIGIN;
    const server = createDesktopHttpServer({
        token: TOKEN,
        env: environment.env,
        externalId: "desktop-http-test",
    });
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);

        const unauthorized = await fetch(`${address.origin}/api/projects`);
        assert.equal(unauthorized.status, 401);
        assert.deepEqual(await unauthorized.json(), { error: "unauthorized" });

        const openedA = await openProjectByDirectory(request, environment.projectA);
        assert.equal(openedA.status, 200, JSON.stringify(openedA.body));
        const projectIdA = readString(openedA.body, "projectId");
        const openedB = await openProjectByDirectory(request, environment.projectB);
        assert.equal(openedB.status, 200, JSON.stringify(openedB.body));
        const projectIdB = readString(openedB.body, "projectId");
        assert.notEqual(projectIdA, projectIdB);

        const listed = await request("/api/projects");
        assert.equal(listed.status, 200, JSON.stringify(listed.body));
        const projects = listed.body.projects;
        assert.ok(Array.isArray(projects));
        assert.deepEqual(
            new Set((projects as readonly Record<string, unknown>[]).map((project) => project.projectId)),
            new Set([projectIdA, projectIdB]),
        );

        const goalsA = `/api/projects/${projectIdA}/goals`;
        const goalsB = `/api/projects/${projectIdB}/goals`;
        const createdA = await request(goalsA, {
            method: "POST",
            body: { goalId: GOAL_ID, inputId: "a-create", intent: QUESTION_INTENT },
        });
        assert.equal(createdA.status, 202, JSON.stringify(createdA.body));
        const runA = readString(createdA.body, "runId");

        const waitingA = await waitForSession(request, `${goalsA}/${GOAL_ID}`, (session) =>
            session.waitingFor === "ask_user");
        assert.equal(waitingA.runId, runA);
        const interactionA = readInteraction(waitingA);
        assert.equal(interactionA.kind, "question");

        const initialEventsA = await openEventStream(address.origin, `${goalsA}/${GOAL_ID}/events`, ORIGIN);
        let eventsA: SseReader | undefined;
        let eventsB: SseReader | undefined;
        try {
            const syncA = await initialEventsA.next(10_000);
            assert.ok(syncA !== undefined, "A must receive an initial state sync");
            assert.equal(syncA.type, "state_sync");
            assert.equal(readEventState(syncA).runId, runA);
            assert.equal(readEventState(syncA).interaction?.interactionId, interactionA.interactionId);
            await initialEventsA.close();

            const createdB = await request(goalsB, {
                method: "POST",
                body: { goalId: GOAL_ID, inputId: "b-create", intent: QUESTION_INTENT },
            });
            assert.equal(createdB.status, 202, JSON.stringify(createdB.body));
            const runB = readString(createdB.body, "runId");
            assert.notEqual(runB, runA);

            const waitingB = await waitForSession(request, `${goalsB}/${GOAL_ID}`, (session) =>
                session.waitingFor === "ask_user");
            assert.equal(waitingB.runId, runB);
            const interactionB = readInteraction(waitingB);
            assert.notEqual(interactionB.interactionId, interactionA.interactionId);

            eventsB = await openEventStream(address.origin, `${goalsB}/${GOAL_ID}/events`, ORIGIN);
            const syncB = await eventsB.next(10_000);
            assert.ok(syncB !== undefined, "B must receive an initial state sync");
            assert.equal(syncB.type, "state_sync");
            assert.equal(readEventState(syncB).runId, runB);
            assert.equal(readEventState(syncB).interaction?.runId, runB);

            eventsA = await openEventStream(address.origin, `${goalsA}/${GOAL_ID}/events`, ORIGIN);
            const resyncA = await eventsA.next(10_000);
            assert.ok(resyncA !== undefined, "A must restore its pending interaction after switching back");
            assert.equal(resyncA.type, "state_sync");
            const restoredA = readEventState(resyncA);
            assert.equal(restoredA.runId, runA);
            assert.equal(restoredA.interaction?.interactionId, interactionA.interactionId);
            assert.equal(restoredA.interaction?.requestId, interactionA.requestId);

            const details = await request(
                `${goalsA}/${GOAL_ID}/interaction-details?runId=${encodeURIComponent(runA)}`
                    + `&interactionId=${encodeURIComponent(interactionA.interactionId)}`,
            );
            assert.equal(details.status, 200, JSON.stringify(details.body));
            const detail = details.body.detail;
            assert.ok(typeof detail === "object" && detail !== null);
            const questions = (detail as Record<string, unknown>).questions;
            assert.ok(Array.isArray(questions));
            const question = (questions as readonly Record<string, unknown>[])[0];
            assert.ok(question !== undefined);
            const questionId = readString(question, "id");
            const options = question.options;
            assert.ok(Array.isArray(options));
            const optionId = readString((options as readonly Record<string, unknown>[])[0] ?? {}, "id");

            const answered = await request(`${goalsA}/${GOAL_ID}/inputs`, {
                method: "POST",
                body: {
                    kind: "respond",
                    inputId: "a-answer",
                    runId: runA,
                    requestId: interactionA.requestId,
                    response: {
                        kind: "answer_ask_user",
                        answers: [{ questionId, optionIds: [optionId] }],
                    },
                },
            });
            assert.equal(answered.status, 202, JSON.stringify(answered.body));

            const completedA = await waitForSession(request, `${goalsA}/${GOAL_ID}`, (session) =>
                session.runStatus === "completed");
            assert.equal(completedA.runId, runA, "the answered run continues to completion");
            assert.equal(completedA.interaction, undefined);

            let completedEvent = false;
            let committedAnswer: Record<string, unknown> | undefined;
            const eventDeadline = Date.now() + 45_000;
            while ((!completedEvent || committedAnswer === undefined) && Date.now() < eventDeadline) {
                const event: Record<string, unknown> | undefined = await eventsA.next(
                    Math.max(1, eventDeadline - Date.now()),
                );
                assert.ok(event !== undefined, "A must deliver its completion and committed answer");
                if (event.type === "state_sync" && readEventState(event).runStatus === "completed") {
                    completedEvent = true;
                }
                if (event.type === "message_committed" && event.runId === runA) {
                    committedAnswer = event.message as Record<string, unknown>;
                }
            }
            assert.equal(completedEvent, true);
            assert.ok(committedAnswer !== undefined, "A must deliver the committed answer");
            assert.equal(committedAnswer.role, "assistant");
            assert.equal(committedAnswer.runId, runA);
            assert.equal(committedAnswer.purpose, "answer");
            assert.match(readString(committedAnswer, "content"), /Option A/);
            const committedMessageId = readString(committedAnswer, "messageId");

            const messages = await request(`${goalsA}/${GOAL_ID}/messages?limit=50`);
            assert.equal(messages.status, 200, JSON.stringify(messages.body));
            assert.ok(Array.isArray(messages.body.messages));
            const persistedAnswer = (messages.body.messages as readonly Record<string, unknown>[])
                .find((message) => message.messageId === committedMessageId);
            assert.ok(persistedAnswer !== undefined, "the committed answer must be persisted");
            assert.equal(persistedAnswer.role, "assistant");
            assert.equal(persistedAnswer.runId, runA);

            const receipt = await request(`${goalsA}/${GOAL_ID}/inputs/a-answer`);
            assert.equal(receipt.status, 200, JSON.stringify(receipt.body));
            const receiptBody = receipt.body.receipt;
            assert.ok(typeof receiptBody === "object" && receiptBody !== null);
            assert.equal((receiptBody as Record<string, unknown>).status, "applied");

            assert.equal(await eventsB.next(800), undefined, "B must not observe A's answer");
            const untouchedB = await request(`${goalsB}/${GOAL_ID}?view=state`);
            assert.equal(untouchedB.status, 200, JSON.stringify(untouchedB.body));
            const sessionB = readSession(untouchedB.body);
            assert.equal(sessionB.runId, runB);
            assert.equal(sessionB.runStatus, "waiting");
            assert.equal(sessionB.interaction?.requestId, interactionB.requestId);
            assert.equal(sessionB.messages?.count, waitingB.messages?.count);

            const closed = await request(`/api/projects/${projectIdA}`, { method: "DELETE" });
            assert.equal(closed.status, 204);
            const unopened = await request(`${goalsA}/${GOAL_ID}?view=state`);
            assert.equal(unopened.status, 404, JSON.stringify(unopened.body));
            assert.equal(unopened.body.error, "project_not_open");
            const stillB = await request(`${goalsB}/${GOAL_ID}?view=state`);
            assert.equal(stillB.status, 200, JSON.stringify(stillB.body));
        } finally {
            await initialEventsA.close();
            await eventsA?.close();
            await eventsB?.close();
        }
    } finally {
        await server.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("desktop Supervisor commands stay inside each project and remain idempotent", {
    timeout: 120_000,
}, async () => {
    const environment = await createEnvironment();
    await writeFile(join(readString(environment.env, "LAZYGOAL_HOME"), "agent-profiles", "supervisor.json"), JSON.stringify({
        schemaVersion: 1,
        id: "supervisor",
        name: "Supervisor",
        description: "Test supervisor",
        systemPrompt: "Manage the workspace safely.",
        instructions: [],
        toolIds: ["bash"],
    }), { mode: 0o600 });
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env, externalId: "desktop-supervisor-test" });
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);
        const openedA = await openProjectByDirectory(request, environment.projectA);
        const openedB = await openProjectByDirectory(request, environment.projectB);
        assert.equal(openedA.status, 200, JSON.stringify(openedA.body));
        assert.equal(openedB.status, 200, JSON.stringify(openedB.body));
        const goalsA = `/api/projects/${readString(openedA.body, "projectId")}/goals`;
        const goalsB = `/api/projects/${readString(openedB.body, "projectId")}/goals`;

        const createdA = await request(goalsA, {
            method: "POST",
            body: { goalId: GOAL_ID, inputId: "supervisor-a-create", intent: QUESTION_INTENT },
        });
        const createdB = await request(goalsB, {
            method: "POST",
            body: { goalId: GOAL_ID, inputId: "supervisor-b-create", intent: QUESTION_INTENT },
        });
        assert.equal(createdA.status, 202, JSON.stringify(createdA.body));
        assert.equal(createdB.status, 202, JSON.stringify(createdB.body));
        const runA = readString(createdA.body, "runId");
        const runB = readString(createdB.body, "runId");
        const waitingA = await waitForSession(request, `${goalsA}/${GOAL_ID}`, session => session.waitingFor === "ask_user");
        const waitingB = await waitForSession(request, `${goalsB}/${GOAL_ID}`, session => session.waitingFor === "ask_user");
        await answerPendingQuestion(request, `${goalsA}/${GOAL_ID}`, runA, readInteraction(waitingA), "supervisor-a-answer");
        const completedA = await waitForSession(request, `${goalsA}/${GOAL_ID}`, session => session.runStatus === "completed");
        assert.equal(completedA.runId, runA);
        await waitForExecutionInactive(request, `${goalsA}/${GOAL_ID}`);

        const stale = await request(`${goalsA}/${GOAL_ID}/supervisor`, {
            method: "POST",
            body: { runId: "stale-run" },
        });
        assert.equal(stale.status, 409);
        assert.deepEqual(stale.body, { error: "stale_run", refresh: true });

        const waitingPromotion = await request(`${goalsB}/${GOAL_ID}/supervisor`, {
            method: "POST",
            body: { runId: runB },
        });
        assert.equal(waitingPromotion.status, 409);
        assert.deepEqual(waitingPromotion.body, { error: "supervisor_busy", refresh: true });

        const promoted = await request(`${goalsA}/${GOAL_ID}/supervisor`, {
            method: "POST",
            body: { runId: runA },
        });
        assert.equal(promoted.status, 202, JSON.stringify(promoted.body));
        assert.deepEqual(promoted.body, { goalId: GOAL_ID, runId: runA, existing: false });
        const repeatedPromotion = await request(`${goalsA}/${GOAL_ID}/supervisor`, {
            method: "POST",
            body: { runId: runA },
        });
        assert.equal(repeatedPromotion.status, 200);
        assert.deepEqual(repeatedPromotion.body, { goalId: GOAL_ID, runId: runA, existing: true });
        assert.equal(((await request(`${goalsA}/${GOAL_ID}?view=state`)).body.goal as Record<string, unknown>).supervisor, true);

        const untouchedB = await request(`${goalsB}/${GOAL_ID}?view=state`);
        const goalB = untouchedB.body.goal as Record<string, unknown>;
        assert.equal(goalB.currentRunId, runB);
        assert.equal(goalB.runStatus, "waiting");
        assert.equal(goalB.supervisor, undefined);

        const released = await request(`${goalsA}/${GOAL_ID}/supervisor`, {
            method: "DELETE",
            body: { runId: runA },
        });
        assert.deepEqual(released.body, { goalId: GOAL_ID, runId: runA, existing: false });
        const repeatedRelease = await request(`${goalsA}/${GOAL_ID}/supervisor`, {
            method: "DELETE",
            body: { runId: runA },
        });
        assert.deepEqual(repeatedRelease.body, { goalId: GOAL_ID, runId: runA, existing: true });
        assert.equal(((await request(`${goalsA}/${GOAL_ID}?view=state`)).body.goal as Record<string, unknown>).supervisor, undefined);
        const stillUntouchedB = await request(`${goalsB}/${GOAL_ID}?view=state`);
        assert.equal((stillUntouchedB.body.goal as Record<string, unknown>).supervisor, undefined);
        assert.equal(((await waitForSession(request, `${goalsB}/${GOAL_ID}`, () => true)).runId), runB);
    } finally {
        await server.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});


test("desktop SuperGoal delegates to an isolated Worker and receives its file and Git status observations", {
    timeout: 75_000,
}, () => verifySuperGoalGitStatus("on-request"));

test("desktop SuperGoal delegates to an isolated Worker and receives unknown status when Git access is denied", {
    timeout: 75_000,
}, () => verifySuperGoalGitStatus("never"));

async function verifySuperGoalGitStatus(approvals: "on-request" | "never"): Promise<void> {
    const environment = await createHotReloadEnvironment({ withProfile: false });
    const marker = "fixture-release-7419";
    const path = join(environment.project, "notes.txt");
    const modelId = "gpt-4o-mini";
    let delegates = 0;
    let reads = 0;
    let statusQueries = 0;
    let sawChildGitGuidance = false;
    let sawGitDenial = false;
    let summaries = 0;
    let requestCount = 0;
    const observations: unknown[] = [];
    const model = createServer(async (request, response) => {
        if (request.method === "GET") {
            response.setHeader("Content-Type", "application/json");
            response.end(JSON.stringify({ data: [{ id: modelId }] }));
            return;
        }
        let body = "";
        for await (const part of request) body += part;
        const requestId = ++requestCount;
        const input = JSON.parse(body);
        const text = JSON.stringify(input.input);
        const names = (input.tools ?? []).map((item: { name?: string }) => item.name);
        const child = text.includes("Worker only: read notes.txt");
        if (child && text.includes("To check your worktree's Git status, use git_status instead of bash.")) {
            sawChildGitGuidance = true;
        }
        let tool: string | undefined;
        let args: Record<string, unknown> = {};
        let answer = "Review the release marker";
        if (text.includes("supergoalResult")) {
            summaries++;
            observations.push(input.input);
            answer = text.includes(marker) ? "Worker result received" : "Worker result missing";
        } else if (child && statusQueries > 0) {
            sawGitDenial = text.includes("TOOL_NOT_AUTHORIZED");
            answer = marker + (text.includes("Clean working directory") ? ": Worktree verified clean" : ": Worktree status unknown");
        } else if (child && text.includes(marker) && names.includes("git_status")) {
            statusQueries++;
            tool = "git_status";
        } else if (child && !text.includes(marker) && names.includes("read_file")) {
            reads++;
            tool = "read_file";
            args = { path: "notes.txt" };
        } else if (!child && names.includes("delegate_goal")) {
            delegates++;
            tool = "delegate_goal";
            args = { task: "Worker only: read notes.txt and verify whether the current Git worktree is clean." };
        } else if (names.includes("system_find_tools")) {
            tool = "system_find_tools";
            args = { query: !child ? "delegate_goal" : text.includes(marker) ? "git_status" : "read_file" };
        }
        const message = tool === undefined
            ? { type: "message", id: "msg-" + requestId, role: "assistant", status: "completed",
                content: [{ type: "output_text", text: answer }] }
            : { type: "function_call", id: "fc-" + requestId, call_id: "call-" + requestId, name: tool,
                arguments: JSON.stringify(args), status: "completed" };
        response.writeHead(200, { "Content-Type": "text/event-stream" });
        response.end("data: " + JSON.stringify({
            type: "response.completed", response: { status: "completed", output: [message] },
        }) + "\n\n");
    });
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    try {
        await writeFile(path, marker + "\n");
        await execFileAsync("git", ["init", "-b", "main"], { cwd: environment.project });
        await execFileAsync("git", ["add", "notes.txt"], { cwd: environment.project });
        await execFileAsync("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
            "commit", "-m", "fixture"], { cwd: environment.project });
        model.listen(0, "127.0.0.1");
        await once(model, "listening");
        const address = model.address();
        assert.ok(address && typeof address !== "string");
        await environment.writeRawSettings(JSON.stringify({ providers: { openai: { primary: {
            protocol: "responses", apiKey: "fixture", baseUrl: "http://127.0.0.1:" + address.port + "/v1",
            models: [{ id: modelId, contextWindow: 128000, maxOutputTokens: 4096 }],
        } } } }));
        const request = createClient((await server.start(0)).origin);
        const opened = await openProjectByDirectory(request, environment.project);
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const projectId = readString(opened.body, "projectId");
        const project = "/api/projects/" + projectId;
        const permission = await request(project + "/api/project/permission-profile", { method: "POST", body: {
            profile: { sandbox: "workspace-write", approvals, reviewer: "auto_review", writableRoots: [] },
            expectedRevision: 0,
        } });
        assert.equal(permission.status, 200, JSON.stringify(permission.body));
        const parentGoalId = "supergoal-parent";
        const submitted = await request(project + "/api/control", { method: "POST", body: {
            kind: "create_session", intentId: "supergoal-start", inputId: "supergoal-start", goalId: parentGoalId,
            goalMode: "supergoal", intent: "Delegate verification of the release marker.", name: "primary", modelId,
        } });
        assert.equal(submitted.status, 202, JSON.stringify(submitted.body));
        const parent = project + "/goals/" + parentGoalId;
        await waitForSession(request, parent, session => session.runStatus === "completed" && summaries === 1);
        const state = (await request(parent + "?view=state")).body.goal as {
            supergoal?: { status: string; childGoalId: string };
        };
        assert.equal(state.supergoal?.status, "settled");
        assert.ok(state.supergoal?.childGoalId);
        assert.equal(delegates, 1);
        assert.equal(reads, 1);
        assert.equal(statusQueries, 1);
        assert.equal(sawChildGitGuidance, true);
        assert.equal(summaries, 1);
        assert.match(JSON.stringify(observations[0]), new RegExp(marker));
        assert.equal(sawGitDenial, approvals === "never");
        if (approvals === "never") {
            assert.match(JSON.stringify(observations[0]), /Worktree status unknown/);
            assert.doesNotMatch(JSON.stringify(observations[0]), /Worktree verified clean/);
        } else {
            assert.match(JSON.stringify(observations[0]), /Worktree verified clean/);
        }
        assert.equal(await readFile(path, "utf8"), marker + "\n");
        const child = await request(project + "/goals/" + state.supergoal.childGoalId + "?view=state");
        assert.equal((child.body.goal as { runStatus: string }).runStatus, "completed");
    } finally {
        await server.close().catch(() => undefined);
        if (model.listening) {
            model.close();
            await once(model, "close");
        }
        await environment.cleanup();
    }
}

const BLOCKED_INTENT = "Pause until the operator supplies the next instruction.";
const BLOCKED_RESUME_CONTENT = "Apply the operator instruction and finish.";
const STEER_INTENT = "Wait for a Steer instruction during the first model request.";
const STEER_CONTENT = "Prioritize the acceptance criteria and preserve the public API.";

test("a blocked desktop Goal resumes in the same Run with explicit text and rejects non-matching waits", {
    timeout: 180_000,
}, async () => {
    const environment = await createEnvironment();
    environment.env.LLM_CONTEXT_WINDOW_TOKENS = String(TOOL_WORKFLOW_WINDOW_TOKENS);
    const modelRelease = join(environment.root, "release-blocked-model");
    environment.env.SCRIPTED_MODEL_RESUME_RELEASE = modelRelease;
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env, externalId: "desktop-blocked-resume-test" });
    let events: SseReader | undefined;
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);
        const openedA = await openProjectByDirectory(request, environment.projectA);
        const openedB = await openProjectByDirectory(request, environment.projectB);
        assert.equal(openedA.status, 200, JSON.stringify(openedA.body));
        assert.equal(openedB.status, 200, JSON.stringify(openedB.body));
        const goalsA = `/api/projects/${readString(openedA.body, "projectId")}/goals`;
        const goalsB = `/api/projects/${readString(openedB.body, "projectId")}/goals`;

        const goalA = "blocked-resume-goal";
        const createdA = await request(goalsA, {
            method: "POST",
            body: { goalId: goalA, inputId: "blocked-create", intent: BLOCKED_INTENT },
        });
        assert.equal(createdA.status, 202, JSON.stringify(createdA.body));
        const runA = readString(createdA.body, "runId");
        const blocked = await waitForSession(request, `${goalsA}/${goalA}`, (session) => session.waitingFor === "blocked");
        assert.equal(blocked.runId, runA);
        assert.equal(blocked.interaction, undefined);
        const blockedRevision = blocked.commitRevision;

        const staleRevision = await request(`${goalsA}/${goalA}/inputs`, {
            method: "POST",
            body: {
                kind: "resume", inputId: "blocked-stale-revision", runId: runA,
                commitRevision: blockedRevision + 1, content: BLOCKED_RESUME_CONTENT,
            },
        });
        assert.equal(staleRevision.status, 409, JSON.stringify(staleRevision.body));
        assert.deepEqual(staleRevision.body, { error: "STALE_REVISION", refresh: true });

        const staleRun = await request(`${goalsA}/${goalA}/inputs`, {
            method: "POST",
            body: {
                kind: "resume", inputId: "blocked-stale-run", runId: "stale-run",
                commitRevision: blockedRevision, content: BLOCKED_RESUME_CONTENT,
            },
        });
        assert.equal(staleRun.status, 409, JSON.stringify(staleRun.body));
        assert.deepEqual(staleRun.body, { error: "RUN_NOT_FOUND", refresh: true });

        const missingContent = await request(`${goalsA}/${goalA}/inputs`, {
            method: "POST",
            body: { kind: "resume", inputId: "blocked-missing-content", runId: runA, commitRevision: blockedRevision },
        });
        assert.equal(missingContent.status, 409, JSON.stringify(missingContent.body));
        assert.deepEqual(missingContent.body, { error: "RUN_NOT_RESUMABLE", refresh: true });

        const stillBlocked = await request(`${goalsA}/${goalA}?view=state`);
        assert.equal(stillBlocked.status, 200, JSON.stringify(stillBlocked.body));
        const untouched = readSession(stillBlocked.body);
        assert.equal(untouched.runId, runA);
        assert.equal(untouched.runStatus, "waiting");
        assert.equal(untouched.commitRevision, blockedRevision);

        const listWhileWaiting = await request(goalsA);
        assert.equal(listWhileWaiting.status, 200);
        const [waitingItem] = listWhileWaiting.body.goals as readonly Record<string, unknown>[];
        assert.ok(waitingItem);
        assert.equal(waitingItem.goalId, goalA);
        assert.equal(waitingItem.waitingFor, "blocked");

        events = await openEventStream(address.origin, `${goalsA}/${goalA}/events`);
        const initial = await events.next(5_000);
        assert.equal(initial?.type, "state_sync");
        assert.ok(initial?.snapshot !== undefined, "the first event carries one coherent control snapshot");
        const initialSnapshot = initial.snapshot as BrowserControlSnapshot;
        assert.equal(initialSnapshot.goal.currentRunId, runA);
        assert.equal(initialSnapshot.goal.runStatus, "waiting");
        assert.equal(initialSnapshot.goal.earlierRunCount, 0);

        const resumed = await request(`/api/projects/${readString(openedA.body, "projectId")}/api/control`, {
            method: "POST",
            signal: AbortSignal.timeout(5_000),
            body: {
                kind: "session_input", intentId: "blocked-resume", goalId: goalA,
                input: {
                    kind: "resume", inputId: "blocked-resume", runId: runA,
                    commitRevision: blockedRevision, content: BLOCKED_RESUME_CONTENT,
                },
            },
        });
        assert.equal(resumed.status, 202, JSON.stringify(resumed.body));
        assert.equal(resumed.body.status, "accepted");
        const receipt = (resumed.body.result as { result: { receipt: Record<string, unknown> } }).result.receipt;
        assert.equal(receipt.goalId, goalA);
        assert.equal(receipt.inputId, "blocked-resume");
        assert.equal(receipt.kind, "resume");
        assert.equal(receipt.status, "applied");
        assert.equal(receipt.targetRunId, runA);
        assert.equal(receipt.appliedRunId, runA);

        const beforeRelease = await request(`${goalsA}/${goalA}?view=state`);
        assert.equal(readSession(beforeRelease.body).runStatus, "running");
        await writeFile(modelRelease, "continue\n");
        const completedA = await waitForSession(request, `${goalsA}/${goalA}`, (session) => session.runStatus === "completed");
        assert.equal(completedA.runId, runA, "a blocked resume continues the same Run");

        let listInvalidated = false;
        let latest: BrowserControlSnapshot | undefined;
        const deadline = Date.now() + 15_000;
        while (Date.now() < deadline) {
            const event: Record<string, unknown> | undefined = await events.next(Math.max(1, deadline - Date.now()));
            assert.ok(event !== undefined, "the same subscription must deliver the settled Run");
            if (event.type === "state_committed" && (event.changed as readonly string[]).includes("goals")) {
                listInvalidated = true;
            }
            if (event.type !== "state_sync") continue;
            const snapshot = event.snapshot as BrowserControlSnapshot;
            if (snapshot.goal.runStatus === "completed" && snapshot.goal.execution?.state === "inactive") {
                latest = snapshot;
                break;
            }
        }
        assert.ok(latest, "terminal execution release must reach the existing subscription");
        assert.ok(listInvalidated, "the project list is invalidated by a Run lifecycle change");
        assert.equal(latest.goal.currentRunId, runA);
        assert.equal(latest.session.runId, runA);
        assert.equal(latest.goal.earlierRunCount, 0);
        assert.ok(latest.goal.currentRunStepCount > initialSnapshot.goal.currentRunStepCount);
        assert.ok(latest.session.messages.count > initialSnapshot.session.messages.count);
        const listAfterResume = await request(goalsA);
        const [finishedItem] = listAfterResume.body.goals as readonly Record<string, unknown>[];
        assert.ok(finishedItem);
        assert.equal(finishedItem.runStatus, "completed");
        assert.equal(finishedItem.waitingFor, undefined);

        const messages = await request(`${goalsA}/${goalA}/messages?limit=50`);
        assert.equal(messages.status, 200, JSON.stringify(messages.body));
        assert.ok((messages.body.messages as readonly Record<string, unknown>[]).some((message) =>
            message.role === "user" && message.content === BLOCKED_RESUME_CONTENT && message.runId === runA));

        const repeated = await request(`${goalsA}/${goalA}/inputs`, {
            method: "POST",
            body: {
                kind: "resume", inputId: "blocked-resume", runId: runA,
                commitRevision: blockedRevision, content: BLOCKED_RESUME_CONTENT,
            },
        });
        assert.equal(repeated.status, 200, JSON.stringify(repeated.body));
        assert.equal(repeated.body.existing, true);
        assert.equal((repeated.body.receipt as Record<string, unknown>).sequence, receipt.sequence);

        const conflicting = await request(`${goalsA}/${goalA}/inputs`, {
            method: "POST",
            body: {
                kind: "resume", inputId: "blocked-resume", runId: runA,
                commitRevision: blockedRevision, content: "A different instruction.",
            },
        });
        assert.equal(conflicting.status, 409, JSON.stringify(conflicting.body));
        assert.deepEqual(conflicting.body, { error: "INPUT_CONFLICT", refresh: true });

        const goalBQuestion = "blocked-question-goal";
        const createdBQuestion = await request(goalsB, {
            method: "POST",
            body: { goalId: goalBQuestion, inputId: "blocked-question-create", intent: QUESTION_INTENT },
        });
        assert.equal(createdBQuestion.status, 202, JSON.stringify(createdBQuestion.body));
        const runBQuestion = readString(createdBQuestion.body, "runId");
        const waitingQuestion = await waitForSession(request, `${goalsB}/${goalBQuestion}`, (session) => session.waitingFor === "ask_user");
        const resumeQuestion = await request(`${goalsB}/${goalBQuestion}/inputs`, {
            method: "POST",
            body: {
                kind: "resume", inputId: "blocked-question-resume", runId: runBQuestion,
                commitRevision: waitingQuestion.commitRevision, content: BLOCKED_RESUME_CONTENT,
            },
        });
        assert.equal(resumeQuestion.status, 409, JSON.stringify(resumeQuestion.body));
        assert.deepEqual(resumeQuestion.body, { error: "INTERACTION_REQUIRED", refresh: true });

        const goalBApproval = "blocked-approval-goal";
        const createdBApproval = await request(goalsB, {
            method: "POST",
            body: { goalId: goalBApproval, inputId: "blocked-approval-create", intent: APPROVAL_INTENT },
        });
        assert.equal(createdBApproval.status, 202, JSON.stringify(createdBApproval.body));
        const runBApproval = readString(createdBApproval.body, "runId");
        const waitingApproval = await waitForSession(request, `${goalsB}/${goalBApproval}`, (session) => session.waitingFor === "action_approval");
        const resumeApproval = await request(`${goalsB}/${goalBApproval}/inputs`, {
            method: "POST",
            body: {
                kind: "resume", inputId: "blocked-approval-resume", runId: runBApproval,
                commitRevision: waitingApproval.commitRevision, content: BLOCKED_RESUME_CONTENT,
            },
        });
        assert.equal(resumeApproval.status, 409, JSON.stringify(resumeApproval.body));
        assert.deepEqual(resumeApproval.body, { error: "INTERACTION_REQUIRED", refresh: true });

        const questionAfter = await request(`${goalsB}/${goalBQuestion}?view=state`);
        assert.equal(readSession(questionAfter.body).runId, runBQuestion);
        assert.equal(readSession(questionAfter.body).waitingFor, "ask_user");
        const approvalAfter = await request(`${goalsB}/${goalBApproval}?view=state`);
        assert.equal(readSession(approvalAfter.body).runId, runBApproval);
        assert.equal(readSession(approvalAfter.body).waitingFor, "action_approval");
        const listedB = await request(goalsB);
        const b = listedB.body.goals as readonly Record<string, unknown>[];
        assert.equal(b.find(item => item.goalId === goalBQuestion)?.waitingFor, "ask_user");
        assert.equal(b.find(item => item.goalId === goalBApproval)?.waitingFor, "action_approval");
        assert.ok(b.every(item => !("pendingAction" in item) && !("interaction" in item)));
    } finally {
        await events?.close();
        await writeFile(modelRelease, "continue\n");
        await server.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("desktop Steer is accepted during a model call and applied to the next request", {
    timeout: 120_000,
}, async () => {
    const environment = await createEnvironment();
    const started = join(environment.root, "steer-model-started");
    const release = join(environment.root, "release-steer-model");
    const capture = join(environment.root, "steer-model-requests.jsonl");
    environment.env.LAZYGOAL_ALLOWED_ORIGINS = ORIGIN;
    environment.env.SCRIPTED_MODEL_STEER_INTENT = STEER_INTENT;
    environment.env.SCRIPTED_MODEL_STEER_CONTENT = STEER_CONTENT;
    environment.env.SCRIPTED_MODEL_STEER_START_MARKER = started;
    environment.env.SCRIPTED_MODEL_STEER_RELEASE_MARKER = release;
    environment.env.SCRIPTED_MODEL_STEER_CAPTURE_PATH = capture;
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env, externalId: "desktop-steer-test" });
    let events: SseReader | undefined;
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);
        const opened = await openProjectByDirectory(request, environment.projectA);
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const projectId = readString(opened.body, "projectId");
        const goals = `/api/projects/${projectId}/goals`;
        const goalId = "steer-during-model-call";
        const created = await request(goals, {
            method: "POST",
            body: { goalId, inputId: "steer-create", intent: STEER_INTENT },
        });
        assert.equal(created.status, 202, JSON.stringify(created.body));
        const runId = readString(created.body, "runId");
        const goalPath = `${goals}/${goalId}`;
        events = await openEventStream(address.origin, `${goalPath}/events`, ORIGIN);
        const initial = await events.next(10_000);
        assert.equal(initial?.type, "state_sync");
        assert.equal(readEventState(initial!).runId, runId);

        await waitForFile(started);
        const inputId = "steer-during-call";
        const submitted = await request(`${goalPath}/inputs`, {
            method: "POST",
            body: { kind: "steer", inputId, runId, content: STEER_CONTENT },
        });
        assert.equal(submitted.status, 202, JSON.stringify(submitted.body));
        assert.equal(submitted.body.ok, true);
        const acceptedReceipt = submitted.body.receipt as Record<string, unknown>;
        assert.equal(acceptedReceipt.inputId, inputId);
        assert.equal(acceptedReceipt.kind, "steer");
        assert.equal(acceptedReceipt.status, "pending");
        assert.equal(acceptedReceipt.targetRunId, runId);

        const pending = await request(`${goalPath}/inputs/${inputId}`);
        assert.equal(pending.status, 200, JSON.stringify(pending.body));
        assert.equal((pending.body.receipt as Record<string, unknown>).status, "pending");
        const pendingSession = await waitForSession(request, goalPath, (session) => session.pendingSteerCount === 1);
        assert.equal(pendingSession.runId, runId);
        assert.equal(pendingSession.runStatus, "running");
        const pendingSnapshot = await request(`${goalPath}?view=state`);
        assert.equal(pendingSnapshot.status, 200, JSON.stringify(pendingSnapshot.body));
        const pendingSteers = (pendingSnapshot.body.goal as Record<string, unknown>).pendingSteers as readonly Record<string, unknown>[];
        assert.ok(pendingSteers.some((steer) => steer.messageId === inputId && steer.content === STEER_CONTENT));

        await writeFile(release, "continue\n");
        const appliedReceipt = await waitForInputReceipt(request, `${goalPath}/inputs/${inputId}`, (receipt) =>
            receipt.status === "applied");
        assert.equal(appliedReceipt.targetRunId, runId);
        assert.equal(appliedReceipt.appliedRunId, runId);
        assert.equal(typeof appliedReceipt.messageIndex, "number");

        const completed = await waitForSession(request, goalPath, (session) => session.runStatus === "completed");
        assert.equal(completed.runId, runId);
        const capturedRequests = (await readFile(capture, "utf8"))
            .trim().split("\n").map((line) => JSON.parse(line) as {
                readonly messages: readonly { readonly role: string; readonly content: string }[];
                readonly tools: readonly string[];
            });
        assert.equal(capturedRequests[0]?.messages.some(message => message.content.includes(STEER_CONTENT)), false);
        const next = capturedRequests[1]?.messages;
        assert.ok(next);
        assert.ok(next.some(message => message.role === "user" && message.content === STEER_CONTENT));
        const lastMessage = next.at(-1);
        assert.equal(lastMessage?.role, "user");
        const workingContext = JSON.parse(lastMessage.content) as {
            execution?: unknown; latestSteer?: { content: string };
        };
        assert.ok(workingContext.execution);
        assert.equal(workingContext.latestSteer?.content, STEER_CONTENT);
        assert.equal(capturedRequests.length, 2, "the replaced candidate and its successor are the only Decide calls");
        const messages = await request(`${goalPath}/messages?limit=50`);
        assert.equal(messages.status, 200, JSON.stringify(messages.body));
        const committedMessages = messages.body.messages as readonly Record<string, unknown>[];
        const appliedMessage = committedMessages.filter((message) => message.role === "user"
            && message.content === STEER_CONTENT && message.runId === runId);
        assert.equal(appliedMessage.length, 1, "the accepted Steer must appear once in the original Run");
        assert.ok(committedMessages.some((message) => message.role === "assistant"
            && message.runId === runId && message.content === "The Run incorporated the pending Steer."));
        assert.ok(!committedMessages.some((message) => message.content === "This completion yields to the pending Steer."));
    } finally {
        await writeFile(release, "continue\n");
        await events?.close();
        await server.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("desktop model selection uses saved project models without changing the Home default", {
    timeout: 120_000,
}, async () => {
    const environment = await createHotReloadEnvironment();
    const projectB = join(dirname(environment.project), "project-b");
    await mkdir(projectB, { recursive: true });
    const settings = {
        providers: {
            "openai-compatible": {
                primary: {
                    apiKey: "desktop-model-selection-test-key",
                    baseUrl: "http://127.0.0.1:9/v1",
                    models: [
                        { id: "gpt-4o-mini", contextWindow: 16_000, maxOutputTokens: 4_096, tools: true },
                        { id: "model-next", contextWindow: 32_000, maxOutputTokens: 4_096, tools: true },
                    ],
                },
            },
        },
        selection: { family: "openai-compatible", name: "primary", model: "gpt-4o-mini" },
    };
    await environment.writeRawSettings(`${JSON.stringify(settings, null, 2)}\n`);
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env, externalId: "desktop-model-selection-test" });
    const goalId = "model-selection-goal";
    const defaultSelection: GoalModelSelection = {
        provider: "openai-compatible",
        name: "primary",
        modelId: "gpt-4o-mini",
        contextWindowTokens: 16_000,
        maxOutputTokens: 4_096,
        inputEstimator: { kind: "token-encoding", encoding: "cl100k_base" },
    };
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);
        const openedA = await openProjectByDirectory(request, environment.project);
        assert.equal(openedA.status, 200, JSON.stringify(openedA.body));
        const openedB = await openProjectByDirectory(request, projectB);
        assert.equal(openedB.status, 200, JSON.stringify(openedB.body));
        const goalsA = `/api/projects/${readString(openedA.body, "projectId")}/goals`;
        const goalsB = `/api/projects/${readString(openedB.body, "projectId")}/goals`;
        const projectIdA = readString(openedA.body, "projectId");
        const projectIdB = readString(openedB.body, "projectId");
        const projectAInstance = server.host.findProject(projectIdA);
        const projectBInstance = server.host.findProject(projectIdB);
        assert.ok(projectAInstance !== undefined);
        assert.ok(projectBInstance !== undefined);
        await writeGoalFixture(projectAInstance.dataDirectory, goalId, defaultSelection, "completed");
        await writeGoalFixture(projectBInstance.dataDirectory, goalId, defaultSelection, "created");
        const runId = `run-${goalId}`;
        const runB = runId;

        const candidates = await request(`${goalsA}/${goalId}/models?runId=${encodeURIComponent(runId)}&name=primary`);
        assert.equal(candidates.status, 200, JSON.stringify(candidates.body));
        assert.deepEqual(
            (candidates.body.models as readonly Record<string, unknown>[]).map(model => model.id),
            ["gpt-4o-mini", "model-next"],
        );

        const whileWaiting = await request(`${goalsB}/${goalId}/model-selection`, {
            method: "POST",
            body: { runId: runB, name: "primary", modelId: "model-next" },
        });
        assert.equal(whileWaiting.status, 409);
        assert.deepEqual(whileWaiting.body, { error: "model_switch_not_allowed", refresh: false });

        const staleSelection = await request(`${goalsA}/${goalId}/model-selection`, {
            method: "POST",
            body: { runId: "stale-run", name: "primary", modelId: "model-next" },
        });
        assert.equal(staleSelection.status, 409);
        assert.deepEqual(staleSelection.body, { error: "stale_run", refresh: true });

        const selected = await request(`${goalsA}/${goalId}/model-selection`, {
            method: "POST",
            body: { runId, name: "primary", modelId: "model-next" },
        });
        assert.equal(selected.status, 200, JSON.stringify(selected.body));
        assert.deepEqual(selected.body.selection, { modelId: "model-next", name: "primary" });
        assert.equal("defaultPreference" in selected.body, false);

        const current = await request(`${goalsA}/${goalId}/models?runId=${encodeURIComponent(runId)}`);
        assert.equal(current.status, 200, JSON.stringify(current.body));
        assert.equal(current.body.currentModelId, "model-next");
        const settingsAfterSelection = await request("/api/settings");
        assert.equal(settingsAfterSelection.status, 200, JSON.stringify(settingsAfterSelection.body));
        assert.deepEqual((settingsAfterSelection.body.settings as Record<string, unknown>).selection, settings.selection);

        const untouchedB = await request(`${goalsB}/${goalId}/models?runId=${encodeURIComponent(runB)}`);
        assert.equal(untouchedB.status, 200, JSON.stringify(untouchedB.body));
        assert.equal(untouchedB.body.currentModelId, "gpt-4o-mini");
        const untouchedBState = await request(`${goalsB}/${goalId}?view=state`);
        assert.equal((untouchedBState.body.goal as Record<string, unknown>).runStatus, "created");
    } finally {
        await server.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("desktop creation binds the requested model connection to the new Goal", {
    timeout: 120_000,
}, async () => {
    const environment = await createHotReloadEnvironment();
    const settingsPath = join(readString(environment.env, "LAZYGOAL_HOME"), "settings.json");
    const modelId = "gpt-4o-mini";
    const connection = {
        apiKey: "desktop-create-test-key",
        baseUrl: "http://127.0.0.1:9/v1",
        models: [{ id: modelId, contextWindow: 16_000, maxOutputTokens: 4_096, tools: true }],
    };
    const selection = { family: "openai-compatible", name: "primary", model: modelId };
    await environment.writeRawSettings(JSON.stringify({
        providers: {
            "openai-compatible": {
                primary: connection,
                secondary: { ...connection, baseUrl: "http://127.0.0.1:9/secondary" },
            },
        },
        selection,
    }));
    const before = await readFile(settingsPath, "utf8");
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    const restarted = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);
        const opened = await openProjectByDirectory(request, environment.project);
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const project = `/api/projects/${readString(opened.body, "projectId")}`;
        const create = (goalId: string, name: string | undefined, chosenModel: string) => request(`${project}/api/control`, {
            method: "POST",
            body: {
                kind: "create_session", intentId: goalId, inputId: goalId, goalId,
                intent: QUESTION_INTENT, name, modelId: chosenModel,
            },
        });

        const missingConnection = await create("missing-connection", undefined, modelId);
        assert.equal(missingConnection.status, 409);
        assert.equal(missingConnection.body.error, "model_not_selectable");
        const unknownConnection = await create("unknown-connection", "removed", modelId);
        assert.equal(unknownConnection.status, 409);
        assert.equal(unknownConnection.body.status, "rejected");
        assert.equal(unknownConnection.body.error, "model_not_selectable");
        const unknownModel = await create("unknown-model", "secondary", "removed-model");
        assert.equal(unknownModel.status, 409);
        assert.equal(unknownModel.body.status, "rejected");
        assert.equal(unknownModel.body.error, "model_not_selectable");

        const created = await create("chosen-model-goal", "secondary", modelId);
        assert.equal(created.status, 202, JSON.stringify(created.body));
        const controlResult = created.body.result as Record<string, unknown>;
        const runId = readString(controlResult.result as Record<string, unknown>, "runId");
        const goalSources = await request(`${project}/goals/chosen-model-goal/models?runId=${runId}&view=sources`);
        assert.equal(goalSources.status, 200, JSON.stringify(goalSources.body));
        assert.deepEqual(goalSources.body.current, { family: selection.family, name: "secondary", modelId });
        const defaultSources = await request(`${project}/models?view=sources`);
        assert.equal(defaultSources.status, 200, JSON.stringify(defaultSources.body));
        assert.equal(defaultSources.body.current, undefined);
        const hostSettings = await request("/api/settings");
        const settingsVersion = (hostSettings.body.settings as Record<string, unknown>).version;
        const changeLegacySelection = await request("/api/settings", {
            method: "PATCH",
            body: { expected: settingsVersion, edits: [{ path: ["selection"], value: { ...selection, name: "secondary" } }] },
        });
        assert.equal(changeLegacySelection.body.error, "settings_path_not_writable");
        assert.equal(await readFile(settingsPath, "utf8"), before);

        await server.close();
        const reopenedRequest = createClient((await restarted.start(0)).origin);
        const reopened = await openProjectByDirectory(reopenedRequest, environment.project);
        assert.equal(reopened.status, 200, JSON.stringify(reopened.body));
        const restoredSources = await reopenedRequest(`${project}/goals/chosen-model-goal/models?runId=${runId}&view=sources`);
        assert.equal(restoredSources.status, 200, JSON.stringify(restoredSources.body));
        assert.deepEqual(restoredSources.body.current, goalSources.body.current);
    } finally {
        await server.close().catch(() => undefined);
        await restarted.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("blocked model selection and resume use the current Worker checkpoint", {
    timeout: 180_000,
}, async () => {
    const environment = await createHotReloadEnvironment();
    const projectB = join(dirname(environment.project), "project-b");
    await mkdir(projectB, { recursive: true });
    const modelRelease = join(environment.project, "release-blocked-model");
    const modelStarted = join(environment.project, "blocked-model-started");
    const modelRequests = join(environment.project, "blocked-model-requests.jsonl");
    environment.env.SCRIPTED_MODEL_RESUME_RELEASE = modelRelease;
    environment.env.SCRIPTED_MODEL_RESUME_START_MARKER = modelStarted;
    environment.env.SCRIPTED_MODEL_RESUME_CONTENT = BLOCKED_RESUME_CONTENT;
    environment.env.SCRIPTED_MODEL_CAPTURE_PATH = modelRequests;
    environment.env.SCRIPTED_MODEL_CAPTURE_INTENT = BLOCKED_INTENT;
    const settings = {
        providers: {
            "openai-compatible": {
                primary: {
                    apiKey: "desktop-waiting-model-selection-test-key",
                    baseUrl: "http://127.0.0.1:9/v1",
                    models: [
                        { id: "gpt-4o-mini", contextWindow: 200_000, maxOutputTokens: 4_096, tools: true },
                        { id: "model-next", contextWindow: 200_000, maxOutputTokens: 4_096, tools: true },
                    ],
                },
            },
        },
        selection: { family: "openai-compatible", name: "primary", model: "gpt-4o-mini" },
    };
    await environment.writeRawSettings(`${JSON.stringify(settings, null, 2)}\n`);
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env, externalId: "desktop-waiting-model-selection-test" });
    const goalId = "blocked-model-selection-goal";
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);
        const openedA = await openProjectByDirectory(request, environment.project);
        const openedB = await openProjectByDirectory(request, projectB);
        assert.equal(openedA.status, 200, JSON.stringify(openedA.body));
        assert.equal(openedB.status, 200, JSON.stringify(openedB.body));
        const goalsA = `/api/projects/${readString(openedA.body, "projectId")}/goals`;
        const goalsB = `/api/projects/${readString(openedB.body, "projectId")}/goals`;

        const createdA = await request(goalsA, {
            method: "POST",
            body: { goalId, inputId: "blocked-model-a-create", intent: BLOCKED_INTENT, ...PRIMARY_MODEL },
        });
        const createdB = await request(goalsB, {
            method: "POST",
            body: { goalId, inputId: "blocked-model-b-create", intent: BLOCKED_INTENT, ...PRIMARY_MODEL },
        });
        assert.equal(createdA.status, 202, JSON.stringify(createdA.body));
        assert.equal(createdB.status, 202, JSON.stringify(createdB.body));
        const runA = readString(createdA.body, "runId");
        const runB = readString(createdB.body, "runId");
        const waitingA = await waitForSession(request, `${goalsA}/${goalId}`, (session) =>
            session.waitingFor === "blocked" || session.runStatus === "failed");
        if (waitingA.runStatus === "failed") {
            const failed = await request(`${goalsA}/${goalId}?view=state`);
            assert.fail(`A's scripted Goal failed before its blocked wait: ${JSON.stringify(failed.body.goal)}`);
        }
        const waitingB = await waitForSession(request, `${goalsB}/${goalId}`, (session) =>
            session.waitingFor === "blocked" || session.runStatus === "failed");
        if (waitingB.runStatus === "failed") {
            const failed = await request(`${goalsB}/${goalId}?view=state`);
            assert.fail(`B's scripted Goal failed before its blocked wait: ${JSON.stringify(failed.body.goal)}`);
        }
        assert.equal(waitingA.runId, runA);
        assert.equal(waitingB.runId, runB);

        const unavailableModel = await request(`${goalsA}/${goalId}/model-selection`, {
            method: "POST",
            body: { runId: runA, commitRevision: waitingA.commitRevision, name: "primary", modelId: "not-saved" },
        });
        assert.equal(unavailableModel.status, 409, JSON.stringify(unavailableModel.body));
        assert.deepEqual(unavailableModel.body, { error: "model_not_selectable", refresh: false });

        const questionGoalId = "blocked-model-selection-question";
        const questionCreated = await request(goalsA, {
            method: "POST",
            body: { goalId: questionGoalId, inputId: "blocked-model-question-create", intent: QUESTION_INTENT, ...PRIMARY_MODEL },
        });
        assert.equal(questionCreated.status, 202, JSON.stringify(questionCreated.body));
        const questionRunId = readString(questionCreated.body, "runId");
        const questionWait = await waitForSession(request, `${goalsA}/${questionGoalId}`, (session) => session.waitingFor === "ask_user");
        const questionSelection = await request(`${goalsA}/${questionGoalId}/model-selection`, {
            method: "POST",
            body: { runId: questionRunId, commitRevision: questionWait.commitRevision, name: "primary", modelId: "model-next" },
        });
        assert.equal(questionSelection.status, 200, JSON.stringify(questionSelection.body));
        assert.deepEqual(questionSelection.body.selection, { modelId: "model-next", name: "primary" });
        const questionAfter = await request(`${goalsA}/${questionGoalId}?view=state`);
        assert.equal(readSession(questionAfter.body).waitingFor, "ask_user");
        assert.deepEqual(readSession(questionAfter.body).interaction, questionWait.interaction);
        assert.ok(readSession(questionAfter.body).commitRevision > questionWait.commitRevision);

        const approvalGoalId = "blocked-model-selection-approval";
        const approvalCreated = await request(goalsB, {
            method: "POST",
            body: { goalId: approvalGoalId, inputId: "blocked-model-approval-create", intent: APPROVAL_INTENT, ...PRIMARY_MODEL },
        });
        assert.equal(approvalCreated.status, 202, JSON.stringify(approvalCreated.body));
        const approvalRunId = readString(approvalCreated.body, "runId");
        const approvalWait = await waitForSession(request, `${goalsB}/${approvalGoalId}`, (session) => session.waitingFor === "action_approval");
        const approvalSelection = await request(`${goalsB}/${approvalGoalId}/model-selection`, {
            method: "POST",
            body: { runId: approvalRunId, commitRevision: approvalWait.commitRevision, name: "primary", modelId: "model-next" },
        });
        assert.equal(approvalSelection.status, 409, JSON.stringify(approvalSelection.body));
        assert.deepEqual(approvalSelection.body, { error: "model_switch_not_allowed", refresh: false });
        const approvalAfter = await request(`${goalsB}/${approvalGoalId}?view=state`);
        assert.equal(readSession(approvalAfter.body).waitingFor, "action_approval");
        assert.equal(readSession(approvalAfter.body).commitRevision, approvalWait.commitRevision);

        const selectedA = await request(`${goalsA}/${goalId}/model-selection`, {
            method: "POST",
            body: { runId: runA, commitRevision: waitingA.commitRevision, name: "primary", modelId: "model-next" },
        });
        assert.equal(selectedA.status, 200, JSON.stringify(selectedA.body));
        assert.deepEqual(selectedA.body.selection, { modelId: "model-next", name: "primary" });

        const staleSelectionA = await request(`${goalsA}/${goalId}/model-selection`, {
            method: "POST",
            body: { runId: runA, commitRevision: waitingA.commitRevision, name: "primary", modelId: "gpt-4o-mini" },
        });
        assert.equal(staleSelectionA.status, 409, JSON.stringify(staleSelectionA.body));
        assert.deepEqual(staleSelectionA.body, { error: "stale_revision", refresh: true });
        const staleResumeA = await request(`${goalsA}/${goalId}/inputs`, {
            method: "POST",
            body: {
                kind: "resume", inputId: "blocked-model-a-stale-resume", runId: runA,
                commitRevision: waitingA.commitRevision, content: BLOCKED_RESUME_CONTENT,
            },
        });
        assert.equal(staleResumeA.status, 409, JSON.stringify(staleResumeA.body));
        assert.deepEqual(staleResumeA.body, { error: "STALE_REVISION", refresh: true });

        const currentA = await request(`${goalsA}/${goalId}?view=state`);
        assert.equal(currentA.status, 200, JSON.stringify(currentA.body));
        const currentSessionA = readSession(currentA.body);
        assert.equal(currentSessionA.runId, runA);
        assert.equal(currentSessionA.runStatus, "waiting");
        assert.ok(currentSessionA.commitRevision > waitingA.commitRevision);
        const currentModelA = await request(`${goalsA}/${goalId}/models?runId=${encodeURIComponent(runA)}`);
        assert.equal(currentModelA.body.currentModelId, "model-next");

        const resumedA = await request(`${goalsA}/${goalId}/inputs`, {
            method: "POST",
            body: {
                kind: "resume", inputId: "blocked-model-a-resume", runId: runA,
                commitRevision: currentSessionA.commitRevision, content: BLOCKED_RESUME_CONTENT,
            },
        });
        assert.equal(resumedA.status, 202, JSON.stringify(resumedA.body));
        await waitForFile(modelStarted);
        const capturedAfterAResume = (await readFile(modelRequests, "utf8")).trim().split("\n")
            .map((line) => JSON.parse(line) as { readonly model: string; readonly messages: string });
        assert.ok(capturedAfterAResume.some((call) => call.model === "model-next"
            && call.messages.includes(BLOCKED_RESUME_CONTENT)));
        await writeFile(modelRelease, "release-a\n");
        const completedA = await waitForSession(request, `${goalsA}/${goalId}`, (session) => session.runStatus === "completed");
        assert.equal(completedA.runId, runA);
        await rm(modelRelease, { force: true });
        await rm(modelStarted, { force: true });

        const resumedFirstB = await request(`${goalsB}/${goalId}/inputs`, {
            method: "POST",
            body: {
                kind: "resume", inputId: "blocked-model-b-resume", runId: runB,
                commitRevision: waitingB.commitRevision, content: BLOCKED_RESUME_CONTENT,
            },
        });
        assert.equal(resumedFirstB.status, 202, JSON.stringify(resumedFirstB.body));
        await waitForFile(modelStarted);
        const selectedWhileRunningB = await request(`${goalsB}/${goalId}/model-selection`, {
            method: "POST",
            body: { runId: runB, commitRevision: waitingB.commitRevision, name: "primary", modelId: "model-next" },
        });
        assert.equal(selectedWhileRunningB.status, 409, JSON.stringify(selectedWhileRunningB.body));
        assert.deepEqual(selectedWhileRunningB.body, { error: "model_switch_not_allowed", refresh: false });
        const unchangedModelB = await request(`${goalsB}/${goalId}/models?runId=${encodeURIComponent(runB)}`);
        assert.equal(unchangedModelB.status, 200, JSON.stringify(unchangedModelB.body));
        assert.equal(unchangedModelB.body.currentModelId, "gpt-4o-mini");

        const homeSettings = await request("/api/settings");
        assert.equal(homeSettings.status, 200, JSON.stringify(homeSettings.body));
        assert.deepEqual((homeSettings.body.settings as Record<string, unknown>).selection, settings.selection);
        await writeFile(modelRelease, "release-b\n");
        const completedB = await waitForSession(request, `${goalsB}/${goalId}`, (session) => session.runStatus === "completed");
        assert.equal(completedB.runId, runB);
        await waitForExecutionInactive(request, `${goalsB}/${goalId}`);
        const delayedSelection = await request(`${goalsB}/${goalId}/model-selection`, {
            method: "POST",
            body: { runId: runB, commitRevision: waitingB.commitRevision, name: "primary", modelId: "model-next" },
        });
        assert.equal(delayedSelection.status, 409, JSON.stringify(delayedSelection.body));
        const settledModelB = await request(`${goalsB}/${goalId}/models?runId=${encodeURIComponent(runB)}`);
        assert.equal(settledModelB.body.currentModelId, "gpt-4o-mini");
        const capturedRequests = (await readFile(modelRequests, "utf8")).trim().split("\n")
            .map((line) => JSON.parse(line) as { readonly model: string; readonly messages: string });
        assert.ok(capturedRequests.some((call) => call.model === "gpt-4o-mini"
            && call.messages.includes(BLOCKED_RESUME_CONTENT)));

    } finally {
        await writeFile(modelRelease, "release-cleanup\n");
        await server.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("a restarted desktop host restores one project's persisted Goal and leaves the other untouched", {
    timeout: 180_000,
}, async () => {
    const environment = await createEnvironment();
    const goalId = "restart-goal";
    let server = createDesktopHttpServer({
        token: TOKEN,
        env: environment.env,
        externalId: "desktop-http-restart",
    });
    try {
        const first = await server.start(0);
        let request = createClient(first.origin);

        const openedA = await openProjectByDirectory(request, environment.projectA);
        assert.equal(openedA.status, 200, JSON.stringify(openedA.body));
        const projectIdA = readString(openedA.body, "projectId");
        const openedB = await openProjectByDirectory(request, environment.projectB);
        assert.equal(openedB.status, 200, JSON.stringify(openedB.body));
        const projectIdB = readString(openedB.body, "projectId");
        const goalsA = `/api/projects/${projectIdA}/goals`;
        const goalsB = `/api/projects/${projectIdB}/goals`;

        const createdA = await request(goalsA, {
            method: "POST",
            body: { goalId, inputId: "restart-a-create", intent: QUESTION_INTENT },
        });
        assert.equal(createdA.status, 202, JSON.stringify(createdA.body));
        const runA = readString(createdA.body, "runId");
        const createdB = await request(goalsB, {
            method: "POST",
            body: { goalId, inputId: "restart-b-create", intent: QUESTION_INTENT },
        });
        assert.equal(createdB.status, 202, JSON.stringify(createdB.body));
        const runB = readString(createdB.body, "runId");

        const waitingA = await waitForSession(request, `${goalsA}/${goalId}`, (session) =>
            session.waitingFor === "ask_user");
        const interactionA = readInteraction(waitingA);
        const waitingB = await waitForSession(request, `${goalsB}/${goalId}`, (session) =>
            session.waitingFor === "ask_user");
        assert.equal(waitingB.runId, runB);

        await server.close();

        server = createDesktopHttpServer({
            token: TOKEN,
            env: environment.env,
            externalId: "desktop-http-restart",
        });
        const second = await server.start(0);
        request = createClient(second.origin);
        const listed = await request("/api/projects");
        assert.equal(listed.status, 200, JSON.stringify(listed.body));
        assert.deepEqual(listed.body.projects, [], "a new host starts without selected projects");

        const reopenedA = await openProjectByDirectory(request, environment.projectA);
        assert.equal(reopenedA.status, 200, JSON.stringify(reopenedA.body));
        assert.equal(
            readString(reopenedA.body, "projectId"),
            projectIdA,
            "a project keeps its workspace identity across host restarts",
        );

        const restoredA = await waitForSession(request, `${goalsA}/${goalId}`, () => true);
        assert.equal(restoredA.runId, runA, "the restarted host restores the same Run");
        assert.equal(restoredA.runStatus, "waiting");
        assert.equal(restoredA.interaction?.interactionId, interactionA.interactionId);
        assert.equal(restoredA.needsRecovery, true, "host exit leaves recovery evidence for the next owner");

        const unopenedB = await request(`${goalsB}/${goalId}?view=state`);
        assert.equal(unopenedB.status, 404, JSON.stringify(unopenedB.body));
        assert.equal(unopenedB.body.error, "project_not_open");

        const resumed = await request(`${goalsA}/${goalId}/inputs`, {
            method: "POST",
            body: {
                kind: "resume",
                inputId: "restart-a-resume",
                runId: runA,
                commitRevision: restoredA.commitRevision,
            },
        });
        assert.equal(resumed.status, 202, JSON.stringify(resumed.body));
        const owned = await waitForSession(request, `${goalsA}/${goalId}`, (session) =>
            session.needsRecovery === false);
        assert.equal(owned.runId, runA);

        await answerPendingQuestion(request, `${goalsA}/${goalId}`, runA, interactionA, "restart-a-answer");
        const answerReceipt = await request(`${goalsA}/${goalId}/inputs/restart-a-answer`);
        assert.equal(answerReceipt.status, 200, JSON.stringify(answerReceipt.body));
        assert.equal(
            (answerReceipt.body.receipt as Record<string, unknown>).status,
            "applied",
            "the resumed Run applies the answer",
        );
        // 宿主退出终止了原 Worker；新 Worker 的脚本化模型从首个响应重新开始，所以恢复后的 Run 先回到问卷等待。
        const advanced = await waitForSession(request, `${goalsA}/${goalId}`, (session) =>
            session.interaction !== undefined && session.interaction.interactionId !== interactionA.interactionId);
        assert.equal(advanced.runId, runA, "the resumed Run keeps its original identity");

        await answerPendingQuestion(request, `${goalsA}/${goalId}`, runA, readInteraction(advanced), "restart-a-answer-2");
        const completedA = await waitForSession(request, `${goalsA}/${goalId}`, (session) =>
            session.runStatus === "completed");
        assert.equal(completedA.runId, runA);

        const reopenedB = await openProjectByDirectory(request, environment.projectB);
        assert.equal(reopenedB.status, 200, JSON.stringify(reopenedB.body));
        assert.equal(readString(reopenedB.body, "projectId"), projectIdB);
        const untouchedB = await waitForSession(request, `${goalsB}/${goalId}`, () => true);
        assert.equal(untouchedB.runId, runB, "answering A does not replace B's Run");
        assert.equal(untouchedB.runStatus, "waiting", "answering A does not advance B");
        assert.equal(untouchedB.interaction?.requestId, waitingB.interaction?.requestId);
    } finally {
        await server.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("closing a project event stream keeps its Goal running and resubscribing reads the committed result", {
    timeout: 120_000,
}, async () => {
    const environment = await createEnvironment();
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    const goalId = "detached-subscription";
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);
        const opened = await openProjectByDirectory(request, environment.projectA);
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const goals = `/api/projects/${readString(opened.body, "projectId")}/goals`;

        const created = await request(goals, {
            method: "POST",
            body: { goalId, inputId: "detach-create", intent: QUESTION_INTENT },
        });
        assert.equal(created.status, 202, JSON.stringify(created.body));
        const runId = readString(created.body, "runId");
        const waiting = await waitForSession(request, `${goals}/${goalId}`, (session) =>
            session.waitingFor === "ask_user");
        const interaction = readInteraction(waiting);

        const firstEvents = await openEventStream(address.origin, `${goals}/${goalId}/events`);
        try {
            const sync = await firstEvents.next(10_000);
            assert.ok(sync !== undefined, "the stream must start with a state sync");
            assert.equal(sync.type, "state_sync");
        } finally {
            await firstEvents.close();
        }

        await answerPendingQuestion(request, `${goals}/${goalId}`, runId, interaction, "detach-answer");
        const completed = await waitForSession(request, `${goals}/${goalId}`, (session) =>
            session.runStatus === "completed");
        assert.equal(completed.runId, runId, "execution continues without a subscriber");

        const resubscribed = await openEventStream(address.origin, `${goals}/${goalId}/events`);
        try {
            const sync = await resubscribed.next(10_000);
            assert.ok(sync !== undefined, "resubscribing must deliver a state sync");
            assert.equal(sync.type, "state_sync");
            assert.equal(readEventState(sync).runId, runId);
            assert.equal(readEventState(sync).runStatus, "completed");
        } finally {
            await resubscribed.close();
        }

        const messages = await request(`${goals}/${goalId}/messages?limit=50`);
        assert.equal(messages.status, 200, JSON.stringify(messages.body));
        const committed = (messages.body.messages as readonly Record<string, unknown>[])
            .some((message) => message.role === "assistant" && message.runId === runId);
        assert.equal(committed, true, "the committed answer is persisted after the stream closed");
    } finally {
        await server.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("manual project approvals survive a fresh subscription and only execute after the user approves", {
    timeout: 240_000,
    skip: !isSeatbeltSupported(),
}, async () => {
    const environment = await createEnvironment();
    const reference = join(environment.root, "fixture-reference.txt");
    await writeFile(reference, "Fixture reference.");
    environment.env.SCRIPTED_MODEL_APPROVAL_REFERENCE = reference;
    environment.env.LLM_CONTEXT_WINDOW_TOKENS = String(TOOL_WORKFLOW_WINDOW_TOKENS);
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    const goalId = "approval-goal";
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);
        const openedA = await openProjectByDirectory(request, environment.projectA);
        assert.equal(openedA.status, 200, JSON.stringify(openedA.body));
        const projectIdA = readString(openedA.body, "projectId");
        const openedB = await openProjectByDirectory(request, environment.projectB);
        assert.equal(openedB.status, 200, JSON.stringify(openedB.body));
        const projectIdB = readString(openedB.body, "projectId");
        const goalsA = `/api/projects/${projectIdA}/goals`;
        const goalsB = `/api/projects/${projectIdB}/goals`;

        const createdA = await request(goalsA, {
            method: "POST",
            body: { goalId, inputId: "approval-a-create", intent: APPROVAL_INTENT },
        });
        assert.equal(createdA.status, 202, JSON.stringify(createdA.body));
        const runA = readString(createdA.body, "runId");
        const waitingA = await waitForSession(request, `${goalsA}/${goalId}`, (session) =>
            session.waitingFor === "action_approval");
        const interactionA = readInteraction(waitingA);
        assert.equal(interactionA.kind, "action_approval");
        const actionA = interactionA.actionId ?? interactionA.requestId;
        assert.ok(actionA !== undefined, "the approval wait exposes its Action identity");

        const details = await request(
            `${goalsA}/${goalId}/actions/${encodeURIComponent(actionA)}?runId=${encodeURIComponent(runA)}`,
        );
        assert.equal(details.status, 200, JSON.stringify(details.body));
        assert.equal(details.body.toolId, "bash");
        assert.ok(typeof details.body.input === "object" && details.body.input !== null);

        const staleDetails = await request(
            `${goalsA}/${goalId}/actions/${encodeURIComponent(actionA)}?runId=stale-run`,
        );
        assert.equal(staleDetails.status, 409, JSON.stringify(staleDetails.body));
        assert.equal(staleDetails.body.error, "stale_run");
        const mismatchedDetails = await request(
            `${goalsA}/${goalId}/actions/${encodeURIComponent("action:missing")}?runId=${encodeURIComponent(runA)}`,
        );
        assert.equal(mismatchedDetails.status, 409, JSON.stringify(mismatchedDetails.body));
        assert.equal(mismatchedDetails.body.error, "action_not_waiting");

        const review = await request(`${goalsA}/${goalId}/action-reviews`, {
            method: "POST",
            body: { runId: runA, actionId: actionA, input: details.body.input, scope: "workspace" },
        });
        assert.equal(review.status, 200, JSON.stringify(review.body));
        const reviewed = review.body.review;
        assert.ok(typeof reviewed === "object" && reviewed !== null);
        const reviewBody = reviewed as Record<string, unknown>;
        const availableScopes = reviewBody.availableScopes;
        assert.ok(Array.isArray(availableScopes), "the review reports its available scopes");
        assert.deepEqual(
            new Set(availableScopes as readonly string[]),
            new Set(["action", "goal", "workspace"]),
            "a sandbox approval can persist beyond the single Action",
        );
        const reviewRef = readString(reviewBody, "reviewRef");

        const staleReview = await request(`${goalsA}/${goalId}/action-reviews`, {
            method: "POST",
            body: { runId: "stale-run", actionId: actionA },
        });
        assert.equal(staleReview.status, 409, JSON.stringify(staleReview.body));
        assert.equal(staleReview.body.error, "stale_run");
        const mismatchedReview = await request(`${goalsA}/${goalId}/action-reviews`, {
            method: "POST",
            body: { runId: runA, actionId: "action:missing" },
        });
        assert.equal(mismatchedReview.status, 422, JSON.stringify(mismatchedReview.body));
        assert.equal(mismatchedReview.body.error, "action_id_mismatch");
        const mismatchedControlReview = await request(`/api/projects/${projectIdA}/api/control`, {
            method: "POST",
            body: { kind: "action_review", intentId: "intent-review", goalId, runId: runA, actionId: "action:missing" },
        });
        assert.equal(mismatchedControlReview.status, 409, JSON.stringify(mismatchedControlReview.body));
        assert.equal(mismatchedControlReview.body.status, "rejected");
        assert.equal(mismatchedControlReview.body.error, "action_id_mismatch");

        const eventsA = await openEventStream(address.origin, `${goalsA}/${goalId}/events`);
        try {
            const syncA = await eventsA.next(10_000);
            assert.ok(syncA !== undefined, "the approval subscriber must receive an initial state sync");
            assert.equal(syncA.type, "state_sync");
            assert.equal(readEventState(syncA).runId, runA);
            assert.equal(readEventState(syncA).interaction?.actionId, actionA);
            await assert.rejects(readFile(join(environment.projectA, "approved.txt")), /ENOENT/);

            const approved = await request(`${goalsA}/${goalId}/inputs`, {
                method: "POST",
                body: {
                    kind: "respond",
                    inputId: "approval-a-answer",
                    runId: runA,
                    requestId: actionA,
                    response: {
                        kind: "approve_action_revision",
                        actionId: actionA,
                        input: reviewBody.finalInput,
                        reviewRef,
                        scope: "workspace",
                    },
                },
            });
            assert.equal(approved.status, 202, JSON.stringify(approved.body));
            const decidedA = await waitForEventState(eventsA, (state) =>
                state.interaction?.actionId !== actionA && state.runStatus === "completed");
            assert.equal(decidedA.runId, runA, "the subscriber observes the approved Run completing");
        } finally {
            await eventsA.close();
        }

        const completedA = await waitForSession(request, `${goalsA}/${goalId}`, (session) =>
            session.runStatus === "completed");
        assert.equal(completedA.runId, runA);
        assert.equal(await readFile(join(environment.projectA, "approved.txt"), "utf8"), "approved");

        const exemptions = await request(`${goalsA}/${goalId}/exemptions?runId=${encodeURIComponent(runA)}`);
        assert.equal(exemptions.status, 200, JSON.stringify(exemptions.body));
        const grants = exemptions.body.exemptions as readonly Record<string, unknown>[];
        const workspaceGrant = grants.find((grant) => grant.scope === "workspace" && grant.status === "active");
        assert.ok(workspaceGrant !== undefined, "the workspace-scoped approval stays visible as an exemption");
        const exemptionId = readString(workspaceGrant, "id");

        const revoked = await request(`/api/projects/${projectIdA}/api/control`, {
            method: "POST",
            body: { kind: "exemption_revoke", intentId: "intent-revoke", goalId, runId: runA, exemptionId },
        });
        assert.equal(revoked.status, 200, JSON.stringify(revoked.body));
        assert.equal(revoked.body.status, "accepted");
        const afterRevoke = await request(`${goalsA}/${goalId}/exemptions?runId=${encodeURIComponent(runA)}`);
        assert.equal(afterRevoke.status, 200, JSON.stringify(afterRevoke.body));
        const revokedGrant = (afterRevoke.body.exemptions as readonly Record<string, unknown>[])
            .find((grant) => grant.id === exemptionId);
        assert.equal(revokedGrant?.status, "revoked");

        const createdB = await request(goalsB, {
            method: "POST",
            body: { goalId, inputId: "approval-b-create", intent: APPROVAL_INTENT },
        });
        assert.equal(createdB.status, 202, JSON.stringify(createdB.body));
        const runB = readString(createdB.body, "runId");
        const waitingB = await waitForSession(request, `${goalsB}/${goalId}`, (session) =>
            session.waitingFor === "action_approval");
        const interactionB = readInteraction(waitingB);
        const actionB = interactionB.actionId ?? interactionB.requestId;
        assert.ok(actionB !== undefined);
        const detailsB = await request(
            `${goalsB}/${goalId}/actions/${encodeURIComponent(actionB)}?runId=${encodeURIComponent(runB)}`,
        );
        assert.equal(detailsB.status, 200, JSON.stringify(detailsB.body));

        const eventsB = await openEventStream(address.origin, `${goalsB}/${goalId}/events`);
        try {
            const rejected = await request(`${goalsB}/${goalId}/inputs`, {
                method: "POST",
                body: {
                    kind: "respond",
                    inputId: "approval-b-answer",
                    runId: runB,
                    requestId: actionB,
                    response: { kind: "reject_action", actionId: actionB, reason: "Do not read the reference." },
                },
            });
            assert.equal(rejected.status, 202, JSON.stringify(rejected.body));
            const decidedB = await waitForEventState(eventsB, (state) =>
                state.interaction?.actionId !== actionB
                && (state.runStatus === "completed" || state.runStatus === "failed"));
            assert.equal(decidedB.runId, runB);
            assert.equal(decidedB.runStatus, "completed", "the rejection is observed and the Run continues");
            await assert.rejects(
                readFile(join(environment.projectB, "approved.txt"), "utf8"),
                /ENOENT/,
                "a rejected Action must not execute",
            );
        } finally {
            await eventsB.close();
        }
    } finally {
        await server.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("a project reads and updates its permission profile while another project keeps its own", {
    timeout: 120_000,
}, async () => {
    const environment = await createEnvironment();
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    const goalId = "permission-goal";
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);
        const openedA = await openProjectByDirectory(request, environment.projectA);
        assert.equal(openedA.status, 200, JSON.stringify(openedA.body));
        const projectIdA = readString(openedA.body, "projectId");
        const openedB = await openProjectByDirectory(request, environment.projectB);
        assert.equal(openedB.status, 200, JSON.stringify(openedB.body));
        const projectIdB = readString(openedB.body, "projectId");
        const projectA = `/api/projects/${projectIdA}`;
        const projectB = `/api/projects/${projectIdB}`;
        const goalsA = `${projectA}/goals`;
        const goalsB = `${projectB}/goals`;

        const createdA = await request(goalsA, {
            method: "POST",
            body: { goalId, inputId: "permission-a-create", intent: QUESTION_INTENT },
        });
        assert.equal(createdA.status, 202, JSON.stringify(createdA.body));
        const runA = readString(createdA.body, "runId");
        await waitForSession(request, `${goalsA}/${goalId}`, (session) => session.waitingFor === "ask_user");
        const createdB = await request(goalsB, {
            method: "POST",
            body: { goalId, inputId: "permission-b-create", intent: QUESTION_INTENT },
        });
        assert.equal(createdB.status, 202, JSON.stringify(createdB.body));
        const runB = readString(createdB.body, "runId");
        await waitForSession(request, `${goalsB}/${goalId}`, (session) => session.waitingFor === "ask_user");

        const initialA = await request(`${projectA}/api/project/permission-profile`);
        assert.equal(initialA.status, 200, JSON.stringify(initialA.body));
        assert.equal((initialA.body.profile as Record<string, unknown>).sandbox, "workspace-write");
        assert.equal((initialA.body.profile as Record<string, unknown>).reviewer, "user");
        assert.equal(initialA.body.revision, 0);

        const automaticProfile = { sandbox: "workspace-write", approvals: "on-request", reviewer: "auto_review", writableRoots: [] };
        const updatedA = await request(`${projectA}/api/project/permission-profile`, {
            method: "POST",
            body: { profile: automaticProfile, expectedRevision: initialA.body.revision },
        });
        assert.equal(updatedA.status, 200, JSON.stringify(updatedA.body));
        assert.equal((updatedA.body.profile as Record<string, unknown>).reviewer, "auto_review");
        assert.equal(updatedA.body.revision, 1);

        const staleWriteA = await request(`${projectA}/api/project/permission-profile`, {
            method: "POST",
            body: {
                profile: { sandbox: "read-only", approvals: "on-request", reviewer: "user", writableRoots: [] },
                expectedRevision: initialA.body.revision,
            },
        });
        assert.equal(staleWriteA.status, 409, JSON.stringify(staleWriteA.body));
        assert.equal(staleWriteA.body.error, "conflict");
        assert.equal((staleWriteA.body.profile as Record<string, unknown>).reviewer, "auto_review");
        assert.equal(staleWriteA.body.revision, 1);

        const afterConflictA = await request(`${projectA}/api/project/permission-profile`);
        assert.equal(afterConflictA.status, 200, JSON.stringify(afterConflictA.body));
        assert.equal((afterConflictA.body.profile as Record<string, unknown>).reviewer, "auto_review");
        assert.equal(afterConflictA.body.revision, 1, "a conflicting write keeps the stored revision");

        const untouchedB = await request(`${projectB}/api/project/permission-profile`);
        assert.equal(untouchedB.status, 200, JSON.stringify(untouchedB.body));
        assert.equal((untouchedB.body.profile as Record<string, unknown>).reviewer, "user", "another project keeps its own profile");
        assert.equal(untouchedB.body.revision, 0);

        const readOnlyViaControl = await request(`${projectB}/api/control`, {
            method: "POST",
            body: {
                kind: "permission_profile",
                intentId: "intent-profile-b",
                profile: { sandbox: "read-only", approvals: "on-request", reviewer: "user", writableRoots: [] },
                expectedRevision: untouchedB.body.revision,
            },
        });
        assert.equal(readOnlyViaControl.status, 200, JSON.stringify(readOnlyViaControl.body));
        assert.equal(readOnlyViaControl.body.status, "accepted");
        const conflictViaControl = await request(`${projectB}/api/control`, {
            method: "POST",
            body: {
                kind: "permission_profile",
                intentId: "intent-profile-b-stale",
                profile: automaticProfile,
                expectedRevision: untouchedB.body.revision,
            },
        });
        assert.equal(conflictViaControl.status, 409, JSON.stringify(conflictViaControl.body));
        assert.equal(conflictViaControl.body.status, "rejected");
        assert.equal(conflictViaControl.body.error, "conflict");

        const readOnlyB = await request(`${projectB}/api/project/permission-profile`);
        assert.equal(readOnlyB.status, 200, JSON.stringify(readOnlyB.body));
        assert.equal((readOnlyB.body.profile as Record<string, unknown>).sandbox, "read-only");
        const isolatedA = await request(`${projectA}/api/project/permission-profile`);
        assert.equal(isolatedA.status, 200, JSON.stringify(isolatedA.body));
        assert.equal((isolatedA.body.profile as Record<string, unknown>).sandbox, "workspace-write");
        assert.equal((isolatedA.body.profile as Record<string, unknown>).reviewer, "auto_review");

        const exemptionsA = await request(`${goalsA}/${goalId}/exemptions?runId=${encodeURIComponent(runA)}`);
        assert.equal(exemptionsA.status, 200, JSON.stringify(exemptionsA.body));
        assert.deepEqual(exemptionsA.body.exemptions, []);
        const exemptionsB = await request(`${goalsB}/${goalId}/exemptions?runId=${encodeURIComponent(runB)}`);
        assert.equal(exemptionsB.status, 200, JSON.stringify(exemptionsB.body));
        assert.deepEqual(exemptionsB.body.exemptions, []);
        const staleExemptions = await request(`${goalsA}/${goalId}/exemptions?runId=stale-run`);
        assert.equal(staleExemptions.status, 409, JSON.stringify(staleExemptions.body));
        assert.equal(staleExemptions.body.error, "stale_run");
    } finally {
        await server.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("a project archives and deletes only its own terminal Goal", { timeout: 180_000 }, async () => {
    const environment = await createEnvironment();
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    const goalId = "managed-goal";
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);
        const openedA = await openProjectByDirectory(request, environment.projectA);
        assert.equal(openedA.status, 200, JSON.stringify(openedA.body));
        const projectIdA = readString(openedA.body, "projectId");
        const openedB = await openProjectByDirectory(request, environment.projectB);
        assert.equal(openedB.status, 200, JSON.stringify(openedB.body));
        const projectIdB = readString(openedB.body, "projectId");
        const goalsA = `/api/projects/${projectIdA}/goals`;
        const goalsB = `/api/projects/${projectIdB}/goals`;
        const controlA = `/api/projects/${projectIdA}/api/control`;

        const createdA = await request(goalsA, {
            method: "POST",
            body: { goalId, inputId: "manage-a-create", intent: QUESTION_INTENT },
        });
        assert.equal(createdA.status, 202, JSON.stringify(createdA.body));
        const runA = readString(createdA.body, "runId");
        const waitingA = await waitForSession(request, `${goalsA}/${goalId}`, (session) =>
            session.waitingFor === "ask_user");
        const createdB = await request(goalsB, {
            method: "POST",
            body: { goalId, inputId: "manage-b-create", intent: QUESTION_INTENT },
        });
        assert.equal(createdB.status, 202, JSON.stringify(createdB.body));
        const runB = readString(createdB.body, "runId");
        await waitForSession(request, `${goalsB}/${goalId}`, (session) => session.waitingFor === "ask_user");

        const archiveRunning = await request(controlA, {
            method: "POST",
            body: { kind: "goal_archive", intentId: "intent-archive-running", goalId, archived: true },
        });
        assert.equal(archiveRunning.status, 409, JSON.stringify(archiveRunning.body));
        assert.equal(archiveRunning.body.status, "rejected");
        assert.equal(archiveRunning.body.error, "goal_not_terminal");
        const deleteRunning = await request(controlA, {
            method: "POST",
            body: { kind: "goal_delete", intentId: "intent-delete-running", goalId },
        });
        assert.equal(deleteRunning.status, 409, JSON.stringify(deleteRunning.body));
        assert.equal(deleteRunning.body.error, "goal_not_terminal");
        const archiveRunningRest = await request(`${goalsA}/${goalId}/archive`, {
            method: "POST",
            body: { archived: true },
        });
        assert.equal(archiveRunningRest.status, 409, JSON.stringify(archiveRunningRest.body));
        assert.equal(archiveRunningRest.body.error, "goal_not_terminal");
        const deleteRunningRest = await request(`${goalsA}/${goalId}`, { method: "DELETE" });
        assert.equal(deleteRunningRest.status, 409, JSON.stringify(deleteRunningRest.body));
        assert.equal(deleteRunningRest.body.error, "goal_not_terminal");

        await answerPendingQuestion(request, `${goalsA}/${goalId}`, runA, readInteraction(waitingA), "manage-a-answer");
        await waitForSession(request, `${goalsA}/${goalId}`, (session) => session.runStatus === "completed");
        await waitForExecutionInactive(request, `${goalsA}/${goalId}`);

        const archived = await request(controlA, {
            method: "POST",
            body: { kind: "goal_archive", intentId: "intent-archive", goalId, archived: true },
        });
        assert.equal(archived.status, 200, JSON.stringify(archived.body));
        assert.equal(archived.body.status, "accepted");
        const listedArchived = await request(goalsA);
        assert.equal(listedArchived.status, 200, JSON.stringify(listedArchived.body));
        const archivedItem = (listedArchived.body.goals as readonly Record<string, unknown>[])
            .find((goal) => goal.goalId === goalId);
        assert.equal(archivedItem?.archived, true);

        const unarchived = await request(`${goalsA}/${goalId}/archive`, {
            method: "POST",
            body: { archived: false },
        });
        assert.equal(unarchived.status, 200, JSON.stringify(unarchived.body));
        assert.equal(unarchived.body.ok, true);
        const listedUnarchived = await request(goalsA);
        const unarchivedItem = (listedUnarchived.body.goals as readonly Record<string, unknown>[])
            .find((goal) => goal.goalId === goalId);
        assert.equal(unarchivedItem?.archived, false);

        const deleted = await request(controlA, {
            method: "POST",
            body: { kind: "goal_delete", intentId: "intent-delete", goalId },
        });
        assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
        assert.equal(deleted.body.status, "accepted");
        const deletedGoal = await request(`${goalsA}/${goalId}`);
        assert.equal(deletedGoal.status, 404, JSON.stringify(deletedGoal.body));
        assert.equal(deletedGoal.body.error, "goal_not_found");
        const listedAfterDelete = await request(goalsA);
        assert.equal(
            (listedAfterDelete.body.goals as readonly Record<string, unknown>[])
                .some((goal) => goal.goalId === goalId),
            false,
        );

        const untouchedB = await request(`${goalsB}/${goalId}?view=state`);
        assert.equal(untouchedB.status, 200, JSON.stringify(untouchedB.body));
        const sessionB = readSession(untouchedB.body);
        assert.equal(sessionB.runId, runB, "deleting A's Goal does not touch B's Goal with the same ID");
        assert.equal(sessionB.runStatus, "waiting");
        const listedB = await request(goalsB);
        const itemB = (listedB.body.goals as readonly Record<string, unknown>[])
            .find((goal) => goal.goalId === goalId);
        assert.equal(itemB?.archived, false);
    } finally {
        await server.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("closing a starting desktop HTTP server settles startup and stops listening", {
    timeout: 30_000,
}, async () => {
    const server = createDesktopHttpServer({ token: TOKEN });
    const starting = server.start(0);
    const closing = server.close();
    await closing;
    const address = await starting;
    await assert.rejects(
        fetch(`${address.origin}/api/projects`, {
            headers: { authorization: `Bearer ${TOKEN}` },
        }),
        /fetch failed|ECONNREFUSED|socket hang up/i,
    );
    await assert.rejects(server.start(0), /closed/i);

    const neverStarted = createDesktopHttpServer({ token: TOKEN });
    await neverStarted.close();
    await assert.rejects(neverStarted.start(0), /closed/i);
});

test("the desktop HTTP server rejects a regular file as a project root", { timeout: 30_000 }, async () => {
    const environment = await createEnvironment();
    const filePath = join(environment.root, "plain-file");
    await writeFile(filePath, "not a project");
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);
        const opened = await openProjectByDirectory(request, filePath);
        assert.equal(opened.status, 400, JSON.stringify(opened.body));
        assert.equal(opened.body.error, "project_not_found");
        const listed = await request("/api/projects");
        assert.equal(listed.status, 200, JSON.stringify(listed.body));
        assert.deepEqual(listed.body.projects, []);
    } finally {
        await server.close().catch(() => undefined);
        await environment.cleanup();
    }
});

test("the project model catalog follows settings hot reload", { timeout: 120_000 }, async () => {
    const environment = await createHotReloadEnvironment();
    const server = createDesktopHttpServer({ token: TOKEN, env: environment.env });
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);
        const opened = await openProjectByDirectory(request, environment.project);
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const projectId = readString(opened.body, "projectId");
        const modelsPath = `/api/projects/${projectId}/models`;

        const initial = await waitForCatalogModel(request, modelsPath, "gpt-4o-mini");
        assert.equal(initial.name, "primary");

        await environment.writeSettings("secondary", "gpt-4.1-mini");
        const reloaded = await waitForCatalogModel(request, modelsPath, "gpt-4.1-mini");
        assert.equal(reloaded.name, "secondary");

        const created = await request(`/api/projects/${projectId}/goals`, {
            method: "POST",
            body: { goalId: "reload-goal", inputId: "reload-create", intent: QUESTION_INTENT, name: "secondary", modelId: "gpt-4.1-mini" },
        });
        assert.equal(created.status, 202, JSON.stringify(created.body));
        const runId = readString(created.body, "runId");
        const goalModels = await request(
            `/api/projects/${projectId}/goals/reload-goal/models?runId=${encodeURIComponent(runId)}`,
        );
        assert.equal(goalModels.status, 200, JSON.stringify(goalModels.body));
        assert.equal(goalModels.body.currentModelId, "gpt-4.1-mini");
        assert.equal(goalModels.body.name, "secondary");
    } finally {
        await server.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("a Home without a global default selection opens the project, reads a saved Goal, and lists declared candidates", {
    timeout: 120_000,
}, async () => {
    const environment = await createHotReloadEnvironment({ withSettings: false });
    await environment.writeRawSettings(`${JSON.stringify({
        providers: { "openai-compatible": {
            primary: {
                apiKey: "sk-desktop-no-default",
                baseUrl: "http://127.0.0.1:9/v1",
                models: [{ id: "gpt-4o-mini", contextWindow: 200_000, maxOutputTokens: 4_096 }],
            },
            main: { apiKey: "sk-desktop-mistral", baseUrl: "https://api.mistral.ai/v1", models: [] },
        } },
    }, null, 2)}\n`);
    const server = createDesktopHttpServer({
        token: TOKEN,
        env: environment.env,
        externalId: "desktop-no-default-selection-test",
    });
    try {
        const request = createClient((await server.start(0)).origin);
        // 先登记项目以取得项目标识，再写入 Goal 快照，最后打开实例读取它。
        const projectId = await registerProject(request, environment.project);
        await writeGoalFixture(projectDataDirectory(environment.env, projectId), "saved-goal", {
            provider: "openai-compatible",
            name: "primary",
            modelId: "gpt-4o-mini",
            contextWindowTokens: 200_000,
            maxOutputTokens: 4_096,
            inputEstimator: { kind: "character-v1" },
        }, "completed");
        const opened = await request(`/api/project-registry/${projectId}/open`, { method: "POST" });
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const base = `/api/projects/${projectId}`;

        const goals = await request(`${base}/goals`);
        assert.equal(goals.status, 200, JSON.stringify(goals.body));
        assert.deepEqual(
            (goals.body.goals as readonly { goalId: string }[]).map(goal => goal.goalId),
            ["saved-goal"],
        );
        const saved = await request(`${base}/goals/saved-goal?view=state`);
        assert.equal(saved.status, 200, JSON.stringify(saved.body));
        assert.equal(readSession(saved.body).runId, "run-saved-goal");

        const models = await waitForCatalogModel(request, `${base}/models`, "gpt-4o-mini");
        assert.equal(models.name, "primary");
        const goalModels = await request(`${base}/goals/saved-goal/models?runId=run-saved-goal`);
        assert.equal(goalModels.status, 200, JSON.stringify(goalModels.body));
        assert.equal(goalModels.body.currentModelId, "gpt-4o-mini");

        const sources = await request(`${base}/models?view=sources`);
        assert.equal(sources.status, 200, JSON.stringify(sources.body));
        assert.equal(sources.body.current, undefined);
        assert.deepEqual(
            sources.body.sources,
            [
                { kind: "openai-compatible", name: "primary", label: "primary", active: false, endpointHost: "127.0.0.1" },
                { kind: "openai-compatible", name: "main", label: "main", active: false, endpointHost: "api.mistral.ai" },
            ],
        );
        const goalSources = await request(`${base}/goals/saved-goal/models?runId=run-saved-goal&view=sources`);
        assert.equal(goalSources.status, 200, JSON.stringify(goalSources.body));
        assert.deepEqual(goalSources.body.current, { family: "openai-compatible", name: "primary", modelId: "gpt-4o-mini" });
        assert.deepEqual(goalSources.body.sources, [
            { kind: "openai-compatible", name: "primary", label: "primary", active: true, endpointHost: "127.0.0.1" },
            { kind: "openai-compatible", name: "main", label: "main", active: false, endpointHost: "api.mistral.ai" },
        ]);

        await environment.writeSettings("secondary", "gpt-4o-mini");
        const savedGoalPath = `${base}/goals/saved-goal`;
        const unavailable = await request(`${savedGoalPath}/inputs`, {
            method: "POST",
            body: { kind: "message", inputId: "removed-provider", runId: "run-saved-goal", content: "Continue" },
        });
        assert.equal(unavailable.status, 409);
        assert.equal(unavailable.body.error, "model_selection_required");
        const history = await request(`${savedGoalPath}?view=state`);
        assert.equal(history.status, 200);
        assert.equal(readSession(history.body).runId, "run-saved-goal");
    } finally {
        await server.close().catch(() => undefined);
        await environment.cleanup();
    }
});

test("a project whose Home declares no provider connection reports no model source and keeps saved Goals readable", {
    timeout: 120_000,
}, async () => {
    const environment = await createHotReloadEnvironment({ withSettings: false });
    const server = createDesktopHttpServer({
        token: TOKEN,
        env: environment.env,
        externalId: "desktop-no-connection-test",
    });
    try {
        const request = createClient((await server.start(0)).origin);
        // 先登记项目以取得项目标识，再写入 Goal 快照，最后打开实例读取它。
        const projectId = await registerProject(request, environment.project);
        await writeGoalFixture(projectDataDirectory(environment.env, projectId), "saved-goal", {
            provider: "openai-compatible",
            modelId: "test-model",
            contextWindowTokens: 16_000,
            maxOutputTokens: 4_096,
            inputEstimator: { kind: "character-v1" },
        }, "completed");
        const opened = await request(`/api/project-registry/${projectId}/open`, { method: "POST" });
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const base = `/api/projects/${projectId}`;

        const goals = await request(`${base}/goals`);
        assert.equal(goals.status, 200, JSON.stringify(goals.body));
        assert.deepEqual(
            (goals.body.goals as readonly { goalId: string }[]).map(goal => goal.goalId),
            ["saved-goal"],
        );
        assert.equal((await request(`${base}/goals/saved-goal?view=state`)).status, 200);

        const sources = await request(`${base}/models?view=sources`);
        assert.equal(sources.status, 200, JSON.stringify(sources.body));
        assert.deepEqual(sources.body, { sources: [] });
        const models = await request(`${base}/models`);
        assert.equal(models.status, 503, JSON.stringify(models.body));
        assert.equal(models.body.error, "model_catalog_unavailable");
    } finally {
        await server.close().catch(() => undefined);
        await environment.cleanup();
    }
});

test("a Goal freezes the default Agent, ignores the Home model selection, and starts after choosing a model", {
    timeout: 120_000,
}, async () => {
    const environment = await createHotReloadEnvironment({ withSettings: false, withProfile: false });
    await environment.writeRawSettings(`${JSON.stringify({
        providers: { "openai-compatible": { primary: {
            apiKey: "sk-desktop-unselected-create",
            baseUrl: "http://127.0.0.1:9/v1",
            models: [{ id: "gpt-4o-mini", contextWindow: 200_000, maxOutputTokens: 4_096 }],
        } } },
        selection: { family: "openai-compatible", name: "primary", model: "gpt-4o-mini" },
    }, null, 2)}\n`);
    const server = createDesktopHttpServer({
        token: TOKEN,
        env: environment.env,
        externalId: "desktop-unselected-create-test",
    });
    try {
        const request = createClient((await server.start(0)).origin);
        const opened = await openProjectByDirectory(request, environment.project);
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const goals = `/api/projects/${readString(opened.body, "projectId")}/goals`;

        const created = await request(goals, {
            method: "POST",
            body: { goalId: "unselected-goal", inputId: "unselected-create", intent: QUESTION_INTENT },
        });
        assert.equal(created.status, 202, JSON.stringify(created.body));
        const runId = readString(created.body, "runId");
        const path = `${goals}/unselected-goal`;
        const projectId = readString(opened.body, "projectId");
        const store = new JsonFileGoalStore(join(projectDataDirectory(environment.env, projectId), "goals"));
        const saved = await store.restore("unselected-goal");
        const expectedAgent = resolveAgentDefinition();
        assert.deepEqual(saved?.definition.profile, expectedAgent);
        assert.deepEqual(saved?.definition.triggerContext?.authorization.toolIds, expectedAgent.toolIds);

        const beforeSend = await request(`${path}?view=state`);
        assert.equal(beforeSend.status, 200, JSON.stringify(beforeSend.body));
        assert.equal(readSession(beforeSend.body).runStatus, "created");

        const rejected = await request(`${path}/inputs`, {
            method: "POST",
            body: { kind: "message", inputId: "unselected-send", runId, content: "Continue without a model" },
        });
        assert.equal(rejected.status, 409, JSON.stringify(rejected.body));
        assert.equal(rejected.body.error, "model_selection_required");

        const chosen = await request(`${path}/model-selection`, {
            method: "POST",
            body: { runId, name: "primary", modelId: "gpt-4o-mini" },
        });
        assert.equal(chosen.status, 200, JSON.stringify(chosen.body));
        const sources = await request(`${path}/models?view=sources&runId=${encodeURIComponent(runId)}`);
        assert.equal(sources.status, 200, JSON.stringify(sources.body));
        assert.deepEqual(sources.body.current, {
            family: "openai-compatible",
            name: "primary",
            modelId: "gpt-4o-mini",
        });

        const started = await waitForSession(request, path, session =>
            session.runId === runId && (session.runStatus === "waiting" || session.runStatus === "failed"));
        assert.equal(started.runStatus, "waiting", JSON.stringify(started));
        assert.equal(started.waitingFor, "ask_user");
    } finally {
        await server.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("a project reports model configuration errors and completes a goal after settings are fixed", {
    timeout: 120_000,
}, async () => {
    const environment = await createHotReloadEnvironment({ withSettings: false });
    environment.env.LAZYGOAL_ALLOWED_ORIGINS = ORIGIN;
    const server = createDesktopHttpServer({
        token: TOKEN,
        env: environment.env,
        externalId: "desktop-http-test",
    });
    let events: SseReader | undefined;
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);

        const openedWithoutModel = await openProjectByDirectory(request, environment.project);
        assert.equal(openedWithoutModel.status, 200, JSON.stringify(openedWithoutModel.body));
        const listed = await request("/api/projects");
        assert.equal(listed.status, 200, JSON.stringify(listed.body));
        assert.equal((listed.body.projects as readonly unknown[]).length, 1);

        // 后续用例以"未打开"为前提，先关闭这个没有默认模型的项目。
        await request(`/api/projects/${readString(openedWithoutModel.body, "projectId")}`, { method: "DELETE" });
        await waitForProjectClosed(request, environment.project);

        await environment.writeRawSettings('{ "providers": ');
        const invalidFile = await openProjectByDirectory(request, environment.project);
        assert.equal(invalidFile.status, 409, JSON.stringify(invalidFile.body));
        assert.equal(invalidFile.body.error, "project_settings_invalid");
        const listedAfterInvalidFile = await request("/api/projects");
        assert.equal(listedAfterInvalidFile.status, 200, JSON.stringify(listedAfterInvalidFile.body));
        assert.deepEqual(listedAfterInvalidFile.body.projects, []);

        await environment.writeSettings("primary", "gpt-4o-mini", 200_000, "undeclared-model");
        const invalidSelection = await openProjectByDirectory(request, environment.project);
        assert.equal(invalidSelection.status, 409, JSON.stringify(invalidSelection.body));
        assert.equal(invalidSelection.body.error, "project_settings_invalid");
        const listedAfterInvalidSelection = await request("/api/projects");
        assert.equal(listedAfterInvalidSelection.status, 200, JSON.stringify(listedAfterInvalidSelection.body));
        assert.deepEqual(listedAfterInvalidSelection.body.projects, []);

        await rm(join(readString(environment.env, "LAZYGOAL_HOME"), "settings.json"));
        const preflight = await fetch(`${address.origin}/api/settings`, {
            method: "OPTIONS",
            headers: { origin: ORIGIN, "access-control-request-method": "PATCH" },
        });
        assert.equal(preflight.status, 204);
        assert.equal(preflight.headers.get("access-control-allow-origin"), ORIGIN);
        assert.match(preflight.headers.get("access-control-allow-methods") ?? "", /\bPATCH\b/);
        const unauthorizedSettings = await fetch(`${address.origin}/api/settings`, { headers: { origin: ORIGIN } });
        assert.equal(unauthorizedSettings.status, 401);
        const empty = await request("/api/settings");
        assert.equal(empty.status, 200, JSON.stringify(empty.body));
        assert.deepEqual(empty.body.settings, {
            version: (empty.body.settings as { version: unknown }).version,
            providers: [],
            diagnostics: [],
        });
        const emptyVersion = (empty.body.settings as { version: unknown }).version;
        const family = "openai-compatible";
        const providerPath = ["providers", family, "primary"];
        const provider = {
            apiKey: "desktop-settings-test-key",
            baseUrl: "http://127.0.0.1:9/v1",
            models: [{ id: "gpt-4o-mini", contextWindow: 200_000, maxOutputTokens: 4096 }],
        };
        const saveProvider = { expected: emptyVersion, edits: [{ path: providerPath, value: provider }] };
        const saved = await request("/api/settings", { method: "PATCH", body: saveProvider });
        assert.equal(saved.status, 200, JSON.stringify(saved.body));
        const stale = await request("/api/settings", { method: "PATCH", body: saveProvider });
        assert.equal(stale.status, 409, JSON.stringify(stale.body));
        const connectionTest = await request("/api/providers/primary/test", { method: "POST" });
        assert.equal(connectionTest.status, 503, JSON.stringify(connectionTest.body));
        assert.deepEqual(connectionTest.body, { error: "model_catalog_unavailable" });
        const settings = await request("/api/settings");
        assert.equal(settings.status, 200, JSON.stringify(settings.body));
        assert.equal(JSON.stringify(settings.body).includes(provider.apiKey), false);
        assert.equal((settings.body.settings as { selection?: unknown }).selection, undefined);
        const missingProvider = await request("/api/providers/missing/test", { method: "POST" });
        assert.equal(missingProvider.status, 404);
        assert.equal(missingProvider.body.error, "provider_connection_not_found");
        const opened = await openProjectByDirectory(request, environment.project);
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const projectId = readString(opened.body, "projectId");

        const models = await waitForCatalogModel(
            request,
            `/api/projects/${projectId}/models`,
            "gpt-4o-mini",
        );
        assert.equal(models.name, "primary");

        const goalId = "configured-goal";
        const goals = `/api/projects/${projectId}/goals`;
        const created = await request(goals, {
            method: "POST",
            body: { goalId, inputId: "configured-create", intent: QUESTION_INTENT, ...PRIMARY_MODEL },
        });
        assert.equal(created.status, 202, JSON.stringify(created.body));
        const runId = readString(created.body, "runId");

        const waiting = await waitForSession(request, `${goals}/${goalId}`, (session) =>
            session.waitingFor === "ask_user");
        assert.equal(waiting.runId, runId);
        const interaction = readInteraction(waiting);

        events = await openEventStream(address.origin, `${goals}/${goalId}/events`);
        const sync = await events.next(10_000);
        assert.ok(sync !== undefined, "the subscribed run must receive an initial state sync");
        assert.equal(sync.type, "state_sync");
        assert.equal(readEventState(sync).runId, runId);
        assert.equal(readEventState(sync).interaction?.interactionId, interaction.interactionId);
        assert.equal(readEventState(sync).interaction?.requestId, interaction.requestId);

        const details = await request(
            `${goals}/${goalId}/interaction-details?runId=${encodeURIComponent(runId)}`
                + `&interactionId=${encodeURIComponent(interaction.interactionId)}`,
        );
        assert.equal(details.status, 200, JSON.stringify(details.body));
        const detail = details.body.detail;
        assert.ok(typeof detail === "object" && detail !== null);
        const questions = (detail as Record<string, unknown>).questions;
        assert.ok(Array.isArray(questions));
        const question = (questions as readonly Record<string, unknown>[])[0];
        assert.ok(question !== undefined);
        const questionId = readString(question, "id");
        const options = question.options;
        assert.ok(Array.isArray(options));
        const optionId = readString((options as readonly Record<string, unknown>[])[0] ?? {}, "id");

        const answered = await request(`${goals}/${goalId}/inputs`, {
            method: "POST",
            body: {
                kind: "respond",
                inputId: "configured-answer",
                runId,
                requestId: interaction.requestId,
                response: {
                    kind: "answer_ask_user",
                    answers: [{ questionId, optionIds: [optionId] }],
                },
            },
        });
        assert.equal(answered.status, 202, JSON.stringify(answered.body));

        const completed = await waitForSession(request, `${goals}/${goalId}`, (session) =>
            session.runStatus === "completed");
        assert.equal(completed.runId, runId);

        let completedEvent = false;
        let committedAnswer: Record<string, unknown> | undefined;
        const eventDeadline = Date.now() + 45_000;
        while ((!completedEvent || committedAnswer === undefined) && Date.now() < eventDeadline) {
            const event: Record<string, unknown> | undefined = await events.next(
                Math.max(1, eventDeadline - Date.now()),
            );
            assert.ok(event !== undefined, "the stream must deliver the completion and the committed answer");
            if (event.type === "state_sync" && readEventState(event).runStatus === "completed") {
                completedEvent = true;
            }
            if (event.type === "message_committed" && event.runId === runId) {
                const message = event.message as Record<string, unknown> | undefined;
                if (message?.role === "assistant" && message.purpose === "answer") {
                    committedAnswer = message;
                }
            }
        }
        assert.equal(completedEvent, true);
        assert.ok(committedAnswer !== undefined, "the stream must deliver the committed answer");
        assert.equal(committedAnswer.role, "assistant");
        assert.equal(committedAnswer.runId, runId);
        assert.equal(committedAnswer.purpose, "answer");
        assert.match(readString(committedAnswer, "content"), /Option A/);
        const messageId = readString(committedAnswer, "messageId");

        const messages = await request(`${goals}/${goalId}/messages?limit=50`);
        assert.equal(messages.status, 200, JSON.stringify(messages.body));
        assert.ok(Array.isArray(messages.body.messages));
        const persisted = (messages.body.messages as readonly Record<string, unknown>[])
            .find((message) => message.messageId === messageId);
        assert.ok(persisted !== undefined, "the committed answer must be persisted");
        assert.equal(persisted.role, "assistant");
        assert.equal(persisted.runId, runId);
    } finally {
        await events?.close();
        await server.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

interface TestResponse {
    readonly status: number;
    readonly body: Record<string, unknown>;
}

type TestClient = (path: string, init?: {
    readonly method?: string;
    readonly body?: unknown;
    readonly signal?: AbortSignal;
}) => Promise<TestResponse>;

function createClient(origin: string): TestClient {
    return async (path, init) => {
        const response = await fetch(`${origin}${path}`, {
            method: init?.method ?? "GET",
            ...(init?.signal === undefined ? {} : { signal: init.signal }),
            headers: {
                authorization: `Bearer ${TOKEN}`,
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

async function openEventStream(origin: string, path: string, requestOrigin?: string): Promise<SseReader> {
    const response = await fetch(`${origin}${path}`, {
        headers: {
            authorization: `Bearer ${TOKEN}`,
            accept: "text/event-stream",
            ...(requestOrigin === undefined ? {} : { origin: requestOrigin }),
        },
    });
    if (response.status !== 200) {
        assert.fail(`Event stream failed: ${response.status} ${await response.text()}`);
    }
    if (requestOrigin !== undefined) {
        assert.equal(response.headers.get("access-control-allow-origin"), requestOrigin);
        assert.equal(response.headers.get("vary"), "Origin");
    }
    return new SseReader(response);
}

class SseReader {
    private readonly reader: ReadableStreamDefaultReader<Uint8Array>;
    private readonly decoder = new TextDecoder();
    private buffer = "";

    constructor(response: Response) {
        const body = response.body;
        if (body === null) throw new Error("SSE response has no body");
        this.reader = body.getReader();
    }

    /** @returns 下一条事件数据；在超时或流结束时返回 `undefined`。 */
    async next(timeoutMs: number): Promise<Record<string, unknown> | undefined> {
        const deadline = Date.now() + timeoutMs;
        for (;;) {
            const boundary = this.buffer.indexOf("\n\n");
            if (boundary !== -1) {
                const block = this.buffer.slice(0, boundary);
                this.buffer = this.buffer.slice(boundary + 2);
                const data = /^data: (.*)$/m.exec(block)?.[1];
                if (data === undefined) continue;
                return JSON.parse(data) as Record<string, unknown>;
            }
            const remaining = deadline - Date.now();
            if (remaining <= 0) return undefined;
            const chunk = await settleWithin(this.reader.read(), remaining);
            if (chunk === "timeout" || chunk.done) return undefined;
            this.buffer += this.decoder.decode(chunk.value, { stream: true });
        }
    }

    async close(): Promise<void> {
        await this.reader.cancel().catch(() => undefined);
    }
}

/**
 * 读取到给定正文增量到达订阅者为止，并确认这期间没有已提交的正式答复。
 *
 * @remarks 新协议下普通正文增量实时公开为生成活动；正式答复只在响应正常结束、Run
 * 提交终态时落盘，因此增量先到而答复后落盘是本用例要验证的等价事实。
 */
async function readStreamedAnswerText(events: SseReader, text: string, timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const event = await events.next(Math.max(1, deadline - Date.now()));
        if (event === undefined) break;
        assertNoAnswerCommit(event);
        if (event.type === "activity") {
            const activity = event.activity as Record<string, unknown> | undefined;
            if (activity?.kind === "assistant_text_delta" && String(activity.text).includes(text)) return;
        }
    }
    assert.fail("the streamed answer text never reached the subscription before the terminal response");
}

/** 在给定观察窗口内验证正式答复仍未落盘。 */
async function assertNoCommittedAnswer(events: SseReader, timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const event = await events.next(Math.max(1, deadline - Date.now()));
        if (event === undefined) return;
        assertNoAnswerCommit(event);
    }
}

function assertNoAnswerCommit(event: Record<string, unknown>): void {
    if (event.type !== "message_committed") return;
    const message = event.message as Record<string, unknown> | undefined;
    assert.notEqual(message?.purpose, "answer",
        "the formal reply must not be public before the terminal response is committed");
}

/** 读取终态之后的已提交助手答复。 */
async function readCommittedAnswers(events: SseReader, timeoutMs: number): Promise<Record<string, unknown>[]> {
    const answers: Record<string, unknown>[] = [];
    let completed = false;
    const deadline = Date.now() + timeoutMs;
    while ((!completed || answers.length === 0) && Date.now() < deadline) {
        const event = await events.next(Math.max(1, deadline - Date.now()));
        if (event === undefined) break;
        if (event.type === "message_committed") {
            const message = event.message as Record<string, unknown> | undefined;
            if (message?.role === "assistant" && message.purpose === "answer") answers.push(message);
        }
        if (event.type === "state_sync" && readEventState(event).runStatus === "completed") completed = true;
    }
    assert.equal(completed, true, "the subscription must stay alive until the run settles");
    return answers;
}

interface SessionState extends Record<string, unknown> {
    readonly runId: string;
    readonly runStatus: string;
    readonly commitRevision: number;
    readonly executionOwner?: boolean;
    readonly needsRecovery?: boolean;
    readonly waitingFor?: string;
    readonly pendingSteerCount?: number;
    readonly interaction?: {
        readonly interactionId: string;
        readonly kind: string;
        readonly runId: string;
        readonly requestId?: string;
        readonly actionId?: string;
    };
    readonly messages?: { readonly count: number };
}

function readSession(body: Record<string, unknown>): SessionState {
    const session = body.session;
    assert.ok(typeof session === "object" && session !== null, "Expected a session projection");
    return session as SessionState;
}

function readEventState(event: Record<string, unknown>): SessionState {
    const state = event.state;
    assert.ok(typeof state === "object" && state !== null, "Expected a session state");
    return state as SessionState;
}

function readInteraction(session: SessionState): NonNullable<SessionState["interaction"]> {
    const interaction = session.interaction;
    assert.ok(interaction !== undefined, "Expected a pending interaction");
    return interaction;
}

/** @returns 当前问卷等待的请求身份；Action 审批等待没有该身份。 */
function requireRequestId(interaction: { readonly requestId?: string }): string {
    const requestId = interaction.requestId;
    assert.ok(typeof requestId === "string", "Expected the interaction request identity");
    return requestId;
}

function readString(body: Record<string, unknown>, key: string): string {
    const value = body[key];
    assert.equal(typeof value, "string", `Expected ${key} to be a string`);
    if (typeof value !== "string") assert.fail(`Expected ${key}`);
    return value;
}

/** 目录数据的规范化路径；不存在时退回原值，便于让失败路径走到路由。 */
async function canonicalPath(path: string): Promise<string> {
    try {
        return await realpath(path);
    } catch {
        return path;
    }
}

/** 项目数据目录；Goal 快照与项目级运行文件都在其下。 */
function projectDataDirectory(env: NodeJS.ProcessEnv, projectId: string): string {
    return resolveProjectHomePaths(resolveLazyGoalHomePaths(env), projectId).projectDirectory;
}

/** 通过登记表把目录登记为一个新项目的主目录；失败时保留首个失败响应。 */
async function registerProjectDirectory(
    request: TestClient,
    directory: string,
): Promise<
    | { readonly ok: true; readonly projectId: string }
    | { readonly ok: false; readonly response: TestResponse }
> {
    const created = await request("/api/project-registry", {
        method: "POST",
        body: { name: basename(directory) },
    });
    if (created.status !== 200) return { ok: false, response: created };
    const projectId = readString(created.body.project as Record<string, unknown>, "projectId");
    const added = await request(`/api/project-registry/${projectId}/folders`, {
        method: "POST",
        body: { directory },
    });
    if (added.status !== 200) return { ok: false, response: added };
    const folders = (added.body.project as { folders?: readonly Record<string, unknown>[] }).folders ?? [];
    const updated = await request(`/api/project-registry/${projectId}/main-folder`, {
        method: "PUT",
        body: { folderId: readString(folders[0] ?? {}, "folderId") },
    });
    if (updated.status !== 200) return { ok: false, response: updated };
    return { ok: true, projectId };
}

/** 登记一个新项目并返回项目标识；拒绝登记时直接失败。 */
async function registerProject(request: TestClient, directory: string): Promise<string> {
    const registration = await registerProjectDirectory(request, directory);
    if (!registration.ok) {
        assert.fail(`Project registration failed: ${JSON.stringify(registration.response.body)}`);
    }
    return registration.projectId;
}

/**
 * 按登记表打开目录所属项目；目录尚未登记时先创建项目、登记目录并设为主目录。
 *
 * @remarks
 * 返回值与打开路由的响应一致：成功时是项目摘要，失败时是打开错误。重复调用复用同一
 * 项目标识，因此重新打开与宿主重启后的再次打开保持同一身份。
 */
async function openProjectByDirectory(request: TestClient, directory: string): Promise<TestResponse> {
    const path = await canonicalPath(directory);
    const registered = await request("/api/project-registry");
    assert.equal(registered.status, 200, JSON.stringify(registered.body));
    const projects = (registered.body.projects ?? []) as readonly Record<string, unknown>[];
    const existing = projects.find((project) =>
        ((project.folders ?? []) as readonly Record<string, unknown>[])
            .some((folder) => folder.path === path));
    if (existing !== undefined) {
        return request(`/api/project-registry/${String(existing.projectId)}/open`, { method: "POST" });
    }

    const registration = await registerProjectDirectory(request, directory);
    if (!registration.ok) return registration.response;
    return request(`/api/project-registry/${registration.projectId}/open`, { method: "POST" });
}

/**
 * 回答当前问卷等待，使用详情中的第一个问题与第一个选项。
 *
 * @remarks
 * 只在测试中用来推进脚本化模型的固定问卷；不改变生产读取或回答路径。
 */
async function answerPendingQuestion(
    request: TestClient,
    goalPath: string,
    runId: string,
    interaction: { readonly interactionId: string; readonly requestId?: string },
    inputId: string,
): Promise<void> {
    const requestId = requireRequestId(interaction);
    const details = await request(
        `${goalPath}/interaction-details?runId=${encodeURIComponent(runId)}`
            + `&interactionId=${encodeURIComponent(interaction.interactionId)}`,
    );
    assert.equal(details.status, 200, JSON.stringify(details.body));
    const detail = details.body.detail;
    assert.ok(typeof detail === "object" && detail !== null);
    const question = ((detail as Record<string, unknown>).questions as readonly Record<string, unknown>[])[0];
    assert.ok(question !== undefined);
    const questionId = readString(question, "id");
    const options = question.options as readonly Record<string, unknown>[];
    const optionId = readString(options[0] ?? {}, "id");
    const answered = await request(`${goalPath}/inputs`, {
        method: "POST",
        body: {
            kind: "respond",
            inputId,
            runId,
            requestId,
            response: { kind: "answer_ask_user", answers: [{ questionId, optionIds: [optionId] }] },
        },
    });
    assert.equal(answered.status, 202, JSON.stringify(answered.body));
}

async function waitForSession(
    request: TestClient,
    path: string,
    predicate: (session: SessionState) => boolean,
    timeoutMs = 60_000,
): Promise<SessionState> {
    const deadline = Date.now() + timeoutMs;
    let last = "unreadable";
    while (Date.now() < deadline) {
        const response = await request(`${path}?view=state`);
        if (response.status === 200) {
            const session = readSession(response.body);
            last = JSON.stringify({
                runStatus: session.runStatus,
                waitingFor: session.waitingFor,
                interactionId: session.interaction?.interactionId,
                executionOwner: session.executionOwner,
                needsRecovery: session.needsRecovery,
            });
            if (predicate(session)) return session;
        } else {
            last = `${response.status} ${JSON.stringify(response.body)}`;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`Timed out waiting for the session; last state ${last}`);
}

async function waitForFile(path: string, timeoutMs = 30_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        try {
            await readFile(path);
            return;
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 25));
        }
    }
    throw new Error(`Timed out waiting for ${path}`);
}

async function waitForInputReceipt(
    request: TestClient,
    path: string,
    predicate: (receipt: Record<string, unknown>) => boolean,
    timeoutMs = 30_000,
): Promise<Record<string, unknown>> {
    const deadline = Date.now() + timeoutMs;
    let last = "unreadable";
    while (Date.now() < deadline) {
        const response = await request(path);
        if (response.status === 200 && typeof response.body.receipt === "object" && response.body.receipt !== null) {
            const receipt = response.body.receipt as Record<string, unknown>;
            last = JSON.stringify(receipt);
            if (predicate(receipt)) return receipt;
        } else {
            last = `${response.status} ${JSON.stringify(response.body)}`;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`Timed out waiting for the input receipt; last state ${last}`);
}

/**
 * 读取事件流直到一条状态同步满足条件。
 *
 * @remarks
 * 只用 SSE 自身投递的 `state_sync` 判断，不额外轮询 HTTP，因此能观察订阅路径的结果。
 */
async function waitForEventState(
    events: SseReader,
    predicate: (state: SessionState) => boolean,
    timeoutMs = 60_000,
): Promise<SessionState> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const event = await events.next(Math.max(1, deadline - Date.now()));
        assert.ok(event !== undefined, "the event stream must deliver the expected state");
        if (event.type !== "state_sync") continue;
        const state = readEventState(event);
        if (predicate(state)) return state;
    }
    throw new Error("Timed out waiting for a matching state sync");
}

/**
 * 等待 Worker 释放终态 Goal。
 *
 * @remarks
 * 归档与删除会拒绝仍持有 Worker 绑定的 Goal，因此测试先等目录报 `inactive`，
 * 不把调度时机带来的偶然失败当成契约。
 */
async function waitForExecutionInactive(
    request: TestClient,
    goalPath: string,
    timeoutMs = 30_000,
): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    let last = "unreadable";
    while (Date.now() < deadline) {
        const response = await request(goalPath);
        if (response.status === 200) {
            const execution = response.body.goal;
            const state = typeof execution === "object" && execution !== null
                ? ((execution as Record<string, unknown>).execution as Record<string, unknown> | undefined)?.state
                : undefined;
            last = JSON.stringify(state);
            if (state === "inactive") return;
        } else {
            last = `${response.status} ${JSON.stringify(response.body)}`;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`Timed out waiting for the Worker to release the Goal; last state ${last}`);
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

async function waitForCatalogModel(
    request: TestClient,
    path: string,
    modelId: string,
    timeoutMs = 10_000,
): Promise<Record<string, unknown>> {
    const deadline = Date.now() + timeoutMs;
    let last = "unreadable";
    while (Date.now() < deadline) {
        const response = await request(path);
        if (response.status === 200) {
            last = JSON.stringify(response.body.currentModelId ?? response.body);
            if (response.body.currentModelId === modelId) return response.body;
        } else {
            last = `${response.status} ${JSON.stringify(response.body)}`;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`Timed out waiting for model ${modelId}; last ${last}`);
}

interface HotReloadEnvironment {
    readonly project: string;
    readonly env: NodeJS.ProcessEnv;
    writeSettings(
        connection: string,
        model: string,
        contextWindow?: number,
        selectedModel?: string,
    ): Promise<void>;
    writeRawSettings(text: string): Promise<void>;
    cleanup(): Promise<void>;
}

function settingsDocument(
    connection: string,
    model: string,
    contextWindow: number,
    selectedModel = model,
): string {
    return `${JSON.stringify({
        providers: {
            "openai-compatible": {
                [connection]: {
                    apiKey: `sk-test-${connection}`,
                    baseUrl: "http://127.0.0.1:9/v1",
                    models: [{ id: model, contextWindow, maxOutputTokens: 4096 }],
                },
            },
        },
        selection: { family: "openai-compatible", name: connection, model: selectedModel },
    }, null, 2)}\n`;
}

async function writeGoalFixture(
    dataDirectory: string,
    goalId: string,
    selection: GoalModelSelection,
    status: "created" | "completed",
): Promise<void> {
    const created = createGoal({
        ...currentProtocols,
        id: goalId,
        intent: "Select a model for the next Run",
        runId: `run-${goalId}`,
        promptBundleVersion: 1,
        modelSelection: selection,
        profile: { id: "default", systemPrompt: "Test", instructions: [], toolIds: [] },
    });
    let run = created.state.run;
    if (status === "completed") {
        const started = transition(run, { kind: "start" });
        if (!started.ok) throw new Error("Could not start the model selection fixture Run");
        const completed = transition(started.state, {
            kind: "decision",
            decision: { kind: "complete", summary: "Fixture complete", evidenceSequences: [] },
        });
        if (!completed.ok) throw new Error("Could not complete the model selection fixture Run");
        run = { ...completed.state, status: "completed" };
    }
    const store = new JsonFileGoalStore(join(dataDirectory, "goals"));
    await store.save({ ...created, state: { ...created.state, run } });
}

interface HotReloadEnvironmentOptions {
    /** 省略或为 `true` 时写入 `primary`/`gpt-4o-mini` 的初始设置。 */
    readonly withSettings?: boolean;
    /** 为 false 时由 Desktop Worker 加载正式默认定义，而不是测试 Profile 文件。 */
    readonly withProfile?: boolean;
}

async function createHotReloadEnvironment(
    options: HotReloadEnvironmentOptions = {},
): Promise<HotReloadEnvironment> {
    const root = await mkdtemp(join(tmpdir(), "lg-desktop-http-reload-"));
    const project = join(root, "project");
    const home = join(root, "home");
    const profileDirectory = join(home, "agent-profiles");
    await Promise.all([
        mkdir(project, { recursive: true }),
        mkdir(profileDirectory, { recursive: true }),
    ]);
    if (options.withProfile !== false) {
        await writeFile(join(profileDirectory, "default.json"), JSON.stringify({
            schemaVersion: 1,
            id: "default",
            name: "Test",
            description: "Test",
            systemPrompt: QUESTION_INTENT,
            instructions: ["Follow the requested interaction."],
            toolIds: ["bash"],
        }));
    }
    const settingsFile = join(home, "settings.json");
    const preload = fileURLToPath(new URL("./support/scripted-model-fetch.cjs", import.meta.url));
    const nodeOptions = [process.env.NODE_OPTIONS, `--require ${preload}`].filter(
        (value): value is string => typeof value === "string" && value.length > 0,
    ).join(" ");
    const env: NodeJS.ProcessEnv = {
        ...process.env,
        LAZYGOAL_HOME: home,
        NODE_OPTIONS: nodeOptions,
    };
    for (const key of Object.keys(env)) {
        if (key.startsWith("LLM_")) delete env[key];
    }
    const writeRawSettings = async (text: string): Promise<void> => {
        await writeFile(settingsFile, text, { mode: 0o600 });
    };
    const writeSettings = async (
        connection: string,
        model: string,
        contextWindow = 16000,
        selectedModel = model,
    ): Promise<void> => {
        await writeRawSettings(settingsDocument(connection, model, contextWindow, selectedModel));
    };
    if (options.withSettings !== false) await writeSettings("primary", "gpt-4o-mini");
    return {
        project,
        env,
        writeSettings,
        writeRawSettings,
        cleanup: async () => { await rm(root, { recursive: true, force: true }); },
    };
}

interface TestEnvironment {
    readonly root: string;
    readonly projectA: string;
    readonly projectB: string;
    readonly env: NodeJS.ProcessEnv;
    readonly cleanup: () => Promise<void>;
}

async function createEnvironment(): Promise<TestEnvironment> {
    const root = await mkdtemp(join(tmpdir(), "lg-desktop-http-"));
    const projectA = join(root, "project-a");
    const projectB = join(root, "project-b");
    const home = join(root, "home");
    const profileDirectory = join(home, "agent-profiles");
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
        systemPrompt: QUESTION_INTENT,
        instructions: ["Follow the requested interaction."],
        toolIds: ["bash"],
    }));
    const preload = fileURLToPath(new URL("./support/scripted-model-fetch.cjs", import.meta.url));
    const nodeOptions = [process.env.NODE_OPTIONS, `--require ${preload}`].filter(
        (value): value is string => typeof value === "string" && value.length > 0,
    ).join(" ");
    const env: NodeJS.ProcessEnv = {
        ...process.env,
        LAZYGOAL_HOME: home,
        LLM_PROVIDER: "openai-compatible",
        LLM_MODEL: "test-model",
        LLM_API_KEY: "test-key",
        LLM_BASE_URL: "http://127.0.0.1:9/v1",
        LLM_CONTEXT_WINDOW_TOKENS: "16000",
        LLM_MAX_OUTPUT_TOKENS: "4096",
        LLM_TOKENIZER_ENCODING: "cl100k_base",
        NODE_OPTIONS: nodeOptions,
    };
    return {
        root,
        projectA,
        projectB,
        env,
        cleanup: async () => { await rm(root, { recursive: true, force: true }); },
    };
}

async function killWorkerProcesses(): Promise<void> {
    if (process.platform === "win32") return;
    try {
        const { stdout } = await execFileAsync("ps", ["-axo", "pid=,ppid=,command="]);
        for (const line of stdout.split("\n")) {
            const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line);
            if (match === null || Number(match[2]) !== process.pid
                || !match[3]?.includes("worker-process-entry")) continue;
            try { process.kill(Number(match[1]), "SIGKILL"); } catch { /* Worker already exited. */ }
        }
    } catch {
        // 清理只用于避免测试进程遗留 Worker；失败不覆盖测试结果。
    }
}

/** 轮询项目列表，直到该项目不再出现。 */
async function waitForProjectClosed(
    request: TestClient,
    directory: string,
    timeoutMs = 30_000,
): Promise<void> {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
        const listed = await request("/api/projects");
        const projects = listed.body.projects as readonly { readonly workspaceRoot: string }[];
        if (!projects.some(project => project.workspaceRoot === directory)) return;
        await new Promise<void>((resolveDelay) => setTimeout(resolveDelay, 100));
    }
    throw new Error("Timed out waiting for the project to close");
}

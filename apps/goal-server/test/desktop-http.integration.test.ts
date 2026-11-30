import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { createDesktopHttpServer } from "../src/desktop-http";

const require = createRequire(import.meta.url);
require("./support/scripted-model-fetch.cjs");
const execFileAsync = promisify(execFile);

const TOKEN = "desktop-http-test-token";
const GOAL_ID = "shared-goal";
const QUESTION_INTENT = "Ask the user one question, then wait for input.";

test("a desktop HTTP server answers a questionnaire in one project without touching the other", {
    timeout: 120_000,
}, async () => {
    const environment = await createEnvironment();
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

        const openedA = await request("/api/projects", { method: "POST", body: { directory: environment.projectA } });
        assert.equal(openedA.status, 200, JSON.stringify(openedA.body));
        const workspaceA = readString(openedA.body, "workspaceId");
        const openedB = await request("/api/projects", { method: "POST", body: { directory: environment.projectB } });
        assert.equal(openedB.status, 200, JSON.stringify(openedB.body));
        const workspaceB = readString(openedB.body, "workspaceId");
        assert.notEqual(workspaceA, workspaceB);

        const listed = await request("/api/projects");
        assert.equal(listed.status, 200, JSON.stringify(listed.body));
        const projects = listed.body.projects;
        assert.ok(Array.isArray(projects));
        assert.deepEqual(
            new Set((projects as readonly Record<string, unknown>[]).map((project) => project.workspaceId)),
            new Set([workspaceA, workspaceB]),
        );

        const goalsA = `/api/projects/${workspaceA}/goals`;
        const goalsB = `/api/projects/${workspaceB}/goals`;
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

        const initialEventsA = await openEventStream(address.origin, `${goalsA}/${GOAL_ID}/events`);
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

            eventsB = await openEventStream(address.origin, `${goalsB}/${GOAL_ID}/events`);
            const syncB = await eventsB.next(10_000);
            assert.ok(syncB !== undefined, "B must receive an initial state sync");
            assert.equal(syncB.type, "state_sync");
            assert.equal(readEventState(syncB).runId, runB);
            assert.equal(readEventState(syncB).interaction?.runId, runB);

            eventsA = await openEventStream(address.origin, `${goalsA}/${GOAL_ID}/events`);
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

            const closed = await request(`/api/projects/${workspaceA}`, { method: "DELETE" });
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
        const opened = await request("/api/projects", { method: "POST", body: { directory: filePath } });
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
        const opened = await request("/api/projects", {
            method: "POST",
            body: { directory: environment.project },
        });
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const workspaceId = readString(opened.body, "workspaceId");
        const modelsPath = `/api/projects/${workspaceId}/models`;

        const initial = await waitForCatalogModel(request, modelsPath, "gpt-4o-mini");
        assert.equal(initial.name, "primary");

        await environment.writeSettings("secondary", "gpt-4.1-mini");
        const reloaded = await waitForCatalogModel(request, modelsPath, "gpt-4.1-mini");
        assert.equal(reloaded.name, "secondary");

        const created = await request(`/api/projects/${workspaceId}/goals`, {
            method: "POST",
            body: { goalId: "reload-goal", inputId: "reload-create", intent: QUESTION_INTENT },
        });
        assert.equal(created.status, 202, JSON.stringify(created.body));
        const runId = readString(created.body, "runId");
        const goalModels = await request(
            `/api/projects/${workspaceId}/goals/reload-goal/models?runId=${encodeURIComponent(runId)}`,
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

test("a project reports model configuration errors and completes a goal after settings are fixed", {
    timeout: 120_000,
}, async () => {
    const environment = await createHotReloadEnvironment({ withSettings: false });
    const server = createDesktopHttpServer({
        token: TOKEN,
        env: environment.env,
        externalId: "desktop-http-test",
    });
    let events: SseReader | undefined;
    try {
        const address = await server.start(0);
        const request = createClient(address.origin);

        const rejected = await request("/api/projects", {
            method: "POST",
            body: { directory: environment.project },
        });
        assert.equal(rejected.status, 409, JSON.stringify(rejected.body));
        assert.equal(rejected.body.error, "project_model_configuration_required");
        const listed = await request("/api/projects");
        assert.equal(listed.status, 200, JSON.stringify(listed.body));
        assert.deepEqual(listed.body.projects, []);

        await environment.writeRawSettings('{ "providers": ');
        const invalidFile = await request("/api/projects", {
            method: "POST",
            body: { directory: environment.project },
        });
        assert.equal(invalidFile.status, 409, JSON.stringify(invalidFile.body));
        assert.equal(invalidFile.body.error, "project_settings_invalid");
        const listedAfterInvalidFile = await request("/api/projects");
        assert.equal(listedAfterInvalidFile.status, 200, JSON.stringify(listedAfterInvalidFile.body));
        assert.deepEqual(listedAfterInvalidFile.body.projects, []);

        await environment.writeSettings("primary", "gpt-4o-mini", 200_000, "undeclared-model");
        const invalidSelection = await request("/api/projects", {
            method: "POST",
            body: { directory: environment.project },
        });
        assert.equal(invalidSelection.status, 409, JSON.stringify(invalidSelection.body));
        assert.equal(invalidSelection.body.error, "project_settings_invalid");
        const listedAfterInvalidSelection = await request("/api/projects");
        assert.equal(listedAfterInvalidSelection.status, 200, JSON.stringify(listedAfterInvalidSelection.body));
        assert.deepEqual(listedAfterInvalidSelection.body.projects, []);

        // 16k 窗口会在首个 decide 前触发输入阈值 checkpoint，脚本化模型无法满足该流程；
        // 这里使用足以容纳 Prompt Bundle 的窗口。
        await environment.writeSettings("primary", "gpt-4o-mini", 200_000);
        const opened = await request("/api/projects", {
            method: "POST",
            body: { directory: environment.project },
        });
        assert.equal(opened.status, 200, JSON.stringify(opened.body));
        const workspaceId = readString(opened.body, "workspaceId");

        const models = await waitForCatalogModel(
            request,
            `/api/projects/${workspaceId}/models`,
            "gpt-4o-mini",
        );
        assert.equal(models.name, "primary");

        const goalId = "configured-goal";
        const goals = `/api/projects/${workspaceId}/goals`;
        const created = await request(goals, {
            method: "POST",
            body: { goalId, inputId: "configured-create", intent: QUESTION_INTENT },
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
}) => Promise<TestResponse>;

function createClient(origin: string): TestClient {
    return async (path, init) => {
        const response = await fetch(`${origin}${path}`, {
            method: init?.method ?? "GET",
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

async function openEventStream(origin: string, path: string): Promise<SseReader> {
    const response = await fetch(`${origin}${path}`, {
        headers: { authorization: `Bearer ${TOKEN}`, accept: "text/event-stream" },
    });
    if (response.status !== 200) {
        assert.fail(`Event stream failed: ${response.status} ${await response.text()}`);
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

interface SessionState extends Record<string, unknown> {
    readonly runId: string;
    readonly runStatus: string;
    readonly waitingFor?: string;
    readonly interaction?: {
        readonly interactionId: string;
        readonly kind: string;
        readonly runId: string;
        readonly requestId?: string;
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

function readInteraction(session: SessionState) {
    const interaction = session.interaction;
    assert.ok(interaction !== undefined, "Expected a pending interaction");
    assert.ok(typeof interaction.requestId === "string", "Expected the interaction request identity");
    return { ...interaction, requestId: interaction.requestId };
}

function readString(body: Record<string, unknown>, key: string): string {
    const value = body[key];
    assert.equal(typeof value, "string", `Expected ${key} to be a string`);
    if (typeof value !== "string") assert.fail(`Expected ${key}`);
    return value;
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
            });
            if (predicate(session)) return session;
        } else {
            last = `${response.status} ${JSON.stringify(response.body)}`;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`Timed out waiting for the session; last state ${last}`);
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

interface HotReloadEnvironmentOptions {
    /** 省略或为 `true` 时写入 `primary`/`gpt-4o-mini` 的初始设置。 */
    readonly withSettings?: boolean;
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
    await writeFile(join(profileDirectory, "default.json"), JSON.stringify({
        schemaVersion: 1,
        id: "default",
        name: "Test",
        description: "Test",
        systemPrompt: QUESTION_INTENT,
        instructions: ["Follow the requested interaction."],
        toolIds: ["bash"],
    }));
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

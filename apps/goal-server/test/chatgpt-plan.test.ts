import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { glob, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { ChatGPTPlan } from "../src/chatgpt-plan";
import { createDesktopHttpServer } from "../src/desktop-http";

const auth = "https://auth.openai.com";
const issuerMetadata = `${auth}/.well-known/openid-configuration`;
const resource = "https://api.openai.com/v1";

test("ChatGPT plan verifies callback identity, publishes visible models and serializes token rotation", async t => {
    const home = await mkdtemp(join(tmpdir(), "lg-chatgpt-plan-"));
    const updates: unknown[] = [];
    const plan = new ChatGPTPlan({ LAZYGOAL_HOME: home }, async models => { updates.push(models); });
    t.after(async () => { await plan.close(); await rm(home, { recursive: true, force: true }); });

    const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const scope = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
    const clientId = "oaiapp_fixture";
    const liveFetch = globalThis.fetch;
    let nonce = "", challenge = "", redirectURI = "", refreshes = 0, revoked: string | null = null;
    let subject = "account-fixture";
    let modelWindow: number | undefined;
    let modelListUnavailable = false;
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
    function identity() {
        const value = `${encode({ alg: "RS256", kid: "fixture" })}.${encode({
            iss: auth, aud: clientId, exp: Math.floor(Date.now() / 1000) + 900, nonce, sub: subject, email: "fixture@example.test",
        })}`;
        return `${value}.${sign("RSA-SHA256", Buffer.from(value), privateKey).toString("base64url")}`;
    }
    t.mock.method(globalThis, "fetch", async (url: string | URL, init?: RequestInit) => {
        switch (String(url)) {
            case issuerMetadata:
                return Response.json({ issuer: auth, jwks_uri: `${auth}/keys`, revocation_endpoint: `${auth}/revoke` });
            case `${auth}/keys`:
                return Response.json({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "fixture" }] });
            case `${auth}/api/accounts/oauth/token`: {
                const form = new URLSearchParams(String(init?.body));
                assert.equal(form.get("client_id"), clientId);
                assert.equal(form.get("resource"), resource);
                if (form.get("grant_type") === "refresh_token") {
                    assert.equal(form.get("refresh_token"), "renewal-1");
                    refreshes++;
                    return Response.json({ access_token: "access-2", refresh_token: "renewal-2", expires_in: 300 });
                }
                assert.equal(form.get("redirect_uri"), redirectURI);
                assert.equal(createHash("sha256").update(form.get("code_verifier")!).digest("base64url"), challenge);
                return Response.json({ id_token: identity(), access_token: "access-1", refresh_token: "renewal-1", expires_in: 30, scope });
            }
            case `${resource}/models`:
                if (modelListUnavailable) return Response.json({}, { status: 503 });
                assert.equal(new Headers(init?.headers).get("Authorization"), modelWindow === undefined ? "Bearer access-1" : "Bearer access-2");
                return Response.json({ models: [
                    { slug: "fixture-model", display_name: "Fixture Model", visibility: "list",
                        context_window: modelWindow, supported_reasoning_levels: [{ effort: "low" }, { effort: "high" }, { effort: "unknown" }] },
                    { slug: "hidden-model", visibility: "hidden" },
                ] });
            case `${auth}/revoke`:
                revoked = new URLSearchParams(String(init?.body)).get("token");
                return new Response(null, { status: 200 });
            default:
                throw new Error("Unexpected external request in ChatGPT plan test");
        }
    });
    async function authorize(authorization: URL, initial: boolean): Promise<Response> {
        const params = authorization.searchParams;
        redirectURI = params.get("redirect_uri")!;
        challenge = params.get("code_challenge")!;
        nonce = params.get("nonce")!;
        assert.equal(params.get("client_id"), initial ? "dynamic_agent_client" : clientId);
        const callback = new URL(redirectURI);
        callback.search = new URLSearchParams({ state: "wrong", code: "fixture", client_id: clientId }).toString();
        assert.equal((await liveFetch(callback)).status, 400);
        callback.searchParams.set("state", params.get("state")!);
        return liveFetch(callback);
    }

    const authorization = await plan.start();
    const host = authorization.searchParams.get("ext_agent_host_id");
    assert.match(host ?? "", /^urn:uuid:/);
    assert.equal((await plan.status()).status, "pending");
    assert.equal((await authorize(authorization, true)).status, 200);
    assert.deepEqual(await plan.status(), { status: "connected", email: "fixture@example.test" });
    assert.deepEqual(updates, [[{ id: "fixture-model", displayName: "Fixture Model", contextWindow: 128_000, maxOutputTokens: 4_096, reasoning: true, reasoningEfforts: ["low", "high"] }]]);
    const file = join(home, "chatgpt-plan", "credential.json");
    assert.equal((await stat(file)).mode & 0o777, 0o600);
    assert.deepEqual(await Promise.all([plan.accessToken(), plan.accessToken()]), ["access-2", "access-2"]);
    assert.equal(refreshes, 1);

    subject = "different-account";
    const returning = await plan.start();
    assert.equal(returning.searchParams.get("ext_agent_host_id"), host);
    assert.equal((await authorize(returning, false)).status, 400);
    assert.equal((await plan.status()).error, "chatgpt_account_mismatch");
    assert.equal(await plan.accessToken(), "access-2");
    assert.equal((await plan.disconnect()).status, "disconnected");
    assert.equal(revoked, "renewal-2");
    assert.equal(updates.at(-1), undefined);
    assert.equal(JSON.parse(await readFile(file, "utf8")).credentials, undefined);

    subject = "account-fixture";
    const modelTransport = join(home, "mock-responses.cjs");
    const env = { LAZYGOAL_HOME: home, NODE_OPTIONS: `--require "${modelTransport}"` };
    const headers = { Authorization: "Bearer desktop-fixture", "Content-Type": "application/json" };
    const desktop = createDesktopHttpServer({ token: "desktop-fixture", env });
    const restarted = createDesktopHttpServer({ token: "desktop-fixture", env });
    const project = join(home, "project");
    await mkdir(project);
    await writeFile(modelTransport, `
const fetchNext = globalThis.fetch;
globalThis.fetch = async (input, init) => {
    if (String(input) !== "https://api.openai.com/v1/responses") return fetchNext(input, init);
    const body = JSON.parse(init.body);
    require("node:fs").appendFileSync(${JSON.stringify(join(home, "model-fixture.log"))}, JSON.stringify({
        credential: new Headers(init.headers).get("Authorization") === "Bearer access-2",
        model: body.model, tools: body.tools?.map(tool => [tool.type, tool.tools?.map(local => local.name)]),
        maxOutputTokens: body.max_output_tokens, reasoning: body.reasoning,
    }) + "\\n");
    if (new Headers(init.headers).get("Authorization") !== "Bearer access-2"
        || body.model !== "fixture-model" || body.tools[0]?.type !== "namespace"
        || Object.hasOwn(body, "max_output_tokens") || body.reasoning?.effort !== "high") {
        throw new Error("Unexpected ChatGPT plan inference request");
    }
    const event = { type: "response.completed", response: { status: "completed", output: [{
        type: "function_call", call_id: "fixture-completion", namespace: "lazygoal", name: "system_complete_task",
        arguments: JSON.stringify({ summary: "ChatGPT plan inference succeeded", evidenceSequences: [] }),
    }] } };
    return new Response("data: " + JSON.stringify(event) + "\\n\\n", {
        headers: { "Content-Type": "text/event-stream" },
    });
};`);
    await mkdir(join(home, "agent-profiles"));
    await writeFile(join(home, "agent-profiles", "default.json"), JSON.stringify({
        schemaVersion: 1, id: "default", name: "Test", description: "Test",
        systemPrompt: "Follow the requested interaction.", instructions: [], toolIds: [],
    }));
    try {
        const { origin } = await desktop.start(0);
        const signIn = await liveFetch(`${origin}/api/providers/chatgpt-plan`, { method: "POST", headers });
        assert.equal(signIn.status, 200);
        const signInData = await signIn.json() as { authorizationURL: string };
        assert.equal((await authorize(new URL(signInData.authorizationURL), false)).status, 200);
        const settings = JSON.parse(await readFile(join(home, "settings.json"), "utf8"));
        assert.equal(settings.providers.openai["chatgpt-plan"].apiKey, undefined);
        assert.equal(settings.providers.openai["chatgpt-plan"].models[0].id, "fixture-model");
        await desktop.close();
        const next = await restarted.start(0);
        const status = await liveFetch(`${next.origin}/api/providers/chatgpt-plan`, { headers });
        assert.deepEqual(await status.json(), { status: "connected", email: "fixture@example.test" });
        const registered = await liveFetch(`${next.origin}/api/project-registry`, { method: "POST", headers,
            body: JSON.stringify({ name: basename(project) }) });
        const registeredBody = await registered.json() as { project: { projectId: string } };
        assert.equal(registered.status, 200, JSON.stringify(registeredBody));
        const projectId = registeredBody.project.projectId;
        const folderAdded = await liveFetch(`${next.origin}/api/project-registry/${projectId}/folders`, {
            method: "POST", headers, body: JSON.stringify({ directory: project }),
        });
        const folderBody = await folderAdded.json() as { project: { folders: readonly { folderId: string }[] } };
        assert.equal(folderAdded.status, 200, JSON.stringify(folderBody));
        const folderId = folderBody.project.folders[0]?.folderId;
        assert.ok(folderId !== undefined);
        const mainFolder = await liveFetch(`${next.origin}/api/project-registry/${projectId}/main-folder`, {
            method: "PUT", headers, body: JSON.stringify({ folderId }),
        });
        assert.equal(mainFolder.status, 200);
        const opened = await liveFetch(`${next.origin}/api/project-registry/${projectId}/open`, { method: "POST", headers });
        const openedBody = await opened.json() as { projectId: string };
        assert.equal(opened.status, 200, JSON.stringify(openedBody));
        const refreshModels = () => liveFetch(`${next.origin}/api/providers/chatgpt-plan/models`, { method: "POST", headers });
        modelWindow = 272_000;
        modelListUnavailable = true;
        assert.equal((await refreshModels()).status, 409);
        assert.equal(JSON.parse(await readFile(join(home, "settings.json"), "utf8"))
            .providers.openai["chatgpt-plan"].models[0].contextWindow, 128_000);
        modelListUnavailable = false;
        assert.equal((await refreshModels()).status, 200);
        const catalog = await liveFetch(`${next.origin}/api/projects/${projectId}/models?name=chatgpt-plan`, { headers });
        const catalogBody = await catalog.json() as { models: { id: string; selectable: boolean; contextWindowTokens: number; reasoningEfforts: string[] }[] };
        assert.equal(catalog.status, 200, JSON.stringify(catalogBody));
        assert.ok(catalogBody.models.some(entry => entry.id === "fixture-model" && entry.selectable), JSON.stringify(catalogBody));
        assert.deepEqual(catalogBody.models.find(entry => entry.id === "fixture-model")?.reasoningEfforts, ["low", "high"]);
        assert.equal(catalogBody.models.find(entry => entry.id === "fixture-model")?.contextWindowTokens, 272_000);
        const goals = `${next.origin}/api/projects/${projectId}/goals`;
        const createGoal = (reasoningEffort: string) => liveFetch(goals, { method: "POST", headers, body: JSON.stringify({
            goalId: "chatgpt-fixture-goal", inputId: "start-fixture", intent: "Verify ChatGPT plan inference.",
            name: "chatgpt-plan", modelId: "fixture-model", reasoningEffort,
        }) });
        const rejected = await createGoal("none");
        assert.deepEqual(await rejected.json(), { error: "reasoning_effort_unsupported" });
        const goal = await createGoal("high");
        assert.equal(goal.status, 202, await goal.text());
        for (let n = 0; n < 100; n++) {
            const result = await liveFetch(`${goals}/chatgpt-fixture-goal?view=state`, { headers });
            const state = await result.json() as { session?: { runStatus?: string } };
            if (state.session?.runStatus === "completed") return;
            if (state.session?.runStatus === "failed") {
                const captures = await readFile(join(home, "model-fixture.log"), "utf8").catch(() => "");
                const lines = [];
                for await (const name of glob("**/*.jsonl", { cwd: home })) {
                    const text = await readFile(join(home, name), "utf8");
                    lines.push(...text.split("\n").filter(line => line.includes("model_repair_feedback_recorded")).slice(-3));
                }
                assert.fail(`${JSON.stringify(state)}\n${captures}\n${lines.join("\n")}`);
            }
            await delay(50);
        }
        assert.fail("ChatGPT plan Goal did not complete");
    } finally {
        await restarted.close();
        await desktop.close();
    }
});

test("Desktop exposes only authorization state and rejects its public bearer at the token broker", async t => {
    const home = await mkdtemp(join(tmpdir(), "lg-chatgpt-settings-"));
    const server = createDesktopHttpServer({ token: "desktop-ui-test", env: { LAZYGOAL_HOME: home } });
    t.after(async () => { await server.close(); await rm(home, { recursive: true, force: true }); });
    const { origin } = await server.start(0);
    const headers = { Authorization: "Bearer desktop-ui-test" };
    const path = `${origin}/api/providers/chatgpt-plan`;
    assert.equal((await fetch(path)).status, 401);
    assert.deepEqual(await (await fetch(path, { headers })).json(), { status: "idle" });
    const start = await fetch(path, { method: "POST", headers });
    assert.equal(start.status, 200);
    const data = await start.json() as { authorizationURL: string };
    assert.equal(new URL(data.authorizationURL).origin, auth);
    assert.equal((await fetch(`${origin}/internal/chatgpt-plan/token`, { method: "POST", headers })).status, 401);
    assert.deepEqual(await (await fetch(path, { method: "PATCH", headers })).json(), { status: "idle" });
});

test("A region rejection during code exchange remains visible in the sign-in status", async t => {
    const home = await mkdtemp(join(tmpdir(), "lg-chatgpt-region-"));
    const plan = new ChatGPTPlan({ LAZYGOAL_HOME: home }, async () => assert.fail("Rejected authorization cannot publish models"));
    t.after(async () => { await plan.close(); await rm(home, { recursive: true, force: true }); });
    const localFetch = globalThis.fetch;
    t.mock.method(globalThis, "fetch", async (url: string) => {
        assert.equal(url, `${auth}/api/accounts/oauth/token`);
        return Response.json({ error: { code: "unsupported_country_region_territory" } }, { status: 403 });
    });
    const authorization = await plan.start();
    const callback = new URL(authorization.searchParams.get("redirect_uri")!);
    callback.search = new URLSearchParams({
        state: authorization.searchParams.get("state")!, code: "fixture", client_id: "oaiapp_fixture",
    }).toString();
    assert.equal((await localFetch(callback)).status, 400);
    assert.deepEqual(await plan.status(), { status: "failed", error: "chatgpt_unsupported_region" });
});

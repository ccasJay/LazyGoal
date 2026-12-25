import {realpathSync} from "node:fs";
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
    const home = await mkdtemp(join(realpathSync(tmpdir()), "lg-chatgpt-plan-"));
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
    const desktop=createDesktopHttpServer({token:"desktop-fixture",env:{LAZYGOAL_HOME:home}});
    t.after(()=>desktop.close());
    const {origin}=await desktop.start();
    const headers={Authorization:"Bearer desktop-fixture"};
    const session=await liveFetch(origin+"/api/supervision/login",{method:"POST",headers});
    const body=await session.json() as {authorizationURL:string};
    assert.equal((await authorize(new URL(body.authorizationURL),true)).status,200);
    const snapshot=await liveFetch(origin+"/api/supervision",{headers});
    const raw=await snapshot.text();
    assert.ok(raw.includes("codex-login"));
    assert.ok(!raw.includes("access-"));
});

test("Desktop exposes only authorization state and rejects its public bearer at the token broker", async t => {
    const home = await mkdtemp(join(realpathSync(tmpdir()), "lg-chatgpt-settings-"));
    const server = createDesktopHttpServer({ token: "desktop-ui-test", env: { LAZYGOAL_HOME: home } });
    t.after(async () => { await server.close(); await rm(home, { recursive: true, force: true }); });
    const { origin } = await server.start(0);
    const headers = { Authorization: "Bearer desktop-ui-test" };
    const path = `${origin}/api/supervision/login`;
    assert.equal((await fetch(path)).status, 401);
    assert.deepEqual(await (await fetch(path, { headers })).json(), { status: "idle" });
    const start = await fetch(path, { method: "POST", headers });
    assert.equal(start.status, 200);
    const data = await start.json() as { authorizationURL: string };
    assert.equal(new URL(data.authorizationURL).origin, auth);
    assert.equal((await fetch(`${origin}/internal/chatgpt-plan/token`, { method: "POST", headers })).status, 404);
    assert.deepEqual(await (await fetch(path, { method: "PATCH", headers })).json(), { status: "idle" });
});

test("A region rejection during code exchange remains visible in the sign-in status", async t => {
    const home = await mkdtemp(join(realpathSync(tmpdir()), "lg-chatgpt-region-"));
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

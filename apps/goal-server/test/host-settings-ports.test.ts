import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { createHostSettingsPorts } from "../src/host-settings-ports";

const API_KEY = "provider-test-key";

test("connection test reports only a successful live provider catalog", async t => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-provider-test-"));
    const home = join(root, "home");
    await mkdir(home);
    await writeFile(join(home, "settings.json"), JSON.stringify({
        providers: {
            openai: {
                main: {
                    apiKey: API_KEY,
                    models: [{ id: "configured-model", contextWindow: 128_000 }],
                },
            },
        },
    }));

    t.after(async () => rm(root, { recursive: true, force: true }));
    const ports = createHostSettingsPorts({
        env: { LAZYGOAL_HOME: home } as NodeJS.ProcessEnv,
        mode: "desktop",
        providerFamilyIds: () => ["openai"],
        acceptsEndpointOverride: () => true,
        hasProviderFamily: () => true,
        discover: async () => [{ id: "configured-model" }],
        writeSettings: async () => ({ ok: true, version: { sha256: "unused", mtimeMs: 0 } }),
    });
    const controller = new AbortController();

    t.mock.method(globalThis, "fetch", async (_input: string | URL | Request, init?: RequestInit) => {
        assert.equal(new Headers(init?.headers).get("authorization"), `Bearer ${API_KEY}`);
        return Response.json({ error: "temporary outage" }, { status: 503 });
    });

    assert.deepEqual(await ports.providerActions.test("main", controller.signal), {
        ok: false,
        error: "model_catalog_unavailable",
    });
});
test("connection test counts models returned by the provider", async t => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-provider-test-success-"));
    const home = join(root, "home");
    await mkdir(home);
    await writeFile(join(home, "settings.json"), JSON.stringify({
        providers: {
            openai: {
                main: {
                    apiKey: API_KEY,
                    models: [{ id: "configured-model", contextWindow: 128_000 }],
                },
            },
        },
    }));

    t.after(async () => rm(root, { recursive: true, force: true }));
    const ports = createHostSettingsPorts({
        env: { LAZYGOAL_HOME: home } as NodeJS.ProcessEnv,
        mode: "desktop",
        providerFamilyIds: () => ["openai"],
        acceptsEndpointOverride: () => true,
        hasProviderFamily: () => true,
        discover: async () => [{ id: "static-fallback" }],
        writeSettings: async () => ({ ok: true, version: { sha256: "unused", mtimeMs: 0 } }),
    });

    t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
        assert.equal(input, "https://api.openai.com/v1/models");
        assert.equal(new Headers(init?.headers).get("authorization"), `Bearer ${API_KEY}`);
        return Response.json({ data: [{ id: "live-model" }, { id: "another-live-model" }] });
    });

    assert.deepEqual(await ports.providerActions.test("main", new AbortController().signal), {
        ok: true,
        modelCount: 2,
    });
});

test("connection test maps a live request timeout to unavailable", async t => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-provider-test-timeout-"));
    const home = join(root, "home");
    await mkdir(home);
    await writeFile(join(home, "settings.json"), JSON.stringify({
        providers: {
            openai: {
                main: {
                    apiKey: API_KEY,
                    models: [{ id: "configured-model", contextWindow: 128_000 }],
                },
            },
        },
    }));

    t.after(async () => rm(root, { recursive: true, force: true }));
    const ports = createHostSettingsPorts({
        env: { LAZYGOAL_HOME: home } as NodeJS.ProcessEnv,
        mode: "desktop",
        providerFamilyIds: () => ["openai"],
        acceptsEndpointOverride: () => true,
        hasProviderFamily: () => true,
        discover: async () => [{ id: "static-fallback" }],
        writeSettings: async () => ({ ok: true, version: { sha256: "unused", mtimeMs: 0 } }),
    });

    t.mock.method(globalThis, "fetch", async (_input: string | URL | Request, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
        });
    });

    assert.deepEqual(await ports.providerActions.test("main", new AbortController().signal), {
        ok: false,
        error: "model_catalog_unavailable",
    });
});

import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { HostSettings } from "../src/host-settings";
import { createHostSettingsPorts } from "../src/host-settings-ports";

test("connection creation is atomic, names are globally unique and updates are explicit", async () => {
    const home = await mkdtemp(join(tmpdir(), "provider-create-"));
    const env = { LAZYGOAL_HOME: home };
    const host = new HostSettings(env, true);
    const { settings } = createHostSettingsPorts({
        env,
        mode: "desktop",
        providerFamilyIds: () => ["openai-compatible", "anthropic"],
        acceptsEndpointOverride: family => family === "openai-compatible",
        hasProviderFamily: () => true,
        discover: async () => { throw new Error("No external calls in settings tests"); },
        writeSettings: request => host.write(request),
    });
    const read = async () => {
        const result = await settings.read();
        if (!result.ok) throw new Error(result.error);
        return result.settings;
    };
    const path = ["providers", "openai-compatible", "gateway"];
    const fixture = (suffix: string) => ({
        apiKey: `offline-fixture-key-${suffix}`,
        baseUrl: `https://${suffix}.example.invalid/v1`,
        models: [{ id: `model-${suffix}`, contextWindow: 1000 }],
    });
    try {
        const initial = await read();
        const results = await Promise.all(
            ["one", "two"].map(suffix => settings.write({ expected: initial.version, edits: [{ path, value: fixture(suffix) }] })),
        );
        assert.equal(results.filter(result => result.ok).length, 1);
        assert.equal(results.filter(result => !result.ok && result.error === "settings_conflict").length, 1);
        const winner = results[0]?.ok ? "one" : "two";
        const saved = await read();
        assert.equal(saved.providers.length, 1);
        assert.equal(saved.providers[0]?.baseURL, fixture(winner).baseUrl);
        assert.ok(!JSON.stringify(saved).includes(fixture(winner).apiKey));

        for (const replacement of [path, ["providers", "anthropic", "gateway"]]) {
            const collision = await settings.write({ expected: saved.version, edits: [{ path: replacement, value: fixture("replacement") }] });
            assert.deepEqual(collision, { ok: false, error: "settings_conflict" });
        }
        assert.equal((await read()).version.sha256, saved.version.sha256);
        const updated = await settings.write({
            expected: saved.version,
            edits: [{ path: [...path, "models", 0, "contextWindow"], value: 1500 }],
        });
        assert.ok(updated.ok);
        const connection = (await read()).providers[0];
        assert.equal(connection?.models[0]?.contextWindowTokens, 1500);
        assert.equal(connection?.baseURL, fixture(winner).baseUrl);
        assert.equal(connection?.apiKeyMask, saved.providers[0]?.apiKeyMask);
    } finally {
        await host.close();
        await rm(home, { recursive: true, force: true });
    }
});

test("deleting a connection clears only its GEPA selections in the same write", async t => {
    const home = await mkdtemp(join(tmpdir(), "provider-delete-"));
    const env = { LAZYGOAL_HOME: home };
    const host = new HostSettings(env, true);
    t.after(async () => {
        await host.close();
        await rm(home, { recursive: true, force: true });
    });
    const { settings } = createHostSettingsPorts({
        env,
        mode: "desktop",
        providerFamilyIds: () => ["openai-compatible"],
        acceptsEndpointOverride: () => true,
        hasProviderFamily: () => true,
        discover: async () => { throw new Error("No external calls in settings tests"); },
        writeSettings: request => host.write(request),
    });
    const family = "openai-compatible";
    const connection = {
        apiKey: "offline-fixture-key",
        baseUrl: "https://gateway.example.invalid/v1",
        models: [{ id: "model", contextWindow: 1000 }],
    };
    const selection = { family, name: "main", model: "model" };
    for (const name of ["backup", "main"]) {
        const reflection = { ...selection, name };
        await writeFile(join(home, "settings.json"), JSON.stringify({
            providers: { [family]: { main: connection, backup: connection } },
            selection,
            gepa: { reflection },
        }));
        const before = await settings.read();
        assert.ok(before.ok);
        const result = await settings.write({
            expected: before.settings.version,
            edits: [{ path: ["providers", family, "main"] }],
        });
        assert.ok(result.ok, JSON.stringify(result));
        const after = await settings.read();
        assert.ok(after.ok);
        assert.deepEqual(after.settings.diagnostics, []);
        assert.deepEqual(after.settings.providers.map(provider => provider.name), ["backup"]);
        assert.equal(after.settings.selection, undefined);
        assert.deepEqual(after.settings.gepa?.reflection, name === "backup" ? reflection : undefined);
    }
});

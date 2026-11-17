import assert from "node:assert/strict";
import { test } from "node:test";

import { createHttpService } from "../../http/src/index";
import {
    createBrowserGoalRoutes,
    createBrowserSessionAccess,
    type BrowserGoalApiPort,
    type BrowserSettingsPort,
} from "../src/index";
import type {
    BrowserSettingsReadResult,
    BrowserSettingsWriteInput,
    BrowserSettingsWriteResult,
} from "../../web-contracts/src/index";

const settings: BrowserSettingsReadResult = {
    ok: true,
    settings: {
        version: { mtimeMs: 1_700_000_000_000, sha256: "a".repeat(64) },
        providers: [{
            family: "openai",
            name: "mistral",
            baseURL: "https://api.mistral.ai/v1",
            hasApiKey: true,
            apiKeyMask: "sk-...1234",
            models: [{ id: "deepseek-v4-1-flash-1017", displayName: "deepseek-v4-1-flash-1017", contextWindowTokens: 1_000_000 }],
        }],
        selection: { family: "openai", name: "mistral", model: "deepseek-v4-1-flash-1017" },
        diagnostics: [],
    },
};

function makePort(write: BrowserSettingsPort["write"]): BrowserGoalApiPort {
    return {
        list: async () => ({ goals: [], unreadableCount: 0 }),
        read: async () => undefined,
        enterPlanMode: async () => ({ ok: false, error: "plan_mode_failed" }),
        models: async () => ({ ok: false, error: "model_catalog_unavailable" }),
        setModelPreference: async () => ({ ok: false, error: "model_catalog_unavailable" }),
        selectModel: async () => ({ ok: false, error: "model_selection_failed" }),
        settings: { read: async () => settings, write },
    } as unknown as BrowserGoalApiPort;
}

async function withRoutes(
    write: BrowserSettingsPort["write"],
    verify: (base: string, token: string) => Promise<void>,
): Promise<void> {
    const access = createBrowserSessionAccess();
    const service = createHttpService({ middleware: access.middleware });
    service.mount("/", createBrowserGoalRoutes(makePort(write)));
    const address = await service.start(0);
    access.bindOrigin(address.origin);
    const token = new URL(access.createLaunchUrl(address.origin)).hash.slice(1);
    try {
        await verify(address.origin, token);
    } finally {
        await service.close();
    }
}

const writeInput = {
    expected: { mtimeMs: 1_700_000_000_000, sha256: "a".repeat(64) },
    edits: [{ path: ["providers", "openai", "mistral", "models", 0, "contextWindow"], value: 131072 }],
};

test("设置读取返回脱敏投影，写入按字段路径提交", async () => {
    let received: BrowserSettingsWriteInput | undefined;
    await withRoutes(async (input) => {
        received = input;
        return { ok: true, version: { mtimeMs: 1, sha256: "b".repeat(64) } };
    }, async (base, token) => {
        const read = await fetch(`${base}/api/settings`, { headers: { authorization: `Bearer ${token}` } });
        assert.equal(read.status, 200);
        const body = await read.json() as { ok: boolean; settings: { providers: { apiKeyMask: string }[] } };
        assert.equal(body.ok, true);
        assert.equal(body.settings.providers[0]?.apiKeyMask, "sk-...1234");

        const write = await fetch(`${base}/api/settings`, {
            method: "PATCH",
            headers: { authorization: `Bearer ${token}`, "content-type": "application/json", origin: base },
            body: JSON.stringify(writeInput),
        });
        assert.equal(write.status, 200);
        assert.deepEqual(await write.json(), { ok: true, version: { mtimeMs: 1, sha256: "b".repeat(64) } });
        assert.deepEqual(received, writeInput);
    });
});

test("设置写入按失败分类返回状态码", async () => {
    const cases: readonly { readonly result: BrowserSettingsWriteResult; readonly status: number }[] = [
        { result: { ok: false, error: "settings_conflict" }, status: 409 },
        { result: { ok: false, error: "settings_path_not_writable" }, status: 400 },
        { result: { ok: false, error: "settings_invalid", diagnostics: [{ path: "providers", message: "bad" }] }, status: 400 },
        { result: { ok: false, error: "settings_unavailable" }, status: 503 },
    ];
    for (const item of cases) {
        await withRoutes(async () => item.result, async (base, token) => {
            const response = await fetch(`${base}/api/settings`, {
                method: "PATCH",
                headers: { authorization: `Bearer ${token}`, "content-type": "application/json", origin: base },
                body: JSON.stringify(writeInput),
            });
            assert.equal(response.status, item.status, item.result.ok ? "" : item.result.error);
        });
    }
});

test("设置写入拒绝不符合契约的请求体且不调用端口", async () => {
    let called = false;
    await withRoutes(async () => {
        called = true;
        return { ok: true, version: { mtimeMs: 1, sha256: "b".repeat(64) } };
    }, async (base, token) => {
        for (const body of [{}, { expected: { mtimeMs: 1 }, edits: [] }, { expected: { mtimeMs: 1, sha256: "x" }, edits: [{ path: [], value: 1 }] }]) {
            const response = await fetch(`${base}/api/settings`, {
                method: "PATCH",
                headers: { authorization: `Bearer ${token}`, "content-type": "application/json", origin: base },
                body: JSON.stringify(body),
            });
            assert.equal(response.status, 400);
        }
        assert.equal(called, false);
    });
});

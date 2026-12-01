import assert from "node:assert/strict";
import { test } from "node:test";

import { createHttpService } from "../../http/src/index";
import {
    createBrowserGoalRoutes,
    createBrowserSessionAccess,
    type BrowserGoalApiPort,
    type BrowserProviderActionPort,
    type BrowserSettingsPort,
} from "../src/index";

const SETTINGS = {
    version: { mtimeMs: 1, sha256: "a".repeat(64) },
    providers: [],
    diagnostics: [],
};

function makePort(
    providerActions: BrowserProviderActionPort,
    settings: BrowserSettingsPort,
): BrowserGoalApiPort {
    return {
        list: async () => ({ goals: [], unreadableCount: 0 }),
        read: async () => undefined,
        models: async () => ({ ok: false as const, error: "model_catalog_unavailable" as const }),
        setModelPreference: async () => ({ ok: false as const, error: "model_catalog_unavailable" as const }),
        selectModel: async () => ({ ok: false, error: "model_selection_failed" }),
        providerActions,
        settings,
    };
}

/** 未启用的动作实现；用例只覆盖被测端点。 */
function unusedActions(overrides: Partial<BrowserProviderActionPort>): BrowserProviderActionPort {
    return {
        fetchModels: async () => ({ ok: false as const, error: "model_catalog_unavailable" as const }),
        test: async () => ({ ok: false as const, error: "provider_connection_not_found" as const }),
        ...overrides,
    };
}

function unusedSettings(overrides: Partial<BrowserSettingsPort>): BrowserSettingsPort {
    return {
        read: async () => ({ ok: true as const, settings: SETTINGS }),
        write: async () => ({ ok: true as const, version: SETTINGS.version }),
        ...overrides,
    };
}

async function withRoutes(
    providerActions: BrowserProviderActionPort,
    verify: (base: string, authorize: Record<string, string>) => Promise<void>,
    settings: BrowserSettingsPort = unusedSettings({}),
): Promise<void> {
    const access = createBrowserSessionAccess();
    const service = createHttpService({ middleware: access.middleware });
    service.mount("/", createBrowserGoalRoutes(makePort(providerActions, settings)));
    const address = await service.start(0);
    access.bindOrigin(address.origin);
    const token = new URL(access.createLaunchUrl(address.origin)).hash.slice(1);
    try {
        await verify(address.origin, {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
            origin: address.origin,
        });
    } finally {
        await service.close();
    }
}

test("受管档案 CRUD 路由已不存在，设置与动作端点仍可用", async () => {
    const tested: string[] = [];
    let connectionTestSignal: AbortSignal | undefined;
    await withRoutes(unusedActions({
        fetchModels: async () => ({
            ok: true,
            models: [{
                id: "m-1",
                name: "Model",
                contextWindowTokens: 1_048_576,
                maxOutputTokens: 128_000,
                isTextGeneration: true,
                supportsTools: true,
            }],
        }),
        test: async (connectionName, signal) => {
            tested.push(connectionName);
            connectionTestSignal = signal;
            return { ok: true, modelCount: 2 };
        },
    }), async (base, authorize) => {
        const removed = [
            ["GET", `${base}/api/providers`],
            ["POST", `${base}/api/providers`],
            ["PATCH", `${base}/api/providers/main`],
            ["DELETE", `${base}/api/providers/main`],
            ["POST", `${base}/api/providers/main/activate`],
        ] as const;
        for (const [method, url] of removed) {
            const response = await fetch(url, {
                method,
                headers: authorize,
                ...(method === "GET" || method === "DELETE" ? {} : { body: "{}" }),
            });
            assert.equal(response.status, 404, `${method} ${url}`);
        }

        const settings = await fetch(`${base}/api/settings`, { headers: authorize });
        assert.equal(settings.status, 200);
        assert.deepEqual(await settings.json(), { ok: true, settings: SETTINGS });

        const models = await fetch(`${base}/api/providers/models`, {
            method: "POST",
            headers: authorize,
            body: JSON.stringify({ family: "openai" }),
        });
        assert.equal(models.status, 200);
        assert.deepEqual(await models.json(), {
            ok: true,
            models: [{
                id: "m-1",
                name: "Model",
                contextWindowTokens: 1_048_576,
                maxOutputTokens: 128_000,
                isTextGeneration: true,
                supportsTools: true,
            }],
        });

        const connectionTest = await fetch(`${base}/api/providers/main/test`, { method: "POST", headers: authorize });
        assert.equal(connectionTest.status, 200);
        assert.deepEqual(await connectionTest.json(), { ok: true, modelCount: 2 });
        assert.deepEqual(tested, ["main"]);
        assert.ok(connectionTestSignal instanceof AbortSignal);
    });
});

test("动作端点需要会话授权", async () => {
    let calls = 0;
    await withRoutes(unusedActions({
        fetchModels: async () => {
            calls += 1;
            return { ok: true, models: [] };
        },
        test: async () => {
            calls += 1;
            return { ok: true, modelCount: 1 };
        },
    }), async (base) => {
        const models = await fetch(`${base}/api/providers/models`, {
            method: "POST",
            headers: { "content-type": "application/json", origin: base },
            body: JSON.stringify({ family: "openai" }),
        });
        assert.equal(models.status, 401);
        const connectionTest = await fetch(`${base}/api/providers/main/test`, {
            method: "POST",
            headers: { "content-type": "application/json", origin: base },
        });
        assert.equal(connectionTest.status, 401);
        assert.equal(calls, 0, "未授权请求不得触达动作端口");
    });
});

test("连接测试按稳定分类映射失败", async () => {
    const errors = [
        ["provider_connection_not_found", 404],
        ["provider_connection_invalid", 400],
        ["model_catalog_authentication", 502],
        ["model_catalog_permission", 502],
        ["model_catalog_protocol", 502],
        ["model_catalog_unavailable", 503],
    ] as const;
    for (const [error, status] of errors) {
        await withRoutes(unusedActions({ test: async () => ({ ok: false, error }) }), async (base, authorize) => {
            const response = await fetch(`${base}/api/providers/main/test`, { method: "POST", headers: authorize });
            assert.equal(response.status, status, error);
            assert.deepEqual(await response.json(), { error });
        });
    }
});

test("连接测试拒绝非法连接名而不触达端口", async () => {
    let calls = 0;
    await withRoutes(unusedActions({
        test: async () => {
            calls += 1;
            return { ok: true, modelCount: 1 };
        },
    }), async (base, authorize) => {
        const invalid = await fetch(`${base}/api/providers/${"a".repeat(129)}/test`, {
            method: "POST",
            headers: authorize,
        });
        assert.equal(invalid.status, 400);
        assert.deepEqual(await invalid.json(), { error: "invalid_provider_query" });
        assert.equal(calls, 0);
    });
});

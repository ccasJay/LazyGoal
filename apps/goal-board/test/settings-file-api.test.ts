import assert from "node:assert/strict";
import { test } from "node:test";

/** `api.ts` 在模块加载时读取 hash 令牌，因此设置读写用例单独成文件并先设置令牌。 */
test("settings write is a PATCH carrying the version token and edits", async (t) => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#test-access" } } });
  try {
    const { browserApi } = await import("../src/api");
    const expected = { mtimeMs: 1_700_000_000_000, sha256: "a".repeat(64) };
    const version = { mtimeMs: 1_700_000_005_000, sha256: "b".repeat(64) };
    let request: { input: unknown; init: RequestInit | undefined } | undefined;
    t.mock.method(globalThis, "fetch", async (input: unknown, init?: RequestInit) => {
      request = { input, init };
      return Response.json({ ok: true, version });
    });

    const edits = [{ path: ["providers", "openai", "mistral", "models", 0, "contextWindow"], value: 200_000 }];
    const result = await browserApi.writeSettings({ expected, edits });
    assert.deepEqual(result, { ok: true, version });
    assert.equal(request?.input, "/api/settings");
    assert.equal(request?.init?.method, "PATCH");
    assert.deepEqual(JSON.parse(String(request?.init?.body)), { expected, edits });
    assert.match(String(new Headers(request?.init?.headers).get("authorization")), /^Bearer /);
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("settings read returns the projection and rejects a plaintext credential echo", async (t) => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#test-access" } } });
  try {
    const { BrowserApiError, browserApi } = await import("../src/api");
    const version = { mtimeMs: 1_700_000_000_000, sha256: "a".repeat(64) };
    const connection = {
      family: "openai",
      name: "mistral",
      hasApiKey: true,
      apiKeyMask: "sk-...9f2c",
      models: [{ id: "mistral-large-latest", displayName: "Mistral Large", contextWindowTokens: 131_072 }],
    };

    t.mock.method(globalThis, "fetch", async () => Response.json({
      ok: true,
      settings: { version, providers: [connection], diagnostics: [] },
    }));
    const settings = await browserApi.getSettings();
    assert.equal(settings.providers[0]?.name, "mistral");
    assert.equal(settings.diagnostics.length, 0);

    // 响应携带明文凭据时拒绝读取，不把该响应当作成功结果渲染。
    t.mock.method(globalThis, "fetch", async () => Response.json({
      ok: true,
      settings: { version, providers: [{ ...connection, apiKey: "sk-live-plaintext" }], diagnostics: [] },
    }));
    await assert.rejects(() => browserApi.getSettings(), /invalid_api_response/);

    // 失败分类由非 2xx 状态与 error 码透出。
    t.mock.method(globalThis, "fetch", async () => Response.json({ error: "settings_conflict" }, { status: 409 }));
    await assert.rejects(
      () => browserApi.getSettings(),
      (error: unknown) => error instanceof BrowserApiError && error.code === "settings_conflict",
    );
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("settings write failures keep their code, diagnostics, and non-conflict errors", async (t) => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#test-access" } } });
  try {
    const { BrowserApiError, browserApi } = await import("../src/api");
    const expected = { mtimeMs: 1_700_000_000_000, sha256: "a".repeat(64) };
    const edits = [{ path: ["providers", "openai", "mistral"], value: { apiKey: "sk-new" } }];

    // 409 冲突以结果形式返回，调用方据此重新加载并保留草稿。
    t.mock.method(globalThis, "fetch", async () => Response.json({ error: "settings_conflict" }, { status: 409 }));
    assert.deepEqual(await browserApi.writeSettings({ expected, edits }), { ok: false, error: "settings_conflict" });

    // 400 校验失败保留可定位诊断。
    t.mock.method(globalThis, "fetch", async () => Response.json({
      error: "settings_invalid",
      diagnostics: [{ path: "providers.openai.mistral.models[0].contextWindow", message: "must be a positive safe integer" }],
    }, { status: 400 }));
    assert.deepEqual(await browserApi.writeSettings({ expected, edits }), {
      ok: false,
      error: "settings_invalid",
      diagnostics: [{ path: "providers.openai.mistral.models[0].contextWindow", message: "must be a positive safe integer" }],
    });

    // 无法归类为设置失败的响应仍抛出，不伪装成保存结果。
    t.mock.method(globalThis, "fetch", async () => Response.json({ error: "unauthorized" }, { status: 401 }));
    await assert.rejects(
      () => browserApi.writeSettings({ expected, edits }),
      (error: unknown) => error instanceof BrowserApiError && error.status === 401 && error.code === "unauthorized",
    );
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

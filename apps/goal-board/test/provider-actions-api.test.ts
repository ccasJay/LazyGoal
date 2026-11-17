import assert from "node:assert/strict";
import { test } from "node:test";

test("online provider models return extracted fields and emit a value-free bounded diagnostic", async t => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#test-access" } } });
  try {
    const { browserApi } = await import("../src/api");
    const responseBody = {
      ok: true,
      models: [{ id: "m-1", name: "Model", debug: "private-model-detail" }],
      trace: "private-response-detail",
    };
    const diagnostics: unknown[][] = [];
    let requestInit: RequestInit | undefined;
    t.mock.method(console, "debug", (...args: unknown[]) => diagnostics.push(args));
    t.mock.method(globalThis, "fetch", async (input, init) => {
      assert.equal(input, "/api/providers/models");
      requestInit = init;
      return Response.json(responseBody);
    });

    const result = await browserApi.fetchProviderModels({ family: "openai" });

    assert.deepEqual(result, { ok: true, models: [{ id: "m-1", name: "Model" }] });
    assert.equal(requestInit?.method, "POST");
    assert.equal(new Headers(requestInit?.headers).get("authorization"), "Bearer test-access");
    assert.equal(new Headers(requestInit?.headers).get("accept"), "application/json");
    assert.deepEqual(JSON.parse(String(requestInit?.body)), { family: "openai" });
    assert.equal(diagnostics.length, 1);
    assert.deepEqual(diagnostics[0]?.[1], {
      contractId: "web.providers.models.success",
      version: 1,
      paths: ["/*", "/models/0/*"],
      truncated: false,
    });
    assert.equal(JSON.stringify(diagnostics).includes("private-model-detail"), false);
    assert.equal(JSON.stringify(diagnostics).includes("private-response-detail"), false);
    assert.deepEqual(responseBody.models[0], {
      id: "m-1",
      name: "Model",
      debug: "private-model-detail",
    });
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("online provider models preserve invalid-response and HTTP error handling", async t => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#test-access" } } });
  try {
    const { BrowserApiError, browserApi } = await import("../src/api");
    let response = Response.json({ ok: true, models: [{ id: 42, name: "invalid" }] });
    t.mock.method(globalThis, "fetch", async () => response);

    await assert.rejects(() => browserApi.fetchProviderModels({ family: "openai" }), /invalid_api_response/);

    response = Response.json({ error: "provider_connection_invalid" }, { status: 400 });
    await assert.rejects(
      () => browserApi.fetchProviderModels({ family: "openai" }),
      (error: unknown) => error instanceof BrowserApiError
        && error.code === "provider_connection_invalid"
        && error.status === 400,
    );
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("online provider model diagnostic sink failures do not fail a valid request", async t => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#test-access" } } });
  try {
    const { browserApi } = await import("../src/api");
    t.mock.method(console, "debug", () => {
      throw new Error("diagnostic sink failed");
    });
    t.mock.method(globalThis, "fetch", async () => Response.json({
      ok: true,
      models: [],
      debug: true,
    }));

    assert.deepEqual(
      await browserApi.fetchProviderModels({ family: "openai" }),
      { ok: true, models: [] },
    );
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("online provider model cancellation propagates to fetch", async t => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#test-access" } } });
  try {
    const { browserApi } = await import("../src/api");
    const controller = new AbortController();
    controller.abort();
    let requestSignal: AbortSignal | null | undefined;
    t.mock.method(globalThis, "fetch", async (_input, init) => {
      requestSignal = init?.signal;
      throw init?.signal?.reason;
    });

    await assert.rejects(
      () => browserApi.fetchProviderModels({ kind: "openai" }, controller.signal),
      (error: unknown) => error instanceof DOMException && error.name === "AbortError",
    );
    assert.equal(requestSignal, controller.signal);
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("provider connection test returns extracted branch and reports a value-free diagnostic", async t => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#test-access" } } });
  try {
    const { browserApi } = await import("../src/api");
    const diagnostics: unknown[][] = [];
    t.mock.method(console, "debug", (...args: unknown[]) => diagnostics.push(args));
    t.mock.method(globalThis, "fetch", async () => Response.json({
      ok: true,
      modelCount: 29,
      error: "model_catalog_authentication",
      debug: "private",
    }));

    assert.deepEqual(await browserApi.testProvider("main"), { ok: true, modelCount: 29 });
    assert.equal(diagnostics.length, 1);
    assert.deepEqual(diagnostics[0]?.[1], {
      contractId: "web.providers.connection_test_result",
      version: 1,
      paths: ["/*", "/*"],
      truncated: false,
    });
    assert.equal(JSON.stringify(diagnostics).includes("private"), false);

    t.mock.method(globalThis, "fetch", async () => Response.json({
      ok: false,
      error: "model_catalog_authentication",
      modelCount: 29,
    }));
    assert.deepEqual(await browserApi.testProvider("main"), {
      ok: false,
      error: "model_catalog_authentication",
    });
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("provider connection test rejects invalid success values and keeps HTTP errors outside the union", async t => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#test-access" } } });
  try {
    const { BrowserApiError, browserApi } = await import("../src/api");
    for (const modelCount of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, "29"]) {
      t.mock.method(globalThis, "fetch", async () => Response.json({ ok: true, modelCount }));
      await assert.rejects(
        () => browserApi.testProvider("main"),
        /invalid_api_response/,
        String(modelCount),
      );
    }

    t.mock.method(globalThis, "fetch", async () => Response.json(
      { error: "model_catalog_authentication" },
      { status: 502 },
    ));
    await assert.rejects(
      () => browserApi.testProvider("main"),
      (error: unknown) => error instanceof BrowserApiError
        && error.code === "model_catalog_authentication"
        && error.status === 502,
    );
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("provider connection test diagnostic sink failure and cancellation preserve existing behavior", async t => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#test-access" } } });
  try {
    const { browserApi } = await import("../src/api");
    t.mock.method(console, "debug", () => {
      throw new Error("diagnostic sink failed");
    });
    t.mock.method(globalThis, "fetch", async () => Response.json({
      ok: true,
      modelCount: 1,
      debug: true,
    }));
    assert.deepEqual(await browserApi.testProvider("main"), { ok: true, modelCount: 1 });

    const controller = new AbortController();
    controller.abort();
    t.mock.method(globalThis, "fetch", async (_input, init) => {
      throw init?.signal?.reason;
    });
    await assert.rejects(
      () => browserApi.testProvider("main", controller.signal),
      (error: unknown) => error instanceof DOMException && error.name === "AbortError",
    );
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("browser API no longer exposes managed provider profile CRUD entries", async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#test-access" } } });
  try {
    const { browserApi } = await import("../src/api");
    for (const method of ["listProviders", "createProvider", "updateProvider", "deleteProvider", "activateProvider"]) {
      assert.equal(method in browserApi, false, method);
    }
    assert.equal(typeof browserApi.fetchProviderModels, "function");
    assert.equal(typeof browserApi.testProvider, "function");
    assert.equal(typeof browserApi.getSettings, "function");
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

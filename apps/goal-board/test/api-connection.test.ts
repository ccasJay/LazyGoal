import assert from "node:assert/strict";
import { test } from "node:test";
import {
  apiUrl,
  clearConnection,
  isDesktopRuntime,
  parseBackendConnection,
  parseBackendStatus,
  readAccessToken,
  readConnection,
  resolveApiPath,
  selectWorkspace,
  setConnection,
  subscribeAccessToken,
  subscribeConnection,
  type ApiConnection,
} from "../src/api-connection";
import { browserApi } from "../src/api";

function connection(overrides: Partial<ApiConnection> = {}): ApiConnection {
  return {
    baseUrl: "http://127.0.0.1:9000",
    token: "connection-token",
    workspaceId: "ws-1",
    hostEpoch: "epoch-1",
    ...overrides,
  };
}

function withWindow<T>(value: unknown, run: () => T): T {
  const previous = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = value;
  try {
    return run();
  } finally {
    if (previous === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = previous;
  }
}

test("resolveApiPath scopes non-catalog paths under the connected project", () => {
  clearConnection();
  assert.equal(resolveApiPath("/api/goals"), "/api/goals");
  assert.equal(resolveApiPath("/goals/goal-1/metrics"), "/goals/goal-1/metrics");

  setConnection(connection());
  assert.equal(resolveApiPath("/api/projects"), "/api/projects");
  assert.equal(resolveApiPath("/api/projects/ws-1/goals/goal-1/metrics"), "/api/projects/ws-1/goals/goal-1/metrics");
  assert.equal(resolveApiPath("/api/goals"), "/api/projects/ws-1/api/goals");
  assert.equal(resolveApiPath("/api/settings?view=providers"), "/api/projects/ws-1/api/settings?view=providers");
  assert.equal(resolveApiPath("/goals/goal-1/metrics"), "/api/projects/ws-1/goals/goal-1/metrics");
  assert.equal(resolveApiPath("/goals/goal-1/metrics/stream"), "/api/projects/ws-1/goals/goal-1/metrics/stream");

  setConnection(connection({ workspaceId: null }));
  assert.equal(resolveApiPath("/api/goals"), "/api/goals");
  clearConnection();
});

test("apiUrl prefixes the sidecar origin only for an injected connection", () => {
  clearConnection();
  assert.equal(apiUrl("/api/goals"), "/api/goals");

  setConnection(connection());
  assert.equal(apiUrl("/api/goals"), "http://127.0.0.1:9000/api/projects/ws-1/api/goals");
  assert.equal(apiUrl("/api/projects"), "http://127.0.0.1:9000/api/projects");
  clearConnection();
  assert.equal(apiUrl("/goals/goal-1/metrics"), "/goals/goal-1/metrics");
});

test("the connection token takes precedence over the Web hash until it is cleared", () => {
  const mockWindow = {
    location: { hash: "#hash-token" },
    addEventListener() {},
    removeEventListener() {},
  };
  withWindow(mockWindow, () => {
    clearConnection();
    assert.equal(readAccessToken(), "hash-token");

    setConnection(connection({ token: "connection-token" }));
    assert.equal(readAccessToken(), "connection-token");
    assert.equal(browserApi.hasAccessToken, true);

    clearConnection();
    assert.equal(readAccessToken(), "hash-token");
  });
});

test("connection replacement notifies subscribers once per actual change", () => {
  clearConnection();
  let notifications = 0;
  const unsubscribe = subscribeAccessToken(() => {
    notifications += 1;
  });

  setConnection(connection());
  assert.equal(notifications, 1);
  setConnection(connection());
  assert.equal(notifications, 1, "an identical connection is not a change");

  setConnection(connection({ hostEpoch: "epoch-2" }));
  assert.equal(notifications, 2, "a new backend epoch is a change");
  assert.equal(readConnection()?.hostEpoch, "epoch-2");
  assert.equal(readAccessToken(), "connection-token", "the epoch alone does not rotate the token");

  clearConnection();
  assert.equal(notifications, 3);
  clearConnection();
  assert.equal(notifications, 3, "clearing an empty store is not a change");

  unsubscribe();
  setConnection(connection());
  assert.equal(notifications, 3);
  clearConnection();
});

test("subscribeConnection exposes the injected connection until it is cleared", () => {
  clearConnection();
  const seen: Array<ApiConnection | undefined> = [];
  const unsubscribe = subscribeConnection(() => {
    seen.push(readConnection());
  });
  setConnection(connection());
  clearConnection();
  unsubscribe();
  assert.deepEqual(seen, [connection(), undefined]);
});

test("isDesktopRuntime separates the Tauri webview from the browser and from Node", () => {
  assert.equal(isDesktopRuntime(), false);
  assert.equal(withWindow({ location: { protocol: "https:", hostname: "example.com" } }, isDesktopRuntime), false);
  assert.equal(withWindow({ location: { protocol: "tauri:", hostname: "localhost" } }, isDesktopRuntime), true);
  assert.equal(withWindow({ location: { protocol: "http:", hostname: "tauri.localhost" } }, isDesktopRuntime), true);
  assert.equal(withWindow({ location: { protocol: "http:", hostname: "127.0.0.1" }, isTauri: true }, isDesktopRuntime), true);
  assert.equal(withWindow({ location: { protocol: "http:", hostname: "127.0.0.1" }, __TAURI_INTERNALS__: {} }, isDesktopRuntime), true);
  assert.equal(withWindow({ location: { protocol: "http:", hostname: "127.0.0.1" }, isTauri: false }, isDesktopRuntime), false);
});

test("parseBackendConnection maps the IPC payload into the connection shape", () => {
  assert.deepEqual(
    parseBackendConnection({
      baseUrl: "http://127.0.0.1:9000/",
      accessToken: "token-1",
      workspaceId: null,
      hostEpoch: "epoch-1",
    }),
    { baseUrl: "http://127.0.0.1:9000", token: "token-1", workspaceId: null, hostEpoch: "epoch-1" },
  );
  assert.deepEqual(
    parseBackendConnection({ baseUrl: "http://127.0.0.1:9000", accessToken: "token-1", workspaceId: "ws-1", hostEpoch: "epoch-1" }),
    { baseUrl: "http://127.0.0.1:9000", token: "token-1", workspaceId: "ws-1", hostEpoch: "epoch-1" },
  );

  assert.throws(() => parseBackendConnection("not-a-connection"));
  assert.throws(() => parseBackendConnection({ baseUrl: "", accessToken: "token-1", workspaceId: null, hostEpoch: "epoch-1" }));
  assert.throws(() => parseBackendConnection({ baseUrl: "http://127.0.0.1:9000", accessToken: "", workspaceId: null, hostEpoch: "epoch-1" }));
  assert.throws(() => parseBackendConnection({ baseUrl: "http://127.0.0.1:9000", accessToken: "token-1", workspaceId: "", hostEpoch: "epoch-1" }));
  assert.throws(() => parseBackendConnection({ baseUrl: "http://127.0.0.1:9000", accessToken: "token-1", workspaceId: null, hostEpoch: 1 }));
});

test("selectWorkspace switches the project without rotating the token or base URL", () => {
  clearConnection();
  assert.throws(() => selectWorkspace("ws-1"), /desktop_connection_missing/);

  setConnection(connection({ workspaceId: null }));
  let notifications = 0;
  const unsubscribe = subscribeConnection(() => {
    notifications += 1;
  });

  selectWorkspace("ws-1");
  assert.equal(notifications, 1);
  assert.deepEqual(readConnection(), connection({ workspaceId: "ws-1" }));
  assert.equal(readAccessToken(), "connection-token");

  selectWorkspace("ws-1");
  assert.equal(notifications, 1, "selecting the same project is not a change");

  selectWorkspace(null);
  assert.equal(notifications, 2);
  assert.equal(readConnection()?.workspaceId, null);

  unsubscribe();
  clearConnection();
});

test("parseBackendStatus validates the host status payload", () => {
  assert.deepEqual(
    parseBackendStatus({ state: "ready", hostEpoch: "epoch-1", port: 54321, error: null }),
    { state: "ready", hostEpoch: "epoch-1", port: 54321, error: null },
  );
  assert.deepEqual(
    parseBackendStatus({ state: "failed", hostEpoch: null, port: null, error: "restart budget exhausted" }),
    { state: "failed", hostEpoch: null, port: null, error: "restart budget exhausted" },
  );

  assert.throws(() => parseBackendStatus(null));
  assert.throws(() => parseBackendStatus({ state: "unknown", hostEpoch: null, port: null, error: null }));
  assert.throws(() => parseBackendStatus({ state: "ready", hostEpoch: null, port: 0, error: null }));
  assert.throws(() => parseBackendStatus({ state: "ready", hostEpoch: null, port: 70000, error: null }));
  assert.throws(() => parseBackendStatus({ state: "ready", hostEpoch: 1, port: 9000, error: null }));
});

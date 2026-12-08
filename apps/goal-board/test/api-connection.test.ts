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
  readConnectionState,
  readSelectedWorkspaceId,
  resolveApiPath,
  selectWorkspace,
  selectWorkspaceForConnection,
  setConnection,
  setConnectionForHostEpoch,
  subscribeAccessToken,
  subscribeConnection,
  subscribeConnectionState,
  type ApiConnection,
} from "../src/api-connection";
import { browserApi } from "../src/api";

function connection(overrides: Partial<ApiConnection> = {}): ApiConnection {
  return {
    baseUrl: "http://127.0.0.1:9000",
    token: "connection-token",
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
  selectWorkspace("ws-1");
  assert.equal(resolveApiPath("/api/projects"), "/api/projects");
  assert.equal(resolveApiPath("/api/projects/ws-1/goals/goal-1/metrics"), "/api/projects/ws-1/goals/goal-1/metrics");
  assert.equal(resolveApiPath("/api/goals"), "/api/projects/ws-1/api/goals");
  assert.equal(resolveApiPath("/api/settings?view=providers"), "/api/settings?view=providers");
  assert.equal(resolveApiPath("/api/providers/primary/test"), "/api/providers/primary/test");
  assert.equal(resolveApiPath("/goals/goal-1/metrics"), "/api/projects/ws-1/goals/goal-1/metrics");
  assert.equal(resolveApiPath("/goals/goal-1/metrics/stream"), "/api/projects/ws-1/goals/goal-1/metrics/stream");

  selectWorkspace(null);
  assert.equal(resolveApiPath("/api/goals"), "/api/goals");
  clearConnection();
});

test("resolveApiPath targets an explicit project without changing the current selection", () => {
  clearConnection();
  setConnection(connection());
  selectWorkspace("ws-1");

  assert.equal(resolveApiPath("/api/goals", "ws-2"), "/api/projects/ws-2/api/goals");
  assert.equal(resolveApiPath("/api/goals"), "/api/projects/ws-1/api/goals");
  assert.equal(readSelectedWorkspaceId(), "ws-1");
  assert.equal(resolveApiPath("/api/goals", null), "/api/goals");

  clearConnection();
});

test("resolveApiPath leaves registry and already project-scoped paths untouched", () => {
  clearConnection();
  setConnection(connection());
  selectWorkspace("ws-1");

  assert.equal(resolveApiPath("/api/project-registry"), "/api/project-registry");
  assert.equal(resolveApiPath("/api/project-registry/ws-2/open"), "/api/project-registry/ws-2/open");
  assert.equal(apiUrl("/api/project-registry"), "http://127.0.0.1:9000/api/project-registry");
  assert.equal(
    apiUrl("/api/projects/ws-2/api/goals"),
    "http://127.0.0.1:9000/api/projects/ws-2/api/goals",
  );

  clearConnection();
});

test("apiUrl prefixes the sidecar origin only for an injected connection", () => {
  clearConnection();
  assert.equal(apiUrl("/api/goals"), "/api/goals");

  setConnection(connection());
  selectWorkspace("ws-1");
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
      hostEpoch: "epoch-1",
    }),
    { baseUrl: "http://127.0.0.1:9000", token: "token-1", hostEpoch: "epoch-1" },
  );
  assert.deepEqual(
    parseBackendConnection({ baseUrl: "http://127.0.0.1:9000", accessToken: "token-1", hostEpoch: "epoch-1" }),
    { baseUrl: "http://127.0.0.1:9000", token: "token-1", hostEpoch: "epoch-1" },
  );

  assert.deepEqual(
    parseBackendConnection({ baseUrl: "http://127.0.0.1:9000", accessToken: "token-1", hostEpoch: "epoch-1", linuxPreview: true }),
    { baseUrl: "http://127.0.0.1:9000", token: "token-1", hostEpoch: "epoch-1", linuxPreview: true },
  );
  assert.throws(() => parseBackendConnection("not-a-connection"));
  assert.throws(() => parseBackendConnection({ baseUrl: "", accessToken: "token-1", hostEpoch: "epoch-1" }));
  assert.throws(() => parseBackendConnection({ baseUrl: "http://127.0.0.1:9000", accessToken: "", hostEpoch: "epoch-1" }));
  assert.throws(() => parseBackendConnection({ baseUrl: "http://127.0.0.1:9000", accessToken: "token-1", hostEpoch: 1 }));
});

test("selectWorkspace switches the project without rotating the token or base URL", () => {
  clearConnection();
  assert.throws(() => selectWorkspace("ws-1"), /desktop_connection_missing/);

  const initialConnection = connection();
  setConnection(initialConnection);
  let notifications = 0;
  let connectionNotifications = 0;
  const unsubscribe = subscribeConnection(() => {
    connectionNotifications += 1;
  });
  const unsubscribeToken = subscribeAccessToken(() => {
    notifications += 1;
  });

  selectWorkspace("ws-1");
  assert.equal(notifications, 0);
  assert.equal(connectionNotifications, 0);
  assert.equal(readConnection(), initialConnection);
  assert.equal(readSelectedWorkspaceId(), "ws-1");
  assert.equal(readAccessToken(), "connection-token");

  selectWorkspace("ws-1");
  assert.equal(connectionNotifications, 0, "selecting the same project is not a connection change");

  selectWorkspace(null);
  assert.equal(connectionNotifications, 0);
  assert.equal(readSelectedWorkspaceId(), null);

  unsubscribe();
  unsubscribeToken();
  clearConnection();
});

test("connection state changes atomically while project selection stays outside connection identity", () => {
  clearConnection();
  const snapshots: ReturnType<typeof readConnectionState>[] = [];
  const unsubscribe = subscribeConnectionState(() => snapshots.push(readConnectionState()));
  const first = connection();
  setConnection(first);
  selectWorkspace("ws-a");
  assert.equal(readConnectionState().connection, first);
  assert.equal(readConnectionState().selectedWorkspaceId, "ws-a");

  setConnection(first);
  assert.equal(readSelectedWorkspaceId(), "ws-a", "repeated readiness for the same host keeps the project");

  setConnection(connection({ token: "rotated-token" }));
  assert.equal(readSelectedWorkspaceId(), "ws-a", "credential refresh within the same host keeps the project");
  assert.equal(readConnection()?.token, "rotated-token");

  setConnection(connection({ token: "new-host-token", hostEpoch: "epoch-2" }));
  assert.equal(readSelectedWorkspaceId(), null, "a new host starts without a selected project");
  assert.equal(snapshots.length, 4, "each transition publishes one complete snapshot");
  assert.equal(snapshots.at(-1)?.connection?.hostEpoch, "epoch-2");
  assert.equal(snapshots.at(-1)?.selectedWorkspaceId, null);

  selectWorkspace("ws-b");
  clearConnection();
  assert.equal(readSelectedWorkspaceId(), null, "clearing the connection also clears its project selection");
  unsubscribe();
});

test("backend connection responses from a stale or not-ready epoch are ignored", () => {
  clearConnection();
  assert.equal(setConnectionForHostEpoch(connection({ hostEpoch: "epoch-2" }), "epoch-1"), false);
  assert.equal(readConnection(), undefined);
  assert.equal(setConnectionForHostEpoch(connection({ hostEpoch: "epoch-2" }), "epoch-2"), true);
  selectWorkspace("ws-2");
  assert.equal(setConnectionForHostEpoch(connection({ hostEpoch: "epoch-1" }), "epoch-2"), false);
  assert.equal(readConnection()?.hostEpoch, "epoch-2");
  assert.equal(readSelectedWorkspaceId(), "ws-2");
  clearConnection();
});

test("a late project-open result cannot select a project on a replacement backend", () => {
  clearConnection();
  const openingConnection = connection();
  setConnection(openingConnection);
  setConnection(connection({ hostEpoch: "epoch-2" }));

  assert.equal(selectWorkspaceForConnection(openingConnection, "ws-old"), false);
  assert.equal(readSelectedWorkspaceId(), null);
  const currentConnection = readConnection();
  assert.ok(currentConnection);
  assert.equal(selectWorkspaceForConnection(currentConnection, "ws-current"), true);
  assert.equal(readSelectedWorkspaceId(), "ws-current");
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
  assert.throws(() => parseBackendStatus({ state: "ready", hostEpoch: null, port: 54321, error: null }));
  assert.throws(() => parseBackendStatus({ state: "ready", hostEpoch: null, port: 0, error: null }));
  assert.throws(() => parseBackendStatus({ state: "ready", hostEpoch: null, port: 70000, error: null }));
  assert.throws(() => parseBackendStatus({ state: "ready", hostEpoch: 1, port: 9000, error: null }));
});

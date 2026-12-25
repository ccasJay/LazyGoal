import assert from "node:assert/strict";
import {test} from "node:test";
import {apiUrl,clearConnection,isDesktopRuntime,parseBackendConnection,parseBackendStatus,
    readAccessToken,setConnection,subscribeConnectionState,type ApiConnection} from "../src/api-connection";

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

test("a replaced host updates the token and never routes to legacy project URLs",()=>{
  let count=0;
  const unsubscribe=subscribeConnectionState(()=>count++);
  setConnection(connection());
  setConnection(connection());
  assert.equal(count,1);
  assert.equal(apiUrl("/api/supervision"),"http://127.0.0.1:9000/api/supervision");
  assert.throws(()=>apiUrl("/api/projects"));
  setConnection(connection({token:"rotated",hostEpoch:"new"}));
  assert.equal(readAccessToken(),"rotated");
  clearConnection();
  assert.equal(readAccessToken(),"");
  assert.throws(()=>apiUrl("/api/supervision"));
  unsubscribe();
});

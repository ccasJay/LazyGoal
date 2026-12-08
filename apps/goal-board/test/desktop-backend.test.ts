import assert from "node:assert/strict";
import test from "node:test";
import type { ApiConnection, BackendStatus } from "../src/api-connection";
import { watchDesktopBackend } from "../src/desktop-backend";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const listenTurn = () => new Promise<void>((resolve) => setImmediate(resolve));
const connection = (hostEpoch: string): ApiConnection => ({
  baseUrl: "http://127.0.0.1:9000", token: "fixture", hostEpoch, linuxPreview: true,
});
const ready = (hostEpoch: string) => ({ state: "ready", hostEpoch, port: 9000, error: null });
const restarting = { state: "restarting", hostEpoch: null, port: null, error: null };

function record() {
  const connections: (ApiConnection | undefined)[] = [];
  const statuses: BackendStatus[] = [];
  const errors: unknown[] = [];
  const observer = {
    connection: (value: ApiConnection | undefined) => { connections.push(value); },
    status: (value: BackendStatus) => { statuses.push(value); },
    error: (value: unknown) => { errors.push(value); },
  };
  return { observer, connections, statuses, errors };
}

test("desktop reads the current connection after subscribing, even if READY was missed", async () => {
  const subscribed = deferred<() => void>();
  const { observer, connections, statuses } = record();
  let isReady = false;
  let requests = 0;
  let stops = 0;
  const watching = watchDesktopBackend({
    subscribe: () => subscribed.promise,
    async read() {
      requests += 1;
      if (!isReady) throw new Error("Starting");
      return connection("boot");
    },
  }, observer);
  await listenTurn();
  assert.equal(requests, 0);
  isReady = true; // Host emitted READY but has no registered listener yet.
  subscribed.resolve(() => { stops += 1; });
  await listenTurn();
  assert.equal(requests, 1);
  assert.deepEqual(statuses, []);
  assert.deepEqual(connections, [connection("boot")]);
  watching.stop();
  watching.stop();
  assert.equal(stops, 1);
});

test("desktop uses the delivered READY without a duplicate snapshot and discards old epoch replies", async () => {
  const subscribed = deferred<() => void>();
  const { observer, connections, statuses, errors } = record();
  const previous = deferred<ApiConnection>();
  const current = deferred<ApiConnection>();
  const requests = [previous, current];
  let receive!: (status: unknown) => void;
  const watching = watchDesktopBackend({
    subscribe(callback) { receive = callback; return subscribed.promise; },
    read: () => requests.shift()!.promise,
  }, observer);
  receive(ready("old"));
  subscribed.resolve(() => undefined);
  await listenTurn();
  assert.equal(requests.length, 1);
  receive(restarting);
  receive(ready("new"));
  assert.equal(requests.length, 0);
  current.resolve(connection("new"));
  previous.resolve(connection("old"));
  await listenTurn();
  assert.deepEqual(statuses, [ready("old"), restarting, ready("new")]);
  assert.deepEqual(connections, [undefined, connection("new")]);
  assert.deepEqual(errors, [null, null]);
  watching.stop();
});

test("desktop unsubscribes on a late registration and ignores disposed callbacks", async () => {
  const subscribed = deferred<() => void>();
  const { observer, connections, statuses } = record();
  let receive!: (status: unknown) => void;
  let stops = 0;
  const watching = watchDesktopBackend({
    subscribe(callback) { receive = callback; return subscribed.promise; },
    async read() { assert.fail("A disposed bootstrap must not read"); },
  }, observer);
  watching.stop();
  receive(ready("boot"));
  subscribed.resolve(() => { stops += 1; });
  await listenTurn();
  assert.deepEqual(connections, []);
  assert.deepEqual(statuses, []);
  assert.equal(stops, 1);
});

test("desktop reads even if subscription is unavailable and keeps explicit retry", async () => {
  const { observer, connections, errors } = record();
  const notReady = new Error("Backend not yet ready");
  let requests = 0;
  const watching = watchDesktopBackend({
    async subscribe() { throw new Error("Events unavailable"); },
    async read() {
      requests += 1;
      if (requests === 1) throw notReady;
      return connection("later");
    },
  }, observer);
  await listenTurn();
  assert.deepEqual(connections, [undefined]);
  assert.deepEqual(errors, [null, notReady]);
  watching.refresh();
  await listenTurn();
  assert.deepEqual(connections, [undefined, connection("later")]);
  assert.deepEqual(errors, [null, notReady, null]);
  watching.stop();
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { setConnection, clearConnection } from "../src/api-connection";
import {
  DesktopProjectError,
  closeProject,
  listProjects,
  openProject,
} from "../src/desktop-projects";

function useConnection(): void {
  setConnection({
    baseUrl: "http://127.0.0.1:9000",
    token: "connection-token",
    hostEpoch: "epoch-1",
  });
}

test("listProjects reads the project catalog from the sidecar with the connection token", async (t) => {
  useConnection();
  const requests: Array<{ url: string; authorization: string | null }> = [];
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    requests.push({ url, authorization: new Headers(init?.headers).get("authorization") });
    return Response.json({ projects: [{ workspaceId: "ws-1", workspaceRoot: "/work/one" }] });
  });

  assert.deepEqual(await listProjects(), [{ workspaceId: "ws-1", workspaceRoot: "/work/one" }]);
  assert.deepEqual(requests, [
    { url: "http://127.0.0.1:9000/api/projects", authorization: "Bearer connection-token" },
  ]);
  clearConnection();
});

test("openProject posts the selected directory and returns its identity", async (t) => {
  useConnection();
  const requests: Array<{ url: string; method: string | undefined; body: string | undefined; contentType: string | null }> = [];
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    requests.push({
      url,
      method: init?.method,
      body: typeof init?.body === "string" ? init.body : undefined,
      contentType: headers.get("content-type"),
    });
    return Response.json({ workspaceId: "ws-2", workspaceRoot: "/work/two" });
  });

  assert.deepEqual(await openProject("/work/two"), { workspaceId: "ws-2", workspaceRoot: "/work/two" });
  assert.deepEqual(requests, [{
    url: "http://127.0.0.1:9000/api/projects",
    method: "POST",
    body: JSON.stringify({ directory: "/work/two" }),
    contentType: "application/json",
  }]);
  clearConnection();
});

test("closeProject deletes the encoded project identity", async (t) => {
  useConnection();
  const requests: Array<{ url: string; method: string | undefined }> = [];
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    requests.push({ url, method: init?.method });
    return new Response(null, { status: 204 });
  });

  await closeProject("ws 1");
  assert.deepEqual(requests, [{
    url: "http://127.0.0.1:9000/api/projects/ws%201",
    method: "DELETE",
  }]);
  clearConnection();
});

test("project failures surface the stable server error code", async (t) => {
  useConnection();
  t.mock.method(globalThis, "fetch", async () => Response.json({ error: "project_not_found" }, { status: 400 }));

  await assert.rejects(openProject("/missing"), (error: unknown) => {
    assert.ok(error instanceof DesktopProjectError);
    assert.equal(error.code, "project_not_found");
    return true;
  });
  clearConnection();
});

test("project responses carry isolated unreadable Goal diagnostics", async (t) => {
  useConnection();
  t.mock.method(globalThis, "fetch", async () => Response.json({
    projects: [{
      workspaceId: "ws-1",
      workspaceRoot: "/work/one",
      unreadableGoals: [{ goalId: "goal-1", category: "invalid_snapshot" }],
    }],
  }));

  assert.deepEqual(await listProjects(), [{
    workspaceId: "ws-1",
    workspaceRoot: "/work/one",
    unreadableGoals: [{ goalId: "goal-1", category: "invalid_snapshot" }],
  }]);
  clearConnection();
});

test("an unreadable Goal diagnosis is preserved on the open failure", async (t) => {
  useConnection();
  t.mock.method(globalThis, "fetch", async () => Response.json({
    error: "project_goal_unreadable",
    diagnosis: { goalId: "goal-1", category: "unsupported_version" },
  }, { status: 409 }));

  await assert.rejects(openProject("/work/one"), (error: unknown) => {
    assert.ok(error instanceof DesktopProjectError);
    assert.equal(error.code, "project_goal_unreadable");
    assert.deepEqual(error.diagnosis, { goalId: "goal-1", category: "unsupported_version" });
    return true;
  });
  clearConnection();
});

test("project responses are parsed once at the HTTP boundary", async (t) => {
  useConnection();
  t.mock.method(globalThis, "fetch", async () => Response.json({ projects: [{ workspaceId: "", workspaceRoot: "/work" }] }));

  await assert.rejects(listProjects(), (error: unknown) => {
    assert.ok(error instanceof DesktopProjectError);
    assert.equal(error.code, "invalid_project_response");
    return true;
  });
  clearConnection();
});

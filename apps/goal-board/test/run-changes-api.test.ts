import assert from "node:assert/strict";
import { test } from "node:test";
import { actOnRunArtifact, browserApi } from "../src/api";
import { clearConnection, selectWorkspace, setConnection } from "../src/api-connection";

const identity = { goalId: "saved", runId: "run", committedThroughSequence: 10 };

test("requests stay with the original project and reject mismatched Run, file or watermark", async t => {
  setConnection({ baseUrl: "http://localhost", token: "fixture", hostEpoch: "host" });
  t.after(clearConnection);
  selectWorkspace("other");
  const file = { ...identity, path: "a+ b/文.ts", before: null, after: "" };
  const list = { ...identity, status: "complete", reasons: [], files: [{ path: file.path, kind: "created" }] };
  let response: unknown = list;
  let url = new URL("http://localhost");
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    url = new URL(input);
    assert.equal(init.cache, "no-store");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer fixture");
    return Response.json(response);
  });
  const read = () => browserApi.runChanges("original", "saved", "run", 10);
  assert.deepEqual(await read(), list);
  assert.equal(url.pathname, "/api/projects/original/api/goals/saved/runs/run/changes");
  assert.equal(url.searchParams.get("through"), "10");
  response = { ...list, runId: "different" };
  await assert.rejects(read, /invalid_api_response/);
  const detail = () => browserApi.runChangeFile("original", "saved", "run", 10, file.path);
  response = file;
  assert.deepEqual(await detail(), file);
  assert.equal(url.searchParams.get("path"), file.path);
  for (const mismatch of [{ goalId: "other" }, { path: "other" }, { committedThroughSequence: 11 }]) {
    response = { ...file, ...mismatch };
    await assert.rejects(detail, /invalid_api_response/);
  }
});

test("Run artifact actions keep the menu's project, Run and file even when another project is selected", async t => {
  setConnection({ baseUrl: "http://localhost", token: "fixture", hostEpoch: "host" });
  t.after(clearConnection);
  selectWorkspace("other");
  let called = 0;
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    called++;
    assert.equal(new URL(input).pathname, "/api/projects/original/api/goals/saved/runs/run/artifacts/reveal");
    assert.equal(init.method, "POST");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer fixture");
    assert.deepEqual(JSON.parse(String(init.body)), { path: "docs/report.md" });
    return Response.json({ ok: true });
  });
  await actOnRunArtifact("original", "saved", "run", "docs/report.md", "reveal");
  assert.equal(called, 1);
});

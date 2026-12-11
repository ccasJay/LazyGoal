import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { createWorkspace } from "../support/workspace.mjs";
import { prepareScenario } from "./scenario.mjs";

const intent = "Harness project B goal";
const reply = "Project B replied immediately. Project B is done.";

async function fixtureWorkspace(t) {
  const artifacts = await mkdtemp(`${tmpdir()}/lg-scenario-test-`);
  t.after(() => rm(artifacts, { recursive: true, force: true }));
  const workspace = await createWorkspace(artifacts, { linkDependencies: false });
  t.after(() => rm(workspace.root, { recursive: true, force: true }));
  return workspace;
}

function fixtureActor(directory, { wrongOrigin = false, metricReady = true } = {}) {
  const sent = [], requests = [];
  let opened = false, selected = false, draft = "";
  const savedMessage = () => ({
    getClientRects: () => [1],
    textContent: reply,
  });
  const window = { __TAURI__: { core: { invoke: async name => {
    assert.equal(name, "backend_connection");
    return { baseUrl: wrongOrigin ? "https://example.invalid" : "http://127.0.0.1:9", accessToken: "fixture-never-log" };
  } } } };
  const browser = {
    async waitUntil(check) {
      for (let i = 0; i < 4; i++) if (await check()) return;
      throw Error("Condition did not become ready");
    },
    async $(selector) {
      let kind;
      if (selector.includes("Open project folder")) kind = "folder";
      else if (selector.includes("Goal intent")) kind = "draft";
      else if (selector.includes("[role=\"option\"]")) kind = "option";
      else if (selector.includes("Current model: harness-model")) kind = "selected";
      else if (selector.includes("Current model: ")) kind = "model";
      else if (selector.includes("Start Goal")) kind = "send";
      else assert.fail(selector);
      return {
        async isDisplayed() { return kind === "folder" ? !opened : opened && (kind !== "selected" || selected); },
        async isEnabled() { return kind !== "send" || selected && draft === intent; },
        async getAttribute() { return null; },
        async setValue(value) { assert.equal(kind, "draft"); draft = value; },
        async click() {
          if (kind === "folder") opened = true;
          else if (kind === "option") selected = true;
          else if (kind === "send") sent.push(draft);
          else assert.equal(kind, "model");
        },
      };
    },
    async execute(fn, ...args) { return fn(...args); },
  };
  const api = async (url, options) => {
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(options.headers.authorization, "Bearer fixture-never-log");
    assert.equal(options.redirect, "error");
    const path = url.pathname;
    requests.push([options.method, path]);
    if (path === "/api/settings" && options.method === "GET") {
      return Response.json({ ok: true, settings: { version: { sha256: "fixture", mtimeMs: 0 }, providers: [] } });
    }
    if (path === "/api/settings") {
      const patch = JSON.parse(options.body);
      assert.equal(patch.expected.sha256, "fixture");
      assert.deepEqual(patch.edits[0].path, ["providers", "openai-compatible", "harness-offline"]);
      assert.equal(patch.edits[0].value.baseUrl, "http://127.0.0.1:9/v1");
      return Response.json({ ok: true });
    }
    if (path === "/api/project-registry") return Response.json({
      projects: opened ? [{ projectId: "p1", state: "opened", mainFolderId: "f1", folders: [{ folderId: "f1", path: directory }] }] : [],
    });
    if (path === "/api/projects/p1/api/goals") return Response.json({
      goals: sent.map(intent => ({ goalId: "g1", intent, runStatus: "completed" })), unreadableCount: 0,
    });
    assert.equal(path, "/api/projects/p1/api/goals/g1");
    return Response.json({ goal: { runStatus: "completed", messages: [
      { role: "user", content: intent }, { role: "assistant", content: reply },
    ] } });
  };
  return {
    sent, requests,
    async call(name, args, timeout) {
      assert.equal(name, "exec");
      assert.equal(timeout, 75_000);
      assert.equal(args.history, false);
      const value = await runInNewContext(`(async () => { ${args.code} })()`, {
        URL, AbortSignal, browser, window, fetch: api,
        document: {
          querySelector: () => ({
            getClientRects: () => sent.length ? [1] : [],
            querySelector: () => metricReady ? null : { textContent: "Loading metrics…" },
          }),
          querySelectorAll: () => sent.map(savedMessage),
        },
      });
      return { data: { value } };
    },
  };
}

test("default startup performs no provider, project or Goal preparation", async () => {
  await prepareScenario(() => assert.fail("The empty scenario should not use a driver."), "empty");
  await assert.rejects(prepareScenario(() => assert.fail(), "https://example.invalid"), /Unknown offline UI scenario/);
});

test("prepared modes use the canonical registered folder even when the fixture path is an alias", async t => {
  const workspace = await fixtureWorkspace(t);
  // The chooser can return an alias, but the registry stores the canonical directory.
  const registeredDirectory = await realpath(workspace.projectB);
  const alias = join(workspace.root, "linked-project-b");
  await symlink(registeredDirectory, alias, "dir");
  assert.notEqual(alias, await realpath(alias));

  for (const scenario of ["project-ready", "goal-ready"]) {
    const actor = fixtureActor(registeredDirectory);
    await prepareScenario(actor.call, scenario, { ...workspace, projectB: alias });
    assert.deepEqual(actor.sent, scenario === "goal-ready" ? [intent] : []);
    assert.equal(actor.requests.filter(entry => entry[0] === "PATCH").length, 1);
    assert.equal(actor.requests.some(([, path]) => path.endsWith("/goals/g1")), scenario === "goal-ready");
  }
});

test("a ready-looking but incomplete window fails without replay, and non-loopback sidecar is rejected before fetch", async t => {
  const workspace = await fixtureWorkspace(t);
  const registeredDirectory = await realpath(workspace.projectB);
  const pending = fixtureActor(registeredDirectory, { metricReady: false });
  await assert.rejects(prepareScenario(pending.call, "goal-ready", workspace), /waiting for the saved Goal, reply and metrics/);
  assert.deepEqual(pending.sent, [intent]);

  const remote = fixtureActor(registeredDirectory, { wrongOrigin: true });
  const failure = await prepareScenario(remote.call, "project-ready", workspace).then(assert.fail, error => error.message);
  assert.match(failure, /saving the offline model/);
  assert.doesNotMatch(failure, /fixture-never-log|example\.invalid/);
  assert.deepEqual(remote.requests, []);
  assert.deepEqual(remote.sent, []);
});

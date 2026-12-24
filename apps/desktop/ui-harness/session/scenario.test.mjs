import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { createWorkspace } from "../support/workspace.mjs";
import { prepareScenario } from "./scenario.mjs";

async function fixtureWorkspace(t) {
  const artifacts = await mkdtemp(`${tmpdir()}/lg-scenario-test-`);
  t.after(() => rm(artifacts, { recursive: true, force: true }));
  const workspace = await createWorkspace(artifacts, { linkDependencies: false });
  t.after(() => rm(workspace.root, { recursive: true, force: true }));
  return workspace;
}

function fixtureActor(directory, { wrongOrigin = false, modelReady = true } = {}) {
  const requests = [], clicks = [];
  let registered = false, chooser = false, selected = false, connected = false;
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
      if (selector.includes("Open folder")) kind = "folder";
      else if (selector.includes('aria-label="Goal"')) kind = "draft";
      else if (selector.includes("Choose model")) kind = "choose";
      else if (selector.includes("Model connection")) kind = "connection";
      else if (selector.includes("Goal model")) kind = "model";
      else if (selector.includes("harness-offline / harness-model")) kind = "selected";
      else assert.fail(selector);
      return {
        async isDisplayed() {
          if (kind === "folder") return true;
          if (kind === "draft" || kind === "choose") return registered;
          if (kind === "connection") return chooser;
          if (kind === "model") return connected && modelReady;
          return selected;
        },
        async isEnabled() { return true; },
        async getAttribute() { return null; },
        async selectByAttribute(attribute, value) {
          assert.equal(attribute, "value");
          if (kind === "connection") { assert.equal(value,"harness-offline"); connected = true; }
          else { assert.equal(kind,"model"); assert.equal(value,"harness-model"); selected = true; }
        },
        async click() {
          clicks.push(kind);
          if (kind === "folder") registered = true;
          else if (kind === "choose") chooser = true;
          else assert.fail(kind);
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
      return Response.json({ settings: { version: { sha256: "fixture", mtimeMs: 0 }, providers: [] } });
    }
    if (path === "/api/settings") {
      const patch = JSON.parse(options.body);
      assert.equal(patch.expected.sha256, "fixture");
      assert.deepEqual(patch.edits[0].path, ["providers", "openai-compatible", "harness-offline"]);
      return Response.json({ ok: true });
    }
    if (path === "/api/project-registry") return Response.json({
      projects: registered ? [{ projectId: "p1", state: "opened", mainFolderId: "f1", folders: [{ folderId: "f1", path: directory }] }] : [],
    });
    assert.equal(path, "/api/projects/p1/assistant");
    return Response.json({ goals: [] });
  };
  return {
    clicks, requests,
    async call(name, args, timeout) {
      assert.equal(name, "exec");
      assert.equal(timeout, 75_000);
      assert.equal(args.history, false);
      const value = await runInNewContext(`(async () => { ${args.code} })()`, {
        URL, AbortSignal, browser, window, fetch: api,
      });
      return { data: { value } };
    },
  };
}

test("default startup performs no provider, project or Goal preparation", async () => {
  await prepareScenario(() => assert.fail("The empty scenario should not use a driver."), "empty");
  await assert.rejects(prepareScenario(() => assert.fail(), "https://example.invalid"), /Unknown UI scenario/);
});

test("prepared modes use the canonical registered folder even when the fixture path is an alias", async t => {
  const workspace = await fixtureWorkspace(t);
  // The chooser can return an alias, but the registry stores the canonical directory.
  const registeredDirectory = await realpath(workspace.projectB);
  const alias = join(workspace.root, "linked-project-b");
  await symlink(registeredDirectory, alias, "dir");
  assert.notEqual(alias, await realpath(alias));

  const actor = fixtureActor(registeredDirectory);
  await prepareScenario(actor.call, "project-ready", { ...workspace, projectB: alias });
  assert.deepEqual(actor.clicks, ["folder", "choose"]);
  assert.equal(actor.requests.filter(entry => entry[0] === "PATCH").length, 1);
  assert.ok(actor.requests.some(([, path]) => path === "/api/projects/p1/assistant"));
});

test("a ready-looking but incomplete window fails without replay, and non-loopback sidecar is rejected before fetch", async t => {
  const workspace = await fixtureWorkspace(t);
  const registeredDirectory = await realpath(workspace.projectB);
  const pending = fixtureActor(registeredDirectory, { modelReady: false });
  await assert.rejects(prepareScenario(pending.call, "project-ready", workspace), /selecting the model/);
  assert.deepEqual(pending.clicks, ["folder", "choose"]);

  const remote = fixtureActor(registeredDirectory, { wrongOrigin: true });
  const failure = await prepareScenario(remote.call, "project-ready", workspace).then(assert.fail, error => error.message);
  assert.match(failure, /saving the offline model/);
  assert.doesNotMatch(failure, /fixture-never-log|example\.invalid/);
  assert.deepEqual(remote.requests, []);
  assert.deepEqual(remote.clicks, []);
});

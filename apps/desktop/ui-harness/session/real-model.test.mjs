import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { prepareMistralSettings } from "./real-model.mjs";

test("copies only the selected Mistral connection into the isolated Home", async t => {
  const root = await mkdtemp(join(tmpdir(), "mistral-session-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = join(root, "source.json");
  const connection = { baseUrl: "https://api.mistral.ai/v1", apiKey: "test-key", models: [
    { id: "deepseek-v4-1-flash-1017", contextWindow: 128000 }, { id: "other", contextWindow: 1024 },
  ] };
  await writeFile(source, JSON.stringify({ providers: { "openai-compatible": { main: connection }, openai: { other: { apiKey: "other-key" } } } }));
  await prepareMistralSettings(root, source);
  const isolated = JSON.parse(await readFile(join(root, "settings.json"), "utf8"));
  assert.deepEqual(Object.keys(isolated.providers), ["openai-compatible"]);
  assert.deepEqual(isolated.providers["openai-compatible"].mistral.models, [connection.models[0]]);
  assert.equal(isolated.selection.model, "deepseek-v4-1-flash-1017");
  assert.equal((await stat(join(root, "settings.json"))).mode & 0o777, 0o600);
});

test("rejects an absent or ambiguous Mistral connection", async t => {
  const root = await mkdtemp(join(tmpdir(), "mistral-session-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = join(root, "source.json");
  const connection = { baseUrl: "https://api.mistral.ai/v1", apiKey: "test-key", models: [{ id: "deepseek-v4-1-flash-1017" }] };
  for (const providers of [{}, { "openai-compatible": { a: connection, b: connection } }]) {
    await writeFile(source, JSON.stringify({ providers }));
    await assert.rejects(prepareMistralSettings(root, source), /exactly one configured Mistral connection/);
  }
});

test("real-model preload permits only Mistral and loopback fetch without redirects", () => {
  const preload = fileURLToPath(new URL("../support/session-mistral.cjs", import.meta.url));
  const script = `
    globalThis.fetch = async (url, init) => ({ url: String(url), redirect: init.redirect });
    require(process.argv[1]);
    (async () => {
      const remote = await fetch('https://api.mistral.ai/v1/chat/completions');
      const local = await fetch('http://127.0.0.1:9/');
      let blocked = false;
      try { await fetch('https://example.com/'); } catch { blocked = true; }
      if (remote.redirect !== 'error' || local.redirect !== 'error' || !blocked) process.exitCode = 1;
    })();
  `;
  const result = spawnSync(process.execPath, ["-e", script, preload], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
});

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import scenarioModule from "../support/model-scenario.cjs";

const { STEER_ENDPOINT, STEER_MODEL, createSteerModelScenario } = scenarioModule;

async function fixture(t, options) {
  const directory = await mkdtemp(join(tmpdir(), "lazygoal-steer-model-test-"));
  const lifetime = new AbortController();
  t.after(async () => {
    lifetime.abort();
    await rm(directory, { recursive: true, force: true });
  });
  const evidenceDirectory = join(directory, "evidence");
  await mkdir(evidenceDirectory);
  const goal = {
    model: STEER_MODEL,
    evidenceDirectory,
    intent: "Write the summary.",
    title: "Work summary",
    partial: "Starting a draft.",
    rest: " This response yields to the queued instruction.",
    steerText: "Preserve the exported API.",
    steerResponse: "The revised summary preserves the exported API.",
    startMarker: join(directory, "start"),
    releaseMarker: join(directory, "release"),
  };
  const model = createSteerModelScenario(goal, options);
  const send = (body, init = {}, url = STEER_ENDPOINT) =>
    model.respond(url, { method: "POST", signal: lifetime.signal, ...init }, body);
  const user = content => ({ role: "user", content });
  const working = latest => user(JSON.stringify({
    phase: "executing", execution: {},
    ...(latest === undefined ? {} : { latestSteer: { content: latest } }),
  }));
  const common = { model: STEER_MODEL, stream: true, tools: [{ type: "function", function: { name: "read_file" } }] };
  const title = { model: STEER_MODEL, messages: [user(goal.intent)] };
  const section = user("[Dynamic section: fixture-context; source: runtime]\nFixture metadata is not a conversation turn.");
  const initial = { ...common, messages: [user(goal.intent), section, working()] };
  const continuation = { ...common, messages: [user(goal.intent), user(goal.steerText), section, working(goal.steerText)] };
  return { goal, model, send, title, initial, continuation, user, working, signal: lifetime.signal };
}

async function drain(reader) {
  const decoder = new TextDecoder();
  let text = "";
  while (true) {
    const frame = await reader.read();
    if (frame.done) return text;
    text += decoder.decode(frame.value, { stream: true });
  }
}

async function finishInitial(f) {
  assert.equal(f.send(f.title).status, 200);
  const response = f.send(f.initial);
  assert.equal(response.status, 200);
  await writeFile(f.goal.startMarker, "");
  await writeFile(f.goal.releaseMarker, "");
  return response.text();
}

test("the Sidecar and Worker share a distinct JSON title and one ordered pair of SSE responses", async t => {
  const f = await fixture(t);
  const title = f.send(f.title);
  assert.match(title.headers.get("content-type"), /^application\/json/);
  assert.notEqual(f.goal.title, f.goal.intent);
  assert.deepEqual((await title.json()).choices, [
    { index: 0, message: { role: "assistant", content: f.goal.title }, finish_reason: "stop" },
  ]);
  const worker = createSteerModelScenario(f.goal);
  const response = worker.respond(STEER_ENDPOINT, { method: "POST", signal: f.signal }, f.initial);
  assert.equal(response.headers.get("content-type"), "text/event-stream");
  assert.equal(worker.accepted("initial"), true);
  assert.equal(worker.outcome("initial"), undefined);
  const reader = response.body.getReader();
  await writeFile(f.goal.startMarker, "");
  const first = new TextDecoder().decode((await reader.read()).value);
  assert.ok(first.includes(f.goal.partial));
  assert.ok(!first.includes(f.goal.rest));
  assert.ok(!first.includes("[DONE]"));
  assert.equal(worker.outcome("initial"), undefined);
  await writeFile(f.goal.releaseMarker, "");
  assert.ok((await drain(reader)).includes(f.goal.rest));
  assert.equal(worker.outcome("initial"), "sent");
  const final = f.send(f.continuation);
  assert.match(await final.text(), /"finish_reason":"stop"[^\n]*\n\ndata: \[DONE\]\n\n$/);
  f.model.assertComplete();
  assert.deepEqual((await readdir(f.goal.evidenceDirectory)).sort(), [
    "continuation.outcome", "continuation.request", "initial.outcome", "initial.request", "title.outcome", "title.request",
  ]);
});

test("a missing continuation is a specific failure, not a successful first reply", async t => {
  const f = await fixture(t);
  await finishInitial(f);
  assert.throws(f.model.assertComplete, /continuation: missing-request-or-completion/);
});

test("an extra call is rejected even after all three steps had passed", async t => {
  const f = await fixture(t);
  await finishInitial(f);
  assert.equal(f.send(f.continuation).status, 200);
  f.model.assertComplete();
  assert.equal(f.send(f.continuation).status, 500);
  assert.throws(f.model.assertComplete, /unexpected-call-after-end/);
});

test("a resumed call cannot skip the unreleased first response", async t => {
  const f = await fixture(t);
  f.send(f.title);
  const held = f.send(f.initial);
  try {
    assert.equal(f.send(f.continuation).status, 500);
    assert.equal(f.model.accepted("continuation"), false);
    assert.throws(f.model.assertComplete, /initial: unexpected-request/);
  } finally { await held.body.cancel(); }
});

test("another Worker cannot claim an in-flight step", async t => {
  const f = await fixture(t);
  f.send(f.title);
  const held = f.send(f.initial);
  try {
    const anotherWorker = createSteerModelScenario(f.goal);
    assert.equal(anotherWorker.respond(STEER_ENDPOINT, { method: "POST" }, f.initial).status, 500);
    assert.throws(f.model.assertComplete, /duplicate-in-flight-call/);
  } finally { await held.body.cancel(); }
});

for (const [name, messages] of [
  ["older turn", f => [
    f.user(f.goal.steerText), f.user("Current instruction is different."), f.working(f.goal.steerText),
  ]],
  ["assistant quote", f => [
    f.user(f.goal.intent), { role: "assistant", content: f.goal.steerText }, f.working(f.goal.steerText),
  ]],
  ["wrong current working context", f => [
    f.user(f.goal.steerText), f.working("Different instruction."),
  ]],
]) {
  test(`a continuation with the expected words in the ${name} fails closed`, async t => {
    const f = await fixture(t);
    await finishInitial(f);
    const response = f.send({ ...f.continuation, messages: messages(f) });
    assert.equal(response.status, 500);
    assert.equal(f.model.accepted("continuation"), false);
    assert.equal(await readFile(join(f.goal.evidenceDirectory, "failure"), "utf8"),
      "Offline model fixture: continuation: unexpected-request");
  });
}

for (const [name, mutate] of [
  ["wrong model", (f) => ({ ...f.title, model: "wrong-model" })],
  ["streaming title", (f) => ({ ...f.title, stream: true })],
]) {
  test(`${name} cannot consume the naming call`, async t => {
    const f = await fixture(t);
    const body = mutate(f);
    assert.equal(f.model.owns(body), true);
    assert.equal(f.send(body).status, 500);
    assert.equal(f.model.accepted("title"), false);
  });
}

test("a non-loopback provider request is rejected inside the fixture", async t => {
  const f = await fixture(t);
  assert.equal(f.model.owns(f.title), true);
  assert.equal(f.send(f.title, {}, "https://example.invalid/v1/chat/completions").status, 500);
  assert.equal(f.model.accepted("title"), false);
  assert.throws(f.model.assertComplete, /unexpected-model-endpoint/);
});

test("abort after a partial chunk never delivers the delayed terminal frames", async t => {
  const f = await fixture(t);
  f.send(f.title);
  const abort = new AbortController();
  const reader = f.send(f.initial, { signal: abort.signal }).body.getReader();
  await writeFile(f.goal.startMarker, "");
  const first = new TextDecoder().decode((await reader.read()).value);
  assert.ok(first.includes(f.goal.partial));
  abort.abort();
  await writeFile(f.goal.releaseMarker, "");
  await assert.rejects(reader.read(), /stream aborted/);
  assert.equal(f.model.outcome("initial"), "aborted");
  assert.equal(f.send(f.continuation).status, 500);
  assert.equal(f.model.outcome("continuation"), undefined);
  assert.throws(f.model.assertComplete, /initial: aborted/);
});

test("reader cancellation and a missing release both settle the fixture as failures", async t => {
  const cancelled = await fixture(t);
  cancelled.send(cancelled.title);
  const reader = cancelled.send(cancelled.initial).body.getReader();
  await reader.cancel();
  assert.equal(cancelled.model.outcome("initial"), "aborted");
  assert.throws(cancelled.model.assertComplete, /initial: aborted/);

  const stalled = await fixture(t, { waitMs: 70 });
  stalled.send(stalled.title);
  await assert.rejects(stalled.send(stalled.initial).text(), /was not released/);
  assert.equal(stalled.model.outcome("initial"), "deadline");
  assert.throws(stalled.model.assertComplete, /initial: deadline/);
});

test("the installed preload never forwards the scoped model and still serves unrelated fixtures", async t => {
  const f = await fixture(t);
  const scenarioPath = join(f.goal.evidenceDirectory, "scenario.json");
  await writeFile(scenarioPath, JSON.stringify({ goals: [f.goal, {
    intent: "Other fixture", partial: "Other reply.", rest: "", summary: "Other",
  }] }));
  const script = `
    const assert = require("node:assert/strict");
    let forwarded = 0;
    globalThis.fetch = () => { forwarded++; throw Error("The test must never delegate to the network."); };
    require(process.argv[1]);
    const title = JSON.parse(process.argv[2]);
    (async () => {
      const blocked = await fetch("https://example.invalid/v1/chat/completions", {
        method: "POST", body: JSON.stringify(title),
      });
      assert.equal(blocked.status, 500);
      assert.equal(forwarded, 0);
      const legacy = await fetch(process.argv[3], {
        method: "POST", body: JSON.stringify({ model: "harness-model", stream: true,
          messages: [{ role: "user", content: "Other fixture" }], tools: [{ function: { name: "run" } }],
        }),
      });
      assert.equal(legacy.status, 200);
      assert.match(await legacy.text(), /Other reply/);
      assert.equal(forwarded, 0);
    })().catch(error => { console.error(error); process.exitCode = 1; });
  `;
  await promisify(execFile)(process.execPath, ["-e", script,
    fileURLToPath(new URL("../support/scripted-stream.cjs", import.meta.url)), JSON.stringify(f.title), STEER_ENDPOINT,
  ], { env: { UI_HARNESS_SCENARIO: scenarioPath }, timeout: 5000 });
  assert.equal(f.model.accepted("title"), false);
  assert.throws(f.model.assertComplete, /unexpected-model-endpoint/);
});

import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  boardReconnectCommand, installBoardReconnectProbe, reconnectDiagnostics, validateReconnectFinal, validateReconnectGap,
} from "../support/board-reconnect.mjs";
import modelScenario from "../support/model-scenario.cjs";
import { waitFor } from "../support/processes.mjs";

const parts = ["Amber starts.", " Cobalt continues.", " Indigo resumes.", " Violet follows.", " Jade finishes."];
const expected = parts.join("");
const waitForFact = (predicate, message) => waitFor(predicate, { timeoutMs: 3_000, intervalMs: 10, message });

test("one reconnect model call emits five released SSE frames with one terminal sequence", async t => {
  const root = await mkdtemp(join(tmpdir(), "lazygoal-reconnect-fixture-"));
  const abort = new AbortController();
  t.after(async () => { abort.abort(); await rm(root, { recursive: true, force: true }); });
  const fixture = {
    evidenceDirectory: root, intent: "Continue when Board returns.", title: "Reconnect Board",
    frames: parts.map((text, index) => ({ text, release: join(root, String(index)) })),
  };
  const { createReconnectModelScenario, MODEL_ENDPOINT, RECONNECT_MODEL } = modelScenario;
  const model = createReconnectModelScenario(fixture, { waitMs: 3_000 });
  const send = body => model.respond(MODEL_ENDPOINT, { method: "POST", signal: abort.signal }, body);
  const user = content => ({ role: "user", content });
  const naming = await send({ model: RECONNECT_MODEL, messages: [user(fixture.intent)] }).json();
  assert.equal(naming.choices[0].message.content, fixture.title);
  const body = { model: RECONNECT_MODEL, stream: true,
    messages: [user(fixture.intent), user(JSON.stringify({ phase: "executing", execution: {} }))],
    tools: [{ type: "function", function: { name: "read_file" } }] };
  const reader = send(body).body.getReader();
  const decoder = new TextDecoder();
  for (const [index, part] of fixture.frames.entries()) {
    assert.equal(model.outcome("stream"), undefined);
    await writeFile(part.release, "");
    const value = decoder.decode((await reader.read()).value);
    assert.ok(value.includes(part.text));
    assert.equal(value.includes("data: [DONE]"), index === parts.length - 1);
  }
  assert.equal((await reader.read()).done, true);
  model.assertComplete();
  assert.equal(send(body).status, 500, "reconnection must not cause a second model call");
  assert.throws(model.assertComplete, /unexpected-call-after-end/);
});

async function reconnectPage(t) {
  const clients = new Set();
  const openings = [];
  const server = createServer((req, res) => {
    if (!req.url.endsWith("/events")) { res.end("still online"); return; }
    if (req.url !== "/api/projects/demo/api/goals/new/events") {
      res.writeHead(200, { "content-type": "text/plain" }).end("unrelated SSE route");
      return;
    }
    assert.equal(req.headers.accept, "text/event-stream");
    openings.push(req.url);
    clients.add(res);
    res.on("close", () => clients.delete(res));
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.write("data: " + JSON.stringify({ type: "state_sync", goalId: "new", state: { runId: "r1", runStatus: "running" } }) + "\r\n\r\n");
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + server.address().port;
  const fetchBefore = (...args) => fetch(...args);
  let now = 100;
  let onChange;
  let surface = "generating";
  const message = { innerText: parts[0], getClientRects: () => [{}], clientWidth: 600, scrollWidth: 600 };
  const run = {
    dataset: { runId: "r1" },
    querySelectorAll(selector) {
      if (selector.includes("timeline-output-excerpt")) return surface === "progress" ? [message] : [];
      if (selector.includes(":not(.transient-message)")) return surface === "answer" ? [message] : [];
      return surface === "generating" ? [message] : [];
    },
  };
  globalThis.window = { fetch: fetchBefore, location: { href: origin }, performance: { now: () => now }, setTimeout, clearTimeout };
  globalThis.document = {
    querySelector: () => null,
    querySelectorAll: selector => selector.includes("[data-run-id]") ? [run] : [],
  };
  globalThis.MutationObserver = class {
    constructor(callback) { onChange = callback; }
    observe() {}
    disconnect() { onChange = undefined; }
  };
  const upstream = new AbortController();
  t.after(async () => {
    upstream.abort();
    await boardReconnectCommand({ kind: "restore" });
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.MutationObserver;
  });

  installBoardReconnectProbe("demo");
  const endpoint = origin + "/api/projects/demo/api/goals/new/events";
  const get = () => window.fetch(endpoint, { headers: { accept: "text/event-stream" }, signal: upstream.signal });
  const command = (kind, additional) => boardReconnectCommand({ kind, id: "new", ...additional });
  const board = (await get()).body.getReader();
  assert.equal((await board.read()).done, false);
  await command("watch", { fullText: expected });
  await waitForFact(async () => (await command("read")).witness.status === "running", "witness did not sync");

  await command("cut");
  await assert.rejects(board.read(), { name: "AbortError" });
  await waitForFact(() => clients.size === 1, "the old HTTP response was not closed at the server");
  await assert.rejects(get(), /disconnected only this Board subscription/);
  assert.equal(openings.length, 2, "the blocked Board request must not reach the server");
  assert.equal(await (await window.fetch(origin + "/api/health")).text(), "still online");
  const other = origin + "/api/projects/unrelated/api/goals/new/events";
  assert.equal(await (await window.fetch(other, { headers: { accept: "text/event-stream" } })).text(), "unrelated SSE route");

  const [witness] = clients;
  witness.write("event: update\n");
  witness.write("data: " + JSON.stringify({ type: "activity", goalId: "new", runId: "r1",
    activity: { kind: "assistant_text_delta", sourceKey: "original-source", startOffset: 0, text: parts[0] } }) + "\n\n");
  await waitForFact(async () => (await command("read")).witness.text === parts[0], "witness lost the frame");
  const gap = await command("read");
  assert.equal(gap.opened, 1);
  assert.equal(gap.active, 0);
  assert.equal(gap.blocked, 1);

  await command("allow");
  const relink = (await get()).body.getReader();
  assert.equal((await relink.read()).done, false);
  assert.equal((await command("read")).opened, 2);
  assert.equal(openings.length, 3, "same endpoint opens anew without touching the witness");
  return {
    command,
    render(at, text, location = "generating") {
      now = at;
      message.innerText = text;
      surface = location;
      onChange?.();
    },
    async restore() {
      await command("restore");
      assert.equal(onChange, undefined);
      assert.equal(window.fetch, fetchBefore);
      await assert.rejects(relink.read(), { name: "AbortError" });
    },
  };
}

for (const [phase, firstSeen, surface, frames] of [
  ["at-link", 100, "generating", ["generating", "generating"]],
  ["before-next-frame", 125, "progress", [null, "progress"]],
  ["after-next-frame", 200, "progress", ["progress", "generating"]],
  ["after-final-release", 300, "answer", [null, null]],
]) {
  test(`reconnect tracks first visibility and separates streamed text from final output (${phase})`, async t => {
    const { command, render, restore } = await reconnectPage(t);
    const prefix = parts.slice(0, 2).join("");
    if (phase === "at-link") render(100, prefix);
    await command("linked", { middle: parts[1].trim() });
    if (phase === "before-next-frame") render(125, prefix, "progress");
    await command("release-next", { next: parts[2].trim() });
    if (frames[0]) render(200, prefix + parts[2], frames[0]);
    await command("release-next", { next: parts[3].trim() });
    if (frames[1]) render(250, prefix + parts[2] + parts[3], frames[1]);
    await command("release-final");
    render(300, expected, "answer");
    await command("terminal");
    const observation = await command("read");
    assert.equal(observation.middleVisibleAt, firstSeen);
    assert.equal(observation.middleVisibility, phase);
    assert.equal(observation.middleSurface, surface);
    assert.deepEqual(observation.postLinkFrames.map(frame => frame.visibleAt), [frames[0] && 200, frames[1] && 250]);
    const sample = reconnectDiagnostics({ evidence: observation, mode: "test" });
    assert.equal(sample.time.linkedToMiddle, firstSeen - observation.linkedAt);
    assert.deepEqual(sample.board.postLinkFrames, frames);
    assert.equal(sample.board.streamingAfterLink, frames.every(Boolean));
    await restore();
  });
}

test("a final green status is insufficient when the wire lost, repeated or reordered a segment", () => {
  const observation = {
    witness: { runId: "r1", status: "completed", result: null, text: expected, tools: 0 },
    runIds: ["r1"], partial: [], answers: [expected], rendered: expected, status: "Finished", stopVisible: false, continuationReady: true,
  };
  const snapshot = { state: { run: { id: "r1", status: "completed" }, completedRuns: [],
    messages: [{ role: "assistant", purpose: "answer", runId: "r1", content: expected }] } };
  validateReconnectFinal(observation, snapshot, "r1", parts);
  const tail = parts.slice(2).join("");
  for (const text of [parts[0] + tail, expected + parts[1], parts[1] + parts[0] + tail]) {
    assert.throws(() => validateReconnectFinal({ ...observation, witness: { ...observation.witness, text } },
      snapshot, "r1", parts), /wire text must be complete and ordered/);
  }
  assert.throws(() => validateReconnectFinal({ ...observation, witness: { ...observation.witness, tools: 1 } },
    snapshot, "r1", parts));
  assert.throws(() => validateReconnectFinal({ ...observation, runIds: ["r1", "r2"] }, snapshot, "r1", parts));
  assert.throws(() => validateReconnectFinal({ ...observation, stopVisible: true }, snapshot, "r1", parts));
  assert.throws(() => validateReconnectFinal({ ...observation, rendered: parts[0] + " " + expected },
    snapshot, "r1", parts), /once and in order/);
  assert.throws(() => validateReconnectFinal(observation, { state: { ...snapshot.state,
    messages: [...snapshot.state.messages, ...snapshot.state.messages] } }, "r1", parts));
});

test("naturally reaching a middle chunk cannot substitute for disconnecting the Board", () => {
  const prefix = parts.slice(0, 2).join("");
  const evidence = {
    cutAt: 10, active: 0, blocked: 1, opened: 1, openedBeforeCut: 1, connection: "reconnecting",
    witness: { runId: "r1", status: "running", result: null, tools: 0, text: prefix },
    partial: [parts[0]], answers: [], rendered: parts[0],
  };
  validateReconnectGap(evidence, "r1", parts[0], prefix);
  assert.throws(() => validateReconnectGap({ ...evidence, active: 1 }, "r1", parts[0], prefix), /real Board subscription/);
  assert.throws(() => validateReconnectGap({ ...evidence, blocked: 0 }, "r1", parts[0], prefix), /real Board subscription/);
  assert.throws(() => validateReconnectGap({ ...evidence, witness: { ...evidence.witness, text: parts[0] } },
    "r1", parts[0], prefix), /distinct middle frame/);
  assert.throws(() => validateReconnectGap({ ...evidence, rendered: prefix }, "r1", parts[0], prefix), /disconnected Board/);
});

test("recovery diagnostics keep unit, reference, and unsupported heap explicit", () => {
  const evidence = { cutAt: 100, releasedAt: 240, linkedAt: 400, openedBeforeCut: 1, opened: 2,
    blocked: 1, witness: { tools: 0 }, middleVisibleAt: 650, middleVisibility: "after-final-release",
    middleSurface: "answer", postLinkFrames: [{ surface: null }, { surface: null }] };
  const noHeap = reconnectDiagnostics({ mode: "test",
    evidence: { ...evidence, memory: { beforeCut: null } } });
  assert.equal(noHeap.rendererHeap.status, "unsupported");
  assert.deepEqual(noHeap.time, {
    source: "browser performance.now()", unit: "ms", cutToAllow: 140, allowToLinked: 160, cutToLinked: 300, linkedToMiddle: 250,
  });
  assert.equal(noHeap.board.streamingAfterLink, false);
  const heap = reconnectDiagnostics({ mode: "test",
    evidence: { ...evidence, memory: { beforeCut: 1000, duringGap: 1100, afterLink: 1050, afterTerminal: 990 } } });
  assert.deepEqual(heap.rendererHeap.absolute, { beforeCut: 1000, duringGap: 1100, afterLink: 1050, afterTerminal: 990 });
  assert.deepEqual(heap.rendererHeap.deltaFromBeforeCut, { duringGap: 100, afterLink: 50, afterTerminal: -10 });
  assert.equal(heap.rendererHeap.unit, "bytes");
});

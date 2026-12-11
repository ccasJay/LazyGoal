import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { appendFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { PNG } from "pngjs";
import { parse } from "./commands.mjs";
import { collectCommand } from "./evidence.mjs";

const png = new PNG({ width: 4, height: 3 });
png.data.fill(127);
const image = PNG.sync.write(png);
const snapshot = 'button "Explore" [ref=e8]';
const readJson = async file => JSON.parse(await readFile(file, "utf8"));

async function fixture(t, control = {}) {
  const artifacts = await mkdtemp(join(tmpdir(), "lg-timeline-test-"));
  t.after(() => rm(artifacts, { recursive: true, force: true }));
  await writeFile(join(artifacts, "session.json"), JSON.stringify({
    id: "synthetic", target: "fixture", head: "test", dirty: false, artifacts,
  }));
  await writeFile(join(artifacts, ".control.json"), JSON.stringify({ sessionId: "test", ...control }));
  const timeline = join(artifacts, "timeline.jsonl");
  return {
    artifacts, timeline,
    run: (argv, sendAction = defaultActor) => collectCommand(parse(argv), artifacts, { sendAction }),
    rows: async (file = timeline) => (await readFile(file, "utf8")).trimEnd().split("\n").map(JSON.parse),
    manifest: row => readJson(join(artifacts, row.manifest)),
  };
}

async function defaultActor(name, args) {
  if (name === "screenshot") await writeFile(args.path, image);
  return { text: snapshot };
}

async function server(t, respond) {
  const driver = createServer(respond);
  driver.listen(0, "127.0.0.1");
  await once(driver, "listening");
  t.after(() => {
    driver.closeAllConnections();
    return new Promise(resolve => driver.close(resolve));
  });
  return { port: driver.address().port };
}

function frame(response) {
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ value: image.toString("base64") }));
}

const states = rows => rows.map(row => [row.seq, row.phase, row.actionStatus, row.evidenceStatus]);

test("one session orders evidence commands and resolves relative paths; snapshot alone is not a step", async t => {
  const driver = await server(t, (_request, response) => frame(response));
  const f = await fixture(t, driver);
  const observed = await f.run(["observe"]);
  assert.equal(observed.timeline, f.timeline);
  await f.run(["snapshot"]);
  await f.run(["click", "e8"]);
  await f.run(["capture", "--frames", "2", "--interval-ms", "100", "--", "drag", "e8", "e9"]);
  let resizeCalls = 0;
  await f.run(["resize", "820", "680"], async (name, args) => name !== "exec" ? defaultActor(name, args)
    : ++resizeCalls === 1 ? {}
      : { data: { value: { outer: { width: 820, height: 680 }, viewport: { width: 820, height: 650, devicePixelRatio: 1 }, stable: true } } });
  assert.equal(resizeCalls, 2);
  const rows = await f.rows();
  assert.deepEqual(states(rows), [
    [1, "begin", "none", "pending"], [1, "end", "none", "complete"],
    [2, "begin", "not-issued", "pending"], [2, "issuing", "unknown", "pending"], [2, "end", "ok", "complete"],
    [3, "begin", "not-issued", "pending"], [3, "issuing", "unknown", "pending"], [3, "end", "ok", "complete"],
    [4, "begin", "not-issued", "pending"], [4, "issuing", "unknown", "pending"], [4, "end", "ok", "complete"],
  ]);
  assert.deepEqual(rows.filter(r => r.phase === "begin").map(r => [r.command, r.action ?? null]), [
    ["observe", null], ["act", { name: "click", target: "e8" }],
    ["capture", { name: "drag", from: "e8", to: "e9" }], ["resize", { name: "resize" }],
  ]);
  for (const row of rows) {
    assert.equal(new Date(row.at).toISOString(), row.at);
    assert.match(row.manifest, /^(observe|act|capture)-\w+\/manifest\.json$/);
    assert.equal(row.manifest, rows.find(r => r.seq === row.seq).manifest);
    assert.equal((await f.manifest(row)).status, "complete");
  }
  assert.equal((await f.manifest(rows.at(-1))).window.viewport.height, 650);
  assert.equal((await f.manifest(rows.find(r => r.seq === 3))).frames.length, 2);
});

test("a competing command cannot add an ordinal or send while the existing action owns the lease", async t => {
  const f = await fixture(t);
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  const acting = f.run(["click", "e8"], async (name, args) => {
    if (name === "click") { started.resolve(); await release.promise; }
    return defaultActor(name, args);
  });
  try {
    await Promise.race([started.promise, acting]);
    await assert.rejects(f.run(["observe"], () => assert.fail("A rejected command must not reach WDIO")), /Already reserved/);
    assert.deepEqual((await f.rows()).map(r => r.phase), ["begin", "issuing"]);
  } finally { release.resolve(); await acting; }
  await f.run(["observe"]);
  assert.deepEqual((await f.rows()).map(r => r.seq), [1, 1, 1, 2, 2]);
});

test("baseline failure is unsent; intermediate failure keeps validated frames and a confirmed action", async t => {
  let requests = 0, clicks = 0;
  const driver = await server(t, (_request, response) => {
    if (++requests === 2) frame(response);
    else response.writeHead(500).end("synthetic-driver-input");
  });
  const f = await fixture(t, driver);
  const argv = ["capture", "--frames", "3", "--interval-ms", "100", "--", "click", "e8"];
  const send = async () => { clicks++; };
  await assert.rejects(f.run(argv, send), /screenshot[\s\S]+The action was not sent/);
  assert.equal(clicks, 0);
  await assert.rejects(f.run(argv, send), /screenshot[\s\S]+Observe before deciding/);
  assert.equal(clicks, 1);
  const rows = await f.rows();
  assert.deepEqual(states(rows), [
    [1, "begin", "not-issued", "pending"], [1, "end", "not-issued", "failed"],
    [2, "begin", "not-issued", "pending"], [2, "issuing", "unknown", "pending"], [2, "end", "ok", "partial"],
  ]);
  assert.equal((await f.manifest(rows[1])).frames.length, 0);
  const manifest = await f.manifest(rows.at(-1));
  assert.equal(manifest.status, "incomplete");
  assert.deepEqual(manifest.frames.map(f => f.phase), ["before"]);
  assert.doesNotMatch(manifest.error, /synthetic-driver-input/);
});

test("a known rejection, a lost reply and a lost snapshot have different outcomes; input is absent from index and manifest", async t => {
  const f = await fixture(t);
  const sentinel = "SYNTHETIC-TYPED-FORM-CONTENTS";
  await assert.rejects(f.run(["fill", "e8", sentinel], (name, args) => name === "exec"
    ? { data: { value: "not-editable" } } : defaultActor(name, args)), /not a visible, editable textarea/);
  let effects = 0;
  await assert.rejects(f.run(["fill", "e8", sentinel], (name, args) => {
    if (name === "exec") return { data: { value: "other-control" } };
    if (name === "fill") { effects++; throw Object.assign(Error(sentinel), { code: "TIMEOUT" }); }
    if (name === "snapshot") return { text: sentinel };
    return defaultActor(name, args);
  }), error => {
    assert.match(error.message, /did not confirm the fill action[\s\S]+Observe before deciding/);
    assert.doesNotMatch(error.message, new RegExp(sentinel));
    return true;
  });
  assert.equal(effects, 1);
  await assert.rejects(f.run(["press", "Shift+9"], (name, args) => {
    if (name === "snapshot") throw Error(sentinel);
    return defaultActor(name, args);
  }), error => {
    assert.match(error.message, /Could not read the WDIO control snapshot/);
    assert.doesNotMatch(error.message, new RegExp(sentinel));
    return true;
  });
  const rows = await f.rows();
  const ends = rows.filter(r => r.phase === "end");
  assert.deepEqual(states(ends), [
    [1, "end", "rejected", "complete"], [2, "end", "unknown", "complete"], [3, "end", "ok", "partial"],
  ]);
  assert.deepEqual(ends[2].action, { name: "press" });
  const redacted = new RegExp(sentinel + "|Shift\\+9");
  assert.doesNotMatch(await readFile(f.timeline, "utf8"), redacted);
  for (const row of ends) {
    assert.doesNotMatch(await readFile(join(f.artifacts, row.manifest), "utf8"), redacted);
  }
  assert.match(await readFile(join(f.artifacts, ends[1].manifest, "../snapshot.txt"), "utf8"), new RegExp(sentinel));
});

test("a failed issuing append sends nothing; a failed end append never replays the completed action", async t => {
  const breakAppend = async f => {
    await rename(f.timeline, f.timeline + ".before-fault");
    await mkdir(f.timeline);
  };
  let capture;
  const driver = await server(t, async (_request, response) => {
    await breakAppend(capture);
    frame(response);
  });
  capture = await fixture(t, driver);
  await assert.rejects(capture.run(["capture", "--frames", "2", "--", "click", "e8"],
    () => assert.fail("A durable issuing marker is required before dispatch")), /timeline \(issuing\)[\s\S]+The action was not sent/);
  const before = await capture.rows(capture.timeline + ".before-fault");
  assert.deepEqual(states(before), [[1, "begin", "not-issued", "pending"]]);
  const unsent = await capture.manifest(before[0]);
  assert.equal(unsent.action.status, "not-issued");
  assert.equal(unsent.evidenceStatus, "partial");

  const act = await fixture(t);
  let clicks = 0;
  await assert.rejects(act.run(["click", "e8"], async (name, args) => {
    if (name === "click") clicks++;
    if (name === "snapshot") await breakAppend(act);
    return defaultActor(name, args);
  }), /timeline \(end\)[\s\S]+Observe before deciding/);
  assert.equal(clicks, 1);
  const after = await act.rows(act.timeline + ".before-fault");
  assert.deepEqual(states(after), [[1, "begin", "not-issued", "pending"], [1, "issuing", "unknown", "pending"]]);
  assert.equal((await act.manifest(after[0])).status, "complete");
});

test("if the final manifest cannot be written, the atomic provisional manifest and prior timeline remain readable", async t => {
  const f = await fixture(t);
  await assert.rejects(f.run(["click", "e8"], async (name, args) => {
    if (name === "snapshot") {
      const row = (await f.rows())[0];
      await mkdir(join(f.artifacts, row.manifest + ".tmp"));
    }
    return defaultActor(name, args);
  }), /Could not write the evidence manifest/);
  const rows = await f.rows();
  assert.deepEqual(rows.map(r => r.phase), ["begin", "issuing"]);
  const provision = await f.manifest(rows[0]);
  assert.equal(provision.status, "incomplete");
  assert.equal(provision.action.status, undefined);
  assert.deepEqual(provision.frames, []);
  assert.deepEqual(await readFile(join(f.artifacts, rows[0].manifest, "../frame-001.png")), image);
});

test("a torn tail does not overwrite earlier rows or allow another action; snapshot stays available", async t => {
  const f = await fixture(t);
  await f.run(["observe"]);
  await appendFile(f.timeline, '{"incomplete":');
  const before = await readFile(f.timeline);
  await assert.rejects(f.run(["click", "e8"], () => assert.fail("Do not dispatch with a torn journal")),
    /Incomplete or invalid timeline record/);
  assert.equal((await f.run(["snapshot"])).snapshot, snapshot);
  assert.deepEqual(await readFile(f.timeline), before);
  assert.deepEqual(before.toString().split("\n").slice(0, -1).map(r => JSON.parse(r).phase), ["begin", "end"]);
});

test("unclean client exit before or after dispatch leaves distinct recoverable markers without replay", async t => {
  const evidenceUrl = new URL("./evidence.mjs", import.meta.url).href;
  const commandsUrl = new URL("./commands.mjs", import.meta.url).href;
  const pending = Promise.withResolvers();
  let grabs = 0;
  const driver = await server(t, (_request, response) => {
    if (++grabs === 1) pending.resolve();
    else frame(response);
  });
  const source = `
    import { collectCommand } from ${JSON.stringify(evidenceUrl)};
    import { parse } from ${JSON.stringify(commandsUrl)};
    const dir = process.argv[1];
    const argv = ["capture", "--frames", "2", "--", "click", "e8"];
    await collectCommand(parse(argv), dir, { sendAction() {
      process.send("issued");
      setInterval(() => {}, 1000);
      return new Promise(() => {});
    } });
  `;
  for (const [stop, phases] of [["baseline", ["begin"]], ["issued", ["begin", "issuing"]]]) {
    const f = await fixture(t, driver);
    await f.run(["observe"]);
    const earlier = await readFile(f.timeline, "utf8");
    const child = spawn(process.execPath, ["--input-type=module", "--eval", source, f.artifacts],
      { stdio: ["ignore", "ignore", "ignore", "ipc"] });
    t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL"); });
    const exited = once(child, "exit");
    const gotThere = stop === "baseline" ? pending.promise
      : once(child, "message", { signal: AbortSignal.timeout(6000) }).then(([stage]) => assert.equal(stage, "issued"));
    const ready = Promise.race([
      gotThere,
      exited.then(([code]) => { throw Error(`Client exited early: ${code}`); }),
    ]);
    await ready;
    child.kill("SIGKILL");
    assert.deepEqual(await exited, [null, "SIGKILL"]);
    const afterCrash = await readFile(f.timeline, "utf8");
    assert.ok(afterCrash.startsWith(earlier));
    const rows = (await f.rows()).slice(2);
    assert.deepEqual(rows.map(r => [r.seq, r.phase]), phases.map(phase => [2, phase]));
    const manifest = await f.manifest(rows[0]);
    assert.equal(manifest.status, "incomplete");
    assert.equal(manifest.action.status, undefined, "A provisional manifest cannot certify a dispatch outcome");
    const baseline = join(f.artifacts, rows[0].manifest, "../frame-001.png");
    if (stop === "issued") assert.deepEqual(await readFile(baseline), image, "The first valid frame survives the crash");
    else await assert.rejects(readFile(baseline), { code: "ENOENT" });
    // A human can clear a dead client's lock; no code clears it or reloads its action.
    await assert.rejects(f.run(["observe"]), /Already reserved/);
    assert.equal(await readFile(f.timeline, "utf8"), afterCrash);
    await rm(join(f.artifacts, ".action.lock"));
    await f.run(["observe"]);
    assert.deepEqual((await f.rows()).slice(2 + rows.length).map(r => [r.seq, r.phase]), [[3, "begin"], [3, "end"]]);
  }
});

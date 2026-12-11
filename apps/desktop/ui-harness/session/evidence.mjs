import { createHash } from "node:crypto";
import { mkdtemp, readFile, rename, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { send } from "@wdio/session";
import { PNG } from "pngjs";
import { appRoot } from "../support/workspace.mjs";
import { readJson, sessionName } from "./paths.mjs";
import { ActionFailure, actionSummary, dispatchSessionAction } from "./actions.mjs";
import { claim } from "./lease.mjs";
import { openTimeline, TimelineFailure } from "./timeline.mjs";

class EvidenceFailure extends Error {}

async function evidenceStep(message, fn) {
  try { return await fn(); }
  catch { throw new EvidenceFailure(message); }
}

async function saveManifest(file, manifest) {
  return evidenceStep("Could not write the evidence manifest.", async () => {
    const pending = file + ".tmp";
    await writeFile(pending, JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600, flush: true });
    await rename(pending, file);
  });
}

function frameInfo(bytes) {
  const { width, height } = PNG.sync.read(bytes);
  if (!width || !height) throw Error("Driver returned an empty frame");
  return { width, height, sha256:createHash("sha256").update(bytes).digest("hex") };
}

// An upstream CLI action can block while a drag/transition completes. Daemon
// RPCs are serialized, so a queued screenshot would only see the end. During
// a burst sample the same driver's W3C screenshot endpoint, never a second session.
async function liveFrame(control, file) {
  const response = await fetch(`http://127.0.0.1:${control.port}/session/${encodeURIComponent(control.sessionId)}/screenshot`, {
    signal:AbortSignal.timeout(4000), redirect:"error",
  });
  if (!response.ok) throw Error(`WebDriver screenshot returned HTTP ${response.status}`);
  const {value} = await response.json();
  if (typeof value !== "string" || value.length > 32*1024*1024) throw Error("Malformed/oversized driver image");
  const bytes = Buffer.from(value,"base64");
  const info = frameInfo(bytes);
  await writeFile(file,bytes,{flag:"wx"});
  return info;
}

async function sampleWindow(browser) {
  const read = async () => ({
    outer: await browser.getWindowSize().catch(() => null),
    viewport: await browser.execute(() => ({
      width: window.innerWidth,
      height: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio,
    })).catch(() => null),
  });
  let last = await read();
  // A native resize can finish before the WebView has applied its new viewport.
  for (let attempt = 0; attempt < 6; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 100));
    const next = await read();
    if (JSON.stringify(next) === JSON.stringify(last)) return { ...next, stable: true };
    last = next;
  }
  return { ...last, stable: false };
}

function hasSize(value) {
  return Number.isSafeInteger(value?.width) && value.width > 0
    && Number.isSafeInteger(value.height) && value.height > 0;
}

async function readResizeEvidence(call) {
  const reply = await call("exec", { code: `return await (${sampleWindow})(browser);`, history: false }).catch(() => null);
  const { outer, viewport, stable } = reply?.data?.value ?? {};
  return {
    outer: hasSize(outer) ? { width: outer.width, height: outer.height } : null,
    viewport: hasSize(viewport) && Number.isFinite(viewport.devicePixelRatio) && viewport.devicePixelRatio > 0
      ? { width: viewport.width, height: viewport.height, devicePixelRatio: viewport.devicePixelRatio } : null,
    stable: stable === true,
  };
}

function resizeError({ width, height }, { outer, viewport, stable }) {
  const request = `${width}×${height}`;
  if (!outer) return new ActionFailure("unknown", `Resize to ${request} could not be confirmed: outer window size unavailable.`);
  // The embedded driver allows one logical pixel of native DPI rounding.
  if (stable && (Math.abs(outer.width - width) > 1 || Math.abs(outer.height - height) > 1)) {
    return new ActionFailure("rejected", `Requested window ${request}; read back ${outer.width}×${outer.height} logical pixels.`);
  }
  if (!viewport || !stable) {
    return new ActionFailure("unknown", `Resize to ${request} could not be confirmed: WebView geometry unavailable or still changing.`);
  }
}

export async function collectCommand(command, artifacts, options) {
  const release = await claim(join(artifacts, ".action.lock"), { pid: process.pid });
  try {
    const [meta, control] = await evidenceStep("Could not read the session controls.", () => Promise.all([
      readJson(join(artifacts, "session.json")), readJson(join(artifacts, ".control.json")),
    ]));
    const timeline = command.name === "snapshot" ? undefined : await openTimeline(artifacts);
    return await collect(command, meta, control, { ...options, timeline });
  } finally { await release(); }
}

export async function collect(command, meta, control, {
  // An integration test can supply its own WDIO client; the CLI cannot.
  sendAction = (name,args) => send(sessionName,name,args,{runtimeDir:control.runtimeDir,cwd:appRoot,timeout:12_000}),
  timeline,
} = {}) {
  const call = sendAction;
  const snapshot = () => evidenceStep("Could not read the WDIO control snapshot.", async () => {
    const { text } = await call("snapshot", { interactive: true, maxChars: 16000 });
    if (typeof text !== "string") throw Error();
    return text;
  });
  if (command.name === "snapshot") return { target: meta.target, snapshot: await snapshot() };

  const dir = await evidenceStep("Could not create an evidence directory.", () => mkdtemp(join(meta.artifacts, `${command.name}-`)));
  const output = join(dir, "manifest.json");
  const start = performance.now(), elapsed = () => Math.round(performance.now() - start);
  const resize = command.action?.name === "resize";
  const action = actionSummary(command.action);
  const indexed = {
    command: resize ? "resize" : command.name, manifest: basename(dir) + "/manifest.json",
    ...(action ? { action } : {}),
  };
  const note = (phase, actionStatus, evidenceStatus) => timeline?.append({ ...indexed, phase, actionStatus, evidenceStatus });
  await note("begin", action ? "not-issued" : "none", "pending");
  const manifest = {
    version:1, target:meta.target, head:meta.head, dirty:meta.dirty, session:meta.id, scenario:meta.scenario,
    mode:command.name, startedAt:new Date().toISOString(),
    ...(command.name === "capture" ? { requestedFrames: command.frames, requestedIntervalMs: command.interval } : {}),
    ...(action ? { action: { ...action, ...(resize ? {
      width: command.action.args.width, height: command.action.args.height,
    } : {}) } } : {}),
    frames: [], status: "incomplete", evidenceStatus: "pending",
  };
  let actionPromise, actionError, evidenceError, text;
  const act = async () => {
    // A durable pre-dispatch marker cannot prove that the driver saw the request.
    await note("issuing", "unknown", "pending");
    manifest.action.status = "unknown";
    manifest.action.dispatchedMs = elapsed();
    actionPromise = dispatchSessionAction(call, command.action).then(() => {
      if (!resize) manifest.action.status = "ok";
    }, error => {
      actionError = error instanceof ActionFailure ? error
        : new ActionFailure("unknown", `WDIO did not confirm the ${action.name} action.`);
      manifest.action.status = actionError.status;
    }).finally(() => { manifest.action.settledMs = elapsed(); });
  };

  try {
    await saveManifest(output, manifest);
    const takeFrame = async (file, phase, take) => {
      const startMs = elapsed();
      const info = await evidenceStep("Could not capture a valid WebDriver screenshot.", () => take(join(dir, file)));
      manifest.frames.push({ file, startMs, endMs: elapsed(), capturedAt: new Date().toISOString(), ...info, phase });
    };
    if (command.name === "capture") {
      let baselineEnd;
      for (let i = 0; i < command.frames; i++) {
        if (i > 0) await delay(Math.max(0, baselineEnd + i * command.interval - performance.now()));
        if (i === command.frames - 1 && actionPromise) await actionPromise;
        if (elapsed() > 25_000) throw new EvidenceFailure("Burst exceeded its capture deadline.");
        const file = `frame-${String(i+1).padStart(3,"0")}.png`;
        const phase = action ? (i === 0 ? "before" : i === command.frames - 1 ? "after" : "sample") : "sample";
        await takeFrame(file, phase, path => liveFrame(control, path));
        if (i === 0) {
          baselineEnd = performance.now();
          if (action) await act();
        }
      }
    } else {
      if (action) { await act(); await actionPromise; }
      if (resize) {
        const window = await readResizeEvidence(call);
        manifest.window = { ...window, measuredMs: elapsed() };
        actionError ??= resizeError(command.action.args, window);
        manifest.action.status = actionError?.status ?? "ok";
      }
      await takeFrame("frame-001.png", action ? "after" : "static", async path => {
        await call("screenshot", { path });
        return frameInfo(await readFile(path));
      });
    }
    text = await snapshot();
    await evidenceStep("Could not retain the control snapshot.", () => writeFile(join(dir, "snapshot.txt"), text + "\n"));
    manifest.snapshot = "snapshot.txt";
  } catch (error) {
    evidenceError = error instanceof EvidenceFailure || error instanceof TimelineFailure
      ? error : new EvidenceFailure("Could not collect session evidence.");
  }

  await actionPromise;
  if (action) manifest.action.status ??= "not-issued";
  manifest.evidenceStatus = evidenceError ? (manifest.frames.length || manifest.snapshot ? "partial" : "failed") : "complete";
  const errors = [actionError, evidenceError].filter(Boolean).map(error => error.message);
  manifest.finishedMs = elapsed();
  manifest.status = errors.length ? "incomplete" : "complete";
  if (errors.length) manifest.error = errors.join(" ");
  try {
    await saveManifest(output, manifest);
    // A failed append may have left a torn line. Do not append behind it.
    if (!(evidenceError instanceof TimelineFailure)) {
      await note("end", manifest.action?.status ?? "none", manifest.evidenceStatus);
    }
  } catch (error) { errors.push(error.message); }
  if (errors.length) {
    const inspect = manifest.action?.status === "not-issued" ? "The action was not sent."
      : action ? "Observe before deciding whether to repeat the action." : "";
    throw Error(`${errors.join(" ")}\nInspect evidence: ${output}.${inspect ? " " + inspect : ""}`);
  }
  return { target: meta.target, manifest: output, frames: manifest.frames.map(f => join(dir, f.file)), snapshot: text,
    ...(timeline ? { timeline: timeline.path } : {}), ...(resize ? { window: manifest.window } : {}) };
}

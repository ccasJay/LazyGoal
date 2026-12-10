import { createHash } from "node:crypto";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { send } from "@wdio/session";
import { PNG } from "pngjs";
import { appRoot } from "../support/workspace.mjs";
import { sessionName } from "./paths.mjs";
import { dispatchSessionAction } from "./actions.mjs";

function frameInfo(bytes) {
  const { width, height } = PNG.sync.read(bytes);
  if (!width || !height) throw Error("Driver returned an empty frame");
  return { width, height, sha256:createHash("sha256").update(bytes).digest("hex") };
}

// An upstream CLI action can block while a drag/transition completes. Daemon
// RPCs are serialized, so a queued screenshot would only see the *end*. During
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

export async function collect(command, meta, control, {
  // Test seam: another real WDIO client may own the same W3C session. The CLI
  // does not accept an alternate endpoint, socket, or injected action source.
  sendAction = (name,args) => send(sessionName,name,args,{runtimeDir:control.runtimeDir,cwd:appRoot,timeout:12_000}),
} = {}) {
  const call = sendAction;
  const snapshot = async () => (await call("snapshot",{interactive:true,maxChars:16000})).text;
  if (command.name === "snapshot") return {target:meta.target,snapshot:await snapshot()};

  const dir = await mkdtemp(join(meta.artifacts,`${command.name}-`));
  const start = performance.now(), elapsed = () => Math.round(performance.now()-start);
  const manifest = {
    version:1, target:meta.target, head:meta.head, dirty:meta.dirty, session:meta.id,
    mode:command.name, startedAt:new Date().toISOString(),
    ...(command.name==="capture" ? {requestedFrames:command.frames,requestedIntervalMs:command.interval} : {}),
    // Never echo form contents (even though fixtures must not receive secrets).
    ...(command.action ? {action:{name:command.action.name,...Object.fromEntries(Object.entries(command.action.args).filter(([key])=>key!=="text"))}} : {}),
    frames:[], status:"incomplete",
  };
  const output = join(dir,"manifest.json");
  let actionPromise, actionError;
  const act = () => {
    manifest.action.dispatchedMs = elapsed();
    actionPromise = dispatchSessionAction(call,command.action).then(()=>{
      manifest.action.status = "ok";
    },error=>{
      actionError = error; manifest.action.status = "failed";
    }).finally(()=>{ manifest.action.settledMs = elapsed(); });
  };

  try {
    if (command.name === "capture") {
      let baselineEnd;
      for (let i=0;i<command.frames;i++) {
        if (i>0) await delay(Math.max(0,baselineEnd + i*command.interval - performance.now()));
        if (i === command.frames-1 && actionPromise) await actionPromise;
        const startMs = elapsed();
        if (startMs > 25_000) throw Error("Burst exceeded its capture deadline");
        const file = `frame-${String(i+1).padStart(3,"0")}.png`;
        const info = await liveFrame(control,join(dir,file));
        manifest.frames.push({file, startMs, endMs:elapsed(), capturedAt:new Date().toISOString(), ...info,
          phase: command.action ? (i===0 ? "before" : i===command.frames-1 ? "after" : "sample") : "sample"});
        if (i===0) { baselineEnd=performance.now(); if (command.action) act(); }
      }
    } else {
      if (command.action) { act(); await actionPromise; }
      const file="frame-001.png", startMs=elapsed();
      await call("screenshot",{path:join(dir,file)});
      const info=frameInfo(await readFile(join(dir,file)));
      manifest.frames.push({file,startMs,endMs:elapsed(),capturedAt:new Date().toISOString(),...info,phase:command.action?"after":"static"});
    }
    const text = await snapshot();
    await writeFile(join(dir,"snapshot.txt"),text+"\n");
    manifest.snapshot = "snapshot.txt";
    if (actionError) throw actionError;
    manifest.status = "complete";
    return {target:meta.target,manifest:output,frames:manifest.frames.map(f=>join(dir,f.file)),snapshot:text};
  } catch (error) {
    manifest.error = error.message;
    throw Error(`${error.message}\nPartial evidence: ${output}. Do not repeat a dispatched action blindly; observe first.`);
  } finally {
    if (actionPromise) await actionPromise;
    manifest.finishedMs=elapsed();
    await writeFile(output,JSON.stringify(manifest,null,2)+"\n");
  }
}

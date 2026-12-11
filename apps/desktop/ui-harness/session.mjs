#!/usr/bin/env node
import { launchHost } from "./session/launcher.mjs";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, open, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parse, usage } from "./session/commands.mjs";
import { collect } from "./session/evidence.mjs";
import { alive, claim } from "./session/lease.mjs";
import { activeFile, artifactsRoot, readJson } from "./session/paths.mjs";

const file = fileURLToPath(import.meta.url);
async function cli(argv) {
  if (argv[0] === "__host" && process.send) {
    const [{hostSession},{startNative}] = await Promise.all([import("./session/host.mjs"),import("./session/native.mjs")]);
    try {
      const { reuse, scenario } = parse(["open", ...argv.slice(1)]);
      await hostSession({ target: "macos-tauri-ui-harness", startTarget: startNative, reuse, scenario });
    }
    catch(error) { if (process.connected) process.send({error:error.message}); throw error; }
    return;
  }
  const cmd = parse(argv);
  if (["--help","help"].includes(cmd.name)) return console.log(usage);
  if (cmd.name === "open") {
    if (process.platform !== "darwin" || process.arch !== "arm64") throw Error("Native interactive session requires macOS arm64; the Linux production preview has no embedded test driver.");
    // Only ever launch the trusted local harness; stdout is reserved for machine-readable results.
    await mkdir(artifactsRoot,{recursive:true,mode:0o700});
    const logPath = join(await mkdtemp(join(artifactsRoot,"launch-")),"host.log");
    const log = await open(logPath,"wx",0o600);
    // Inherited pipes keep execFile/agents waiting until the daemon quits.
    const proc = launchHost(file, ["__host", "--scenario", cmd.scenario, ...(cmd.reuse ? ["--no-build"] : [])], log.fd);
    await log.close();
    const result = await new Promise((resolve,reject)=>{
      proc.once("error",reject);
      proc.once("exit",(code)=>reject(Error("Session host exited before readiness: "+code)));
      proc.once("message",reply=>reply.ready?resolve(reply):reject(Error(reply.error+"\nHost log: "+logPath)));
    }).finally(()=>{ if (proc.connected) proc.disconnect(); proc.unref(); });
    return console.log(JSON.stringify({...result,log:logPath},null,2));
  }
  if (!existsSync(activeFile)) {
    if (cmd.name==="close") return console.log("No active LazyGoal UI session.");
    throw Error("No active LazyGoal UI session. Run ui:session -- open first.");
  }
  const {id,pid} = await readJson(activeFile);
  const artifacts = join(artifactsRoot,id);
  if (!alive(pid)) throw Error(`Session host is no longer running; inspect retained evidence at ${artifacts}. Check owner PID before clearing ${activeFile}.`);
  if (cmd.name === "close") {
    await writeFile(join(artifacts,".stop"),"close");
    const until = Date.now()+20_000;
    while (existsSync(activeFile) && Date.now()<until) await delay(150);
    if (existsSync(activeFile)) throw Error("Shutdown still pending; inspect the session logs. No unrelated process was killed.");
    const report = await readJson(join(artifacts,"closed.json")).catch(()=>null);
    if (!report?.ok) throw Error("Host ended before a clean shutdown was confirmed: " + (report?.error ?? artifacts));
    return console.log(JSON.stringify({closed:true,artifacts},null,2));
  }
  const info = join(artifacts,".control.json");
  if (!existsSync(info)) throw Error("Session is starting or closing; wait until open reports ready.");
  const release = await claim(join(artifacts,".action.lock"),{pid:process.pid});
  try {
    const result = await collect(cmd,await readJson(join(artifacts,"session.json")),await readJson(info));
    console.log(JSON.stringify(result,null,2));
  } finally { await release(); }
}

cli(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});

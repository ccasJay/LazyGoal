import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { getLiveState, send } from "@wdio/session";
import { appRoot, createWorkspace, gitValue, wdioBin } from "../support/workspace.mjs";
import { activeFile, artifactsRoot, sessionName } from "./paths.mjs";
import { claim } from "./lease.mjs";
import { collect } from "./evidence.mjs";
import { prepareScenario } from "./scenario.mjs";

const run = promisify(execFile);

/** Internal seam for integration tests. The shipped CLI supplies only startNative. */
export async function hostSession({ target, startTarget, reuse = false, scenario = "empty" }) {
  const id = new Date().toISOString().replace(/[:.]/g,"-") + "-" + randomUUID().slice(0,8);
  const artifacts = join(artifactsRoot,id);
  await mkdir(artifactsRoot,{recursive:true, mode:0o700});
  const release = await claim(activeFile,{ pid:process.pid, id });
  let workspace, handle, runtimeDir, ready = false, stopping = false;
  const stop = () => { stopping = true; };
  process.on("SIGTERM",stop); process.on("SIGINT",stop);
  try {
    await mkdir(artifacts, { mode:0o700 });
    workspace = await createWorkspace(artifacts,{linkDependencies:false});
    runtimeDir = join(workspace.root,"wdio");
    handle = await startTarget({workspace, artifacts, reuse, scenario});
    if (!Number.isInteger(handle.port) || handle.port < 1 || handle.port > 65535) throw Error("Invalid fixture driver port");
    const config = join(workspace.root,"session.conf.mjs");
    // The upstream config target connects to our already-started, loopback-only
    // embedded driver. A bare `open tauri` would select the external driver.
    await writeFile(config, "export const config = "+JSON.stringify({
      hostname:"127.0.0.1", port:handle.port, protocol:"http", path:"/",
      capabilities:[handle.capabilities], logLevel:"error", connectionRetryTimeout:10000, waitforTimeout:4000,
    })+";\n");
    const env = { PATH:process.env.PATH, HOME:workspace.home, TMPDIR:workspace.root,
      WDIO_SESSION_DIR:runtimeDir, WDIO_SESSION_ARTIFACTS:join(artifacts,"upstream"), NO_COLOR:"1" };
    try { await run(process.execPath,[wdioBin,"session","-s",sessionName,"open",config,"0","--no-bidi","--no-snapshot",
      "--idle-timeout","30m","--launch-timeout","60000"], {cwd:appRoot,env,timeout:75_000,maxBuffer:2_000_000}); }
    catch (error) {
      const detail = String(error.stderr || error.stdout || error.message).trim();
      throw Error("Upstream wdio session failed to start its local daemon (requires a UNIX-domain socket) or connect to the test driver. "
        + detail.slice(-3000) + "\nArtifacts: " + artifacts);
    }
    const { sessionId } = getLiveState(sessionName,runtimeDir);
    if (!sessionId) throw Error("WDIO did not return a live WebDriver session ID");
    const client = (cmd, args, timeout = 15_000) => send(sessionName, cmd, args, { runtimeDir, cwd: appRoot, timeout });
    if (handle.url) {
      const url = new URL(handle.url);
      if (url.protocol !== "http:" || url.hostname !== "127.0.0.1") throw Error("Test renderer must be a private loopback fixture");
      await client("navigate",{url:url.href});
    }
    const head = gitValue(["rev-parse","HEAD"]);
    const info = { id, target, scenario, head, dirty:gitValue(["status","--porcelain"])!=="", artifacts, openedAt:new Date().toISOString() };
    const control = { runtimeDir, port: handle.port, sessionId };
    const stopFile = join(artifacts, ".stop");
    const cancelled = () => stopping || existsSync(stopFile);
    if (!cancelled() && scenario !== "empty") {
      try {
        await prepareScenario(client, scenario, workspace);
      } catch (error) {
        // Do not publish control for a partially prepared window. Keep the usual evidence if the driver still answers.
        await collect({ name: "observe" }, info, control, {
          sendAction: (name, args) => client(name, args, 4000),
        }).catch(() => {});
        throw Error(`${error.message}\nArtifacts: ${artifacts}`);
      }
    }
    let snapshot;
    const deadline = Date.now()+25_000;
    if (cancelled()) throw Error("Session closed before readiness.");
    do {
      snapshot = (await client("snapshot",{interactive:true,maxChars:12000})).text;
      if (/\[ref=e\d+\]/.test(snapshot)) break;
      await delay(250);
    } while (!cancelled() && Date.now()<deadline);
    if (cancelled()) throw Error("Session closed before readiness.");
    if (!/\[ref=e\d+\]/.test(snapshot ?? "")) throw Error("No interactive control rendered in the test window");
    if (process.send && !process.connected) throw Error("The open caller disconnected before readiness");
    await writeFile(join(artifacts,"session.json"),JSON.stringify(info,null,2)+"\n");
    await writeFile(join(artifacts,".control.json"),JSON.stringify(control),{mode:0o600});
    ready = true;
    if (process.send) process.send({ready:true, ...info, snapshot});
    else console.log(JSON.stringify({ready:true, ...info, snapshot}));
    while (!cancelled()) {
      try { getLiveState(sessionName,runtimeDir); } catch { break; }
      if (handle.isAlive && !handle.isAlive()) break;
      await delay(300);
    }
  } finally {
    let cleanupError;
    try {
      if (runtimeDir) await send(sessionName,"close",{}, {runtimeDir,cwd:appRoot,timeout:8000}).catch(()=>{});
      await handle?.close();
    } catch (error) { cleanupError = error; throw error; }
    finally {
      try {
        if (workspace) await rm(workspace.root,{recursive:true,force:true});
        await rm(join(artifacts,".control.json"),{force:true}); await rm(join(artifacts,".stop"),{force:true});
        if (ready) await writeFile(join(artifacts,"closed.json"),JSON.stringify({closedAt:new Date().toISOString(), ok:!cleanupError, ...(cleanupError ? {error:cleanupError.message} : {})})+"\n");
      } finally {
        process.off("SIGTERM",stop); process.off("SIGINT",stop);
        await release();
      }
    }
  }
}

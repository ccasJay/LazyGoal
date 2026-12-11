import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { open, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import {
  appBinary, buildHarness, freePort, gitValue, harnessRoot, readBuildStamp, writeBuildStamp,
} from "../support/workspace.mjs";
import { reserveNative } from "./lease.mjs";
import { prepareMistralSettings } from "./real-model.mjs";

/** Only for a development .app; no arbitrary app, URL, or production package. */
export async function startNative({ workspace, artifacts, reuse, scenario }) {
  if (process.platform !== "darwin" || process.arch !== "arm64") {
    throw Error("Native interactive sessions require macOS arm64 and the ui-harness .app. Linux production preview has no embedded driver.");
  }
  const release = await reserveNative();
  let child;
  let port;
  const close = async () => {
    try {
      // The app and its packaged sidecar are in the private process group we created.
      if (!child?.pid) return;
      const signal = kind => {
        try { process.kill(-child.pid, kind); return true; } catch (e) { if (e.code === "ESRCH") return false; throw e; }
      };
      if (signal("SIGTERM")) {
        for (let i = 0; i < 30 && signal(0); i++) await delay(100);
        if (signal(0)) signal("SIGKILL");
      }
    } finally { await release(); }
  };
  try {
    if (reuse) {
      const stamp = await readBuildStamp();
      const head = gitValue(["rev-parse", "HEAD"]);
      if (!existsSync(appBinary) || !stamp || !head || stamp.headSha !== head || stamp.workingTreeDirty ||
          gitValue(["status", "--porcelain"]) !== "") {
        throw Error("No clean, matching ui-harness build at this HEAD. Run ui:session -- open (without --no-build).");
      }
    } else {
      const buildEnv = Object.fromEntries(["PATH","HOME","TMPDIR","LANG","LC_ALL","RUSTUP_HOME","CARGO_HOME","DEVELOPER_DIR","SDKROOT","MACOSX_DEPLOYMENT_TARGET"]
        .filter(k => process.env[k] !== undefined).map(k => [k, process.env[k]]));
      await buildHarness(buildEnv); await writeBuildStamp();
    }
    if (scenario === "mistral-deepseek") await prepareMistralSettings(workspace.home);
    await writeFile(workspace.projectFile, workspace.projectB);
    port = await freePort();
    const log = await open(join(artifacts, "native.log"), "a", 0o600);
    // The child uses the isolated Home and does not inherit provider or proxy environment variables.
    const preloads = (scenario === "mistral-deepseek"
      ? ["session-mistral.cjs", "record-native-open.cjs"]
      : ["scripted-stream.cjs", "session-offline.cjs", "record-native-open.cjs"])
      .map(s => `--require "${join(harnessRoot, "support", s)}"`).join(" ");
    try {
      child = spawn(appBinary, [], {
        env: {
          PATH: workspace.runtimePath, HOME: workspace.home, TMPDIR: workspace.root, LANG: "en_US.UTF-8",
          LAZYGOAL_HOME: workspace.home, LAZYGOAL_DESKTOP_LOG_DIR: join(artifacts, "logs"),
          NODE_OPTIONS: preloads, UI_HARNESS_SCENARIO: workspace.scenarioPath,
          UI_HARNESS_NATIVE_OPEN_LOG: join(artifacts, "native-open.jsonl"),
          LAZYGOAL_UI_HARNESS_PROJECT_FILE: workspace.projectFile,
          TAURI_WEBDRIVER_PORT: String(port), WDIO_EMBEDDED_SERVER: "true",
        },
        detached: true, stdio: ["ignore",log.fd,log.fd],
      });
      await new Promise((resolve,reject) => { child.once("spawn",resolve); child.once("error",reject); });
    } finally { await log.close(); }
    const deadline = Date.now() + 90_000;
    do {
      if (child.exitCode !== null || child.signalCode !== null) throw Error("Test .app exited before its embedded WebDriver was ready; see native.log");
      const response = await fetch(`http://127.0.0.1:${port}/status`, { signal: AbortSignal.timeout(1200), redirect: "error" }).catch(()=>null);
      if (response?.ok && (await response.json()).value?.ready === true) {
        // As in flow.spec: a background WKWebView can suspend animation frames.
        // Do not fail if Apple Events is unavailable; the operator can focus it.
        await promisify(execFile)("/usr/bin/osascript",["-e",'tell application id "dev.lazygoal.desktop.uiharness" to activate'],{timeout:3000})
          .catch(()=>console.error("Bring the LazyGoal Desktop UI Harness window to the foreground for visual sampling."));
        return {
        port, capabilities: { browserName: "tauri", "wdio:enforceWebDriverClassic": true, "tauri:options": { application: appBinary } },
        close, isAlive: () => child.exitCode === null && child.signalCode === null,
        };
      }
      await delay(150);
    } while (Date.now() < deadline);
    throw Error("Test .app did not provide its loopback WebDriver in time; see native.log.");
  } catch (error) { await close(); throw error; }
}

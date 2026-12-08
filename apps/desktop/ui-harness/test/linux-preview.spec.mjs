import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { required } from "../support/env.mjs";
import { readLinuxPreviewView } from "../support/linux-preview-view.mjs";
import { portClosed, processesContaining, waitForProcessesGone } from "../support/processes.mjs";

const appBinary = required("LAZYGOAL_WDIO_APP");
const sidecarDirectory = required("LAZYGOAL_WDIO_SIDECAR");
const artifacts = required("LAZYGOAL_WDIO_ARTIFACTS");
const sidecarLog = join(required("XDG_DATA_HOME"), "dev.lazygoal.desktop", "logs", "sidecar.log");

function findDesktopWindow() {
  const appPids = new Set(processesContaining(appBinary).map(({ pid }) => String(pid)));
  for (const line of execFileSync("wmctrl", ["-lp"], { encoding: "utf8" }).split("\n")) {
    const [id, , pid] = line.trim().split(/\s+/);
    if (appPids.has(pid)) return id;
  }
  return undefined;
}

describe("Linux desktop startup preview", () => {
  it("renders the packaged preview, responds to native window actions, and closes its sidecar", async () => {
    let view;
    try {
      // The unmodified package has no WDIO plugin. Query the real WebView
      // through standard script execution rather than plugin-aware element
      // lookups that probe the absent plugin before each poll.
      await browser.waitUntil(async () => {
        view = await browser.execute(readLinuxPreviewView);
        return view?.visible === true;
      });
    } catch (error) {
      const state = view?.documentState ?? "WebView snapshot unavailable";
      throw new Error(
        `Packaged Linux preview heading did not become visible (document: ${state}; root children: ${view?.rootChildren ?? "unknown"}; startup: ${view?.startup ?? "unknown"})`,
        { cause: error },
      );
    }
    assert.equal(view.heading, "LazyGoal Desktop for Linux");
    assert.match(view.text, /The local backend is ready\./);
    assert.match(view.text, /Projects, providers, and Goal execution are disabled/);

    const ready = await readFile(sidecarLog, "utf8");
    const port = Number(ready.match(/sidecar ready on port (\d+)/)?.[1]);
    assert.ok(Number.isInteger(port) && port > 0);
    const response = await fetch("http://127.0.0.1:" + port + "/api/preview", {
      signal: AbortSignal.timeout(2_000),
    });
    assert.equal(response.status, 401);

    let windowId;
    await browser.waitUntil(() => {
      windowId = findDesktopWindow();
      return windowId !== undefined;
    }, { timeoutMsg: "No native window belonging to the packaged LazyGoal executable" });

    const viewportWidth = () => browser.execute(() => window.innerWidth);
    const initialWidth = await viewportWidth();
    // 让文档宽度变化由 X11 窗口管理器产生，再从真实 WebView 读取结果。
    execFileSync("wmctrl", ["-ir", windowId, "-b", "add,maximized_vert,maximized_horz"]);
    await browser.waitUntil(async () => await viewportWidth() > initialWidth, {
      timeoutMsg: "The native window did not maximize",
    });
    await browser.saveScreenshot(join(artifacts, "linux-native-preview.png"));

    execFileSync("wmctrl", ["-ir", windowId, "-b", "remove,maximized_vert,maximized_horz"]);
    await browser.waitUntil(async () => await viewportWidth() === initialWidth, {
      timeoutMsg: "The native window did not restore",
    });

    execFileSync("wmctrl", ["-ic", windowId]);
    await waitForProcessesGone(appBinary);
    await waitForProcessesGone(sidecarDirectory);
    assert.match(await readFile(sidecarLog, "utf8"), /sidecar exited \(exit status: 0\)/);
    assert.equal(await portClosed(port), true);
  });
});

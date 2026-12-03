import assert from "node:assert/strict";
import { join } from "node:path";

import { portClosed, processesContaining, waitFor, waitForProcessesGone } from "../support/processes.mjs";
import { required } from "../support/env.mjs";
import * as ui from "../support/ui.mjs";

const artifacts = required("UI_HARNESS_ARTIFACTS");
const appBinary = required("UI_HARNESS_APP_BINARY");
const sidecarDirectory = required("UI_HARNESS_SIDECAR_DIRECTORY");
const port = Number(required("UI_HARNESS_EMBEDDED_PORT"));

describe("desktop project picker", () => {
  it("shows the project selection page and exits through the application quit path", async () => {
    await ui.waitForDisplayed(ui.PICKER_TITLE);
    await ui.saveViewportScreenshot(join(artifacts, "01-project-picker.png"));

    // 关闭中的项目在重开时立即提示稍后重试；不可读的 Goal 拒绝打开并给出定位诊断。
    await browser.execute(() => {
      const nativeFetch = window.fetch.bind(window);
      window.__uiHarnessNativeFetch = nativeFetch;
      window.fetch = (input, init) => {
        const raw = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
        const url = new URL(raw, window.location.href);
        if (/^\/api\/project-registry\/[^/]+\/open$/.test(url.pathname) && init?.method === "POST") {
          return Promise.resolve(new Response('{"error":"project_closing"}', {
            status: 409,
            headers: { "content-type": "application/json" },
          }));
        }
        return nativeFetch(input, init);
      };
    });
    await ui.click(ui.OPEN_DIRECTORY_BUTTON);
    await ui.waitForText(".project-list-error", "This project is still closing.");

    await browser.execute(() => {
      const nativeFetch = window.__uiHarnessNativeFetch;
      window.fetch = (input, init) => {
        const raw = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
        const url = new URL(raw, window.location.href);
        if (/^\/api\/project-registry\/[^/]+\/open$/.test(url.pathname) && init?.method === "POST") {
          return Promise.resolve(new Response(JSON.stringify({
            error: "project_goal_unreadable",
            diagnosis: { goalId: "goal-broken", category: "invalid_snapshot" },
          }), {
            status: 409,
            headers: { "content-type": "application/json" },
          }));
        }
        return nativeFetch(input, init);
      };
    });
    await ui.click(ui.OPEN_DIRECTORY_BUTTON);
    await ui.waitForText(".project-list-error", 'Goal "goal-broken" could not be read (invalid_snapshot)');
    await ui.saveViewportScreenshot(join(artifacts, "02-project-open-rejected.png"));

    assert.ok(processesContaining(appBinary).length > 0, "the app process must be running before quit");
    assert.ok(processesContaining(sidecarDirectory).length > 0, "the sidecar must be running before quit");

    await ui.quitApp();
    await waitForProcessesGone(appBinary);
    await waitForProcessesGone(sidecarDirectory);
    await waitFor(() => portClosed(port), {
      timeoutMs: 10_000,
      message: `The WebDriver port ${port} stayed open after the app quit`,
    });
  });
});

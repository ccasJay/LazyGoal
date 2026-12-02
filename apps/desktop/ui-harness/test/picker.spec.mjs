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

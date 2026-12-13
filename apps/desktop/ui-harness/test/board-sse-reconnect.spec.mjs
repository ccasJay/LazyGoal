import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { runBoardReconnect } from "../support/board-reconnect.mjs";
import { required } from "../support/env.mjs";
import { configurePrimaryModels, openProject } from "../support/flow-setup.mjs";
import { portClosed, waitFor, waitForProcessesGone } from "../support/processes.mjs";
import * as ui from "../support/ui.mjs";

it("recovers one running Board subscription and persists its answer", async () => {
  const { reconnect: fixture } = JSON.parse(await readFile(required("UI_HARNESS_SCENARIO"), "utf8"));
  assert.ok(fixture, "this WDIO spec requires the explicit reconnect fixture");
  execFileSync("osascript", ["-e", 'tell application id "dev.lazygoal.desktop.uiharness" to activate']);
  await ui.waitForDisplayed(ui.PICKER_TITLE);
  await browser.setWindowSize(1440, 900);
  await configurePrimaryModels(["harness-model", fixture.model]);
  await ui.click('//button[normalize-space(.)="Done"]');
  await openProject("project-b", required("UI_HARNESS_PROJECT_B"));
  const projectId = await ui.projectIdOf("project-b");
  assert.ok(projectId, "the sidebar must expose the isolated Project ID");
  const goalPath = join(required("UI_HARNESS_HOME"), "projects", projectId, "goals");

  await runBoardReconnect({
    fixture, projectId,
    evaluate: (script, arg) => browser.execute(script, arg),
    async capture(phase) {
      if (phase.startsWith("post-link-frame-") || phase === "finished") {
        await ui.saveViewportScreenshot(join(required("UI_HARNESS_ARTIFACTS"), phase + ".png"));
      }
    },
    async createGoal({ intent, model }) {
      await ui.click(ui.NEW_GOAL_BUTTON);
      await (await ui.waitForDisplayed(ui.COMPOSER_TEXTAREA)).setValue(intent);
      await ui.click(".desktop-model-slot .current-model-control");
      await ui.chooseModel(model);
      await ui.click(ui.SEND_BUTTON);
      const row = await ui.waitForDisplayed(ui.goalRowSelector(intent));
      return (await row.getAttribute("data-nav-key"))?.split("/")[1];
    },
    snapshot: async id => JSON.parse(await readFile(join(goalPath, Buffer.from(id).toString("base64url"), "snapshot.json"), "utf8")),
    reportPath: join(required("UI_HARNESS_ARTIFACTS"), "board-sse-reconnect.json"),
    evidencePath: join(required("UI_HARNESS_ARTIFACTS"), "board-sse-reconnect-evidence.json"),
    mode: "macos-native-wdio",
  });
  await ui.quitApp();
  await waitForProcessesGone(required("UI_HARNESS_APP_BINARY"));
  await waitForProcessesGone(required("UI_HARNESS_SIDECAR_DIRECTORY"));
  await waitFor(() => portClosed(Number(required("UI_HARNESS_EMBEDDED_PORT"))), {
    timeoutMs: 10_000, message: "the benchmark WebDriver endpoint stayed open after quit",
  });
});

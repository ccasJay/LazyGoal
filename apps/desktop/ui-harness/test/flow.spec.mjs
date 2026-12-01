import assert from "node:assert/strict";
import { readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { required } from "../support/env.mjs";
import { portClosed, waitFor, waitForProcessesGone } from "../support/processes.mjs";
import * as ui from "../support/ui.mjs";

const scenario = JSON.parse(await readFile(required("UI_HARNESS_SCENARIO"), "utf8"));
const [goalA, goalB] = scenario.goals;
const artifacts = required("UI_HARNESS_ARTIFACTS");
const appBinary = required("UI_HARNESS_APP_BINARY");
const sidecarDirectory = required("UI_HARNESS_SIDECAR_DIRECTORY");
const projectFile = required("UI_HARNESS_PROJECT_FILE");
const projectA = required("UI_HARNESS_PROJECT_A");
const projectB = required("UI_HARNESS_PROJECT_B");
const port = Number(required("UI_HARNESS_EMBEDDED_PORT"));

async function fileExists(path) {
  return (await stat(path).catch(() => undefined))?.isFile() === true;
}

async function openProject(directory, name) {
  await writeFile(projectFile, directory);
  await ui.click(ui.OPEN_DIRECTORY_BUTTON);
  await ui.waitForDisplayed(ui.NEW_GOAL_BUTTON);
  await ui.waitForProjectName(name);
}

async function configureFirstModel() {
    await ui.click('//button[normalize-space(.)="Settings"]');
    await ui.click('//button[normalize-space(.)="Add Provider"]');
    const providerMenuItem = '[role="menuitem"]*=OpenAI compatible';
    const opened = await browser.$(providerMenuItem).waitForDisplayed({ timeout: 2_000 }).then(() => true, () => false);
    if (!opened) await browser.keys("Enter");
    await ui.click(providerMenuItem);
    await (await ui.waitForDisplayed('input[id$="-name"]')).setValue("primary");
    await (await ui.waitForDisplayed('input[type="url"]')).setValue("http://127.0.0.1:9/v1");
    await (await ui.waitForDisplayed('input[type="password"]')).setValue("harness-key");
    await ui.click('[data-testid="settings-browse-models"]');
    await ui.click('[data-testid="settings-discovered-model-harness-model"]');
    await ui.click('[data-testid="settings-save"]');
    const model = await ui.waitForDisplayed('.settings-dialog select');
    // Embedded WebDriver clicks the option without dispatching the native select's change event.
    await browser.execute((select) => {
      const option = Array.from(select.options).find(candidate => candidate.text === "harness-model");
      if (option === undefined) throw new Error("The discovered model is missing from the default model selector");
      select.value = option.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }, model);
    await ui.waitForText('.settings-dialog [role="status"]', "Default model saved.");
    await browser.saveScreenshot(join(artifacts, "00-first-default-model.png"));
    await ui.click('//button[normalize-space(.)="Done"]');
}

describe("desktop project flow", () => {
  it("configures a model before opening a project, then runs Goals across two projects", async () => {
    await ui.waitForDisplayed(ui.OPEN_DIRECTORY_BUTTON);
    await configureFirstModel();
    await openProject(projectA, "project-a");

    await ui.startGoal(goalA.intent);
    await ui.waitForText(ui.USER_MESSAGE, goalA.intent);
    await ui.waitForText(ui.SESSION_STREAM_STATE, "Connected");
    await writeFile(goalA.startMarker, "start");
    await ui.waitForText(".message.assistant.transient-message .message-body", goalA.partial);
    await browser.saveScreenshot(join(artifacts, "02-project-a-streaming.png"));

    await ui.openProjectPicker();
    await openProject(projectB, "project-b");
    assert.equal(await ui.hasText(ui.TIMELINE, goalA.intent), false,
      "project B must not display project A's goal");
    await ui.openArchitectureScope("packages/runtime");
    await ui.waitForText(".architecture-node-crap", "CRAP 2.0");
    await ui.waitForText(".architecture-metrics-unavailable", "Metrics collection is unavailable in this app.");
    assert.equal(await browser.$('button[aria-label="Refresh metrics"]').isExisting(), false,
      "the desktop must not offer a metrics refresh action without a collector");
    await browser.saveScreenshot(join(artifacts, "03-project-b-architecture-metrics.png"));

    await ui.startGoal(goalB.intent);
    await ui.waitForText(ui.COMMITTED_ASSISTANT, goalB.partial + goalB.rest);
    await browser.saveScreenshot(join(artifacts, "04-project-b-complete.png"));

    await writeFile(goalA.releaseMarker, "release");
    await waitFor(() => fileExists(goalA.doneMarker), {
      timeoutMs: 30_000,
      message: "project A's scripted model did not finish while project B was open",
    });
    assert.equal(await ui.currentProjectName(), "project-b");

    await ui.openProjectPicker();
    await ui.click('button[aria-label="Open project-a"]');
    await ui.waitForProjectName("project-a");
    await ui.click(`button[title="${goalA.intent}"]`);
    await ui.waitForText(ui.COMMITTED_ASSISTANT, goalA.partial + goalA.rest);
    await ui.waitForText(ui.SESSION_STATUS, "Completed");
    await browser.saveScreenshot(join(artifacts, "05-project-a-complete.png"));

    await ui.quitApp();
    await waitForProcessesGone(appBinary);
    await waitForProcessesGone(sidecarDirectory);
    await waitFor(() => portClosed(port), {
      timeoutMs: 10_000,
      message: `The WebDriver port ${port} stayed open after the app quit`,
    });
  });
});

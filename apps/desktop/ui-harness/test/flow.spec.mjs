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

describe("desktop project flow", () => {
  it("streams a reply, keeps project A running while project B is open, and returns to A", async () => {
    await ui.waitForDisplayed(ui.OPEN_DIRECTORY_BUTTON);
    await openProject(projectA, "project-a");

    await ui.startGoal(goalA.intent);
    await ui.waitForText(ui.USER_MESSAGE, goalA.intent);
    await ui.waitForText(ui.SESSION_STREAM_STATE, "Connected");
    await writeFile(goalA.startMarker, "start");
    await ui.waitForText(ui.TIMELINE, "Response text is arriving.");
    await browser.saveScreenshot(join(artifacts, "02-project-a-streaming.png"));

    await ui.openProjectPicker();
    await openProject(projectB, "project-b");
    assert.equal(await ui.hasText(ui.TIMELINE, goalA.intent), false,
      "project B must not display project A's goal");

    await ui.startGoal(goalB.intent);
    await ui.waitForText(ui.COMMITTED_ASSISTANT, goalB.partial + goalB.rest);
    await browser.saveScreenshot(join(artifacts, "03-project-b-complete.png"));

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
    await browser.saveScreenshot(join(artifacts, "04-project-a-complete.png"));

    await ui.quitApp();
    await waitForProcessesGone(appBinary);
    await waitForProcessesGone(sidecarDirectory);
    await waitFor(() => portClosed(port), {
      timeoutMs: 10_000,
      message: `The WebDriver port ${port} stayed open after the app quit`,
    });
  });
});

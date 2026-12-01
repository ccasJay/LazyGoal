import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { required } from "../support/env.mjs";
import { portClosed, waitFor, waitForProcessesGone } from "../support/processes.mjs";
import * as ui from "../support/ui.mjs";

const scenario = JSON.parse(await readFile(required("UI_HARNESS_SCENARIO"), "utf8"));
const [goalA, goalB, goalC, goalD, goalSteer] = scenario.goals;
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
    const addProvider = await ui.waitForDisplayed('//button[normalize-space(.)="Add Provider"]');
    await addProvider.click();
    const providerMenuItem = '[role="menuitem"]*=OpenAI compatible';
    await browser.execute((button) => button.dispatchEvent(new PointerEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType: "mouse",
      isPrimary: true,
      button: 0,
      buttons: 1,
    })), addProvider);
    await ui.click(providerMenuItem);
    await (await ui.waitForDisplayed('input[id$="-name"]')).setValue("primary");
    await (await ui.waitForDisplayed('input[type="url"]')).setValue("http://127.0.0.1:9/v1");
    await (await ui.waitForDisplayed('input[type="password"]')).setValue("harness-key");
    await ui.click('//button[normalize-space(.)="Add model"]');
    const modelRow = await ui.waitForDisplayed('[data-testid="settings-model-0"]');
    await (await modelRow.$('input[placeholder="Model ID"]')).setValue("harness-model");
    await (await modelRow.$('input[placeholder="Tokens"]')).setValue("200000");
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
    // The embedded Tauri driver can start the packaged app hidden, which pauses WebView animation frames.
    execFileSync("osascript", ["-e", 'tell application id "dev.lazygoal.desktop.uiharness" to activate']);
    await browser.pause(250);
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

    await ui.startGoal(goalC.intent);
    await ui.waitForText(ui.SESSION_STATUS, "Waiting");
    assert.equal(await ui.hasText(ui.COMMITTED_ASSISTANT, goalC.partial + goalC.rest), false,
      "a blocked Goal must wait for its explicit instruction");
    const blockedComposer = await ui.waitForDisplayed('textarea[aria-label="Continue this Run"]');
    const blockedDraft = "Draft belonging only to the first blocked Goal";
    await blockedComposer.setValue(blockedDraft);

    await ui.startGoal(goalD.intent);
    await ui.waitForText(ui.SESSION_STATUS, "Waiting");
    const secondBlockedComposer = await ui.waitForDisplayed('textarea[aria-label="Continue this Run"]');
    assert.equal(await secondBlockedComposer.getValue(), "",
      "switching Goals must not carry the first Goal's blocked draft");
    assert.equal(await ui.hasText(ui.TIMELINE, blockedDraft), false,
      "switching Goals must not submit the first Goal's blocked draft");

    await ui.click(`button[title="${goalC.intent}"]`);
    await ui.waitForText(ui.SESSION_STATUS, "Waiting");
    const resumedComposer = await ui.waitForDisplayed('textarea[aria-label="Continue this Run"]');
    assert.equal(await resumedComposer.getValue(), "",
      "returning to the first Goal must not restore a draft from another Goal");
    await resumedComposer.setValue(goalC.blockedResumeText);
    await ui.click('.composer-actions .send');
    await ui.waitForText(ui.COMMITTED_ASSISTANT, goalC.partial + goalC.rest);
    await ui.waitForText(ui.SESSION_STATUS, "Completed");

    await ui.click(`button[title="${goalD.intent}"]`);
    await ui.waitForText(ui.SESSION_STATUS, "Waiting");
    const finalBlockedComposer = await ui.waitForDisplayed('textarea[aria-label="Continue this Run"]');
    assert.equal(await finalBlockedComposer.getValue(), "");
    await finalBlockedComposer.setValue(goalD.blockedResumeText);
    await ui.click('.composer-actions .send');
    await ui.waitForText(ui.COMMITTED_ASSISTANT, goalD.partial + goalD.rest);
    await ui.waitForText(ui.SESSION_STATUS, "Completed");

    await ui.startGoal(goalSteer.intent);
    await ui.waitForText(ui.USER_MESSAGE, goalSteer.intent);
    await ui.waitForText(ui.SESSION_STREAM_STATE, "Connected");
    await waitFor(() => fileExists(goalSteer.waitingMarker), {
      timeoutMs: 30_000,
      message: "project B's Steer model request did not start",
    });
    await writeFile(goalSteer.startMarker, "start");
    await ui.waitForText(".message.assistant.transient-message .message-body", goalSteer.partial);
    const steerComposer = await ui.waitForDisplayed('textarea[aria-label="Steer this Run"]');
    await steerComposer.setValue(goalSteer.steerText);
    await ui.click('button[aria-label="Send steer"]');
    await ui.waitForText('[aria-label="Pending steer messages"]', `Queued steer (1): ${goalSteer.steerText}`);
    await writeFile(goalSteer.releaseMarker, "release");
    await waitFor(() => fileExists(goalSteer.appliedModelMarker), {
      timeoutMs: 30_000,
      message: "the later model request did not receive the Steer message",
    });
    await ui.waitForText(ui.USER_MESSAGE, goalSteer.steerText);
    await ui.waitForText(ui.TIMELINE, goalSteer.steerResponse);
    await ui.waitForText(ui.SESSION_STATUS, "Completed");
    await browser.saveScreenshot(join(artifacts, "06-project-b-steer-complete.png"));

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

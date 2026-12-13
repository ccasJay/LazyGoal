import assert from "node:assert/strict";
import { realpath, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { portClosed, processesContaining, waitFor, waitForProcessesGone } from "../support/processes.mjs";
import { required } from "../support/env.mjs";
import * as ui from "../support/ui.mjs";

const artifacts = required("UI_HARNESS_ARTIFACTS");
const appBinary = required("UI_HARNESS_APP_BINARY");
const sidecarDirectory = required("UI_HARNESS_SIDECAR_DIRECTORY");
const projectA = required("UI_HARNESS_PROJECT_A");
const port = Number(required("UI_HARNESS_EMBEDDED_PORT"));

const projectName = "picker-project";

describe("desktop project picker", () => {
  it("creates a project from the picker, registers its main folder, and exits through the application quit path", async () => {
    await ui.waitForDisplayed(ui.PICKER_TITLE);
    await ui.waitForText(ui.PICKER_TITLE, "Give your agent a goal");
    await ui.saveViewportScreenshot(join(artifacts, "01-project-picker.png"));

    // 新建项目直接进入项目概览：第一个目录自动成为主目录。
    await ui.createProject(projectName);
    assert.equal(await (await browser.$(ui.NEW_GOAL_BUTTON)).isExisting(), false);
    await browser.waitUntil(async () => (await browser.$(ui.ADD_FOLDER_BUTTON)).isFocused());
    await ui.click('button[aria-label="Set up project folders"]');
    await browser.waitUntil(async () => (await browser.$(ui.ADD_FOLDER_BUTTON)).isFocused());
    await ui.waitForText(ui.PROJECT_OVERVIEW_TITLE, projectName);
    await writeFile(required("UI_HARNESS_PROJECT_FILE"), projectA);
    await ui.click(`button[aria-label="Add folder… in ${projectName}"]`);
    const folderPath = await realpath(projectA);
    await ui.waitForText(ui.FOLDER_PATH, folderPath);
    await ui.waitForText(ui.FOLDER_MAIN_TAG, "Main");
    assert.equal(await (await browser.$(ui.SET_MAIN_FOLDER_BUTTON)).isExisting(), false);
    await ui.addProjectFolder(projectA);
    await ui.waitForText(".project-overview-notice[role=status]:last-of-type", "already in this project");
    await ui.saveViewportScreenshot(join(artifacts, "02-project-overview-main-folder.png"));

    await ui.click(ui.NEW_GOAL_BUTTON);
    const draft = await ui.waitForDisplayed(ui.COMPOSER_TEXTAREA);
    const intent = "Keep this draft while configuring a provider.";
    await draft.setValue(intent);
    const permissions = await ui.waitForDisplayed("button.permission-trigger");
    await permissions.click();
    await ui.waitForDisplayed('[role="dialog"][aria-label="Project permissions"]');
    await browser.keys("Escape");
    await browser.waitUntil(async () => (await permissions.isFocused()) && !await (await browser.$(".permission-popover")).isDisplayed());
    assert.equal(await draft.getValue(), intent);
    await ui.click('//button[normalize-space(.)="Open Settings"]');
    await ui.waitForText(".settings-page-title", "AI");
    await browser.keys("Escape");
    await browser.waitUntil(() => draft.isFocused());
    assert.equal(await draft.getValue(), intent);
    await ui.openProjectOverview(projectName);
    await ui.waitForText(ui.FOLDER_PATH, folderPath);
    await ui.waitForText(ui.FOLDER_MAIN_TAG, "Main");
    await (await browser.$(`button[aria-label="Actions for ${projectName}"]`)).waitForExist({
      timeout: 5_000,
      timeoutMsg: `Project "${projectName}" should remain open after navigating to its overview`,
    });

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

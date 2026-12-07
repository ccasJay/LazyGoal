import assert from "node:assert/strict";
import { realpath } from "node:fs/promises";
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
    await ui.waitForText(ui.PICKER_TITLE, "Open a project");
    await ui.saveViewportScreenshot(join(artifacts, "01-project-picker.png"));

    // 新建项目直接进入项目概览：添加目录后由用户显式设为主目录。
    await ui.createProject(projectName);
    assert.equal(await (await browser.$(ui.NEW_GOAL_BUTTON)).isExisting(), false);
    await ui.click('button[aria-label="Set up project folders"]');
    await browser.waitUntil(async () => (await browser.$(ui.ADD_FOLDER_BUTTON)).isFocused());
    assert.equal(await ui.hasText(".project-page", "This project is closed"), false);
    await ui.addProjectFolder(projectA);
    const folderPath = await realpath(projectA);
    await ui.waitForText(ui.FOLDER_PATH, folderPath);
    assert.equal(await ui.hasText(ui.FOLDER_MAIN_TAG, "Main"), false, "新添加的目录还不是主目录");
    await ui.click(`button[aria-label="Choose main folder in ${projectName}"]`);
    await browser.waitUntil(async () => (await browser.$(ui.SET_MAIN_FOLDER_BUTTON)).isFocused());
    await ui.setMainFolder();
    await ui.saveViewportScreenshot(join(artifacts, "02-project-overview-main-folder.png"));

    await ui.click(ui.NEW_GOAL_BUTTON);
    const draft = await ui.waitForDisplayed(ui.COMPOSER_TEXTAREA);
    const intent = "Keep this draft while configuring a provider.";
    await draft.setValue(intent);
    await ui.click('//button[normalize-space(.)="Open Settings"]');
    await ui.waitForText(".settings-page-title", "AI");
    await browser.keys("Escape");
    await browser.waitUntil(() => draft.isFocused());
    assert.equal(await draft.getValue(), intent);
    await ui.click('.breadcrumb-project');
    await ui.waitForDisplayed(ui.PROJECT_OVERVIEW_TITLE);
    assert.equal(await ui.hasText(".project-page", "This project is closed"), false);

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

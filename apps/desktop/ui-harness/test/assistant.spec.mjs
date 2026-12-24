import assert from "node:assert/strict";
import { realpath, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { portClosed, processesContaining, waitFor, waitForProcessesGone } from "../support/processes.mjs";
import { required } from "../support/env.mjs";
import { waitForDisplayed, waitForText, click, saveViewportScreenshot, quitApp } from "../support/ui.mjs";

const artifacts = required("UI_HARNESS_ARTIFACTS");
const appBinary = required("UI_HARNESS_APP_BINARY");
const sidecarDirectory = required("UI_HARNESS_SIDECAR_DIRECTORY");
const port = Number(required("UI_HARNESS_EMBEDDED_PORT"));
const projectA = required("UI_HARNESS_PROJECT_A");
const projectB = required("UI_HARNESS_PROJECT_B");
const picker = '[aria-label="Environment"]';
const goal = 'textarea[aria-label="Goal"]';
const criteria = 'textarea[aria-label="Acceptance criteria"]';

describe("Assistant desktop entry", () => {
  it("registers two environments, keeps their drafts separate, opens settings and cleans up on quit", async () => {
    await waitForText("h1", "Assistant");
    await saveViewportScreenshot(join(artifacts, "01-assistant-empty.png"));
    await click('//button[normalize-space(.)="New project…"]');
    await (await waitForDisplayed(".new-project-input")).setValue("Alpha");
    await click('//button[normalize-space(.)="Create project"]');
    await waitForDisplayed(goal);
    await click('//button[normalize-space(.)="Folders"]');
    await writeFile(required("UI_HARNESS_PROJECT_FILE"), projectA);
    await click('//button[normalize-space(.)="Add folder…"]');
    await waitForText(".assistant-folder code", await realpath(projectA));
    await waitForText(".assistant-folder-actions", "Main");
    await browser.keys("Escape");
    const alpha = await (await browser.$(picker)).getValue();
    assert.ok(alpha);
    await (await waitForDisplayed(goal)).setValue("Alpha draft");
    await (await waitForDisplayed(criteria)).setValue("Alpha criterion");
    await click('//button[normalize-space(.)="Settings"]');
    await waitForText(".settings-page-title", "AI");
    await browser.keys("Escape");
    assert.equal(await (await browser.$(goal)).getValue(), "Alpha draft");

    await writeFile(required("UI_HARNESS_PROJECT_FILE"), projectB);
    await click('//button[normalize-space(.)="Open folder…"]');
    await browser.waitUntil(async () => {
      const value = await (await browser.$(picker)).getValue();
      return !!value && value !== alpha;
    });
    const beta = await (await browser.$(picker)).getValue();
    await (await waitForDisplayed(goal)).setValue("Beta draft");
    await (await browser.$(picker)).selectByAttribute("value", alpha);
    await browser.waitUntil(async () => (await (await browser.$(goal)).getValue()) === "Alpha draft");
    assert.equal(await (await browser.$(criteria)).getValue(), "Alpha criterion");
    await (await browser.$(picker)).selectByAttribute("value", beta);
    await browser.waitUntil(async () => (await (await browser.$(goal)).getValue()) === "Beta draft");
    assert.equal(await (await browser.$("#dock-chat")).isExisting(), false);
    await saveViewportScreenshot(join(artifacts, "02-assistant-beta.png"));

    assert.ok(processesContaining(appBinary).length > 0);
    assert.ok(processesContaining(sidecarDirectory).length > 0);
    await quitApp();
    await waitForProcessesGone(appBinary);
    await waitForProcessesGone(sidecarDirectory);
    await waitFor(() => portClosed(port), { timeoutMs: 10_000, message: "WebDriver port stayed open" });
  });
});

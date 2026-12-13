import * as ui from "./ui.mjs";

export async function openProject(name, directory) {
  if (!await (await browser.$(ui.projectRowSelector(name))).isExisting()) {
    await ui.createProject(name);
    await ui.addProjectFolder(directory);
    await ui.waitForText(ui.FOLDER_MAIN_TAG, "Main");
  }
  // 名称进入概览；独立箭头不导航。
  const actions = `button[aria-label="Actions for ${name}"]`;
  if (!await (await browser.$(actions)).isExisting()) await ui.openProjectOverview(name);
  await browser.waitUntil(async () => (await browser.$(actions)).isExisting(),
    { timeout: 30_000, timeoutMsg: `project "${name}" did not open` });
}

export async function openAddProviderMenu() {
  const addProvider = await ui.waitForDisplayed('//button[normalize-space(.)="Add Provider"]');
  await addProvider.click();
  await browser.execute((button) => {
    if (button.getAttribute("aria-expanded") === "true") return;
    button.focus();
    button.dispatchEvent(new PointerEvent("pointerdown", {
      bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, buttons: 1,
    }));
  }, addProvider);
}

export async function configurePrimaryModels(models) {
    await ui.click('//button[normalize-space(.)="Settings"]');
    await openAddProviderMenu();
    const customProvider = await ui.waitForDisplayed('[role="menuitem"]*=Custom provider');
    await browser.execute((item) => item.focus(), customProvider);
    await browser.keys("ArrowRight");
    await ui.click('[role="menuitem"]*=OpenAI compatible');
    await (await ui.waitForDisplayed('input[id$="-name"]')).setValue("primary");
    await (await ui.waitForDisplayed('input[type="url"]')).setValue("http://127.0.0.1:9/v1");
    await (await ui.waitForDisplayed('input[type="password"]')).setValue("harness-key");
    for (const [index, id] of models.entries()) {
      await ui.click('//button[normalize-space(.)="Add model"]');
      const row = await ui.waitForDisplayed('[data-testid="settings-model-' + index + '"]');
      await (await row.$('input[placeholder="Model ID"]')).setValue(id);
      await (await row.$('input[placeholder="Tokens"]')).setValue("200000");
    }
    await ui.click('[data-testid="settings-save"]');
    await ui.waitForDisplayed('button[aria-label="Set up connection primary"]');
}

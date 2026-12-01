import assert from "node:assert/strict";
import { test } from "node:test";
import { createSessionModelScenario, SESSION_MODEL_ALPHA } from "../src/scenarios/session-model-scenario";
import { launchEnvironment } from "../src/view-registry";

test("model picker stays anchored and restores focus on Escape", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: SESSION_MODEL_ALPHA.goalId,
    scenario: createSessionModelScenario({ terminal: true }),
  });
  try {
    const { page } = env;
    const trigger = page.getByRole("button", { name: /Change model/ });
    await trigger.waitFor();
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Choose model" });
    await dialog.waitFor();
    const search = dialog.getByRole("combobox", { name: "Search models" });
    assert.equal(await search.evaluate(element => element === document.activeElement), true);
    assert.equal(await trigger.getAttribute("aria-expanded"), "true");
    const animation = await dialog.evaluate(element => {
      const style = getComputedStyle(element);
      return { name: style.animationName, duration: style.animationDuration };
    });
    assert.equal(animation.name, "none");
    assert.equal(animation.duration, "0s");
    const overlay = page.locator('[data-slot="dialog-overlay"]');
    assert.equal(await overlay.count(), 0);
    await search.press("Escape");
    await dialog.waitFor({ state: "detached" });
    assert.equal(await trigger.evaluate(element => element === document.activeElement), true);

    await trigger.click();
    await dialog.waitFor();
    await page.setViewportSize({ width: 320, height: 900 });
    await page.waitForFunction(() => {
      const popup = document.querySelector(".model-picker")?.getBoundingClientRect();
      const anchor = document.querySelector(".current-model-control[aria-expanded=true]")?.getBoundingClientRect();
      return popup && anchor && popup.left >= 0 && popup.right <= innerWidth &&
        popup.bottom <= anchor.top && anchor.top - popup.bottom <= 8;
    });
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally { await env.cleanup(); }
});

test("trajectory event colors remain local and semantic", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "trajectory" });
  try {
    const facts = await env.page.locator(".trajectory-view").evaluate(element => {
      const style = getComputedStyle(element);
      const root = getComputedStyle(document.documentElement);
      return {
        context: style.getPropertyValue("--trajectory-event-context").trim(),
        model: style.getPropertyValue("--trajectory-event-model").trim(),
        tool: style.getPropertyValue("--trajectory-event-tool").trim(),
        outside: root.getPropertyValue("--trajectory-event-model").trim(),
      };
    });
    assert.equal(new Set([facts.context, facts.model, facts.tool]).size, 3);
    assert.equal(facts.outside, "");
    const time = env.page.getByRole("button", { name: "Time", exact: true });
    const sequence = env.page.getByRole("button", { name: "Sequence", exact: true });
    if (await time.isEnabled()) {
      await time.click();
      assert.equal(await time.getAttribute("aria-pressed"), "true");
      await sequence.click();
      assert.equal(await time.getAttribute("aria-pressed"), "false");
    }
    assert.equal(await sequence.getAttribute("aria-pressed"), "true");
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally { await env.cleanup(); }
});

test("shared tokens drive workspace selection and the composer has one focus boundary", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture" });
  try {
    const { page } = env;
    const node = page.locator(".architecture-node").first();
    await node.click();
    await page.waitForFunction(
      () => document.querySelector(".architecture-node")?.getAttribute("aria-pressed") === "true",
    );
    const originalColor = await node.evaluate(element => getComputedStyle(element).backgroundColor);
    await page.evaluate(() => document.documentElement.style.setProperty("--accent-selected", "rgb(100, 110, 120)"));
    assert.equal(await node.evaluate(element => getComputedStyle(element).backgroundColor), "rgb(100, 110, 120)");
    assert.notEqual(originalColor, "rgb(100, 110, 120)");
    await page.getByRole("button", { name: "New goal", exact: true }).click();
    const input = page.getByRole("textbox", { name: "Goal intent" });
    await input.focus();
    const focus = await input.evaluate(element => ({
      input: getComputedStyle(element).outlineStyle,
      group: getComputedStyle(element.closest(".composer")!).outlineStyle,
      focusLine: getComputedStyle(element.closest(".composer")!).borderBottomStyle,
    }));
    assert.equal(focus.input, "none");
    assert.equal(focus.group, "none");
    assert.equal(focus.focusLine, "solid");
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally { await env.cleanup(); }
});

test("settings selection keeps radio semantics and touch targets", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "settings" });
  try {
    const { page } = env;
    page.setDefaultTimeout(5000);
    await page.getByRole("button", { name: "Appearance", exact: true }).click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await page.setViewportSize({ width: 375, height: 812 });
    const standard = page.getByRole("radio", { name: "Standard" });
    const wide = page.getByRole("radio", { name: "Wide" });
    for (const radio of [standard, wide]) {
      const box = await radio.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44);
    }
    await wide.click();
    assert.equal(await wide.getAttribute("data-state"), "checked");
    assert.equal(await standard.getAttribute("data-state"), "unchecked");
    await page.emulateMedia({ forcedColors: "active" });
    const outline = await wide.evaluate(element => getComputedStyle(element).outlineStyle);
    assert.notEqual(outline, "none");
  } finally { await env.cleanup(); }
});

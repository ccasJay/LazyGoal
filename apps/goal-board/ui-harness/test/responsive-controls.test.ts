import assert from "node:assert/strict";
import { test } from "node:test";
import { launchEnvironment } from "../src/view-registry";

test("touch trajectory controls and labels fit narrow screens", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "trajectory" });
  const context = await env.browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  try {
    await context.addCookies(await env.context.cookies());
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(env.server!.launchUrl);
    await page.locator(".trajectory-view").waitFor();
    const sidebar = page.locator(".workspace-sidebar-dialog");
    if (await sidebar.isVisible()) { await page.keyboard.press("Escape"); await sidebar.waitFor({ state: "hidden" }); }
    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 812 });
      const facts = await page.evaluate(() => {
        return {
          viewport: innerWidth,
          search: document.querySelector(".windowbar-search")!.getBoundingClientRect().toJSON(),
          labels: [...document.querySelectorAll(".tr-timeline-labels span")].map(element => element.getBoundingClientRect().toJSON()),
          controls: [...document.querySelectorAll(".tr-toolbar button, .tr-toolbar select")].map(element => element.getBoundingClientRect().toJSON()),
          overflow: document.documentElement.scrollWidth,
        };
      });
      assert.equal(facts.overflow, width);
      assert.ok(facts.search.left >= 0 && facts.search.right <= width);
      assert.ok(facts.labels.every(label => label.left >= 0 && label.right <= width));
      assert.ok(facts.controls.every(control => control.width >= 44 && control.height >= 44), JSON.stringify(facts.controls));
    }
    const compact = page.getByRole("button", { name: "Compact" });
    const before = await compact.getAttribute("aria-pressed");
    await compact.click();
    assert.notEqual(await compact.getAttribute("aria-pressed"), before);
    assert.deepEqual(errors, []);
  } finally { await context.close(); await env.cleanup(); }
});

test("settings close target is touch-sized without enlarging the icon", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "settings" });
  try {
    const close = env.page.getByRole("dialog").getByRole("button", { name: "Close", exact: true });
    const bounds = await close.evaluate(element => {
      const button = element.getBoundingClientRect();
      const icon = element.querySelector("svg")!.getBoundingClientRect();
      return { width: button.width, height: button.height, iconWidth: icon.width, iconHeight: icon.height };
    });
    assert.ok(bounds.width >= 44 && bounds.height >= 44);
    assert.ok(bounds.iconWidth <= 16 && bounds.iconHeight <= 16);
    await close.focus();
    assert.equal(await close.evaluate(element => element === document.activeElement), true);
    await close.click();
    await env.page.getByRole("dialog").waitFor({ state: "detached" });
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally { await env.cleanup(); }
});

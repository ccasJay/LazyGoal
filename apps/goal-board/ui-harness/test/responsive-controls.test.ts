import assert from "node:assert/strict";
import { test } from "node:test";
import { launchEnvironment } from "../src/view-registry";

test("board visibility controls keep their full touch targets inside the group", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "board" });
  try {
    const { page } = env;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await page.setViewportSize({ width: 375, height: 812 });
    const group = page.getByRole("group", { name: "Goal visibility" });
    const targets = await group.getByRole("button").evaluateAll(buttons => buttons.map(button => {
      const parent = button.parentElement!;
      const bounds = button.getBoundingClientRect();
      const innerTop = parent.getBoundingClientRect().top + parent.clientTop;
      return { width: bounds.width, height: bounds.height, clipped: bounds.top < innerTop || bounds.bottom > innerTop + parent.clientHeight };
    }));
    assert.equal(targets.length, 2);
    assert.ok(targets.every(target => target.width >= 44 && target.height >= 44 && !target.clipped), JSON.stringify(targets));
  } finally { await env.cleanup(); }
});

test("session view tabs show keyboard focus and fit on narrow touch screens", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "session" });
  try {
    const { page } = env;
    const activity = page.getByRole("tab", { name: "Activity", exact: true });
    await page.keyboard.press("Tab");
    await activity.focus();
    assert.equal(await activity.getAttribute("aria-selected"), "true");
    const focus = () => activity.evaluate(element => ({
      visible: element.matches(":focus-visible"),
      outline: getComputedStyle(element).outlineStyle,
    }));
    assert.deepEqual(await focus(), { visible: true, outline: "solid" });
    await page.emulateMedia({ forcedColors: "active" });
    assert.deepEqual(await focus(), { visible: true, outline: "solid" });

    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    const tabs = page.locator(".session-tab-buttons").getByRole("tab");
    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 812 });
      const targets = await tabs.evaluateAll(elements => elements.map(element => {
        const bounds = element.getBoundingClientRect();
        const topbar = element.closest(".session-topbar")!.getBoundingClientRect();
        return {
          width: bounds.width, height: bounds.height,
          inside: bounds.left >= topbar.left && bounds.right <= topbar.right &&
            bounds.top >= topbar.top && bounds.bottom <= topbar.bottom,
        };
      }));
      assert.ok(targets.length >= 3);
      assert.ok(targets.every(target => target.width >= 44 && target.height >= 44 && target.inside), JSON.stringify(targets));
    }
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally { await env.cleanup(); }
});

test("trajectory details resize and collapse while keeping the selected event", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "trajectory" });
  try {
    const { page } = env;
    const row = page.locator("#trajectory-event-2");
    const details = page.getByLabel("Trajectory event details");
    const handle = page.getByRole("separator", { name: "Resize trajectory details" });
    const toggle = page.locator(".tr-inspector-toggle");
    const width = () => details.evaluate(element => element.getBoundingClientRect().width);

    await row.click();
    const originalWidth = await width();
    const divider = await handle.boundingBox();
    assert.ok(divider);
    const x = divider.x + divider.width / 2;
    const y = divider.y + divider.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 100, y, { steps: 5 });
    await page.mouse.up();
    assert.ok(await width() > originalWidth + 90);

    await handle.press("ArrowLeft");
    const resizedWidth = await width();
    assert.ok(resizedWidth > originalWidth + 100);
    await toggle.click();
    await details.waitFor({ state: "hidden" });
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    assert.equal(await row.getAttribute("aria-pressed"), "true");

    await toggle.press("Enter");
    await details.waitFor();
    assert.equal(await toggle.getAttribute("aria-expanded"), "true");
    assert.equal(await details.locator("header > span").first().innerText(), "Event #2");
    assert.equal(await width(), resizedWidth);
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally { await env.cleanup(); }
});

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

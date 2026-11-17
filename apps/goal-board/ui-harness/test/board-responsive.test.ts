import assert from "node:assert/strict";
import { test } from "node:test";
import { launchEnvironment } from "../src/view-registry";
import { boardPopulatedScenario } from "../src/scenarios/board-scenarios";

test("board status selection and controls work on touch screens", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "board", scenario: {
    ...boardPopulatedScenario,
    metrics: { ...boardPopulatedScenario.metrics, "goal-auth-jwt": { mode: "error", errorStatus: 503 } },
  } });
  const context = await env.browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  try {
    await context.addCookies(await env.context.cookies());
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    await page.goto(env.server!.launchUrl);
    await page.locator(".board-status-filter select").waitFor({ state: "attached" });
    const sidebar = page.locator(".workspace-sidebar-dialog");
    if (await sidebar.isVisible()) { await page.keyboard.press("Escape"); await sidebar.waitFor({ state: "hidden" }); }
    const status = page.getByRole("combobox", { name: "Goal status" });
    await status.waitFor();
    assert.equal(await status.inputValue(), "Needs input");
    assert.match(await page.locator(".column.is-mobile-selected").innerText(), /Optimize PostgreSQL/);
    await status.selectOption("Completed");
    assert.match(await page.locator(".column.is-mobile-selected").innerText(), /Add dark theme/);
    await status.selectOption("Ready");
    assert.match(await page.locator(".column.is-mobile-selected").innerText(), /No goals here/);
    await page.getByRole("textbox", { name: "Filter goals" }).fill("authentication");
    assert.equal(await status.inputValue(), "Running");
    await page.getByRole("button", { name: /Reload metrics for Implement user authentication/ }).waitFor();
    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 812 });
      const facts = await page.evaluate(() => {
        const selectors = [".windowbar-search", ".view-segmented button", ".toolbar .search", ".refresh-button", ".board-status-filter select", ".column.is-mobile-selected .goal-card-options", ".column.is-mobile-selected .goal-metrics-reload"];
        return { overflow: document.documentElement.scrollWidth, controls: selectors.flatMap(selector => [...document.querySelectorAll(selector)].map(el => ({ selector, ...el.getBoundingClientRect().toJSON() }))) };
      });
      assert.equal(facts.overflow, width);
      assert.ok(facts.controls.every(rect => rect.width >= 44 && rect.height >= 44 && rect.left >= 0 && rect.right <= width), JSON.stringify(facts.controls));
    }
    const options = page.locator(".column.is-mobile-selected .goal-card-options");
    await options.focus();
    assert.equal(await options.evaluate(el => el === document.activeElement), true);
    await page.keyboard.press("Enter");
    await page.getByRole("menu").waitFor();
    await page.keyboard.press("Escape");
    await page.route("**/goals/goal-auth-jwt/metrics", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(boardPopulatedScenario.metrics!["goal-auth-jwt"]!.data!) }));
    await page.getByRole("button", { name: /Reload metrics for Implement user authentication/ }).click();
    await page.getByText("Metrics unavailable").waitFor({ state: "hidden" });
  } finally { await context.close(); await env.cleanup(); }
});

test("desktop keeps compact empty columns and separates coverage from status", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "board", scenario: boardPopulatedScenario });
  try {
    const { page } = env;
    const empty = await page.locator(".column.is-empty").first().boundingBox();
    const filled = await page.locator(".column:not(.is-empty)").first().boundingBox();
    assert.ok(empty && filled && empty.width < filled.width);
    assert.equal(await page.getByRole("combobox", { name: "Goal status" }).isVisible(), false);
    assert.equal(await page.getByRole("textbox", { name: "Filter goals" }).count(), 1);
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally { await env.cleanup(); }
});

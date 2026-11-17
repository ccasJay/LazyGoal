import assert from "node:assert/strict";
import { test } from "node:test";
import { launchEnvironment } from "../src/view-registry";
import { boardPopulatedScenario } from "../src/scenarios/board-scenarios";

const goals = boardPopulatedScenario.goals!.data!.goals;
const original = goals[0]!;
const metrics = boardPopulatedScenario.metrics![original.goalId]!;

test("goal cards align while allowing extra content to grow", { timeout: 30_000 }, async () => {
  const second = { ...original, goalId: "goal-short-title", intent: "Short title" };
  const env = await launchEnvironment({ view: "board", scenario: {
    ...boardPopulatedScenario,
    goals: { data: { unreadableCount: 0, goals: [original, second] } },
    metrics: { [original.goalId]: metrics, [second.goalId]: { data: { ...metrics.data!, goalId: second.goalId } } },
  } });
  try {
    const { page } = env;
    const cards = page.locator(".goal-card");
    await cards.first().locator(".card-metrics strong").first().waitFor();
    await cards.nth(1).locator(".card-metrics strong").first().waitFor();
    const measure = () => cards.evaluateAll(nodes => nodes.map(node => {
      const box = node.getBoundingClientRect();
      const footer = node.querySelector(".card-footer")!.getBoundingClientRect();
      return { height: box.height, footer: footer.bottom - box.top, scroll: node.scrollHeight, client: node.clientHeight };
    }));
    let sizes = await measure();
    assert.equal(sizes[0]!.height, sizes[1]!.height);
    assert.equal(sizes[0]!.footer, sizes[1]!.footer);
    await cards.first().locator(".card-metrics").evaluate(element => {
      const coverage = document.createElement("span");
      coverage.className = "metric-coverage";
      coverage.textContent = "Partial coverage: ".repeat(30);
      element.appendChild(coverage);
    });
    sizes = await measure();
    assert.ok(sizes[0]!.height > sizes[1]!.height);
    assert.ok(sizes[0]!.scroll <= sizes[0]!.client + 1);
    const selected = page.getByRole("button", { name: "Active", exact: true });
    const other = page.getByRole("button", { name: /Archived/ }).first();
    assert.equal(await selected.getAttribute("aria-pressed"), "true");
    await other.hover();
    const states = await Promise.all([selected, other].map(locator => locator.evaluate(element => {
      const style = getComputedStyle(element);
      return { weight: style.fontWeight, background: style.backgroundColor };
    })));
    assert.notEqual(states[0]!.weight, states[1]!.weight);
    await other.focus();
    assert.equal(await other.evaluate(element => element.matches(":focus-visible")), true);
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

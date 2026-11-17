import assert from "node:assert/strict";
import { test } from "node:test";
import { launchEnvironment, VIEW_REGISTRY } from "../src/view-registry";

test("the event inspector distinguishes recorded Step from its display group", { timeout: 30_000 }, async () => {
  const original = VIEW_REGISTRY.trajectory.defaultScenario;
  const id = "goal-trajectory-audit";
  const pageData = original.trajectories![id]!.data!;
  const env = await launchEnvironment({ view: "trajectory", scenario: {
    ...original,
    trajectories: { [id]: { data: { ...pageData, entries: pageData.entries.map(entry => entry.sequence === 2 ? { ...entry, stepIndex: 3 } : entry) } } },
  } });
  try {
    const row = env.page.locator("#trajectory-event-3");
    await row.waitFor();
    assert.match(await row.locator("xpath=ancestor::section[contains(@class,'ct-step-group')]").innerText(), /Step 3/);
    await row.click();
    await env.page.locator(".tr-detail-context").getByText("Step 3 (display group)").waitFor();
    await env.page.locator(".tr-toolbar select").selectOption("decision");
    await env.page.locator("#trajectory-event-3").waitFor();
    await env.page.locator("#trajectory-event-3").click();
    await env.page.locator(".tr-detail-context").getByText("Not recorded").waitFor();
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally { await env.cleanup(); }
});

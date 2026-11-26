import assert from "node:assert/strict";
import { test } from "node:test";
import { sessionWaitingScenario } from "../src/scenarios/session-scenarios";
import { boardPopulatedScenario, workspaceArchiveScenario } from "../src/scenarios/board-scenarios";
import { launchEnvironment } from "../src/view-registry";
import { workspacePreferenceCookieName } from "../../src/workspace-preferences";

test("workspace opens Architecture, a searched Goal opens its session, and closing returns to Architecture", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture" });
  const { page } = env;
  page.setDefaultTimeout(5_000);

  try {
    assert.equal(await page.locator("main h1").innerText(), "Architecture");
    await page.locator(".architecture-canvas").waitFor();

    await page.locator(".workspace-search").click();
    const searchDialog = page.locator(".goal-search-dialog");
    await searchDialog.waitFor();
    await searchDialog.locator("input").fill("dark theme");
    await searchDialog.getByRole("option", { name: /Add dark theme/ }).click();

    const session = page.locator(".session").first();
    await session.waitFor();
    assert.match(await page.locator(".breadcrumb-current").innerText(), /Add dark theme/);

    await page.getByRole("button", { name: "Close session" }).click();
    await page.locator(".architecture-canvas").waitFor();
    assert.equal(await page.locator("main h1").innerText(), "Architecture");
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

test("a Goal archived from its session can be found and unarchived from search", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: "goal-dark-mode",
    scenario: workspaceArchiveScenario,
  });
  const { page } = env;
  page.setDefaultTimeout(5_000);

  try {
    await page.getByRole("button", { name: "Goal information and permissions" }).click();
    await page.locator(".detail-panel").waitFor();
    await page.getByRole("button", { name: "Archive goal" }).click();
    await page.getByRole("button", { name: "Unarchive goal" }).waitFor();

    await page.getByRole("button", { name: "Close Goal information" }).click();
    await page.getByRole("button", { name: "Close session" }).click();
    await page.locator(".architecture-canvas").waitFor();

    await page.locator(".workspace-search").click();
    const searchDialog = page.locator(".goal-search-dialog");
    await searchDialog.waitFor();
    await searchDialog.locator("input").fill("dark theme");
    const archivedGoal = searchDialog.getByRole("option", { name: /Add dark theme/ });
    await archivedGoal.waitFor();
    assert.match(await archivedGoal.innerText(), /Archived/);
    await archivedGoal.click();

    await page.locator(".session").waitFor();
    await page.getByRole("button", { name: "Goal information and permissions" }).click();
    await page.getByRole("button", { name: "Unarchive goal" }).click();
    await page.getByRole("button", { name: "Archive goal" }).waitFor();
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

test("search explains saved Goals that cannot be read", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "architecture",
    scenario: {
      ...boardPopulatedScenario,
      goals: { data: { ...boardPopulatedScenario.goals!.data!, unreadableCount: 2 } },
    },
  });
  const { page } = env;
  page.setDefaultTimeout(5_000);

  try {
    await page.locator(".workspace-search").click();
    const notice = page.locator(".goal-search-notice");
    await notice.waitFor();
    assert.match(await notice.innerText(), /2 saved Goals could not be read/);
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

test("a saved Board session preference restores Activity for the same Goal", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "session", scenario: sessionWaitingScenario });
  const { page } = env;
  page.setDefaultTimeout(5_000);

  try {
    const workspaceRoot = env.server?.getScenario().workspace?.data?.workspaceRoot;
    assert.ok(workspaceRoot);
    const url = new URL(page.url());
    await env.context.addCookies([{
      name: workspacePreferenceCookieName(workspaceRoot),
      value: encodeURIComponent(JSON.stringify({
        sidebarCollapsed: false,
        activityWidth: "standard",
        selectedGoalId: "goal-session-waiting",
        view: "Board",
      })),
      domain: url.hostname,
      path: "/",
    }]);
    await page.reload({ waitUntil: "domcontentloaded" });

    await page.locator(".session").waitFor();
    assert.match(await page.locator(".breadcrumb-current").innerText(), /payment/i);
    const activeTab = page.locator(".session-tab-buttons button[aria-selected='true']");
    await activeTab.waitFor();
    assert.equal(await activeTab.getAttribute("aria-label"), "Activity");
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "@playwright/test";
import { sessionWaitingScenario } from "../src/scenarios/session-scenarios";
import { boardPopulatedScenario, workspaceArchiveScenario } from "../src/scenarios/board-scenarios";
import { architectureViewStateScenario } from "../src/scenarios";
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

test("Architecture restores level, selection, zoom, arrows and scroll after a Goal round trip", { timeout: 40_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureViewStateScenario });
  const { page } = env;
  page.setDefaultTimeout(5_000);

  try {
    let graphRequests = 0;
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/project/architecture") graphRequests += 1;
    });
    await openRuntimeFiles(page);
    const connectionKey = "packages/runtime/src/a1.ts->packages/runtime/src/b1.ts";
    await page.locator(`.architecture-edge-pointer[data-connection-key="${connectionKey}"]`).press("Enter");
    const detailBefore = await page.locator(".architecture-detail-item").first().innerText();
    assert.match(detailBefore, /packages\/runtime\/src\/a1\.ts/);

    const zoomIn = page.getByRole("button", { name: "Zoom in" });
    await zoomIn.click();
    await zoomIn.click();
    const arrows = page.getByRole("button", { name: "Show arrows", exact: true });
    await arrows.click();

    const canvas = page.locator(".architecture-canvas");
    const overflow = await canvas.evaluate((element) => ({
      left: element.scrollWidth - element.clientWidth,
      top: element.scrollHeight - element.clientHeight,
    }));
    assert.ok(overflow.left > 100, `expected horizontal overflow, got ${overflow.left}`);
    assert.ok(overflow.top > 100, `expected vertical overflow, got ${overflow.top}`);
    await canvas.evaluate((element) => element.scrollTo({ left: 240, top: 180 }));
    const savedScroll = await canvas.evaluate((element) => ({
      left: element.scrollLeft,
      top: element.scrollTop,
    }));
    assert.ok(savedScroll.left > 0 && savedScroll.top > 0);

    await page.locator(".workspace-search").click();
    const searchDialog = page.locator(".goal-search-dialog");
    await searchDialog.waitFor();
    await searchDialog.locator("input").fill("dark theme");
    await searchDialog.getByRole("option", { name: /Add dark theme/ }).click();
    await page.locator(".session").first().waitFor();

    assert.ok(env.server);
    env.server.updateScenario({
      ...architectureViewStateScenario,
      architectureRevision: { data: { sourceRevision: "fixture-source-changed-while-away" } },
    });
    const requestsBeforeReturn = graphRequests;
    await page.getByRole("button", { name: "Close session" }).click();
    await waitForRestoredLevel(page, "runtime");
    await page.locator(".architecture-update-available").waitFor();
    assert.equal(graphRequests, requestsBeforeReturn, "returning to Architecture only checks the source revision");

    assert.equal(await page.locator(".architecture-zoom-value").innerText(), "120%");
    assert.equal(await arrows.getAttribute("aria-pressed"), "false");
    assert.equal(await page.locator(".architecture-details h2").innerText(), "Connection details");
    assert.equal(await page.locator(".architecture-detail-item").first().innerText(), detailBefore);
    await waitForCanvasScroll(page, savedScroll);
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

async function openRuntimeFiles(page: Page): Promise<void> {
  const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
  await packages.waitFor();
  await packages.locator(".architecture-node").dblclick();
  const runtime = page.locator('.architecture-node-shell[data-node-id="packages/runtime"]');
  await runtime.waitFor();
  await runtime.locator(".architecture-node").dblclick();
  await page.locator('.architecture-node-shell[data-node-id="packages/runtime/src/a1.ts"]').waitFor();
}

async function waitForRestoredLevel(page: Page, label: string): Promise<void> {
  await page.waitForFunction(
    (expected) => document.querySelector(".architecture-breadcrumb-current")?.textContent === expected,
    label,
    { timeout: 5_000 },
  );
}

async function waitForCanvasScroll(page: Page, expected: { left: number; top: number }): Promise<void> {
  await page.waitForFunction(
    (target) => {
      const element = document.querySelector(".architecture-canvas");
      return element instanceof HTMLElement
        && Math.abs(element.scrollLeft - target.left) <= 1
        && Math.abs(element.scrollTop - target.top) <= 1;
    },
    expected,
    { timeout: 5_000 },
  );
}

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

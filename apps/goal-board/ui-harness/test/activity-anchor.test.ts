import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "@playwright/test";
import {
  OLDER_ACTIVITY_ITEM_ID,
  SESSION_PAGED_GOAL_ID,
  sessionCommandScenario,
  sessionOlderActivityScenario,
  sessionPagedActivityScenario,
} from "../src/scenarios";
import { launchEnvironment } from "../src/view-registry";

/** 让时间线内部比视口更高，从而产生真实滚动位置。 */
async function makeTimelineScrollable(page: Page, height: number): Promise<void> {
  await page.locator(".timeline").evaluate((element, spacerHeight) => {
    const spacer = document.createElement("div");
    spacer.id = "activity-anchor-spacer";
    spacer.style.height = `${spacerHeight}px`;
    element.querySelector(".session-timeline-feed")!.append(spacer);
  }, height);
  await page.waitForFunction(() => {
    const element = document.querySelector<HTMLElement>(".timeline");
    return element !== null && element.scrollHeight > element.clientHeight;
  });
}

async function waitForScrollTop(page: Page, top: "bottom" | number): Promise<void> {
  await page.waitForFunction((target) => {
    const element = document.querySelector<HTMLElement>(".timeline");
    if (element === null) return false;
    const expected = target === "bottom"
      ? element.scrollHeight - element.clientHeight
      : target;
    return Math.abs(element.scrollTop - expected) < 2;
  }, top);
}

async function settleLayout(page: Page): Promise<void> {
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
}

/** 读取稳定项相对时间线视口顶部的位置。 */
async function viewportOffset(page: Page, itemId: string): Promise<number> {
  return page.evaluate((id) => {
    const item = document.querySelector<HTMLElement>(`[data-item-id="${id}"]`);
    const timeline = document.querySelector<HTMLElement>(".timeline");
    if (item === null || timeline === null) throw new Error("anchor_not_found");
    return item.getBoundingClientRect().top - timeline.getBoundingClientRect().top;
  }, itemId);
}

test("scrolling to the top loads an older page and keeps the reading anchor", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: SESSION_PAGED_GOAL_ID,
    scenario: sessionPagedActivityScenario,
  });
  const { page, server } = env;
  assert.ok(server);
  try {
    const historyReads: string[] = [];
    page.on("request", (request) => {
      const url = request.url();
      if (url.includes("/activity") && url.includes("before=")) historyReads.push(url);
    });
    await page.locator('[data-item-id="item-command-user-1"]').waitFor();
    await page.getByRole("button", { name: "Load earlier activity" }).waitFor();
    assert.equal(await page.locator(`[data-item-id="${OLDER_ACTIVITY_ITEM_ID}"]`).count(), 0,
      "the first screen does not contain the older page");
    await makeTimelineScrollable(page, 1600);
    await waitForScrollTop(page, "bottom");
    const readsBeforeScroll = historyReads.length;

    server.updateScenario(sessionOlderActivityScenario);
    const anchorItemId = await page.locator("button.timeline-run-summary").getAttribute("data-item-id");
    assert.ok(anchorItemId !== null);
    const scrollTop = await page.locator(".timeline").evaluate((element) => {
      element.scrollTop = 0;
      return element.scrollTop;
    });
    assert.equal(scrollTop, 0);
    const anchorBefore = await viewportOffset(page, anchorItemId);

    const older = page.locator(`[data-item-id="${OLDER_ACTIVITY_ITEM_ID}"]`);
    await older.waitFor();
    await settleLayout(page);
    assert.ok(historyReads.length > readsBeforeScroll, "the scroll position triggered the earlier read");
    const order = await page.evaluate((olderId) => {
      const olderItem = document.querySelector(`[data-item-id="${olderId}"]`)!;
      const firstScreenItem = document.querySelector('[data-item-id="item-command-user-1"]')!;
      return olderItem.compareDocumentPosition(firstScreenItem) === Node.DOCUMENT_POSITION_FOLLOWING
        ? "before" : "after";
    }, OLDER_ACTIVITY_ITEM_ID);
    assert.equal(order, "before", "the older page is inserted before the existing records");
    const anchorAfter = await viewportOffset(page, anchorItemId);
    assert.ok(Math.abs(anchorAfter - anchorBefore) <= 2,
      `the reading anchor moved from ${anchorBefore} to ${anchorAfter}`);
  } finally {
    await env.cleanup();
  }
});

test("collapsing and expanding a Run keeps the clicked entry in place", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: SESSION_PAGED_GOAL_ID,
    scenario: sessionCommandScenario,
  });
  const { page } = env;
  try {
    await page.locator("button.timeline-run-summary").waitFor();
    await makeTimelineScrollable(page, 1600);
    await waitForScrollTop(page, "bottom");
    await page.locator(".timeline").evaluate((element) => { element.scrollTop = 0; });
    await page.getByRole("button", { name: "Jump to latest" }).waitFor();
    const summary = page.locator("button.timeline-run-summary");
    const itemId = await summary.getAttribute("data-item-id");
    assert.ok(itemId !== null);
    const offsetBefore = await viewportOffset(page, itemId);
    assert.equal(await summary.getAttribute("aria-expanded"), "true");

    await summary.click();
    await page.waitForFunction(() => document.querySelector("button.timeline-run-summary")?.getAttribute("aria-expanded") === "false");
    await settleLayout(page);
    assert.ok(Math.abs(await viewportOffset(page, itemId) - offsetBefore) <= 2,
      "collapsing the Run keeps the clicked entry in place");

    await summary.click();
    await page.waitForFunction(() => document.querySelector("button.timeline-run-summary")?.getAttribute("aria-expanded") === "true");
    await settleLayout(page);
    assert.ok(Math.abs(await viewportOffset(page, itemId) - offsetBefore) <= 2,
      "expanding the Run keeps the clicked entry in place");
  } finally {
    await env.cleanup();
  }
});

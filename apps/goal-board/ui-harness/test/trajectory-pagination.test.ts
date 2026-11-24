import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "@playwright/test";
import type { BrowserTrajectoryPage } from "../../../../packages/web-contracts/src/index";
import { launchEnvironment } from "../src/view-registry";
import {
  installTrajectoryPaging,
  TRAJECTORY_PAGE_PATH,
  trajectoryPagedScenario,
} from "../src/scenarios/trajectory-pagination";

const GOAL_ID = "goal-trajectory-audit";
const RUN_ID = "run-audit-1";

/** 断言分页按钮的可用状态。 */
async function assertPageButton(page: Page, name: string, enabled: boolean): Promise<void> {
  const disabled = await page.getByRole("button", { name }).isDisabled();
  assert.equal(disabled, !enabled, `${name} should be ${enabled ? "enabled" : "disabled"}`);
}

/** 读取当前获得焦点的轨迹事件行。 */
function focusedEventId(page: Page): Promise<string | null> {
  return page.evaluate(() => document.activeElement?.id ?? null);
}

/** 读取分页位置的无障碍标签。 */
async function viewingThrough(page: Page): Promise<string | null> {
  return page.locator(".tr-page-count").getAttribute("aria-label");
}

/** 一条与当前筛选无关的旧查询页面；若被误用，事件行与计数都会明显不同。 */
function supersededPage(): BrowserTrajectoryPage {
  return {
    goalId: GOAL_ID,
    run: { runId: RUN_ID, status: "completed", current: true, committedThroughSequence: 4 },
    entries: [101, 102].map(sequence => ({
      eventId: `evt-${sequence}`,
      sequence,
      occurredAt: "2026-01-01T10:01:00.000Z",
      eventType: "model_request",
      category: "memory" as const,
      title: `Memory ${sequence}`,
      preview: `Superseded event ${sequence}`,
      previewTruncated: false,
    })),
    total: 102,
    committedCount: 102,
    committedThroughSequence: 4,
    previousCursor: null,
    nextCursor: null,
    locatedSequence: null,
  };
}

test("a superseded trajectory page response leaves the current window untouched", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "trajectory" });
  const { page } = env;
  try {
    await page.locator("#trajectory-event-1").waitFor();

    let releasePage!: () => void;
    const pageReleased = new Promise<void>(resolve => { releasePage = resolve; });
    let markRequested!: () => void;
    const requestReceived = new Promise<void>(resolve => { markRequested = resolve; });
    let markSettled!: () => void;
    const requestSettled = new Promise<void>(resolve => { markSettled = resolve; });

    await page.route(url => url.pathname === TRAJECTORY_PAGE_PATH, async route => {
      const request = new URL(route.request().url());
      if (request.searchParams.get("category") !== "memory") {
        await route.continue();
        return;
      }
      markRequested();
      await pageReleased;
      try {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(supersededPage()),
        });
      } catch {
        // 浏览器已取消旧请求，同样符合预期。
      } finally {
        markSettled();
      }
    });

    await page.locator("#trajectory-category-select").selectOption("memory");
    await requestReceived;
    await page.locator("#trajectory-category-select").selectOption("decision");
    await page.locator("#trajectory-event-2").waitFor();
    const coverage = page.locator(".tr-coverage");
    await page.waitForFunction(() => document.querySelector(".tr-coverage")?.textContent?.includes("of 4 matches"));
    const stableCoverage = await coverage.innerText();
    assert.equal(await viewingThrough(page), "Viewing through 4 of 4 events");

    await page.locator("#trajectory-event-3").click();
    await page.locator(".tr-inspector header").getByText("Event #3").waitFor();

    releasePage();
    await requestSettled;
    await page.waitForTimeout(200);

    assert.equal(await page.locator("#trajectory-event-101").count(), 0, "superseded events must not be rendered");
    assert.equal(await coverage.innerText(), stableCoverage);
    assert.equal(await viewingThrough(page), "Viewing through 4 of 4 events");
    assert.equal(await page.locator(".tr-page-count").innerText(), "4 / 4");
    assert.equal(await page.locator(".tr-feedback").count(), 0, "a superseded request must not surface an error");
    assert.match(await page.locator(".tr-inspector header").innerText(), /Event #3/);
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

test("trajectory paging carries the commit watermark and reuses retained pages", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "trajectory", scenario: trajectoryPagedScenario });
  const { page } = env;
  try {
    await page.locator("#trajectory-event-1").waitFor();
    assert.equal(await viewingThrough(page), "Viewing through 2 of 6 events");
    await assertPageButton(page, "Earlier events", false);
    await assertPageButton(page, "Later events", true);

    const paging = await installTrajectoryPaging(page);
    await page.getByRole("button", { name: "Later events" }).click();
    await page.locator("#trajectory-event-3").waitFor();

    assert.equal(paging.requests.length, 1);
    const request = paging.requests[0]!;
    assert.equal(request.searchParams.get("runId"), RUN_ID);
    assert.equal(request.searchParams.get("cursor"), "page-after-2");
    assert.equal(request.searchParams.get("direction"), "forward");
    assert.equal(request.searchParams.get("watermark"), "6", "a cursor request must pin the displayed commit boundary");
    assert.equal(request.searchParams.get("category"), null);
    assert.equal(await viewingThrough(page), "Viewing through 4 of 6 events");
    assert.equal(await focusedEventId(page), "trajectory-event-3");

    await page.getByRole("button", { name: "Earlier events" }).click();
    await page.waitForFunction(() => document.activeElement?.id === "trajectory-event-1");
    assert.equal(paging.requests.length, 1, "returning to a retained page must not request again");
    assert.equal(await viewingThrough(page), "Viewing through 2 of 6 events");
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

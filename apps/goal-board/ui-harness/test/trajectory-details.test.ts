import assert from "node:assert/strict";
import { test } from "node:test";
import type { BrowserTrajectoryDetail, BrowserTrajectoryPage } from "../../../../packages/web-contracts/src/index";
import { launchEnvironment } from "../src/view-registry";
import { trajectoryScenario } from "../src/scenarios/trajectory-scenarios";
import { TRAJECTORY_PAGE_PATH } from "../src/scenarios/trajectory-pagination";

const GOAL_ID = "goal-trajectory-audit";
const CURRENT_RUN_ID = "run-audit-1";
const EARLIER_RUN_ID = "run-audit-0";
function trajectoryFixtures(): { readonly page: BrowserTrajectoryPage; readonly detail: BrowserTrajectoryDetail } {
  const page = trajectoryScenario.trajectories?.[GOAL_ID]?.data;
  const detail = trajectoryScenario.trajectoryDetails?.[`${GOAL_ID}:2`]?.data;
  if (page === undefined || detail === undefined) throw new Error("trajectory_fixture_incomplete");
  return { page, detail };
}

const { page: currentTrajectory, detail: currentDetail } = trajectoryFixtures();

function detailWithInput(sequence: number): BrowserTrajectoryDetail {
  return {
    ...currentDetail,
    event: {
      ...currentDetail.event,
      eventId: `evt-${sequence}`,
      sequence,
    },
    input: { prompt: `Recorded input for event ${sequence}` },
  };
}

function earlierRunPage(): BrowserTrajectoryPage {
  return {
    ...currentTrajectory,
    run: { ...currentTrajectory.run, runId: EARLIER_RUN_ID, current: false },
    entries: currentTrajectory.entries.map(entry => ({
      ...entry,
      eventId: `earlier-${entry.eventId}`,
      runId: EARLIER_RUN_ID,
      title: `Earlier ${entry.title}`,
    })),
  };
}

test("a late page from the previous Run cannot replace its new Run or open detail", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "trajectory",
    scenario: {
      ...trajectoryScenario,
      trajectoryRuns: {
        [GOAL_ID]: {
          data: {
            runs: [
              { runId: CURRENT_RUN_ID, status: "completed", current: true, committedThroughSequence: 4 },
              { runId: EARLIER_RUN_ID, status: "completed", current: false, committedThroughSequence: 4 },
            ],
            nextOffset: null,
          },
        },
      },
    },
  });
  const { page } = env;
  try {
    await page.locator("#trajectory-event-1").waitFor();

    let releaseOldPage!: () => void;
    const heldPage = new Promise<void>(resolve => { releaseOldPage = resolve; });
    let markOldRequest!: () => void;
    const oldRequestReceived = new Promise<void>(resolve => { markOldRequest = resolve; });
    let markOldSettled!: () => void;
    const oldRequestSettled = new Promise<void>(resolve => { markOldSettled = resolve; });

    await page.route(url => url.pathname === TRAJECTORY_PAGE_PATH, async route => {
      const request = new URL(route.request().url());
      if (request.searchParams.get("runId") !== EARLIER_RUN_ID) {
        await route.continue();
        return;
      }
      markOldRequest();
      await heldPage;
      try {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(earlierRunPage()),
        });
      } catch {
        // The browser may cancel the superseded request before it is released.
      } finally {
        markOldSettled();
      }
    });

    await page.getByRole("combobox", { name: "Select trajectory run" }).selectOption(EARLIER_RUN_ID);
    await oldRequestReceived;
    await page.getByRole("combobox", { name: "Select trajectory run" }).selectOption(CURRENT_RUN_ID);
    await page.locator("#trajectory-event-1").waitFor();
    await page.locator("#trajectory-event-2").click();
    await page.locator(".tr-inspector header").getByText("Event #2").waitFor();

    releaseOldPage();
    await oldRequestSettled;
    await page.waitForTimeout(150);

    assert.equal(await page.locator("#trajectory-event-1").innerText().then(text => text.includes("Earlier")), false);
    assert.equal(await page.locator(".tr-source span[title]").getAttribute("title"), `${GOAL_ID}/${CURRENT_RUN_ID}.jsonl`);
    assert.equal(await page.locator(".tr-page-count").innerText(), "4 / 4");
    assert.match(await page.locator(".tr-inspector header").innerText(), /Event #2/);
    assert.equal(await page.locator(".tr-detail-title code").innerText(), currentDetail.event.eventId);
    assert.equal(await page.locator(".tr-feedback").count(), 0);
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

for (const obsoleteResponse of ["success", "error"] as const) {
  test(`a late ${obsoleteResponse} detail response cannot replace the newly selected event`, { timeout: 30_000 }, async () => {
    const env = await launchEnvironment({
      view: "trajectory",
      scenario: {
        ...trajectoryScenario,
        trajectoryDetails: {
          ...trajectoryScenario.trajectoryDetails,
          [`${GOAL_ID}:2`]: { data: detailWithInput(2) },
        },
      },
    });
    const { page } = env;
    try {
      await page.locator("#trajectory-event-2").waitFor();
      let releaseOldDetail!: () => void;
      const heldDetail = new Promise<void>(resolve => { releaseOldDetail = resolve; });
      let markOldDetail!: () => void;
      const oldDetailReceived = new Promise<void>(resolve => { markOldDetail = resolve; });
      let markOldDetailSettled!: () => void;
      const oldDetailSettled = new Promise<void>(resolve => { markOldDetailSettled = resolve; });

      await page.route(url => url.pathname.endsWith("/trajectory/events/2"), async route => {
        markOldDetail();
        await heldDetail;
        try {
          if (obsoleteResponse === "error") {
            await route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
          } else {
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify(currentDetail),
            });
          }
        } catch {
          // The browser may cancel the superseded request before it is released.
        } finally {
          markOldDetailSettled();
        }
      });

      await page.locator("#trajectory-event-2").click();
      await oldDetailReceived;
      await page.locator("#trajectory-event-3").click();
      await page.locator(".tr-detail-title code").getByText("evt-3").waitFor();
      await page.locator(".tr-detail-body").getByText("run_started").waitFor();
      releaseOldDetail();
      await oldDetailSettled;
      await page.waitForTimeout(150);

      assert.equal(await page.locator(".tr-detail-title code").innerText(), "evt-3");
      assert.equal(await page.locator(".tr-detail-body [role=alert]").count(), 0);
      assert.equal(env.diagnostics.hasFailures(), false);
    } finally {
      await env.cleanup();
    }
  });
}

test("loading a newly selected event immediately hides the previous detail", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "trajectory",
    scenario: {
      ...trajectoryScenario,
      trajectoryDetails: {
        ...trajectoryScenario.trajectoryDetails,
        [`${GOAL_ID}:2`]: { data: detailWithInput(2) },
      },
    },
  });
  const { page } = env;
  try {
    await page.locator("#trajectory-event-2").waitFor();
    let releaseDetail!: () => void;
    const heldDetail = new Promise<void>(resolve => { releaseDetail = resolve; });
    let markRequested!: () => void;
    const requestReceived = new Promise<void>(resolve => { markRequested = resolve; });
    let markSettled!: () => void;
    const requestSettled = new Promise<void>(resolve => { markSettled = resolve; });

    await page.route(url => url.pathname.endsWith("/trajectory/events/3"), async route => {
      markRequested();
      await heldDetail;
      try {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ ...currentDetail, event: { ...currentDetail.event, eventId: "evt-3", sequence: 3 } }),
        });
      } finally {
        markSettled();
      }
    });

    await page.locator("#trajectory-event-2").click();
    await page.getByRole("tab", { name: "Input" }).click();
    await page.getByText("Recorded input for event 2").waitFor();
    assert.equal(await page.getByRole("button", { name: "Copy JSON" }).isDisabled(), false);
    await page.getByRole("button", { name: "Next trajectory event" }).click();
    await page.locator(".tr-inspector header").getByText("Event #3").waitFor();
    await requestReceived;

    assert.notEqual(await page.locator(".tr-detail-title code").innerText(), "evt-2");
    await page.locator(".tr-detail-body [role=status]").getByText("Loading recorded details…").waitFor();
    assert.equal(await page.getByText("Recorded input for event 2").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Copy JSON" }).isDisabled(), true);

    releaseDetail();
    await requestSettled;
    await page.locator(".tr-detail-title code").getByText("evt-3").waitFor();
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

test("event navigation restores an available tab preference while direct selection resets it", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "trajectory",
    scenario: {
      ...trajectoryScenario,
      trajectoryDetails: {
        ...trajectoryScenario.trajectoryDetails,
        [`${GOAL_ID}:2`]: { data: detailWithInput(2) },
        [`${GOAL_ID}:4`]: { data: detailWithInput(4) },
      },
    },
  });
  const { page } = env;
  try {
    const firstEvent = page.locator("#trajectory-event-1");
    const secondEvent = page.locator("#trajectory-event-2");
    const next = page.getByRole("button", { name: "Next trajectory event" });
    const previous = page.getByRole("button", { name: "Previous trajectory event" });
    const tabs = page.getByRole("tablist", { name: "Event detail tabs" });

    await secondEvent.waitFor();
    await page.locator("#trajectory-event-2").click();
    await page.locator(".tr-inspector header").getByText("Event #2").waitFor();
    assert.equal(await previous.isDisabled(), false);
    assert.equal(await next.isDisabled(), false);
    await tabs.getByRole("tab", { name: "Input" }).click();
    await page.getByText("Recorded input for event 2").waitFor();

    await next.click();
    await page.locator(".tr-inspector header").getByText("Event #3").waitFor();
    assert.equal(await page.evaluate(() => (document.activeElement as HTMLElement | null)?.getAttribute("aria-label")), "Next trajectory event");
    assert.notEqual(await page.locator(".tr-detail-title code").innerText(), "evt-2",
      "the old detail must be hidden immediately when selection changes");
    await page.locator(".tr-detail-title code").getByText("evt-3").waitFor();
    assert.equal(await tabs.getByRole("tab", { name: "Summary" }).getAttribute("aria-selected"), "true");
    assert.equal(await tabs.getByRole("tab", { name: "Input" }).count(), 0);

    await next.click();
    await page.locator(".tr-inspector header").getByText("Event #4").waitFor();
    assert.equal(await page.evaluate(() => (document.activeElement as HTMLElement | null)?.getAttribute("aria-label")), "Next trajectory event");
    await page.getByText("Recorded input for event 4").waitFor();
    assert.equal(await tabs.getByRole("tab", { name: "Input" }).getAttribute("aria-selected"), "true");
    assert.equal(await next.isDisabled(), true);
    await previous.click();
    await page.locator(".tr-inspector header").getByText("Event #3").waitFor();
    assert.equal(await previous.isDisabled(), false);
    assert.equal(await page.locator(".tr-inspector footer span").innerText(), "#3 of 4 loaded");

    await firstEvent.click();
    await page.locator(".tr-inspector header").getByText("Event #1").waitFor();
    assert.equal(await tabs.getByRole("tab", { name: "Summary" }).getAttribute("aria-selected"), "true");
    assert.equal(await page.locator(".tr-inspector footer span").innerText(), "#1 of 4 loaded");
    assert.equal(await previous.isDisabled(), true);
    assert.equal(await next.isDisabled(), false);
  } finally {
    await env.cleanup();
  }
});

test("a current detail failure clears on the next event", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "trajectory" });
  const { page } = env;
  try {
    await page.locator("#trajectory-event-2").waitFor();
    await page.route(url => url.pathname.endsWith("/trajectory/events/2"), route =>
      route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));

    await page.locator("#trajectory-event-2").click();
    await page.locator(".tr-detail-body [role=alert]").waitFor();
    await page.getByRole("button", { name: "Next trajectory event" }).click();
    await page.locator(".tr-inspector header").getByText("Event #3").waitFor();
    await page.locator(".tr-detail-body").getByText("run_started").waitFor();
    assert.equal(await page.locator(".tr-detail-body [role=alert]").count(), 0);
  } finally {
    await env.cleanup();
  }
});

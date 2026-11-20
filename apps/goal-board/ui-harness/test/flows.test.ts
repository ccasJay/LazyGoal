import assert from "node:assert/strict";
import { access, mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { Page } from "@playwright/test";
import { runFlow, observeFlow } from "../src/flows";
import { sendMessageFlow } from "../src/flows/send-message";
import type { UiFlow } from "../src/flows/types";
import { boardPopulatedScenario } from "../src/scenarios";
import { VIEW_REGISTRY } from "../src/view-registry";

test("send-message flow passes with command receipt and event-driven completion", { timeout: 30_000 }, async () => {
  const report = await runFlow(sendMessageFlow);

  assert.equal(report.ok, true, report.error ?? "flow failed without an error message");
  assert.equal(report.steps.length, sendMessageFlow.steps.length);
  assert.ok(report.steps.every((step) => step.ok));
  assert.equal(report.diagnostics?.ok, true);
});

test("observe flow records frames with evolving page facts", { timeout: 30_000 }, async () => {
  const outDir = await mkdtemp(join(tmpdir(), "lazygoal-observation-"));
  const report = await observeFlow(sendMessageFlow, { outDir, intervalMs: 400 });

  assert.equal(report.ok, true, report.error ?? "observation failed without an error message");
  assert.ok(report.frames.length >= 5);
  assert.equal(report.frames[0]?.facts.sendLabel, "Type a message to send");
  assert.ok(report.frames.some((frame) => frame.facts.currentRunStatus === "Running"));
  assert.ok(report.frames.some((frame) => frame.facts.liveResponses.length > 0));
  assert.ok(report.frames.some((frame) => frame.facts.liveResponses.length >= 2));
  assert.ok(report.frames.some((frame) => frame.facts.progressTitles.some((title) => title.includes("Waiting for model response"))));
  assert.ok(report.frames.some((frame) => frame.facts.progressTitles.some((title) => title.includes("shell"))));
  assert.equal(report.frames.at(-1)?.facts.currentRunStatus, "Completed");
  assert.deepEqual(report.frames.at(-1)?.facts.runStatuses, ["Completed"]);
  assert.equal(report.frames.at(-1)?.facts.liveResponses.length, 0);
  assert.ok(report.frames.every((frame) => frame.path.startsWith(outDir)));

  const manifest = JSON.parse(await readFile(report.manifestPath, "utf8")) as { flowId: string };
  assert.equal(manifest.flowId, "send-message");
});

test("failing flow captures a screenshot and reports the failing step", { timeout: 30_000 }, async () => {
  const artifactsDir = await mkdtemp(join(tmpdir(), "lazygoal-flow-failure-"));
  const failingFlow: UiFlow = {
    id: "failing-probe",
    description: "Probe the runner failure path",
    view: "board",
    scenario: boardPopulatedScenario,
    steps: [
      { action: "expect", selector: "[data-flow-probe='missing']", text: "never", timeoutMs: 300 },
    ],
  };

  const report = await runFlow(failingFlow, artifactsDir);

  assert.equal(report.ok, false);
  assert.equal(report.steps.length, 1);
  assert.equal(report.steps[0]?.ok, false);
  assert.ok(report.error?.includes("step 1"));
  assert.ok(report.screenshot?.startsWith(artifactsDir));
});

test("observe keeps initial and final screenshots when the frame budget runs out", { timeout: 30_000 }, async () => {
  const outDir = await mkdtemp(join(tmpdir(), "lazygoal-observation-budget-"));
  const report = await observeFlow(sendMessageFlow, { outDir, maxFrames: 2 });

  assert.equal(report.ok, true, report.error ?? "observation failed");
  assert.equal(report.flowOk, true);
  assert.equal(report.captureOk, true);
  assert.equal(report.limitReached, true);
  assert.deepEqual(report.frames.map((frame) => frame.label), ["initial", "final"]);
  assert.equal(report.frames.at(-1)?.facts.currentRunStatus, "Completed");
  await Promise.all(report.frames.map((frame) => access(frame.path)));
});

const failingFlow: UiFlow = {
  id: "observation-failure",
  description: "Open a board and wait for a missing element",
  view: "board",
  scenario: boardPopulatedScenario,
  steps: [
    { action: "expect", selector: "[data-flow-probe='missing']", visible: true, timeoutMs: 50 },
  ],
};

test("observe retains a terminal screenshot when a flow step fails", { timeout: 15_000 }, async () => {
  const outDir = await mkdtemp(join(tmpdir(), "lazygoal-observation-step-"));
  const report = await observeFlow(failingFlow, { outDir, maxFrames: 2 });

  assert.equal(report.ok, false);
  assert.equal(report.flowOk, false);
  assert.equal(report.captureOk, true);
  assert.match(report.error ?? "", /step 1/);
  assert.deepEqual(report.frames.map((frame) => frame.label), ["initial", "failure"]);
  assert.equal((await readdir(outDir)).length, 3);
});

for (const stage of ["screenshot", "facts"] as const) {
  test(`observe preserves evidence and cleans up when ${stage} fails`, { timeout: 15_000 }, async (t) => {
    const outDir = await mkdtemp(join(tmpdir(), `lazygoal-observation-${stage}-`));
    const preparePage = VIEW_REGISTRY.board.preparePage;
    assert.ok(preparePage);
    let observedPage: Page | undefined;
    t.mock.method(VIEW_REGISTRY.board as { preparePage: typeof preparePage }, "preparePage", async (page: Page) => {
      await preparePage(page);
      observedPage = page;
      const screenshot = page.screenshot.bind(page);
      t.mock.method(page, "screenshot", async (options: Parameters<Page["screenshot"]>[0]) => {
        if (stage === "screenshot") throw new Error("Test screenshot failure");
        const result = await screenshot(options);
        t.mock.method(page, "evaluate", async () => {
          throw new Error("Test page facts failure");
        }, { times: 1 });
        return result;
      }, { times: 1 });
    });

    const report = await observeFlow({
      ...failingFlow,
      steps: [{ action: "expect", selector: ".goal-card", visible: true }],
    }, { outDir, maxFrames: 2 });

    assert.equal(report.ok, false);
    assert.equal(report.flowOk, true);
    assert.equal(report.captureOk, false);
    assert.equal(report.captureErrors[0]?.stage, stage);
    assert.deepEqual(report.frames.map((frame) => frame.label), ["final"]);
    await access(report.frames[0].path);
    if (stage === "facts") {
      const screenshotPath = report.captureErrors[0]?.path;
      assert.ok(screenshotPath);
      await access(screenshotPath);
    }
    assert.ok(observedPage);
    assert.equal(observedPage.isClosed(), true);
    assert.equal(observedPage.context().browser()?.isConnected(), false);
    await assert.rejects(fetch(observedPage.url(), { signal: AbortSignal.timeout(1000) }));
  });
}

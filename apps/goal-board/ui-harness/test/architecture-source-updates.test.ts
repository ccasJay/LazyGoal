import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "@playwright/test";
import type { BrowserArchitectureGraph } from "../../../../packages/web-contracts/src/index";
import type { FixtureScenario } from "../src/fixture-types";
import { ARCHITECTURE_VIEW_STATE_GRAPH, architectureViewStateScenario } from "../src/scenarios";
import { launchEnvironment, type HarnessEnvironment } from "../src/view-registry";

const A_ID = "packages/runtime/src/a1.ts";
const B_ID = "packages/runtime/src/b1.ts";
const C_ID = "packages/runtime/src/c1.ts";
const A_TO_B = `${A_ID}->${B_ID}`;
const A_TO_C = `${A_ID}->${C_ID}`;
const NEW_REVISION = "fixture-source-2";
const R3_REVISION = "fixture-source-3";

const REFRESHED_GRAPH: BrowserArchitectureGraph = {
  ...ARCHITECTURE_VIEW_STATE_GRAPH,
  sourceRevision: NEW_REVISION,
  dependencies: [
    ...ARCHITECTURE_VIEW_STATE_GRAPH.dependencies,
    { from: A_ID, to: C_ID },
  ],
};

const R3_GRAPH: BrowserArchitectureGraph = {
  ...REFRESHED_GRAPH,
  sourceRevision: R3_REVISION,
};

test("a source edit shows an update prompt and only refreshes on demand", { timeout: 40_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureViewStateScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    let graphRequests = 0;
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/project/architecture") graphRequests += 1;
    });

    await openRuntimeFiles(page);
    await selectEdge(page, A_TO_B);
    const detailBefore = await page.locator(".architecture-detail-item").first().innerText();
    const zoomIn = page.getByRole("button", { name: "Zoom in" });
    await zoomIn.click();
    await zoomIn.click();
    const canvas = page.locator(".architecture-canvas");
    await canvas.evaluate((element) => element.scrollTo({ left: 160, top: 120 }));
    const viewBefore = await readView(page);
    assert.equal(viewBefore.zoom, "120%");

    const requestsBefore = graphRequests;
    requireServer(env).updateScenario(withRevision(architectureViewStateScenario));
    await triggerSourceCheck(page);
    await page.locator(".architecture-update-available").waitFor();

    assert.equal(graphRequests, requestsBefore, "checking the revision does not reload the graph");
    assert.equal(await edgeCount(page, A_TO_C), 0, "the old graph stays on screen");
    assert.deepEqual(await readView(page), viewBefore);
    assert.equal(await page.locator(".architecture-detail-item").first().innerText(), detailBefore);

    requireServer(env).updateScenario(withGraph(architectureViewStateScenario, REFRESHED_GRAPH));
    await page.locator(".architecture-update-available").getByRole("button", { name: "Refresh architecture" }).click();
    await page.locator(`.architecture-edge-pointer[data-connection-key="${A_TO_C}"]`).waitFor({ state: "attached" });

    assert.equal(await page.locator(".architecture-update-available").count(), 0);
    assert.equal(await page.locator(".architecture-detail-item").first().innerText(), detailBefore);
    assert.equal(await page.locator(".architecture-zoom-value").innerText(), "120%");
    assert.deepEqual(await readCanvasScroll(page), viewBefore.scroll);
    assert.equal(graphRequests, requestsBefore + 1);
  } finally {
    await env.cleanup();
  }
});

test("a refresh that loads a newer revision drops the stale prompt and checks again", { timeout: 40_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureViewStateScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    let finishedChecks = 0;
    page.on("requestfinished", (request) => {
      if (new URL(request.url()).pathname === "/api/project/architecture/source-revision") {
        finishedChecks += 1;
      }
    });

    await openRuntimeFiles(page);
    await selectEdge(page, A_TO_B);
    const detailBefore = await page.locator(".architecture-detail-item").first().innerText();

    // R1 已显示，检查发现 R2 后提示刷新。
    requireServer(env).updateScenario(withRevision(architectureViewStateScenario));
    await triggerSourceCheck(page);
    await page.locator(".architecture-update-available").waitFor();

    // 用户再次保存；刷新直接加载 R3，图接口与版本接口都返回 R3。
    requireServer(env).updateScenario({
      ...architectureViewStateScenario,
      architecture: { data: R3_GRAPH },
      architectureRevision: { data: { sourceRevision: R3_REVISION } },
    });
    const checksBefore = finishedChecks;
    await page.locator(".architecture-update-available").getByRole("button", { name: "Refresh architecture" }).click();
    await page.locator(`.architecture-edge-pointer[data-connection-key="${A_TO_C}"]`).waitFor({ state: "attached" });

    await page.locator(".architecture-update-available").waitFor({ state: "hidden" });
    await waitForCondition(() => finishedChecks > checksBefore, 5_000);
    await page.waitForTimeout(100);

    assert.equal(await page.locator(".architecture-update-available").count(), 0);
    assert.equal(await page.locator(".architecture-detail-item").first().innerText(), detailBefore);
    assert.equal(await page.locator(".architecture-breadcrumb-current").innerText(), "runtime");
  } finally {
    await env.cleanup();
  }
});

test("a failed refresh keeps the old graph and the update prompt", { timeout: 40_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureViewStateScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openRuntimeFiles(page);
    await selectEdge(page, A_TO_B);
    requireServer(env).updateScenario(withRevision(architectureViewStateScenario));
    await triggerSourceCheck(page);
    await page.locator(".architecture-update-available").waitFor();

    requireServer(env).updateScenario({
      ...architectureViewStateScenario,
      architectureRevision: { data: { sourceRevision: NEW_REVISION } },
      architecture: { mode: "error", errorStatus: 503, errorCode: "architecture_unavailable" },
    });
    await page.locator(".architecture-update-available").getByRole("button", { name: "Refresh architecture" }).click();
    const failure = page.locator(".architecture-refresh-error");
    await failure.waitFor();
    assert.match(await failure.innerText(), /Showing the last successful scan/);
    assert.equal(await page.locator(".architecture-update-available").count(), 1);
    assert.equal(await edgeCount(page, A_TO_B), 1);

    requireServer(env).updateScenario(withGraph(architectureViewStateScenario, REFRESHED_GRAPH));
    await page.locator(".architecture-update-available").getByRole("button", { name: "Refresh architecture" }).click();
    await page.locator(`.architecture-edge-pointer[data-connection-key="${A_TO_C}"]`).waitFor({ state: "attached" });
    assert.equal(await page.locator(".architecture-update-available").count(), 0);
  } finally {
    await env.cleanup();
  }
});

test("an edit during refresh keeps the prompt visible after the new graph loads", { timeout: 40_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureViewStateScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openRuntimeFiles(page);
    requireServer(env).updateScenario(withRevision(architectureViewStateScenario));
    await triggerSourceCheck(page);
    await page.locator(".architecture-update-available").waitFor();

    requireServer(env).updateScenario({
      ...architectureViewStateScenario,
      architectureRevision: { data: { sourceRevision: NEW_REVISION } },
      architecture: { mode: "loading", delayMs: 700, data: REFRESHED_GRAPH },
    });
    await page.locator(".architecture-update-available").getByRole("button", { name: "Refresh architecture" }).click();
    await page.waitForTimeout(120);
    requireServer(env).updateScenario({
      ...architectureViewStateScenario,
      architectureRevision: { data: { sourceRevision: "fixture-source-3" } },
      architecture: { data: REFRESHED_GRAPH },
    });

    await page.locator(`.architecture-edge-pointer[data-connection-key="${A_TO_C}"]`).waitFor({ state: "attached" });
    await page.locator(".architecture-update-available").waitFor();
    assert.match(await page.locator(".architecture-update-available").innerText(), /Architecture update available/);
    assert.equal(await edgeCount(page, A_TO_C), 1);
  } finally {
    await env.cleanup();
  }
});

function withRevision(scenario: FixtureScenario): FixtureScenario {
  return {
    ...scenario,
    architectureRevision: { data: { sourceRevision: NEW_REVISION } },
  };
}

function withGraph(scenario: FixtureScenario, graph: BrowserArchitectureGraph): FixtureScenario {
  return {
    ...scenario,
    architecture: { data: graph },
    architectureRevision: { data: { sourceRevision: graph.sourceRevision } },
  };
}

function requireServer(env: HarnessEnvironment) {
  assert.ok(env.server !== undefined, "fixture server is running");
  return env.server;
}

async function openRuntimeFiles(page: Page): Promise<void> {
  await page.locator('.architecture-node-shell[data-node-id="packages"]').waitFor();
  await page.locator('.architecture-node-shell[data-node-id="packages"] .architecture-node').dblclick();
  await page.locator('.architecture-node-shell[data-node-id="packages/runtime"]').waitFor();
  await page.locator('.architecture-node-shell[data-node-id="packages/runtime"] .architecture-node').dblclick();
  await page.locator(`.architecture-node-shell[data-node-id="${A_ID}"]`).waitFor();
}

async function selectEdge(page: Page, key: string): Promise<void> {
  const hit = page.locator(`.architecture-edge-pointer[data-connection-key="${key}"]`);
  await hit.focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(".architecture-details h2").innerText(), "Connection details");
}

async function triggerSourceCheck(page: Page): Promise<void> {
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
}

async function readView(page: Page): Promise<{
  readonly zoom: string;
  readonly scroll: { readonly left: number; readonly top: number };
}> {
  return {
    zoom: await page.locator(".architecture-zoom-value").innerText(),
    scroll: await readCanvasScroll(page),
  };
}

async function readCanvasScroll(page: Page): Promise<{ readonly left: number; readonly top: number }> {
  return page.locator(".architecture-canvas").evaluate((element) => ({
    left: element.scrollLeft,
    top: element.scrollTop,
  }));
}

async function edgeCount(page: Page, key: string): Promise<number> {
  return page.locator(`.architecture-edge-pointer[data-connection-key="${key}"]`).count();
}

async function waitForCondition(predicate: () => boolean, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail("condition not met within timeout");
}

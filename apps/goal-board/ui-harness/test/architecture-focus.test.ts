import assert from "node:assert/strict";
import { test } from "node:test";
import type { Locator, Page } from "@playwright/test";
import {
  ARCHITECTURE_FOCUS_REFRESHED_GRAPH,
  ARCHITECTURE_FOCUS_WITHOUT_A_GRAPH,
  architectureComponentCycleScenario,
  architectureFocusScenario,
} from "../src/scenarios";
import { launchEnvironment } from "../src/view-registry";

const A_ID = "packages/runtime/src/a.ts";
const B_ID = "packages/runtime/src/b.ts";
const C_ID = "packages/runtime/src/c.ts";
const RUNTIME_ID = "packages/runtime";
const A_TO_B = `${A_ID}->${B_ID}`;
const C_TO_A = `${C_ID}->${A_ID}`;
const B_TO_C = `${B_ID}->${C_ID}`;

test("node clicks toggle the union of their incident connections", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFocusScenario });
  try {
    const { page } = env;
    await openRuntimeFiles(page);
    const visibleEdges = page.locator(".architecture-edge-pointer");
    const a = nodeButton(page, A_ID);
    const b = nodeButton(page, B_ID);
    assert.equal(await visibleEdges.count(), 3);

    await a.click();
    assert.equal(await edgeCount(page, B_TO_C), 0);
    assert.equal(await a.getAttribute("aria-pressed"), "true");

    await b.click();
    assert.equal(await visibleEdges.count(), 3);
    assert.equal(await edgeCount(page, A_TO_B), 1);
    assert.equal(await a.getAttribute("aria-pressed"), "true");
    assert.equal(await b.getAttribute("aria-pressed"), "true");

    await a.click();
    assert.equal(await edgeCount(page, C_TO_A), 0);
    assert.equal(await edgeCount(page, B_TO_C), 1);
    assert.equal(await a.getAttribute("aria-pressed"), "false");

    await b.press("Space");
    assert.equal(await visibleEdges.count(), 3);
    assert.equal(await b.getAttribute("aria-pressed"), "false");
    assert.equal(await page.getByRole("button", { name: "Clear focus" }).isDisabled(), true);
    assert.match(await page.locator(".architecture-file-path").innerText(), /b\.ts/);
  } finally {
    await env.cleanup();
  }
});

test("dragging preserves focus and clicking blank canvas clears it while keeping details", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFocusScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openRuntimeFiles(page);
    assert.equal(await page.getByRole("button", { name: "Clear focus" }).isDisabled(), true);

    const boundsBefore = await nodeBounds(page);
    await focusNode(page, A_ID, "a.ts");

    assert.equal(await edgeCount(page, A_TO_B), 1);
    assert.equal(await edgeCount(page, C_TO_A), 1);
    assert.equal(await edgeCount(page, B_TO_C), 0);

    await selectEdge(page, A_TO_B);
    assert.equal(await page.locator(".architecture-details h2").innerText(), "Connection details");
    assert.match(await page.locator(".architecture-detail-file").first().innerText(), /packages\/runtime\/src\/a\.ts/);
    assert.equal(await edgeCount(page, C_TO_A), 1);
    assert.match(await page.locator(".architecture-focus-target").innerText(), /a\.ts/);

    const canvas = page.locator(".architecture-canvas");
    const box = await canvas.boundingBox();
    assert.ok(box);
    const x = box.x + box.width - 20;
    const y = box.y + 12;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 40, y, { steps: 5 });
    await page.mouse.up();
    assert.ok(await canvas.evaluate((element) => element.scrollLeft > 0));
    assert.equal(await edgeCount(page, B_TO_C), 0);

    await page.mouse.click(x, y);
    assert.equal(await page.getByRole("button", { name: "Clear focus" }).isDisabled(), true);
    assert.equal(await page.locator(".architecture-focus-target").count(), 0);
    assert.equal(await edgeCount(page, B_TO_C), 1);
    assert.equal(await page.locator(".architecture-details h2").innerText(), "Connection details");
    assert.match(await page.locator(".architecture-detail-file").first().innerText(), /packages\/runtime\/src\/a\.ts/);
    await canvas.evaluate((element) => element.scrollTo(0, 0));
    assert.deepEqual(await nodeBounds(page), boundsBefore);
  } finally {
    await env.cleanup();
  }
});

test("a text drag from the details pane skips the canvas labels", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFocusScenario });
  try {
    const { page } = env;
    await openRuntimeFiles(page);
    const heading = page.locator(".architecture-details h2");
    const details = await heading.boundingBox();
    const moduleLabel = nodeButton(page, B_ID).locator(".architecture-node-label");
    const label = await moduleLabel.boundingBox();
    assert.ok(details && label);

    await page.mouse.move(details.x + 8, details.y + 6);
    await page.mouse.down();
    await page.mouse.move(label.x + 18, label.y + 6, { steps: 12 });
    await page.mouse.up();
    assert.equal(await moduleLabel.evaluate((element) => window.getSelection()?.containsNode(element, true)), false);

    await heading.dblclick({ position: { x: 30, y: details.height / 2 } });
    assert.match(await page.evaluate(() => window.getSelection()?.toString() ?? ""), /Connection/);
  } finally {
    await env.cleanup();
  }
});

test("focus with hidden arrows keeps only related menu entries", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFocusScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openRuntimeFiles(page);
    await focusNode(page, A_ID, "a.ts");
    await page.getByRole("button", { name: "Show arrows", exact: true }).click();
    assert.equal(await page.locator(".architecture-edge-pointer").count(), 0);

    const aShell = page.locator(`.architecture-node-shell[data-node-id="${A_ID}"]`);
    await openPortTarget(page, aShell, "out", "b.ts");
    assert.equal(await page.locator(".architecture-details h2").innerText(), "Connection details");
    assert.match(await page.locator(".architecture-detail-item").first().innerText(), /packages\/runtime\/src\/a\.ts/);

    await openPortTarget(page, aShell, "in", "c.ts");
    assert.match(await page.locator(".architecture-detail-item").first().innerText(), /packages\/runtime\/src\/c\.ts/);

    const bShell = page.locator(`.architecture-node-shell[data-node-id="${B_ID}"]`);
    assert.equal(await bShell.locator('.architecture-port[data-direction="out"]').count(), 0);
    await bShell.locator('.architecture-port[data-direction="in"]').click();
    const bTargets = await page.locator(".architecture-port-target").allInnerTexts();
    assert.ok(bTargets.some((text) => text.includes("a.ts")));
    assert.ok(bTargets.every((text) => !text.includes("c.ts")));
    await page.keyboard.press("Escape");
    await page.locator(".architecture-port-popover").waitFor({ state: "hidden", timeout: 2_000 });
    assert.match(await page.locator(".architecture-focus-target").innerText(), /a\.ts/);
  } finally {
    await env.cleanup();
  }
});

test("focus keeps only the focused node's cross-level ports", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFocusScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openRuntimeFiles(page);
    await focusNode(page, A_ID, "a.ts");

    const aShell = page.locator(`.architecture-node-shell[data-node-id="${A_ID}"]`);
    await openPortTarget(page, aShell, "out", "web-contracts");
    assert.equal(await page.locator(".architecture-details h2").innerText(), "Connection details");
    const detail = await page.locator(".architecture-detail-item").first().innerText();
    assert.match(detail, /packages\/runtime\/src\/a\.ts/);
    assert.match(detail, /packages\/web-contracts\/src\/index\.ts/);

    const bShell = page.locator(`.architecture-node-shell[data-node-id="${B_ID}"]`);
    assert.equal(await bShell.locator(".architecture-port").count(), 0);
  } finally {
    await env.cleanup();
  }
});

test("focus stays locked while previewing a related import", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFocusScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openRuntimeFiles(page);
    await focusNode(page, A_ID, "a.ts");
    await selectEdge(page, A_TO_B);
    assert.match(await page.locator(".architecture-detail-file").first().innerText(), /packages\/runtime\/src\/a\.ts/);

    const zoomIn = page.getByRole("button", { name: "Zoom in" });
    await zoomIn.click();
    await zoomIn.click();
    const canvas = page.locator(".architecture-canvas");
    await canvas.evaluate((element) => element.scrollTo({ left: 120 }));
    const scrollBefore = await canvas.evaluate((element) => ({
      left: element.scrollLeft,
      top: element.scrollTop,
    }));
    assert.ok(scrollBefore.left > 0);

    const fileButton = page.locator(".architecture-detail-file").filter({ hasText: A_ID }).first();
    await fileButton.click();
    const dialog = page.locator(".architecture-reference-dialog");
    await dialog.waitFor();
    assert.equal(await dialog.locator(".architecture-reference-line").innerText(), "Line 2");
    assert.match(
      await dialog.locator('.architecture-reference-code-line[data-highlighted="true"]').innerText(),
      /from "\.\/b\.js"/,
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });

    assert.equal(await page.getByRole("button", { name: "Clear focus" }).isEnabled(), true);
    assert.match(await page.locator(".architecture-focus-target").innerText(), /a\.ts/);
    assert.equal(await page.locator(".architecture-details h2").innerText(), "Connection details");
    assert.deepEqual(
      await canvas.evaluate((element) => ({ left: element.scrollLeft, top: element.scrollTop })),
      scrollBefore,
    );
  } finally {
    await env.cleanup();
  }
});

test("refresh recomputes focused edges and keeps surviving focused nodes", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFocusScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openRuntimeFiles(page);
    await focusNode(page, A_ID, "a.ts");

    const server = env.server;
    assert.ok(server);
    server.updateScenario({ ...architectureFocusScenario, architecture: { data: ARCHITECTURE_FOCUS_REFRESHED_GRAPH } });
    await page.getByRole("button", { name: "Refresh architecture" }).click();
    await page.locator('.architecture-node-shell[data-node-id="packages/runtime/src/d.ts"]').waitFor();

    assert.equal(await page.getByRole("button", { name: "Clear focus" }).isEnabled(), true);
    assert.match(await page.locator(".architecture-focus-target").innerText(), /a\.ts/);
    assert.equal(await edgeCount(page, `${A_ID}->packages/runtime/src/d.ts`), 1);
    assert.equal(await edgeCount(page, B_TO_C), 0);

    await nodeButton(page, B_ID).click();
    assert.equal(await page.locator(".architecture-focus-target").innerText(), "Focusing 2 nodes");
    server.updateScenario({ ...architectureFocusScenario, architecture: { data: ARCHITECTURE_FOCUS_WITHOUT_A_GRAPH } });
    await page.getByRole("button", { name: "Refresh architecture" }).click();
    await nodeButton(page, A_ID).waitFor({ state: "detached" });
    await page.getByText("Focusing b.ts", { exact: true }).waitFor();

    assert.equal(await nodeButton(page, B_ID).getAttribute("aria-pressed"), "true");
    assert.equal(await edgeCount(page, B_TO_C), 1);
    await nodeButton(page, B_ID).click();
    assert.equal(await page.getByRole("button", { name: "Clear focus" }).isDisabled(), true);
  } finally {
    await env.cleanup();
  }
});

test("double-clicking a drillable node never focuses it on the parent level", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureComponentCycleScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
    await packages.waitFor();
    await packages.locator(".architecture-node").dblclick();
    const runtime = page.locator('.architecture-node-shell[data-node-id="packages/runtime"]');
    await runtime.waitFor();
    assert.equal(await page.locator(".architecture-edge-pointer").count(), 3);
    assert.equal(await page.locator(".architecture-focus-target").count(), 0);

    await page.evaluate(() => {
      const samples: { focus: number; edges: number }[] = [];
      (window as unknown as { archFocusSamples: typeof samples }).archFocusSamples = samples;
      const recordSample = {
        focus: document.querySelectorAll(".architecture-focus-target").length,
        edges: document.querySelectorAll(".architecture-edge-pointer").length,
      };
      samples.push(recordSample);
      new MutationObserver(() => {
        if (document.querySelector(".architecture-breadcrumb-current")?.textContent !== "packages") return;
        samples.push({
          focus: document.querySelectorAll(".architecture-focus-target").length,
          edges: document.querySelectorAll(".architecture-edge-pointer").length,
        });
      }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    });

    await runtime.locator(".architecture-node").dblclick();
    await page.locator('.architecture-node-shell[data-node-id="packages/runtime/src/index.ts"]').waitFor();

    const samples = await page.evaluate(() =>
      (window as unknown as { archFocusSamples: { focus: number; edges: number }[] }).archFocusSamples);
    assert.ok(samples.length >= 1);
    assert.ok(
      samples.every((sample) => sample.focus === 0),
      `parent level briefly showed focus: ${JSON.stringify(samples)}`,
    );
    assert.ok(
      samples.every((sample) => sample.edges === 3),
      `parent level briefly filtered edges: ${JSON.stringify(samples)}`,
    );
  } finally {
    await env.cleanup();
  }
});

test("a drillable card defers focus while leaf details and focus stay immediate", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFocusScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openPackagesLevel(page);
    const runtime = page.locator(`.architecture-node-shell[data-node-id="${RUNTIME_ID}"]`);
    const runtimeButton = runtime.locator(".architecture-node");
    const webContracts = page.locator('.architecture-node-shell[data-node-id="packages/web-contracts"]');

    await page.clock.install({ time: new Date("2026-02-02T00:00:00Z") });
    await page.clock.pauseAt(new Date("2026-02-02T00:00:00Z"));

    await runtimeButton.click();
    assert.equal(await runtimeButton.getAttribute("aria-pressed"), "false");
    assert.equal(await page.locator(".architecture-focus-target").count(), 0);
    await page.clock.fastForward(149);
    assert.equal(await runtimeButton.getAttribute("aria-pressed"), "false");
    await page.clock.fastForward(1);
    await page.locator(".architecture-focus-target").waitFor();
    assert.match(await page.locator(".architecture-focus-target").innerText(), /runtime/);
    assert.equal(await runtimeButton.getAttribute("aria-pressed"), "true");

    await runtimeButton.click();
    await page.clock.fastForward(151);
    assert.equal(await runtimeButton.getAttribute("aria-pressed"), "false");
    const runtimeBox = await runtimeButton.boundingBox();
    assert.ok(runtimeBox);
    await page.mouse.move(runtimeBox.x + runtimeBox.width / 2, runtimeBox.y + runtimeBox.height / 2);
    await page.mouse.down({ clickCount: 2 });
    await page.mouse.up({ clickCount: 2 });
    assert.equal(await page.locator(".architecture-breadcrumb-current").innerText(), "packages");
    await page.clock.fastForward(150);
    assert.equal(await runtimeButton.getAttribute("aria-pressed"), "true");

    await runtimeButton.dblclick();
    const a = nodeButton(page, A_ID);
    await a.waitFor();
    await a.click();
    assert.equal(await a.getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator(".architecture-details h2").innerText(), "File details");
    assert.match(await page.locator(".architecture-file-path").innerText(), /a\.ts/);

    await page.getByRole("button", { name: "Back", exact: true }).click();
    await runtime.waitFor();
    await runtimeButton.click();
    await webContracts.locator(".architecture-node").click();
    assert.equal(await page.locator(".architecture-focus-target").count(), 0);
    await page.clock.fastForward(150);
    await page.getByText("Focusing 2 nodes", { exact: true }).waitFor();
    assert.equal(await runtimeButton.getAttribute("aria-pressed"), "true");
    assert.equal(await webContracts.locator(".architecture-node").getAttribute("aria-pressed"), "true");

    await runtimeButton.click();
    await page.clock.fastForward(150);
    assert.equal(await runtimeButton.getAttribute("aria-pressed"), "false");
    assert.match(await page.locator(".architecture-focus-target").innerText(), /web-contracts/);
    await runtimeButton.click();
    await page.clock.fastForward(150);
    assert.equal(await runtimeButton.getAttribute("aria-pressed"), "true");

    await webContracts.locator(".architecture-node").click();
    await page.getByRole("button", { name: "Clear focus" }).click();
    await page.clock.fastForward(300);
    assert.equal(await page.getByRole("button", { name: "Clear focus" }).isDisabled(), true);
    assert.equal(await page.locator(".architecture-focus-target").count(), 0);

    const canvas = page.locator(".architecture-canvas");
    const box = await canvas.boundingBox();
    assert.ok(box);
    const blankX = box.x + box.width - 20;
    const blankY = box.y + 12;
    await runtimeButton.click();
    await page.mouse.click(blankX, blankY);
    await page.clock.fastForward(300);
    assert.equal(await page.getByRole("button", { name: "Clear focus" }).isDisabled(), true);
    assert.equal(await page.locator(".architecture-focus-target").count(), 0);

    await runtimeButton.click();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await page.clock.fastForward(300);
    assert.equal(await page.getByRole("button", { name: "Clear focus" }).isDisabled(), true);
    assert.equal(await page.locator(".architecture-focus-target").count(), 0);
  } finally {
    await env.cleanup();
  }
});

test("focus ends on drill-down and is not restored after reload", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFocusScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);

    const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
    await packages.waitFor();
    await packages.locator(".architecture-node").dblclick();
    const runtime = page.locator(`.architecture-node-shell[data-node-id="${RUNTIME_ID}"]`);
    await runtime.waitFor();
    await runtime.locator(".architecture-node").click();
    assert.match(await page.locator(".architecture-focus-target").innerText(), /runtime/);

    await runtime.locator(".architecture-node").dblclick();
    await page.locator(`.architecture-node-shell[data-node-id="${A_ID}"]`).waitFor();
    assert.equal(await page.locator(".architecture-focus-target").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Clear focus" }).isDisabled(), true);
    assert.equal(await edgeCount(page, B_TO_C), 1);

    await focusNode(page, A_ID, "a.ts");
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForLevel(page, "runtime");
    assert.equal(await page.locator(".architecture-focus-target").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Clear focus" }).isDisabled(), true);
    assert.equal(await edgeCount(page, B_TO_C), 1);
  } finally {
    await env.cleanup();
  }
});

async function openPackagesLevel(page: Page): Promise<void> {
  const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
  await packages.waitFor();
  await packages.locator(".architecture-node").dblclick();
  await page.locator(`.architecture-node-shell[data-node-id="${RUNTIME_ID}"]`).waitFor();
}

async function openRuntimeFiles(page: Page): Promise<void> {
  await openPackagesLevel(page);
  const runtime = page.locator(`.architecture-node-shell[data-node-id="${RUNTIME_ID}"]`);
  await runtime.locator(".architecture-node").dblclick();
  await page.locator(`.architecture-node-shell[data-node-id="${A_ID}"]`).waitFor();
}

function nodeButton(page: Page, nodeId: string): Locator {
  return page.locator(`.architecture-node-shell[data-node-id="${nodeId}"] .architecture-node`);
}

async function focusNode(page: Page, nodeId: string, label: string): Promise<void> {
  await nodeButton(page, nodeId).click();
  assert.equal(await page.getByRole("button", { name: "Clear focus" }).isEnabled(), true);
  assert.match(await page.locator(".architecture-focus-target").innerText(), new RegExp(label));
}

async function openPortTarget(
  page: Page,
  node: Locator,
  direction: "in" | "out",
  targetText: string,
): Promise<void> {
  await node.locator(`.architecture-port[data-direction="${direction}"]`).click();
  await page.locator(".architecture-port-target").filter({ hasText: targetText }).first().click();
  await page.locator(".architecture-port-popover").waitFor({ state: "hidden", timeout: 2_000 });
}

async function edgeCount(page: Page, key: string): Promise<number> {
  return page.locator(`.architecture-edge-pointer[data-connection-key="${key}"]`).count();
}

async function selectEdge(page: Page, key: string): Promise<void> {
  const hit = page.locator(`.architecture-edge-pointer[data-connection-key="${key}"]`);
  await hit.focus();
  await page.keyboard.press("Enter");
}

async function nodeBounds(page: Page): Promise<Record<string, { x: number; y: number; width: number; height: number }>> {
  const bounds: Record<string, { x: number; y: number; width: number; height: number }> = {};
  for (const nodeId of [A_ID, B_ID, C_ID]) {
    const box = await page.locator(`.architecture-node-shell[data-node-id="${nodeId}"] .architecture-node`).boundingBox();
    assert.ok(box !== null, `node ${nodeId} has bounds`);
    bounds[nodeId] = box;
  }
  return bounds;
}

async function waitForLevel(page: Page, label: string): Promise<void> {
  await page.waitForFunction(
    (expected) => document.querySelector(".architecture-breadcrumb-current")?.textContent === expected,
    label,
    { timeout: 5_000 },
  );
}

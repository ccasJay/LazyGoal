import assert from "node:assert/strict";
import { test } from "node:test";
import type { Locator, Page } from "@playwright/test";
import {
  ARCHITECTURE_FOCUS_REFRESHED_GRAPH,
  ARCHITECTURE_FOCUS_WITHOUT_A_GRAPH,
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

test("focus keeps only the selected node's one-hop edges and details", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFocusScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openRuntimeFiles(page);
    assert.equal(await page.getByRole("button", { name: "Focus dependencies" }).isDisabled(), true);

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

    await page.getByRole("button", { name: "Exit focus" }).click();
    assert.equal(await page.getByRole("button", { name: "Focus dependencies" }).getAttribute("aria-pressed"), "false");
    assert.equal(await page.locator(".architecture-focus-target").count(), 0);
    assert.equal(await edgeCount(page, B_TO_C), 1);
    assert.equal(await page.locator(".architecture-details h2").innerText(), "Connection details");
    assert.deepEqual(await nodeBounds(page), boundsBefore);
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
    assert.equal(await page.locator(".architecture-edge-hit").count(), 0);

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

    assert.equal(await page.getByRole("button", { name: "Exit focus" }).getAttribute("aria-pressed"), "true");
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

test("focus follows a same-level refresh and ends when the node disappears", { timeout: 30_000 }, async () => {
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

    assert.equal(await page.getByRole("button", { name: "Exit focus" }).getAttribute("aria-pressed"), "true");
    assert.match(await page.locator(".architecture-focus-target").innerText(), /a\.ts/);
    assert.equal(await edgeCount(page, `${A_ID}->packages/runtime/src/d.ts`), 1);
    assert.equal(await edgeCount(page, B_TO_C), 0);

    server.updateScenario({ ...architectureFocusScenario, architecture: { data: ARCHITECTURE_FOCUS_WITHOUT_A_GRAPH } });
    await page.getByRole("button", { name: "Refresh architecture" }).click();
    await page.locator('.architecture-node-shell[data-node-id="packages/runtime/src/b.ts"]').waitFor();
    await page.waitForFunction(() => document.querySelector(".architecture-focus-target") === null);

    assert.equal(await page.getByRole("button", { name: "Focus dependencies" }).getAttribute("aria-pressed"), "false");
    assert.equal(await edgeCount(page, B_TO_C), 1);
    assert.equal(await page.locator('.architecture-node-shell[data-node-id="packages/runtime/src/a.ts"]').count(), 0);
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
    await page.getByRole("button", { name: "Focus dependencies" }).click();
    assert.match(await page.locator(".architecture-focus-target").innerText(), /runtime/);

    await runtime.locator(".architecture-node").dblclick();
    await page.locator(`.architecture-node-shell[data-node-id="${A_ID}"]`).waitFor();
    assert.equal(await page.locator(".architecture-focus-target").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Focus dependencies" }).getAttribute("aria-pressed"), "false");
    assert.equal(await edgeCount(page, B_TO_C), 1);

    await focusNode(page, A_ID, "a.ts");
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForLevel(page, "runtime");
    assert.equal(await page.locator(".architecture-focus-target").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Focus dependencies" }).getAttribute("aria-pressed"), "false");
    assert.equal(await edgeCount(page, B_TO_C), 1);
  } finally {
    await env.cleanup();
  }
});

async function openRuntimeFiles(page: Page): Promise<void> {
  const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
  await packages.waitFor();
  await packages.locator(".architecture-node").dblclick();
  const runtime = page.locator(`.architecture-node-shell[data-node-id="${RUNTIME_ID}"]`);
  await runtime.waitFor();
  await runtime.locator(".architecture-node").dblclick();
  await page.locator(`.architecture-node-shell[data-node-id="${A_ID}"]`).waitFor();
}

async function focusNode(page: Page, nodeId: string, label: string): Promise<void> {
  await page.locator(`.architecture-node-shell[data-node-id="${nodeId}"] .architecture-node`).click();
  const focus = page.getByRole("button", { name: "Focus dependencies" });
  assert.equal(await focus.isEnabled(), true);
  await focus.click();
  assert.equal(await page.getByRole("button", { name: "Exit focus" }).getAttribute("aria-pressed"), "true");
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
  return page.locator(`.architecture-edge-hit[data-connection-key="${key}"]`).count();
}

async function selectEdge(page: Page, key: string): Promise<void> {
  const hit = page.locator(`.architecture-edge-hit[data-connection-key="${key}"]`);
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

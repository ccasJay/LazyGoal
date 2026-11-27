import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "@playwright/test";
import {
  architectureComponentCycleScenario,
  architectureFocusScenario,
} from "../src/scenarios";
import { launchEnvironment } from "../src/view-registry";

const A_ID = "packages/runtime/src/a.ts";
const B_ID = "packages/runtime/src/b.ts";
const C_ID = "packages/runtime/src/c.ts";
const A_TO_B = `${A_ID}->${B_ID}`;
const B_TO_C = `${B_ID}->${C_ID}`;
const C_TO_A = `${C_ID}->${A_ID}`;

const CYCLE_EDGES = [
  { key: A_TO_B, from: A_ID, to: B_ID },
  { key: B_TO_C, from: B_ID, to: C_ID },
  { key: C_TO_A, from: C_ID, to: A_ID },
];

test("mouse selects each same-row edge on its rendered path", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFocusScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openRuntimeFiles(page);
    for (const edge of CYCLE_EDGES) {
      await clickEdgePath(page, edge.key);
      await assertConnection(page, edge.from, edge.to);
    }
  } finally {
    await env.cleanup();
  }
});

test("same-row edges stay selectable at 120 percent zoom", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFocusScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openRuntimeFiles(page);
    const zoomIn = page.getByRole("button", { name: "Zoom in" });
    await zoomIn.click();
    await zoomIn.click();
    assert.equal(await page.locator(".architecture-zoom-value").innerText(), "120%");
    for (const edge of CYCLE_EDGES) {
      await clickEdgePath(page, edge.key);
      await assertConnection(page, edge.from, edge.to);
    }
  } finally {
    await env.cleanup();
  }
});

test("keyboard activates the routed edge hit area", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFocusScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openRuntimeFiles(page);

    const longEdge = page.locator(`.architecture-edge-hit[data-connection-key="${C_TO_A}"]`);
    await longEdge.focus();
    await page.keyboard.press("Enter");
    await assertConnection(page, C_ID, A_ID);

    const shortEdge = page.locator(`.architecture-edge-hit[data-connection-key="${A_TO_B}"]`);
    await shortEdge.focus();
    await page.keyboard.press(" ");
    await assertConnection(page, A_ID, B_ID);
  } finally {
    await env.cleanup();
  }
});

test("a violation badge follows the routed edge and keeps its details", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureComponentCycleScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await page.locator('.architecture-node-shell[data-node-id="packages"]').waitFor();
    await page.locator('.architecture-node-shell[data-node-id="packages"] .architecture-node').dblclick();
    await page.locator('.architecture-node-shell[data-node-id="packages/runtime"]').waitFor();

    const longEdgeKey = "packages/web-contracts->packages/contracts";
    const badge = page.locator(".architecture-edge-violation");
    await badge.waitFor();
    const middleNode = page.locator('.architecture-node-shell[data-node-id="packages/runtime"] .architecture-node');
    const middleBox = await middleNode.boundingBox();
    const badgeBox = await badge.boundingBox();
    assert.ok(middleBox !== null && badgeBox !== null);
    const badgeCenter = {
      x: badgeBox.x + badgeBox.width / 2,
      y: badgeBox.y + badgeBox.height / 2,
    };
    assert.ok(
      badgeCenter.y < middleBox.y || badgeCenter.y > middleBox.y + middleBox.height,
      "violation badge sits outside the node row",
    );

    await clickEdgePath(page, longEdgeKey);
    await assertConnection(page, "packages/web-contracts/src/index.ts", "packages/contracts/src/index.ts");
    const violation = page.locator(".architecture-detail-violation");
    await violation.waitFor();
    assert.match(await violation.innerText(), /web-contracts cannot depend on contracts/);
  } finally {
    await env.cleanup();
  }
});

test("focus and hidden arrows keep the routed edge reachable", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFocusScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openRuntimeFiles(page);

    await page.locator(`.architecture-node-shell[data-node-id="${A_ID}"] .architecture-node`).click();
    await page.getByRole("button", { name: "Focus dependencies" }).click();
    const boundsBefore = await nodeBounds(page);

    await clickEdgePath(page, C_TO_A);
    await assertConnection(page, C_ID, A_ID);
    assert.equal(await page.getByRole("button", { name: "Exit focus" }).getAttribute("aria-pressed"), "true");

    await page.getByRole("button", { name: "Show arrows", exact: true }).click();
    assert.equal(await page.locator(".architecture-edge-hit").count(), 0);
    const aShell = page.locator(`.architecture-node-shell[data-node-id="${A_ID}"]`);
    await aShell.locator('.architecture-port[data-direction="in"]').click();
    await page.locator(".architecture-port-target").filter({ hasText: "c.ts" }).first().click();
    await page.locator(".architecture-port-popover").waitFor({ state: "hidden", timeout: 2_000 });
    await assertConnection(page, C_ID, A_ID);
    assert.deepEqual(await nodeBounds(page), boundsBefore);
  } finally {
    await env.cleanup();
  }
});

async function openRuntimeFiles(page: Page): Promise<void> {
  await page.locator('.architecture-node-shell[data-node-id="packages"]').waitFor();
  await page.locator('.architecture-node-shell[data-node-id="packages"] .architecture-node').dblclick();
  await page.locator('.architecture-node-shell[data-node-id="packages/runtime"]').waitFor();
  await page.locator('.architecture-node-shell[data-node-id="packages/runtime"] .architecture-node').dblclick();
  await page.locator(`.architecture-node-shell[data-node-id="${A_ID}"]`).waitFor();
}

async function clickEdgePath(page: Page, key: string, fraction = 0.5): Promise<void> {
  const group = page.locator(".architecture-edge-group").filter({
    has: page.locator(`.architecture-edge-hit[data-connection-key="${key}"]`),
  });
  const point = await group.locator(".architecture-edge-pointer").evaluate((element, ratio) => {
    const path = element as SVGPathElement;
    const svg = path.ownerSVGElement;
    const matrix = path.getScreenCTM();
    if (svg === null || matrix === null) return null;
    const local = path.getPointAtLength(path.getTotalLength() * ratio);
    const domPoint = svg.createSVGPoint();
    domPoint.x = local.x;
    domPoint.y = local.y;
    const screen = domPoint.matrixTransform(matrix);
    return { x: screen.x, y: screen.y };
  }, fraction);
  assert.ok(point !== null, `edge ${key} has a screen point`);
  await page.mouse.click(point.x, point.y);
}

async function assertConnection(page: Page, from: string, to: string): Promise<void> {
  assert.equal(await page.locator(".architecture-details h2").innerText(), "Connection details");
  assert.equal(await page.locator(".architecture-detail-file").first().innerText(), from);
  assert.equal(await page.locator(".architecture-detail-item > code").first().innerText(), to);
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

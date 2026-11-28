import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "@playwright/test";
import {
  architectureFirstRowHiddenScenario,
  architectureFirstRowVisibleScenario,
} from "../src/scenarios";
import { launchEnvironment } from "../src/view-registry";

const HIDDEN_ROOT_ID = "packages/deep/src/root.ts";
const VISIBLE_FIRST_ID = "packages/reach/src/a1.ts";

interface FirstRowView {
  readonly scrollLeft: number;
  readonly scrollTop: number;
  readonly clientWidth: number;
  readonly scrollWidth: number;
  readonly titleInsideCanvas: boolean;
}

test("entering a level scrolls a hidden first row into view", { timeout: 60_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFirstRowHiddenScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openComponentLevel(page, "packages/deep", HIDDEN_ROOT_ID);
    const view = await readFirstRowView(page, HIDDEN_ROOT_ID);
    assert.ok(view.scrollWidth > view.clientWidth, `expected a wide graph, got ${view.scrollWidth} <= ${view.clientWidth}`);
    assert.equal(
      view.titleInsideCanvas,
      true,
      `expected the first row title inside the canvas, got scrollLeft ${view.scrollLeft}`,
    );
    assert.ok(view.scrollLeft > 0, `expected the first row to be scrolled into view, got ${view.scrollLeft}`);
    assert.equal(view.scrollTop, 0);

    await page.setViewportSize({ width: 1000, height: 800 });
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await page.reload({ waitUntil: "domcontentloaded" });
    await enterComponent(page, "packages/deep", HIDDEN_ROOT_ID);
    const narrow = await readFirstRowView(page, HIDDEN_ROOT_ID);
    assert.ok(narrow.scrollLeft > view.scrollLeft, `expected a larger scroll in a narrower viewport, got ${narrow.scrollLeft}`);
    assert.equal(narrow.scrollTop, 0);
    assert.equal(narrow.titleInsideCanvas, true);
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

test("entering a wide level keeps a visible first row at the left edge", { timeout: 40_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFirstRowVisibleScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openComponentLevel(page, "packages/reach", VISIBLE_FIRST_ID);
    const view = await readFirstRowView(page, VISIBLE_FIRST_ID);
    assert.ok(view.scrollWidth > view.clientWidth, `expected a wide graph, got ${view.scrollWidth} <= ${view.clientWidth}`);
    assert.equal(view.scrollLeft, 0);
    assert.equal(view.scrollTop, 0);
    assert.equal(view.titleInsideCanvas, true);
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

async function openComponentLevel(page: Page, componentId: string, firstFileId: string): Promise<void> {
  const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
  await packages.waitFor();
  await packages.locator(".architecture-node").dblclick();
  await enterComponent(page, componentId, firstFileId);
}

async function enterComponent(page: Page, componentId: string, firstFileId: string): Promise<void> {
  const component = page.locator(`.architecture-node-shell[data-node-id="${componentId}"]`);
  await component.waitFor();
  await component.locator(".architecture-node").dblclick();
  await page.locator(`.architecture-node-shell[data-node-id="${firstFileId}"]`).waitFor();
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  }));
}

async function readFirstRowView(page: Page, titleNodeId: string): Promise<FirstRowView> {
  return page.evaluate((nodeId) => {
    const canvas = document.querySelector(".architecture-canvas");
    const title = document.querySelector(`.architecture-node-shell[data-node-id="${nodeId}"] .architecture-node-label`);
    if (!(canvas instanceof HTMLElement) || !(title instanceof HTMLElement)) {
      throw new Error(`missing canvas or title for ${nodeId}`);
    }
    const canvasBounds = canvas.getBoundingClientRect();
    const titleBounds = title.getBoundingClientRect();
    return {
      scrollLeft: canvas.scrollLeft,
      scrollTop: canvas.scrollTop,
      clientWidth: canvas.clientWidth,
      scrollWidth: canvas.scrollWidth,
      titleInsideCanvas: titleBounds.right > canvasBounds.left
        && titleBounds.left < canvasBounds.right
        && titleBounds.bottom > canvasBounds.top
        && titleBounds.top < canvasBounds.bottom,
    };
  }, titleNodeId);
}

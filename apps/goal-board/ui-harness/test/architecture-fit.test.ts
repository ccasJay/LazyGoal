import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "@playwright/test";
import { architectureViewPreferenceCookieName } from "../../src/archviewer/architecture-view-state";
import { architectureFitScenario } from "../src/scenarios";
import { launchEnvironment, type HarnessEnvironment } from "../src/view-registry";

const WIDE_COMPONENT_ID = "packages/wide";
const TALL_COMPONENT_ID = "packages/tall";
const WIDE_FIRST_FILE = "packages/wide/src/w01.ts";
const TALL_FIRST_FILE = "packages/tall/src/t01.ts";

interface Overflow {
  readonly left: number;
  readonly top: number;
}

test("fit keeps an ultra-wide row and an ultra-tall chain inside the canvas", { timeout: 60_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFitScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openComponent(page, WIDE_COMPONENT_ID, WIDE_FIRST_FILE);
    await fitToCanvas(page);
    const wideOverflow = await readOverflow(page);
    assert.ok(wideOverflow.left <= 1, `wide graph overflows horizontally by ${wideOverflow.left}px`);
    assert.ok(wideOverflow.top <= 1, `wide graph overflows vertically by ${wideOverflow.top}px`);
    const wideLabel = await readZoomLabel(page);
    assert.match(wideLabel, /^\d\.\d%$/, `expected a sub-10% fit label, got ${wideLabel}`);
    assert.ok(parseFloat(wideLabel) < 10, `expected a sub-10% fit zoom, got ${wideLabel}`);
    assert.equal(await isSurfaceInsideCanvas(page), true);

    await page.getByRole("button", { name: "Back", exact: true }).click();
    await enterComponent(page, TALL_COMPONENT_ID, TALL_FIRST_FILE);
    await fitToCanvas(page);
    const tallOverflow = await readOverflow(page);
    assert.ok(tallOverflow.left <= 1, `tall graph overflows horizontally by ${tallOverflow.left}px`);
    assert.ok(tallOverflow.top <= 1, `tall graph overflows vertically by ${tallOverflow.top}px`);
    const tallLabel = await readZoomLabel(page);
    assert.match(tallLabel, /^\d\.\d%$/, `expected a sub-10% fit label, got ${tallLabel}`);
    assert.ok(parseFloat(tallLabel) < 10, `expected a sub-10% fit zoom, got ${tallLabel}`);
    assert.equal(await isSurfaceInsideCanvas(page), true);
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

test("a fit zoom below 30% survives reload and zooms in from its actual value", { timeout: 60_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureFitScenario });
  try {
    const page = env.page;
    page.setDefaultTimeout(5_000);
    await openComponent(page, WIDE_COMPONENT_ID, WIDE_FIRST_FILE);
    await fitToCanvas(page);
    const fittedLabel = await readZoomLabel(page);
    const fittedZoom = parseFloat(fittedLabel) / 100;
    assert.ok(fittedZoom < 0.3, `expected a fit zoom below 30%, got ${fittedLabel}`);
    await waitForPersistedZoom(env, WIDE_COMPONENT_ID, fittedZoom);

    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForLevel(page, "wide");
    assert.equal(await readZoomLabel(page), fittedLabel);
    const restoredScale = await readSurfaceScale(page);
    assert.ok(
      Math.abs(restoredScale - fittedZoom) < 0.001,
      `expected to restore scale ${fittedZoom}, got ${restoredScale}`,
    );

    const canvas = page.locator(".architecture-canvas");
    const box = await canvas.boundingBox();
    assert.ok(box);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -100);
    await page.waitForFunction(
      (previous) => document.querySelector(".architecture-zoom-value")?.textContent !== previous,
      fittedLabel,
    );
    const wheeledLabel = await readZoomLabel(page);
    const wheeledZoom = parseFloat(wheeledLabel) / 100;
    assert.ok(wheeledZoom > fittedZoom, `expected the first wheel step to zoom in from ${fittedLabel}`);
    assert.ok(
      Math.abs(wheeledZoom - (fittedZoom + 0.1)) < 0.006,
      `expected one 10-point step from ${fittedLabel}, got ${wheeledLabel}`,
    );
    assert.notEqual(wheeledLabel, "30%");

    await page.getByRole("button", { name: "Back", exact: true }).click();
    await enterComponent(page, WIDE_COMPONENT_ID, WIDE_FIRST_FILE);
    assert.equal(await readZoomLabel(page), wheeledLabel);
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await enterComponent(page, TALL_COMPONENT_ID, TALL_FIRST_FILE);
    assert.equal(await readZoomLabel(page), "100%");
    const zoomOut = page.getByRole("button", { name: "Zoom out" });
    for (let index = 0; index < 8; index += 1) await zoomOut.click();
    assert.equal(await readZoomLabel(page), "30%");
    assert.equal(await zoomOut.isDisabled(), true);
    const refittedBox = await canvas.boundingBox();
    assert.ok(refittedBox);
    await page.mouse.move(refittedBox.x + refittedBox.width / 2, refittedBox.y + refittedBox.height / 2);
    await page.mouse.wheel(0, 100);
    assert.equal(await readZoomLabel(page), "30%");
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

async function openComponent(page: Page, componentId: string, firstFileId: string): Promise<void> {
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

async function fitToCanvas(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Fit to canvas" }).click();
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
}

async function readOverflow(page: Page): Promise<Overflow> {
  return page.locator(".architecture-canvas").evaluate((element) => ({
    left: element.scrollWidth - element.clientWidth,
    top: element.scrollHeight - element.clientHeight,
  }));
}

async function readZoomLabel(page: Page): Promise<string> {
  return page.locator(".architecture-zoom-value").innerText();
}

async function readSurfaceScale(page: Page): Promise<number> {
  return page.locator(".architecture-canvas-surface").evaluate(
    (element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).a,
  );
}

async function isSurfaceInsideCanvas(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const canvas = document.querySelector(".architecture-canvas");
    const surface = document.querySelector(".architecture-canvas-surface");
    if (!(canvas instanceof HTMLElement) || !(surface instanceof HTMLElement)) return false;
    const canvasBounds = canvas.getBoundingClientRect();
    const surfaceBounds = surface.getBoundingClientRect();
    return surfaceBounds.left >= canvasBounds.left - 1
      && surfaceBounds.right <= canvasBounds.right + 1
      && surfaceBounds.top >= canvasBounds.top - 1
      && surfaceBounds.bottom <= canvasBounds.bottom + 1;
  });
}

async function waitForLevel(page: Page, label: string): Promise<void> {
  await page.waitForFunction(
    (expected) => document.querySelector(".architecture-breadcrumb-current")?.textContent === expected,
    label,
    { timeout: 5_000 },
  );
}

async function waitForPersistedZoom(env: HarnessEnvironment, scopeId: string, zoom: number): Promise<void> {
  const workspaceRoot = env.server?.getScenario().workspace?.data?.workspaceRoot;
  assert.ok(workspaceRoot !== undefined, "scenario declares a workspace root");
  const cookieName = architectureViewPreferenceCookieName(workspaceRoot);
  await env.page.waitForFunction(
    (expected) => {
      const prefix = `${expected.cookieName}=`;
      const raw = document.cookie
        .split(";")
        .map((part) => part.trim())
        .find((part) => part.startsWith(prefix))
        ?.slice(prefix.length);
      if (raw === undefined) return false;
      try {
        const record = JSON.parse(decodeURIComponent(raw)) as { scopeId?: unknown; zoom?: unknown };
        return record.scopeId === expected.scopeId
          && typeof record.zoom === "number"
          && Math.abs(record.zoom - expected.zoom) < 0.001;
      } catch {
        return false;
      }
    },
    { cookieName, scopeId, zoom },
    { timeout: 5_000 },
  );
}

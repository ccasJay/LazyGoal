import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import type { Page } from "@playwright/test";
import type { BrowserArchitectureGraph } from "../../../../packages/web-contracts/src/index";
import { architectureViewPreferenceCookieName } from "../../src/archviewer/architecture-view-state";
import { createFixtureServer } from "../src/fixture-server";
import type { FixtureScenario } from "../src/fixture-types";
import {
  ARCHITECTURE_NESTED_PARENT_GRAPH,
  ARCHITECTURE_VIEW_STATE_GRAPH,
  architectureNestedViewStateScenario,
  architectureViewStateOtherWorkspaceScenario,
  architectureViewStateScenario,
} from "../src/scenarios";
import { launchEnvironment, type HarnessEnvironment } from "../src/view-registry";

const SELECTED_CONNECTION_KEY = "packages/runtime/src/a1.ts->packages/runtime/src/b1.ts";

const VIEW_STATE_WITHOUT_SELECTED_CONNECTION: BrowserArchitectureGraph = {
  ...ARCHITECTURE_VIEW_STATE_GRAPH,
  dependencies: ARCHITECTURE_VIEW_STATE_GRAPH.dependencies.filter(
    (dependency) => dependency.from !== "packages/runtime/src/a1.ts"
      || dependency.to !== "packages/runtime/src/b1.ts",
  ),
};

interface SavedScroll {
  readonly left: number;
  readonly top: number;
}

test("a full reload restores the browsing view", { timeout: 40_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureViewStateScenario });
  try {
    const saved = await applyViewState(env);
    await env.page.reload({ waitUntil: "domcontentloaded" });
    await waitForLevel(env.page, "runtime");
    await assertSavedView(env.page, saved);
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

test("revisiting a level restores its zoom and pan", { timeout: 30_000 }, async () => {
  const directoryId = "packages/runtime/src/extra";
  const graph: BrowserArchitectureGraph = {
    ...ARCHITECTURE_VIEW_STATE_GRAPH,
    files: [
      ...ARCHITECTURE_VIEW_STATE_GRAPH.files,
      { path: `${directoryId}/child.ts`, componentId: "packages/runtime" },
    ],
  };
  const env = await launchEnvironment({
    view: "architecture",
    scenario: withArchitecture(architectureViewStateScenario, graph),
  });
  try {
    const { page } = env;
    await openRuntimeFiles(page);
    const zoomIn = page.getByRole("button", { name: "Zoom in" });
    const zoom = page.locator(".architecture-zoom-value");
    const canvas = page.locator(".architecture-canvas");
    const directory = page.locator(`.architecture-node-shell[data-node-id="${directoryId}"] .architecture-node`);
    await zoomIn.click();
    await zoomIn.click();
    await directory.focus();
    const saved = await canvas.evaluate((element) => {
      element.scrollTo({ left: 240, top: 180 });
      return { left: element.scrollLeft, top: element.scrollTop };
    });
    assert.ok(saved.left > 0 && saved.top > 0);

    await page.keyboard.press("Enter");
    await waitForLevel(page, "extra");
    assert.equal(await zoom.innerText(), "100%");
    await assertCanvasScroll(page, { left: 0, top: 0 });
    await zoomIn.click();

    await page.getByRole("button", { name: "Back", exact: true }).click();
    await waitForLevel(page, "runtime");
    assert.equal(await zoom.innerText(), "120%");
    await assertCanvasScroll(page, saved);

    await directory.focus();
    await canvas.evaluate((element, scroll) => element.scrollTo(scroll), saved);
    await page.keyboard.press("Enter");
    await waitForLevel(page, "extra");
    assert.equal(await zoom.innerText(), "110%");
    await page.getByRole("navigation", { name: "Architecture breadcrumb" })
      .getByRole("button", { name: "runtime", exact: true }).click();
    await waitForLevel(page, "runtime");
    assert.equal(await zoom.innerText(), "120%");
    await assertCanvasScroll(page, saved);
  } finally {
    await env.cleanup();
  }
});

test("a removed selected connection keeps the level and clears the selection", { timeout: 40_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureViewStateScenario });
  try {
    const page = env.page;
    const saved = await applyViewState(env);
    requireServer(env).updateScenario(withArchitecture(architectureViewStateScenario, VIEW_STATE_WITHOUT_SELECTED_CONNECTION));
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForLevel(page, "runtime");

    assert.equal(await page.locator(".architecture-zoom-value").innerText(), "120%");
    assert.equal(
      await page.getByRole("button", { name: "Show arrows", exact: true }).getAttribute("aria-pressed"),
      "false",
    );
    const empty = page.locator(".architecture-empty");
    await empty.waitFor();
    assert.match(await empty.innerText(), /Select a connection/);
    await assertCanvasScroll(page, saved);
    assert.equal(
      await page.locator(`.architecture-edge-pointer[data-connection-key="${SELECTED_CONNECTION_KEY}"]`).count(),
      0,
    );
  } finally {
    await env.cleanup();
  }
});

test("a deleted level falls back to the nearest existing parent", { timeout: 40_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureNestedViewStateScenario });
  try {
    const page = env.page;
    await openNestedDirectory(page);
    const connectionKey = "apps/goal-board/src/archviewer/f1.ts->apps/goal-board/src/archviewer/f2.ts";
    await page.locator(`.architecture-edge-pointer[data-connection-key="${connectionKey}"]`).press("Enter");
    await page.getByRole("button", { name: "Zoom in" }).click();
    await page.getByRole("button", { name: "Zoom in" }).click();
    const arrows = page.getByRole("button", { name: "Show arrows", exact: true });
    await arrows.click();

    const canvas = page.locator(".architecture-canvas");
    const overflowTop = await canvas.evaluate((element) => element.scrollHeight - element.clientHeight);
    assert.ok(overflowTop > 100, `expected vertical overflow, got ${overflowTop}`);
    await canvas.evaluate((element) => element.scrollTo({ top: 200 }));
    const savedTop = await canvas.evaluate((element) => element.scrollTop);
    assert.ok(savedTop > 0);
    await waitForPersistedScope(env, "apps/goal-board/src/archviewer");

    requireServer(env).updateScenario(withArchitecture(architectureNestedViewStateScenario, ARCHITECTURE_NESTED_PARENT_GRAPH));
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForLevel(page, "goal-board");

    assert.equal(await page.locator(".architecture-zoom-value").innerText(), "120%");
    assert.equal(await arrows.getAttribute("aria-pressed"), "false");
    assert.match(await page.locator(".architecture-empty").innerText(), /Select a connection/);
    const scroll = await canvas.evaluate((element) => ({ left: element.scrollLeft, top: element.scrollTop }));
    assert.deepEqual(scroll, { left: 0, top: 0 });
  } finally {
    await env.cleanup();
  }
});

test("the same workspace on a new port restores the browsing view", { timeout: 90_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureViewStateScenario });
  const second = await createFixtureServer({
    scenario: architectureViewStateScenario,
    distDir: resolve(import.meta.dirname, "../../dist"),
  });
  try {
    const saved = await applyViewState(env);
    await env.page.goto(second.launchUrl, { waitUntil: "domcontentloaded" });
    await waitForLevel(env.page, "runtime");
    await assertSavedView(env.page, saved);
  } finally {
    await env.cleanup();
    await second.close();
  }
});

test("another workspace keeps its own browsing view", { timeout: 90_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureViewStateScenario });
  const firstLaunchUrl = requireServer(env).launchUrl;
  const other = await createFixtureServer({
    scenario: architectureViewStateOtherWorkspaceScenario,
    distDir: resolve(import.meta.dirname, "../../dist"),
  });
  try {
    const page = env.page;
    const saved = await applyViewState(env);
    await page.goto(other.launchUrl, { waitUntil: "domcontentloaded" });
    await page.locator(".architecture-canvas").waitFor();
    await waitForLevel(page, "Workspace");
    assert.equal(await page.locator(".architecture-zoom-value").innerText(), "100%");
    assert.equal(
      await page.getByRole("button", { name: "Show arrows", exact: true }).getAttribute("aria-pressed"),
      "true",
    );

    await page.goto(firstLaunchUrl, { waitUntil: "domcontentloaded" });
    await waitForLevel(page, "runtime");
    await assertSavedView(page, saved);
  } finally {
    await env.cleanup();
    await other.close();
  }
});

test("an unreadable browsing record falls back to the default canvas", { timeout: 40_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureViewStateScenario });
  try {
    const page = env.page;
    const workspaceRoot = requireWorkspaceRoot(env);
    const url = new URL(page.url());
    await env.context.addCookies([{
      name: architectureViewPreferenceCookieName(workspaceRoot),
      value: encodeURIComponent("{broken"),
      domain: url.hostname,
      path: "/",
    }]);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForLevel(page, "Workspace");
    assert.equal(await page.locator(".architecture-zoom-value").innerText(), "100%");
    assert.equal(
      await page.getByRole("button", { name: "Show arrows", exact: true }).getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(await page.locator(".architecture-details h2").innerText(), "Connection details");
  } finally {
    await env.cleanup();
  }
});

test("a failed first scan keeps the browsing record for the next successful load", { timeout: 40_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureViewStateScenario });
  try {
    const page = env.page;
    const saved = await applyViewState(env);
    requireServer(env).updateScenario({
      ...architectureViewStateScenario,
      architecture: { mode: "error", errorStatus: 503, errorCode: "architecture_unavailable" },
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    const error = page.locator('.architecture-status[role="alert"]');
    await error.waitFor();
    assert.match(await error.innerText(), /Architecture data is unavailable/);

    requireServer(env).updateScenario(architectureViewStateScenario);
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await waitForLevel(page, "runtime");
    await assertSavedView(page, saved);
  } finally {
    await env.cleanup();
  }
});

test("an untouched tab does not overwrite a newer record from another tab", { timeout: 60_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureViewStateScenario });
  const otherTab = await env.context.newPage();
  try {
    const untouched = env.page;
    const active = otherTab;
    untouched.setDefaultTimeout(5_000);
    active.setDefaultTimeout(5_000);

    await active.goto(untouched.url(), { waitUntil: "domcontentloaded" });
    await active.locator(".architecture-canvas").waitFor();
    assert.equal(await untouched.locator(".architecture-breadcrumb-current").innerText(), "Workspace");
    assert.equal(await untouched.locator(".architecture-zoom-value").innerText(), "100%");

    await openRuntimeFiles(active);
    await active.getByRole("button", { name: "Zoom in" }).click();
    assert.equal(await active.locator(".architecture-zoom-value").innerText(), "110%");
    await waitForPersistedZoom(env, "packages/runtime", 1.1);

    // 未操作过的标签页重载时只读取最新记录，不把自己 100% 的旧现场写回。
    await untouched.reload({ waitUntil: "domcontentloaded" });
    await waitForLevel(untouched, "runtime");
    assert.equal(await untouched.locator(".architecture-zoom-value").innerText(), "110%");
  } finally {
    await otherTab.close();
    await env.cleanup();
  }
});

function withArchitecture(scenario: FixtureScenario, graph: BrowserArchitectureGraph): FixtureScenario {
  return { ...scenario, architecture: { data: graph } };
}

function requireServer(env: HarnessEnvironment) {
  assert.ok(env.server !== undefined, "fixture server is running");
  return env.server;
}

function requireWorkspaceRoot(env: HarnessEnvironment): string {
  const workspaceRoot = requireServer(env).getScenario().workspace?.data?.workspaceRoot;
  assert.ok(workspaceRoot !== undefined, "scenario declares a workspace root");
  return workspaceRoot;
}

async function applyViewState(env: HarnessEnvironment): Promise<SavedScroll> {
  const page = env.page;
  page.setDefaultTimeout(5_000);
  await openRuntimeFiles(page);
  await page.locator(`.architecture-edge-pointer[data-connection-key="${SELECTED_CONNECTION_KEY}"]`).press("Enter");
  const zoomIn = page.getByRole("button", { name: "Zoom in" });
  await zoomIn.click();
  await zoomIn.click();
  await page.getByRole("button", { name: "Show arrows", exact: true }).click();

  const canvas = page.locator(".architecture-canvas");
  const overflow = await canvas.evaluate((element) => ({
    left: element.scrollWidth - element.clientWidth,
    top: element.scrollHeight - element.clientHeight,
  }));
  assert.ok(overflow.left > 100, `expected horizontal overflow, got ${overflow.left}`);
  assert.ok(overflow.top > 100, `expected vertical overflow, got ${overflow.top}`);
  await canvas.evaluate((element) => element.scrollTo({ left: 240, top: 180 }));
  const saved = await canvas.evaluate((element) => ({
    left: element.scrollLeft,
    top: element.scrollTop,
  }));
  assert.ok(saved.left > 0 && saved.top > 0);
  await waitForPersistedScroll(env, saved);
  return saved;
}

async function openRuntimeFiles(page: Page): Promise<void> {
  const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
  await packages.waitFor();
  await packages.locator(".architecture-node").dblclick();
  const runtime = page.locator('.architecture-node-shell[data-node-id="packages/runtime"]');
  await runtime.waitFor();
  await runtime.locator(".architecture-node").dblclick();
  await page.locator('.architecture-node-shell[data-node-id="packages/runtime/src/a1.ts"]').waitFor();
}

async function openNestedDirectory(page: Page): Promise<void> {
  const apps = page.locator('.architecture-node-shell[data-node-id="apps"]');
  await apps.waitFor();
  await apps.locator(".architecture-node").dblclick();
  const goalBoard = page.locator('.architecture-node-shell[data-node-id="apps/goal-board"]');
  await goalBoard.waitFor();
  await goalBoard.locator(".architecture-node").dblclick();
  const directory = page.locator('.architecture-node-shell[data-node-id="apps/goal-board/src/archviewer"]');
  await directory.waitFor();
  await directory.locator(".architecture-node").dblclick();
  await page.locator('.architecture-node-shell[data-node-id="apps/goal-board/src/archviewer/f1.ts"]').waitFor();
}

async function waitForLevel(page: Page, label: string): Promise<void> {
  await page.waitForFunction(
    (expected) => document.querySelector(".architecture-breadcrumb-current")?.textContent === expected,
    label,
    { timeout: 5_000 },
  );
}

async function waitForPersistedScroll(env: HarnessEnvironment, saved: SavedScroll): Promise<void> {
  const cookieName = architectureViewPreferenceCookieName(requireWorkspaceRoot(env));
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
        const record = JSON.parse(decodeURIComponent(raw)) as {
          scopeId?: unknown;
          scrollLeft?: unknown;
          scrollTop?: unknown;
        };
        return record.scopeId === "packages/runtime"
          && typeof record.scrollLeft === "number"
          && Math.abs(record.scrollLeft - expected.left) <= 1
          && typeof record.scrollTop === "number"
          && Math.abs(record.scrollTop - expected.top) <= 1;
      } catch {
        return false;
      }
    },
    { cookieName, left: saved.left, top: saved.top },
    { timeout: 5_000 },
  );
}

async function waitForPersistedScope(env: HarnessEnvironment, scopeId: string): Promise<void> {
  const cookieName = architectureViewPreferenceCookieName(requireWorkspaceRoot(env));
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
        const record = JSON.parse(decodeURIComponent(raw)) as { scopeId?: unknown };
        return record.scopeId === expected.scopeId;
      } catch {
        return false;
      }
    },
    { cookieName, scopeId },
    { timeout: 5_000 },
  );
}

async function waitForPersistedZoom(env: HarnessEnvironment, scopeId: string, zoom: number): Promise<void> {
  const cookieName = architectureViewPreferenceCookieName(requireWorkspaceRoot(env));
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
          && Math.abs(record.zoom - expected.zoom) <= 0.001;
      } catch {
        return false;
      }
    },
    { cookieName, scopeId, zoom },
    { timeout: 5_000 },
  );
}

async function assertSavedView(page: Page, saved: SavedScroll): Promise<void> {
  assert.equal(await page.locator(".architecture-zoom-value").innerText(), "120%");
  assert.equal(
    await page.getByRole("button", { name: "Show arrows", exact: true }).getAttribute("aria-pressed"),
    "false",
  );
  assert.equal(await page.locator(".architecture-details h2").innerText(), "Connection details");
  assert.match(await page.locator(".architecture-detail-item").first().innerText(), /a1\.ts/);
  await assertCanvasScroll(page, saved);
}

async function assertCanvasScroll(page: Page, saved: SavedScroll): Promise<void> {
  await page.waitForFunction(
    (expected) => {
      const element = document.querySelector(".architecture-canvas");
      return element instanceof HTMLElement
        && Math.abs(element.scrollLeft - expected.left) <= 1
        && Math.abs(element.scrollTop - expected.top) <= 1;
    },
    saved,
    { timeout: 5_000 },
  );
}

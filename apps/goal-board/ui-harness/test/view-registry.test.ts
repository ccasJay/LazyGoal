import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "@playwright/test";
import type { BrowserArchitectureGraph } from "../../../../packages/web-contracts/src/index";
import { createDefaultArchitectureGraph } from "../src/default-fixtures";
import type { FixtureEndpointConfig, FixtureScenario, FixtureServerInstance } from "../src/fixture-types";
import {
  architectureCrapLongLabelScenario,
  architectureCrapScenario,
  architectureMembersScenario,
  architecturePackageViolationsScenario,
  architectureRustExternalScenario,
  architectureRustMemberPanelScenario,
  architectureRustMembersScenario,
  architectureRustModuleScenario,
  architectureRustUseScenario,
  architectureTauriScenario,
  architectureViolationsScenario,
  architectureViewStateScenario,
  architectureWorkspaceSourceScenario,
  boardPopulatedScenario,
  STALE_CRAP_GRAPH,
  UPDATED_CRAP_GRAPH,
} from "../src/scenarios";
import {
  VIEW_REGISTRY,
  launchEnvironment,
  type ViewName,
} from "../src/view-registry";

const DEFAULT_ARCHITECTURE_GRAPH = createDefaultArchitectureGraph();

const REFRESHED_ARCHITECTURE_GRAPH: BrowserArchitectureGraph = {
  ...DEFAULT_ARCHITECTURE_GRAPH,
  files: [
    ...DEFAULT_ARCHITECTURE_GRAPH.files,
    { path: "apps/goal-board/src/new.ts", componentId: "apps/goal-board" },
  ],
};

test("architecture canvas centers a small graph without scrollable whitespace", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture" });
  try {
    const { page } = env;
    const canvas = page.locator(".architecture-canvas");
    const surface = page.locator(".architecture-canvas-surface");
    for (const width of [1280, 1100]) {
      await page.setViewportSize({ width, height: 900 });
      const bounds = await canvas.boundingBox();
      const graph = await surface.boundingBox();
      assert.ok(bounds && graph);
      assert.deepEqual(await canvas.evaluate((element) => ({
        x: element.scrollWidth - element.clientWidth,
        y: element.scrollHeight - element.clientHeight,
      })), { x: 0, y: 0 });
      assert.ok(Math.abs(graph.x + graph.width / 2 - bounds.x - bounds.width / 2) < 2);
      assert.ok(Math.abs(graph.y + graph.height / 2 - bounds.y - bounds.height / 2) < 2);
    }
  } finally {
    await env.cleanup();
  }
});

test("architecture canvas pans to the edges of a wide graph and fits it on request", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureViewStateScenario });
  try {
    const { page } = env;
    await openRuntimeCanvas(page);
    const canvas = page.locator(".architecture-canvas");
    await page.setViewportSize({ width: 1280, height: 1200 });
    await page.waitForFunction(() => {
      const canvas = document.querySelector(".architecture-canvas")!;
      return canvas.scrollWidth > canvas.clientWidth && canvas.scrollHeight === canvas.clientHeight;
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.waitForFunction(() => {
      const canvas = document.querySelector(".architecture-canvas")!;
      return canvas.scrollHeight > canvas.clientHeight;
    });
    const bounds = await canvas.boundingBox();
    assert.ok(bounds);
    const x = bounds.x + bounds.width - 30;
    const y = bounds.y + bounds.height - 70;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(bounds.x + 30, bounds.y + 30, { steps: 5 });
    await page.mouse.up();
    const scroll = await canvas.evaluate((element) => ({
      left: element.scrollLeft,
      top: element.scrollTop,
      maxLeft: element.scrollWidth - element.clientWidth,
      maxTop: element.scrollHeight - element.clientHeight,
      scrollbarWidth: getComputedStyle(element).scrollbarWidth,
    }));
    assert.ok(scroll.maxLeft > 0 && scroll.maxTop > 0);
    assert.equal(scroll.scrollbarWidth, "none");
    assert.equal(scroll.left, scroll.maxLeft);
    assert.equal(scroll.top, scroll.maxTop);
    const rightmost = await page.locator('[data-node-id="packages/runtime/src/a5.ts"]').boundingBox();
    const bottommost = await page.locator('[data-node-id="packages/runtime/src/f1.ts"]').boundingBox();
    assert.ok(rightmost && rightmost.x + rightmost.width <= bounds.x + bounds.width);
    assert.ok(bottommost && bottommost.y + bottommost.height <= bounds.y + bounds.height);

    await page.getByRole("button", { name: "Fit to canvas" }).click();
    assert.deepEqual(await canvas.evaluate((element) => ({
      x: element.scrollWidth - element.clientWidth,
      y: element.scrollHeight - element.clientHeight,
    })), { x: 0, y: 0 });
  } finally {
    await env.cleanup();
  }
});

test("architecture canvas wheel keeps the pointer anchored when a centered graph starts overflowing", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureViewStateScenario });
  try {
    const { page } = env;
    await openRuntimeCanvas(page);
    const canvas = page.locator(".architecture-canvas");
    const surface = page.locator(".architecture-canvas-surface");
    const size = await page.evaluate(() => {
      const canvas = document.querySelector(".architecture-canvas")!;
      const surface = document.querySelector(".architecture-canvas-surface")!.getBoundingClientRect();
      return {
        width: Math.ceil(innerWidth - canvas.clientWidth + surface.width + 64),
        height: Math.ceil(innerHeight - canvas.clientHeight + surface.height + 64),
      };
    });
    await page.setViewportSize(size);
    await page.waitForFunction(() => {
      const canvas = document.querySelector(".architecture-canvas")!;
      return canvas.scrollWidth === canvas.clientWidth && canvas.scrollHeight === canvas.clientHeight;
    });
    const before = await surface.boundingBox();
    assert.ok(before);
    const cursorX = before.x + before.width * 0.7;
    const cursorY = before.y + before.height * 0.7;

    await page.mouse.move(cursorX, cursorY);
    await page.mouse.wheel(0, -100);
    await page.getByText("110%", { exact: true }).waitFor();
    const after = await surface.boundingBox();
    assert.ok(after);
    assert.ok(await canvas.evaluate((element) => element.scrollLeft > 0 && element.scrollTop > 0));
    assert.ok(Math.abs((cursorX - before.x) - (cursorX - after.x) / 1.1) < 2);
    assert.ok(Math.abs((cursorY - before.y) - (cursorY - after.y) / 1.1) < 2);
    await page.mouse.wheel(0, 100);
    await page.getByText("100%", { exact: true }).waitFor();
    assert.equal(await canvas.evaluate((element) => element.scrollWidth - element.clientWidth), 0);
  } finally {
    await env.cleanup();
  }
});

async function openRuntimeCanvas(page: Page): Promise<void> {
  await page.locator('[data-node-id="packages"] .architecture-node').dblclick();
  await page.locator('[data-node-id="packages/runtime"] .architecture-node').dblclick();
  await page.locator('[data-node-id="packages/runtime/src/a1.ts"]').waitFor();
}

const NESTED_ARCHITECTURE_GRAPH: BrowserArchitectureGraph = {
  ...DEFAULT_ARCHITECTURE_GRAPH,
  files: [
    ...DEFAULT_ARCHITECTURE_GRAPH.files,
    { path: "apps/goal-board/src/archviewer/deep.ts", componentId: "apps/goal-board" },
  ],
};

const REFRESHED_WITHOUT_INTERNAL_EDGE: BrowserArchitectureGraph = {
  ...DEFAULT_ARCHITECTURE_GRAPH,
  dependencies: DEFAULT_ARCHITECTURE_GRAPH.dependencies.filter(
    (dependency) => dependency.from !== "apps/goal-board/src/api.ts"
      || dependency.to !== "apps/goal-board/src/local.ts",
  ),
};

function architectureScenario(
  architecture: FixtureEndpointConfig<BrowserArchitectureGraph>,
): FixtureScenario {
  return { ...boardPopulatedScenario, architecture };
}

test("view registry contains all 4 required view definitions", () => {
  const views: ViewName[] = ["architecture", "session", "trajectory", "settings"];
  for (const v of views) {
    const def = VIEW_REGISTRY[v];
    assert.ok(def, `VIEW_REGISTRY must contain ${v}`);
    assert.equal(def.name, v);
    assert.ok(def.readySelector.length > 0);
  }
});

test("launchEnvironment fails fast with dist_not_built when index.html is missing", async () => {
  await assert.rejects(
    async () => {
      await launchEnvironment({
        view: "architecture",
        distDir: "/tmp/non-existent-dist-dir-12345",
      });
    },
    /dist_not_built/,
  );
});

test("launchEnvironment rejects nonexistent goal without silent fallback", async () => {
  await assert.rejects(
    async () => {
      await launchEnvironment({
        view: "session",
        goalId: "non-existent-goal-9999",
      });
    },
    /goal_not_found/,
  );
});

test("launchEnvironment opens the Architecture workspace home", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture" });
  try {
    const heading = await env.page.locator("main h1").innerText();
    assert.equal(heading, "Architecture");
    assert.equal(await env.page.locator(".architecture-canvas").isVisible(), true);
  } finally {
    await env.cleanup();
  }
});

test("launchEnvironment successfully opens Settings view", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({ view: "settings" });
  try {
    const dialogVisible = await env.page.locator(".settings-dialog").isVisible();
    assert.equal(dialogVisible, true);
    const title = await env.page.locator(".settings-dialog-title").innerText();
    assert.equal(title, "Settings");
    const settingsVisible = await env.page.locator(".settings-page").isVisible();
    assert.equal(settingsVisible, true);
  } finally {
    await env.cleanup();
  }
});

test("architecture file details list declarations, class members and re-exports", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({
    view: "architecture",
    scenario: architectureMembersScenario,
  });
  try {
    const page = env.page;
    const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
    await packages.waitFor();
    await packages.locator(".architecture-node").dblclick();
    const catalog = page.locator('.architecture-node-shell[data-node-id="packages/model-catalog"]');
    await catalog.waitFor();
    await catalog.locator(".architecture-node").dblclick();

    const details = page.locator(".architecture-details");
    const entry = page.locator(
      '.architecture-node-shell[data-node-id="packages/model-catalog/src/index.ts"]',
    );
    await entry.waitFor();
    assert.equal(await entry.locator(".architecture-node-label").innerText(), "model-catalog");
    assert.deepEqual(await entry.locator(".architecture-node-member").allInnerTexts(), [
      "DefaultLlmModelCatalog",
      "createLlmModelCatalog",
      "LlmModelCatalog",
      "LlmModelCatalogOptions",
    ]);
    assert.doesNotMatch(await entry.innerText(), /\+\d+ more/);
    assert.doesNotMatch(await entry.innerText(), /packages\/model-catalog\/src/);
    await entry.locator(".architecture-node").click();
    assert.match(await details.innerText(), /packages\/model-catalog\/src\/index\.ts/);
    assert.equal(await details.locator("h2").innerText(), "File details");
    assert.deepEqual(await details.locator(".architecture-member-heading").allInnerTexts(), ["Re-exports"]);
    const sources = details.locator(".architecture-re-export-group");
    assert.deepEqual(await sources.locator(".architecture-member-source").allTextContents(), [
      "./model-catalog",
      "./catalog-options",
    ]);
    assert.deepEqual(await sources.nth(0).locator(".architecture-member-row code").allTextContents(), [
      "DefaultLlmModelCatalog",
      "createLlmModelCatalog",
      "LlmModelCatalog",
    ]);
    assert.deepEqual(await sources.nth(1).locator(".architecture-member-row code").allTextContents(), [
      "LlmModelCatalogOptions",
    ]);
    const typeReExports = sources.locator(".architecture-member-row").filter({ hasText: "Type only" });
    assert.deepEqual(await typeReExports.locator("code").allTextContents(), [
      "LlmModelCatalog",
      "LlmModelCatalogOptions",
    ]);
    assert.doesNotMatch(await details.innerText(), /\bLine \d+/);
    assert.match(await details.locator(".architecture-empty").innerText(), /No CRAP data/);
    assert.match(await details.locator(".architecture-detail-scroll").innerText(), /No CRAP data\s+Re-exports/);

    const implementation = page.locator(
      '.architecture-node-shell[data-node-id="packages/model-catalog/src/model-catalog.ts"]',
    );
    assert.equal(await implementation.locator(".architecture-node-label").innerText(), "model-catalog.ts");
    assert.deepEqual(await implementation.locator(".architecture-node-member").allInnerTexts(), [
      "DefaultLlmModelCatalog",
      "constructor",
      "list",
      "shouldDegrade",
      "createLlmModelCatalog",
      "legacyCatalogFactory",
      "localHelper",
    ]);
    await implementation.locator(".architecture-node").click();
    assert.equal(await details.locator("h2").innerText(), "File details");
    assert.deepEqual(await details.locator(".architecture-member-heading").allInnerTexts(), ["Declarations"]);
    const declarations = details.locator(
      ".architecture-file-members > .architecture-member-list > .architecture-member",
    );
    assert.equal(await declarations.count(), 4);
    const classDeclaration = await declarations.nth(0).innerText();
    assert.match(classDeclaration, /DefaultLlmModelCatalog/);
    const classMembers = details.locator(
      ".architecture-member-children > .architecture-member",
    );
    assert.equal(await classMembers.count(), 3);
    const memberTexts = await classMembers.allInnerTexts();
    assert.match(memberTexts[0] ?? "", /constructor/);
    assert.match(memberTexts[1] ?? "", /list/);
    assert.match(memberTexts[2] ?? "", /shouldDegrade/);
    assert.doesNotMatch(await details.innerText(), /\bLine \d+/);
    assert.equal(
      await details.locator(".architecture-detail-kind").innerText(),
      "Exported as legacyCatalogFactory",
    );
    assert.match(await details.locator(".architecture-empty").innerText(), /No CRAP data/);
  } finally {
    await env.cleanup();
  }
});

test("architecture renders Rust declarations through the shared member list", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({
    view: "architecture",
    scenario: architectureRustMemberPanelScenario,
  });
  try {
    const page = env.page;
    const rustRoot = page.locator('.architecture-node-shell[data-node-id="src"]');
    await rustRoot.waitFor();
    await rustRoot.locator(".architecture-node").dblclick();
    const storage = page.locator('.architecture-node-shell[data-node-id="src/storage.rs"]');
    await storage.waitFor();
    await storage.locator(".architecture-node").click();

    const details = page.locator(".architecture-details");
    assert.equal(await details.locator("h2").innerText(), "File details");
    assert.deepEqual(await details.locator(".architecture-member-heading").allInnerTexts(), ["Declarations"]);
    const declarations = details.locator(
      ".architecture-file-members > .architecture-member-list > .architecture-member",
    );
    assert.equal(await declarations.count(), 2);
    const texts = await declarations.allInnerTexts();
    assert.match(texts[0] ?? "", /open/);
    assert.match(texts[1] ?? "", /read_text/);
    assert.doesNotMatch(await details.innerText(), /\bLine \d+/);
    assert.equal(await details.locator(".architecture-file-functions").count(), 0);
    assert.match(await details.locator(".architecture-empty").innerText(), /No CRAP data/);
  } finally {
    await env.cleanup();
  }
});

test("architecture file details show the highest CRAP function and a no-data state", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({
    view: "architecture",
    scenario: architectureCrapScenario,
  });
  try {
    const page = env.page;
    const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
    await packages.waitFor();
    await packages.locator(".architecture-node").dblclick();
    const runtime = page.locator('.architecture-node-shell[data-node-id="packages/runtime"]');
    await runtime.waitFor();
    await runtime.locator(".architecture-node").dblclick();

    const service = page.locator('.architecture-node-shell[data-node-id="packages/runtime/src/service.ts"]');
    await service.waitFor();
    assert.match(await service.locator(".architecture-node").innerText(), /CRAP 12\.5/);
    assert.match(await service.locator(".architecture-node").getAttribute("aria-label") ?? "", /CRAP 12\.5/);
    const other = page.locator('.architecture-node-shell[data-node-id="packages/runtime/src/other.ts"]');
    await other.waitFor();
    assert.doesNotMatch(await other.locator(".architecture-node").innerText(), /CRAP/);

    await service.locator(".architecture-node").click();
    const heading = page.locator(".architecture-details h2");
    assert.equal(await heading.innerText(), "File details");
    const metrics = page.locator(".architecture-file-metrics");
    await metrics.waitFor();
    const metricText = await metrics.innerText();
    assert.match(metricText, /expensivePath/);
    assert.match(metricText, /\b12\.5\b/);
    assert.match(await page.locator(".architecture-details [aria-live]").innerText(), /CRAP 12\.5\b/);
    assert.match(metricText, /5/);
    assert.match(metricText, /50%/);
    assert.match(metricText, /2026-01-01T12:00:00\.000Z/);
    assert.match(
      await page.locator(".architecture-detail-scroll").innerText(),
      /Highest CRAP function[\s\S]*Declarations\s+expensivePath/,
    );

    await other.locator(".architecture-node").click();
    assert.equal(await heading.innerText(), "File details");
    assert.match(await page.locator(".architecture-empty").innerText(), /No CRAP data/);
  } finally {
    await env.cleanup();
  }
});

test("architecture drills from overview through a cross-layer port and returns", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture" });
  try {
    const page = env.page;
    assert.equal(await page.locator("main h1").innerText(), "Architecture");
    const apps = page.locator('.architecture-node-shell[data-node-id="apps"]');
    const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
    await apps.waitFor();
    await packages.waitFor();

    const overviewEdge = page.locator('.architecture-edge-pointer[data-connection-key="apps->packages"]');
    await overviewEdge.press("Enter");
    assert.equal(await page.locator(".architecture-details h2").innerText(), "Connection details");
    const overviewDetail = await page.locator(".architecture-detail-item").first().innerText();
    assert.match(overviewDetail, /apps\/goal-board\/src\/api\.ts/);
    assert.match(overviewDetail, /packages\/web-contracts\/src\/index\.ts/);

    await apps.locator(".architecture-node").dblclick();
    const goalBoard = page.locator('.architecture-node-shell[data-node-id="apps/goal-board"]');
    await goalBoard.waitFor();
    await goalBoard.locator('.architecture-port[data-direction="out"]').click();
    const targets = page.locator(".architecture-port-target-name");
    await targets.first().waitFor();
    assert.deepEqual(await targets.allInnerTexts(), ["web-contracts"]);
    const target = page.locator(".architecture-port-target").filter({ hasText: "web-contracts" }).first();
    await target.click();
    await page.locator(".architecture-port-popover").waitFor({ state: "hidden", timeout: 2_000 });
    const portDetail = await page.locator(".architecture-detail-item").first().innerText();
    assert.match(portDetail, /apps\/goal-board\/src\/api\.ts/);
    assert.match(portDetail, /packages\/web-contracts\/src\/index\.ts/);

    const arrowsToggle = page.getByRole("button", { name: "Show arrows", exact: true });
    await arrowsToggle.waitFor({ timeout: 2_000 });
    await arrowsToggle.click();
    assert.equal(await page.locator(".architecture-edge-layer").count(), 0);

    const hiddenOutbound = goalBoard.locator('.architecture-port[data-direction="out"]');
    await hiddenOutbound.click();
    const hiddenTargets = page.locator(".architecture-port-target-name");
    await hiddenTargets.first().waitFor();
    assert.deepEqual(await hiddenTargets.allInnerTexts(), ["web-contracts"]);
    await page.locator(".architecture-port-target").filter({ hasText: "web-contracts" }).first().click();
    await page.locator(".architecture-port-popover").waitFor({ state: "hidden", timeout: 2_000 });
    const hiddenDetail = await page.locator(".architecture-detail-item").first().innerText();
    assert.match(hiddenDetail, /apps\/goal-board\/src\/api\.ts/);
    assert.match(hiddenDetail, /packages\/web-contracts\/src\/index\.ts/);

    await arrowsToggle.click();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await apps.waitFor();
    const breadcrumb = await page.locator('.architecture-breadcrumb [aria-current="page"]').innerText();
    assert.equal(breadcrumb, "Workspace");
  } finally {
    await env.cleanup();
  }
});

test("architecture hides arrows while keeping dependency menus and selection", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture" });
  try {
    const page = env.page;
    const apps = page.locator('.architecture-node-shell[data-node-id="apps"]');
    const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
    await apps.waitFor();
    await packages.waitFor();

    await page.locator('.architecture-edge-pointer[data-connection-key="apps->packages"]').press("Enter");
    const detailBefore = await page.locator(".architecture-detail-item").first().innerText();
    const countsBefore = await page.locator(".architecture-counts").innerText();
    const appsBoxBefore = await apps.boundingBox();
    const packagesBoxBefore = await packages.boundingBox();

    const arrowsToggle = page.getByRole("button", { name: "Show arrows", exact: true });
    await arrowsToggle.waitFor({ timeout: 2_000 });
    assert.equal(await arrowsToggle.getAttribute("aria-pressed"), "true");
    await arrowsToggle.click();
    assert.equal(await arrowsToggle.getAttribute("aria-pressed"), "false");
    assert.equal(await page.locator(".architecture-edge-layer").count(), 0);
    assert.equal(await page.locator(".architecture-edge-pointer").count(), 0);
    assert.equal(await page.locator(".architecture-detail-item").first().innerText(), detailBefore);
    assert.equal(await page.locator(".architecture-counts").innerText(), countsBefore);

    const appsOutbound = apps.locator('.architecture-port[data-direction="out"]');
    await appsOutbound.click();
    const outboundTargets = page.locator(".architecture-port-target-name");
    await outboundTargets.first().waitFor();
    assert.deepEqual(await outboundTargets.allInnerTexts(), ["packages"]);
    await page.locator(".architecture-port-target").filter({ hasText: "packages" }).first().click();
    await page.locator(".architecture-port-popover").waitFor({ state: "hidden", timeout: 2_000 });
    assert.equal(await page.locator(".architecture-detail-item").first().innerText(), detailBefore);
    await assertImportPreview(page, "apps/goal-board/src/api.ts");

    const packagesInbound = packages.locator('.architecture-port[data-direction="in"]');
    await packagesInbound.click();
    const inboundTargets = page.locator(".architecture-port-target-name");
    await inboundTargets.first().waitFor();
    assert.deepEqual(await inboundTargets.allInnerTexts(), ["apps"]);
    await page.locator(".architecture-port-target").filter({ hasText: "apps" }).first().click();
    await page.locator(".architecture-port-popover").waitFor({ state: "hidden", timeout: 2_000 });
    assert.equal(await page.locator(".architecture-detail-item").first().innerText(), detailBefore);
    await assertImportPreview(page, "apps/goal-board/src/api.ts");

    assert.equal(
      await page.locator('.architecture-breadcrumb [aria-current="page"]').innerText(),
      "Workspace",
    );
    assert.equal(await page.locator(".architecture-zoom-value").innerText(), "100%");
    assert.deepEqual(await apps.boundingBox(), appsBoxBefore);
    assert.deepEqual(await packages.boundingBox(), packagesBoxBefore);

    await arrowsToggle.click();
    assert.equal(await arrowsToggle.getAttribute("aria-pressed"), "true");
    await page.locator('.architecture-edge-pointer[data-connection-key="apps->packages"]').waitFor({ state: "attached" });
    assert.equal(await page.locator('.architecture-edge-group[data-active="true"]').count(), 1);
    assert.equal(await page.locator(".architecture-detail-item").first().innerText(), detailBefore);
    assert.equal(await page.locator(".architecture-counts").innerText(), countsBefore);
    assert.equal(
      await page.locator('.architecture-breadcrumb [aria-current="page"]').innerText(),
      "Workspace",
    );
    assert.equal(await page.locator(".architecture-zoom-value").innerText(), "100%");
    assert.deepEqual(await apps.boundingBox(), appsBoxBefore);
    assert.deepEqual(await packages.boundingBox(), packagesBoxBefore);
  } finally {
    await env.cleanup();
  }
});

test("architecture marks rule violations in arrows, details, and node menus", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({
    view: "architecture",
    scenario: architectureViolationsScenario,
  });
  try {
    const page = env.page;
    const apps = page.locator('.architecture-node-shell[data-node-id="apps"]');
    const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
    await apps.waitFor();
    await packages.waitFor();

    const edge = page.locator('.architecture-edge-pointer[data-connection-key="apps->packages"]');
    await edge.waitFor({ state: "attached" });
    const badge = page.locator(".architecture-edge-violation");
    assert.equal(await badge.count(), 1);
    assert.equal(await badge.getAttribute("title"), "1 rule violation");
    assert.equal(await page.locator('.architecture-edge-group[data-violation="true"]').count(), 1);

    const line = page.locator('.architecture-edge-group[data-violation="true"] .architecture-edge-line');
    const red = await line.evaluate((element) => {
      const sample = document.createElement("span");
      sample.style.color = "var(--ruby-11)";
      element.ownerDocument.body.append(sample);
      const color = getComputedStyle(sample).color;
      sample.remove();
      return color;
    });
    assert.equal(await line.evaluate((element) => getComputedStyle(element).stroke), red);
    const marker = await line.getAttribute("marker-end");
    assert.ok(marker);
    assert.equal(await page.locator(`${marker.slice(4, -1)} path`).evaluate((element) => getComputedStyle(element).fill), red);
    assert.equal(await badge.evaluate((element) => getComputedStyle(element).color), red);

    await edge.press("Enter");
    assert.equal(await line.evaluate((element) => getComputedStyle(element).stroke), red);
    const items = page.locator(".architecture-detail-item");
    assert.equal(await items.count(), 2);
    const violation = page.locator(".architecture-detail-violation");
    assert.equal(await violation.count(), 1);
    assert.equal(await violation.innerText(), "goal-board cannot depend on runtime");
    assert.equal(await violation.evaluate((element) => getComputedStyle(element).color), red);
    const legalItem = items.filter({ hasText: "packages/web-contracts/src/index.ts" }).first();
    assert.equal(await legalItem.locator(".architecture-detail-violation").count(), 0);

    const violatingItem = items.filter({ hasText: "packages/runtime/src/index.ts" }).first();
    await violatingItem.locator(".architecture-detail-file").click();
    const dialog = page.locator(".architecture-reference-dialog");
    await dialog.waitFor();
    assert.match(
      await dialog.locator(".architecture-reference-paths").innerText(),
      /packages\/runtime\/src\/index\.ts/,
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });

    const arrowsToggle = page.getByRole("button", { name: "Show arrows", exact: true });
    await arrowsToggle.click();
    assert.equal(await page.locator(".architecture-edge-layer").count(), 0);

    const appsOutbound = apps.locator('.architecture-port[data-direction="out"]');
    assert.equal(await appsOutbound.getAttribute("data-violation"), "true");
    await appsOutbound.click();
    const outboundTarget = page.locator(".architecture-port-target").filter({ hasText: "packages" }).first();
    await outboundTarget.waitFor();
    assert.equal(await outboundTarget.locator(".architecture-port-target-violation").count(), 1);
    assert.equal(await outboundTarget.locator(".architecture-port-target-violation").evaluate((element) => getComputedStyle(element).color), red);
    await outboundTarget.click();
    await page.locator(".architecture-port-popover").waitFor({ state: "hidden", timeout: 2_000 });
    assert.equal(await page.locator(".architecture-detail-violation").innerText(), "goal-board cannot depend on runtime");

    const packagesInbound = packages.locator('.architecture-port[data-direction="in"]');
    assert.equal(await packagesInbound.getAttribute("data-violation"), "true");
    await packagesInbound.click();
    const inboundTarget = page.locator(".architecture-port-target").filter({ hasText: "apps" }).first();
    await inboundTarget.waitFor();
    assert.equal(await inboundTarget.locator(".architecture-port-target-violation").count(), 1);
    await inboundTarget.click();
    await page.locator(".architecture-port-popover").waitFor({ state: "hidden", timeout: 2_000 });
    assert.equal(await page.locator(".architecture-detail-violation").innerText(), "goal-board cannot depend on runtime");

    const menuViolatingItem = page.locator(".architecture-detail-item").filter({ hasText: "packages/runtime" }).first();
    await menuViolatingItem.locator(".architecture-detail-file").click();
    await dialog.waitFor();
    assert.match(
      await dialog.locator(".architecture-reference-paths").innerText(),
      /packages\/runtime\/src\/index\.ts/,
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });

    await arrowsToggle.click();
    await page.locator('.architecture-edge-pointer[data-connection-key="apps->packages"]').waitFor({ state: "attached" });
    assert.equal(await page.locator(".architecture-edge-violation").count(), 1);
  } finally {
    await env.cleanup();
  }
});

test("architecture marks package violations through drill-down and node menus", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({
    view: "architecture",
    scenario: architecturePackageViolationsScenario,
  });
  try {
    const page = env.page;
    const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
    await packages.waitFor();
    await packages.locator(".architecture-node").dblclick();

    const webContracts = page.locator('.architecture-node-shell[data-node-id="packages/web-contracts"]');
    await webContracts.waitFor();

    const edge = page.locator(
      '.architecture-edge-pointer[data-connection-key="packages/web-contracts->packages/runtime"]',
    );
    await edge.waitFor({ state: "attached" });
    assert.equal(await page.locator(".architecture-edge-violation").count(), 1);
    assert.equal(await page.locator('.architecture-edge-group[data-violation="true"]').count(), 1);

    await edge.press("Enter");
    const items = page.locator(".architecture-detail-item");
    assert.equal(await items.count(), 1);
    const violation = page.locator(".architecture-detail-violation");
    assert.equal(await violation.count(), 1);
    assert.equal(await violation.innerText(), "web-contracts cannot depend on runtime");

    const violatingItem = items.filter({ hasText: "packages/runtime/src/index.ts" }).first();
    await violatingItem.locator(".architecture-detail-file").click();
    const dialog = page.locator(".architecture-reference-dialog");
    await dialog.waitFor();
    assert.match(
      await dialog.locator(".architecture-reference-paths").innerText(),
      /packages\/runtime\/src\/index\.ts/,
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });

    await page.locator(
      '.architecture-edge-pointer[data-connection-key="packages/web-contracts->packages/contracts"]',
    ).press("Enter");
    assert.equal(await page.locator(".architecture-detail-item").count(), 1);
    assert.equal(await page.locator(".architecture-detail-violation").count(), 0);

    const arrowsToggle = page.getByRole("button", { name: "Show arrows", exact: true });
    await arrowsToggle.click();
    assert.equal(await page.locator(".architecture-edge-layer").count(), 0);

    const outbound = webContracts.locator('.architecture-port[data-direction="out"]');
    assert.equal(await outbound.getAttribute("data-violation"), "true");
    await outbound.click();
    const runtimeTarget = page.locator(".architecture-port-target").filter({ hasText: "runtime" }).first();
    await runtimeTarget.waitFor();
    assert.equal(await runtimeTarget.locator(".architecture-port-target-violation").count(), 1);
    const contractsTarget = page.locator(".architecture-port-target").filter({ hasText: "contracts" }).first();
    assert.equal(await contractsTarget.locator(".architecture-port-target-violation").count(), 0);
    await runtimeTarget.click();
    await page.locator(".architecture-port-popover").waitFor({ state: "hidden", timeout: 2_000 });
    assert.equal(await page.locator(".architecture-detail-violation").innerText(), "web-contracts cannot depend on runtime");

    const runtime = page.locator('.architecture-node-shell[data-node-id="packages/runtime"]');
    const inbound = runtime.locator('.architecture-port[data-direction="in"]');
    assert.equal(await inbound.getAttribute("data-violation"), "true");
    await inbound.click();
    const webContractsTarget = page.locator(".architecture-port-target").filter({ hasText: "web-contracts" }).first();
    await webContractsTarget.waitFor();
    assert.equal(await webContractsTarget.locator(".architecture-port-target-violation").count(), 1);
    await webContractsTarget.click();
    await page.locator(".architecture-port-popover").waitFor({ state: "hidden", timeout: 2_000 });
    assert.equal(await page.locator(".architecture-detail-violation").innerText(), "web-contracts cannot depend on runtime");

    const menuViolatingItem = page.locator(".architecture-detail-item").filter({ hasText: "packages/runtime" }).first();
    await menuViolatingItem.locator(".architecture-detail-file").click();
    await dialog.waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });

    await arrowsToggle.click();
    await page.locator(
      '.architecture-edge-pointer[data-connection-key="packages/web-contracts->packages/runtime"]',
    ).waitFor({ state: "attached" });
    assert.equal(await page.locator(".architecture-edge-violation").count(), 1);

    await webContracts.locator(".architecture-node").dblclick();
    await page.locator('.architecture-node-shell[data-node-id="packages/web-contracts/src/helper.ts"]').waitFor();
    await page.locator(
      '.architecture-edge-pointer[data-connection-key="packages/web-contracts/src/index.ts->packages/web-contracts/src/helper.ts"]',
    ).waitFor({ state: "attached" });
    assert.equal(await page.locator(".architecture-edge-violation").count(), 0);
    assert.equal(await page.locator('.architecture-edge-group[data-violation="true"]').count(), 0);
  } finally {
    await env.cleanup();
  }
});

test("architecture reports dependency rules that cannot be checked", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({
    view: "architecture",
    scenario: {
      ...boardPopulatedScenario,
      architecture: {
        data: { ...createDefaultArchitectureGraph(), ruleStatus: "invalid" },
      },
    },
  });
  try {
    const page = env.page;
    const warning = page.locator(".architecture-rules-warning");
    await warning.waitFor();
    assert.equal(await warning.innerText(), "Dependency rules could not be checked.");
    assert.equal(await page.locator(".architecture-edge-violation").count(), 0);
    assert.equal(await page.locator(".architecture-node-shell").count(), 2);
  } finally {
    await env.cleanup();
  }
});

test("architecture keyboard drill-down exposes internal file edges", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture" });
  try {
    const page = env.page;
    const appsNode = page.locator('.architecture-node-shell[data-node-id="apps"] .architecture-node');
    await appsNode.focus();
    await page.keyboard.press("Enter");

    const goalBoard = page.locator('.architecture-node-shell[data-node-id="apps/goal-board"]');
    await goalBoard.waitFor();
    const goalBoardNode = goalBoard.locator(".architecture-node");
    await goalBoardNode.focus();
    await page.keyboard.press("Enter");

    await page.locator('.architecture-node-shell[data-node-id="apps/goal-board/src/api.ts"]').waitFor();
    const internalEdge = page.locator(
      '.architecture-edge-pointer[data-connection-key="apps/goal-board/src/api.ts->apps/goal-board/src/local.ts"]',
    );
    await internalEdge.press("Enter");
    const detail = await page.locator(".architecture-detail-item").first().innerText();
    assert.match(detail, /apps\/goal-board\/src\/api\.ts/);
    assert.match(detail, /apps\/goal-board\/src\/local\.ts/);

    const breadcrumb = await page.locator('.architecture-breadcrumb [aria-current="page"]').innerText();
    assert.equal(breadcrumb, "goal-board");

    await page.locator(".architecture-breadcrumb button").filter({ hasText: "apps" }).click();
    await goalBoard.waitFor();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await page.locator('.architecture-node-shell[data-node-id="apps"]').waitFor();
    assert.equal(
      await page.locator('.architecture-breadcrumb [aria-current="page"]').innerText(),
      "Workspace",
    );
  } finally {
    await env.cleanup();
  }
});

test("architecture opens a read-only import preview and restores focus", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture" });
  try {
    const page = env.page;
    const fileButton = await openWebContractsFilePair(page);
    await fileButton.click();

    const dialog = page.locator(".architecture-reference-dialog");
    await dialog.waitFor();
    assert.equal(await dialog.getByRole("heading", { name: "Import source" }).isVisible(), true);
    assert.equal(await dialog.locator(".architecture-reference-line").innerText(), "Line 14");
    const highlighted = dialog.locator('.architecture-reference-code-line[data-highlighted="true"]');
    assert.equal(await highlighted.count(), 1);
    assert.match(await highlighted.innerText(), /from "\.\.\/\.\.\/contracts"/);
    assert.match(
      await dialog.locator(".architecture-reference-paths").innerText(),
      /packages\/web-contracts\/src\/index\.ts/,
    );

    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.waitForFunction(
      () => document.activeElement?.classList.contains("architecture-detail-file") === true,
    );
    assert.equal(await fileButton.evaluate((element) => element === document.activeElement), true);
    assert.equal(
      await page.locator('.architecture-breadcrumb [aria-current="page"]').innerText(),
      "apps",
    );
    const detail = await page.locator(".architecture-detail-item").first().innerText();
    assert.match(detail, /apps\/goal-board\/src\/api\.ts/);
    assert.match(detail, /packages\/web-contracts\/src\/index\.ts/);
  } finally {
    await env.cleanup();
  }
});

test("architecture import preview reports an import that disappeared", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({
    view: "architecture",
    scenario: {
      ...boardPopulatedScenario,
      architectureReference: {
        mode: "error",
        errorStatus: 404,
        errorCode: "reference_not_found",
      },
    },
  });
  try {
    const page = env.page;
    const fileButton = await openWebContractsFilePair(page);
    await fileButton.click();

    const error = page.locator(".architecture-reference-dialog .architecture-reference-error");
    await error.waitFor();
    assert.match(await error.innerText(), /Refresh the architecture/);
  } finally {
    await env.cleanup();
  }
});

test("architecture opens a root src component and previews its import", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({
    view: "architecture",
    scenario: architectureWorkspaceSourceScenario,
  });
  try {
    const page = env.page;
    const src = page.locator('.architecture-node-shell[data-node-id="src"]');
    const apps = page.locator('.architecture-node-shell[data-node-id="apps"]');
    const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
    await src.waitFor();
    await apps.waitFor();
    await packages.waitFor();

    await page.locator('.architecture-edge-pointer[data-connection-key="src->apps"]').press("Enter");
    const overviewDetail = await page.locator(".architecture-detail-item").first().innerText();
    assert.match(overviewDetail, /src\/main\.ts/);
    assert.match(overviewDetail, /apps\/goal-board\/src\/api\.ts/);

    await src.locator(".architecture-node").dblclick();
    await page.locator('.architecture-node-shell[data-node-id="src/main.ts"]').waitFor();
    await page.locator('.architecture-edge-pointer[data-connection-key="src/main.ts->src/value.ts"]').press("Enter");

    const fileButton = page.locator(".architecture-detail-file").filter({ hasText: "src/main.ts" }).first();
    await fileButton.click();
    const dialog = page.locator(".architecture-reference-dialog");
    await dialog.waitFor();
    assert.equal(await dialog.locator(".architecture-reference-line").innerText(), "Line 2");
    assert.match(
      await dialog.locator('.architecture-reference-code-line[data-highlighted="true"]').innerText(),
      /from "\.\/value\.js"/,
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(
      await page.locator('.architecture-breadcrumb [aria-current="page"]').innerText(),
      "src",
    );

    await page.getByRole("button", { name: "Back", exact: true }).click();
    await src.waitFor();
  } finally {
    await env.cleanup();
  }
});

test("architecture refresh keeps level selection zoom and arrow state", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture" });
  try {
    const page = env.page;
    await enterGoalBoardComponent(page);
    await openOutboundPort(page, "apps/goal-board/src/api.ts", "web-contracts");
    const detailBefore = await page.locator(".architecture-detail-item").first().innerText();

    const zoomIn = page.getByRole("button", { name: "Zoom in" });
    await zoomIn.click();
    await zoomIn.click();
    const arrows = page.getByRole("button", { name: "Show arrows", exact: true });
    await arrows.click();
    assert.equal(await page.locator(".architecture-zoom-value").innerText(), "120%");
    assert.equal(await arrows.getAttribute("aria-pressed"), "false");

    const server = env.server;
    assert.ok(server);
    server.updateScenario(architectureScenario({
      mode: "loading",
      delayMs: 500,
      data: REFRESHED_ARCHITECTURE_GRAPH,
    }));
    await page.getByRole("button", { name: "Refresh architecture" }).click();
    await page.locator(".architecture-refresh-status").waitFor();
    assert.equal(await page.locator(".architecture-canvas").isVisible(), true);
    assert.equal(await page.locator(".architecture-detail-item").first().innerText(), detailBefore);

    await page.locator('.architecture-node-shell[data-node-id="apps/goal-board/src/new.ts"]').waitFor({
      timeout: 5_000,
    });
    assert.equal(await page.locator(".architecture-detail-item").first().innerText(), detailBefore);
    assert.equal(await page.locator(".architecture-zoom-value").innerText(), "120%");
    assert.equal(await arrows.getAttribute("aria-pressed"), "false");
    assert.equal(
      await page.locator('.architecture-breadcrumb [aria-current="page"]').innerText(),
      "goal-board",
    );
    await page.locator(".architecture-refresh-status").waitFor({ state: "hidden" });
  } finally {
    await env.cleanup();
  }
});

test("architecture refresh failure keeps the last graph and allows retry", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture" });
  try {
    const page = env.page;
    await enterGoalBoardComponent(page);
    await openOutboundPort(page, "apps/goal-board/src/api.ts", "web-contracts");
    const detailBefore = await page.locator(".architecture-detail-item").first().innerText();

    const server = env.server;
    assert.ok(server);
    server.updateScenario(architectureScenario({
      mode: "error",
      errorStatus: 503,
      errorCode: "architecture_unavailable",
    }));
    await page.getByRole("button", { name: "Refresh architecture" }).click();
    const error = page.locator(".architecture-refresh-error");
    await error.waitFor();
    assert.match(await error.innerText(), /Showing the last successful scan/);
    assert.equal(await page.locator(".architecture-detail-item").first().innerText(), detailBefore);
    assert.equal(await page.locator(".architecture-canvas").isVisible(), true);

    server.updateScenario(architectureScenario({ data: REFRESHED_ARCHITECTURE_GRAPH }));
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await page.locator('.architecture-node-shell[data-node-id="apps/goal-board/src/new.ts"]').waitFor({
      timeout: 5_000,
    });
    assert.equal(await page.locator(".architecture-refresh-error").count(), 0);
    assert.equal(await page.locator(".architecture-detail-item").first().innerText(), detailBefore);
  } finally {
    await env.cleanup();
  }
});

test("architecture refresh clears a connection that disappeared", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture" });
  try {
    const page = env.page;
    await enterGoalBoardComponent(page);
    const connectionKey = "apps/goal-board/src/api.ts->apps/goal-board/src/local.ts";
    await page.locator(`.architecture-edge-pointer[data-connection-key="${connectionKey}"]`).press("Enter");
    assert.ok(await page.locator(".architecture-detail-item").count() > 0);

    const server = env.server;
    assert.ok(server);
    server.updateScenario(architectureScenario({ data: REFRESHED_WITHOUT_INTERNAL_EDGE }));
    await page.getByRole("button", { name: "Refresh architecture" }).click();

    const empty = page.locator(".architecture-empty");
    await empty.waitFor();
    assert.match(await empty.innerText(), /Select a connection/);
    assert.equal(
      await page.locator(`.architecture-edge-pointer[data-connection-key="${connectionKey}"]`).count(),
      0,
    );
    assert.equal(await page.locator('.architecture-edge-group[data-active="true"]').count(), 0);
    assert.equal(
      await page.locator('.architecture-breadcrumb [aria-current="page"]').innerText(),
      "goal-board",
    );
  } finally {
    await env.cleanup();
  }
});

test("architecture refresh falls back to the nearest remaining parent level", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "architecture",
    scenario: architectureScenario({ data: NESTED_ARCHITECTURE_GRAPH }),
  });
  try {
    const page = env.page;
    await enterGoalBoardComponent(page);
    const directory = page.locator('.architecture-node-shell[data-node-id="apps/goal-board/src/archviewer"]');
    await directory.waitFor();
    await directory.locator(".architecture-node").dblclick();
    await page.locator('.architecture-node-shell[data-node-id="apps/goal-board/src/archviewer/deep.ts"]').waitFor();
    assert.equal(
      await page.locator('.architecture-breadcrumb [aria-current="page"]').innerText(),
      "archviewer",
    );

    const zoomIn = page.getByRole("button", { name: "Zoom in" });
    await zoomIn.click();
    await zoomIn.click();
    const arrows = page.getByRole("button", { name: "Show arrows", exact: true });
    await arrows.click();

    const server = env.server;
    assert.ok(server);
    server.updateScenario(architectureScenario({ data: DEFAULT_ARCHITECTURE_GRAPH }));
    await page.getByRole("button", { name: "Refresh architecture" }).click();
    await page.locator('.architecture-node-shell[data-node-id="apps/goal-board/src/api.ts"]').waitFor();

    assert.equal(
      await page.locator('.architecture-breadcrumb [aria-current="page"]').innerText(),
      "goal-board",
    );
    assert.equal(await page.locator(".architecture-zoom-value").innerText(), "120%");
    assert.equal(await arrows.getAttribute("aria-pressed"), "false");
    assert.equal(await page.locator(".architecture-canvas").isVisible(), true);
  } finally {
    await env.cleanup();
  }
});

test("architecture first load failure shows the full-page error state", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({
    view: "architecture",
    scenario: architectureScenario({
      mode: "error",
      errorStatus: 503,
      errorCode: "architecture_unavailable",
    }),
  });
  try {
    const page = env.page;
    const error = page.locator('.architecture-status[role="alert"]');
    await error.waitFor();
    assert.match(await error.innerText(), /Architecture data is unavailable\./);
    assert.equal(await page.locator(".architecture-canvas").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Retry", exact: true }).isVisible(), true);
  } finally {
    await env.cleanup();
  }
});

test("architecture config errors show the failing config item", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({
    view: "architecture",
    scenario: architectureScenario({
      mode: "error",
      errorStatus: 503,
      errorCode: "architecture_unavailable",
      errorMessage: "archviewer.json · sources[1].root does not exist.",
    }),
  });
  try {
    const page = env.page;
    const error = page.locator('.architecture-status[role="alert"]');
    await error.waitFor();
    assert.match(await error.innerText(), /Architecture data is unavailable\./);
    assert.match(await error.innerText(), /archviewer\.json · sources\[1\]\.root does not exist\./);
    assert.equal(await page.locator(".architecture-canvas").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Retry", exact: true }).isVisible(), true);
  } finally {
    await env.cleanup();
  }
});

test("architecture refresh config error keeps the graph and shows the item", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture" });
  try {
    const page = env.page;
    await enterGoalBoardComponent(page);
    const server = env.server;
    assert.ok(server);
    server.updateScenario(architectureScenario({
      mode: "error",
      errorStatus: 503,
      errorCode: "architecture_unavailable",
      errorMessage: "archviewer.json · sources must be a non-empty array.",
    }));
    await page.getByRole("button", { name: "Refresh architecture" }).click();
    const error = page.locator(".architecture-refresh-error");
    await error.waitFor();
    assert.match(await error.innerText(), /Showing the last successful scan/);
    assert.match(await error.innerText(), /sources must be a non-empty array/);
    assert.equal(await page.locator(".architecture-canvas").isVisible(), true);
    assert.equal(
      await page.locator('.architecture-node-shell[data-node-id="apps/goal-board/src/api.ts"]').count(),
      1,
    );
  } finally {
    await env.cleanup();
  }
});

test("launchEnvironment successfully opens Session view without fallback", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({ view: "session" });
  try {
    const sessionVisible = await env.page.locator(".session").isVisible();
    assert.equal(sessionVisible, true);
    const content = await env.page.locator(".session").innerText();
    assert.match(content, /payment/i);
  } finally {
    await env.cleanup();
  }
});

async function enterGoalBoardComponent(page: Page) {
  const apps = page.locator('.architecture-node-shell[data-node-id="apps"]');
  await apps.waitFor();
  await apps.locator(".architecture-node").dblclick();
  const goalBoard = page.locator('.architecture-node-shell[data-node-id="apps/goal-board"]');
  await goalBoard.waitFor();
  await goalBoard.locator(".architecture-node").dblclick();
  await page.locator('.architecture-node-shell[data-node-id="apps/goal-board/src/api.ts"]').waitFor();
}

async function openOutboundPort(page: Page, nodeId: string, targetText: string) {
  const node = page.locator(`.architecture-node-shell[data-node-id="${nodeId}"]`);
  await node.locator('.architecture-port[data-direction="out"]').click();
  const target = page.locator(".architecture-port-target").filter({ hasText: targetText }).first();
  await target.click();
  await page.locator(".architecture-port-popover").waitFor({ state: "hidden", timeout: 2_000 });
}

async function assertImportPreview(page: Page, from: string) {
  const fileButton = page.locator(".architecture-detail-file").filter({ hasText: from }).first();
  await fileButton.click();
  const dialog = page.locator(".architecture-reference-dialog");
  await dialog.waitFor();
  assert.equal(await dialog.locator(".architecture-reference-line").innerText(), "Line 14");
  assert.match(
    await dialog.locator('.architecture-reference-code-line[data-highlighted="true"]').innerText(),
    /from "\.\.\/\.\.\/contracts"/,
  );
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
}

async function openWebContractsFilePair(page: Page) {
  const apps = page.locator('.architecture-node-shell[data-node-id="apps"]');
  await apps.waitFor();
  await apps.locator(".architecture-node").dblclick();
  const goalBoard = page.locator('.architecture-node-shell[data-node-id="apps/goal-board"]');
  await goalBoard.waitFor();
  await goalBoard.locator('.architecture-port[data-direction="out"]').click();
  const target = page.locator(".architecture-port-target").filter({ hasText: "web-contracts" }).first();
  await target.click();
  await page.locator(".architecture-port-popover").waitFor({ state: "hidden", timeout: 2_000 });
  return page.locator(".architecture-detail-file").filter({ hasText: "apps/goal-board/src/api.ts" }).first();
}

test("launchEnvironment successfully opens Trajectory view without fallback", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({ view: "trajectory" });
  try {
    const sessionVisible = await env.page.locator(".session").isVisible();
    assert.equal(sessionVisible, true);
    const tabActive = await env.page.locator(".session-tab-buttons button[aria-selected='true']").first().getAttribute("aria-label").catch(() => null);
    assert.ok(tabActive === "Trajectory" || (await env.page.locator(".trajectory, .trajectory-layout").count()) > 0);
  } finally {
    await env.cleanup();
  }
});

async function openRuntimeService(page: Page): Promise<void> {
  const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
  await packages.waitFor();
  await packages.locator(".architecture-node").dblclick();
  const runtime = page.locator('.architecture-node-shell[data-node-id="packages/runtime"]');
  await runtime.waitFor();
  await runtime.locator(".architecture-node").dblclick();
  const service = page.locator('.architecture-node-shell[data-node-id="packages/runtime/src/service.ts"]');
  await service.waitFor();
  await service.locator(".architecture-node").click();
  await page.locator(".architecture-file-metrics").waitFor();
}

function requireServer(server: FixtureServerInstance | undefined): FixtureServerInstance {
  assert.ok(server !== undefined, "fixture server is running");
  return server;
}

function metricsSucceeded(scope: string): FixtureScenario["architectureMetricsRefresh"] {
  return {
    data: {
      scope,
      state: "succeeded",
      collectedAt: "2026-02-02T00:00:00.000Z",
    },
  };
}

test("architecture refresh metrics updates the selected file and keeps level, selection and zoom", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureCrapScenario });
  try {
    const page = env.page;
    await openRuntimeService(page);
    const serviceNode = page.locator('.architecture-node-shell[data-node-id="packages/runtime/src/service.ts"]');
    assert.match(await serviceNode.locator(".architecture-node").innerText(), /CRAP 12\.5/);
    await page.getByRole("button", { name: "Zoom in" }).click();
    assert.equal(await page.locator(".architecture-zoom-value").innerText(), "110%");
    const beforeBox = await serviceNode.boundingBox();
    assert.ok(beforeBox);

    const refreshMetrics = page.getByRole("button", { name: "Refresh metrics" });
    await refreshMetrics.click();
    await page.locator(".architecture-metrics-refresh").getByText("Collecting…").waitFor();
    assert.equal(await refreshMetrics.isDisabled(), true);
    assert.match(await page.locator(".architecture-file-metrics").innerText(), /12\.5/);
    assert.equal(await page.locator(".architecture-breadcrumb-current").innerText(), "runtime");

    requireServer(env.server).updateScenario({
      ...architectureCrapScenario,
      architecture: { data: UPDATED_CRAP_GRAPH },
      architectureMetricsRefresh: metricsSucceeded("packages/runtime"),
    });
    await page.waitForFunction(() =>
      document.querySelector(".architecture-file-metrics")?.textContent?.includes("2026-02-02T00:00:00.000Z"));
    const metrics = await page.locator(".architecture-file-metrics").innerText();
    assert.match(metrics, /9\.5/);
    assert.match(metrics, /75%/);
    assert.match(await serviceNode.locator(".architecture-node").innerText(), /CRAP 9\.5/);
    assert.match(await serviceNode.locator(".architecture-node").getAttribute("aria-label") ?? "", /CRAP 9\.5/);
    assert.deepEqual(await serviceNode.boundingBox(), beforeBox, "node bounds stay stable across the metrics refresh");
    assert.equal(await page.locator(".architecture-details h2").innerText(), "File details");
    assert.equal(await page.locator(".architecture-breadcrumb-current").innerText(), "runtime");
    assert.equal(await page.locator(".architecture-zoom-value").innerText(), "110%");
    assert.equal(await page.locator(".architecture-metrics-error").count(), 0);
  } finally {
    await env.cleanup();
  }
});

test("architecture refresh metrics failure keeps the previous metrics and shows the reason", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureCrapScenario });
  try {
    const page = env.page;
    await openRuntimeService(page);
    await page.getByRole("button", { name: "Refresh metrics" }).click();
    requireServer(env.server).updateScenario({
      ...architectureCrapScenario,
      architectureMetricsRefresh: {
        data: { scope: "packages/runtime", state: "failed", error: "runtime tests failed" },
      },
    });
    const failure = page.locator(".architecture-metrics-error");
    await failure.waitFor();
    assert.match(await failure.innerText(), /Metrics refresh failed: runtime tests failed/);
    const metrics = await page.locator(".architecture-file-metrics").innerText();
    assert.match(metrics, /12\.5/);
    assert.match(metrics, /2026-01-01T12:00:00\.000Z/);
    assert.equal(await page.getByRole("button", { name: "Refresh metrics" }).isDisabled(), false);
    assert.equal(await page.locator(".architecture-metrics-status-error").count(), 0);
  } finally {
    await env.cleanup();
  }
});

test("architecture refresh metrics separates status query failures from collection failures", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureCrapScenario });
  try {
    const page = env.page;
    await openRuntimeService(page);
    await page.getByRole("button", { name: "Refresh metrics" }).click();
    requireServer(env.server).updateScenario({
      ...architectureCrapScenario,
      architectureMetricsRefresh: { mode: "error", errorStatus: 503, errorCode: "metrics_status_unavailable" },
    });
    const statusFailure = page.locator(".architecture-metrics-status-error");
    await statusFailure.waitFor();
    assert.match(await statusFailure.innerText(), /Could not check metrics refresh status\./);
    assert.match(await page.locator(".architecture-file-metrics").innerText(), /12\.5/);
    assert.equal(await page.locator(".architecture-metrics-error").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Refresh metrics" }).isDisabled(), true);
  } finally {
    await env.cleanup();
  }
});

test("architecture recognizes a running metrics refresh after reload", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureCrapScenario });
  try {
    const page = env.page;
    await openRuntimeService(page);
    await page.getByRole("button", { name: "Refresh metrics" }).click();
    await page.locator(".architecture-metrics-refresh").getByText("Collecting…").waitFor();

    await page.reload();
    await page.locator('.architecture-node-shell[data-node-id="packages/runtime/src/service.ts"]').waitFor();
    assert.equal(await page.locator(".architecture-breadcrumb-current").innerText(), "runtime");
    const refreshMetrics = page.getByRole("button", { name: "Refresh metrics" });
    await page.locator(".architecture-metrics-refresh").getByText("Collecting…").waitFor();
    assert.equal(await refreshMetrics.isDisabled(), true);

    requireServer(env.server).updateScenario({
      ...architectureCrapScenario,
      architecture: { data: UPDATED_CRAP_GRAPH },
      architectureMetricsRefresh: metricsSucceeded("packages/runtime"),
    });
    await page.waitForFunction(() =>
      document.querySelector(".architecture-file-metrics")?.textContent?.includes("2026-02-02T00:00:00.000Z"));
    assert.match(await page.locator(".architecture-file-metrics").innerText(), /9\.5/);
  } finally {
    await env.cleanup();
  }
});

test("architecture applies a metrics refresh that finished while away from the component", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureCrapScenario });
  try {
    const page = env.page;
    await openRuntimeService(page);
    await page.getByRole("button", { name: "Refresh metrics" }).click();
    await page.locator(".architecture-metrics-refresh").getByText("Collecting…").waitFor();

    await page.getByRole("button", { name: "Back", exact: true }).click();
    const runtime = page.locator('.architecture-node-shell[data-node-id="packages/runtime"]');
    await runtime.waitFor();
    requireServer(env.server).updateScenario({
      ...architectureCrapScenario,
      architecture: { data: UPDATED_CRAP_GRAPH },
      architectureMetricsRefresh: metricsSucceeded("packages/runtime"),
    });

    await runtime.locator(".architecture-node").dblclick();
    const service = page.locator('.architecture-node-shell[data-node-id="packages/runtime/src/service.ts"]');
    await service.waitFor();
    await service.locator(".architecture-node").click();
    await page.waitForFunction(
      () => document.querySelector(".architecture-file-metrics")?.textContent?.includes("2026-02-02T00:00:00.000Z"),
      undefined,
      { timeout: 10_000 },
    );
    assert.match(await page.locator(".architecture-file-metrics").innerText(), /9\.5/);
    assert.equal(await page.locator(".architecture-breadcrumb-current").innerText(), "runtime");
    assert.equal(await page.locator(".architecture-metrics-error").count(), 0);
  } finally {
    await env.cleanup();
  }
});

test("architecture keeps long file names and high CRAP scores fully visible", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureCrapLongLabelScenario });
  try {
    const page = env.page;
    const packages = page.locator('.architecture-node-shell[data-node-id="packages"]');
    await packages.waitFor();
    await packages.locator(".architecture-node").dblclick();
    const runtime = page.locator('.architecture-node-shell[data-node-id="packages/runtime"]');
    await runtime.waitFor();
    await runtime.locator(".architecture-node").dblclick();

    const fileId = "packages/runtime/src/long-file-name-that-should-be-truncated-in-the-canvas-node.ts";
    const shell = page.locator(`.architecture-node-shell[data-node-id="${fileId}"]`);
    await shell.waitFor();
    const node = shell.locator(".architecture-node");
    assert.match(await node.innerText(), /CRAP 289\.2/);
    assert.doesNotMatch(await node.innerText(), /289\.24/);
    assert.match(await node.getAttribute("aria-label") ?? "", /CRAP 289\.2/);

    const label = node.locator(".architecture-node-label");
    const tag = node.locator(".architecture-node-crap");
    await tag.waitFor();
    const nodeBox = await shell.boundingBox();
    const tagBox = await tag.boundingBox();
    assert.ok(nodeBox !== null && tagBox !== null);
    assert.ok(
      tagBox.x >= nodeBox.x && tagBox.x + tagBox.width <= nodeBox.x + nodeBox.width + 0.5,
      "CRAP tag stays inside the node horizontally",
    );
    assert.ok(
      tagBox.y >= nodeBox.y && tagBox.y + tagBox.height <= nodeBox.y + nodeBox.height + 0.5,
      "CRAP tag stays inside the node vertically",
    );
    const labelState = await label.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        overflow: style.textOverflow,
        whiteSpace: style.whiteSpace,
        clipped: element.scrollWidth > element.clientWidth,
      };
    });
    assert.equal(labelState.overflow, "ellipsis");
    assert.equal(labelState.whiteSpace, "nowrap");
    assert.equal(labelState.clipped, true, "long file name is truncated");
    const tagState = await tag.evaluate((element) => ({
      clipped: element.scrollWidth > element.clientWidth,
      fontSize: getComputedStyle(element).fontSize,
    }));
    assert.equal(tagState.clipped, false, "CRAP score stays fully visible");
    assert.equal(tagState.fontSize, "12px");

    await node.click();
    assert.equal(await page.locator(".architecture-details h2").innerText(), "File details");
    assert.match(await page.locator(".architecture-file-metrics").innerText(), /longFunction/);
  } finally {
    await env.cleanup();
  }
});

test("architecture marks stale metrics after source changes and clears them after re-collection", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureCrapScenario });
  try {
    const page = env.page;
    await openRuntimeService(page);
    const serviceNode = page.locator('.architecture-node-shell[data-node-id="packages/runtime/src/service.ts"]');
    assert.match(await serviceNode.locator(".architecture-node").innerText(), /CRAP 12\.5/);
    assert.doesNotMatch(await serviceNode.locator(".architecture-node").innerText(), /Stale/);

    requireServer(env.server).updateScenario({
      ...architectureCrapScenario,
      architecture: { data: STALE_CRAP_GRAPH },
    });
    await page.getByRole("button", { name: "Refresh architecture" }).click();
    await page.waitForFunction(() =>
      document.querySelector('.architecture-node-shell[data-node-id="packages/runtime/src/service.ts"] .architecture-node')
        ?.textContent?.includes("Stale"));
    assert.match(await serviceNode.locator(".architecture-node").innerText(), /CRAP 12\.5 · Stale/);
    const staleMetrics = await page.locator(".architecture-file-metrics").innerText();
    assert.match(staleMetrics, /12\.5/);
    assert.match(staleMetrics, /2026-01-01T12:00:00\.000Z/);
    assert.match(staleMetrics, /Stale — changed since collection/);

    const legacy = page.locator('.architecture-node-shell[data-node-id="packages/runtime/src/legacy.ts"]');
    await legacy.waitFor();
    await legacy.locator(".architecture-node").click();
    const legacyMetrics = await page.locator(".architecture-file-metrics").innerText();
    assert.match(legacyMetrics, /7\.5/);
    assert.match(legacyMetrics, /Source version unknown/);

    await serviceNode.locator(".architecture-node").click();
    await page.getByRole("button", { name: "Refresh metrics" }).click();
    requireServer(env.server).updateScenario({
      ...architectureCrapScenario,
      architecture: { data: UPDATED_CRAP_GRAPH },
      architectureMetricsRefresh: metricsSucceeded("packages/runtime"),
    });
    await page.waitForFunction(() =>
      document.querySelector(".architecture-file-metrics")?.textContent?.includes("2026-02-02T00:00:00.000Z"));
    assert.match(await serviceNode.locator(".architecture-node").innerText(), /CRAP 9\.5/);
    assert.doesNotMatch(await serviceNode.locator(".architecture-node").innerText(), /Stale/);
    assert.doesNotMatch(await page.locator(".architecture-file-metrics").innerText(), /Stale/);
    assert.equal(await page.locator(".architecture-breadcrumb-current").innerText(), "runtime");
  } finally {
    await env.cleanup();
  }
});

test("architecture shows Tauri command details and call source preview", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureTauriScenario });
  try {
    const page = env.page;
    await page.locator('.architecture-node-shell[data-node-id="src"]').waitFor();
    await page.locator('.architecture-node-shell[data-node-id="src-tauri/src"]').waitFor();

    await page.locator('.architecture-edge-pointer[data-connection-key="src->src-tauri/src"]').press("Enter");
    const detail = page.locator(".architecture-detail-item").first();
    await detail.waitFor();
    assert.match(await detail.innerText(), /src\/main\.ts/);
    assert.match(await detail.innerText(), /src-tauri\/src\/commands\.rs/);
    assert.equal(await detail.locator(".architecture-detail-kind").innerText(), "Tauri command");

    await detail.locator(".architecture-detail-file").click();
    const dialog = page.locator(".architecture-reference-dialog");
    await dialog.waitFor();
    assert.equal(await dialog.getByRole("heading", { name: "Call source" }).isVisible(), true);
    assert.equal(await dialog.locator(".architecture-reference-line").innerText(), "Line 2");
    assert.match(
      await dialog.locator('.architecture-reference-code-line[data-highlighted="true"]').innerText(),
      /invoke<string>\("read_text"\)/,
    );

    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await page.locator('.architecture-edge-group[data-active="true"]').count(), 1);
  } finally {
    await env.cleanup();
  }
});

test("architecture shows Rust module details and module source preview", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureRustModuleScenario });
  try {
    const page = env.page;
    const rustRoot = page.locator('.architecture-node-shell[data-node-id="src-tauri/src"]');
    await rustRoot.waitFor();
    await rustRoot.locator(".architecture-node").dblclick();
    await page.locator('.architecture-node-shell[data-node-id="src-tauri/src/lib.rs"]').waitFor();

    await page
      .locator('.architecture-edge-pointer[data-connection-key="src-tauri/src/lib.rs->src-tauri/src/commands.rs"]').press("Enter");
    const detail = page.locator(".architecture-detail-item").first();
    await detail.waitFor();
    assert.match(await detail.innerText(), /lib\.rs/);
    assert.match(await detail.innerText(), /commands\.rs/);
    assert.equal(await detail.locator(".architecture-detail-kind").innerText(), "Rust module");

    await detail.locator(".architecture-detail-file").click();
    const dialog = page.locator(".architecture-reference-dialog");
    await dialog.waitFor();
    assert.equal(await dialog.getByRole("heading", { name: "Module source" }).isVisible(), true);
    assert.equal(await dialog.locator(".architecture-reference-line").innerText(), "Line 1");
    assert.match(
      await dialog.locator('.architecture-reference-code-line[data-highlighted="true"]').innerText(),
      /pub mod commands;/,
    );

    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await page.locator('.architecture-edge-group[data-active="true"]').count(), 1);
  } finally {
    await env.cleanup();
  }
});

test("architecture lists mod and use records for the same file pair", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureRustUseScenario });
  try {
    const page = env.page;
    const rustRoot = page.locator('.architecture-node-shell[data-node-id="src-tauri/src"]');
    await rustRoot.waitFor();
    await rustRoot.locator(".architecture-node").dblclick();

    await page
      .locator('.architecture-edge-pointer[data-connection-key="src-tauri/src/commands.rs->src-tauri/src/commands"]').press("Enter");
    const items = page.locator(".architecture-detail-item");
    await items.first().waitFor();
    assert.equal(await items.count(), 2);
    assert.deepEqual(await page.locator(".architecture-detail-kind").allInnerTexts(), [
      "Rust module",
      "Rust use",
    ]);

    await items.nth(1).locator(".architecture-detail-file").click();
    const dialog = page.locator(".architecture-reference-dialog");
    await dialog.waitFor();
    assert.equal(await dialog.getByRole("heading", { name: "Use source" }).isVisible(), true);
    assert.equal(await dialog.locator(".architecture-reference-line").innerText(), "Line 1");
    assert.match(
      await dialog.locator('.architecture-reference-code-line[data-highlighted="true"]').innerText(),
      /use self::io::read;/,
    );

    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await page.locator('.architecture-edge-group[data-active="true"]').count(), 1);
  } finally {
    await env.cleanup();
  }
});

test("architecture shows public functions and a trait implementation edge", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureRustMembersScenario });
  try {
    const page = env.page;
    const root = page.locator('.architecture-node-shell[data-node-id="src"]');
    await root.waitFor();
    await root.locator(".architecture-node").dblclick();

    const storage = page.locator('.architecture-node-shell[data-node-id="src/storage.rs"] .architecture-node');
    await storage.click();
    const functions = page.locator(".architecture-function-item");
    await functions.first().waitFor();
    assert.equal(await functions.count(), 2);
    assert.deepEqual(await page.locator(".architecture-function-item code").allInnerTexts(), [
      "open",
      "read_text",
    ]);
    assert.doesNotMatch(await page.locator(".architecture-details").innerText(), /\bLine \d+/);
    assert.equal(await page.locator(".architecture-function-item .architecture-detail-kind").innerText(), "Tauri command");
    assert.equal(await page.locator(".architecture-function-item").filter({ hasText: "helper" }).count(), 0);

    await page.locator('.architecture-edge-pointer[data-connection-key="src/storage.rs->src/store.rs"]').press("Enter");
    const detail = page.locator(".architecture-detail-item").first();
    await detail.waitFor();
    assert.equal(await detail.locator(".architecture-detail-kind").innerText(), "Rust implementation");

    await detail.locator(".architecture-detail-file").click();
    const dialog = page.locator(".architecture-reference-dialog");
    await dialog.waitFor();
    assert.equal(await dialog.getByRole("heading", { name: "Implementation source" }).isVisible(), true);
    assert.equal(await dialog.locator(".architecture-reference-line").innerText(), "Line 3");
    assert.match(
      await dialog.locator('.architecture-reference-code-line[data-highlighted="true"]').innerText(),
      /impl crate::store::Store for DiskStore/,
    );

    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await page.locator('.architecture-edge-group[data-active="true"]').count(), 1);
  } finally {
    await env.cleanup();
  }
});

test("architecture shows an external crate node with its package and references", { timeout: 20_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture", scenario: architectureRustExternalScenario });
  try {
    const page = env.page;
    const root = page.locator('.architecture-node-shell[data-node-id="src"]');
    await root.waitFor();
    await root.locator(".architecture-node").dblclick();

    const external = page.locator('.architecture-node-shell[data-node-id="external:src:wire"]');
    await external.waitFor();
    assert.equal(await page.locator('.architecture-node-shell[data-node-id="external:src:unused"]').count(), 0);

    await external.locator(".architecture-node").click();
    await page.getByRole("heading", { name: "External crate" }).waitFor();
    const panel = page.locator(".architecture-details");
    assert.match(await panel.innerText(), /Package\s+serde/);
    assert.match(await panel.innerText(), /Referenced by\s+src\/config\.rs/);
  } finally {
    await env.cleanup();
  }
});

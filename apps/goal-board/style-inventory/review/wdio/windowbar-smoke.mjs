import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

// windowbar 移除冒烟：壳层结构断言 + day/night 双主题截图（无 goal、无文件夹，秒级）。
import * as ui from "file:///Users/sawyerlau/Project/LazyGoal/apps/desktop/ui-harness/support/ui.mjs";

const artifacts = process.env.UI_HARNESS_ARTIFACTS;

function shot(name) {
  return ui.saveViewportScreenshot(join(artifacts, name)).catch(() => {});
}

describe("windowbar 移除冒烟", () => {
  before(async () => {
    await mkdir(artifacts, { recursive: true });
    await browser.setWindowSize(1512, 982);
  });

  it("顶部 windowbar 已移除，topbar/侧栏/状态栏完好，双主题截图", async () => {
    await ui.createProject("windowbar 冒烟");

    const chrome = await browser.execute(() => ({
      windowbar: document.querySelector(".windowbar") === null,
      topbar: document.querySelector(".topbar") !== null,
      statusbar: document.querySelector(".statusbar") !== null,
      sidebarLogo: document.querySelector(".sidebar-full-logo") !== null,
      sidebarSearch: document.querySelector(".workspace-search") !== null,
      projectOverview: document.querySelector(".project-overview-title") !== null,
    }));
    assert.equal(chrome.windowbar, true, "workspace 壳层内 .windowbar 应已移除");
    assert.equal(chrome.topbar, true, "topbar 应保留");
    assert.equal(chrome.statusbar, true, "状态栏应保留");
    assert.equal(chrome.sidebarLogo, true, "侧栏 logo 应保留（logo 不动）");
    assert.equal(chrome.sidebarSearch, true, "侧栏搜索入口应保留");
    assert.equal(chrome.projectOverview, true, "应处于项目概览视图");
    await shot("chrome-day.png");

    await ui.click(".workspace-settings");
    await ui.waitForDisplayed(".settings-dialog");
    const nav = await browser.$('//nav[@aria-label="Settings"]//button[normalize-space(.)="Appearance"]');
    await nav.waitForDisplayed({ timeout: 5_000, timeoutMsg: "Appearance 分区未出现" });
    await nav.click();
    const night = await browser.$('button[role="radio"][value="night"]');
    await night.waitForDisplayed({ timeout: 5_000, timeoutMsg: "Theme Night 选项未出现" });
    await night.click();
    await browser.waitUntil(async () =>
      (await browser.execute(() => document.documentElement.dataset.theme ?? "day")) === "night",
      { timeout: 5_000, timeoutMsg: "切夜未生效" });
    await browser.keys("Escape");
    await shot("chrome-night.png");

    const persisted = await browser.execute(() => ({
      theme: document.documentElement.dataset.theme ?? "day",
      stored: window.localStorage.getItem("lazygoal_theme"),
    }));
    assert.equal(persisted.theme, "night", "data-theme 应为 night");
    assert.equal(persisted.stored, "night", "localStorage 应写入 night");
  });

  after(async () => {
    await ui.quitApp().catch(() => {});
  });
});

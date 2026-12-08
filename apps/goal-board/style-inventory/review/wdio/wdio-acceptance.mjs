import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

// goal-board-view-adoption WDIO 验收：真实 goal 会话跑通 4 视图 × 双主题（产品入口切夜）+ 持久化断言。
import * as ui from "file:///Users/sawyerlau/Project/LazyGoal/apps/desktop/ui-harness/support/ui.mjs";

const artifacts = process.env.UI_HARNESS_ARTIFACTS;
const projectDirectory = process.env.UI_HARNESS_PROJECT_DIRECTORY;
const MODEL_ID = "deepseek-v4-1-flash-1017";

function shot(name) {
  return ui.saveViewportScreenshot(join(artifacts, name)).catch(() => {});
}

async function readState() {
  return browser.execute(() => {
    const text = (selector) => document.querySelector(selector)?.textContent?.trim() ?? null;
    return {
      status: text(".session-state .task-state"),
      stream: text(".session-state .stream-state"),
      theme: document.documentElement.dataset.theme ?? "day",
      bodyBg: getComputedStyle(document.body).backgroundColor,
    };
  });
}

function menuVisible() {
  return browser.execute(() =>
    [...document.querySelectorAll('[role="menu"], .model-picker, .permission-popover')]
      .some((element) => element.getClientRects().length > 0));
}

async function closeStrayOverlays() {
  for (let attempt = 0; attempt < 3 && (await menuVisible()); attempt += 1) {
    if (attempt > 0) {
      await browser.execute(() => {
        const neutral = document.querySelector(".timeline") ?? document.body;
        for (const type of ["mousedown", "mouseup", "click"]) {
          neutral.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: 200, clientY: 200 }));
        }
      });
    }
    await browser.keys("Escape");
    await browser.waitUntil(async () => !(await menuVisible()), { timeout: 2_000, interval: 100 }).catch(() => {});
  }
}

async function approvePendingInteractionIfAny() {
  await browser.execute(() => {
    const panel = document.querySelector("section.approval.interaction-region");
    if (panel === null) return;
    const primary = panel.querySelector(".approval-primary");
    if (primary !== null && !primary.disabled) primary.click();
  });
}

async function submitGoal(intent) {
  await ui.click(ui.NEW_GOAL_BUTTON);
  const draft = await ui.waitForDisplayed(ui.COMPOSER_TEXTAREA);
  await draft.setValue(intent);
  await ui.click(".desktop-model-slot .current-model-control");
  await ui.chooseModel(MODEL_ID);
  await closeStrayOverlays();
  const send = await ui.waitForDisplayed(ui.SEND_BUTTON);
  await send.waitForClickable({ timeout: 30_000 });
  await send.click();
}

/** 到项目概览（壳层视图）。 */
async function goOverview() {
  await ui.click(".workspace-project-name");
  await ui.waitForDisplayed(ui.PROJECT_OVERVIEW_TITLE);
}

/** 回到会话（选中当前 Goal）。 */
async function goSession() {
  await ui.click("button.project-list-goal");
  await ui.waitForDisplayed(".session-state .task-state");
}

async function goTrajectory() {
  await ui.click('.session-view-tabs button[aria-label="Trajectory"]');
  await ui.waitForDisplayed(".tr-runbar");
}

async function goArchitecture() {
  await ui.click(ui.ARCHITECTURE_VIEW_BUTTON);
  await ui.waitForDisplayed(".architecture-head");
}

async function goConversation() {
  await ui.click(ui.CONVERSATION_VIEW_BUTTON);
}

/** 依次截四视图，前缀区分 day/night。每张截图前记录 DOM 侧主题真值。 */
async function shootViews(prefix) {
  const log = (tag) => browser.execute(() => ({
    theme: document.documentElement.dataset.theme ?? "day",
    bg: getComputedStyle(document.body).backgroundColor,
  })).then((s) => console.log(`[${prefix}] ${tag}: ${JSON.stringify(s)}`));
  await goSession();
  await browser.pause(600);
  await log("session");
  await shot(`${prefix}-session.png`);
  await goTrajectory();
  await browser.pause(600);
  await log("trajectory");
  await shot(`${prefix}-trajectory.png`);
  await goArchitecture();
  await browser.pause(600);
  await log("arch");
  await shot(`${prefix}-arch.png`);
  await goConversation();
  await goOverview();
  await browser.pause(600);
  await log("shell");
  await shot(`${prefix}-shell.png`);
}

describe("view-adoption WDIO 验收：真实 goal × 4 视图 × 双主题", () => {
  before(async () => {
    await mkdir(artifacts, { recursive: true });
    await browser.setWindowSize(1512, 982);
  });

  it("跑通 创建项目 → 真实 goal → Completed → 四视图 day → 产品入口切夜 → 四视图 night → 持久化断言", async () => {
    await ui.createProject("WDIO 验收");
    await ui.addProjectFolder(projectDirectory);
    await ui.setMainFolder();
    await shot("00-project-ready.png");

    const intent = [
      "这是一个 Go 写的 TODO 命令行项目。",
      "请阅读 README.md 和 docs/plan.md，然后用中文分三段极简回答：项目是做什么的、plan 里前两条待办、你建议先做哪条。",
      "不要修改任何文件，不要运行任何命令。",
    ].join("");
    await submitGoal(intent);
    await ui.waitForText(ui.USER_MESSAGE, "TODO", 60_000);
    await ui.waitForText(ui.SESSION_STREAM_STATE, "Connected", 60_000);

    const deadline = Date.now() + 300_000;
    let finalState;
    while (Date.now() < deadline) {
      finalState = await readState();
      await approvePendingInteractionIfAny();
      if (finalState.status === "Completed" || finalState.status === "Failed" || finalState.status === "Stopped") break;
      await browser.pause(1_000);
    }
    await browser.waitUntil(() => browser.execute(() =>
      document.querySelector(".message.assistant.transient-message") === null),
      { timeout: 60_000, interval: 300, timeoutMsg: "transient preview did not hand off to a committed message" });
    finalState = await readState();
    assert.equal(finalState.status, "Completed", `Goal 未到 Completed：${finalState.status}`);

    // —— day 四视图 ——
    await shootViews("day");
    await shot("01-day-done.png");

    // —— 轨迹结构断言（R1.2：轨道查看器结构冻结存在性）——
    await goSession();
    await goTrajectory();
    const rail = await browser.execute(() => ({
      lanes: [...document.querySelectorAll(".tr-timeline-labels span")].map((e) => e.textContent.trim()),
      spans: document.querySelectorAll(".tr-span").length,
      records: document.querySelectorAll(".ct-record").length,
      boundaries: document.querySelectorAll(".tr-boundary").length,
      source: document.querySelector(".tr-source")?.textContent?.trim() ?? null,
    }));
    await goConversation();
    assert.deepEqual(rail.lanes, ["Context", "Model", "Tools"], `泳道标签不符：${JSON.stringify(rail.lanes)}`);
    assert.ok(rail.spans > 0 && rail.records > 0, `轨道/账本为空：${JSON.stringify(rail)}`);

    // —— 产品入口切夜：Settings → Appearance → Theme → Night ——
    await ui.click(".workspace-settings");
    await ui.waitForDisplayed(".settings-dialog");
    const appearanceNav = await browser.$('//nav[@aria-label="Settings"]//button[normalize-space(.)="Appearance"]');
    await appearanceNav.waitForDisplayed({ timeout: 5_000, timeoutMsg: "Appearance 分区导航未出现" });
    await appearanceNav.click();
    await browser.pause(400);
    await shot("02-settings-day.png");
    const night = await browser.$('button[role="radio"][value="night"]');
    await night.waitForDisplayed({ timeout: 5_000, timeoutMsg: "Theme Night 选项未出现" });
    await night.click();
    await browser.waitUntil(async () => (await readState()).theme === "night",
      { timeout: 5_000, timeoutMsg: "产品入口切夜未即时生效" });
    await browser.pause(600);
    await shot("03-settings-night.png");
    await browser.keys("Escape");
    await browser.waitUntil(async () => browser.execute(() =>
      document.querySelector(".settings-dialog") === null || [...document.querySelectorAll(".settings-dialog")].every((e) => e.getClientRects().length === 0)),
      { timeout: 5_000 }).catch(() => {});

    // —— night 四视图 ——
    await shootViews("night");
    await shot("04-night-done.png");

    // —— 持久化断言（产品入口写入 localStorage + data-theme 保持）——
    const persisted = await browser.execute(() => ({
      theme: document.documentElement.dataset.theme ?? "day",
      stored: window.localStorage.getItem("lazygoal_theme"),
      cookieResidue: document.cookie.includes("lazygoal_theme"),
      bodyBg: getComputedStyle(document.body).backgroundColor,
    }));
    assert.equal(persisted.theme, "night", "data-theme 应保持 night");
    assert.equal(persisted.stored, "night", `主题持久化未写入 localStorage：${persisted.stored}`);
    assert.equal(persisted.cookieResidue, false, "不应残留 cookie 写入");
    assert.equal(persisted.bodyBg, "rgb(25, 24, 22)", `night 面板底色不符：${persisted.bodyBg}`);

    // —— 切回 day，保持现场干净 ——
    await ui.click(".workspace-settings");
    await ui.waitForDisplayed(".settings-dialog");
    const appearanceNav2 = await browser.$('//nav[@aria-label="Settings"]//button[normalize-space(.)="Appearance"]');
    await appearanceNav2.waitForDisplayed({ timeout: 5_000 });
    await appearanceNav2.click();
    const day = await browser.$('button[role="radio"][value="day"]');
    await day.waitForDisplayed({ timeout: 5_000 });
    await day.click();
    await browser.waitUntil(async () => (await readState()).theme === "day", { timeout: 5_000 });
    await browser.keys("Escape");
  });

  after(async () => {
    await ui.quitApp().catch(() => {});
  });
});

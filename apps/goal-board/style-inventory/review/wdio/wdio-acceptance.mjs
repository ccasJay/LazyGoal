import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

// goal-board-view-adoption WDIO 验收：真实 goal 会话跑通 4 视图 × 双主题（产品入口切夜）+ 持久化断言。
import * as ui from "../../../../desktop/ui-harness/support/ui.mjs";
import { assertScreenshotTheme } from "../../../../desktop/ui-harness/support/theme-frame.mjs";

const artifacts = process.env.UI_HARNESS_ARTIFACTS;
const projectDirectory = process.env.UI_HARNESS_PROJECT_DIRECTORY;
const MODEL_ID = "deepseek-v4-1-flash-1017";

async function shot(name, theme) {
  if (theme !== undefined) await waitForTheme(theme);
  const path = join(artifacts, name);
  await ui.saveViewportScreenshot(path);
  if (theme !== undefined) await assertScreenshotTheme(path, theme);
}

async function waitForTheme(theme) {
  await browser.waitUntil(async () => {
    const state = await readState();
    return state.theme === theme && state.scheme === (theme === "day" ? "light" : "dark");
  }, { timeout: 5_000, timeoutMsg: `The renderer did not apply the ${theme} palette` });
}

/** Drive the product control even when the previous run left a different theme selected. */
async function chooseTheme(theme) {
  await ui.click(".workspace-settings");
  await ui.waitForDisplayed(".settings-dialog");
  await ui.click('//nav[@aria-label="Settings"]//button[normalize-space(.)="Appearance"]');
  const option = await ui.waitForDisplayed(`button[role="radio"][value="${theme}"]`);
  await option.click();
  assert.equal(await option.getAttribute("aria-checked"), "true");
  await waitForTheme(theme);
}
async function closeSettings() {
  await browser.keys("Escape");
  await browser.waitUntil(async () => browser.execute(() =>
    [...document.querySelectorAll(".settings-dialog")].every(e => e.getClientRects().length === 0)),
    { timeout: 5_000, timeoutMsg: "Settings did not close" });
}

async function readState() {
  return browser.execute(() => {
    const text = (selector) => document.querySelector(selector)?.textContent?.trim() ?? null;
    return {
      status: text(".session-state .task-state"),
      stream: text(".session-state .stream-state"),
      theme: document.documentElement.dataset.theme,
      scheme: getComputedStyle(document.documentElement).colorScheme,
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

/** 每次截图先检查目标视图就绪，随后验证落盘像素；不同哈希本身不能证明主题正确。 */
async function shootViews(theme) {
  await goSession();
  await ui.click('.session-view-tabs button[aria-label="Activity"]');
  await ui.waitForDisplayed(ui.TIMELINE);
  await shot(`${theme}-session.png`, theme);
  await goTrajectory();
  await ui.waitForDisplayed(".tr-timeline");
  await shot(`${theme}-trajectory.png`, theme);
  await goArchitecture();
  await ui.waitForDisplayed(".architecture-canvas");
  await shot(`${theme}-arch.png`, theme);
  await goConversation();
  await goOverview();
  await shot(`${theme}-shell.png`, theme);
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
    await chooseTheme("day");
    await shot("02-settings-day.png", "day");
    await closeSettings();
    await shootViews("day");
    await shot("01-day-done.png", "day");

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

    await chooseTheme("night");
    await shot("03-settings-night.png", "night");
    await closeSettings();

    // —— night 四视图 ——
    await shootViews("night");
    await shot("04-night-done.png", "night");

    // —— 持久化断言（产品入口写入 localStorage + data-theme 保持）——
    await browser.refresh();
    await ui.waitForDisplayed(".workspace-settings");
    await waitForTheme("night");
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

    await chooseTheme("day");
    await closeSettings();
  });

  after(async () => {
    await ui.quitApp().catch(() => {});
  });
});

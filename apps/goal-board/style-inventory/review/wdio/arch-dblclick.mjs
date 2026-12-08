import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

// archviewer 双击进入节点修复验证：真实 goal 跑通后进 Architecture，
// 驱动级 doubleClick（快击）与 400ms 人速间隔连点（旧 150ms 窗口的必挂回归用例，
// 本机系统双击阈值 500ms，400ms 间隔应被计为双击）都要能进入子作用域。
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
      theme: document.documentElement.dataset.theme ?? "day",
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

/** 面包屑当前作用域名与条目数。 */
function readBreadcrumb() {
  return browser.execute(() => {
    const links = [...document.querySelectorAll(".architecture-breadcrumb-link, .architecture-breadcrumb-current")];
    return {
      current: document.querySelector(".architecture-breadcrumb-current")?.textContent?.trim() ?? null,
      entries: links.length,
    };
  });
}

/** 找一个可进入（hasChildren）的节点：aria-label 带进入提示。返回 id 与标题。 */
function findOpenableNode() {
  return browser.execute(() => {
    const button = document.querySelector('.architecture-node[aria-label*="Double-click or press Enter to open"]');
    if (button === null) return null;
    const wrapper = button.closest("[data-node-id]");
    return {
      id: wrapper?.getAttribute("data-node-id") ?? null,
      label: button.querySelector(".architecture-node-label")?.textContent?.trim() ?? button.textContent.trim(),
    };
  });
}

/** 诊断：当前画布全部节点的 kind/label/可进入性。 */
function dumpNodes() {
  return browser.execute(() =>
    [...document.querySelectorAll(".architecture-node")].map((button) => ({
      id: button.closest("[data-node-id]")?.getAttribute("data-node-id") ?? null,
      kind: button.getAttribute("data-kind"),
      label: button.querySelector(".architecture-node-label")?.textContent?.trim() ?? button.textContent.trim(),
      open: button.getAttribute("aria-label")?.includes("Double-click or press Enter to open") ?? false,
    })));
}

describe("archviewer 双击进入节点（修复验证）", () => {
  before(async () => {
    await mkdir(artifacts, { recursive: true });
    await browser.setWindowSize(1512, 982);
  });

  it("真实 goal → Architecture → 快击与人速连点均可进入子作用域", async () => {
    await ui.createProject("arch 连点验证");
    await ui.addProjectFolder(projectDirectory);
    await ui.setMainFolder();

    const intent = [
      "这是一个 TypeScript 写的 TODO 应用项目。",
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

    // 进入架构视图
    await ui.click(ui.CONVERSATION_VIEW_BUTTON);
    await ui.click(ui.ARCHITECTURE_VIEW_BUTTON);
    await ui.waitForDisplayed(".architecture-head");

    // 首次加载可能抢在 sidecar 架构扫描落盘前拿到空图（ready 但 components 为 0），
    // 此时页面停在 "Architecture update available" 等手动刷新：出现即点，直到节点出现。
    const nodesReady = await (async () => {
      const poll = async (timeoutMs) => {
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
          if ((await findOpenableNode()) !== null) return true;
          const clicked = await browser.execute(() => {
            const button = document.querySelector(".architecture-update-available")?.querySelector("button") ?? null;
            if (button === null) return false;
            button.click();
            return true;
          });
          await browser.pause(clicked ? 1_500 : 500);
        }
        return false;
      };
      if (await poll(20_000)) return true;
      // 二次挂载：重进 Architecture 强制新的 readGraph，测"快照晚写、旧结果滞留"假设。
      await ui.click(ui.CONVERSATION_VIEW_BUTTON);
      await ui.click(ui.ARCHITECTURE_VIEW_BUTTON);
      await ui.waitForDisplayed(".architecture-head");
      return poll(15_000);
    })();
    if (!nodesReady) {
      const dump = await browser.execute(() => ({
        status: document.querySelector(".architecture-status")?.textContent?.trim() ?? null,
        unavailable: document.querySelector(".architecture-unavailable")?.textContent?.trim() ?? null,
        updateBanner: document.querySelector(".architecture-update-available")?.textContent?.trim() ?? null,
        breadcrumb: [...document.querySelectorAll(".architecture-breadcrumb-link, .architecture-breadcrumb-current")].map((e) => e.textContent?.trim()),
        nodes: [...document.querySelectorAll(".architecture-node")].map((button) => ({
          id: button.closest("[data-node-id]")?.getAttribute("data-node-id") ?? null,
          kind: button.getAttribute("data-kind"),
          label: button.querySelector(".architecture-node-label")?.textContent?.trim() ?? button.textContent.trim(),
          open: button.getAttribute("aria-label")?.includes("Double-click or press Enter to open") ?? false,
        })),
      }));
      assert.fail(`无可进入的子节点出现，状态转储：${JSON.stringify(dump)}`);
    }

    // —— 用例 A：驱动级 doubleClick（快击）——
    const nodeA = await findOpenableNode();
    const rootBefore = await readBreadcrumb();
    const buttonA = await browser.$(`[data-node-id="${nodeA.id}"] .architecture-node`);
    await buttonA.doubleClick();
    await browser.waitUntil(async () => (await readBreadcrumb()).current !== rootBefore.current,
      { timeout: 3_000, timeoutMsg: "快击未进入子作用域" });
    const afterA = await readBreadcrumb();
    assert.ok(afterA.entries > rootBefore.entries, "进入后面包屑条目应增加");

    // —— 回到根作用域 ——
    const rootLink = await browser.$(".architecture-breadcrumb-link");
    await rootLink.click();
    await browser.waitUntil(async () => (await readBreadcrumb()).current === rootBefore.current,
      { timeout: 3_000, timeoutMsg: "未返回根作用域" });

    // —— 用例 B：人速连点（click → 400ms → click）。旧实现 150ms 窗口在此必挂：
    //    定时器已触发并删除 pending，第二次 click 的 detail=2 分支拿不到定时器，也不存在 dblclick 兜底。——
    const nodeB = await findOpenableNode();
    assert.ok(nodeB !== null, "返回根作用域后应仍能找到可进入节点");
    const buttonB = await browser.$(`[data-node-id="${nodeB.id}"] .architecture-node`);
    await buttonB.click();
    await browser.pause(400);
    await buttonB.click();
    await browser.waitUntil(async () => (await readBreadcrumb()).current !== rootBefore.current,
      { timeout: 3_000, timeoutMsg: "人速连点未进入子作用域（旧 150ms 窗口回归用例）" });

    await shot("arch-dblclick-entered.png");
  });

  after(async () => {
    await ui.quitApp().catch(() => {});
  });
});

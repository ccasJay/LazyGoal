/** 项目选择页的固定选择器与用户可见操作。 */

import { writeFile } from "node:fs/promises";
import { PNG } from "pngjs";

export const OPEN_DIRECTORY_BUTTON = 'button[aria-label="Open project"]';
export const PICKER_TITLE = ".project-home-main h1";
export const PROJECT_TRIGGER = ".workspace-project-name";
export const PROJECT_NAME = ".workspace-project-name .project-name-text";
export const PROJECT_SWITCH = ".workspace-project-switch";
export const NEW_GOAL_BUTTON = 'button[aria-label="New goal"]';
export const COMPOSER_TEXTAREA = "#goal-intent-draft";
export const SEND_BUTTON = ".composer-actions .send";
export const USER_MESSAGE = ".message.user .message-body";
export const COMMITTED_ASSISTANT = ".message.assistant:not(.transient-message) .message-body";
export const SESSION_STATUS = ".session-state .task-state";
export const SESSION_STREAM_STATE = ".session-state .stream-state";
export const TIMELINE = ".timeline";

/** 保存 WebView 可视区；macOS 的嵌入式驱动可能把原生标题栏的高度附在图像底部。 */
export async function saveViewportScreenshot(path) {
  const screenshot = PNG.sync.read(await browser.saveScreenshot(path));
  const { width, height } = await browser.execute(() => ({ width: innerWidth, height: innerHeight }));
  if (width <= 0 || height <= 0) return;
  const viewportHeight = Math.round(height * screenshot.width / width);
  if (viewportHeight >= screenshot.height) return;

  const viewport = new PNG({ width: screenshot.width, height: viewportHeight });
  PNG.bitblt(screenshot, viewport, 0, 0, viewport.width, viewport.height, 0, 0);
  await writeFile(path, PNG.sync.write(viewport));
}

/** 等待元素出现在页面上。 */
export async function waitForDisplayed(selector, timeoutMs = 30_000) {
  const element = await browser.$(selector);
  await element.waitForDisplayed({ timeout: timeoutMs });
  return element;
}

/** 等待元素文字包含指定片段。 */
export async function waitForText(selector, needle, timeoutMs = 30_000) {
  await browser.waitUntil(async () => {
    const elements = await browser.$$(selector);
    for (const element of elements) {
      const text = await element.getText();
      if (text.includes(needle)) return true;
    }
    return false;
  }, { timeout: timeoutMs, interval: 200, timeoutMsg: `No element matching "${selector}" contained "${needle}"` });
}

/** 当前页面是否有元素文字包含指定片段。 */
export async function hasText(selector, needle) {
  const elements = await browser.$$(selector);
  for (const element of elements) {
    const text = await element.getText();
    if (text.includes(needle)) return true;
  }
  return false;
}

/** 点击可见且可点击的元素。 */
export async function click(selector) {
  const element = await waitForDisplayed(selector);
  await element.waitForClickable({ timeout: 30_000 });
  await element.click();
}

/** 返回侧栏当前项目名。 */
export async function currentProjectName() {
  const element = await waitForDisplayed(PROJECT_NAME);
  return (await element.getText()).trim();
}

/** 等待侧栏显示指定项目。 */
export async function waitForProjectName(name, timeoutMs = 30_000) {
  await browser.waitUntil(async () => (await currentProjectName()) === name, {
    timeout: timeoutMs,
    interval: 200,
    timeoutMsg: `The workspace never displayed project "${name}"`,
  });
}

/** 通过项目弹层回到项目选择页。 */
export async function openProjectPicker() {
  await waitForDisplayed(OPEN_DIRECTORY_BUTTON);
}

/** 按模型标识选择当前打开的目录项。 */
export async function chooseModel(modelId) {
  let option;
  await browser.waitUntil(async () => {
    const options = await browser.$$('.model-picker [cmdk-item]');
    for (const candidate of options) {
      if ((await candidate.getText()).includes(modelId)) {
        option = candidate;
        return true;
      }
    }
    return false;
  }, { timeout: 30_000, interval: 200, timeoutMsg: `Model option "${modelId}" was not listed` });
  await option.click();
}

/** 新建一个 Goal 并提交初始消息。 */
export async function startGoal(intent) {
  await click(NEW_GOAL_BUTTON);
  const textarea = await waitForDisplayed(COMPOSER_TEXTAREA);
  await textarea.setValue(intent);
  await click(".desktop-model-slot .current-model-control");
  await chooseModel("harness-model");
  const send = await waitForDisplayed(SEND_BUTTON);
  await send.waitForEnabled({ timeout: 30_000 });
  await send.click();
}

/** 通过架构组件层级的可访问按钮进入指定范围。 */
export async function openArchitectureScope(scope) {
  let current = "";
  for (const segment of scope.split("/")) {
    current = current.length === 0 ? segment : `${current}/${segment}`;
    const node = await waitForDisplayed(`[data-node-id="${current}"] > button`);
    await node.click();
    await browser.keys("Enter");
  }
}

/** 调用 UI harness 的应用退出命令；应用会在命令返回前退出。 */
export async function quitApp() {
  try {
    await browser.execute(() => window.__TAURI__.core.invoke("ui_harness_quit"));
  } catch {
    // 退出过程中页面断开，属于预期结果。
  }
}

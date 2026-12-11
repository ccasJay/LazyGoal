/** 项目选择页与侧栏的固定选择器与用户可见操作。 */

import { writeFile } from "node:fs/promises";
import { PNG } from "pngjs";

import { required } from "./env.mjs";

export const PICKER_TITLE = ".project-home-main h1";
export const NEW_PROJECT_BUTTON = 'button[aria-label="New project"]';
export const PROJECT_NAME_INPUT = ".new-project-input";
export const CREATE_PROJECT_BUTTON = '//button[normalize-space(.)="Create project"]';
export const PROJECT_OVERVIEW_TITLE = ".project-overview-title";
export const ADD_FOLDER_BUTTON = '//button[normalize-space(.)="Add folder…"]';
export const SET_MAIN_FOLDER_BUTTON = '//button[normalize-space(.)="Set as main"]';
export const FOLDER_PATH = ".folder-row-path";
export const FOLDER_MAIN_TAG = ".folder-row-name .tag";
export const PROJECT_NAME = ".workspace-project-name .project-name-text";
export const NEW_GOAL_BUTTON = 'button[aria-label="New goal"]';
export const COMPOSER_TEXTAREA = "#goal-intent-draft";
export const SEND_BUTTON = ".composer-actions .send";
export const USER_MESSAGE = ".message.user .message-body";
export const COMMITTED_ASSISTANT = ".message.assistant:not(.transient-message) .message-body";
export const SESSION_STATUS = ".session-state .task-state";
export const SESSION_STREAM_STATE = "button[data-dock-connection]";
export const TIMELINE = ".timeline";
export const ARCHITECTURE_VIEW_BUTTON = 'button[data-dock-toggle="architecture"]';
export const CONVERSATION_VIEW_BUTTON = 'button[data-dock-toggle="chat"]';
export const ARCHITECTURE_SOURCE_TAG = ".architecture-source .tag";
export const ARCHITECTURE_SOURCE_PATH = ".architecture-source .architecture-source-path";

/** 侧栏项目行主体；点击进入项目概览，不改变列表折叠状态。 */
export function projectRowSelector(name) {
  return `nav[aria-label="Projects"] button[data-nav-key$="/project"][aria-label=${JSON.stringify(name)}]`;
}

/** 通过项目名进入该项目的概览；折叠、新建和关闭是独立操作。 */
export async function openProjectOverview(name) {
  await click(projectRowSelector(name));
  await waitForText(PROJECT_OVERVIEW_TITLE, name);
}

/** 侧栏项目行尾的独立新建入口。 */
export function projectCreateSelector(name) {
  return `button[aria-label="New goal in ${name}"]`;
}

/** 侧栏某个项目下已展开的 Goal 行。 */
export function goalRowSelector(intent) {
  return `//button[contains(@class, "project-list-goal") and @title="${intent}"]`;
}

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
  await element.waitForDisplayed({ timeout: timeoutMs, timeoutMsg: `Element "${selector}" was not displayed` });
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

/** 等待图标控件达到真实状态，而不要求在页面插入可见文字。 */
export async function waitForAttribute(selector, attribute, value, timeoutMs = 30_000) {
  await browser.waitUntil(async () => (await (await browser.$(selector)).getAttribute(attribute)) === value, {
    timeout: timeoutMs, interval: 200, timeoutMsg: `No element matching "${selector}" has ${attribute}="${value}"`,
  });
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
  await element.waitForClickable({ timeout: 30_000, timeoutMsg: `Element "${selector}" was not clickable` });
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

/** 通过项目行独立箭头展开或折叠。 */
export async function toggleProjectRow(name) {
  const row = await waitForDisplayed(`button.project-list-chevron[aria-label$=" goals in ${name}"]`);
  await row.click();
  return row;
}

/** 展开一个项目并等待其 Goal 行出现。 */
export async function expandProjectRow(name) {
  const row = await waitForDisplayed(`button.project-list-chevron[aria-label$=" goals in ${name}"]`);
  if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
  return row;
}

/** 当前项目行是否已展开。 */
export async function isProjectRowExpanded(name) {
  const row = await waitForDisplayed(`button.project-list-chevron[aria-label$=" goals in ${name}"]`);
  return (await row.getAttribute("aria-expanded")) === "true";
}

/** 通过项目行尾的独立 `+` 新建 Goal 并切换到该项目的输入区。 */
export async function startGoalInProject(name) {
  await click(projectCreateSelector(name));
  await waitForDisplayed(COMPOSER_TEXTAREA);
  await waitForProjectName(name);
}

/** 通过侧栏选中某个项目的 Goal，必要时先展开该项目。 */
export async function openGoalInSidebar(name, intent) {
  await expandProjectRow(name);
  await click(goalRowSelector(intent));
}

/** 打开项目行以便读取行内提示（不可用原因只在悬停卡片里展开）。 */
export async function hoverProjectRow(name) {
  const row = await waitForDisplayed(projectRowSelector(name));
  await row.moveTo();
  return row;
}

/** 打开项目行的操作菜单（关闭项目）。 */
export async function openProjectActions(name) {
  const trigger = await browser.$(`button[aria-label="Actions for ${name}"]`);
  await trigger.waitForExist({ timeout: 5_000 });
  await browser.execute(button => button.focus(), trigger);
  await trigger.waitForDisplayed({ timeout: 5_000 });
  await browser.keys("ArrowDown");
  await waitForDisplayed('[role="menuitem"]*=Close project');
  return trigger;
}

/** 在项目选择页新建一个还没有目录的项目，并进入它的项目概览。 */
export async function createProject(name) {
  await click(NEW_PROJECT_BUTTON);
  const input = await waitForDisplayed(PROJECT_NAME_INPUT);
  await input.setValue(name);
  await click(CREATE_PROJECT_BUTTON);
  await waitForText(PROJECT_OVERVIEW_TITLE, name);
}

/** 让下一次目录选择返回指定目录，并在项目概览里添加它。 */
export async function addProjectFolder(directory) {
  await writeFile(required("UI_HARNESS_PROJECT_FILE"), directory);
  await click(ADD_FOLDER_BUTTON);
  await waitForDisplayed(FOLDER_PATH);
}

/** 把唯一列出的非主目录设为项目主目录。 */
export async function setMainFolder() {
  await click(SET_MAIN_FOLDER_BUTTON);
  await waitForText(FOLDER_MAIN_TAG, "Main");
}

/** 读取侧栏项目行的项目身份；行用 `data-nav-key` 携带 `projectId/row`。 */
export async function projectIdOf(name) {
  const row = await browser.$(projectRowSelector(name));
  return await row.isExisting() ? (await row.getAttribute("data-nav-key"))?.split("/")[0] ?? null : null;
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

/** 从当前项目或指定项目新建 Goal，并提交初始消息。 */
export async function startGoal(intent, projectName) {
  if (projectName === undefined) await click(NEW_GOAL_BUTTON);
  else await startGoalInProject(projectName);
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
    await click(`[data-node-id="${current}"] > .architecture-node-open`);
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

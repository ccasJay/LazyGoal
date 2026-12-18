import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createAgentSession } from "@wdio/session/agent";

import { dispatchSessionAction } from "../session/actions.mjs";
import { actionFor } from "../session/commands.mjs";

import { configurePrimaryModels, openAddProviderMenu, openProject } from "../support/flow-setup.mjs";
import { required } from "../support/env.mjs";
import modelScenario from "../support/model-scenario.cjs";
import { portClosed, waitFor, waitForProcessesGone } from "../support/processes.mjs";
import * as ui from "../support/ui.mjs";

const scenario = JSON.parse(await readFile(required("UI_HARNESS_SCENARIO"), "utf8"));
const [goalA, goalB, goalC, goalD, goalSteer, goalModelA, goalQuestion] = scenario.goals;
const steerModel = modelScenario.createSteerModelScenario(goalSteer);
const artifacts = required("UI_HARNESS_ARTIFACTS");
const appBinary = required("UI_HARNESS_APP_BINARY");
const sidecarDirectory = required("UI_HARNESS_SIDECAR_DIRECTORY");
const projectA = required("UI_HARNESS_PROJECT_A");
const projectB = required("UI_HARNESS_PROJECT_B");
const home = required("UI_HARNESS_HOME");
const projectBData = join(home, "workspaces",
  createHash("sha256").update(await realpath(projectB), "utf8").digest("hex"));
const port = Number(required("UI_HARNESS_EMBEDDED_PORT"));

async function fileExists(path) {
  return (await stat(path).catch(() => undefined))?.isFile() === true;
}

async function modelCalls(path) {
  const contents = await readFile(path, "utf8").catch(() => "");
  if (contents.trim().length === 0) return [];
  return contents.trim().split("\n").map((line) => JSON.parse(line));
}

async function composerLayout() {
  return browser.execute(() => {
    const selectors = [".desktop-composer .composer", ".desktop-composer textarea", ".desktop-composer .permission-trigger",
      ".desktop-model-slot", ".desktop-stop-slot", ".desktop-composer .send"];
    return selectors.map(selector => {
      const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
      return [x, y, width, height].map(Math.round);
    });
  });
}

async function composerBottomSpacing() {
  return browser.execute(() => {
    const chat = document.querySelector(".docked-chat");
    const area = chat.querySelector(".desktop-composer-area");
    const composer = area.querySelector(".desktop-composer .composer");
    const metrics = area.querySelector(":scope > .session-metrics");
    const footer = document.querySelector(".dock-strip");
    return {
      narrow: chat.getBoundingClientRect().width <= 530,
      gap: footer.getBoundingClientRect().top - composer.getBoundingClientRect().bottom,
      padding: Number.parseFloat(getComputedStyle(area).paddingBlockEnd),
      metrics: metrics && {
        height: metrics.getBoundingClientRect().height,
        margin: Number.parseFloat(getComputedStyle(metrics).marginBlockStart),
      },
    };
  });
}

async function checkChatSplitRelease() {
  const split = '.dock-split-resize[role="separator"]';
  await ui.waitForDisplayed(split);
  const read = () => browser.execute(selector => {
    const element = document.querySelector(selector);
    const bounds = element.getBoundingClientRect();
    const body = element.parentElement.getBoundingClientRect();
    const panelWidth = name => document.querySelector(`[data-dock-slot="${name}"]`).getBoundingClientRect().width;
    return {
      x: Math.round(bounds.x + bounds.width / 2), y: Math.round(bounds.y + bounds.height / 2),
      left: body.left, right: body.right,
      width: Number(element.getAttribute("aria-valuenow")),
      min: Number(element.getAttribute("aria-valuemin")), max: Number(element.getAttribute("aria-valuemax")),
      chat: panelWidth("chat"), stage: panelWidth("stage"), workspace: panelWidth("workspace"), tree: panelWidth("tree"),
      focus: document.querySelector(".docked-app").getAttribute("data-focus-region"),
    };
  }, split);
  const pointer = (...actions) => browser.performActions([
    { type: "pointer", id: "chat-split", parameters: { pointerType: "mouse" }, actions },
  ]);
  const move = (x, y) => ({ type: "pointerMove", origin: "viewport", duration: 0, x: Math.round(x), y });
  const begin = (start, endX) => pointer(move(start.x, start.y), { type: "pointerDown", button: 0 }, move(endX, start.y));
  async function release() {
    await pointer({ type: "pointerUp", button: 0 });
    await browser.releaseActions();
  }
  async function waitForLayout(check, description) {
    let actual;
    await browser.waitUntil(async () => {
      actual = await read();
      return check(actual);
    }, { timeout: 5_000, timeoutMsg: description });
    return actual;
  }
  const near = (a, b) => Math.abs(a - b) < 1;
  const sameSides = (before, after) => near(before.workspace, after.workspace) && near(before.tree, after.tree);
  const initial = await read();
  const middle = Math.round((initial.min + initial.max) / 2);
  assert.ok(middle > initial.min + 1, "the fixture needs room to resize Chat");
  try {
    await begin(initial, initial.x + middle - initial.width);
    await release();
    const normal = await waitForLayout(state => near(state.chat, middle), "ordinary release must keep the new width");
    const outsideLeft = (normal.left + normal.x + normal.min - normal.width) / 2;
    await begin(normal, outsideLeft);
    await waitForLayout(state => near(state.chat, state.min) && sameSides(initial, state) && state.focus === null,
      "left overshoot must not squeeze the side panels or Chat");
    await release();
    const clamped = await waitForLayout(state => near(state.chat, state.min) && state.focus === null,
      "release before the edge must keep the minimum legal width");

    await begin(clamped, clamped.left + 2);
    await waitForLayout(state => near(state.chat, state.min) && sameSides(initial, state) && state.focus === null,
      "the held pointer at the left edge must not focus Main yet");
    await release();
    const focusedMain = await waitForLayout(state => state.focus === "main", "release at the left edge must focus Main");
    await begin(focusedMain, focusedMain.left + 200);
    assert.equal((await read()).focus, "main", "reverse drag must not reveal squeezed panels");
    await release();
    const restored = await waitForLayout(state => state.focus === null && near(state.chat, clamped.chat) && sameSides(initial, state),
      "reverse release must restore the original split");

    await begin(restored, restored.right - 2);
    await waitForLayout(state => near(state.chat, state.max) && near(state.stage, 400) && sameSides(initial, state) && state.focus === null,
      "the held pointer at the right edge must keep Main and the side panels readable");
    await browser.keys("Escape");
    await release();
    await waitForLayout(state => state.focus === null && near(state.chat, restored.chat),
      "cancelled drag must restore its starting width without entering focus");

    await begin(restored, restored.right - 2);
    await release();
    const focusedChat = await waitForLayout(state => state.focus === "chat", "release at the right edge must focus Chat");
    await begin(focusedChat, focusedChat.right - 200);
    assert.equal((await read()).focus, "chat");
    await release();
    const splitAgain = await waitForLayout(state => state.focus === null && near(state.chat, restored.chat) && sameSides(initial, state),
      "Chat restores the same widths as Main");

    await begin(splitAgain, splitAgain.x + initial.width - splitAgain.width);
    await release();
    await waitForLayout(state => near(state.chat, initial.chat), "the original test layout must be restored");
  } finally {
    await browser.releaseActions();
  }
}

async function checkFileSearchTheme(code) {
  await ui.click('button[aria-label="Find in file"]');
  const find = await ui.waitForDisplayed('input[aria-label="Find"]');
  assert.equal(await browser.execute(() => document.activeElement?.getAttribute("aria-label")), "Find");
  assert.equal(await browser.$('.files-search-panel input[aria-label="Replace"]').isDisplayed(), false);
  await find.setValue("alpha");
  await browser.keys("Enter");
  await ui.waitForText(".files-search-result-count", "1/1");
  await ui.click('.files-search-panel button[aria-label="Toggle replace"]');
  await ui.waitForDisplayed('.files-search-panel input[aria-label="Replace"]');
  const { ratios, gradients, size, focused } = await browser.execute(() => {
    const find = document.querySelector('.files-search-panel input[aria-label="Find"]');
    const replace = document.querySelector('.files-search-panel input[aria-label="Replace"]');
    const panel = find.closest(".files-search-panel");
    const controls = [...panel.querySelectorAll("input, button")].filter(control => control.getClientRects().length && !control.disabled);
    const size = Math.min(...controls.map(control => parseFloat(getComputedStyle(control).fontSize)));
    const root = document.documentElement;
    const original = root.getAttribute("data-theme");
    const ratios = [], gradients = [];
    const lightness = color => {
      const channels = color.match(/[\d.]+/g).slice(0, 3).map(Number);
      return channels.reduce((sum, n, i) => {
        const c = n / 255;
        return sum + (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][i];
      }, 0);
    };
    const contrast = (front, back) => {
      const [a, b] = [lightness(front), lightness(back)];
      return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    };
    const backgroundOf = control => {
      for (let element = control; element; element = element.parentElement) {
        const background = getComputedStyle(element).backgroundColor;
        if (background !== "rgba(0, 0, 0, 0)") return background;
      }
    };
    try {
      for (const theme of ["day", "night"]) {
        root.dataset.theme = theme;
        for (const control of controls) {
          const style = getComputedStyle(control);
          const background = backgroundOf(control);
          ratios.push(contrast(style.color, background));
          gradients.push(style.backgroundImage);
          if (control.tagName === "INPUT") {
            const placeholder = getComputedStyle(control, "::placeholder");
            ratios.push(contrast(placeholder.color, background));
            if (placeholder.opacity !== "1" || Number(placeholder.color.match(/[\d.]+/g)[3] ?? 1) !== 1) ratios.push(0);
          }
        }
      }
    } finally {
      if (original === null) root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", original);
    }
    return { ratios, gradients, size, focused: document.activeElement === replace };
  });
  assert.equal(focused, true, "Expanding Replace must focus its input");
  assert.ok(ratios.every(ratio => ratio >= 4.5), `Search text and placeholders must remain readable in each theme: ${ratios}`);
  assert.ok(gradients.every(gradient => gradient === "none"), "CodeMirror search must not restore a light gradient");
  assert.ok(size >= 12, "Search controls and labels need at least 12px text");
  await browser.keys("Escape");
  await browser.waitUntil(() => browser.execute(selector => document.activeElement?.matches(selector) && !document.querySelector(".cm-search"), code));
}

/** 在隔离项目的可写文件上检查 WKWebView 的选择与保存接线；输入法仍须实机人工检查。 */
async function checkDirectFileEditor(project) {
  const name = "editor-fixture.txt", source = join(project, name);
  await writeFile(source, "alpha bravo charlie\n");
  await ui.click('button[aria-label="Files"]');
  const tree = await ui.waitForDisplayed('button[aria-label="File Tree"]');
  if (await tree.getAttribute("aria-pressed") !== "true") await tree.click();
  await ui.click(`//*[@id="dock-tree"]//*[@role="row"][normalize-space(.)="${name}"]`);
  const code = '[role="textbox"][aria-label="Current file code"][aria-readonly="false"]';
  await ui.waitForDisplayed(code);
  assert.equal(await browser.$('//*[@aria-label="File Preview"]//button[normalize-space(.)="Edit"]').isExisting(), false);
  await checkFileSearchTheme(code);
  const [left, right, y] = await browser.execute(selector => {
    const line = document.querySelector(`${selector} .cm-line`).firstChild;
    const position = index => {
      const range = document.createRange();
      range.setStart(line, index);
      range.collapse(true);
      return range.getBoundingClientRect();
    };
    const start = position(6), end = position(11);
    return [Math.round(start.left) + 1, Math.round(end.left) - 1, Math.round(start.top + start.height / 2)];
  }, code);
  const move = x => ({ type: "pointerMove", duration: 0, origin: "viewport", x, y });
  const dispatch = async actions => {
    await browser.performActions([{ type: "pointer", id: "file-editor-pointer", parameters: { pointerType: "mouse" }, actions }]);
    await browser.releaseActions();
  };
  const down = { type: "pointerDown", button: 0 }, up = { type: "pointerUp", button: 0 };
  await dispatch([move(left), down, up]);
  await ui.waitForDisplayed(".cm-focused .cm-cursor-primary");
  await dispatch([move(left), down, move(right), up]);
  await browser.waitUntil(() => browser.execute(() => window.getSelection()?.toString() === "bravo"));
  await browser.keys("Z");
  await ui.waitForText(code, "alpha Z charlie");
  assert.equal(await readFile(source, "utf8"), "alpha bravo charlie\n", "input must not auto-save");
  await browser.keys(["Meta", "s"]);
  await ui.waitForText(".files-draft-status", "Saved to disk.");
  assert.equal(await readFile(source, "utf8"), "alpha Z charlie\n");
  await ui.saveViewportScreenshot(join(artifacts, "12-direct-code-editor-saved.png"));
}

async function checkComposerFill(projectName) {
  const output = join(artifacts, "composer-fill");
  await mkdir(output);
  const actor = await createAgentSession(browser, { artifactsDir: output, captureNetwork: false });
  const act = (...args) => dispatchSessionAction(actor.runAction.bind(actor), actionFor(args));
  const snapshotDirectory = join(await projectDataDirectory(projectName), "goals");

  await browser.execute(() => {
    const fetch = window.fetch;
    const sent = [];
    window.__harnessComposerFill = { sent, restore: () => { window.fetch = fetch; } };
    window.fetch = (input, init) => {
      if (new URL(String(input), window.location.href).pathname.endsWith("/api/control") && typeof init?.body === "string") {
        const body = JSON.parse(init.body);
        if (body.kind === "create_session") sent.push({ goalId: body.goalId, intent: body.intent });
      }
      return fetch.call(window, input, init);
    };
  });
  const sends = () => browser.execute(() => window.__harnessComposerFill.sent);
  try {
    const testCase = async (fixture, keyboard) => {
      await ui.click(ui.NEW_GOAL_BUTTON);
      const composer = await ui.waitForDisplayed(ui.COMPOSER_TEXTAREA);
      await ui.click(".desktop-model-slot .current-model-control");
      await ui.chooseModel("harness-model");
      const { text } = await actor.snapshot({ interactive: true });
      const match = /^\s*-?\s*textbox "Goal intent".*?\[ref=(e\d+)\]/mu.exec(text);
      assert.ok(match, "the current snapshot must identify the Goal intent textbox");
      const count = (await sends()).length;
      await act("fill", match[1], keyboard ? "AAA" : fixture.intent);
      if (keyboard) {
        await act("press", "Shift+Enter");
        for (const key of "bbb") await act("press", key);
      }
      await browser.waitUntil(async () => await composer.getValue() === fixture.intent);
      assert.equal((await sends()).length, count, "filling must not create a Goal");
      assert.deepEqual(await modelCalls(fixture.modelInputs), []);
      await ui.click(ui.SEND_BUTTON);
      await ui.waitForText(ui.COMMITTED_ASSISTANT, fixture.reply);
      const submitted = (await sends()).slice(count);
      assert.equal(submitted.length, 1, "one explicit send must create exactly one Goal");
      assert.equal(submitted[0].intent, fixture.intent);
      const goalDirectory = Buffer.from(submitted[0].goalId, "utf8").toString("base64url");
      const saved = JSON.parse(await readFile(join(snapshotDirectory, goalDirectory, "snapshot.json"), "utf8"));
      assert.deepEqual(saved.state.messages.filter(message => message.role === "user").map(message => message.content), [fixture.intent]);
      assert.deepEqual(await modelCalls(fixture.modelInputs), [fixture.intent]);
    };
    const { literal, keyboard } = scenario.composer;
    assert.equal(literal.intent.length, 1184);
    assert.equal(literal.intent.match(/\n/g)?.length, 10);
    assert.equal(literal.intent.match(/\t/g)?.length, 1);
    await testCase(literal, false);
    await testCase(keyboard, true);
  } finally {
    await actor.dispose();
    await browser.execute(() => {
      window.__harnessComposerFill.restore();
      delete window.__harnessComposerFill;
    });
  }
}

async function withUnavailableGoalModelCatalog(check) {
  await browser.execute(() => {
    const fetch = window.fetch;
    window.restoreHarnessModelCatalog = () => { window.fetch = fetch; };
    delete document.documentElement.dataset.modelCatalogFailed;
    window.fetch = (...args) => {
      if (!/\/goals\/[^/]+\/models(?:\?|$)/.test(String(args[0]))) return fetch.apply(window, args);
      document.documentElement.dataset.modelCatalogFailed = "true";
      return Promise.resolve(new Response('{"error":"model_catalog_unavailable"}', {
        status: 503,
        headers: { "content-type": "application/json" },
      }));
    };
  });
  try {
    await check();
  } finally {
    await browser.execute(() => {
      window.restoreHarnessModelCatalog();
      delete window.restoreHarnessModelCatalog;
    });
  }
}

/**
 * 确保项目已登记目录并设好主目录，再从侧栏装配项目。
 *
 * 首次调用通过项目概览登记目录。已登记项目可以在后台打开，具体由后续的 Goal 行或
 * 新建按钮决定是否切换当前项目。
 */
/** 侧栏项目行用 `data-nav-key` 携带项目身份；据此定位该项目的本地数据目录。 */
async function projectDataDirectory(name) {
  const projectId = await ui.projectIdOf(name);
  assert.ok(typeof projectId === "string" && projectId.length > 0, `the sidebar must expose project "${name}"`);
  return join(home, "projects", projectId);
}

/** 把按旧工作区目录准备的 CRAP 快照挂到项目数据目录，供 Goal 架构读取。 */
async function attachCrapSnapshots(directory) {
  await cp(join(projectBData, "architecture-crap"), join(directory, "architecture-crap"),
    { recursive: true, force: true });
}

async function configureFirstModel() {
    await configurePrimaryModels(["harness-model", "harness-model-next", goalSteer.model]);
    assert.equal(await ui.hasText(".settings-dialog", "Default model"), false);
    await openAddProviderMenu();
    await ui.click('[role="menuitem"]*=Mistral AI');
    const editor = '[data-testid="settings-provider-form"]';
    assert.equal(await browser.$(`${editor} input[type="url"]`).isExisting(), false);
    await (await ui.waitForDisplayed(`${editor} input[type="password"]`)).setValue("harness-mistral-key");
    await browser.waitUntil(async () => (await browser.$$(`${editor} [aria-label="Provider models"] > li`)).length === 2);
    await ui.click('[data-testid="settings-save"]');
    await ui.waitForDisplayed('[data-testid="settings-preset-mistral"] button[aria-label="Set up connection mistral"]');
    await ui.click('//button[normalize-space(.)="Done"]');
}

describe("desktop project flow", () => {
  it("chooses a work model for each Goal and runs Goals across two projects", async () => {
    // The embedded Tauri driver can start the packaged app hidden, which pauses WebView animation frames.
    execFileSync("osascript", ["-e", 'tell application id "dev.lazygoal.desktop.uiharness" to activate']);
    await browser.pause(250);
    await ui.waitForDisplayed(ui.PICKER_TITLE);
    await configureFirstModel();
    await openProject("project-a", projectA);

    await ui.openProjectActions("project-a");
    await ui.saveViewportScreenshot(join(artifacts, "01a-desktop-close-project.png"));
    await browser.keys("Enter");
    await ui.waitForText(ui.PICKER_TITLE, "Open a project");
    await ui.waitForDisplayed(ui.projectRowSelector("project-a"));
    assert.equal(await browser.$('button[aria-label="Actions for project-a"]').isExisting(), false);
    await ui.openProjectOverview("project-a");
    await ui.waitForProjectName("project-a");

    await browser.execute(() => {
      const fetch = window.fetch;
      const gate = { requested: false, created: 0, release: () => {}, restore: () => { window.fetch = fetch; } };
      const ready = new Promise(resolve => { gate.release = resolve; });
      window.__uiHarnessDraftCatalog = gate;
      window.fetch = async (input, init) => {
        const url = new URL(String(input), window.location.href);
        if (url.pathname.endsWith("/api/models") && url.searchParams.get("view") !== "sources") {
          gate.requested = true;
          await ready;
        }
        if (url.pathname.endsWith("/api/control") && typeof init?.body === "string"
          && JSON.parse(init.body).kind === "create_session") gate.created += 1;
        return fetch.call(window, input, init);
      };
    });
    await ui.click(ui.NEW_GOAL_BUTTON);
    const intent = await ui.waitForDisplayed(ui.COMPOSER_TEXTAREA);
    await intent.setValue("Reconcile the source records before making a decision. ".repeat(8));
    await browser.waitUntil(() => browser.execute((selector) => {
      const input = document.querySelector(selector);
      return input.clientHeight > 70 && input.scrollHeight - input.clientHeight <= 1;
    }, ui.COMPOSER_TEXTAREA), { timeout: 10_000, timeoutMsg: "Long draft did not expand to its content" });
    await ui.saveViewportScreenshot(join(artifacts, "01b-desktop-long-draft.png"));
    await intent.setValue(goalA.intent);
    await browser.waitUntil(() => browser.execute(() => window.__uiHarnessDraftCatalog.requested));
    await browser.keys("Enter");
    await ui.waitForText('.desktop-composer form + [role="status"]', "Still loading models.");
    assert.equal(await intent.getValue(), goalA.intent);
    assert.equal(await browser.execute(() => window.__uiHarnessDraftCatalog.created), 0);
    await ui.saveViewportScreenshot(join(artifacts, "01c-desktop-draft-model-loading.png"));
    await browser.execute(() => window.__uiHarnessDraftCatalog.release());
    // 桌面草稿默认不选模型：用户在首次发送前显式选择，创建命令才带上连接与模型。
    await ui.waitForText(".desktop-model-slot", "Choose model");
    const draftSend = await ui.waitForDisplayed(ui.SEND_BUTTON);
    assert.equal(await draftSend.isEnabled(), false);
    await ui.click(".desktop-model-slot .current-model-control");
    await ui.waitForText(".model-picker [cmdk-item]", "mistral-harness-chat");
    await ui.waitForText(".model-picker [cmdk-item]", "mistral-harness-reasoning");
    await ui.chooseModel("harness-model");
    await draftSend.waitForClickable();
    assert.equal(await ui.hasText('.desktop-composer form + [role="status"]', "Still loading models."), false);
    assert.equal(await intent.getValue(), goalA.intent);
    assert.equal(await browser.execute(() => window.__uiHarnessDraftCatalog.created), 0);
    await browser.waitUntil(() => browser.execute(selector =>
      document.activeElement === document.querySelector(selector), ui.COMPOSER_TEXTAREA),
      { timeoutMsg: "Choosing a model must return focus to the message" });
    await withUnavailableGoalModelCatalog(async () => {
      await browser.keys("Enter");
      await ui.waitForText(ui.USER_MESSAGE, goalA.intent);
      await browser.waitUntil(() => browser.execute(() => document.documentElement.dataset.modelCatalogFailed === "true"));
      await ui.waitForDisplayed('textarea[aria-label="Steer this Run"]');
      await ui.waitForText(".composer-actions button.current-model-control:disabled strong", "harness-model");
      await ui.saveViewportScreenshot(join(artifacts, "02a-running-model-without-catalog.png"));
    });
    assert.equal(await browser.execute(() => window.__uiHarnessDraftCatalog.created), 1);
    await browser.execute(() => {
      window.__uiHarnessDraftCatalog.restore();
      delete window.__uiHarnessDraftCatalog;
    });
    await ui.waitForAttribute(ui.SESSION_STREAM_STATE, "data-dock-connection", "linked");
    await writeFile(goalA.startMarker, "start");
    await ui.waitForText(".message.assistant.transient-message .message-body", goalA.partial);
    await ui.saveViewportScreenshot(join(artifacts, "02-project-a-streaming.png"));

    await ui.startGoal(goalModelA.intent);
    await ui.waitForText(ui.SESSION_STATUS, "Waiting");
    await waitFor(() => fileExists(goalModelA.modelCallsFile), {
      timeoutMs: 30_000,
      message: "project A's model-selection Goal did not reach its blocked wait",
    });
    assert.deepEqual(await modelCalls(goalModelA.modelCallsFile), [{ model: "harness-model" }]);

    await openProject("project-b", projectB);
    await ui.expandProjectRow("project-a");
    assert.equal(await ui.isProjectRowExpanded("project-a"), true,
      "the project chevron must expand its Goal list");
    await ui.waitForDisplayed(ui.goalRowSelector(goalA.intent));
    await ui.hoverProjectRow("project-a");
    await ui.waitForText('.project-card', 'project-a');
    await browser.waitUntil(() => browser.execute(() => Number(getComputedStyle(document.querySelector('.project-card')).opacity) >= 0.99));
    await ui.saveViewportScreenshot(join(artifacts, "02b-project-hover-card.png"));
    assert.equal(await ui.hasText(ui.TIMELINE, goalA.intent), false,
      "project B must not display project A's goal");
    await ui.toggleProjectRow("project-a");
    assert.equal(await ui.isProjectRowExpanded("project-a"), false,
      "the project chevron must collapse its Goal list");

    await ui.startGoal(goalB.intent, "project-b");
    await ui.waitForText(ui.COMMITTED_ASSISTANT, goalB.partial + goalB.rest);
    await ui.saveViewportScreenshot(join(artifacts, "04-project-b-complete.png"));

    // Goal 架构读取项目数据目录里的 CRAP 快照；把 harness 预置的快照挂到该项目的数据目录。
    const projectBDataDirectory = await projectDataDirectory("project-b");
    await attachCrapSnapshots(projectBDataDirectory);

    const originalWindow = await browser.getWindowSize();
    await browser.setWindowSize(1024, originalWindow.height);
    try {
      await browser.waitUntil(() => browser.execute(() => innerWidth >= 880 && innerWidth < 1320));
      await ui.click('button[aria-label="Focus Chat"]');
      await ui.waitForAttribute(".docked-app", "data-focus-region", "chat");
      await ui.click('button[data-dock-toggle="preview"]');
      await ui.waitForDisplayed('button[role="tab"][data-main-tab="files"]');
      await ui.waitForDisplayed('.dock-split-resize[role="separator"]');
      await ui.waitForDisplayed('button[aria-label="Focus Chat"]');
      await ui.click('button[aria-label="Focus Chat"]');
      await ui.waitForAttribute(".docked-app", "data-focus-region", "chat");
      await ui.click(ui.ARCHITECTURE_VIEW_BUTTON);
      await ui.waitForDisplayed('button[aria-label="Focus Chat"]');
    } finally {
      await browser.setWindowSize(originalWindow.width, originalWindow.height);
    }
    // Architecture 来源仍是该 Goal 的实际执行目录，Chat 与图独立。
    await ui.waitForText(ui.ARCHITECTURE_SOURCE_TAG, "Local folder");
    await ui.waitForAttribute(ui.ARCHITECTURE_SOURCE_PATH, "title", await realpath(projectB));
    assert.equal(await browser.$$(".architecture-page").length, 1,
      "the window must mount exactly one Architecture view");
    const architectureTab = 'button[role="tab"][data-main-tab="architecture"]';
    await ui.waitForAttribute(architectureTab, "aria-selected", "true");
    await ui.click(ui.ARCHITECTURE_VIEW_BUTTON);
    assert.equal((await browser.$$(architectureTab)).length, 1, "relaunching Architecture must reuse its Main tab");
    await checkChatSplitRelease();
    await ui.click('button[aria-label="Focus Architecture"]');
    await ui.waitForAttribute(".docked-app", "data-focus-region", "main");
    await ui.click('button[data-dock-toggle="preview"]');
    await ui.waitForAttribute(".docked-app", "data-focus-region", "main");
    await ui.click(architectureTab);
    await ui.click('button[aria-label="Restore Architecture layout"]');
    await ui.waitForAttribute(architectureTab, "aria-selected", "true");
    assert.equal(await (await browser.$(ui.ARCHITECTURE_VIEW_BUTTON)).getText(), "", "dock buttons are icon-only");
    await ui.saveViewportScreenshot(join(artifacts, "03-project-b-architecture-source.png"));

    const architectureScope = '.architecture-breadcrumb [aria-current="page"]';
    const packagesCard = '[data-node-id="packages"] > .architecture-node';
    await ui.click(packagesCard);
    await ui.waitForText(".architecture-focus-target", "Focusing packages");
    await ui.waitForText("#architecture-details-heading", "Node details");
    await ui.waitForText(".architecture-details", "Incoming dependencies");
    await ui.waitForText(".architecture-details", "Outgoing dependencies");
    assert.equal(await browser.$(packagesCard).getAttribute("aria-pressed"), "true");
    await ui.waitForText(architectureScope, "Workspace");

    await ui.click(".architecture-focus-toggle");
    await browser.$(packagesCard).doubleClick();
    await ui.waitForText(".architecture-focus-target", "Focusing packages");
    await ui.waitForText(architectureScope, "Workspace");

    await browser.execute(selector => document.querySelector(selector).focus(), packagesCard);
    await browser.keys("Enter");
    await ui.waitForText(architectureScope, "Workspace");
    assert.equal(await browser.$(packagesCard).getAttribute("aria-pressed"), "true");
    await browser.keys("Tab");
    assert.equal(await browser.execute(() => document.activeElement?.getAttribute("aria-label")), "Open packages");
    await browser.keys("Space");
    await ui.waitForText(architectureScope, "packages");
    assert.equal(await browser.execute(selector => document.activeElement === document.querySelector(selector), architectureScope), true);

    await ui.click('[data-node-id="packages/runtime"] > .architecture-node-open');
    const runtimeFile = '[data-node-id="packages/runtime/src/value.ts"]';
    const crapMark = '[data-quality-metric="crap"]';
    const qualityDialog = '[role="dialog"].architecture-quality-dialog';
    const qualityMarker = `${runtimeFile} > button[aria-haspopup="dialog"]`;
    const qualityDetails = '.architecture-details button[aria-label^="Open quality details for "]';
    const waitForCrap = (file, score) => ui.waitForAttribute(
      `${file} ${crapMark}`, "title", `CRAP mean + standard deviation: ${score}`,
    );
    await waitForCrap(runtimeFile, "2.0");
    assert.equal(await browser.$(`${runtimeFile} > .architecture-node-open`).isExisting(), false);
    await ui.click(`${runtimeFile} > .architecture-node`);
    await ui.waitForText("#architecture-details-heading", "File details");
    await ui.waitForText(".architecture-details", "Incoming dependencies");
    assert.equal(await browser.$(qualityDialog).isExisting(), false, "selecting a file must not open the quality dialog");

    await browser.execute(selector => document.querySelector(selector).focus(), qualityDetails);
    await browser.keys("Enter");
    await ui.waitForText(qualityDialog, "No mutation report");
    await ui.waitForText(`${qualityDialog} tbody`, "2.0");
    const reportInfo = `${qualityDialog} details.architecture-quality-info`;
    assert.equal(await browser.$(reportInfo).getAttribute("open"), null, "the detailed report summary starts collapsed");
    await browser.execute(selector => document.querySelector(selector).focus(), `${reportInfo} > summary`);
    await browser.keys("Enter");
    await ui.waitForText(reportInfo, "Risk 2.0");
    await browser.keys("Escape");
    await (await browser.$(qualityDialog)).waitForExist({ reverse: true });
    await browser.waitUntil(() => browser.execute(selector =>
      document.activeElement === document.querySelector(selector), qualityDetails));
    await ui.waitForText(".architecture-details", "Incoming dependencies");

    await ui.click(qualityMarker);
    await ui.waitForText(`${qualityDialog} tbody`, "2.0");
    assert.equal(await browser.$(reportInfo).getAttribute("open"), null, "reopening does not restore expanded metadata");
    await ui.click(`${qualityDialog} button[aria-label="Close quality details"]`);
    await (await browser.$(qualityDialog)).waitForExist({ reverse: true });
    await browser.waitUntil(() => browser.execute(selector =>
      document.activeElement === document.querySelector(selector), qualityMarker));
    await browser.execute(() => document.querySelector("button.architecture-back").focus());
    await browser.keys("Enter");
    await ui.waitForText(architectureScope, "packages");
    assert.equal(await browser.execute(() =>
      document.activeElement === document.querySelector('[data-node-id="packages/runtime"] > .architecture-node-open'),
    ), true);
    await ui.click('[data-node-id="packages/runtime"] > .architecture-node-open');
    await waitForCrap(runtimeFile, "2.0");
    const refreshMetrics = 'button[data-architecture-action="refresh-metrics"]';
    await ui.click(refreshMetrics);
    await ui.waitForAttribute(refreshMetrics, "aria-busy", "true");
    await waitForCrap(runtimeFile, "1.0");
    await ui.saveViewportScreenshot(join(artifacts, "03-project-b-architecture-metrics.png"));

    const runtimeSnapshotPath = join(projectBDataDirectory, "architecture-crap", "packages%2Fruntime.json");
    const runtimeSnapshot = JSON.parse(await readFile(runtimeSnapshotPath, "utf8"));
    assert.equal(runtimeSnapshot.scope, "packages/runtime");
    assert.equal(runtimeSnapshot.coverage.tool, "c8");
    const runtimeValue = runtimeSnapshot.files[0].functions.find((fn) => fn.name === "value");
    assert.equal(runtimeValue.coverage, 1);
    assert.equal(runtimeValue.crap, 1);

    const metricsTestFile = join(projectB, "packages", "runtime", "test", "value.test.ts");
    const passingMetricsTest = await readFile(metricsTestFile, "utf8");
    await writeFile(metricsTestFile, passingMetricsTest.replace("value(), 1", "value(), 2"));
    await ui.click(refreshMetrics);
    await ui.waitForText(".architecture-metrics-error", "CRAP tests failed");
    await waitForCrap(runtimeFile, "1.0");
    await ui.saveViewportScreenshot(join(artifacts, "03b-project-b-architecture-metrics-failed.png"));
    assert.deepEqual(
      JSON.parse(await readFile(runtimeSnapshotPath, "utf8")),
      runtimeSnapshot,
      "a failed refresh must keep the previous metrics snapshot",
    );

    await ui.click('nav[aria-label="Architecture breadcrumb"] button[title="Workspace"]');
    await ui.openArchitectureScope("apps/goal-board");
    const boardFile = '[data-node-id="apps/goal-board/src/value.ts"]';
    await waitForCrap(boardFile, "6.0");
    await ui.click(refreshMetrics);
    await ui.waitForAttribute(refreshMetrics, "aria-busy", "true");
    await ui.waitForAttribute(refreshMetrics, "aria-busy", "false");
    await waitForCrap(boardFile, "2.0");
    const goalBoardSnapshotPath = join(projectBDataDirectory, "architecture-crap", "apps%2Fgoal-board.json");
    const goalBoardSnapshot = JSON.parse(await readFile(goalBoardSnapshotPath, "utf8"));
    assert.equal(goalBoardSnapshot.scope, "apps/goal-board");
    assert.equal(goalBoardSnapshot.coverage.tool, "c8");
    assert.notEqual(goalBoardSnapshot.collectedAt, "2026-01-01T12:00:00.000Z");
    const goalBoardValue = goalBoardSnapshot.files.find(file => file.path === "apps/goal-board/src/value.ts")
      ?.functions.find(fn => fn.name === "value");
    assert.equal(goalBoardValue?.coverage, 1);
    assert.equal(goalBoardValue?.crap, 2);
    await assert.rejects(
      readFile(join(projectB, "apps", "goal-board", "ui-harness", "src", "browser-coverage", "coverage.ts")),
      { code: "ENOENT" },
    );
    await ui.saveViewportScreenshot(join(artifacts, "03c-desktop-goal-board-node-metrics.png"));

    const goalBoardTestFile = join(projectB, "apps", "goal-board", "test", "value.test.ts");
    const passingGoalBoardTest = await readFile(goalBoardTestFile, "utf8");
    await writeFile(goalBoardTestFile, passingGoalBoardTest.replace("value(false), 0", "value(false), 5"));
    await ui.click(refreshMetrics);
    await ui.waitForText(".architecture-metrics-error", "CRAP tests failed");
    await waitForCrap(boardFile, "2.0");
    const failedGoalBoardSnapshot = JSON.parse(await readFile(goalBoardSnapshotPath, "utf8"));
    assert.equal(failedGoalBoardSnapshot.collectedAt, goalBoardSnapshot.collectedAt);
    assert.equal(failedGoalBoardSnapshot.coverage.tool, "c8");
    await writeFile(goalBoardTestFile, passingGoalBoardTest);

    // 关闭 Main 标签而非再次点击启动器；Chat 不换 Goal。
    await ui.click('button[aria-label="Close Architecture"]');
    await (await browser.$(architectureTab)).waitForExist({ reverse: true });
    const chat = await ui.waitForDisplayed(ui.CONVERSATION_VIEW_BUTTON);
    if (await chat.getAttribute("aria-pressed") !== "true") await chat.click();
    await ui.waitForText(ui.COMMITTED_ASSISTANT, goalB.partial + goalB.rest);
    assert.equal(await (await browser.$(".architecture-page")).isDisplayed(), false);
    assert.equal(await browser.$$(".architecture-page").length, 1,
      "closing the Architecture tab keeps the graph state scoped to the current Goal");

    const specComposer = await ui.waitForDisplayed('textarea[aria-label="Continue this Goal"]');
    await specComposer.setValue("/spec Design a small desktop interaction.");
    await ui.click(".composer-actions .send");
    await ui.waitForText(ui.COMMITTED_ASSISTANT, "Spec draft saved: demo-valid.");
    await ui.click('button[data-dock-toggle="details"]');
    await ui.click(".spec-drafts-panel button");
    await ui.waitForText(".spec-draft-content", "status: proposed");
    await ui.saveViewportScreenshot(join(artifacts, "04b-desktop-spec-draft.png"));
    await ui.click('//div[contains(@class, "spec-draft-modal")]//button[normalize-space(.)="Close"]');
    await ui.click('button[aria-label="Close Goal information"]');

    const questionText = "Should I continue after this reply?";
    const questionPopup = ".question-popover";
    const nextQuestion = 'button[aria-label="Next question"]';
    const previousQuestion = 'button[aria-label="Previous question"]';
    await withUnavailableGoalModelCatalog(async () => {
      await ui.startGoal(goalQuestion.intent);
      await ui.waitForText(questionPopup, questionText);
      assert.equal(await ui.hasText(ui.TIMELINE, questionText), false);
      const timelineHeight = await browser.execute(() => document.querySelector(".timeline").getBoundingClientRect().height);
      const anchorDistance = await browser.execute(() => {
        const popup = document.querySelector(".question-popover").getBoundingClientRect();
        const anchor = document.querySelector(".desktop-composer").getBoundingClientRect();
        return anchor.top - popup.bottom;
      });
      assert.ok(Math.abs(anchorDistance - 4) <= 1);
      assert.equal(await (await browser.$$(`${questionPopup} .answer-option`)).length, 3);
      await ui.waitForDisplayed(`${questionPopup} .question-other-input`);
      await ui.saveViewportScreenshot(join(artifacts, "04b-desktop-questionnaire.png"));

      const firstAnswer = await ui.waitForDisplayed(".question-popover .answer-option:first-child [role=radio]");
      await firstAnswer.click();
      assert.equal(await firstAnswer.getAttribute("aria-checked"), "true");
      await ui.click(nextQuestion);
      await ui.waitForText(questionPopup, "Which report format should I use?");
      await ui.click(`${questionPopup} .answer-option:first-child [role=radio]`);
      await ui.click(nextQuestion);
      await ui.waitForText(questionPopup, "Where should I save the report?");
      await ui.click(`${questionPopup} .answer-option:first-child [role=radio]`);
      await ui.click(nextQuestion);
      await ui.waitForText(questionPopup, "What else should I know?");
      assert.equal((await browser.$$(`${questionPopup} [role=radio]`)).length, 0);
      await (await ui.waitForDisplayed(`${questionPopup} .question-other-input`)).setValue(goalQuestion.answer);
      await browser.keys("Escape");
      assert.equal(await (await browser.$(questionPopup)).isDisplayed(), true);
      await ui.click(previousQuestion);
      await ui.waitForText(questionPopup, "Where should I save the report?");
      assert.equal(await (await browser.$(`${questionPopup} .answer-option:first-child [role=radio]`)).getAttribute("aria-checked"), "true");
      await ui.click(nextQuestion);
      assert.equal(await (await ui.waitForDisplayed(`${questionPopup} .question-other-input`)).getValue(), goalQuestion.answer);
      assert.equal(await browser.execute(() => document.querySelector(".timeline").getBoundingClientRect().height), timelineHeight);
      await ui.saveViewportScreenshot(join(artifacts, "04b-desktop-questionnaire-freeform.png"));

      await ui.openProjectOverview("project-b");
      await ui.openGoalInSidebar("project-b", goalB.intent);
      await ui.waitForDisplayed('textarea[aria-label="Continue this Goal"]');
      await ui.openGoalInSidebar("project-b", goalQuestion.intent);
      await ui.waitForText(questionPopup, "What else should I know?");
      assert.equal(await (await ui.waitForDisplayed(`${questionPopup} .question-other-input`)).getValue(), goalQuestion.answer);
      await ui.click(previousQuestion);
      await ui.waitForText(questionPopup, "Where should I save the report?");
      assert.equal(await (await browser.$(`${questionPopup} [role=radio][aria-checked=true]`)).isDisplayed(), true);
      await ui.click(nextQuestion);
      await ui.waitForText(questionPopup, "What else should I know?");

      await ui.waitForText(".desktop-model-slot .current-model-control strong", "harness-model");
      await ui.click(".desktop-model-slot .current-model-control");
      await ui.waitForText(".model-picker .model-error", "The model catalog is unavailable.");
      await ui.saveViewportScreenshot(join(artifacts, "04a-model-picker-catalog-error.png"));
    });
    await ui.click('//button[normalize-space(.)="Refresh models"]');
    await ui.waitForText(".model-picker [cmdk-item]", "harness-model-next");
    await browser.keys("Escape");
    await ui.click(".desktop-model-slot .current-model-control");
    await ui.chooseModel("harness-model-next");
    await ui.waitForText(".desktop-model-slot .current-model-control strong", "harness-model-next");
    assert.deepEqual(await modelCalls(goalQuestion.modelCallsFile), [{ model: "harness-model" }]);

    const questionComposer = await ui.waitForDisplayed('textarea[aria-label="Message for the next Run"]');
    await questionComposer.setValue(goalQuestion.queuedMessage);
    await ui.click('button[aria-label="Queue message"]');
    await ui.waitForDisplayed('button[aria-label="Message queue, 1 queued"]');
    assert.equal(await ui.hasText(questionPopup, "What else should I know?"), true);
    assert.equal(await ui.hasText(ui.USER_MESSAGE, goalQuestion.queuedMessage), false);
    assert.equal(await (await ui.waitForDisplayed(`${questionPopup} .question-other-input`)).getValue(), goalQuestion.answer);
    await ui.saveViewportScreenshot(join(artifacts, "04c-desktop-question-model-and-queue.png"));
    await ui.click('//button[normalize-space(.)="Send answers"]');
    await ui.waitForText(ui.COMMITTED_ASSISTANT, goalQuestion.queuedResponse);
    await ui.waitForText(ui.SESSION_STATUS, "Finished");
    assert.equal(await (await browser.$(questionPopup)).isExisting(), false);
    await ui.waitForText('//button[contains(@class,"timeline-run-summary")][strong[normalize-space(.)="Run 2"]]', "Started from queue");
    await ui.waitForText(ui.TIMELINE, questionText);
    assert.equal(await ui.hasText(ui.TIMELINE, "[o-1]"), false);
    const artifactButton = await ui.waitForDisplayed(`button[aria-label="Open ${goalQuestion.reportPath} in editor"]`);
    assert.equal(await browser.execute((node) => node.closest(".timeline-run-block").querySelector(".timeline-run-summary strong").textContent, artifactButton), "Run 1");
    const artifactActions = `button[aria-label="File actions for ${goalQuestion.reportPath}"]`;
    await browser.$(artifactActions).waitForExist();
    assert.equal(await readFile(join(projectB, goalQuestion.reportPath), "utf8"), goalQuestion.reportContent);
    await ui.waitForDisplayed('button[aria-label="Review 1 file for Run 1"]');
    assert.equal(await (await browser.$('button[aria-label^="Review"][aria-label$="for Run 2"]')).isExisting(), false);
    await ui.saveViewportScreenshot(join(artifacts, "04e-desktop-run-artifact.png"));
    await artifactButton.click();
    await ui.waitForText('[role="textbox"][aria-label="Current file code"]', goalQuestion.reportContent.split("\n")[0]);
    await ui.click('button[aria-label="Review 1 file for Run 1"]');
    await ui.click('button[aria-label="Open current source at line 1"]');
    await ui.click('button[aria-label="Back to diff"]');
    await ui.click('//button[normalize-space(.)="Back to Run 1"]');
    await browser.execute(() => {
      const original = window.fetch;
      window.fetch = async (...args) => {
        const response = await original.apply(window, args);
        const action = String(args[0]).match(/\/artifacts\/(open|reveal)$/)?.[1];
        if (action) document.documentElement.dataset[`${action}ArtifactStatus`] = String(response.status);
        return response;
      };
    });
    for (const [action, label] of [["open", "Open externally"], ["reveal", "Reveal in Finder"]]) {
      if (action === "open") await artifactButton.click({ button: "right" });
      else {
        const menuButton = await browser.$(artifactActions);
        await menuButton.moveTo();
        await menuButton.click();
      }
      await ui.click('[role="menuitem"]*=' + label);
      await browser.waitUntil(() => browser.execute((key) => document.documentElement.dataset[key] === "200", action + "ArtifactStatus"), {
        timeout: 12_000, timeoutMsg: "The Desktop rejected the " + action + " file action",
      });
    }
    const reportPath = await realpath(join(projectB, goalQuestion.reportPath));
    const nativeCalls = (await readFile(join(artifacts, "native-open.jsonl"), "utf8")).trim().split("\n").map(JSON.parse);
    assert.deepEqual(nativeCalls, [
      { file: "/usr/bin/open", args: ["-t", reportPath] },
      { file: "/usr/bin/open", args: ["-R", reportPath] },
    ]);
    assert.deepEqual((await modelCalls(goalQuestion.modelCallsFile)).slice(0, 2), [
      { model: "harness-model" }, { model: "harness-model-next" },
    ]);
    await ui.saveViewportScreenshot(join(artifacts, "04d-desktop-queue-applied.png"));

    await ui.startGoal(goalC.intent);
    await ui.waitForText(ui.SESSION_STATUS, "Waiting");
    assert.equal(await ui.hasText(ui.COMMITTED_ASSISTANT, goalC.partial + goalC.rest), false,
      "a blocked Goal must wait for its explicit instruction");
    const blockedComposer = await ui.waitForDisplayed('textarea[aria-label="Continue this Run"]');
    const blockedDraft = "Draft belonging only to the first blocked Goal";
    await blockedComposer.setValue(blockedDraft);

    await ui.startGoal(goalD.intent);
    await ui.waitForText(ui.SESSION_STATUS, "Waiting");
    await waitFor(() => fileExists(goalD.modelCallsFile), {
      timeoutMs: 30_000,
      message: "project B's second blocked model request did not start",
    });
    assert.deepEqual(await modelCalls(goalD.modelCallsFile), [{ model: "harness-model" }]);
    const secondBlockedComposer = await ui.waitForDisplayed('textarea[aria-label="Continue this Run"]');
    assert.equal(await secondBlockedComposer.getValue(), "",
      "switching Goals must not carry the first Goal's blocked draft");
    assert.equal(await ui.hasText(ui.TIMELINE, blockedDraft), false,
      "switching Goals must not submit the first Goal's blocked draft");

    await ui.openGoalInSidebar("project-b", goalC.intent);
    await ui.waitForText(ui.SESSION_STATUS, "Waiting");
    const resumedComposer = await ui.waitForDisplayed('textarea[aria-label="Continue this Run"]');
    assert.equal(await resumedComposer.getValue(), "",
      "returning to the first Goal must not restore a draft from another Goal");
    await resumedComposer.setValue(goalC.blockedResumeText);
    await ui.click('.composer-actions .send');
    await ui.waitForText(ui.COMMITTED_ASSISTANT, goalC.partial + goalC.rest);
    await ui.waitForText(ui.SESSION_STATUS, "Finished");

    await ui.openGoalInSidebar("project-b", goalD.intent);
    await ui.waitForText(ui.SESSION_STATUS, "Waiting");
    const finalBlockedComposer = await ui.waitForDisplayed('textarea[aria-label="Continue this Run"]');
    assert.equal(await finalBlockedComposer.getValue(), "");

    await ui.click(ui.NEW_GOAL_BUTTON);
    await (await ui.waitForDisplayed(ui.COMPOSER_TEXTAREA)).setValue(goalSteer.intent);
    await ui.click(".desktop-model-slot .current-model-control");
    await ui.chooseModel(goalSteer.model);
    const draftSpacing = await composerBottomSpacing();
    assert.equal(draftSpacing.metrics, null, "a new Goal has no metrics placeholder");
    assert.ok(Math.abs(draftSpacing.gap - (draftSpacing.narrow ? 12 : 16)) <= 1, JSON.stringify(draftSpacing));
    await ui.saveViewportScreenshot(join(artifacts, "06-desktop-before-start.png"));
    await ui.click(ui.SEND_BUTTON);
    await waitFor(() => {
      steerModel.assertHealthy();
      return steerModel.accepted("initial");
    }, { timeoutMs: 30_000, message: "The initial Steer fixture request did not start." });
    await ui.waitForText(ui.USER_MESSAGE, goalSteer.intent);
    const steerRow = await ui.waitForDisplayed(ui.goalRowSelector(goalSteer.intent));
    assert.notEqual(goalSteer.title, goalSteer.intent);
    assert.equal(await (await steerRow.$(".recent-title")).getText(), goalSteer.title);
    await ui.waitForAttribute(ui.SESSION_STREAM_STATE, "data-dock-connection", "linked");
    await writeFile(goalSteer.startMarker, "start");
    await ui.waitForText(".message.assistant.transient-message .message-body", goalSteer.partial);
    const steerComposer = await ui.waitForDisplayed('textarea[aria-label="Steer this Run"]');
    await browser.execute(() => { window.harnessComposerInput = document.querySelector(".desktop-composer textarea"); });
    await ui.waitForDisplayed('.desktop-composer-area > [aria-label="Goal metrics"]');
    const savedSpacing = await composerBottomSpacing();
    assert.ok(savedSpacing.metrics?.height >= 26, JSON.stringify(savedSpacing));
    const expectedGap = savedSpacing.padding + savedSpacing.metrics.height + savedSpacing.metrics.margin;
    assert.ok(Math.abs(savedSpacing.gap - expectedGap) <= 1, "only the real metrics and composer padding separate the input from the status bar");
    const runMetrics = 'button[aria-label="Run statistics"]';
    const contextMetrics = 'button[aria-label="Context window"]';
    await ui.click(runMetrics);
    await ui.waitForDisplayed('[role="dialog"][aria-label="Run statistics"]');
    await ui.click(contextMetrics);
    await ui.waitForDisplayed('[role="dialog"][aria-label="Context window"]');
    assert.equal(await browser.execute(() => document.querySelectorAll('.metrics-popover').length), 1);
    await browser.keys("Escape");
    await ui.waitForAttribute(contextMetrics, "aria-expanded", "false");
    await browser.waitUntil(() => browser.execute(() => document.activeElement === document.querySelector('button[aria-label="Context window"]')));
    assert.equal(await browser.execute(() => document.querySelectorAll('.desktop-composer').length), 1);
    const runningLayout = await composerLayout();
    await steerComposer.setValue("Review the release notes in the next Run.");
    const selectDelivery = async (label) => {
      const control = await ui.waitForDisplayed(".composer-delivery-trigger");
      await browser.execute(button => button.focus(), control);
      await browser.keys("Enter");
      await ui.click(`//*[@role="menuitemradio" and normalize-space(.)="${label}"]`);
      await browser.waitUntil(() => browser.execute(() => document.activeElement === document.querySelector(".desktop-composer textarea")));
    };
    await selectDelivery("Queue for next Run");
    const queueComposer = await ui.waitForDisplayed('textarea[aria-label="Message for the next Run"]');
    assert.equal(await browser.execute(() => window.harnessComposerInput === document.querySelector(".desktop-composer textarea")), true);
    assert.equal(await queueComposer.getValue(), "Review the release notes in the next Run.");
    assert.deepEqual(await composerLayout(), runningLayout);
    await ui.saveViewportScreenshot(join(artifacts, "06a-desktop-queue-draft.png"));
    await browser.execute(() => {
      const fetch = window.fetch;
      window.fetch = async (...args) => {
        const body = typeof args[1]?.body === "string" ? JSON.parse(args[1].body) : null;
        if (body?.input?.kind === "message" && body.input.delivery === "queue") {
          window.fetch = fetch;
          await new Promise(resolve => { window.releaseComposerQueue = resolve; });
        }
        return fetch.apply(window, args);
      };
    });
    await ui.click('button[aria-label="Queue message"]');
    await browser.waitUntil(() => browser.execute(() => typeof window.releaseComposerQueue === "function"));
    await ui.waitForDisplayed('button[aria-label="Queueing message"]');
    assert.deepEqual(await composerLayout(), runningLayout);
    const nextDraft = "Draft edited while the first message is being queued.";
    await queueComposer.setValue(nextDraft);
    await browser.execute(() => {
      window.releaseComposerQueue();
      delete window.releaseComposerQueue;
    });
    const queueTrigger = 'button[aria-label="Message queue, 1 queued"]';
    await ui.waitForDisplayed(queueTrigger);
    await browser.waitUntil(async () => await (await browser.$('button[aria-label="Queue message"]')).isEnabled());
    assert.equal(await queueComposer.getValue(), nextDraft);
    assert.equal(await browser.execute(() => document.activeElement === document.querySelector(".desktop-composer textarea")), true);
    assert.deepEqual(await composerLayout(), runningLayout);
    assert.equal(await ui.hasText(ui.USER_MESSAGE, "Review the release notes in the next Run."), false);
    await ui.click(queueTrigger);
    await ui.waitForText('[aria-label="Queued messages"]', "Review the release notes in the next Run.");
    assert.equal(await browser.$(".queued-input-status-body textarea").isExisting(), false);
    await ui.saveViewportScreenshot(join(artifacts, "06b-desktop-queue-management.png"));
    await ui.click('button[aria-label="Remove queued message 1"]');
    await ui.waitForText(".queued-input-status-body", "No queued messages.");
    await browser.keys("Escape");
    await selectDelivery("Steer this Run");
    await steerComposer.setValue(goalSteer.steerText);
    await ui.click('button[aria-label="Send steer"]');
    await ui.waitForText('[aria-label="Pending steer messages"]', `Queued steer (1): ${goalSteer.steerText}`);
    await ui.waitForDisplayed('button[aria-label="Message queue, 1 queued"]');
    await browser.waitUntil(async () => await steerComposer.getValue() === "");
    assert.equal(await browser.execute(() => document.activeElement === document.querySelector(".desktop-composer textarea")), true);
    assert.equal(await browser.$('.timeline [aria-label="Pending steer messages"]').isExisting(), true);
    assert.deepEqual(await composerLayout(), runningLayout);
    await ui.saveViewportScreenshot(join(artifacts, "06c-desktop-steer-receipt.png"));
    const { width, height } = await browser.getWindowSize();
    await browser.setWindowSize(820, height);
    await browser.waitUntil(() => browser.execute(() => innerWidth <= 850));
    assert.equal(await browser.execute(() => {
      const composer = document.querySelector(".desktop-composer").getBoundingClientRect();
      const controls = document.querySelectorAll(".composer-delivery-trigger, .composer-queue-trigger, .desktop-model-slot, .desktop-stop-slot, .desktop-composer .send");
      return Array.from(controls).every(control => {
        const rect = control.getBoundingClientRect();
        return rect.left >= composer.left && rect.right <= composer.right && rect.bottom <= innerHeight;
      });
    }), true);
    await ui.saveViewportScreenshot(join(artifacts, "06d-desktop-narrow-composer.png"));
    await browser.setWindowSize(width, height);
    await writeFile(goalSteer.releaseMarker, "release");
    await waitFor(() => {
      steerModel.assertHealthy();
      return steerModel.outcome("continuation") === "sent";
    }, { timeoutMs: 30_000, message: "The continuation did not receive the Steer message." });
    await ui.waitForText(ui.USER_MESSAGE, goalSteer.steerText);
    await ui.waitForText(ui.COMMITTED_ASSISTANT, goalSteer.steerResponse);
    await ui.waitForText(ui.SESSION_STATUS, "Finished");
    const goalId = (await steerRow.getAttribute("data-nav-key"))?.split("/")[1];
    assert.ok(goalId, "The Steer Goal row did not expose a Goal identity.");
    const goalRoot = join(await projectDataDirectory("project-b"), "goals", Buffer.from(goalId).toString("base64url"));
    const snapshot = JSON.parse(await readFile(join(goalRoot, "snapshot.json"), "utf8"));
    assert.equal(snapshot.definition.title, goalSteer.title);
    assert.equal(snapshot.state.run.status, "completed");
    assert.deepEqual(snapshot.state.messages.filter(message =>
      message.runId === snapshot.state.run.id && message.role === "assistant" && message.purpose === "answer",
    ).map(message => message.content), [goalSteer.steerResponse]);
    steerModel.assertComplete();
    await ui.saveViewportScreenshot(join(artifacts, "06-project-b-steer-complete.png"));

    await openProject("project-a", projectA);
    await ui.openGoalInSidebar("project-a", goalModelA.intent);
    await ui.waitForText(ui.SESSION_STATUS, "Waiting");
    let modelComposer = await ui.waitForDisplayed('textarea[aria-label="Continue this Run"]');
    await modelComposer.setValue(goalModelA.recoveryDraft);
    const currentModelLabel = await ui.waitForDisplayed(".composer .current-model-control strong");
    assert.equal((await currentModelLabel.getText()).trim(), "harness-model");

    await browser.execute(() => {
      const nativeFetch = window.fetch.bind(window);
      window.__uiHarnessControlCommands = [];
      window.__uiHarnessControlDropModes = ["before", "after"];
      window.fetch = async (input, init) => {
        const rawUrl = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
        const url = new URL(rawUrl, window.location.href);
        const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
        if (url.pathname.endsWith("/api/control") && init?.method === "POST" && body !== undefined) {
          window.__uiHarnessControlCommands.push(body);
          if (body.kind === "model_selection" && body.modelId === "harness-model-next") {
            const mode = window.__uiHarnessControlDropModes.shift();
            if (mode === "before") throw new TypeError("Harness dropped the request before persistence.");
            const response = await nativeFetch(input, init);
            if (mode === "after") {
              await response.clone().text();
              throw new TypeError("Harness dropped the response after persistence.");
            }
            return response;
          }
        }
        return nativeFetch(input, init);
      };
    });

    await ui.click(".composer .current-model-control");
    await ui.chooseModel("harness-model-next");
    await ui.waitForText('.model-picker [role="alert"]', "The model change was not saved.");
    modelComposer = await ui.waitForDisplayed('textarea[aria-label="Continue this Run"]');
    assert.equal(await modelComposer.getValue(), goalModelA.recoveryDraft);
    assert.deepEqual(await modelCalls(goalModelA.modelCallsFile), [{ model: "harness-model" }],
      "a selection request that never reached the server must not start another model call");
    await ui.saveViewportScreenshot(join(artifacts, "07-model-selection-not-saved.png"));

    await ui.chooseModel("harness-model-next");
    await ui.waitForText(".composer .current-model-control strong", "harness-model-next");
    modelComposer = await ui.waitForDisplayed('textarea[aria-label="Continue this Run"]');
    assert.equal(await modelComposer.getValue(), goalModelA.recoveryDraft);
    assert.deepEqual(await modelCalls(goalModelA.modelCallsFile), [{ model: "harness-model" }],
      "a model change must not execute the Goal before the user resumes it");
    await ui.saveViewportScreenshot(join(artifacts, "08-model-selection-confirmed.png"));

    await modelComposer.setValue(goalModelA.blockedResumeText);
    await ui.click('.composer-actions .send');
    await ui.waitForText(ui.COMMITTED_ASSISTANT, goalModelA.partial + goalModelA.rest);
    await ui.waitForText(ui.SESSION_STATUS, "Finished");
    await waitFor(async () => (await modelCalls(goalModelA.modelCallsFile)).some(call => call.model === "harness-model-next"), {
      timeoutMs: 30_000,
      message: "the resumed Goal did not use its selected model",
    });
    const modelSelectionCommands = await browser.execute(() => window.__uiHarnessControlCommands ?? []);
    const modelSelectionCommand = modelSelectionCommands.find(command => command.kind === "model_selection");
    const resumeCommand = modelSelectionCommands.find(command => command.kind === "session_input" && command.input?.kind === "resume");
    assert.ok(Number.isSafeInteger(modelSelectionCommand?.commitRevision),
      "blocked model selection must carry the revision currently shown by the session");
    assert.equal(modelSelectionCommand?.goalId, resumeCommand?.goalId);
    assert.equal(modelSelectionCommand?.runId, resumeCommand?.input?.runId,
      "model selection and recovery must target the same Run");
    assert.deepEqual(await modelCalls(goalModelA.modelCallsFile), [
      { model: "harness-model" },
      { model: "harness-model-next" },
    ]);
    await ui.saveViewportScreenshot(join(artifacts, "09-project-a-model-selection-resumed.png"));

    await openProject("project-b", projectB);
    await ui.openGoalInSidebar("project-b", goalD.intent);
    await ui.waitForText(ui.SESSION_STATUS, "Waiting");
    const unchangedProjectBModel = await ui.waitForDisplayed(".composer .current-model-control strong");
    assert.equal((await unchangedProjectBModel.getText()).trim(), "harness-model",
      "project A's selection must not change project B's model");
    assert.deepEqual(await modelCalls(goalD.modelCallsFile), [{ model: "harness-model" }],
      "project B must remain blocked without an extra model request");

    const backgroundProjectActions = await ui.openProjectActions("project-a");
    await ui.click('[role="menuitem"]*=Close project');
    await backgroundProjectActions.waitForExist({ reverse: true });
    assert.equal(await ui.currentProjectName(), "project-b");
    assert.equal(await browser.$(ui.goalRowSelector(goalA.intent)).isExisting(), false,
      "a closed project must not keep another project's Goal rows");

    await writeFile(goalA.releaseMarker, "release");
    await waitFor(() => fileExists(goalA.doneMarker), {
      timeoutMs: 30_000,
      message: "project A's scripted model did not finish while project B was open",
    });
    assert.equal(await ui.currentProjectName(), "project-b");

    await openProject("project-a", projectA);
    await ui.openGoalInSidebar("project-a", goalA.intent);
    await ui.waitForText(ui.COMMITTED_ASSISTANT, goalA.partial + goalA.rest);
    await ui.waitForText(ui.SESSION_STATUS, "Finished");
    await ui.saveViewportScreenshot(join(artifacts, "05-project-a-complete.png"));

    // 明确拒绝的订阅停止自动重试并显示原因；目标更换后按新身份重新订阅。
    await browser.execute(() => {
      const previousFetch = window.fetch;
      window.__uiHarnessRestoreRejectedStream = () => { window.fetch = previousFetch; };
      window.__uiHarnessRejectedStreamCalls = 0;
      window.fetch = (input, init) => {
        const raw = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
        const url = new URL(raw, window.location.href);
        if (/\/goals\/[^/]+\/events$/.test(url.pathname)) {
          window.__uiHarnessRejectedStreamCalls += 1;
          return Promise.resolve(new Response('{"error":"goal_not_found"}', {
            status: 404,
            headers: { "content-type": "application/json" },
          }));
        }
        return previousFetch(input, init);
      };
    });
    await ui.openGoalInSidebar("project-a", goalModelA.intent);
    await ui.waitForAttribute(ui.SESSION_STREAM_STATE, "aria-label", "Goal missing");
    const rejectedCalls = await browser.execute(() => window.__uiHarnessRejectedStreamCalls);
    assert.equal(rejectedCalls, 1, "a rejected subscription must not retry");
    await new Promise((resolve) => setTimeout(resolve, 1_600));
    assert.equal(await browser.execute(() => window.__uiHarnessRejectedStreamCalls), rejectedCalls,
      "a rejected subscription must stay stopped");
    await ui.saveViewportScreenshot(join(artifacts, "10-stream-rejected.png"));

    // 暂时不可用会一直重连；恢复后以新订阅的权威同步重新显示已保存正文。
    await browser.execute(() => {
      window.__uiHarnessRestoreRejectedStream();
      const previousFetch = window.fetch;
      window.__uiHarnessReconnectFailures = 2;
      window.fetch = (input, init) => {
        const raw = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
        const url = new URL(raw, window.location.href);
        if (/\/goals\/[^/]+\/events$/.test(url.pathname) && window.__uiHarnessReconnectFailures > 0) {
          window.__uiHarnessReconnectFailures -= 1;
          return Promise.resolve(new Response('{"error":"stream_unavailable"}', {
            status: 503,
            headers: { "content-type": "application/json" },
          }));
        }
        return previousFetch(input, init);
      };
    });
    await ui.openGoalInSidebar("project-a", goalA.intent);
    await ui.waitForAttribute(ui.SESSION_STREAM_STATE, "data-dock-connection", "linked", 30_000);
    await ui.waitForText(ui.COMMITTED_ASSISTANT, goalA.partial + goalA.rest);
    await ui.saveViewportScreenshot(join(artifacts, "11-stream-reconnected.png"));

    await checkDirectFileEditor(projectA);
    await checkComposerFill("project-a");
    await ui.quitApp();
    await waitForProcessesGone(appBinary);
    await waitForProcessesGone(sidecarDirectory);
    await waitFor(() => portClosed(port), {
      timeoutMs: 10_000,
      message: `The WebDriver port ${port} stayed open after the app quit`,
    });
    steerModel.assertComplete();
  });
});

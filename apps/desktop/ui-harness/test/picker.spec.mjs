import assert from "node:assert/strict";
import { realpath } from "node:fs/promises";
import { join } from "node:path";

import { portClosed, processesContaining, waitFor, waitForProcessesGone } from "../support/processes.mjs";
import { required } from "../support/env.mjs";
import * as ui from "../support/ui.mjs";

const artifacts = required("UI_HARNESS_ARTIFACTS");
const appBinary = required("UI_HARNESS_APP_BINARY");
const sidecarDirectory = required("UI_HARNESS_SIDECAR_DIRECTORY");
const projectA = required("UI_HARNESS_PROJECT_A");
const port = Number(required("UI_HARNESS_EMBEDDED_PORT"));

const projectName = "picker-project";

/** 让登记表打开请求返回指定的失败响应。 */
async function rejectProjectOpen(payload) {
  await browser.execute((body) => {
    const nativeFetch = window.__uiHarnessNativeFetch ?? window.fetch.bind(window);
    window.__uiHarnessNativeFetch = nativeFetch;
    window.fetch = (input, init) => {
      const raw = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
      const url = new URL(raw, window.location.href);
      if (/^\/api\/project-registry\/[^/]+\/open$/.test(url.pathname) && init?.method === "POST") {
        return Promise.resolve(new Response(JSON.stringify(body), {
          status: 409,
          headers: { "content-type": "application/json" },
        }));
      }
      return nativeFetch(input, init);
    };
  }, payload);
}

describe("desktop project picker", () => {
  it("creates a project from the picker, reports rejected opens, and exits through the application quit path", async () => {
    await ui.waitForDisplayed(ui.PICKER_TITLE);
    await ui.waitForText(ui.PICKER_TITLE, "Open a project");
    await ui.saveViewportScreenshot(join(artifacts, "01-project-picker.png"));

    // 新建项目直接进入项目概览：添加目录后由用户显式设为主目录。
    await ui.createProject(projectName);
    await ui.addProjectFolder(projectA);
    const folderPath = await realpath(projectA);
    await ui.waitForText(ui.FOLDER_PATH, folderPath);
    assert.equal(await ui.hasText(ui.FOLDER_MAIN_TAG, "Main"), false, "新添加的目录还不是主目录");
    await ui.setMainFolder();
    await ui.saveViewportScreenshot(join(artifacts, "02-project-overview-main-folder.png"));

    // 行尾 `+` 在项目内新建 Goal，同时把项目装配成可重新打开的状态。
    await ui.startGoalInProject(projectName);
    await ui.saveViewportScreenshot(join(artifacts, "03-project-new-goal-draft.png"));

    // 关闭项目后回到选择页，项目行保留但不再提供项目操作菜单。
    await ui.openProjectActions(projectName);
    await ui.click('[role="menuitem"]*=Close project');
    await ui.waitForText(ui.PICKER_TITLE, "Open a project");
    await ui.waitForDisplayed(ui.projectRowSelector(projectName));
    assert.equal(await browser.$(`button[aria-label="Actions for ${projectName}"]`).isExisting(), false);

    // 关闭中的项目在重开时立即提示稍后重试；不可读的 Goal 拒绝打开并给出定位诊断。
    await rejectProjectOpen({ error: "project_closing" });
    await ui.toggleProjectRow(projectName);
    await ui.waitForDisplayed(".project-list-row .project-list-badge");
    await ui.hoverProjectRow(projectName);
    await ui.waitForText(".project-card-error", "This project is still closing.");
    await ui.saveViewportScreenshot(join(artifacts, "04-project-closing-rejected.png"));

    await rejectProjectOpen({
      error: "project_goal_unreadable",
      diagnosis: { goalId: "goal-broken", category: "invalid_snapshot" },
    });
    await ui.toggleProjectRow(projectName);
    await ui.hoverProjectRow(projectName);
    await ui.waitForText(".project-card-error", 'Goal "goal-broken" could not be read (invalid_snapshot)');
    await ui.saveViewportScreenshot(join(artifacts, "05-project-open-rejected.png"));

    assert.ok(processesContaining(appBinary).length > 0, "the app process must be running before quit");
    assert.ok(processesContaining(sidecarDirectory).length > 0, "the sidecar must be running before quit");

    await ui.quitApp();
    await waitForProcessesGone(appBinary);
    await waitForProcessesGone(sidecarDirectory);
    await waitFor(() => portClosed(port), {
      timeoutMs: 10_000,
      message: `The WebDriver port ${port} stayed open after the app quit`,
    });
  });
});

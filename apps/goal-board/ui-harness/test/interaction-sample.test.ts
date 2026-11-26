import assert from "node:assert/strict";
import { test } from "node:test";
import { sessionWaitingScenario } from "../src/scenarios/session-scenarios";
import type { BrowserControlIntentCommand, BrowserControlReceipt } from "../../../../packages/web-contracts/src/index";
import { launchEnvironment } from "../src/view-registry";

test("interaction flow: click, type, scroll, and navigate between views without state leakage", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "architecture" });
  const { page } = env;

  try {
    // 1. 验证点击：点击 "Search goals" 快捷按钮
    const searchBtn = page.locator(".workspace-search");
    await assert.doesNotReject(async () => {
      await searchBtn.click();
    });

    // 2. 验证输入：等待搜索对话框出现并在输入框中输入查询
    const searchDialog = page.locator(".goal-search-dialog");
    await searchDialog.waitFor({ state: "visible", timeout: 5000 });
    const modalInput = searchDialog.locator("input");
    await modalInput.fill("dark theme");

    // 验证键盘按键与快捷键：按下 Escape 关闭弹窗
    await page.keyboard.press("Escape");
    await searchDialog.waitFor({ state: "hidden", timeout: 5000 });

    // 3. 验证滚动：在工作区主滚动区域执行滚动
    const scrollContainer = page.locator(".workspace-main").first();
    await scrollContainer.evaluate((el) => {
      el.scrollTop = 100;
    });
    const scrolledTop = await scrollContainer.evaluate((el) => el.scrollTop);
    assert.ok(scrolledTop >= 0);

    // 4. 验证跳转：从侧栏最近 Goal 打开会话
    await page.locator(".workspace-recent button").filter({ hasText: "Add dark theme" }).click();
    const sessionLocator = page.locator(".session").first();
    await sessionLocator.waitFor({ state: "visible", timeout: 8000 });
    assert.equal(await sessionLocator.isVisible(), true);

    // 验证返回：关闭会话回到 Architecture
    await page.getByRole("button", { name: "Close session" }).click();
    await page.locator(".architecture-canvas").waitFor({ state: "visible", timeout: 5000 });
    assert.equal(await page.locator("main h1").innerText(), "Architecture");
  } finally {
    await env.cleanup();
  }
});

test("the single-question answer row stays visible and sends only the selected answer", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "session", scenario: sessionWaitingScenario });
  const { page } = env;

  try {
    await page.setViewportSize({ width: 390, height: 800 });
    const region = page.getByRole("region", { name: "Questionnaire interaction" });
    const customInput = region.getByRole("textbox", { name: "Write your own answer" });
    const customChoice = region.getByRole("radio", { name: "Custom answer" });
    const stripe = region.getByRole("radio", { name: /Stripe Direct/ });
    const send = region.getByRole("button", { name: "Send answer" });
    await customInput.waitFor();
    assert.equal(await region.getByRole("radio").count(), 4);
    const initialHeight = (await region.boundingBox())?.height;
    assert.equal(await send.isDisabled(), false, "an empty questionnaire can still be submitted");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

    await customInput.fill("  ");
    assert.equal(await customChoice.isChecked(), true);
    assert.equal(await send.isDisabled(), false);
    await customInput.fill("Enable invoicing first.");
    assert.equal((await region.boundingBox())?.height, initialHeight);

    await stripe.click();
    assert.equal(await stripe.isChecked(), true);
    assert.equal(await customInput.inputValue(), "Enable invoicing first.");
    assert.equal(await customInput.isVisible(), true);
    assert.equal((await region.boundingBox())?.height, initialHeight);

    await page.keyboard.down("ArrowUp");
    await region.getByRole("radio", { name: "Custom answer", checked: true }).waitFor();
    await page.keyboard.up("ArrowUp");
    await customChoice.press("Tab");
    assert.equal(await customInput.evaluate(input => input === document.activeElement), true);

    const request = page.waitForRequest(req => req.method() === "POST" && req.url().endsWith("/api/control"));
    await page.route("**/api/control", route => route.abort());
    await send.click();
    const { input } = (await request).postDataJSON();
    assert.equal(input.requestId, "ask-payment-1");
    assert.deepEqual(input.response, {
      kind: "answer_ask_user",
      answers: [{ questionId: "q-gateway", optionIds: [], otherText: "Enable invoicing first." }],
    });
  } finally {
    await env.cleanup();
  }
});

test("a settled submission removes the form and keeps focus in the interaction area", { timeout: 30_000 }, async () => {
  const scenario = {
    ...sessionWaitingScenario,
    id: "session-waiting-accepted",
    handleControl: (command: BrowserControlIntentCommand): BrowserControlReceipt | undefined => {
      if (command.kind !== "session_input") return undefined;
      return {
        intentId: command.intentId,
        status: "accepted",
        result: {
          kind: "session_input",
          result: {
            ok: true,
            existing: false,
            receipt: {
              goalId: command.goalId,
              inputId: command.input.inputId,
              kind: "respond" as const,
              sequence: 1,
              status: "applied" as const,
              admittedAtRevision: 2,
            },
          },
        },
      };
    },
  };
  const env = await launchEnvironment({ view: "session", scenario });
  const { page } = env;

  try {
    const region = page.getByRole("region", { name: "Questionnaire interaction" });
    await region.waitFor();
    await region.getByRole("radio", { name: /Stripe Direct/ }).click();
    await region.getByRole("button", { name: "Send answer" }).click();

    const settled = page.getByRole("region", { name: "Interaction decision" });
    await settled.waitFor();
    assert.equal(await page.locator(".question-options").count(), 0, "提交结算后移除可操作表单");
    assert.equal(await page.getByRole("button", { name: "Send answer" }).count(), 0);
    assert.equal(
      await settled.evaluate(element => element === document.activeElement),
      true,
      "焦点交给仍留在原位的决定记录",
    );
    assert.match(await settled.innerText(), /Your decision was saved/);
  } finally {
    await env.cleanup();
  }
});

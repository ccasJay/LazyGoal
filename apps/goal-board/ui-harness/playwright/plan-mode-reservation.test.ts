import { expect, test } from "../src/playwright-fixture";
import type { BrowserControlIntentCommand, BrowserControlReceipt } from "../../../../packages/web-contracts/src/index";
import type { FixtureControlHandler, FixtureScenario } from "../src/fixture-types";
import {
  PLAN_MODE_GOAL_ID,
  PLAN_MODE_NEXT_RUN_ID,
  planModeBaseline,
  planModeScenario,
  type PlanModeScenarioState,
} from "../src/scenarios";

/**
 * 已有 Goal 的 Plan Mode 预约回归。
 *
 * @remarks
 * 覆盖请求在途时的提交门禁、已保存但响应丢失、回读失败、重新确认、明确拒绝、
 * 整页刷新恢复、切换 Goal 以及目标 Run 过期后的同步。断言依据是 Fixture 服务记录
 * 的实际控制命令，普通消息命令数必须为零。
 */

const FIRST_MESSAGE = "Run the reserved plan task";

function scenarioWith(
  state: PlanModeScenarioState,
  handler: FixtureControlHandler,
): FixtureScenario {
  const { controlReceipt: _ignored, ...base } = planModeScenario(state);
  return { ...base, handleControl: handler };
}

function planModeCommands(commands: readonly BrowserControlIntentCommand[]): readonly BrowserControlIntentCommand[] {
  return commands.filter((command) => command.kind === "plan_mode");
}

function messageCommands(commands: readonly BrowserControlIntentCommand[]): readonly BrowserControlIntentCommand[] {
  return commands.filter((command) => command.kind === "session_input" && command.input.kind === "message");
}

function planModeResultEarly(command: BrowserControlIntentCommand): BrowserControlReceipt {
  return {
    intentId: command.intentId,
    status: "accepted",
    result: {
      kind: "plan_mode",
      result: { ok: true, goalId: PLAN_MODE_GOAL_ID, runId: planModeBaseline.currentRunId, existing: true },
    },
  };
}

test("请求在途时锁住按钮与键盘提交，草稿仍可编辑，确认后只受理一次任务", async ({ openView }) => {
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => { release = resolve; });
  const handler: FixtureControlHandler = async (command, context) => {
    if (command.kind !== "plan_mode") return undefined;
    context.updateScenario(scenarioWith({ ...planModeBaseline, nextRunMode: true, revision: 4 }, handler));
    await held;
    return planModeResultEarly(command);
  };
  const env = await openView("session", {
    goalId: PLAN_MODE_GOAL_ID,
    scenario: scenarioWith(planModeBaseline, handler),
  });
  const { page } = env;

  const composer = page.locator(".composer textarea");
  await expect(composer).toBeEnabled();
  await composer.fill("/plan");
  await composer.press("Enter");
  await expect.poll(() => planModeCommands(env.server!.getReceivedIntents()).length).toBe(1);

  // 请求在途：按钮与键盘入口共用同一门禁，草稿仍可编辑。
  const draft = page.locator(".composer textarea");
  await expect(draft).toBeEnabled();
  await draft.fill(FIRST_MESSAGE);
  await expect(page.locator(".composer-note")).toHaveText(
    "Verify the Plan Mode reservation before sending this Goal's task.",
  );
  await page.locator(".composer-actions .send").click({ force: true });
  await page.evaluate(() => {
    const textarea = document.querySelector<HTMLTextAreaElement>(".composer textarea");
    textarea?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    textarea?.closest("form")?.requestSubmit();
  });
  await page.waitForTimeout(300);
  expect(messageCommands(env.server!.getReceivedIntents())).toHaveLength(0);
  await expect(draft).toHaveValue(FIRST_MESSAGE);

  release?.();
  await expect(page.locator(".session-intro")).toHaveText("Next Run: Plan Mode");

  await page.locator(".composer-actions .send").click();
  await expect.poll(() => messageCommands(env.server!.getReceivedIntents()).length).toBe(1);
  await page.locator(".composer textarea").press("Enter");
  await page.waitForTimeout(300);
  expect(messageCommands(env.server!.getReceivedIntents())).toHaveLength(1);
});

test("已保存但响应丢失且首次回读失败时保持待核验，重新核验后才确认", async ({ openView }) => {
  const savedState: PlanModeScenarioState = { ...planModeBaseline, nextRunMode: true, revision: 4 };
  const handler: FixtureControlHandler = (command, context) => {
    if (command.kind !== "plan_mode") return undefined;
    // 服务端已保存预约，但响应在返回前丢失；紧接着的首次回读也会失败。
    const saved = scenarioWith(savedState, handler);
    context.updateScenario({
      ...saved,
      goalSessionStateEnvelopes: {
        ...saved.goalSessionStateEnvelopes,
        [PLAN_MODE_GOAL_ID]: { mode: "error", errorCode: "fixture_read_failed" },
      },
    });
    return { intentId: command.intentId, status: "unknown" };
  };
  const env = await openView("session", {
    goalId: PLAN_MODE_GOAL_ID,
    scenario: scenarioWith(planModeBaseline, handler),
  });
  const { page } = env;

  await page.locator(".composer textarea").fill("/plan");
  await page.locator(".composer textarea").press("Enter");
  await expect(page.locator(".unverified-submission")).toContainText("Plan Mode reservation");
  expect(messageCommands(env.server!.getReceivedIntents())).toHaveLength(0);

  // 恢复可读状态后重新核验：权威状态显示预约，门禁解除。
  env.server!.updateScenario(scenarioWith(savedState, handler));
  await page.locator(".unverified-submission button", { hasText: "Verify" }).click();
  await expect(page.locator(".session-intro")).toHaveText("Next Run: Plan Mode");
  await expect(page.locator(".unverified-submission")).toHaveCount(0);
  expect(messageCommands(env.server!.getReceivedIntents())).toHaveLength(0);
});

test("明确拒绝时展示原因、保留草稿并解除门禁", async ({ openView }) => {
  const handler: FixtureControlHandler = (command) => command.kind === "plan_mode"
    ? { intentId: command.intentId, status: "rejected", error: "plan_mode_busy" }
    : undefined;
  const env = await openView("session", {
    goalId: PLAN_MODE_GOAL_ID,
    scenario: scenarioWith(planModeBaseline, handler),
  });
  const { page } = env;

  await page.locator(".composer textarea").fill("/plan");
  await page.locator(".composer textarea").press("Enter");
  await expect(page.locator(".command-error")).toContainText(
    "Plan Mode can only be selected before this Run starts or after it ends.",
  );
  await expect(page.locator(".composer textarea")).toHaveValue("/plan");
  await expect(page.locator(".composer textarea")).toBeEnabled();
  expect(messageCommands(env.server!.getReceivedIntents())).toHaveLength(0);
});

test("结果未知时以原身份重新确认预约，不重发普通消息", async ({ openView }) => {
  const commands: string[] = [];
  const handler: FixtureControlHandler = (command, context) => {
    if (command.kind !== "plan_mode") return undefined;
    commands.push(command.intentId);
    if (commands.length === 1) return { intentId: command.intentId, status: "unknown" };
    context.updateScenario(scenarioWith({ ...planModeBaseline, nextRunMode: true, revision: 4 }, handler));
    return planModeResultEarly(command);
  };
  const env = await openView("session", {
    goalId: PLAN_MODE_GOAL_ID,
    scenario: scenarioWith(planModeBaseline, handler),
  });
  const { page } = env;

  await page.locator(".composer textarea").fill("/plan");
  await page.locator(".composer textarea").press("Enter");
  await expect(page.locator(".unverified-submission")).toContainText("Plan Mode reservation result is unknown.");

  await page.locator(".unverified-submission button", { hasText: "Re-confirm reservation" }).click();
  await expect(page.locator(".session-intro")).toHaveText("Next Run: Plan Mode");
  await expect(page.locator(".unverified-submission")).toHaveCount(0);

  const recorded = planModeCommands(env.server!.getReceivedIntents());
  expect(recorded).toHaveLength(2);
  expect(recorded[0]!.intentId).toBe(recorded[1]!.intentId);
  expect(messageCommands(env.server!.getReceivedIntents())).toHaveLength(0);
});

test("整页刷新后先恢复门禁再核验，确认前后都不自动发送", async ({ openView }) => {
  const handler: FixtureControlHandler = (command) => command.kind === "plan_mode"
    ? { intentId: command.intentId, status: "unknown" }
    : undefined;
  const scenario = scenarioWith(planModeBaseline, handler);
  const env = await openView("session", { goalId: PLAN_MODE_GOAL_ID, scenario });
  const { page } = env;

  await page.locator(".composer textarea").fill("/plan");
  await page.locator(".composer textarea").press("Enter");
  await expect(page.locator(".unverified-submission")).toContainText("Plan Mode reservation");

  // 预约在其他请求之后才落到权威状态；刷新后由恢复的意图完成核验。
  env.server!.updateScenario(scenarioWith({ ...planModeBaseline, nextRunMode: true, revision: 4 }, handler));
  await page.reload();
  await expect(page.locator(".composer textarea")).toBeVisible();
  // 刷新后先核验：预约已保存则直接确认，普通提交全程为零。
  await expect(page.locator(".session-intro")).toHaveText("Next Run: Plan Mode");
  await expect(page.locator(".composer-note")).toHaveCount(0);
  expect(messageCommands(env.server!.getReceivedIntents())).toHaveLength(0);

  await page.locator(".composer textarea").fill(FIRST_MESSAGE);
  await page.locator(".composer textarea").press("Enter");
  await expect.poll(() => messageCommands(env.server!.getReceivedIntents()).length).toBe(1);
});

test("切换 Goal 时其他 Goal 的提交不受阻塞，返回后先核验再结算", async ({ openView }) => {
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => { release = resolve; });
  const handler: FixtureControlHandler = async (command, context) => {
    if (command.kind !== "plan_mode") return undefined;
    context.updateScenario(scenarioWith({ ...planModeBaseline, nextRunMode: true, revision: 4 }, handler));
    await held;
    return planModeResultEarly(command);
  };
  const env = await openView("session", {
    goalId: PLAN_MODE_GOAL_ID,
    scenario: scenarioWith(planModeBaseline, handler),
  });
  const { page } = env;

  await page.locator(".composer textarea").fill("/plan");
  await page.locator(".composer textarea").press("Enter");
  await expect.poll(() => planModeCommands(env.server!.getReceivedIntents()).length).toBe(1);

  const recentGoals = page.getByRole("navigation", { name: "Recent goals" });
  await recentGoals.getByRole("button", { name: "Review the settled Goal" }).click();
  await expect(page.locator(".composer textarea")).toBeEnabled();
  await page.locator(".composer textarea").fill(FIRST_MESSAGE);
  await page.locator(".composer-actions .send").click();
  await expect.poll(() => messageCommands(env.server!.getReceivedIntents()).length).toBe(1);

  await recentGoals.getByRole("button", { name: "Prepare the controlled plan-mode task" }).click();
  await expect(page.locator(".composer-note")).toHaveText(
    "Verify the Plan Mode reservation before sending this Goal's task.",
  );

  release?.();
  await expect(page.locator(".session-intro")).toHaveText("Next Run: Plan Mode");
  expect(messageCommands(env.server!.getReceivedIntents())).toHaveLength(1);
});

test("其他来源先创建下一 Run 时原意图过期，不把迟到结果标记为成功", async ({ openView }) => {
  const handler: FixtureControlHandler = async (command, context) => {
    if (command.kind !== "plan_mode") return undefined;
    context.updateScenario(scenarioWith({
      ...planModeBaseline,
      currentRunId: PLAN_MODE_NEXT_RUN_ID,
      nextRunMode: true,
      revision: 5,
    }, handler));
    context.pushEvent(PLAN_MODE_GOAL_ID, {
      type: "state_committed",
      goalId: PLAN_MODE_GOAL_ID,
      changed: ["session"],
      commitRevision: 5,
    });
    return { intentId: command.intentId, status: "unknown" };
  };
  const env = await openView("session", {
    goalId: PLAN_MODE_GOAL_ID,
    scenario: scenarioWith(planModeBaseline, handler),
  });
  const { page } = env;

  await page.locator(".composer textarea").fill("/plan");
  await page.locator(".composer textarea").press("Enter");

  // 目标 Run 已变化：原意图过期并按新 Run 同步，不显示成功也不发送普通消息。
  await expect(page.locator(".session-intro")).toHaveText("Next Run: Plan Mode");
  await expect(page.locator(".unverified-submission")).toHaveCount(0);
  expect(messageCommands(env.server!.getReceivedIntents())).toHaveLength(0);
});

test("断线重连后保持门禁，并在权威状态确认后结算", async ({ openView }) => {
  const handler: FixtureControlHandler = (command) => command.kind === "plan_mode"
    ? { intentId: command.intentId, status: "unknown" }
    : undefined;
  const env = await openView("session", {
    goalId: PLAN_MODE_GOAL_ID,
    scenario: scenarioWith(planModeBaseline, handler),
  });
  const { page } = env;

  await page.locator(".composer textarea").fill("/plan");
  await page.locator(".composer textarea").press("Enter");
  await expect(page.locator(".unverified-submission")).toContainText("Plan Mode reservation");

  // 服务端关闭订阅后客户端按既有重连路径重新观察；门禁在重连期间保持有效。
  env.server!.updateScenario(scenarioWith({ ...planModeBaseline, nextRunMode: true, revision: 4 }, handler));
  env.server!.closeEvents(PLAN_MODE_GOAL_ID);
  await expect(page.locator(".composer-note")).toHaveText(
    "Verify the Plan Mode reservation before sending this Goal's task.",
  );

  await expect(page.locator(".session-intro")).toHaveText("Next Run: Plan Mode", { timeout: 15_000 });
  await expect(page.locator(".unverified-submission")).toHaveCount(0);
  expect(messageCommands(env.server!.getReceivedIntents())).toHaveLength(0);
});

test("迟到的旧回读结果不覆盖已确认的预约", async ({ openView }) => {
  const handler: FixtureControlHandler = (command) => command.kind === "plan_mode"
    ? { intentId: command.intentId, status: "unknown" }
    : undefined;
  const env = await openView("session", {
    goalId: PLAN_MODE_GOAL_ID,
    scenario: scenarioWith(planModeBaseline, handler),
  });
  const { page } = env;

  await page.locator(".composer textarea").fill("/plan");
  await page.locator(".composer textarea").press("Enter");
  const verify = page.locator(".unverified-submission button", { hasText: "Verify" });
  await expect(verify).toBeVisible();

  // 先发出一次命中旧权威状态的慢回读，再让另一次回读确认预约。
  const baseline = planModeScenario(planModeBaseline);
  env.server!.updateScenario({
    ...scenarioWith(planModeBaseline, handler),
    goalSessionStateEnvelopes: {
      ...baseline.goalSessionStateEnvelopes,
      [PLAN_MODE_GOAL_ID]: {
        mode: "loading",
        delayMs: 1200,
        data: baseline.goalSessionStateEnvelopes![PLAN_MODE_GOAL_ID]!.data!,
      },
    },
  });
  await verify.click();
  await page.waitForTimeout(150);

  env.server!.updateScenario(scenarioWith({ ...planModeBaseline, nextRunMode: true, revision: 4 }, handler));
  await verify.click();
  await expect(page.locator(".session-intro")).toHaveText("Next Run: Plan Mode");

  // 旧响应在新状态之后到达，不得把已确认的预约降级。
  await page.waitForTimeout(1500);
  await expect(page.locator(".session-intro")).toHaveText("Next Run: Plan Mode");
  await expect(page.locator(".unverified-submission")).toHaveCount(0);
  expect(messageCommands(env.server!.getReceivedIntents())).toHaveLength(0);
});

import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { launchEnvironment, type ViewName } from "../view-registry";
import type { FixtureScenario, FixtureServerInstance } from "../fixture-types";
import type { BrowserTrajectoryDetail, BrowserTrajectoryEventPayloadWire } from "../../../../../packages/web-contracts/src/index";
import { trajectoryScenario } from "../scenarios/trajectory-scenarios";
import { sessionCommandScenario } from "../scenarios/session-command-scenario";
import { createSessionRecoveryScenario, SESSION_RECOVERY_GOAL_ID } from "../scenarios/session-recovery-scenario";
import {
  createSessionModelScenario,
  SESSION_MODEL_ALPHA,
  SESSION_MODEL_BETA,
  sessionModelCatalog,
} from "../scenarios/session-model-scenario";
import { sessionWaitingApprovalScenario, sessionWaitingInterruptionScenario } from "../scenarios/session-scenarios";
import {
  OLDER_ACTIVITY_ITEM_ID,
  sessionOlderActivityScenario,
  sessionPagedActivityScenario,
} from "../scenarios/session-paged-activity-scenario";
import {
  installTrajectoryPaging,
  pagedTrajectoryPage,
  TRAJECTORY_PAGED_GOAL_ID,
  trajectoryPagedScenario,
} from "../scenarios/trajectory-pagination";
import { resolveCoveragePaths } from "./paths";

/**
 * 一个 Chromium 覆盖率场景。
 *
 * @remarks
 * 场景复用 harness 已注册的视图与 Fixture，不做断言；每个场景单独启动环境，
 * 因此每个场景产出一份互不覆盖的原始 V8 coverage 记录。
 */
interface CoverageScenario {
  /** 记录文件名，也是报告中的场景标识。 */
  readonly name: string;
  /** 目标视图。 */
  readonly view: ViewName;
  /** 覆盖默认视图场景的 Fixture 场景。 */
  readonly scenario?: FixtureScenario;
  /** 覆盖默认视图目标 Goal 的标识。 */
  readonly goalId?: string;
  /** 页面就绪后的交互步骤；需要推进场景时可使用 Fixture 服务。 */
  readonly run: (page: Page, server: FixtureServerInstance) => Promise<void>;
}

const paths = resolveCoveragePaths();
const distDir = paths.distDir;
const rawDir = paths.rawDir;

/** 打开已有会话。 */
async function openSession(page: Page): Promise<void> {
  await page.locator(".session").first().waitFor();
}

/** 关闭设置弹窗后从新 Goal 的模型选择器切换到另一个模型。 */
async function switchModel(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.locator(".workspace-new-goal").click();
  await page.locator(".current-model-control:visible").first().click();
  const picker = page.getByRole("dialog", { name: "Choose model" });
  await picker.waitFor();
  await picker.getByRole("option", { name: /OpenAI GPT-4o Mini/ }).click();
  await picker.waitFor({ state: "hidden" });
}

/** 打开设置并等待连接列表渲染。 */
async function openSettings(page: Page): Promise<void> {
  await page.locator('[data-testid="settings-connection-openai-gateway"]').waitFor();
}

/** 在连接表单中输入凭据并浏览供应商模型，再把一个在线模型加入草稿。 */
async function browseProviderModels(page: Page): Promise<void> {
  await page.locator('[data-testid="settings-connection-openai-gateway"]')
    .getByRole("button", { name: "Configure gateway" }).click();
  await page.locator('[data-testid="settings-provider-form"]').waitFor();
  await page.locator('input[autocomplete="new-password"]').fill("coverage-key");
  await page.locator('[data-testid="settings-browse-models"]').click();
  const discovered = page.locator('[data-testid="settings-discovered-model-mistral-medium-latest"]');
  await discovered.waitFor();
  await discovered.click();
  await page.keyboard.press("Escape");
}

/** 打开已创建但未启动的可恢复 Run，并直接提交恢复。 */
async function resumeCreatedRun(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Resume Run", exact: true }).click();
  await page.locator(".composer-recover-row").waitFor();
}

/** 打开中断的恢复点并展开副作用确认。 */
async function openResumeConfirmation(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Resume Run", exact: true }).click();
  await page.getByRole("alertdialog").waitFor();
}

/** 在已结算 Goal 的续接输入框键入草稿。 */
async function typeContinuation(page: Page): Promise<void> {
  const textbox = page.getByRole("textbox", { name: "Continue this Goal" });
  await textbox.waitFor();
  await textbox.fill("Cover the continuation composer");
}

/** 从续接输入启动一个新 Run，并在运行中提交暂停。 */
async function stopRunningRun(page: Page): Promise<void> {
  const textbox = page.getByRole("textbox", { name: "Continue this Goal" });
  await textbox.waitFor();
  await textbox.fill("Start a Run and then pause it");
  await page.locator(".composer button.send").click();
  const stop = page.getByRole("button", { name: "Stop Run" });
  await stop.waitFor();
  await stop.click();
}

/** 同一 Goal 换 Run 时保留模型显示，切到另一个 Goal 时不沿用。 */
async function retainModelDisplay(page: Page, server: FixtureServerInstance): Promise<void> {
  await page.getByRole("button", { name: /^Current model: Test Model/ }).waitFor();
  server.updateScenario({
    ...createSessionModelScenario({
      alphaRunId: "run-model-alpha-2",
      alphaRevision: 6,
      alphaExecution: "recoverable",
    }),
    models: { mode: "loading", delayMs: 60_000 },
  });
  server.pushEvent(SESSION_MODEL_ALPHA.goalId, {
    type: "state_committed",
    goalId: SESSION_MODEL_ALPHA.goalId,
    commitRevision: 6,
    changed: ["session"],
  });
  await page.getByRole("button", { name: "Resume Run", exact: true }).waitFor();
  await page.getByRole("button", { name: /^Current model: Test Model/ }).waitFor();
  await page.getByRole("navigation", { name: "Recent goals" })
    .getByRole("button", { name: SESSION_MODEL_BETA.intent }).click();
  await page.getByRole("button", { name: /^Current model: Loading model…/ }).waitFor();
}

/** 在续接输入框选择 High 推理档位。 */
async function selectThinkingEffort(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "High" }).click();
  await page.getByRole("button", { name: "Thinking effort: High", exact: true }).waitFor();
}

/** 在只有待审批 Action 的等待会话中暂停跟随、回到最新并点击正文。 */
async function browsePendingApproval(page: Page): Promise<void> {
  await page.locator(".composer-extra-controls").waitFor();
  await page.locator(".timeline").hover();
  await page.mouse.wheel(0, -30);
  const guide = page.getByRole("button", { name: "Scroll to pending approval form" });
  await guide.waitFor();
  await guide.click();
  await page.mouse.wheel(0, 30);
  await page.locator(".message").first().click();
}

/** 让时间线内部高于视口，产生真实滚动位置。 */
async function makeTimelineScrollable(page: Page): Promise<void> {
  await page.locator(".timeline").evaluate(element => {
    const spacer = document.createElement("div");
    spacer.id = "coverage-spacer";
    spacer.style.height = "1600px";
    element.querySelector(".session-timeline-feed")!.append(spacer);
  });
  await page.waitForFunction(() => {
    const element = document.querySelector<HTMLElement>(".timeline");
    return element !== null && element.scrollHeight > element.clientHeight;
  });
}

/** 跟随状态下增加内容高度，触发程序滚动到底部。 */
async function growTimeline(page: Page): Promise<void> {
  await page.locator("#coverage-spacer").evaluate(element => { element.style.height = "1800px"; });
  await page.waitForFunction(() => {
    const element = document.querySelector<HTMLElement>(".timeline");
    return element !== null && element.scrollHeight - element.clientHeight - element.scrollTop < 2;
  });
}

/** 滚动到顶部，触发更早记录的读取并等待插入完成。 */
async function loadEarlierByScroll(page: Page, server: FixtureServerInstance): Promise<void> {
  await makeTimelineScrollable(page);
  await growTimeline(page);
  await page.getByRole("button", { name: "Load earlier activity" }).waitFor();
  server.updateScenario(sessionOlderActivityScenario);
  const requested = page.waitForRequest(request =>
    request.url().includes("/activity") && request.url().includes("before="));
  await page.locator(".timeline").evaluate(element => { element.scrollTop = 0; });
  await requested;
  await page.locator(`[data-item-id="${OLDER_ACTIVITY_ITEM_ID}"]`).waitFor();
}

/** 折叠并重新展开 Run 标题。 */
async function collapseRun(page: Page): Promise<void> {
  const summary = page.locator("button.timeline-run-summary");
  await summary.waitFor();
  await summary.click();
  await page.waitForFunction(() =>
    document.querySelector("button.timeline-run-summary")?.getAttribute("aria-expanded") === "false");
  await summary.click();
  await page.waitForFunction(() =>
    document.querySelector("button.timeline-run-summary")?.getAttribute("aria-expanded") === "true");
}

/** 打开事件详情、浏览可用页签与相邻事件，并触发一次详情读取失败。 */
async function inspectTrajectoryEvent(page: Page): Promise<void> {
  const row = page.locator("#trajectory-event-2");
  await row.waitFor();
  await row.click();
  await page.locator(".tr-detail-title code").filter({ hasText: "evt-2" }).waitFor();
  const tabs = page.getByRole("tablist", { name: "Event detail tabs" });
  await tabs.getByRole("tab", { name: "Input" }).click();
  await page.getByText("Coverage input for event 2").waitFor();
  await tabs.getByRole("tab", { name: "Result" }).click();
  await page.getByText("Committed observation").waitFor();
  await tabs.getByRole("tab", { name: "Timing" }).click();
  await page.getByText("Recorded timing").waitFor();
  await tabs.getByRole("tab", { name: "Raw" }).click();
  await page.locator(".tr-detail-body pre").waitFor();
  await tabs.getByRole("tab", { name: "Input" }).click();
  await page.getByRole("button", { name: "Next trajectory event" }).click();
  await page.locator(".tr-detail-title code").filter({ hasText: "evt-3" }).waitFor();
  await page.locator(".tr-detail-title h3").getByText("Output retry").waitFor();
  await tabs.getByRole("tab", { name: "Summary", selected: true }).waitFor();
  await page.getByRole("button", { name: "Next trajectory event" }).click();
  await page.locator(".tr-detail-title code").filter({ hasText: "evt-4" }).waitFor();
  await page.getByText("Coverage input for event 4").waitFor();
  await page.getByRole("button", { name: "Previous trajectory event" }).click();
  await page.locator(".tr-detail-title code").filter({ hasText: "evt-3" }).waitFor();

  await page.route(url => url.pathname.endsWith("/trajectory/events/1"), route =>
    route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  await page.locator("#trajectory-event-1").click();
  await page.locator(".tr-detail-body [role=alert]").waitFor();
}

/** 切换到 decision 筛选并重新打开详情。 */
async function inspectTrajectoryFilter(page: Page): Promise<void> {
  const row = page.locator("#trajectory-event-2");
  await row.waitFor();
  await row.click();
  await page.locator(".tr-detail-title code").filter({ hasText: "evt-2" }).waitFor();
  const filteredRead = page.waitForRequest(request =>
    request.url().includes("/trajectory?") && request.url().includes("category=decision"));
  await page.locator("#trajectory-category-select").selectOption("decision");
  await filteredRead;
  await page.locator(".tr-inspector").waitFor({ state: "detached" });
  await row.click();
  await page.locator(".tr-detail-title code").filter({ hasText: "evt-2" }).waitFor();
}

function trajectoryDetailCoverage(sequence: number): BrowserTrajectoryDetail {
  const completed = sequence === 4;
  const payload: BrowserTrajectoryEventPayloadWire = completed
    ? { type: "run_completed" }
    : { type: "model_repair_attempt_started", attempt: sequence === 2 ? 1 : 2 };
  return {
    event: {
      goalId: "goal-trajectory-audit",
      runId: "run-audit-1",
      eventId: `evt-${sequence}`,
      sequence,
      occurredAt: `2026-01-01T10:00:0${sequence}.000Z`,
      phase: "execution",
      eventType: completed ? "run_completed" : "model_repair_attempt_started",
      payload,
    },
    ...(sequence !== 3 ? { input: { prompt: `Coverage input for event ${sequence}` } } : {}),
    ...(sequence === 2 ? { result: { accepted: true } } : {}),
    toolDurationMs: null,
    observationConfirmed: sequence === 2,
    committedThroughSequence: 4,
    correlation: {},
    related: {},
    payloadBytes: 64,
  };
}

const trajectoryDetailCoverageScenario: FixtureScenario = {
  ...trajectoryScenario,
  id: "trajectory-detail-coverage",
  trajectoryDetails: {
    ["goal-trajectory-audit:2"]: { data: trajectoryDetailCoverage(2) },
    ["goal-trajectory-audit:3"]: { data: trajectoryDetailCoverage(3) },
    ["goal-trajectory-audit:4"]: { data: trajectoryDetailCoverage(4) },
  },
};

/** 从中间页向两个方向翻页，再用最新窗口和分类筛选重建视图。 */
async function browseTrajectoryPages(page: Page): Promise<void> {
  await page.locator("#trajectory-event-3").waitFor();
  await installTrajectoryPaging(page);
  await page.getByRole("button", { name: "Earlier events" }).click();
  await page.locator("#trajectory-event-1").waitFor();
  await page.getByRole("button", { name: "Later events" }).click();
  await page.waitForFunction(() => document.activeElement?.id === "trajectory-event-3");
  await page.getByRole("button", { name: "Later events" }).click();
  await page.locator("#trajectory-event-5").waitFor();
  await page.getByRole("button", { name: "Earlier events" }).click();
  await page.waitForFunction(() => document.activeElement?.id === "trajectory-event-3");
  await page.locator(".tr-latest").click();
  await page.locator("#trajectory-event-5").waitFor();
  const filteredRead = page.waitForRequest(request =>
    request.url().includes("/trajectory?") && request.url().includes("category=decision"));
  await page.locator("#trajectory-category-select").selectOption("decision");
  await filteredRead;
  await page.waitForFunction(() => document.querySelector(".tr-coverage")?.textContent?.includes("2 of 6 matches"));
}

const SCENARIOS: readonly CoverageScenario[] = [
  { name: "session-open", view: "session", run: openSession },
  { name: "model-switch", view: "settings", run: switchModel },
  { name: "settings-open", view: "settings", run: openSettings },
  { name: "provider-browse", view: "settings", run: browseProviderModels },
  {
    name: "session-continuation",
    view: "session",
    goalId: "goal-session-command",
    scenario: sessionCommandScenario,
    run: typeContinuation,
  },
  {
    name: "session-run-stop",
    view: "session",
    goalId: "goal-session-command",
    scenario: sessionCommandScenario,
    run: stopRunningRun,
  },
  {
    name: "session-recovery-created",
    view: "session",
    goalId: SESSION_RECOVERY_GOAL_ID,
    scenario: createSessionRecoveryScenario("created"),
    run: resumeCreatedRun,
  },
  {
    name: "session-recovery-interrupted",
    view: "session",
    goalId: SESSION_RECOVERY_GOAL_ID,
    scenario: createSessionRecoveryScenario("running"),
    run: openResumeConfirmation,
  },
  {
    name: "session-model-directory",
    view: "session",
    goalId: SESSION_MODEL_ALPHA.goalId,
    scenario: createSessionModelScenario(),
    run: retainModelDisplay,
  },
  {
    name: "session-thinking-effort",
    view: "session",
    goalId: "goal-session-command",
    scenario: { ...sessionCommandScenario, models: { data: sessionModelCatalog() } },
    run: selectThinkingEffort,
  },
  {
    name: "session-waiting-approval",
    view: "session",
    goalId: "goal-session-waiting",
    scenario: sessionWaitingApprovalScenario,
    run: browsePendingApproval,
  },
  {
    name: "session-waiting-interruption",
    view: "session",
    goalId: "goal-session-waiting",
    scenario: sessionWaitingInterruptionScenario,
    run: openSession,
  },
  {
    name: "session-earlier-scroll",
    view: "session",
    goalId: "goal-session-command",
    scenario: sessionPagedActivityScenario,
    run: loadEarlierByScroll,
  },
  {
    name: "session-run-collapse",
    view: "session",
    goalId: "goal-session-command",
    scenario: sessionCommandScenario,
    run: collapseRun,
  },
  { name: "trajectory-event-inspection", view: "trajectory", scenario: trajectoryDetailCoverageScenario, run: inspectTrajectoryEvent },
  { name: "trajectory-filter-inspection", view: "trajectory", run: inspectTrajectoryFilter },
  {
    name: "trajectory-paging",
    view: "trajectory",
    scenario: {
      ...trajectoryPagedScenario,
      id: "trajectory-middle-page",
      description: "Goal opened on a middle trajectory page with a located event",
      trajectories: {
        [TRAJECTORY_PAGED_GOAL_ID]: { data: { ...pagedTrajectoryPage(3, 4), locatedSequence: 4 } },
      },
    },
    run: browseTrajectoryPages,
  },
];

/**
 * 采集一个场景的 Chromium JS 覆盖率。
 *
 * @param scenario - 视图、交互步骤与记录名称。
 * @throws 页面启动、交互步骤或记录写入失败时抛出；失败不会产出正式报告。
 */
async function collectScenario(scenario: CoverageScenario): Promise<void> {
  try {
    const env = await launchEnvironment({
      view: scenario.view,
      distDir,
      ...(scenario.goalId === undefined ? {} : { goalId: scenario.goalId }),
      ...(scenario.scenario === undefined ? {} : { scenario: scenario.scenario }),
      coverage: { dir: rawDir, name: scenario.name },
    });
    try {
      if (env.server === undefined) throw new Error(`coverage_scenario_server_missing: ${scenario.name}`);
      await scenario.run(env.page, env.server);
    } finally {
      await env.cleanup();
    }
  } catch (error) {
    throw new Error(`coverage_scenario_failed: ${scenario.name}: ${errorMessage(error)}`);
  }
}

/**
 * 依次采集全部覆盖率场景。
 *
 * @throws 带 source map 的产物缺失，或任一场景采集失败时抛出。
 */
async function main(): Promise<void> {
  if (!existsSync(join(distDir, "index.html"))) {
    throw new Error(`coverage_dist_not_built: ${distDir}. Run "npm run build:coverage" first.`);
  }
  await rm(rawDir, { recursive: true, force: true });
  for (const scenario of SCENARIOS) {
    activeScenario = scenario.name;
    process.stdout.write(`collecting ${scenario.name}...\n`);
    await collectScenario(scenario);
  }
  process.stdout.write(`wrote ${SCENARIOS.length} coverage records to ${rawDir}\n`);
}

let activeScenario: string | undefined;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

main().catch((error: unknown) => {
  const scenario = activeScenario === undefined ? "" : ` scenario=${activeScenario}`;
  process.stderr.write(`coverage_failed stage=browser${scenario}: ${errorMessage(error)}\n`);
  process.exitCode = 1;
});

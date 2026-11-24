import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { Page } from "@playwright/test";
import { launchEnvironment, type ViewName } from "../view-registry";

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
  /** 页面就绪后的交互步骤。 */
  readonly run: (page: Page) => Promise<void>;
}

const goalBoardRoot = resolve(import.meta.dirname, "../../..");
const repoRoot = resolve(goalBoardRoot, "../..");
const distDir = join(goalBoardRoot, "dist-coverage");
const rawDir = join(repoRoot, "target/ui-coverage/browser/raw");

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

const SCENARIOS: readonly CoverageScenario[] = [
  { name: "session-open", view: "session", run: openSession },
  { name: "model-switch", view: "settings", run: switchModel },
  { name: "settings-open", view: "settings", run: openSettings },
  { name: "provider-browse", view: "settings", run: browseProviderModels },
];

/**
 * 采集一个场景的 Chromium JS 覆盖率。
 *
 * @param scenario - 视图、交互步骤与记录名称。
 * @throws 页面启动、交互步骤或记录写入失败时抛出；失败不会产出正式报告。
 */
async function collectScenario(scenario: CoverageScenario): Promise<void> {
  const env = await launchEnvironment({
    view: scenario.view,
    distDir,
    coverage: { dir: rawDir, name: scenario.name },
  });
  try {
    await scenario.run(env.page);
  } finally {
    await env.cleanup();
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
    process.stdout.write(`collecting ${scenario.name}...\n`);
    await collectScenario(scenario);
  }
  process.stdout.write(`wrote ${SCENARIOS.length} coverage records to ${rawDir}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});

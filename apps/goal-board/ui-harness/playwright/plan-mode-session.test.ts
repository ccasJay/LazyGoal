import { chromium, expect, test } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

/**
 * 真实 Runtime 下的 Plan Mode 创建验收。
 *
 * @remarks
 * 使用确定性测试服务的隔离工作区：通过 Goal Board 新建 Goal，用 `/plan` 选择
 * Plan Mode 并提交任务，确认批准前不执行工具、批准后 Run 完成并产出预期结果。
 */

const repositoryRoot = resolve(import.meta.dirname, "../../../..");
const serviceEntry = join(repositoryRoot, "apps/goal-board/e2e/test-service.ts");

interface ServiceHandle {
  readonly origin: string;
  readonly launchUrl: string;
  readonly token: string;
  readonly decisions: string;
  readonly stop: () => Promise<void>;
}

interface GoalState {
  readonly runStatus: string;
  readonly currentRunMode: string;
  readonly nextRunMode?: string;
}

test("新建 Goal 用 /plan 进入 Plan Mode，批准前不执行，批准后完成", async () => {
  test.setTimeout(180_000);
  const temporaryRoot = await mkdtemp(join(tmpdir(), "lazygoal-plan-mode-"));
  let service: ServiceHandle | undefined;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    service = await startService(temporaryRoot);
    const { origin, launchUrl, token } = service;

    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(launchUrl);

    await page.locator('button[aria-label="New goal"]').click();
    const draft = page.locator('textarea[aria-label="Goal intent"]');
    await expect(draft).toBeVisible();
    await draft.fill("/plan");
    await draft.press("Enter");
    await expect(page.locator(".draft-timeline .session-intro")).toHaveText("Plan Mode");

    await draft.fill("Plan mode acceptance: prepare the controlled task");
    await page.locator(".composer-actions .send").click();

    const approval = page.locator(".approval-primary");
    await expect(approval).toBeVisible({ timeout: 60_000 });
    await expect(approval).toHaveText(/Approve task/);

    const goals = await listGoals(origin, token);
    expect(goals.length).toBe(1);
    const goalId = goals[0]!.goalId;
    const planRun = await readState(origin, token, goalId);
    expect(planRun.currentRunMode).toBe("plan");
    expect(planRun.runStatus).toBe("waiting");
    expect(planRun.nextRunMode).toBeUndefined();

    // 批准前不执行：只有任务提案，没有工具调用决策。
    const beforeApproval = await readDecisions(service.decisions);
    expect(beforeApproval).toContain('"kind":"task_proposal"');
    expect(beforeApproval).not.toContain('"kind":"tool_call"');

    await approval.click();

    await expect(page.getByText("The controlled plan flow is complete.")).toBeVisible({ timeout: 90_000 });
    const completed = await waitForRunStatus(origin, token, goalId, "completed");
    expect(completed.currentRunMode).toBe("plan");
    expect(completed.nextRunMode).toBeUndefined();

    const afterApproval = await readDecisions(service.decisions);
    expect(afterApproval).toContain('"kind":"tool_call"');
    expect(afterApproval).toContain('"kind":"complete"');
  } finally {
    await browser?.close();
    await service?.stop();
    await rm(temporaryRoot, { recursive: true, force: true });
  }
});

async function startService(temporaryRoot: string): Promise<ServiceHandle> {
  const statusPath = join(temporaryRoot, "status.json");
  const child: ChildProcess = spawn(process.execPath, ["--import", "tsx/esm", serviceEntry], {
    cwd: repositoryRoot,
    env: {
      ...process.env,
      LAZYGOAL_E2E_WORKSPACE: join(temporaryRoot, "workspace"),
      LAZYGOAL_E2E_DATA: join(temporaryRoot, "data"),
      LAZYGOAL_E2E_HOME: join(temporaryRoot, "home"),
      LAZYGOAL_E2E_STATUS: statusPath,
      LAZYGOAL_E2E_RUN_COUNTER: "0",
      LAZYGOAL_E2E_MODEL_OFFSET: "0",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stdout = "";
  let stderr = "";
  const ready = new Promise<{ origin: string; launchUrl: string }>((resolveReady, rejectReady) => {
    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      stdout += chunk;
      const match = stdout.match(/LG_TEST_READY:(\{[^\n]+\})/);
      if (match) resolveReady(JSON.parse(match[1]) as { origin: string; launchUrl: string });
    });
    child.stderr?.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.once("error", rejectReady);
    child.once("exit", (code, signal) => {
      if (code !== 0) rejectReady(new Error(`Test service exited (${code ?? signal}): ${stderr || stdout}`));
    });
  });

  const started = await ready;
  return {
    origin: started.origin,
    launchUrl: started.launchUrl,
    token: new URL(started.launchUrl).hash.slice(1),
    decisions: `${statusPath}.decisions`,
    stop: () => stopProcess(child, () => stderr),
  };
}

async function stopProcess(child: ChildProcess, logs: () => string): Promise<void> {
  if (child.exitCode !== null) return;
  const exited = new Promise<void>((resolveExit) => child.once("exit", () => resolveExit()));
  child.kill("SIGTERM");
  const timedOut = await Promise.race([
    exited.then(() => false),
    new Promise<boolean>((resolveTimeout) => setTimeout(() => resolveTimeout(true), 30_000)),
  ]);
  if (timedOut) {
    child.kill("SIGKILL");
    throw new Error(`Test service did not stop: ${logs()}`);
  }
}

async function listGoals(origin: string, token: string): Promise<readonly { goalId: string }[]> {
  const response = await fetch(`${origin}/api/goals`, { headers: { authorization: `Bearer ${token}` } });
  expect(response.status).toBe(200);
  const body = await response.json() as { goals: readonly { goalId: string }[] };
  return body.goals;
}

async function readState(origin: string, token: string, goalId: string): Promise<GoalState> {
  const response = await fetch(`${origin}/api/goals/${encodeURIComponent(goalId)}?view=state`, {
    headers: { authorization: `Bearer ${token}` },
  });
  expect(response.status).toBe(200);
  const body = await response.json() as { goal: GoalState };
  return body.goal;
}

async function waitForRunStatus(
  origin: string,
  token: string,
  goalId: string,
  status: string,
): Promise<GoalState> {
  const deadline = Date.now() + 90_000;
  for (;;) {
    const state = await readState(origin, token, goalId);
    if (state.runStatus === status) return state;
    if (Date.now() > deadline) throw new Error(`Run did not reach ${status}: ${JSON.stringify(state)}`);
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 250));
  }
}

async function readDecisions(path: string): Promise<string> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return "";
  }
}

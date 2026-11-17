import assert from "node:assert/strict";
import { test } from "node:test";
import { launchEnvironment } from "../src/view-registry";
import { boardPopulatedScenario } from "../src/scenarios/board-scenarios";

const goalId = "goal-auth-jwt";
const name = "Implement user authentication with JWT token refresh";
const snapshot = boardPopulatedScenario.metrics![goalId]!.data!;
const failing = {
  ...boardPopulatedScenario,
  metrics: { ...boardPopulatedScenario.metrics, [goalId]: { mode: "error" as const, errorStatus: 503 } },
};

test("a failed Goal metric can be reloaded without submitting the Goal card", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "board", scenario: failing });
  try {
    const { page, server } = env;
    const reload = page.getByRole("button", { name: `Reload metrics for ${name}` });
    await reload.waitFor();
    assert.equal(await reload.evaluate(el => el.closest("button") === el && !el.parentElement?.closest("button")), true);
    await reload.click();
    await page.getByText("Metrics unavailable").first().waitFor();
    await page.locator(".goal-metrics-reload:not(:disabled)").waitFor();
    assert.equal(await reload.isEnabled(), true);

    let resolveRequest!: () => void;
    const gate = new Promise<void>(resolve => { resolveRequest = resolve; });
    let count = 0;
    await page.route(`**/goals/${goalId}/metrics`, async route => {
      count++;
      await gate;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(snapshot) });
    });
    await reload.click();
    const loading = page.getByRole("button", { name: `Reload metrics for ${name}` });
    assert.equal(await loading.isDisabled(), true);
    assert.match(await loading.innerText(), /Loading metrics/);
    await loading.evaluate(el => (el as HTMLButtonElement).click());
    assert.equal(count, 1);
    resolveRequest();
    await reload.waitFor({ state: "hidden" });
    assert.match(await page.locator(".goal-card-shell").filter({ hasText: name }).innerText(), /8 steps/);
    assert.equal(await page.locator(".session-open").count(), 0);
    assert.ok(server);
  } finally { await env.cleanup(); }
});

test("newer live metrics remain authoritative while an older reload is pending", { timeout: 30_000 }, async () => {
  const { sessionContextMetricsScenario } = await import("../src/scenarios/session-scenarios");
  const id = "goal-session-waiting";
  const title = "Integrate payment processing module with Stripe and PayPal";
  const current = sessionContextMetricsScenario.metrics![id]!.data!;
  const env = await launchEnvironment({ view: "board", scenario: {
    ...sessionContextMetricsScenario,
    goals: { data: { ...sessionContextMetricsScenario.goals!.data!, goals: [...sessionContextMetricsScenario.goals!.data!.goals, boardPopulatedScenario.goals!.data!.goals[2]!] } },
    metrics: { [id]: { mode: "error", errorStatus: 503 } },
  } });
  try {
    const { page } = env;
    await page.addInitScript(() => {
      const original = window.fetch.bind(window);
      window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).includes("/metrics/stream")) {
          return Promise.resolve(new Response(new ReadableStream({
            start(controller) {
              (window as unknown as { pushMetrics: (value: unknown) => void }).pushMetrics = value => {
                controller.enqueue(new TextEncoder().encode(`event: snapshot\ndata: ${JSON.stringify(value)}\n\n`));
              };
              init?.signal?.addEventListener("abort", () => { try { controller.close(); } catch {} }, { once: true });
            },
          }), { headers: { "content-type": "text/event-stream" } }));
        }
        return original(input, init);
      }) as typeof fetch;
    });
    await page.reload();
    const reload = page.getByRole("button", { name: `Reload metrics for ${title}` });
    await reload.waitFor();
    await page.getByRole("button", { name: new RegExp(`^${title}`) }).first().click();
    await page.getByRole("tab", { name: "Board" }).click();
    await reload.waitFor();
    await page.waitForFunction(() => typeof (window as unknown as { pushMetrics?: unknown }).pushMetrics === "function");
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route(`**/goals/${id}/metrics`, async route => {
      await gate;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...current, stepCount: 12 }) });
    });
    await reload.click();
    await page.evaluate(value => (window as unknown as { pushMetrics: (value: unknown) => void }).pushMetrics(value), { ...current, stepCount: 99 });
    await page.getByText("99", { exact: true }).first().waitFor();
    await page.locator(".workspace-recent button").filter({ hasText: "Add dark theme support" }).click();
    await page.getByRole("tab", { name: "Board" }).click();
    release();
    await page.waitForTimeout(100);
    assert.match(await page.locator(".goal-card-shell").filter({ hasText: title }).innerText(), /99 steps/);
    assert.doesNotMatch(await page.locator(".goal-card-shell").filter({ hasText: title }).innerText(), /12 steps/);
  } finally { await env.cleanup(); }
});

test("deleting a Goal cancels its pending metrics reload", { timeout: 30_000 }, async () => {
  const id = "goal-dark-mode";
  const title = "Add dark theme support with custom Radix color palettes";
  const data = boardPopulatedScenario.metrics![id]!.data!;
  const env = await launchEnvironment({ view: "board", scenario: {
    ...boardPopulatedScenario,
    metrics: { ...boardPopulatedScenario.metrics, [id]: { mode: "error", errorStatus: 503 } },
    controlReceipt: command => command.kind === "goal_delete"
      ? { intentId: command.intentId, status: "accepted", result: { kind: "goal_delete", result: { ok: true, deleted: true } } }
      : { intentId: command.intentId, status: "unknown" },
  } });
  try {
    const { page } = env;
    const reload = page.getByRole("button", { name: `Reload metrics for ${title}` });
    await reload.waitFor();
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route(`**/goals/${id}/metrics`, async route => {
      await gate;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(data) }).catch(() => {});
    });
    await reload.click();
    assert.equal(await reload.isDisabled(), true);
    await page.getByRole("button", { name: `More options for ${title}` }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Confirm delete" }).click();
    await page.getByRole("button", { name: `More options for ${title}` }).waitFor({ state: "detached" });
    release();
    await page.waitForTimeout(100);
    assert.equal(await page.locator(".goal-card-shell").filter({ hasText: title }).count(), 0);
  } finally { await env.cleanup(); }
});

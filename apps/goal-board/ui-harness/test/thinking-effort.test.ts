import assert from "node:assert/strict";
import { test } from "node:test";
import type { BrowserControlIntentCommand } from "../../../../packages/web-contracts/src/index";
import { createDefaultModelCatalog } from "../src/default-fixtures";
import { sessionCommandScenario } from "../src/scenarios/session-command-scenario";
import { launchEnvironment } from "../src/view-registry";

test("composer preserves control positions and renders live text while the selected-effort Run is active", { timeout: 30_000 }, async () => {
  const catalog = createDefaultModelCatalog();
  const commands: BrowserControlIntentCommand[] = [];
  const env = await launchEnvironment({
    view: "session",
    goalId: "goal-session-command",
    scenario: {
      ...sessionCommandScenario,
      models: {
        data: {
          ...catalog,
          models: catalog.models.map((model) => ({ ...model, reasoningEfforts: ["high"] })),
        },
      },
      handleControl(command, context) {
        commands.push(command);
        return sessionCommandScenario.handleControl?.(command, context);
      },
    },
  });
  try {
    const { page, server } = env;
    assert.ok(server);
    const trigger = page.getByRole("button", { name: "Thinking effort: Default" });
    await trigger.press("Enter");
    const menu = page.getByRole("menu", { name: "Thinking effort" });
    await menu.waitFor();
    assert.deepEqual(await menu.getByRole("menuitemradio").allTextContents(), ["Default", "High"]);
    assert.equal(await menu.getByRole("menuitemradio", { name: "Default" }).getAttribute("aria-checked"), "true");
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
    assert.equal(await trigger.evaluate((element) => element === document.activeElement), true);

    await trigger.click();
    await menu.getByRole("menuitemradio", { name: "High" }).click();
    await page.getByRole("button", { name: "Thinking effort: High" }).waitFor();
    await page.getByRole("textbox", { name: "Continue this Goal" }).fill("Check the next Run effort");
    const permission = page.locator(".composer .permission-trigger");
    const model = page.getByRole("button", { name: /^Current model:/ });
    const send = page.getByRole("button", { name: "Send message", exact: true });
    const [idlePermission, idleModel, idleSend] = await Promise.all(
      [permission.boundingBox(), model.boundingBox(), send.boundingBox()],
    );
    await send.click();
    const stop = page.getByRole("button", { name: "Stop Run", exact: true });
    await stop.waitFor();
    const [runningPermission, runningModel, runningStop] = await Promise.all(
      [permission.boundingBox(), model.boundingBox(), stop.boundingBox()],
    );
    assert.ok(idlePermission && idleModel && idleSend && runningPermission && runningModel && runningStop);
    assert.ok(Math.abs(idlePermission.x - runningPermission.x) < 1);
    assert.ok(Math.abs(idleModel.x - runningModel.x) < 1, JSON.stringify({ idleModel, runningModel, idleSend, runningStop }));
    assert.ok(Math.abs(idleSend.x - runningStop.x) < 1);
    assert.equal(await model.isDisabled(), true);
    await page.getByText("Check the next Run effort", { exact: true }).waitFor();
    const command = commands.find((entry) => entry.kind === "session_input");
    assert.equal(command?.input.kind, "message");
    assert.equal(command.input.reasoningEffort, "high");
    const goalId = "goal-session-command";
    const runId = "run-command-2";
    const candidateId = "streaming-candidate";
    const preview = page.locator(".candidate-message");
    const emitPreview = (text: string, startOffset: number, sourceCursor: number) => {
      server.pushEvent(goalId, { type: "activity", goalId, runId, activity: {
        kind: "candidate_preview", sourceEventId: "candidate-event-" + sourceCursor,
        sourceCursor, candidateId, text, startOffset, truncated: false, complete: false,
      } });
    };
    emitPreview("First part", 0, 1);
    await preview.getByText("First part", { exact: true }).waitFor({ timeout: 2000 });
    emitPreview(" and more", "First part".length, 2);
    await preview.getByText("First part and more", { exact: true }).waitFor({ timeout: 2000 });
    assert.equal(await stop.isVisible(), true);
    server.pushEvent(goalId, { type: "activity", goalId, runId, activity: {
      kind: "candidate_invalidated", sourceEventId: "candidate-event-3",
      sourceCursor: 3, candidateId, reason: "cancelled",
    } });
    await preview.waitFor({ state: "hidden", timeout: 2000 });
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

test("the draft composer distinguishes provider defaults from turning thinking off", { timeout: 30_000 }, async () => {
  const catalog = createDefaultModelCatalog();
  const env = await launchEnvironment({
    view: "architecture",
    scenario: {
      id: "draft-thinking-effort",
      models: {
        data: {
          ...catalog,
          models: catalog.models.map((model) => ({ ...model, reasoningEfforts: ["none", "high"] })),
        },
      },
      controlReceipt: (command) => ({ intentId: command.intentId, status: "rejected", error: "goal_busy" }),
    },
  });
  try {
    const { page, server } = env;
    assert.ok(server);
    await page.locator(".workspace-new-goal").click();
    const input = page.getByRole("textbox", { name: "Goal intent" });
    const submit = page.getByRole("button", { name: "Start Goal", exact: true });
    await input.fill("Check draft thinking effort");
    await page.getByRole("button", { name: "Thinking effort: Default" }).waitFor();
    await submit.click();
    await page.getByRole("alert").filter({ hasText: "Another Goal is active" }).waitFor();
    const first = server.getReceivedIntents().at(-1);
    assert.equal(first?.kind, "create_session");
    assert.equal(Object.hasOwn(first, "reasoningEffort"), false);

    await page.getByRole("button", { name: "Thinking effort: Default" }).click();
    await page.getByRole("menuitemradio", { name: "Off" }).click();
    await page.getByRole("button", { name: "Thinking effort: Off" }).waitFor();
    const submitted = page.waitForResponse((response) =>
      response.request().method() === "POST" && new URL(response.url()).pathname === "/api/control");
    await submit.click();
    await submitted;
    const second = server.getReceivedIntents().at(-1);
    assert.equal(second?.kind, "create_session");
    assert.notEqual(second.intentId, first.intentId);
    assert.equal(second.reasoningEffort, "none");
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

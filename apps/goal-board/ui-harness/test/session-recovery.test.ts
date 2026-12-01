import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  BrowserControlIntentCommand,
  BrowserControlReceipt,
  BrowserSessionInputCommand,
} from "../../../../packages/web-contracts/src/index";
import type { FixtureServerInstance } from "../src/fixture-types";
import {
  sessionWaitingApprovalScenario,
  sessionWaitingInterruptionScenario,
  sessionWaitingRecordingScenario,
  sessionWaitingRuntimeScenario,
  sessionWaitingScenario,
} from "../src/scenarios";
import { sessionCommandScenario } from "../src/scenarios/session-command-scenario";
import { createSessionRecoveryScenario, SESSION_RECOVERY_GOAL_ID } from "../src/scenarios/session-recovery-scenario";
import { launchEnvironment } from "../src/view-registry";

const WAITING_GOAL_ID = "goal-session-waiting";
const COMMAND_GOAL_ID = "goal-session-command";

function acceptedSessionInput(command: BrowserControlIntentCommand): BrowserControlReceipt {
  if (command.kind !== "session_input") {
    return { intentId: command.intentId, status: "rejected", error: "unsupported_fixture_command" };
  }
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
          kind: command.input.kind,
          sequence: 1,
          status: "pending",
          admittedAtRevision: 2,
          ...("runId" in command.input ? { targetRunId: command.input.runId } : {}),
        },
      },
    },
  };
}

function resumeInputs(server: FixtureServerInstance): readonly Extract<BrowserSessionInputCommand, { kind: "resume" }>[] {
  return server.getReceivedIntents().flatMap((command) =>
    command.kind === "session_input" && command.input.kind === "resume" ? [command.input] : []);
}

async function waitFor(condition: () => boolean | Promise<boolean>, message: string, timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail(message);
}

test("an unstarted recoverable Run resumes without the unknown-effects confirmation", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: SESSION_RECOVERY_GOAL_ID,
    scenario: { ...createSessionRecoveryScenario("created"), controlReceipt: acceptedSessionInput },
  });
  try {
    const { page, server } = env;
    assert.ok(server);
    await page.getByText("This Goal has not started yet.", { exact: true }).waitFor();
    const resume = page.getByRole("button", { name: "Resume Run", exact: true });
    assert.equal(await resume.isDisabled(), false);
    await resume.click();
    assert.equal(await page.getByRole("alertdialog").count(), 0);
    await waitFor(() => resumeInputs(server).length === 1, "the page submits one resume command");
    const [input] = resumeInputs(server);
    assert.equal(input?.acknowledgeUnknownEffects, false);
    assert.equal(input?.runId, "run-recovery-1");
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

test("an interrupted recoverable Run confirms before resuming", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: SESSION_RECOVERY_GOAL_ID,
    scenario: { ...createSessionRecoveryScenario("running"), controlReceipt: acceptedSessionInput },
  });
  try {
    const { page, server } = env;
    assert.ok(server);
    await page.getByText(
      "This Run stopped unexpectedly while active. Its last action may have had external effects.",
      { exact: true },
    ).waitFor();
    const resume = page.getByRole("button", { name: "Resume Run", exact: true });
    await resume.click();
    const dialog = page.getByRole("alertdialog");
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /may not show whether its last action took effect/);
    assert.equal(resumeInputs(server).length, 0, "opening the confirmation does not submit");

    await dialog.getByRole("button", { name: "Cancel" }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(resumeInputs(server).length, 0, "cancelling the confirmation does not submit");

    await resume.click();
    await dialog.waitFor();
    await dialog.getByRole("button", { name: "Resume and accept the risk" }).click();
    await waitFor(() => resumeInputs(server).length === 1, "the page submits one resume command");
    assert.equal(resumeInputs(server)[0]?.acknowledgeUnknownEffects, true);
    assert.equal(resumeInputs(server)[0]?.runId, "run-recovery-1");
    await page.waitForTimeout(250);
    assert.equal(resumeInputs(server).length, 1, "confirmation submits exactly once");
  } finally {
    await env.cleanup();
  }
});

test("waiting to continue accepts an explicit resume message", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: WAITING_GOAL_ID,
    scenario: sessionWaitingRuntimeScenario,
  });
  try {
    const { page, server } = env;
    assert.ok(server);
    assert.equal(await page.getByText("This Goal is waiting to continue.", { exact: true }).count(), 0);
    const input = page.getByRole("textbox", { name: "Continue this Run" });
    await input.waitFor();
    assert.equal(await page.getByRole("button", { name: "Resume Run", exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Stop Run", exact: true }).count(), 0);

    await input.fill("Continue with the approved plan.");
    await page.getByRole("button", { name: "Continue Run", exact: true }).click();
    await waitFor(() => resumeInputs(server).length === 1, "the page submits one resume command");
    const [submitted] = resumeInputs(server);
    assert.equal(submitted?.content, "Continue with the approved plan.");
  } finally {
    await env.cleanup();
  }
});

test("a blocked draft stays out of another Goal's composer", { timeout: 30_000 }, async () => {
  const fixture = sessionWaitingRuntimeScenario;
  const goalList = fixture.goals?.data;
  const first = goalList?.goals[0];
  const envelope = fixture.goalSessionEnvelopes?.[WAITING_GOAL_ID]?.data;
  const state = fixture.goalSessionStateEnvelopes?.[WAITING_GOAL_ID]?.data;
  assert.ok(goalList && first && envelope && state?.session);
  const goalId = "goal-second-blocked";
  const intent = "Review the release checklist";
  const session = { ...state.session, goalId };
  const env = await launchEnvironment({
    view: "session",
    goalId: WAITING_GOAL_ID,
    scenario: {
      ...fixture,
      goals: { data: { ...goalList, goals: [...goalList.goals, { ...first, goalId, intent }] } },
      goalSessionEnvelopes: {
        ...fixture.goalSessionEnvelopes,
        [goalId]: { data: { goal: { ...envelope.goal, goalId, intent }, session } },
      },
      goalSessionStateEnvelopes: {
        ...fixture.goalSessionStateEnvelopes,
        [goalId]: { data: { goal: { ...state.goal, goalId }, session } },
      },
      events: { ...fixture.events, [goalId]: { initialEvents: [{ type: "state_sync", goalId, state: session }] } },
    },
  });
  try {
    const { page } = env;
    const input = page.getByRole("textbox", { name: "Continue this Run" });
    await input.fill("Continue only the first Goal.");
    await page.getByRole("button", { name: intent, exact: true }).click();
    await page.locator(".breadcrumb-current").getByText(intent, { exact: true }).waitFor();
    await input.waitFor();
    assert.equal(await input.inputValue(), "");
  } finally {
    await env.cleanup();
  }
});

test("an approved action under recording keeps its own note", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: WAITING_GOAL_ID,
    scenario: sessionWaitingRecordingScenario,
  });
  try {
    const { page } = env;
    await page.getByText("The approved action is being recorded.", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Resume Run", exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Stop Run", exact: true }).count(), 0);
    assert.equal(await page.getByRole("textbox", { name: "Continue this Goal" }).count(), 0);
  } finally {
    await env.cleanup();
  }
});

test("a pending action without an interaction view keeps the bottom controls and its browsing hint", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: WAITING_GOAL_ID,
    scenario: sessionWaitingApprovalScenario,
  });
  try {
    const { page } = env;
    const controls = page.locator(".composer-extra-controls");
    await controls.waitFor();
    assert.equal(await controls.locator("button.current-model-control").count(), 1);
    assert.equal(await page.getByText("This Goal is waiting to continue.", { exact: true }).count(), 0);
    assert.equal(await page.getByText("The approved action is being recorded.", { exact: true }).count(), 0);
    const guide = page.getByRole("button", { name: "Scroll to pending approval form" });
    assert.equal(await guide.count(), 0, "the hint stays hidden while the page follows the latest activity");

    await page.locator(".timeline").hover();
    await page.mouse.wheel(0, -30);
    await guide.waitFor();
    assert.equal(await guide.getByText("Awaiting your response", { exact: true }).count(), 1);
  } finally {
    await env.cleanup();
  }
});

test("an accepted stop still running in the runtime shows stopping in the waiting panel", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: WAITING_GOAL_ID,
    scenario: sessionWaitingInterruptionScenario,
  });
  try {
    const { page } = env;
    const stop = page.locator(".interaction-stop");
    await stop.waitFor();
    assert.equal(await stop.isDisabled(), true);
    assert.equal((await stop.innerText()).trim(), "Stopping…");
  } finally {
    await env.cleanup();
  }
});

test("a pending question keeps the interaction and offers no recovery controls", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: WAITING_GOAL_ID,
    scenario: sessionWaitingScenario,
  });
  try {
    const { page } = env;
    await page.getByText("Which payment gateways should be enabled for this environment?").waitFor();
    assert.equal(await page.getByRole("button", { name: "Resume Run", exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Stop Run", exact: true }).count(), 0);
    assert.equal(await page.getByRole("textbox", { name: "Continue this Goal" }).count(), 0);
  } finally {
    await env.cleanup();
  }
});

test("continuation keeps the draft and blocks sending when the live connection drops", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: COMMAND_GOAL_ID,
    scenario: sessionCommandScenario,
  });
  try {
    const { page, server } = env;
    assert.ok(server);
    const textbox = page.getByRole("textbox", { name: "Continue this Goal" });
    await textbox.waitFor();
    await textbox.fill("Keep this draft");
    const send = page.locator(".composer button.send");
    assert.equal(await send.isDisabled(), false);

    server.updateScenario({ ...sessionCommandScenario, events: { [COMMAND_GOAL_ID]: { mode: "error" } } });
    server.closeEvents(COMMAND_GOAL_ID);

    await waitFor(() => send.isDisabled(), "the send button is disabled once the connection drops");
    assert.equal(await textbox.inputValue(), "Keep this draft");
    assert.equal(await textbox.isEditable(), true);
    assert.equal(await send.getAttribute("title"), "Reconnecting to the local service.");
  } finally {
    await env.cleanup();
  }
});

test("an in-flight command keeps the continuation draft", { timeout: 30_000 }, async () => {
  const pending: Array<() => void> = [];
  const env = await launchEnvironment({
    view: "session",
    goalId: COMMAND_GOAL_ID,
    scenario: {
      ...sessionCommandScenario,
      handleControl: (command) => new Promise((resolve) => {
        pending.push(() => resolve(acceptedSessionInput(command)));
      }),
    },
  });
  try {
    const { page } = env;
    const textbox = page.getByRole("textbox", { name: "Continue this Goal" });
    await textbox.waitFor();
    await textbox.fill("Wait for the current command");
    const send = page.locator(".composer button.send");
    await send.click();
    await waitFor(() => send.isDisabled(), "the send button is disabled while the command is in flight");
    assert.equal(await textbox.inputValue(), "Wait for the current command");

    pending.forEach((release) => release());
    await waitFor(async () => (await textbox.inputValue()) === "", "the submitted draft clears after the command settles");
  } finally {
    await env.cleanup();
  }
});

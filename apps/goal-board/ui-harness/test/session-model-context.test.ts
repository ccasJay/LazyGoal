import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "@playwright/test";
import type {
  BrowserModelCatalog,
  BrowserReasoningEffort,
} from "../../../../packages/web-contracts/src/index";
import type { FixtureScenario } from "../src/fixture-types";
import {
  createSessionModelScenario,
  SESSION_MODEL_ALPHA,
  SESSION_MODEL_BETA,
} from "../src/scenarios/session-model-scenario";
import { sessionCommandScenario } from "../src/scenarios/session-command-scenario";
import { launchEnvironment } from "../src/view-registry";

const COMMAND_GOAL = "goal-session-command";

function withEfforts(
  catalog: BrowserModelCatalog,
  efforts: readonly BrowserReasoningEffort[],
): BrowserModelCatalog {
  return {
    ...catalog,
    models: catalog.models.map((model) => ({ ...model, reasoningEfforts: efforts })),
  };
}

function withRun(
  scenario: FixtureScenario,
  goalId: string,
  runId: string,
  commitRevision: number,
): FixtureScenario {
  const stateEnvelope = scenario.goalSessionStateEnvelopes?.[goalId]?.data;
  const fullEnvelope = scenario.goalSessionEnvelopes?.[goalId]?.data;
  if (stateEnvelope === undefined || fullEnvelope === undefined) {
    throw new Error(`scenario is missing the state for ${goalId}`);
  }
  const { session } = stateEnvelope;
  const { session: fullSession } = fullEnvelope;
  return {
    ...scenario,
    goalSessionStateEnvelopes: {
      ...scenario.goalSessionStateEnvelopes,
      [goalId]: {
        data: {
          goal: { ...stateEnvelope.goal, currentRunId: runId },
          ...(session === undefined ? {} : { session: { ...session, runId, commitRevision } }),
        },
      },
    },
    goalSessionEnvelopes: {
      ...scenario.goalSessionEnvelopes,
      [goalId]: {
        data: {
          goal: { ...fullEnvelope.goal, currentRunId: runId },
          ...(fullSession === undefined ? {} : { session: { ...fullSession, runId, commitRevision } }),
        },
      },
    },
  };
}

function countModelReads(page: Page): () => number {
  let reads = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/models")) reads += 1;
  });
  return () => reads;
}

async function waitFor(condition: () => boolean | Promise<boolean>, message: string, timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail(message);
}

async function pickHigh(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "High" }).click();
  await page.getByRole("button", { name: "Thinking effort: High", exact: true }).waitFor();
}

async function pickEffort(page: Page, label: "Default" | "Low"): Promise<void> {
  await page.getByRole("button", { name: /^Thinking effort: / }).click();
  await page.getByRole("menuitemradio", { name: label, exact: true }).click();
  await page.getByRole("button", { name: `Thinking effort: ${label}`, exact: true }).waitFor();
}

test("a running Goal keeps its model display when the directory is not loaded", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: SESSION_MODEL_ALPHA.goalId,
    scenario: createSessionModelScenario(),
  });
  try {
    const { page, server } = env;
    assert.ok(server);
    await page.getByRole("button", { name: /^Current model: Test Model/ }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).count(), 1);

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
    assert.equal(await page.getByRole("button", { name: /^Current model: Test Model/ }).count(), 1);
    assert.equal(await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).count(), 1);

    await page.getByRole("navigation", { name: "Recent goals" })
      .getByRole("button", { name: SESSION_MODEL_BETA.intent }).click();
    await page.getByRole("button", { name: /^Current model: Loading model…/ }).waitFor();
    assert.equal(await page.getByRole("button", { name: /^Thinking effort:/ }).count(), 0);
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

test("model catalog fetch error shows Current model unavailable without thinking effort", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: SESSION_MODEL_ALPHA.goalId,
    scenario: {
      ...createSessionModelScenario(),
      models: { mode: "error", errorStatus: 503, errorCode: "model_catalog_unavailable" },
    },
    ignorePatterns: ["/models"],
  });
  try {
    const { page } = env;
    await page.getByRole("button", { name: /^Current model: Current model unavailable/ }).waitFor();
    assert.equal(await page.getByRole("button", { name: /^Thinking effort:/ }).count(), 0);
    assert.equal(env.diagnostics.hasFailures(), false);
  } finally {
    await env.cleanup();
  }
});

test("thinking effort survives a same-goal refresh or new Run and resets when switching model", { timeout: 30_000 }, async () => {
  const catalog = sessionCommandScenario.models?.data;
  assert.ok(catalog);
  const scenario: FixtureScenario = {
    ...sessionCommandScenario,
    models: { data: withEfforts(catalog, ["high", "low"]) },
  };
  const env = await launchEnvironment({ view: "session", goalId: COMMAND_GOAL, scenario });
  try {
    const { page, server } = env;
    assert.ok(server);
    await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).waitFor();
    await pickHigh(page);

    const reads = countModelReads(page);
    const before = reads();
    server.pushEvent(COMMAND_GOAL, {
      type: "state_committed",
      goalId: COMMAND_GOAL,
      commitRevision: 3,
      changed: ["model"],
    });
    await waitFor(() => reads() > before, "the model directory is re-read");
    await page.getByRole("button", { name: "Thinking effort: High", exact: true }).waitFor();

    await page.getByRole("button", { name: /^Current model: Test Model/ }).click();
    const picker = page.getByRole("dialog", { name: "Choose model" });
    await picker.waitFor();
    await picker.getByRole("option", { name: /Alternate Model/ }).click();
    await page.getByRole("button", { name: /^Current model: Alternate Model/ }).waitFor();
    await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).waitFor();

    await pickHigh(page);
    const runReads = countModelReads(page);
    const beforeRun = runReads();
    server.updateScenario(withRun(server.getScenario(), COMMAND_GOAL, "run-command-9", 9));
    server.pushEvent(COMMAND_GOAL, {
      type: "state_committed",
      goalId: COMMAND_GOAL,
      commitRevision: 9,
      changed: ["session"],
    });
    await waitFor(() => runReads() > beforeRun, "the new Run model directory is read");
    await page.getByRole("button", { name: "Thinking effort: High", exact: true }).waitFor();
  } finally {
    await env.cleanup();
  }
});

test("thinking effort is saved per Goal and restored after reopening and reloading", { timeout: 60_000 }, async () => {
  const env = await launchEnvironment({
    view: "session",
    goalId: SESSION_MODEL_ALPHA.goalId,
    scenario: createSessionModelScenario({ terminal: true }),
  });
  try {
    const { page } = env;
    await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).waitFor();
    await pickHigh(page);

    await page.getByRole("navigation", { name: "Recent goals" })
      .getByRole("button", { name: SESSION_MODEL_BETA.intent }).click();
    await page.getByRole("button", { name: /^Current model: Test Model/ }).waitFor();
    await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).waitFor();
    await pickEffort(page, "Low");

    await page.getByRole("navigation", { name: "Recent goals" })
      .getByRole("button", { name: SESSION_MODEL_ALPHA.intent }).click();
    await page.getByRole("button", { name: "Thinking effort: High", exact: true }).waitFor();

    await page.getByRole("button", { name: "Close session" }).click();
    await page.getByRole("heading", { name: "Architecture" }).waitFor();
    await page.getByRole("navigation", { name: "Recent goals" })
      .getByRole("button", { name: SESSION_MODEL_ALPHA.intent }).click();
    await page.getByRole("button", { name: "Thinking effort: High", exact: true }).waitFor();

    await page.reload();
    await page.getByRole("button", { name: "Thinking effort: High", exact: true }).waitFor();
  } finally {
    await env.cleanup();
  }
});

test("Default clears the saved thinking effort and model switches stay at Default", { timeout: 60_000 }, async () => {
  const catalog = sessionCommandScenario.models?.data;
  assert.ok(catalog);
  const scenario: FixtureScenario = {
    ...sessionCommandScenario,
    models: { data: withEfforts(catalog, ["high", "low"]) },
  };
  const env = await launchEnvironment({ view: "session", goalId: COMMAND_GOAL, scenario });
  try {
    const { page, server } = env;
    assert.ok(server);
    await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).waitFor();
    await pickHigh(page);
    await page.reload();
    await page.getByRole("button", { name: "Thinking effort: High", exact: true }).waitFor();

    await pickEffort(page, "Default");
    await page.reload();
    await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).waitFor();

    await pickHigh(page);
    await page.getByRole("button", { name: /^Current model: Test Model/ }).click();
    const picker = page.getByRole("dialog", { name: "Choose model" });
    await picker.waitFor();
    await picker.getByRole("option", { name: /Alternate Model/ }).click();
    await page.getByRole("button", { name: /^Current model: Alternate Model/ }).waitFor();
    await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).waitFor();
    await page.reload();
    await page.getByRole("button", { name: /^Current model: Alternate Model/ }).waitFor();
    await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).waitFor();

    await pickHigh(page);
    const current = server.getScenario().models?.data;
    assert.ok(current);
    server.updateScenario({ ...server.getScenario(), models: { data: withEfforts(current, ["low"]) } });
    const reads = countModelReads(page);
    const before = reads();
    server.pushEvent(COMMAND_GOAL, {
      type: "state_committed",
      goalId: COMMAND_GOAL,
      commitRevision: 5,
      changed: ["model"],
    });
    await waitFor(() => reads() > before, "the model directory is re-read");
    await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).waitFor();
    await page.reload();
    await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).waitFor();
  } finally {
    await env.cleanup();
  }
});

test("a restored thinking effort is sent with the continuation message", { timeout: 60_000 }, async () => {
  const catalog = sessionCommandScenario.models?.data;
  assert.ok(catalog);
  const scenario: FixtureScenario = {
    ...sessionCommandScenario,
    models: { data: withEfforts(catalog, ["high", "low"]) },
  };
  const env = await launchEnvironment({ view: "session", goalId: COMMAND_GOAL, scenario });
  try {
    const { page, server } = env;
    assert.ok(server);
    await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).waitFor();
    await pickHigh(page);
    await page.reload();
    await page.getByRole("button", { name: "Thinking effort: High", exact: true }).waitFor();

    await page.getByRole("textbox", { name: "Continue this Goal" }).fill("Send with the restored effort");
    await page.locator(".composer button.send").click();
    await waitFor(
      () => server.getReceivedIntents().some(
        (command) => command.kind === "session_input" && command.input.kind === "message",
      ),
      "the continuation message is submitted",
    );
    const message = server.getReceivedIntents().find(
      (command) => command.kind === "session_input" && command.input.kind === "message",
    );
    assert.ok(message !== undefined && message.kind === "session_input" && message.input.kind === "message");
    assert.equal(message.input.reasoningEffort, "high");
  } finally {
    await env.cleanup();
  }
});

test("a saved effort the model no longer offers is not sent", { timeout: 30_000 }, async () => {
  const catalog = sessionCommandScenario.models?.data;
  assert.ok(catalog);
  const scenario: FixtureScenario = {
    ...sessionCommandScenario,
    models: { data: withEfforts(catalog, ["high", "low"]) },
  };
  const env = await launchEnvironment({ view: "session", goalId: COMMAND_GOAL, scenario });
  try {
    const { page, server } = env;
    assert.ok(server);
    await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).waitFor();
    await pickHigh(page);

    const current = server.getScenario().models?.data;
    assert.ok(current);
    server.updateScenario({ ...server.getScenario(), models: { data: withEfforts(current, ["low"]) } });
    const reads = countModelReads(page);
    const before = reads();
    server.pushEvent(COMMAND_GOAL, {
      type: "state_committed",
      goalId: COMMAND_GOAL,
      commitRevision: 4,
      changed: ["model"],
    });
    await waitFor(() => reads() > before, "the model directory is re-read");
    await page.getByRole("button", { name: "Thinking effort: Default", exact: true }).waitFor();

    await page.getByRole("textbox", { name: "Continue this Goal" }).fill("Send with the available effort");
    await page.locator(".composer button.send").click();
    await waitFor(
      () => server.getReceivedIntents().some((command) => command.kind === "session_input" && command.input.kind === "message"),
      "the continuation message is submitted",
    );
    const message = server.getReceivedIntents().find(
      (command) => command.kind === "session_input" && command.input.kind === "message",
    );
    assert.ok(message !== undefined && message.kind === "session_input" && message.input.kind === "message");
    assert.equal(Object.hasOwn(message.input, "reasoningEffort"), false);
  } finally {
    await env.cleanup();
  }
});

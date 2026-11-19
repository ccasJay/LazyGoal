import assert from "node:assert/strict";
import { test } from "node:test";

import { settingsScenario } from "../src/scenarios/settings-scenarios";
import { launchEnvironment } from "../src/view-registry";

test("settings model browse filters unusable models, dedupes, and prefills capacity", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "settings" });
  try {
    await env.page.locator('[data-testid="settings-preset-mistral"]')
      .getByRole("button", { name: "Configure Mistral AI" }).click();
    await env.page.locator('[data-testid="settings-provider-form"]').waitFor();
    await env.page.locator('[data-testid="settings-browse-models"]').click();
    await env.page.locator('[data-testid="settings-discovered-model-mistral-medium-latest"]').waitFor();

    assert.equal(await env.page.locator('[data-testid="settings-discovered-model-mistral-embed"]').count(), 0);
    assert.equal(
      await env.page.locator('[data-testid="settings-discovered-model-mistral-large-latest"]').getAttribute("aria-disabled"),
      "true",
    );

    await env.page.locator('[data-testid="settings-discovered-model-mistral-medium-latest"]').click();
    await env.page.locator(".settings-model-browse-foot button").click();

    const row = env.page.locator('[data-testid="settings-model-2"]');
    await row.waitFor();
    assert.equal(await row.locator("input").nth(0).inputValue(), "mistral-medium-latest");
    assert.equal(await row.locator("input").nth(1).inputValue(), "262144");
  } finally {
    await env.cleanup();
  }
});

test("settings model browse requires a credential before requesting", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "settings" });
  try {
    await env.page.locator('[data-testid="settings-connection-openai-gateway"]')
      .getByRole("button", { name: "Configure gateway" }).click();
    await env.page.locator('[data-testid="settings-provider-form"]').waitFor();
    await env.page.locator('[data-testid="settings-browse-models"]').click();
    await env.page.getByText("Enter an API key first.").waitFor();
    assert.equal(await env.page.locator('[data-testid^="settings-discovered-model-"]').count(), 0);
  } finally {
    await env.cleanup();
  }
});

test("settings model browse surfaces catalog failure without changing the draft", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "settings",
    scenario: {
      ...settingsScenario,
      id: "settings-provider-models-error",
      providerModels: {
        mode: "error",
        errorStatus: 502,
        errorCode: "model_catalog_authentication",
      },
    },
    ignorePatterns: [/Failed to load resource: the server responded with a status of 502/],
  });
  try {
    await env.page.locator('[data-testid="settings-preset-mistral"]')
      .getByRole("button", { name: "Configure Mistral AI" }).click();
    await env.page.locator('[data-testid="settings-provider-form"]').waitFor();
    const before = await env.page.locator('[data-testid^="settings-model-"]').count();

    await env.page.locator('[data-testid="settings-browse-models"]').click();
    await env.page.getByText("Model catalog authentication failed. Check the provider credentials.").waitFor();

    assert.equal(await env.page.locator('[data-testid^="settings-model-"]').count(), before);
    assert.equal(await env.page.locator('[data-testid^="settings-discovered-model-"]').count(), 0);
  } finally {
    await env.cleanup();
  }
});

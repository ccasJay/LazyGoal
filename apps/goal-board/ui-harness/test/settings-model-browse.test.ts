import assert from "node:assert/strict";
import { test } from "node:test";

import { settingsScenario } from "../src/scenarios/settings-scenarios";
import { launchEnvironment } from "../src/view-registry";

test("preset loads saved-credential models automatically and saves new usable models together", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "settings" });
  try {
    await env.page.locator('[data-testid="settings-preset-mistral"]')
      .getByRole("button", { name: "Configure Mistral AI" }).click();
    await env.page.locator('[data-testid="settings-provider-form"]').waitFor();

    // 预设连接以供应商名称作为标题，不把内部连接键当作名称展示。
    assert.equal(await env.page.locator(".settings-page-title").innerText(), "Mistral AI");
    assert.equal(await env.page.getByText("Connection name", { exact: true }).count(), 0);
    // 已保存凭据在输入框内以掩码提示呈现，并保留持久说明。
    const apiKey = env.page.locator('input[autocomplete="new-password"]');
    assert.equal(await apiKey.inputValue(), "");
    assert.equal(await apiKey.getAttribute("placeholder"), "••••••••••••");
    assert.equal(await env.page.getByText("A key is saved. Leave blank to keep it.").count(), 1);

    await env.page.getByText("3 models available in the model selector after saving.").waitFor();
    const modelList = env.page.getByRole("list", { name: "Provider models" });
    assert.equal(await modelList.getByText("Configured", { exact: true }).count(), 2);
    assert.equal(await modelList.getByText("Available after saving", { exact: true }).count(), 1);
    assert.equal(await modelList.getByText("Text generation unavailable").count(), 1);
    assert.equal(await env.page.getByRole("button", { name: "Add model", exact: true }).count(), 0);
    assert.equal(await env.page.getByRole("button", { name: "Browse provider models" }).count(), 0);
    await env.page.route("**/api/settings", route => route.request().method() === "PATCH"
      ? route.fulfill({ json: { ok: true, version: settingsScenario.settings!.data!.version } })
      : route.continue());
    const patch = env.page.waitForRequest(request => request.method() === "PATCH" && request.url().endsWith("/api/settings"));
    await env.page.getByRole("button", { name: "Save changes" }).click();
    assert.deepEqual((await patch).postDataJSON().edits, [{
      path: ["providers", "openai", "mistral", "models", 2],
      value: { id: "mistral-medium-latest", displayName: "Mistral Medium", contextWindow: 262_144, tools: true },
    }]);
    await env.page.getByText("Settings saved.").waitFor();
  } finally {
    await env.cleanup();
  }
});

test("new OpenCode Go preset queries with the entered key and the provider-managed endpoint", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "settings",
    scenario: {
      ...settingsScenario,
      providerModels: { data: { ok: true, models: [
        { id: "go-one", name: "Go One", contextWindowTokens: 128_000, maxOutputTokens: 16_000, supportsTools: true },
        { id: "go-two", name: "Go Two", contextWindowTokens: 200_000, maxOutputTokens: 32_000 },
        { id: "incomplete", name: "Incomplete" },
      ] } },
    },
  });
  try {
    await env.page.getByRole("button", { name: "Set up OpenCode Go" }).click();
    await env.page.getByText("Enter an API key to load models.").waitFor();
    const request = env.page.waitForRequest(request => request.url().endsWith("/api/providers/models"));
    await env.page.getByLabel("API key", { exact: true }).fill("test-go-key");
    assert.deepEqual((await request).postDataJSON(), { family: "opencode-go", apiKey: "test-go-key" });
    await env.page.getByText("2 models available in the model selector after saving.", { exact: false }).waitFor();
    assert.equal(await env.page.getByText("1 model has missing or incompatible capacity limits.", { exact: false }).count(), 1);
    await env.page.route("**/api/settings", route => route.request().method() === "PATCH"
      ? route.fulfill({ json: { ok: true, version: settingsScenario.settings!.data!.version } })
      : route.continue());
    const patch = env.page.waitForRequest(request => request.method() === "PATCH" && request.url().endsWith("/api/settings"));
    await env.page.getByRole("button", { name: "Save changes" }).click();
    assert.deepEqual((await patch).postDataJSON().edits, [{
      path: ["providers", "opencode-go", "opencode-go-default"],
      value: {
        apiKey: "test-go-key",
        models: [
          { id: "go-one", displayName: "Go One", contextWindow: 128_000, maxOutputTokens: 16_000, tools: true },
          { id: "go-two", displayName: "Go Two", contextWindow: 200_000, maxOutputTokens: 32_000 },
        ],
      },
    }]);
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
    await env.page.getByText("Model catalog authentication failed. Check the provider credentials.").waitFor();

    assert.equal(await env.page.getByRole("list", { name: "Provider models" }).getByText("Configured", { exact: true }).count(), 2);
    assert.equal(await env.page.getByRole("button", { name: "Save changes" }).isEnabled(), false);
    const retry = env.page.waitForRequest(request => request.url().endsWith("/api/providers/models"));
    await env.page.getByRole("button", { name: "Retry" }).click();
    assert.deepEqual((await retry).postDataJSON(), {
      family: "openai", name: "mistral", baseURL: "https://api.mistral.ai/v1",
    });
  } finally {
    await env.cleanup();
  }
});

test("model picker groups sources, isolates failures, and selects the model's own connection", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "settings",
    ignorePatterns: [/Failed to load resource: the server responded with a status of 502/],
  });
  try {
    const { page } = env;
    const option = { id: "shared-id", displayName: "Shared Model", availabilitySource: "live", metadataSource: "live", selectable: true };
    let openCodeRequests = 0;
    await page.route(url => url.pathname === "/api/models", async route => {
      const url = new URL(route.request().url());
      if (url.searchParams.get("view") === "sources") {
        await route.fulfill({ json: {
          current: { family: "openai-compatible", name: "main", modelId: option.id },
          sources: [
            { name: "main", kind: "openai-compatible", label: "main", endpointHost: "gateway.example", active: true },
            { name: "go", kind: "opencode-go", label: "go", active: false },
          ],
        } });
        return;
      }
      const name = url.searchParams.get("name") ?? "main";
      if (name === "go" && ++openCodeRequests === 1) {
        await route.fulfill({ status: 502, json: { error: "model_catalog_authentication" } });
        return;
      }
      await route.fulfill({ json: {
        provider: name, name, currentModelId: option.id,
        models: name === "main" ? [option, { ...option, id: "alias-id" }] : [option],
      } });
    });
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await page.locator(".workspace-new-goal").click();
    await page.locator(".current-model-control:visible").first().click();
    const picker = page.getByRole("dialog", { name: "Choose model" });
    await picker.getByRole("option", { name: "Retry OpenCode Go" }).waitFor();
    const gateway = picker.locator("[cmdk-group]").filter({ hasText: "gateway.example" });
    await gateway.getByText("alias-id", { exact: true }).waitFor();
    assert.equal(await gateway.locator(".model-option.current").count(), 1);
    await picker.getByRole("option", { name: "Retry OpenCode Go" }).click();
    const go = picker.locator("[cmdk-group]").filter({ hasText: "OpenCode Go" });
    await go.getByText("Shared Model", { exact: true }).waitFor();
    assert.equal(await go.locator(".model-option.current").count(), 0);
    await picker.getByRole("combobox", { name: "Search models" }).fill("opencode go");
    assert.equal(await picker.locator(".model-option").count(), 1);
    const saved = page.waitForRequest(request => request.url().endsWith("/api/project/model-preference"));
    await go.getByRole("option", { name: /Shared Model/ }).click();
    assert.deepEqual((await saved).postDataJSON(), { modelId: "shared-id", name: "go" });
    await picker.waitFor({ state: "hidden" });
  } finally {
    await env.cleanup();
  }
});

test("opening and searching the picker shares the page preload and sends no directory requests", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({ view: "settings" });
  try {
    const { page } = env;
    let requests = 0;
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    page.on("request", request => {
      if (new URL(request.url()).pathname === "/api/models") requests += 1;
    });
    await page.route(url => url.pathname === "/api/models" && !url.searchParams.has("view"), async route => {
      await held;
      await route.continue();
    });
    await page.getByRole("button", { name: "Done", exact: true }).click();
    const catalogRequest = page.waitForRequest(request => request.url().endsWith("/api/models"));
    await page.locator(".workspace-new-goal").click();
    await catalogRequest;
    const trigger = page.locator(".current-model-control:visible").first();
    const picker = page.getByRole("dialog", { name: "Choose model" });
    await trigger.click();
    await picker.getByText("Loading models…", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    release();
    await trigger.getByText("OpenAI GPT-4o (Production)").waitFor();
    for (let i = 0; i < 2; i += 1) {
      await trigger.click();
      await picker.getByRole("combobox", { name: "Search models" }).fill("gpt-4o");
      await picker.locator(".model-option").first().waitFor();
      await page.keyboard.press("Escape");
      await picker.waitFor({ state: "hidden" });
    }
    assert.equal(requests, 2);
  } finally {
    await env.cleanup();
  }
});

test("a committed Provider refreshes its group even if the settings readback fails", { timeout: 30_000 }, async () => {
  const env = await launchEnvironment({
    view: "settings",
    scenario: {
      ...settingsScenario,
      providerModels: { data: { ok: true, models: [
        { id: "new-model", name: "New Go Model", contextWindowTokens: 128_000, maxOutputTokens: 8_000 },
      ] } },
    },
    ignorePatterns: [/Failed to load resource: the server responded with a status of 502/],
  });
  try {
    const { page } = env;
    let committed = false;
    const reads: string[] = [];
    function model(id: string, displayName: string) {
      return { id, displayName, availabilitySource: "live", metadataSource: "live", selectable: true };
    }
    await page.route(url => url.pathname === "/api/models", route => {
      const query = new URL(route.request().url()).searchParams;
      if (query.get("view") === "sources") {
        reads.push("sources");
        return route.fulfill({ json: {
          current: { family: "openai", name: "main", modelId: "main-model" },
          sources: [
            { kind: "openai", name: "main", label: "main", active: true },
            ...(committed ? [{ kind: "opencode-go", name: "opencode-go-default", label: "go", active: false }] : []),
          ],
        } });
      }
      const name = query.get("name") ?? "main";
      reads.push(name);
      return route.fulfill({ json: name === "main"
        ? { provider: name, name, currentModelId: "main-model", models: [model("main-model", "Main Model")] }
        : { provider: name, name, currentModelId: "new-model", models: [model("new-model", "New Go Model")] } });
    });
    await page.route("**/api/settings", route => {
      if (route.request().method() === "PATCH") {
        committed = true;
        return route.fulfill({ json: { ok: true, version: settingsScenario.settings!.data!.version } });
      }
      return committed ? route.fulfill({ status: 502, json: { error: "settings_unavailable" } }) : route.continue();
    });
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await page.locator(".workspace-new-goal").click();
    const trigger = page.locator(".current-model-control:visible").first();
    await trigger.getByText("Main Model").waitFor();
    assert.deepEqual(reads, ["sources", "main"]);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Set up OpenCode Go" }).click();
    await page.getByLabel("API key", { exact: true }).fill("test-go-key");
    await page.getByText("1 model available in the model selector after saving.").waitFor();
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.getByText("Settings were saved, but could not be reloaded.", { exact: false }).waitFor();
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await trigger.click();
    await page.getByRole("dialog", { name: "Choose model" }).getByRole("option", { name: "New Go Model" }).waitFor();
    assert.deepEqual(reads, ["sources", "main", "sources", "opencode-go-default"]);
  } finally {
    await env.cleanup();
  }
});

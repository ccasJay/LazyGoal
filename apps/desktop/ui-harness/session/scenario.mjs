import { realpath } from "node:fs/promises";

const model = "harness-model";

// Runs in the trusted test WebView. The ephemeral sidecar credential never leaves it.
async function fixtureApi(operation, fixture) {
  const connection = await window.__TAURI__.core.invoke("backend_connection");
  const base = new URL(connection.baseUrl);
  if (base.protocol !== "http:" || base.hostname !== "127.0.0.1" || !base.port
      || base.username || base.password || base.pathname !== "/" || base.search || base.hash) {
    throw Error("Unexpected test sidecar origin.");
  }
  const request = async (path, body) => {
    const response = await fetch(new URL(path, base), {
      headers: {
        authorization: `Bearer ${connection.accessToken}`,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      method: body ? "PATCH" : "GET",
      ...(body ? { body: JSON.stringify(body) } : {}),
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) throw Error(`Test sidecar returned HTTP ${response.status}.`);
    return response.json();
  };
  if (operation === "settings") {
    const { settings } = await request("/api/settings");
    if (!settings?.version || settings.providers.length !== 0) throw Error("Expected a fresh fixture Home.");
    const result = await request("/api/settings", {
      expected: settings.version,
      edits: [{
        path: ["providers", "openai-compatible", "harness-offline"],
        value: {
          baseUrl: "http://127.0.0.1:9/v1",
          apiKey: "harness-key",
          models: [{ id: fixture.model, contextWindow: 200_000, tools: true }],
        },
      }],
    });
    return result.ok === true;
  }
  const { projects } = await request("/api/project-registry");
  const project = projects.find(entry => entry.state === "opened" && entry.folders.some(folder =>
    folder.folderId === entry.mainFolderId && folder.path === fixture.directory));
  if (!project || projects.length !== 1) return false;
  const { goals } = await request(`/api/projects/${encodeURIComponent(project.projectId)}/assistant`);
  return Array.isArray(goals) && goals.length === 0;
}

// Runs in the existing WDIO session. Controls stay semantic, and checks do not submit or retry a command.
async function prepareWindow(browser, api, fixture) {
  const deadline = Date.now() + 55_000;
  let step = "waiting for Assistant";
  const wait = async predicate => {
    const timeout = Math.min(30_000, deadline - Date.now());
    if (timeout <= 0) throw Error("Fixture preparation timed out.");
    await browser.waitUntil(predicate, { timeout, interval: 250 });
  };
  const displayed = async selector => (await browser.$(selector)).isDisplayed();
  const clickable = async selector => {
    const element = await browser.$(selector);
    return await element.isDisplayed() && await element.isEnabled()
      && await element.getAttribute("aria-disabled") !== "true";
  };
  const click = async selector => {
    await wait(() => clickable(selector));
    await (await browser.$(selector)).click();
  };
  const folder = '//button[normalize-space(.)="Open folder…"]';
  const draft = 'textarea[aria-label="Goal"]';
  const modelButton = '//button[normalize-space(.)="Choose model"]';
  const connection = '[aria-label="Model connection"]';
  const modelSelect = '[aria-label="Goal model"]';
  const selected = `//button[normalize-space(.)="${fixture.connection} / ${fixture.model}"]`;
  try {
    await wait(() => clickable(folder));
    if (!fixture.realModel) {
      step = "saving the offline model";
      if (!await browser.execute(api, "settings", fixture)) return { step };
    }

    step = "opening the fixture project";
    await click(folder);
    await wait(() => displayed(draft));
    step = "selecting the model";
    await click(modelButton);
    await wait(() => clickable(connection));
    await (await browser.$(connection)).selectByAttribute("value", fixture.connection);
    await wait(() => clickable(modelSelect));
    await (await browser.$(modelSelect)).selectByAttribute("value", fixture.model);
    await wait(() => clickable(selected));
    step = "checking the empty environment";
    await wait(() => browser.execute(api, "project", fixture));
    return { ready: true };
  } catch {
    // Return a fixed step, not transport errors or payloads which may contain credentials.
    return { step };
  }
}

/** 在已连接的测试窗口完成固定场景；不上报部分完成的窗口，也不接受外部 URL 或脚本。 */
export async function prepareScenario(call, scenario, workspace) {
  if (scenario === "empty") return;
  if (!["project-ready", "mistral-deepseek"].includes(scenario)) throw Error("Unknown UI scenario.");
  const fixture = {
    directory: await realpath(workspace.projectB),
    model: scenario === "mistral-deepseek" ? "deepseek-v4-1-flash-1017" : model,
    realModel: scenario === "mistral-deepseek",
    connection: scenario === "mistral-deepseek" ? "mistral" : "harness-offline",
  };

  const reply = await call("exec", {
    code: `return await (${prepareWindow})(browser, ${fixtureApi}, ${JSON.stringify(fixture)});`,
    history: false,
  }, 75_000).catch(() => null);
  const result = reply?.data?.value;
  if (result?.ready !== true) throw Error(`Could not prepare ${scenario}: ${result?.step ?? "the test driver did not confirm readiness"}.`);
}

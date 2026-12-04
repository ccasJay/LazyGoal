import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";

(globalThis as any).React = React;

if (typeof globalThis.window === "undefined") {
  (globalThis as any).window = {
    location: { hash: "", host: "localhost", protocol: "http:" },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
  };
}

const version = { mtimeMs: 1_700_000_000_000, sha256: "a".repeat(64) };
const reloadedVersion = { mtimeMs: 1_700_000_005_000, sha256: "b".repeat(64) };

const mistralConnection = {
  family: "openai",
  name: "mistral",
  baseURL: "https://api.mistral.ai/v1",
  hasApiKey: true,
  apiKeyMask: "sk-...9f2c",
  models: [{
    id: "mistral-large-latest",
    displayName: "Mistral Large",
    contextWindowTokens: 131072,
    maxOutputTokens: 8192,
  }],
} as const;

const localConnection = {
  family: "openai",
  name: "local",
  hasApiKey: false,
  apiKeyMask: "",
  models: [],
} as const;

const geminiConnection = {
  family: "google",
  name: "gemini",
  hasApiKey: true,
  apiKeyMask: "AIza...77ab",
  models: [{ id: "gemini-2.5-pro", displayName: "gemini-2.5-pro", contextWindowTokens: 1048576 }],
} as const;

const settings = {
  version,
  providers: [mistralConnection, localConnection, geminiConnection],
  selection: { family: "openai", name: "mistral", model: "mistral-large-latest" },
  gepa: { reflection: { family: "google", name: "gemini", model: "gemini-2.5-pro" } },
  context: { epochLimitTokens: 96000, compactThresholdPercent: 80 },
  executionMode: "sandboxed",
  workspaceRoot: "/Users/dev/project",
  diagnostics: [],
} as const;

const noop = () => {};

async function render(element: React.ReactElement): Promise<string> {
  const { renderToStaticMarkup } = await import("react-dom/server");
  return renderToStaticMarkup(element);
}

test("AI providers list presets with icons and API key links", async () => {
  const { AiSection } = await import("../src/components/SettingsPage");
  const { PROVIDER_PRESETS } = await import("../src/provider-presets");
  const html = await render(<AiSection connections={settings.providers} presets={PROVIDER_PRESETS} onAdd={noop} onEdit={noop} />);

  assert.match(html, /settings-preset-mistral/);
  assert.match(html, /Mistral AI/);
  assert.match(html, /Configured/);
  assert.match(html, /<svg class="settings-provider-icon"[^>]*viewBox="0 0 129 91"/);
  assert.match(html, /API key/);
  assert.match(html, /https:\/\/console\.mistral\.ai\/api-keys/);
  assert.match(html, /Open API keys/);

  // 预设行只展示图标、API key 链接与操作，不展示连接细节。
  const presetRow = html.slice(
    html.indexOf('data-testid="settings-preset-mistral"'),
    html.indexOf('data-testid="settings-connection-openai-local"'),
  );
  assert.doesNotMatch(presetRow, /https:\/\/api\.mistral\.ai\/v1/);
  assert.doesNotMatch(presetRow, /Connection mistral/);
  assert.doesNotMatch(presetRow, /sk-\.\.\.9f2c/);
  assert.doesNotMatch(presetRow, /1 model/);

  // 非预设连接继续展示端点、模型数与凭据状态。
  assert.match(html, /settings-connection-openai-local/);
  assert.doesNotMatch(html, /settings-connection-google-gemini/);
  assert.match(html, /Provider default endpoint/);
  assert.match(html, /0 models/);
  assert.match(html, /No credential saved\./);
  assert.doesNotMatch(html, /AIza\.\.\.77ab/);
  assert.match(html, /aria-label="Configure mistral"/);
  assert.match(html, /aria-label="Configure local"/);
  assert.match(html, /aria-label="Configure gemini"/);

  // 列表只呈现掩码，不携带任何明文凭据字段。
  assert.equal(html.includes("apiKey"), false);
  assert.equal(html.includes("sk-live-plaintext"), false);
});

test("two connections to Mistral are both configurable under the Mistral preset", async () => {
  const { AiSection } = await import("../src/components/SettingsPage");
  const { PROVIDER_PRESETS } = await import("../src/provider-presets");
  const team = { ...mistralConnection, family: "openai-compatible", name: "team-mistral" };
  const html = await render(<AiSection connections={[mistralConnection, team]} presets={PROVIDER_PRESETS} onAdd={noop} onEdit={noop} />);
  const group = html.slice(html.indexOf('data-testid="settings-preset-mistral"'), html.indexOf('data-testid="settings-preset-opencode-go"'));
  assert.match(group, /aria-label="Configure mistral"/);
  assert.match(group, /aria-label="Configure team-mistral"/);
  assert.doesNotMatch(html, /settings-connection-openai-compatible-team-mistral/);
});

test("an unconfigured preset offers setup with its own action", async () => {
  const { AiSection } = await import("../src/components/SettingsPage");
  const { PROVIDER_PRESETS } = await import("../src/provider-presets");
  const html = await render(<AiSection connections={[localConnection]} presets={PROVIDER_PRESETS} onAdd={noop} onEdit={noop} />);

  assert.match(html, /settings-preset-mistral/);
  assert.match(html, /settings-provider-icon/);
  assert.match(html, /https:\/\/console\.mistral\.ai\/api-keys/);
  assert.match(html, /aria-label="Set up Mistral AI"/);
  assert.match(html, /data-testid="settings-preset-opencode-go"/);
  assert.match(html, /href="https:\/\/opencode\.ai\/console"/);
  assert.match(html, /aria-label="Set up OpenCode Go"/);
  assert.doesNotMatch(html, /Configured/);
  assert.doesNotMatch(html, /Not configured\./);
});

test("presets match existing endpoints and generate unique connection names", async () => {
  const { PROVIDER_PRESETS, matchProviderPresets, uniqueConnectionName } = await import("../src/provider-presets");

  assert.equal(PROVIDER_PRESETS[0]?.icon, "mistral");
  assert.equal(PROVIDER_PRESETS[0]?.apiKeyURL, "https://console.mistral.ai/api-keys");

  const { matched, others } = matchProviderPresets(settings.providers, PROVIDER_PRESETS);
  assert.equal(matched.get("mistral")?.[0]?.name, "mistral");
  assert.equal(matched.get("google")?.[0]?.name, "gemini");
  assert.deepEqual(others.map(connection => connection.name), ["local"]);

  assert.equal(uniqueConnectionName("mistral", settings.providers), "mistral-2");
  assert.equal(uniqueConnectionName("gemini", settings.providers), "gemini-2");
  assert.equal(uniqueConnectionName("new", settings.providers), "new");

  // 端点尾部斜杠不影响预设匹配。
  const trailing = { ...mistralConnection, baseURL: "https://api.mistral.ai/v1/" };
  assert.equal(matchProviderPresets([trailing], PROVIDER_PRESETS).matched.get("mistral")?.[0]?.name, "mistral");
});

test("add provider protocols map to registered families", async () => {
  const { PROVIDER_PROTOCOLS } = await import("../src/provider-presets");
  assert.deepEqual(PROVIDER_PROTOCOLS.map(protocol => protocol.family), ["openai-compatible", "anthropic", "google"]);
  assert.equal(PROVIDER_PROTOCOLS.find(protocol => protocol.family === "openai-compatible")?.requiresEndpoint, true);
  assert.equal(PROVIDER_PROTOCOLS.find(protocol => protocol.family === "anthropic")?.requiresEndpoint, false);
  assert.equal(PROVIDER_PROTOCOLS.find(protocol => protocol.family === "google")?.requiresEndpoint, false);
});

test("OpenCode Go matches its adapter family and keeps the endpoint provider-managed", async () => {
  const { PROVIDER_PRESETS, matchProviderPresets, providerFamilyAcceptsEndpoint } = await import("../src/provider-presets");
  const { buildConnectionEdit, createConnectionDraft } = await import("../src/settings-draft");
  const preset = PROVIDER_PRESETS.find(candidate => candidate.id === "opencode-go")!;
  const connection = { ...localConnection, family: "opencode-go", name: "personal" };
  assert.deepEqual(matchProviderPresets([localConnection, connection], PROVIDER_PRESETS).matched.get(preset.id), [connection]);
  assert.equal(preset.endpoint, "https://opencode.ai/inference/go/openai/v1");
  assert.equal(providerFamilyAcceptsEndpoint(preset.family), false);
  assert.deepEqual(buildConnectionEdit(undefined, {
    ...createConnectionDraft(), family: preset.family, name: preset.id, apiKey: "test-key",
  }), {
    kind: "edits",
    edits: [{ path: ["providers", "opencode-go", "opencode-go"], value: { apiKey: "test-key", models: [] } }],
  });
});

test("official provider presets create connections in their adapter families", async () => {
  const { PROVIDER_PRESETS, matchProviderPresets } = await import("../src/provider-presets");
  const { buildConnectionEdit, createConnectionDraft } = await import("../src/settings-draft");
  const cases = [
    ["openrouter", "OpenRouter", "https://openrouter.ai/settings/keys"],
    ["anthropic", "Anthropic", "https://platform.claude.com/settings/keys"],
    ["google", "Google Gemini", "https://aistudio.google.com/apikey"],
  ] as const;
  const { AiSection } = await import("../src/components/SettingsPage");
  const html = await render(<AiSection connections={[]} presets={PROVIDER_PRESETS} onAdd={noop} onEdit={noop} />);
  for (const [family, label, url] of cases) {
    const preset = PROVIDER_PRESETS.find(candidate => candidate.id === family)!;
    const connection = { ...localConnection, family };
    assert.deepEqual(matchProviderPresets([connection], PROVIDER_PRESETS).matched.get(family), [connection]);
    assert.ok(html.includes(`aria-label="Set up ${label}"`));
    assert.ok(html.includes(`href="${url}"`));
    assert.deepEqual(buildConnectionEdit(undefined, {
      ...createConnectionDraft(), family: preset.family, name: preset.id, apiKey: "test-key",
    }), {
      kind: "edits",
      edits: [{ path: ["providers", family, family], value: { apiKey: "test-key", models: [] } }],
    });
  }
  const explicit = { ...geminiConnection, baseURL: "https://generativelanguage.googleapis.com/v1beta/" };
  const custom = { ...geminiConnection, baseURL: "https://gateway.example/v1beta" };
  assert.deepEqual(matchProviderPresets([explicit], PROVIDER_PRESETS).matched.get("google"), [explicit]);
  assert.deepEqual(matchProviderPresets([custom], PROVIDER_PRESETS).others, [custom]);
});

test("creating from a protocol shows the chosen protocol and requires its endpoint", async () => {
  const { ProviderEditor } = await import("../src/components/SettingsPage");
  const html = await render(<ProviderEditor
    draft={{ family: "openai-compatible", name: "gateway", baseURL: "", apiKey: "", hasApiKey: false, models: [] }}
    creating
    title="Add provider"
    protocolLabel="OpenAI compatible"
    requiresEndpoint
    busy={false}
    onChange={noop}
    onCancel={noop}
  />);
  assert.match(html, /Add provider/);
  assert.match(html, /OpenAI compatible/);
  assert.match(html, /Required\. The API base URL/);
  assert.match(html, /placeholder="https:\/\/api\.example\.com\/v1"/);

  const preset = await render(<ProviderEditor
    draft={{ family: "openai-compatible", name: "mistral", baseURL: "https://api.mistral.ai/v1", apiKey: "", hasApiKey: false, models: [] }}
    creating
    title="Add Mistral AI"
    protocolLabel="OpenAI compatible"
    requiresEndpoint
    presetEndpoint="https://api.mistral.ai/v1"
    busy={false}
    onChange={noop}
    onCancel={noop}
  />);
  assert.match(preset, /Add Mistral AI/);
  assert.match(preset, /<span class="settings-value">https:\/\/api\.mistral\.ai\/v1<\/span>/);
  assert.doesNotMatch(preset, /type="url"/);
  assert.match(preset, /value="mistral"/);

  const anthropic = await render(<ProviderEditor
    draft={{ family: "anthropic", name: "work", baseURL: "", apiKey: "", hasApiKey: false, models: [] }}
    creating
    title="Add provider"
    protocolLabel="Anthropic"
    requiresEndpoint={false}
    busy={false}
    onChange={noop}
    onCancel={noop}
  />);
  assert.match(anthropic, /Anthropic/);
  assert.doesNotMatch(anthropic, /Endpoint override|Required\. The API base URL/);

  const google = await render(<ProviderEditor
    draft={{ family: "google", name: "gemini", baseURL: "", apiKey: "", hasApiKey: false, models: [] }}
    creating
    title="Add provider"
    protocolLabel="Google"
    requiresEndpoint={false}
    busy={false}
    onChange={noop}
    onCancel={noop}
  />);
  assert.match(google, /Endpoint override/);
});

test("editing a model capacity submits one field path edit", async () => {
  const { buildConnectionEdit, saveSettingsEdits } = await import("../src/settings-draft");
  const plan = buildConnectionEdit(mistralConnection, {
    family: "openai",
    name: "mistral",
    baseURL: "https://api.mistral.ai/v1",
    apiKey: "",
    hasApiKey: true,
    models: [{
      source: mistralConnection.models[0],
      id: "mistral-large-latest",
      contextWindow: "200000",
      maxOutputTokens: "8192",
    }],
  });

  assert.deepEqual(plan, {
    kind: "edits",
    edits: [{ path: ["providers", "openai", "mistral", "models", 0, "contextWindow"], value: 200000 }],
  });

  // 提交时原样使用该路径与已加载的版本令牌。
  const writes: unknown[] = [];
  const reads: unknown[] = [];
  const outcome = await saveSettingsEdits({
    read: async () => { reads.push(1); return { ...settings, version: reloadedVersion }; },
    write: async (input) => {
      writes.push(input);
      return { ok: true, version: reloadedVersion };
    },
  }, settings, plan.kind === "edits" ? plan.edits : []);
  assert.equal(outcome.kind, "saved");
  assert.equal(reads.length, 1);
  assert.deepEqual(writes, [{
    expected: version,
    edits: [{ path: ["providers", "openai", "mistral", "models", 0, "contextWindow"], value: 200000 }],
  }]);
});

test("adding, removing, creating and deleting connections use the documented edit shapes", async () => {
  const {
    buildConnectionDeleteEdit,
    buildConnectionEdit,
    createConnectionDraft,
    createModelDraft,
  } = await import("../src/settings-draft");

  // 追加模型写入整个模型对象。
  const added = buildConnectionEdit(mistralConnection, {
    ...createConnectionDraft(mistralConnection),
    models: [...createConnectionDraft(mistralConnection).models, createModelDraft()].map((model, index) =>
      index === 1 ? { ...model, id: "mistral-small-latest", contextWindow: "32768" } : model),
  });
  assert.deepEqual(added, {
    kind: "edits",
    edits: [{
      path: ["providers", "openai", "mistral", "models", 1],
      value: { id: "mistral-small-latest", contextWindow: 32768 },
    }],
  });

  // 删除模型省略 value，按数组下标从后往前收敛。
  const removed = buildConnectionEdit(mistralConnection, { ...createConnectionDraft(mistralConnection), models: [] });
  assert.deepEqual(removed, {
    kind: "edits",
    edits: [{ path: ["providers", "openai", "mistral", "models", 0] }],
  });
  assert.deepEqual(removed.kind === "edits" ? Object.keys(removed.edits[0]) : [], ["path"]);

  // 清空端点覆盖同样以省略 value 表达。
  const cleared = buildConnectionEdit(mistralConnection, {
    ...createConnectionDraft(mistralConnection),
    baseURL: "",
    apiKey: "sk-replacement-1234",
  });
  assert.deepEqual(cleared, {
    kind: "edits",
    edits: [
      { path: ["providers", "openai", "mistral", "baseUrl"] },
      { path: ["providers", "openai", "mistral", "apiKey"], value: "sk-replacement-1234" },
    ],
  });

  // 新连接整体写入，凭据必填，端点覆盖使用文件字段名 `baseUrl`。
  const created = buildConnectionEdit(undefined, {
    family: "anthropic",
    name: "work",
    baseURL: "https://gateway.example/v1",
    apiKey: "sk-ant-1234",
    hasApiKey: false,
    models: [{ id: "claude-sonnet", contextWindow: "200000", maxOutputTokens: "" }],
  });
  assert.deepEqual(created, {
    kind: "edits",
    edits: [{
      path: ["providers", "anthropic", "work"],
      value: {
        apiKey: "sk-ant-1234",
        baseUrl: "https://gateway.example/v1",
        models: [{ id: "claude-sonnet", contextWindow: 200000 }],
      },
    }],
  });
  assert.deepEqual(buildConnectionEdit(undefined, {
    family: "anthropic", name: "work", baseURL: "", apiKey: "", hasApiKey: false, models: [],
  }), { kind: "invalid", message: "An API key is required for a new connection." });

  // 删除连接只用路径。
  const deleted = buildConnectionDeleteEdit(mistralConnection);
  assert.deepEqual(deleted, { path: ["providers", "openai", "mistral"] });
  assert.deepEqual(Object.keys(deleted), ["path"]);
});

test("a settings conflict reloads the file and the editor keeps the draft", async () => {
  const { saveSettingsEdits } = await import("../src/settings-draft");
  const { ProviderEditor } = await import("../src/components/SettingsPage");

  const reads: string[] = [];
  const outcome = await saveSettingsEdits({
    read: async () => {
      reads.push("read");
      return { ...settings, version: reloadedVersion, providers: [mistralConnection, geminiConnection] };
    },
    write: async () => ({ ok: false, error: "settings_conflict" }),
  }, settings, [{ path: ["providers", "openai", "mistral", "models", 0, "contextWindow"], value: 200000 }]);

  assert.equal(outcome.kind, "conflict");
  assert.equal(reads.length, 1);
  assert.equal(outcome.kind === "conflict" ? outcome.settings.version.sha256 : "", reloadedVersion.sha256);

  // 冲突重新加载后仍以草稿渲染表单，未提交的容量输入没有被文件内容覆盖。
  const html = await render(<ProviderEditor
    draft={{
      family: "openai",
      name: "mistral",
      baseURL: "https://api.mistral.ai/v1",
      apiKey: "",
      hasApiKey: true,
      models: [{ source: mistralConnection.models[0], id: "mistral-large-latest", contextWindow: "200000", maxOutputTokens: "8192" }],
    }}
    creating={false}
    title="Edit mistral"
    protocolLabel="OpenAI"
    requiresEndpoint={false}
    busy={false}
    conflict="The settings file changed outside this page."
    onChange={noop}
    onCancel={noop}
  />);
  assert.match(html, /role="alert"[^>]*>The settings file changed outside this page\./);
  assert.match(html, /value="200000"/);
  assert.match(html, /A key is saved\. Leave blank to keep it\./);
});

test("settings diagnostics are listed and block saving", async () => {
  const { ProviderEditorActions, SettingsDiagnostics } = await import("../src/components/SettingsPage");

  const diagnostics = [{ path: "providers.openai.mistral.models[0].contextWindow", message: "must be a positive safe integer" }] as const;
  const listed = await render(<SettingsDiagnostics
    title="settings.json reports 1 issue. Saving is disabled until they are fixed."
    diagnostics={diagnostics}
  />);
  assert.match(listed, /data-testid="settings-diagnostics"/);
  assert.match(listed, /providers\.openai\.mistral\.models\[0\]\.contextWindow/);
  assert.match(listed, /must be a positive safe integer/);
  assert.match(listed, /Saving is disabled until they are fixed\./);

  const actions = await render(<ProviderEditorActions
    creating={false}
    plan={{ kind: "edits", edits: [{ path: ["providers", "openai", "mistral", "models", 0, "contextWindow"], value: 1 }] }}
    busy={false}
    blocked
    missing={false}
    onSave={noop}
    onCancel={noop}
    onDelete={noop}
  />);
  assert.match(actions, /Saving is disabled until settings\.json has no issues\./);
  assert.match(actions, /data-testid="settings-save" disabled=""/);
});

test("saved provider connections can be tested only after endpoint and key edits are saved", async () => {
  const { ProviderEditorActions } = await import("../src/components/SettingsPage");
  const unchanged = await render(<ProviderEditorActions
    creating={false}
    plan={{ kind: "edits", edits: [] }}
    busy={false}
    blocked={false}
    missing={false}
    canTestConnection
    testingConnection={false}
    onTestConnection={noop}
    onSave={noop}
    onCancel={noop}
  />);
  assert.match(unchanged, /data-testid="settings-test-provider"/);
  assert.match(unchanged, /Test connection/);
  assert.doesNotMatch(unchanged, /data-testid="settings-test-provider" disabled=""/);

  const unsavedEndpoint = await render(<ProviderEditorActions
    creating={false}
    plan={{ kind: "edits", edits: [] }}
    busy={false}
    blocked={false}
    missing={false}
    canTestConnection={false}
    testConnectionNote="Save the endpoint and API key before testing this connection."
    testingConnection={false}
    onTestConnection={noop}
    onSave={noop}
    onCancel={noop}
  />);
  assert.match(unsavedEndpoint, /data-testid="settings-test-provider" disabled=""/);
  assert.match(unsavedEndpoint, /Save the endpoint and API key before testing this connection\./);

  const testing = await render(<ProviderEditorActions
    creating={false}
    plan={{ kind: "edits", edits: [] }}
    busy={false}
    blocked={false}
    missing={false}
    canTestConnection
    testingConnection
    onTestConnection={noop}
    onSave={noop}
    onCancel={noop}
  />);
  assert.match(testing, /data-testid="settings-test-provider" disabled=""/);
  assert.match(testing, /Testing…/);

  const success = await render(<ProviderEditorActions
    creating={false}
    plan={{ kind: "edits", edits: [] }}
    busy={false}
    blocked={false}
    missing={false}
    canTestConnection
    testingConnection={false}
    testConnectionResult={{ kind: "success", message: "Connection succeeded. Found 2 online models." }}
    onTestConnection={noop}
    onSave={noop}
    onCancel={noop}
  />);
  assert.match(success, /role="status"[^>]*data-testid="settings-test-provider-result"/);
  assert.match(success, /Connection succeeded\. Found 2 online models\./);

  const failure = await render(<ProviderEditorActions
    creating={false}
    plan={{ kind: "edits", edits: [] }}
    busy={false}
    blocked={false}
    missing={false}
    canTestConnection
    testingConnection={false}
    testConnectionResult={{ kind: "error", message: "The provider model catalog is unavailable. Retry when the connection recovers." }}
    onTestConnection={noop}
    onSave={noop}
    onCancel={noop}
  />);
  assert.match(failure, /role="alert"[^>]*data-testid="settings-test-provider-result"/);
  assert.match(failure, /The provider model catalog is unavailable/);
});

test("provider model discovery filters unusable models and prefills capacity", async () => {
  const { createDiscoveredModelDraft, isDiscoverableProviderModel } = await import("../src/settings-draft");

  assert.equal(isDiscoverableProviderModel({
    id: "chat", name: "Chat", contextWindowTokens: 262_144, isTextGeneration: true, supportsTools: true,
  }), true);
  assert.equal(isDiscoverableProviderModel({ id: "unknown", name: "Unknown" }), true);
  assert.equal(isDiscoverableProviderModel({ id: "embed", name: "Embed", isTextGeneration: false }), false);
  assert.equal(isDiscoverableProviderModel({ id: "no-tools", name: "No tools", supportsTools: false }), false);

  assert.deepEqual(createDiscoveredModelDraft({
    id: "chat", name: "Chat", contextWindowTokens: 262_144, maxOutputTokens: 32_000,
  }), {
    id: "chat", contextWindow: "262144", maxOutputTokens: "32000",
  });
  assert.deepEqual(createDiscoveredModelDraft({ id: "partial", name: "Partial" }), {
    id: "partial", contextWindow: "", maxOutputTokens: "",
  });
});

test("read-only sections point to editing settings.json directly", async () => {
  const { ContextSection, ExecutionSection, ModelsSection } = await import("../src/components/SettingsPage");

  const models = await render(<ModelsSection settings={settings} />);
  assert.match(models, /Edit <code>settings\.json<\/code> directly/);
  assert.match(models, /Default selection/);
  assert.match(models, /mistral-large-latest/);
  assert.match(models, /GEPA reflection/);
  assert.match(models, /gemini-2\.5-pro/);

  const context = await render(<ContextSection settings={settings} />);
  assert.match(context, /Edit <code>settings\.json<\/code> directly/);
  assert.match(context, /96000/);
  assert.match(context, /80%/);

  const execution = await render(<ExecutionSection settings={settings} />);
  assert.match(execution, /Edit <code>settings\.json<\/code> directly/);
  assert.match(execution, /sandboxed/);
  assert.match(execution, /\/Users\/dev\/project/);
  assert.doesNotMatch(execution, /type="submit"|Save changes/);
});

test("editing a preset connection shows the provider name and masks the saved key", async () => {
  const { ProviderEditor } = await import("../src/components/SettingsPage");
  const html = await render(<ProviderEditor
    draft={{ family: "openai-compatible", name: "main", baseURL: "https://api.mistral.ai/v1", apiKey: "", hasApiKey: true, models: [] }}
    creating={false}
    title="Add provider"
    presetName="Mistral AI"
    protocolLabel="OpenAI compatible"
    requiresEndpoint={false}
    presetEndpoint="https://api.mistral.ai/v1"
    busy={false}
    onChange={noop}
    onCancel={noop}
  />);
  assert.match(html, /class="settings-page-title">main</);
  assert.match(html, /settings-value">Mistral AI</);
  assert.match(html, /settings-value">OpenAI compatible</);
  assert.doesNotMatch(html, /Provider family/);
  assert.match(html, /aria-label="Edit main"/);
  assert.match(html, /placeholder="••••••••••••"/);
  assert.match(html, /A key is saved\. Leave blank to keep it\./);
});

test("editing a custom connection keeps its own name and key prompt", async () => {
  const { ProviderEditor } = await import("../src/components/SettingsPage");
  const html = await render(<ProviderEditor
    draft={{ family: "openai-compatible", name: "gateway", baseURL: "", apiKey: "", hasApiKey: false, models: [] }}
    creating={false}
    title="Add provider"
    protocolLabel="OpenAI compatible"
    requiresEndpoint={false}
    busy={false}
    onChange={noop}
    onCancel={noop}
  />);
  assert.match(html, /class="settings-page-title">gateway</);
  assert.match(html, /settings-value">OpenAI compatible</);
  assert.match(html, /placeholder="Enter your API key"/);
  assert.doesNotMatch(html, /••••/);
});


test("删除仍然被引用的连接前点名引用来源", async () => {
  const { deleteConnectionConfirmation } = await import("../src/components/SettingsPage");

  const unreferenced = deleteConnectionConfirmation([]);
  assert.match(unreferenced, /Goals that use it need another model selection on resume\./);
  assert.doesNotMatch(unreferenced, /still reference it/);

  const referenced = deleteConnectionConfirmation([
    "the default selection (selection)",
    "the GEPA reflection selection (gepa.reflection)",
  ]);
  assert.match(referenced, /the default selection \(selection\)/);
  assert.match(referenced, /the GEPA reflection selection \(gepa\.reflection\)/);
  assert.match(referenced, /Settings that still reference it:/);
});

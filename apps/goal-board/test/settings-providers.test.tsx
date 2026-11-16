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

test("providers are grouped by family with credential masks and no plaintext", async () => {
  const { ProvidersSection } = await import("../src/components/SettingsPage");
  const html = await render(<ProvidersSection connections={settings.providers} onAdd={noop} onEdit={noop} />);

  assert.match(html, /data-testid="settings-family-openai"/);
  assert.match(html, /data-testid="settings-family-google"/);
  assert.match(html, /data-testid="settings-connection-openai-mistral"/);
  assert.match(html, /mistral/);
  assert.match(html, /https:\/\/api\.mistral\.ai\/v1/);
  assert.match(html, /Provider default endpoint/);
  assert.match(html, /1 model/);
  assert.match(html, /0 models/);
  assert.match(html, /Credential saved/);
  assert.match(html, /sk-\.\.\.9f2c/);
  assert.match(html, /AIza\.\.\.77ab/);
  assert.match(html, /No credential saved\./);
  assert.match(html, /aria-label="Edit mistral"/);

  // 列表只呈现掩码，不携带任何明文凭据字段。
  assert.equal(html.includes("apiKey"), false);
  assert.equal(html.includes("sk-live-plaintext"), false);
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


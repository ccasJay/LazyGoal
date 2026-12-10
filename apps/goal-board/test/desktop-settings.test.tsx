import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";

(globalThis as typeof globalThis & { React: typeof React }).React = React;
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: { location: { hash: "", host: "localhost", protocol: "http:" } },
});

const noop = () => {};

async function render(element: React.ReactElement): Promise<string> {
  const { renderToStaticMarkup } = await import("react-dom/server");
  return renderToStaticMarkup(element);
}

test("设置面板保持显式的 AI 与显示分区，显示宽度是受控偏好", async () => {
  const { AppearanceSection, SettingsPage } = await import("../src/components/SettingsPage");
  const page = await render(<SettingsPage activityWidth="wide" onActivityWidthChange={noop} />);
  assert.match(page, /aria-label="Settings"/);
  assert.match(page, />AI<\/button>/);
  assert.match(page, />Appearance<\/button>/);
  assert.match(page, /role="status">Loading settings/);

  const appearance = await render(<AppearanceSection appearance={{ activityWidth: "wide", onActivityWidthChange: noop }} />);
  assert.match(appearance, /Activity width/);
  assert.match(appearance, /role="radiogroup"/);
  assert.match(appearance, /role="radio"[^>]*aria-checked="true"[^>]*value="wide"/);
  assert.match(appearance, /role="radio"[^>]*aria-checked="false"[^>]*value="standard"/);
  assert.doesNotMatch(appearance, /settings-save|Save changes/);
});

test("AI 总览说明本地凭据并提供显式编辑入口，但不显示凭据输入或提交按钮", async () => {
  const { AiSection } = await import("../src/components/SettingsPage");
  const html = await render(<AiSection connections={[{
    family: "openai-compatible", name: "local-fixture", hasApiKey: true, apiKeyMask: "masked-key",
    models: [{ id: "model", displayName: "Model" }],
  }]} presets={[]} onAdd={noop} onEdit={noop} />);
  assert.doesNotMatch(html, /settings\.json/);
  assert.match(html, /credentials saved on this device/);
  assert.match(html, /<strong>OpenAI compatible<\/strong>/);
  assert.match(html, /Connection: /);
  assert.match(html, /Add Provider/);
  assert.match(html, /aria-label="Set up connection local-fixture"/);
  assert.match(html, /Credential saved/);
  assert.doesNotMatch(html, /masked-key/);
  assert.doesNotMatch(html, /<input|type="submit"|settings-save|Save changes/);
});

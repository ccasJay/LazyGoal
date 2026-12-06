import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";

async function render(element: Parameters<typeof import("react-dom/server").renderToStaticMarkup>[0]): Promise<string> {
  const { renderToStaticMarkup } = await import("react-dom/server");
  return renderToStaticMarkup(element);
}

test("桌面设置面板指向手工配置的 settings.json 并保留显示偏好", async () => {
  const { DesktopSettingsPage } = await import("../src/components/SettingsPage");
  const html = await render(createElement(DesktopSettingsPage, {
    activityWidth: "wide",
    onActivityWidthChange: () => {},
  }));

  assert.match(html, /Desktop configuration/);
  assert.match(html, /settings\.json/);
  assert.match(html, /LAZYGOAL_HOME/);
  assert.match(html, /default model/i);
  assert.match(html, /Appearance/);
  assert.match(html, /Activity width/);
  assert.match(html, /value="wide"|aria-checked="true"/);
});

test("桌面设置面板不提供应用内的 Provider 或模型编辑入口", async () => {
  const { DesktopSettingsPage } = await import("../src/components/SettingsPage");
  const html = await render(createElement(DesktopSettingsPage, {
    activityWidth: "standard",
    onActivityWidthChange: () => {},
  }));

  assert.doesNotMatch(html, /Save changes/);
  assert.doesNotMatch(html, /Search settings/);
  assert.doesNotMatch(html, /data-testid="settings-save"/);
});

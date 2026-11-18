import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as any).React = React;

if (typeof globalThis.window === "undefined") {
  (globalThis as any).window = {
    location: { hash: "", host: "localhost", protocol: "http:" },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
  };
}

async function renderIndicator(busy = false): Promise<string> {
  const { SupervisorIndicator } = await import("../src/components/MessageComposer");
  return renderToStaticMarkup(React.createElement(SupervisorIndicator, {
    busy,
    onRelease: () => undefined,
  }));
}

test("supervisor 标识暴露可见标签与卸任按钮", async () => {
  const html = await renderIndicator();
  assert.match(html, /Supervisor/);
  assert.match(html, /aria-label="Release supervisor"/);
  assert.doesNotMatch(html, /class="[^"]*supervisor-release[^"]*"[^>]*disabled/);
});

test("命令进行中时卸任按钮禁用", async () => {
  const html = await renderIndicator(true);
  assert.match(html, /class="[^"]*supervisor-release[^"]*"[^>]*disabled/);
});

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

async function renderIndicator(runStatus = "completed", busy = false): Promise<string> {
  const { SupervisorIndicator } = await import("../src/components/MessageComposer");
  return renderToStaticMarkup(React.createElement(SupervisorIndicator, {
    busy,
    runStatus: runStatus as never,
    onRelease: () => undefined,
  }));
}

test("Run 结束后 supervisor 标识暴露可见标签与可用卸任按钮", async () => {
  const html = await renderIndicator("completed");
  assert.match(html, /Supervisor/);
  assert.match(html, /aria-label="Release supervisor"/);
  assert.doesNotMatch(html, /class="[^"]*supervisor-release[^"]*"[^>]*disabled/);
});

test("命令进行中时卸任按钮禁用", async () => {
  const html = await renderIndicator("completed", true);
  assert.match(html, /class="[^"]*supervisor-release[^"]*"[^>]*disabled/);
});

test("Run 运行或等待时保留控件位置并说明何时可以卸任", async () => {
  for (const runStatus of ["running", "waiting"] as const) {
    const html = await renderIndicator(runStatus);
    assert.match(html, /aria-label="Release supervisor"/, runStatus);
    assert.match(html, /class="[^"]*supervisor-release[^"]*"[^>]*disabled/, runStatus);
    assert.match(html, /title="Supervisor can be released before the Run starts or after it ends"/, runStatus);
  }
});

test("Run 尚未开始时可以卸任", async () => {
  const html = await renderIndicator("created");
  assert.doesNotMatch(html, /class="[^"]*supervisor-release[^"]*"[^>]*disabled/);
});

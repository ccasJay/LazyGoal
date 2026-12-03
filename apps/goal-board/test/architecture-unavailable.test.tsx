import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as any).React = React;

if (typeof globalThis.window === "undefined") {
  (globalThis as any).window = {
    location: { hash: "", host: "localhost", protocol: "http:" },
    setTimeout,
    clearTimeout,
  };
}

const { ArchitectureUnavailable } = await import("../src/archviewer/ArchitecturePage");

test("执行目录缺失的不可用态显示原位置与返回会话入口", () => {
  const html = renderToStaticMarkup(React.createElement(ArchitectureUnavailable, {
    explanation: "The execution directory for this Goal is missing. Restore it to read its architecture.",
    path: "/Users/me/worktrees/goal-1",
    onViewConversation: () => {},
  }));

  assert.match(html, /Architecture unavailable/);
  assert.match(html, /The execution directory for this Goal is missing\./);
  assert.match(html, /<code class="architecture-source-path">\/Users\/me\/worktrees\/goal-1<\/code>/);
  assert.match(html, /View conversation/);
  assert.doesNotMatch(html, /Retry/, "恢复目录不能靠重试，因此不提供重试入口");
  assert.equal((html.match(/<button/g) ?? []).length, 1, "不可用态只提供返回会话一个操作");
});

test("没有记录原位置时不渲染路径，仍可返回会话", () => {
  const html = renderToStaticMarkup(React.createElement(ArchitectureUnavailable, {
    explanation: "This Goal has no execution directory yet.",
    onViewConversation: () => {},
  }));

  assert.doesNotMatch(html, /architecture-source-path/);
  assert.match(html, /View conversation/);
  assert.doesNotMatch(html, /Retry/);
});

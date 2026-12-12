import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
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

async function render(content: string): Promise<string> {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { AssistantMarkdown } = await import("../src/components/AssistantMarkdown");
  return renderToStaticMarkup(React.createElement(AssistantMarkdown, { content }));
}

test("GFM 表格与列表保留语义，表格在自身区域横向滚动", async () => {
  const html = await render("| 名称 | 值 |\n| --- | --- |\n| a | 1 |\n\n- 第一项\n- 第二项");

  assert.match(html, /<table[^>]*>/);
  assert.match(html, /markdown-table-scroll/);
  assert.match(html, /<li>第一项<\/li>/);
  assert.match(html, /<th>名称<\/th>/);
});

test("代码围栏保持代码语义，不改写源文本", async () => {
  const html = await render("```ts\nconst value = 1 < 2;\n```");

  assert.match(html, /<code/);
  assert.match(html, /const value = 1 &lt; 2;/);
});

test("未闭合格式与转义按原样呈现，不补改源文本", async () => {
  const unclosed = await render("```ts\nconst value = 1;");
  assert.match(unclosed, /const value = 1;/);

  const escaped = await render("5 \\* 6 与 emoji 😀 保持");
  assert.match(escaped, /5 \* 6/);
  assert.match(escaped, /😀/);
});

test("原始 HTML 与脚本不执行，也不进入 DOM", async () => {
  const html = await render("正文开始\n\n<script>window.__executed = true;</script>\n\n<div onclick=\"boom()\">注入</div>\n\n正文结束");

  assert.equal(html.includes("<script"), false);
  assert.equal(html.includes("__executed"), false, "脚本内容整体被丢弃，不进入公开界面");
  assert.equal(html.includes("<div"), false, "原始 HTML 标签不被渲染");
  assert.equal(html.includes("注入"), false, "原始 HTML 块的内容也不进入公开界面");
  assert.match(html, /正文开始/);
  assert.match(html, /正文结束/);
});

test("模型提供的图片与嵌入降级为链接，不产生自动网络请求", async () => {
  const html = await render("![说明](https://example.invalid/tracker.png)\n\n<iframe src=\"https://example.invalid/embed\"></iframe>");

  assert.equal(html.includes("<img"), false);
  assert.equal(html.includes("<iframe"), false);
  assert.match(html, /https:\/\/example\.invalid\/tracker\.png/);
});

test("外链在新窗口打开并带安全关系", async () => {
  const html = await render("[外部链接](https://example.invalid/path)");

  assert.match(html, /target="_blank"/);
  assert.match(html, /rel="noopener noreferrer"/);
});

test("文件 Markdown 保留结构与文字，仅明确的 HTTP(S) 链接可打开", async () => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { FileMarkdown } = await import("../src/components/AssistantMarkdown");
  const content = [
    "# 项目说明", "", "**说明**和 [站外文档](https://example.invalid/guide)。", "",
    "- 第一步", "", "```ts", "const n = 1;", "```", "",
    "| 项目 | 状态 |", "| --- | --- |", "| 板子 | 就绪 |", "",
    "![图示](https://example.invalid/illustration.png)", "",
    "[相对文件](../notes.md) [页内锚点](#start) [协议相对](//example.invalid/guide) [本机文件](file:///guide.md) [空地址]()",
    "", "<div>原始 HTML 内容</div>",
  ].join("\n");
  const html = renderToStaticMarkup(React.createElement(FileMarkdown, { content }));
  assert.match(html, /<h1>项目说明<\/h1>/);
  assert.match(html, /<strong>说明<\/strong>/);
  assert.match(html, /<li>第一步<\/li>/);
  assert.match(html, /<pre><code[^>]*>const n = 1;/);
  assert.match(html, /<table[^>]*>/);
  assert.deepEqual(html.match(/<a\b[^>]*>/g), ['<a href="https://example.invalid/guide" target="_blank" rel="noopener noreferrer">']);
  for (const label of ["图示", "相对文件", "页内锚点", "协议相对", "本机文件", "空地址"]) assert.ok(html.includes(`<span>${label}</span>`));
  assert.doesNotMatch(html, /<img\b|illustration\.png|原始 HTML 内容/);
});

test("半截链接与未闭合围栏可以暂时重排，但不丢失已到达的正文", async () => {
  const html = await render("正文开始 [未完成链接](https://example.invalid/");

  assert.match(html, /正文开始/);
  assert.match(html, /example\.invalid/);
});

test("Markdown 正文列表恢复符号与编号样式而不影响非正文列表", async () => {
  const html = await render("- 一级\n  - 二级\n    - 三级\n\n1. 第一步\n2. 第二步\n\n- [ ] 待办");
  assert.match(html, /<ul>[\s\S]*<ul>[\s\S]*<ul>/);
  assert.match(html, /<ol>[\s\S]*<li>第一步<\/li>/);
  assert.match(html, /class="contains-task-list"/);

  const style = await readFile(join(import.meta.dirname, "..", "src", "style.css"), "utf8");
  assert.match(style, /\.markdown-body ul(?::not\(\.contains-task-list\))?\s*\{[^}]*list-style-type:\s*disc/);
  assert.match(style, /\.markdown-body ul ul(?::not\(\.contains-task-list\))?\s*\{[^}]*list-style-type:\s*circle/);
  assert.match(style, /\.markdown-body ul ul ul(?::not\(\.contains-task-list\))?\s*\{[^}]*list-style-type:\s*square/);
  assert.match(style, /\.markdown-body ol\s*\{[^}]*list-style-type:\s*decimal/);
  assert.doesNotMatch(style, /\.timeline-activity-member-think\s+ul/);
  assert.doesNotMatch(style, /\.timeline-activity-member-think\s+ol/);
  for (const nonProseList of [".timeline-activity-members", ".exemption-list", ".spec-draft-list", ".plan-list"]) {
    assert.match(style, new RegExp(`${nonProseList.replace(".", "\\.")}\\s*\\{[^}]*list-style:\\s*none`));
  }
});

test("宽 Markdown 表格保留横向滚动并避免表头单字折行与代码标识符词中截断", async () => {
  const style = await readFile(join(import.meta.dirname, "..", "src", "style.css"), "utf8");
  const tableRule = style.match(/\.markdown-table-scroll\s+table\s*\{([^}]*)\}/);
  assert.ok(tableRule, ".markdown-table-scroll table rule required");
  assert.match(tableRule![1]!, /max-width:\s*none/);
  const thRule = style.match(/\.markdown-table-scroll\s+th\s*\{([^}]*)\}/);
  assert.ok(thRule, ".markdown-table-scroll th rule required");
  assert.match(thRule![1]!, /white-space:\s*nowrap/);
  const codeRule = style.match(/\.markdown-table-scroll\s+td\s+code\s*\{([^}]*)\}/);
  assert.ok(codeRule, ".markdown-table-scroll td code rule required");
  assert.match(codeRule![1]!, /white-space:\s*nowrap/);
});

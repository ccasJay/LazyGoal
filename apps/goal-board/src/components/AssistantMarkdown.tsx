import { Table } from "./ui/table";
import React, { memo } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

const markdownTable: NonNullable<Components["table"]> = ({ children }) => (
  <div className="markdown-table-scroll"><Table>{children}</Table></div>
);

const assistantComponents: Components = {
  table: markdownTable,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
  img: ({ src, alt }) => src
    ? <a href={src} target="_blank" rel="noopener noreferrer">{alt || "Image"}</a>
    : <span>{alt || "Image"}</span>,
};

function fileWebAddress(href: string | undefined): string | undefined {
  if (!href || !/^https?:\/\//iu.test(href)) return undefined;
  try {
    const url = new URL(href);
    if (!url.username && !url.password) return url.href;
  } catch { /* 无法解析时仅保留链接文字。 */ }
}

const fileComponents: Components = {
  table: markdownTable,
  a: ({ href, children }) => {
    const url = fileWebAddress(href);
    return url ? <a href={url} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>;
  },
  img: ({ alt }) => <span>{alt || "Image"}</span>,
};

function renderMarkdown(content: string, components: Components) {
  return <Markdown remarkPlugins={[remarkGfm]} skipHtml components={components}>{content}</Markdown>;
}

/**
 * 助手回复及显式 Think 输出的安全 Markdown 渲染边界。
 *
 * @remarks
 * 按内容字符串浅比较以跳过重复解析；只呈现 GFM Markdown，外链新窗口打开，
 * 图片降级为链接，不渲染原始 HTML。
 */
export const AssistantMarkdown = memo(function AssistantMarkdown({ content }: { content: string }) {
  return renderMarkdown(content, assistantComponents);
});

/** 当前文件的只读 GFM。图片只显示替代文字；只在用户点击时打开明确的 HTTP(S) 链接。 */
export const FileMarkdown = memo(function FileMarkdown({ content }: { content: string }) {
  return renderMarkdown(content, fileComponents);
});

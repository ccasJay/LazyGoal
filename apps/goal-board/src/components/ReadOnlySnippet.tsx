import { highlightTree, tagHighlighter, tags } from "@lezer/highlight";
import { Check, Copy } from "lucide-react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "./ui/button";

const highlight = tagHighlighter([
  { tag: [tags.keyword, tags.number, tags.bool, tags.propertyName, tags.tagName], class: "snippet-token-accent" },
  { tag: tags.string, class: "snippet-token-string" },
  { tag: tags.comment, class: "snippet-token-comment" },
  { tag: [tags.function(tags.variableName), tags.typeName], class: "snippet-token-name" },
]);

const highlightLimit = 32_000;

async function highlightSnippet(text: string, path: string): Promise<ReactNode> {
  const { languageFor } = await import("../files/file-code-language");
  const support = await languageFor(path);
  if (!("language" in support)) return text;
  const parts: ReactNode[] = [];
  let end = 0;
  highlightTree(support.language.parser.parse(text), highlight, (from, to, className) => {
    if (from > end) parts.push(text.slice(end, from));
    parts.push(<span key={from} className={className}>{text.slice(from, to)}</span>);
    end = to;
  });
  if (end < text.length) parts.push(text.slice(end));
  return parts;
}

/**
 * 只呈现调用方已经取得的文本，不挂载编辑器或读取文件。
 * 可选行号和定位行来自原记录，与可选取正文分开；复制保留传入文本的换行和空白。
 * 只为有语法提示的短片段按需加载高亮，大段或未知语言仍完整显示为纯文本。
 */
export function ReadOnlySnippet({ text, label, syntaxPath, lineRange }: {
  readonly text: string;
  readonly label: string;
  readonly syntaxPath?: string;
  readonly lineRange?: { readonly start: number; readonly count: number; readonly marked?: number };
}) {
  const [rendered, setRendered] = useState<{ text: string; path: string; content: ReactNode }>();
  const [copied, setCopied] = useState<{ text: string; status: "copied" | "failed" }>();
  useEffect(() => {
    if (!syntaxPath || !text || text.length > highlightLimit) return;
    let active = true;
    void highlightSnippet(text, syntaxPath).then(content => {
      if (active) setRendered({ text, path: syntaxPath, content });
    }).catch(() => { /* 语法加载失败不影响原文阅读。 */ });
    return () => { active = false; };
  }, [syntaxPath, text]);

  const status = copied?.text === text ? copied.status : undefined;
  const copyLabel = `Copy ${label.toLowerCase()}`;
  const mark = lineRange?.marked;
  const markerOffset = lineRange && mark !== undefined && mark >= lineRange.start && mark < lineRange.start + lineRange.count
    ? { "--snippet-mark-offset": mark - lineRange.start } as CSSProperties : undefined;
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied({ text, status: "copied" });
    } catch {
      setCopied({ text, status: "failed" });
    }
  }

  return <div className="readonly-snippet" data-numbered={lineRange !== undefined}>
    {text && <div className="snippet-toolbar">
      <span className="snippet-status" role="status">{status === "copied" ? "Copied" : status === "failed" ? "Copy failed" : ""}</span>
      <Button size="icon" variant="ghost" className="snippet-copy" type="button" onClick={() => void copy()}
        aria-label={copyLabel} title={copyLabel}>
        {status === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      </Button>
    </div>}
    <div className="snippet-scroll">
      {lineRange && <div className="snippet-gutter" aria-hidden="true">
        {Array.from({ length: lineRange.count }, (_, index) => {
          const line = lineRange.start + index;
          return <span key={line} data-marked={line === mark ? true : undefined}>{line}</span>;
        })}
      </div>}
      <pre className="snippet-text" aria-label={label} data-selection-content tabIndex={0}
        data-marked={markerOffset !== undefined ? true : undefined} style={markerOffset}>
        <code>{rendered && rendered.path === syntaxPath && rendered.text === text ? rendered.content : text}</code>
      </pre>
    </div>
  </div>;
}

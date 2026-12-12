import { HighlightStyle } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { fileExtension, isMarkdownPath } from "./files-state";

export const syntaxColors = HighlightStyle.define([
  { tag: tags.keyword, color: "var(--accent-ink)" }, { tag: tags.string, color: "var(--success)" },
  { tag: tags.comment, color: "var(--muted)", fontStyle: "italic" },
  { tag: [tags.number, tags.bool], color: "var(--accent-ink)" },
  { tag: [tags.function(tags.variableName), tags.typeName], fontWeight: "600" },
  { tag: [tags.tagName, tags.propertyName], color: "var(--accent-ink)" },
  { tag: tags.heading, color: "var(--accent-ink)", fontWeight: "600" },
  { tag: tags.strong, fontWeight: "600" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: tags.link, color: "var(--accent-ink)", textDecoration: "underline" },
  { tag: [tags.url, tags.processingInstruction], color: "var(--muted)" },
  { tag: [tags.monospace, tags.labelName], color: "var(--success)" },
]);

export async function languageFor(path: string) {
  const extension = fileExtension(path);
  if (["js", "jsx", "mjs", "cjs", "ts", "tsx", "mts", "cts"].includes(extension)) {
    const { javascript } = await import("@codemirror/lang-javascript");
    return javascript({ typescript: ["ts", "tsx", "mts", "cts"].includes(extension), jsx: extension.endsWith("x") });
  }
  if (extension === "json") return (await import("@codemirror/lang-json")).json();
  if (isMarkdownPath(path)) {
    const { markdown, markdownLanguage } = await import("@codemirror/lang-markdown");
    return markdown({ base: markdownLanguage });
  }
  if (extension === "py") return (await import("@codemirror/lang-python")).python();
  if (extension === "rs") return (await import("@codemirror/lang-rust")).rust();
  if (extension === "go") return (await import("@codemirror/lang-go")).go();
  if (extension === "html" || extension === "htm") return (await import("@codemirror/lang-html")).html();
  if (extension === "css") return (await import("@codemirror/lang-css")).css();
  if (extension === "yaml" || extension === "yml") return (await import("@codemirror/lang-yaml")).yaml();
  return [];
}

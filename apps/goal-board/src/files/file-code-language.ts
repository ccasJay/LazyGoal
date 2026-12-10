import { HighlightStyle } from "@codemirror/language";
import { tags } from "@lezer/highlight";

export const syntaxColors = HighlightStyle.define([
  { tag: tags.keyword, color: "var(--accent-ink)" }, { tag: tags.string, color: "var(--success)" },
  { tag: tags.comment, color: "var(--muted)", fontStyle: "italic" },
  { tag: [tags.number, tags.bool], color: "var(--accent-ink)" },
  { tag: [tags.function(tags.variableName), tags.typeName], fontWeight: "600" },
]);

export async function languageFor(path: string) {
  const extension = path.split(".").at(-1)?.toLowerCase();
  if (extension && ["js", "jsx", "mjs", "cjs", "ts", "tsx", "mts", "cts"].includes(extension)) {
    const { javascript } = await import("@codemirror/lang-javascript");
    return javascript({ typescript: ["ts", "tsx", "mts", "cts"].includes(extension), jsx: extension.endsWith("x") });
  }
  if (extension === "json") return (await import("@codemirror/lang-json")).json();
  if (extension === "md") return (await import("@codemirror/lang-markdown")).markdown();
  if (extension === "py") return (await import("@codemirror/lang-python")).python();
  if (extension === "rs") return (await import("@codemirror/lang-rust")).rust();
  return [];
}

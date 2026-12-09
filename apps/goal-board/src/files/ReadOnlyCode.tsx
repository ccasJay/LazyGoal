import { useLayoutEffect, useRef } from "react";
import { Compartment, EditorState, StateEffect } from "@codemirror/state";
import { Decoration, EditorView, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap } from "@codemirror/commands";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { Search } from "lucide-react";
import { DockButton } from "../components/DockChrome";
import { sourceLineNumber } from "./files-state";

const syntaxColors = HighlightStyle.define([
  { tag: tags.keyword, color: "var(--accent-ink)" }, { tag: tags.string, color: "var(--success)" },
  { tag: tags.comment, color: "var(--muted)", fontStyle: "italic" },
  { tag: [tags.number, tags.bool], color: "var(--accent-ink)" },
  { tag: [tags.function(tags.variableName), tags.typeName], fontWeight: "600" },
]);

async function languageFor(path: string) {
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

export default function ReadOnlyCode({ text, path, label, firstLine = 1, lastRecordedLine, locate, focus = false }: {
  text: string; path: string; label: string; firstLine?: number; lastRecordedLine?: number; locate?: number; focus?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  useLayoutEffect(() => {
    if (!host.current) return;
    const language = new Compartment();
    const state = EditorState.create({ doc: text, extensions: [
      EditorState.readOnly.of(true), EditorView.editable.of(false),
      EditorView.contentAttributes.of({ tabindex: "0", role: "textbox", "aria-multiline": "true",
        "aria-readonly": "true", "aria-label": label, spellcheck: "false" }),
      lineNumbers({ formatNumber: number => sourceLineNumber(number, firstLine, lastRecordedLine) }),
      search({ top: true }), keymap.of([...searchKeymap, ...defaultKeymap]), language.of([]),
      syntaxHighlighting(syntaxColors),
    ] });
    const view = new EditorView({ state, parent: host.current });
    editor.current = view;
    const relative = locate === undefined ? 0 : locate - firstLine + 1;
    if (relative >= 1 && relative <= state.doc.lines) {
      const line = state.doc.line(relative);
      view.dispatch({ selection: { anchor: line.from }, effects: [
        EditorView.scrollIntoView(line.from, { y: "center" }),
        StateEffect.appendConfig.of(EditorView.decorations.of(
          Decoration.set([Decoration.line({ class: "files-located-line" }).range(line.from)]))),
      ] });
    }
    if (focus) view.focus();
    void languageFor(path).then(extension => {
      if (editor.current === view) view.dispatch({ effects: language.reconfigure(extension) });
    }).catch(() => { /* 无语言块仍可按纯文本阅读。 */ });
    return () => { editor.current = null; view.destroy(); };
  }, [text, path, label, firstLine, lastRecordedLine, locate, focus]);
  return <div className="files-code-view">
    <DockButton className="files-find" label="Find in file" onClick={() => { if (editor.current) openSearchPanel(editor.current); }}><Search aria-hidden="true" /></DockButton>
    <div className="files-code-host" ref={host} />
  </div>;
}

import { useLayoutEffect, useRef, useState } from "react";
import { Compartment, EditorState, StateEffect } from "@codemirror/state";
import { Decoration, EditorView, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyField, historyKeymap } from "@codemirror/commands";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { Search } from "lucide-react";
import { DockButton } from "../components/DockChrome";
import type { FileDraftView } from "./file-editor-drafts";
import { sourceLineNumber } from "./files-state";

const historyFields = { history: historyField };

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

/** 历史和带签名源码不传 onEdit；可写视图只更新窗口内草稿。 */
export default function FileCode({ text, path, label, firstLine = 1, lastRecordedLine, locate, focus = false, onEdit, onSave, draftView }: {
  text: string; path: string; label: string; firstLine?: number; lastRecordedLine?: number; locate?: number; focus?: boolean;
  onEdit?: (text: string) => void; onSave?: () => void;
  draftView?: { read: () => FileDraftView | undefined; remember: (text: string, view: FileDraftView) => void };
}) {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const change = useRef(onEdit);
  const save = useRef(onSave);
  useLayoutEffect(() => { change.current = onEdit; save.current = onSave; }, [onEdit, onSave]);
  const editable = onEdit !== undefined;
  // 草稿随键变化重渲染，不用每个新值重建编辑器、光标和撤销栈。
  const [openingText] = useState(text);
  const doc = editable ? openingText : text;
  useLayoutEffect(() => {
    if (!host.current) return;
    const language = new Compartment();
    const snapshot = draftView?.read();
    const extensions = [
      EditorState.readOnly.of(!editable), EditorView.editable.of(editable),
      EditorView.contentAttributes.of({ tabindex: "0", role: "textbox", "aria-multiline": "true",
        "aria-readonly": editable ? "false" : "true", "aria-label": label, spellcheck: "false" }),
      lineNumbers({ formatNumber: number => sourceLineNumber(number, firstLine, lastRecordedLine) }),
      search({ top: true }), keymap.of([...searchKeymap, ...(editable ? historyKeymap : []), ...defaultKeymap]), language.of([]),
      syntaxHighlighting(syntaxColors),
      ...(editable ? [keymap.of([{ key: "Mod-s", run: view => {
        if (!view.composing) save.current?.();
        return true;
      } }]),
        history(), EditorView.updateListener.of(update => {
        if (update.docChanged) change.current?.(update.state.doc.toString());
      })] : []),
    ];
    const state = snapshot === undefined ? EditorState.create({ doc, extensions })
      : EditorState.fromJSON(snapshot.state, { extensions }, historyFields);
    const view = new EditorView({ state, parent: host.current, scrollTo: snapshot?.scroll });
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
    if (focus && snapshot === undefined && view.contentDOM.getClientRects().length && !host.current.closest("[inert]")) view.focus();
    void languageFor(path).then(extension => {
      if (editor.current === view) view.dispatch({ effects: language.reconfigure(extension) });
    }).catch(() => { /* 无语言块仍可按纯文本阅读。 */ });
    return () => {
      draftView?.remember(view.state.doc.toString(), { state: view.state.toJSON(historyFields), scroll: view.scrollSnapshot() });
      editor.current = null;
      view.destroy();
    };
  }, [doc, editable, path, label, firstLine, lastRecordedLine, locate, focus, draftView]);
  return <div className="files-code-view">
    <DockButton className="files-find" label="Find in file" onClick={() => { if (editor.current) openSearchPanel(editor.current); }}><Search aria-hidden="true" /></DockButton>
    <div className="files-code-host" ref={host} />
  </div>;
}

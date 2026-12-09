import { useLayoutEffect, useMemo, useRef } from "react";
import { Annotation, Compartment, EditorState, Transaction } from "@codemirror/state";
import { Decoration, drawSelection, EditorView, keymap, lineNumbers } from "@codemirror/view";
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

const fromSource = Annotation.define<boolean>();

function editMode(editable: boolean, save: () => void) {
  return [
    EditorState.readOnly.of(!editable),
    EditorView.editable.of(editable),
    EditorView.contentAttributes.of({ "aria-readonly": editable ? "false" : "true" }),
    ...(editable ? [keymap.of([
      { key: "Mod-s", run: view => { if (!view.compositionStarted) save(); return true; } },
      ...historyKeymap,
    ])] : []),
  ];
}

/** 读取和编辑共用可选取的 CodeMirror；只有提供明确编辑回调的当前文件能改文档。 */
export default function FileCode({ text, path, label, firstLine = 1, lastRecordedLine, locate, onEdit, onSave, draftView }: {
  text: string; path: string; label: string; firstLine?: number; lastRecordedLine?: number; locate?: number;
  onEdit?: (text: string) => void; onSave?: () => void;
  draftView?: { read: () => FileDraftView | undefined; remember: (text: string, view: FileDraftView) => void };
}) {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const restored = useRef(false);
  const latest = useRef({ text, onEdit, onSave, draftView });
  useLayoutEffect(() => { latest.current = { text, onEdit, onSave, draftView }; }, [text, onEdit, onSave, draftView]);
  const mode = useMemo(() => new Compartment(), []);
  const lineMarker = useMemo(() => new Compartment(), []);
  const editable = onEdit !== undefined;

  useLayoutEffect(() => {
    if (!host.current) return;
    const props = latest.current;
    const language = new Compartment();
    const stateConfig = {
      extensions: [
        mode.of(editMode(props.onEdit !== undefined, () => latest.current.onSave?.())),
        EditorView.contentAttributes.of({ tabindex: "0", role: "textbox", "aria-multiline": "true", "aria-label": label, spellcheck: "false" }),
        EditorState.changeFilter.of(transaction => !transaction.startState.readOnly || !transaction.docChanged),
        lineNumbers({ formatNumber: number => sourceLineNumber(number, firstLine, lastRecordedLine) }),
        drawSelection(), history(), search({ top: true }), keymap.of([...searchKeymap, ...defaultKeymap]),
        language.of([]), lineMarker.of([]), syntaxHighlighting(syntaxColors),
        EditorView.updateListener.of(update => {
          if (update.docChanged && !update.transactions.some(transaction => transaction.annotation(fromSource))) {
            latest.current.onEdit?.(update.state.doc.toString());
          }
        }),
      ],
    };
    const snapshot = props.draftView?.read();
    restored.current = snapshot !== undefined;
    const state = snapshot === undefined ? EditorState.create({ doc: props.text, ...stateConfig })
      : EditorState.fromJSON(snapshot.state, stateConfig, historyFields);
    const view = new EditorView({ state, parent: host.current, scrollTo: snapshot?.scroll });
    editor.current = view;
    void languageFor(path).then(extension => {
      if (editor.current === view) view.dispatch({ effects: language.reconfigure(extension) });
    }).catch(() => { /* 无语言块仍可按纯文本阅读。 */ });
    return () => {
      latest.current.draftView?.remember(view.state.doc.toString(), { state: view.state.toJSON(historyFields), scroll: view.scrollSnapshot() });
      editor.current = null;
      view.destroy();
    };
  }, [path, label, firstLine, lastRecordedLine, mode, lineMarker]);

  useLayoutEffect(() => {
    const view = editor.current;
    if (!view) return;
    if (view.state.readOnly === editable) view.dispatch({ effects: mode.reconfigure(editMode(editable, () => latest.current.onSave?.())) });
    const content = text.replace(/\r\n?/gu, "\n");
    if (view.state.doc.toString() !== content) {
      const { anchor, head } = view.state.selection.main;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: content },
        selection: { anchor: Math.min(anchor, content.length), head: Math.min(head, content.length) },
        annotations: [fromSource.of(true), Transaction.addToHistory.of(false)],
        filter: false,
      });
    }
  }, [editable, text, mode]);

  useLayoutEffect(() => {
    const view = editor.current;
    if (!view) return;
    if (restored.current) { restored.current = false; return; }
    const relative = locate === undefined ? 0 : locate - firstLine + 1;
    if (relative < 1 || relative > view.state.doc.lines) {
      view.dispatch({ effects: lineMarker.reconfigure([]) });
      return;
    }
    const line = view.state.doc.line(relative);
    view.dispatch({ selection: { anchor: line.from }, effects: [
      EditorView.scrollIntoView(line.from, { y: "center" }),
      lineMarker.reconfigure(EditorView.decorations.of(Decoration.set([Decoration.line({ class: "files-located-line" }).range(line.from)]))),
    ] });
  }, [path, label, firstLine, lastRecordedLine, locate, lineMarker]);
  return <div className="files-code-view">
    <DockButton className="files-find" label="Find in file" onClick={() => { if (editor.current) openSearchPanel(editor.current); }}><Search aria-hidden="true" /></DockButton>
    <div className="files-code-host" ref={host} />
  </div>;
}

import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type Ref } from "react";
import type { SelectedCode } from "../text-attachments";
import { Annotation, Compartment, EditorSelection, EditorState, Transaction } from "@codemirror/state";
import { Decoration, drawSelection, EditorView, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history } from "@codemirror/commands";
import { syntaxHighlighting } from "@codemirror/language";
import { openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { Search } from "lucide-react";
import { DockButton } from "../components/DockChrome";
import { fileCodeEditMode, fileCodeNavigation, fileCodeSnapshotFields } from "./file-code-ergonomics";
import { languageFor, syntaxColors } from "./file-code-language";
import type { FileDraftView } from "./file-editor-drafts";
import { sourceLineNumber } from "./files-state";
import { createFileSearchPanel } from "./file-search-panel";

const fromSource = Annotation.define<boolean>();

/** 读取和编辑共用可选取的 CodeMirror；只有提供明确编辑回调的当前文件能改文档。 */
export default function FileCode({ text, path, label, firstLine = 1, lastRecordedLine, locate, onEdit, onSave, draftView, searchControl, selectionControl }: {
  text: string; path: string; label: string; firstLine?: number; lastRecordedLine?: number; locate?: number;
  onEdit?: (text: string) => void; onSave?: () => void;
  searchControl?: Ref<() => void>;
  selectionControl?: Ref<() => SelectedCode | undefined>;
  draftView?: { read: () => FileDraftView | undefined; remember: (text: string, view: FileDraftView) => void };
}) {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const restored = useRef(false);
  const showSearch = () => { if (editor.current) openSearchPanel(editor.current); };
  useImperativeHandle(searchControl, () => showSearch, []);
  useImperativeHandle(selectionControl, () => () => {
    const state = editor.current?.state;
    if (!state || state.selection.main.empty) return;
    const { from, to } = state.selection.main;
    return { text: state.doc.sliceString(from, to), startLine: state.doc.lineAt(from).number,
      endLine: state.doc.lineAt(to - 1).number };
  }, []);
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
        mode.of(fileCodeEditMode(props.onEdit !== undefined, () => latest.current.onSave?.())),
        EditorView.contentAttributes.of({ tabindex: "0", role: "textbox", "aria-multiline": "true", "aria-label": label, "data-selection-native": "", spellcheck: "false" }),
        lineNumbers({ formatNumber: number => sourceLineNumber(number, firstLine, lastRecordedLine) }),
        fileCodeNavigation,
        drawSelection(), history(), search({ top: true, createPanel: createFileSearchPanel }), keymap.of([...searchKeymap, ...defaultKeymap]),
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
      : EditorState.fromJSON(snapshot.state, stateConfig, fileCodeSnapshotFields);
    const view = new EditorView({ state, parent: host.current, scrollTo: snapshot?.scroll });
    editor.current = view;
    void languageFor(path).then(extension => {
      if (editor.current === view) view.dispatch({ effects: language.reconfigure(extension) });
    }).catch(() => { /* 无语言块仍可按纯文本阅读。 */ });
    return () => {
      latest.current.draftView?.remember(view.state.doc.toString(), { state: view.state.toJSON(fileCodeSnapshotFields), scroll: view.scrollSnapshot() });
      editor.current = null;
      view.destroy();
    };
  }, [path, label, firstLine, lastRecordedLine, mode, lineMarker]);

  useLayoutEffect(() => {
    const view = editor.current;
    if (!view) return;
    if (view.state.readOnly === editable) view.dispatch({ effects: mode.reconfigure(fileCodeEditMode(editable, () => latest.current.onSave?.())) });
    const content = text.replace(/\r\n?/gu, "\n");
    if (view.state.doc.toString() !== content) {
      const { ranges, mainIndex } = view.state.selection;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: content },
        selection: EditorSelection.create(ranges.map(({ anchor, head }) =>
          EditorSelection.range(Math.min(anchor, content.length), Math.min(head, content.length))), mainIndex),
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
    {!searchControl && <DockButton className="files-find" label="Find in file" onClick={showSearch}><Search aria-hidden="true" /></DockButton>}
    <div className="files-code-host" ref={host} />
  </div>;
}

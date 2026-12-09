import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { historyField, historyKeymap } from "@codemirror/commands";
import { bracketMatching, foldGutter, foldKeymap, foldState, indentOnInput } from "@codemirror/language";
import { EditorState, type Extension } from "@codemirror/state";
import { crosshairCursor, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, rectangularSelection } from "@codemirror/view";

/** 选取、匹配与折叠不改正文，已确认的当前文件和只读证据共用。 */
export const fileCodeNavigation: Extension = [
  EditorState.allowMultipleSelections.of(true),
  EditorState.changeFilter.of(transaction => !transaction.startState.readOnly || !transaction.docChanged),
  bracketMatching(), foldGutter(), keymap.of(foldKeymap),
  highlightActiveLine(), highlightActiveLineGutter(), rectangularSelection(), crosshairCursor(),
  EditorView.theme({
    ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "transparent" },
    // 活动行位于选区绘制层上方，背景留透明度以保留矩形选区。
    "&.cm-focused .cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--surface-wash) 50%, transparent)" },
    "&.cm-focused .cm-activeLineGutter": { backgroundColor: "var(--surface-hover)", color: "var(--text)" },
    "&.cm-focused .cm-matchingBracket": { backgroundColor: "var(--accent-selected)", outline: "var(--border-width) solid var(--accent-ink)" },
    "&.cm-focused .cm-nonmatchingBracket": { backgroundColor: "var(--danger-soft)", outline: "var(--border-width) solid var(--danger)" },
    ".cm-foldGutter .cm-gutterElement span[title]": { cursor: "pointer", color: "var(--text-secondary)" },
  }),
];

/** 同一窗口内恢复编辑现场，包括撤销记录、折叠与 EditorState 自带的多选区。 */
export const fileCodeSnapshotFields = { history: historyField, fold: foldState };

/** 自动配对和缩进只装入获准编辑的当前文件，不启动补全或隐式保存。 */
export function fileCodeEditMode(editable: boolean, save: () => void): Extension {
  return [
    EditorState.readOnly.of(!editable),
    EditorView.editable.of(editable),
    EditorView.contentAttributes.of({ "aria-readonly": editable ? "false" : "true" }),
    ...(editable ? [
      closeBrackets(), indentOnInput(),
      keymap.of([
        { key: "Mod-s", run: view => { if (!view.compositionStarted) save(); return true; } },
        ...closeBracketsKeymap, ...historyKeymap,
      ]),
    ] : []),
  ];
}

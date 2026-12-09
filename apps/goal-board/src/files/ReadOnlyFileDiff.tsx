import { useLayoutEffect, useRef, useState } from "react";
import { defaultKeymap } from "@codemirror/commands";
import { syntaxHighlighting } from "@codemirror/language";
import { MergeView, type Chunk } from "@codemirror/merge";
import { openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState, type Text } from "@codemirror/state";
import { drawSelection, EditorView, highlightActiveLineGutter, keymap, lineNumbers } from "@codemirror/view";
import { ChevronDown, ChevronUp, Search } from "lucide-react";
import { DockButton } from "../components/DockChrome";
import { Button } from "../components/ui/button";
import { languageFor, syntaxColors } from "./file-code-language";

const compactContext = { margin: 3, minSize: 8 };
const sideTitles = { a: "On disk", b: "Your draft" } as const;
type Side = keyof typeof sideTitles;

/** 两侧都允许放置光标和查找，但不接受会修改快照的事务。 */
export function readOnlyDiffExtensions(label: string) {
  return [
    EditorState.readOnly.of(true), EditorView.editable.of(false),
    EditorState.changeFilter.of(tr => !tr.docChanged),
    EditorView.contentAttributes.of({ tabindex: "0", role: "textbox", "aria-multiline": "true", "aria-readonly": "true", "aria-label": label }),
    lineNumbers(), highlightActiveLineGutter(), drawSelection(), EditorView.lineWrapping,
    search({ top: true }), keymap.of([...searchKeymap, ...defaultKeymap]), syntaxHighlighting(syntaxColors),
  ];
}

/** 用草稿行号展示增加和替换，用磁盘行号展示删除；文末零宽位置不越界。 */
export function changeLocation(chunk: Chunk, disk: Text, draft: Text) {
  const added = disk.length === 0 || chunk.fromA === chunk.toA;
  const removed = draft.length === 0 || chunk.fromB === chunk.toB;
  const doc = removed ? disk : draft;
  const from = Math.min(removed ? chunk.fromA : chunk.fromB, doc.length);
  const last = Math.min(removed ? chunk.endA : chunk.endB, doc.length);
  const firstLine = doc.lineAt(from).number, lastLine = doc.lineAt(last).number;
  const lines = firstLine === lastLine ? `line ${firstLine}` : `lines ${firstLine}–${lastLine}`;
  return { side: (removed ? "a" : "b") as Side, label: `${removed ? "Removed" : added ? "Added" : "Changed"} ${lines}` };
}

/** 用同一组差异块控制高亮和导航；窄工作区仍可在两个可复制的原文之间切换。 */
export default function ReadOnlyFileDiff({ disk, draft, path }: { disk: string; draft: string; path: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [merge, setMerge] = useState<MergeView>();
  const [index, setIndex] = useState(0);
  const [visibleSide, setVisibleSide] = useState<Side>("b");
  const [full, setFull] = useState(false);

  useLayoutEffect(() => {
    if (!host.current) return;
    const language = new Compartment();
    const side = (doc: string, label: string) => ({
      doc, extensions: [readOnlyDiffExtensions(label), language.of([])],
    });
    const view = new MergeView({
      a: side(disk, "On disk code"), b: side(draft, "Your draft code"), parent: host.current,
      collapseUnchanged: compactContext, highlightChanges: true, gutter: true, diffConfig: { scanLimit: 500, timeout: 100 },
    });
    let mounted = true;
    void languageFor(path).then(extension => {
      if (!mounted) return;
      for (const editor of [view.a, view.b]) editor.dispatch({ effects: language.reconfigure(extension) });
    }).catch(() => { /* 没有语言支持时仍能阅读原文和差异。 */ });
    setMerge(view);
    setFull(false);
    setIndex(0);
    const first = view.chunks[0];
    setVisibleSide(first ? changeLocation(first, view.a.state.doc, view.b.state.doc).side : "b");
    return () => { mounted = false; view.destroy(); };
  }, [disk, draft, path]);

  const chunk = merge?.chunks[index];
  useLayoutEffect(() => {
    if (!merge || !chunk) return;
    for (const [editor, from] of [[merge.a, chunk.fromA], [merge.b, chunk.fromB]] as const) {
      const anchor = Math.min(from, editor.state.doc.length);
      editor.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: "center" }) });
    }
  }, [merge, chunk, full]);

  const count = merge?.chunks.length ?? 0;
  const location = merge && chunk ? changeLocation(chunk, merge.a.state.doc, merge.b.state.doc) : undefined;
  const go = (next: number) => {
    const target = merge?.chunks[next];
    if (!target || !merge) return;
    setIndex(next);
    // 只在某一侧存在的增删块，应在窄屏打开有内容的版本。
    if (target.fromA === target.toA) setVisibleSide("b");
    else if (target.fromB === target.toB) setVisibleSide("a");
  };
  const toggleFull = () => {
    if (!merge) return;
    merge.reconfigure({ collapseUnchanged: full ? compactContext : undefined });
    setFull(!full);
  };
  const summary = !merge ? "Comparing…" : location ? `Change ${index + 1} of ${count}: ${location.label}`
    : disk !== draft ? "Only line endings differ." : "Text matches the draft.";

  return <>
    <div className="files-comparison-bar">
      <span role="status" aria-atomic="true">{summary}{chunk?.precise === false ? " (approximate grouping)" : ""}</span>
      <div className="files-change-actions">
        {merge && Math.max(merge.a.state.doc.lines, merge.b.state.doc.lines) > 24 &&
          <Button size="sm" variant="ghost" aria-pressed={full} onClick={toggleFull}>{full ? "Show changes" : "Show full files"}</Button>}
        {count > 1 && <>
          <DockButton label="Previous change" aria-disabled={index === 0} onClick={() => go(index - 1)}><ChevronUp /></DockButton>
          <DockButton label="Next change" aria-disabled={index === count - 1} onClick={() => go(index + 1)}><ChevronDown /></DockButton>
        </>}
      </div>
    </div>
    <div className="files-merge-headings">
      {(["a", "b"] as const).map(side => <div key={side} className="files-merge-heading" data-active={visibleSide === side}>
        <span className="files-version-title">{sideTitles[side]}</span>
        <Button size="sm" variant="ghost" className="files-version-switch" aria-pressed={visibleSide === side}
          onClick={() => setVisibleSide(side)}>{sideTitles[side]}</Button>
        <DockButton label={side === "a" ? "Find in disk file" : "Find in draft"} disabled={!merge}
          onClick={() => { if (merge) openSearchPanel(merge[side]); }}><Search /></DockButton>
      </div>)}
    </div>
    <div ref={host} className="files-code-host files-merge-host" data-side={visibleSide} />
  </>;
}

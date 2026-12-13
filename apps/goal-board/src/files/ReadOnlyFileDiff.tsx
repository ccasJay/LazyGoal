import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { defaultKeymap } from "@codemirror/commands";
import { syntaxHighlighting } from "@codemirror/language";
import { getChunks, MergeView, type Chunk } from "@codemirror/merge";
import { openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState, type Text } from "@codemirror/state";
import { Decoration, drawSelection, EditorView, highlightActiveLineGutter, keymap, lineNumbers } from "@codemirror/view";
import { ChevronDown, ChevronUp, ChevronsDownUp, ChevronsUpDown, FileDiff, FilePenLine, LockKeyhole, Search } from "lucide-react";
import { DockButton } from "../components/DockChrome";
import { Button } from "../components/ui/button";
import { languageFor, syntaxColors } from "./file-code-language";

const compactContext = { margin: 3, minSize: 8 };
const draftTitles = { a: "On disk", b: "Your draft" } as const;
const runTitles = { a: "Before", b: "After" } as const;
type Side = "a" | "b";
type OpenLine = (side: Side, line: number) => void;

/** 用实际差异块定位这侧的源码行；纯增删的空侧、折叠上下文和末尾虚行不能跳转。 */
export function changedLineNumber(doc: Text, chunks: readonly Chunk[], side: Side, position: number) {
  if (position < 0 || position > doc.length) return undefined;
  const line = doc.lineAt(position);
  if (line.from === doc.length) return undefined;
  const changed = chunks.some(chunk => side === "a"
    ? line.from >= chunk.fromA && line.from < chunk.toA
    : line.from >= chunk.fromB && line.from < chunk.toB);
  return changed ? line.number : undefined;
}

function openChangedLine(view: EditorView, position: number, open: OpenLine) {
  const comparison = getChunks(view.state);
  if (!comparison?.side) return false;
  const line = changedLineNumber(view.state.doc, comparison.chunks, comparison.side, position);
  if (line === undefined) return false;
  open(comparison.side, line);
  return true;
}

/** 两侧都允许放置光标和查找，但不接受会修改快照的事务。 */
export function readOnlyDiffExtensions(label: string, open?: OpenLine) {
  return [
    EditorState.readOnly.of(true), EditorView.editable.of(false),
    EditorState.changeFilter.of(tr => !tr.docChanged),
    EditorView.contentAttributes.of({ tabindex: "0", role: "textbox", "aria-multiline": "true", "aria-readonly": "true", "aria-label": label, "data-selection-native": "" }),
    lineNumbers(open && { domEventHandlers: { click: (view, line) => openChangedLine(view, line.from, open) } }),
    ...(open ? [
      EditorView.domEventHandlers({ click(event, view) {
        if (event.detail !== 1 || event.shiftKey || event.metaKey || event.ctrlKey || !view.state.selection.main.empty) return false;
        const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
        return position !== null && openChangedLine(view, position, open);
      } }),
      keymap.of([{ key: "Enter", run: view => openChangedLine(view, view.state.selection.main.head, open) }]),
    ] : []),
    highlightActiveLineGutter(), drawSelection(), EditorView.lineWrapping,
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

/** 统计差异视图实际标记的行数；不把空文件或末尾换行产生的虚行计为源码行。粗略分组不显示精确计数。 */
export function reviewLineTotals(chunks: readonly Chunk[], disk: Text, draft: Text) {
  const rows = (doc: Text, from: number, to: number) => {
    if (doc.length === 0 || from >= to || from >= doc.length) return 0;
    const last = doc.lineAt(Math.min(doc.length, to - 1));
    return last.number - doc.lineAt(from).number + (last.length === 0 && last.to === doc.length ? 0 : 1);
  };
  let removed = 0, added = 0;
  for (const chunk of chunks) {
    if (!chunk.precise) return undefined;
    removed += rows(disk, chunk.fromA, chunk.toA);
    added += rows(draft, chunk.fromB, chunk.toB);
  }
  return { removed, added };
}

/** 只在保留块首尾的上下文后仍有整段可折叠时才提供全文件切换。 */
export function hasReviewContext(chunks: readonly Chunk[], doc: Text, side: Side) {
  let first = 1;
  for (const chunk of chunks) {
    const from = side === "a" ? chunk.fromA : chunk.fromB, to = side === "a" ? chunk.toA : chunk.toB;
    if (doc.lineAt(Math.min(from, doc.length)).number - compactContext.margin - first >= compactContext.minSize) return true;
    first = doc.lineAt(Math.min(to, doc.length)).number + compactContext.margin;
  }
  return doc.lines - first + 1 >= compactContext.minSize;
}

/** 用同一组差异块控制高亮和导航；窄工作区仍可在两个可复制的原文之间切换。 */
export default function ReadOnlyFileDiff({ disk, draft, path, onOpenLine, onOpenCurrent }: {
  disk: string; draft: string; path: string; onOpenLine?: OpenLine; onOpenCurrent?: () => void;
}) {
  const sideTitles = onOpenLine ? runTitles : draftTitles;
  const host = useRef<HTMLDivElement>(null);
  const [merge, setMerge] = useState<MergeView>();
  const [index, setIndex] = useState(0);
  const [visibleSide, setVisibleSide] = useState<Side>("b");
  const [full, setFull] = useState(false);
  const activeChange = useMemo(() => new Compartment(), []);

  useLayoutEffect(() => {
    if (!host.current) return;
    const language = new Compartment();
    const side = (doc: string, label: string) => ({
      doc, extensions: [readOnlyDiffExtensions(label, onOpenLine), language.of([]), activeChange.of([])],
    });
    const view = new MergeView({
      a: side(disk, sideTitles.a + " code"), b: side(draft, sideTitles.b + " code"), parent: host.current,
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
  }, [disk, draft, path, activeChange, sideTitles, onOpenLine]);

  const chunk = merge?.chunks[index];
  useLayoutEffect(() => {
    if (!merge || !chunk) return;
    for (const [editor, from, to] of [[merge.a, chunk.fromA, chunk.toA], [merge.b, chunk.fromB, chunk.toB]] as const) {
      const anchor = Math.min(from, editor.state.doc.length);
      const marker = from < to && anchor < editor.state.doc.length
        ? EditorView.decorations.of(Decoration.set([Decoration.line({ class: "files-review-anchor" }).range(editor.state.doc.lineAt(anchor).from)]))
        : [];
      editor.dispatch({ selection: { anchor }, effects: [activeChange.reconfigure(marker), EditorView.scrollIntoView(anchor, { y: "center" })] });
    }
  }, [merge, chunk, full, activeChange]);

  const count = merge?.chunks.length ?? 0;
  const totals = useMemo(() => merge ? reviewLineTotals(merge.chunks, merge.a.state.doc, merge.b.state.doc) : undefined, [merge]);
  const hasContext = useMemo(() => merge && (hasReviewContext(merge.chunks, merge.a.state.doc, "a") ||
    hasReviewContext(merge.chunks, merge.b.state.doc, "b")), [merge]);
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
    : disk !== draft ? "Only line endings differ." : onOpenLine ? "Empty file." : "Text matches the draft.";

  return <>
    <div className="files-comparison-bar" aria-label="Comparison controls" role="group">
      <h4 className="files-review-title"><FileDiff size={15} aria-hidden="true" />Changes</h4>
      {totals && count > 0 && <span className="files-review-counts" role="img"
        aria-label={onOpenLine ? `${totals.added} added lines and ${totals.removed} removed lines`
          : `${totals.added} draft lines and ${totals.removed} disk lines in changed blocks`}
        title={onOpenLine ? "Added and removed lines in changed blocks" : "Draft and disk lines in changed blocks"}>
        <span className="files-review-add">+{totals.added}</span><span className="files-review-remove">−{totals.removed}</span>
      </span>}
      {!totals && count > 0 && <span className="files-review-grouped">Approximate</span>}
      <span className="files-review-readonly"><LockKeyhole size={12} aria-hidden="true" />Read-only</span>
      <div className="files-change-actions">
        {count > 0 && <div className="files-review-navigation" role="group" aria-label="Changed block navigation">
          {count > 1 && <DockButton label="Previous change" aria-disabled={index === 0} onClick={() => go(index - 1)}><ChevronUp /></DockButton>}
          <span className="files-review-index" title={summary} aria-hidden="true">{index + 1} / {count}</span>
          {count > 1 && <DockButton label="Next change" aria-disabled={index === count - 1} onClick={() => go(index + 1)}><ChevronDown /></DockButton>}
        </div>}
        {hasContext &&
          <DockButton label={full ? "Show changes" : "Show full files"} aria-pressed={full} onClick={toggleFull}>
            {full ? <ChevronsDownUp /> : <ChevronsUpDown />}
          </DockButton>}
      </div>
      <span role="status" aria-atomic="true" className={count ? "sr-only" : "files-review-empty"}>
        {summary}{chunk?.precise === false ? " (approximate grouping)" : ""}
      </span>
    </div>
    <div className="files-merge-headings" role="group" aria-label="Compared versions">
      {(["a", "b"] as const).map(side => {
        const doc = merge?.[side].state.doc;
        const from = side === "a" ? chunk?.fromA : chunk?.fromB;
        const to = side === "a" ? chunk?.toA : chunk?.toB;
        const line = doc && from !== undefined && to !== undefined && from < to && from < doc.length
          ? doc.lineAt(from).number : undefined;
        return <div key={side} className="files-merge-heading" data-side={side} data-active={visibleSide === side}>
          <div className="files-version-label">
            <span className="files-version-sign" aria-hidden="true">{side === "a" ? "−" : "+"}</span>
            <span className="files-version-title">{sideTitles[side]}</span>
            <Button size="sm" variant="ghost" className="files-version-switch" aria-pressed={visibleSide === side}
              onClick={() => setVisibleSide(side)}>{sideTitles[side]}</Button>
            {side === "b" && line === undefined && onOpenCurrent && <DockButton label="Open current file"
              onClick={() => onOpenCurrent()}><FilePenLine /></DockButton>}
            {line !== undefined && (onOpenLine
              ? <Button size="sm" variant="link" className="files-version-line" type="button"
                  aria-label={`Open ${side === "a" ? "recorded" : "current"} source at line ${line}`}
                  onClick={() => onOpenLine(side, line)}>L{line}</Button>
              : <span className="files-version-line" aria-label={`Line ${line}`}>L{line}</span>)}
          </div>
          <DockButton label={onOpenLine ? `Find in ${sideTitles[side]} code` : side === "a" ? "Find in disk file" : "Find in draft"} disabled={!merge}
            onClick={() => { if (merge) openSearchPanel(merge[side]); }}><Search /></DockButton>
        </div>;
      })}
    </div>
    <div ref={host} className="files-code-host files-merge-host" data-side={visibleSide} />
  </>;
}

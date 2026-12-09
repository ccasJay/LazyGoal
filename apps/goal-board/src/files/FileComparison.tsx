import React, { useMemo, useState, type Ref } from "react";
import { Button } from "../components/ui/button";

const fileLines = (text: string) => text.split(/\r\n|\r|\n/u);

/** 定位第一处文本差异；长文件保留很短的默认上下文，完整正文仍可单独查看。 */
export function compareFileText(disk: string, draft: string) {
  const diskLines = fileLines(disk);
  const draftLines = fileLines(draft);
  const count = Math.max(diskLines.length, draftLines.length);
  let difference = 0;
  while (difference < count && diskLines[difference] === draftLines[difference]) difference += 1;

  const firstDifference = difference < count ? difference + 1 : undefined;
  const lineEndingsDiffer = firstDifference === undefined && disk !== draft;
  const hasExcerpt = firstDifference !== undefined && count > 24;
  const excerpt = (lines: string[]) => {
    const start = Math.max(0, difference - 3);
    const end = Math.min(lines.length, difference + 5);
    if (start >= end) return { text: "", range: "No lines in this excerpt" };
    return { text: lines.slice(start, end).join("\n"), range: `Lines ${start + 1}–${end}` };
  };
  return { firstDifference, lineEndingsDiffer, excerpts: hasExcerpt ? { disk: excerpt(diskLines), draft: excerpt(draftLines) } : undefined };
}

/** 对比只显示已有的磁盘版本和草稿，不合并、不改写任一版本。 */
export function FileComparison({ id, regionRef, disk, draft, onClose }: {
  id: string; regionRef: Ref<HTMLElement>; disk: string; draft: string; onClose: () => void;
}) {
  const [showFull, setShowFull] = useState(false);
  const { firstDifference, lineEndingsDiffer, excerpts } = useMemo(() => compareFileText(disk, draft), [disk, draft]);
  const showingExcerpt = !showFull && excerpts !== undefined;
  const sides = [
    { id: "disk", title: "On disk", text: showingExcerpt ? excerpts.disk.text : disk, range: showingExcerpt ? excerpts.disk.range : undefined },
    { id: "draft", title: "Your draft", text: showingExcerpt ? excerpts.draft.text : draft, range: showingExcerpt ? excerpts.draft.range : undefined },
  ];
  return <section ref={regionRef} id={id} className="files-draft-comparison" aria-label="File comparison" aria-describedby={`${id}-summary`}
    tabIndex={-1} onKeyDown={event => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }}>
    <div className="files-comparison-bar">
      <span id={`${id}-summary`}>{firstDifference !== undefined ? `First difference: line ${firstDifference}`
        : lineEndingsDiffer ? "Only line endings differ." : "Text matches the draft."}</span>
      {excerpts && <Button size="sm" variant="ghost" onClick={() => setShowFull(value => !value)}>
        {showFull ? "Show excerpt" : "Show full files"}
      </Button>}
    </div>
    <div className="files-comparison-columns">
      {sides.map(side => <div key={side.id}>
        <h4 id={`${id}-${side.id}`}>{side.title} {side.range && <span>{side.range}</span>}</h4>
        <pre tabIndex={0} aria-labelledby={`${id}-${side.id}`}>{side.text}</pre>
      </div>)}
    </div>
  </section>;
}

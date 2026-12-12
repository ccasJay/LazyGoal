import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import type { BrowserRunChangeFile, BrowserRunChanges } from "../../../../packages/web-contracts/src";
import { browserApi } from "../api";
import { Button } from "../components/ui/button";
import FileCode from "./FileCode";
import ReadOnlyFileDiff from "./ReadOnlyFileDiff";
import type { FilesScope } from "./files-context";
import { reviewNotice, type FileTarget } from "./files-state";
import "./files.css";

type ReviewTarget = Extract<FileTarget, { kind: "changes" }>;
type Entry = BrowserRunChanges["files"][number];
const fileLabels = { created: "Created", modified: "Modified", deleted: "Deleted", unavailable: "Diff unavailable" };

/** 只在用户打开的 Run 标签内请求文件清单和选中项，不将源码存入标签或编辑器草稿。 */
export default function RunChanges({ scope, target, onClose, focusControl }: {
  scope: FilesScope; target: ReviewTarget; onClose: () => void; focusControl: ReactNode;
}) {
  const { projectId, goalId } = scope;
  const { runId, through, runNumber } = target;
  const [review, setReview] = useState<BrowserRunChanges | null>();
  const [path, setPath] = useState<string>();
  useEffect(() => {
    const ctl = new AbortController();
    void browserApi.runChanges(projectId, goalId, runId, through, ctl.signal)
      .then(result => { if (!ctl.signal.aborted) setReview(result); })
      .catch(() => { if (!ctl.signal.aborted) setReview(null); });
    return () => ctl.abort();
  }, [projectId, goalId, runId, through]);
  const notice = review && reviewNotice(review);
  const selected = review?.files.find(file => file.kind !== "unavailable" && (!path || file.path === path));
  return <section className="goal-files-workbench dock-file-preview run-changes" aria-label={`Changes for Run ${runNumber}`}
    onKeyDown={event => {
      if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
      event.preventDefault();
      onClose();
    }}>
    <header className="ui-toolbar run-changes-bar">
      <Button variant="ghost" size="sm" type="button" onClick={onClose}><ArrowLeft aria-hidden="true" />Back to Run {runNumber}</Button>
      <span>Before the first write vs. after the last</span>
      {focusControl}
    </header>
    {review === undefined && <p className="files-draft-note" role="status">Loading changes…</p>}
    {review === null && <p className="files-draft-conflict" role="alert">Could not load this Run’s recorded changes.</p>}
    {notice && <p className={review.status === "complete" ? "files-draft-note" : "files-draft-conflict"} role="status">{notice}</p>}
    {review && review.files.length > 0 && <ul className="run-changes-list" aria-label="Files in this Run">
      {review.files.map(file => <li key={file.path}>
        <Button type="button" variant="ghost" size="sm" disabled={file.kind === "unavailable"}
          title={file.path} aria-pressed={selected === file} onClick={() => setPath(file.path)}>
          <span>{file.path}</span><span>{fileLabels[file.kind]}</span>
        </Button>
      </li>)}
    </ul>}
    {selected && <ReviewFile key={selected.path} scope={scope} target={target} entry={selected} />}
  </section>;
}

function ReviewFile({ scope, target, entry }: { scope: FilesScope; target: ReviewTarget; entry: Entry }) {
  const { projectId, goalId } = scope;
  const { runId, through } = target;
  const { path, kind } = entry;
  const [file, setFile] = useState<BrowserRunChangeFile | null>();
  const [source, setSource] = useState<{ text: string; label: string; line: number }>();
  const [notice, setNotice] = useState<string>();
  const check = useRef<AbortController | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const origin = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    void browserApi.runChangeFile(projectId, goalId, runId, through, path, ctl.signal).then(detail => {
      if (ctl.signal.aborted) return;
      const matches = (detail.before === null) === (kind === "created")
        && (detail.after === null) === (kind === "deleted") && detail.before !== detail.after;
      setFile(matches ? detail : null);
    }).catch(() => { if (!ctl.signal.aborted) setFile(null); });
    return () => { ctl.abort(); check.current?.abort(); };
  }, [projectId, goalId, runId, through, path, kind]);

  const openLine = useCallback((side: "a" | "b", line: number) => {
    if (!file) return;
    check.current?.abort();
    origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setNotice(undefined);
    if (side === "a") {
      if (file.before !== null) setSource({ text: file.before, label: "Recorded before write", line });
      return;
    }
    if (file.after === null) return;
    // 在同一次授权读取的正文中定位，不复用同路径的未保存草稿，也不再重读可能已经漂移的磁盘。
    const ctl = new AbortController();
    check.current = ctl;
    setNotice("Checking the current file…");
    void browserApi.goalFileText(projectId, goalId, path, ctl.signal).then(current => {
      if (ctl.signal.aborted) return;
      if (current.path !== path || current.text !== file.after) {
        setNotice("The current file differs from this Run. The recorded diff is still available.");
        return;
      }
      setNotice(undefined);
      setSource({ text: current.text, label: "Current file at open", line });
    }).catch(() => {
      if (!ctl.signal.aborted) setNotice("Could not verify the current file. Showing the recorded diff.");
    });
  }, [file, projectId, goalId, path]);

  useLayoutEffect(() => {
    if (source && back.current?.getClientRects().length) back.current.focus({ preventScroll: true });
  }, [source]);
  function backToDiff() {
    setSource(undefined);
    const opener = origin.current;
    requestAnimationFrame(() => { if (opener?.isConnected) opener.focus({ preventScroll: true }); });
  }

  if (!file) return <p role="status" className="files-draft-note">{file === null ? "Diff unavailable for this file." : "Loading diff…"}</p>;
  return <>
    {notice && <p role="status" className="files-draft-note">{notice}</p>}
    <section className="files-draft-comparison" aria-label={`Recorded diff for ${path}`} hidden={!!source}>
      <ReadOnlyFileDiff disk={file.before ?? ""} draft={file.after ?? ""} path={path} onOpenLine={openLine} />
    </section>
    {source && <section className="files-editor-body" aria-label={`Read-only source for ${path}`}
      onKeyDown={event => {
        if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
        event.preventDefault();
        backToDiff();
      }}>
      <div className="ui-toolbar run-changes-bar">
        <Button ref={back} variant="ghost" size="sm" type="button" onClick={backToDiff}><ArrowLeft aria-hidden="true" />Back to diff</Button>
        <span>{source.label}, line {source.line}</span>
      </div>
      <FileCode path={path} label={source.label} text={source.text} locate={source.line} />
    </section>}
  </>;
}

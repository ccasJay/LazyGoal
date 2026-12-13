import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import type { BrowserRunChangeFile, BrowserRunChanges } from "../../../../packages/web-contracts/src";
import { browserApi } from "../api";
import { Button } from "../components/ui/button";
import FileCode from "./FileCode";
import ReadOnlyFileDiff from "./ReadOnlyFileDiff";
import { FilesContext, type FilesScope } from "./files-context";
import { draftTextDigest } from "../control/draft-start";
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
  const [file, setFile] = useState<(BrowserRunChangeFile & { digest?: string }) | null>();
  const files = useContext(FilesContext);
  // 保持差异视图的回调稳定，跳转时仍使用当前工作台和最新标签列表。
  const navigation = useRef(files);
  useLayoutEffect(() => { navigation.current = files; }, [files]);
  const [source, setSource] = useState<{ text: string; label: string; line: number }>();
  const back = useRef<HTMLButtonElement>(null);
  const origin = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    void browserApi.runChangeFile(projectId, goalId, runId, through, path, ctl.signal).then(async detail => {
      if (ctl.signal.aborted) return;
      const matches = (detail.before === null) === (kind === "created")
        && (detail.after === null) === (kind === "deleted") && detail.before !== detail.after;
      if (!matches) { setFile(null); return; }
      const digest = detail.after === null ? undefined : await draftTextDigest(detail.after).catch(() => undefined);
      if (!ctl.signal.aborted) setFile({ ...detail, digest });
    }).catch(() => { if (!ctl.signal.aborted) setFile(null); });
    return () => ctl.abort();
  }, [projectId, goalId, runId, through, path, kind]);

  const openCurrent = useCallback((line?: number) => {
    const current = navigation.current;
    if (!current || current.scope.goalId !== goalId || current.scope.projectId !== projectId || !file || file.after === null) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : document.body;
    current.open({ kind: "current", path, review: { target, digest: file.digest, line } }, trigger);
  }, [file, goalId, projectId, path, target]);

  const openLine = useCallback((side: "a" | "b", line: number) => {
    if (!file) return;
    if (side === "b") { openCurrent(line); return; }
    origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (file.before !== null) setSource({ text: file.before, label: "Recorded before write", line });
  }, [file, openCurrent]);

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
    <section className="files-draft-comparison" aria-label={`Recorded diff for ${path}`} hidden={!!source}>
      <ReadOnlyFileDiff disk={file.before ?? ""} draft={file.after ?? ""} path={path} onOpenLine={openLine}
        onOpenCurrent={file.after === null ? undefined : openCurrent} />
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

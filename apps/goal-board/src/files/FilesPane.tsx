import { lazy, Suspense, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowLeft, Code2, Folder, FolderTree, History } from "lucide-react";
import { Button } from "../components/ui/button";
import { DockButton } from "../components/DockChrome";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from "../components/ui/alert-dialog";
import { BrowserApiError, browserApi } from "../api";
import { pathDisplayName } from "../desktop-project-presentation";
import { FilesContext, type FilesScope } from "./files-context";
import { fileError } from "./file-errors";
import { currentRelativePath, type FileTarget } from "./files-state";
import { requestRange } from "./recorded-code";
import { fileDraftText, isDirtyFileDraft, type createFileEditorDrafts, type FileDraftView } from "./file-editor-drafts";
import { FileComparison } from "./FileComparison";
import "./files.css";

const FileCode = lazy(() => import("./FileCode"));

type ReadResult = { key: string; request: number; text?: string; line?: number; error?: string; draftVersion?: string };

/** 当前文件可进入窗口内草稿；Run 历史和签名函数只能读取。 */
export default function FilesPane({ scope, scopeKey, target, onBackToArchitecture, onTree, focusControl, focusBack = false, editorDrafts, onStartEdit }: {
  scope: FilesScope; scopeKey: string; target: FileTarget; onBackToArchitecture?: () => void; onTree: () => void; focusControl: ReactNode; focusBack?: boolean;
  editorDrafts: ReturnType<typeof createFileEditorDrafts>; onStartEdit: () => void;
}) {
  const files = useContext(FilesContext);
  const current = target.kind === "current" ? target : undefined;
  const fn = target.kind === "function" ? target : undefined;
  const history = target.kind === "record" ? target.record : current?.record;
  const record = target.kind === "record" ? target.record : undefined;
  const [read, setRead] = useState<ReadResult>();
  const [reload, setReload] = useState(0);
  const [discard, setDiscard] = useState(false);
  const [editingAction, setEditingAction] = useState<"open" | "compare" | "previous" | null>(null);
  const inAction = useRef(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();
  const [diskVersion, setDiskVersion] = useState<string>();
  const [comparison, setComparison] = useState<string>();
  const comparisonId = useId();
  const compareButton = useRef<HTMLButtonElement>(null);
  const comparisonRegion = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (comparison !== undefined && document.activeElement === compareButton.current
      && comparisonRegion.current?.getClientRects().length && !comparisonRegion.current.closest("[inert]")) {
      comparisonRegion.current.focus({ preventScroll: true });
    }
  }, [comparison]);
  const draftPath = current?.path;
  const draft = useSyncExternalStore(editorDrafts.subscribe, () => draftPath === undefined ? undefined : editorDrafts.read(scopeKey, draftPath));
  const dirty = isDirtyFileDraft(draft);
  const saving = draft?.save?.kind === "saving";
  const failure = draft?.save?.kind === "failed" ? draft.save : undefined;
  const draftGeneration = draft?.generation;
  const draftView = useMemo(() => draftPath === undefined || draftGeneration === undefined ? undefined : {
    read: () => editorDrafts.readView(scopeKey, draftPath, draftGeneration),
    remember: (text: string, view: FileDraftView) => editorDrafts.rememberView(scopeKey, draftPath, draftGeneration, text, view),
  }, [editorDrafts, scopeKey, draftPath, draftGeneration]);
  const editButton = useRef<HTMLButtonElement>(null);
  const discardButton = useRef<HTMLButtonElement>(null);
  const path = fn?.path ?? current?.path;
  const anchor = fn?.anchor;
  const back = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (focusBack && anchor !== undefined) back.current?.focus({ preventScroll: true });
  }, [focusBack, anchor]);
  const key = path === undefined ? undefined : JSON.stringify([path, anchor]);
  useEffect(() => {
    if (!path || key === undefined) return;
    const ctl = new AbortController();
    // 非版本化预览可比已确认的保存回执更早，只能比较同一基线发起的读取。
    const draftVersion = draftPath === undefined ? undefined : editorDrafts.read(scopeKey, draftPath)?.version;
    const request = anchor === undefined ? browserApi.goalFileText(scope.projectId, scope.goalId, path, ctl.signal)
      : browserApi.goalFunctionSource(scope.projectId, scope.goalId, path, anchor, ctl.signal);
    void request.then(result => {
      if (ctl.signal.aborted) return;
      if (result.path !== path) {
        setRead({ key, request: reload, error: "The returned file does not match this location." });
        return;
      }
      if (anchor !== undefined) {
        const line = "line" in result ? result.line : undefined;
        if (typeof line !== "number" || !Number.isSafeInteger(line) || line < 1 || line > result.text.split(/\r\n|\r|\n/u).length) {
          setRead({ key, request: reload, error: "This function has no verified source location." });
        } else setRead({ key, request: reload, text: result.text, line });
      } else setRead({ key, request: reload, text: result.text, draftVersion });
    }).catch(error => { if (!ctl.signal.aborted) setRead({ key, request: reload, error: fileError(error) }); });
    return () => ctl.abort();
  }, [path, anchor, key, scope.hostEpoch, scope.projectId, scope.goalId, scopeKey, draftPath, editorDrafts, reload]);
  const entryPath = record?.path ?? path;
  const result = read?.key === key ? read : undefined;
  const checking = key !== undefined && (result === undefined || result.request !== reload);
  const conflict = draft !== undefined && !saving && (result?.text !== undefined && result.draftVersion === draft.version && result.text !== draft.base
    || diskVersion !== undefined && diskVersion !== draft.version);
  const canSave = dirty && !saving && !failure && !conflict && !checking && result?.text !== undefined && editingAction === null;
  function runEditorAction(mode: NonNullable<typeof editingAction>, act: () => Promise<void>) {
    if (inAction.current) return;
    inAction.current = true;
    setEditingAction(mode);
    setFeedback(undefined);
    void act().catch(error => {
      const text = error instanceof BrowserApiError ? fileError(error) : "Could not read this file.";
      setFeedback({ text, error: true });
    }).finally(() => { inAction.current = false; setEditingAction(null); });
  }
  const setDisk = (text: string, version: string) => {
    if (key !== undefined) setRead({ key, request: reload, text, draftVersion: version });
    setDiskVersion(version);
  };
  const startEdit = () => {
    if (draftPath === undefined || result?.text === undefined || checking) return;
    runEditorAction("open", async () => {
      const disk = await browserApi.goalFileEditor(scope.projectId, scope.goalId, draftPath);
      if (disk.path !== draftPath) throw new Error("File location mismatch");
      setDisk(disk.text, disk.version);
      onStartEdit();
      editorDrafts.start(scopeKey, draftPath, disk);
    });
  };
  const save = () => {
    if (draftPath === undefined || !canSave || inAction.current) return;
    const submitted = editorDrafts.beginSave(scopeKey, draftPath);
    if (!submitted) return;
    const text = fileDraftText(submitted);
    setFeedback(undefined);
    void browserApi.saveGoalFile(scope.projectId, scope.goalId, draftPath, { text, version: submitted.version }).then(disk => {
      if (disk.path !== draftPath || disk.text !== text) throw new Error("Save response mismatch");
      setDisk(disk.text, disk.version);
      editorDrafts.acceptSave(scopeKey, draftPath, submitted, disk);
      setComparison(undefined);
    }).catch(error => {
      editorDrafts.failSave(scopeKey, draftPath, submitted, error instanceof BrowserApiError ? fileError(error)
        : "Could not confirm the save. Check the disk file before trying again.");
    });
  };
  const closeComparison = () => {
    setComparison(undefined);
    compareButton.current?.focus({ preventScroll: true });
  };
  const compareDisk = () => {
    if (draftPath === undefined || draft === undefined || saving || inAction.current) return;
    if (comparison !== undefined) { closeComparison(); return; }
    runEditorAction("compare", async () => {
      const disk = await browserApi.goalFileEditor(scope.projectId, scope.goalId, draftPath);
      if (disk.path !== draftPath) throw new Error("File location mismatch");
      setDisk(disk.text, disk.version);
      setComparison(disk.text);
      editorDrafts.confirmDisk(scopeKey, draftPath, disk.version, draft.generation);
    });
  };
  const loadPrevious = () => {
    if (draftPath === undefined || !draft || dirty || saving || conflict || failure) return;
    runEditorAction("previous", async () => {
      const disk = await browserApi.goalFileEditor(scope.projectId, scope.goalId, draftPath);
      if (disk.path !== draftPath) throw new Error("File location mismatch");
      setDisk(disk.text, disk.version);
      if (disk.version !== draft.version) { setComparison(disk.text); return; }
      const previous = await browserApi.goalFilePrevious(scope.projectId, scope.goalId, draftPath);
      if (previous.path !== draftPath) throw new Error("File location mismatch");
      if (editorDrafts.loadPrevious(scopeKey, draftPath, draft, previous.text)) {
        setFeedback({ text: "Previous version loaded into the draft. Save to apply it.", error: false });
      }
    });
  };
  const discardEdit = () => {
    if (draftPath === undefined || inAction.current || saving) return;
    editorDrafts.discard(scopeKey, draftPath);
    setComparison(undefined);
    setDiskVersion(undefined);
    setFeedback(undefined);
    setReload(n => n + 1);
    requestAnimationFrame(() => editButton.current?.focus({ preventScroll: true }));
  };
  const relativeHistory = history && currentRelativePath(history.path, scope.root);
  const line = fn ? result?.line : current?.line;
  const invalidLine = line !== undefined && result?.text !== undefined && (line < 1 || line > result.text.split(/\r\n|\r|\n/u).length);
  return <section className="goal-files-workbench dock-file-preview" aria-label="File Preview">
    <header className="dock-header files-toolbar">
      <h2><Code2 size={16} aria-hidden="true" />File Preview</h2>
      {fn && onBackToArchitecture && <DockButton ref={back} label="Back to Architecture" onClick={onBackToArchitecture}>
        <ArrowLeft aria-hidden="true" />
      </DockButton>}
      {focusControl}
    </header>
    <article className="files-document" aria-label={record ? "Run record" : fn ? "Function source" : "Current file"}>
      {entryPath ? <>
        <div className="files-document-head">
          <div className="files-document-kind">{record ? <History size={14} aria-hidden="true" /> : fn ? <Code2 size={14} aria-hidden="true" /> : <Folder size={14} aria-hidden="true" />}
            {record ? "Run record" : fn ? "Function source" : "Current file"}</div>
          <h3 title={entryPath}>{entryPath}</h3>
          {record ? <div className="file-read-meta"><span>Run {record.runId}</span><span>Event {record.sequence}</span>
            <span>Requested: {requestRange(record)}</span><span>Returned: {record.text ? `${record.startLine}–${record.endLine}` : "Empty"}</span>
            {record.eof && <span>EOF</span>}{record.truncated && <span>Truncated</span>}</div> : <div className="file-read-meta">
            {fn && <><span>{fn.title}</span>{line !== undefined && <span>Line {line}</span>}</>}
            <span title={scope.root}>Execution folder: {scope.root === undefined ? "Unavailable" : pathDisplayName(scope.root)}</span>
          </div>}
          {history && (record && relativeHistory || !record) && <DockButton label={record ? "Open current file" : "Back to Run record"}
            onClick={event => files?.open(record && relativeHistory ? { kind: "current", path: relativeHistory, line: history.startLine, record: history } :
              { kind: "record", record: history }, event.currentTarget)}>
            {record ? <Folder aria-hidden="true" /> : <History aria-hidden="true" />}
          </DockButton>}
        </div>
        {draftPath !== undefined && (draft !== undefined || result?.text !== undefined) && <div className="files-draft-controls">
          {draft === undefined ? <Button ref={editButton} variant="outline" size="sm" disabled={checking || editingAction !== null} onClick={startEdit}>
            {editingAction === "open" ? "Checking file…" : "Edit"}
          </Button> : <>
            <span role="status" className="files-draft-status">{draft.save?.kind === "saved"
              ? dirty ? "Saved the submitted version. Newer edits are unsaved." : "Saved to disk."
              : dirty ? "Unsaved changes" : "Editing current file"}</span>
            <Button variant="default" size="sm" title="Save file (Ctrl+S / Cmd+S)" aria-keyshortcuts="Control+S Meta+S" disabled={!canSave} onClick={save}>
              {saving ? "Saving…" : "Save"}
            </Button>
            <Button ref={compareButton} variant="ghost" size="sm" disabled={checking || saving}
              aria-disabled={editingAction !== null || undefined} aria-expanded={comparison !== undefined}
              aria-controls={comparison === undefined ? undefined : comparisonId} onClick={compareDisk}>
              {editingAction === "compare" ? "Checking disk…" : comparison === undefined ? "Compare with disk" : "Close comparison"}
            </Button>
            {draft.hasPrevious && !dirty && !saving && !conflict && !failure && <Button variant="ghost" size="sm" disabled={editingAction !== null} onClick={loadPrevious}>Load previous version</Button>}
            <Button ref={discardButton} variant="ghost" size="sm" disabled={saving || editingAction !== null}
              onClick={() => dirty ? setDiscard(true) : discardEdit()}>{dirty ? "Discard draft" : "Done"}</Button>
          </>}
        </div>}
        {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "files-draft-conflict" : "files-draft-note"}>{feedback.text}</p>}
        {(failure || conflict) && <p role="alert" className="files-draft-conflict">{failure?.message ??
          "The disk file changed. Your draft was kept. Compare the versions before reloading the disk file."}</p>}
        {comparison !== undefined && draft && <FileComparison id={comparisonId} regionRef={comparisonRegion} disk={comparison}
          draft={fileDraftText(draft)} onClose={closeComparison} />}
        {invalidLine && <p className="file-read-notice" role="status">The recorded line is no longer in this file.</p>}
        {record || result?.text !== undefined ? <Suspense fallback={<p role="status">Opening code…</p>}>
          <div className="files-editor-body" hidden={comparison !== undefined && draft !== undefined}>
            <FileCode key={draft ? `draft-${draft.generation}` : "preview"} path={entryPath} text={draft?.text ?? record?.text ?? result!.text!}
              label={draft ? "File draft code" : record ? "Recorded code" : fn ? "Function code" : "Current file code"}
              firstLine={record?.startLine} lastRecordedLine={record?.endLine} locate={draft || invalidLine ? undefined : line} focus={draft !== undefined} draftView={draftView}
              {...(draft && draftPath !== undefined ? { onEdit: (text: string) => editorDrafts.change(scopeKey, draftPath, text), onSave: save } : {})} />
          </div>
        </Suspense> : result?.error ? <div role="alert" className="ui-empty"><p>{result.error}</p>
          {!fn && <Button variant="outline" size="sm" onClick={() => setReload(n => n + 1)}>Reload file</Button>}</div> :
          <p className="ui-empty" role="status">{fn ? "Locating declaration…" : "Reading file…"}</p>}
      </> : <div className="ui-empty files-empty"><FolderTree size={25} aria-hidden="true" /><h3>Select a file to read</h3>
        <Button variant="outline" size="sm" onClick={onTree}>Browse files</Button>
      </div>}
    </article>
    <AlertDialog open={discard} onOpenChange={setDiscard}>
      <AlertDialogContent onCloseAutoFocus={event => {
        event.preventDefault();
        (discardButton.current ?? editButton.current)?.focus({ preventScroll: true });
      }}>
        <AlertDialogTitle>Discard this file draft?</AlertDialogTitle>
        <AlertDialogDescription>Unsaved edits will be removed. The current disk file will be reloaded, not changed.</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep editing</AlertDialogCancel>
          <AlertDialogAction onClick={discardEdit}>Discard draft</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}

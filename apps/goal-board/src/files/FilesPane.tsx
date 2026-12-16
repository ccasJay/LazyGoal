import { lazy, Suspense, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { TextAttachments, type SelectedCode } from "../text-attachments";
import { TextSelect, ArrowLeft, Code2, Ellipsis, Folder, FolderTree, History, Search, TriangleAlert } from "lucide-react";
import { Button } from "../components/ui/button";
import { DockButton } from "../components/DockChrome";
import { FileMarkdown } from "../components/AssistantMarkdown";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from "../components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../components/ui/dropdown-menu";
import { RadioGroup, RadioGroupItem } from "../components/ui/radio-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/ui/tooltip";
import { BrowserApiError, browserApi } from "../api";
import { pathDisplayName } from "../desktop-project-presentation";
import { FilesContext, type FilesScope } from "./files-context";
import { fileError } from "./file-errors";
import { useGoalFileChanges } from "./file-changes";
import { locateReviewedLine, readCurrentFile } from "./current-file";
import { currentRelativePath, isMarkdownPath, type FileTarget } from "./files-state";
import { requestRange } from "./recorded-code";
import { fileDraftText, isDirtyFileDraft, type createFileEditorDrafts, type FileDraftView } from "./file-editor-drafts";
import { FileComparison } from "./FileComparison";
import "./files.css";

const FileCode = lazy(() => import("./FileCode"));

type EditorSource = Awaited<ReturnType<typeof browserApi.goalFileEditor>>;
type ReadResult = {
  key: string; request: number; text?: string; line?: number; error?: string;
  current?: Extract<FileTarget, { kind: "current" }>; notice?: string;
  draftVersion?: string; writable?: EditorSource; readOnlyReason?: string;
};

function focusVisibleControl(...controls: (HTMLElement | null)[]) {
  const target = controls.find(control => control?.getClientRects().length && !control.closest("[inert]") && !control.matches(":disabled"));
  target?.focus({ preventScroll: true });
  return target !== undefined;
}

/** 当前文件经服务端确认后可直接编辑；历史和签名源码只读。 */
export default function FilesPane({ scope, scopeKey, target, visible, onBackToArchitecture, onTree, treeVisible, focusControl, focusBack = false, editorDrafts, onPinDraft }: {
  scope: FilesScope; scopeKey: string; target: FileTarget; visible: boolean; onBackToArchitecture?: () => void; onTree: () => void; treeVisible: boolean; focusControl: ReactNode; focusBack?: boolean;
  editorDrafts: ReturnType<typeof createFileEditorDrafts>; onPinDraft: () => void;
}) {
  const files = useContext(FilesContext);
  const attachments = useContext(TextAttachments);
  const selectionControl = useRef<(() => SelectedCode | undefined) | null>(null);
  const current = target.kind === "current" ? target : undefined;
  const fn = target.kind === "function" ? target : undefined;
  const history = target.kind === "record" ? target.record : current?.record;
  const review = current?.review;
  const record = target.kind === "record" ? target.record : undefined;
  const [read, setRead] = useState<ReadResult>();
  const [reload, setReload] = useState(0);
  const [discard, setDiscard] = useState(false);
  const [editingAction, setEditingAction] = useState<"compare" | "previous" | null>(null);
  const inAction = useRef(false);
  const refreshAfterAction = useRef(false);
  const actionVersion = useRef(0);
  const refreshFile = useRef<() => void>(() => {});
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();
  const [editorReset, setEditorReset] = useState(0);
  const [markdownView, setMarkdownView] = useState("source");
  const [comparison, setComparison] = useState<string>();
  const comparisonId = useId();
  const compareButton = useRef<HTMLButtonElement>(null);
  const actionsButton = useRef<HTMLButtonElement>(null);
  const searchControl = useRef<(() => void) | null>(null);
  const comparisonRegion = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const active = document.activeElement;
    if (comparison !== undefined && (active === compareButton.current || active === actionsButton.current)) {
      focusVisibleControl(comparisonRegion.current);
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
  const reloadButton = useRef<HTMLButtonElement>(null);
  const discardButton = useRef<HTMLButtonElement>(null);
  const fileHeading = useRef<HTMLHeadingElement>(null);
  const path = fn?.path ?? current?.path;
  const anchor = fn?.anchor;
  const back = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (focusBack && anchor !== undefined) back.current?.focus({ preventScroll: true });
  }, [focusBack, anchor]);
  useLayoutEffect(() => {
    if (!review) return;
    setComparison(undefined);
    setMarkdownView("source");
  }, [review]);
  const key = path === undefined ? undefined : JSON.stringify([path, anchor]);
  useEffect(() => {
    if (!path || key === undefined) return;
    const ctl = new AbortController();
    let inFlight = false;
    let pending = false;
    const load = async (): Promise<ReadResult> => {
      if (current) {
        const disk = await readCurrentFile(scope, path, ctl.signal);
        const existing = editorDrafts.read(scopeKey, path);
        const location = current.review
          ? await locateReviewedLine(current.review, disk.text, existing && isDirtyFileDraft(existing) ? fileDraftText(existing) : undefined) : {};
        return { key, request: reload, current, ...disk, ...location };
      }
      const result = await browserApi.goalFunctionSource(scope.projectId, scope.goalId, path, anchor!, ctl.signal);
      if (result.path !== path) return { key, request: reload, error: "The returned file does not match this location." };
      const { line } = result;
      if (!Number.isSafeInteger(line) || line < 1 || line > result.text.split(/\r\n|\r|\n/u).length) {
        return { key, request: reload, error: "This function has no verified source location." };
      }
      return { key, request: reload, text: result.text, line };
    };
    const revalidate = async () => {
      if (ctl.signal.aborted) return;
      if (inFlight) { pending = true; return; }
      inFlight = true;
      try {
        do {
          pending = false;
          if (current && (inAction.current || editorDrafts.isSaving(scopeKey, path))) {
            refreshAfterAction.current = true;
            return;
          }
          const before = actionVersion.current;
          const outcome = await load().catch(error => ({ key, request: reload, current, error: fileError(error) }) as ReadResult);
          if (ctl.signal.aborted) return;
          if (before !== actionVersion.current) {
            pending = true;
            continue;
          }
          if (current) {
            editorDrafts.adoptCleanDisk(scopeKey, path, outcome.writable);
            outcome.draftVersion = editorDrafts.read(scopeKey, path)?.version;
          }
          setRead(outcome);
        } while (pending);
      } finally { inFlight = false; }
    };
    refreshFile.current = () => { void revalidate(); };
    void revalidate();
    return () => ctl.abort();
  }, [path, anchor, key, current, scope.hostEpoch, scope.projectId, scope.goalId, scopeKey, editorDrafts, reload]);
  useGoalFileChanges(scope, visible && current !== undefined, [], current?.path, changes => {
    if (changes.file) refreshFile.current();
  });
  const entryPath = record?.path ?? path;
  const result = read?.key === key ? read : undefined;
  const checking = key !== undefined && (result === undefined || result.request !== reload || result.current !== current);
  const writable = result?.writable;
  const canEdit = draftPath !== undefined && writable !== undefined && !checking;
  const conflict = dirty && draft !== undefined && !saving && result?.draftVersion === draft.version
    && (writable ? writable.version !== draft.version : result.text !== undefined && result.text !== draft.base);
  const canSave = dirty && !saving && !failure && !conflict && canEdit && editingAction === null && comparison === undefined;
  const finishAction = () => {
    if (refreshAfterAction.current) {
      refreshAfterAction.current = false;
      refreshFile.current();
    }
  };
  function runEditorAction(mode: NonNullable<typeof editingAction>, act: () => Promise<void>) {
    if (inAction.current) return;
    inAction.current = true;
    actionVersion.current++;
    setEditingAction(mode);
    setFeedback(undefined);
    void act().catch(error => {
      const text = error instanceof BrowserApiError ? fileError(error) : "Could not read this file.";
      setFeedback({ text, error: true });
    }).finally(() => { inAction.current = false; setEditingAction(null); finishAction(); });
  }
  const setDisk = (disk: EditorSource, draftVersion: string) => {
    if (key !== undefined) setRead(previous => previous?.current === current
      ? { key, request: reload, current, text: disk.text, writable: disk, draftVersion } : previous);
  };
  const changeDraft = (text: string) => {
    if (draftPath === undefined || writable === undefined || !canEdit) return;
    const existing = editorDrafts.read(scopeKey, draftPath);
    if (!existing && text === writable.text.replace(/\r\n?/gu, "\n")) return;
    setFeedback(undefined);
    editorDrafts.change(scopeKey, draftPath, text, writable);
    if (isDirtyFileDraft(existing) && !isDirtyFileDraft(editorDrafts.read(scopeKey, draftPath))) refreshFile.current();
    if (!existing) onPinDraft();
  };
  const save = () => {
    if (draftPath === undefined || !canSave || inAction.current) return;
    const submitted = editorDrafts.beginSave(scopeKey, draftPath);
    if (!submitted) return;
    actionVersion.current++;
    const text = fileDraftText(submitted);
    setFeedback(undefined);
    void browserApi.saveGoalFile(scope.projectId, scope.goalId, draftPath, { text, version: submitted.version }).then(disk => {
      if (disk.path !== draftPath || disk.text !== text) throw new Error("Save response mismatch");
      setDisk(disk, disk.version);
      editorDrafts.acceptSave(scopeKey, draftPath, submitted, disk);
      setComparison(undefined);
    }).catch(error => {
      const message = !(error instanceof BrowserApiError) ? "Could not confirm the save. Check the disk file before trying again."
        : error.code === "file_access_denied" || error.code === "file_not_writable"
          ? "Could not replace this file. Your draft was kept. Copy it or compare with disk." : fileError(error);
      editorDrafts.failSave(scopeKey, draftPath, submitted, message);
    }).finally(finishAction);
  };
  const closeComparison = () => {
    setComparison(undefined);
    requestAnimationFrame(() => focusVisibleControl(compareButton.current, actionsButton.current, fileHeading.current));
  };
  const compareDisk = () => {
    if (draftPath === undefined || draft === undefined || checking || saving || inAction.current) return;
    runEditorAction("compare", async () => {
      const disk = await readCurrentFile(scope, draftPath);
      if (key !== undefined) setRead(previous => previous?.current === current
        ? { key, request: reload, current, ...disk, draftVersion: draft.version } : previous);
      setComparison(disk.text);
      // 只读正文不能解除保存失败，也不能签发新的草稿版本。
      if (disk.writable) editorDrafts.confirmDisk(scopeKey, draftPath, disk.writable.version, draft.generation);
    });
  };
  const copyDraft = async () => {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(fileDraftText(draft));
      setFeedback({ text: "Draft copied.", error: false });
    } catch {
      setFeedback({ text: "Could not access the clipboard. Select and copy the text in the editor.", error: true });
    }
  };
  const loadPrevious = () => {
    if (draftPath === undefined || writable === undefined || !canEdit || dirty || saving || conflict || failure) return;
    const baseline = draft?.version ?? writable.version;
    runEditorAction("previous", async () => {
      const disk = await browserApi.goalFileEditor(scope.projectId, scope.goalId, draftPath);
      if (disk.path !== draftPath) throw new Error("File location mismatch");
      setDisk(disk, baseline);
      if (disk.version !== baseline) {
        if (draft) setComparison(disk.text);
        return;
      }
      const previous = await browserApi.goalFilePrevious(scope.projectId, scope.goalId, draftPath);
      if (previous.path !== draftPath) throw new Error("File location mismatch");
      if (editorDrafts.read(scopeKey, draftPath) !== draft) return;
      if (!draft) editorDrafts.start(scopeKey, draftPath, disk);
      const retained = editorDrafts.read(scopeKey, draftPath);
      if (retained && editorDrafts.loadPrevious(scopeKey, draftPath, retained, previous.text)) {
        onPinDraft();
        setEditorReset(value => value + 1);
        setFeedback({ text: "Previous version loaded into the draft. Save to apply it.", error: false });
      }
    });
  };
  const discardDraft = () => {
    if (draftPath === undefined || inAction.current || saving) return;
    editorDrafts.discard(scopeKey, draftPath);
    setComparison(undefined);
    setFeedback(undefined);
    setEditorReset(value => value + 1);
    setReload(value => value + 1);
  };
  const relativeHistory = history && currentRelativePath(history.path, scope.root);
  const line = review && (checking || dirty) ? undefined : current?.line ?? result?.line;
  const invalidLine = line !== undefined && result?.text !== undefined && (line < 1 || line > result.text.split(/\r\n|\r|\n/u).length);
  const reviewing = comparison !== undefined && draft !== undefined;
  const retainedDraft = draft !== undefined && (dirty || saving || failure !== undefined) ? draft : undefined;
  const documentText = record?.text ?? retainedDraft?.text ?? result?.text;
  const hasMarkdownView = current !== undefined && documentText !== undefined && isMarkdownPath(current.path);
  const showingMarkdown = hasMarkdownView && !reviewing && markdownView === "preview";
  const hasDraftActions = dirty || conflict || failure !== undefined;
  const keepCompareVisible = reviewing || conflict || failure !== undefined;
  const discardLabel = dirty ? "Discard draft" : "Reload disk version";
  const requestDiscard = () => { if (dirty) setDiscard(true); else discardDraft(); };
  const fileStatus = editingAction === "compare" ? "Checking disk…"
    : checking && current ? "Checking file…"
    : dirty ? draft?.save?.kind === "saved" ? "Saved the submitted version. Newer edits are unsaved." : "Unsaved changes"
    : current && !canEdit && result?.text !== undefined ? "Read-only"
    : draft?.save?.kind === "saved" && !conflict ? "Saved to disk." : "";
  return <section className="goal-files-workbench dock-file-preview" aria-label="File Preview">
    {!current && <header className="dock-header files-toolbar">
      <h2 ref={fileHeading} tabIndex={-1}><Code2 size={16} aria-hidden="true" />File Preview</h2>
      {fn && onBackToArchitecture && <DockButton ref={back} label="Back to Architecture" onClick={onBackToArchitecture}>
        <ArrowLeft aria-hidden="true" />
      </DockButton>}
      {focusControl}
    </header>}
    <article className="files-document" data-current={current !== undefined || undefined} data-comparing={reviewing || undefined}
      aria-label={record ? "Run record" : fn ? "Function source" : "Current file"}>
      {entryPath ? <>
        <div className="files-document-tools">
          <div className="files-document-head">
            {current ? <>
              <h2 ref={fileHeading} tabIndex={-1} title={entryPath}>{entryPath}</h2>
              <div className="files-current-meta">
                <span role="status" className="files-draft-status">{fileStatus}</span>
                {scope.root === undefined ? <span className="files-execution-folder">Execution folder: Unavailable</span> :
                  <Tooltip>
                    <TooltipTrigger asChild><span tabIndex={0} className="files-execution-folder">
                      Execution folder: {pathDisplayName(scope.root)}
                    </span></TooltipTrigger>
                    <TooltipContent className="max-w-[min(36rem,90vw)] wrap-anywhere">
                      <div>{entryPath}</div><div>Execution folder: {scope.root}</div>
                    </TooltipContent>
                  </Tooltip>}
              </div>
            </> : <>
              <div className="files-document-kind">{record ? <History size={14} aria-hidden="true" /> : <Code2 size={14} aria-hidden="true" />}
                {record ? "Run record" : "Function source"}</div>
              <h3 title={entryPath}>{entryPath}</h3>
              {record ? <div className="file-read-meta"><span>Run {record.runId}</span><span>Event {record.sequence}</span>
                <span>Requested: {requestRange(record)}</span><span>Returned: {record.text ? `${record.startLine}–${record.endLine}` : "Empty"}</span>
                {record.eof && <span>EOF</span>}{record.truncated && <span>Truncated</span>}</div> : <div className="file-read-meta">
                {fn && <><span>{fn.title}</span>{line !== undefined && <span>Line {line}</span>}</>}
                <span title={scope.root}>Execution folder: {scope.root === undefined ? "Unavailable" : pathDisplayName(scope.root)}</span>
              </div>}
            </>}
            {record && relativeHistory && <DockButton label="Open current file"
              onClick={event => files?.open({ kind: "current", path: relativeHistory, line: record.startLine, record }, event.currentTarget)}>
              <Folder aria-hidden="true" />
            </DockButton>}
          </div>
          {current && <div className="files-draft-controls">
            {review && <Button variant="ghost" size="sm" type="button" className="files-back-to-diff" aria-label="Back to diff"
              onClick={event => files?.open(review.target, event.currentTarget)}>
              <ArrowLeft aria-hidden="true" /><span>Back to diff</span>
            </Button>}
            {history && <DockButton label="Back to Run record"
              onClick={event => files?.open({ kind: "record", record: history }, event.currentTarget)}>
              <History aria-hidden="true" />
            </DockButton>}
            {!reviewing && !showingMarkdown && attachments?.editable && documentText !== undefined &&
              <DockButton label="Add selection to Chat" disabled={attachments.loading}
                onClick={() => attachments.attachSelection(current.path, selectionControl.current?.())}><TextSelect aria-hidden="true" /></DockButton>}
            {!reviewing && !showingMarkdown && result?.text !== undefined &&
              <DockButton className="files-toolbar-find" label="Find in file" onClick={() => searchControl.current?.()}><Search aria-hidden="true" /></DockButton>}
            {hasMarkdownView && !reviewing &&
              <RadioGroup className="ui-segmented files-markdown-switch" aria-label="Markdown view"
                orientation="horizontal" value={markdownView} onValueChange={setMarkdownView}>
                <RadioGroupItem value="source" onClick={event => focusVisibleControl(event.currentTarget)}>Source</RadioGroupItem>
                <RadioGroupItem value="preview" onClick={event => focusVisibleControl(event.currentTarget)}>Preview</RadioGroupItem>
              </RadioGroup>}
            {canEdit && !reviewing && <Button variant="default" size="sm" title="Save file (Ctrl+S / Cmd+S)" aria-keyshortcuts="Control+S Meta+S" disabled={!canSave} onClick={save}>
              {saving ? "Saving…" : "Save"}
            </Button>}
            {draft && (hasDraftActions || reviewing) && <Button ref={compareButton} className={keepCompareVisible ? undefined : "files-inline-action"}
              variant="ghost" size="sm" disabled={checking || saving} aria-disabled={editingAction !== null || undefined} aria-expanded={reviewing}
              aria-controls={reviewing ? comparisonId : undefined} onClick={reviewing ? closeComparison : compareDisk}>
              {reviewing ? "Close comparison" : "Compare with disk"}
            </Button>}
            {!reviewing && <>
              {canEdit && (draft?.hasPrevious ?? writable?.hasPrevious) && !hasDraftActions && !saving &&
                <Button variant="ghost" size="sm" disabled={editingAction !== null} onClick={loadPrevious}>Load previous version</Button>}
              {(result?.readOnlyReason || (retainedDraft && result?.error)) && <Button ref={reloadButton} variant="ghost" size="sm" disabled={checking || saving}
                onClick={() => setReload(value => value + 1)}>Reload file</Button>}
              {hasDraftActions && <>
                {draft && <Button variant="ghost" size="sm" className="files-inline-action" onClick={copyDraft}>Copy draft</Button>}
                <Button ref={discardButton} className="files-inline-action" variant="ghost" size="sm" disabled={saving || editingAction !== null}
                  onClick={requestDiscard}>{discardLabel}</Button>
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <DockButton ref={actionsButton} className="files-actions-menu" label="File actions"><Ellipsis aria-hidden="true" /></DockButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" onCloseAutoFocus={event => {
                    if (discard || focusVisibleControl(comparisonRegion.current)) event.preventDefault();
                  }}>
                    {draft && !keepCompareVisible && <DropdownMenuItem disabled={checking || saving || editingAction !== null} onSelect={compareDisk}>Compare with disk</DropdownMenuItem>}
                    {draft && <DropdownMenuItem onSelect={copyDraft}>Copy draft</DropdownMenuItem>}
                    <DropdownMenuItem disabled={saving || editingAction !== null} onSelect={requestDiscard}>{discardLabel}</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>}
            </>}
            {focusControl}
          </div>}
        </div>
        {!checking && !failure && result?.notice && <p className="files-draft-note" role="status">{result.notice}</p>}
        {!checking && !failure && result?.readOnlyReason && <p className="files-draft-note" role="status">{result.readOnlyReason}</p>}
        {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "files-draft-conflict" : "files-draft-note"}>{feedback.text}</p>}
        {(failure || conflict) && <p role="alert" className="files-draft-conflict">
          {reviewing && <TriangleAlert size={14} aria-hidden="true" />}
          {failure?.message ?? "Disk changed. Draft kept."}
        </p>}
        {comparison !== undefined && draft && <FileComparison id={comparisonId} regionRef={comparisonRegion} disk={comparison}
          draft={fileDraftText(draft)} path={entryPath} onClose={closeComparison} />}
        {retainedDraft && result?.error && <p role="alert" className="files-draft-conflict">{result.error} Your draft was kept.</p>}
        {invalidLine && <p className="file-read-notice" role="status">The recorded line is no longer in this file.</p>}
        {documentText !== undefined ? <>
          <div className="files-editor-body" hidden={reviewing || showingMarkdown}>
            <Suspense fallback={<p role="status">Opening code…</p>}>
              <FileCode key={editorReset} path={entryPath} text={documentText}
                label={record ? "Recorded code" : fn ? "Function code" : "Current file code"}
                firstLine={record?.startLine} lastRecordedLine={record?.endLine} locate={invalidLine ? undefined : line} draftView={draftView}
                searchControl={current ? searchControl : undefined}
                selectionControl={current ? selectionControl : undefined}
                {...(canEdit && comparison === undefined ? { onEdit: changeDraft, onSave: save } : {})} />
            </Suspense>
          </div>
          {showingMarkdown && <section className="files-markdown-preview" aria-label="Markdown preview" data-selection-content tabIndex={0}>
            <div className="markdown-body">{documentText.trim() ? <FileMarkdown content={documentText} /> : <p>No content to preview.</p>}</div>
          </section>}
        </> : result?.error ? <div role="alert" className="ui-empty"><p>{result.error}</p>
          {!fn && <Button variant="outline" size="sm" onClick={() => setReload(n => n + 1)}>Reload file</Button>}</div> :
          <p className="ui-empty" role="status">{fn ? "Locating declaration…" : "Reading file…"}</p>}
      </> : <div className="ui-empty files-empty"><FolderTree size={25} aria-hidden="true" />
        {treeVisible ? <h3>Select a file</h3> : <Button variant="outline" size="sm" onClick={onTree}>Browse files</Button>}
      </div>}
    </article>
    <AlertDialog open={discard} onOpenChange={setDiscard}>
      <AlertDialogContent onCloseAutoFocus={event => {
        event.preventDefault();
        focusVisibleControl(discardButton.current, actionsButton.current, reloadButton.current, fileHeading.current);
      }}>
        <AlertDialogTitle>Discard this file draft?</AlertDialogTitle>
        <AlertDialogDescription>Unsaved edits will be removed. The current disk file will be reloaded, not changed.</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep editing</AlertDialogCancel>
          <AlertDialogAction onClick={discardDraft}>Discard draft</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}

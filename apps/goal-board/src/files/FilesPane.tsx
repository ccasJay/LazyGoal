import { lazy, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Code2, Folder, FolderTree, History, X } from "lucide-react";
import { Button } from "../components/ui/button";
import { DockButton } from "../components/DockChrome";
import { browserApi } from "../api";
import { pathDisplayName } from "../desktop-project-presentation";
import { FilesContext, type FilesScope } from "./files-context";
import { fileError } from "./file-errors";
import { currentRelativePath, type FileTarget } from "./files-state";
import { requestRange } from "./recorded-code";
import "./files.css";

const ReadOnlyCode = lazy(() => import("./ReadOnlyCode"));

type ReadResult = { key: string; text?: string; line?: number; error?: string };

/** 只读文件及签名函数的正文。树是独立区域，不会被打开正文的动作隐式扫描。 */
export default function FilesPane({ scope, target, onClose, onTree, focusBack = false }: {
  scope: FilesScope; target: FileTarget; onClose: () => void; onTree: () => void; focusBack?: boolean;
}) {
  const files = useContext(FilesContext);
  const current = target.kind === "current" ? target : undefined;
  const fn = target.kind === "function" ? target : undefined;
  const history = target.kind === "record" ? target.record : current?.record;
  const record = target.kind === "record" ? target.record : undefined;
  const [read, setRead] = useState<ReadResult>();
  const [reload, setReload] = useState(0);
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
    setRead(undefined);
    const request = anchor === undefined ? browserApi.goalFileText(scope.projectId, scope.goalId, path, ctl.signal)
      : browserApi.goalFunctionSource(scope.projectId, scope.goalId, path, anchor, ctl.signal);
    void request.then(result => {
      if (ctl.signal.aborted) return;
      if (result.path !== path) {
        setRead({ key, error: "The returned file does not match this location." });
        return;
      }
      if (anchor !== undefined) {
        const line = "line" in result ? result.line : undefined;
        if (typeof line !== "number" || !Number.isSafeInteger(line) || line < 1 || line > result.text.split(/\r\n|\r|\n/u).length) {
          setRead({ key, error: "This function has no verified source location." });
        } else setRead({ key, text: result.text, line });
      } else setRead({ key, text: result.text });
    }).catch(error => { if (!ctl.signal.aborted) setRead({ key, error: fileError(error) }); });
    return () => ctl.abort();
  }, [path, anchor, key, scope.hostEpoch, scope.projectId, scope.goalId, reload]);
  const entryPath = record?.path ?? path;
  const result = read?.key === key ? read : undefined;
  const relativeHistory = history && currentRelativePath(history.path, scope.root);
  const line = fn ? result?.line : current?.line;
  const invalidLine = line !== undefined && result?.text !== undefined && (line < 1 || line > result.text.split(/\r\n|\r|\n/u).length);
  return <section className="goal-files-workbench dock-file-preview" aria-label="File Preview" onKeyDown={event => {
    if (event.key !== "Escape" || event.defaultPrevented || event.target !== back.current) return;
    event.preventDefault(); onClose();
  }}>
    <header className="dock-header files-toolbar">
      <h2><Code2 size={16} aria-hidden="true" />File Preview</h2>
      <DockButton ref={back} label={fn ? "Back to Architecture" : "Close File Preview"} data-preview-return={fn ? true : undefined} onClick={onClose}>
        {fn ? <ArrowLeft aria-hidden="true" /> : <X aria-hidden="true" />}
      </DockButton>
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
        {invalidLine && <p className="file-read-notice" role="status">The recorded line is no longer in this file.</p>}
        {record || result?.text !== undefined ? <Suspense fallback={<p role="status">Opening code…</p>}>
          <ReadOnlyCode path={entryPath} text={record?.text ?? result!.text!} label={record ? "Recorded code" : fn ? "Function code" : "Current file code"}
            firstLine={record?.startLine} lastRecordedLine={record?.endLine} locate={invalidLine ? undefined : line} focus={fn === undefined} />
        </Suspense> : result?.error ? <div role="alert" className="ui-empty"><p>{result.error}</p>
          {!fn && <Button variant="outline" size="sm" onClick={() => setReload(n => n + 1)}>Reload file</Button>}</div> :
          <p className="ui-empty" role="status">{fn ? "Locating declaration…" : "Reading file…"}</p>}
      </> : <div className="ui-empty files-empty"><FolderTree size={25} aria-hidden="true" /><h3>Select a file to read</h3>
        <Button variant="outline" size="sm" onClick={onTree}>Browse files</Button>
      </div>}
    </article>
  </section>;
}

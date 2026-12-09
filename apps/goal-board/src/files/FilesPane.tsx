import { lazy, Suspense, useContext, useEffect, useRef, useState } from "react";
import { ArrowLeft, Code2, FolderTree, Folder, History, PanelLeftClose } from "lucide-react";
import { Button } from "../components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "../components/ui/sheet";
import { FilesContext, type FilesScope } from "./files-context";
import { FileTree, useFileTree } from "./FileTree";
import { currentRelativePath, type FileTarget } from "./files-state";
import { requestRange } from "./recorded-code";

const ReadOnlyCode = lazy(() => import("./ReadOnlyCode"));

export default function FilesPane({ scope, target, layout, onClose }: {
  scope: FilesScope; target: FileTarget; layout: "wide" | "medium" | "narrow"; onClose: () => void;
}) {
  const files = useContext(FilesContext);
  const [treeShown, setTreeShown] = useState(target.kind === "browse");
  const wide = layout === "wide";
  const [drawer, setDrawer] = useState(target.kind === "browse" && !wide);
  const treeButton = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const selectedFromDrawer = useRef(false);
  const tree = useFileTree(scope, wide ? treeShown : drawer);
  const current = target.kind === "current" ? target : undefined;
  const history = target.kind === "record" ? target.record : current?.record;
  const record = target.kind === "record" ? target.record : undefined;
  const path = current?.path;
  useEffect(() => {
    // Radix 在抽屉关闭时自行还焦；打开历史、空白布局时也要有可达的返回入口。
    if (target.kind === "browse" && !drawer) backButton.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => { if (wide) setDrawer(false); }, [wide]);
  const entryPath = record?.path ?? path;
  const relativeHistory = history && currentRelativePath(history.path, scope.root);
  const renderTree = () => <FileTree tree={tree} selected={path} onChoose={selected => {
    if (drawer) { selectedFromDrawer.current = true; setDrawer(false); }
    const trigger = treeButton.current ?? backButton.current;
    if (trigger) files?.open({ kind: "current", path: selected }, trigger);
  }} />;
  return <section className="goal-files-workbench" aria-label="Files">
    <div className="files-toolbar">
      <h2><Code2 size={17} aria-hidden="true" />Files</h2>
      <Button ref={treeButton} variant="ghost" size="sm" aria-expanded={wide ? treeShown : drawer} aria-label="File tree"
        onClick={() => wide ? setTreeShown(v => !v) : setDrawer(true)}>
        {wide && treeShown ? <PanelLeftClose size={16}/> : <FolderTree size={16}/>}<span>File tree</span>
      </Button>
      <Button ref={backButton} variant="ghost" size="sm" onClick={onClose}><ArrowLeft size={15}/>Back to chat</Button>
    </div>
    <div className="files-body">
      {wide && treeShown && <aside className="files-tree-panel" aria-label="File tree"><h3><Folder size={15}/>Execution folder</h3>{renderTree()}</aside>}
      {!wide && <Sheet open={drawer} onOpenChange={setDrawer}><SheetContent side="right" className="files-tree-sheet" aria-describedby={undefined}
        onCloseAutoFocus={event => {
          event.preventDefault();
          if (!selectedFromDrawer.current) treeButton.current?.focus({ preventScroll: true });
          selectedFromDrawer.current = false;
        }}><SheetTitle>File tree</SheetTitle>{renderTree()}</SheetContent></Sheet>}
      <article className="files-document" aria-label={record ? "Run record" : "Current file"}>
        {entryPath ? <>
          <div className="files-document-head">
            <div className="files-document-kind">{record ? <History size={14}/> : <Folder size={14}/>}{record ? "Run record" : "Current file"}</div>
            <h3 title={entryPath}>{entryPath}</h3>
            {record ? <div className="file-read-meta"><span>Run {record.runId}</span><span>Event {record.sequence}</span>
              <span>Requested: {requestRange(record)}</span><span>Returned: {record.text ? `${record.startLine}–${record.endLine}` : "Empty"}</span>
              {record.eof && <span>EOF</span>}{record.truncated && <span>Truncated</span>}</div> :
              <span className="files-root-label">Execution folder: {scope.root ?? "Unavailable"}</span>}
            {history && (record && relativeHistory || !record) && <Button variant="outline" size="sm" onClick={event =>
              files?.open(record && relativeHistory ? { kind: "current", path: relativeHistory, line: history.startLine, record: history } :
                { kind: "record", record: history }, event.currentTarget)}>
              {record ? "Open current file" : "Back to Run record"}
            </Button>}
          </div>
          {record && <Suspense fallback={<p role="status">Opening code…</p>}>
            <ReadOnlyCode path={record.path} text={record.text} label="Recorded code" firstLine={record.startLine} focus />
          </Suspense>}
        </> : <div className="ui-empty files-empty"><FolderTree size={25}/><h3>Select a file to read</h3>
          <p className="files-root-label">{scope.root ?? "No recorded execution folder"}</p>
          {(!wide || !treeShown) && <Button variant="outline" size="sm" onClick={() => wide ? setTreeShown(true) : setDrawer(true)}>Browse files</Button>}
        </div>}
      </article>
    </div>
  </section>;
}

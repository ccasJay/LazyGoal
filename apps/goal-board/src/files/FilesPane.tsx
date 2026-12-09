import { lazy, Suspense } from "react";
import { Button } from "../components/ui/button";
import { currentRelativePath, type FileTarget } from "./files-state";
import { requestRange } from "./recorded-code";
import type { FilesScope } from "./files-context";

const ReadOnlyCode = lazy(() => import("./ReadOnlyCode"));

export default function FilesPane({ scope, target, onClose }: {
  scope: FilesScope; target: FileTarget; layout: "wide" | "medium" | "narrow"; onClose: () => void;
}) {
  const r = target.kind === "record" ? target.record : null;
  return <section className="goal-files-workbench" aria-label="Files">
    <div className="ui-toolbar"><h2>Files</h2><Button variant="ghost" size="sm" onClick={onClose}>Back to chat</Button></div>
    {r ? <><header><strong>Run record</strong><code>{r.path}</code>
      <div className="file-read-meta"><span>Run {r.runId}</span><span>Event {r.sequence}</span><span>Requested: {requestRange(r)}</span>
        <span>Returned: {r.text ? `${r.startLine}–${r.endLine}` : "Empty"}</span>{r.eof && <span>EOF</span>}{r.truncated && <span>Truncated</span>}</div>
    </header><Suspense fallback={<p role="status">Opening code…</p>}><ReadOnlyCode key={JSON.stringify([r.runId,r.sequence])}
      path={currentRelativePath(r.path,scope.root) ?? r.path} text={r.text} label="Recorded code" firstLine={r.startLine} focus /></Suspense></> :
    <div className="ui-empty"><p>Select a file to read.</p></div>}
  </section>;
}

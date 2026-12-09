import { useContext, useEffect, useState } from "react";
import type { ActivityGroupMember } from "../activity-projector";
import { BrowserApiError, browserApi } from "../api";
import { Button } from "../components/ui/button";
import { FilesContext } from "./files-context";
import { currentRelativePath, type RecordedCode } from "./files-state";
import { previewLines, readRecordedCode, requestRange } from "./recorded-code";

export function RecordedReadCard({ member }: { member: ActivityGroupMember }) {
  const files = useContext(FilesContext);
  const mark = files?.watermarks.find(row => row.runId === member.runId)?.committedThroughSequence;
  const scope = files?.scope;
  const { actionId, isCommitted, status, runId, position } = member;
  const canRead = scope && isCommitted && status === "completed" && actionId && mark !== undefined;
  const identity = JSON.stringify([scope?.projectId, scope?.goalId, scope?.hostEpoch, runId, actionId, position.sequence, mark, Boolean(canRead)]);
  const [result, setResult] = useState<{ identity: string; record?: RecordedCode; error?: string }>();
  useEffect(() => {
    if (!scope || !canRead || !actionId || mark === undefined) return;
    const ctl = new AbortController();
    void readRecordedCode({ goalId: scope.goalId, runId, actionId, sequence: position.sequence, watermark: mark },
      (sequence, watermark) => browserApi.trajectoryDetail(scope.goalId, runId, sequence, watermark, ctl.signal, scope.projectId))
      .then(record => { if (!ctl.signal.aborted) setResult({ identity, record }); })
      .catch((e: unknown) => {
        const error = e instanceof BrowserApiError ? (e.status === 413 ? "The recorded detail is too large to preview." :
          e.status === 404 ? "This event is not in the committed record." : "Could not load this recorded read.") :
          e instanceof Error ? e.message : "No recorded read is available.";
        if (!ctl.signal.aborted) setResult({ identity, error });
      });
    return () => ctl.abort();
  }, [identity, canRead, actionId, mark, position.sequence, runId, scope?.projectId, scope?.goalId, scope?.hostEpoch]);
  if (!files || !scope) return null;
  const latest = result?.identity === identity ? result : undefined;
  if (!canRead || !latest?.record) return <p className="file-read-notice">{canRead ? latest?.error ?? "Loading recorded read…" : "No committed successful read is available."}</p>;
  const record = latest.record;
  const lines = previewLines(record);
  const relative = currentRelativePath(record.path, scope.root);
  return <div className="file-read-card">
    <strong>Recorded read</strong>
    <div className="file-read-meta"><span>Requested: {requestRange(record)}</span>
      <span>Returned: {record.text ? `${record.startLine}–${record.endLine}` : "Empty"}</span>
      {lines.length > 0 && <span>Preview: {record.startLine}–{record.startLine + lines.length - 1}</span>}
      {record.eof && <span>EOF</span>}{record.truncated && <span>Truncated</span>}
    </div>
    {lines.length > 0 ? <pre className="file-read-lines">{lines.map((line, i) =>
      <span key={i}><span aria-hidden="true" className="file-line-number">{record.startLine + i}</span>{line}{"\n"}</span>)}</pre> : <p>No text returned.</p>}
    <div className="file-read-actions"><Button variant="outline" size="sm" onClick={event => files.open({ kind: "record", record }, event.currentTarget)}>Open recorded code</Button>
      {relative && <Button variant="ghost" size="sm" onClick={event => files.open({ kind: "current", path: relative, line: record.startLine }, event.currentTarget)}>Open current file</Button>}</div>
  </div>;
}

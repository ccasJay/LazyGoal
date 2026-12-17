import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { ActivityGroupMember } from "../activity-projector";
import { BrowserApiError, browserApi } from "../api";
import { Button } from "../components/ui/button";
import { ReadOnlySnippet } from "../components/ReadOnlySnippet";
import { FilesContext } from "./files-context";
import { currentRelativePath, type RecordedCode } from "./files-state";
import { previewLines, previewText, readRecordedCode, requestRange } from "./recorded-code";

export function RecordedReadCard({ member, renderLifecycle }: { member: ActivityGroupMember; renderLifecycle: (verified: boolean) => ReactNode }) {
  const files = useContext(FilesContext);
  const latestMark = files?.watermarks.find(row => row.runId === member.runId)?.committedThroughSequence;
  const scope = files?.scope;
  const { actionId, isCommitted, status, runId, position } = member;
  const boundary = useRef<{ key: string; mark: number } | null>(null);
  const callKey = JSON.stringify([scope?.hostEpoch, scope?.projectId, scope?.goalId, runId, actionId, position.sequence]);
  // 已确认调用保留打开时的边界；后续 SSE 水位不会重取相同正文。
  const mark = boundary.current?.key === callKey ? boundary.current.mark : latestMark;
  const canRead = scope && isCommitted && status === "completed" && actionId && mark !== undefined;
  const identity = JSON.stringify([scope?.projectId, scope?.goalId, scope?.hostEpoch, runId, actionId, position.sequence, mark, Boolean(canRead)]);
  const [result, setResult] = useState<{ identity: string; record?: RecordedCode; error?: string }>();
  useEffect(() => {
    if (!scope || !canRead || !actionId || mark === undefined) return;
    const ctl = new AbortController();
    boundary.current = { key: callKey, mark };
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
  }, [identity, callKey, canRead, actionId, mark, position.sequence, runId, scope?.projectId, scope?.goalId, scope?.hostEpoch]);
  if (!files || !scope) return renderLifecycle(false);
  const latest = result?.identity === identity ? result : undefined;
  if (canRead && !latest) return <span className="sr-only" role="status" data-recorded-read-pending>Loading recorded read…</span>;
  if (!canRead || !latest?.record) return <>{renderLifecycle(false)}<p className="file-read-notice">{canRead ? latest?.error : "No committed successful read is available."}</p></>;
  const record = latest.record;
  const lines = previewLines(record);
  const relative = currentRelativePath(record.path, scope.root);
  return <>{renderLifecycle(true)}<div className="file-read-card">
    <strong>Recorded read</strong>
    <div className="file-read-meta"><span>Requested: {requestRange(record)}</span>
      <span>Returned: {record.text ? `${record.startLine}–${record.endLine}` : "Empty"}</span>
      {lines.length > 0 && <span>Preview: {record.startLine}–{record.startLine + lines.length - 1}</span>}
      {record.eof && <span>EOF</span>}{record.truncated && <span>Truncated</span>}
    </div>
    {lines.length > 0 ? <ReadOnlySnippet label="Recorded source" syntaxPath={record.path}
      text={previewText(record.text, lines)} lineRange={{ start: record.startLine, count: lines.length }} /> : <p>No text returned.</p>}
    <div className="file-read-actions"><Button variant="outline" size="sm" onClick={event => files.open({ kind: "record", record }, event.currentTarget)}>Open recorded code</Button>
      {relative && <Button variant="ghost" size="sm" onClick={event => files.open({ kind: "current", path: relative, line: record.startLine, record }, event.currentTarget)}>Open current file</Button>}</div>
  </div></>;
}

import { ReadOnlySnippet } from "./ReadOnlySnippet";
import { useContext, useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { BrowserProgramActivityCall, BrowserProgramActivityDetail } from "../../../../packages/web-contracts/src/index";
import type { ActivityGroupMember } from "../activity-projector";
import { BrowserApiError, browserApi } from "../api";
import { FilesContext } from "../files/files-context";
import type { TrajectoryJump } from "../trajectory-page-request";
import { Button } from "./ui/button";

const CALL_STATUS: Readonly<Record<BrowserProgramActivityCall["status"], string>> = {
  completed: "Succeeded",
  failed: "Failed",
  rejected: "Rejected",
  waiting: "Awaiting approval",
  "pending-result": "Result pending save",
  "outcome-unknown": "Result unknown",
  recorded: "No result recorded",
};

/** 加载这次展开所见的已提交程序记录；不读取运行目录，也不执行程序。 */
export function RecordedProgramDetails({ member, onOpenTrajectory }: {
  readonly member: ActivityGroupMember;
  readonly onOpenTrajectory?: (target: TrajectoryJump) => void;
}) {
  const context = useContext(FilesContext);
  const { actionId, isCommitted, position, runId, status } = member;
  const { projectId, goalId, hostEpoch } = context?.scope ?? {};
  const latestMark = context?.watermarks.find(row => row.runId === runId)?.committedThroughSequence;
  const terminal = status === "completed" || status === "failed" || status === "rejected";
  const key = JSON.stringify([hostEpoch, projectId, goalId, runId, actionId, position.sequence, terminal]);
  // 展开期间不因无关提交重复读账本；活动实际结算后以新的水位读取一次。
  const pinned = useRef<{ key: string; watermark: number } | null>(null);
  const watermark = pinned.current?.key === key ? pinned.current.watermark : latestMark;
  const readable = isCommitted && !!actionId && !!projectId && !!goalId && watermark !== undefined
    && position.sequence > 0 && position.sequence <= watermark;
  const [loaded, setLoaded] = useState<{ key: string; detail?: BrowserProgramActivityDetail; error?: string }>();
  useEffect(() => {
    if (!readable || !projectId || !goalId || !actionId || watermark === undefined) return;
    const controller = new AbortController();
    pinned.current = { key, watermark };
    void browserApi.programActivityDetail(projectId, goalId, runId, position.sequence, watermark, controller.signal)
      .then(detail => {
        if (controller.signal.aborted) return;
        if (detail.goalId !== goalId || detail.runId !== runId || detail.actionId !== actionId
            || detail.originSequence !== position.sequence || detail.committedThroughSequence !== watermark
            || detail.trajectorySequence > watermark || detail.calls?.entries.some(call => call.sequence > watermark)) {
          setLoaded({ key, error: "No matching program record is available." });
        } else {
          setLoaded({ key, detail });
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoaded({ key, error: error instanceof BrowserApiError && error.status === 404
          ? "No committed program record is available." : "Could not load the recorded program." });
      });
    return () => controller.abort();
  }, [readable, key, projectId, goalId, runId, actionId, position.sequence, watermark]);

  const current = readable && loaded?.key === key ? loaded : undefined;
  const detail = current?.detail;
  const canInspectEvent = isCommitted && watermark !== undefined && position.sequence > 0 && position.sequence <= watermark;
  const openEvent = onOpenTrajectory && canInspectEvent
    ? (sequence: number) => onOpenTrajectory({ runId, sequence, watermark }) : undefined;
  const calls = detail?.calls;
  const result = detail?.result;

  return <div className="timeline-program">
    {detail === undefined ? <small role="status">{current?.error ?? (readable
      ? "Loading recorded program…" : "No committed program record is available.")}</small> : <>
      <section className="timeline-program-section" aria-label="Program">
        <strong>Program</strong>
        {detail.code === undefined ? <small>No executed code was recorded.</small>
          : <ProgramPreview label="Program source" preview={detail.code} syntaxPath="program.js" />}
      </section>
      <section className="timeline-program-section" aria-label="Tool calls">
        <strong>Tool calls{calls?.complete ? ` (${calls.recordedCount})` : ""}</strong>
        {calls === undefined ? <small>Child call records are unavailable.</small>
          : calls.entries.length === 0 ? <small>{calls.complete ? "No child calls recorded." : "No child calls recorded at this point."}</small>
          : <ol className="timeline-program-calls">
            {calls.entries.map(call => <li key={call.callIndex}>
              <div className="timeline-program-call">
                <div><small>#{call.callIndex + 1}</small> <code>{call.toolId}</code>
                  {call.inputSummary !== undefined && <code className="timeline-program-call-input">{call.inputSummary}</code>}
                </div>
                <div><small className={`timeline-activity-status ${call.status}`}>{CALL_STATUS[call.status]}</small>
                  {call.retried && <small>Failed or repeated attempt</small>}
                </div>
                {call.summary !== undefined && <small>{call.summary}</small>}
              </div>
              {openEvent && <Button type="button" variant="ghost" size="icon" className="timeline-program-call-link"
                aria-label={`View tool call ${call.callIndex + 1} in Trajectory`}
                onClick={() => openEvent(call.sequence)}><ArrowUpRight aria-hidden="true" /></Button>}
            </li>)}
          </ol>}
        {calls !== undefined && calls.recordedCount > calls.entries.length && <small>
          Showing {calls.entries.length} of {calls.recordedCount} recorded calls. View the rest in Trajectory.
        </small>}
        {calls !== undefined && !calls.complete && calls.entries.length > 0 && <small>Only verified calls at this point are shown.</small>}
      </section>
      <section className="timeline-program-section" aria-label="Program result">
        <strong>{result?.kind === "failure" ? "Error" : result?.kind === "rejected" ? "Rejected" : "Returned"}</strong>
        {result === undefined ? <small>No committed return value is available.</small>
          : result.kind === "success" ? <ProgramPreview label="Program return value" preview={result.preview} syntaxPath="result.json" />
          : <div className="timeline-program-error">{result.message}{result.code && <code>{result.code}</code>}</div>}
      </section>
    </>}
    {openEvent !== undefined && <Button type="button" variant="ghost" size="sm" className="timeline-program-link"
      onClick={() => openEvent(detail?.trajectorySequence ?? position.sequence)}>View in Trajectory <ArrowUpRight aria-hidden="true" /></Button>}
  </div>;
}

function ProgramPreview({ label, preview, syntaxPath }: {
  readonly label: string;
  readonly preview: NonNullable<BrowserProgramActivityDetail["code"]>;
  readonly syntaxPath: string;
}) {
  return <>
    <ReadOnlySnippet label={label} text={preview.text} syntaxPath={syntaxPath} />
    {preview.truncated && <small>Preview truncated. View the full record in Trajectory.</small>}
  </>;
}

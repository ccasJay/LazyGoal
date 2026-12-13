import { useEffect, useState } from "react";
import type { BrowserGoalVerification, BrowserRunStatus } from "../../../../packages/web-contracts/src/index";
import { browserApi, PROJECT_FILE_SAVED } from "../api";
import type { TrajectoryJump } from "../trajectory-page-request";
import { Button } from "./ui/button";

type VerificationStatus = BrowserGoalVerification["requirements"][number]["status"];
type Reason = NonNullable<BrowserGoalVerification["requirements"][number]["reason"]>;

const labels: Record<VerificationStatus, string> = {
  passed: "Verified",
  failed: "Failed",
  unverified: "Not verified",
};
const explanation: Record<Reason, string> = {
  not_run: "No matching test execution was recorded.",
  partial_scope: "Some requested tests are not covered by confirmed results.",
  output_incomplete: "The command did not provide a complete passing test result.",
  workspace_changed: "Workspace files have changed since the saved test result.",
  workspace_unavailable: "The workspace could not be matched to the saved result.",
  scope_unspecified: "Use an explicit test command and target files to make this request verifiable.",
  history_partial: "No matching execution was found in the available history.",
};

export function GoalVerificationPanel({ projectId, goalId, runId, runStatus, sessionConfirmed, onOpenTrajectory }: {
  projectId: string;
  goalId: string;
  runId: string;
  runStatus: BrowserRunStatus;
  sessionConfirmed: boolean;
  onOpenTrajectory: (target: TrajectoryJump) => void;
}) {
  const [refresh, setRefresh] = useState(0);
  const refreshReport = () => setRefresh(value => value + 1);
  const key = JSON.stringify([projectId, goalId, runId, runStatus, sessionConfirmed, refresh]);
  const [result, setResult] = useState<{ key: string; error: boolean; report?: BrowserGoalVerification }>();

  useEffect(() => {
    const controller = new AbortController();
    void browserApi.goalVerification(projectId, goalId, runId, controller.signal).then(report => {
      if (!controller.signal.aborted) setResult({ key, error: false, report });
    }, () => {
      if (!controller.signal.aborted) setResult(previous => ({
        key,
        error: true,
        report: previous?.report?.goalId === goalId ? previous.report : undefined,
      }));
    });
    return () => controller.abort();
  }, [key, projectId, goalId, runId]);

  useEffect(() => {
    const savedFile = (event: Event) => {
      if (event instanceof CustomEvent && event.detail === projectId) refreshReport();
    };
    window.addEventListener(PROJECT_FILE_SAVED, savedFile);
    window.addEventListener("focus", refreshReport);
    return () => {
      window.removeEventListener(PROJECT_FILE_SAVED, savedFile);
      window.removeEventListener("focus", refreshReport);
    };
  }, [projectId]);

  const report = result?.report;
  if (report === undefined || report.goalId !== goalId || report.requirements.length === 0) return null;
  const loading = result?.key !== key;
  const stale = !sessionConfirmed || loading || result?.error === true || runStatus === "running" || runStatus === "created";
  const status = report.requirements.some(check => check.status === "failed") ? "failed"
    : report.requirements.every(check => check.status === "passed") ? "passed" : "unverified";
  const updateNotice = loading ? "Checking saved verification…"
    : result?.error ? "Could not refresh verification."
      : !sessionConfirmed ? "Waiting for the latest Goal state."
        : stale ? "This Run is still active." : undefined;

  return (
    <details className="goal-verification" aria-label="Test verification">
      <summary>
        <strong>Test verification</strong>
        <span className={`goal-verification-status ${stale ? "unverified" : status}`}>{stale ? "Needs recheck" : labels[status]}</span>
      </summary>
      <div className="goal-verification-body">
        {updateNotice && <p role="status">{updateNotice}</p>}
        <ul className="goal-verification-checks">
          {report.requirements.map(check => (
            <li key={check.id}>
              <strong>{check.scopes.length === 0 ? "Requested tests" : check.scopes.map(scope => scope === "." ? "Project tests" : scope).join(", ")}</strong>
              <span className={`goal-verification-status ${stale ? "unverified" : check.status}`}>{stale ? "Needs recheck" : labels[check.status]}</span>
              {!stale && check.reason !== null && <p>{explanation[check.reason]}</p>}
              {!stale && check.unverifiedScopes.length > 0 && (
                <p>Not confirmed: {check.unverifiedScopes.map(scope => scope === "." ? "Project tests" : scope).join(", ")}</p>
              )}
            </li>
          ))}
        </ul>
        {report.evidence.length > 0 && <ul className="goal-verification-history" aria-label="Recorded test executions">
          {report.evidence.map(attempt => (
            <li key={`${attempt.runId}:${attempt.sequence}`}>
              <Button type="button" size="sm" variant="ghost" onClick={() => onOpenTrajectory({
                runId: attempt.runId, sequence: attempt.sequence, watermark: attempt.watermark,
              })}>Run {attempt.runNumber} record</Button>
              <code>{attempt.command}</code>
              <p>
                Exit code {attempt.exitCode}
                {attempt.counts !== null && `, ${attempt.counts.passed} passed, ${attempt.counts.failed} failed out of ${attempt.counts.tests}`}
                {attempt.counts === null && ", no test counts recorded"}
                {attempt.counts !== null && attempt.counts.skipped > 0 && `, ${attempt.counts.skipped} skipped`}
                {(!attempt.current || stale) && ". Historical result"}
              </p>
            </li>
          ))}
        </ul>}
        {report.historyPartial && <p>Older or unreadable execution history is not included.</p>}
        <Button type="button" size="sm" variant="ghost" disabled={loading} onClick={refreshReport}>Refresh verification</Button>
      </div>
    </details>
  );
}

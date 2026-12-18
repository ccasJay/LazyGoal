import React, { useContext, useState } from "react";
import { FileDiff, FileText } from "lucide-react";
import type { SessionTimelineEntry } from "../session-timeline";
import { FilesContext } from "../files/files-context";
import { actOnRunArtifact } from "../api";
import { Button } from "./ui/button";
import { ContextualActionMenu } from "./ContextualActionMenu";

type RunEntry = Extract<SessionTimelineEntry, { kind: "run" }>;

function reviewLabel(summary: RunEntry["netChanges"]) {
  if (!summary) return "Review changes";
  if (summary.status === "unavailable") return "Diff unavailable";
  if (summary.status === "complete" && summary.fileCount === 0) return null;
  const count = summary.fileCount;
  if (count === undefined) return "Review changes (partial)";
  return `Review ${count} ${count === 1 ? "file" : "files"}${summary.status === "partial" ? " (partial)" : ""}`;
}

/** 产物只包含适合在本机打开的文件；审阅不以产物非空为前提，例如只删除文件的 Run。 */
export function RunArtifacts({ goalId, run }: { goalId: string; run: RunEntry }) {
  const { runId, artifactPaths: paths } = run;
  const runNumber = run.position.runOrder + 1;
  const files = useContext(FilesContext);
  const current = files?.scope.goalId === goalId ? files : null;
  const through = current?.watermarks.find(entry => entry.runId === runId)?.committedThroughSequence;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(path: string, action: "open" | "reveal") {
    if (!current || busy) return;
    setBusy(true);
    setError(null);
    try {
      await actOnRunArtifact(current.scope.projectId, goalId, runId, path, action);
    } catch (cause) {
      setError(cause instanceof Error && cause.message === "artifact_not_found"
        ? `This file is no longer available: ${path}`
        : `Could not ${action === "open" ? "open" : "reveal"} ${path}.`);
    } finally {
      setBusy(false);
    }
  }

  const label = reviewLabel(run.netChanges?.through === through ? run.netChanges : undefined);
  const review = !current || through === undefined ? null
    : label === null
      ? paths?.length ? <span className="text-sm text-muted-foreground">No net changes</span> : null
      : <Button variant="ghost" size="sm" type="button" aria-label={`${label} for Run ${runNumber}`}
          onClick={event => current.open({ kind: "changes", runId, runNumber, through }, event.currentTarget)}>
          <FileDiff aria-hidden="true" />{label}
        </Button>;
  if (!paths?.length) return review;
  return (
    <section aria-label="Run files" className="run-artifacts">
      <div className="flex flex-wrap items-center justify-between"><strong>Files</strong>{review}</div>
      <ul>
        {paths.map(path => current ? (
          <ContextualActionMenu key={path} label={"File actions for " + path} disabled={busy}
            actions={[
              { id: "open", label: "Open externally", onSelect: () => void act(path, "open") },
              { id: "reveal", label: "Reveal in Finder", onSelect: () => void act(path, "reveal") },
            ]}
            renderRow={menuButton => <li>
              <Button type="button" variant="link" className="run-artifact-path" aria-label={"Open " + path + " in editor"}
                onClick={event => current.open({ kind: "current", path }, event.currentTarget)}>
                <FileText aria-hidden="true" />{path}
              </Button>
              {menuButton}
            </li>}
          />
        ) : <li key={path}><span className="run-artifact-path"><FileText size={14} aria-hidden="true" />{path}</span></li>)}
      </ul>
      {error !== null && <p role="alert">{error}</p>}
    </section>
  );
}

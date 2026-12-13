import React, { useContext, useState } from "react";
import { FileDiff, FileText } from "lucide-react";
import { FilesContext } from "../files/files-context";
import { actOnRunArtifact } from "../api";
import { Button } from "./ui/button";

/** 产物只包含适合在本机打开的文件；审阅不以产物非空为前提，例如只删除文件的 Run。 */
export function RunArtifacts({ goalId, runId, runNumber, paths }: {
  goalId: string; runId: string; runNumber: number; paths?: readonly string[];
}) {
  const files = useContext(FilesContext);
  const current = files?.scope.goalId === goalId ? files : null;
  const through = current?.watermarks.find(entry => entry.runId === runId)?.committedThroughSequence;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(path: string, action: "open" | "reveal") {
    setBusy(true);
    setError(null);
    try {
      await actOnRunArtifact(goalId, runId, path, action);
    } catch (cause) {
      setError(cause instanceof Error && cause.message === "artifact_not_found"
        ? `This file is no longer available: ${path}`
        : `Could not ${action === "open" ? "open" : "reveal"} ${path}.`);
    } finally {
      setBusy(false);
    }
  }

  const review = current && through !== undefined
    ? <Button variant="ghost" size="sm" type="button" aria-label={`Review changes for Run ${runNumber}`}
        onClick={event => current.open({ kind: "changes", runId, runNumber, through }, event.currentTarget)}>
        <FileDiff aria-hidden="true" />Review changes
      </Button>
    : null;
  if (!paths?.length) return review;
  return (
    <section aria-label="Run files" className="run-artifacts">
      <div className="flex flex-wrap items-center justify-between"><strong>Files</strong>{review}</div>
      <ul>
        {paths.map(path => (
          <li key={path}>
            {current ? <Button type="button" variant="link" className="run-artifact-path" aria-label={`Open ${path} in editor`}
              onClick={event => current.open({ kind: "current", path }, event.currentTarget)}>
              <FileText aria-hidden="true" />{path}
            </Button> : <span className="run-artifact-path"><FileText size={14} aria-hidden="true" />{path}</span>}
            <div className="run-artifact-actions">
              <Button size="sm" variant="ghost" type="button" disabled={busy} aria-label={`Open ${path} externally`} onClick={() => void act(path, "open")}>Open externally</Button>
              <Button size="sm" variant="ghost" type="button" disabled={busy} aria-label={`Reveal ${path} in Finder`} onClick={() => void act(path, "reveal")}>Reveal in Finder</Button>
            </div>
          </li>
        ))}
      </ul>
      {error !== null && <p role="alert">{error}</p>}
    </section>
  );
}

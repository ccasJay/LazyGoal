import { useState } from "react";
import { FileText } from "lucide-react";
import { actOnRunArtifact } from "../api";
import { Button } from "./ui/button";

/** 按 Run 显示已提交工具产物并转发用户选择的本机操作。 */
export function RunArtifacts({ goalId, runId, paths }: { goalId: string; runId: string; paths: readonly string[] }) {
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

  return (
    <section aria-label="Run files" className="run-artifacts">
      <strong>Files</strong>
      <ul>
        {paths.map(path => (
          <li key={path}>
            <span className="run-artifact-path"><FileText size={14} aria-hidden="true" />{path}</span>
            <div className="run-artifact-actions">
              <Button size="sm" variant="ghost" type="button" disabled={busy} aria-label={`Open file ${path}`} onClick={() => void act(path, "open")}>Open file</Button>
              <Button size="sm" variant="ghost" type="button" disabled={busy} aria-label={`Reveal ${path} in Finder`} onClick={() => void act(path, "reveal")}>Reveal in Finder</Button>
            </div>
          </li>
        ))}
      </ul>
      {error !== null && <p role="alert">{error}</p>}
    </section>
  );
}

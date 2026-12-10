import { useEffect, useState } from "react";

import type { BrowserGoalSession, BrowserRunSpecDraft } from "../../../packages/web-contracts/src/index";
import { BrowserApiError, browserApi } from "./api";
import { Button } from "./components/ui/button";
import { Modal } from "./modal";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function draftError(error: unknown): string {
  if (error instanceof BrowserApiError && error.status === 404) return "This draft is no longer available.";
  if (error instanceof BrowserApiError && (error.status === 401 || error.status === 403)) {
    return "Access expired. Reopen LazyGoal Desktop.";
  }
  return "Could not load this draft.";
}

/**
 * 列出当前 Goal 中当前与历史 Run 已提交的规范草案，并提供只读查看。
 *
 * @remarks
 * 列表只消费已提交产物摘要；正文按 Run 身份单独读取并按记录摘要核验。
 * 没有已提交草案时不渲染。
 *
 * @example
 * ```tsx
 * <SpecDraftsPanel session={fullSession} />
 * ```
 */
export function SpecDraftsPanel({ session }: { readonly session: BrowserGoalSession }) {
  const drafts = session.specDrafts ?? [];
  const [openRunId, setOpenRunId] = useState<string | null>(null);
  if (drafts.length === 0) return null;
  const openDraft = drafts.find((draft) => draft.runId === openRunId);
  return (
    <section className="spec-drafts-panel" aria-labelledby="spec-drafts-title">
      <div className="panel-heading">
        <h3 id="spec-drafts-title">Spec drafts</h3>
        <span>{drafts.length}</span>
      </div>
      <ul className="spec-draft-list">
        {drafts.map((draft) => {
          const runIndex = session.runs.findIndex((run) => run.runId === draft.runId);
          return (
            <li key={draft.runId}>
              <div className="spec-draft-copy">
                <strong>{draft.feature}</strong>
                <span>{runIndex >= 0 ? `Run ${runIndex + 1}, ${formatBytes(draft.bytes)}` : formatBytes(draft.bytes)}</span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                className="secondary"
                onClick={() => setOpenRunId(draft.runId)}
              >Open</Button>
            </li>
          );
        })}
      </ul>
      {openDraft !== undefined && (
        <SpecDraftViewer goalId={session.goalId} draft={openDraft} onClose={() => setOpenRunId(null)} />
      )}
    </section>
  );
}

function SpecDraftViewer({
  goalId,
  draft,
  onClose,
}: {
  readonly goalId: string;
  readonly draft: BrowserRunSpecDraft;
  readonly onClose: () => void;
}) {
  const [state, setState] = useState<
    | { readonly kind: "loading" }
    | { readonly kind: "ready"; readonly content: string }
    | { readonly kind: "error"; readonly message: string }
  >({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    setState({ kind: "loading" });
    void browserApi.specDraft(goalId, draft.runId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setState({ kind: "ready", content: result.content });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ kind: "error", message: draftError(error) });
      });
    return () => controller.abort();
  }, [goalId, draft.runId]);

  return (
    <Modal label={`Spec draft: ${draft.feature}`} className="spec-draft-modal" onClose={onClose}>
      <header className="spec-draft-header">
        <div>
          <h2>Spec draft</h2>
          <code>{draft.feature}</code>
        </div>
        <Button variant="ghost" size="sm" type="button" data-modal-autofocus onClick={onClose}>Close</Button>
      </header>
      {state.kind === "loading" ? <p className="panel-empty" role="status">Loading draft…</p>
        : state.kind === "error" ? <p className="exemption-error" role="alert">{state.message}</p>
          : <pre className="spec-draft-content" data-selection-content tabIndex={-1} aria-label={`Spec draft for ${draft.feature}`}>{state.content}</pre>}
    </Modal>
  );
}

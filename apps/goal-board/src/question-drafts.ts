import type { BrowserAskUserQuestion, BrowserGoalSessionState, BrowserInteractionView } from "../../../packages/web-contracts/src/index";
import { applyQuestionDraftEvent, createQuestionDraft, type QuestionDraftEvent, type QuestionDraftState } from "./interaction-state";

type QuestionIdentity = Pick<BrowserInteractionView, "goalId" | "runId" | "interactionId" | "requestId">;

/** 同一项目内的问卷身份；表单重建与草稿恢复使用同一组标识。 */
export function questionDraftKey(view: QuestionIdentity): string {
  return JSON.stringify([view.goalId, view.runId, view.interactionId, view.requestId]);
}

/**
 * 在应用窗口内保留待答问卷的编辑内容，不落盘、不保存确认状态，也不提交决定。
 *
 * @remarks
 * 每个项目的每条 Goal 同时只有一份有效问卷。仅用已提交的会话核对等待身份；
 * 切换视图、加载或读取失败都不是失效证据。迟到的决定只能清除原问卷。
 *
 * @example
 * ```ts
 * const drafts = createQuestionDrafts();
 * drafts.edit(projectId, view, questions, { kind: "move_question", delta: 1 });
 * ```
 */
export function createQuestionDrafts() {
  const entries = new Map<string, { key: string; draft: QuestionDraftState }>();
  const scope = (projectId: string, goalId: string) => JSON.stringify([projectId, goalId]);
  const listeners = new Set<() => void>();
  const notify = () => { for (const listener of listeners) listener(); };
  const read = (projectId: string, view: QuestionIdentity) => {
    const entry = entries.get(scope(projectId, view.goalId));
    return entry?.key === questionDraftKey(view) ? entry.draft : undefined;
  };
  return {
    read,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    edit(projectId: string, view: QuestionIdentity, questions: readonly BrowserAskUserQuestion[], event: QuestionDraftEvent) {
      const previous = read(projectId, view) ?? createQuestionDraft();
      const draft = applyQuestionDraftEvent(previous, questions, event);
      if (draft === previous) return;
      entries.set(scope(projectId, view.goalId), { key: questionDraftKey(view), draft });
      notify();
    },
    clear(projectId: string, view: QuestionIdentity) {
      if (read(projectId, view) === undefined) return;
      entries.delete(scope(projectId, view.goalId));
      notify();
    },
    reconcile(projectId: string, session: Pick<BrowserGoalSessionState, "goalId" | "interaction">) {
      const view = session.interaction;
      if (view?.kind === "question" && read(projectId, view) !== undefined) return;
      if (entries.delete(scope(projectId, session.goalId))) notify();
    },
  };
}

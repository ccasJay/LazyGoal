import { ReadOnlySnippet } from "./components/ReadOnlySnippet";
import type { createQuestionDrafts } from "./question-drafts";
import { Alert } from "./components/ui/alert";
import { RadioGroup, RadioGroupItem } from "./components/ui/radio-group";
import { Checkbox } from "./components/ui/checkbox";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "./components/ui/collapsible";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Textarea } from "./components/ui/textarea";
import { Label } from "./components/ui/label";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, CircleHelp, Eye, Loader, Shield, ShieldAlert, Zap } from "lucide-react";

import type {
  BrowserActionReview,
  BrowserAskUserQuestion,
  BrowserJsonValue,
  BrowserInteractionDetail,
  BrowserInteractionView,
  BrowserPendingAction,
} from "../../../packages/web-contracts/src/index";
import { BrowserApiError, browserApi } from "./api";
import {
  answeredQuestionCount,
  buildAnswers,
  canSubmitAnswers,
  canSubmitDecision,
  createQuestionDraft,
  decisionSummary,
  isInvalidatingInteractionCode,
  isQuestionDraftEvent,
  needsVerification,
  questionDraftFor,
  resolveDecisionInputId,
  selectInteractionSubmission,
  type InteractionSubmissionState,
  type QuestionDraftEvent,
  type QuestionDraftState,
} from "./interaction-state";
import { errorMessage, toSessionInteractionResponse, type BrowserGoalInteractionCommand } from "./types";
import type { ControlIntents } from "./hooks/useControlIntents";
import { reviewOf } from "./control/results";
import { selectApprovalSession } from "./control/approval-session";

/** 完整审阅详情的加载结果。 */
type InteractionDetailState =
  | { readonly kind: "loading" }
  | { readonly kind: "ready"; readonly detail: BrowserInteractionDetail }
  | { readonly kind: "error"; readonly message: string };

/** 详情读取失败的稳定说明；读取失败保留等待，不降级为批准。 */
export function interactionDetailErrorText(error: string): string {
  switch (error) {
    case "interaction_details_unavailable":
      return "The complete request could not be loaded. Retry before making a decision.";
    case "goal_not_found":
      return "This Goal is no longer available in the current workspace.";
    default:
      return "This request changed. The latest saved state is being loaded.";
  }
}

/** 提交状态对应的状态播报文案。 */
export function submissionStatusText(state: InteractionSubmissionState): string {
  switch (state.phase) {
    case "editing":
      return "Not submitted yet.";
    case "submitting":
      return "Waiting for confirmation…";
    case "unverified":
      return "The result could not be confirmed. Check this decision before retrying.";
    case "accepted":
      return "Your decision was saved.";
    case "invalidated":
      return "This request is no longer current. The latest saved state is shown.";
  }
}

/** 已提交决定摘要条目；由交互区域上报给 Activity。 */
export interface AcceptedDecisionSummary {
  readonly interactionId: string;
  readonly runId: string;
  readonly summary: string;
}

/** 交互区域可处理的用户动作。 */
export type QuestionViewEvent =
  | { readonly kind: "move_question"; readonly delta: number }
  | { readonly kind: "toggle_option"; readonly questionId: string; readonly optionId: string; readonly checked: boolean }
  | { readonly kind: "other_text"; readonly questionId: string; readonly value: string }
  | { readonly kind: "mode"; readonly mode: "answers" | "reply" }
  | { readonly kind: "reply_text"; readonly value: string }
  | { readonly kind: "submit_answers" }
  | { readonly kind: "submit_reply" }
  | { readonly kind: "request_skip" }
  | { readonly kind: "confirm_skip" }
  | { readonly kind: "cancel_skip" }
  | { readonly kind: "verify" }
  | { readonly kind: "retry" }
  | { readonly kind: "stop" };

/** 工具／沙箱审批与结果恢复区域的用户动作。 */
export type ActionViewEvent =
  | { readonly kind: "scope"; readonly scope: "action" | "goal" | "workspace" }
  | { readonly kind: "submit_approve" }
  | { readonly kind: "edit_toggle"; readonly editing: boolean }
  | { readonly kind: "edit_text"; readonly value: string }
  | { readonly kind: "preview" }
  | { readonly kind: "submit_approve_revision" }
  | { readonly kind: "reject_text"; readonly value: string }
  | { readonly kind: "submit_reject" }
  | { readonly kind: "verify" }
  | { readonly kind: "retry" }
  | { readonly kind: "stop" };

/** 审批审阅结果的稳定错误说明；失败保留草稿与等待。 */
export function actionReviewErrorText(error: string): string {
  switch (error) {
    case "invalid_tool_input":
      return "These parameters are not valid for this tool. Fix the field and preview again.";
    case "tool_not_found":
      return "This tool is no longer available. Approve it unchanged or reject the action.";
    case "scope_unavailable":
    case "sandbox_scope_unavailable":
      return "Ongoing authorization is unavailable for this workspace. Approve the action once instead.";
    case "action_not_waiting":
      return "This request is no longer waiting for a decision. The latest saved state is being loaded.";
    case "action_id_mismatch":
      return "This request no longer matches the pending action. The latest saved state is being loaded.";
    case "goal_not_found":
      return "This Goal is no longer available in the current workspace.";
    case "stale_run":
      return "The session changed. The latest saved state is being loaded.";
    default:
      return "The proposed parameters could not be reviewed. Retry before making a decision.";
  }
}

/**
 * 新交互区域共用的只读展示上下文。
 *
 * @remarks
 * `stopOutcomeUnknown` 表示当前 Run 已有结果不明的暂停命令；停止按钮保持禁用，直到
 * 用户核验、沿用原身份重试或放弃该命令。
 *
 * @example
 * ```ts
 * const chrome: InteractionRegionChrome = {
 *   label: "question", busy: false, stopping: false, stopOutcomeUnknown: true,
 * };
 * ```
 */
export interface InteractionRegionChrome {
  readonly label: string;
  readonly stopping: boolean;
  readonly busy: boolean;
  readonly stopOutcomeUnknown: boolean;
}

/** 按稳定交互引用读取完整内容；仅在服务端确认引用已失效时通知调用方。 */
export function useInteractionDetail(view: BrowserInteractionView, onInvalidated?: () => void): {
  readonly state: InteractionDetailState;
  readonly reload: () => void;
} {
  const [state, setState] = useState<InteractionDetailState>({ kind: "loading" });
  const requestRef = useRef(0);

  const load = useCallback(() => {
    const request = requestRef.current + 1;
    requestRef.current = request;
    setState({ kind: "loading" });
    browserApi.readInteractionDetail(view.goalId, view.runId, view.interactionId).then((result) => {
      if (requestRef.current !== request) return;
      if (!result.ok && result.error !== "interaction_details_unavailable") onInvalidated?.();
      setState(result.ok
        ? { kind: "ready", detail: result.detail }
        : { kind: "error", message: interactionDetailErrorText(result.error) });
    }).catch(() => {
      if (requestRef.current !== request) return;
      setState({ kind: "error", message: "The complete request could not be loaded. Retry before making a decision." });
    });
  }, [view.goalId, view.runId, view.interactionId, onInvalidated]);

  useEffect(() => {
    load();
    return () => { requestRef.current += 1; };
  }, [load]);

  return { state, reload: load };
}

/** 问答结果沿用会话消息；输入区摘要只留给需要保留决定记录的交互。 */
function shouldRecordDecisionSummary(command: BrowserGoalInteractionCommand): boolean {
  switch (command.kind) {
    case "answer_ask_user":
    case "reply_to_question":
    case "skip_question":
    case "approve_action":
    case "approve_action_revision":
      return false;
    default:
      return true;
  }
}

/** 统一交互提交与结果核验；冻结身份、复用原身份重试并保留编辑草稿。 */
export function useInteractionSubmission({
  view,
  control,
  onRefreshSession,
  onDecisionAccepted,
  onRequestClosed,
}: {
  readonly view: BrowserInteractionView;
  /** 即使已切换视图，也按原请求身份清除已结算的草稿。 */
  readonly onRequestClosed?: () => void;
  readonly control: ControlIntents;
  readonly onRefreshSession: () => Promise<void>;
  readonly onDecisionAccepted: (summary: AcceptedDecisionSummary) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const { view: goalView } = control.state;
  const { ownsView, currentState, submit, verify } = control;
  const isCurrentWait = useCallback(() => {
    const wait = currentState().snapshot?.goal.interaction;
    return goalView !== null && ownsView(goalView) && wait?.runId === view.runId
      && wait.interactionId === view.interactionId;
  }, [currentState, goalView, ownsView, view.interactionId, view.runId]);
  const derived = selectInteractionSubmission(control.state.intents, view, receiptErrorText);
  const submission: InteractionSubmissionState = error === null ? derived : { ...derived, error };

  const submitCommand = useCallback(async (command: BrowserGoalInteractionCommand): Promise<void> => {
    if (!isCurrentWait()) return;
    const inputId = resolveDecisionInputId(submission, command, () => crypto.randomUUID());
    setError(null);
    const receipt = await submit({
      kind: "session_input",
      intentId: inputId,
      goalId: view.goalId,
      input: {
        kind: "respond",
        inputId,
        runId: view.runId,
        requestId: view.requestId ?? view.actionId ?? "",
        response: toSessionInteractionResponse(command),
      },
    });
    if (receipt.status === "accepted" || receipt.status === "existing") {
      const result = receipt.result;
      if (result.kind === "session_input" && result.result.ok && result.result.receipt.status === "applied") onRequestClosed?.();
    } else if (receipt.status === "rejected" && isInvalidatingInteractionCode(receipt.error)) {
      onRequestClosed?.();
    }
    if (goalView === null || !ownsView(goalView)) return;
    if (receipt.status === "rejected") {
      setError(receiptErrorText(receipt.error));
      return;
    }
    if (receipt.status === "unknown") {
      setError("The decision result is unknown. Verify it before sending it again.");
      return;
    }
    if (shouldRecordDecisionSummary(command)) {
      onDecisionAccepted({ interactionId: view.interactionId, runId: view.runId, summary: decisionSummary(command) });
    }
    await onRefreshSession();
  }, [submission, view, goalView, ownsView, isCurrentWait, submit, onRefreshSession, onDecisionAccepted, onRequestClosed]);

  const verifyFrozen = useCallback(async (): Promise<void> => {
    if (submission.frozen === null || !isCurrentWait()) return;
    const verification = await verify(submission.frozen.inputId);
    if (verification === "applied") onRequestClosed?.();
    if (goalView === null || !ownsView(goalView)) return;
    if (verification === "not_applied") {
      setError("This decision was not saved. You can retry the same decision.");
      return;
    }
    if (verification === "unknown") {
      setError("The saved decision could not be read. Check again before sending anything else.");
      return;
    }
    setError(null);
    if (shouldRecordDecisionSummary(submission.frozen.command)) {
      onDecisionAccepted({
        interactionId: view.interactionId,
        runId: view.runId,
        summary: decisionSummary(submission.frozen.command),
      });
    }
    await onRefreshSession();
  }, [submission.frozen, view, goalView, ownsView, isCurrentWait, verify, onRefreshSession, onDecisionAccepted, onRequestClosed]);

  return { submission, submitCommand, verifyFrozen };
}

function receiptErrorText(code: string): string {
  if (code === "interaction_rejected") return "The decision was not saved. Edit it and submit again.";
  return errorMessage(new BrowserApiError(code, 409, false));
}

/** 已受理／失效的终态摘要：移除可操作表单，只保留决定记录。 */
function DecisionSettled({
  submission,
  label,
}: {
  submission: InteractionSubmissionState;
  label: string;
}) {
  const root = useRef<HTMLElement | null>(null);
  // 表单退场后把焦点交给仍留在原位的决定记录，避免键盘用户掉回 document.body。
  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section ref={root} tabIndex={-1} className="approval structured-form interaction-region" aria-label={label}>
      {submission.phase === "accepted" ? (
        <div className="interaction-accepted" role="status">
          <Check size={14} aria-hidden="true" /> {submissionStatusText(submission)}
        </div>
      ) : (
        <>
          <Alert variant="destructive" className="interaction-error" role="alert">{submission.error}</Alert>
          <p className="interaction-status" role="status">{submissionStatusText(submission)}</p>
        </>
      )}
    </section>
  );
}

function SubmissionStatus({
  submission,
  onEvent,
}: {
  submission: InteractionSubmissionState;
  onEvent: (event: { readonly kind: "verify" } | { readonly kind: "retry" }) => void;
}) {
  return (
    <>
      {submission.error !== null && (
        <Alert variant="destructive" className="interaction-error" role="alert">{submission.error}</Alert>
      )}
      <p className="interaction-status" role="status" aria-live="polite">
        {submissionStatusText(submission)}
      </p>
      {submission.phase !== "editing" && (
        <div className="interaction-resolve">
          <Button variant="ghost" size="sm" type="button" className="approval-primary" onClick={() => onEvent({ kind: "verify" })}>
            <Eye size={13} aria-hidden="true" /> Check saved decision
          </Button>
          {needsVerification(submission) && (
            <Button variant="ghost" size="sm" type="button" onClick={() => onEvent({ kind: "retry" })}>
              Retry the same decision
            </Button>
          )}
        </div>
      )}
    </>
  );
}

/** 停止 Run 的独立入口；只受停止状态限制，不受回答提交在途限制。 */
function StopRunButton({ stopping, stopOutcomeUnknown, onStop }: {
  stopping: boolean;
  stopOutcomeUnknown: boolean;
  onStop: () => void;
}) {
  return (
    <Button variant="ghost" size="sm" type="button" className="interaction-stop"
      aria-label={stopOutcomeUnknown ? "Stop run unavailable until the previous request is verified" : undefined}
      disabled={stopping || stopOutcomeUnknown} onClick={onStop}>
      {stopping ? "Stopping…" : "Stop run"}
    </Button>
  );
}

/** 问卷进度、已回答计数与独立停止入口。 */
function QuestionProgress({
  showProgress,
  currentIndex,
  questionCount,
  answeredCount,
  chrome,
  onStop,
}: {
  showProgress: boolean;
  currentIndex: number;
  questionCount: number;
  answeredCount: number;
  chrome: InteractionRegionChrome;
  onStop: () => void;
}) {
  return (
    <div className="question-progress">
      <div className={`question-progress-header ${showProgress ? "" : "without-progress"}`}>
        {showProgress && (
          <>
            <p className="question-progress-step" role="status" aria-live="polite">
              Question {currentIndex + 1} of {questionCount}
            </p>
            <span className="question-progress-answered">{answeredCount} answered</span>
          </>
        )}
        <StopRunButton stopping={chrome.stopping} stopOutcomeUnknown={chrome.stopOutcomeUnknown} onStop={onStop} />
      </div>
      {showProgress && (
        <progress className="question-progress-bar" value={currentIndex + 1} max={questionCount} aria-label="Question page progress" />
      )}
    </div>
  );
}

/** 多题问卷的翻页与最后一题提交入口。 */
function QuestionNavigation({
  questionCount,
  currentIndex,
  disabled,
  canSubmit,
  onMove,
  onSubmit,
}: {
  questionCount: number;
  currentIndex: number;
  disabled: boolean;
  canSubmit: boolean;
  onMove: (delta: number) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="question-page-actions">
      <Button variant="ghost" size="sm"
        type="button"
        disabled={disabled || currentIndex === 0}
        onClick={() => onMove(-1)}
      >
        Previous question
      </Button>
      <div className="question-page-next">
        {currentIndex < questionCount - 1 ? (
          <Button variant="ghost" size="sm"
            type="button"
            disabled={disabled}
            onClick={() => onMove(1)}
          >
            Next question
          </Button>
        ) : (
          <Button type="button" className="question-send" disabled={disabled || !canSubmit} onClick={onSubmit}>
            Send answers
          </Button>
        )}
      </div>
    </div>
  );
}

/** 逐题回答区域：空问卷提示、当前题目与多题翻页。 */
function QuestionAnswers({
  questions,
  currentIndex,
  draft,
  disabled,
  errorId,
  hasError,
  baseId,
  canSubmit,
  composerPopup,
  onEvent,
}: {
  questions: readonly BrowserAskUserQuestion[];
  currentIndex: number;
  draft: QuestionDraftState;
  disabled: boolean;
  errorId: string;
  hasError: boolean;
  baseId: string;
  canSubmit: boolean;
  composerPopup: boolean;
  onEvent: (event: QuestionViewEvent) => void;
}) {
  if (questions.length === 0) {
    return <p className="interaction-note">This questionnaire has no questions. Use Skip to continue.</p>;
  }
  const current = questions[currentIndex];
  return (
    <>
      {current !== undefined && (
        <QuestionField
          question={current}
          draft={questionDraftFor(draft, current.id)}
          describedBy={hasError ? errorId : undefined}
          disabled={disabled}
          baseId={baseId}
          navigation={composerPopup && questions.length > 1 ? (
            <div className="question-chevron-nav" role="group" aria-label="Question navigation">
              <Button variant="ghost" size="icon" type="button" aria-label="Previous question"
                disabled={disabled || currentIndex === 0} onClick={() => onEvent({ kind: "move_question", delta: -1 })}>
                <ChevronLeft aria-hidden="true" />
              </Button>
              <span role="status">{currentIndex + 1} of {questions.length}</span>
              <Button variant="ghost" size="icon" type="button" aria-label="Next question"
                disabled={disabled || currentIndex === questions.length - 1} onClick={() => onEvent({ kind: "move_question", delta: 1 })}>
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          ) : undefined}
          compact={composerPopup}
          onEvent={onEvent}
        />
      )}
      {!composerPopup && questions.length > 1 && (
        <QuestionNavigation
          questionCount={questions.length}
          currentIndex={currentIndex}
          disabled={disabled}
          canSubmit={canSubmit}
          onMove={(delta) => onEvent({ kind: "move_question", delta })}
          onSubmit={() => onEvent({ kind: "submit_answers" })}
        />
      )}
    </>
  );
}

/** 整体回复草稿；与逐题草稿互不影响。 */
function OverallReply({
  baseId,
  replyText,
  disabled,
  onChange,
}: {
  baseId: string;
  replyText: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="overall-reply">
      <Label htmlFor={`${baseId}-reply`}>Overall reply</Label>
      <Textarea
        id={`${baseId}-reply`}
        name="overall-reply"
        aria-label="Overall reply"
        aria-describedby={`${baseId}-reply-note`}
        value={replyText}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Explain what should happen instead of answering each question…"
      />
      <p className="interaction-note" id={`${baseId}-reply-note`}>
        This reply replaces the questionnaire.
      </p>
    </div>
  );
}

/** 提交错误、状态播报与核验／重试入口。 */
function QuestionSubmissionFeedback({
  submission,
  errorId,
  onEvent,
}: {
  submission: InteractionSubmissionState;
  errorId: string;
  onEvent: (event: QuestionViewEvent) => void;
}) {
  return (
    <>
      {submission.error !== null && (
        <Alert variant="destructive" className="interaction-error" id={errorId} role="alert">{submission.error}</Alert>
      )}
      <p className="interaction-status" role="status">
        {submission.phase === "editing" ? null : submissionStatusText(submission)}
      </p>
      {submission.phase !== "editing" && (
        <div className="interaction-resolve">
          <Button variant="ghost" size="sm" type="button" className="approval-primary" onClick={() => onEvent({ kind: "verify" })}>
            <Eye size={13} aria-hidden="true" /> Check saved decision
          </Button>
          {needsVerification(submission) && (
            <Button variant="ghost" size="sm" type="button" onClick={() => onEvent({ kind: "retry" })}>
              Retry the same decision
            </Button>
          )}
        </div>
      )}
    </>
  );
}

/** 回复方式切换、显式跳过确认与当前方式的提交按钮。 */
function QuestionDecisionActions({
  mode,
  questionCount,
  replyText,
  disabled,
  skipConfirmOpen,
  answerAction,
  onEvent,
}: {
  mode: QuestionDraftState["mode"];
  questionCount: number;
  replyText: string;
  disabled: boolean;
  skipConfirmOpen: boolean;
  answerAction?: ReactNode;
  onEvent: (event: QuestionViewEvent) => void;
}) {
  return (
    <div className="ask-user-actions">
      <Button variant="ghost" size="sm"
        type="button"
        disabled={disabled}
        onClick={() => onEvent({ kind: "mode", mode: mode === "answers" ? "reply" : "answers" })}
      >
        {mode === "answers" ? "Reply instead" : "Back to questions"}
      </Button>
      {!skipConfirmOpen ? (
        <Button variant="ghost" size="sm"
          type="button"
          className="interaction-skip"
          aria-expanded={false}
          disabled={disabled}
          onClick={() => onEvent({ kind: "request_skip" })}
        >
          Skip questionnaire
        </Button>
      ) : (
        <div className="skip-confirm" role="group" aria-label="Confirm skipping the questionnaire">
          <p>
            Skipping continues this Run without answers. The model is told that you did not answer and no options are
            chosen.
          </p>
          <Button variant="ghost" size="sm" type="button" className="approval-cancel" onClick={() => onEvent({ kind: "confirm_skip" })}>
            Confirm skip
          </Button>
          <Button variant="ghost" size="sm" type="button" onClick={() => onEvent({ kind: "cancel_skip" })}>Keep answering</Button>
        </div>
      )}
      {answerAction ?? (mode === "answers" && questionCount === 1 ? (
        <Button type="button" className="question-send" disabled={disabled} onClick={() => onEvent({ kind: "submit_answers" })}>
          Send answer
        </Button>
      ) : mode === "reply" ? (
        <Button
          type="button"
          className="question-send"
          disabled={disabled || replyText.trim().length === 0}
          onClick={() => onEvent({ kind: "submit_reply" })}
        >
          Send reply
        </Button>
      ) : null)}
    </div>
  );
}

/**
 * 问卷交互区域的纯展示视图。
 *
 * @remarks
 * 进度、逐题回答、整体回复、提交反馈与操作入口各自独立渲染；组件只发出事件，
 * 只有明确的提交或跳过操作才会产生决定。分页草稿、提交状态与完整详情由调用方
 * 提供。
 */
export function QuestionInteractionView({
  interactionId,
  detail,
  draft,
  submission,
  chrome,
  skipConfirmOpen,
  composerPopup = false,
  onEvent,
}: {
  interactionId: string;
  detail: Extract<BrowserInteractionDetail, { kind: "question" }>;
  draft: QuestionDraftState;
  submission: InteractionSubmissionState;
  chrome: InteractionRegionChrome;
  skipConfirmOpen: boolean;
  /** 在 Desktop 输入区上方显示精简问卷，并要求逐题回答后提交。 */
  composerPopup?: boolean;
  onEvent: (event: QuestionViewEvent) => void;
}) {
  const baseId = useId();
  const errorId = `${baseId}-error`;
  const questions = detail.questions;
  const currentIndex = Math.min(draft.currentIndex, Math.max(questions.length - 1, 0));
  const answeredCount = answeredQuestionCount(draft, questions);
  const locked = !canSubmitDecision(submission) && submission.phase !== "editing";
  const disabled = chrome.busy || locked;
  const showProgress = draft.mode === "answers" && questions.length > 1;
  const answers = composerPopup ? buildAnswers(draft, questions) : [];
  const unansweredIndex = composerPopup ? questions.findIndex(question => !answers.some(answer => answer.questionId === question.id)) : -1;
  const currentAnswered = answers.some(answer => answer.questionId === questions[currentIndex]?.id);
  const hasNext = currentIndex < questions.length - 1;
  const desktopAnswerAction = composerPopup && draft.mode === "answers" && questions.length > 0 ? (
    <Button type="button" className="question-send" disabled={disabled || !currentAnswered}
      onClick={() => {
        if (hasNext || unansweredIndex !== -1) {
          onEvent({ kind: "move_question", delta: hasNext ? 1 : unansweredIndex - currentIndex });
        } else {
          onEvent({ kind: "submit_answers" });
        }
      }}>
      {hasNext ? "Next" : unansweredIndex !== -1 && currentAnswered ? "Review unanswered"
        : questions.length === 1 ? "Send answer" : "Send answers"}
    </Button>
  ) : undefined;

  if (submission.phase === "accepted" || submission.phase === "invalidated") {
    return <DecisionSettled submission={submission} label="Interaction decision" />;
  }

  return (
    <section className="approval structured-form interaction-region question-region" aria-label="Questionnaire interaction">
      {!composerPopup && <QuestionProgress
        showProgress={showProgress}
        currentIndex={currentIndex}
        questionCount={questions.length}
        answeredCount={answeredCount}
        chrome={chrome}
        onStop={() => onEvent({ kind: "stop" })}
      />}
      {draft.mode === "answers" ? (
        <QuestionAnswers
          questions={questions}
          currentIndex={currentIndex}
          draft={draft}
          disabled={disabled}
          errorId={errorId}
          hasError={submission.error !== null}
          baseId={baseId}
          canSubmit={canSubmitAnswers(questions)}
          composerPopup={composerPopup}
          onEvent={onEvent}
        />
      ) : (
        <OverallReply
          baseId={baseId}
          replyText={draft.replyText}
          disabled={disabled}
          onChange={(value) => onEvent({ kind: "reply_text", value })}
        />
      )}
      <QuestionSubmissionFeedback submission={submission} errorId={errorId} onEvent={onEvent} />
      <QuestionDecisionActions
        mode={draft.mode}
        questionCount={questions.length}
        replyText={draft.replyText}
        disabled={disabled}
        skipConfirmOpen={skipConfirmOpen}
        answerAction={desktopAnswerAction}
        onEvent={onEvent}
      />
    </section>
  );
}

function QuestionField({
  question,
  draft,
  describedBy,
  disabled,
  baseId,
  compact,
  navigation,
  onEvent,
}: {
  question: BrowserAskUserQuestion;
  draft: ReturnType<typeof questionDraftFor>;
  describedBy?: string;
  disabled: boolean;
  baseId: string;
  compact: boolean;
  navigation?: ReactNode;
  onEvent: (event: QuestionViewEvent) => void;
}) {
  const questionId = `${baseId}-q-${question.id}`;
  const customInputId = `${questionId}-other`;
  const customInput = useRef<HTMLInputElement>(null);
  const questionHeading = useRef<HTMLElement>(null);
  const previousQuestionId = useRef(question.id);
  const selectedOption = draft.optionIds[0];
  const customSelected = selectedOption === undefined && draft.otherText !== null;
  const hasPresetRadio = !question.multiSelect && question.options.length > 0;
  const Options = hasPresetRadio ? RadioGroup : "div";

  useEffect(() => {
    if (previousQuestionId.current === question.id) return;
    previousQuestionId.current = question.id;
    if (compact && document.activeElement?.matches(".question-chevron-nav button:enabled")) return;
    questionHeading.current?.focus({ preventScroll: true });
  }, [compact, question.id]);

  function updateOtherText(value: string): void {
    onEvent({ kind: "other_text", questionId: question.id, value });
  }

  return (
    <fieldset className="question" disabled={disabled} aria-describedby={describedBy}>
      <legend className={compact ? "sr-only" : undefined}
        ref={node => { if (!compact) questionHeading.current = node; }} tabIndex={compact ? undefined : -1}>{question.header}</legend>
      {compact ? (
        <div className="question-popup-heading">
          <p id={`${questionId}-prompt`} ref={node => { questionHeading.current = node; }} tabIndex={-1}>{question.question}</p>
          {navigation}
        </div>
      ) : <p id={`${questionId}-prompt`}>{question.question}</p>}
      <Options className="question-options" {...(!hasPresetRadio ? {} : {
        "aria-labelledby": `${questionId}-prompt`,
        value: selectedOption === undefined ? customSelected ? "custom" : "" : `option:${selectedOption}`,
        disabled,
        onValueChange: (value: string) => {
          if (value === "custom") {
            updateOtherText(draft.otherText ?? "");
          } else {
            onEvent({ kind: "toggle_option", questionId: question.id, optionId: value.slice("option:".length), checked: true });
          }
        },
      })}>
        {question.options.map((option) => {
          const optionId = `${questionId}-o-${option.id}`;
          return (
            <Label className="answer-option" key={option.id} htmlFor={optionId}>
              {question.multiSelect ? <Checkbox id={optionId} name={questionId} checked={draft.optionIds.includes(option.id)} disabled={disabled}
                onCheckedChange={checked => onEvent({ kind: "toggle_option", questionId: question.id, optionId: option.id, checked: checked === true })} />
                : <RadioGroupItem id={optionId} value={`option:${option.id}`} />}
              <span><strong>{option.label}</strong>
                {option.description && <small>{option.description}</small>}
              </span>
            </Label>
          );
        })}
        <div className="other-answer">
          {hasPresetRadio && (
            <Label className="other-answer-choice" htmlFor={`${customInputId}-choice`}>
              <RadioGroupItem
                id={`${customInputId}-choice`}
                value="custom"
                aria-label="Custom answer"
                onClick={(event) => {
                  if (event.detail > 0) customInput.current?.focus();
                }}
              />
            </Label>
          )}
          <Label htmlFor={customInputId} className="sr-only">Write your own answer</Label>
          <Input
            ref={customInput}
            className="question-other-input"
            id={customInputId}
            name={customInputId}
            type="text"
            placeholder="Write your own answer…"
            value={draft.otherText ?? ""}
            disabled={disabled}
            onChange={(event) => updateOtherText(event.target.value)}
          />
        </div>
      </Options>
    </fieldset>
  );
}

/**
 * 工具／沙箱审批与结果恢复区域的纯展示视图。
 *
 * @remarks
 * 完整展示操作输入、申请能力与授权期限；默认单次，持续授权受完整审阅限制。
 * 结果未知时明确说明可能已执行及重复效果，只提供单次重试与拒绝，不提供持续
 * 授权或参数编辑。拒绝必须携带非空理由。
 */
export function ActionInteractionView({
  detail,
  summary,
  scope,
  rejection,
  editing,
  draftInput,
  review,
  reviewError,
  reviewing,
  submission,
  chrome,
  onEvent,
}: {
  detail: Extract<BrowserInteractionDetail, { kind: "action_approval" | "action_recovery" }>;
  summary: BrowserPendingAction | undefined;
  scope: "action" | "goal" | "workspace";
  rejection: string;
  editing: boolean;
  draftInput: string;
  review: BrowserActionReview | undefined;
  reviewError: string | undefined;
  reviewing: boolean;
  submission: InteractionSubmissionState;
  chrome: InteractionRegionChrome;
  onEvent: (event: ActionViewEvent) => void;
}) {
  const baseId = useId();
  const headingId = `${baseId}-heading`;
  const reasonId = "action-reason";
  const recovery = detail.kind === "action_recovery";
  const locked = submission.phase !== "editing";
  const persistentDisabled = recovery || chrome.busy || locked;
  const targetPath = summary?.targetPath;
  const pathAuthorization = targetPath !== undefined && (detail.toolId === "write_file" || detail.toolId === "edit_file");

  if (submission.phase === "accepted" || submission.phase === "invalidated") {
    return <DecisionSettled submission={submission} label="Action decision" />;
  }

  return (
    <section className="approval structured-form action-approval interaction-region action-region" aria-labelledby={headingId}>
      <div className="approval-heading">
        <CircleHelp size={15} aria-hidden="true" />
        <strong id={headingId}>{recovery ? "Action result needs review" : "Your approval is needed"}</strong>
        <span className="action-summary"><Zap size={13} aria-hidden="true" />{detail.toolId}</span>
        <StopRunButton stopping={chrome.stopping} stopOutcomeUnknown={chrome.stopOutcomeUnknown} onStop={() => onEvent({ kind: "stop" })} />
      </div>
      <p className="interaction-kind-note">
        <Shield size={13} aria-hidden="true" />
        {detail.approvalKind === "sandbox" ? " Sandbox permission request." : " Tool permission request."}
      </p>
      {recovery && (
        <p className="interaction-warning" role="alert">
          This action may already have run. Retrying can execute it again and repeat its effects.
        </p>
      )}
      {targetPath !== undefined && <p className="action-target"><code>{targetPath}</code></p>}
      {summary?.inputSummary !== undefined && summary.inputSummary !== targetPath && (
        <p className="action-target">{summary.inputSummary}</p>
      )}
      <details className="action-approval-details"
        open={recovery || detail.approvalKind === "sandbox" || (targetPath === undefined && !summary?.inputSummary)}>
        <summary>Tool details and approval scope</summary>
        {detail.parentProgram !== undefined && (
          <p>
            Program <code>{detail.parentProgram.actionId}</code>, call {detail.parentProgram.callNumber}.
            Review this operation on its own merits.
          </p>
        )}
        <div className="action-input-preview">
          <Label>Tool input</Label>
          <ReadOnlySnippet label="Tool input" text={formatToolInput(detail.input)} syntaxPath="input.json" />
        </div>
        {!recovery && (
          <section className="action-parameter-editor" aria-label="Edit tool parameters">
            {!editing ? (
              <Button variant="ghost" size="sm"
                type="button"
                disabled={chrome.busy || locked}
                onClick={() => onEvent({ kind: "edit_toggle", editing: true })}
              >
                Edit parameters
              </Button>
            ) : (
              <>
                <Label htmlFor={`${baseId}-edited-input`}>Edited tool parameters (JSON)</Label>
                <Textarea
                  id={`${baseId}-edited-input`}
                  name="edited-tool-input"
                  className="edited-tool-input"
                  value={draftInput}
                  disabled={chrome.busy || locked}
                  onChange={(event) => onEvent({ kind: "edit_text", value: event.target.value })}
                  spellCheck={false}
                />
                <div className="action-parameter-editor-actions">
                  <Button variant="ghost" size="sm"
                    type="button"
                    disabled={chrome.busy || locked || reviewing}
                    onClick={() => onEvent({ kind: "preview" })}
                  >
                    {reviewing ? "Reviewing…" : "Preview changes"}
                  </Button>
                  <Button variant="ghost" size="sm"
                    type="button"
                    disabled={chrome.busy || locked}
                    onClick={() => onEvent({ kind: "edit_toggle", editing: false })}
                  >
                    Cancel editing
                  </Button>
                </div>
              </>
            )}
          </section>
        )}
        {reviewError !== undefined && (
          <p className="interaction-warning" role="alert">{reviewError}</p>
        )}
        {review !== undefined && (
          <section className="action-review" aria-label="Reviewed changes">
            <h5>Reviewed changes</h5>
            <p>Scope: {review.scope === "action" ? "This action only"
              : review.scope === "goal" ? "This Goal" : "This project"}</p>
            <p>Network: {review.capability.network === "none" ? "None" : "All outbound"}</p>
            {review.capability.targetPaths.length > 0 && (
              <p>Targets: {review.capability.targetPaths.map((target) => <code key={target}>{target}</code>)}</p>
            )}
            {review.capability.extraFiles.length > 0 && (
              <ul>
                {review.capability.extraFiles.map((file) => (
                  <li key={file.canonicalPath}><code>{file.canonicalPath}</code>, {file.access}</li>
                ))}
              </ul>
            )}
            {review.requiresSandboxApproval && (
              <p>This scope needs sandbox permission and must be approved explicitly.</p>
            )}
            <Collapsible defaultOpen>
              <CollapsibleTrigger>Original parameters</CollapsibleTrigger><CollapsibleContent>
              <ReadOnlySnippet label="Original parameters" text={formatToolInput(review.originalInput)} syntaxPath="original.json" />
            </CollapsibleContent></Collapsible>
            <Collapsible defaultOpen>
              <CollapsibleTrigger>Final parameters</CollapsibleTrigger><CollapsibleContent>
              <ReadOnlySnippet label="Final parameters" text={formatToolInput(review.finalInput)} syntaxPath="final.json" />
            </CollapsibleContent></Collapsible>
          </section>
        )}
        {pathAuthorization && (
          <p className="path-permission-note">
            Ongoing permission for <code>{targetPath}</code> also allows later writes to this path with different content.
          </p>
        )}
        {summary?.sandboxReview !== undefined && (
          <section className="sandbox-review" aria-label="Sandbox scope">
            <h5>Requested sandbox scope</h5>
            <p>Network: {summary.sandboxReview.network === "none" ? "None" : "All outbound"}</p>
            {summary.sandboxReview.networkNotice !== undefined && <p>{summary.sandboxReview.networkNotice}</p>}
            {summary.sandboxReview.extraFiles.length > 0 && (
              <ul>
                {summary.sandboxReview.extraFiles.map((file) => (
                  <li key={file.canonicalPath}><code>{file.canonicalPath}</code>, {file.access}</li>
                ))}
              </ul>
            )}
          </section>
        )}
        {!recovery && (
          <RadioGroup asChild value={scope} onValueChange={value => onEvent({ kind: "scope", scope: value as "action" | "goal" | "workspace" })} disabled={chrome.busy || locked}><fieldset className="approval-scopes" disabled={chrome.busy || locked}>
            <legend>Allow this action</legend>
            <Label htmlFor={`${baseId}-scope-action`}>
              <RadioGroupItem id={`${baseId}-scope-action`} value="action" />
              <span><strong>Once</strong><small>Approve this action only.</small></span>
            </Label>
            <Label className={persistentDisabled ? "is-disabled" : ""} htmlFor={`${baseId}-scope-goal`}>
              <RadioGroupItem id={`${baseId}-scope-goal`} value="goal" disabled={persistentDisabled} />
              <span><strong>This Goal</strong><small>Allow matching actions in this session.</small></span>
            </Label>
            <Label className={persistentDisabled ? "is-disabled" : ""} htmlFor={`${baseId}-scope-workspace`}>
              <RadioGroupItem id={`${baseId}-scope-workspace`} value="workspace" disabled={persistentDisabled} />
              <span><strong>This project</strong><small>Allow matching actions in future Goals.</small></span>
            </Label>
          </fieldset></RadioGroup>
        )}
      </details>
      <SubmissionStatus submission={submission} onEvent={onEvent} />
      <div className="action-approval-actions">
        <Button variant="ghost" size="sm"
          type="button"
          className="approval-primary"
          disabled={chrome.busy || locked}
          onClick={() => onEvent({ kind: "submit_approve" })}
        >
          <Check size={13} aria-hidden="true" />
          {recovery ? "Retry action"
            : scope === "goal" ? "Approve for this Goal"
              : scope === "workspace" ? "Approve for this project"
                : "Approve once"}
        </Button>
        {!recovery && review !== undefined && (
          <Button variant="ghost" size="sm"
            type="button"
            className="approval-primary"
            disabled={chrome.busy || locked}
            onClick={() => onEvent({ kind: "submit_approve_revision" })}
          >
            <Check size={13} aria-hidden="true" />
            {scope === "goal" ? "Approve revision for this Goal"
              : scope === "workspace" ? "Approve revision for this project"
                : "Approve revision once"}
          </Button>
        )}
        <Collapsible className="action-rejection" defaultOpen={recovery}>
          <CollapsibleTrigger>Reject action</CollapsibleTrigger><CollapsibleContent>
          <div className="feedback-form">
            <Label htmlFor={reasonId}>Reason for rejecting</Label>
            <Textarea
              id={reasonId}
              name="action-reason"
              value={rejection}
              disabled={chrome.busy || locked}
              onChange={(event) => onEvent({ kind: "reject_text", value: event.target.value })}
              placeholder="Explain why this action should not run…"
            />
            <Button variant="ghost" size="sm"
              type="button"
              disabled={chrome.busy || locked || rejection.trim().length === 0}
              onClick={() => onEvent({ kind: "submit_reject" })}
            >
              {recovery ? "Do not run again" : "Reject action"}
            </Button>
          </div>
        </CollapsibleContent></Collapsible>
      </div>
    </section>
  );
}

/** 完整 canonical 工具输入的只读格式；空对象也明确展示。 */
function formatToolInput(input: unknown): string {
  try {
    return JSON.stringify(input, null, 2) ?? "{}";
  } catch {
    return "The complete input could not be displayed.";
  }
}

/** 读取已就绪的问答详情；加载中、失败或种类不匹配时返回 `undefined`。 */
function readyQuestionDetail(
  detail: InteractionDetailState,
): Extract<BrowserInteractionDetail, { kind: "question" }> | undefined {
  return detail.kind === "ready" && detail.detail.kind === "question"
    ? detail.detail
    : undefined;
}

/** 从详情状态读取当前问卷题目；未就绪或种类不匹配时返回空列表。 */
function questionsOf(detail: InteractionDetailState): readonly BrowserAskUserQuestion[] {
  return readyQuestionDetail(detail)?.questions ?? [];
}

/**
 * 问答交互区域容器。
 *
 * @remarks
 * 按稳定交互引用读取完整详情与窗口内的编辑草稿，提交状态来自统一控制意图。
 * 再次进入同一份问卷不恢复跳过确认，也不发送决定。
 * Desktop 浮层在请求待处理期间贴在输入区上方，翻页保留各题草稿。
 */
export function QuestionInteractionRegion({
  projectId,
  questionDrafts,
  view,
  chrome,
  popover,
  control,
  onRefreshSession,
  onInterrupt,
  onDecisionAccepted,
}: {
  projectId: string;
  questionDrafts: ReturnType<typeof createQuestionDrafts>;
  view: BrowserInteractionView;
  chrome: InteractionRegionChrome;
  /** 在 Desktop 输入区上方呈现持续可见的问答。 */
  popover: boolean;
  control: ControlIntents;
  onRefreshSession: () => Promise<void>;
  onInterrupt: () => Promise<void>;
  onDecisionAccepted: (summary: AcceptedDecisionSummary) => void;
}) {
  const { goalId, runId, interactionId, requestId: request } = view;
  const clearDraft = useCallback(() => {
    questionDrafts.clear(projectId, { goalId, runId, interactionId, requestId: request });
  }, [questionDrafts, projectId, goalId, runId, interactionId, request]);
  const { state: detail, reload } = useInteractionDetail(view, clearDraft);
  const { submission, submitCommand, verifyFrozen } = useInteractionSubmission({
    view, control, onRefreshSession, onDecisionAccepted, onRequestClosed: clearDraft,
  });
  const draft = useSyncExternalStore(questionDrafts.subscribe, () => questionDrafts.read(projectId, view)) ?? createQuestionDraft();
  const [skipConfirmOpen, setSkipConfirmOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const requestId = request ?? "";

  useEffect(() => {
    const panel = popoverRef.current;
    const sessionRoot = panel?.closest<HTMLElement>(".session");
    const anchor = panel?.parentElement;
    const timeline = sessionRoot?.querySelector<HTMLElement>(".timeline");
    const composer = sessionRoot?.querySelector<HTMLElement>(".composer-area");
    if (panel == null || anchor == null || timeline == null || composer == null) return;
    const measure = () => {
      const timelineBounds = timeline.getBoundingClientRect();
      const space = anchor.getBoundingClientRect().top - timelineBounds.top;
      panel.style.setProperty("--question-popup-space", `${Math.max(0, space - 12)}px`);
      const overlap = timelineBounds.bottom - panel.getBoundingClientRect().top;
      timeline.style.setProperty("--question-popup-overlap", `${Math.max(0, overlap)}px`);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(panel);
    resize.observe(composer);
    resize.observe(timeline);
    measure();
    return () => {
      resize.disconnect();
      timeline.style.removeProperty("--question-popup-overlap");
    };
  }, [popover]);

  const handlers = {
    submit_answers: () => {
      const questions = questionsOf(detail);
      const answers = buildAnswers(draft, questions);
      if (popover && (questions.length === 0 || answers.length !== questions.length)) return;
      void submitCommand({
        kind: "answer_ask_user",
        runId: view.runId,
        requestId,
        answers,
      });
    },
    submit_reply: () => {
      const content = draft.replyText.trim();
      if (content.length === 0) return;
      void submitCommand({ kind: "reply_to_question", runId: view.runId, requestId, content });
    },
    request_skip: () => setSkipConfirmOpen(true),
    cancel_skip: () => setSkipConfirmOpen(false),
    confirm_skip: () => {
      setSkipConfirmOpen(false);
      void submitCommand({ kind: "skip_question", runId: view.runId, requestId });
    },
    verify: () => { void verifyFrozen(); },
    retry: () => {
      if (submission.frozen !== null) void submitCommand(submission.frozen.command);
    },
    stop: () => { void onInterrupt(); },
  } satisfies Record<Exclude<QuestionViewEvent["kind"], QuestionDraftEvent["kind"]>, () => void>;

  function handleEvent(event: QuestionViewEvent): void {
    const ready = readyQuestionDetail(detail);
    if (ready === undefined) {
      if (event.kind === "stop") void onInterrupt();
      return;
    }
    if (isQuestionDraftEvent(event)) {
      questionDrafts.edit(projectId, view, ready.questions, event);
      if (event.kind === "mode") setSkipConfirmOpen(false);
      return;
    }
    handlers[event.kind]();
  }

  const content = (
    <QuestionRegionContent
      detail={detail}
      reload={reload}
      view={view}
      draft={draft}
      submission={submission}
      chrome={chrome}
      skipConfirmOpen={skipConfirmOpen}
      composerPopup={popover}
      onEvent={handleEvent}
      onInterrupt={onInterrupt}
    />
  );
  if (!popover) return content;
  return <div ref={popoverRef} className="question-popover">{content}</div>;
}

/** 详情就绪、失败与种类不匹配的渲染分支；事件处理留在区域容器中。 */
function QuestionRegionContent({
  detail,
  reload,
  view,
  draft,
  submission,
  chrome,
  skipConfirmOpen,
  composerPopup,
  onEvent,
  onInterrupt,
}: {
  detail: InteractionDetailState;
  reload: () => void;
  view: BrowserInteractionView;
  draft: QuestionDraftState;
  submission: InteractionSubmissionState;
  chrome: InteractionRegionChrome;
  skipConfirmOpen: boolean;
  composerPopup: boolean;
  onEvent: (event: QuestionViewEvent) => void;
  onInterrupt: () => Promise<void>;
}) {
  if (detail.kind === "loading") {
    return <InteractionLoading />;
  }
  if (detail.kind === "error") {
    return (
      <InteractionDetailFailure
        message={detail.message}
        stopping={chrome.stopping}
        stopOutcomeUnknown={chrome.stopOutcomeUnknown}
        onRetry={reload}
        onStop={composerPopup ? undefined : () => void onInterrupt()}
      />
    );
  }
  if (detail.detail.kind !== "question") {
    return <InteractionMismatch />;
  }
  return (
    <QuestionInteractionView
      interactionId={view.interactionId}
      detail={detail.detail}
      draft={draft}
      submission={submission}
      chrome={chrome}
      skipConfirmOpen={skipConfirmOpen}
      composerPopup={composerPopup}
      onEvent={onEvent}
    />
  );
}

/**
 * 工具／沙箱审批与结果恢复区域容器。
 *
 * @remarks
 * 完整输入来自身份匹配的详情读取；读取失败或引用变化时保留等待并禁用批准。
 * 结果未知只允许单次重试或拒绝，授权范围固定为本次。
 */
export function ActionInteractionRegion({
  view,
  summary,
  chrome,
  control,
  onRefreshSession,
  onInterrupt,
  onDecisionAccepted,
}: {
  view: BrowserInteractionView;
  summary: BrowserPendingAction | undefined;
  chrome: InteractionRegionChrome;
  control: ControlIntents;
  onRefreshSession: () => Promise<void>;
  onInterrupt: () => Promise<void>;
  onDecisionAccepted: (summary: AcceptedDecisionSummary) => void;
}) {
  const { state: detail, reload } = useInteractionDetail(view);
  const { submission, submitCommand, verifyFrozen } = useInteractionSubmission({ view, control, onRefreshSession, onDecisionAccepted });
  const [scope, setScope] = useState<"action" | "goal" | "workspace">("action");
  const [rejection, setRejection] = useState("");
  const [editing, setEditing] = useState(false);
  const [draftInput, setDraftInput] = useState("");
  const [reviewError, setReviewError] = useState<string | undefined>(undefined);
  const [invalidatedReviewId, setInvalidatedReviewId] = useState<string | undefined>(undefined);
  const identity = `${view.runId}:${view.interactionId}`;
  const actionId = summary?.actionId ?? view.actionId;
  const approval = actionId === undefined ? undefined : selectApprovalSession(control.state, actionId);
  const reviewing = approval?.phase === "reviewing";
  const review = approval !== undefined && approval.reviewIntentId !== invalidatedReviewId ? approval.review : undefined;
  useEffect(() => {
    setScope("action");
    setRejection("");
    setEditing(false);
    setDraftInput("");
    setInvalidatedReviewId(undefined);
    setReviewError(undefined);
  }, [identity]);

  // 再次编辑或更换期限都会让旧审阅结果失效。
  function invalidateReview(): void {
    setInvalidatedReviewId(approval?.reviewIntentId);
    setReviewError(undefined);
  }

  async function previewReview(actionId: string): Promise<void> {
    const parsed = parseEditedInput(draftInput);
    if (!parsed.ok) {
      setReviewError(parsed.message);
      return;
    }
    const receipt = await control.submit({
      kind: "action_review",
      intentId: crypto.randomUUID(),
      goalId: view.goalId,
      runId: view.runId,
      actionId,
      input: parsed.value as BrowserJsonValue,
      scope,
    });
    if (receipt.status === "rejected") {
      setReviewError(actionReviewErrorText(receipt.error));
      return;
    }
    if (receipt.status === "unknown") {
      setReviewError("The preview result is unknown. Reload the request before previewing again.");
      return;
    }
    if (reviewOf(receipt.result) === undefined) {
      setReviewError(actionReviewErrorText("review_unavailable"));
      return;
    }
    setReviewError(undefined);
  }

  function handleEvent(event: ActionViewEvent): void {
    switch (event.kind) {
      case "scope":
        setScope(event.scope);
        invalidateReview();
        return;
      case "edit_toggle": {
        const current = detail.kind === "ready"
          && (detail.detail.kind === "action_approval" || detail.detail.kind === "action_recovery")
          ? formatToolInput(detail.detail.input)
          : "";
        setEditing(event.editing);
        setDraftInput(event.editing ? current : "");
        invalidateReview();
        return;
      }
      case "edit_text":
        setDraftInput(event.value);
        invalidateReview();
        return;
      case "preview": {
        if (view.actionId === undefined) return;
        void previewReview(view.actionId);
        return;
      }
      case "submit_approve_revision": {
        if (view.actionId === undefined || review === undefined) return;
        void submitCommand({
          kind: "approve_action_revision",
          runId: view.runId,
          actionId: view.actionId,
          input: review.finalInput,
          reviewRef: review.reviewRef,
          scope,
        });
        return;
      }
      case "reject_text":
        setRejection(event.value);
        return;
      case "submit_approve":
        if (view.actionId === undefined) return;
        if (view.kind === "action_recovery") {
          const recoveryRef = detail.kind === "ready" && detail.detail.kind === "action_recovery"
            ? detail.detail.recoveryRef
            : undefined;
          if (recoveryRef === undefined) return;
          void submitCommand({
            kind: "retry_unknown_action",
            runId: view.runId,
            actionId: view.actionId,
            recoveryRef,
          });
          return;
        }
        void submitCommand({
          kind: "approve_action",
          runId: view.runId,
          actionId: view.actionId,
          scope,
        });
        return;
      case "submit_reject": {
        const reason = rejection.trim();
        if (reason.length === 0 || view.actionId === undefined) return;
        if (view.kind === "action_recovery") {
          const recoveryRef = detail.kind === "ready" && detail.detail.kind === "action_recovery"
            ? detail.detail.recoveryRef
            : undefined;
          if (recoveryRef === undefined) return;
          void submitCommand({
            kind: "decline_unknown_action_retry",
            runId: view.runId,
            actionId: view.actionId,
            recoveryRef,
            reason,
          });
          return;
        }
        void submitCommand({ kind: "reject_action", runId: view.runId, actionId: view.actionId, reason });
        return;
      }
      case "verify":
        void verifyFrozen();
        return;
      case "retry":
        if (submission.frozen !== null) void submitCommand(submission.frozen.command);
        return;
      case "stop":
        void onInterrupt();
        return;
    }
  }

  if (detail.kind === "loading") {
    return <InteractionLoading />;
  }
  if (detail.kind === "error") {
    return (
      <InteractionDetailFailure
        message={detail.message}
        stopping={chrome.stopping}
        stopOutcomeUnknown={chrome.stopOutcomeUnknown}
        onRetry={reload}
        onStop={() => void onInterrupt()}
      />
    );
  }
  if (detail.detail.kind !== "action_approval" && detail.detail.kind !== "action_recovery") {
    return <InteractionMismatch />;
  }
  return (
    <ActionInteractionView
      detail={detail.detail}
      summary={summary}
      scope={scope}
      rejection={rejection}
      editing={editing}
      draftInput={draftInput}
      review={review}
      reviewError={reviewError}
      reviewing={reviewing}
      submission={submission}
      chrome={chrome}
      onEvent={handleEvent}
    />
  );
}

/** 解析编辑后的 JSON 参数；解析失败给出可定位说明，不静默降级。 */
export function parseEditedInput(
  text: string,
): { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly message: string } {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { ok: false, message: "Enter the tool parameters as JSON before previewing." };
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return { ok: false, message: "Tool parameters must be a JSON object." };
    }
    return { ok: true, value: parsed };
  } catch {
    return { ok: false, message: "This is not valid JSON. Fix the syntax and preview again." };
  }
}

function InteractionLoading() {
  return (
    <section className="approval structured-form interaction-region" aria-busy="true">
      <p className="interaction-note">Loading the complete request…</p>
    </section>
  );
}

function InteractionDetailFailure({
  message,
  stopping,
  stopOutcomeUnknown,
  onRetry,
  onStop,
}: {
  message: string;
  stopping: boolean;
  stopOutcomeUnknown: boolean;
  onRetry: () => void;
  onStop?: () => void;
}) {
  return (
    <section className="approval structured-form interaction-region" role="alert">
      <div className="approval-heading">
        <ShieldAlert size={15} aria-hidden="true" />
        <strong>The request could not be loaded</strong>
      </div>
      <p>{message}</p>
      <Button variant="ghost" size="sm" type="button" onClick={onRetry}>
        <Loader size={13} aria-hidden="true" /> Retry loading
      </Button>
      {onStop !== undefined && <StopRunButton stopping={stopping} stopOutcomeUnknown={stopOutcomeUnknown} onStop={onStop} />}
    </section>
  );
}

function InteractionMismatch() {
  return (
    <section className="approval structured-form interaction-region" role="alert">
      <p>The saved request no longer matches this form. The latest state is being loaded.</p>
    </section>
  );
}

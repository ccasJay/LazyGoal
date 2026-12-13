import type { BrowserAskUserAnswer, BrowserAskUserQuestion, BrowserSessionInteractionResponse } from "../../../packages/web-contracts/src/index";
import type { BrowserGoalInteractionCommand } from "./types";
import { fromSessionInteractionResponse } from "./types";
import type { ControlIntentState } from "./control/types";

type QuestionAnswerDraft = {
  readonly optionIds: readonly string[];
  readonly otherText: string | null;
};

/**
 * 当前问卷的逐题答案和整体回复草稿。
 *
 * @remarks
 * 单选题选中预设选项时仍保留自定义文本，仅提交选中的答案。
 * 切换问题、回复方式或会话时保留草稿。同一窗口只为仍待答的原问卷恢复内容。
 *
 * @example
 * ```ts
 * const draft: QuestionDraftState = createQuestionDraft();
 * ```
 */
export interface QuestionDraftState {
  readonly answers: Readonly<Record<string, QuestionAnswerDraft>>;
  readonly mode: "answers" | "reply";
  readonly replyText: string;
  readonly currentIndex: number;
}

/** 创建空问卷草稿；新请求必须使用全新草稿，不复用旧交互内容。 */
export function createQuestionDraft(): QuestionDraftState {
  return { answers: {}, mode: "answers", replyText: "", currentIndex: 0 };
}

/** 读取某题的当前草稿；没有回答时返回空选择。 */
export function questionDraftFor(
  state: QuestionDraftState,
  questionId: string,
): QuestionAnswerDraft {
  return state.answers[questionId] ?? { optionIds: [], otherText: null };
}

/**
 * 判断某题是否已作答。
 *
 * @remarks
 * 只有选中选项或填写非空 Other 文本才计为已回答。空题只计入未回答，不阻止整份
 * 问卷提交；提交载荷不会为其伪造选项，Runtime 会保留未回答语义。
 */
export function isQuestionAnswered(state: QuestionDraftState, question: BrowserAskUserQuestion): boolean {
  const draft = questionDraftFor(state, question.id);
  return draft.optionIds.length > 0 || Boolean(draft.otherText?.trim());
}

/** 统计已作答问题数量，用于题目进度提示。 */
export function answeredQuestionCount(
  state: QuestionDraftState,
  questions: readonly BrowserAskUserQuestion[],
): number {
  return questions.filter((question) => isQuestionAnswered(state, question)).length;
}

/**
 * 切换一个选项的选择状态。
 *
 * @remarks
 * 多选题允许勾选或取消单个选项。单选题替换当前选项，保留自定义草稿。
 */
export function toggleOption(
  state: QuestionDraftState,
  question: BrowserAskUserQuestion,
  optionId: string,
  checked: boolean,
): QuestionDraftState {
  const draft = questionDraftFor(state, question.id);
  const optionIds = question.multiSelect
    ? checked ? [...draft.optionIds, optionId] : draft.optionIds.filter((id) => id !== optionId)
    : [optionId];
  return {
    ...state,
    answers: {
      ...state.answers,
      [question.id]: { ...draft, optionIds },
    },
  };
}

/**
 * 更新某题的 Other 自由文本。
 *
 * @remarks
 * 单选题编辑自定义答案时取消预设选择；多选题允许同时提交预设选项和文本。
 */
export function setOtherText(
  state: QuestionDraftState,
  question: BrowserAskUserQuestion,
  otherText: string,
): QuestionDraftState {
  const draft = questionDraftFor(state, question.id);
  return {
    ...state,
    answers: {
      ...state.answers,
      [question.id]: {
        optionIds: question.multiSelect ? draft.optionIds : [],
        otherText,
      },
    },
  };
}

/** 按相对步进切换当前问题；导航不提交、不修改任何回答。 */
export function moveQuestion(
  state: QuestionDraftState,
  questions: readonly BrowserAskUserQuestion[],
  delta: number,
): QuestionDraftState {
  return selectQuestion(state, state.currentIndex + delta, questions);
}

/** 定位到指定问题；越界时收敛到有效范围。 */
export function selectQuestion(
  state: QuestionDraftState,
  index: number,
  questions: readonly BrowserAskUserQuestion[],
): QuestionDraftState {
  if (questions.length === 0) return { ...state, currentIndex: 0 };
  return { ...state, currentIndex: Math.min(Math.max(index, 0), questions.length - 1) };
}

/**
 * 只修改本地草稿的问卷事件。
 *
 * @remarks
 * 导航、选项、自填文本、回复方式与整体回复文本都不提交决定；调用方在同一个
 * 归约入口更新草稿，使组件只负责布局与按钮状态。
 *
 * @example
 * ```ts
 * const next = applyQuestionDraftEvent(draft, questions, { kind: "move_question", delta: 1 });
 * ```
 */
export type QuestionDraftEvent =
  | { readonly kind: "move_question"; readonly delta: number }
  | {
      readonly kind: "toggle_option";
      readonly questionId: string;
      readonly optionId: string;
      readonly checked: boolean;
    }
  | { readonly kind: "other_text"; readonly questionId: string; readonly value: string }
  | { readonly kind: "mode"; readonly mode: QuestionDraftState["mode"] }
  | { readonly kind: "reply_text"; readonly value: string };

/**
 * 判断问卷事件是否只修改本地草稿。
 *
 * @remarks
 * 只按判别字段归类，不读取草稿或题目内容；提交、跳过、核验与停止不属于草稿事件。
 *
 * @param event - 交互区域收到的问卷事件。
 * @returns 草稿事件返回 `true`，调用方可安全交给 {@link applyQuestionDraftEvent}。
 * @example
 * ```ts
 * if (isQuestionDraftEvent(event)) setDraft((state) => applyQuestionDraftEvent(state, questions, event));
 * ```
 */
export function isQuestionDraftEvent(
  event: { readonly kind: string },
): event is QuestionDraftEvent {
  return event.kind === "move_question"
    || event.kind === "toggle_option"
    || event.kind === "other_text"
    || event.kind === "mode"
    || event.kind === "reply_text";
}

/**
 * 应用一次本地草稿事件。
 *
 * @remarks
 * 选项与自填文本按题目身份定位；题目已不存在时保持原草稿，不产生隐式提交。
 *
 * @param state - 当前问卷草稿。
 * @param questions - 当前问题的规范化列表。
 * @param event - 只影响草稿的问卷事件。
 * @returns 更新后的草稿；事件目标无效时返回原草稿。
 * @example
 * ```ts
 * setDraft((state) => applyQuestionDraftEvent(state, questions, event));
 * ```
 */
export function applyQuestionDraftEvent(
  state: QuestionDraftState,
  questions: readonly BrowserAskUserQuestion[],
  event: QuestionDraftEvent,
): QuestionDraftState {
  switch (event.kind) {
    case "move_question":
      return moveQuestion(state, questions, event.delta);
    case "toggle_option": {
      const question = questions.find((candidate) => candidate.id === event.questionId);
      return question === undefined ? state : toggleOption(state, question, event.optionId, event.checked);
    }
    case "other_text": {
      const question = questions.find((candidate) => candidate.id === event.questionId);
      return question === undefined ? state : setOtherText(state, question, event.value);
    }
    case "mode":
      return setResponseMode(state, event.mode);
    case "reply_text":
      return setReplyText(state, event.value);
  }
}

/** 切换逐题回答与整体回复；两种草稿都保留。 */
export function setResponseMode(state: QuestionDraftState, mode: QuestionDraftState["mode"]): QuestionDraftState {
  return { ...state, mode };
}

/** 更新整体回复草稿；与逐题草稿互不影响，只提交当前模式。 */
export function setReplyText(state: QuestionDraftState, replyText: string): QuestionDraftState {
  return { ...state, replyText };
}

/**
 * 判断整份问卷是否可以提交。
 *
 * @remarks
 * 问卷允许部分作答与全空提交：未作答的题目在结算后按题记为未回答，不伪造默认
 * 选项。只有完全没有问题的问卷才不能提交。
 */
export function canSubmitAnswers(questions: readonly BrowserAskUserQuestion[]): boolean {
  return questions.length > 0;
}

/**
 * 按问题顺序构造逐题回答载荷。
 *
 * @remarks
 * 只包含已作答问题，未作答的题目不进入载荷；全空提交使用空数组。
 * 单选题选择预设选项时省略自定义草稿，提交自定义文本时去掉首尾空白。
 */
export function buildAnswers(
  state: QuestionDraftState,
  questions: readonly BrowserAskUserQuestion[],
): readonly BrowserAskUserAnswer[] {
  return questions
    .filter((question) => isQuestionAnswered(state, question))
    .map((question) => {
      const draft = questionDraftFor(state, question.id);
      const otherText = question.multiSelect || draft.optionIds.length === 0
        ? draft.otherText?.trim()
        : undefined;
      return {
        questionId: question.id,
        optionIds: draft.optionIds,
        ...(otherText ? { otherText } : {}),
      };
    });
}

/**
 * 一次交互决定在该页面上的提交阶段。
 *
 * @remarks
 * `editing` 表示可编辑或可产生新决定；`submitting` 表示已冻结身份与载荷、
 * 正在等待受理结果；`unverified` 表示提交结果不明，必须按原身份核验后
 * 才能重试或继续编辑；`accepted` 只表示决定已保存；`invalidated` 表示请求
 * 已被其他结算或新请求取代。
 */
export type InteractionSubmissionPhase = "editing" | "submitting" | "unverified" | "accepted" | "invalidated";

/** 冻结的决定身份与载荷；核验与重试都必须复用同一身份。 */
export interface FrozenInteractionDecision {
  readonly inputId: string;
  readonly command: BrowserGoalInteractionCommand;
}

/**
 * 从控制意图派生的交互提交展示状态。
 *
 * @remarks
 * 状态由 `control/reducer` 的 `respond` 意图派生，页面不再维护第二份提交状态机；
 * `frozen` 只用于核验与原身份重试。
 */
export interface InteractionSubmissionState {
  readonly phase: InteractionSubmissionPhase;
  readonly frozen: FrozenInteractionDecision | null;
  readonly error: string | null;
}

/** 创建初始提交状态。 */
export function createInteractionSubmissionState(): InteractionSubmissionState {
  return { phase: "editing", frozen: null, error: null };
}

/**
 * 判断一次交互拒绝是否意味着当前等待已失效。
 *
 * @param code - 控制收据或 API 错误码。
 * @returns 当前等待已被其他结算或新请求取代时返回 `true`。
 * @example
 * ```ts
 * isInvalidatingInteractionCode("action_not_waiting"); // true
 * ```
 */
export function isInvalidatingInteractionCode(code: string): boolean {
  return code === "stale_run" || code === "stale_request" || code === "action_not_waiting" || code === "goal_not_waiting";
}

/**
 * 从控制意图派生当前交互的提交状态。
 *
 * @remarks
 * 只读取与当前等待 `requestId` 关联的 `respond` 控制意图：待处理为 `submitting`，
 * 已受理为 `accepted`，结果不明为 `unverified`，明确失效拒绝为 `invalidated`。
 * 核验确认未保存的决定回到 `editing` 并保留冻结身份，使同一决定按原 `inputId`
 * 重试。本地编辑草稿不进入该状态。
 *
 * @param intents - 控制意图列表。
 * @param view - 当前等待交互的规范引用。
 * @param errorText - 把稳定业务码转成用户可读说明。
 * @returns 与页面组件兼容的提交状态。
 * @example
 * ```ts
 * const submission = selectInteractionSubmission(control.state.intents, view, textOf);
 * ```
 */
export function selectInteractionSubmission(
  intents: readonly ControlIntentState[],
  view: { readonly goalId: string; readonly runId: string; readonly requestId?: string; readonly actionId?: string },
  errorText: (code: string) => string,
): InteractionSubmissionState {
  const requestId = view.requestId ?? view.actionId ?? "";
  const entry = [...intents].reverse().find((candidate) => candidate.intent.kind === "session_input"
    && candidate.intent.input.kind === "respond"
    && candidate.intent.goalId === view.goalId && candidate.intent.input.runId === view.runId
    && candidate.intent.input.requestId === requestId);
  if (entry === undefined || entry.intent.kind !== "session_input" || entry.intent.input.kind !== "respond") {
    return createInteractionSubmissionState();
  }
  const frozen: FrozenInteractionDecision = {
    inputId: entry.intent.input.inputId,
    command: fromSessionInteractionResponse(view, entry.intent.input.response),
  };
  switch (entry.phase) {
    case "pending":
      return { phase: "submitting", frozen, error: null };
    case "accepted":
    case "applied":
      return { phase: "accepted", frozen, error: null };
    case "unknown":
      return entry.verification === "not_applied"
        ? { phase: "editing", frozen, error: null }
        : { phase: "unverified", frozen, error: null };
    case "rejected": {
      const code = entry.receipt?.status === "rejected" ? entry.receipt.error : "interaction_rejected";
      return isInvalidatingInteractionCode(code)
        ? { phase: "invalidated", frozen, error: errorText(code) }
        : { phase: "editing", frozen: null, error: errorText(code) };
    }
  }
}

/**
 * 判断当前状态是否允许提交决定。
 *
 * @remarks
 * 编辑状态始终允许；结果不明时必须先核验，`accepted` 与 `invalidated`
 * 不再接受任何决定。
 */
export function canSubmitDecision(state: InteractionSubmissionState): boolean {
  return state.phase === "editing";
}

/** 判断是否必须先按原身份核验结果。 */
export function needsVerification(state: InteractionSubmissionState): boolean {
  return state.phase === "unverified";
}

/**
 * 为一次决定选择提交身份。
 *
 * @remarks
 * 与冻结载荷相同的决定必须复用原 `inputId`；修改后的新决定使用调用方提供的
 * 新身份。核验后确认未提交的决定保留原身份，避免产生第二个身份。
 */
export function resolveDecisionInputId(
  state: InteractionSubmissionState,
  command: BrowserGoalInteractionCommand,
  nextInputId: () => string,
): string {
  if (state.frozen !== null && sameCommand(state.frozen.command, command)) return state.frozen.inputId;
  return nextInputId();
}

/**
 * 判断两个决定载荷是否相同。
 *
 * @remarks 载荷只包含页面构造的判别联合，字段顺序稳定，可直接比较序列化结果。
 */
export function sameCommand(left: BrowserGoalInteractionCommand, right: BrowserGoalInteractionCommand): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** 已提交决定的简短摘要，用于 Activity 中的决定记录。 */
export function decisionSummary(command: BrowserGoalInteractionCommand): string {
  switch (command.kind) {
    case "answer_ask_user":
      return `Answers sent, ${command.answers.length} question${command.answers.length === 1 ? "" : "s"}`;
    case "reply_to_question":
      return "Overall reply sent";
    case "skip_question":
      return "Questionnaire skipped";
    case "approve_action":
      return command.scope === "goal" ? "Action approved for this Goal"
        : command.scope === "workspace" ? "Action approved for this project"
          : "Action approved once";
    case "approve_action_revision":
      return command.scope === "goal" ? "Revised action approved for this Goal"
        : command.scope === "workspace" ? "Revised action approved for this project"
          : "Revised action approved once";
    case "retry_unknown_action":
      return "Action allowed to run again";
    case "decline_unknown_action_retry":
      return "Repeated execution declined";
    case "reject_action":
      return "Action rejected";
  }
}

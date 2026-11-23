import { createHash } from "node:crypto";

import { canonicalJson } from "../../contracts/src/index";
import {
    isAskUserAnswerProvided,
    validateAskUserAnswers,
} from "../../model-contracts/src/index";
import type { PendingInteractionAskUser } from "./domain";
import type { GoalUserAction } from "./trigger";
import type { TrajectoryEvent, TrajectoryEventDraft, TrajectoryEventPayload } from "./trajectory";

/**
 * 由已受理的会话输入派生问答尝试身份。
 *
 * @remarks
 * 同一次输入重投复用相同的 `requestId`、`inputId` 与输入摘要，因此得到相同身份；
 * 改答或新的输入身份产生新的尝试。
 *
 * @param requestId - 当前问答请求身份。
 * @param inputId - 会话输入账本中的稳定身份。
 * @param digest - 会话输入的规范化载荷摘要。
 * @returns 以 `ask-user:` 为前缀的稳定身份。
 * @example
 * ```ts
 * const attemptId = sessionAskUserAttemptId("ask-1", "input-1", "sha256:...");
 * ```
 */
export function sessionAskUserAttemptId(
    requestId: string,
    inputId: string,
    digest: string,
): string {
    return attemptIdOf(["session", requestId, inputId, digest]);
}

/**
 * 由直接 Runtime 入口的请求与决定派生问答尝试身份。
 *
 * @remarks
 * 没有输入账本时，同一请求身份与规范化决定得到相同身份；不同决定产生不同身份。
 *
 * @param requestId - 当前问答请求身份。
 * @param decision - 已提交的问答决定。
 * @returns 以 `ask-user:` 为前缀的稳定身份。
 * @example
 * ```ts
 * const attemptId = directAskUserAttemptId("ask-1", { kind: "skip_question", requestId: "ask-1" });
 * ```
 */
export function directAskUserAttemptId(
    requestId: string,
    decision: AskUserDecision,
): string {
    return attemptIdOf(["direct", requestId, decision]);
}

function attemptIdOf(components: readonly unknown[]): string {
    const digest = createHash("sha256")
        .update(canonicalJson(components))
        .digest("hex");
    return `${ASK_USER_ATTEMPT_PREFIX}${digest}`;
}

/**
 * 判断一条事实是否属于某次问答尝试。
 *
 * @remarks
 * 只有问答结算的 `run_resumed` 与 `ask_user_*` 携带该身份；普通恢复、Action
 * 审批与 blocked 消息保持原有事件形态。
 *
 * @param event - 已追加的 Trajectory 事实。
 * @returns 携带问答尝试身份时返回 `true`。
 * @example
 * ```ts
 * isAskUserAttemptFact(event); // true
 * ```
 */
export function isAskUserAttemptFact(event: { readonly executionUnitId?: string }): boolean {
    return event.executionUnitId?.startsWith(ASK_USER_ATTEMPT_PREFIX) ?? false;
}

/**
 * 判断用户操作是否属于问答决定。
 *
 * @remarks
 * 只有逐题回答、整体回复与跳过可以结算问答等待；其它操作必须按 Action 或
 * blocked 规则处理，不得伪造问答决定。
 *
 * @param action - 当前恢复请求携带的用户操作。
 * @returns 三种问答决定之一时返回 `true`。
 * @example
 * ```ts
 * isAskUserDecisionAction({ kind: "skip_question", requestId: "ask-1" }); // true
 * ```
 */
export function isAskUserDecisionAction(
    action: GoalUserAction,
): action is AskUserDecisionSubset {
    return action.kind === "answer_ask_user"
        || action.kind === "reply_to_question"
        || action.kind === "skip_question";
}

type AskUserDecisionSubset =
    Extract<GoalUserAction, { readonly kind: "answer_ask_user" }>
    | Extract<GoalUserAction, { readonly kind: "reply_to_question" }>
    | Extract<GoalUserAction, { readonly kind: "skip_question" }>;

/**
 * 结算一次 `ask_user` 等待的三种用户决定。
 *
 * @remarks
 * 逐题回答、整体回复与明确跳过共用同一结算入口；它们只在用户内容与决定事实上
 * 不同，请求身份、等待转换与提交规则保持一致。
 *
 * @example
 * ```ts
 * const decision: AskUserDecision = { kind: "skip_question", requestId: "ask-1" };
 * ```
 */
export type AskUserDecision =
    | Extract<GoalUserAction, { readonly kind: "answer_ask_user" }>
    | Extract<GoalUserAction, { readonly kind: "reply_to_question" }>
    | Extract<GoalUserAction, { readonly kind: "skip_question" }>;

/** 问答尝试身份的前缀；只有问答结算事实携带该身份。 */
const ASK_USER_ATTEMPT_PREFIX = "ask-user:";

/** 用户跳过整份问卷时写入模型可见历史的明确控制语义。 */
export const ASK_USER_SKIP_MESSAGE =
    "The user did not answer this question and asked to continue the current task without an answer to it.";

type AskUserAnsweredPayload = Extract<TrajectoryEventPayload, { readonly type: "ask_user_answered" }>;
type AskUserRepliedPayload = Extract<TrajectoryEventPayload, { readonly type: "ask_user_replied" }>;
type AskUserSkippedPayload = Extract<TrajectoryEventPayload, { readonly type: "ask_user_skipped" }>;

/** 三种问答决定产生的模型可见用户消息与决定事实。 */
export type AskUserDecisionFact =
    | { readonly eventType: "ask_user_answered"; readonly payload: AskUserAnsweredPayload }
    | { readonly eventType: "ask_user_replied"; readonly payload: AskUserRepliedPayload }
    | { readonly eventType: "ask_user_skipped"; readonly payload: AskUserSkippedPayload };

/**
 * 一次问答决定的校验结果。
 *
 * @remarks
 * 非法输入返回稳定原因文本，由 Runtime 转换为业务拒绝；成功结果只包含模型可见的
 * 用户内容与决定事实，等待转换和消息追加由调用方在同一提交中完成。
 *
 * @example
 * ```ts
 * const plan = planAskUserDecision(pending, { kind: "skip_question", requestId: "ask-1" });
 * ```
 */
export type AskUserDecisionPlan =
    | { readonly ok: false; readonly message: string }
    | {
        readonly ok: true;
        readonly content: string;
        readonly fact: AskUserDecisionFact;
    };

function formatAskUserAnswers(
    questions: PendingInteractionAskUser["questions"],
    answers: readonly { readonly questionId: string; readonly optionIds: readonly string[]; readonly otherText?: string }[],
): string {
    const answerMap = new Map(answers.map((answer) => [answer.questionId, answer]));
    const blocks: string[] = [];

    for (const question of questions) {
        const answer = answerMap.get(question.id);
        const selectedLabels: string[] = [];
        if (answer !== undefined && isAskUserAnswerProvided(answer)) {
            for (const optionId of answer.optionIds) {
                const matched = question.options.find((option) => option.id === optionId);
                if (matched !== undefined) {
                    selectedLabels.push(matched.label);
                }
            }
            if (answer.otherText !== undefined && answer.otherText.trim().length > 0) {
                selectedLabels.push(`Other: ${answer.otherText.trim()}`);
            }
        }

        blocks.push(
            `### ${question.header}\n${question.question}\nAnswer: ${selectedLabels.length === 0 ? "Not answered" : selectedLabels.join(", ")}`,
        );
    }

    return blocks.join("\n\n");
}

/**
 * 校验并规划一次问答决定。
 *
 * @remarks
 * 请求身份必须与当前等待一致；逐题回答按现有模型契约校验并只保留已作答条目，
 * 整体回复必须非空，跳过不伪造逐题选择。三种决定都产生一条用户消息和一条对应的
 * 决定事实，模型可见文本与事实载荷保持一致。
 *
 * @param pending - 当前已提交的问答等待。
 * @param decision - 用户提交的三种决定之一。
 * @returns 校验失败原因，或模型可见内容与决定事实。
 * @throws 不抛出异常；逐题校验错误转换为失败结果。
 * @example
 * ```ts
 * const plan = planAskUserDecision(pending, {
 *   kind: "answer_ask_user",
 *   requestId: pending.requestId,
 *   answers: [{ questionId: "q-1", optionIds: ["o-1"] }],
 * });
 * ```
 */
export function planAskUserDecision(
    pending: PendingInteractionAskUser,
    decision: AskUserDecision,
): AskUserDecisionPlan {
    if (decision.requestId.trim().length === 0) {
        return { ok: false, message: "requestId must not be empty" };
    }
    if (decision.requestId !== pending.requestId) {
        return {
            ok: false,
            message: `Submitted requestId "${decision.requestId}" does not match pendingInteraction requestId "${pending.requestId}"`,
        };
    }

    switch (decision.kind) {
        case "answer_ask_user": {
            try {
                validateAskUserAnswers(pending.questions, decision.answers);
            } catch (error) {
                return {
                    ok: false,
                    message: error instanceof Error ? error.message : String(error),
                };
            }
            const answers = decision.answers.filter(isAskUserAnswerProvided);
            return {
                ok: true,
                content: formatAskUserAnswers(pending.questions, answers),
                fact: {
                    eventType: "ask_user_answered",
                    payload: {
                        type: "ask_user_answered",
                        requestId: pending.requestId,
                        answers,
                    },
                },
            };
        }
        case "reply_to_question": {
            if (decision.content.trim().length === 0) {
                return { ok: false, message: "Question reply must not be empty" };
            }
            return {
                ok: true,
                content: decision.content,
                fact: {
                    eventType: "ask_user_replied",
                    payload: {
                        type: "ask_user_replied",
                        requestId: pending.requestId,
                        content: decision.content,
                    },
                },
            };
        }
        case "skip_question":
            return {
                ok: true,
                content: ASK_USER_SKIP_MESSAGE,
                fact: {
                    eventType: "ask_user_skipped",
                    payload: { type: "ask_user_skipped", requestId: pending.requestId },
                },
            };
    }
}

/**
 * 构造一次问答结算要提交的事实序列。
 *
 * @remarks
 * `run_resumed` 在前、决定事实在后，与模型可见用户消息绑定同一次 Snapshot 提交。
 *
 * @param goalId - Goal 稳定标识。
 * @param runId - 当前 Run 稳定标识。
 * @param phase - 事实所属工作流阶段。
 * @param fact - 已规划的决定事实。
 * @param attemptId - 本次问答尝试的稳定身份。
 * @returns 可直接交给提交边界的只读事实草稿；两条事实携带同一身份。
 * @example
 * ```ts
 * const facts = askUserSettlementFacts("g-1", "r-1", "executing", plan.fact, attemptId);
 * ```
 */
export function askUserSettlementFacts(
    goalId: string,
    runId: string,
    phase: TrajectoryEventDraft["phase"],
    fact: AskUserDecisionFact,
    attemptId: string,
): readonly TrajectoryEventDraft[] {
    const resumed: TrajectoryEventDraft = {
        goalId,
        runId,
        phase,
        executionUnitId: attemptId,
        eventType: "run_resumed",
        payload: { type: "run_resumed" },
    };
    switch (fact.eventType) {
        case "ask_user_answered":
            return [resumed, {
                goalId,
                runId,
                phase,
                executionUnitId: attemptId,
                eventType: "ask_user_answered",
                payload: fact.payload,
            }];
        case "ask_user_replied":
            return [resumed, {
                goalId,
                runId,
                phase,
                executionUnitId: attemptId,
                eventType: "ask_user_replied",
                payload: fact.payload,
            }];
        case "ask_user_skipped":
            return [resumed, {
                goalId,
                runId,
                phase,
                executionUnitId: attemptId,
                eventType: "ask_user_skipped",
                payload: fact.payload,
            }];
    }
}

/**
 * 判断未提交事实是否属于本次要提交的同一决定。
 *
 * @remarks
 * 同一问答尝试的两条事实携带相同身份；重试只认领身份与事实种类都一致的既有
 * 事实，避免 Snapshot 写入失败后重复追加。不同尝试、不同事实种类或缺少身份的
 * 事实不会被认领。
 *
 * @param draft - 本次要提交的事实草稿。
 * @param event - 未提交尾部中的既有事实。
 * @returns 身份与事实种类都一致时返回 `true`。
 * @example
 * ```ts
 * const claim = claimsAskUserFact;
 * ```
 */
export function claimsAskUserFact(
    draft: TrajectoryEventDraft,
    event: Readonly<TrajectoryEvent>,
): boolean {
    return event.eventType === draft.eventType
        && draft.executionUnitId !== undefined
        && event.executionUnitId === draft.executionUnitId;
}

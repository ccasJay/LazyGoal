import { isSkillSelection } from "../../../../packages/runtime/src/domain";
import { isRecord } from "../../../../packages/contracts/src/index";
import type { SessionInput, SessionInputRejectionCode } from "../../../../packages/runtime/src/session-input";

/**
 * 发给 Goal 当前执行所有者的队列变更。
 *
 * @remarks 消息携带受理时的当前 Run 身份，管理操作使用队列修订。
 * @example
 * ```ts
 * const input: WorkerQueueInput = { kind: "message", inputId: "i1", enqueueForRunId: "r1", content: "Next" };
 * ```
 */
export type WorkerQueueInput =
    | (Extract<SessionInput, { kind: "message" }> & { readonly enqueueForRunId: string })
    | Extract<SessionInput, { kind: "queue_control" }>;

/** 进程回执只确认持久受理；详细收据由宿主读回权威快照。 */
export type WorkerQueueInputOutcome =
    | { readonly ok: true; readonly existing: boolean }
    | { readonly ok: false; readonly error: SessionInputRejectionCode | "input_admission_failed" };

const QUEUE_INPUT_ERRORS: ReadonlySet<string> = new Set<Extract<WorkerQueueInputOutcome, { ok: false }>["error"]>([
    "INVALID_INPUT", "INPUT_CONFLICT", "GOAL_NOT_FOUND", "RUN_NOT_FOUND", "RUN_CONTROL_UNAVAILABLE",
    "QUEUE_FULL", "QUEUE_TEXT_TOO_LARGE", "TEXT_TOO_LARGE", "QUEUE_NOT_PAUSED",
    "QUEUE_REVISION_MISMATCH", "QUEUED_MESSAGE_NOT_FOUND", "input_admission_failed",
]);

/** 核对进程间受理回执的字段与稳定错误码。 */
export function isWorkerQueueInputOutcome(value: unknown): value is WorkerQueueInputOutcome {
    return isRecord(value) && (value.ok === true && typeof value.existing === "boolean"
        || value.ok === false && typeof value.error === "string" && QUEUE_INPUT_ERRORS.has(value.error));
}

/** 从进程消息中读取队列变更，正文与状态规则由 Runtime 受理入口校验。 */
export function readWorkerQueueInput(value: unknown): WorkerQueueInput | undefined {
    if (!isRecord(value) || typeof value.inputId !== "string") return undefined;
    if (value.kind === "message" && typeof value.content === "string" && typeof value.enqueueForRunId === "string") {
        const selection = value.skillSelection;
        if (selection != null && !isSkillSelection(selection)) return undefined;
        return { kind: "message", inputId: value.inputId, content: value.content, enqueueForRunId: value.enqueueForRunId,
            ...(selection === undefined ? {} : { skillSelection: selection }) };
    }
    if (value.kind !== "queue_control" || typeof value.queueRevision !== "number"
        || (value.action !== "continue" && value.action !== "clear" && value.action !== "remove")
        || (value.messageId !== undefined && typeof value.messageId !== "string")) {
        return undefined;
    }
    return {
        kind: "queue_control",
        inputId: value.inputId,
        action: value.action,
        queueRevision: value.queueRevision,
        ...(value.messageId === undefined ? {} : { messageId: value.messageId }),
    };
}

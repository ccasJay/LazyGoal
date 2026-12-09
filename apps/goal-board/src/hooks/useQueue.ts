import { useRef, useState } from "react";
import type { BrowserGoalSessionState, BrowserSessionInputCommand, BrowserSkillSelection } from "../../../../packages/web-contracts/src/index";
import type { ControlIntents } from "./useControlIntents";

type QueueCommand =
  | Omit<Extract<BrowserSessionInputCommand, { kind: "message" }>, "inputId">
  | Omit<Extract<BrowserSessionInputCommand, { kind: "queue_control" }>, "inputId">;

/** 通过当前会话的收据写入队列。没有选中会话时不提交，队列内容和暂停状态始终来自服务端快照。 */
export function useQueue({
  session,
  control,
  onRefreshSession,
  onCommandError,
}: {
  session: BrowserGoalSessionState | null;
  control: ControlIntents;
  onRefreshSession: () => Promise<void>;
  onCommandError: (message: string | null) => void;
}) {
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const queueRevision = session?.queue?.revision ?? 0;
  const uncertain = control.state.intents.some(({ intent, phase }) =>
    phase === "unknown" && intent.kind === "session_input" && intent.goalId === session?.goalId
    && (intent.input.kind === "queue_control" || (intent.input.kind === "message" && intent.input.delivery === "queue")));

  const submit = async (command: QueueCommand): Promise<boolean> => {
    if (session === null || submitting.current || uncertain) return false;
    submitting.current = true;
    setBusy(true);
    onCommandError(null);
    const inputId = crypto.randomUUID();
    try {
      const receipt = await control.submit({
        kind: "session_input", intentId: inputId, goalId: session.goalId, input: { ...command, inputId },
      });
      if (receipt.status === "rejected") {
        onCommandError(receipt.error === "QUEUE_REVISION_MISMATCH"
          ? "The queue changed. Review the latest queue and try again."
          : receipt.error === "QUEUE_FULL" || receipt.error === "QUEUE_TEXT_TOO_LARGE"
            ? "The queue is full. Remove a queued message and try again."
            : receipt.error === "TEXT_TOO_LARGE"
              ? "Shorten this message and try again."
              : receipt.error === "skill_unavailable" || receipt.error === "SKILL_UNAVAILABLE"
                ? "This skill is unavailable or has changed. Choose it again or remove the skill before sending."
                : "The queue action could not be applied.");
        await onRefreshSession();
        return false;
      }
      if (receipt.status !== "unknown") await onRefreshSession();
      return true;
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return {
    busy: busy || uncertain,
    enqueue: (content: string, skillSelection?: BrowserSkillSelection | null) => session === null
      ? Promise.resolve(false)
      : submit({ kind: "message", delivery: "queue", runId: session.currentRunId, content,
        ...(skillSelection === undefined ? {} : { skillSelection }) }),
    continueQueue: () => submit({ kind: "queue_control", action: "continue", queueRevision }),
    clearQueue: () => submit({ kind: "queue_control", action: "clear", queueRevision }),
    removeQueuedInput: (messageId: string) => submit({ kind: "queue_control", action: "remove", messageId, queueRevision }),
  };
}

import { ListOrdered, Pause } from "lucide-react";
import type { BrowserGoalSessionState } from "../../../../packages/web-contracts/src/index";
import type { useQueue } from "../hooks/useQueue";
import { isTerminalRun } from "../types";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

/** 从会话输入区打开服务端队列，按当前修订管理待处理消息。入队由主输入框负责。 */
export function GoalMessageQueue({
  session,
  queue,
  disabled,
  archived,
}: {
  session: BrowserGoalSessionState;
  queue: ReturnType<typeof useQueue>;
  disabled: boolean;
  archived: boolean;
}) {
  const messages = session.pendingMessages ?? [];
  const steers = session.pendingSteers ?? [];
  const pendingCount = messages.length + steers.length;
  const paused = session.queue?.paused === true;
  const reason = session.queue?.pauseReason;
  const pauseMessage = reason === "run_failed" ? "Next-run queue paused after a Run failed."
    : reason === "user_interrupt" ? "Next-run queue paused by a stop request."
    : "Next-run queue paused; no reason was reported.";
  const canContinue = !archived && paused && session.execution?.state === "inactive" && isTerminalRun(session.runStatus);
  const pauseHint = archived ? "Unarchive this Goal to manage its queue."
    : !canContinue ? "You can unpause it here once the current Run has ended."
    : undefined;
  const breakdown = `${steers.length} for this Run, ${messages.length} for later Runs`;
  const actionsDisabled = disabled || queue.busy;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" type="button" className="composer-queue-trigger"
          aria-label={`Message queue, ${pendingCount} queued${paused ? ", next-run queue paused" : ""}`}
          title={paused ? `${breakdown}. ${pauseMessage}` : breakdown}>
          {paused ? <Pause data-icon aria-hidden="true" /> : <ListOrdered data-icon aria-hidden="true" />}
          <span className="queue-status-count" aria-hidden="true">{pendingCount}</span>
        </Button>
      </PopoverTrigger>
      <span className="sr-only" role="status">{breakdown}{paused ? `. ${pauseMessage}` : ""}</span>
      <PopoverContent aria-label="Message queue" side="top" align="start" sideOffset={6} className="queued-input-status-body">
        {steers.length > 0 && <section aria-label="Steers for this Run">
          <strong>This Run ({steers.length})</strong>
          <ol className="grid gap-1.5">{steers.map(steer => (
            <li className="queued-input-item" key={steer.messageId}><p>{steer.content}</p></li>
          ))}</ol>
        </section>}
        {(steers.length > 0 || messages.length > 0 || paused) && <strong>Later Runs ({messages.length})</strong>}
        {paused && <p>{pauseMessage}{pauseHint && ` ${pauseHint}`}</p>}
        {messages.length === 0 ? (steers.length === 0 && <p>No queued messages.</p>) : (
          <ol aria-label="Queued messages" className="grid gap-1.5">
            {messages.map((message, index) => (
              <li className="queued-input-item" key={message.inputId}>
                <div className="queued-input-item-heading">
                  <p>{message.content}</p>
                  <span className="queued-input-actions">
                    <Button type="button" variant="ghost" size="sm" aria-label={`Remove queued message ${index + 1}`}
                      disabled={actionsDisabled} onClick={() => void queue.removeQueuedInput(message.inputId)}>
                      Remove
                    </Button>
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
        {(canContinue || messages.length > 0) && (
          <div className="flex flex-wrap gap-2">
            {canContinue && <Button type="button" variant="outline" size="sm" disabled={actionsDisabled}
              onClick={() => void queue.continueQueue()}>
              {messages.length === 0 ? "Unpause queue" : "Start next queued run"}
            </Button>}
            {messages.length > 0 && <Button type="button" variant="ghost" size="sm" disabled={actionsDisabled}
              onClick={() => void queue.clearQueue()}>
              Clear next-run messages
            </Button>}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

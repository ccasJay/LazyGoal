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
  const paused = session.queue?.paused === true;
  const reason = session.queue?.pauseReason;
  const pauseMessage = reason === "run_failed" ? "Queue paused because the run failed."
    : reason === "user_interrupt" ? "Queue paused because the run was stopped."
    : "Queue paused.";
  const canContinue = !archived && paused && session.execution?.state === "inactive" && isTerminalRun(session.runStatus);
  const actionsDisabled = disabled || queue.busy;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" type="button" className="composer-queue-trigger"
          aria-label={`Message queue, ${messages.length} queued${paused ? ", paused" : ""}`}
          title={paused ? pauseMessage : "Message queue"}>
          {paused ? <Pause data-icon aria-hidden="true" /> : <ListOrdered data-icon aria-hidden="true" />}
          {paused && messages.length > 0 && <span aria-hidden="true">Paused</span>}
          <span className="queue-status-count" aria-hidden="true">{messages.length}</span>
        </Button>
      </PopoverTrigger>
      <span className="sr-only" role="status">{messages.length} queued{paused ? `. ${pauseMessage}` : ""}</span>
      <PopoverContent aria-label="Message queue" side="top" align="start" sideOffset={6} className="queued-input-status-body">
        {paused && <p>{pauseMessage}</p>}
        {messages.length === 0 ? <p>No queued messages.</p> : (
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
              Clear queue
            </Button>}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

import { useId, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { BrowserGoalSessionState } from "../../../../packages/web-contracts/src/index";
import { useQueue } from "../hooks/useQueue";
import type { ControlIntents } from "../hooks/useControlIntents";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Field, FieldGroup, FieldLabel } from "./ui/field";
import { Textarea } from "./ui/textarea";

export function GoalMessageQueue({
  session,
  control,
  canEnqueue,
  disabled,
  onRefreshSession,
  onCommandError,
}: {
  session: BrowserGoalSessionState;
  control: ControlIntents;
  canEnqueue: boolean;
  disabled: boolean;
  onRefreshSession: () => Promise<void>;
  onCommandError: (message: string | null) => void;
}) {
  const draftId = useId();
  const titleId = useId();
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const queue = useQueue({ session, control, onRefreshSession, onCommandError });
  const messages = session.pendingMessages ?? [];
  const paused = session.queue?.paused === true;
  const canContinue = paused && session.execution?.state === "inactive";
  const actionsDisabled = disabled || queue.busy;

  if (!canEnqueue && messages.length === 0) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className="queued-input-status">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" type="button" className="w-full justify-start">
            <strong>Message queue</strong>
            <span className="queue-status-count" role="status">
              {messages.length} queued{paused ? ", paused" : ""}
            </span>
            <ChevronRight className="queue-status-chevron" data-icon="inline-end" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
      </div>
      <PopoverContent aria-label="Message queue" side="top" align="start" className="queued-input-status-body">
        {messages.length > 0 && (
          <>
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
            <div className="flex flex-wrap gap-2">
              {canContinue && <Button type="button" variant="outline" size="sm" disabled={actionsDisabled}
                onClick={() => void queue.continueQueue()}>
                Continue queue
              </Button>}
              <Button type="button" variant="ghost" size="sm" disabled={actionsDisabled}
                onClick={() => void queue.clearQueue()}>
                Clear queue
              </Button>
            </div>
          </>
        )}
        {canEnqueue && (
          <form method="post" aria-labelledby={titleId} onSubmit={(event) => {
            event.preventDefault();
            if (actionsDisabled || draft.trim().length === 0) return;
            void queue.enqueue(draft).then(sent => {
              if (!sent) return;
              setDraft("");
              setOpen(false);
            });
          }}>
            <FieldGroup>
              <Field data-disabled={actionsDisabled}>
                <FieldLabel id={titleId} htmlFor={draftId}>Message for the next Run</FieldLabel>
                <Textarea name="queuedMessage" id={draftId} rows={2} required disabled={actionsDisabled}
                  value={draft} onChange={event => setDraft(event.target.value)} />
              </Field>
              <Button type="submit" variant="outline" size="sm" className="self-start" disabled={actionsDisabled}>
                Queue message
              </Button>
            </FieldGroup>
          </form>
        )}
      </PopoverContent>
    </Popover>
  );
}

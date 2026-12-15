import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "./components/ui/collapsible";
import React from "react";
import {
  isRecord,
  type BrowserTrajectoryDetail,
  type BrowserModelRepairAttemptStartedPayload,
  type BrowserModelRepairFeedbackRecordedPayload,
  type BrowserExecutionErrorPayload,
} from "../../../packages/web-contracts/src/index";
import { AssistantMarkdown } from "./components/AssistantMarkdown";
import { ReadOnlySnippet } from "./components/ReadOnlySnippet";

export function EventSummary({ event }: { event: BrowserTrajectoryDetail["event"] }) {
  const payload = event.payload;
  const payloadRecord = payload as Readonly<Record<string, unknown>>;
  if (payload.type === "model_response_received") {
    const message = payload.message;
    if (!isRecord(message)) return null;
    if (!Array.isArray(message.blocks)) return <>
      {typeof message.content === "string" && message.content && <ReadOnlySnippet label="Response" text={message.content} />}
      {Array.isArray(message.toolCalls) && <ReadOnlySnippet label="Tool calls"
        text={JSON.stringify(message.toolCalls, null, 2)} syntaxPath="calls.json" />}
    </>;
    return <>{message.blocks.map((block, index) => {
      if (!isRecord(block)) return null;
      if (block.type === "reasoning" && typeof block.text === "string") return <Collapsible key={index} defaultOpen>
        <CollapsibleTrigger className="tr-feedback-summary-trigger">Thinking</CollapsibleTrigger>
        <CollapsibleContent className="markdown-body" data-selection-content tabIndex={-1}>
          <AssistantMarkdown content={block.text} />
        </CollapsibleContent>
      </Collapsible>;
      if (block.type === "text" && typeof block.text === "string") {
        return <ReadOnlySnippet key={index} label="Response" text={block.text} />;
      }
      if (block.type === "tool_call" && typeof block.toolId === "string" && typeof block.argumentsJson === "string") {
        return <ReadOnlySnippet key={index} label={block.toolId} text={block.argumentsJson} syntaxPath="arguments.json" />;
      }
      return null;
    })}</>;
  }
  if (payload.type === "think_requested" || payload.type === "think_completed") {
    return <section className="markdown-body" data-selection-content tabIndex={-1} aria-label="Think analysis">
      <h4>Think goal</h4><p>{String(payloadRecord.goal)}</p>
      {payload.type === "think_completed"
        ? <><h4>Analysis</h4><AssistantMarkdown content={String(payloadRecord.output)} /></>
        : <p>Think requested.</p>}
    </section>;
  }
  if (payload.type === "model_repair_feedback_recorded") {
    const feedbackPayload = payload as unknown as BrowserModelRepairFeedbackRecordedPayload;
    if (feedbackPayload.feedback.code === "NO_USABLE_RESULT") {
      return <section className="tr-feedback-summary" aria-label="Continuation feedback">
        <p>The response did not advance this step. A continuation was needed.</p>
        <dl><div><dt>Stage</dt><dd>{feedbackPayload.stage}</dd></div><div><dt>Reason</dt><dd>{feedbackPayload.feedback.code}</dd></div></dl>
      </section>;
    }
    return <section className="tr-feedback-summary" aria-label="Output validation issues">
      <p>{feedbackPayload.stage} attempt {feedbackPayload.attempt} was rejected before execution.</p>
      <ul className="tr-validation-issues" data-selection-content tabIndex={-1}>{feedbackPayload.feedback.issues.map((issue, index) => <li key={index}>
        <code>{issue.path.join(".") || "Response"}</code><span>{issue.message}</span>
      </li>)}</ul>
      <dl><div><dt>Reason</dt><dd>{feedbackPayload.feedback.code}</dd></div><div><dt>Validation</dt><dd>{feedbackPayload.feedback.origin.replaceAll("_", " ")}</dd></div></dl>
      {feedbackPayload.feedback.constraints?.length ? <Collapsible defaultOpen><CollapsibleTrigger className="tr-feedback-summary-trigger">Correction instructions</CollapsibleTrigger><CollapsibleContent>{feedbackPayload.feedback.constraints.map((constraint, index) => <p key={index}>{constraint}</p>)}</CollapsibleContent></Collapsible> : null}
    </section>;
  }
  if (payload.type === "model_repair_attempt_started") {
    const attemptPayload = payload as unknown as BrowserModelRepairAttemptStartedPayload;
    return <section className="tr-feedback-summary" aria-label="Model attempt">
      <p>{attemptPayload.stage ?? "model"} attempt {attemptPayload.attempt} started.</p>
      <dl>
        <div><dt>Stage</dt><dd>{attemptPayload.stage ?? "Unavailable"}</dd></div>
        <div><dt>Attempt</dt><dd>{attemptPayload.attempt}</dd></div>
        {attemptPayload.outputRetry && <div><dt>Reason</dt><dd>{attemptPayload.outputRetry.code}</dd></div>}
      </dl>
    </section>;
  }
  if (payload.type === "execution_error") {
    const errorPayload = payload as unknown as BrowserExecutionErrorPayload;
    return <section className="tr-feedback-summary"><h4>Execution stopped</h4><code>{errorPayload.code}</code><p>{errorPayload.message}</p></section>;
  }
  return <><h4>Recorded payload</h4><ReadOnlySnippet label="Recorded payload" text={JSON.stringify(payload, null, 2)} syntaxPath="event.json" /></>;
}

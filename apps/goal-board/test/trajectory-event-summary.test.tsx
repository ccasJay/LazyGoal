import React from "react";
import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { BrowserGoalSession, BrowserTrajectoryDetail } from "../../../packages/browser/src/index";
import { EventSummary } from "../src/trajectory-event-summary";
import { TrajectoryEventInspector } from "../src/trajectory-event-inspector";
import { ReadOnlySnippet } from "../src/components/ReadOnlySnippet";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

test("model responses render public Thinking blocks in order without inspecting provider replay items", () => {
  const event = { payload: { type: "model_response_received", message: {
    role: "assistant",
    blocks: [
      { index: 0, type: "reasoning", text: "**First analysis**" },
      { index: 1, type: "text", format: "plain", text: "Answer" },
      { index: 2, type: "reasoning", text: "Second analysis" },
    ],
    continuation: { responseItems: [{ type: "reasoning", content: [{ type: "reasoning_text", text: "private content" }] }] },
  } } } as BrowserTrajectoryDetail["event"];
  const html = renderToStaticMarkup(<EventSummary event={event} />);
  assert.equal(html.match(/>Thinking</g)?.length, 2);
  assert.match(html, /<strong>First analysis<\/strong>.*Answer.*Second analysis/s);
  assert.doesNotMatch(html, /private content|continuation|responseItems/);
  const flat = { payload: { type: "model_response_received", message: {
    role: "assistant", content: "", toolCalls: [{ callId: "call-1", toolId: "read_file", argumentsJson: "{}" }],
    continuation: { thought: "PRIVATE_REPLAY_TEXT" },
  } } } as BrowserTrajectoryDetail["event"];
  const snippet = renderToStaticMarkup(<EventSummary event={flat} />);
  assert.match(snippet, /read_file/);
  assert.doesNotMatch(snippet, /PRIVATE_REPLAY_TEXT|continuation/);
});

test("Think details show the explicit goal and complete Markdown analysis without Raw", () => {
  const output = "**Compare approaches**\n\n" + "Evidence remains visible. ".repeat(100) + "FINAL ANALYSIS";
  const event = { payload: { type: "think_completed", goal: "Choose a recovery path", output } } as BrowserTrajectoryDetail["event"];
  const html = renderToStaticMarkup(<EventSummary event={event} />);
  assert.match(html, /Think goal/);
  assert.match(html, /Choose a recovery path/);
  assert.match(html, /<strong>Compare approaches<\/strong>/);
  assert.match(html, /FINAL ANALYSIS/);
  assert.doesNotMatch(html, /Recorded payload/);
  const pending = renderToStaticMarkup(<EventSummary event={{ payload: { type: "think_requested", goal: "Inspect first" } } as BrowserTrajectoryDetail["event"]} />);
  assert.match(pending, /Inspect first/);
  assert.match(pending, /Think requested/);
  assert.doesNotMatch(pending, /<h4>Analysis/);
});

test("rejected output shows every field correction while keeping event metadata in Raw", () => {
  const event = {
    payload: {
      type: "model_repair_feedback_recorded", stage: "decide", attempt: 3,
      feedback: { code: "INVALID_LLM_RESPONSE", origin: "tool_input", issues: [
        { code: "missing_field", path: ["result", "action", "input", "path"], message: "Supply this required field." },
        { code: "extra_field", path: ["result", "action", "input", "command"], message: "Remove this field." },
      ], constraints: ["Continue the original task."] },
    },
  } as BrowserTrajectoryDetail["event"];
  const html = renderToStaticMarkup(<EventSummary event={event}/>);
  assert.match(html, /attempt 3 was rejected before execution/);
  assert.match(html, /result.action.input.path/);
  assert.match(html, /Supply this required field/);
  assert.match(html, /result.action.input.command/);
  assert.match(html, /Remove this field/);
  assert.match(html, /Continue the original task/);
  assert.doesNotMatch(html, /View Raw/);
  assert.doesNotMatch(html, /<pre>/);
});

test("a non-advancing response is continuation feedback, not a protocol rejection", () => {
  const event = { payload: {
    type: "model_repair_feedback_recorded", stage: "decide", attempt: 1,
    feedback: { code: "NO_USABLE_RESULT", origin: "output_contract", issues: [] },
  } } as BrowserTrajectoryDetail["event"];
  const html = renderToStaticMarkup(<EventSummary event={event}/>);
  assert.match(html, /continuation/i);
  assert.doesNotMatch(html, /rejected|retry/i);
});

test("model attempts summarize the stage instead of repeating the raw payload", () => {
  const event = { payload: { type: "model_repair_attempt_started", stage: "decide", attempt: 2 } } as BrowserTrajectoryDetail["event"];
  const html = renderToStaticMarkup(<EventSummary event={event}/>);
  assert.match(html, /decide attempt 2 started/);
  assert.doesNotMatch(html, /Reason|retry/i);
  const correction = {
    ...event, payload: { ...event.payload, outputRetry: { feedbackEventId: "event-1", code: "INVALID_JSON" } },
  };
  assert.match(renderToStaticMarkup(<EventSummary event={correction}/>), /INVALID_JSON/);
  assert.doesNotMatch(html, /View Raw/);
  assert.doesNotMatch(html, /Recorded payload/);
  assert.doesNotMatch(html, /<pre>/);
});

test("the inspector distinguishes a model request from a confirmed correction even with the same attempt number", () => {
  const inspect = (attempt: number, outputRetry?: { feedbackEventId: string; code: string }) => {
    const type = "model_repair_attempt_started";
    const detail = {
      event: {
        eventType: type, eventId: "request", sequence: 8,
        payload: { type, stage: "decide", attempt, ...(outputRetry && { outputRetry }) },
      },
    } as BrowserTrajectoryDetail;
    const selection = { goalId: "goal", runId: "run", sequence: 8, refresh: 0, session: {} as BrowserGoalSession };
    const noop = () => {};
    return renderToStaticMarkup(<TrajectoryEventInspector
      narrow={false} focusRef={{ current: null }} sequence={8} selectedEntry={undefined}
      selectedIndex={0} entryCount={1} displaySteps={new Map()} outsideFilter={false}
      detailState={{ status: "loaded", selection, detail }} selectedModelCallId={undefined}
      preferredTab="Summary" copyStatus="Copy JSON" onTabChange={noop} onPrevious={noop}
      onNext={noop} onInspectInput={noop} onClose={noop} onCopy={noop}
    />).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  };
  for (const attempt of [1, 2, 3]) {
    const request = inspect(attempt);
    assert.match(request, /Model request/);
    assert.match(request, /\bRaw\b/);
    assert.doesNotMatch(request, /retry|repair|rejected/i);
  }
  const retry = inspect(2, { feedbackEventId: "rejection", code: "INVALID_JSON" });
  assert.match(retry, /Output retry/);
  assert.match(retry, /Attempt 2/);
  assert.match(retry, /INVALID_JSON/);
});

test("fallback payload stays a readonly JSON snippet without fabricated source lines", () => {
  const event = {
    eventType: "tool_attempt_started",
    payload: { type: "tool_attempt_started", actionId: "<sample>", attempt: 1 },
  } as BrowserTrajectoryDetail["event"];
  const html = renderToStaticMarkup(<EventSummary event={event} />);
  assert.match(html, /<pre[^>]+aria-label="Recorded payload"/);
  assert.match(html, /&quot;actionId&quot;: &quot;&lt;sample&gt;&quot;/);
  assert.match(html, /aria-label="Copy recorded payload"/);
  assert.doesNotMatch(html, /snippet-gutter|contenteditable/i);
});

test("a source preview preserves its offset while keeping numbers outside the selectable code", () => {
  const html = renderToStaticMarkup(<ReadOnlySnippet label="Recorded source" text={"  const n = 7;\nnext"}
    lineRange={{ start: 7, count: 2, marked: 8 }} />);
  assert.match(html, /class="snippet-gutter" aria-hidden="true"><span>7<\/span><span data-marked="true">8<\/span><\/div><pre/);
  assert.match(html, /<pre[^>]*data-marked="true"[^>]*--snippet-mark-offset:1/);
  assert.match(html, /<code>  const n = 7;\nnext<\/code>/);
});

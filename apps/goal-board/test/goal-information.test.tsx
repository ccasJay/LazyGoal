import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { BrowserControlSnapshot } from "../../../packages/web-contracts/src/index";
import { controlSnapshot } from "./control-fixtures";

(globalThis as typeof globalThis & { React: typeof React }).React = React;
const { GoalDetails } = await import("../src/panels");

function details(snapshot: BrowserControlSnapshot, syncNotice: string | null = null) {
  return renderToStaticMarkup(<GoalDetails snapshot={snapshot} syncNotice={syncNotice}
    exemptions={[]} exemptionsLoading={false} exemptionsError={null}
    revokingExemptionId={null} onRevokeExemption={() => {}} onArchive={() => {}} onDelete={() => {}} />);
}

function action(html: string, name: string) {
  const button = [...html.matchAll(/<button[^>]*>.*?<\/button>/g)].find(match => match[0].includes(name));
  assert.ok(button, `Missing action: ${name}`);
  return button[0];
}

function visibleText(html: string) {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

test("Goal details show the current confirmed Run and its exact counts while preserving record guards", () => {
  const initial = controlSnapshot();
  const waiting: BrowserControlSnapshot = {
    goal: { ...initial.goal, execution: { state: "active", committedThroughSequence: 2 } },
    session: { ...initial.session, waitingFor: "blocked", messages: { count: 3, recent: [] } },
  };
  const waitingHtml = details(waiting);
  assert.match(waitingHtml, /Needs input/);
  assert.match(visibleText(waitingHtml), /Current Run Run 1\b/);
  assert.match(action(waitingHtml, "Archive goal"), /\sdisabled=""/);
  const settling: BrowserControlSnapshot = {
    goal: { ...waiting.goal, runStatus: "completed", currentRunStepCount: 2 },
    session: { ...waiting.session, runStatus: "completed", messages: { count: 4, recent: [] } },
  };
  assert.match(action(details(settling), "Archive goal"), /\sdisabled=""/);
  const settled: BrowserControlSnapshot = {
    goal: { ...settling.goal, execution: { state: "inactive", committedThroughSequence: 5 } },
    session: { ...settling.session, executionOwner: false },
  };
  const settledHtml = details(settled);
  assert.match(visibleText(settledHtml), /Run status Finished\b/);
  assert.match(visibleText(settledHtml), /Runtime steps 2\b/);
  assert.match(visibleText(settledHtml), /Saved messages 4\b/);
  assert.doesNotMatch(action(settledHtml, "Archive goal"), /\sdisabled=""/);
  assert.doesNotMatch(action(settledHtml, "Delete goal"), /\sdisabled=""/);
  const stale = details(settled, "Updating Goal details…");
  assert.match(stale, /role="status">Updating Goal details…/);
  assert.match(action(stale, "Delete goal"), /\sdisabled=""/);

  const nextRun = details({
    goal: { ...waiting.goal, currentRunId: "run-2", runStatus: "running", currentRunStepCount: 0, earlierRunCount: 1 },
    session: { ...waiting.session, runId: "run-2", runStatus: "running", messages: { count: 5, recent: [] } },
  });
  assert.match(visibleText(nextRun), /Current Run Run 2\b/);
  assert.match(visibleText(nextRun), /Run ID run-2\b/);
  assert.match(visibleText(nextRun), /Runtime steps 0\b/);
  assert.match(visibleText(nextRun), /Earlier Runs 1\b/);
  assert.match(visibleText(nextRun), /Saved messages 5\b/);
  assert.match(action(nextRun, "Archive goal"), /\sdisabled=""/);
});

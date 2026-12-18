import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Chunk } from "@codemirror/merge";
import { EditorState } from "@codemirror/state";
import type { BrowserRunChanges, BrowserRunStatus } from "../../../packages/web-contracts/src";
import { actOnRunArtifact, browserApi } from "../src/api";
import { clearConnection, selectWorkspace, setConnection } from "../src/api-connection";
import type { SessionTimelineEntry } from "../src/session-timeline";
import { SessionTimeline } from "../src/components/SessionTimeline";
import { FilesContext } from "../src/files/files-context";
import { reviewNotice } from "../src/files/files-state";
import { locateReviewedLine } from "../src/files/current-file";
import { draftTextDigest } from "../src/control/draft-start";
import { changedLineNumber } from "../src/files/ReadOnlyFileDiff";
import { createMainTabsMemory, EMPTY_MAIN, openMainDocument } from "../src/main-work-area";

const identity = { goalId: "saved", runId: "run", committedThroughSequence: 10 };
const scope = { goalId: "saved", projectId: "original", hostEpoch: "host" };

test("every ended Desktop Run can be reviewed without an artifact, including failed and cancelled Runs", () => {
  function render(status: BrowserRunStatus, goalId = "saved") {
    const position = { runOrder: 2, runId: "run", sequence: 1, order: 0, itemKind: "fact" } as const;
    const run = { kind: "run", itemId: "run:run", runId: "run", position, status } as const;
    return renderToStaticMarkup(<FilesContext.Provider value={{ scope, open() {}, watermarks: [identity] }}>
      <SessionTimeline projection={{ items: [run], actionGroups: [], stages: [] }} currentRunId="run" runStatus={status}
        olderAvailable={false} showExecutionFacts={false} streamConnected={false} brandMark="mark.svg" artifactGoalId={goalId} />
    </FilesContext.Provider>);
  }
  for (const status of ["completed", "failed", "cancelled"] as const) assert.match(render(status), /Review changes for Run 3/);
  assert.doesNotMatch(render("running"), /Review changes/);
  assert.doesNotMatch(render("completed", "different"), /Review changes/);
});

test("Chat does not trail an ordinary no-change Run, but preserves real artifacts and review limits", () => {
  type RunEntry = Extract<SessionTimelineEntry, { kind: "run" }>;
  function render(netChanges?: RunEntry["netChanges"], artifactPaths?: readonly string[]) {
    const position = { runOrder: 2, runId: "run", sequence: 1, order: 0, itemKind: "fact" } as const;
    const run: RunEntry = { kind: "run", itemId: "run:run", runId: "run", position, status: "completed",
      ...(netChanges && { netChanges }), ...(artifactPaths && { artifactPaths }) };
    return renderToStaticMarkup(<FilesContext.Provider value={{ scope, open() {}, watermarks: [identity] }}>
      <SessionTimeline projection={{ items: [run], actionGroups: [], stages: [] }} currentRunId="run" runStatus="completed"
        olderAvailable={false} showExecutionFacts={false} streamConnected={false} brandMark="mark.svg" artifactGoalId="saved" />
    </FilesContext.Provider>);
  }
  const noChanges = { status: "complete", fileCount: 0, through: 10 } as const;
  assert.doesNotMatch(render(noChanges), /run-artifacts|No net changes|Review .*for Run 3/);
  const artifact = render(noChanges, ["unchanged.ts"]);
  assert.match(artifact, /Open unchanged.ts in editor/);
  assert.match(artifact, /File actions for unchanged.ts/);
  assert.doesNotMatch(artifact, />Open externally<|>Reveal in Finder</);
  assert.match(artifact, /No net changes/);
  assert.doesNotMatch(artifact, /Review .*for Run 3/);
  assert.match(render({ status: "complete", fileCount: 1, through: 10 }), /Review 1 file for Run 3/);
  assert.match(render({ status: "partial", fileCount: 2, through: 10 }), /2 files.*partial/);
  for (const html of [
    render(), render({ status: "partial", through: 10 }), render({ status: "unavailable", through: 10 }),
    render({ status: "complete", fileCount: 0, through: 9 }),
  ]) {
    assert.doesNotMatch(html, /No net changes|0 files/);
    assert.match(html, /(?:Review|unavailable).*for Run 3/);
  }
});

test("an empty partial or unavailable Run never claims no changes", () => {
  const empty: BrowserRunChanges = { ...identity, status: "complete", reasons: [], files: [] };
  assert.match(reviewNotice(empty)!, /No net file changes/);
  assert.match(reviewNotice({ ...empty, status: "partial", reasons: ["unsupported_tool"] })!, /Incomplete scope.*Shell/);
  assert.match(reviewNotice({ ...empty, status: "unavailable", reasons: ["missing_evidence"] })!, /Diff unavailable/);
  assert.equal(reviewNotice({ ...empty, files: [{ path: "a", kind: "deleted" }] }), undefined);
});

test("review tabs reuse one exact Run boundary, never take over drafts or persist across projects", () => {
  const target = { kind: "changes", runId: "r", runNumber: 2, through: 8 } as const;
  const draft = openMainDocument(EMPTY_MAIN, { kind: "current", path: "a.ts" });
  const state = openMainDocument(draft, target);
  assert.equal(openMainDocument(state, target).tabs.length, 2);
  assert.equal(openMainDocument(state, { ...target, through: 9 }).tabs.length, 3);
  assert.equal(openMainDocument(state, { ...target, runId: "next" }).tabs.length, 3);
  const memory = createMainTabsMemory();
  memory.remember("project", state);
  assert.deepEqual(memory.read("project")?.tabs, draft.tabs);
});

test("line jumps respect the selected side and exclude context, absent files and virtual final rows", () => {
  const doc = (text: string) => EditorState.create({ doc: text }).doc;
  const before = doc("context\nold\n"), after = doc("context\nfirst\nsecond\n");
  const chunks = Chunk.build(before, after);
  assert.equal(changedLineNumber(before, chunks, "a", before.line(2).from), 2);
  assert.equal(changedLineNumber(after, chunks, "b", after.line(3).from), 3);
  assert.equal(changedLineNumber(after, chunks, "b", 0), undefined);
  assert.equal(changedLineNumber(after, chunks, "b", after.length), undefined);
  const missing = doc("");
  const deletion = Chunk.build(before, missing);
  assert.equal(changedLineNumber(missing, deletion, "b", 0), undefined);
  assert.equal(changedLineNumber(before, deletion, "a", 0), 1);
});

test("requests stay with the original project and reject mismatched Run, file or watermark", async t => {
  setConnection({ baseUrl: "http://localhost", token: "fixture", hostEpoch: "host" });
  t.after(clearConnection);
  selectWorkspace("other");
  const file = { ...identity, path: "a+ b/文.ts", before: null, after: "" };
  const list = { ...identity, status: "complete", reasons: [], files: [{ path: file.path, kind: "created" }] };
  let response: unknown = list;
  let url = new URL("http://localhost");
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    url = new URL(input);
    assert.equal(init.cache, "no-store");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer fixture");
    return Response.json(response);
  });
  const read = () => browserApi.runChanges("original", "saved", "run", 10);
  assert.deepEqual(await read(), list);
  assert.equal(url.pathname, "/api/projects/original/api/goals/saved/runs/run/changes");
  assert.equal(url.searchParams.get("through"), "10");
  response = { ...list, runId: "different" };
  await assert.rejects(read, /invalid_api_response/);
  const detail = () => browserApi.runChangeFile("original", "saved", "run", 10, file.path);
  response = file;
  assert.deepEqual(await detail(), file);
  assert.equal(url.searchParams.get("path"), file.path);
  for (const mismatch of [{ goalId: "other" }, { path: "other" }, { committedThroughSequence: 11 }]) {
    response = { ...file, ...mismatch };
    await assert.rejects(detail, /invalid_api_response/);
  }
});

test("Run artifact actions keep the menu's project, Run and file even when another project is selected", async t => {
  setConnection({ baseUrl: "http://localhost", token: "fixture", hostEpoch: "host" });
  t.after(clearConnection);
  selectWorkspace("other");
  let called = 0;
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    called++;
    assert.equal(new URL(input).pathname, "/api/projects/original/api/goals/saved/runs/run/artifacts/reveal");
    assert.equal(init.method, "POST");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer fixture");
    assert.deepEqual(JSON.parse(String(init.body)), { path: "docs/report.md" });
    return Response.json({ ok: true });
  });
  await actOnRunArtifact("original", "saved", "run", "docs/report.md", "reveal");
  assert.equal(called, 1);
});

test("a verified After jump requires both the latest disk text and any visible draft to match, including line endings", async () => {
  const text = "first\r\nsecond\r\n";
  const target = { kind: "changes", runId: "run", runNumber: 1, through: 10 } as const;
  const jump = { target, digest: await draftTextDigest(text), line: 2 };
  assert.equal((await locateReviewedLine(jump, text)).line, 2);
  assert.equal((await locateReviewedLine(jump, text, text)).line, 2);
  for (const attempt of [
    locateReviewedLine(jump, text, "unsaved"), locateReviewedLine(jump, text, ""),
    locateReviewedLine(jump, text.replaceAll("\r", "")), locateReviewedLine(jump, "new\ntext"),
    locateReviewedLine({ ...jump, line: 3 }, text), locateReviewedLine({ ...jump, digest: undefined }, text),
  ]) {
    const result = await attempt;
    assert.equal(result.line, undefined);
    assert.ok(result.notice);
  }
});

test("current file navigation reuses a single tab without retaining a stale review or historical line", () => {
  const target = { kind: "changes", runId: "run", runNumber: 1, through: 10 } as const;
  const current = { kind: "current", path: "report.md" } as const;
  const state = openMainDocument(EMPTY_MAIN, { ...current, line: 5 }, true);
  const review = openMainDocument(state, target);
  const jump = { ...current, review: { target, line: 3, digest: "private" } };
  const opened = openMainDocument(review, jump);
  assert.equal(opened.active, state.active);
  assert.equal(opened.tabs.length, 2);
  assert.equal(opened.tabs[0].kind === "document" && opened.tabs[0].preview, false);
  assert.deepEqual(opened.tabs[0].kind === "document" && opened.tabs[0].target, jump);
  const memory = createMainTabsMemory();
  memory.remember("scope", opened);
  const remembered = memory.read("scope")!.tabs[0];
  assert.deepEqual(remembered.kind === "document" && remembered.target, current);
  const direct = openMainDocument(opened, current);
  assert.deepEqual(direct.tabs[0].kind === "document" && direct.tabs[0].target, current);
});

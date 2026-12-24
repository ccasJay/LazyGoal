import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EnvironmentDesk } from "../src/assistant/EnvironmentDesk";
import { EnvironmentFolders } from "../src/assistant/EnvironmentFolders";
import { createAssistantDrafts } from "../src/assistant/assistant-drafts";

test("Assistant presents the environment's own draft and does not delegate without a mounted main folder", () => {
  const drafts = createAssistantDrafts();
  drafts.edit("A", { objective: "Project A task", criteria: "Check A", budget: "4" });
  drafts.edit("B", { objective: "Project B task" });
  const html = renderToStaticMarkup(<EnvironmentDesk id="A" canSubmit={false} drafts={drafts} />);
  assert.match(html, /Project A task/);
  assert.match(html, /Check A/);
  assert.match(html, /Model request budget/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>Delegate<\/button>/);
  assert.doesNotMatch(html, /Project B task|Choose model|Trajectory|Metrics/);
});

test("Environment directory controls do not promote missing folders", () => {
  const html = renderToStaticMarkup(<EnvironmentFolders project={{
    projectId: "A", name: "A", mainFolderId: "main", state: "closed",
    folders: [
      { folderId: "main", path: "/a", branch: "dev", missing: false },
      { folderId: "missing", path: "/b", branch: null, missing: true },
      { folderId: "other", path: "/c", branch: "dev", missing: false },
    ],
  }} />);
  assert.match(html, /Add folder…/);
  assert.match(html, /Missing/);
  assert.equal((html.match(/Set as main/g) ?? []).length, 1);
  assert.equal((html.match(/>Remove<\/button>/g) ?? []).length, 3);
});

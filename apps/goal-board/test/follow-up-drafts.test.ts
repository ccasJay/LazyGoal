import assert from "node:assert/strict";
import { test } from "node:test";
import { createFollowUpDrafts } from "../src/follow-up-drafts";

test("follow-up drafts are isolated by project and Goal and survive view changes within the window", () => {
  const drafts = createFollowUpDrafts();
  drafts.update("project-a", "goal-1", "A1");
  drafts.update("project-a", "goal-2", "A2");
  drafts.update("project-b", "goal-1", "B1");
  assert.equal(drafts.read("project-a", "goal-1")?.text, "A1");
  assert.equal(drafts.read("project-a", "goal-2")?.text, "A2");
  assert.equal(drafts.read("project-b", "goal-1")?.text, "B1");
  assert.equal(createFollowUpDrafts().read("project-a", "goal-1"), undefined);
});

test("a late success clears only its original Goal and unchanged draft revision", () => {
  const drafts = createFollowUpDrafts();
  drafts.update("project-a", "goal-1", "same");
  const submitted = drafts.read("project-a", "goal-1");
  drafts.update("project-a", "goal-1", "edited after send");
  drafts.update("project-a", "goal-1", "same");
  drafts.update("project-a", "goal-2", "different Goal");
  drafts.clearSubmitted("project-a", "goal-1", submitted);
  assert.equal(drafts.read("project-a", "goal-1")?.text, "same");
  drafts.clearSubmitted("project-a", "goal-1", drafts.read("project-a", "goal-1"));
  assert.equal(drafts.read("project-a", "goal-1"), undefined);
  assert.equal(drafts.read("project-a", "goal-2")?.text, "different Goal");
});

test("emptying the textbox explicitly discards the draft and notifies mounted views", () => {
  const drafts = createFollowUpDrafts();
  let notifications = 0;
  const stop = drafts.subscribe(() => { notifications++; });
  drafts.update("project-a", "goal-1", "unsent");
  drafts.update("project-a", "goal-1", "unsent");
  drafts.update("project-a", "goal-1", "");
  assert.equal(drafts.read("project-a", "goal-1"), undefined);
  assert.equal(notifications, 2);
  stop();
});

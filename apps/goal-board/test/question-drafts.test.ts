import assert from "node:assert/strict";
import { test } from "node:test";
import { createQuestionDrafts } from "../src/question-drafts";
import { buildAnswers } from "../src/interaction-state";

const view = {
  kind: "question", goalId: "goal-a", runId: "run-1", interactionId: "question:ask-1",
  requestId: "ask-1", decisions: ["answer_questions", "skip_question"], truncated: false,
} as const;
const questions = [
  { id: "first", header: "Continue", question: "Continue?", multiSelect: false, options: [{ id: "go", label: "Go" }] },
  { id: "second", header: "Notes", question: "Any notes?", multiSelect: false, options: [] },
] as const;

test("returning to a waiting questionnaire restores the page, choices, custom text and separate overall reply", () => {
  const drafts = createQuestionDrafts();
  drafts.edit("p", view, questions, { kind: "toggle_option", questionId: "first", optionId: "go", checked: true });
  drafts.edit("p", view, questions, { kind: "move_question", delta: 1 });
  drafts.edit("p", view, questions, { kind: "other_text", questionId: "second", value: "  keep this  " });
  drafts.edit("p", view, questions, { kind: "mode", mode: "reply" });
  drafts.edit("p", view, questions, { kind: "reply_text", value: "A separate reply" });

  const other = { ...view, goalId: "goal-b" };
  drafts.edit("p", other, questions, { kind: "reply_text", value: "Other Goal" });
  drafts.edit("another-project", view, questions, { kind: "reply_text", value: "Other project" });
  drafts.reconcile("p", { goalId: view.goalId, interaction: { ...view } });
  const restored = drafts.read("p", { ...view })!;
  assert.equal(restored.currentIndex, 1);
  assert.equal(restored.mode, "reply");
  assert.equal(restored.replyText, "A separate reply");
  assert.equal(restored.answers.second.otherText, "  keep this  ");
  assert.deepEqual(restored.answers.first.optionIds, ["go"]);
  drafts.edit("p", view, questions, { kind: "mode", mode: "answers" });
  assert.equal(buildAnswers(drafts.read("p", view)!, questions).length, 2);
  assert.equal(drafts.read("p", other)?.replyText, "Other Goal");
  assert.equal(drafts.read("another-project", view)?.replyText, "Other project");
  assert.equal(createQuestionDrafts().read("p", view), undefined);
});

test("a new Run or request invalidates the previous draft; its late receipt cannot clear the new one", () => {
  for (const next of [
    { ...view, runId: "run-2" },
    { ...view, interactionId: "question:replacement" },
    { ...view, requestId: "ask-2" },
  ]) {
    const drafts = createQuestionDrafts();
    drafts.edit("p", view, questions, { kind: "move_question", delta: 1 });
    assert.equal(drafts.read("p", next), undefined);
    drafts.reconcile("p", { goalId: view.goalId, interaction: next });
    assert.equal(drafts.read("p", view), undefined);
    drafts.edit("p", next, questions, { kind: "reply_text", value: "New" });
    drafts.clear("p", view);
    assert.equal(drafts.read("p", next)?.replyText, "New");
    assert.equal(drafts.read("p", next)?.currentIndex, 0);
    drafts.clear("p", next);
    assert.equal(drafts.read("p", next), undefined);
  }
});

test("an authoritative end of the wait clears just that Goal in that project", () => {
  const drafts = createQuestionDrafts();
  const other = { ...view, goalId: "goal-b" };
  for (const identity of [view, other]) {
    drafts.edit("p", identity, questions, { kind: "reply_text", value: "Pending" });
    drafts.edit("another-project", identity, questions, { kind: "reply_text", value: "Pending" });
  }
  drafts.reconcile("p", { goalId: view.goalId });
  assert.equal(drafts.read("p", view), undefined);
  assert.equal(drafts.read("p", other)?.replyText, "Pending");
  assert.equal(drafts.read("another-project", view)?.replyText, "Pending");
});

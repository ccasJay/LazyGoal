import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";

(globalThis as any).React = React;

if (typeof globalThis.window === "undefined") {
  (globalThis as any).window = {
    location: { hash: "", host: "localhost", protocol: "http:" },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
  };
}

const questions = [
  {
    id: "source",
    header: "Choose a source",
    question: "Which notes should I include?",
    multiSelect: false,
    options: [
      { id: "approved", label: "Approved notes" },
      { id: "all", label: "All notes" },
    ],
  },
  {
    id: "sections",
    header: "Choose sections",
    question: "Which sections should I include?",
    multiSelect: true,
    options: [
      { id: "summary", label: "Summary" },
      { id: "details", label: "Details" },
    ],
  },
] as const;

const detail = { kind: "question", questions } as const;

async function render(overrides: Record<string, unknown> = {}): Promise<string> {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { QuestionInteractionView } = await import("../src/interaction-panel");
  const { createInteractionSubmissionState, createQuestionDraft } = await import("../src/interaction-state");
  return renderToStaticMarkup(
    React.createElement(QuestionInteractionView, {
      interactionId: "question:ask-1",
      detail,
      draft: createQuestionDraft(),
      submission: createInteractionSubmissionState(),
      chrome: { label: "Question", stopping: false, busy: false },
      skipConfirmOpen: false,
      onEvent: () => {},
      ...overrides,
    }),
  );
}

test("问卷逐题展示当前题目与进度，最后一页提供唯一提交入口", async () => {
  const { createQuestionDraft, moveQuestion, setOtherText, toggleOption } = await import("../src/interaction-state");
  const draft = toggleOption(createQuestionDraft(), questions[0], "approved", true);
  const html = await render({ draft });

  assert.match(html, /aria-label="Questionnaire interaction"/);
  assert.match(html, /Question 1 of 2/);
  assert.match(html, /1 answered/);
  assert.match(html, /aria-label="Question page progress"/);
  assert.match(html, /Choose a source/);
  assert.match(html, /Which notes should I include\?/);
  assert.doesNotMatch(html, /Which sections should I include\?/);
  assert.equal((html.match(/class="question"/g) ?? []).length, 1, "只渲染当前题目");
  assert.match(html, /Previous question/);
  assert.match(html, /Next question/);
  assert.doesNotMatch(html, /Send answers/, "非最后一页不提供提交入口");
  assert.doesNotMatch(html, /Confirm skip/);

  const lastPage = moveQuestion(draft, questions, 1);
  const lastHtml = await render({ draft: lastPage });
  assert.match(lastHtml, /Question 2 of 2/);
  assert.match(lastHtml, /Which sections should I include\?/);
  assert.doesNotMatch(lastHtml, /Which notes should I include\?/);
  assert.equal((lastHtml.match(/Send answers/g) ?? []).length, 1, "最后一页只有一处提交操作");

  const otherDraft = setOtherText(createQuestionDraft(), questions[0], "Notes I wrote");
  assert.match(await render({ draft: otherDraft }), /value="Notes I wrote"/);
});

test("单题直接展示选项和常驻文本输入", async () => {
  const question = {
    ...questions[0],
    options: [...questions[0].options, { id: "wiki", label: "Wiki" }],
  };
  const html = await render({ detail: { ...detail, questions: [question] } });

  assert.equal((html.match(/role="radio"/g) ?? []).length, 4);
  assert.match(html, /<input[^>]+type="text"[^>]+placeholder="Write your own answer…"/);
  assert.match(html, />Send answer</);
  assert.doesNotMatch(html, /Response method|Previous question|Answer review/);
});

test("问卷允许部分作答与全空提交，单选 Other 与选项互斥", async () => {
  const { canSubmitAnswers, createQuestionDraft, toggleOption, setOtherText, buildAnswers } = await import("../src/interaction-state");
  let draft = createQuestionDraft();
  assert.equal(canSubmitAnswers(questions), true, "全空问卷仍可一次提交");
  assert.deepEqual(buildAnswers(draft, questions), []);
  draft = toggleOption(draft, questions[0], "approved", true);
  assert.equal(canSubmitAnswers(questions), true);
  assert.deepEqual(buildAnswers(draft, questions), [{ questionId: "source", optionIds: ["approved"] }]);
  draft = toggleOption(draft, questions[1], "summary", true);
  draft = toggleOption(draft, questions[1], "details", true);
  assert.deepEqual(buildAnswers(draft, questions), [
    { questionId: "source", optionIds: ["approved"] },
    { questionId: "sections", optionIds: ["summary", "details"] },
  ]);

  // 多选取消已选项后只保留剩余选择。
  draft = toggleOption(draft, questions[1], "summary", false);
  assert.deepEqual(buildAnswers(draft, questions)[1], { questionId: "sections", optionIds: ["details"] });
  draft = toggleOption(draft, questions[1], "summary", true);

  // 单字符自填即视为已作答。
  draft = setOtherText(draft, questions[0], "A");
  assert.deepEqual(buildAnswers(draft, questions)[0], { questionId: "source", optionIds: [], otherText: "A" });

  // 单选题保留自定义草稿，仅提交当前选择。
  draft = setOtherText(draft, questions[0], "Use the wiki");
  assert.deepEqual(buildAnswers(draft, questions)[0], { questionId: "source", optionIds: [], otherText: "Use the wiki" });
  draft = toggleOption(draft, questions[0], "all", true);
  assert.deepEqual(buildAnswers(draft, questions)[0], { questionId: "source", optionIds: ["all"] });
  const { questionDraftFor } = await import("../src/interaction-state");
  assert.equal(questionDraftFor(draft, "source").otherText, "Use the wiki");
  draft = setOtherText(draft, questions[0], "  ");
  assert.equal(canSubmitAnswers(questions), true, "空白自填不算作答但仍可提交部分答案");
});

test("切换整体回复保留两份草稿且只提交当前模式", async () => {
  const { buildAnswers, createQuestionDraft, setReplyText, setResponseMode, toggleOption } = await import("../src/interaction-state");
  let draft = toggleOption(createQuestionDraft(), questions[0], "approved", true);
  draft = setResponseMode(draft, "reply");
  draft = setReplyText(draft, "Please handle this my way.");
  // 切回逐题回答：草稿保留；整体回复也保留。
  draft = setResponseMode(draft, "answers");
  assert.deepEqual(buildAnswers(draft, questions), [{ questionId: "source", optionIds: ["approved"] }]);
  draft = setResponseMode(draft, "reply");
  assert.equal(draft.replyText, "Please handle this my way.");
  assert.equal(draft.answers.source.optionIds[0], "approved");
});

test("整体回复可以返回问卷，跳过需要显式确认", async () => {
  const { createQuestionDraft, setReplyText, setResponseMode } = await import("../src/interaction-state");
  const draft = setReplyText(setResponseMode(createQuestionDraft(), "reply"), "Send one overall reply");
  const html = await render({ draft });
  assert.match(html, /Back to questions/);
  assert.match(html, /This reply replaces the questionnaire/);
  assert.match(html, />Overall reply</);
  assert.match(html, /Send reply/);
  assert.doesNotMatch(html, /Confirm skip/);

  const confirmed = await render({ draft: createQuestionDraft(), skipConfirmOpen: true });
  assert.match(confirmed, /Skipping continues this Run without answers/);
  assert.match(confirmed, /Confirm skip/);
  assert.match(confirmed, /Keep answering/);
});

test("提交等待期间仍可停止 Run、核验结果且不重复提交", async () => {
  const { createQuestionDraft, moveQuestion } = await import("../src/interaction-state");
  const html = await render();
  assert.match(html, /Stop run/);
  // 文本框只由提交按钮提交；没有把 Enter／Escape 绑定为批准、跳过或停止的提示。
  assert.doesNotMatch(html, /Enter to send|Press Enter/);

  const submitting = {
    phase: "submitting" as const,
    frozen: {
      inputId: "input-1",
      command: {
        kind: "answer_ask_user" as const,
        runId: "run-1",
        requestId: "ask-1",
        answers: [{ questionId: "source", optionIds: ["approved"] }],
      },
    },
    error: null,
  };
  const busyHtml = await render({ submission: submitting });
  assert.match(busyHtml, /Stop run/);
  assert.match(busyHtml, /Waiting for confirmation/);
  assert.match(busyHtml, /Check saved decision/, "提交在途时保留核验入口");
  assert.doesNotMatch(busyHtml, /Send answers/, "第一页不出现提交入口");
  assert.doesNotMatch(busyHtml, /Retry the same decision/, "未确认结果前不提供重试");

  const lastPage = moveQuestion(createQuestionDraft(), questions, 1);
  const lastHtml = await render({ draft: lastPage, submission: submitting });
  assert.equal((lastHtml.match(/Send answers/g) ?? []).length, 1);
  const sendTag = lastHtml.match(/<button[^>]*class="[^"]*question-send[^"]*"[^>]*>/)?.[0];
  assert.ok(sendTag, "最后一页存在提交按钮");
  assert.match(sendTag, /\sdisabled=""/, "提交在途时禁用提交入口");
  const stopTag = lastHtml.match(/<button[^>]*class="[^"]*interaction-stop[^"]*"[^>]*>/)?.[0];
  assert.ok(stopTag, "问卷始终保留停止入口");
  assert.doesNotMatch(stopTag, /\sdisabled=""/, "提交在途不影响停止 Run");
  assert.match(lastHtml, /Check saved decision/);
});

test("结果不明时冻结原身份并提供核验与同身份重试", async () => {
  const { resolveDecisionInputId } = await import("../src/interaction-state");
  const command = (content: string) => ({
    kind: "reply_to_question" as const,
    runId: "run-1",
    requestId: "ask-1",
    content,
  });
  const unverified = {
    phase: "unverified" as const,
    frozen: { inputId: "input-frozen", command: command("Original decision") },
    error: "Network failed",
  };
  assert.equal(resolveDecisionInputId(unverified, command("Original decision"), () => "new-id"), "input-frozen");
  assert.equal(resolveDecisionInputId(unverified, command("Changed decision"), () => "new-id"), "new-id");

  const html = await render({ submission: unverified });
  assert.match(html, /Check saved decision/);
  assert.match(html, /Retry the same decision/);
  assert.match(html, /The result could not be confirmed/);
  assert.match(html, /Network failed/);
});

test("核验确认未保存后回到可编辑并保留原决定身份", async () => {
  const { selectInteractionSubmission } = await import("../src/interaction-state");
  const submission = selectInteractionSubmission([
    {
      intent: {
        kind: "session_input",
        intentId: "input-frozen",
        goalId: "goal-1",
        input: {
          kind: "respond",
          inputId: "input-frozen",
          runId: "run-1",
          requestId: "ask-1",
          response: { kind: "skip_question" },
        },
      },
      phase: "unknown",
      receipt: { intentId: "input-frozen", status: "unknown" },
      verification: "not_applied",
    },
  ], { goalId: "goal-1", runId: "run-1", requestId: "ask-1" }, () => "unused");
  assert.equal(submission.phase, "editing");
  assert.equal(submission.frozen?.inputId, "input-frozen");
  assert.equal(submission.error, null);
});

test("失效请求不再提供任何决定操作", async () => {
  const invalidated = {
    phase: "invalidated" as const,
    frozen: null,
    error: "This request is no longer current.",
  };
  const html = await render({ submission: invalidated });
  assert.match(html, /no longer current/);
  assert.doesNotMatch(html, /Send answers|Send reply|Confirm skip/);
});

test("工具审批区域默认单次授权，完整输入可见且拒绝需要非空理由", async () => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { ActionInteractionView } = await import("../src/interaction-panel");
  const { createInteractionSubmissionState } = await import("../src/interaction-state");
  const base = {
    detail: {
      kind: "action_approval" as const,
      actionId: "action-1",
      toolId: "write_file",
      approvalKind: "tool" as const,
      input: { path: "src/file.ts", content: "complete body" },
    },
    summary: {
      actionId: "action-1",
      toolId: "write_file",
      status: "awaiting_approval" as const,
      inputPreview: "{...}",
      inputPreviewTruncated: true,
      targetPath: "src/file.ts",
    },
    scope: "action" as const,
    rejection: "",
    rejectionOpen: false,
    submission: createInteractionSubmissionState(),
    chrome: { label: "action_approval", stopping: false, busy: false },
    onEvent: () => {},
  };
  const html = renderToStaticMarkup(React.createElement(ActionInteractionView, base));
  assert.match(html, /Your approval is needed/);
  assert.match(html, /Tool permission request/);
  assert.match(html, /Approve once/);
  assert.match(html, /complete body/, "the complete canonical input is reviewable");
  assert.match(html, /src\/file\.ts/);
  assert.match(html, /Reject action/);
  assert.equal(html.includes("Retry action"), false, "a normal approval never asks for a retry");

  const edited = { path: "src/file.ts", content: "reviewed body" };
  const reviewed = renderToStaticMarkup(React.createElement(ActionInteractionView, {
    ...base,
    editing: true,
    draftInput: JSON.stringify(edited),
    reviewing: false,
    review: {
      actionId: base.detail.actionId, toolId: base.detail.toolId, originalInput: base.detail.input,
      finalInput: edited, changed: true, scope: "action", availableScopes: ["action"],
      capability: { network: "none", extraFiles: [], targetPaths: [edited.path] },
      requiresSandboxApproval: false, reviewRef: "review-1",
    },
  }));
  for (const label of ["Tool input", "Original parameters", "Final parameters"]) {
    assert.match(reviewed, new RegExp(`<pre[^>]*aria-label="${label}"`));
  }
  assert.match(reviewed, /<textarea[^>]*name="edited-tool-input"/);
  assert.match(reviewed, /reviewed body/);
  assert.match(reviewed, /Approve revision once/);
  assert.doesNotMatch(reviewed, /contenteditable/);

  const recovery = renderToStaticMarkup(React.createElement(ActionInteractionView, {
    ...base,
    detail: { ...base.detail, kind: "action_recovery" as const },
    summary: { ...base.summary, status: "outcome_unknown" as const },
    rejection: "Not safe to repeat",
  }));
  assert.match(recovery, /Action result needs review/);
  assert.match(recovery, /may already have run/);
  assert.match(recovery, /Retry action/);
  assert.equal(recovery.includes("Approve once"), false, "recovery only allows the single retry decision");
  assert.equal(recovery.includes("Approve for this Goal"), false, "recovery never offers ongoing permission");
});

test("详情读取失败时保留等待并说明限制", async () => {
  const { interactionDetailErrorText } = await import("../src/interaction-panel");
  assert.match(interactionDetailErrorText("interaction_details_unavailable"), /Retry before making a decision/);
  assert.match(interactionDetailErrorText("stale_run"), /latest saved state/);
  assert.match(interactionDetailErrorText("goal_not_found"), /no longer available/);
});

test("切换问卷后旧回应的异步结果只更新原输入，不覆盖当前问卷", async () => {
  const { selectInteractionSubmission } = await import("../src/interaction-state");
  const intents = [
    {
      intent: {
        kind: "session_input" as const,
        intentId: "input-old",
        goalId: "goal-1",
        input: {
          kind: "respond" as const,
          inputId: "input-old",
          runId: "run-1",
          requestId: "ask-old",
          response: { kind: "skip_question" as const },
        },
      },
      phase: "accepted" as const,
      receipt: { intentId: "input-old", status: "accepted" as const },
    },
    {
      intent: {
        kind: "session_input" as const,
        intentId: "input-old-late",
        goalId: "goal-1",
        input: {
          kind: "respond" as const,
          inputId: "input-old-late",
          runId: "run-1",
          requestId: "ask-old",
          response: { kind: "skip_question" as const },
        },
      },
      phase: "unknown" as const,
      receipt: { intentId: "input-old-late", status: "unknown" as const },
      verification: "unknown" as const,
    },
  ];
  const current = selectInteractionSubmission(intents, { goalId: "goal-1", runId: "run-1", requestId: "ask-new" }, () => "unused");
  assert.equal(current.phase, "editing", "旧请求的结果不影响当前问卷");
  assert.equal(current.frozen, null);
  assert.equal(current.error, null);
});

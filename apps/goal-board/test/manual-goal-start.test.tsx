import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { BrowserGoalSessionState } from "../../../packages/web-contracts/src/index";
import type { DraftGoalMode, DraftStartCommand } from "../src/control/draft-start";

(globalThis as { React?: typeof React }).React = React;

test("首次发送丢失响应时只查原收据；明确未受理才原样重试，重载后模型不丢且不保存正文", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  const journal = new Map<string, string>();
  const sessionStorage = {
    getItem: (key: string) => journal.get(key) ?? null,
    setItem: (key: string, value: string) => journal.set(key, value),
    removeItem: (key: string) => journal.delete(key),
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#fixture" }, sessionStorage } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  });
  const { useRunCommands } = await import("../src/hooks/useRunCommands");
  const { useControlIntents } = await import("../src/hooks/useControlIntents");
  const starts: DraftStartCommand[] = [], reads: string[] = [], opened: string[] = [];
  const skill = { id: "global:review", version: "a".repeat(64) };
  let post: "lost" | "503" | "500" | "accepted" = "lost";
  let query: "offline" | "missing" | "pending" | "cleared" | "applied" = "offline";
  const bodyReceipt = (c: DraftStartCommand) => ({
    goalId: c.goalId, inputId: c.inputId, kind: "message", sequence: 1, admittedAtRevision: 0, status: "pending",
  });
  t.mock.method(globalThis, "fetch", async (path, options) => {
    if (options?.method === "POST") {
      const command: DraftStartCommand = JSON.parse(options.body);
      starts.push(command);
      if (post === "lost") throw Error("lost after sending");
      if (post === "500") return Response.json({ intentId: command.intentId, status: "rejected", error: "create_failed" }, { status: 500 });
      if (post === "503") return Response.json({ intentId: command.intentId, status: "rejected", error: "execution_unavailable" }, { status: 503 });
      return Response.json({ intentId: command.intentId, status: "accepted", result: { kind: "create_session", result: {
        ok: true, existing: false, goalId: command.goalId, runId: "run-fixture", receipt: bodyReceipt(command),
      } } }, { status: 202 });
    }
    reads.push(String(path));
    if (query === "offline") throw Error("offline");
    if (query === "missing") return Response.json({ error: "GOAL_NOT_FOUND" }, { status: 404 });
    return Response.json({ ok: true, found: true, receipt: { ...bodyReceipt(starts.at(-1)!), status: query } });
  });
  let draftMode: DraftGoalMode = "harness";
  function board(model: string | null, session: BrowserGoalSessionState | null = null) {
    let entry!: ReturnType<typeof useRunCommands>;
    function Entry() {
      const control = useControlIntents();
      entry = useRunCommands({
        control, session, draftGoalId: React.useRef<string | null>(null), draftSessionOpen: true,
        draftGoalMode: draftMode, onSelectDraftGoalMode: mode => { draftMode = mode; },
        draftModelId: model, draftModelConnectionName: "fixture-connection",
        onOpenModelPicker: () => {}, onDraftCatalogRejected: () => false, onDraftCreated: id => opened.push(id), onRefreshSession: async () => {}, onRefreshGoals: async () => {},
      });
      return null;
    }
    renderToStaticMarkup(React.createElement(Entry));
    return entry;
  }

  const first = board("fixture-model");
  await Promise.all([first.submitDraftMessage("private fixture text", "high", skill), first.submitDraftMessage("private fixture text", "high", skill)]);
  assert.equal(starts.length, 1);
  const [original] = starts;
  assert.equal(original?.goalMode, undefined, "Harness 使用既有普通创建命令");
  assert.equal(reads.length, 1);
  assert.match(reads[0]!, new RegExp(original!.goalId + "/inputs/" + original!.inputId + "$"));
  assert.equal(journal.size, 1);
  assert.doesNotMatch([...journal.values()][0]!, /private fixture text|fixture-token/);
  assert.equal(await first.submitDraftMessage("different content", "low", null), false);
  await first.recoverDraftStart();
  assert.equal(starts.length, 1, "核验失败仅查询，不能触发第二次 POST");
  query = "missing";
  await first.recoverDraftStart();
  assert.equal(starts.length, 1, "核实未创建仍等待明确重试");
  first.editDraftStart();
  assert.equal(await first.submitDraftMessage("edited while 404 may race", undefined, null), false);
  assert.equal(starts.length, 1);
  post = "503";
  await first.recoverDraftStart();
  assert.deepEqual(starts[1], original);
  post = "accepted";
  await first.recoverDraftStart();
  assert.deepEqual(starts[2], original, "503 后仍复用原 Goal、inputId、连接、模型、推理和 Skill");
  assert.deepEqual(opened, [original!.goalId]);
  assert.equal(journal.size, 0);

  const empty = board(null);
  assert.equal(await empty.submitDraftMessage("/supergoal"), true);
  assert.equal(draftMode, "supergoal");
  assert.equal(starts.length, 3, "草稿中的命令不进入控制端口，不创建 Goal 或发送正文");
  assert.match((await empty.submitDraftMessage("/supergoal now") as { error: string }).error, /arguments/);
  const second = board("restored-model");
  post = "lost"; query = "offline";
  const attachments = [
    { kind: "upload" as const, name: "private.txt", text: "secret sample" },
    { kind: "upload" as const, name: "notes.md", text: "second sample" },
  ];
  await second.submitDraftMessage("another private fixture", "high", skill, attachments);
  assert.deepEqual(starts.at(-1)?.textAttachments, attachments);
  assert.equal(starts.at(-1)?.goalMode, "supergoal");
  assert.doesNotMatch([...journal.values()][0]!, /another private fixture|secret sample|private\.txt|notes\.md|second sample/);
  const frozen = starts.at(-1)!;
  draftMode = "harness";
  const reloaded = board(null);
  assert.equal(reloaded.draftStartRecovery?.goalMode, "supergoal");
  assert.equal(await reloaded.submitDraftMessage("/supergoal"), false);
  assert.equal(reloaded.draftStartRecovery?.modelId, "restored-model");
  assert.equal(await reloaded.submitDraftMessage("another private fixture", "low", null), false);
  await reloaded.recoverDraftStart();
  assert.equal(starts.length, 4);
  query = "missing";
  await reloaded.recoverDraftStart();
  assert.equal(await reloaded.submitDraftMessage("wrong after reload", "low", null, attachments), false);
  assert.equal(await reloaded.submitDraftMessage("another private fixture", "low", null), false);
  assert.equal(await reloaded.submitDraftMessage("another private fixture", "low", null, [...attachments].reverse()), false);
  assert.equal(starts.length, 4);
  post = "accepted";
  assert.equal(await reloaded.submitDraftMessage("another private fixture", "low", null, attachments), true);
  assert.deepEqual(starts.at(-1), frozen, "刷新后由原配置重建，不采用新草稿的模型、Skill 或推理设置");

  post = "500"; query = "pending";
  const pending = board("fixture-model");
  await pending.submitDraftMessage("pending fixture", undefined, null);
  const count = starts.length;
  const originalPending = starts.at(-1)!;
  pending.editDraftStart();
  assert.equal(await pending.submitDraftMessage("different fixture", undefined, null), false);
  assert.equal(starts.length, count, "已冻结但未发布时不得换载荷、另建或跳转");
  assert.notEqual(opened.at(-1), originalPending.goalId);
  post = "accepted";
  await pending.recoverDraftStart();
  assert.deepEqual(starts.at(-1), originalPending);
  assert.equal(opened.at(-1), originalPending.goalId);

  post = "lost"; query = "offline";
  await board("fixture-model").submitDraftMessage("reloaded fixture", undefined, null);
  const lastCount = starts.length;
  query = "applied";
  await board(null).recoverDraftStart();
  assert.equal(starts.length, lastCount);
  assert.equal(opened.at(-1), starts.at(-1)!.goalId, "已发布的首条持久化收据足以打开原 Goal");
  assert.equal(journal.size, 0);

  query = "cleared";
  const removed = board("fixture-model");
  await removed.submitDraftMessage("removed fixture", undefined, null);
  const removedCount = starts.length;
  await removed.recoverDraftStart();
  assert.equal(starts.length, removedCount, "已删除收据不重放");
  assert.equal(journal.size, 0);

  const history = { included: false, source: "activity" } as const;
  const parent = board("fixture-model", {
    goalId: "parent", currentRunId: "parent-run", runStatus: "completed", intent: "Review",
    currentRunStepCount: 0, earlierRunCount: 0, history: { messages: history, steps: history, stages: history },
    continuation: { available: true }, supergoal: { status: "waiting", childGoalId: "child" },
  });
  assert.equal(await parent.onSubmitContinuation("A new request"), false);
  assert.equal(await parent.submitSpec("A different task"), false);
  assert.equal(starts.length, removedCount, "子任务结束前不启动新的父 Run");
});

test("确认没有 Worker 认领的启动才提供 Retry start、删除与缺失模型选择", async () => {
  const { RunRecoveryRow } = await import("../src/components/RunRecoveryControls");
  const { DeleteGoalButton } = await import("../src/components/DeleteGoalButton");
  const { Popover } = await import("../src/components/ui/popover");
  const props = { resume: { id: "resume", available: true, label: "Resume Run", group: "run" } as const, busy: false,
    modelLabel: "fixture-model", onResume: () => {} };
  const blocked = renderToStaticMarkup(<RunRecoveryRow {...props} startBlocked
    deleteAction={<DeleteGoalButton title="fixture" disabled={false} onDelete={() => {}} />} />);
  assert.match(blocked, /was saved but did not start/);
  assert.match(blocked, /Retry start/);
  assert.match(blocked, /Delete goal/);
  assert.match(blocked, /fixture-model/);
  const legacy = renderToStaticMarkup(<Popover><RunRecoveryRow {...props} startBlocked modelLabel="Choose model" chooseModel={() => {}} /></Popover>);
  assert.match(legacy, /Choose a model, then retry/);
  assert.match(legacy, /<button[^>]*disabled=""[^>]*>Retry start/);
  const uncertain = renderToStaticMarkup(<RunRecoveryRow {...props} />);
  assert.doesNotMatch(uncertain, /Retry start|Delete goal|did not start/);
});

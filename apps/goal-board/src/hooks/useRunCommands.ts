import { useCallback, useEffect, useRef, useState } from "react";
import type {
  BrowserControlReceipt,
  BrowserReasoningEffort,
  BrowserGoalSessionState,
  BrowserSessionState,
  BrowserSessionInputCommand,
  BrowserSkillSelection,
  BrowserTextAttachment,
} from "../../../../packages/web-contracts/src/index";
import {
  type ModelPickerTarget,
  dispatchBrowserInput,
  errorMessage,
} from "../types";
import { BrowserApiError } from "../api";
import { readSelectedWorkspaceId } from "../api-connection";
import { verifyCreateSession } from "../control/verify";
import { draftTextDigest, readDraftStart, rememberDraftStart, type DraftStartAttempt, type DraftStartCommand, type DraftGoalMode } from "../control/draft-start";
import type { ControlIntents } from "./useControlIntents";
import { hasBlockingStopIntent, selectCurrentStopIntent } from "../workbench-actions";
import { isStopIntent, readStopAttempt, rememberStopAttempt, forgetStopAttempt, STOP_CHECK_TIMEOUT_MS, type StopIntent } from "../control/stop-intent";
import type { GoalView } from "../control/types";

/**
 * 首次 Goal 提交、Run 控制与结果不明核验的命令入口。
 *
 * @remarks
 * 所有命令经统一控制入口提交。创建尚未确认时保留原身份与设置；只有仍在本页的草稿保留正文。
 */

export function useRunCommands({
  session,
  sessionState,
  draftGoalId,
  draftSessionOpen,
  draftModelId,
  draftModelConnectionName,
  draftGoalMode,
  onSelectDraftGoalMode,
  onOpenModelPicker,
  onDraftCatalogRejected,
  onDraftCreated,
  onRefreshSession,
  onReadStopState,
  onRefreshGoals,
  control,
}: {
  session: BrowserGoalSessionState | null;
  sessionState?: BrowserSessionState | null;
  draftGoalId: React.MutableRefObject<string | null>;
  draftSessionOpen: boolean;
  draftModelId: string | null;
  draftModelConnectionName: string | undefined;
  draftGoalMode: DraftGoalMode;
  onSelectDraftGoalMode: (mode: DraftGoalMode) => void;
  onOpenModelPicker: (target: ModelPickerTarget) => void;
  onDraftCatalogRejected: (name: string | undefined, error: string) => boolean;
  onDraftCreated: (goalId: string) => void;
  onRefreshSession: () => Promise<void>;
  onReadStopState: (view: GoalView, signal: AbortSignal) => Promise<boolean>;
  onRefreshGoals: () => Promise<void>;
  control: ControlIntents;
}) {
  const [commandError, setCommandErrorState] = useState<string | null>(null);
  const [compactNotice, setCompactNotice] = useState<string | null>(null);
  const [draftGoalBusy, setDraftGoalBusy] = useState(false);
  const [journalKey] = useState(() => "lazygoal:pending-start:" + JSON.stringify(readSelectedWorkspaceId()));
  const [draftStart, setDraftStart] = useState(() => readDraftStart(journalKey));
  const pendingStart = useRef(draftStart);
  const reusableIds = useRef<Pick<DraftStartCommand, "goalId" | "inputId"> | null>(null);
  const startOperation = useRef(false);
  const draftIsOpen = useRef(draftSessionOpen);
  draftIsOpen.current = draftSessionOpen;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const publishStart = useCallback((next: DraftStartAttempt | null) => {
    pendingStart.current = next;
    rememberDraftStart(journalKey, next);
    if (mounted.current) setDraftStart(next);
  }, [journalKey]);
  const setCommandError = useCallback((error: string | null) => {
    setCommandErrorState(error);
    setDraftGoalBusy(false);
  }, []);
  const dismissCompactNotice = useCallback(() => setCompactNotice(null), []);
  const sessionGoalId = session?.goalId ?? null;
  useEffect(() => {
    setCompactNotice(null);
  }, [sessionGoalId]);
  useEffect(() => {
    if (compactNotice === null) return;
    const timer = window.setTimeout(() => setCompactNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [compactNotice]);
  const commandBusy = control.state.intents.some((entry) => entry.phase === "pending"
    && !isStopIntent(entry.intent) && (entry.intent.kind === "create_session" || entry.intent.kind === "session_input"
      || entry.intent.kind === "model_selection"));
  const compacting = control.state.intents.some(({ phase, intent }) =>
    phase === "pending" && intent.kind === "session_input" && intent.input.kind === "compact");
  const stop = selectCurrentStopIntent(control.state.intents, session);
  const stoppingRunId = stop?.phase === "pending" ? session?.currentRunId ?? null : null;
  const stopOperations = useRef(new Set<string>());
  const stopChecks = useRef(new Set<string>());
  const stopProjectId = readSelectedWorkspaceId();
  const currentRunId = session?.currentRunId;
  const currentRunStatus = session?.runStatus;
  const stopPhase = stop?.phase;
  const activeStopBlocksMutation = useCallback((): boolean => {
    const snapshot = control.currentState().snapshot;
    if (!snapshot || (snapshot.session.runStatus !== "running" && snapshot.session.runStatus !== "waiting")) return false;
    return snapshot.session.interruption?.status === "requested"
      || hasBlockingStopIntent(control.currentState().intents, snapshot.goal.goalId, snapshot.session.runId)
      || readStopAttempt(readSelectedWorkspaceId(), snapshot.goal.goalId)?.input.runId === snapshot.session.runId;
  }, [control.currentState]);
  useEffect(() => {
    if (sessionGoalId === null || currentRunId === undefined) return;
    const previous = readStopAttempt(stopProjectId, sessionGoalId);
    if (previous === undefined) return;
    if (previous.input.runId !== currentRunId || (currentRunStatus !== "running" && currentRunStatus !== "waiting")
      || control.currentState().intents.some(({ phase, intent }) => phase === "rejected" && intent.intentId === previous.intentId)) {
      forgetStopAttempt(stopProjectId, previous);
      return;
    }
    control.restoreStop(previous);
  }, [sessionGoalId, currentRunId, currentRunStatus, stopProjectId, stopPhase, control.currentState, control.restoreStop]);

  const checkStop = useCallback(async (intentId: string): Promise<void> => {
    const state = control.currentState();
    const entry = selectCurrentStopIntent(state.intents, state.snapshot?.goal ?? null);
    const view = state.view;
    if (view === null || entry?.intent.intentId !== intentId || entry.phase === "pending" || stopChecks.current.has(intentId)) return;
    stopChecks.current.add(intentId);
    try {
      const [result] = await Promise.all([
        control.verify(intentId),
        onReadStopState(view, AbortSignal.timeout(STOP_CHECK_TIMEOUT_MS)),
      ]);
      if (result === "rejected" && mounted.current && control.ownsView(view)
        && control.currentState().snapshot?.session.runId === state.snapshot?.session.runId
        && ["running", "waiting"].includes(control.currentState().snapshot?.session.runStatus ?? "")) {
        setCommandError("The local service rejected this stop request. Check the Run before trying again.");
      }
    } finally {
      stopChecks.current.delete(intentId);
    }
  }, [control.currentState, control.ownsView, control.verify, onReadStopState, setCommandError]);

  // 正常由 SSE 更新；有限的主动核验覆盖已丢回执、未收到终态和不产生快照的明确拒绝。
  const checkStopId = stop?.phase === "pending" ? undefined : stop?.intent.intentId;
  useEffect(() => {
    if (checkStopId === undefined) return;
    const timers = [0, 1_500, 4_000, 8_000].map(ms => window.setTimeout(() => void checkStop(checkStopId), ms));
    return () => { for (const timer of timers) window.clearTimeout(timer); };
  }, [checkStopId, checkStop]);

  const finishStart = useCallback(async (goalId: string) => {
    publishStart(null);
    if (!mounted.current) return;
    setCommandError(null);
    if (draftIsOpen.current) onDraftCreated(goalId);
    await onRefreshGoals();
  }, [publishStart, setCommandError, onDraftCreated, onRefreshGoals]);

  // 核验是只读动作。首条记录已冻结不等于 Goal 已发布，不能导航到尚不存在的会话。
  const checkStart = useCallback(async (attempt: DraftStartAttempt): Promise<boolean> => {
    const state = control.currentState();
    const verdict = state.intents.some(entry => entry.intent.intentId === attempt.inputId)
      ? await control.verify(attempt.inputId) : await verifyCreateSession(attempt.goalId, attempt.inputId);
    if (!mounted.current) return false;
    if (verdict === "applied") {
      await finishStart(attempt.goalId);
      return true;
    }
    if (verdict === "expired") {
      publishStart(null);
      draftGoalId.current = null;
      setCommandError("This Goal was deleted. Its original message will not be sent again.");
    } else if (verdict === "unpublished") {
      publishStart({ ...attempt, retryable: true, reserved: true });
      setCommandError(attempt.command ? "This Goal was recorded but is not ready to open. Finish the original start."
        : "This Goal was recorded but is not ready to open. Re-enter the original message to finish its start.");
    } else if (verdict === "not_applied") {
      publishStart({ ...attempt, retryable: true, reserved: false, allowEdit: false });
      setCommandError(attempt.command
        ? "No creation receipt was found yet. Retry the original message with the same identity."
        : "No creation receipt was found yet. Re-enter the original message to retry.");
    } else {
      publishStart({ ...attempt, retryable: false });
      setCommandError("Could not confirm whether this Goal was created. Check its status before sending again.");
    }
    return false;
  }, [control.currentState, control.verify, draftGoalId, finishStart, publishStart, setCommandError]);

  const postStart = useCallback(async (command: DraftStartCommand): Promise<boolean> => {
    const { goalId, inputId } = command;
    const { intent: text, textAttachments, ...reference } = command;
    const attempt: DraftStartAttempt = { ...reference, digest: await draftTextDigest(text, textAttachments), command, retryable: false };
    if (!mounted.current) return false;
    publishStart(attempt);
    setCommandError(null);
    const receipt = await control.submit(command);
    if (!mounted.current) return false;
    if (receipt.intentId !== inputId) return checkStart(attempt);
    if (receipt.status === "accepted" || receipt.status === "existing") {
      const result = receipt.result.kind === "create_session" && receipt.result.result;
      if (!result || !result.ok || result.goalId !== goalId || result.receipt.goalId !== goalId || result.receipt.inputId !== inputId) return checkStart(attempt);
      await finishStart(goalId);
      return true;
    }
    if (receipt.status !== "rejected" || ["create_failed", "goal_unreadable", "service_shutting_down"].includes(receipt.error)) {
      return checkStart(attempt);
    }
    const message = errorMessage(new BrowserApiError(receipt.error, 0, receipt.refresh === true));
    // 目录本身承担错误和重试入口，不在命令横幅叠加同一个错误。
    const catalogRejected = receipt.error.startsWith("model_catalog_") || receipt.error === "model_not_selectable";
    if (!catalogRejected || !onDraftCatalogRejected(command.name, message)) {
      setCommandError(message);
    }
    if (receipt.error === "execution_unavailable") {
      publishStart({ ...attempt, retryable: true, allowEdit: true });
    } else {
      publishStart(null);
      draftGoalId.current = null;
      if (receipt.error === "goal_busy") { setDraftGoalBusy(true); void onRefreshGoals(); }
    }
    return false;
  }, [control.submit, finishStart, checkStart, publishStart, setCommandError, draftGoalId, onRefreshGoals, onDraftCatalogRejected]);

  const recoverDraftStart = useCallback(async (): Promise<void> => {
    const attempt = pendingStart.current;
    if (!attempt || startOperation.current) return;
    startOperation.current = true;
    try {
      if (attempt.retryable && attempt.command) {
        // 只重置本地已核实的旧阶段；重新登记相同的命令身份与载荷。
        control.discard(attempt.inputId);
        await postStart(attempt.command);
      } else await checkStart(attempt);
    } finally { startOperation.current = false; }
  }, [postStart, checkStart, control.discard]);

  const editDraftStart = useCallback(() => {
    if (!pendingStart.current?.allowEdit || !pendingStart.current.retryable || pendingStart.current.reserved || startOperation.current) return;
    reusableIds.current = pendingStart.current;
    onSelectDraftGoalMode(pendingStart.current.goalMode ?? "harness");
    control.discard(pendingStart.current.inputId);
    publishStart(null);
    draftGoalId.current = null;
    setCommandError(null);
  }, [publishStart, draftGoalId, onSelectDraftGoalMode, setCommandError, control.discard]);

  const submitDraftMessage = useCallback(
    async (content: string, reasoningEffort?: BrowserReasoningEffort, skillSelection?: BrowserSkillSelection | null, textAttachments?: readonly BrowserTextAttachment[]): Promise<boolean | { readonly error: string }> => {
      const dispatched = skillSelection === undefined || content.trimStart().startsWith("//")
        ? await dispatchBrowserInput(content)
        : { kind: "text" as const, content };
      if (dispatched.kind === "error") return { error: dispatched.message };
      if (dispatched.kind === "model") {
        onOpenModelPicker({ kind: "draft" });
        setCommandError(null);
        return true;
      }
      if (dispatched.kind === "compact") return { error: "Open a Goal to compact context." };
      if (dispatched.kind === "spec") return { error: "Open a Goal to start a Spec Run." };
      if (dispatched.kind === "supervisor") {
        if (commandBusy || startOperation.current || pendingStart.current) return false;
        onSelectDraftGoalMode("supergoal");
        setCommandError(null);
        return true;
      }
      const intent = dispatched.content.trim();
      if (!intent || commandBusy) return false;
      if (startOperation.current) return false;
      const restored = pendingStart.current;
      if (restored) {
        if (!restored.retryable || restored.command !== undefined) return false;
        startOperation.current = true;
        try {
          if (await draftTextDigest(intent, textAttachments) !== restored.digest) {
            setCommandError("Re-enter the original message and any attachments in the same order to retry.");
            return false;
          }
          const { command: _memoryOnly, digest: _digest, retryable: _phase, reserved: _reserved, allowEdit: _edit, ...reference } = restored;
          return await postStart({ ...reference, intent, ...(textAttachments?.length ? { textAttachments } : {}) });
        } finally { startOperation.current = false; }
      }
      if (draftModelId === null) {
        setCommandError("Choose an available model before creating this Goal.");
        return false;
      }
      const goalId = reusableIds.current?.goalId ?? draftGoalId.current ?? crypto.randomUUID();
      const inputId = reusableIds.current?.inputId ?? crypto.randomUUID();
      reusableIds.current = null;
      draftGoalId.current = goalId;
      startOperation.current = true;
      try {
        return await postStart({
          kind: "create_session", intentId: inputId, goalId, inputId, intent, modelId: draftModelId,
          ...(draftGoalMode === "supergoal" ? { goalMode: draftGoalMode } : {}),
          ...(textAttachments?.length ? { textAttachments } : {}),
          ...(draftModelConnectionName === undefined ? {} : { name: draftModelConnectionName }),
          ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
          ...(skillSelection === undefined ? {} : { skillSelection }),
        });
      } finally { startOperation.current = false; }
    },
    [
      commandBusy, draftModelId, draftModelConnectionName, draftGoalMode, onSelectDraftGoalMode, draftGoalId, postStart,
      onOpenModelPicker,
      setCommandError,
    ]
  );

  const submitInput = useCallback(
    async (goalId: string, input: BrowserSessionInputCommand): Promise<BrowserControlReceipt> => {
      return control.submit({ kind: "session_input", intentId: input.inputId, goalId, input });
    },
    [control.submit]
  );

  /**
   * 按原身份核验一条结果不明的命令。
   *
   * @remarks
   * 统一核验只读取既有资源身份：已应用则清除不确定状态，未应用则保留原身份允许重试。
   * 读取失败不改写为“未受理”，也不触发新的提交。
   */
  const verifyIntent = useCallback(
    async (intentId: string): Promise<void> => {
      const entry = control.currentState().intents.find(item => item.intent.intentId === intentId);
      if (entry !== undefined && isStopIntent(entry.intent)) {
        await checkStop(intentId);
        return;
      }
      const verification = await control.verify(intentId);
      if (verification === "applied") {
        setCommandError(null);
        await onRefreshSession();
        return;
      }
      if (verification === "expired") {
        setCommandError("This Run changed before the request was confirmed. Reload the session and retry.");
        await onRefreshSession();
        return;
      }
      if (verification === "not_applied") {
        setCommandError("The local service has no receipt for this input. Retry with the same identity or edit it.");
        return;
      }
      setCommandError("Could not read the input receipt. Try the verification again.");
    },
    [checkStop, control.currentState, control.verify, onRefreshSession, setCommandError]
  );

  const submitStop = useCallback(async (intent: StopIntent): Promise<boolean> => {
    if (stopOperations.current.has(intent.intentId)) return false;
    const view = control.currentState().view;
    if (view?.goalId !== intent.goalId || control.currentState().snapshot?.session.runId !== intent.input.runId) return false;
    const projectId = readSelectedWorkspaceId();
    rememberStopAttempt(projectId, intent);
    stopOperations.current.add(intent.intentId);
    setCommandError(null);
    try {
      const result = await control.submit(intent);
      const rejected = result.status === "rejected" ? result.error
        : (result.status === "accepted" || result.status === "existing") && result.result.kind === "session_input"
          && result.result.result.ok && result.result.result.receipt.status === "rejected"
          ? result.result.result.receipt.rejection ?? "RUN_CONTROL_UNAVAILABLE" : undefined;
      if (rejected !== undefined) {
        forgetStopAttempt(projectId, intent);
        if (mounted.current && control.ownsView(view)) {
          setCommandError(rejected === "RUN_NOT_RUNNING" ? "This Run already ended."
            : rejected === "INTERRUPT_CONFLICT" ? "Another stop request is already recorded for this Run."
              : errorMessage(new BrowserApiError(rejected, 0, true)));
          void onReadStopState(view, AbortSignal.timeout(STOP_CHECK_TIMEOUT_MS));
        }
        return false;
      }
      return result.status !== "unknown";
    } finally {
      stopOperations.current.delete(intent.intentId);
    }
  }, [control.currentState, control.submit, control.ownsView, onReadStopState, setCommandError]);

  /**
   * 以原身份与冻结载荷重试一条结果不明的命令。
   *
   * @remarks
   * 重试复用同一意图对象，不生成新的身份；服务端对同一身份返回既有收据，
   * 因此不会重复受理。
   */
  const retryIntent = useCallback(
    async (intentId: string): Promise<boolean> => {
      const entry = control.currentState().intents.find((candidate) => candidate.intent.intentId === intentId);
      if (entry === undefined || entry.intent.kind !== "session_input") return false;
      if (isStopIntent(entry.intent)) return (entry.phase === "unknown" || entry.phase === "accepted") && await submitStop(entry.intent);
      const receipt = await control.submit(entry.intent);
      if (receipt.status === "rejected") {
        setCommandError(receipt.error);
        if (receipt.refresh === true) await onRefreshSession();
        return false;
      }
      if (receipt.status === "unknown") {
        setCommandError("The request result is still unknown. Verify it again before retrying.");
        return false;
      }
      setCommandError(null);
      await onRefreshSession();
      return true;
    },
    [control.currentState, control.submit, onRefreshSession, setCommandError, submitStop]
  );

  /** 放弃一条结果不明的动作；其原身份不再重发。 */
  const discardIntent = useCallback((intentId: string): void => {
    const entry = control.currentState().intents.find(item => item.intent.intentId === intentId);
    if (entry !== undefined && !isStopIntent(entry.intent)) control.discard(intentId);
  }, [control.currentState, control.discard]);

  const interruptCurrentRun = useCallback(async (): Promise<void> => {
    if (!session || !["running", "waiting"].includes(session.runStatus)
      || session.interruption?.status === "requested"
      || hasBlockingStopIntent(control.currentState().intents, session.goalId, session.currentRunId)) return;
    const previous = readStopAttempt(readSelectedWorkspaceId(), session.goalId);
    if (previous?.input.runId === session.currentRunId) {
      control.restoreStop(previous);
      return;
    }
    const inputId = crypto.randomUUID();
    await submitStop({
      kind: "session_input", intentId: inputId, goalId: session.goalId,
      input: { kind: "interrupt", inputId, runId: session.currentRunId },
    });
  }, [session, control.currentState, control.restoreStop, submitStop]);

  const submitResume = useCallback(async (acknowledgeUnknownEffects = false) => {
    if (!session || commandBusy) return;
    if (sessionState?.startBlocked && control.currentState().intents.some(({ phase, intent }) =>
      (phase === "pending" || phase === "unknown") && intent.kind === "session_input"
      && intent.goalId === session.goalId && intent.input.kind === "resume" && intent.input.runId === session.currentRunId)) return;
    setCommandError(null);
    const receipt = await submitInput(session.goalId, {
      kind: "resume",
      inputId: crypto.randomUUID(),
      runId: session.currentRunId,
      commitRevision: sessionState?.commitRevision ?? 0,
      acknowledgeUnknownEffects,
    });
    if (receipt.status === "rejected") {
      setCommandError(errorMessage(new BrowserApiError(receipt.error, 0, receipt.refresh === true)));
      if (receipt.refresh === true) await onRefreshSession();
      return;
    }
    if (receipt.status === "unknown") {
      setCommandError("The resume result is unknown. Reload before trying again.");
      return;
    }
    await onRefreshSession();
  }, [session, sessionState?.commitRevision, sessionState?.startBlocked, control.currentState, commandBusy, submitInput, onRefreshSession, setCommandError]);

  /**
   * 手动重试失败 Run 中未完成的模型阶段。
   *
   * @remarks
   * 提交沿用原 Run 身份与已提交的工作；受理后只刷新权威状态，续跑由服务端重新派发。
   */
  const retryFailedRun = useCallback(async (runId: string): Promise<void> => {
    if (!session || commandBusy) return;
    setCommandError(null);
    const receipt = await submitInput(session.goalId, {
      kind: "retry",
      inputId: crypto.randomUUID(),
      runId,
      commitRevision: sessionState?.commitRevision ?? 0,
    });
    if (receipt.status === "rejected") {
      setCommandError(receipt.error);
      if (receipt.refresh === true) await onRefreshSession();
      return;
    }
    if (receipt.status === "unknown") {
      setCommandError("The retry result is unknown. Reload before trying again.");
      return;
    }
    await onRefreshSession();
  }, [session, sessionState?.commitRevision, commandBusy, submitInput, onRefreshSession, setCommandError]);

  /** 在 blocked 等待提交显式文本；文本与恢复事实同次提交，继续同一 Run。 */
  const submitBlockedMessage = useCallback(async (content: string): Promise<boolean> => {
    if (!session || commandBusy || activeStopBlocksMutation()) return false;
    if (session.runStatus !== "waiting" || session.interaction !== undefined || session.pendingAction !== undefined) {
      return false;
    }
    const text = content.trim();
    if (text.length === 0) return false;
    setCommandError(null);
    const receipt = await submitInput(session.goalId, {
      kind: "resume",
      inputId: crypto.randomUUID(),
      runId: session.currentRunId,
      commitRevision: sessionState?.commitRevision ?? 0,
      content: text,
    });
    if (receipt.status === "rejected") {
      setCommandError(errorMessage(new BrowserApiError(receipt.error, 0, receipt.refresh === true)));
      if (receipt.refresh === true) await onRefreshSession();
      return false;
    }
    if (receipt.status === "unknown") {
      setCommandError("The message result is unknown. Verify it with the same identity before retrying.");
      return false;
    }
    await onRefreshSession();
    return true;
  }, [session, sessionState?.commitRevision, commandBusy, activeStopBlocksMutation, submitInput, onRefreshSession, setCommandError]);

  /**
   * 向已结算终态的手动 Goal 提交一条普通消息。
   *
   * @remarks 提交绑定当前终态 Run 身份；结果不明时保留原身份供按 `inputId` 核验，
   * 不生成第二个 Run。非手动来源或未结算 Goal 由后端拒绝。
   */
  const submitContinuation = useCallback(async (content: string, reasoningEffort?: BrowserReasoningEffort, skillSelection?: BrowserSkillSelection | null, textAttachments?: readonly BrowserTextAttachment[]): Promise<boolean> => {
    if (!session || commandBusy) return false;
    if (!session.continuation?.available || session.supergoal?.status === "waiting") return false;
    const text = content.trim();
    if (text.length === 0) return false;
    setCommandError(null);
    const receipt = await submitInput(session.goalId, {
      kind: "message",
      inputId: crypto.randomUUID(),
      runId: session.currentRunId,
      content: text,
      ...(textAttachments?.length ? { textAttachments } : {}),
      ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
      ...(skillSelection === undefined ? {} : { skillSelection }),
    });
    if (receipt.status === "rejected") {
      setCommandError(errorMessage(new BrowserApiError(receipt.error, 0, receipt.refresh === true)));
      if (receipt.refresh === true) await onRefreshSession();
      return false;
    }
    if (receipt.status === "unknown") {
      setCommandError("The message result is unknown. Verify it with the same identity before retrying.");
      return false;
    }
    await onRefreshSession();
    return true;
  }, [session, commandBusy, submitInput, onRefreshSession, setCommandError]);

  /**
   * 向已结算终态的手动 Goal 提交一条 Spec Writing 需求。
   *
   * @remarks 提交只在宿主投影允许续接时发起；服务端再次校验当前 Run 已结算与校验器
   * 可用性。结果不明时保留原身份供按 `inputId` 核验，不生成第二个 Run。
   */
  const submitSpec = useCallback(async (requirement: string): Promise<boolean> => {
    if (!session || commandBusy) return false;
    if (!session.continuation?.available || session.supergoal?.status === "waiting") {
      setCommandError("Finish the current Run before starting a Spec Run.");
      return false;
    }
    const text = requirement.trim();
    if (text.length === 0) return false;
    setCommandError(null);
    const receipt = await submitInput(session.goalId, {
      kind: "spec",
      inputId: crypto.randomUUID(),
      content: text,
    });
    if (receipt.status === "rejected") {
      setCommandError(errorMessage(new BrowserApiError(receipt.error, 0, receipt.refresh === true)));
      if (receipt.refresh === true) await onRefreshSession();
      return false;
    }
    if (receipt.status === "unknown") {
      setCommandError("The Spec Run result is unknown. Verify it with the same identity before retrying.");
      return false;
    }
    await onRefreshSession();
    return true;
  }, [session, commandBusy, submitInput, onRefreshSession, setCommandError]);

  /**
   * 向当前运行中的 Run 提交一条 Steer 指导消息。
   *
   * @remarks
   * 仅在活跃运行态受理；支持 `//` 转义发送以 `/` 开头的纯文本，其他斜杠命令在运行期明确提示不可用。
   */
  const submitSteer = useCallback(async (content: string): Promise<boolean> => {
    if (!session || commandBusy || activeStopBlocksMutation() || session.runStatus !== "running") return false;
    let text = content.trim();
    if (text.length === 0) return false;
    if (text.startsWith("/")) {
      const dispatched = await dispatchBrowserInput(content);
      if (dispatched.kind !== "text") {
        setCommandError("Slash commands are unavailable while a Run is active. Send a plain steer message or prefix it with //.");
        return false;
      }
      text = dispatched.content.trim();
      if (text.length === 0) return false;
    }
    setCommandError(null);
    const receipt = await submitInput(session.goalId, {
      kind: "steer",
      inputId: crypto.randomUUID(),
      runId: session.currentRunId,
      content: text,
    });
    if (receipt.status === "rejected") {
      setCommandError(errorMessage(new BrowserApiError(receipt.error, 0, receipt.refresh === true)));
      if (receipt.refresh === true) await onRefreshSession();
      return false;
    }
    if (receipt.status === "unknown") {
      setCommandError("The steer result is unknown. Verify it before retrying.");
      return false;
    }
    await onRefreshSession();
    return true;
  }, [session, commandBusy, activeStopBlocksMutation, submitInput, onRefreshSession, setCommandError]);

  /**
   * 请求整理当前 Goal 的工作窗口。
   *
   * @remarks 命令不写入对话，也不创建业务 Run；压缩中展示状态条，完成后自动提示并在数秒后淡出。
   */
  const compactSession = useCallback(async (): Promise<boolean> => {
    if (!session || commandBusy || activeStopBlocksMutation()) return false;
    setCommandError(null);
    setCompactNotice(null);
    const receipt = await submitInput(session.goalId, {
      kind: "compact",
      inputId: crypto.randomUUID(),
      runId: session.currentRunId,
    });
    if (receipt.status === "rejected") {
      setCommandError(errorMessage(new BrowserApiError(receipt.error, 0, receipt.refresh === true)));
      if (receipt.refresh === true) await onRefreshSession();
      return false;
    }
    if (receipt.status === "unknown") {
      setCommandError("The compaction result is unknown. Verify it before retrying.");
      return false;
    }
    await onRefreshSession();
    setCompactNotice("Context compacted");
    return true;
  }, [session, commandBusy, activeStopBlocksMutation, submitInput, onRefreshSession, setCommandError]);

  return {
    commandBusy,
    compacting,
    compactNotice,
    dismissCompactNotice,
    commandError,
    draftGoalBusy,
    draftStartRecovery: draftStart && {
      goalMode: draftStart.goalMode ?? "harness",
      retryable: draftStart.retryable, allowEdit: draftStart.allowEdit === true, reserved: draftStart.reserved === true, modelId: draftStart.modelId, needsOriginalText: draftStart.retryable && !draftStart.command,
    },
    recoverDraftStart, editDraftStart,
    setCommandError,
    stoppingRunId,
    submitDraftMessage,
    submitSpec,
    submitSteer,
    compactSession,
    interruptCurrentRun,
    submitResume,
    retryFailedRun,
    onSubmitResume: submitResume,
    onSubmitBlockedMessage: submitBlockedMessage,
    onSubmitContinuation: submitContinuation,
    verifyIntent,
    retryIntent,
    discardIntent,
  };
}

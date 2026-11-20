import { useCallback, useEffect, useRef, useState } from "react";
import type {
  BrowserControlReceipt,
  BrowserReasoningEffort,
  BrowserGoalSessionState,
  BrowserSessionState,
  BrowserSessionInputCommand,
} from "../../../../packages/web-contracts/src/index";
import {
  type ModelPickerTarget,
  dispatchBrowserInput,
  errorMessage,
} from "../types";
import { BrowserApiError } from "../api";
import type { ControlIntents } from "./useControlIntents";
import { pendingIntentOfKind } from "../control/reducer";
import { hasUnsettledPlanModeIntent, rememberPlanModeIntent, type PlanModeIntent } from "../control/plan-mode";
import { hasBlockingStopIntent } from "../workbench-actions";

/**
 * 首次 Goal 提交、Run 控制与结果不明核验的命令入口。
 *
 * @remarks
 * 所有命令都经由统一控制状态提交；本钩子不保存第二份 busy 或 unknown 状态。
 */

export function useRunCommands({
  session,
  sessionState,
  draftGoalId,
  draftPlanMode,
  draftModelId,
  onOpenModelPicker,
  onSetDraftPlanMode,
  onDraftCreated,
  onRefreshSession,
  onRefreshGoals,
  control,
}: {
  session: BrowserGoalSessionState | null;
  sessionState?: BrowserSessionState | null;
  draftGoalId: React.MutableRefObject<string | null>;
  draftPlanMode: boolean;
  draftModelId: string | null;
  onOpenModelPicker: (target: ModelPickerTarget) => void;
  onSetDraftPlanMode: (mode: boolean) => void;
  onDraftCreated: (goalId: string) => void;
  onRefreshSession: () => Promise<void>;
  onRefreshGoals: () => Promise<void>;
  control: ControlIntents;
}) {
  const [commandError, setCommandErrorState] = useState<string | null>(null);
  const [draftGoalBusy, setDraftGoalBusy] = useState(false);
  const submittedDraft = useRef<{ goalId: string; modelId: string }>(undefined);
  const setCommandError = useCallback((error: string | null) => {
    setCommandErrorState(error);
    setDraftGoalBusy(false);
  }, []);
  const commandBusy = control.state.intents.some((entry) => entry.phase === "pending"
    && (entry.intent.kind === "create_session" || entry.intent.kind === "session_input"
      || entry.intent.kind === "model_selection"));
  const pendingSessionInput = pendingIntentOfKind(control.state, "session_input");
  const stoppingRunId = pendingSessionInput?.input.kind === "interrupt" ? pendingSessionInput.input.runId : null;
  /** 当前 Goal 存在尚未结算的预约时，普通提交与重复预约都必须先经过核验。 */
  const planModeGate = session !== null && hasUnsettledPlanModeIntent(control.state.intents, session.goalId);

  const submitDraftMessage = useCallback(
    async (content: string, reasoningEffort?: BrowserReasoningEffort): Promise<boolean> => {
      const dispatched = await dispatchBrowserInput(content);
      if (dispatched.kind === "error") {
        setCommandError(dispatched.message);
        return false;
      }
      if (dispatched.kind === "plan") {
        onSetDraftPlanMode(true);
        setCommandError(null);
        return true;
      }
      if (dispatched.kind === "model") {
        onOpenModelPicker({ kind: "draft" });
        setCommandError(null);
        return true;
      }
      if (dispatched.kind === "compact") {
        setCommandError("Open a Goal before compacting its working window.");
        return false;
      }
      if (dispatched.kind === "supervisor") {
        setCommandError("Promote a Goal from its session, not from a new Goal draft.");
        return false;
      }
      const intent = dispatched.content.trim();
      if (!intent || commandBusy) return false;
      const frozen = submittedDraft.current;
      const modelId = frozen !== undefined && frozen.goalId === draftGoalId.current ? frozen.modelId : draftModelId;
      if (modelId === null) {
        setCommandError("Choose an available model before creating this Goal.");
        return false;
      }
      setCommandError(null);
      const goalId = draftGoalId.current ?? crypto.randomUUID();
      draftGoalId.current = goalId;
      submittedDraft.current = { goalId, modelId };
      const inputId = crypto.randomUUID();
      const receipt = await control.submit({
        kind: "create_session",
        intentId: inputId,
        goalId,
        inputId,
        intent,
        ...(draftPlanMode ? { mode: "plan" as const } : {}),
        modelId,
        ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
      });
      if (receipt.status === "accepted" || receipt.status === "existing") {
        onDraftCreated(goalId);
        await onRefreshGoals();
        return true;
      }
      if (receipt.status === "rejected") {
        setCommandError(errorMessage(new BrowserApiError(receipt.error, 0, receipt.refresh === true)));
        if (receipt.error === "goal_busy") {
          setDraftGoalBusy(true);
          void onRefreshGoals();
        }
        if (["model_not_selectable", "model_catalog_unavailable", "goal_busy"].includes(receipt.error)) {
          draftGoalId.current = null;
        }
        return false;
      }
      const verification = await control.verify(receipt.intentId);
      if (verification === "applied") {
        onDraftCreated(goalId);
        await onRefreshGoals();
        return true;
      }
      setCommandError("The Goal creation result is unknown. Verify it before creating it again.");
      return false;
    },
    [
      commandBusy,
      draftModelId,
      draftPlanMode,
      draftGoalId,
      control.submit,
      control.verify,
      onSetDraftPlanMode,
      onOpenModelPicker,
      onDraftCreated,
      onRefreshGoals,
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
   * 提交一条冻结的 Plan Mode 预约，并用权威状态确认结果。
   *
   * @remarks
   * 受理收据只表明确认入口接受了命令；只有目标终态 Run 的权威状态出现 `nextRunMode`
   * 才算确认，因此受理后仍按原身份核验。结果不明时保留原意图供再次核验或重确。
   */
  const submitPlanModeIntent = useCallback(async (intent: PlanModeIntent): Promise<boolean> => {
    const receipt = await control.submit(intent);
    if (receipt.status === "rejected") {
      setCommandError(errorMessage(new BrowserApiError(receipt.error, 0, receipt.refresh === true)));
      if (receipt.refresh === true) await onRefreshSession();
      return false;
    }
    if (receipt.status === "unknown") {
      // 响应丢失时立即按原身份核验：已保存则确认，目标走远则过期，都不是猜测。
      const verification = await control.verify(intent.intentId);
      if (verification === "applied" || verification === "expired") {
        setCommandError(null);
        await onRefreshSession();
        return verification === "applied";
      }
      setCommandError("The Plan Mode reservation result is unknown. Verify it before sending this Goal's task.");
      return false;
    }
    const verification = await control.verify(intent.intentId);
    if (verification === "applied") {
      setCommandError(null);
      await onRefreshSession();
      return true;
    }
    if (verification === "expired") {
      setCommandError("This Run changed before the reservation was confirmed. Reserve Plan Mode again for the current Run.");
      await onRefreshSession();
      return false;
    }
    setCommandError("The Plan Mode reservation is not confirmed yet. Verify it before sending this Goal's task.");
    await onRefreshSession();
    return true;
  }, [control.submit, control.verify, onRefreshSession, setCommandError]);

  /**
   * 为当前终态 Run 预约下一轮 Plan Mode。
   *
   * @remarks
   * 网络请求前先把冻结意图写入同标签页存储；写入失败时只展示原因并保留草稿，
   * 不提交预约。同一 Goal 存在未结算预约时不允许再次预约。
   */
  const enterPlanMode = useCallback(async (): Promise<boolean> => {
    if (session === null) return false;
    const goalId = session.goalId;
    if (hasUnsettledPlanModeIntent(control.currentState().intents, goalId)) {
      setCommandError("A Plan Mode reservation for this Goal is still being confirmed. Verify it before reserving again.");
      return false;
    }
    setCommandError(null);
    const intent: PlanModeIntent = {
      kind: "plan_mode",
      intentId: crypto.randomUUID(),
      goalId,
      runId: session.currentRunId,
    };
    try {
      rememberPlanModeIntent(intent);
    } catch {
      setCommandError("This browser could not record the Plan Mode reservation. Allow site storage for this page and try again.");
      return false;
    }
    return submitPlanModeIntent(intent);
  }, [session, control.currentState, submitPlanModeIntent, setCommandError]);

  /**
   * 按原身份核验一条结果不明的命令。
   *
   * @remarks
   * 统一核验只读取既有资源身份：已应用则清除不确定状态，未应用则保留原身份允许重试；
   * Plan Mode 的未应用只说明权威状态暂未显示预约，需重新确认或重新预约；目标 Run
   * 变化时原意图过期，按新 Run 重新同步。读取失败不改写为“未受理”，也不触发新的提交。
   */
  const verifyIntent = useCallback(
    async (intentId: string): Promise<void> => {
      const entry = control.currentState().intents.find((candidate) => candidate.intent.intentId === intentId);
      const verification = await control.verify(intentId);
      if (verification === "applied") {
        setCommandError(null);
        await onRefreshSession();
        return;
      }
      if (verification === "expired") {
        setCommandError("This Run changed before the reservation was confirmed. Reserve Plan Mode again for the current Run.");
        await onRefreshSession();
        return;
      }
      if (entry?.intent.kind === "plan_mode") {
        setCommandError(verification === "not_applied"
          ? "The saved state does not show this Plan Mode reservation yet. Re-confirm it or reserve Plan Mode again."
          : "Could not read the Plan Mode reservation. Try the verification again.");
        return;
      }
      if (verification === "not_applied") {
        setCommandError("The Runtime has no receipt for this input. Retry with the same identity or edit it.");
        return;
      }
      setCommandError("Could not read the input receipt. Try the verification again.");
    },
    [control.currentState, control.verify, onRefreshSession, setCommandError]
  );

  /**
   * 以原身份与冻结载荷重试一条结果不明的命令。
   *
   * @remarks
   * 重试复用同一意图对象，不生成新的身份；服务端对同一身份返回既有收据，
   * 因此不会重复受理。Plan Mode 的重试就是“重新确认预约”，只针对同一目标终态 Run
   * 重新保证下一轮为 Plan。
   */
  const retryIntent = useCallback(
    async (intentId: string): Promise<boolean> => {
      const entry = control.state.intents.find((candidate) => candidate.intent.intentId === intentId);
      if (entry === undefined) return false;
      if (entry.intent.kind === "plan_mode") return submitPlanModeIntent(entry.intent);
      if (entry.intent.kind !== "session_input") return false;
      const receipt = await control.submit(entry.intent);
      if (receipt.status === "rejected") {
        setCommandError(receipt.error);
        if (receipt.refresh === true) await onRefreshSession();
        return false;
      }
      if (receipt.status === "unknown") {
        setCommandError(entry.intent.input.kind === "interrupt"
          ? null
          : "The request result is still unknown. Verify it again before retrying.");
        return false;
      }
      setCommandError(null);
      await onRefreshSession();
      return true;
    },
    [control.state.intents, control.submit, submitPlanModeIntent, onRefreshSession, setCommandError]
  );

  /** 放弃一条结果不明的动作；其原身份不再重发。 */
  const discardIntent = useCallback((intentId: string): void => {
    control.discard(intentId);
  }, [control.discard]);

  const interruptCurrentRun = useCallback(async (): Promise<void> => {
    if (!session || !["running", "waiting"].includes(session.runStatus)
      || hasBlockingStopIntent(control.currentState().intents, session.goalId, session.currentRunId)) return;
    setCommandError(null);
    const receipt = await submitInput(session.goalId, {
      kind: "interrupt",
      inputId: crypto.randomUUID(),
      runId: session.currentRunId,
    });
    if (receipt.status === "rejected") {
      setCommandError(receipt.error);
      if (receipt.refresh === true) await onRefreshSession();
      return;
    }
    if (receipt.status === "unknown") {
      return;
    }
    await onRefreshSession();
  }, [session, control.currentState, submitInput, onRefreshSession, setCommandError]);

  const submitResume = useCallback(async (acknowledgeUnknownEffects = false) => {
    if (!session || commandBusy) return;
    setCommandError(null);
    const receipt = await submitInput(session.goalId, {
      kind: "resume",
      inputId: crypto.randomUUID(),
      runId: session.currentRunId,
      commitRevision: sessionState?.commitRevision ?? 0,
      acknowledgeUnknownEffects,
    });
    if (receipt.status === "rejected") {
      setCommandError(receipt.error);
      if (receipt.refresh === true) await onRefreshSession();
      return;
    }
    if (receipt.status === "unknown") {
      setCommandError("The resume result is unknown. Reload before trying again.");
      return;
    }
    await onRefreshSession();
  }, [session, sessionState?.commitRevision, commandBusy, submitInput, onRefreshSession, setCommandError]);

  /**
   * 向已结算终态的手动 Goal 提交一条普通消息。
   *
   * @remarks 提交绑定当前终态 Run 身份；结果不明时保留原身份供按 `inputId` 核验，
   * 不生成第二个 Run。未结算的 Plan Mode 预约会阻塞普通提交，避免普通 Run 抢在
   * 预约确认前消费下一轮。非手动来源或未结算 Goal 由后端拒绝。
   */
  const submitContinuation = useCallback(async (content: string, reasoningEffort?: BrowserReasoningEffort): Promise<boolean> => {
    if (!session || commandBusy) return false;
    if (planModeGate) return false;
    if (!session.continuation?.available) return false;
    const text = content.trim();
    if (text.length === 0) return false;
    setCommandError(null);
    const receipt = await submitInput(session.goalId, {
      kind: "message",
      inputId: crypto.randomUUID(),
      runId: session.currentRunId,
      content: text,
      ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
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
  }, [session, planModeGate, commandBusy, submitInput, onRefreshSession, setCommandError]);

  /**
   * 请求整理当前 Goal 的工作窗口。
   *
   * @remarks 命令不写入对话，也不创建业务 Run；无法切换窗口时展示稳定原因。
   */
  const compactSession = useCallback(async (): Promise<boolean> => {
    if (!session || commandBusy) return false;
    setCommandError(null);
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
    return true;
  }, [session, commandBusy, submitInput, onRefreshSession, setCommandError]);

  /**
   * 每次权威会话状态更新后，按原身份核验当前 Goal 未结算的 Plan Mode 预约。
   *
   * @remarks
   * 以 Goal/Run/状态/提交修订作为驱动键，而不是快照对象身份：核验本身不改变该键，
   * 因此不会循环读取；权威状态变化后再次核验，才能区分慢写入与目标已变化。
   */
  const planModeSessionKey = session === null
    ? null
    : `${session.goalId}:${session.currentRunId}:${session.runStatus}:${sessionState?.commitRevision ?? -1}`;
  useEffect(() => {
    if (session === null) return;
    const unsettled = control.currentState().intents.filter((entry) => entry.intent.kind === "plan_mode"
      && entry.intent.goalId === session.goalId
      && (entry.phase === "accepted" || entry.phase === "unknown"));
    if (unsettled.length === 0) return;
    void (async () => {
      for (const entry of unsettled) {
        const verification = await control.verify(entry.intent.intentId);
        if (verification !== "applied" && verification !== "expired") continue;
        // 已确认或已过期都不再保留待核验提示；过期时同步到权威状态的新 Run。
        setCommandError(null);
        await onRefreshSession();
        return;
      }
    })();
  }, [planModeSessionKey]);

  return {
    commandBusy,
    commandError,
    draftGoalBusy,
    setCommandError,
    stoppingRunId,
    planModeGate,
    submitDraftMessage,
    compactSession,
    interruptCurrentRun,
    submitResume,
    onSubmitResume: submitResume,
    onSubmitContinuation: submitContinuation,
    onEnterPlanMode: enterPlanMode,
    verifyIntent,
    retryIntent,
    discardIntent,
  };
}

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  BrowserControlReceipt,
  BrowserReasoningEffort,
  BrowserGoalSessionState,
  BrowserSessionState,
  BrowserSessionInputCommand,
  BrowserSkillSelection,
} from "../../../../packages/web-contracts/src/index";
import {
  type ModelPickerTarget,
  dispatchBrowserInput,
  errorMessage,
} from "../types";
import { BrowserApiError } from "../api";
import type { ControlIntents } from "./useControlIntents";
import { pendingIntentOfKind } from "../control/reducer";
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
  draftModelId,
  draftModelConnectionName,
  onOpenModelPicker,
  onDraftCreated,
  onRefreshSession,
  onRefreshGoals,
  control,
}: {
  session: BrowserGoalSessionState | null;
  sessionState?: BrowserSessionState | null;
  draftGoalId: React.MutableRefObject<string | null>;
  draftModelId: string | null;
  draftModelConnectionName: string | undefined;
  onOpenModelPicker: (target: ModelPickerTarget) => void;
  onDraftCreated: (goalId: string) => void;
  onRefreshSession: () => Promise<void>;
  onRefreshGoals: () => Promise<void>;
  control: ControlIntents;
}) {
  const [commandError, setCommandErrorState] = useState<string | null>(null);
  const [compactNotice, setCompactNotice] = useState<string | null>(null);
  const [draftGoalBusy, setDraftGoalBusy] = useState(false);
  const submittedDraft = useRef<{ goalId: string; modelId: string; name: string | undefined }>(undefined);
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
    && (entry.intent.kind === "create_session" || entry.intent.kind === "session_input"
      || entry.intent.kind === "model_selection"));
  const pendingSessionInput = pendingIntentOfKind(control.state, "session_input");
  const compacting = pendingSessionInput?.input.kind === "compact";
  const stoppingRunId = pendingSessionInput?.input.kind === "interrupt" ? pendingSessionInput.input.runId : null;

  const submitDraftMessage = useCallback(
    async (content: string, reasoningEffort?: BrowserReasoningEffort, skillSelection?: BrowserSkillSelection | null): Promise<boolean> => {
      const dispatched = skillSelection === undefined || content.trimStart().startsWith("//")
        ? await dispatchBrowserInput(content)
        : { kind: "text" as const, content };
      if (dispatched.kind === "error") {
        setCommandError(dispatched.message);
        return false;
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
      if (dispatched.kind === "spec") {
        setCommandError("Open a Goal before starting a Spec Run.");
        return false;
      }
      if (dispatched.kind === "supervisor") {
        setCommandError("Promote a Goal from its session, not from a new Goal draft.");
        return false;
      }
      const intent = dispatched.content.trim();
      if (!intent || commandBusy) return false;
      const frozen = submittedDraft.current?.goalId === draftGoalId.current ? submittedDraft.current : undefined;
      const { modelId, name } = frozen ?? { modelId: draftModelId, name: draftModelConnectionName };
      if (modelId === null) {
        setCommandError("Choose an available model before creating this Goal.");
        return false;
      }
      setCommandError(null);
      const goalId = draftGoalId.current ?? crypto.randomUUID();
      draftGoalId.current = goalId;
      submittedDraft.current = { goalId, modelId, name };
      const inputId = crypto.randomUUID();
      const receipt = await control.submit({
        kind: "create_session",
        intentId: inputId,
        goalId,
        inputId,
        intent,
        modelId,
        ...(name === undefined ? {} : { name }),
        ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
        ...(skillSelection === undefined ? {} : { skillSelection }),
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
      draftModelConnectionName,
      draftGoalId,
      control.submit,
      control.verify,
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
   * 按原身份核验一条结果不明的命令。
   *
   * @remarks
   * 统一核验只读取既有资源身份：已应用则清除不确定状态，未应用则保留原身份允许重试。
   * 读取失败不改写为“未受理”，也不触发新的提交。
   */
  const verifyIntent = useCallback(
    async (intentId: string): Promise<void> => {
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
    [control.verify, onRefreshSession, setCommandError]
  );

  /**
   * 以原身份与冻结载荷重试一条结果不明的命令。
   *
   * @remarks
   * 重试复用同一意图对象，不生成新的身份；服务端对同一身份返回既有收据，
   * 因此不会重复受理。
   */
  const retryIntent = useCallback(
    async (intentId: string): Promise<boolean> => {
      const entry = control.state.intents.find((candidate) => candidate.intent.intentId === intentId);
      if (entry === undefined) return false;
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
    [control.state.intents, control.submit, onRefreshSession, setCommandError]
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
    if (!session || commandBusy) return false;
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
  }, [session, sessionState?.commitRevision, commandBusy, submitInput, onRefreshSession, setCommandError]);

  /**
   * 向已结算终态的手动 Goal 提交一条普通消息。
   *
   * @remarks 提交绑定当前终态 Run 身份；结果不明时保留原身份供按 `inputId` 核验，
   * 不生成第二个 Run。非手动来源或未结算 Goal 由后端拒绝。
   */
  const submitContinuation = useCallback(async (content: string, reasoningEffort?: BrowserReasoningEffort, skillSelection?: BrowserSkillSelection | null): Promise<boolean> => {
    if (!session || commandBusy) return false;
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
    if (!session.continuation?.available) {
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
    if (!session || commandBusy || session.runStatus !== "running") return false;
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
  }, [session, commandBusy, submitInput, onRefreshSession, setCommandError]);

  /**
   * 请求整理当前 Goal 的工作窗口。
   *
   * @remarks 命令不写入对话，也不创建业务 Run；压缩中展示状态条，完成后自动提示并在数秒后淡出。
   */
  const compactSession = useCallback(async (): Promise<boolean> => {
    if (!session || commandBusy) return false;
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
  }, [session, commandBusy, submitInput, onRefreshSession, setCommandError]);

  return {
    commandBusy,
    compacting,
    compactNotice,
    dismissCompactNotice,
    commandError,
    draftGoalBusy,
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

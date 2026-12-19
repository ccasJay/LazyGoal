import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { DraftAttachment } from "../text-attachments";
import type { ReactNode } from "react";
import type {
  BrowserControlScope,
  BrowserGoalListItem,
  BrowserModelCatalog,
  BrowserModelOption,
  BrowserSkillSelection,
} from "../../../../packages/web-contracts/src/index";
import { readAccessToken, subscribeAccessToken } from "../api";
import { isDesktopRuntime } from "../api-connection";
import { PermissionControl } from "../components/PermissionControl";
import type { GoalSessionContextValue } from "../context/GoalSessionContext";
import type { RunControlContextValue } from "../context/RunControlContext";
import { useGoals } from "./useGoals";
import { useControlIntents } from "./useControlIntents";
import { useGoalSession } from "./useGoalSession";
import { useModelSelection } from "./useModelSelection";
import { selectCurrentModelName } from "./useSessionModel";
import { usePermissions } from "./usePermissions";
import { usePermissionExemptions } from "./usePermissionExemptions";
import { useRunCommands } from "./useRunCommands";
import { useRunStream } from "./useRunStream";
import { useWorkspaceContext } from "./useWorkspaceContext";
import type { DraftGoalMode } from "../control/draft-start";
import type { GoalView } from "../control/types";
import type { SessionTab } from "../types";
import type { TrajectoryTarget } from "../trajectory-page-request";

export function useGoalBoardApp(projectAvailable: boolean) {
  const accessToken = useSyncExternalStore(subscribeAccessToken, readAccessToken, () => "");
  const previousTokenRef = useRef(accessToken);
  const [goalsError, setGoalsError] = useState<string | null>(null);
  const [goalInfoOpen, setGoalInfoOpen] = useState(false);
  const [trajectoryTarget, setTrajectoryTarget] = useState<TrajectoryTarget | null>(null);
  const [sessionTab, setSessionTab] = useState<SessionTab>("Activity");
  const [draftGoalMode, setDraftGoalMode] = useState<DraftGoalMode>("harness");
  const [draftText, setDraftText] = useState("");
  const [draftSkill, setDraftSkill] = useState<BrowserSkillSelection | null>();
  const [draftAttachments, setDraftAttachments] = useState<readonly DraftAttachment[]>([]);
  const sentDraft = useRef<{ text: string; attachments: readonly DraftAttachment[]; skill: BrowserSkillSelection | null | undefined } | null>(null);

  const control = useControlIntents();

  const sessionManager = useGoalSession({
    control,
    onGoalsRefresh: async () => { await goalsManager.refreshGoals(); },
    onClearLiveText: () => { streamManager.clearLiveText(); },
  });
  const follow = sessionManager.activityWindow.following;
  const setFollow = sessionManager.setFollow;

  const goalsManager = useGoals({
    selectedGoalId: sessionManager.selectedGoalId,
    onError: setGoalsError,
    goalsAvailable: projectAvailable,
    control,
    accessToken,
  });

  const permissionsManager = usePermissions({
    projectAvailable,
    session: sessionManager.session,
    control,
    onRefreshSession: sessionManager.refreshSelectedSession,
    accessToken,
  });

  const delegation = sessionManager.session?.supergoal;
  const missingChildId = delegation?.childGoalId && !goalsManager.goals.some(goal => goal.goalId === delegation.childGoalId)
    ? delegation.childGoalId : undefined;
  const waitingForChild = delegation?.status === "waiting";
  useEffect(() => {
    if (!missingChildId) return;
    const controller = new AbortController();
    let timer: number | undefined;
    // 子 Goal 的发布不增加父 Run 的提交修订；只在本项目列表尚未确认该目标时重读。
    const refresh = async () => {
      await goalsManager.refreshGoals(controller.signal);
      if (waitingForChild && !controller.signal.aborted) timer = window.setTimeout(() => void refresh(), 1_000);
    };
    void refresh();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [missingChildId, waitingForChild, goalsManager.refreshGoals]);

  const activeGoal = goalsManager.goals.find((goal) => goal.goalId === sessionManager.selectedGoalId);
  const sessionVisible = activeGoal !== undefined || sessionManager.draftSessionOpen;

  const handleDeleteGoal = async (goal: BrowserGoalListItem, onDeleted?: () => void) => {
    await goalsManager.deleteGoal(goal, () => {
      if (control.currentState().view?.goalId === goal.goalId) {
        sessionManager.setSelectedGoalId(null);
        onDeleted?.();
      }
    });
  };

  const workspaceRefreshKey = `${accessToken}:${sessionManager.selectedGoalId ?? ""}:${sessionManager.session?.runStatus ?? ""}`;
  const { workspaceContext, workspaceContextError } = useWorkspaceContext({
    enabled: projectAvailable && accessToken.length > 0,
    sessionKey: workspaceRefreshKey,
  });

  const {
    exemptions,
    exemptionsLoading,
    exemptionsError,
    revokeExemption,
    reloadExemptions,
  } = usePermissionExemptions({
    enabled: goalInfoOpen,
    session: sessionManager.session,
    selectedGoalId: sessionManager.selectedGoalId,
    onRefreshSession: sessionManager.refreshSelectedSession,
    control,
  });

  const modelSelectionManager = useModelSelection({
    session: sessionManager.session,
    draftGoalId: sessionManager.draftGoalId,
    draftGeneration: sessionManager.draftGeneration,
    draftSessionOpen: sessionManager.draftSessionOpen,
    onRefreshSession: sessionManager.refreshSelectedSession,
    onSetCommandError: (err) => commandsManager.setCommandError(err),
    control,
    persistAsDefault: !isDesktopRuntime(),
  });

  const commandsManager = useRunCommands({
    draftSessionOpen: sessionManager.draftSessionOpen,
    session: sessionManager.session,
    sessionState: sessionManager.sessionState,
    draftGoalId: sessionManager.draftGoalId,
    draftModelId: modelSelectionManager.draftModelId,
    draftModelConnectionName: modelSelectionManager.draftModelConnectionName,
    draftGoalMode,
    onSelectDraftGoalMode: setDraftGoalMode,
    onOpenModelPicker: modelSelectionManager.setModelPickerTarget,
    onDraftCatalogRejected: modelSelectionManager.rejectDraftCatalog,
    onDraftCreated: (goalId) => {
      setDraftGoalMode("harness");
      const sent = sentDraft.current;
      if (sent) {
        setDraftAttachments(current => current === sent.attachments ? [] : current);
        setDraftText(current => current === sent.text ? "" : current);
        setDraftSkill(current => current === sent.skill ? undefined : current);
        sentDraft.current = null;
      }
      sessionManager.setDraftSessionOpen(false);
      sessionManager.setSelectedGoalId(goalId);
    },
    onRefreshSession: sessionManager.refreshSelectedSession,
    onReadStopState: sessionManager.readSessionState,
    onRefreshGoals: goalsManager.refreshGoals,
    control,
  });

  /** 按控制事件声明的范围定向读取；不触发完整会话重读。 */
  const readControlScopes = async (view: GoalView, scopes: readonly BrowserControlScope[], signal: AbortSignal): Promise<void> => {
    const isCurrent = () => control.ownsView(view) && !signal.aborted;
    if (!isCurrent()) return;
    await Promise.all(scopes.map(async (scope) => {
      if (scope === "session") {
        await sessionManager.readSessionState(view, signal);
        return;
      }
      if (scope === "activity" && !await sessionManager.refreshActivity(view, signal)) return;
      if (scope === "goals") await goalsManager.refreshGoals(signal);
      // 服务端用 `grants` 作用域声明边界豁免变更，刷新的是豁免列表而不是 Tool 授权。
      if (scope === "grants") await reloadExemptions();
      if (scope === "permission") await permissionsManager.reloadPermissionProfile();
      if (scope === "model" && !await modelSelectionManager.refreshModelCatalog(view.goalId)) return;
      if (isCurrent()) control.markFresh(view, [scope]);
    }));
  };

  const streamManager = useRunStream({
    control,
    activityPage: sessionManager.activityPage,
    onSessionConfirmed: sessionManager.confirmSession,
    onReadScopes: readControlScopes,
  });

  useEffect(() => {
    const previousToken = previousTokenRef.current;
    previousTokenRef.current = accessToken;
    if (accessToken.length === 0 || accessToken === previousToken) return;
    if (sessionManager.selectedGoalId !== null) void sessionManager.refreshSelectedSession();
    modelSelectionManager.refreshDirectory();
  }, [accessToken, sessionManager.selectedGoalId, sessionManager.refreshSelectedSession, modelSelectionManager.refreshDirectory]);

  const session = sessionManager.session;
  const currentModelName = isDesktopRuntime() && session !== null && session.currentModelId === undefined
    ? "Choose model" : selectCurrentModelName(
    modelSelectionManager.currentModelCatalog,
    modelSelectionManager.currentModelError,
    session?.currentModelId,
  );

  const sessionState = sessionManager.sessionState;
  const isBlockedWaitingRun = session !== null
    && sessionState?.goalId === session.goalId
    && sessionState.runId === session.currentRunId
    && sessionState.runStatus === "waiting"
    && sessionState.waitingFor === "blocked"
    && !sessionState.needsRecovery
    && (sessionState.interruption === undefined || sessionState.interruption.status === "finished")
    && session.interaction === undefined
    && session.pendingAction === undefined;
  const isQuestionWaitingRun = session !== null
    && sessionState?.goalId === session.goalId
    && sessionState.runId === session.currentRunId
    && sessionState.runStatus === "waiting"
    && sessionState.waitingFor === "ask_user"
    && !sessionState.needsRecovery
    && sessionState.interruption === undefined
    && session.interaction?.kind === "question"
    && session.pendingAction === undefined;
  const canSwitchCurrentModel = session !== null
    && ((sessionState?.startBlocked === true && session.runStatus === "created" && session.currentModelId === undefined) || (isDesktopRuntime()
      ? ((isBlockedWaitingRun || isQuestionWaitingRun) && sessionState?.executionOwner === true)
        || (session.runStatus === "created" && session.currentModelId === undefined)
        || (["completed", "failed", "cancelled"].includes(session.runStatus)
          && session.execution?.state === "inactive"
          && (session.interruption === undefined || session.interruption.status === "finished"))
      : session.pendingAction === undefined
        && ["waiting", "completed", "failed", "cancelled"].includes(session.runStatus)));

  const renderPermissionControl = (hasGoal: boolean): ReactNode => (
    <PermissionControl
      open={permissionsManager.permissionMenuOpen}
      disabled={commandsManager.commandBusy}
      onOpenChange={permissionsManager.setPermissionMenuOpen}
      profile={permissionsManager.permissionProfile?.profile ?? null}
      profileError={permissionsManager.permissionProfileError}
      profileBusy={permissionsManager.permissionProfileBusy}
      onChoosePreset={(profile) => void permissionsManager.updatePermissionProfile(profile)}
      exemptions={permissionsManager.exemptions}
      exemptionsLoading={permissionsManager.exemptionsLoading}
      exemptionsError={permissionsManager.exemptionsError}
      hasGoal={hasGoal}
      revokingExemptionId={permissionsManager.revokingExemptionId}
      onRevokeExemption={(exemption) => void permissionsManager.revokePermissionExemption(exemption)}
    />
  );

  const sessionContextValue: GoalSessionContextValue = {
    selectedGoalId: sessionManager.selectedGoalId,
    session: sessionManager.session,
    activityPage: sessionManager.activityWindow.page ?? sessionManager.activityPage,
    activityWindow: sessionManager.activityWindow,
    loadEarlierActivity: sessionManager.loadEarlierActivity,
    loadNewerActivity: sessionManager.loadNewerActivity,
    jumpToLatestActivity: sessionManager.jumpToLatestActivity,
    fullSession: sessionManager.fullSession,
    fullSessionLoading: sessionManager.fullSessionLoading,
    fullSessionError: sessionManager.fullSessionError,
    sessionLoading: sessionManager.sessionLoading,
    sessionError: sessionManager.sessionError,
    activityError: sessionManager.activityError,
    earlierActivityFailed: sessionManager.earlierActivityFailed,
    loadingEarlier: sessionManager.loadingEarlier,
    workspaceContext,
    workspaceContextError,
    sessionTab,
    setSessionTab,
    trajectoryTarget,
    setTrajectoryTarget,
    follow,
    setFollow,
    exemptions,
    exemptionsLoading,
    exemptionsError,
    revokingExemptionId: permissionsManager.revokingExemptionId,
    liveText: streamManager.liveText,
    livePreviews: streamManager.livePreviews,
    progressEntries: streamManager.progressEntries,
    sessionOutput: streamManager.sessionOutput,
    liveEvents: streamManager.liveEvents,
    streamConnected: streamManager.streamConnected,
    stateStale: streamManager.stateStale,
    streamSynced: streamManager.streamSynced,
    streamRejection: streamManager.streamRejection,
    metricsByGoal: goalsManager.metricsByGoal,
    currentModelCatalog: modelSelectionManager.currentModelCatalog,
    currentModelCatalogLoading: modelSelectionManager.currentModelCatalog === null
      && modelSelectionManager.currentModelError === null,
    currentModelName,
    canSwitchCurrentModel,
    modelPickerTarget: modelSelectionManager.modelPickerTarget,
    setModelPickerTarget: modelSelectionManager.setModelPickerTarget,
    modelPreferenceRetry: modelSelectionManager.modelPreferenceRetry,
    setModelPreferenceRetry: modelSelectionManager.setModelPreferenceRetry,
    retryModelPreference: modelSelectionManager.retryModelPreference,
    refreshSelectedSession: sessionManager.refreshSelectedSession,
    loadFullSession: sessionManager.loadFullSession,
    selectGoal: sessionManager.selectGoal,
    closeSession: sessionManager.closeSession,
    openNewGoalDraft: sessionManager.openNewGoalDraft,
    draftSessionOpen: sessionManager.draftSessionOpen,
    draftModelId: modelSelectionManager.draftModelId,
    draftModelCatalog: modelSelectionManager.draftModelCatalog,
    draftModelError: modelSelectionManager.draftModelError,
    draftProvidersEmpty: modelSelectionManager.draftProvidersEmpty,
    draftModelName: modelSelectionManager.draftModelName,
    draftModelLoading: modelSelectionManager.draftModelLoading,
    loadDraftDefault: modelSelectionManager.refreshDirectory,
  };

  const runControlContextValue: RunControlContextValue = {
    control,
    commandBusy: commandsManager.commandBusy,
    compacting: commandsManager.compacting,
    compactNotice: commandsManager.compactNotice,
    dismissCompactNotice: commandsManager.dismissCompactNotice,
    commandError: commandsManager.commandError,
    draftGoalBusy: commandsManager.draftGoalBusy,
    draftGoalMode: commandsManager.draftStartRecovery?.goalMode ?? draftGoalMode,
    onSelectDraftGoalMode: setDraftGoalMode,
    draftStartRecovery: commandsManager.draftStartRecovery && {
      ...commandsManager.draftStartRecovery,
      onAction: commandsManager.recoverDraftStart, onEdit: commandsManager.editDraftStart,
    },
    setCommandError: commandsManager.setCommandError,
    stoppingRunId: commandsManager.stoppingRunId,
    onSubmitDraftMessage: (content, effort, skill, attachments) => {
      if (!commandsManager.draftStartRecovery || commandsManager.draftStartRecovery.needsOriginalText) {
        sentDraft.current = { text: draftText, skill: draftSkill, attachments: draftAttachments };
      }
      return commandsManager.submitDraftMessage(content, effort, skill, attachments);
    },
    onInterrupt: commandsManager.interruptCurrentRun,
    onSubmitResume: commandsManager.submitResume,
    onRetryFailedRun: commandsManager.retryFailedRun,
    onSubmitBlockedMessage: commandsManager.onSubmitBlockedMessage,
    onSubmitContinuation: commandsManager.onSubmitContinuation,
    onSubmitSpec: commandsManager.submitSpec,
    onSubmitSteer: commandsManager.submitSteer,
    compactSession: commandsManager.compactSession,
    onVerifyIntent: commandsManager.verifyIntent,
    onRetryIntent: commandsManager.retryIntent,
    onDiscardIntent: commandsManager.discardIntent,
  };

  return {
    goals: goalsManager.goals,
    goalsLoaded: control.state.resources.goals !== undefined,
    draftText,
    setDraftText,
    draftAttachments,
    setDraftAttachments,
    draftSkill,
    setDraftSkill,
    workspaceContext,
    selectGoal: (id: string) => {
      modelSelectionManager.setModelPickerTarget(null);
      sessionManager.selectGoal(id);
      setSessionTab("Activity");
      setGoalInfoOpen(false);
    },
    sessionContextValue,
    runControlContextValue,
    sessionVisible,
    activeGoal,
    selectedGoalId: sessionManager.selectedGoalId,
    isCurrentGoalSelected: sessionManager.session?.goalId === sessionManager.selectedGoalId,
    closeSession: sessionManager.closeSession,
    openNewGoalDraft: sessionManager.openNewGoalDraft,
    draftSessionOpen: sessionManager.draftSessionOpen,
    setGoalInfoOpen,
    manageError: goalsManager.manageError,
    manageBusyId: goalsManager.manageBusyId,
    archiveBusy: goalsManager.archiveBusy,
    onClearManageError: goalsManager.clearManageError,
    reconnectLive: streamManager.reconnect,
    unreadableCount: goalsManager.unreadableCount,
    onChangeArchive: goalsManager.changeArchive,
    goalsError,
    refreshGoals: goalsManager.refreshGoals,
    renderPermissionControl,
    revokeExemption,
    onDeleteGoal: handleDeleteGoal,
    modelPickerTarget: modelSelectionManager.modelPickerTarget,
    directoryView: modelSelectionManager.directoryView,
    pendingModelKey: modelSelectionManager.pendingModelKey,
    modelSelectionVerification: modelSelectionManager.modelSelectionVerification,
    verifyPendingModelSelection: modelSelectionManager.verifyPendingModelSelection,
    refreshDirectory: modelSelectionManager.refreshDirectory,
    retryDirectoryGroup: modelSelectionManager.retryDirectoryGroup,
    invalidateDirectory: modelSelectionManager.invalidateDirectory,
    setModelPickerTarget: modelSelectionManager.setModelPickerTarget,
    onSelectModel: async (key: string, model: BrowserModelOption, catalog: BrowserModelCatalog) => {
      if (modelSelectionManager.modelPickerTarget !== null)
        return await modelSelectionManager.chooseModel(modelSelectionManager.modelPickerTarget, key, model, catalog);
    },
    onDoneModelPicker: () => {
      modelSelectionManager.setModelPickerTarget((curr) => curr === modelSelectionManager.modelPickerTarget ? null : curr);
    },
  };
}

import type { createQuestionDrafts } from "../question-drafts";
import { Button } from "./ui/button";
import { createPortal } from "react-dom";
import { BrowserApiError, browserApi } from "../api";
import { isDesktopRuntime } from "../api-connection";
import { dispatchBrowserInput, goalDisplayTitle, isInterruptedRun, type SessionTab } from "../types";
import { Input } from "./ui/input";
import { TextAttachments } from "../text-attachments";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { useFollowUpDraft, type createFollowUpDrafts } from "../follow-up-drafts";
import { useActivityScroll } from "../hooks/useActivityScroll";
import { pendingIntentOfKind } from "../control/reducer";
import type { ComponentProps, ReactNode } from "react";
import {
  AlertCircle,
  ArrowDown,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ListChecks,
  X,
} from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./ui/collapsible";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import type { BrowserGoalListItem, BrowserPermissionExemptionSummary, BrowserSkillSelection } from "../../../../packages/web-contracts/src/index";
import { GoalDetails, GoalPlanPanel, WaitingInteraction } from "../panels";
import type { AcceptedDecisionSummary } from "../interaction-panel";
import brandMark from "../assets/lazygoal/mark-on-light.svg?no-inline";
import { Trajectory } from "../trajectory";
import type { TrajectoryJump } from "../trajectory-page-request";
import {
  selectCurrentStopIntent,
  selectStopFacts,
  selectUnverifiedWorkbenchActions,
  selectWorkbenchActions,
  workbenchReasonText,
} from "../workbench-actions";
import { selectConnectionPresentation } from "../connection-presentation";
import { useGoalSessionContext } from "../context/GoalSessionContext";
import { useRunControlContext } from "../context/RunControlContext";
import { useSessionModel } from "../hooks/useSessionModel";
import { MessageComposer, CurrentModelControl, SupervisorIndicator, ThinkingEffortControl, type ComposerMode } from "./MessageComposer";
import { PendingGoalFeedback } from "./PendingGoalFeedback";
import { SessionMetricsBar } from "./SessionMetricsBar";
import { GoalMessageQueue } from "./GoalMessageQueue";
import { GoalVerificationPanel } from "./GoalVerificationPanel";
import { useQueue } from "../hooks/useQueue";
import { ContinuationComposer } from "./ContinuationComposer";
import { ResumeRunButton, RunRecoveryActions, RunRecoveryRow } from "./RunRecoveryControls";
import { DeleteGoalButton } from "./DeleteGoalButton";
import { SessionBoundary } from "./error-boundary";
import { projectSessionTimeline } from "../session-timeline";
import { selectWaitingArea } from "../session-waiting";
import type { GoalScopeBlock } from "../desktop-project-presentation";
import { SessionTimeline } from "./SessionTimeline";
import { collectActivityProjections } from "../collect-activity-projections";
import type { ActivityGroup } from "../activity-projector";
import { skillTaskText, type ComposerSkillControls } from "../composer-skills";
import { useRuntimeSkills } from "../hooks/useRuntimeSkills";

export function GoalSession({
  activeGoal,
  goals,
  workspaceRoot,
  draftText,
  onDraftTextChange,
  draftSkill,
  onDraftSkillChange,
  onSelectGoal,
  onViewArchitecture,
  onOpenArchitectureReference,
  onOpenArchitectureProposal,
  onChangeArchive,
  renderPermissionControl,
  onRevokeExemption,
  onDeleteGoal,
  manageBusyId,
  scopeBlock,
  onManageFolders,
  onOpenProviderSettings,
  visibleTab,
  detailsTarget,
  trajectoryMount,
  planMount,
  onOpenTrajectory,
  onOpenPlan,
  projectId,
  followUpDrafts,
  questionDrafts,
  onReopenProject,
  onReconnectLive,
}: {
  activeGoal?: BrowserGoalListItem;
  goals: readonly BrowserGoalListItem[];
  /** 服务端报告的工作区根目录；用于保存 Goal 级模型与推理偏好。 */
  workspaceRoot: string | undefined;
  draftText: string;
  onDraftTextChange: React.Dispatch<React.SetStateAction<string>>;
  draftSkill?: BrowserSkillSelection | null;
  onDraftSkillChange: React.Dispatch<React.SetStateAction<BrowserSkillSelection | null | undefined>>;
  onSelectGoal: (goalId: string) => void;
  onViewArchitecture: () => void;
  onOpenArchitectureReference?: (reference: string) => void;
  onOpenArchitectureProposal?: (runId: string, sequence: number) => void;
  onChangeArchive?: (goal: BrowserGoalListItem, archived: boolean) => Promise<void>;
  renderPermissionControl: (hasGoal: boolean) => ReactNode;
  onRevokeExemption: (exemption: BrowserPermissionExemptionSummary) => Promise<void>;
  onDeleteGoal?: (goal: BrowserGoalListItem) => Promise<void>;
  manageBusyId: string | null;
  /**
   * 当前 Goal 的执行目录不在项目挂载范围、或项目没有可用主目录时的阻挡说明。
   *
   * 提供时输入框保持可编辑但拒绝提交，并在输入区上方说明原因与原目录路径；恢复挂载后由
   * 调用方传入 `undefined` 自动解除。
   */
  scopeBlock?: GoalScopeBlock;
  /** 在阻挡提示中进入项目概览维护目录。 */
  onManageFolders?: () => void;
  /** 打开 AI 设置，关闭后将焦点还给原草稿输入框。 */
  onOpenProviderSettings: (draftInput: HTMLTextAreaElement | null) => void;
  /** 当前有对应标签的会话视图；草稿只提供 Activity。 */
  visibleTab: SessionTab;
  /** 独立详情区仅在可见时提供容器，不替换会话及其订阅。 */
  detailsTarget: HTMLElement | null;
  /** 轨迹和计划共享主区；Chat 不随该区的显隐重建。 */
  trajectoryMount: HTMLElement | null;
  /** 当前 Goal 的计划标签内容容器。 */
  planMount: HTMLElement | null;
  /** 显示已定位实际事件的轨迹区。 */
  onOpenTrajectory: (target: TrajectoryJump) => void;
  /** 在独立检查区显示当前 Goal 的计划。 */
  onOpenPlan: () => void;
  /** 草稿以登记项目的身份区分，不以目录路径或运行身份区分。 */
  projectId: string;
  /** 应用窗口持有的跟进草稿。 */
  followUpDrafts: ReturnType<typeof createFollowUpDrafts>;
  /** 当前窗口的待答问卷草稿，与普通跟进消息分开保存。 */
  questionDrafts: ReturnType<typeof createQuestionDrafts>;
  /** 显式重新打开项目；后端拒绝时保留已读取的数据。 */
  onReopenProject?: () => Promise<void>;
  /** 按当前 Goal 视图重新订阅实时事件。 */
  onReconnectLive: () => void;
}) {
  const attachmentDraft = useContext(TextAttachments);
  const textAttachments = attachmentDraft?.items.map(item => item.input);
  const draftInput = useRef<HTMLTextAreaElement>(null);
  const {
    session,
    activityPage,
    activityWindow,
    loadEarlierActivity,
    loadNewerActivity,
    jumpToLatestActivity,
    fullSession,
    fullSessionLoading,
    fullSessionError,
    loadFullSession,
    sessionLoading,
    sessionError,
    activityError,
    earlierActivityFailed,
    loadingEarlier,
    trajectoryTarget,
    follow,
    setFollow,
    exemptions,
    exemptionsLoading,
    exemptionsError,
    revokingExemptionId,
    livePreviews,
    progressEntries,
    liveEvents,
    sessionOutput,
    streamConnected,
    streamSynced,
    stateStale,
    streamRejection,
    metricsByGoal,
    currentModelName,
    currentModelCatalog,
    currentModelCatalogLoading,
    canSwitchCurrentModel,
    setModelPickerTarget,
    modelPreferenceRetry,
    retryModelPreference,
    refreshSelectedSession,
    draftSessionOpen,
    draftModelId,
    draftModelCatalog,
    draftModelError,
    draftProvidersEmpty,
    draftModelName,
    draftModelLoading,
    loadDraftDefault,
  } = useGoalSessionContext();
  const goalInfoOpen = detailsTarget !== null;
  const scopeBlocked = scopeBlock !== undefined;
  const scopeNotice = scopeBlock === undefined ? null : (
    <div className="composer-blocked" role="status">
      <p>{scopeBlock.message}</p>
      {scopeBlock.path !== undefined && <code className="composer-blocked-path">{scopeBlock.path}</code>}
      {onManageFolders !== undefined && (
        <Button variant="outline" size="sm" type="button" className="composer-blocked-action" onClick={onManageFolders}>
          Manage folders
        </Button>
      )}
    </div>
  );
  const draftSubmitBlockedReason = draftProvidersEmpty
    ? "Add a provider in Settings, then choose a model."
    : draftModelError !== null
      ? "Model selection is unavailable. Select Retry or choose another model."
      : draftModelLoading
        ? "Still loading models. Send your message when a model is ready."
        : "Choose an available model before sending.";

  const {
    control,
    commandBusy,
    compacting,
    compactNotice,
    dismissCompactNotice,
    commandError,
    draftGoalBusy,
    draftGoalMode,
    onSelectDraftGoalMode,
    draftStartRecovery,
    setCommandError,
    stoppingRunId,
    onSubmitDraftMessage,
    onSubmitContinuation,
    onSubmitSpec,
    onSubmitSteer,
    compactSession,
    onInterrupt,
    onSubmitResume,
    onRetryFailedRun,
    onSubmitBlockedMessage,
    onVerifyIntent,
    onRetryIntent,
    onDiscardIntent,
  } = useRunControlContext();

  const pendingGoal = pendingIntentOfKind(control.state, "create_session");
  const pendingRunInput = pendingIntentOfKind(control.state, "session_input");
  const retryingRunId = pendingRunInput?.input.kind === "retry" ? pendingRunInput.input.runId : null;

  const { retainedModelLabel, thinkingEffort } = useSessionModel({
    session,
    workspaceRoot,
    draftSessionOpen,
    draftModelCatalog,
    draftModelId,
    currentModelCatalog,
    currentModelCatalogLoading,
    currentModelName,
    commandBusy,
    stateStale,
  });
  const thinkingEffortControl = (
    <ThinkingEffortControl
      options={thinkingEffort.options}
      value={thinkingEffort.value}
      disabled={thinkingEffort.disabled}
      onChange={thinkingEffort.onChange}
    />
  );

  const releaseSupervisor = async (): Promise<void> => {
    if (session === null || commandBusy) return;
    setCommandError(null);
    try {
      await browserApi.releaseSupervisor(session.goalId, { runId: session.currentRunId });
      await refreshSelectedSession();
    } catch (error: unknown) {
      setCommandError(supervisorErrorMessage(error));
    }
  };

  /** 在会话输入框内先识别输入模式与 Slash 命令，再决定是否作为普通消息提交。 */
  const submitSessionMessage = async (content: string, skillSelection?: BrowserSkillSelection | null): Promise<boolean | { readonly error: string }> => {
    if (composerMode === "spec") {
      const ok = await onSubmitSpec(content);
      if (ok) setComposerMode("default");
      return ok;
    }
    if (skillSelection === undefined && content.trim() === "/spec") {
      setComposerMode("spec");
      setContinuationText("");
      setCommandError(null);
      return false;
    }
    const dispatched = skillSelection === undefined || content.trimStart().startsWith("//")
      ? await dispatchBrowserInput(content)
      : { kind: "text" as const, content };
    if (dispatched.kind === "error") return { error: dispatched.message };
    if (dispatched.kind === "model") {
      if (session !== null && canSwitchCurrentModel) {
        setModelPickerTarget({ kind: "goal", goalId: session.goalId, runId: session.currentRunId });
        setCommandError(null);
        return true;
      }
      return { error: "Model changes are unavailable while this Run is active." };
    }
    if (dispatched.kind === "compact") return compactSession();
    if (dispatched.kind === "spec") return onSubmitSpec(dispatched.requirement);
    if (dispatched.kind === "supervisor") {
      if (session === null) return false;
      setCommandError(null);
      try {
        await browserApi.promoteSupervisor(session.goalId, { runId: session.currentRunId });
        await refreshSelectedSession();
        return true;
      } catch (error: unknown) {
        setCommandError(supervisorErrorMessage(error));
        return false;
      }
    }
    return onSubmitContinuation(content, thinkingEffort.value, skillSelection, textAttachments);
  };

  const stopFacts = selectStopFacts({
    intents: control.state.intents,
    session,
    localPauseRunId: stoppingRunId,
  });
  const stopAttempt = selectCurrentStopIntent(control.state.intents, session);
  const stopPreventsDecisions = stopFacts.stopping || stopFacts.runtimeStopping || stopFacts.outcomeUnknown;
  const desktop = isDesktopRuntime();
  const waitingArea = selectWaitingArea(session);
  const questionPopover = desktop && waitingArea.interaction && session?.interaction?.kind === "question";
  const waitingGuide = questionPopover ? undefined : waitingArea.guide;
  const supergoal = session?.supergoal;
  const waitingForChild = supergoal?.status === "waiting";
  const childGoal = supergoal?.childGoalId ? goals.find(goal => goal.goalId === supergoal.childGoalId) : undefined;
  const continuationAvailable = !waitingForChild && session?.continuation?.available === true;
  const recoveryRequired = session?.execution?.state === "recoverable";
  const authoritativeState = control.state.snapshot?.session;
  const startBlocked = session?.runStatus === "created" && recoveryRequired
    && authoritativeState?.goalId === session.goalId && authoritativeState.runId === session.currentRunId
    && authoritativeState.startBlocked === true;
  // 被中断与恢复入口共用同一执行状态来源，保证 Run 徽标与 Resume 按钮同生命周期。
  const currentRunInterrupted = session !== null && isInterruptedRun(session.runStatus, session.execution?.state);
  const workbench = selectWorkbenchActions({
    session,
    busy: commandBusy,
    connected: streamConnected,
    stale: stateStale,
    sessionUnreadable: sessionError !== null,
    canSendText: continuationAvailable,
    stopping: stopFacts.stopping || (desktop && stopFacts.runtimeStopping),
    stopOutcomeUnknown: stopFacts.outcomeUnknown,
  });
  const unverifiedActions = session === null
    ? []
    : selectUnverifiedWorkbenchActions(control.state.intents, session.goalId).filter(action => action.actionId !== "stop");
  const connection = selectConnectionPresentation({
    connected: streamConnected,
    synced: streamSynced,
    stale: stateStale,
    ...(streamRejection === null ? {} : { rejection: streamRejection }),
  });
  const sessionCommandError = commandError !== null && (
    <div className="ui-feedback command-error" role="alert">
      <span>{commandError}</span>
      {modelPreferenceRetry !== null && (
        <Button variant="ghost" size="sm" type="button" onClick={() => void retryModelPreference()}>
          Retry saving default
        </Button>
      )}
      <Button variant="ghost" size="sm" aria-label="Dismiss error" onClick={() => setCommandError(null)}>
        <X size={13} />
      </Button>
    </div>
  );
  const queue = useQueue({ session, control, onRefreshSession: refreshSelectedSession, onCommandError: setCommandError });
  const queueDisabled = waitingForChild || commandBusy || !connection.allowsNewDecisions || sessionError !== null || recoveryRequired;
  const canEnqueue = !waitingForChild && session?.execution?.state === "active" && session.proposalOnly !== true && !stopPreventsDecisions
    && (session.runStatus === "running" || waitingArea.processing || questionPopover);
  const pendingSteers = session?.pendingSteers ?? [];
  const currentRun = activityPage?.runs.find((run) => run.current);
  const activityPlan = session?.goalPlan;
  const activePlanItem = activityPlan?.items.find(item => item.status === "in_progress");
  const [draftNoticeDismissed, setDraftNoticeDismissed] = useState(false);
  const [decisionSummaries, setDecisionSummaries] = useState<readonly AcceptedDecisionSummary[]>([]);
  const waitingInteraction = session !== null && waitingArea.interaction && (
    <div className="dock-waiting-target" data-dock-waiting tabIndex={-1}>
    <WaitingInteraction
      session={session}
      projectId={projectId}
      questionDrafts={questionDrafts}
      busy={commandBusy || stopPreventsDecisions || !connection.allowsNewDecisions || sessionError !== null}
      stopping={stopFacts.stopping || stopFacts.runtimeStopping}
      stopOutcomeUnknown={stopFacts.outcomeUnknown}
      questionPopover={questionPopover}
      control={control}
      onInterrupt={onInterrupt}
      onRefreshSession={refreshSelectedSession}
      onDecisionAccepted={summary => {
        setDecisionSummaries(current =>
          current.some(entry => entry.interactionId === summary.interactionId && entry.runId === summary.runId)
            ? current
            : [...current, summary]
        );
      }}
    />
    </div>
  );
  const followUpDraft = useFollowUpDraft(followUpDrafts, projectId, session?.goalId ?? null);
  const { text: continuationText, update: setContinuationText, clearSubmitted } = followUpDraft;
  const skillCallSequence = activityPage?.items.reduce((latest, item) =>
    item.type === "fact" && item.runId === session?.currentRunId && item.tool?.toolId === "load_skill"
      ? Math.max(latest, item.position.sequence) : latest, 0);
  const skillScope = projectId !== "" && (draftSessionOpen || session !== null) ? projectId : undefined;
  const runtimeSkills = useRuntimeSkills(skillScope, draftSessionOpen ? undefined : session?.goalId,
    session === null || draftSessionOpen ? undefined : `${session.currentRunId}:${skillCallSequence ?? ""}:${session.runStatus}`);
  const newGoalSkills: ComposerSkillControls | undefined = skillScope === undefined ? undefined : {
    ...runtimeSkills,
    selection: draftSkill,
    select: (skill, removePrefixThrough) => {
      onDraftSkillChange(skill);
      if (removePrefixThrough !== undefined) onDraftTextChange(text => skillTaskText(text, removePrefixThrough));
    },
  };
  const nextRunSkills: ComposerSkillControls | undefined = skillScope === undefined ? undefined : {
    ...runtimeSkills, selection: followUpDraft.skill, select: followUpDraft.selectSkill,
  };
  const [steerText, setSteerText] = useState("");
  const [preferQueue, setPreferQueue] = useState(false);
  const [composerMode, setComposerMode] = useState<ComposerMode>("default");
  const continuationTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const focusComposerAfterDeliveryChange = useRef(false);
  const prevRunStatusRef = useRef(session?.runStatus);
  const continuationAllowedCommands = useMemo(() => [
    ...(session?.proposalOnly === true ? [] : ["spec", "supergoal"]),
    "compact",
    ...(canSwitchCurrentModel ? ["model"] : []),
  ].filter(command => command !== "supergoal" || (session?.supervisor !== true && supergoal === undefined)),
  [canSwitchCurrentModel, session?.supervisor, session?.proposalOnly, supergoal]);
  const blocked = waitingArea.processing && !recoveryRequired;
  const running = session?.runStatus === "running" && !recoveryRequired;
  const canChooseDelivery = canEnqueue && (running || blocked);
  const delivery = canEnqueue && (questionPopover || (preferQueue && (running || blocked))) ? "queue"
    : running ? "steer" : blocked ? "resume" : "continue";
  const selectedDelivery = desktopDelivery[delivery];
  const submitDesktopMessage = delivery === "queue" ? queue.enqueue
    : delivery === "steer" ? onSubmitSteer
      : delivery === "resume" ? onSubmitBlockedMessage : submitSessionMessage;
  const desktopSubmitBlocked = delivery === "queue" ? !canEnqueue || queueDisabled
    : delivery === "steer" ? !workbench.steer.available
      : delivery === "resume" ? queueDisabled || stopPreventsDecisions
        : !workbench.send_message.available;

  const projectionGoalKey = session?.goalId ?? null;
  useEffect(() => {
    setDraftNoticeDismissed(false);
  }, [draftModelCatalog?.defaultModelNotice]);

  // 切换 Goal 时清空页面级决定摘要：新会话不复用旧请求的决定记录。
  useEffect(() => {
    setDecisionSummaries([]);
    setSteerText("");
    setPreferQueue(false);
    setComposerMode("default");
  }, [projectionGoalKey]);

  useEffect(() => {
    if (!continuationAvailable) setComposerMode("default");
  }, [continuationAvailable]);

  useEffect(() => {
    const previous = prevRunStatusRef.current;
    prevRunStatusRef.current = session?.runStatus;
    if (!desktop && previous === "running" && continuationAvailable && !goalInfoOpen) {
      continuationTextareaRef.current?.focus();
    }
  }, [session?.runStatus, continuationAvailable, goalInfoOpen, desktop]);

  const sessionGoalId = session?.goalId;
  const liveRecoveryAttempt = useRef<object | null>(null);
  const [liveRecovery, setLiveRecovery] = useState<{ readonly pending: boolean; readonly error?: string }>({ pending: false });
  useLayoutEffect(() => {
    setLiveRecovery({ pending: false });
    return () => { liveRecoveryAttempt.current = null; };
  }, [sessionGoalId]);

  const reopenAndReconnect = async () => {
    if (onReopenProject === undefined || liveRecoveryAttempt.current !== null) return;
    const attempt = {};
    liveRecoveryAttempt.current = attempt;
    setLiveRecovery({ pending: true });
    try {
      await onReopenProject();
      if (liveRecoveryAttempt.current !== attempt) return;
      await refreshSelectedSession();
      if (liveRecoveryAttempt.current !== attempt) return;
      onReconnectLive();
      setLiveRecovery({ pending: false });
    } catch (cause) {
      if (liveRecoveryAttempt.current === attempt) {
        setLiveRecovery({ pending: false, error: cause instanceof Error ? cause.message : "Could not reopen the project." });
      }
    } finally {
      if (liveRecoveryAttempt.current === attempt) liveRecoveryAttempt.current = null;
    }
  };
  useEffect(() => {
    if (sessionGoalId !== undefined && visibleTab === "Trajectory") void loadFullSession();
  }, [sessionGoalId, visibleTab, loadFullSession]);

  const activityGroups = useMemo(
    () => session === null || activityPage === null
      ? new Map<string, readonly ActivityGroup[]>()
      : collectActivityProjections(activityPage, session.goalId, liveEvents),
    [activityPage, session, liveEvents],
  );

  const timelineProjection = useMemo(
    () => session === null || activityPage === null
      ? { items: [], stages: [], actionGroups: [] }
      : projectSessionTimeline(activityPage, session, activityGroups, sessionOutput),
    [activityPage, session, activityGroups, sessionOutput],
  );

  const timelineLayout = useMemo(
    () => ({
      projection: timelineProjection,
      runStatus: session?.runStatus,
      continuationAvailable,
      pendingSteerCount: desktop ? pendingSteers.length : 0,
    }),
    [timelineProjection, session?.runStatus, continuationAvailable, desktop, pendingSteers.length],
  );

  const timelineScroll = useActivityScroll({
    following: follow,
    setFollowing: setFollow,
    olderAvailable: activityWindow.page?.range.olderAvailable === true && !earlierActivityFailed,
    loadEarlier: () => void loadEarlierActivity(),
    layout: timelineLayout,
  });

  const snapshot = control.state.snapshot;
  const information = !goalInfoOpen ? null : snapshot === null ? (
    <div className="ui-empty session-empty" role={sessionError ? "alert" : "status"}>
      <p>{sessionError ?? "Loading Goal details…"}</p>
      {sessionError && <Button variant="ghost" size="sm" className="secondary" onClick={() => void refreshSelectedSession()}>Reload Goal details</Button>}
    </div>
  ) : (
    <GoalDetails
      snapshot={snapshot}
      syncNotice={sessionError ?? (connection.allowsNewDecisions ? null : connection.detail ?? "Updating Goal details…")}
      exemptions={exemptions}
      exemptionsLoading={exemptionsLoading}
      exemptionsError={exemptionsError}
      revokingExemptionId={revokingExemptionId}
      onRevokeExemption={(exemption) => void onRevokeExemption(exemption)}
      archived={activeGoal?.archived === true}
      onArchive={activeGoal && onChangeArchive ? () => void onChangeArchive(activeGoal, !activeGoal.archived) : undefined}
      onDelete={activeGoal ? () => void onDeleteGoal?.(activeGoal) : undefined}
      allowDeleteUnstarted={startBlocked}
      recordBusy={manageBusyId === snapshot.goal.goalId}
    />
  );

  const [seenTrajectory, setSeenTrajectory] = useState<string>();
  useLayoutEffect(() => {
    if (visibleTab === "Trajectory" && sessionGoalId !== undefined) setSeenTrajectory(sessionGoalId);
  }, [visibleTab, sessionGoalId]);
  const keepTrajectory = visibleTab === "Trajectory" || (sessionGoalId !== undefined && seenTrajectory === sessionGoalId);
  const loadingTrajectory = (
    <div className="ui-empty session-empty" role={fullSessionError ? "alert" : undefined}>
      <p>{fullSessionLoading ? "Loading Trajectory…" : fullSessionError ?? "Trajectory is not loaded."}</p>
      {!fullSessionLoading && <Button variant="ghost" size="sm" className="secondary" onClick={() => void loadFullSession()}>Load Trajectory</Button>}
    </div>
  );
  return (
    <>
    {detailsTarget && createPortal(information, detailsTarget)}
    {trajectoryMount && session && keepTrajectory && createPortal(
      fullSession === null ? loadingTrajectory : <SessionBoundary label="Trajectory view" onReload={() => void refreshSelectedSession()}>
        <Trajectory key={`${fullSession.goalId}:${trajectoryTarget?.nonce ?? "browse"}`}
          session={fullSession} currentRun={{ id: session.currentRunId, status: session.runStatus, interrupted: currentRunInterrupted }} target={trajectoryTarget} />
      </SessionBoundary>, trajectoryMount)}
    {planMount && visibleTab === "Plan" && session?.goalPlan !== undefined && createPortal(
      <GoalPlanPanel plan={session.goalPlan} />, planMount)}
    <section className="session session-activity">
      {draftSessionOpen ? (
        <div className="session-tab-panel">
          {sessionError && <div className="ui-feedback command-error" role="alert">
            <p>{sessionError}</p>
            <Button variant="ghost" size="sm" className="secondary" onClick={() => void refreshSelectedSession()}>Reload session</Button>
          </div>}
          <div className="timeline draft-timeline">
            {pendingGoal && <PendingGoalFeedback key={pendingGoal.intentId} text={pendingGoal.intent} />}
          </div>
          {commandError && (
            <div className="ui-feedback command-error" role="alert">
              <span>{commandError}</span>
              {draftGoalBusy && <Popover>
                <PopoverTrigger asChild><Button variant="outline" size="sm" type="button">View running Goals</Button></PopoverTrigger>
                <PopoverContent align="end" side="top" aria-label="Running Goals" className="running-goals-popover">
                  <strong>Running Goals</strong>
                  <p>Your draft is kept while you browse.</p>
                  {goals.filter(goal => goal.runStatus === "running" && !goal.archived).map(goal =>
                    <Button variant="ghost" size="sm" type="button" key={goal.goalId} onClick={() => {
                      setCommandError(null);
                      onSelectGoal(goal.goalId);
                    }}>{goalDisplayTitle(goal)}</Button>)}
                  {!goals.some(goal => goal.runStatus === "running" && !goal.archived) && <p>No running Goals found in the current list.</p>}
                  <Button variant="ghost" size="sm" type="button" onClick={() => { setCommandError(null); onViewArchitecture(); }}>Back to Architecture</Button>
                </PopoverContent>
              </Popover>}
              <Button variant="ghost" size="sm" aria-label="Dismiss error" onClick={() => setCommandError(null)}>
                <X size={13} />
              </Button>
            </div>
          )}
          {draftStartRecovery && !commandBusy && (
            <div className="command-notice" aria-label="Goal creation recovery">
              <span>{draftStartRecovery.needsOriginalText ? "Re-enter your original message to retry with the same model." : draftStartRecovery.retryable ? "Retry with the original message and model." : "A previous Goal start needs confirmation."}</span>
              {!draftStartRecovery.needsOriginalText && <Button variant="outline" size="sm" type="button" onClick={() => void draftStartRecovery.onAction()}>
                {draftStartRecovery.retryable ? draftStartRecovery.reserved ? "Finish original start" : "Retry original message" : "Check creation status"}
              </Button>}
              {draftStartRecovery.allowEdit && <Button variant="ghost" size="sm" type="button" onClick={draftStartRecovery.onEdit}>Edit draft</Button>}
            </div>
          )}
          {!desktop && draftModelCatalog?.defaultModelNotice && !draftNoticeDismissed && (
            <div className="command-notice" role="status">
              <span>
                {draftModelCatalog.defaultModelNotice === "provider_changed"
                  ? `Saved model belongs to a different provider. ${draftModelId === null ? "Choose an available model." : `Using configured default: ${draftModelName}.`}`
                  : `Saved model is unavailable. ${draftModelId === null ? "Choose an available model." : `Using configured default: ${draftModelName}.`}`}
              </span>
              <Button variant="ghost" size="sm" aria-label="Dismiss notice" onClick={() => setDraftNoticeDismissed(true)}>
                <X size={13} />
              </Button>
            </div>
          )}
          {draftProvidersEmpty && (
            <div className="command-notice" role="status">
              <span>Connect a provider, then choose a model.</span>
              <Button variant="outline" size="sm" type="button" onClick={() => onOpenProviderSettings(draftInput.current)}>
                Open Settings
              </Button>
            </div>
          )}
          {!desktop && draftModelCatalog !== null && draftModelId === null && draftModelError === null && (
            <div className="ui-feedback command-error" role="alert">
              The selected model is unavailable. Choose another model.
            </div>
          )}
          {draftModelError !== null && (
            <div className="ui-feedback command-error" role="alert">
              <span>{draftModelError}</span>
              <Button variant="ghost" size="sm" type="button" onClick={loadDraftDefault}>
                Retry
              </Button>
            </div>
          )}
          <div className={desktop ? "composer-area desktop-composer-area desktop-draft-composer-area" : "composer-area"}>
            {scopeNotice}
            <div className={desktop ? "desktop-composer" : undefined}>
              <MessageComposer
                key="new-goal-draft"
                attachmentMode="message"
                textareaRef={draftInput}
                draftValue={draftText}
                onDraftChange={onDraftTextChange}
                autoFocus
                busy={commandBusy}
                keepDraftEditable={desktop}
                placeholder="Message LazyGoal…"
                allowedCommands={draftStartRecovery ? [] : ["model", "supergoal"]}
                draftSupergoalAvailable={!draftStartRecovery && !commandBusy}
                footerControls={
                  <>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" type="button" className="composer-delivery-trigger"
                          aria-label={`Goal mode: ${draftGoalMode === "supergoal" ? "SuperGoal" : "Harness"}`}
                          disabled={commandBusy || Boolean(draftStartRecovery)}>
                          {draftGoalMode === "supergoal" ? "SuperGoal" : "Harness"}<ChevronDown data-icon aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent side="top" align="start" aria-label="Goal mode">
                        <DropdownMenuRadioGroup value={draftGoalMode} onValueChange={value => {
                          if (value === "harness" || value === "supergoal") onSelectDraftGoalMode(value);
                        }}>
                          <DropdownMenuRadioItem value="harness">Harness</DropdownMenuRadioItem>
                          <DropdownMenuRadioItem value="supergoal">SuperGoal</DropdownMenuRadioItem>
                        </DropdownMenuRadioGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    {renderPermissionControl(false)}
                    {thinkingEffortControl}
                    {!desktop && <CurrentModelControl
                      label={draftStartRecovery?.modelId ?? draftModelName}
                      unavailable={draftModelError !== null}
                      enabled={!commandBusy && !draftStartRecovery}
                      onClick={() => setModelPickerTarget({ kind: "draft" })}
                    />}
                  </>
                }
                sendControls={desktop && <>
                  <div className="desktop-model-slot">
                    <CurrentModelControl label={draftStartRecovery?.modelId ?? draftModelName} unavailable={draftModelError !== null} enabled={!commandBusy && !draftStartRecovery}
                      onClick={() => setModelPickerTarget({ kind: "draft" })} />
                  </div>
                  <div className="desktop-stop-slot" />
                </>}
                skills={newGoalSkills}
                onSubmit={(content, skillSelection) => onSubmitDraftMessage(content, thinkingEffort.value, skillSelection, textAttachments)}
                onDraftSent={(includedSkill) => {
                  onDraftTextChange(current => current === draftText ? "" : current);
                  if (includedSkill) onDraftSkillChange(current => current === draftSkill ? undefined : current);
                }}
                submitBlocked={scopeBlocked || (draftStartRecovery ? !draftStartRecovery.needsOriginalText : draftModelId === null)}
                submitBlockedReason={draftSubmitBlockedReason}
              />
            </div>
          </div>
        </div>
      ) : sessionLoading && session === null ? (
        <div className="ui-empty session-empty">
          <span className="loading-mark" />
          <p>Loading the latest saved session…</p>
        </div>
      ) : sessionError && session === null ? (
        <div className="ui-empty session-empty" role="alert">
          <CircleHelp size={24} />
          <p>{sessionError}</p>
          <Button variant="ghost" size="sm" className="secondary" onClick={() => void refreshSelectedSession()}>
            Reload session
          </Button>
        </div>
      ) : session === null ? (
        <div className="ui-empty session-empty">
          <p>Loading session…</p>
        </div>
      ) : (
        <>
          {sessionError && <div className="ui-feedback command-error" role="alert">
            <p>{sessionError}</p>
            <Button variant="ghost" size="sm" className="secondary" onClick={() => void refreshSelectedSession()}>Reload session</Button>
          </div>}
          {connection.isOutdated && (
            <div className="state-stale" role="alert">
              <span>
                {streamRejection === "project_not_open" ? "Project closed. Showing last known state."
                  : connection.detail ?? `${streamConnected ? "Refreshing session" : "Reconnecting"}. Last known state; Steer and Resume unavailable.`}
              </span>
              {streamRejection === "project_not_open" && onReopenProject !== undefined ? (
                <Button variant="outline" size="sm" type="button" disabled={liveRecovery.pending} onClick={() => void reopenAndReconnect()}>
                  {liveRecovery.pending ? "Reopening project…" : "Reopen project and reconnect"}
                </Button>
              ) : <Button variant="ghost" size="sm" type="button" onClick={() => void refreshSelectedSession()}>Re-read state</Button>}
              {liveRecovery.error !== undefined && <span>{liveRecovery.error}</span>}
            </div>
          )}
          {desktop && projectId !== "" && <GoalVerificationPanel key={`${projectId}:${session.goalId}`}
            projectId={projectId} goalId={session.goalId} runId={session.currentRunId} runStatus={session.runStatus}
            sessionConfirmed={connection.allowsNewDecisions && sessionError === null} onOpenTrajectory={onOpenTrajectory} />}
          <div className="session-tab-panel">
              <SessionBoundary label="Activity view" onReload={() => void refreshSelectedSession()}>
                <div className="timeline-region">
                  {waitingGuide !== undefined && !follow && (
                    <Button variant="ghost" size="sm"
                      type="button"
                      className="floating-approval-guide"
                      aria-label="Scroll to pending approval form"
                      onClick={() => {
                        setFollow(true);
                        timelineScroll.scrollToBottom();
                      }}
                    >
                      <AlertCircle size={14} aria-hidden="true" />
                      <span>{waitingGuide}</span>
                      <ArrowDown size={14} aria-hidden="true" />
                    </Button>
                  )}
                  <div
                    className="timeline"
                    ref={timelineScroll.ref}
                    {...timelineScroll.handlers}
                  >
                    {activityPage === null ? (
                      activityError === null ? (
                        <div className="ui-empty session-empty"><p>Loading Activity…</p></div>
                      ) : (
                        <div className="ui-empty session-empty" role="alert">
                          <CircleHelp size={24} />
                          <p>{activityError}</p>
                          <Button variant="ghost" size="sm" className="secondary" onClick={() => void refreshSelectedSession()}>
                            Reload activity
                          </Button>
                        </div>
                      )
                    ) : (
                      <SessionTimeline
                        projection={timelineProjection}
                        currentRunId={session.currentRunId}
                        runStatus={session.runStatus}
                        currentRunInterrupted={currentRunInterrupted}
                        olderAvailable={activityWindow.page?.range.olderAvailable === true}
                        earlierActivityFailed={earlierActivityFailed}
                        loadingEarlier={loadingEarlier}
                        showExecutionFacts={false}
                        livePreviews={livePreviews}
                        currentRunPresent={currentRun !== undefined}
                        progressEntries={stopFacts.stopping || stopFacts.runtimeStopping ? [] : progressEntries}
                        streamConnected={connection.allowsNewDecisions}
                        hasInteractionForm={waitingArea.interaction && session.interaction !== undefined}
                        retryingRunId={retryingRunId}
                        onRetryRun={(runId) => void onRetryFailedRun(runId)}
                        onOpenTrajectory={onOpenTrajectory}
                        onOpenArchitectureReference={onOpenArchitectureReference}
                        onOpenArchitectureProposal={onOpenArchitectureProposal}
                        onLoadEarlier={() => void loadEarlierActivity()}
                        onLoadNewer={() => void loadNewerActivity()}
                        olderItemCount={activityWindow.page?.gaps
                          .filter((gap) => gap.direction === "older")
                          .reduce((total, gap) => total + gap.itemCount, 0) ?? 0}
                        newerItemCount={activityWindow.page?.gaps
                          .filter((gap) => gap.direction === "newer")
                          .reduce((total, gap) => total + gap.itemCount, 0) ?? 0}
                        unreadCount={activityWindow.unread}
                        brandMark={brandMark}
                        artifactGoalId={isDesktopRuntime() ? session.goalId : undefined}
                        supervisor={"supervisor" in session && session.supervisor === true}
                      />
                    )}
                    {desktop && pendingSteers.length > 0 && activityWindow.page?.range.newerAvailable !== true && (
                      <div className="timeline-pending-steer" role="status" aria-label="Pending steer messages">
                        Queued steer ({pendingSteers.length}): {pendingSteers.at(-1)?.content}
                      </div>
                    )}
                  </div>
                  {!follow && (
                    <Button variant="ghost" size="sm"
                      className="jump"
                      aria-label="Jump to latest"
                      onClick={() => {
                        setFollow(true);
                        if (activityWindow.page?.range.newerAvailable) {
                          void jumpToLatestActivity();
                        } else {
                          timelineScroll.scrollToBottom();
                        }
                      }}
                    >
                      <ArrowDown size={17} aria-hidden="true" />Jump to latest{activityWindow.unread > 0 ? ` (${activityWindow.unread})` : ""}
                    </Button>
                  )}
                </div>
              </SessionBoundary>
          </div>

          {!desktop && sessionCommandError}

          <div className={desktop ? "composer-area desktop-composer-area" : "composer-area"}>
              {scopeNotice}
              {supergoal && (
                <div className="command-notice" role="status">
                  <span>{waitingForChild ? "Waiting for child Goal" : "Delegation finished"}</span>
                  {childGoal && <Button variant="ghost" size="sm" type="button" onClick={() => onSelectGoal(childGoal.goalId)}>
                    Open child Goal
                  </Button>}
                </div>
              )}
              {compacting && (
                <div className="command-notice compact-status" role="status">
                  <span className="loading-mark small" aria-hidden="true" />
                  <span>Compacting context…</span>
                </div>
              )}
              {!compacting && compactNotice !== null && (
                <div className="command-notice compact-status" role="status">
                  <Check size={13} aria-hidden="true" />
                  <span>{compactNotice}</span>
                  <Button variant="ghost" size="sm" aria-label="Dismiss notice" onClick={dismissCompactNotice}>
                    <X size={13} />
                  </Button>
                </div>
              )}
              {!desktop && !waitingArea.interaction && !continuationAvailable && session.runStatus !== "running" && (
                <div className="composer-extra-controls">
                  {renderPermissionControl(true)}
                  {session.continuation?.reason === "queue_pending" && canSwitchCurrentModel && (
                    <CurrentModelControl label={currentModelName}
                      enabled={!commandBusy && connection.allowsNewDecisions && sessionError === null}
                      onClick={() => setModelPickerTarget({ kind: "goal", goalId: session.goalId, runId: session.currentRunId })}
                    />
                  )}
                </div>
              )}
              {decisionSummaries.length > 0 && (
                <div className="decision-summaries" aria-label="Saved interaction decisions">
                  {decisionSummaries.map((entry) => (
                    <div className="decision-summary" key={`${entry.runId}:${entry.interactionId}`}>
                      <Check size={13} aria-hidden="true" /> {entry.summary}
                    </div>
                  ))}
                </div>
              )}
              {(stopAttempt !== undefined || stopFacts.runtimeStopping) && (
                <div className="unverified-submission stop-request-status" aria-label="Stop request">
                  <span role="status">
                    {stopAttempt?.phase === "pending" ? "Sending stop request…"
                      : stopFacts.runtimeStopping ? "Stop confirmed. Waiting for the Run to finish."
                        : stopAttempt?.phase === "accepted" ? "Stop received. Waiting for the Run to respond."
                          : "Could not confirm the stop request."}
                  </span>
                  {stopAttempt !== undefined && stopAttempt.phase !== "pending" && (
                    <>
                      <Button variant="ghost" size="sm" type="button"
                        onClick={() => void onVerifyIntent(stopAttempt.intent.intentId)}>Check stop status</Button>
                      {!stopFacts.runtimeStopping && (
                        <Button variant="ghost" size="sm" type="button"
                          onClick={() => void onRetryIntent(stopAttempt.intent.intentId)}>Retry stop request</Button>
                      )}
                    </>
                  )}
                </div>
              )}
              {unverifiedActions.length > 0 && (
                <div className="unverified-submissions" aria-label="Unconfirmed submissions">
                  {unverifiedActions.length > 1 ? (
                    <Collapsible className="unverified-submissions-group">
                      <CollapsibleTrigger asChild>
                        <Button variant="ghost" size="sm" type="button" className="unverified-submissions-trigger">
                          <ChevronRight aria-hidden="true" className="unverified-submissions-chevron" />
                          {unverifiedActions.length} command results need review
                        </Button>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="unverified-submissions-list">
                        {unverifiedActions.map((item) => (
                          <div className="unverified-submission" key={item.intentId} data-intent-id={item.intentId}>
                            <span>{item.message}</span>
                            <Button variant="ghost" size="sm" type="button" disabled={commandBusy}
                              onClick={() => void onVerifyIntent(item.intentId)}>Verify</Button>
                            <Button variant="ghost" size="sm" type="button" disabled={commandBusy}
                              onClick={() => void onRetryIntent(item.intentId)}>{item.retryLabel}</Button>
                            <Button variant="ghost" size="sm" type="button" onClick={() => onDiscardIntent(item.intentId)}>Discard</Button>
                          </div>
                        ))}
                      </CollapsibleContent>
                    </Collapsible>
                  ) : unverifiedActions.map((item) => (
                    <div className="unverified-submission" key={item.intentId} data-intent-id={item.intentId}>
                      <span>{item.message}</span>
                      <Button variant="ghost" size="sm" type="button" disabled={commandBusy}
                        onClick={() => void onVerifyIntent(item.intentId)}>Verify</Button>
                      <Button variant="ghost" size="sm" type="button" disabled={commandBusy}
                        onClick={() => void onRetryIntent(item.intentId)}>{item.retryLabel}</Button>
                      <Button variant="ghost" size="sm" type="button" onClick={() => onDiscardIntent(item.intentId)}>Discard</Button>
                    </div>
                  ))}
                </div>
              )}
              {((waitingArea.interaction && !questionPopover) || activityPlan !== undefined) && (
                <div className="activity-dock">
                  {!questionPopover && waitingInteraction}
                  {activityPlan !== undefined && (
                    <Button variant="ghost" size="sm" type="button" className="activity-dock-plan"
                      onClick={onOpenPlan}>
                      <ListChecks size={14} aria-hidden="true" />
                      <strong>Plan</strong>
                      {activePlanItem !== undefined && <span>{activePlanItem.content}</span>}
                      <ChevronRight size={13} aria-hidden="true" />
                    </Button>
                  )}
                </div>
              )}
              {!desktop && waitingArea.interaction && (
                <div className="composer-extra-controls">
                  {renderPermissionControl(true)}
                  <CurrentModelControl
                    label={currentModelName}
                    enabled={canSwitchCurrentModel && !stopPreventsDecisions && !commandBusy && sessionError === null}
                    onClick={() => setModelPickerTarget({ kind: "goal", goalId: session.goalId, runId: session.currentRunId })}
                  />
                </div>
              )}
              {!desktop && waitingArea.processing && (recoveryRequired ? (
                <div className="composer-note">This Goal is waiting to continue.</div>
              ) : (
                <BlockedRunComposer
                  key={JSON.stringify([session.goalId, session.currentRunId])}
                  busy={commandBusy}
                  footerControls={renderPermissionControl(true)}
                  sendControls={
                    <>
                      {session.supervisor === true && (
                        <SupervisorIndicator busy runStatus={session.runStatus} onRelease={() => void releaseSupervisor()} />
                      )}
                      {thinkingEffortControl}
                      <CurrentModelControl
                        label={currentModelName}
                        enabled={canSwitchCurrentModel && !stopPreventsDecisions && !commandBusy && sessionError === null}
                        onClick={() => setModelPickerTarget({ kind: "goal", goalId: session.goalId, runId: session.currentRunId })}
                      />
                    </>
                  }
                  onSubmit={onSubmitBlockedMessage}
                />
              ))}
              {!desktop && session.runStatus === "running" && recoveryRequired && (
                <div className="composer">
                  <div className="composer-note composer-worker-note">
                    This Run stopped unexpectedly while active. Its last action may have had external effects.
                  </div>
                  <div className="composer-tools">
                    <div className="composer-controls">{renderPermissionControl(true)}</div>
                    <div className="composer-actions">
                      {session.supervisor === true && (
                        <SupervisorIndicator busy runStatus={session.runStatus} onRelease={() => void releaseSupervisor()} />
                      )}
                      {thinkingEffortControl}
                      <CurrentModelControl label={retainedModelLabel} enabled={false} />
                      <div className="composer-recover-actions">
                        <RunRecoveryActions
                          recoveryRequired
                          resume={workbench.resume}
                          stop={workbench.stop}
                          busy={commandBusy}
                          stopping={stopFacts.stopping || stopFacts.runtimeStopping}
                          onInterrupt={() => void onInterrupt()}
                          onResume={onSubmitResume}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
              {!desktop && session.runStatus === "running" && !recoveryRequired && (
                <>
                  {(session.pendingSteers?.length ?? 0) > 0 && (
                    <div className="command-notice pending-steers-bar" role="status" aria-label="Pending steer messages">
                      <span>
                        Queued steer ({session.pendingSteers!.length}): {session.pendingSteers![session.pendingSteers!.length - 1]!.content}
                      </span>
                    </div>
                  )}
                  <MessageComposer
                    key={`steer-${session.goalId}`}
                    busy={commandBusy}
                    hideSendButton={steerText.trim().length === 0}
                    submitBlocked={!workbench.steer.available || scopeBlocked}
                    submitBlockedReason={workbench.steer.available ? undefined : workbenchReasonText(workbench.steer.reason)}
                    placeholder="Steer this Run…"
                    textareaLabel="Steer this Run"
                    draftValue={steerText}
                    onDraftChange={setSteerText}
                    allowedCommands={[]}
                    submitLabels={{ idle: "Send steer", busy: "Sending steer" }}
                    footerControls={renderPermissionControl(true)}
                    sendControls={
                      <>
                        {session.supervisor === true && (
                          <SupervisorIndicator busy runStatus={session.runStatus} onRelease={() => void releaseSupervisor()} />
                        )}
                        {thinkingEffortControl}
                        <CurrentModelControl label={retainedModelLabel} enabled={false} />
                        <RunRecoveryActions
                          recoveryRequired={false}
                          resume={workbench.resume}
                          stop={workbench.stop}
                          busy={commandBusy}
                          stopping={stopFacts.stopping || stopFacts.runtimeStopping}
                          onInterrupt={() => void onInterrupt()}
                          onResume={onSubmitResume}
                        />
                      </>
                    }
                    onSubmit={onSubmitSteer}
                  />
                </>
              )}
              {session.runStatus === "created" && (recoveryRequired ? (
                <RunRecoveryRow
                  resume={workbench.resume}
                  busy={commandBusy || (startBlocked && unverifiedActions.some(action => action.actionId === "resume"))}
                  modelLabel={currentModelName}
                  startBlocked={startBlocked}
                  chooseModel={startBlocked && !session.currentModelId && canSwitchCurrentModel
                    ? () => setModelPickerTarget({ kind: "goal", goalId: session.goalId, runId: session.currentRunId }) : undefined}
                  deleteAction={startBlocked && activeGoal && onDeleteGoal && <DeleteGoalButton key={session.goalId}
                    title={goalDisplayTitle(session)} disabled={commandBusy || !connection.allowsNewDecisions || sessionError !== null || manageBusyId === session.goalId || unverifiedActions.some(action => action.actionId === "resume")}
                    busy={manageBusyId === session.goalId} onDelete={() => void onDeleteGoal(activeGoal)} />}
                  onResume={onSubmitResume}
                />
              ) : (
                <div className="composer-note">Starting this Goal…</div>
              ))}
              {waitingArea.recording && (
                <div className="composer-note">The approved action is being recorded.</div>
              )}
              {!desktop && continuationAvailable && (
                <ContinuationComposer
                  session={session}
                  action={workbench.send_message}
                  busy={commandBusy}
                  allowNewDecisions={connection.allowsNewDecisions}
                  sessionUnreadable={sessionError !== null}
                  canSwitchModel={canSwitchCurrentModel}
                  modelLabel={currentModelName}
                  thinkingEffort={thinkingEffortControl}
                  draft={continuationText}
                  onDraftChange={setContinuationText}
                  onDraftSent={clearSubmitted}
                  onSubmit={submitSessionMessage}
                  skills={nextRunSkills}
                  submitBlocked={scopeBlocked}
                  permissionControls={renderPermissionControl(true)}
                  supervisor={session.supervisor === true}
                  onOpenModelPicker={() => setModelPickerTarget({ kind: "goal", goalId: session.goalId, runId: session.currentRunId })}
                  onReleaseSupervisor={() => void releaseSupervisor()}
                  allowedCommands={continuationAllowedCommands}
                  composerMode={composerMode}
                  onComposerModeChange={setComposerMode}
                  textareaRef={continuationTextareaRef}
                />
              )}
              {desktop && (
                <div className="desktop-composer" key={session.goalId}>
                  {questionPopover && waitingInteraction}
                  {sessionCommandError}
                  {waitingArea.processing && recoveryRequired && (
                    <div className="composer-note">This Goal is waiting to continue.</div>
                  )}
                  {session.runStatus === "running" && recoveryRequired && (
                    <div className="composer-recover-actions">
                      <span className="composer-note">This Run stopped unexpectedly while active. Its last action may have had external effects.</span>
                      <ResumeRunButton action={workbench.resume} busy={commandBusy} confirmUnknownEffects
                        availableTitle="Review and resume this Run" onResume={onSubmitResume} />
                    </div>
                  )}
                  <MessageComposer
                    busy={commandBusy || (delivery === "queue" && queue.busy)}
                    attachmentMode={delivery === "continue" ? "message" : "unavailable"}
                    submitBlocked={waitingForChild || desktopSubmitBlocked || scopeBlocked}
                    submitBlockedReason={waitingForChild ? "Waiting for child Goal." : delivery === "steer" && !workbench.steer.available
                      ? workbenchReasonText(workbench.steer.reason)
                      : delivery === "continue" && !workbench.send_message.available
                        ? workbenchReasonText(workbench.send_message.reason) : undefined}
                    placeholder={selectedDelivery.placeholder}
                    textareaLabel={selectedDelivery.textarea}
                    keepDraftEditable
                    draftValue={continuationText}
                    onDraftChange={setContinuationText}
                    onDraftSent={clearSubmitted}
                    skills={session.proposalOnly !== true && (delivery === "queue" || delivery === "continue") ? nextRunSkills : undefined}
                    activeSkills={runtimeSkills.list}
                    textareaRef={continuationTextareaRef}
                    allowedCommands={continuationAvailable ? continuationAllowedCommands : []}
                    composerMode={continuationAvailable ? composerMode : "default"}
                    onComposerModeChange={setComposerMode}
                    submitLabels={selectedDelivery.submit}
                    footerControls={<>
                      {session.proposalOnly === true ? <>
                        <span className="tag">Proposal only</span>
                        {continuationAvailable && <Button variant="ghost" size="sm" type="button" disabled={commandBusy}
                          onClick={async () => {
                            const receipt = await browserApi.submitControl({ kind: "architecture_proposal_dismiss",
                              intentId: crypto.randomUUID(), goalId: session.goalId, runId: session.currentRunId }, projectId);
                            if (receipt.status === "accepted" || receipt.status === "existing") {
                              followUpDraft.setAttachments(followUpDraft.attachments.filter(({ input }) =>
                                input.kind !== "architecture-implementation" && !(input.kind === "architecture" && input.propose)));
                            }
                            await refreshSelectedSession();
                            if (receipt.status === "rejected") setCommandError("Could not discard this proposal.");
                          }}>Discard proposal</Button>}
                      </> : renderPermissionControl(true)}
                      {canChooseDelivery ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" type="button" className="composer-delivery-trigger"
                              aria-label={`Message delivery: ${selectedDelivery.label}`}
                              disabled={commandBusy}>
                              {selectedDelivery.shortLabel}
                              <ChevronDown data-icon aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent side="top" align="start" aria-label="Message delivery"
                            onCloseAutoFocus={event => {
                              if (!focusComposerAfterDeliveryChange.current) return;
                              focusComposerAfterDeliveryChange.current = false;
                              event.preventDefault();
                              continuationTextareaRef.current?.focus({ preventScroll: true });
                            }}>
                            <DropdownMenuRadioGroup value={delivery} onValueChange={value => {
                              focusComposerAfterDeliveryChange.current = true;
                              setPreferQueue(value === "queue");
                            }}>
                              {running && <DropdownMenuRadioItem value="steer">Steer this Run</DropdownMenuRadioItem>}
                              {blocked && <DropdownMenuRadioItem value="resume">Continue this Run</DropdownMenuRadioItem>}
                              <DropdownMenuRadioItem value="queue">Queue for next Run</DropdownMenuRadioItem>
                            </DropdownMenuRadioGroup>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : (delivery === "queue" || running || blocked) && (
                        <span className="composer-delivery-trigger" data-fixed title={selectedDelivery.label}>{selectedDelivery.shortLabel}</span>
                      )}
                      <GoalMessageQueue session={session} queue={queue} disabled={queueDisabled} archived={activeGoal?.archived === true} />
                      {thinkingEffortControl}
                      {session.supervisor === true && <SupervisorIndicator compact busy={commandBusy} runStatus={session.runStatus} onRelease={() => void releaseSupervisor()} />}
                    </>}
                    sendControls={<>
                      <div className="desktop-model-slot">
                        <CurrentModelControl label={retainedModelLabel}
                          enabled={canSwitchCurrentModel && !stopPreventsDecisions && !commandBusy && connection.allowsNewDecisions && sessionError === null}
                          onClick={() => setModelPickerTarget({ kind: "goal", goalId: session.goalId, runId: session.currentRunId })} />
                      </div>
                      <div className="desktop-stop-slot">
                        {!recoveryRequired && (session.runStatus === "running"
                          || (session.runStatus === "waiting" && (!waitingArea.interaction || questionPopover))) && (
                          <RunRecoveryActions recoveryRequired={false} resume={workbench.resume} stop={workbench.stop}
                            busy={commandBusy} stopping={stopFacts.stopping || stopFacts.runtimeStopping}
                            onInterrupt={() => void onInterrupt()} onResume={onSubmitResume} />
                        )}
                      </div>
                    </>}
                    onSubmit={submitDesktopMessage}
                  />
                </div>
              )}
              <SessionMetricsBar key={`metrics-${session.goalId}`} state={metricsByGoal[session.goalId]} runStatus={session.runStatus} />
          </div>
        </>
      )}
    </section>
    </>
  );
}

const desktopDelivery = {
  continue: {
    label: "Send message", shortLabel: "Send",
    placeholder: "Continue…", textarea: "Continue this Goal",
    submit: { idle: "Send message", busy: "Sending message" },
  },
  steer: {
    label: "Steer this Run", shortLabel: "Steer",
    placeholder: "Steer this Run…", textarea: "Steer this Run",
    submit: { idle: "Send steer", busy: "Sending steer" },
  },
  resume: {
    label: "Continue this Run", shortLabel: "Continue",
    placeholder: "Continue this Run…", textarea: "Continue this Run",
    submit: { idle: "Continue Run", busy: "Continuing Run" },
  },
  queue: {
    label: "Queue for next Run", shortLabel: "Queue",
    placeholder: "Queue for next Run…", textarea: "Message for the next Run",
    submit: { idle: "Queue message", busy: "Queueing message" },
  },
};

function BlockedRunComposer(props: Pick<ComponentProps<typeof MessageComposer>, "busy" | "footerControls" | "sendControls" | "onSubmit">) {
  const [draft, setDraft] = useState("");
  return (
    <MessageComposer
      {...props}
      placeholder="Reply to continue this Run…"
      textareaLabel="Continue this Run"
      draftValue={draft}
      onDraftChange={setDraft}
      allowedCommands={[]}
      submitLabels={{ idle: "Continue Run", busy: "Continuing Run" }}
    />
  );
}

function supervisorErrorMessage(error: unknown): string {
  const code = error instanceof BrowserApiError ? error.code : "supervisor_failed";
  switch (code) {
    case "supervisor_busy":
      return "The supervisor can only be released before the Run starts or after it ends.";
    case "supervisor_exists":
      return "Another Goal is already the supervisor in this workspace.";
    case "supervisor_profile_unavailable":
      return "The supervisor Profile is not available in the local agent profiles.";
    case "stale_run":
      return "This session moved to another Run. Reload and try again.";
    default:
      return "The local service could not promote this Goal to supervisor.";
  }
}

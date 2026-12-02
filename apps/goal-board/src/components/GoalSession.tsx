import { Button } from "./ui/button";
import { BrowserApiError, browserApi } from "../api";
import { isDesktopRuntime } from "../api-connection";
import { dispatchBrowserInput, goalDisplayTitle } from "../types";
import { Input } from "./ui/input";
import { useEffect, useMemo, useRef, useState } from "react";
import { Sheet, SheetContent, SheetTitle } from "./ui/sheet";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { useActivityScroll } from "../hooks/useActivityScroll";
import type { ComponentProps, ReactNode } from "react";
import {
  AlertCircle,
  ArrowDown,
  Check,
  ChevronRight,
  CircleHelp,
  ListChecks,
  X,
} from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./ui/collapsible";
import type { BrowserGoalListItem, BrowserPermissionExemptionSummary } from "../../../../packages/web-contracts/src/index";
import { GoalDetails, WaitingInteraction } from "../panels";
import type { AcceptedDecisionSummary } from "../interaction-panel";
import brandMark from "../assets/lazygoal/mark-on-light.svg?no-inline";
import { Trajectory } from "../trajectory";
import {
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
import { SessionMetricsBar } from "./SessionMetricsBar";
import { GoalMessageQueue } from "./GoalMessageQueue";
import { ContextWindowIndicator } from "./ContextWindowIndicator";
import { ContinuationComposer } from "./ContinuationComposer";
import { RunRecoveryActions, RunRecoveryRow } from "./RunRecoveryControls";
import { SessionBoundary } from "./error-boundary";
import { projectSessionTimeline } from "../session-timeline";
import { selectWaitingArea } from "../session-waiting";
import { SessionTimeline } from "./SessionTimeline";
import { collectActivityProjections } from "../collect-activity-projections";
import type { ActivityGroup } from "../activity-projector";

export function GoalSession({
  activeGoal,
  goals,
  workspaceRoot,
  draftText,
  onDraftTextChange,
  onSelectGoal,
  onViewArchitecture,
  onChangeArchive,
  renderPermissionControl,
  onRevokeExemption,
  onDeleteGoal,
  manageBusyId,
}: {
  activeGoal?: BrowserGoalListItem;
  goals: readonly BrowserGoalListItem[];
  /** 服务端报告的工作区根目录；用于保存 Goal 级模型与推理偏好。 */
  workspaceRoot: string | undefined;
  draftText: string;
  onDraftTextChange: React.Dispatch<React.SetStateAction<string>>;
  onSelectGoal: (goalId: string) => void;
  onViewArchitecture: () => void;
  onChangeArchive?: (goal: BrowserGoalListItem, archived: boolean) => Promise<void>;
  renderPermissionControl: (hasGoal: boolean) => ReactNode;
  onRevokeExemption: (exemption: BrowserPermissionExemptionSummary) => Promise<void>;
  onDeleteGoal?: (goal: BrowserGoalListItem) => Promise<void>;
  manageBusyId: string | null;
}) {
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
    loadingEarlier,
    sessionTab,
    setSessionTab,
    trajectoryTarget,
    setTrajectoryTarget,
    follow,
    setFollow,
    goalInfoOpen,
    setGoalInfoOpen,
    exemptions,
    exemptionsLoading,
    exemptionsError,
    revokingExemptionId,
    livePreviews,
    liveActivity,
    progressEntries,
    liveEvents,
    candidatePresentation,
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
    draftModelName,
    loadDraftDefault,
  } = useGoalSessionContext();

  const {
    control,
    commandBusy,
    compacting,
    compactNotice,
    dismissCompactNotice,
    commandError,
    draftGoalBusy,
    setCommandError,
    stoppingRunId,
    onSubmitDraftMessage,
    onSubmitContinuation,
    onSubmitSpec,
    onSubmitSteer,
    compactSession,
    onInterrupt,
    onSubmitResume,
    onSubmitBlockedMessage,
    onVerifyIntent,
    onRetryIntent,
    onDiscardIntent,
  } = useRunControlContext();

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
  const submitSessionMessage = async (content: string): Promise<boolean> => {
    if (composerMode === "spec") {
      const ok = await onSubmitSpec(content);
      if (ok) setComposerMode("default");
      return ok;
    }
    if (content.trim() === "/spec") {
      setComposerMode("spec");
      setContinuationText("");
      setCommandError(null);
      return false;
    }
    const dispatched = await dispatchBrowserInput(content);
    if (dispatched.kind === "error") {
      setCommandError(dispatched.message);
      return false;
    }
    if (dispatched.kind === "model") {
      if (session !== null && canSwitchCurrentModel) {
        setModelPickerTarget({ kind: "goal", goalId: session.goalId, runId: session.currentRunId });
        setCommandError(null);
        return true;
      }
      setCommandError("Model cannot be changed while this Run is active.");
      return false;
    }
    if (dispatched.kind === "compact") {
      setContinuationText("");
      return compactSession();
    }
    if (dispatched.kind === "spec") {
      setContinuationText("");
      return onSubmitSpec(dispatched.requirement);
    }
    if (dispatched.kind === "supervisor") {
      if (session === null) return false;
      setContinuationText("");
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
    return onSubmitContinuation(content, thinkingEffort.value);
  };

  const stopFacts = selectStopFacts({
    intents: control.state.intents,
    session,
    localPauseRunId: stoppingRunId,
  });
  const waitingArea = selectWaitingArea(session);
  const waitingGuide = waitingArea.guide;
  const continuationAvailable = session?.continuation?.available === true;
  const recoveryRequired = session?.execution?.state === "recoverable";
  const workbench = selectWorkbenchActions({
    session,
    busy: commandBusy,
    connected: streamConnected,
    stale: stateStale,
    sessionUnreadable: sessionError !== null,
    canSendText: continuationAvailable,
    stopping: stopFacts.stopping,
    stopOutcomeUnknown: stopFacts.outcomeUnknown,
  });
  const unverifiedActions = session === null
    ? []
    : selectUnverifiedWorkbenchActions(control.state.intents, session.goalId);
  const connection = selectConnectionPresentation({
    connected: streamConnected,
    synced: streamSynced,
    stale: stateStale,
    ...(streamRejection === null ? {} : { rejection: streamRejection }),
  });
  const currentRun = activityPage?.runs.find((run) => run.current);
  const activityPlan = sessionTab === "Activity" ? session?.goalPlan : undefined;
  const activePlanItem = activityPlan?.items.find(item => item.status === "in_progress");
  const [draftNoticeDismissed, setDraftNoticeDismissed] = useState(false);
  const [decisionSummaries, setDecisionSummaries] = useState<readonly AcceptedDecisionSummary[]>([]);
  const [continuationText, setContinuationText] = useState("");
  const [steerText, setSteerText] = useState("");
  const [composerMode, setComposerMode] = useState<ComposerMode>("default");
  const continuationTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const prevRunStatusRef = useRef(session?.runStatus);
  const continuationAllowedCommands = useMemo(() => [
    "spec",
    "compact",
    ...(canSwitchCurrentModel ? ["model"] : []),
    ...(session?.supervisor === true ? [] : ["supergoal"]),
  ], [canSwitchCurrentModel, session?.supervisor]);

  const projectionGoalKey = session?.goalId ?? null;
  useEffect(() => {
    setDraftNoticeDismissed(false);
  }, [draftModelCatalog?.defaultModelNotice]);

  // 切换 Goal 时清空页面级决定摘要：新会话不复用旧请求的决定记录。
  useEffect(() => {
    setDecisionSummaries([]);
    setContinuationText("");
    setSteerText("");
    setComposerMode("default");
  }, [projectionGoalKey]);

  useEffect(() => {
    if (!continuationAvailable) setComposerMode("default");
  }, [continuationAvailable]);

  useEffect(() => {
    const previous = prevRunStatusRef.current;
    prevRunStatusRef.current = session?.runStatus;
    if (previous === "running" && continuationAvailable && !goalInfoOpen) {
      continuationTextareaRef.current?.focus();
    }
  }, [session?.runStatus, continuationAvailable, goalInfoOpen]);

  const sessionGoalId = session?.goalId;
  useEffect(() => {
    if (sessionGoalId !== undefined && (sessionTab === "Plan" || sessionTab === "Trajectory" || goalInfoOpen)) void loadFullSession();
  }, [sessionGoalId, sessionTab, goalInfoOpen, loadFullSession]);

  const activityGroups = useMemo(
    () => session === null || activityPage === null
      ? new Map<string, readonly ActivityGroup[]>()
      : collectActivityProjections(activityPage, session.goalId, liveEvents),
    [activityPage, session, liveEvents],
  );

  const timelineProjection = useMemo(
    () => session === null || activityPage === null
      ? { items: [], stages: [], actionGroups: [] }
      : projectSessionTimeline(activityPage, session, activityGroups, candidatePresentation),
    [activityPage, session, activityGroups, candidatePresentation],
  );

  const timelineLayout = useMemo(
    () => ({
      projection: timelineProjection,
      runStatus: session?.runStatus,
      continuationAvailable,
    }),
    [timelineProjection, session?.runStatus, continuationAvailable],
  );

  const timelineScroll = useActivityScroll({
    following: follow,
    setFollowing: setFollow,
    olderAvailable: activityPage?.range.olderAvailable === true,
    loadEarlier: () => void loadEarlierActivity(),
    layout: timelineLayout,
  });

  return (
    <section className={`session${draftSessionOpen || sessionTab === "Activity" ? " session-activity" : ""}`}>
      {goalInfoOpen && session && (
        <Sheet open onOpenChange={open => { if (!open) setGoalInfoOpen(false); }}>
          <SheetContent showCloseButton={false} className="goal-info-panel" aria-describedby={undefined}>
            <header>
              <SheetTitle>Goal information</SheetTitle>
              <Button variant="ghost" size="sm"
                className="icon"
                aria-label="Close Goal information"
                onClick={() => setGoalInfoOpen(false)}
              >
                <X size={17} />
              </Button>
            </header>
            {fullSession === null ? (
              <div className="ui-empty session-empty" role={fullSessionError ? "alert" : undefined}>
                <p>{fullSessionLoading ? "Loading Goal details…" : fullSessionError ?? "Goal details are not loaded."}</p>
                {!fullSessionLoading && <Button variant="ghost" size="sm" className="secondary" onClick={() => void loadFullSession()}>Load Goal details</Button>}
              </div>
            ) : (
              <GoalDetails
                session={fullSession}
                tab="Details"
                exemptions={exemptions}
                exemptionsLoading={exemptionsLoading}
                exemptionsError={exemptionsError}
                revokingExemptionId={revokingExemptionId}
                onRevokeExemption={(exemption) => void onRevokeExemption(exemption)}
                archived={activeGoal?.archived === true}
                onArchive={activeGoal && onChangeArchive
                  ? () => void onChangeArchive(activeGoal, !activeGoal.archived)
                  : undefined}
                onDelete={activeGoal ? () => void onDeleteGoal?.(activeGoal) : undefined}
                recordBusy={manageBusyId === fullSession.goalId}
              />
            )}
          </SheetContent>
        </Sheet>
      )}

      {draftSessionOpen ? (
        <>
          {sessionError && <div className="ui-feedback command-error" role="alert">
            <p>{sessionError}</p>
            <Button variant="ghost" size="sm" className="secondary" onClick={() => void refreshSelectedSession()}>Reload session</Button>
          </div>}
          <div className="timeline draft-timeline">
            <div className="timeline-date">
              <span />No saved messages<span />
            </div>
          </div>
          {commandError && (
            <div className="ui-feedback command-error" role="alert">
              <span>{commandError}</span>
              {draftGoalBusy && <Popover>
                <PopoverTrigger asChild><Button variant="outline" size="sm" type="button">View running Goals</Button></PopoverTrigger>
                <PopoverContent align="end" side="top" aria-label="Running Goals" className="running-goals-popover">
                  <strong>Running Goals</strong>
                  <p>These Goals are reported as running. Your draft will be kept while you browse.</p>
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
          {draftModelCatalog?.defaultModelNotice && !draftNoticeDismissed && (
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
          {draftModelCatalog !== null && draftModelId === null && draftModelError === null && (
            <div className="ui-feedback command-error" role="alert">
              Configured default model is unavailable. Choose another model.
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
          <div className="composer-area">
            <MessageComposer
              key="new-goal-draft"
              draftValue={draftText}
              onDraftChange={onDraftTextChange}
              autoFocus
              busy={commandBusy}
              placeholder="Message LazyGoal…"
              allowedCommands={["model"]}
              footerControls={
                <>
                  {renderPermissionControl(false)}
                  {thinkingEffortControl}
                  <CurrentModelControl
                    label={draftModelName}
                    enabled={!commandBusy}
                    onClick={() => setModelPickerTarget({ kind: "draft" })}
                  />
                </>
              }
              onSubmit={(content) => onSubmitDraftMessage(content, thinkingEffort.value)}
              sendDisabled={draftModelId === null}
            />
          </div>
        </>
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
              {streamConnected ? "The saved state is being refreshed." : "The live connection dropped."}{" "}
              The last confirmed content is shown, but it may be outdated. New Steer
              and Resume actions stay unavailable until the state is re-read.
              <Button variant="ghost" size="sm" type="button" onClick={() => void refreshSelectedSession()}>Re-read state</Button>
            </div>
          )}
          {sessionTab === "Trajectory" ? (
            fullSession === null ? (
              <div className="ui-empty session-empty" role={fullSessionError ? "alert" : undefined}>
                <p>{fullSessionLoading ? "Loading Trajectory…" : fullSessionError ?? "Trajectory is not loaded."}</p>
                {!fullSessionLoading && <Button variant="ghost" size="sm" className="secondary" onClick={() => void loadFullSession()}>Load Trajectory</Button>}
              </div>
            ) : (
              <SessionBoundary label="Trajectory view" onReload={() => void refreshSelectedSession()}>
                <Trajectory
                  key={`${fullSession.goalId}:${trajectoryTarget?.nonce ?? "browse"}`}
                  session={fullSession}
                  target={trajectoryTarget}
                />
              </SessionBoundary>
            )
          ) : sessionTab === "Plan" ? (
            fullSession === null ? (
              <div className="ui-empty session-empty" role={fullSessionError ? "alert" : undefined}>
                <p>{fullSessionLoading ? "Loading Plan…" : fullSessionError ?? "Plan is not loaded."}</p>
                {!fullSessionLoading && <Button variant="ghost" size="sm" className="secondary" onClick={() => void loadFullSession()}>Load Plan</Button>}
              </div>
            ) : (
              <GoalDetails
                session={fullSession}
                tab="Plan"
                exemptions={exemptions}
                exemptionsLoading={exemptionsLoading}
                exemptionsError={exemptionsError}
                revokingExemptionId={revokingExemptionId}
                onRevokeExemption={(exemption) => void onRevokeExemption(exemption)}
              />
            )
          ) : (
            <>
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
                        olderAvailable={activityPage.range.olderAvailable}
                        loadingEarlier={loadingEarlier}
                        showExecutionFacts={false}
                        liveActivity={liveActivity}
                        livePreviews={livePreviews}
                        currentRunPresent={currentRun !== undefined}
                        progressEntries={progressEntries}
                        streamConnected={connection.allowsNewDecisions}
                        onOpenTrajectory={(target) => {
                          setTrajectoryTarget({ ...target, nonce: Date.now() });
                          setSessionTab("Trajectory");
                        }}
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
                  </div>
                  {!follow && (
                    <Button variant="ghost" size="sm"
                      className="jump"
                      aria-label="Jump to latest"
                      title="Jump to latest"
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
            </>
          )}

          {commandError && (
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
          )}

          {sessionTab !== "Trajectory" && (
            <div className="composer-area">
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
              {!waitingArea.interaction && !continuationAvailable && session.runStatus !== "running" && (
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
              {sessionTab === "Activity" && decisionSummaries.length > 0 && (
                <div className="decision-summaries" aria-label="Saved interaction decisions">
                  {decisionSummaries.map((entry) => (
                    <div className="decision-summary" key={`${entry.runId}:${entry.interactionId}`}>
                      <Check size={13} aria-hidden="true" /> {entry.summary}
                    </div>
                  ))}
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
              {(waitingArea.interaction || activityPlan !== undefined) && (
                <div className="activity-dock">
                  {waitingArea.interaction && <WaitingInteraction
                    session={session}
                    busy={commandBusy || !connection.allowsNewDecisions || sessionError !== null}
                    stopping={stopFacts.stopping || stopFacts.runtimeStopping}
                    stopOutcomeUnknown={stopFacts.outcomeUnknown}
                    control={control}
                    onInterrupt={onInterrupt}
                    onRefreshSession={refreshSelectedSession}
                    onDecisionAccepted={(summary) => {
                      setDecisionSummaries((current) =>
                        current.some((entry) => entry.interactionId === summary.interactionId && entry.runId === summary.runId)
                          ? current
                          : [...current, summary]);
                    }}
                  />}
                  {activityPlan !== undefined && (
                    <Button variant="ghost" size="sm" type="button" className="activity-dock-plan"
                      onClick={() => setSessionTab("Plan")}>
                      <ListChecks size={14} aria-hidden="true" />
                      <strong>Plan</strong>
                      {activePlanItem !== undefined && <span>{activePlanItem.content}</span>}
                      <ChevronRight size={13} aria-hidden="true" />
                    </Button>
                  )}
                </div>
              )}
              {waitingArea.interaction && (
                <div className="composer-extra-controls">
                  {renderPermissionControl(true)}
                  <ContextWindowIndicator state={metricsByGoal[session.goalId]} />
                  <CurrentModelControl
                    label={currentModelName}
                    enabled={canSwitchCurrentModel && !commandBusy && sessionError === null}
                    onClick={() => setModelPickerTarget({ kind: "goal", goalId: session.goalId, runId: session.currentRunId })}
                  />
                </div>
              )}
              {waitingArea.processing && (recoveryRequired ? (
                <div className="composer-note">This Goal is waiting to continue.</div>
              ) : (
                <BlockedRunComposer
                  key={JSON.stringify([session.goalId, session.currentRunId])}
                  busy={commandBusy}
                  footerControls={renderPermissionControl(true)}
                  sendControls={
                    <>
                      {session.supervisor === true && (
                        <SupervisorIndicator busy onRelease={() => void releaseSupervisor()} />
                      )}
                      <ContextWindowIndicator state={metricsByGoal[session.goalId]} />
                      {thinkingEffortControl}
                      <CurrentModelControl
                        label={currentModelName}
                        enabled={canSwitchCurrentModel && !commandBusy && sessionError === null}
                        onClick={() => setModelPickerTarget({ kind: "goal", goalId: session.goalId, runId: session.currentRunId })}
                      />
                    </>
                  }
                  onSubmit={onSubmitBlockedMessage}
                />
              ))}
              {session.runStatus === "running" && recoveryRequired && (
                <div className="composer">
                  <div className="composer-note composer-worker-note">
                    This Run stopped unexpectedly while active. Its last action may have had external effects.
                  </div>
                  <div className="composer-tools">
                    <div className="composer-controls">{renderPermissionControl(true)}</div>
                    <div className="composer-actions">
                      {session.supervisor === true && (
                        <SupervisorIndicator busy onRelease={() => void releaseSupervisor()} />
                      )}
                      <ContextWindowIndicator state={metricsByGoal[session.goalId]} />
                      {thinkingEffortControl}
                      <CurrentModelControl label={retainedModelLabel} enabled={false} />
                      <div className="composer-recover-actions">
                        <RunRecoveryActions
                          recoveryRequired
                          resume={workbench.resume}
                          stop={workbench.stop}
                          busy={commandBusy}
                          stopping={stopFacts.localRequested}
                          onInterrupt={() => void onInterrupt()}
                          onResume={onSubmitResume}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
              {session.runStatus === "running" && !recoveryRequired && (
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
                    submitBlocked={!workbench.steer.available}
                    submitBlockedReason={workbench.steer.available ? undefined : workbenchReasonText(workbench.steer.reason)}
                    placeholder="Send a steer message while this Run is active…"
                    textareaLabel="Steer this Run"
                    showHint={false}
                    draftValue={steerText}
                    onDraftChange={setSteerText}
                    allowedCommands={[]}
                    submitLabels={{ idle: "Send steer", busy: "Sending steer", empty: "Type a steer message" }}
                    footerControls={renderPermissionControl(true)}
                    sendControls={
                      <>
                        {session.supervisor === true && (
                          <SupervisorIndicator busy onRelease={() => void releaseSupervisor()} />
                        )}
                        <ContextWindowIndicator state={metricsByGoal[session.goalId]} />
                        {thinkingEffortControl}
                        <CurrentModelControl label={retainedModelLabel} enabled={false} />
                        <RunRecoveryActions
                          recoveryRequired={false}
                          resume={workbench.resume}
                          stop={workbench.stop}
                          busy={commandBusy}
                          stopping={stopFacts.localRequested}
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
                  busy={commandBusy}
                  metrics={metricsByGoal[session.goalId]}
                  modelLabel={currentModelName}
                  onResume={onSubmitResume}
                />
              ) : (
                <div className="composer-note">Starting this Goal…</div>
              ))}
              {waitingArea.recording && (
                <div className="composer-note">The approved action is being recorded.</div>
              )}
              {continuationAvailable && (
                <ContinuationComposer
                  session={session}
                  action={workbench.send_message}
                  busy={commandBusy}
                  allowNewDecisions={connection.allowsNewDecisions}
                  sessionUnreadable={sessionError !== null}
                  canSwitchModel={canSwitchCurrentModel}
                  modelLabel={currentModelName}
                  metrics={metricsByGoal[session.goalId]}
                  thinkingEffort={thinkingEffortControl}
                  draft={continuationText}
                  onDraftChange={setContinuationText}
                  onSubmit={submitSessionMessage}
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
              {isDesktopRuntime() && (
                <GoalMessageQueue
                  key={session.goalId}
                  session={session}
                  control={control}
                  canEnqueue={session.execution?.state === "active"
                    && !stopFacts.stopping && !stopFacts.runtimeStopping
                    && (session.runStatus === "running" || waitingArea.processing || session.interaction?.kind === "question")}
                  disabled={commandBusy || !connection.allowsNewDecisions || sessionError !== null || recoveryRequired}
                  onRefreshSession={refreshSelectedSession}
                  onCommandError={setCommandError}
                />
              )}
              <SessionMetricsBar state={metricsByGoal[session.goalId]} runStatus={session.runStatus} />
            </div>
          )}
        </>
      )}
    </section>
  );
}

function BlockedRunComposer(props: Pick<ComponentProps<typeof MessageComposer>, "busy" | "footerControls" | "sendControls" | "onSubmit">) {
  const [draft, setDraft] = useState("");
  return (
    <MessageComposer
      {...props}
      placeholder="Reply to continue this Run…"
      textareaLabel="Continue this Run"
      showHint={false}
      draftValue={draft}
      onDraftChange={setDraft}
      allowedCommands={[]}
      submitLabels={{ idle: "Continue Run", busy: "Continuing Run", empty: "Type a message to continue" }}
    />
  );
}

function supervisorErrorMessage(error: unknown): string {
  const code = error instanceof BrowserApiError ? error.code : "supervisor_failed";
  switch (code) {
    case "supervisor_busy":
      return "Supervisor can only be promoted before the Run starts or after it ends.";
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

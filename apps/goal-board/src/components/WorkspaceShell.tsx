import { Button } from "./ui/button";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Folder, Network, PanelLeftClose, PanelLeftOpen, PanelRight, Search, Settings, SquarePen, X } from "lucide-react";
import { browserApi } from "../api";
import { isDesktopRuntime, readSelectedWorkspaceId } from "../api-connection";
import type { BrowserArchitectureGraph } from "../../../../packages/web-contracts/src/index";
import markOnLight from "../assets/lazygoal/mark-on-light.svg?no-inline";
import logoOnLight from "../assets/lazygoal/logo-on-light.svg?no-inline";
import { GoalSessionProvider } from "../context/GoalSessionContext";
import { RunControlProvider } from "../context/RunControlContext";
import { useGoalBoardApp } from "../hooks/useGoalBoardApp";
import { goalDisplayTitle, statusClass, statusFromRun } from "../types";
import {
  decodeWorkspacePreferences,
  encodeWorkspacePreferences,
  readWorkspaceCookie,
  restoreNotice,
  selectWorkspaceRestoreState,
  workspacePreferenceCookieName,
} from "../workspace-preferences";
import { GoalSession } from "./GoalSession";
import { ArchitecturePage } from "../archviewer";
import { GoalSearch } from "./GoalSearch";
import { SessionStatus, SessionViewTabs } from "./SessionToolbar";
import { ModelPicker } from "./ModelPicker";
import { SettingsPage } from "./SettingsPage";
import { SessionBoundary } from "./error-boundary";
import { WorkspaceContext } from "./WorkspaceContext";
import { Sheet, SheetContent, SheetTitle } from "./ui/sheet";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { Popover, PopoverTrigger, PopoverContent } from "./ui/popover";
import { ResizablePanelGroup, ResizablePanel } from "./ui/resizable";
import { ProjectList } from "./ProjectList";
import { ResizableSidebar } from "./ResizableSidebar";
import { PROJECT_INTENT_EVENT, takeProjectIntent } from "../desktop-selection";
import { Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbPage, BreadcrumbSeparator } from "./ui/breadcrumb";

/** 工作区导航与当前会话的展示外壳；沿用当前服务的唯一执行目录和既有会话生命周期。 */
export function WorkspaceShell() {
  const app = useGoalBoardApp();
  const [architectureGraph, setArchitectureGraph] = useState<BrowserArchitectureGraph>();
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 760px)").matches);
  const [collapsed, setCollapsed] = useState(() => window.matchMedia("(max-width: 760px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 760px)");
    const update = () => { setMobile(media.matches); setCollapsed(media.matches); };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchShortcut, setSearchShortcut] = useState("Ctrl K");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activityWidth, setActivityWidth] = useState<"standard" | "wide">("standard");
  const [widthSaveError, setWidthSaveError] = useState<string | undefined>();
  const [preferenceNotice, setPreferenceNotice] = useState<string | undefined>();
  const restoredFor = useRef<string | null>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const sidebarToggle = useRef<HTMLButtonElement>(null);
  const selectedWorkspaceId = readSelectedWorkspaceId();

  const changeActivityWidth = (width: "standard" | "wide") => {
    setActivityWidth(width);
  };

  useEffect(() => {
    setSearchShortcut(/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K");
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "k") return;
      if (document.querySelector('[role="dialog"]:not(.workspace-sidebar-dialog)') && !searchOpen) return;
      event.preventDefault();
      if (mobile) setCollapsed(true);
      setSearchOpen(value => !value);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen, mobile]);
  const context = app.workspaceContext;
  const workspaceRoot = context?.workspaceRoot;
  const restoreCompleted = useRef(false);
  const skipNextPersist = useRef(false);
  const pendingSavedGoal = useRef<string | null>(null);

  useEffect(() => {
    if (workspaceRoot === undefined || restoredFor.current === workspaceRoot) return;
    const decoded = decodeWorkspacePreferences(readWorkspaceCookie(workspacePreferenceCookieName(workspaceRoot)));
    const savedGoal = decoded.kind === "valid" ? decoded.value.selectedGoalId : null;
    const goalAvailable = savedGoal === null || app.goals.length === 0
      || app.goals.some(goal => goal.goalId === savedGoal && !goal.archived);
    const state = selectWorkspaceRestoreState({ identity: "ready", decode: decoded, goalAvailable });
    restoredFor.current = workspaceRoot;
    restoreCompleted.current = true;
    if (state.kind !== "restored") {
      setPreferenceNotice(restoreNotice(state));
      return;
    }
    skipNextPersist.current = true;
    setCollapsed(state.value.sidebarCollapsed);
    setActivityWidth(state.value.activityWidth);
    if (state.value.selectedGoalId !== null) {
      pendingSavedGoal.current = state.value.selectedGoalId;
      app.selectGoal(state.value.selectedGoalId);
    }
    app.sessionContextValue.setSessionTab(state.value.view);
  }, [workspaceRoot, app.goals, app.selectGoal, app.sessionContextValue]);

  useEffect(() => {
    const consume = () => {
      const intent = selectedWorkspaceId === null ? null : takeProjectIntent(selectedWorkspaceId);
      if (intent === null) return;
      if (intent.kind === "draft") {
        app.openNewGoalDraft();
        return;
      }
      pendingSavedGoal.current = intent.goalId;
      app.selectGoal(intent.goalId);
    };
    consume();
    window.addEventListener(PROJECT_INTENT_EVENT, consume);
    return () => window.removeEventListener(PROJECT_INTENT_EVENT, consume);
  }, []);

  useEffect(() => {
    if (pendingSavedGoal.current === null || app.goals.length === 0) return;
    if (!app.goals.some(goal => goal.goalId === pendingSavedGoal.current && !goal.archived)) {
      app.closeSession();
      setPreferenceNotice(restoreNotice({ kind: "defaulted", reason: "goal-unavailable" }));
    }
    pendingSavedGoal.current = null;
  }, [app.goals, app.closeSession]);

  useEffect(() => {
    if (workspaceRoot === undefined || !restoreCompleted.current) return;
    if (skipNextPersist.current) {
      skipNextPersist.current = false;
      return;
    }
    const layout = {
      sidebarCollapsed: collapsed,
      activityWidth,
      selectedGoalId: app.selectedGoalId,
      view: app.sessionContextValue.sessionTab,
    };
    try {
      const cookieName = workspacePreferenceCookieName(workspaceRoot);
      const encoded = encodeWorkspacePreferences(layout);
      document.cookie = `${cookieName}=${encoded}; path=/; max-age=31536000; samesite=strict`;
      if (readWorkspaceCookie(cookieName) !== encoded) throw new Error("Preference cookie was not saved");
      setWidthSaveError(undefined);
    } catch {
      setWidthSaveError("Could not save this setting. It will reset when the page is reloaded.");
    }
  }, [workspaceRoot, collapsed, activityWidth, app.selectedGoalId, app.sessionContextValue.sessionTab]);
  const workspacePath = context?.worktreeRoot ?? context?.workspaceRoot;
  const workspaceName = workspacePath?.split(/[\\/]/).filter(Boolean).at(-1) ?? "Workspace";
  const goals = app.goals.filter(goal => !goal.archived);
  const sessionVisible = app.sessionVisible;
  const openArchitecture = () => { setSettingsOpen(false); app.closeSession(); if (mobile) setCollapsed(true); };
  const selectGoal = (goalId: string) => { setSettingsOpen(false); app.selectGoal(goalId); if (mobile) setCollapsed(true); };

  const navigation = (
    <div className="workspace-sidebar-content" id="workspace-navigation">
            <div className="workspace-brand-row">
              <Button variant="ghost" size="sm" className="sidebar-brand" aria-label="Open Architecture" onClick={openArchitecture}>
                <picture className="brand-logo"><source media="(max-width: 760px)" srcSet={markOnLight} /><img className="sidebar-full-logo" src={logoOnLight} alt="LazyGoal" width={124} height={30} /></picture>
              </Button>
              <Button variant="ghost" size="sm" className="icon workspace-mobile-close" aria-label="Close sidebar" data-modal-autofocus onClick={() => setCollapsed(true)}><X size={17} /></Button>
            </div>
            <Popover>
              <PopoverTrigger asChild><Button variant="ghost" className="workspace-project-name" title={workspacePath ?? "Current workspace"} aria-label={`Workspace details: ${workspaceName}`}>
                <span className="project-symbol">{workspaceName[0]?.toUpperCase()}</span>
                <span className="project-name-text sidebar-label">{workspaceName}</span>
                <ChevronDown size={14} className="workspace-details-chevron sidebar-label" />
              </Button></PopoverTrigger>
              <PopoverContent align="start" className="workspace-popover">
                <strong>Current workspace</strong>
                <dl><dt>Directory</dt><dd>{context?.workspaceRoot ?? "Workspace unavailable"}</dd><dt>Branch</dt><dd>{context?.branch ?? (context === null ? "Branch unavailable" : context.worktreeRoot === null ? "No Git branch" : "Detached HEAD")}</dd></dl>
                <p>Goals execute in this directory.</p>
              </PopoverContent>
            </Popover>
            <div className="workspace-quick-actions">
              <Button variant="ghost" size="sm" className="workspace-search" title={`Search goals (${searchShortcut})`} aria-label="Search all goals" aria-haspopup="dialog" aria-expanded={searchOpen} aria-keyshortcuts="Meta+K Control+K" onClick={() => { if (mobile) setCollapsed(true); setSearchOpen(true); }}>
                <Search size={16} /><span className="sidebar-label">Search goals</span><kbd className="sidebar-label">{searchShortcut}</kbd>
              </Button>
              <Button variant="ghost" size="sm" className="workspace-new-goal primary" aria-current={!settingsOpen && app.draftSessionOpen ? "page" : undefined} aria-label="New goal" title="New goal" onClick={() => { setSettingsOpen(false); app.openNewGoalDraft(); if (mobile) setCollapsed(true); }} disabled={!browserApi.hasAccessToken}>
                <SquarePen size={16} /><span className="sidebar-label">New goal</span>
              </Button>
            </div>
            <nav className="workspace-nav" aria-label="Main navigation">
              <Button variant="ghost" size="sm" aria-label="Architecture" aria-current={!settingsOpen && !sessionVisible ? "page" : undefined} onClick={openArchitecture} title="Architecture">
                <Network size={16} /><span>Architecture</span>
              </Button>
            </nav>
            {isDesktopRuntime()
              ? <ProjectList selectedWorkspaceId={selectedWorkspaceId} selectedGoals={app.goals} selectedGoalId={app.selectedGoalId} />
              : <div className="workspace-projects">
                <span className="sidebar-section-toggle" aria-hidden="true"><ChevronRight size={12} /><span>Goals</span></span>
                <nav className="workspace-recent" aria-label="Recent goals">
                  {goals.slice(0, 8).map(goal => <Button variant="ghost" size="sm" key={goal.goalId} aria-current={!settingsOpen && app.selectedGoalId === goal.goalId ? "page" : undefined} title={goal.intent} onClick={() => selectGoal(goal.goalId)}>
                    <span className={`status-dot ${statusClass(statusFromRun(goal.runStatus))}`} /><span className="recent-title">{goalDisplayTitle(goal)}</span>
                  </Button>)}
                  {goals.length === 0 && <p className="sidebar-empty">No recent goals yet.</p>}
                </nav>
              </div>}
            <footer className="workspace-sidebar-footer">
              <Button variant="ghost" size="sm" ref={settingsButton} className="workspace-settings" aria-current={settingsOpen ? "page" : undefined} onClick={() => { setSettingsOpen(true); if (mobile) setCollapsed(true); }}>
                <Settings size={16} aria-hidden="true" />
                <span>Settings</span>
              </Button>
            </footer>
    </div>
  );

  return (
    <GoalSessionProvider value={app.sessionContextValue}>
      <RunControlProvider value={app.runControlContextValue}>
        <div className="app-frame">
          <div className="windowbar">
            <img className="windowbar-logo" src={logoOnLight} alt="LazyGoal" />
            <span className="windowbar-sep" aria-hidden="true" />
            <span className="windowbar-title">LazyGoal</span>
            <span className="windowbar-muted" aria-hidden="true">›</span>
            <span className="windowbar-muted">{workspaceName}</span>
            <span className="windowbar-spacer" />
            <Button variant="ghost" size="sm" className="windowbar-search" aria-label="Search goals" aria-haspopup="dialog" aria-expanded={searchOpen} aria-keyshortcuts="Meta+K Control+K" onClick={() => { if (mobile) setCollapsed(true); setSearchOpen(true); }}>
              <Search size={14} aria-hidden="true" />
              <span>Search goals</span>
              <kbd>{searchShortcut}</kbd>
            </Button>
            <span className="windowbar-muted">{context?.branch == null ? workspaceName : `${context.branch} / ${workspaceName}`}</span>
          </div>
        <ResizablePanelGroup direction="horizontal" style={{ flex: 1, minHeight: 0 }} className={`workspace-shell ${collapsed ? "is-collapsed" : ""}`} data-activity-width={activityWidth}>
          {mobile ? <Sheet open={!collapsed} onOpenChange={open => setCollapsed(!open)}><SheetContent showCloseButton={false} side="left" className="workspace-sidebar workspace-sidebar-dialog" aria-describedby={undefined} onCloseAutoFocus={event => { event.preventDefault(); sidebarToggle.current?.focus(); }}><SheetTitle className="sr-only">Workspace navigation</SheetTitle>{navigation}</SheetContent></Sheet> : <ResizableSidebar hidden={collapsed}>{navigation}</ResizableSidebar>}
          <ResizablePanel minSize={30} className="min-w-0">
          <main className="workspace-main">
            {preferenceNotice !== undefined && (
              <div className="state-stale" role="status">
                {preferenceNotice}
                <Button variant="ghost" size="sm" type="button" onClick={() => setPreferenceNotice(undefined)}>Dismiss</Button>
              </div>
            )}
            <div className="workspace-canvas">
              <div className="main project-view">
                <header className={`topbar${sessionVisible ? " session-topbar" : ""}`}>
                  <div className="topbar-identity">
                    <Button variant="ghost" size="sm" ref={sidebarToggle} className="icon workspace-toggle" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Show sidebar" : "Hide sidebar"} aria-expanded={!collapsed} aria-controls="workspace-navigation" onClick={() => setCollapsed(value => !value)}>
                      {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
                    </Button>
                    {sessionVisible ? <Breadcrumb className="breadcrumb"><BreadcrumbList><BreadcrumbItem><Button variant="ghost" size="sm" onClick={openArchitecture}>Architecture</Button></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage className="breadcrumb-current truncate" title={app.activeGoal?.intent}>{app.activeGoal ? goalDisplayTitle(app.activeGoal) : "New goal"}</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb> : <h1>Architecture</h1>}
                    {sessionVisible && <SessionViewTabs />}
                  </div>
                  <div className="header-actions">
                    {!settingsOpen && sessionVisible && <SessionStatus />}
                    {!settingsOpen && sessionVisible && <WorkspaceContext context={app.workspaceContext} error={app.sessionContextValue.workspaceContextError} />}
                    {!settingsOpen && sessionVisible && app.isCurrentGoalSelected && <Button variant="ghost" size="sm" className="icon goal-info-toggle" aria-label="Goal information and permissions" title="Goal information and permissions" onClick={() => app.setGoalInfoOpen(true)}><PanelRight size={17} aria-hidden="true" /></Button>}
                    {!settingsOpen && sessionVisible && <Button variant="ghost" size="sm" className="icon" title="Back to Architecture" aria-label="Close session" onClick={app.closeSession}><X size={17} /></Button>}
                    {!settingsOpen && !sessionVisible && <span className="workspace-heading-location" title={workspacePath}><Folder size={14} />{workspaceName}</span>}
                  </div>
                </header>
                <div className={`content ${sessionVisible ? "session-open" : ""}`}>
                  <SessionBoundary label="Workspace and session content" onReload={() => window.location.reload()}>
                  {sessionVisible && app.manageError && <div className="manage-error-overlay" role="alert">{app.manageError}<Button variant="ghost" size="sm" onClick={app.onClearManageError}>Dismiss</Button></div>}
                  {!sessionVisible && (
                    <ArchitecturePage
                      workspaceRoot={workspaceRoot}
                      cachedGraph={architectureGraph}
                      onGraphLoaded={setArchitectureGraph}
                    />
                  )}
                  {sessionVisible && (
                    <Popover open={app.modelPickerTarget !== null} onOpenChange={open => { if (!open) app.setModelPickerTarget(null); }}>
                      <GoalSession activeGoal={app.activeGoal} goals={app.goals} workspaceRoot={workspaceRoot} draftText={app.draftText} onDraftTextChange={app.setDraftText}
                        onSelectGoal={selectGoal} onViewArchitecture={openArchitecture} onChangeArchive={app.onChangeArchive} renderPermissionControl={app.renderPermissionControl}
                        onRevokeExemption={app.revokeExemption} onDeleteGoal={app.onDeleteGoal} manageBusyId={app.manageBusyId} />
                      {app.modelPickerTarget !== null && (
                        <ModelPicker key={app.modelPickerTarget.kind === "draft" ? "draft" : `${app.modelPickerTarget.goalId}:${app.modelPickerTarget.runId}`}
                          view={app.directoryView} busyId={app.pendingModelKey}
                          verification={app.modelSelectionVerification}
                          onVerify={app.verifyPendingModelSelection}
                          onRefresh={app.refreshDirectory} onRetry={app.retryDirectoryGroup}
                          onSelect={app.onSelectModel} onDone={app.onDoneModelPicker} />
                      )}
                    </Popover>
                  )}
                  </SessionBoundary>
                </div>
              </div>
            </div>
          </main>
          </ResizablePanel>
          {searchOpen && <GoalSearch goals={app.goals} unreadableCount={app.unreadableCount} error={app.goalsError} onRetry={app.refreshGoals} onSelect={selectGoal} onClose={() => setSearchOpen(false)} />}
          <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
            <DialogContent className="settings-dialog" aria-describedby={undefined} onCloseAutoFocus={event => { event.preventDefault(); settingsButton.current?.focus(); }}>
              <DialogTitle className="settings-dialog-title">Settings</DialogTitle>
              <SettingsPage activityWidth={activityWidth} onActivityWidthChange={changeActivityWidth}
                widthSaveError={widthSaveError} onClose={() => setSettingsOpen(false)}
                editDefaultModel={isDesktopRuntime()} onProvidersCommitted={app.invalidateDirectory} />
            </DialogContent>
          </Dialog>
        </ResizablePanelGroup>
          <footer className="statusbar">
            <Button variant="ghost" size="sm" className="icon statusbar-button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Show sidebar" : "Hide sidebar"} aria-expanded={!collapsed} aria-controls="workspace-navigation" onClick={() => setCollapsed(value => !value)}>
              <PanelLeftClose size={14} aria-hidden="true" />
            </Button>
            <span className="statusbar-sep" aria-hidden="true" />
            <span>LazyGoal</span>
            <span className="statusbar-spacer" />
            <span className="statusbar-count">{`${goals.length} ${goals.length === 1 ? "goal" : "goals"}`}</span>
            <Button variant="ghost" size="sm" className="icon statusbar-button" aria-label="Goal information" title={app.isCurrentGoalSelected ? "Goal information" : "Select a goal to inspect it"} disabled={!app.isCurrentGoalSelected} onClick={() => app.setGoalInfoOpen(true)}>
              <PanelRight size={14} aria-hidden="true" />
            </Button>
          </footer>
        </div>
      </RunControlProvider>
    </GoalSessionProvider>
  );
}

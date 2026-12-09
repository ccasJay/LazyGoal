import { Button } from "./ui/button";
import { Tabs } from "./ui/tabs";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronRight, GitBranch, Network, Files, PanelLeftClose, PanelLeftOpen, PanelRight, Search, Settings, SquarePen, X } from "lucide-react";
import { browserApi } from "../api";
import { isDesktopRuntime, readConnection, readSelectedWorkspaceId } from "../api-connection";
import markOnLight from "../assets/lazygoal/mark-on-light.svg?no-inline";
import logoOnLight from "../assets/lazygoal/logo-on-light.svg?no-inline";
import { GoalSessionProvider } from "../context/GoalSessionContext";
import { RunControlProvider } from "../context/RunControlContext";
import type { createFollowUpDrafts } from "../follow-up-drafts";
import { useGoalBoardApp } from "../hooks/useGoalBoardApp";
import { goalDisplayTitle, statusClass, statusFromRun, type SessionTab } from "../types";
import {
  decodeWorkspacePreferences,
  encodeWorkspacePreferences,
  readWorkspaceCookie,
  restoreNotice,
  planWorkspaceRestore,
  workspacePreferenceCookieName,
} from "../workspace-preferences";
import { FilesContext, type FilesScope } from "../files/files-context";
import { FilesLayout } from "../files/FilesLayout";
import type { FileTarget } from "../files/files-state";
import { GoalSession } from "./GoalSession";
import { GOAL_INFORMATION_PANEL_ID, type GoalInformationSurface } from "./GoalInformationLayout";
import { canDockGoalInformation, DEFAULT_GOAL_INFORMATION } from "../goal-information-layout";
import { ArchitecturePage } from "../archviewer";
import { ProjectOverview } from "./ProjectOverview";
import { GoalSearch } from "./GoalSearch";
import { SessionStatus, SessionViewTabs } from "./SessionToolbar";
import { ModelPicker } from "./ModelPicker";
import { SettingsPage } from "./SettingsPage";
import { SessionBoundary } from "./error-boundary";
import { WorkspaceContext } from "./WorkspaceContext";
import { selectWorkspaceHeader } from "../workspace-header";
import { Sheet, SheetContent, SheetTitle } from "./ui/sheet";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { ResizablePanelGroup, ResizablePanel } from "./ui/resizable";
import { ProjectList } from "./ProjectList";
import { ResizableSidebar } from "./ResizableSidebar";
import { openRegisteredProject } from "../desktop-projects";
import { describeProjectFailure, folderSetupAction, selectGoalScopeBlock } from "../desktop-project-presentation";
import { refreshProjectRegistry, useProjectRegistry } from "../hooks/useProjectRegistry";
import { resolveWorkspaceView, viewAfterGoalSelected, type WorkspaceView } from "../workspace-view";
import { PROJECT_INTENT_EVENT, takeProjectIntent, type ProjectIntent } from "../desktop-selection";
import { Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbPage, BreadcrumbSeparator } from "./ui/breadcrumb";

/**
 * 当前项目的工作台外壳。
 *
 * @remarks
 * 主内容区在项目概览、会话与架构三个显式视图之间切换：项目概览是默认视图，打开架构不会
 * 清除当前 Goal 的选择，删除了 Goal 或关闭草稿后回落到项目概览。项目登记表由
 * {@link useProjectRegistry} 读取，项目名称与目录展示都来自该结果。切换项目会重建本组件，
 * 因此会话流、指标轮询与界面状态按项目重新建立。
 */
export function WorkspaceShell({ followUpDrafts }: {
  /** 跨项目、跨视图保留但不持久化到磁盘的跟进草稿。 */
  followUpDrafts: ReturnType<typeof createFollowUpDrafts>;
}) {
  const registry = useProjectRegistry();
  const [view, setView] = useState<WorkspaceView>("project");
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 760px)").matches);
  // 宽屏侧栏是持久布局；窄窗抽屉是临时模态，不能由一次迟到的偏好读取重新打开。
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [drawerCollapsed, setDrawerCollapsed] = useState(true);
  const collapsed = mobile ? drawerCollapsed : desktopCollapsed;
  const setCollapsed = mobile ? setDrawerCollapsed : setDesktopCollapsed;
  useEffect(() => {
    const media = window.matchMedia("(max-width: 760px)");
    const update = () => { setMobile(media.matches); setDrawerCollapsed(true); };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [searchMode, setSearchMode] = useState<"all" | "archived" | null>(null);
  const pendingDrawerSearch = useRef<"all" | "archived" | null>(null);
  const [drawerDestination, setDrawerDestination] = useState<Exclude<ProjectIntent, { kind: "folders" }> | null>(null);
  const [retryingDrawerGoal, setRetryingDrawerGoal] = useState<string | null>(null);
  const searchReturnTarget = useRef<HTMLElement | null>(null);
  const searchOpen = searchMode !== null;
  const [searchShortcut, setSearchShortcut] = useState("Ctrl K");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activityWidth, setActivityWidth] = useState<"standard" | "wide">("standard");
  const [goalInformation, setGoalInformation] = useState(DEFAULT_GOAL_INFORMATION);
  const [widthSaveError, setWidthSaveError] = useState<string | undefined>();
  const [preferenceNotice, setPreferenceNotice] = useState<string | undefined>();
  const [restoredFor, setRestoredFor] = useState<string | null>(null);
  const explicitNavigation = useRef(false);
  const pendingSavedGoal = useRef<string | null>(null);
  const [goalOpening, setGoalOpening] = useState<{ id: string; source: "user" | "restore" } | null>(null);
  const openingGoal = goalOpening?.id ?? null;
  const recordNavigation = (goalId: string | null = null) => {
    explicitNavigation.current = true;
    pendingSavedGoal.current = null;
    setGoalOpening(goalId === null ? null : { id: goalId, source: "user" });
    setDrawerDestination(null);
  };
  const settingsButton = useRef<HTMLButtonElement>(null);
  const sidebarToggle = useRef<HTMLButtonElement>(null);
  const selectedProjectId = readSelectedWorkspaceId();
  const currentProject = registry.projects?.find(project => project.projectId === selectedProjectId) ?? null;
  const app = useGoalBoardApp(!isDesktopRuntime() || currentProject?.state === "opened");
  const { refreshGoals } = app;
  useEffect(() => {
    // 打开搜索时读取一份当前项目摘要，捕获未选中 Goal 的恢复或中断。不轮询或逐条读详情。
    if (searchMode === "all") void refreshGoals();
  }, [searchMode, refreshGoals]);
  const setup = currentProject === null ? null : folderSetupAction(currentProject);
  const folderSetupButton = useRef<HTMLButtonElement>(null);
  const [focusFolderSetup, setFocusFolderSetup] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const settingsReturnTarget = useRef<HTMLElement | null>(null);
  const { session, sessionTab, setSessionTab, setTrajectoryTarget } = app.sessionContextValue;
  const visibleSessionTab = app.draftSessionOpen || (sessionTab === "Plan" && session?.goalPlan === undefined)
    ? "Activity" : sessionTab;
  const conversationAvailable = app.sessionVisible;
  const architectureAvailable = app.activeGoal !== undefined;
  const activeView = resolveWorkspaceView(view, {
    conversation: conversationAvailable,
    architecture: architectureAvailable,
  });
  const scopeBlock = currentProject === null ? undefined : selectGoalScopeBlock({
    project: currentProject,
    ...(app.activeGoal?.execution?.workspace === undefined ? {} : { workspace: app.activeGoal.execution.workspace }),
  });

  useEffect(() => {
    if (focusFolderSetup && activeView === "project" && currentProject !== null) {
      folderSetupButton.current?.focus();
      setFocusFolderSetup(false);
    }
  }, [focusFolderSetup, activeView, currentProject]);

  const changeActivityWidth = (width: "standard" | "wide") => {
    setActivityWidth(width);
  };

  const openGoalSearch = useCallback((mode: "all" | "archived", opener: EventTarget | null) => {
    if (mobile && !collapsed) {
      pendingDrawerSearch.current = mode;
      searchReturnTarget.current = sidebarToggle.current;
      setCollapsed(true);
      return;
    }
    searchReturnTarget.current = opener instanceof HTMLElement && opener !== document.body ? opener : sidebarToggle.current;
    setSearchMode(mode);
  }, [mobile, collapsed]);

  const onDrawerCloseAutoFocus = (event: Event) => {
    event.preventDefault();
    const pending = pendingDrawerSearch.current;
    pendingDrawerSearch.current = null;
    if (pending === null) sidebarToggle.current?.focus();
    else setSearchMode(pending);
  };

  const restoreSearchFocus = () => {
    const target = searchReturnTarget.current;
    if (target?.isConnected && target.getClientRects().length > 0) target.focus();
    if (document.activeElement !== target) sidebarToggle.current?.focus();
  };

  useEffect(() => {
    setSearchShortcut(/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K");
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "k") return;
      if (document.querySelector('[role="dialog"]:not(.workspace-sidebar-dialog)') && !searchOpen) return;
      event.preventDefault();
      if (searchOpen) setSearchMode(null);
      else openGoalSearch("all", document.activeElement);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen, openGoalSearch]);
  const context = app.workspaceContext;
  const workspaceHeader = selectWorkspaceHeader({
    desktop: isDesktopRuntime(), project: currentProject, draft: app.draftSessionOpen,
    recorded: session?.execution?.workspace ?? app.activeGoal?.execution?.workspace,
    context, error: app.sessionContextValue.workspaceContextError,
  });
  const workspaceRoot = context?.workspaceRoot;
  useEffect(() => {
    if (workspaceRoot === undefined || restoredFor === workspaceRoot) return;
    const decoded = decodeWorkspacePreferences(readWorkspaceCookie(workspacePreferenceCookieName(workspaceRoot)));
    const plan = planWorkspaceRestore(decoded, app.goalsLoaded ? app.goals : undefined, explicitNavigation.current);
    setRestoredFor(workspaceRoot);
    setGoalInformation(decoded.kind === "valid" ? decoded.value.goalInformation ?? DEFAULT_GOAL_INFORMATION : DEFAULT_GOAL_INFORMATION);
    if (plan.kind === "defaulted") {
      setPreferenceNotice(plan.notice);
      return;
    }
    setDesktopCollapsed(plan.desktopCollapsed);
    setActivityWidth(plan.activityWidth);
    if (plan.session === null) return;
    if (plan.session.goalId !== null) {
      pendingSavedGoal.current = plan.session.goalId;
      setGoalOpening({ id: plan.session.goalId, source: "restore" });
      app.selectGoal(plan.session.goalId);
      setView("conversation");
    }
    app.sessionContextValue.setSessionTab(plan.session.tab);
  }, [workspaceRoot, restoredFor, app.goalsLoaded, app.goals, app.selectGoal, app.sessionContextValue]);

  useLayoutEffect(() => {
    // 挂载时消费的意图来自另一次项目切换，按新项目的默认视图进入会话；同一挂载内的事件来自
    // 当前侧栏，沿用架构视图保持规则，使切换 Goal 不离开 Architecture。
    const consume = (initial: boolean) => () => {
      const intent = selectedProjectId === null ? null : takeProjectIntent(selectedProjectId);
      if (intent === null) return;
      // 在新项目首帧前接手意图；之后到达的工作区身份不能把它换成上次的 Goal。
      recordNavigation(intent.kind === "goal" ? intent.goalId : null);
      if (intent.kind === "folders") {
        setView("project");
        setFocusFolderSetup(true);
        if (window.matchMedia("(max-width: 760px)").matches) setDrawerCollapsed(true);
        return;
      }
      if (window.matchMedia("(max-width: 760px)").matches) setDrawerDestination(intent);
      if (intent.kind === "draft") {
        app.openNewGoalDraft();
        setView("conversation");
        return;
      }
      app.selectGoal(intent.goalId);
      setView(current => initial ? "conversation" : viewAfterGoalSelected(current));
    };
    const initial = consume(true);
    const onIntent = consume(false);
    initial();
    window.addEventListener(PROJECT_INTENT_EVENT, onIntent);
    return () => window.removeEventListener(PROJECT_INTENT_EVENT, onIntent);
  }, []);

  useEffect(() => {
    if (drawerDestination === null) return;
    if (!mobile) { setDrawerDestination(null); return; }
    // 只有目标已展示才关闭：项目展开、请求失败、上一条 Goal 的迟到响应都不是成功导航。
    const ready = drawerDestination.kind === "draft"
      ? app.draftSessionOpen && activeView === "conversation"
      : activeView !== "project" && app.activeGoal?.goalId === drawerDestination.goalId && session?.goalId === drawerDestination.goalId;
    if (!ready) return;
    setDrawerDestination(null);
    setCollapsed(true);
    // 同一工作区由 Sheet 的 onCloseAutoFocus 归还焦点；跨项目重挂载后 Sheet 可能本来就是关闭的。
    if (collapsed) sidebarToggle.current?.focus({ preventScroll: true });
  }, [drawerDestination, mobile, activeView, app.activeGoal?.goalId, app.draftSessionOpen, session?.goalId, collapsed]);

  useEffect(() => {
    if (openingGoal !== null && app.activeGoal?.goalId === openingGoal) setGoalOpening(null);
    if (pendingSavedGoal.current === null || !app.goalsLoaded) return;
    if (!app.goals.some(goal => goal.goalId === pendingSavedGoal.current && !goal.archived)) {
      app.closeSession();
      setGoalOpening(null);
      setPreferenceNotice(restoreNotice({ kind: "defaulted", reason: "goal-unavailable" }));
    }
    pendingSavedGoal.current = null;
  }, [openingGoal, app.activeGoal?.goalId, app.goalsLoaded, app.goals, app.closeSession]);

  useEffect(() => {
    // 只有本次身份恢复后的渲染才可写入，避免用首次挂载的空选择覆盖旧偏好。
    if (workspaceRoot === undefined || restoredFor !== workspaceRoot) return;
    const layout = {
      sidebarCollapsed: desktopCollapsed,
      activityWidth,
      goalInformation,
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
  }, [workspaceRoot, restoredFor, desktopCollapsed, activityWidth, goalInformation, app.selectedGoalId, app.sessionContextValue.sessionTab]);
  const workspaceName = currentProject?.name ?? "Project";
  const goals = app.goals.filter(goal => !goal.archived);
  const opening = openingGoal !== null && view !== "project" && app.activeGoal?.goalId !== openingGoal;
  const openingError = !opening ? null : registry.error ?? app.goalsError
    ?? (app.goalsLoaded ? "This Goal is no longer in the project list." : null);
  const sessionVisible = !opening && conversationAvailable && activeView === "conversation";
  const filesScope: FilesScope | null = sessionVisible && selectedProjectId && app.activeGoal && !app.draftSessionOpen
    ? { projectId: selectedProjectId, goalId: app.activeGoal.goalId, hostEpoch: readConnection()?.hostEpoch ?? "",
        root: app.activeGoal.execution?.workspace?.root } : null;
  const filesScopeKey = filesScope && JSON.stringify([filesScope.hostEpoch, filesScope.projectId, filesScope.goalId, filesScope.root]);
  const [files, setFiles] = useState<{ scopeKey: string; target: FileTarget } | null>(null);
  const fileTarget = files !== null && files.scopeKey === filesScopeKey ? files.target : null;
  const contentRef = useRef<HTMLDivElement>(null);
  const [contentSize, setContentSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    // 观测外层可用空间，而不是会因打开详情而缩小的会话分栏。
    const measure = () => {
      const width = content.clientWidth, height = content.clientHeight;
      setContentSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);
  const informationScope = sessionVisible && app.isCurrentGoalSelected && !app.draftSessionOpen && session
    ? JSON.stringify([session.goalId, visibleSessionTab, fileTarget !== null]) : null;
  const canUseInformationDock = isDesktopRuntime() && workspaceRoot !== undefined && restoredFor === workspaceRoot
    && canDockGoalInformation(contentSize.width, contentSize.height, fileTarget === null && visibleSessionTab === "Activity");
  const [informationSheetScope, setInformationSheetScope] = useState<string | null>(null);
  const informationOpen = informationScope !== null && (canUseInformationDock ? goalInformation.open : informationSheetScope === informationScope);
  const informationButton = useRef<HTMLButtonElement>(null);
  const informationOpener = useRef<HTMLButtonElement | null>(null);
  const { setGoalInfoOpen } = app;
  useLayoutEffect(() => {
    if (informationSheetScope !== null && (canUseInformationDock || informationSheetScope !== informationScope)) {
      setInformationSheetScope(null);
    }
    setGoalInfoOpen(informationOpen);
  }, [canUseInformationDock, informationOpen, informationScope, informationSheetScope, setGoalInfoOpen]);

  function closeGoalInformation() {
    if (canUseInformationDock) setGoalInformation(previous => ({ ...previous, open: false }));
    else setInformationSheetScope(null);
    const opener = informationOpener.current;
    const previousFocus = document.activeElement;
    requestAnimationFrame(() => {
      // 不抢回已被另一操作或确认框接管的焦点。
      if (document.activeElement !== document.body && document.activeElement !== previousFocus) return;
      if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) return;
      const target = opener?.isConnected && !opener.disabled ? opener : informationButton.current;
      if (target && !target.disabled) target.focus({ preventScroll: true });
    });
  }

  function toggleGoalInformation(opener: HTMLButtonElement, moveFocus: boolean) {
    if (informationScope === null) return;
    informationOpener.current = opener;
    if (informationOpen) { closeGoalInformation(); return; }
    if (canUseInformationDock) {
      setGoalInformation(previous => ({ ...previous, open: true }));
      if (moveFocus) requestAnimationFrame(() => {
        if (document.activeElement === opener) document.getElementById(GOAL_INFORMATION_PANEL_ID)?.focus({ preventScroll: true });
      });
    } else setInformationSheetScope(informationScope);
  }

  const informationSurface: GoalInformationSurface = {
    mode: informationOpen ? canUseInformationDock ? "dock" : "sheet" : null,
    workspaceWidth: contentSize.width,
    preferredWidth: goalInformation.width,
    onResize: width => setGoalInformation(previous => previous.width === width ? previous : { ...previous, width }),
    onClose: closeGoalInformation,
  };
  const informationButtonState = {
    "aria-expanded": informationOpen,
    "aria-controls": informationOpen ? GOAL_INFORMATION_PANEL_ID : undefined,
    "aria-haspopup": informationScope !== null && !canUseInformationDock ? "dialog" as const : undefined,
  };
  const filesButton = useRef<HTMLButtonElement>(null);
  const filesReturn = useRef<HTMLElement | null>(null);
  const readingAnchor = useRef<{ element?: HTMLElement; offset: number; scrollTop: number } | null>(null);
  useLayoutEffect(() => { setFiles(null); readingAnchor.current = null; }, [filesScopeKey]);
  const openFiles = (target: FileTarget, trigger: HTMLElement) => {
    if (filesScopeKey === null) return;
    if (fileTarget === null) {
      filesReturn.current = trigger;
      const timeline = document.querySelector<HTMLElement>(".goal-files-chat .timeline");
      if (timeline && !app.sessionContextValue.follow) {
        const top = timeline.getBoundingClientRect().top;
        const element = Array.from(timeline.querySelectorAll<HTMLElement>("[data-item-id]"))
          .find(item => item.getBoundingClientRect().bottom > top);
        readingAnchor.current = { element, offset: (element?.getBoundingClientRect().top ?? top) - top, scrollTop: timeline.scrollTop };
      }
    }
    setFiles({ scopeKey: filesScopeKey, target });
  };
  const closeFiles = () => {
    setFiles(null);
    const trigger = filesReturn.current;
    const anchor = readingAnchor.current;
    readingAnchor.current = null;
    requestAnimationFrame(() => {
      const timeline = document.querySelector<HTMLElement>(".goal-files-chat .timeline");
      if (anchor && timeline && !app.sessionContextValue.follow) {
        if (anchor.element?.isConnected) timeline.scrollTop += anchor.element.getBoundingClientRect().top - timeline.getBoundingClientRect().top - anchor.offset;
        else timeline.scrollTop = anchor.scrollTop;
      }
      (trigger?.isConnected && trigger.getClientRects().length ? trigger : filesButton.current)?.focus({ preventScroll: true });
    });
  };
  // 已知宽屏会话目的地沿用会话顶栏，列表到达时无需从概览高度跳到会话高度。
  const sessionHeader = sessionVisible || (!mobile && opening && goalOpening?.source === "user"
    && view === "conversation" && openingError === null);
  const retryGoalList = async () => { if (registry.error) registry.refresh(); else await refreshGoals(); };
  const openArchitecture = () => {
    setSettingsOpen(false);
    setView("architecture");
    if (mobile) setCollapsed(true);
  };
  const openOverview = () => {
    recordNavigation();
    setSettingsOpen(false);
    setView("project");
    if (mobile) setCollapsed(true);
  };
  const selectGoal = (goalId: string) => {
    recordNavigation(goalId);
    setSettingsOpen(false);
    app.selectGoal(goalId);
    setView(viewAfterGoalSelected(activeView));
    if (mobile) setCollapsed(true);
  };
  const startNewGoal = async () => {
    setSettingsOpen(false);
    if (isDesktopRuntime() && currentProject === null) return;
    recordNavigation();
    setOpenError(null);
    if (setup !== null) {
      openOverview();
      setFocusFolderSetup(true);
      return;
    }
    if (currentProject !== null && currentProject.state !== "opened") {
      try {
        await openRegisteredProject(currentProject.projectId);
      } catch (cause) {
        setOpenError(describeProjectFailure(cause));
        openOverview();
        refreshProjectRegistry();
        return;
      }
      refreshProjectRegistry();
    }
    app.openNewGoalDraft();
    setView("conversation");
    if (mobile) setCollapsed(true);
  };

  const failedDrawerGoal = mobile && !collapsed && drawerDestination?.kind === "goal"
    && drawerDestination.goalId === app.selectedGoalId && (openingError || app.sessionContextValue.sessionError)
    ? drawerDestination.goalId : null;
  const retryDrawerGoal = async (goalId: string) => {
    if (retryingDrawerGoal === goalId) return;
    setRetryingDrawerGoal(goalId);
    try {
      if (openingError) await retryGoalList();
      else await app.sessionContextValue.refreshSelectedSession();
    } finally { setRetryingDrawerGoal(previous => previous === goalId ? null : previous); }
  };
  const navigation = (
    <div className="workspace-sidebar-content" id="workspace-navigation">
            <div className="workspace-brand-row">
              <Button variant="ghost" size="sm" className="sidebar-brand" aria-label="Open project overview" onClick={openOverview}>
                <picture className="brand-logo"><source media="(max-width: 760px)" srcSet={markOnLight} /><img className="sidebar-full-logo" src={logoOnLight} alt="LazyGoal" width={124} height={30} /></picture>
              </Button>
              <Button variant="ghost" size="sm" className="icon workspace-mobile-close" aria-label="Close sidebar" data-modal-autofocus onClick={() => setCollapsed(true)}><X size={17} /></Button>
            </div>
            <Button variant="ghost" className="workspace-project-name" title={currentProject?.name ?? "Current project"} aria-label={`Open project overview for ${workspaceName}`} onClick={openOverview}>
              <span className="project-symbol">{workspaceName[0]?.toUpperCase()}</span>
              <span className="project-name-text sidebar-label">{workspaceName}</span>
            </Button>
            <div className="workspace-quick-actions">
              <Button variant="ghost" size="sm" className="workspace-search" title={`Search project goals (${searchShortcut})`} aria-label="Search project goals" aria-haspopup="dialog" aria-expanded={searchOpen} aria-keyshortcuts="Meta+K Control+K" onClick={event => openGoalSearch("all", event.currentTarget)}>
                <Search size={16} /><span className="sidebar-label">Search project goals</span><kbd className="sidebar-label">{searchShortcut}</kbd>
              </Button>
              <Button variant="ghost" size="sm" className="workspace-new-goal primary" aria-current={!settingsOpen && app.draftSessionOpen ? "page" : undefined} aria-label={setup ? "Set up project folders" : "New goal"} title={setup ?? "New goal"} onClick={() => void startNewGoal()} disabled={!browserApi.hasAccessToken || (isDesktopRuntime() && currentProject === null)}>
                <SquarePen size={16} /><span className="sidebar-label">{setup ? "Set up project folders" : "New goal"}</span>
              </Button>
            </div>
            {failedDrawerGoal !== null && <div className="mx-2 mb-2 space-y-1 rounded-md border border-destructive/40 p-2 text-xs">
              <p role="alert">Could not open this Goal. {openingError ?? app.sessionContextValue.sessionError}</p>
              <Button variant="outline" size="sm" type="button" disabled={retryingDrawerGoal === failedDrawerGoal}
                onClick={() => void retryDrawerGoal(failedDrawerGoal)}>
                {retryingDrawerGoal === failedDrawerGoal ? "Retrying…" : openingError ? "Reload goals" : "Reload session"}
              </Button>
            </div>}
            {isDesktopRuntime()
              ? <ProjectList
                  selectedProjectId={selectedProjectId}
                  projects={registry.projects}
                  registryError={registry.error}
                  onRefreshRegistry={registry.refresh}
                  currentView={opening ? "conversation" : activeView}
                  selectedGoals={app.goalsLoaded ? app.goals : undefined}
                  selectedGoalId={app.selectedGoalId}
                />
              : <div className="workspace-projects">
                <span className="sidebar-section-toggle" aria-hidden="true"><ChevronRight size={12} /><span>Goals</span></span>
                <nav className="workspace-recent" aria-label="Recent goals">
                  {goals.slice(0, 8).map(goal => <Button variant="ghost" size="sm" key={goal.goalId} aria-current={!settingsOpen && app.selectedGoalId === goal.goalId ? "page" : undefined} title={goal.intent} onClick={() => selectGoal(goal.goalId)}>
                    <span className={`status-dot ${statusClass(statusFromRun(goal.runStatus, goal.execution?.state))}`} /><span className="recent-title">{goalDisplayTitle(goal)}</span>
                  </Button>)}
                  {goals.length === 0 && <p className="sidebar-empty">{app.goalsLoaded ? "No recent goals yet." : app.goalsError ?? "Loading goals…"}</p>}
                </nav>
              </div>}
            <footer className="workspace-sidebar-footer">
              <Button variant="ghost" size="sm" ref={settingsButton} className="workspace-settings" aria-current={settingsOpen ? "page" : undefined} onClick={() => { settingsReturnTarget.current = null; setSettingsOpen(true); if (mobile) setCollapsed(true); }}>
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
        <ResizablePanelGroup direction="horizontal" style={{ flex: 1, minHeight: 0 }} className={`workspace-shell ${collapsed ? "is-collapsed" : ""}`} data-activity-width={activityWidth}>
          {mobile ? <Sheet open={!collapsed} onOpenChange={open => setCollapsed(!open)}><SheetContent showCloseButton={false} side="left" className="workspace-sidebar workspace-sidebar-dialog" aria-describedby={undefined} onCloseAutoFocus={onDrawerCloseAutoFocus}><SheetTitle className="sr-only">Workspace navigation</SheetTitle>{navigation}</SheetContent></Sheet> : <ResizableSidebar hidden={collapsed}>{navigation}</ResizableSidebar>}
          <ResizablePanel minSize={30} className="min-w-0">
          <main className="workspace-main">
            {preferenceNotice !== undefined && (
              <div className="state-stale" role="status">
                {preferenceNotice}
                <Button variant="ghost" size="sm" type="button" onClick={() => setPreferenceNotice(undefined)}>Dismiss</Button>
              </div>
            )}
            <div className="workspace-canvas">
              <Tabs className="main project-view" value={visibleSessionTab} onValueChange={value => {
                if (fileTarget) setFiles(null);
                setTrajectoryTarget(null);
                setSessionTab(value as SessionTab);
              }}>
                <header className={`topbar${sessionHeader ? " session-topbar" : ""}`}>
                  <div className="topbar-identity">
                    <Button variant="ghost" size="sm" ref={sidebarToggle} className="icon workspace-toggle" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Show sidebar" : "Hide sidebar"} aria-expanded={!collapsed} aria-controls="workspace-navigation" onClick={() => setCollapsed(value => !value)}>
                      {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
                    </Button>
                    <Breadcrumb className="breadcrumb"><BreadcrumbList>
                      <BreadcrumbItem><Button variant="ghost" size="sm" className="breadcrumb-project" onClick={openOverview}>{workspaceName}</Button></BreadcrumbItem>
                      {(opening || activeView !== "project") && <><BreadcrumbSeparator /><BreadcrumbItem>
                        <BreadcrumbPage className="breadcrumb-current truncate" title={app.activeGoal?.intent}>
                          {opening ? (openingError ? "Goal unavailable" : "Opening Goal…") : app.activeGoal ? goalDisplayTitle(app.activeGoal) : "New goal"}
                        </BreadcrumbPage>
                      </BreadcrumbItem></>}
                    </BreadcrumbList></Breadcrumb>
                    {sessionVisible && <SessionViewTabs />}
                  </div>
                  <div className="header-actions">
                    {!settingsOpen && filesScope && <Button ref={filesButton} variant="ghost" size="sm" className="files-toggle" type="button"
                      aria-label="Files" title="Files" aria-pressed={fileTarget !== null}
                      onClick={event => fileTarget ? closeFiles() : openFiles({ kind: "browse" }, event.currentTarget)}>
                      <Files size={16} aria-hidden="true" /><span>Files</span>
                    </Button>}
                    {!settingsOpen && sessionVisible && <SessionStatus />}
                    {!settingsOpen && sessionVisible && <>
                      <WorkspaceContext location={workspaceHeader} />
                      <div className="workspace-context-compact">
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="sm" className="icon" aria-label="Execution workspace" title="Execution workspace">
                              <GitBranch size={16} aria-hidden="true" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent align="end" className="workspace-context-details">
                            <WorkspaceContext location={workspaceHeader} />
                          </PopoverContent>
                        </Popover>
                      </div>
                    </>}
                    {!settingsOpen && informationScope !== null && <Button variant="ghost" size="sm" className="icon goal-info-toggle" type="button"
                      aria-label="Goal information and permissions" title="Goal information and permissions" {...informationButtonState}
                      onClick={event => toggleGoalInformation(event.currentTarget, event.detail === 0)}><PanelRight size={17} aria-hidden="true" /></Button>}
                    {!settingsOpen && architectureAvailable && (
                      <div className="topbar-view-switch" role="group" aria-label="Goal view">
                        <Button variant="ghost" size="sm" aria-pressed={activeView === "conversation"} onClick={() => { setSettingsOpen(false); setView("conversation"); }}>Conversation</Button>
                        <Button variant="ghost" size="sm" aria-pressed={activeView === "architecture"} onClick={openArchitecture}><Network size={14} aria-hidden="true" />Architecture</Button>
                      </div>
                    )}
                  </div>
                </header>
                <div ref={contentRef} className={`content${sessionVisible ? " session-open" : ""}`}>
                  <SessionBoundary label="Workspace and session content" onReload={() => window.location.reload()}>
                  {sessionVisible && app.manageError && <div className="manage-error-overlay" role="alert">{app.manageError}<Button variant="ghost" size="sm" onClick={app.onClearManageError}>Dismiss</Button></div>}
                  {opening && <section className="session"><div className="ui-empty session-empty" role={openingError ? "alert" : "status"}>
                    {openingError ? <><p>{openingError}</p>
                      <Button variant="ghost" size="sm" onClick={retryGoalList}>Reload goals</Button>
                      <Button variant="ghost" size="sm" onClick={() => { app.closeSession(); openOverview(); }}>Project overview</Button></>
                      : <><span className="loading-mark" /><p>Opening the selected Goal…</p></>}
                  </div></section>}
                  {!opening && activeView === "project" && openError && <p className="project-overview-error" role="alert">{openError}</p>}
                  {!opening && activeView === "project" && (
                    <ProjectOverview
                      folderSetupButton={folderSetupButton}
                      project={currentProject}
                      goals={app.goals}
                      goalsError={app.goalsError}
                      goalsLoading={currentProject?.state === "opened" && !app.goalsLoaded}
                      onRetryGoals={retryGoalList}
                      onSelectGoal={selectGoal}
                      onNewGoal={() => void startNewGoal()}
                      onViewArchivedGoals={() => openGoalSearch("archived", document.activeElement)}
                    />
                  )}
                  {activeView === "architecture" && app.activeGoal !== undefined && selectedProjectId !== null && (
                    <ArchitecturePage
                      projectId={selectedProjectId}
                      goalId={app.activeGoal.goalId}
                      workspace={app.activeGoal.execution?.workspace}
                      onViewConversation={() => setView("conversation")}
                    />
                  )}
                  {sessionVisible && (
                    <Popover open={app.modelPickerTarget !== null} onOpenChange={open => { if (!open) app.setModelPickerTarget(null); }}>
                      <FilesContext.Provider value={filesScope ? { scope: filesScope, open: openFiles, watermarks: app.sessionContextValue.activityPage?.window ?? [] } : null}>
                      <FilesLayout target={fileTarget} scope={filesScope} onClose={closeFiles}>
                      <GoalSession activeGoal={app.activeGoal} goals={app.goals} workspaceRoot={workspaceRoot} draftText={app.draftText} onDraftTextChange={app.setDraftText}
                        onSelectGoal={selectGoal} onViewArchitecture={openArchitecture} onChangeArchive={app.onChangeArchive} renderPermissionControl={app.renderPermissionControl}
                        onRevokeExemption={app.revokeExemption} onDeleteGoal={app.onDeleteGoal} manageBusyId={app.manageBusyId}
                        visibleTab={visibleSessionTab} informationSurface={informationSurface}
                        projectId={selectedProjectId ?? ""} followUpDrafts={followUpDrafts}
                        onOpenProviderSettings={input => { settingsReturnTarget.current = input; setSettingsOpen(true); }}
                        scopeBlock={scopeBlock} onManageFolders={openOverview}
                        onReopenProject={currentProject === null ? undefined : async () => {
                          try { await openRegisteredProject(currentProject.projectId); }
                          catch (cause) { throw new Error(describeProjectFailure(cause)); }
                          finally { refreshProjectRegistry(); }
                        }}
                        onReconnectLive={app.reconnectLive} />
                      </FilesLayout>
                      </FilesContext.Provider>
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
              </Tabs>
            </div>
          </main>
          </ResizablePanel>
          {searchOpen && <GoalSearch onRestoreFocus={restoreSearchFocus} archivedOnly={searchMode === "archived"} goals={app.goals} unreadableCount={app.unreadableCount} error={app.goalsError} onRetry={app.refreshGoals} onSelect={selectGoal} onClose={() => setSearchMode(null)} />}
          <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
            <DialogContent className="settings-dialog" aria-describedby={undefined} onCloseAutoFocus={event => { event.preventDefault(); (settingsReturnTarget.current ?? settingsButton.current ?? sidebarToggle.current)?.focus(); }}>
              <DialogTitle className="settings-dialog-title">Settings</DialogTitle>
              <SettingsPage activityWidth={activityWidth} onActivityWidthChange={changeActivityWidth}
                widthSaveError={widthSaveError} onClose={() => setSettingsOpen(false)}
                onProvidersCommitted={app.invalidateDirectory} />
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
            <span className="statusbar-count">{app.goalsLoaded ? `${goals.length} ${goals.length === 1 ? "goal" : "goals"}` : ""}</span>
            <Button ref={informationButton} variant="ghost" size="sm" className="icon statusbar-button goal-info-toggle" type="button"
              aria-label="Goal information" title={informationScope !== null ? "Goal information" : "Open a Goal conversation to see its information"}
              disabled={informationScope === null || settingsOpen} {...informationButtonState} onClick={event => toggleGoalInformation(event.currentTarget, event.detail === 0)}>
              <PanelRight size={14} aria-hidden="true" />
            </Button>
          </footer>
        </div>
      </RunControlProvider>
    </GoalSessionProvider>
  );
}

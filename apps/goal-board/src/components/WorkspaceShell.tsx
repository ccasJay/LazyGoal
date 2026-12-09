import { Button } from "./ui/button";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Activity, AlertCircle, ChevronRight, Code2, FolderTree, GitBranch, Info, ListChecks, ListTree, MessageSquare, Network, PanelLeft, Search, Settings, SquarePen, Wifi, WifiOff, X } from "lucide-react";
import { browserApi } from "../api";
import { isDesktopRuntime, readConnection, readSelectedWorkspaceId } from "../api-connection";
import markOnDark from "../assets/lazygoal/mark-on-dark.svg?no-inline";
import logoOnDark from "../assets/lazygoal/logo-on-dark.svg?no-inline";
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
import { DockButton, DockSideResize, DockSplit, dockSplitStyle } from "./DockChrome";
import { TooltipProvider } from "./ui/tooltip";
import { DEFAULT_DOCK, dockAppearance, setDockPanel, type DockPanel } from "../dock-layout";
import { selectWaitingArea } from "../session-waiting";
import { selectConnectionPresentation } from "../connection-presentation";
import "../docked-workbench.css";
import type { createDockFileMemory, FileTarget } from "../files/files-state";
import { GoalSession } from "./GoalSession";
import { DEFAULT_GOAL_INFORMATION } from "../goal-information-layout";
import { ArchitecturePage } from "../archviewer";
import { ProjectOverview } from "./ProjectOverview";
import { GoalSearch } from "./GoalSearch";
import { SessionStatus } from "./SessionToolbar";
import { ModelPicker } from "./ModelPicker";
import { SettingsPage } from "./SettingsPage";
import { SessionBoundary } from "./error-boundary";
import { WorkspaceContext } from "./WorkspaceContext";
import { selectWorkspaceHeader } from "../workspace-header";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { ProjectList } from "./ProjectList";
import { openRegisteredProject } from "../desktop-projects";
import { describeProjectFailure, folderSetupAction, selectGoalScopeBlock } from "../desktop-project-presentation";
import { refreshProjectRegistry, useProjectRegistry } from "../hooks/useProjectRegistry";
import { resolveWorkspaceView, viewAfterGoalSelected, type WorkspaceView } from "../workspace-view";
import { PROJECT_INTENT_EVENT, takeProjectIntent, type ProjectIntent } from "../desktop-selection";
const FilesPane = lazy(() => import("../files/FilesPane"));
const FileTreePane = lazy(() => import("../files/FileTreePane"));

/**
 * 当前项目的工作台外壳。
 *
 * @remarks
 * 项目概览是默认视图；当前 Goal 的会话、架构、文件和检查区域在同一工作台中停靠。
 * 关闭区域不会改变 Goal；删除 Goal 或关闭草稿后回落到项目概览。项目登记表由
 * {@link useProjectRegistry} 读取，项目名称与目录展示都来自该结果。切换项目会重建本组件，
 * 因此会话流、指标轮询与界面状态按项目重新建立。
 */
export function WorkspaceShell({ followUpDrafts, dockFileMemory }: {
  /** 跨项目、跨视图保留但不持久化到磁盘的跟进草稿。 */
  followUpDrafts: ReturnType<typeof createFollowUpDrafts>;
  /** 跨项目保留的当前文件位置；按运行根隔离且不含正文。 */
  dockFileMemory: ReturnType<typeof createDockFileMemory>;
}) {
  const registry = useProjectRegistry();
  const [view, setView] = useState<WorkspaceView>("project");
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 879px)").matches);
  // 宽屏侧栏是持久布局；窄窗导航是临时区域，不能由一次迟到的偏好读取重新打开。
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [drawerCollapsed, setDrawerCollapsed] = useState(true);
  const collapsed = mobile ? drawerCollapsed : desktopCollapsed;
  const setCollapsed = mobile ? setDrawerCollapsed : setDesktopCollapsed;
  useEffect(() => {
    const media = window.matchMedia("(max-width: 879px)");
    const update = () => { setMobile(media.matches); setDrawerCollapsed(true); };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [searchMode, setSearchMode] = useState<"all" | "archived" | null>(null);
  const [drawerDestination, setDrawerDestination] = useState<Exclude<ProjectIntent, { kind: "folders" }> | null>(null);
  const [retryingDrawerGoal, setRetryingDrawerGoal] = useState<string | null>(null);
  const searchReturnTarget = useRef<HTMLElement | null>(null);
  const searchOpen = searchMode !== null;
  const [searchShortcut, setSearchShortcut] = useState("Ctrl K");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activityWidth, setActivityWidth] = useState<"standard" | "wide">("standard");
  const [goalInformation, setGoalInformation] = useState(DEFAULT_GOAL_INFORMATION);
  const [dockPreference, setDockPreference] = useState(DEFAULT_DOCK);
  const [focusedDock, setFocusedDock] = useState<DockPanel | null>("chat");
  const touchedDock = useRef(false);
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
  const wideInspection = useRef<SessionTab>("Activity");
  const wasNarrow = useRef(mobile);
  useLayoutEffect(() => {
    if (wasNarrow.current === mobile) return;
    wasNarrow.current = mobile;
    if (!mobile) setSessionTab(wideInspection.current);
  }, [mobile, setSessionTab]);
  function showSessionTab(tab: SessionTab) {
    if (!mobile) wideInspection.current = tab;
    setSessionTab(tab);
  }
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
      setCollapsed(true);
      searchReturnTarget.current = sidebarToggle.current;
    } else searchReturnTarget.current = opener instanceof HTMLElement && opener !== document.body ? opener : sidebarToggle.current;
    setSearchMode(mode);
  }, [mobile, collapsed]);

  const restoreSearchFocus = () => {
    const target = searchReturnTarget.current;
    if (target?.isConnected && target.getClientRects().length > 0) target.focus();
    if (document.activeElement !== target) sidebarToggle.current?.focus();
  };

  useEffect(() => {
    setSearchShortcut(/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K");
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "k") return;
      if (document.querySelector('[role="dialog"]') && !searchOpen) return;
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
  // 一个文件夹可服务不同项目；新的布局状态按已登记 Workspace 身份隔离。
  const preferenceScope = selectedProjectId ? `project:${selectedProjectId}` : workspaceRoot;
  useEffect(() => {
    if (workspaceRoot === undefined || preferenceScope === undefined || restoredFor === preferenceScope) return;
    const decoded = decodeWorkspacePreferences(readWorkspaceCookie(workspacePreferenceCookieName(preferenceScope))
      ?? readWorkspaceCookie(workspacePreferenceCookieName(workspaceRoot)));
    const plan = planWorkspaceRestore(decoded, app.goalsLoaded ? app.goals : undefined, explicitNavigation.current);
    setRestoredFor(preferenceScope);
    setGoalInformation(decoded.kind === "valid" ? decoded.value.goalInformation ?? DEFAULT_GOAL_INFORMATION : DEFAULT_GOAL_INFORMATION);
    if (!touchedDock.current && decoded.kind === "valid") {
      setDockPreference(decoded.value.dock ?? (decoded.value.goalInformation?.open ? setDockPanel(DEFAULT_DOCK, "details", true) : DEFAULT_DOCK));
    }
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
    wideInspection.current = plan.session.tab;
    setSessionTab(plan.session.tab);
    setFocusedDock(plan.session.tab === "Activity" ? "chat" : "inspection");
  }, [workspaceRoot, preferenceScope, restoredFor, app.goalsLoaded, app.goals, app.selectGoal, app.sessionContextValue]);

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
        if (window.matchMedia("(max-width: 879px)").matches) setDrawerCollapsed(true);
        return;
      }
      if (window.matchMedia("(max-width: 879px)").matches) setDrawerDestination(intent);
      if (intent.kind === "draft") {
        app.openNewGoalDraft();
        setDockPreference(previous => setDockPanel(previous, "chat", true));
        setFocusedDock("chat");
        setSessionTab("Activity");
        setView("conversation");
        return;
      }
      app.selectGoal(intent.goalId);
      setTrajectoryTarget(null);
      if (window.matchMedia("(max-width: 879px)").matches) setFocusedDock("chat");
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
    setFocusedDock("chat");
    setCollapsed(true);
    // 项目导航隐藏后，焦点回到持续可见的导航按钮。
    requestAnimationFrame(() => sidebarToggle.current?.focus({ preventScroll: true }));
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
    if (workspaceRoot === undefined || preferenceScope === undefined || restoredFor !== preferenceScope) return;
    const layout = {
      sidebarCollapsed: desktopCollapsed,
      activityWidth,
      goalInformation: { ...goalInformation, open: dockPreference.open.includes("details") },
      dock: dockPreference,
      selectedGoalId: app.selectedGoalId,
      view: mobile ? wideInspection.current : sessionTab,
    };
    try {
      const cookieName = workspacePreferenceCookieName(preferenceScope);
      const encoded = encodeWorkspacePreferences(layout);
      document.cookie = `${cookieName}=${encoded}; path=/; max-age=31536000; samesite=strict`;
      if (readWorkspaceCookie(cookieName) !== encoded) throw new Error("Preference cookie was not saved");
      setWidthSaveError(undefined);
    } catch {
      setWidthSaveError("Could not save this setting. It will reset when the page is reloaded.");
    }
  }, [workspaceRoot, preferenceScope, restoredFor, desktopCollapsed, activityWidth, goalInformation, dockPreference, app.selectedGoalId, sessionTab, mobile]);
  const workspaceName = currentProject?.name ?? "Project";
  const goals = app.goals.filter(goal => !goal.archived);
  const opening = openingGoal !== null && view !== "project" && app.activeGoal?.goalId !== openingGoal;
  const openingError = !opening ? null : registry.error ?? app.goalsError
    ?? (app.goalsLoaded ? "This Goal is no longer in the project list." : null);
  const sessionVisible = !opening && conversationAvailable && activeView !== "project";
  const filesScope: FilesScope | null = sessionVisible && selectedProjectId && app.activeGoal && !app.draftSessionOpen
    && (session === null || session.goalId === app.activeGoal.goalId)
    ? { projectId: selectedProjectId, goalId: app.activeGoal.goalId, hostEpoch: readConnection()?.hostEpoch ?? "",
        root: app.activeGoal.execution?.workspace?.root } : null;
  const filesScopeKey = filesScope && JSON.stringify([filesScope.hostEpoch, filesScope.projectId, filesScope.goalId, filesScope.root]);
  const [files, setFiles] = useState<{ scopeKey: string; target: FileTarget } | null>(null);
  const fileTarget = files !== null && files.scopeKey === filesScopeKey ? files.target :
    filesScopeKey === null ? null : dockFileMemory.read(filesScopeKey) ?? null;
  const contentRef = useRef<HTMLElement>(null);
  const [contentSize, setContentSize] = useState(() => ({ width: window.innerWidth, height: Math.max(0, window.innerHeight - 32) }));
  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    // 只观测包住所有区域的节点，禁止观测打开区域后会缩水的子区。
    const measure = () => {
      const width = content.clientWidth, height = content.clientHeight;
      setContentSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);
  const controlsEnabled = new Set<DockPanel>(["workspace"]);
  if (sessionVisible) controlsEnabled.add("chat");
  if (filesScope) {
    controlsEnabled.add("architecture"); controlsEnabled.add("preview"); controlsEnabled.add("tree");
  }
  if (sessionVisible && !app.draftSessionOpen && app.isCurrentGoalSelected && session) {
    controlsEnabled.add("details"); controlsEnabled.add("inspection");
  }
  const plan = dockAppearance({ ...contentSize, preference: dockPreference, navigator: !collapsed,
    focused: focusedDock, enabled: controlsEnabled, project: !sessionVisible,
    inspection: visibleSessionTab !== "Activity", detailsWidth: goalInformation.width });
  const shown = (panel: DockPanel) => plan.open.has(panel);
  const visibleDetails = shown("details");
  const { setGoalInfoOpen } = app;
  useLayoutEffect(() => { setGoalInfoOpen(visibleDetails); }, [visibleDetails, setGoalInfoOpen]);
  const [detailsTarget, setDetailsTarget] = useState<HTMLDivElement | null>(null);
  const [inspectionTarget, setInspectionTarget] = useState<HTMLDivElement | null>(null);
  const [visitedTree, setVisitedTree] = useState<string | null>(null);
  const [visitedPreview, setVisitedPreview] = useState<string | null>(null);
  const [visitedArchitecture, setVisitedArchitecture] = useState<string | null>(null);
  const treeVisible = shown("tree"), architectureVisible = shown("architecture"), previewVisible = shown("preview");
  useLayoutEffect(() => {
    if (treeVisible && filesScopeKey !== null) setVisitedTree(filesScopeKey);
    if (architectureVisible && filesScopeKey !== null) setVisitedArchitecture(filesScopeKey);
    if (previewVisible && filesScopeKey !== null) setVisitedPreview(filesScopeKey);
  }, [filesScopeKey, treeVisible, architectureVisible, previewVisible]);
  const graphPane = useRef<HTMLElement>(null);
  const chatPane = useRef<HTMLElement>(null);
  const fileRestore = useRef<{ opener: HTMLElement; kind: "chat" | "tree" | "architecture"; graph?: { left: number; top: number }; scope: string } | undefined>(undefined);
  const chatVisible = shown("chat");
  useLayoutEffect(() => {
    if (fileRestore.current?.scope !== filesScopeKey) fileRestore.current = undefined;
  }, [filesScopeKey]);

  function focusDock(panel: DockPanel) {
    return document.querySelector<HTMLButtonElement>(`[data-dock-toggle="${panel}"]`);
  }

  function activateDock(panel: Exclude<DockPanel, "workspace" | "inspection">) {
    if (!mobile) {
      touchedDock.current = true;
      setDockPreference(previous => setDockPanel(previous, panel, true));
    }
    setFocusedDock(panel);
    if (mobile) setCollapsed(true);
    if (panel === "architecture" || panel === "preview") showSessionTab("Activity");
  }

  function closeFiles() {
    const context = fileRestore.current;
    const opener = context?.opener;
    const restoreGraph = fileTarget?.kind === "function" && context?.scope === filesScopeKey;
    if (!mobile) {
      touchedDock.current = true;
      setDockPreference(previous => {
        const closed = setDockPanel(previous, "preview", false);
        return restoreGraph ? setDockPanel(closed, "architecture", true) : closed;
      });
    }
    setFocusedDock(restoreGraph ? "architecture" : context?.kind ?? null);
    if (restoreGraph) showSessionTab("Activity");
    requestAnimationFrame(() => {
      if (restoreGraph && context?.graph) graphPane.current?.querySelector<HTMLElement>(".architecture-canvas")?.scrollTo(context.graph);
      if (opener?.isConnected && opener.getClientRects().length) opener.focus({ preventScroll: true });
      else if (restoreGraph) graphPane.current?.querySelector<HTMLElement>(".architecture-details")?.focus({ preventScroll: true });
      else focusDock("preview")?.focus({ preventScroll: true });
    });
  }

  function toggleDock(panel: Exclude<DockPanel, "workspace" | "inspection">) {
    if (!controlsEnabled.has(panel)) return;
    if (!shown(panel)) { activateDock(panel); return; }
    if (panel === "preview") { closeFiles(); return; }
    if (!mobile) {
      touchedDock.current = true;
      setDockPreference(previous => setDockPanel(previous, panel, false));
    }
    setFocusedDock(null);
  }

  function openFiles(target: FileTarget, trigger: HTMLElement) {
    if (filesScopeKey === null) return;
    if (target.kind === "function" || !shown("preview") || fileRestore.current === undefined) {
      const canvas = target.kind === "function" ? graphPane.current?.querySelector<HTMLElement>(".architecture-canvas") : undefined;
      fileRestore.current = { opener: trigger, scope: filesScopeKey,
        kind: target.kind === "function" ? "architecture" : trigger.closest(".docked-tree") ? "tree" : "chat",
        graph: canvas ? { left: canvas.scrollLeft, top: canvas.scrollTop } : undefined };
    }
    dockFileMemory.remember(filesScopeKey, target);
    setFiles({ scopeKey: filesScopeKey, target });
    activateDock("preview");
  }

  function openInspection(tab: "Plan" | "Trajectory", target?: { runId: string; executionUnitId: string }) {
    if (target) setTrajectoryTarget({ ...target, nonce: Date.now() });
    if (!target && visibleSessionTab === tab && shown("inspection")) {
      showSessionTab("Activity"); setFocusedDock(null); return;
    }
    showSessionTab(tab); setFocusedDock("inspection");
    if (mobile) setCollapsed(true);
    if (target) requestAnimationFrame(() => inspectionTarget?.parentElement?.focus({ preventScroll: true }));
  }

  const waitingGuide = selectWaitingArea(session).guide;
  const runIsActive = sessionVisible && (session?.runStatus === "running" || session?.runStatus === "waiting");
  const stream = selectConnectionPresentation({ connected: app.sessionContextValue.streamConnected,
    synced: app.sessionContextValue.streamSynced, stale: app.sessionContextValue.stateStale,
    ...(app.sessionContextValue.streamRejection === null ? {} : { rejection: app.sessionContextValue.streamRejection }) });
  function revealChatControl(mode: "waiting" | "run" | "connection") {
    activateDock("chat");
    requestAnimationFrame(() => {
      const selector = mode === "waiting" ? "[data-dock-waiting]" : mode === "run" ? "button.stop-run" : ".state-stale button";
      const target = chatPane.current?.querySelector<HTMLElement>(selector);
      const landing = target?.getClientRects().length ? target : chatPane.current?.querySelector<HTMLElement>(".dock-header");
      landing?.scrollIntoView({ block: "nearest" }); landing?.focus({ preventScroll: true });
    });
  }

  const retryGoalList = async () => { if (registry.error) registry.refresh(); else await refreshGoals(); };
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
    setTrajectoryTarget(null);
    if (mobile) { setFocusedDock("chat"); setCollapsed(true); }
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
    activateDock("chat");
    showSessionTab("Activity");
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
            <div className="workspace-brand-row dock-header">
              <Button variant="ghost" size="sm" className="sidebar-brand" aria-label="Open project overview" onClick={openOverview}>
                <picture className="brand-logo dock-brand-day"><source media="(max-width: 879px)" srcSet={markOnLight} /><img className="sidebar-full-logo" src={logoOnLight} alt="" width={124} height={30} /></picture>
                <picture className="brand-logo dock-brand-night"><source media="(max-width: 879px)" srcSet={markOnDark} /><img className="sidebar-full-logo" src={logoOnDark} alt="" width={124} height={30} /></picture>
              </Button>
              <DockButton label="Hide Workspace navigation" className="dock-nav-hide" onClick={() => { setCollapsed(true); requestAnimationFrame(() => sidebarToggle.current?.focus()); }}><X aria-hidden="true" /></DockButton>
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
    </div>
  );

  return (
    <GoalSessionProvider value={app.sessionContextValue}>
      <RunControlProvider value={app.runControlContextValue}>
        <TooltipProvider delayDuration={240}>
          <div className="app-frame docked-app">
            <main className="docked-body" ref={contentRef} data-room={plan.room} data-activity-width={activityWidth}
              style={{ gridTemplateColumns: plan.columns, gridTemplateAreas: plan.areas }}>
              <section id="dock-workspace" className="docked-slot docked-workspace workspace-sidebar" data-dock-slot="workspace"
                aria-label="Workspace navigation" hidden={!shown("workspace")}>
                {navigation}
              </section>
              <FilesContext.Provider value={filesScope ? { scope: filesScope, open: openFiles, watermarks: app.sessionContextValue.activityPage?.window ?? [] } : null}>
                <section id="dock-chat" ref={chatPane} className="docked-slot docked-chat" data-dock-slot="chat" aria-label="Chat" hidden={!chatVisible}>
                  <header className="dock-header dock-chat-header" tabIndex={-1}>
                    <h2 title={app.activeGoal?.intent}><MessageSquare aria-hidden="true" />
                      {app.activeGoal && !app.draftSessionOpen ? goalDisplayTitle(app.activeGoal) : "New goal"}</h2>
                    <SessionStatus />
                    <Popover>
                      <PopoverTrigger asChild><DockButton label="Execution workspace"><GitBranch aria-hidden="true" /></DockButton></PopoverTrigger>
                      <PopoverContent align="end" className="workspace-context-details"><WorkspaceContext location={workspaceHeader} /></PopoverContent>
                    </Popover>
                  </header>
                  {sessionVisible && <SessionBoundary label="Conversation" onReload={() => window.location.reload()}>
                    <Popover open={app.modelPickerTarget !== null} onOpenChange={open => { if (!open) app.setModelPickerTarget(null); }}>
                      <GoalSession activeGoal={app.activeGoal} goals={app.goals} workspaceRoot={workspaceRoot}
                        draftText={app.draftText} onDraftTextChange={app.setDraftText}
                        onSelectGoal={selectGoal} onViewArchitecture={() => activateDock("architecture")} onChangeArchive={app.onChangeArchive}
                        renderPermissionControl={app.renderPermissionControl} onRevokeExemption={app.revokeExemption}
                        onDeleteGoal={app.onDeleteGoal} manageBusyId={app.manageBusyId} visibleTab={visibleSessionTab}
                        detailsTarget={visibleDetails ? detailsTarget : null} inspectionTarget={inspectionTarget}
                        onOpenTrajectory={target => openInspection("Trajectory", target)} onOpenPlan={() => openInspection("Plan")}
                        projectId={selectedProjectId ?? ""} followUpDrafts={followUpDrafts}
                        onOpenProviderSettings={input => { settingsReturnTarget.current = input; setSettingsOpen(true); }}
                        scopeBlock={scopeBlock} onManageFolders={openOverview}
                        onReopenProject={currentProject === null ? undefined : async () => {
                          try { await openRegisteredProject(currentProject.projectId); }
                          catch (cause) { throw new Error(describeProjectFailure(cause)); }
                          finally { refreshProjectRegistry(); }
                        }}
                        onReconnectLive={app.reconnectLive} />
                      {app.modelPickerTarget !== null && <ModelPicker
                        key={app.modelPickerTarget.kind === "draft" ? "draft" : `${app.modelPickerTarget.goalId}:${app.modelPickerTarget.runId}`}
                        view={app.directoryView} busyId={app.pendingModelKey} verification={app.modelSelectionVerification}
                        onVerify={app.verifyPendingModelSelection} onRefresh={app.refreshDirectory} onRetry={app.retryDirectoryGroup}
                        onSelect={app.onSelectModel} onDone={app.onDoneModelPicker} />}
                    </Popover>
                  </SessionBoundary>}
                </section>
                <div className="docked-slot docked-stage" data-dock-slot="stage" hidden={!plan.hasStage}
                  data-layout={plan.center === "split" ? plan.axis : "single"}
                  style={plan.center === "split" ? dockSplitStyle(plan.axis, dockPreference.split, plan.axis === "horizontal" ? plan.stageSize : contentSize.height) : undefined}>
                  <section className="dock-overview" hidden={plan.center !== "project" && plan.center !== "empty"}>
                    {preferenceNotice !== undefined && <div className="state-stale" role="status">
                      <span>{preferenceNotice}</span><DockButton label="Dismiss layout notice" onClick={() => setPreferenceNotice(undefined)}><X aria-hidden="true" /></DockButton>
                    </div>}
                    {opening ? <div className="ui-empty session-empty" role={openingError ? "alert" : "status"}>
                      {openingError ? <><p>{openingError}</p>
                        <Button variant="ghost" size="sm" onClick={retryGoalList}>Reload goals</Button>
                        <Button variant="ghost" size="sm" onClick={() => { app.closeSession(); openOverview(); }}>Project overview</Button></>
                        : <><span className="loading-mark" /><p>Opening the selected Goal…</p></>}
                    </div> : plan.center === "project" && <>
                      {openError && <p className="project-overview-error" role="alert">{openError}</p>}
                      <ProjectOverview folderSetupButton={folderSetupButton} project={currentProject} goals={app.goals} goalsError={app.goalsError}
                        goalsLoading={currentProject?.state === "opened" && !app.goalsLoaded} onRetryGoals={retryGoalList} onSelectGoal={selectGoal}
                        onNewGoal={() => void startNewGoal()} onViewArchivedGoals={() => openGoalSearch("archived", document.activeElement)} />
                    </>}
                    {plan.center === "empty" && <div className="ui-empty dock-empty">
                      <h2>{app.activeGoal ? goalDisplayTitle(app.activeGoal) : "New goal"}</h2>
                      <p>Use the bottom controls to open a panel for this Goal.</p>
                      <div className="dock-actions">
                        <DockButton label="Show Chat" onClick={() => activateDock("chat")}><MessageSquare aria-hidden="true" /></DockButton>
                        {filesScope && <>
                          <DockButton label="Show Architecture" onClick={() => activateDock("architecture")}><Network aria-hidden="true" /></DockButton>
                          <DockButton label="Show File Tree" onClick={() => activateDock("tree")}><FolderTree aria-hidden="true" /></DockButton>
                        </>}
                      </div>
                    </div>}
                  </section>
                  <section id="dock-architecture" ref={graphPane} className="docked-architecture" aria-label="Architecture" hidden={!architectureVisible}>
                    {filesScope && (architectureVisible || visitedArchitecture === filesScopeKey) &&
                      <SessionBoundary label="Architecture" onReload={() => window.location.reload()}>
                        <ArchitecturePage key={filesScopeKey!} projectId={filesScope.projectId} goalId={filesScope.goalId}
                          workspace={app.activeGoal?.execution?.workspace} visible={architectureVisible}
                          onViewConversation={() => activateDock("chat")}
                          onOpenSource={(path, anchor, title, trigger) => openFiles({ kind: "function", path, anchor, title }, trigger)} />
                      </SessionBoundary>}
                  </section>
                  {plan.center === "split" && <DockSplit axis={plan.axis} ratio={dockPreference.split}
                    span={plan.axis === "horizontal" ? plan.stageSize : contentSize.height} onResize={split => {
                      touchedDock.current = true;
                      setDockPreference(previous => previous.split === split ? previous : { ...previous, split });
                    }} />}
                  <div id="dock-preview" className="docked-preview" hidden={!shown("preview")}>
                    {filesScope && (previewVisible || visitedPreview === filesScopeKey) && <Suspense fallback={<p role="status">Opening File Preview…</p>}>
                      <FilesPane key={filesScopeKey!} scope={filesScope} target={fileTarget ?? { kind: "browse" }}
                        focusBack={!architectureVisible && previewVisible} onClose={closeFiles} onTree={() => activateDock("tree")} />
                    </Suspense>}
                  </div>
                  <section id="dock-inspection" className="docked-inspection" aria-label="Run inspection" hidden={!shown("inspection")} tabIndex={-1}>
                    <header className="dock-header"><h2><ListTree aria-hidden="true" />{visibleSessionTab === "Plan" ? "Plan" : "Trajectory"}</h2></header>
                    <div ref={setInspectionTarget} className="dock-inspection-body" />
                  </section>
                </div>
                <div id="dock-tree" className="docked-slot" data-dock-slot="tree" hidden={!treeVisible}>
                  {filesScope && (treeVisible || visitedTree === filesScopeKey) && <Suspense fallback={<p role="status">Opening File Tree…</p>}>
                    <FileTreePane key={filesScopeKey!} scope={filesScope} visible={treeVisible}
                      selected={fileTarget?.kind === "current" || fileTarget?.kind === "function" ? fileTarget.path : undefined}
                      onChoose={(path, trigger) => openFiles({ kind: "current", path }, trigger)} />
                  </Suspense>}
                </div>
                <section id="dock-details" className="docked-slot docked-details" data-dock-slot="details" aria-label="Goal information" hidden={!visibleDetails}
                  onKeyDown={event => {
                    // 对话框自己处理 Escape；只处理真正位于停靠栏内的元素。
                    if (event.key !== "Escape" || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
                    event.preventDefault(); toggleDock("details"); requestAnimationFrame(() => focusDock("details")?.focus());
                  }}>
                  {visibleDetails && plan.room !== "narrow" && <DockSideResize width={plan.detailsSize} max={plan.detailsLimit}
                    onResize={width => setGoalInformation(previous => ({ ...previous, width }))} />}
                  <header className="dock-header"><h2><Info aria-hidden="true" />Goal information</h2>
                    <DockButton label="Close Goal information" onClick={() => { toggleDock("details"); requestAnimationFrame(() => focusDock("details")?.focus()); }}><X aria-hidden="true" /></DockButton></header>
                  <div ref={setDetailsTarget} className="docked-details-body" />
                </section>
              </FilesContext.Provider>
              {sessionVisible && app.manageError && <div className="manage-error-overlay" role="alert">{app.manageError}
                <DockButton label="Dismiss Goal error" onClick={app.onClearManageError}><X aria-hidden="true" /></DockButton></div>}
            </main>
            <footer className="dock-strip" aria-label="Workbench controls">
              <div className="dock-actions" role="group" aria-label="Panels">
                <DockButton ref={sidebarToggle} dock="workspace" label="Workspace navigation" aria-controls="dock-workspace"
                  aria-pressed={shown("workspace")} onClick={() => setCollapsed(!collapsed)}><PanelLeft aria-hidden="true" /></DockButton>
                {sessionVisible && <>
                  <span className="dock-seam" aria-hidden="true" />
                  <DockButton dock="chat" label="Chat" aria-controls="dock-chat" aria-pressed={chatVisible} onClick={() => toggleDock("chat")}><MessageSquare aria-hidden="true" /></DockButton>
                  <DockButton dock="architecture" label="Architecture" aria-controls="dock-architecture" aria-pressed={architectureVisible}
                    disabled={!filesScope} onClick={() => toggleDock("architecture")}><Network aria-hidden="true" /></DockButton>
                  <DockButton dock="preview" label="File Preview" aria-controls="dock-preview" aria-pressed={shown("preview")}
                    disabled={!filesScope} onClick={() => toggleDock("preview")}><Code2 aria-hidden="true" /></DockButton>
                  <DockButton dock="tree" label="File Tree" aria-controls="dock-tree" aria-pressed={treeVisible}
                    disabled={!filesScope} onClick={() => toggleDock("tree")}><FolderTree aria-hidden="true" /></DockButton>
                </>}
              </div>
              <div className="dock-actions" role="group" aria-label="Session controls">
                {sessionVisible && !chatVisible && waitingGuide && <DockButton label={waitingGuide} className="dock-attention" onClick={() => revealChatControl("waiting")}>
                  <AlertCircle aria-hidden="true" /></DockButton>}
                {!chatVisible && runIsActive && <DockButton label="Show Run controls" onClick={() => revealChatControl("run")}><Activity aria-hidden="true" /></DockButton>}
                {controlsEnabled.has("inspection") && <>
                  <DockButton dock="inspection" label="Trajectory" aria-controls="dock-inspection" aria-pressed={shown("inspection") && visibleSessionTab === "Trajectory"}
                    onClick={() => openInspection("Trajectory")}><ListTree aria-hidden="true" /></DockButton>
                  {session?.goalPlan && <DockButton label="Plan" aria-controls="dock-inspection" aria-pressed={shown("inspection") && visibleSessionTab === "Plan"}
                    onClick={() => openInspection("Plan")}><ListChecks aria-hidden="true" /></DockButton>}
                </>}
                {controlsEnabled.has("details") && <DockButton dock="details" label="Goal information" aria-controls="dock-details"
                  aria-pressed={visibleDetails} onClick={() => toggleDock("details")}><Info aria-hidden="true" /></DockButton>}
                {sessionVisible && session !== null && <DockButton className={stream.state === "linked" ? "dock-connected" : "dock-attention"}
                  label={stream.label} data-dock-connection={stream.state} onClick={() => revealChatControl("connection")}>
                  {stream.state === "linked" ? <Wifi aria-hidden="true" /> : <WifiOff aria-hidden="true" />}</DockButton>}
                <span className="dock-seam" aria-hidden="true" />
                <DockButton ref={settingsButton} label="Settings" aria-haspopup="dialog" onClick={() => { settingsReturnTarget.current = null; setSettingsOpen(true); }}><Settings aria-hidden="true" /></DockButton>
              </div>
            </footer>
            {searchOpen && <GoalSearch onRestoreFocus={restoreSearchFocus} archivedOnly={searchMode === "archived"} goals={app.goals}
              unreadableCount={app.unreadableCount} error={app.goalsError} onRetry={app.refreshGoals} onSelect={selectGoal} onClose={() => setSearchMode(null)} />}
            <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
              <DialogContent className="settings-dialog" aria-describedby={undefined} onCloseAutoFocus={event => {
                event.preventDefault();
                const target = settingsReturnTarget.current;
                (target?.getClientRects().length ? target : settingsButton.current)?.focus({ preventScroll: true });
              }}>
                <DialogTitle className="settings-dialog-title">Settings</DialogTitle>
                <SettingsPage activityWidth={activityWidth} onActivityWidthChange={changeActivityWidth}
                  widthSaveError={widthSaveError} onClose={() => setSettingsOpen(false)} onProvidersCommitted={app.invalidateDirectory} />
              </DialogContent>
            </Dialog>
          </div>
        </TooltipProvider>
      </RunControlProvider>
    </GoalSessionProvider>
  );
}

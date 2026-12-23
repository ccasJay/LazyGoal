import type { createQuestionDrafts } from "../question-drafts";
import { Button } from "./ui/button";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Activity, AlertCircle, ChevronRight, Code2, FolderTree, GitBranch, Info, ListChecks, ListTree, Maximize2, MessageSquare, Minimize2, Network, PanelLeft, PanelsTopLeft, Search, Settings, SquarePen, Wifi, WifiOff, X } from "lucide-react";
import { browserApi } from "../api";
import { isDesktopRuntime, readConnection, readSelectedWorkspaceId } from "../api-connection";
import markOnDark from "../assets/lazygoal/mark-on-dark.svg?no-inline";
import logoOnDark from "../assets/lazygoal/logo-on-dark.svg?no-inline";
import markOnLight from "../assets/lazygoal/mark-on-light.svg?no-inline";
import logoOnLight from "../assets/lazygoal/logo-on-light.svg?no-inline";
import { GoalSessionProvider } from "../context/GoalSessionContext";
import { RunControlProvider } from "../context/RunControlContext";
import { TextAttachments, useTextAttachments } from "../text-attachments";
import { useFollowUpDraft, type createFollowUpDrafts } from "../follow-up-drafts";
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
import type { TrajectoryJump } from "../trajectory-page-request";
import { DockButton, DockColumnResize, DockSideResize } from "./DockChrome";
import { MainTabStrip } from "./MainTabStrip";
import { Tabs, TabsContent } from "./ui/tabs";
import { TooltipProvider } from "./ui/tooltip";
import { DEFAULT_DOCK, DOCK_COLUMNS, dockAppearance, dockSplitFocusOnRelease, dockSplitPose, resizeDockColumn, setDockPanel,
  type DockColumn, type DockPanel, type DockPreference, type DockSplitPose, type FocusRegion } from "../dock-layout";
import { pendingIntentOfKind } from "../control/reducer";
import { selectWaitingArea } from "../session-waiting";
import { selectConnectionPresentation } from "../connection-presentation";
import "../docked-workbench.css";
import type { FileTarget } from "../files/files-state";
import { isDirtyFileDraft, type createFileEditorDrafts } from "../files/file-editor-drafts";
import { EMPTY_MAIN, activateMainTab, activeMainTab, closeMainTab, openMainDocument, openMainFiles, openMainTool, pinMainTab,
  type createMainTabsMemory, type MainTab, type MainTabs, type MainTool } from "../main-work-area";
import { GoalSession } from "./GoalSession";
import { DEFAULT_GOAL_INFORMATION } from "../goal-information-layout";
import { ArchitecturePage } from "../archviewer";
import type { ArchitectureProposalSelection } from "../archviewer/goal-architecture";
import { decodeArchitectureCitation, type ArchitectureCitation } from "../../../../packages/web-contracts/src/index";
import { ProjectOverview } from "./ProjectOverview";
import { GoalSearch } from "./GoalSearch";
import { SessionStatus } from "./SessionToolbar";
import { ModelPicker } from "./ModelPicker";
import { SettingsPage } from "./SettingsPage";
import { SessionBoundary } from "./error-boundary";
import { WorkspaceContext } from "./WorkspaceContext";
import { selectWorkspaceHeader } from "../workspace-header";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from "./ui/alert-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { ProjectList } from "./ProjectList";
import { openRegisteredProject } from "../desktop-projects";
import { describeProjectFailure, folderSetupAction, selectGoalScopeBlock } from "../desktop-project-presentation";
import { refreshProjectRegistry, useProjectRegistry } from "../hooks/useProjectRegistry";
import { resolveWorkspaceView, viewAfterGoalSelected, type WorkspaceView } from "../workspace-view";
import { PROJECT_INTENT_EVENT, takeProjectIntent, type ProjectIntent } from "../desktop-selection";
const FilesPane = lazy(() => import("../files/FilesPane"));
const RunChanges = lazy(() => import("../files/RunChanges"));
const FileTreePane = lazy(() => import("../files/FileTreePane"));

type FocusViewport = { element: HTMLElement; left: number; top: number };
type PendingFocusViewport = FocusViewport & { scope: string };

type ColumnSizing = { frame: string; widths: NonNullable<DockPreference["widths"]>; detailsWidth: number };

/**
 * 当前项目的工作台外壳。
 *
 * @remarks
 * 项目概览是默认视图；选中 Goal 后，由 Main 管理架构、文件和检查标签，Chat 始终由同一会话承载。
 * 关闭标签或暂时专注不改变 Goal；删除 Goal 或关闭草稿后回落到项目概览。项目登记表由
 * {@link useProjectRegistry} 读取，项目名称与目录展示都来自该结果。切换项目会重建本组件，
 * 因此会话流、指标轮询与界面状态按项目重新建立。
 */
export function WorkspaceShell({ followUpDrafts, questionDrafts, mainTabsMemory, fileEditorDrafts, onOpenAssistant }: {
  onOpenAssistant?: () => void;
  /** 跨项目、跨视图保留但不持久化到磁盘的跟进草稿。 */
  followUpDrafts: ReturnType<typeof createFollowUpDrafts>;
  /** 当前窗口的待答问卷草稿，与普通跟进消息分开保存。 */
  questionDrafts: ReturnType<typeof createQuestionDrafts>;
  /** 不含文档正文和签名的宿主内标签记忆。 */
  mainTabsMemory: ReturnType<typeof createMainTabsMemory>;
  /** 在原文件作用域下保留窗口内未写盘内容。 */
  fileEditorDrafts: ReturnType<typeof createFileEditorDrafts>;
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
  const [searchOpen, setSearchOpen] = useState(false);
  const [drawerDestination, setDrawerDestination] = useState<Exclude<ProjectIntent, { kind: "overview" }> | null>(null);
  const [retryingDrawerGoal, setRetryingDrawerGoal] = useState<string | null>(null);
  const searchReturnTarget = useRef<HTMLElement | null>(null);
  const [searchShortcut, setSearchShortcut] = useState("Ctrl K");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activityWidth, setActivityWidth] = useState<"standard" | "wide">("standard");
  const [goalInformation, setGoalInformation] = useState(DEFAULT_GOAL_INFORMATION);
  const [dockPreference, setDockPreference] = useState(DEFAULT_DOCK);
  const [columnSizing, setColumnSizing] = useState<ColumnSizing | null>(null);
  const [splitSizing, setSplitSizing] = useState<{ frame: string; pose: DockSplitPose } | null>(null);
  const [focusedDock, setFocusedDock] = useState<"chat" | "tree" | "details" | "main" | null>("chat");
  const [workbenchFocus, setWorkbenchFocus] = useState<{
    scope: string; region: FocusRegion; opener: HTMLElement;
    viewports: readonly FocusViewport[];
  } | null>(null);
  const [pendingViewports, setPendingViewports] = useState<readonly PendingFocusViewport[]>([]);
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
    setWorkbenchFocus(null);
  };
  const settingsButton = useRef<HTMLButtonElement>(null);
  const sidebarToggle = useRef<HTMLButtonElement>(null);
  const selectedProjectId = readSelectedWorkspaceId();
  const currentProject = registry.projects?.find(project => project.projectId === selectedProjectId) ?? null;
  const app = useGoalBoardApp(!isDesktopRuntime() || currentProject?.state === "opened");
  const { refreshGoals } = app;
  const setup = currentProject === null ? null : folderSetupAction(currentProject);
  const [overviewTarget, setOverviewTarget] = useState<Extract<ProjectIntent, { kind: "overview" }>["target"] | "goals" | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const settingsReturnTarget = useRef<HTMLElement | null>(null);
  const { session, sessionTab, setSessionTab, setTrajectoryTarget } = app.sessionContextValue;
  useEffect(() => {
    if (selectedProjectId !== null && session !== null) questionDrafts.reconcile(selectedProjectId, session);
  }, [questionDrafts, selectedProjectId, session]);
  const conversationAvailable = app.sessionVisible;
  const architectureAvailable = app.activeGoal !== undefined;
  const activeView = resolveWorkspaceView(view, {
    conversation: conversationAvailable,
    architecture: architectureAvailable,
  });
  const showingGoalLists = searchOpen || (currentProject?.state === "opened" && activeView === "project");
  const previouslyShowingGoalLists = useRef(showingGoalLists);
  useEffect(() => {
    // 只在重新进入 Goal 列表时刷新；首次加载由 useGoals 负责。
    if (showingGoalLists && !previouslyShowingGoalLists.current) void refreshGoals();
    previouslyShowingGoalLists.current = showingGoalLists;
  }, [showingGoalLists, refreshGoals]);
  const scopeBlock = currentProject === null ? undefined : selectGoalScopeBlock({
    project: currentProject,
    ...(app.activeGoal?.execution?.workspace === undefined ? {} : { workspace: app.activeGoal.execution.workspace }),
  });

  const changeActivityWidth = (width: "standard" | "wide") => {
    setActivityWidth(width);
  };

  const openGoalSearch = useCallback((opener: EventTarget | null) => {
    if (mobile && !collapsed) {
      setCollapsed(true);
      searchReturnTarget.current = sidebarToggle.current;
    } else searchReturnTarget.current = opener instanceof HTMLElement && opener !== document.body ? opener : sidebarToggle.current;
    setSearchOpen(true);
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
      if (searchOpen) setSearchOpen(false);
      else openGoalSearch(document.activeElement);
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
    if (decoded.kind === "valid") {
      const saved = decoded.value.dock ?? (decoded.value.goalInformation?.open ? setDockPanel(DEFAULT_DOCK, "details", true) : DEFAULT_DOCK);
      setDockPreference(current => ({ ...(touchedDock.current ? current : saved),
        widths: { ...saved.widths, ...current.widths } }));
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
    setFocusedDock("chat");
  }, [workspaceRoot, preferenceScope, restoredFor, app.goalsLoaded, app.goals, app.selectGoal, app.sessionContextValue]);

  useLayoutEffect(() => {
    // 项目切换时先接手显式导航；Goal 的标签随后按已验证的作用域恢复。
    const consume = (initial: boolean) => () => {
      const intent = selectedProjectId === null ? null : takeProjectIntent(selectedProjectId);
      if (intent === null) return;
      // 在新项目首帧前接手意图；之后到达的工作区身份不能把它换成上次的 Goal。
      recordNavigation(intent.kind === "goal" ? intent.goalId : null);
      if (intent.kind === "overview") {
        setView("project");
        setOverviewTarget(intent.target);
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
      view: "Activity" as const,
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
  }, [workspaceRoot, preferenceScope, restoredFor, desktopCollapsed, activityWidth, goalInformation, dockPreference, app.selectedGoalId]);
  const workspaceName = currentProject?.name ?? "Project";
  const goals = app.goals.filter(goal => !goal.archived);
  const opening = openingGoal !== null && view !== "project" && app.activeGoal?.goalId !== openingGoal;
  const openingError = !opening ? null : registry.error ?? app.goalsError
    ?? (app.goalsLoaded ? "This Goal is no longer in the project list." : null);
  const sessionVisible = !opening && conversationAvailable && activeView !== "project";
  const executionWorkspace = app.activeGoal?.execution?.workspace;
  const filesScope: FilesScope | null = sessionVisible && selectedProjectId && app.activeGoal && !app.draftSessionOpen
    && (session === null || session.goalId === app.activeGoal.goalId)
    ? { projectId: selectedProjectId, goalId: app.activeGoal.goalId, hostEpoch: readConnection()?.hostEpoch ?? "",
        root: executionWorkspace?.root } : null;
  const filesScopeKey = filesScope && JSON.stringify([
    filesScope.hostEpoch, filesScope.projectId, filesScope.goalId, filesScope.root, executionWorkspace?.projectRoot, executionWorkspace?.mode,
  ]);
  const [tabsByGoal, setTabsByGoal] = useState<ReadonlyMap<string, MainTabs>>(() => new Map());
  const currentScope = useRef(filesScopeKey);
  useLayoutEffect(() => { currentScope.current = filesScopeKey; }, [filesScopeKey]);
  const tabs = filesScopeKey === null ? EMPTY_MAIN : tabsByGoal.get(filesScopeKey) ?? mainTabsMemory.read(filesScopeKey) ?? EMPTY_MAIN;
  const activeTab = activeMainTab(tabs);
  const visibleSessionTab: SessionTab = activeTab?.kind === "trajectory" ? "Trajectory"
    : activeTab?.kind === "plan" && session?.goalPlan !== undefined ? "Plan" : "Activity";
  useLayoutEffect(() => {
    if (sessionTab !== visibleSessionTab) setSessionTab(visibleSessionTab);
  }, [sessionTab, visibleSessionTab, setSessionTab]);

  function changeMain(update: (state: MainTabs) => MainTabs) {
    if (filesScopeKey === null || currentScope.current !== filesScopeKey) return null;
    const next = update(tabs);
    if (next !== tabs) {
      setTabsByGoal(previous => new Map(previous).set(filesScopeKey, next));
      mainTabsMemory.remember(filesScopeKey, next);
    }
    return next;
  }

  const contentRef = useRef<HTMLElement>(null);
  const [{ width: contentWidth, gap }, setContentSize] = useState({ width: window.innerWidth, gap: 1 });
  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    // 观测包含所有区域的外层，避免因开关侧栏而在断点之间来回变化。
    const measure = () => {
      const width = content.clientWidth;
      // 拖动预览会把可见接缝一起收纳，基准仍取主题的分隔线宽度。
      const gap = Number.parseFloat(getComputedStyle(content).getPropertyValue("--border-width")) || 0;
      setContentSize(previous => previous.width === width && previous.gap === gap ? previous : { width, gap });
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

  const mainRegion = activeTab?.kind === "architecture" ? "architecture"
    : activeTab?.kind === "document" || activeTab?.kind === "files" ? "preview"
    : activeTab?.kind === "trajectory" || activeTab?.kind === "plan" ? "inspection" : undefined;
  const focusScope = filesScopeKey ?? (sessionVisible && app.draftSessionOpen ? "draft" : null);
  const focused = workbenchFocus?.scope === focusScope ? workbenchFocus : null;
  const layout: Parameters<typeof dockAppearance>[0] = {
    width: contentWidth, preference: dockPreference, navigator: !collapsed, narrowPanel: focusedDock,
    focusRegion: null, ...(mainRegion === undefined ? {} : { mainRegion }), enabled: controlsEnabled, project: !sessionVisible,
    draft: app.draftSessionOpen, detailsWidth: goalInformation.width, gap };
  const restingPlan = dockAppearance(layout);
  const columnFrame = JSON.stringify([preferenceScope, focusScope, contentWidth, gap, restingPlan.areas, goalInformation.width]);
  const currentColumnFrame = useRef(columnFrame);
  useLayoutEffect(() => {
    currentColumnFrame.current = columnFrame;
    setColumnSizing(previous => previous?.frame === columnFrame ? previous : null);
    setSplitSizing(previous => previous?.frame === columnFrame ? previous : null);
  }, [columnFrame]);
  const activeSizing = columnSizing?.frame === columnFrame ? columnSizing : null;
  const normalPlan = activeSizing === null ? restingPlan : dockAppearance({ ...layout,
    preference: { ...dockPreference, widths: activeSizing.widths }, detailsWidth: activeSizing.detailsWidth });
  const split = normalPlan.split;
  const pose = splitSizing?.frame === columnFrame ? splitSizing.pose : undefined;
  const plan = focused === null ? normalPlan : dockAppearance({ ...layout, focusRegion: focused.region });
  const divider = (column: Exclude<DockColumn, "chat">, label: string) => {
    const boundary = pose === undefined ? plan.boundaries[column] : undefined;
    if (!boundary) return null;
    const remember = (widths: ColumnSizing["widths"]) =>
      setDockPreference(current => ({ ...current, widths: { ...current.widths, ...widths } }));
    const restore = () => { if (currentColumnFrame.current === columnFrame) setColumnSizing(activeSizing); };
    return <DockColumnResize column={column} label={label} boundary={boundary} onCancel={restore}
      onReset={() => {
        setColumnSizing(null);
        remember({ [column]: DOCK_COLUMNS[column].initial });
      }}
      onResize={(requested, commit) => {
        if (currentColumnFrame.current !== columnFrame) return;
        const widths = resizeDockColumn(column, boundary, requested);
        if (Object.keys(widths).length === 0) { restore(); return; }
        // 保持未拖动的栏不动；宽窗保存的偏好不能趁这次拖动挤占 Main 刚释放的空间。
        const before = Object.fromEntries(Object.entries(plan.boundaries).map(([name, range]) => [name, range.width]));
        setColumnSizing({ frame: columnFrame, widths: { ...before, ...widths }, detailsWidth: plan.detailsSize });
        if (commit) remember(widths);
      }} />;
  };
  const shown = (panel: DockPanel) => plan.open.has(panel);
  const visibleDetails = shown("details");
  const { setGoalInfoOpen } = app;
  useLayoutEffect(() => { setGoalInfoOpen(visibleDetails); }, [visibleDetails, setGoalInfoOpen]);
  const [detailsTarget, setDetailsTarget] = useState<HTMLDivElement | null>(null);
  const [trajectoryMount, setTrajectoryMount] = useState<HTMLDivElement | null>(null);
  const [planMount, setPlanMount] = useState<HTMLDivElement | null>(null);
  const [visitedTree, setVisitedTree] = useState<string | null>(null);
  const [visitedArchitecture, setVisitedArchitecture] = useState<string | null>(null);
  const visitedDocuments = useRef(new Map<string, Set<MainTab["id"]>>());
  const treeVisible = shown("tree"), architectureVisible = shown("architecture"), previewVisible = shown("preview");
  useLayoutEffect(() => {
    if (filesScopeKey === null) return;
    if (treeVisible) setVisitedTree(filesScopeKey);
    if (architectureVisible) setVisitedArchitecture(filesScopeKey);
    if (!previewVisible || activeTab === undefined) return;
    if (!visitedDocuments.current.has(filesScopeKey)) visitedDocuments.current.set(filesScopeKey, new Set());
    visitedDocuments.current.get(filesScopeKey)?.add(activeTab.id);
  }, [filesScopeKey, treeVisible, architectureVisible, previewVisible, activeTab?.id]);
  const graphPane = useRef<HTMLElement>(null);
  const stagePane = useRef<HTMLDivElement>(null);
  const chatPane = useRef<HTMLElement>(null);
  const mainEmpty = useRef<HTMLElement>(null);
  const [sourceIntent, setSourceIntent] = useState<{ scope: string; tabId: MainTab["id"] } | null>(null);
  const [discardingFile, setDiscardingFile] = useState<{ scope: string; id: MainTab["id"]; path: string; restore: boolean } | null>(null);
  const discardFileReturn = useRef<HTMLElement | null>(null);
  const graphReturns = useRef(new Map<MainTab["id"], { scope: string; opener: HTMLElement; scroll?: { left: number; top: number } }>());
  const reviewReturns = useRef(new Map<MainTab["id"], { opener: HTMLElement; top: number }>());
  useLayoutEffect(() => {
    graphReturns.current.clear();
    reviewReturns.current.clear();
    setSourceIntent(null);
    setDiscardingFile(null);
  }, [filesScopeKey]);
  const chatVisible = shown("chat");

  function focusDock(panel: DockPanel) {
    return document.querySelector<HTMLButtonElement>(`[data-dock-toggle="${panel}"]`);
  }

  function focusMainTab(id: MainTab["id"] | null) {
    requestAnimationFrame(() => {
      const trigger = id === null ? mainEmpty.current : document.querySelector<HTMLElement>(`[data-main-tab="${id}"]`);
      if (trigger?.getClientRects().length) trigger.focus({ preventScroll: true });
      else focusDock("preview")?.focus({ preventScroll: true });
    });
  }

  function captureViewports(): readonly FocusViewport[] {
    const elements = [
      chatPane.current?.querySelector<HTMLElement>(".timeline"),
      ...(stagePane.current?.querySelectorAll<HTMLElement>(
        '.main-tabbar, [data-main-panel][data-state="active"] :is(.cm-scroller, .architecture-canvas, .tr-records, .tr-inspector, .detail-panel)',
      ) ?? []),
    ];
    return elements.flatMap(element => element?.getClientRects().length
      ? [{ element, left: element.scrollLeft, top: element.scrollTop }] : []);
  }

  function restoreViewports(viewports: readonly FocusViewport[], scope = focusScope) {
    if (scope === null || viewports.length === 0) return;
    setPendingViewports(previous => [
      ...previous.filter(item => !viewports.some(viewport => viewport.element === item.element)),
      ...viewports.map(viewport => ({ ...viewport, scope })),
    ]);
  }

  function enterFocus(region: FocusRegion, opener: HTMLElement, viewports = captureViewports()) {
    if (focusScope !== null) setWorkbenchFocus({ scope: focusScope, region, opener, viewports });
  }

  function leaveFocus(returnFocus: boolean) {
    if (focused === null) return;
    restoreViewports(focused.viewports, focused.scope);
    setWorkbenchFocus(null);
    if (returnFocus) requestAnimationFrame(() => {
      if (focused.opener.isConnected && focused.opener.getClientRects().length) focused.opener.focus({ preventScroll: true });
      else if (focused.region === "chat") focusDock("chat")?.focus({ preventScroll: true });
      else focusMainTab(tabs.active);
    });
  }

  useLayoutEffect(() => {
    if (pendingViewports.length === 0 || focused !== null) return;
    const discarded = pendingViewports.filter(item => item.scope !== focusScope || !item.element.isConnected);
    const ready = pendingViewports.filter(item => item.scope === focusScope && item.element.getClientRects().length);
    if (ready.length === 0 && discarded.length === 0) return;
    // 切出标签的画布没有尺寸。等待它实际再次可见后再恢复，并跨一帧忽略恢复引起的滚动事件。
    let finished: number | undefined;
    const frame = requestAnimationFrame(() => {
      const completed = ready.filter(item => item.element.getClientRects().length);
      for (const item of completed) item.element.scrollTo({ left: item.left, top: item.top });
      finished = requestAnimationFrame(() => {
        setPendingViewports(previous => previous.filter(item => !discarded.includes(item) && !completed.includes(item)));
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      if (finished !== undefined) cancelAnimationFrame(finished);
    };
  }, [pendingViewports, focused, focusScope, tabs.active, plan.hasStage, contentWidth]);

  useEffect(() => {
    if (focused === null) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
      const innerUI = document.querySelectorAll<HTMLElement>(
        "[role=dialog], [role=alertdialog], [role=menu], [data-slot=popover-content][data-state=open], .cm-search",
      );
      if ([...innerUI].some(element => element.getClientRects().length)) return;
      event.preventDefault();
      leaveFocus(true);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [focused, tabs.active]);

  function focusControl(region: FocusRegion, title: string) {
    const active = focused?.region === region;
    return <DockButton label={active ? `Restore ${title} layout` : `Focus ${title}`} aria-pressed={active}
      data-focus-control={region} onClick={event => {
        if (active) leaveFocus(true);
        else enterFocus(region, event.currentTarget);
      }}>
      {active ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
    </DockButton>;
  }

  function splitDivider() {
    if (split === undefined) return null;
    const from = focused?.region ?? null;
    const edgePosition = from === "main" ? 0 : split.width;

    const resize = (requested: number) => {
      const width = Math.min(split.chat.max, Math.max(split.chat.min, Math.round(requested)));
      if (width === split.chat.width || Math.abs(requested - split.chat.width) < 0.25) return;
      const before = Object.fromEntries(Object.entries(normalPlan.boundaries).map(([name, range]) => [name, range.width]));
      setColumnSizing({ frame: columnFrame, widths: { ...before, chat: width }, detailsWidth: normalPlan.detailsSize });
      setDockPreference(current => ({ ...current, widths: { ...current.widths, chat: width } }));
    };

    const startWidth = from === null ? split.chat.width : edgePosition;
    const boundary = from === null ? { ...split.chat, width: pose?.chatWidth ?? startWidth }
      : { width: startWidth, min: 0, max: split.width };
    const x = from === null ? split.origin + boundary.width : edgePosition;
    const edge = from === null ? undefined : from === "main" ? "start" : "end";
    return <DockColumnResize column="chat" label="Chat" boundary={boundary}
      floating={{ x, edge, focused: from !== null }}
      onResize={resize}
      onCancel={() => setSplitSizing(null)}
      onReset={() => {
        if (from !== null) { leaveFocus(true); return; }
        setColumnSizing(null);
        setDockPreference(current => ({ ...current, widths: { ...current.widths, chat: DOCK_COLUMNS.chat.initial } }));
      }}
      onBegin={opener => {
        const left = contentRef.current?.getBoundingClientRect().left ?? 0;
        const viewports = from === null ? captureViewports() : [];
        let resized = false;
        return {
          resize: (requested, commit, pointerX) => {
            if (currentColumnFrame.current !== columnFrame) return;
            if (!commit) {
              if (from === null) {
                const next = dockSplitPose(split, requested);
                resized ||= next.chatWidth !== startWidth;
                if (resized) setSplitSizing({ frame: columnFrame, pose: next });
              }
              return;
            }
            const focus = dockSplitFocusOnRelease(split, pointerX - left, from);
            setSplitSizing(null);
            if (from !== null) {
              if (focus === null) leaveFocus(true);
            } else if (focus !== null) {
              enterFocus(focus, opener, viewports);
            } else {
              resize(requested);
              if (resized) restoreViewports(viewports);
            }
          },
          cancel: () => {
            if (currentColumnFrame.current !== columnFrame) return;
            setSplitSizing(null);
            if (resized) restoreViewports(viewports);
          },
        };
      }} />;
  }

  function activateDock(panel: "chat" | "tree" | "details") {
    leaveFocus(false);
    if (!mobile) {
      touchedDock.current = true;
      setDockPreference(previous => setDockPanel(previous, panel, true));
    }
    setFocusedDock(panel);
    if (mobile) setCollapsed(true);
  }

  function toggleDock(panel: "chat" | "tree" | "details") {
    if (!controlsEnabled.has(panel)) return;
    if (focused !== null) { leaveFocus(false); if (!shown(panel)) activateDock(panel); return; }
    if (!shown(panel)) { activateDock(panel); return; }
    if (!mobile) {
      touchedDock.current = true;
      setDockPreference(previous => setDockPanel(previous, panel, false));
    }
    setFocusedDock("main");
  }

  function revealMain() {
    if (focused?.region === "chat") {
      leaveFocus(false);
      if (restingPlan.room !== "narrow" && !restingPlan.open.has("chat")) {
        touchedDock.current = true;
        setDockPreference(previous => setDockPanel(previous, "chat", true));
      }
    }
    setFocusedDock("main");
    if (mobile) setCollapsed(true);
  }

  function openTool(tool: MainTool) {
    if (filesScopeKey === null) return;
    changeMain(previous => openMainTool(previous, tool));
    revealMain();
  }

  function launchFiles() {
    if (filesScopeKey === null) return;
    const next = changeMain(openMainFiles);
    if (next?.active === "files" && focused?.region !== "main" && !restingPlan.open.has("tree")) {
      if (restingPlan.room === "wide") {
        touchedDock.current = true;
        setDockPreference(previous => ({ ...setDockPanel(previous, "tree", true), side: previous.side }));
      } else if (restingPlan.room === "medium" && focused?.region !== "chat" && !restingPlan.open.has("chat")) {
        activateDock("tree");
      }
    }
    revealMain();
  }

  function openFiles(target: FileTarget, trigger: HTMLElement, asPreview = false) {
    if (filesScopeKey === null) return;
    if (target.kind === "browse") { launchFiles(); return; }
    const existingDraft = target.kind === "current" && fileEditorDrafts.read(filesScopeKey, target.path) !== undefined;
    const next = changeMain(previous => openMainDocument(previous, target, asPreview && !existingDraft));
    if (next?.active === null || next === null) return;
    if (target.kind === "function") {
      const canvas = graphPane.current?.querySelector<HTMLElement>(".architecture-canvas");
      const saved = focused?.viewports.find(viewport => viewport.element === canvas);
      graphReturns.current.set(next.active, { scope: filesScopeKey, opener: trigger,
        scroll: saved ? { left: saved.left, top: saved.top } : canvas ? { left: canvas.scrollLeft, top: canvas.scrollTop } : undefined });
      setSourceIntent({ scope: filesScopeKey, tabId: next.active });
    } else setSourceIntent(null);
    if (target.kind === "changes" && !(activeTab?.kind === "document" && activeTab.target.kind === "current"
      && activeTab.target.review?.target === target)) {
      reviewReturns.current.set(next.active, { opener: trigger, top: trigger.getBoundingClientRect().top });
    }
    revealMain();
    if (target.kind === "changes" || (mobile && target.kind !== "function")) focusMainTab(next.active);
  }

  function backToArchitecture(id: MainTab["id"]) {
    const origin = graphReturns.current.get(id);
    openTool("architecture");
    setSourceIntent(null);
    requestAnimationFrame(() => {
      if (origin?.scope === currentScope.current && origin.scroll) {
        graphPane.current?.querySelector<HTMLElement>(".architecture-canvas")?.scrollTo(origin.scroll);
      }
      if (origin?.opener.isConnected && origin.opener.getClientRects().length) origin.opener.focus({ preventScroll: true });
      else graphPane.current?.querySelector<HTMLElement>(".architecture-details")?.focus({ preventScroll: true });
    });
  }

  function closeTab(id: MainTab["id"], restoreFocus: boolean) {
    const target = tabs.tabs.find(tab => tab.id === id);
    if (filesScopeKey !== null && target?.kind === "document" && target.target.kind === "current") {
      const path = target.target.path;
      if (fileEditorDrafts.isSaving(filesScopeKey, path)) {
        changeMain(previous => activateMainTab(previous, id));
        revealMain();
        focusMainTab(id);
        return;
      }
      if (isDirtyFileDraft(fileEditorDrafts.read(filesScopeKey, path))) {
        discardFileReturn.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setDiscardingFile({ scope: filesScopeKey, id, path, restore: restoreFocus });
        return;
      }
      fileEditorDrafts.discard(filesScopeKey, path);
    }
    finishCloseTab(id, restoreFocus);
  }

  function finishCloseTab(id: MainTab["id"], restoreFocus: boolean) {
    const next = changeMain(previous => closeMainTab(previous, id));
    if (next === null) return;
    graphReturns.current.delete(id);
    const origin = reviewReturns.current.get(id);
    reviewReturns.current.delete(id);
    if (filesScopeKey !== null) visitedDocuments.current.get(filesScopeKey)?.delete(id);
    if (activeTab?.id === id && activeTab.kind === "document" && activeTab.target.kind === "changes") {
      const { runId } = activeTab.target;
      activateDock("chat");
      requestAnimationFrame(() => {
        if (filesScopeKey !== currentScope.current) return;
        if (origin?.opener.isConnected && origin.opener.getClientRects().length) {
          // 窄窗会隐藏 Chat；用入口的相对位移补偿换行，而不是回到最新一条消息。
          origin.opener.closest(".timeline")?.scrollBy({ top: origin.opener.getBoundingClientRect().top - origin.top });
          origin.opener.focus({ preventScroll: true });
        } else {
          const run = document.getElementById(`timeline-run-${encodeURIComponent(runId)}`);
          (run?.querySelector("button") ?? focusDock("chat"))?.focus();
        }
      });
      return;
    }
    const showChat = next.active === null && dockPreference.open.includes("chat");
    if (tabs.active === id) {
      if (showChat) {
        leaveFocus(false);
        setFocusedDock("chat");
      } else revealMain();
    }
    if (restoreFocus) {
      if (showChat) requestAnimationFrame(() => focusDock("chat")?.focus({ preventScroll: true }));
      else focusMainTab(next.active);
    }
  }

  function openInspection(tab: "Plan" | "Trajectory", target?: TrajectoryJump) {
    if (target) setTrajectoryTarget({ ...target, nonce: Date.now() });
    openTool(tab === "Plan" ? "plan" : "trajectory");
    if (target) requestAnimationFrame(() => trajectoryMount?.parentElement?.focus({ preventScroll: true }));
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

  const followUp = useFollowUpDraft(followUpDrafts, selectedProjectId ?? "", session?.goalId ?? null);
  const [architectureJump, setArchitectureJump] = useState<
    | { readonly key: string; readonly citation: ArchitectureCitation; readonly proposal?: never }
    | { readonly key: string; readonly proposal: ArchitectureProposalSelection; readonly citation?: never }>();
  function openArchitectureProposal(runId: string, sequence: number) {
    if (filesScopeKey === null) return;
    setArchitectureJump({ key: filesScopeKey, proposal: { runId, sequence } });
    openTool("architecture");
  }
  function openArchitectureReference(reference: string) {
    if (filesScopeKey === null) return;
    const citation = decodeArchitectureCitation(reference);
    if (!citation) return;
    setArchitectureJump({ key: filesScopeKey, citation });
    openTool("architecture");
  }
  const recovery = app.runControlContextValue.draftStartRecovery;
  const attachmentDraft = useTextAttachments(
    app.draftSessionOpen ? "draft" : filesScopeKey, filesScope,
    sessionVisible && !app.runControlContextValue.commandBusy && !scopeBlock && (app.draftSessionOpen
      ? !recovery || recovery.needsOriginalText
      : filesScope !== null && session?.continuation?.available === true),
    app.draftSessionOpen ? app.draftAttachments : followUp.attachments,
    app.draftSessionOpen ? app.setDraftAttachments : followUp.setAttachments,
    () => {
      if (!chatVisible) activateDock("chat");
      requestAnimationFrame(() => chatPane.current?.querySelector("textarea")?.focus({ preventScroll: true }));
    },
  );

  const retryGoalList = async () => { if (registry.error) registry.refresh(); else await refreshGoals(); };
  const openOverview = () => {
    setOverviewTarget("heading");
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
      setOverviewTarget("setup");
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
    setSessionTab("Activity");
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
              <Button variant="ghost" size="sm" className="sidebar-brand" aria-label="Open project overview" disabled={activeView === "project" && !opening} title={activeView === "project" && !opening ? "Already on project overview" : "Open project overview"} onClick={openOverview}>
                <picture className="brand-logo dock-brand-day"><source media="(max-width: 879px)" srcSet={markOnLight} /><img className="sidebar-full-logo" src={logoOnLight} alt="" width={124} height={30} /></picture>
                <picture className="brand-logo dock-brand-night"><source media="(max-width: 879px)" srcSet={markOnDark} /><img className="sidebar-full-logo" src={logoOnDark} alt="" width={124} height={30} /></picture>
              </Button>
              <DockButton label="Hide Workspace navigation" className="dock-nav-hide" onClick={() => { setCollapsed(true); requestAnimationFrame(() => sidebarToggle.current?.focus()); }}><X aria-hidden="true" /></DockButton>
            </div>
            <Button variant="ghost" className="workspace-project-name" disabled={activeView === "project" && !opening} title={activeView === "project" && !opening ? "Already on project overview" : workspaceName} aria-label={`Open project overview for ${workspaceName}`} onClick={openOverview}>
              <span className="project-symbol">{workspaceName[0]?.toUpperCase()}</span>
              <span className="project-name-text sidebar-label">{workspaceName}</span>
            </Button>
            <div className="workspace-quick-actions">
              <Button variant="ghost" size="sm" className="workspace-search" title={`Search project goals (${searchShortcut})`} aria-label="Search project goals" aria-haspopup="dialog" aria-expanded={searchOpen} aria-keyshortcuts="Meta+K Control+K" onClick={event => openGoalSearch(event.currentTarget)}>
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
                  pendingGoalId={pendingIntentOfKind(app.runControlContextValue.control.state, "create_session")?.goalId}
                  selectedGoals={app.goalsLoaded ? app.goals : undefined}
                  selectedGoalId={app.selectedGoalId}
                  archiveBusy={app.archiveBusy}
                  onArchiveGoal={(projectId, goal) => app.onChangeArchive(goal, true, projectId)}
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
          <div className="app-frame docked-app" data-focus-region={focused?.region}>
            <main className="docked-body" ref={contentRef} data-room={plan.room} data-activity-width={activityWidth}
              style={{ gridTemplateColumns: pose?.columns ?? plan.columns, gridTemplateAreas: plan.areas }}>
              <section id="dock-workspace" className="docked-slot docked-workspace workspace-sidebar" data-dock-slot="workspace"
                aria-label="Workspace navigation" hidden={!shown("workspace")}>
                {navigation}
              </section>
              {divider("workspace", "Workspace navigation")}
              <TextAttachments.Provider value={attachmentDraft}>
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
                    {focusControl("chat", "Chat")}
                  </header>
                  {sessionVisible && <SessionBoundary label="Conversation" onReload={() => window.location.reload()}>
                    <Popover open={app.modelPickerTarget !== null} onOpenChange={open => { if (!open) app.setModelPickerTarget(null); }}>
                      <GoalSession activeGoal={app.activeGoal} goals={app.goals} workspaceRoot={workspaceRoot}
                        draftText={app.draftText} onDraftTextChange={app.setDraftText}
                        draftSkill={app.draftSkill} onDraftSkillChange={app.setDraftSkill}
                        onSelectGoal={selectGoal} onViewArchitecture={() => openTool("architecture")} onOpenArchitectureReference={openArchitectureReference} onOpenArchitectureProposal={openArchitectureProposal} onChangeArchive={app.onChangeArchive}
                        renderPermissionControl={app.renderPermissionControl} onRevokeExemption={app.revokeExemption}
                        onDeleteGoal={goal => app.onDeleteGoal(goal, () => {
                          followUpDrafts.discard(selectedProjectId ?? "", goal.goalId);
                          openOverview();
                          setOverviewTarget("goals");
                        })} manageBusyId={app.manageBusyId} visibleTab={visibleSessionTab}
                        detailsTarget={visibleDetails ? detailsTarget : null} trajectoryMount={trajectoryMount} planMount={planMount}
                        onOpenTrajectory={target => openInspection("Trajectory", target)} onOpenPlan={() => openInspection("Plan")}
                        projectId={selectedProjectId ?? ""} followUpDrafts={followUpDrafts} questionDrafts={questionDrafts}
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
                        focusComposer={() => {
                          const input = chatPane.current?.querySelector<HTMLTextAreaElement>('textarea[name="intent"]:not(:disabled)');
                          if (!input?.getClientRects().length || input.closest("[inert]")) return false;
                          input.focus({ preventScroll: true });
                          return document.activeElement === input;
                        }}
                        onSelect={app.onSelectModel} onDone={app.onDoneModelPicker} />}
                    </Popover>
                  </SessionBoundary>}
                </section>
                {splitDivider()}
                <div id="dock-main" ref={stagePane} className="docked-slot docked-stage" data-dock-slot="stage" hidden={!plan.hasStage}>
                  <section className="dock-overview" hidden={sessionVisible}>
                    {preferenceNotice !== undefined && <div className="state-stale" role="status">
                      <span>{preferenceNotice}</span><DockButton label="Dismiss layout notice" onClick={() => setPreferenceNotice(undefined)}><X aria-hidden="true" /></DockButton>
                    </div>}
                    {opening ? <div className="ui-empty session-empty" role={openingError ? "alert" : "status"}>
                      {openingError ? <><p>{openingError}</p>
                        <Button variant="ghost" size="sm" onClick={retryGoalList}>Reload goals</Button>
                        <Button variant="ghost" size="sm" onClick={() => { app.closeSession(); openOverview(); }}>Project overview</Button></>
                        : <><span className="loading-mark" /><p>Opening the selected Goal…</p></>}
                    </div> : activeView === "project" && <>
                      {openError && <p className="project-overview-error" role="alert">{openError}</p>}
                      <ProjectOverview landing={overviewTarget} onLanded={() => setOverviewTarget(null)} project={currentProject} goals={app.goals} goalsError={app.goalsError}
                        goalsLoading={currentProject?.state === "opened" && !app.goalsLoaded} onRetryGoals={retryGoalList} onSelectGoal={selectGoal}
                        onNewGoal={() => void startNewGoal()} archiveBusy={app.archiveBusy}
                        onUnarchiveGoal={goal => app.onChangeArchive(goal, false)} />
                    </>}
                  </section>
                  <Tabs className="main-work-area" hidden={!sessionVisible} value={tabs.active ?? ""} activationMode="manual" onValueChange={id => {
                    const target = tabs.tabs.find(tab => tab.id === id);
                    if (!target) return;
                    changeMain(state => activateMainTab(state, target.id));
                    if (target.id !== tabs.active) {
                      setSourceIntent(null);
                      revealMain();
                    }
                  }}>
                    <MainTabStrip state={tabs} editorDrafts={fileEditorDrafts} filesScopeKey={filesScopeKey} onClose={closeTab} onPin={id => {
                      changeMain(state => pinMainTab(state, id)); focusMainTab(id);
                    }} />
                    <div className="main-tab-content">
                      <section className="main-empty ui-empty" hidden={activeTab !== undefined} aria-label="Goal overview" tabIndex={-1} ref={mainEmpty}>
                        <h2>{app.activeGoal ? goalDisplayTitle(app.activeGoal) : "New goal"}</h2>
                        {!filesScope && <p>Open Chat to continue.</p>}
                        <div className="dock-actions">
                          {filesScope && focusControl("main", "Main Work Area")}
                          {filesScope ? <>
                            <DockButton label="Open files" onClick={launchFiles}><FolderTree aria-hidden="true" /></DockButton>
                            <DockButton label="Open Architecture" onClick={() => openTool("architecture")}><Network aria-hidden="true" /></DockButton>
                            {controlsEnabled.has("inspection") && <DockButton label="Open Trajectory" onClick={() => openInspection("Trajectory")}><ListTree aria-hidden="true" /></DockButton>}
                          </> : <DockButton label="Show Chat" onClick={() => activateDock("chat")}><MessageSquare aria-hidden="true" /></DockButton>}
                        </div>
                      </section>
                      <TabsContent value="architecture" forceMount data-main-panel className="docked-architecture" inert={activeTab?.kind !== "architecture"}>
                        <section id="dock-architecture" ref={graphPane} className="main-panel" aria-label="Architecture">
                          {filesScope && (architectureVisible || visitedArchitecture === filesScopeKey) &&
                            <SessionBoundary label="Architecture" onReload={() => window.location.reload()}>
                              <ArchitecturePage key={filesScopeKey!} projectId={filesScope.projectId} goalId={filesScope.goalId}
                                workspace={executionWorkspace} visible={architectureVisible} focusControl={focusControl("main", "Architecture")}
                                transientViewport={focused !== null || pose !== undefined
                                  || pendingViewports.some(item => item.scope === focusScope && graphPane.current?.contains(item.element))}
                                onViewConversation={() => activateDock("chat")}
                                citation={architectureJump?.key === filesScopeKey ? architectureJump?.citation : undefined}
                                canPropose={session?.architectureProposalAvailable === true}
                                proposal={architectureJump?.key === filesScopeKey ? architectureJump.proposal : undefined}
                                onCloseProposal={() => setArchitectureJump(undefined)}
                                onDraftImplementation={session?.proposalOnly === true && attachmentDraft.editable && !attachmentDraft.loading
                                  && attachmentDraft.items.length === 0 ? (selection, review) => {
                                    attachmentDraft.attachArchitectureImplementation(selection.runId, selection.sequence, review.title,
                                      review.layers.map(layer => layer.name + ": " + layer.components.join(", ")).join("\n"));
                                  } : undefined}
                                onOpenArchitectureReference={attachmentDraft.editable && !attachmentDraft.loading && attachmentDraft.items.length < 4
                                  ? (reference, label, preview, propose) => {
                                    attachmentDraft.attachArchitecture(reference, label, preview, propose);
                                    if (propose && attachmentDraft.items.every(item => item.input.kind === "architecture")) {
                                      followUp.selectSkill(undefined);
                                      followUp.update(text => text.trim() ? text : "Propose a virtual architecture grouping based on the scanned dependencies. Do not edit any files.");
                                    }
                                  } : undefined}
                                onOpenSource={(path, anchor, title, trigger) => openFiles({ kind: "function", path, anchor, title }, trigger)} />
                            </SessionBoundary>}
                        </section>
                      </TabsContent>
                      <div id="dock-preview" className="main-preview-group" hidden={mainRegion !== "preview"}>
                        {filesScope && tabs.tabs.filter(tab => tab.kind === "document" || tab.kind === "files").map(tab => {
                          const active = tab.id === tabs.active;
                          const visited = filesScopeKey !== null && visitedDocuments.current.get(filesScopeKey)?.has(tab.id);
                          return <TabsContent value={tab.id} key={tab.id} forceMount data-main-panel inert={!active}>
                            {(active && previewVisible || visited) && <Suspense fallback={<p role="status">Opening File Preview…</p>}>
                              {tab.kind === "document" && tab.target.kind === "changes" ?
                                <RunChanges key={filesScopeKey!} scope={filesScope} target={tab.target}
                                  onClose={() => closeTab(tab.id, true)} focusControl={focusControl("main", "Run changes")} /> :
                                <FilesPane key={filesScopeKey!} scope={filesScope} scopeKey={filesScopeKey!} visible={active && previewVisible}
                                  target={tab.kind === "files" ? { kind: "browse" } : tab.target} editorDrafts={fileEditorDrafts}
                                  onPinDraft={() => changeMain(previous => pinMainTab(previous, tab.id))}
                                  focusControl={focusControl("main", "File Preview")} treeVisible={treeVisible}
                                  focusBack={active && mobile && sourceIntent?.scope === filesScopeKey && sourceIntent?.tabId === tab.id}
                                  onBackToArchitecture={tab.kind === "document" && tab.target.kind === "function" ? () => backToArchitecture(tab.id) : undefined}
                                  onTree={() => activateDock("tree")} />}
                            </Suspense>}
                          </TabsContent>;
                        })}
                      </div>
                      <section id="dock-inspection" className="main-inspection-group" hidden={mainRegion !== "inspection"} aria-label="Run inspection">
                        <TabsContent value="trajectory" forceMount data-main-panel className="docked-inspection" inert={activeTab?.kind !== "trajectory"}>
                          <header className="dock-header"><h2><ListTree aria-hidden="true" />Trajectory</h2>{focusControl("main", "Main Work Area")}</header>
                          <div ref={setTrajectoryMount} className="dock-inspection-body" />
                        </TabsContent>
                        <TabsContent value="plan" forceMount data-main-panel className="docked-inspection" inert={activeTab?.kind !== "plan"}>
                          <header className="dock-header"><h2><ListChecks aria-hidden="true" />Plan</h2>{focusControl("main", "Main Work Area")}</header>
                          <div ref={setPlanMount} className="dock-inspection-body" />
                        </TabsContent>
                      </section>
                    </div>
                  </Tabs>
                </div>
                {divider("tree", "File Tree")}
                <div id="dock-tree" className="docked-slot" data-dock-slot="tree" hidden={!treeVisible}>
                  {filesScope && (treeVisible || visitedTree === filesScopeKey) && <Suspense fallback={<p role="status">Opening File Tree…</p>}>
                    <FileTreePane key={filesScopeKey!} scope={filesScope} visible={treeVisible}
                      selected={activeTab?.kind === "document" && (activeTab.target.kind === "current" || activeTab.target.kind === "function") ? activeTab.target.path : undefined}
                      onChoose={(path, trigger) => openFiles({ kind: "current", path }, trigger, true)} />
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
              </TextAttachments.Provider>
              {app.manageError && <div className="manage-error-overlay" role="alert">{app.manageError}
                <DockButton label="Dismiss Goal error" onClick={app.onClearManageError}><X aria-hidden="true" /></DockButton></div>}
            </main>
            <footer className="dock-strip" aria-label="Workbench controls">
              <div className="dock-actions" role="group" aria-label="Panels">
                <DockButton ref={sidebarToggle} dock="workspace" label="Workspace navigation" aria-controls="dock-workspace"
                  aria-pressed={shown("workspace")} onClick={() => { if (focused !== null) leaveFocus(false); setCollapsed(focused !== null ? false : !collapsed); }}><PanelLeft aria-hidden="true" /></DockButton>
                {sessionVisible && <>
                  <span className="dock-seam" aria-hidden="true" />
                  <DockButton dock="chat" label="Chat" aria-controls="dock-chat" aria-pressed={chatVisible} onClick={() => toggleDock("chat")}><MessageSquare aria-hidden="true" /></DockButton>
                  {plan.room === "narrow" && filesScope && <DockButton label="Main Work Area" aria-pressed={plan.hasStage}
                    onClick={revealMain}><PanelsTopLeft aria-hidden="true" /></DockButton>}
                  <DockButton dock="architecture" label="Architecture" aria-controls="dock-architecture" data-main-current={architectureVisible || undefined}
                    disabled={!filesScope} onClick={() => openTool("architecture")}><Network aria-hidden="true" /></DockButton>
                  <DockButton dock="preview" label="Files" aria-controls="dock-preview" data-main-current={previewVisible || undefined}
                    disabled={!filesScope} onClick={launchFiles}><Code2 aria-hidden="true" /></DockButton>
                  <DockButton dock="tree" label="File Tree" aria-controls="dock-tree" aria-pressed={treeVisible}
                    disabled={!filesScope} onClick={() => toggleDock("tree")}><FolderTree aria-hidden="true" /></DockButton>
                </>}
              </div>
              <div className="dock-actions" role="group" aria-label="Session controls">
                {sessionVisible && !chatVisible && waitingGuide && <>
                  <DockButton label={waitingGuide} className="dock-attention dock-waiting" onClick={() => revealChatControl("waiting")}>
                    <AlertCircle aria-hidden="true" />
                  </DockButton><span className="sr-only" role="status">{waitingGuide}</span>
                </>}
                {!chatVisible && runIsActive && <DockButton label="Show Run controls" onClick={() => revealChatControl("run")}><Activity aria-hidden="true" /></DockButton>}
                {controlsEnabled.has("inspection") && <>
                  <DockButton dock="inspection" label="Trajectory" aria-controls="dock-inspection" data-main-current={shown("inspection") && visibleSessionTab === "Trajectory" || undefined}
                    onClick={() => openInspection("Trajectory")}><ListTree aria-hidden="true" /></DockButton>
                  {session?.goalPlan && <DockButton label="Plan" aria-controls="dock-inspection" data-main-current={shown("inspection") && visibleSessionTab === "Plan" || undefined}
                    onClick={() => openInspection("Plan")}><ListChecks aria-hidden="true" /></DockButton>}
                </>}
                {controlsEnabled.has("details") && <DockButton dock="details" label="Goal information" aria-controls="dock-details"
                  aria-pressed={visibleDetails} onClick={() => toggleDock("details")}><Info aria-hidden="true" /></DockButton>}
                {sessionVisible && session !== null && <DockButton className={stream.state === "linked" ? "dock-connected" : "dock-attention"}
                  label={stream.label} data-dock-connection={stream.state} onClick={() => revealChatControl("connection")}>
                  {stream.state === "linked" ? <Wifi aria-hidden="true" /> : <WifiOff aria-hidden="true" />}</DockButton>}
                <span className="dock-seam" aria-hidden="true" />
                {onOpenAssistant && <DockButton label="Assistant" onClick={onOpenAssistant}><MessageSquare aria-hidden="true" /></DockButton>}
                <DockButton ref={settingsButton} label="Settings" aria-haspopup="dialog" onClick={() => { settingsReturnTarget.current = null; setSettingsOpen(true); }}><Settings aria-hidden="true" /></DockButton>
              </div>
            </footer>
            {searchOpen && <GoalSearch onRestoreFocus={restoreSearchFocus} goals={app.goals}
              unreadableCount={app.unreadableCount} error={app.goalsError} onRetry={app.refreshGoals} onSelect={selectGoal} onClose={() => setSearchOpen(false)} />}
            <AlertDialog open={discardingFile !== null} onOpenChange={open => { if (!open) setDiscardingFile(null); }}>
              <AlertDialogContent onCloseAutoFocus={event => {
                event.preventDefault();
                const returnFocus = discardFileReturn.current;
                if (returnFocus?.isConnected && returnFocus.getClientRects().length) returnFocus.focus({ preventScroll: true });
              }}>
                <AlertDialogTitle>Discard changes and close file?</AlertDialogTitle>
                <AlertDialogDescription>Changes to {discardingFile?.path} are only in this window. The disk file will not change.</AlertDialogDescription>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep editing</AlertDialogCancel>
                  <AlertDialogAction onClick={() => {
                    if (discardingFile?.scope !== currentScope.current) return;
                    fileEditorDrafts.discard(discardingFile.scope, discardingFile.path);
                    finishCloseTab(discardingFile.id, discardingFile.restore);
                  }}>Discard and close</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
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

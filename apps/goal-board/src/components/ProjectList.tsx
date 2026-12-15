import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlertCircle, Archive, ChevronDown, ChevronRight, Ellipsis, Plus } from "lucide-react";
import type { BrowserGoalListItem } from "../../../../packages/web-contracts/src/index";
import { readConnection, readSelectedWorkspaceId, selectWorkspace } from "../api-connection";
import {
  closeProject,
  listProjectGoals,
  openRegisteredProject,
  type DesktopRegisteredProject,
} from "../desktop-projects";
import {
  discardProjectIntent,
  openAndSelectProject,
  readLastProjectId,
  rememberLastProject,
  requestProjectIntent,
  requestSidebarFocus,
  takeProjectIntent,
  takeSidebarFocus,
} from "../desktop-selection";
import {
  describeProjectFailure,
  isFolderSetupFailure,
  folderSetupAction,
  selectProjectRowState,
} from "../desktop-project-presentation";
import { refreshProjectRegistry } from "../hooks/useProjectRegistry";
import { GOAL_ARCHIVE_CHANGED } from "../hooks/useGoals";
import type { WorkspaceView } from "../workspace-view";
import { cardStatusPresentation, goalDisplayTitle, isTerminalRun } from "../types";
import { Button } from "./ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { NewProjectDialog } from "./NewProjectDialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/tooltip";

const PROJECT_CLOSED_EVENT = "lazygoal:project-closed";
const BACKGROUND_GOALS_NOTICE = "Running Goals may continue in the background.";

interface ProjectListProps {
  /** 界面当前查看的项目；没有选择时为 `null`。 */
  readonly selectedProjectId: string | null;
  /** 登记表读取结果；尚未成功读取时为 `null`。 */
  readonly projects: readonly DesktopRegisteredProject[] | null;
  /** 登记表读取失败原因；成功后为 `null`。 */
  readonly registryError: string | null;
  /** 重新读取登记表。 */
  readonly onRefreshRegistry: () => void;
  /** 主内容区当前显示的视图；用于标注当前的项目概览入口。 */
  readonly currentView: WorkspaceView;
  /** 当前项目已加载的 Goal；更新后立即反映在侧栏。 */
  readonly selectedGoals?: readonly BrowserGoalListItem[];
  /** 已发送请求但尚未核实创建的 Goal；只显示提示，不提供导航。 */
  readonly pendingGoalId?: string | undefined;
  /** 当前打开的 Goal。 */
  readonly selectedGoalId?: string | null;
  /** 归档命令必须绑定行所属项目，不切换当前会话。 */
  readonly onArchiveGoal?: (projectId: string, goal: BrowserGoalListItem) => Promise<void>;
  /** 有记录正在归档或恢复时，不再提交第二条命令。 */
  readonly archiveBusy?: boolean;
}

/**
 * 侧栏中的常驻项目列表。
 *
 * @remarks
 * 点击项目名称打开概览，独立箭头只展开或收起 Goal 列表。行尾按钮直接执行标签所指的
 * 动作：添加目录、定位主目录设置或新建 Goal。项目打开失败保留可读的行内原因。
 *
 * 切换项目会重建侧栏，因此键盘操作前记录目标行的 `data-nav-key`，重建后把焦点放回同一行。
 *
 * @example
 * ```tsx
 * <ProjectList selectedProjectId={projectId} projects={projects} registryError={error}
 *   onRefreshRegistry={refresh} currentView="conversation" selectedGoals={goals} selectedGoalId={goalId} />
 * ```
 */
export function ProjectList({
  selectedProjectId,
  projects,
  registryError,
  onRefreshRegistry,
  currentView,
  selectedGoals,
  selectedGoalId,
  pendingGoalId,
  onArchiveGoal,
  archiveBusy = false,
}: ProjectListProps) {
  const [actionError, setActionError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Readonly<Record<string, string>>>({});
  const [busyProjects, setBusyProjects] = useState<ReadonlySet<string>>(new Set());
  const [creatingProject, setCreatingProject] = useState(false);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() =>
    new Set(selectedProjectId === null ? [] : [selectedProjectId]));
  const [goals, setGoals] = useState<Readonly<Record<string, readonly BrowserGoalListItem[]>>>({});
  const [goalErrors, setGoalErrors] = useState<Readonly<Record<string, string>>>({});
  const goalRequests = useRef(new Map<string, number>());
  const rowContainer = useRef<HTMLDivElement>(null);
  const archiveFocus = useRef<{ projectId: string; goalId: string } | null>(null);

  useLayoutEffect(() => {
    const target = archiveFocus.current;
    if (target === null || rowContainer.current === null) return;
    const entries = [...rowContainer.current.querySelectorAll<HTMLElement>("[data-nav-key]")];
    if (entries.some(entry => entry.dataset.navKey === target.projectId + "/" + target.goalId)) return;
    archiveFocus.current = null;
    if (document.activeElement === document.body) {
      entries.find(entry => entry.dataset.navKey === target.projectId + "/project")?.focus({ preventScroll: true });
    }
  });

  useEffect(() => {
    const navKey = takeSidebarFocus();
    if (navKey === null) return;
    const target = [...(rowContainer.current?.querySelectorAll<HTMLElement>("[data-nav-key]") ?? [])]
      .find(element => element.dataset.navKey === navKey);
    target?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    window.addEventListener(PROJECT_CLOSED_EVENT, onRefreshRegistry);
    return () => window.removeEventListener(PROJECT_CLOSED_EVENT, onRefreshRegistry);
  }, [onRefreshRegistry]);

  const openedKey = (projects ?? [])
    .filter((project) => project.state === "opened")
    .map((project) => project.projectId)
    .join(",");

  useEffect(() => {
    if (openedKey.length === 0) return;
    const openedIds = new Set(openedKey.split(","));
    const controllers = new Map<string, AbortController>();
    const refresh = (projectId: string) => {
      controllers.get(projectId)?.abort();
      const requestId = (goalRequests.current.get(projectId) ?? 0) + 1;
      goalRequests.current.set(projectId, requestId);
      const controller = new AbortController();
      listProjectGoals(projectId, controller.signal).then(
        (result) => {
          if (controller.signal.aborted || goalRequests.current.get(projectId) !== requestId) return;
          setGoals((current) => ({ ...current, [projectId]: result.goals }));
          setGoalErrors((current) => {
            if (current[projectId] === undefined) return current;
            const next = { ...current };
            delete next[projectId];
            return next;
          });
        },
        (cause: unknown) => {
          if (controller.signal.aborted || goalRequests.current.get(projectId) !== requestId) return;
          setGoalErrors((current) => ({ ...current, [projectId]: describeProjectFailure(cause) }));
        },
      );
      controllers.set(projectId, controller);
    };
    for (const projectId of openedIds) refresh(projectId);
    const onArchiveChanged = (event: Event) => {
      const projectId = (event as CustomEvent<string>).detail;
      if (openedIds.has(projectId)) refresh(projectId);
    };
    window.addEventListener(GOAL_ARCHIVE_CHANGED, onArchiveChanged);
    return () => {
      window.removeEventListener(GOAL_ARCHIVE_CHANGED, onArchiveChanged);
      for (const controller of controllers.values()) controller.abort();
    };
  }, [openedKey]);

  const projectGoalsFor = (projectId: string): readonly BrowserGoalListItem[] | undefined =>
    projectId === selectedProjectId && selectedGoals !== undefined ? selectedGoals : goals[projectId];

  const setRowError = (projectId: string, message: string | undefined) => {
    setRowErrors((current) => {
      if (message === undefined) {
        if (current[projectId] === undefined) return current;
        const next = { ...current };
        delete next[projectId];
        return next;
      }
      return { ...current, [projectId]: message };
    });
  };

  const setProjectBusy = (projectId: string, busy: boolean) => {
    setBusyProjects((current) => {
      const next = new Set(current);
      if (busy) next.add(projectId);
      else next.delete(projectId);
      return next;
    });
  };

  const openInBackground = async (project: DesktopRegisteredProject): Promise<boolean> => {
    setProjectBusy(project.projectId, true);
    setRowError(project.projectId, undefined);
    try {
      await openRegisteredProject(project.projectId);
      return true;
    } catch (cause) {
      setRowError(project.projectId, describeProjectFailure(cause));
      return false;
    } finally {
      setProjectBusy(project.projectId, false);
      refreshProjectRegistry();
    }
  };

  /**
   * 把项目切换为当前项目；打开失败但可由项目概览修复时仍切换，使概览承载后续操作。
   *
   * @remarks
   * 已经显示且已装配的项目不再重复选择；新建项目会先显示概览但尚未装配，此时仍要打开，
   * 否则行尾 `+` 得到的输入区提交不到任何项目。
   */
  const select = async (project: DesktopRegisteredProject): Promise<void> => {
    if (project.projectId === selectedProjectId && project.state === "opened") return;
    if (project.state === "opened") {
      discardProjectIntent(project.projectId);
      rememberLastProject(project.projectId);
      selectWorkspace(project.projectId);
      return;
    }
    setProjectBusy(project.projectId, true);
    setActionError(null);
    setRowError(project.projectId, undefined);
    try {
      await openAndSelectProject(project);
    } catch (cause) {
      setRowError(project.projectId, describeProjectFailure(cause));
      if (isFolderSetupFailure(cause)) {
        const connection = readConnection();
        if (connection !== undefined && readSelectedWorkspaceId() !== project.projectId) {
          rememberLastProject(project.projectId);
          selectWorkspace(project.projectId);
        }
      }
    } finally {
      setProjectBusy(project.projectId, false);
      refreshProjectRegistry();
    }
  };

  const toggle = async (project: DesktopRegisteredProject): Promise<void> => {
    if (expanded.has(project.projectId)) {
      setExpanded((current) => {
        const next = new Set(current);
        next.delete(project.projectId);
        return next;
      });
      return;
    }
    if (folderSetupAction(project) === null && project.state !== "opened" && !await openInBackground(project)) return;
    setExpanded(current => new Set(current).add(project.projectId));
  };

  const showOverview = async (project: DesktopRegisteredProject) => {
    const connection = readConnection();
    if (project.state !== "opened" && folderSetupAction(project) === null && !await openInBackground(project)) return;
    if (readConnection() !== connection) return;
    requestProjectIntent(project.projectId, { kind: "overview", target: "heading" });
    if (project.projectId !== selectedProjectId) {
      rememberLastProject(project.projectId);
      selectWorkspace(project.projectId);
    }
  };

  const close = async (projectId: string) => {
    const connection = readConnection();
    setProjectBusy(projectId, true);
    setActionError(null);
    setRowError(projectId, undefined);
    try {
      await closeProject(projectId);
      if (readConnection() !== connection) return;
      setExpanded((current) => {
        const next = new Set(current);
        next.delete(projectId);
        return next;
      });
      takeProjectIntent(projectId);
      if (readLastProjectId() === projectId) rememberLastProject(null);
      if (readSelectedWorkspaceId() === projectId) selectWorkspace(null);
    } catch (cause) {
      setActionError(describeProjectFailure(cause));
    } finally {
      setProjectBusy(projectId, false);
      if (readConnection() === connection) window.dispatchEvent(new Event(PROJECT_CLOSED_EVENT));
    }
  };

  const createDraft = async (project: DesktopRegisteredProject) => {
    const connection = readConnection();
    const setup = folderSetupAction(project);
    if (!setup && project.state !== "opened" && !await openInBackground(project)) return;
    if (readConnection() !== connection) return;
    if (!setup && project.projectId !== selectedProjectId) requestSidebarFocus(`${project.projectId}/new`);
    requestProjectIntent(project.projectId, setup === null ? { kind: "draft" }
      : { kind: "overview", target: setup === "Add folder…" ? "add-folder" : "setup" });
    if (project.projectId !== selectedProjectId) {
      rememberLastProject(project.projectId);
      selectWorkspace(project.projectId);
    }
  };

  const openGoal = async (project: DesktopRegisteredProject, goalId: string) => {
    if (project.projectId !== selectedProjectId) requestSidebarFocus(`${project.projectId}/${goalId}`);
    requestProjectIntent(project.projectId, { kind: "goal", goalId });
    await select(project);
  };

  return (
    <div className="workspace-projects project-list" ref={rowContainer}>
      <div className="project-list-heading">
        <span className="project-list-section">Projects</span>
        <Button
          variant="ghost"
          size="sm"
          className="icon project-list-new-project"
          aria-label="New project"
          title="New project"
          onClick={() => setCreatingProject(true)}
        >
          <Plus size={12} aria-hidden="true" />
        </Button>
      </div>
      <NewProjectDialog open={creatingProject} onOpenChange={setCreatingProject} />
      {actionError !== null && <p className="sidebar-empty project-list-error" role="alert">{actionError}</p>}
      {registryError !== null && (
        <p className="sidebar-empty project-list-error" role="alert">
          {registryError}
          <Button variant="ghost" size="sm" type="button" onClick={onRefreshRegistry}>Retry</Button>
        </p>
      )}
      {projects === null && registryError === null && <p className="sidebar-empty">Loading projects…</p>}
      {projects !== null && projects.length === 0 && (
        <p className="sidebar-empty">No projects yet.</p>
      )}
      {projects !== null && projects.length > 0 && (
        <nav className="project-list-items" aria-label="Projects">
          {projects.map((project) => {
            const row = selectProjectRowState(project, selectedProjectId);
            const isExpanded = expanded.has(project.projectId);
            const rowError = rowErrors[project.projectId];
            const projectGoals = project.state === "opened" ? projectGoalsFor(project.projectId) : undefined;
            const pendingCreation = project.projectId === selectedProjectId && pendingGoalId !== undefined
              && !projectGoals?.some(goal => goal.goalId === pendingGoalId);
            const busy = busyProjects.has(project.projectId);
            const notice = rowError ?? row.notice;
            const newGoalLabel = `${folderSetupAction(project) ?? "New goal"} in ${row.name}`;
            return (
              <div className={`project-list-row${row.current ? " current" : ""}`} key={project.projectId}>
                <div className="project-list-row-main">
                  <Button type="button" size="sm" variant="ghost" className="project-list-chevron"
                    aria-label={`${isExpanded ? "Collapse" : "Expand"} goals in ${row.name}`}
                    aria-expanded={isExpanded} aria-controls={isExpanded ? `project-goals-${project.projectId}` : undefined}
                    disabled={busy} onClick={() => void toggle(project)}>
                    {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </Button>
                  <TooltipProvider delayDuration={250}><Tooltip>
                  <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="project-list-name"
                    data-nav-key={`${project.projectId}/project`}
                    aria-current={row.current && currentView === "project" ? "page" : undefined}
                    aria-label={notice === undefined ? row.name : `${row.name}: ${notice}`}
                    disabled={busy}
                    onClick={() => void showOverview(project)}
                  >
                    <span className="project-list-label">{row.name}</span>
                    {notice !== undefined && (
                      <AlertCircle size={12} aria-hidden="true" className="project-list-badge" />
                    )}
                  </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right" align="start" collisionPadding={12} className="project-card">
                    <strong>{row.name}</strong>
                    <span>{projectGoals === undefined
                      ? goalErrors[project.projectId] ?? (project.state === "opened" ? "Loading goals…" : "Open project to load goals")
                      : `${projectGoals.filter(goal => !goal.archived).length} goals`}</span>
                    {project.folders.map(folder => (
                      <span className="project-card-path" key={folder.folderId}>{folder.path}</span>
                    ))}
                    {notice !== undefined && <span className="project-card-error">{notice}</span>}
                  </TooltipContent>
                  </Tooltip></TooltipProvider>
                  <div className="project-list-row-tail">
                    {project.state === "opened" && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="icon project-list-action"
                            aria-label={`Actions for ${row.name}`}
                            disabled={busy}
                          >
                            <Ellipsis aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" side="right" sideOffset={6}>
                          <DropdownMenuItem onSelect={() => void close(project.projectId)} aria-label="Close project"
                            aria-description={BACKGROUND_GOALS_NOTICE} className="project-close-action">
                            Close project
                            <span>{BACKGROUND_GOALS_NOTICE}</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="icon project-list-action project-list-create"
                      data-nav-key={`${project.projectId}/new`}
                      aria-label={newGoalLabel}
                      title={newGoalLabel}
                      disabled={busy}
                      onClick={() => void createDraft(project)}
                    >
                      <Plus size={13} aria-hidden="true" />
                    </Button>
                  </div>
                </div>
                {isExpanded && (
                  <div className="project-list-goals" id={`project-goals-${project.projectId}`}>
                    {goalErrors[project.projectId] !== undefined && (
                      <p className="sidebar-empty" role="alert">{goalErrors[project.projectId]}</p>
                    )}
                    {goalErrors[project.projectId] === undefined && project.state === "opened" && projectGoals === undefined && (
                      <p className="sidebar-empty" role="status">Loading goals…</p>
                    )}
                    {pendingCreation && (
                      <p className="sidebar-empty">Creating Goal…</p>
                    )}
                    {goalErrors[project.projectId] === undefined && projectGoals?.length === 0 && !pendingCreation && (
                      <p className="sidebar-empty">No goals yet.</p>
                    )}
                    {(projectGoals ?? []).filter(goal => !goal.archived).map((goal) => {
                      const status = cardStatusPresentation(goal.runStatus, goal.execution?.state, goal.waitingFor);
                      const attention = (goal.runStatus === "waiting" && goal.waitingFor !== undefined)
                        || goal.runStatus === "failed" || status.label === "Interrupted";
                      const canArchive = isTerminalRun(goal.runStatus) && goal.execution?.state === "inactive";
                      return (
                        <div className="project-list-goal-row" key={goal.goalId}>
                          <Button variant="ghost" size="sm" className="project-list-goal"
                            data-attention={attention ? "" : undefined} title={goal.intent}
                            data-nav-key={`${project.projectId}/${goal.goalId}`}
                            aria-current={project.projectId === selectedProjectId && selectedGoalId === goal.goalId ? "true" : undefined}
                            disabled={busy} onClick={() => void openGoal(project, goal.goalId)}>
                            <span className="recent-title">{goalDisplayTitle(goal)}</span>
                            {attention && <small className={`goal-list-status ${status.className}`}>{status.label}</small>}
                          </Button>
                          {onArchiveGoal && <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button type="button" variant="ghost" size="sm" className="icon project-list-action"
                                aria-label={`Goal actions for ${goalDisplayTitle(goal)}`} disabled={busy}>
                                <Ellipsis aria-hidden="true" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" side="right" sideOffset={6}>
                              <DropdownMenuItem disabled={archiveBusy || !canArchive}
                                onSelect={() => {
                                  archiveFocus.current = { projectId: project.projectId, goalId: goal.goalId };
                                  void onArchiveGoal(project.projectId, goal);
                                }}>
                                <Archive aria-hidden="true" /> Archive
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      )}
    </div>
  );
}

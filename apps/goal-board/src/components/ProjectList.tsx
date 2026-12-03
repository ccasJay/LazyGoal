import { useEffect, useRef, useState } from "react";
import { AlertCircle, Ellipsis, Folder, FolderOpen, Plus } from "lucide-react";
import type { BrowserGoalListItem } from "../../../../packages/web-contracts/src/index";
import { readConnection, readSelectedWorkspaceId, selectWorkspace } from "../api-connection";
import {
  closeProject,
  listProjectGoals,
  listProjectRegistry,
  openRegisteredProject,
  type DesktopRegisteredProject,
} from "../desktop-projects";
import {
  addAndSelectProject,
  chooseProjectDirectory,
  discardProjectIntent,
  openAndSelectProject,
  readLastProjectId,
  rememberLastProject,
  requestProjectIntent,
  takeProjectIntent,
} from "../desktop-selection";
import { describeProjectFailure, describeProjectState, projectName } from "../desktop-project-presentation";
import { goalDisplayTitle, statusClass, statusFromRun } from "../types";
import { Button } from "./ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/tooltip";

/** 一个项目中展示在侧栏的 Goal 数量上限。 */
const GOALS_PER_PROJECT = 6;
const PROJECT_CLOSED_EVENT = "lazygoal:project-closed";

interface ProjectListProps {
  /** 当前界面正在查看的项目；没有选择时为 `null`。 */
  readonly selectedWorkspaceId: string | null;
  /** 当前项目已加载的 Goal；更新后立即反映在侧栏。 */
  readonly selectedGoals?: readonly BrowserGoalListItem[];
  /** 当前打开的 Goal。 */
  readonly selectedGoalId?: string | null;
}

/**
 * 侧栏中的常驻项目列表。
 *
 * @remarks
 * 列表读取宿主的项目登记表，与当前是否打开无关：项目可以在未打开时展开，展开会按该项目
 * 的 `workspaceId` 单独打开实例并读取 Goal。每一行末尾的 `+` 明确为该行项目创建草稿，
 * 即使界面正在查看另一个项目。项目不可用时在名称旁提示并允许重试；读取失败只影响该行。
 * 行内菜单关闭项目后保留登记项，当前项目关闭后回到无项目选中的工作台。Recents 只汇总
 * 已打开项目的未归档 Goal。
 *
 * @example
 * ```tsx
 * <ProjectList selectedWorkspaceId={selectedWorkspaceId} />
 * ```
 */
export function ProjectList({ selectedWorkspaceId, selectedGoals, selectedGoalId }: ProjectListProps) {
  const [projects, setProjects] = useState<readonly DesktopRegisteredProject[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Readonly<Record<string, string>>>({});
  const [busyProjects, setBusyProjects] = useState<ReadonlySet<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() =>
    new Set(selectedWorkspaceId === null ? [] : [selectedWorkspaceId]));
  const [goals, setGoals] = useState<Readonly<Record<string, readonly BrowserGoalListItem[]>>>({});
  const [goalErrors, setGoalErrors] = useState<Readonly<Record<string, string>>>({});
  const goalRequests = useRef(new Map<string, number>());

  useEffect(() => {
    const refresh = () => setReloadToken((value) => value + 1);
    window.addEventListener(PROJECT_CLOSED_EVENT, refresh);
    return () => window.removeEventListener(PROJECT_CLOSED_EVENT, refresh);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    listProjectRegistry(controller.signal).then(
      (value) => {
        if (controller.signal.aborted) return;
        setProjects(value);
        setListError(null);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setListError(describeProjectFailure(cause));
      },
    );
    return () => controller.abort();
  }, [reloadToken]);

  const openedKey = (projects ?? [])
    .filter((project) => project.state === "opened")
    .map((project) => project.workspaceId)
    .join(",");

  useEffect(() => {
    const opened = new Set(openedKey.length === 0 ? [] : openedKey.split(","));
    const targets = [...opened];
    if (targets.length === 0) return;
    const controllers = targets.map((workspaceId) => {
      const requestId = (goalRequests.current.get(workspaceId) ?? 0) + 1;
      goalRequests.current.set(workspaceId, requestId);
      const controller = new AbortController();
      listProjectGoals(workspaceId, controller.signal).then(
        (result) => {
          if (controller.signal.aborted || goalRequests.current.get(workspaceId) !== requestId) return;
          setGoals((current) => ({ ...current, [workspaceId]: result.goals }));
          setGoalErrors((current) => {
            if (current[workspaceId] === undefined) return current;
            const next = { ...current };
            delete next[workspaceId];
            return next;
          });
        },
        (cause: unknown) => {
          if (controller.signal.aborted || goalRequests.current.get(workspaceId) !== requestId) return;
          setGoalErrors((current) => ({ ...current, [workspaceId]: describeProjectFailure(cause) }));
        },
      );
      return controller;
    });
    return () => { for (const controller of controllers) controller.abort(); };
  }, [openedKey]);

  const projectGoalsFor = (workspaceId: string) => workspaceId === selectedWorkspaceId && selectedGoals !== undefined
    ? selectedGoals : goals[workspaceId];
  const recentGoals = (projects ?? []).filter(project => project.state === "opened").flatMap(project =>
    (projectGoalsFor(project.workspaceId) ?? [])
      .filter(goal => !goal.archived)
      .map(goal => ({ project, goal })),
  ).sort((a, b) => b.goal.updatedAt.localeCompare(a.goal.updatedAt)).slice(0, 12);

  const setRowError = (workspaceId: string, message: string | undefined) => {
    setRowErrors((current) => {
      if (message === undefined) {
        if (current[workspaceId] === undefined) return current;
        const next = { ...current };
        delete next[workspaceId];
        return next;
      }
      return { ...current, [workspaceId]: message };
    });
  };

  const setProjectBusy = (workspaceId: string, busy: boolean) => {
    setBusyProjects((current) => {
      const next = new Set(current);
      if (busy) next.add(workspaceId);
      else next.delete(workspaceId);
      return next;
    });
  };

  const openInBackground = async (project: DesktopRegisteredProject): Promise<boolean> => {
    setProjectBusy(project.workspaceId, true);
    setRowError(project.workspaceId, undefined);
    try {
      await openRegisteredProject(project.workspaceId);
      return true;
    } catch (cause) {
      setRowError(project.workspaceId, describeProjectFailure(cause));
      return false;
    } finally {
      setProjectBusy(project.workspaceId, false);
      setReloadToken((value) => value + 1);
    }
  };

  const toggle = async (project: DesktopRegisteredProject) => {
    if (project.state === "opened" && expanded.has(project.workspaceId)) {
      setExpanded((current) => {
        const next = new Set(current);
        next.delete(project.workspaceId);
        return next;
      });
      return;
    }
    if (project.state !== "opened" && !await openInBackground(project)) return;
    setExpanded((current) => new Set(current).add(project.workspaceId));
  };

  const select = async (project: DesktopRegisteredProject) => {
    if (project.workspaceId === selectedWorkspaceId && project.state === "opened") return;
    if (project.state === "opened") {
      discardProjectIntent(project.workspaceId);
      rememberLastProject(project.workspaceId);
      selectWorkspace(project.workspaceId);
      return;
    }
    setProjectBusy(project.workspaceId, true);
    setActionError(null);
    setRowError(project.workspaceId, undefined);
    try {
      await openAndSelectProject(project.workspaceId);
    } catch (cause) {
      setRowError(project.workspaceId, describeProjectFailure(cause));
    } finally {
      setProjectBusy(project.workspaceId, false);
      setReloadToken((value) => value + 1);
    }
  };

  const close = async (workspaceId: string) => {
    const connection = readConnection();
    setProjectBusy(workspaceId, true);
    setActionError(null);
    setRowError(workspaceId, undefined);
    try {
      await closeProject(workspaceId);
      if (readConnection() !== connection) return;

      setProjects((current) => current?.map(project => project.workspaceId === workspaceId
        ? { workspaceId, workspaceRoot: project.workspaceRoot, state: "closed" }
        : project) ?? null);
      setExpanded((current) => {
        const next = new Set(current);
        next.delete(workspaceId);
        return next;
      });
      takeProjectIntent(workspaceId);
      if (readLastProjectId() === workspaceId) rememberLastProject(null);
      if (readSelectedWorkspaceId() === workspaceId) selectWorkspace(null);
    } catch (cause) {
      setActionError(describeProjectFailure(cause));
    } finally {
      setProjectBusy(workspaceId, false);
      // 切换项目会重建侧栏，关闭结果仍须通知当前挂载的列表。
      if (readConnection() === connection) window.dispatchEvent(new Event(PROJECT_CLOSED_EVENT));
    }
  };

  const createDraft = async (project: DesktopRegisteredProject) => {
    requestProjectIntent(project.workspaceId, { kind: "draft" });
    await select(project);
  };

  const openGoal = async (project: DesktopRegisteredProject, goalId: string) => {
    requestProjectIntent(project.workspaceId, { kind: "goal", goalId });
    await select(project);
  };

  const add = async () => {
    if (adding) return;
    setAdding(true);
    setActionError(null);
    try {
      const directory = await chooseProjectDirectory();
      if (directory === null) return;
      await addAndSelectProject(directory);
    } catch (cause) {
      setActionError(describeProjectFailure(cause));
    } finally {
      setAdding(false);
      setReloadToken((value) => value + 1);
    }
  };

  return (
    <div className="workspace-projects project-list">
      <Button
        variant="ghost"
        size="sm"
        className="sidebar-section-toggle"
        aria-label="Open project"
        title="Open project"
        disabled={adding}
        onClick={() => void add()}
      >
        <span>{adding ? "Opening project…" : "Projects"}</span>
        <Plus size={12} className="sidebar-label project-list-add" aria-hidden="true" />
      </Button>
      {actionError !== null && <p className="sidebar-empty project-list-error" role="alert">{actionError}</p>}
      {listError !== null && (
        <p className="sidebar-empty project-list-error" role="alert">
          {listError}
          <Button variant="ghost" size="sm" type="button" onClick={() => setReloadToken((value) => value + 1)}>Retry</Button>
        </p>
      )}
      {projects === null && listError === null && <p className="sidebar-empty">Loading projects…</p>}
      {projects !== null && projects.length === 0 && (
        <p className="sidebar-empty">No projects yet.</p>
      )}
      {projects !== null && projects.length > 0 && (
        <nav className="project-list-items" aria-label="Projects">
          {projects.map((project) => {
            const name = projectName(project.workspaceRoot);
            const isExpanded = project.state === "opened" && expanded.has(project.workspaceId);
            const reason = describeProjectState(project);
            const rowError = rowErrors[project.workspaceId];
            const projectGoals = project.state === "opened" ? projectGoalsFor(project.workspaceId) : undefined;
            const busy = busyProjects.has(project.workspaceId);
            return (
              <div className={`project-list-row${project.state === "opened" ? " is-opened" : ""}`} key={project.workspaceId}>
                <div className="project-list-row-main">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="icon project-list-disclosure"
                    aria-label={isExpanded ? `Collapse ${name}` : `Expand ${name}`}
                    aria-expanded={isExpanded}
                    aria-controls={`project-goals-${project.workspaceId}`}
                    disabled={busy}
                    onClick={() => void toggle(project)}
                  >
                    {isExpanded ? <FolderOpen size={15} aria-hidden="true" /> : <Folder size={15} aria-hidden="true" />}
                  </Button>
                  <TooltipProvider delayDuration={250}><Tooltip>
                  <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="project-list-name"
                    aria-label={`${name}${rowError ?? reason ? `: ${rowError ?? reason}` : ""}`}
                    aria-current={project.workspaceId === selectedWorkspaceId ? "page" : undefined}
                    disabled={busy}
                    onClick={() => void select(project)}
                  >
                    <span className="project-list-label">{name}</span>
                    {(rowError !== undefined || reason !== undefined) && (
                      <AlertCircle size={12} aria-hidden="true" className="project-list-badge" />
                    )}
                  </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right" align="start" collisionPadding={12} className="project-card">
                    <strong>{name}</strong>
                    <span>{projectGoals === undefined
                      ? goalErrors[project.workspaceId] ?? (project.state === "opened" ? "Loading goals…" : "Open project to load goals")
                      : `${projectGoals.filter(goal => !goal.archived).length} goals`}</span>
                    <span className="project-card-path">{project.workspaceRoot}</span>
                    {(rowError ?? reason) && <span className="project-card-error">{rowError ?? reason}</span>}
                  </TooltipContent>
                  </Tooltip></TooltipProvider>
                  {project.state === "opened" && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="icon project-list-action"
                          aria-label={`Actions for ${name}`}
                          disabled={busy}
                        >
                          <Ellipsis aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" side="right" sideOffset={6}>
                        <DropdownMenuItem onSelect={() => void close(project.workspaceId)}>
                          Close project
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="icon project-list-action"
                    aria-label={`New goal in ${name}`}
                    title={`New goal in ${name}`}
                    disabled={busy}
                    onClick={() => void createDraft(project)}
                  >
                    <Plus size={13} aria-hidden="true" />
                  </Button>
                </div>
                {isExpanded && (
                  <div className="project-list-goals" id={`project-goals-${project.workspaceId}`}>
                    {goalErrors[project.workspaceId] !== undefined && (
                      <p className="sidebar-empty" role="alert">{goalErrors[project.workspaceId]}</p>
                    )}
                    {goalErrors[project.workspaceId] === undefined && projectGoals?.length === 0 && (
                      <p className="sidebar-empty">No goals yet.</p>
                    )}
                    {(projectGoals ?? []).filter(goal => !goal.archived).slice(0, GOALS_PER_PROJECT).map((goal) => (
                      <Button
                        variant="ghost"
                        size="sm"
                        key={goal.goalId}
                        title={goal.intent}
                        aria-current={project.workspaceId === selectedWorkspaceId && selectedGoalId === goal.goalId ? "page" : undefined}
                        disabled={busy}
                        onClick={() => void openGoal(project, goal.goalId)}
                      >
                        <span className={`status-dot ${statusClass(statusFromRun(goal.runStatus))}`} aria-hidden="true" />
                        <span className="recent-title">{goalDisplayTitle(goal)}</span>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      )}
      {openedKey !== "" && <p className="sidebar-empty">Running Goals may continue in the background after closing a project.</p>}
      <div className="project-recents-heading">Recents</div>
      <nav className="workspace-recent" aria-label="Recent goals">
        {recentGoals.map(({ project, goal }) => (
          <Button variant="ghost" size="sm" key={`${project.workspaceId}:${goal.goalId}`}
            title={goal.intent} aria-current={project.workspaceId === selectedWorkspaceId && selectedGoalId === goal.goalId ? "page" : undefined}
            disabled={busyProjects.has(project.workspaceId)}
            onClick={() => void openGoal(project, goal.goalId)}>
            <span className="recent-title">{goalDisplayTitle(goal)}</span>
          </Button>
        ))}
      </nav>
    </div>
  );
}

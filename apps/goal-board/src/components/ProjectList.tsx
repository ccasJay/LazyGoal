import { useEffect, useRef, useState } from "react";
import { AlertCircle, ChevronRight, FolderPlus, Plus } from "lucide-react";
import type { BrowserGoalListItem } from "../../../../packages/web-contracts/src/index";
import { selectWorkspace } from "../api-connection";
import {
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
  rememberLastProject,
  requestProjectIntent,
} from "../desktop-selection";
import { describeProjectFailure, describeProjectState, projectName } from "../desktop-project-presentation";
import { goalDisplayTitle, statusClass, statusFromRun } from "../types";
import { Button } from "./ui/button";

/** 一个项目中展示在侧栏的 Goal 数量上限。 */
const GOALS_PER_PROJECT = 6;

interface ProjectListProps {
  /** 当前界面正在查看的项目；没有选择时为 `null`。 */
  readonly selectedWorkspaceId: string | null;
}

/**
 * 侧栏中的常驻项目列表。
 *
 * @remarks
 * 列表读取宿主的项目登记表，与当前是否打开无关：项目可以在未打开时展开，展开会按该项目
 * 的 `workspaceId` 单独打开实例并读取 Goal。每一行末尾的 `+` 明确为该行项目创建草稿，
 * 即使界面正在查看另一个项目。项目不可用时行内保留原因与重试入口；读取失败只影响该行。
 *
 * @example
 * ```tsx
 * <ProjectList selectedWorkspaceId={selectedWorkspaceId} />
 * ```
 */
export function ProjectList({ selectedWorkspaceId }: ProjectListProps) {
  const [projects, setProjects] = useState<readonly DesktopRegisteredProject[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Readonly<Record<string, string>>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() =>
    new Set(selectedWorkspaceId === null ? [] : [selectedWorkspaceId]));
  const [goals, setGoals] = useState<Readonly<Record<string, readonly BrowserGoalListItem[]>>>({});
  const [goalErrors, setGoalErrors] = useState<Readonly<Record<string, string>>>({});
  const goalRequests = useRef(new Map<string, number>());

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
    const targets = [...expanded].filter((workspaceId) => opened.has(workspaceId));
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
  }, [expanded, openedKey]);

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

  const openInBackground = async (project: DesktopRegisteredProject): Promise<boolean> => {
    setBusyId(project.workspaceId);
    setRowError(project.workspaceId, undefined);
    try {
      await openRegisteredProject(project.workspaceId);
      return true;
    } catch (cause) {
      setRowError(project.workspaceId, describeProjectFailure(cause));
      return false;
    } finally {
      setBusyId(null);
      setReloadToken((value) => value + 1);
    }
  };

  const toggle = async (project: DesktopRegisteredProject) => {
    if (expanded.has(project.workspaceId)) {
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
    setBusyId(project.workspaceId);
    setRowError(project.workspaceId, undefined);
    try {
      await openAndSelectProject(project.workspaceId);
    } catch (cause) {
      setRowError(project.workspaceId, describeProjectFailure(cause));
    } finally {
      setBusyId(null);
      setReloadToken((value) => value + 1);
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
    setListError(null);
    try {
      const directory = await chooseProjectDirectory();
      if (directory === null) return;
      await addAndSelectProject(directory);
    } catch (cause) {
      setListError(describeProjectFailure(cause));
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
        aria-label="Add project"
        title="Add project directory"
        disabled={adding}
        onClick={() => void add()}
      >
        <FolderPlus size={12} aria-hidden="true" /><span>{adding ? "Adding project…" : "Projects"}</span>
        <Plus size={12} className="sidebar-label project-list-add" aria-hidden="true" />
      </Button>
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
            const isExpanded = expanded.has(project.workspaceId);
            const reason = describeProjectState(project);
            const rowError = rowErrors[project.workspaceId];
            const projectGoals = goals[project.workspaceId] ?? [];
            const busy = busyId === project.workspaceId;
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
                    <ChevronRight size={12} aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="project-list-name"
                    title={project.workspaceRoot}
                    aria-current={project.workspaceId === selectedWorkspaceId ? "page" : undefined}
                    disabled={busy}
                    onClick={() => void select(project)}
                  >
                    <span className={`status-dot ${project.state === "opened" ? "running" : "ready"}`} aria-hidden="true" />
                    <span className="project-list-label">{name}</span>
                    {project.state !== "opened" && project.state !== "closed" && (
                      <AlertCircle size={12} aria-hidden="true" className="project-list-badge" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="icon project-list-create"
                    aria-label={`New goal in ${name}`}
                    title={`New goal in ${name}`}
                    disabled={busy}
                    onClick={() => void createDraft(project)}
                  >
                    <Plus size={13} aria-hidden="true" />
                  </Button>
                </div>
                {(rowError !== undefined || reason !== undefined) && (
                  <p className="project-list-state" role={rowError === undefined ? undefined : "alert"}>
                    {rowError ?? reason}
                    <Button variant="ghost" size="sm" type="button" disabled={busy} onClick={() => void select(project)}>
                      Retry
                    </Button>
                  </p>
                )}
                {isExpanded && (
                  <div className="project-list-goals" id={`project-goals-${project.workspaceId}`}>
                    {goalErrors[project.workspaceId] !== undefined && (
                      <p className="sidebar-empty" role="alert">{goalErrors[project.workspaceId]}</p>
                    )}
                    {goalErrors[project.workspaceId] === undefined && projectGoals.length === 0 && (
                      <p className="sidebar-empty">No goals yet.</p>
                    )}
                    {projectGoals.slice(0, GOALS_PER_PROJECT).map((goal) => (
                      <Button
                        variant="ghost"
                        size="sm"
                        key={goal.goalId}
                        title={goal.intent}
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
    </div>
  );
}

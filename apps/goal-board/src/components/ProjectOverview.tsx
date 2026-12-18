import React, { useLayoutEffect, useRef, useState } from "react";
import { Folder } from "lucide-react";
import type { BrowserGoalListItem } from "../../../../packages/web-contracts/src/index";
import {
  addProjectFolder,
  removeProjectFolder,
  setMainFolder,
  type DesktopProjectFolder,
  type DesktopRegisteredProject,
} from "../desktop-projects";
import {
  describeProjectFailure,
  folderSetupAction,
  describeProjectState,
  mainFolderOf,
  selectFolderRowState,
  selectGoalRowState,
} from "../desktop-project-presentation";
import { chooseProjectDirectory } from "../desktop-selection";
import { refreshProjectRegistry } from "../hooks/useProjectRegistry";
import { cardStatusPresentation, goalDisplayTitle, isTerminalRun } from "../types";
import { Button } from "./ui/button";
import { ContextualActionMenu } from "./ContextualActionMenu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";

const goalDateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/** 项目概览的展示数据与操作入口。 */
export interface ProjectOverviewProps {
  /** 当前项目；登记表尚未读取到该项目时为 `null`。 */
  readonly project: DesktopRegisteredProject | null;
  /** 该项目已读取的 Goal，按服务端顺序展示。 */
  readonly goals: readonly BrowserGoalListItem[];
  /** Goal 列表读取失败原因；成功后为 `null`。 */
  readonly goalsError: string | null;
  /** 首次摘要还未读到；空数组此时不能解释成零个 Goal。 */
  readonly goalsLoading?: boolean;
  readonly onRetryGoals?: () => void;
  /** 打开一个 Goal 会话。 */
  readonly onSelectGoal: (goalId: string) => void;
  /** 用户明确要求的概览落点；添加目录复用主区按钮，其他落点只移动焦点。 */
  readonly landing?: "heading" | "setup" | "add-folder" | "goals" | null;
  /** 落点已挂载且执行后消费一次，不持久化。 */
  readonly onLanded?: () => void;
  /** 从项目主目录开始一个新 Goal。 */
  readonly onNewGoal: () => void;
  /** 恢复本项目已归档的 Goal，不打开会话。 */
  readonly onUnarchiveGoal: (goal: BrowserGoalListItem) => Promise<void>;
  /** 归档或恢复请求尚未结算时禁用恢复操作。 */
  readonly archiveBusy?: boolean;
}

/**
 * 项目概览：展示项目目录与 Goal，并承载目录与主目录的维护入口。
 *
 * @remarks
 * Folders 段显示每个目录的路径、当前 Git 分支与 `Main` 标签，非主目录提供 `Set as main`，
 * 每个目录都可移除；移除前要求确认，说明以该目录启动的 Goal 会保留历史、重新挂载后可继续。
 * 没有目录时提示先添加目录，没有主目录时提示设置主目录。Goals 段列出该项目的 Goal 及其
 * 执行位置，执行目录已脱离项目挂载或已缺失时给出可读提示。目录操作成功后重新读取登记表，
 * 由登记表作为唯一权威结果；失败原因就地报告。
 *
 * @example
 * ```tsx
 * <ProjectOverview project={project} goals={goals} goalsError={null}
 *   onSelectGoal={selectGoal} onNewGoal={startNewGoal} onUnarchiveGoal={unarchiveGoal} />
 * ```
 */
export function ProjectOverview({ project, goals, goalsError, goalsLoading = false, onRetryGoals, onSelectGoal, onNewGoal, onUnarchiveGoal, archiveBusy = false, landing, onLanded }: ProjectOverviewProps) {
  const [busy, setBusy] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<DesktopProjectFolder | null>(null);

  const page = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const setupButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const newGoal = useRef<HTMLButtonElement>(null);
  const archiveToggle = useRef<HTMLButtonElement>(null);
  const restoreFocusFrom = useRef<string | null>(null);

  useLayoutEffect(() => {
    const goalId = restoreFocusFrom.current;
    if (goalId === null || goals.some(goal => goal.goalId === goalId && goal.archived)) return;
    restoreFocusFrom.current = null;
    if (document.activeElement === document.body) archiveToggle.current?.focus();
  }, [goals]);
  const [message, setMessage] = useState<string | null>(null);
  const focusAfterWrite = useRef<{ folderId: string } | "new-goal" | "add" | null>(null);
  const removeTrigger = useRef<HTMLElement | null>(null);
  const pending = useRef(false);

  useLayoutEffect(() => {
    if (!project || !landing || !page.current) return;
    onLanded?.();
    if (landing === "add-folder") {
      addButton.current?.focus();
      addButton.current?.click();
    } else if (landing === "setup") (setupButton.current ?? addButton.current)?.focus();
    else if (landing === "goals") (page.current.querySelector<HTMLElement>(".project-goal-row") ?? newGoal.current ?? heading.current)?.focus();
    else heading.current?.focus();
  }, [project, landing, onLanded]);

  useLayoutEffect(() => {
    const target = focusAfterWrite.current;
    if (busy || !target || !page.current) return;
    let next: HTMLElement | null;
    if (target === "new-goal") next = newGoal.current;
    else if (target === "add") next = addButton.current;
    else {
      const row = Array.from(page.current.querySelectorAll<HTMLElement>("[data-folder-id]"))
        .find(el => el.dataset.folderId === target.folderId);
      next = row?.querySelector<HTMLElement>("[data-set-main]") ?? row ?? null;
    }
    if (!next) return;
    focusAfterWrite.current = null;
    if (document.activeElement === document.body || page.current.contains(document.activeElement)) next.focus();
  }, [project, busy]);

  if (project === null) {
    return <div className="project-page"><div className="ui-empty project-overview-status" role="status">Loading project details…</div></div>;
  }

  const runAction = async (action: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setActionError(null);
    setMessage(null);
    focusAfterWrite.current = null;
    try {
      await action();
    } catch (cause) {
      setMessage(null);
      setActionError(describeProjectFailure(cause));
      focusAfterWrite.current = "add";
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const addFolder = () => runAction(async () => {
    setMessage("Choose a folder…");
    const directory = await chooseProjectDirectory();
    if (!page.current) return;
    if (directory === null) {
      setMessage(null);
      focusAfterWrite.current = "add";
      return;
    }
    const { added, folder } = await addProjectFolder(project.projectId, directory);
    const name = selectFolderRowState(folder, null).label;
    setMessage(added ? `Added ${name}.` : `${name} is already in this project.`);
    focusAfterWrite.current = { folderId: folder.folderId };
    refreshProjectRegistry();
  });

  const removeFolder = (folder: DesktopProjectFolder) => runAction(async () => {
    removeTrigger.current = null;
    setRemoving(null);
    await removeProjectFolder(project.projectId, folder.folderId);
    focusAfterWrite.current = "add";
    refreshProjectRegistry();
  });

  const makeMain = (folder: DesktopProjectFolder) => runAction(async () => {
    await setMainFolder(project.projectId, folder.folderId);
    focusAfterWrite.current = "new-goal";
    setMessage(`${selectFolderRowState(folder, folder.folderId).label} is now the main folder.`);
    refreshProjectRegistry();
  });

  const activeGoals = goals.filter(goal => !goal.archived);
  const archivedGoals = goals.filter(goal => goal.archived);
  const archivedCount = archivedGoals.length;
  const main = mainFolderOf(project);
  const setup = folderSetupAction(project);
  const notice = project.error === "project_main_folder_required" && setup !== null ? undefined : describeProjectState(project);
  const firstAvailable = project.folders.find(folder => !folder.missing);

  return (
    <div className="project-page" ref={page} aria-busy={busy}>
      <h1 className="project-overview-title" tabIndex={-1} ref={heading}>{project.name}</h1>
      {notice !== undefined && <p className="project-overview-notice" role="status">{notice}</p>}
      {message !== null && <p className="project-overview-notice" role="status">{message}</p>}
      {actionError !== null && <p className="project-overview-error" role="alert">{actionError}</p>}

      <section className="project-section" aria-labelledby="project-folders-heading">
        <div className="project-section-head">
          <h2 id="project-folders-heading">Folders</h2>
          <Button variant="outline" size="sm" type="button" ref={addButton} disabled={busy} onClick={() => void addFolder()}>
            Add folder…
          </Button>
        </div>
        {project.folders.map((folder) => {
          const row = selectFolderRowState(folder, project.mainFolderId);
          const canSetMain = row.showSetAsMain && !row.missing;
          return <ContextualActionMenu key={JSON.stringify([project.projectId, folder.folderId])} label={"Folder actions for " + row.label}
            disabled={busy}
            actions={[
              ...(canSetMain ? [{ id: "set-main", label: "Set as main", onSelect: () => void makeMain(folder) }] : []),
              { id: "remove", label: "Remove", destructive: true, movesFocus: true, onSelect: opener => {
                removeTrigger.current = opener;
                setRemoving(folder);
              } },
            ]}
            renderRow={menuButton => <div className="folder-row" data-folder-id={folder.folderId} role="group" aria-label={row.label} tabIndex={-1}>
              <div className="folder-row-info">
                <div className="folder-row-name">
                  <Folder size={14} aria-hidden="true" />
                  <span>{row.label}</span>
                  {row.showMainTag && <span className="tag">Main</span>}
                  {row.missing && <span className="tag tag-missing">Missing</span>}
                </div>
                <code className="folder-row-path">{folder.path}</code>
                <small className="folder-row-branch">{folder.branch ?? "No Git branch"}</small>
              </div>
              <div className="folder-row-actions">
                {setup === "Choose main folder" && canSetMain && (
                  <Button variant="outline" size="sm" type="button" disabled={busy}
                    data-set-main="" ref={setup === "Choose main folder" && folder === firstAvailable ? setupButton : undefined}
                    onClick={() => void makeMain(folder)}>
                    Set as main
                  </Button>
                )}
                {menuButton}
              </div>
            </div>}
          />;
        })}
        {project.folders.length === 0 && (
          <p className="project-section-hint">Add a main folder to start.</p>
        )}
        {setup === "Choose main folder" && main === null && (
          <p className="project-section-hint">Choose a main folder.</p>
        )}
      </section>

      <section className="project-section" aria-labelledby="project-goals-heading">
        <div className="project-section-head">
          <h2 id="project-goals-heading">Goals</h2>
          {setup === null && <Button variant="outline" size="sm" type="button" ref={newGoal} aria-label={`New goal for ${project.name}`} onClick={onNewGoal}>New goal</Button>}
        </div>
        {goalsError !== null && <p className="project-overview-error" role="alert">{goalsError}
          {onRetryGoals && <Button variant="ghost" size="sm" onClick={onRetryGoals}>Reload goals</Button>}
        </p>}
        {goalsError === null && goalsLoading && <p className="project-section-hint" role="status">Loading goals…</p>}
        {setup === null && goalsError === null && !goalsLoading && goals.length === 0 && <p className="project-section-hint">No Goals yet.</p>}
        {goalsError === null && activeGoals.length === 0 && archivedCount > 0 && (
          <p className="project-section-hint">No active goals.</p>
        )}
        {activeGoals.map((goal) => {
          const row = selectGoalRowState(goal, project);
          const status = cardStatusPresentation(goal.runStatus, goal.execution?.state, goal.waitingFor);
          const updated = new Date(goal.updatedAt);
          return (
            <button className="project-goal-row" type="button" key={goal.goalId}
              title={goal.intent} onClick={() => onSelectGoal(goal.goalId)}>
              <span className="project-goal-copy">
                <span className="recent-title">{row.title}</span>
                <span className="project-goal-meta">
                  <small className="project-goal-location" title={row.locationPath}>{row.locationLabel}</small>
                  {Number.isFinite(updated.getTime()) && <time dateTime={goal.updatedAt}>Updated {goalDateFormat.format(updated)}</time>}
                  {row.locationNotice !== undefined && <small className="project-goal-notice">{row.locationNotice}</small>}
                </span>
                {goal.recentArtifactPaths !== undefined && <span className="project-goal-artifacts">
                  <span>Recorded files</span>
                  {goal.recentArtifactPaths.map(path => <span className="project-goal-artifact" key={path} title={path}>
                    {path.split("/").at(-1)}
                  </span>)}
                </span>}
              </span>
              <span className={`goal-list-status ${status.className}`}>
                <span className={`status-dot ${status.className}`} aria-hidden="true" />{status.label}
              </span>
            </button>
          );
        })}
        {(archivedCount > 0 || showArchived) && (
          <Button variant="outline" size="sm" type="button" className="project-archived-toggle" ref={archiveToggle}
            aria-controls="project-archived-goals" aria-expanded={showArchived}
            onClick={() => setShowArchived(value => !value)}>
            {showArchived ? `Archived (${archivedCount})`
              : archivedCount === 1 ? "View 1 archived goal" : `View ${archivedCount} archived goals`}
          </Button>
        )}
        <div id="project-archived-goals" className="project-archived-list" hidden={!showArchived}>
          {showArchived && (archivedCount === 0 ? <p className="project-section-hint">No archived goals.</p>
            : archivedGoals.map(goal => {
              const title = goalDisplayTitle(goal);
              const canRestore = isTerminalRun(goal.runStatus) && goal.execution?.state === "inactive";
              return (
                <div className="project-archived-row" key={goal.goalId}>
                  <button className="project-archived-open" type="button" title={goal.intent}
                    onClick={() => onSelectGoal(goal.goalId)}>
                    <span className="recent-title">{title}</span>
                  </button>
                  <Button variant="outline" size="sm" type="button" aria-label={`Unarchive ${title}`}
                    disabled={!canRestore || archiveBusy} onClick={() => {
                      restoreFocusFrom.current = goal.goalId;
                      void onUnarchiveGoal(goal);
                    }}>Unarchive</Button>
                </div>
              );
            }))}
        </div>
      </section>

      <AlertDialog open={removing !== null} onOpenChange={open => { if (!open) setRemoving(null); }}>
        <AlertDialogContent onCloseAutoFocus={event => {
          event.preventDefault();
          if (removeTrigger.current?.isConnected && !removeTrigger.current.matches(":disabled")) removeTrigger.current.focus();
        }}>
          <AlertDialogHeader>
            <AlertDialogTitle>{removing === null ? "Remove folder" : `Remove ${selectFolderRowState(removing, project.mainFolderId).label}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              Goals that start in this folder keep their history. Reattach the folder to continue them.
              {removing !== null && <code className="folder-row-path">{removing.path}</code>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => { if (removing !== null) void removeFolder(removing); }}
            >
              Remove folder
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

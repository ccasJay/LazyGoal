import { useState, type RefObject } from "react";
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
import { Button } from "./ui/button";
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
  /** 指向当前可用的目录设置按钮，供侧栏导航后聚焦。 */
  readonly folderSetupButton?: RefObject<HTMLButtonElement | null>;
  /** 从项目主目录开始一个新 Goal。 */
  readonly onNewGoal: () => void;
  /** 打开仅显示已归档 Goal 的列表，允许查看其历史。 */
  readonly onViewArchivedGoals: () => void;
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
 *   onSelectGoal={selectGoal} onNewGoal={startNewGoal} onViewArchivedGoals={viewArchivedGoals} />
 * ```
 */
export function ProjectOverview({ project, goals, goalsError, goalsLoading = false, onRetryGoals, onSelectGoal, onNewGoal, onViewArchivedGoals, folderSetupButton }: ProjectOverviewProps) {
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<DesktopProjectFolder | null>(null);

  if (project === null) {
    return (
      <div className="project-page">
        <div className="ui-empty project-overview-status" role="status">Loading project details…</div>
      </div>
    );
  }

  const runAction = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await action();
    } catch (cause) {
      setActionError(describeProjectFailure(cause));
    } finally {
      setBusy(false);
      refreshProjectRegistry();
    }
  };

  const addFolder = async () => {
    if (busy) return;
    setActionError(null);
    let directory: string | null;
    try {
      directory = await chooseProjectDirectory();
    } catch (cause) {
      setActionError(describeProjectFailure(cause));
      return;
    }
    if (directory === null) return;
    await runAction(() => addProjectFolder(project.projectId, directory));
  };

  const removeFolder = async (folder: DesktopProjectFolder) => {
    setRemoving(null);
    await runAction(() => removeProjectFolder(project.projectId, folder.folderId));
  };

  const notice = describeProjectState(project);
  const activeGoals = goals.filter(goal => !goal.archived);
  const archivedCount = goals.length - activeGoals.length;
  const main = mainFolderOf(project);
  const setup = folderSetupAction(project);
  const firstAvailable = project.folders.find(folder => !folder.missing);

  return (
    <div className="project-page">
      <h1 className="project-overview-title">{project.name}</h1>
      {notice !== undefined && <p className="project-overview-notice" role="status">{notice}</p>}
      {actionError !== null && <p className="project-overview-error" role="alert">{actionError}</p>}

      <section className="project-section" aria-labelledby="project-folders-heading">
        <div className="project-section-head">
          <div>
            <h2 id="project-folders-heading">Folders</h2>
            <p className="project-section-hint">New Goals start in the main folder.</p>
          </div>
          <Button variant="outline" size="sm" type="button" ref={setup === "Add folder…" ? folderSetupButton : undefined} disabled={busy} onClick={() => void addFolder()}>
            Add folder…
          </Button>
        </div>
        {project.folders.map((folder) => {
          const row = selectFolderRowState(folder, project.mainFolderId);
          return (
            <div className="folder-row" key={folder.folderId}>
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
                {row.showSetAsMain && !row.missing && (
                  <Button variant="outline" size="sm" type="button" disabled={busy}
                    ref={setup === "Choose main folder" && folder === firstAvailable ? folderSetupButton : undefined}
                    onClick={() => void runAction(() => setMainFolder(project.projectId, folder.folderId))}>
                    Set as main
                  </Button>
                )}
                <Button variant="ghost" size="sm" type="button" className="folder-row-remove" disabled={busy}
                  onClick={() => setRemoving(folder)}>
                  Remove
                </Button>
              </div>
            </div>
          );
        })}
        {project.folders.length === 0 && (
          <p className="project-section-hint">Add a folder to start the first Goal.</p>
        )}
        {setup === "Choose main folder" && main === null && (
          <p className="project-section-hint">Set a main folder to start a new Goal.</p>
        )}
      </section>

      <section className="project-section" aria-labelledby="project-goals-heading">
        <div className="project-section-head">
          <h2 id="project-goals-heading">Goals</h2>
          {setup === null && <Button variant="outline" size="sm" type="button" onClick={onNewGoal}>New goal</Button>}
        </div>
        {project.state === "closed" && setup === null && (
          <p className="project-section-hint">This project is not open. Choose New goal to open it.</p>
        )}
        {goalsError !== null && <p className="project-overview-error" role="alert">{goalsError}
          {onRetryGoals && <Button variant="ghost" size="sm" onClick={onRetryGoals}>Reload goals</Button>}
        </p>}
        {goalsError === null && goalsLoading && <p className="project-section-hint" role="status">Loading goals…</p>}
        {goalsError === null && !goalsLoading && goals.length === 0 && <p className="project-section-hint">No Goals yet.</p>}
        {goalsError === null && activeGoals.length === 0 && archivedCount > 0 && (
          <p className="project-section-hint">No active goals. This project has archived goals.</p>
        )}
        {archivedCount > 0 && (
          <Button variant="outline" size="sm" type="button" onClick={onViewArchivedGoals}>
            {archivedCount === 1 ? "View 1 archived goal" : `View ${archivedCount} archived goals`}
          </Button>
        )}
        {activeGoals.map((goal) => {
          const row = selectGoalRowState(goal, project);
          return (
            <button className="project-goal-row" type="button" key={goal.goalId}
              title={goal.intent} onClick={() => onSelectGoal(goal.goalId)}>
              <span className="recent-title">{row.title}</span>
              <small className="project-goal-location">{row.locationLabel}</small>
              {row.locationNotice !== undefined && <small className="project-goal-notice">{row.locationNotice}</small>}
            </button>
          );
        })}
      </section>

      <AlertDialog open={removing !== null} onOpenChange={open => { if (!open) setRemoving(null); }}>
        <AlertDialogContent>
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

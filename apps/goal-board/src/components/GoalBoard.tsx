import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { NativeSelect, NativeSelectOption } from "./ui/native-select";
import { useMemo, useState } from "react";
import { Clock3, Plus, Search, X } from "lucide-react";
import type { BrowserGoalListItem } from "../../../../packages/web-contracts/src/index";
import { browserApi } from "../api";
import { GoalCard } from "./GoalCard";
import { InboxIcon } from "./MessageComposer";
import {
  type MetricsState,
  type GoalStatus,
  statusClass,
  statuses,
  statusFromRun,
} from "../types";

export function GoalBoard({
  goals,
  unreadableCount,
  metricsByGoal,
  reloadingMetrics,
  onReloadMetrics,
  goalsLoading,
  selectedGoalId,
  onSelectGoal,
  onOpenNewGoalDraft,
  onChangeArchive,
  onDeleteGoal,
  manageBusyId,
  manageError,
  onClearManageError,
  undoArchiveId,
  onRefreshGoals,
  sessionError,
}: {
  goals: readonly BrowserGoalListItem[];
  unreadableCount: number;
  metricsByGoal: Record<string, MetricsState>;
  reloadingMetrics: ReadonlySet<string>;
  onReloadMetrics: (goalId: string) => Promise<void>;
  goalsLoading: boolean;
  selectedGoalId: string | null;
  onSelectGoal: (goalId: string) => void;
  onOpenNewGoalDraft: () => void;
  onChangeArchive: (goal: BrowserGoalListItem, archived: boolean) => Promise<void>;
  onDeleteGoal: (goal: BrowserGoalListItem) => Promise<void>;
  manageBusyId: string | null;
  manageError: string | null;
  onClearManageError: () => void;
  undoArchiveId: string | null;
  onRefreshGoals: () => Promise<void>;
  sessionError: string | null;
}) {
  const [search, setSearch] = useState("");
  const [archivedView, setArchivedView] = useState(false);
  const [chosenStatus, setChosenStatus] = useState<GoalStatus | null>(null);

  const visibleGoals = useMemo(
    () =>
      goals.filter(
        (goal) =>
          goal.archived === archivedView &&
          (goal.title?.toLowerCase().includes(search.toLowerCase()) || goal.intent.toLowerCase().includes(search.toLowerCase()))
      ),
    [goals, search, archivedView]
  );

  const totalCount = useMemo(
    () => goals.filter((goal) => goal.archived === archivedView).length,
    [goals, archivedView]
  );
  const statusCounts = useMemo(() => new Map(statuses.map((status) => [status, visibleGoals.filter((goal) => statusFromRun(goal.runStatus) === status).length])), [visibleGoals]);
  const defaultStatus = (["Needs input", "Running", "Ready", "Stopped", "Completed"] as const).find((status) => (statusCounts.get(status) ?? 0) > 0) ?? "Ready";
  const mobileStatus = chosenStatus ?? defaultStatus;

  return (
    <section className="board-area">
      <div className="ui-toolbar toolbar">
        <strong className="board-title">
          {archivedView ? "Archived" : "All goals"}{" "}
          <span>
            {search.trim().length > 0
              ? `(${visibleGoals.length} / ${totalCount})`
              : totalCount}
          </span>
        </strong>
        <div className="ui-segmented view-segmented" role="group" aria-label="Goal visibility">
          <Button variant="ghost" size="sm" type="button" aria-pressed={!archivedView} onClick={() => { setArchivedView(false); setChosenStatus(null); }}>Active</Button>
          <Button variant="ghost" size="sm" type="button" aria-pressed={archivedView} onClick={() => { setArchivedView(true); setChosenStatus(null); }}>Archived ({goals.filter((goal) => goal.archived).length})</Button>
        </div>
        <Label className="search" htmlFor="goal-board-search">
          <Search size={14} />
          <Input
            id="goal-board-search"
            name="search"
            aria-label="Filter goals"
            placeholder="Filter goals…"
            value={search}
            onChange={(event) => { setSearch(event.target.value); setChosenStatus(null); }}
          />
        </Label>
        {search && (
          <Button variant="ghost" size="sm"
            className="icon"
            aria-label="Clear search"
            title="Clear search"
            onClick={() => setSearch("")}
          >
            <X size={14} />
          </Button>
        )}
        <Button variant="ghost" size="sm"
          className="icon refresh-button"
          aria-label="Refresh goals"
          onClick={() => void onRefreshGoals()}
        >
          <Clock3 size={14} />
        </Button>
      </div>
      {sessionError && selectedGoalId === null && (
        <div className="ui-feedback page-error" role="alert">
          <span>{sessionError}</span>
          {browserApi.hasAccessToken && (
            <Button variant="ghost" size="sm" onClick={() => void onRefreshGoals()}>Retry</Button>
          )}
        </div>
      )}
      {manageError && (
        <div className="ui-feedback page-error" role="alert">
          <span>{manageError}</span>
          <Button variant="ghost" size="sm" onClick={onClearManageError}>Dismiss</Button>
        </div>
      )}
      {undoArchiveId && !archivedView && (
        <div className="archive-notice" role="status">
          Goal archived.{" "}
          <Button variant="ghost" size="sm"
            onClick={() => {
              const goal = goals.find((item) => item.goalId === undoArchiveId);
              if (goal) void onChangeArchive(goal, false);
            }}
          >
            Undo
          </Button>
        </div>
      )}
      {unreadableCount > 0 && (
        <div className="list-notice" role="status">
          {unreadableCount} saved Goal{unreadableCount === 1 ? "" : "s"} could not be read because the
          local snapshots are not compatible with this version.
        </div>
      )}
      {goalsLoading ? (
        <div className="ui-empty board-empty">
          <span className="loading-mark" />
          <p>Loading saved Goals…</p>
        </div>
      ) : goals.filter((goal) => goal.archived === archivedView).length === 0 && !sessionError ? (
        <div className="ui-empty board-empty">
          <InboxIcon />
          <h2>
            {archivedView
              ? "No archived Goals"
              : unreadableCount > 0
                ? "No readable saved Goals"
                : "No saved Goals yet"}
          </h2>
          {unreadableCount > 0 && !archivedView && (
            <p>The saved Goals above could not be read; create a Goal to start a new session.</p>
          )}
          {!archivedView && (
            <Button variant="ghost" size="sm"
              className="primary"
              onClick={onOpenNewGoalDraft}
              disabled={!browserApi.hasAccessToken}
            >
              <Plus size={14} /> New goal
            </Button>
          )}
        </div>
      ) : visibleGoals.length === 0 && !sessionError ? (
        <div className="ui-empty board-empty">
          <Search size={26} />
          <h2>No matching Goals</h2>
          <p>Clear the search to see saved Goals.</p>
        </div>
      ) : (
        <>
        <div className="board-status-filter">
          <NativeSelect aria-label="Goal status" value={mobileStatus} onChange={(event) => setChosenStatus(event.target.value as GoalStatus)}>
            {statuses.map((status) => <NativeSelectOption key={status} value={status}>{status} ({statusCounts.get(status)})</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <div className="board">
          {statuses.map((status) => {
            const statusGoals = visibleGoals.filter((item) => statusFromRun(item.runStatus) === status);

            return (
              <section className={`column ${statusClass(status)}${statusGoals.length === 0 ? " is-empty" : ""}${status === mobileStatus ? " is-mobile-selected" : ""}`} key={status}>
                <div className="column-heading">
                  <span className="status-dot" />
                  <h2>{status}</h2>
                  <span className="count">{statusGoals.length}</span>
                </div>
                <div className="cards">
                  {statusGoals.map((goal) => (
                    <GoalCard
                      key={goal.goalId}
                      goal={goal}
                      metrics={metricsByGoal[goal.goalId]}
                      reloadingMetrics={reloadingMetrics.has(goal.goalId)}
                      onReloadMetrics={() => void onReloadMetrics(goal.goalId)}
                      selected={selectedGoalId === goal.goalId}
                      onSelect={() => onSelectGoal(goal.goalId)}
                      busy={manageBusyId === goal.goalId}
                      onArchive={() => void onChangeArchive(goal, !goal.archived)}
                      onDelete={() => void onDeleteGoal(goal)}
                    />
                  ))}
                  {statusGoals.length === 0 && (
                    <div className="empty-column">No goals here</div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
        </>
      )}
    </section>
  );
}


import { useState } from "react";
import type { BrowserGoalListItem } from "../../../../packages/web-contracts/src/index";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { Command, CommandInput, CommandList, CommandEmpty, CommandItem, CommandGroup } from "./ui/command";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { cardStatusPresentation, goalDisplayTitle, statusClass, statusFromRun } from "../types";

/** 在已读取的 Goal 中按标题或意图查找；Command 管理键盘导航，选择只导航。不可读的已保存 Goal 在面板内说明原因。 */
export function GoalSearch({ goals, unreadableCount, error, onRetry, onSelect, onClose, onRestoreFocus, archivedOnly = false }: {
  goals: readonly BrowserGoalListItem[];
  /** 只浏览当前项目中已归档的 Goal。 */
  archivedOnly?: boolean;
  unreadableCount: number;
  error: string | null;
  onRetry: () => Promise<void>;
  onSelect: (goalId: string) => void;
  onClose: () => void;
  /** 恢复搜索入口；从窄屏抽屉打开时由调用方聚焦侧栏开关。 */
  onRestoreFocus: () => void;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase();
  const candidates = archivedOnly ? goals.filter(goal => goal.archived) : goals;
  const matches = candidates.filter(goal =>
    goalDisplayTitle(goal).toLocaleLowerCase().includes(needle)
    || goal.intent.toLocaleLowerCase().includes(needle));
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="goal-search-dialog p-0" aria-describedby={undefined} onCloseAutoFocus={event => {
      event.preventDefault();
      onRestoreFocus();
    }}>
      <DialogTitle className="sr-only">{archivedOnly ? "Archived goals" : "Search project goals"}</DialogTitle>
      {error && (
        <div className="ui-feedback goal-search-error" role="alert">
          <span>{error}</span>
          <Button variant="ghost" size="sm" onClick={() => void onRetry()}>Retry</Button>
        </div>
      )}
      {unreadableCount > 0 && (
        <div className="list-notice goal-search-notice" role="status">
          {unreadableCount} saved Goal{unreadableCount === 1 ? "" : "s"} could not be read because the
          local snapshots are not compatible with this version.
        </div>
      )}
      <Command shouldFilter={false} loop>
        <CommandInput aria-label={archivedOnly ? "Search archived goals" : "Search project goals"} placeholder={archivedOnly ? "Search archived goals…" : "Search project goals…"} value={query} onValueChange={setQuery} />
        <CommandList aria-label="Saved goals">
          <CommandEmpty>{candidates.length ? "No matching goals. Try a different title."
            : archivedOnly ? "No archived goals."
              : unreadableCount > 0 ? "No readable saved Goals." : "No saved goals yet. Create a goal to get started."}</CommandEmpty>
          <CommandGroup heading={query.trim() ? `${matches.length} matching goals` : archivedOnly ? "Archived goals" : "Recent goals"}>
            {matches.map(goal => {
              const status = cardStatusPresentation(goal.runStatus, goal.execution?.state, goal.waitingFor);
              const dot = goal.archived ? statusClass(statusFromRun(goal.runStatus)) : status.className;
              return <CommandItem key={goal.goalId} value={goal.goalId} onSelect={() => { onSelect(goal.goalId); onClose(); }}>
                <span className={`status-dot ${dot}`} aria-hidden="true" />
                <span className="flex-1 truncate" title={goal.intent}>{goalDisplayTitle(goal)}</span>
                <Badge variant="outline">{goal.archived ? "Archived" : status.label}</Badge>
              </CommandItem>;
            })}
          </CommandGroup>
        </CommandList>
      </Command>
    </DialogContent>
  </Dialog>;
}

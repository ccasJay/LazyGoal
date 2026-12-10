import { useCallback, useEffect, useRef, useState } from "react";
import type { BrowserGoalListItem } from "../../../../packages/web-contracts/src/index";
import { BrowserApiError, browserApi } from "../api";
import { type MetricsState, errorMessage } from "../types";
import { pendingIntentOfKind } from "../control/reducer";
import type { ControlIntents } from "./useControlIntents";

/** 目标已不存在：读取与订阅都返回该码，此时不再沿用已清空目标的数字。 */
function isGoalGone(error: unknown): boolean {
  return error instanceof BrowserApiError && (error.code === "goal_not_found" || error.code === "GOAL_NOT_FOUND");
}

/**
 * 由一次读取或订阅失败推导指标状态。
 *
 * @remarks
 * 暂时故障保留上次成功快照为 `stale`；首次失败没有可保留的数字时为 `unavailable`。
 * 目标不存在时丢弃数字并保留原因，下一次成功读取会替换整个状态。
 */
function metricsFailure(previous: MetricsState | undefined, error: unknown): MetricsState {
  if (isGoalGone(error)) return { kind: "error", reason: "gone" };
  return previous === undefined || previous.kind === "error"
    ? { kind: "error", reason: "unavailable" }
    : { kind: "stale", value: previous.value };
}

export function useGoals({
  selectedGoalId,
  onError,
  goalsAvailable,
  control,
  accessToken,
}: {
  selectedGoalId: string | null;
  onError?: (message: string | null) => void;
  goalsAvailable: boolean;
  control: ControlIntents;
  accessToken?: string;
}) {
  const goalList = control.state.resources.goals;
  const goals = goalList?.goals ?? [];
  const unreadableCount = goalList?.unreadableCount ?? 0;
  const [metricsByGoal, setMetricsByGoal] = useState<Record<string, MetricsState>>({});
  const [manageError, setManageError] = useState<string | null>(null);
  const manageBusyId = pendingIntentOfKind(control.state, "goal_archive")?.goalId
    ?? pendingIntentOfKind(control.state, "goal_delete")?.goalId
    ?? null;

  const requestVersion = useRef(0);
  const hasToken = accessToken !== undefined ? accessToken.length > 0 : browserApi.hasAccessToken;
  const refreshGoals = useCallback(async (signal?: AbortSignal) => {
    if (!goalsAvailable || !hasToken || signal?.aborted) return;
    const version = ++requestVersion.current;
    const isCurrent = () => !signal?.aborted && version === requestVersion.current;
    try {
      const result = await browserApi.listGoals(signal);
      if (!isCurrent()) return;
      control.mergeResources({ goals: result });
      onError?.(null);
    } catch (error) {
      if (isCurrent()) onError?.(errorMessage(error));
    }
  }, [goalsAvailable, hasToken, onError, control.mergeResources]);

  useEffect(() => {
    if (!goalsAvailable) {
      onError?.(null);
      return;
    }
    if (!hasToken) {
      onError?.("Open this workspace from LazyGoal Desktop to connect it.");
      return;
    }
    const controller = new AbortController();
    void refreshGoals(controller.signal);
    return () => {
      ++requestVersion.current;
      controller.abort();
    };
  }, [goalsAvailable, hasToken, accessToken, onError, refreshGoals]);

  useEffect(() => {
    if (selectedGoalId === null) return;
    const controller = new AbortController();
    let streamed = false;
    const readInitial = async () => {
      try {
        const value = await browserApi.readMetrics(selectedGoalId, controller.signal);
        if (controller.signal.aborted || streamed) return;
        setMetricsByGoal((current) => ({
          ...current,
          [selectedGoalId]: { kind: "ready", value },
        }));
      } catch (error: unknown) {
        if (controller.signal.aborted || streamed) return;
        setMetricsByGoal((current) => ({
          ...current,
          [selectedGoalId]: metricsFailure(current[selectedGoalId], error),
        }));
      }
    };
    const listen = async () => {
      while (!controller.signal.aborted) {
        try {
          for await (const value of browserApi.metrics(selectedGoalId, controller.signal)) {
            if (controller.signal.aborted) return;
            streamed = true;
            setMetricsByGoal((current) => ({
              ...current,
              [selectedGoalId]: { kind: "ready", value },
            }));
          }
        } catch (error: unknown) {
          if (controller.signal.aborted) return;
          setMetricsByGoal((current) => ({
            ...current,
            [selectedGoalId]: metricsFailure(current[selectedGoalId], error),
          }));
        }
        await new Promise<void>((resolve) => {
          const timeout = window.setTimeout(resolve, 800);
          controller.signal.addEventListener(
            "abort",
            () => {
              window.clearTimeout(timeout);
              resolve();
            },
            { once: true }
          );
        });
      }
    };
    void readInitial();
    void listen();
    return () => controller.abort();
  }, [selectedGoalId]);

  const applyArchived = useCallback((goalId: string, archived: boolean) => {
    const current = control.state.resources.goals;
    if (current === undefined) return;
    control.mergeResources({
      goals: {
        ...current,
        goals: current.goals.map((item) => (item.goalId === goalId ? { ...item, archived } : item)),
      },
    });
  }, [control.mergeResources, control.state.resources.goals]);

  const applyDeleted = useCallback((goalId: string) => {
    const current = control.state.resources.goals;
    if (current !== undefined) {
      control.mergeResources({
        goals: { ...current, goals: current.goals.filter((item) => item.goalId !== goalId) },
      });
    }
    setMetricsByGoal((current) => {
      if (!(goalId in current)) return current;
      const next = { ...current };
      delete next[goalId];
      return next;
    });
  }, [control.mergeResources, control.state.resources.goals]);

  const changeArchive = useCallback(
    async (goal: BrowserGoalListItem, archived: boolean) => {
      setManageError(null);
      const receipt = await control.submit({
        kind: "goal_archive",
        intentId: crypto.randomUUID(),
        goalId: goal.goalId,
        archived,
      });
      if (receipt.status === "accepted" || receipt.status === "existing") {
        applyArchived(goal.goalId, archived);
        return;
      }
      if (receipt.status === "unknown") {
        const verification = await control.verify(receipt.intentId);
        if (verification === "applied") {
          applyArchived(goal.goalId, archived);
          return;
        }
        setManageError("The archive result could not be confirmed. Reload before trying again.");
        await refreshGoals();
        return;
      }
      setManageError("Archive failed: the Goal is not in a terminal state or has pending inputs.");
      await refreshGoals();
    },
    [refreshGoals, applyArchived, control.submit, control.verify]
  );

  const deleteGoal = useCallback(
    async (goal: BrowserGoalListItem, onDeleted?: () => void) => {
      setManageError(null);
      const receipt = await control.submit({
        kind: "goal_delete",
        intentId: crypto.randomUUID(),
        goalId: goal.goalId,
      });
      if (receipt.status === "unknown") {
        const verification = await control.verify(receipt.intentId);
        if (verification !== "applied") {
          setManageError(verification === "not_applied"
            ? "Deletion did not apply. You can try again."
            : "The deletion result could not be confirmed. Reload before trying again.");
          await refreshGoals();
          return;
        }
      } else if (receipt.status === "rejected") {
        setManageError(goal.runStatus === "created" && goal.execution?.state === "recoverable"
          ? "This Goal could not be deleted. Its start may have changed. Check its current status before trying again."
          : "Deletion failed: the Goal is not in a terminal state or has pending inputs.");
        await refreshGoals();
        return;
      }
      applyDeleted(goal.goalId);
      onDeleted?.();
    },
    [refreshGoals, applyDeleted, control.submit, control.verify]
  );

  return {
    goals,
    unreadableCount,
    metricsByGoal,
    manageBusyId,
    manageError,
    clearManageError: () => setManageError(null),
    refreshGoals,
    changeArchive,
    deleteGoal,
  };
}


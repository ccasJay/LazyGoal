import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type {
  BrowserControlIntentCommand,
  BrowserGoalSessionState,
  BrowserModelCatalog,
  BrowserModelOption,
} from "../../../../packages/web-contracts/src/index";
import { BrowserApiError, browserApi } from "../api";
import { isDesktopRuntime } from "../api-connection";
import { createModelDirectory, directoryValue, initialDraftModel, modelDirectoryKey, modelSourceKey, type ModelConnection, type ModelDirectoryTarget, type ModelDirectoryView, type ModelSource } from "../model-directory";
import { modelSelectionOutcomeOf } from "../control/model-selection";
import type { ControlIntents } from "./useControlIntents";
import { type ModelPickerTarget, errorMessage } from "../types";

function directoryError(view: ModelDirectoryView): string | null {
  return view.current.kind === "failed" ? view.current.error
    : view.sources.kind === "failed" ? view.sources.error : null;
}

type ModelSelectionIntent = Extract<BrowserControlIntentCommand, { readonly kind: "model_selection" }>;

interface DesktopDraftModel {
  readonly generation: number;
  readonly fromDirectory?: true;
  readonly name: string | undefined;
  readonly modelId: string;
}

interface PendingModelSelectionVerification {
  readonly targetKey: string;
  readonly target: ModelDirectoryTarget;
  readonly key: string;
  readonly catalog: BrowserModelCatalog;
  readonly connectionVersion: number;
  readonly intent: ModelSelectionIntent;
  readonly checking: boolean;
}

/** 管理当前 Goal 或新建草稿的模型目录和选型。
 *
 * @remarks
 * `persistAsDefault` 控制 Goal Run 的模型切换是否同时写入新 Goal 默认值；桌面将其设为 `false`。
 */
export function useModelSelection({
  session,
  draftGoalId,
  draftGeneration,
  draftSessionOpen,
  onRefreshSession,
  onSetCommandError,
  control,
  persistAsDefault = true,
}: {
  session: BrowserGoalSessionState | null;
  draftGoalId: React.MutableRefObject<string | null>;
  draftGeneration: number;
  draftSessionOpen: boolean;
  onRefreshSession: () => Promise<void>;
  onSetCommandError: (error: string | null) => void;
  control: ControlIntents;
  /** 是否把本次 Run 选型写为新 Goal 默认值。 */
  persistAsDefault?: boolean | undefined;
}) {
  const [modelPickerTarget, setModelPickerTarget] = useState<ModelPickerTarget | null>(null);
  const [desktopDraftModel, setDesktopDraftModel] = useState<DesktopDraftModel>();
  const [directory] = useState(() => createModelDirectory());
  useSyncExternalStore(directory.subscribe, directory.revision);
  const [modelPreferenceRetry, setModelPreferenceRetry] = useState<string | null>(null);
  const modelSelectionIntent = useRef<Extract<BrowserControlIntentCommand, { readonly kind: "model_selection" }> | null>(null);
  const [pendingSelection, setPendingSelection] = useState<{ target: string; key: string }>();
  const [pendingVerification, setPendingVerification] = useState<PendingModelSelectionVerification | null>(null);
  const pendingVerificationRef = useRef<PendingModelSelectionVerification | null>(null);
  const pendingTarget = useRef<string>(undefined);
  const goalId = session?.goalId;
  const runId = session?.currentRunId;
  const active = useRef<ModelDirectoryTarget | null>(null);
  const target: ModelDirectoryTarget | null = draftSessionOpen
    ? { kind: "draft", generation: draftGeneration }
    : goalId !== undefined && runId !== undefined ? { kind: "goal", goalId, runId } : null;

  useLayoutEffect(() => () => directory.reset(), [directory]);
  useLayoutEffect(() => {
    const next: ModelDirectoryTarget | null = draftSessionOpen
      ? { kind: "draft", generation: draftGeneration }
      : goalId !== undefined && runId !== undefined ? { kind: "goal", goalId, runId } : null;
    active.current = next;
    directory.activate(next);
    setModelPickerTarget(picker => {
      if (picker?.kind === "draft") return next?.kind === "draft" ? picker : null;
      if (picker?.kind === "goal" && next?.kind === "goal"
        && picker.goalId === next.goalId && picker.runId === next.runId) return picker;
      return null;
    });
  }, [directory, draftSessionOpen, draftGeneration, goalId, runId]);

  const view = directory.view(target);
  const activeCatalog = directoryValue(view.current) ?? null;
  const currentModelCatalog = draftSessionOpen ? null : activeCatalog;
  const currentModelError = draftSessionOpen ? null : directoryError(view);
  const draftChoice = draftSessionOpen && desktopDraftModel?.generation === draftGeneration
    ? desktopDraftModel : undefined;
  const desktopDraft = draftSessionOpen && isDesktopRuntime();
  const suggested = desktopDraft ? initialDraftModel(view) : undefined;
  // 一个草稿只绑定一次；后续目录变更不得静默替换手动选型或待重试的模型。
  useLayoutEffect(() => {
    if (!desktopDraft || draftGoalId.current !== null || !suggested || draftChoice) return;
    setDesktopDraftModel({ generation: draftGeneration, fromDirectory: true, ...suggested });
  }, [desktopDraft, draftGeneration, draftGoalId, draftChoice, suggested?.name, suggested?.modelId]);
  const draftSource = draftChoice === undefined ? undefined
    : directoryValue(view.sources)?.sources.find(source => source.name === draftChoice.name);
  const draftSourceKey = draftSource === undefined ? undefined : modelSourceKey(draftSource.kind, draftSource.name);
  const draftGroup = draftSourceKey === undefined ? undefined : view.groups.get(draftSourceKey);
  const chosenCatalog = directoryValue(draftGroup);
  const draftModelCatalog = draftChoice === undefined ? (draftSessionOpen ? activeCatalog : null)
    : chosenCatalog === undefined ? null
      : { ...chosenCatalog, currentModelId: draftChoice.modelId, defaultModelNotice: undefined };
  // 预选只在原候选仍被目录确认时可发送；刷新或能力失效不得沿用旧缓存。
  const suggestionCurrent = !draftChoice?.fromDirectory ||
    (suggested?.name === draftChoice.name && suggested?.modelId === draftChoice.modelId);
  const draftModelId = desktopDraft
    ? !suggestionCurrent ? null : chosenCatalog?.models.find(model => model.id === draftChoice?.modelId && model.selectable)?.id ?? null
    : draftModelCatalog?.models.find(model =>
        model.id === draftModelCatalog.currentModelId && model.selectable)?.id ?? null;
  let draftModelError = draftSessionOpen && draftChoice === undefined
    ? desktopDraft && view.sources.kind !== "failed" ? null : directoryError(view)
    : null;
  if (draftChoice !== undefined && draftModelId === null
    && view.sources.kind === "ready" && (draftSource === undefined || draftGroup?.kind === "ready" || draftGroup?.kind === "failed")) {
    draftModelError = "The selected model is unavailable. Choose another model.";
  }
  // A Home without any provider connection reports no sources; the draft then asks for a
  // connection instead of repeating the catalog failure copy.
  const draftProvidersEmpty = draftSessionOpen && view.sources.kind === "ready"
    && (directoryValue(view.sources)?.sources.length ?? 0) === 0;
  if (draftProvidersEmpty) draftModelError = null;

  const chooseModel = useCallback(
    async (picker: ModelPickerTarget, key: string, model: BrowserModelOption, catalog: BrowserModelCatalog): Promise<void | "pending"> => {
      const selection = active.current;
      if (selection === null || picker.kind !== selection.kind || (picker.kind === "goal"
        && (selection.kind !== "goal" || picker.goalId !== selection.goalId || picker.runId !== selection.runId))) {
        throw new Error("The model picker is no longer current.");
      }
      const targetKey = modelDirectoryKey(selection);
      const ownsSelection = () => active.current !== null && modelDirectoryKey(active.current) === targetKey;
      if (pendingTarget.current !== undefined) throw new Error("A model selection is already in progress.");
      if (pendingVerificationRef.current?.targetKey === targetKey) {
        throw new Error("Check whether the previous model change was saved before choosing again.");
      }
      const connectionVersion = directory.selectionConnectionVersion(selection, catalog);
      pendingTarget.current = targetKey;
      setPendingSelection({ target: targetKey, key });
      const modelId = model.id;
      try {
        if (selection.kind === "draft") {
          if (draftGoalId.current !== null)
            throw new Error("Retry this Goal with its original model before changing it.");
          if (isDesktopRuntime()) {
            setDesktopDraftModel({ generation: selection.generation, name: catalog.name, modelId });
            return;
          }
          await browserApi.setModelPreference(modelId, catalog.name);
          if (ownsSelection()) directory.confirm(selection, catalog, modelId, connectionVersion);
          return;
        }
        const snapshot = control.currentState().snapshot;
        if (snapshot === null || snapshot.goal.goalId !== selection.goalId
          || snapshot.session.runId !== selection.runId) {
          throw new BrowserApiError("stale_run", 409, true);
        }
        const desktopWaiting = isDesktopRuntime() && snapshot.session.runStatus === "waiting";
        if (desktopWaiting && snapshot.session.waitingFor !== "blocked" && snapshot.session.waitingFor !== "ask_user") {
          throw new BrowserApiError("model_switch_not_allowed", 409, true);
        }
        const intent: ModelSelectionIntent = {
          kind: "model_selection",
          intentId: crypto.randomUUID(),
          goalId: selection.goalId,
          runId: selection.runId,
          ...(desktopWaiting ? { commitRevision: snapshot.session.commitRevision } : {}),
          modelId,
          ...(catalog.name === undefined ? {} : { name: catalog.name }),
          persistAsDefault,
        };
        modelSelectionIntent.current = intent;
        const receipt = await control.submit(intent);
        let outcome = modelSelectionOutcomeOf(receipt);
        if (outcome.kind === "unknown") {
          const verification = await control.verify(intent.intentId);
          if (verification === "expired") {
            if (ownsSelection()) await onRefreshSession();
            throw new BrowserApiError("stale_run", 409, true);
          }
          if (verification === "not_applied") {
            throw new BrowserApiError("model_selection_not_applied", 409, false);
          }
          if (verification === "unknown") {
            const pending: PendingModelSelectionVerification = {
              targetKey,
              target: selection,
              key,
              catalog,
              connectionVersion,
              intent,
              checking: false,
            };
            pendingVerificationRef.current = pending;
            setPendingVerification(pending);
            return "pending";
          }
          outcome = {
            kind: "applied",
            modelId,
            preference: intent.persistAsDefault ? "failed" : "not_requested",
          };
        }
        if (outcome.kind === "rejected") {
          throw new BrowserApiError(outcome.error, 409, outcome.refresh);
        }
        if (!ownsSelection()) return;
        const preferenceFailed = outcome.preference === "failed";
        setModelPreferenceRetry(preferenceFailed ? modelId : null);
        onSetCommandError(
          preferenceFailed ? "Model switched, but the new Goal default was not saved." : null
        );
        directory.confirm(selection, catalog, outcome.modelId, connectionVersion);
        await onRefreshSession();
      } catch (error) {
        if (error instanceof BrowserApiError
          && (error.refresh || error.code === "model_switch_not_allowed") && ownsSelection()) {
          await onRefreshSession();
        }
        throw error;
      } finally {
        pendingTarget.current = undefined;
        setPendingSelection(undefined);
      }
    },
    [directory, draftGoalId, onRefreshSession, onSetCommandError, control.submit, control.verify, persistAsDefault],
  );

  const verifyPendingModelSelection = useCallback(async (): Promise<void> => {
    const pending = pendingVerificationRef.current;
    if (pending === null || pending.checking) return;
    const checking = { ...pending, checking: true };
    pendingVerificationRef.current = checking;
    setPendingVerification(checking);

    let verification: Awaited<ReturnType<typeof control.verify>>;
    try {
      verification = await control.verify(pending.intent.intentId);
    } catch {
      verification = "unknown";
    }
    if (pendingVerificationRef.current?.intent.intentId !== pending.intent.intentId) return;

    if (verification === "applied") {
      directory.confirm(pending.target, pending.catalog, pending.intent.modelId, pending.connectionVersion);
      pendingVerificationRef.current = null;
      setPendingVerification(null);
      setModelPreferenceRetry(pending.intent.persistAsDefault ? pending.intent.modelId : null);
      if (active.current !== null && modelDirectoryKey(active.current) === pending.targetKey) {
        setModelPickerTarget(null);
        onSetCommandError(pending.intent.persistAsDefault
          ? "Model switched, but the new Goal default could not be confirmed."
          : null);
        await onRefreshSession();
      }
      return;
    }

    if (verification === "not_applied" || verification === "expired") {
      pendingVerificationRef.current = null;
      setPendingVerification(null);
      if (active.current !== null && modelDirectoryKey(active.current) === pending.targetKey) {
        if (verification === "expired") await onRefreshSession();
        onSetCommandError(verification === "expired"
          ? "This Run changed before the model choice was confirmed. Refresh the session before retrying."
          : "The model change was not saved. Your recovery draft is unchanged; choose a model to retry.");
      }
      return;
    }

    const stillPending = { ...pending, checking: false };
    pendingVerificationRef.current = stillPending;
    setPendingVerification(stillPending);
  }, [control.verify, directory, onRefreshSession, onSetCommandError]);

  const retryModelPreference = useCallback(async () => {
    const intent = modelSelectionIntent.current;
    if (modelPreferenceRetry === null || intent === null) return;
    const receipt = await control.submit(intent);
    const outcome = modelSelectionOutcomeOf(receipt);
    if (outcome.kind === "rejected") {
      onSetCommandError(outcome.error === "model_switch_not_allowed"
        ? "The new Goal default was not saved: this Run can no longer change models."
        : `Could not save the new Goal default (${outcome.error}).`);
      return;
    }
    if (outcome.kind === "unknown") {
      onSetCommandError("Could not save the new Goal default. The result is unknown; retry the same command.");
      return;
    }
    if (outcome.preference === "saved") {
      setModelPreferenceRetry(null);
      onSetCommandError(null);
      return;
    }
    onSetCommandError("Could not save the new Goal default: the local service rejected the preference write.");
  }, [modelPreferenceRetry, control.submit, onSetCommandError]);

  const modelSelectionVerification = target !== null
    && pendingVerification?.targetKey === modelDirectoryKey(target)
    ? { checking: pendingVerification.checking }
    : undefined;

  return {
    modelPickerTarget,
    setModelPickerTarget,
    currentModelCatalog,
    currentModelError,
    draftModelCatalog,
    draftModelId,
    draftModelConnectionName: desktopDraft ? (draftChoice === undefined ? undefined : draftModelCatalog?.name) : undefined,
    draftModelError,
    draftProvidersEmpty,
    directoryView: desktopDraft && draftChoice === undefined
      ? { ...view, current: { kind: "idle" as const }, currentSource: undefined }
      : draftChoice !== undefined && draftModelCatalog !== null
        ? { ...view, current: { kind: "ready" as const, value: draftModelCatalog }, currentSource: draftSourceKey }
        : view,
    pendingModelKey: target !== null
      ? pendingSelection?.target === modelDirectoryKey(target)
        ? pendingSelection.key
        : pendingVerification?.targetKey === modelDirectoryKey(target) ? pendingVerification.key : undefined
      : undefined,
    modelSelectionVerification,
    verifyPendingModelSelection,
    modelPreferenceRetry,
    setModelPreferenceRetry,
    refreshModelCatalog: async (goalId: string) => {
      const goal = active.current;
      if (goal?.kind !== "goal" || goal.goalId !== goalId) return false;
      return await directory.refreshCurrent(goal) && active.current === goal
        && control.currentState().snapshot?.goal.currentRunId === goal.runId;
    },
    refreshDirectory: () => { if (active.current !== null) directory.refresh(active.current); },
    retryDirectoryGroup: (source: ModelSource) => { if (active.current !== null) directory.retryGroup(active.current, source); },
    invalidateDirectory: (connections: readonly ModelConnection[]) => directory.invalidate(connections, active.current),
    chooseModel,
    retryModelPreference,
  };
}


import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type {
  BrowserGoalSessionState,
  BrowserModelCatalog,
  BrowserReasoningEffort,
} from "../../../../packages/web-contracts/src/index";

/**
 * 当前输入框使用的模型上下文。
 *
 * @remarks
 * 生成偏好身份、读取推理档位和展示模型名称都只读这一份结果，避免页面与提交各自
 * 推断目录或模型。
 */
export interface SessionModelContext {
  /** 目录声明的供应商族。 */
  readonly provider: string | undefined;
  /** 目录声明的连接名；同一供应商可有多条连接。 */
  readonly connectionName: string | undefined;
  /** 当前选定的模型标识。 */
  readonly modelId: string | undefined;
  /** 该模型声明的推理档位。 */
  readonly reasoningEfforts: readonly BrowserReasoningEffort[];
}

/** 运行中会话保留的模型显示。 */
interface RetainedModelDisplay {
  readonly goalId: string;
  readonly label: string;
  readonly catalog: BrowserModelCatalog;
}

/**
 * 推理偏好的页面选择快照。
 *
 * @remarks
 * 记录用户选择档位时的会话身份与模型身份，用于区分同一 Goal 续发消息、草稿创建 Goal
 * 以及切换 Goal 或模型后的状态对账。
 *
 * @example
 * ```ts
 * const pref: EffortPreference = {
 *   key: effortIdentity(false, "goal-1", context),
 *   modelKey: effortIdentity(false, undefined, context),
 *   value: "high",
 * };
 * ```
 */
export interface EffortPreference {
  readonly key: string;
  readonly modelKey: string;
  readonly value: BrowserReasoningEffort | undefined;
}

/** 推理控件的有效档位。 */
export interface SessionThinkingEffort {
  /** 当前模型声明的档位。 */
  readonly options: readonly BrowserReasoningEffort[];
  /** 参与渲染与提交的有效档位；`undefined` 表示 Default。 */
  readonly value: BrowserReasoningEffort | undefined;
  /** 是否禁用控件。 */
  readonly disabled: boolean;
  /** 记录一次用户选择。 */
  readonly onChange: (value: BrowserReasoningEffort | undefined) => void;
}

function modelOptions(
  catalog: BrowserModelCatalog | null,
  modelId: string | null,
): readonly BrowserReasoningEffort[] {
  if (catalog === null) return [];
  return catalog.models.find((model) => model.id === modelId)?.reasoningEfforts ?? [];
}

function sessionModelContext(catalog: BrowserModelCatalog | null, modelId: string | null): SessionModelContext {
  return {
    provider: catalog?.provider,
    connectionName: catalog?.name,
    modelId: modelId ?? undefined,
    reasoningEfforts: modelOptions(catalog, modelId),
  };
}

function selectSessionModel(
  draftSessionOpen: boolean,
  draftModelCatalog: BrowserModelCatalog | null,
  draftModelId: string | null,
  sessionCatalog: BrowserModelCatalog | null,
): SessionModelContext {
  return draftSessionOpen
    ? sessionModelContext(draftModelCatalog, draftModelId)
    : sessionModelContext(sessionCatalog, sessionCatalog?.currentModelId ?? null);
}

/**
 * 推理偏好的稳定身份。
 *
 * @remarks
 * 身份由草稿或 Goal、供应商、连接名与模型 ID 组成，不随同一 Goal 内新创建的 Run 变化；
 * 切换 Goal、供应商、连接名或模型 ID 时会丢弃已选档位并回到 Default，目录刷新只要身份不变就保留选择。
 *
 * @param draftSessionOpen - 当前输入框是否为新建 Goal 草稿。
 * @param goalId - 当前 Goal；草稿时为 `undefined`。
 * @param context - 当前模型上下文。
 * @returns 可比较的身份字符串。
 * @example
 * ```ts
 * const key = effortIdentity(false, "goal-1", context);
 * ```
 */
export function effortIdentity(
  draftSessionOpen: boolean,
  goalId: string | undefined,
  context: SessionModelContext,
): string {
  return JSON.stringify([
    draftSessionOpen ? "draft" : goalId,
    context.provider,
    context.connectionName,
    context.modelId,
  ]);
}

/**
 * 根据当前会话与模型上下文对账已选推理偏好。
 *
 * @remarks
 * 同一 Goal 内重新发送消息产生新 Run、或目录短暂刷新缺失时不重置选择；从草稿发送首条消息
 * 进入同模型的新建 Goal 时平滑继承选择；切换 Goal、模型、连接或供应商时回到 Default。
 *
 * @param previous - 此前记录的推理偏好。
 * @param options - 当前草稿态、Goal 标识、模型上下文及此前是否处于草稿态的标记。
 * @returns 对账后的偏好；需要重置回 Default 时返回 `undefined`。
 * @example
 * ```ts
 * const next = reconcileEffortPreference(saved, {
 *   wasDraft: false,
 *   draftSessionOpen: false,
 *   goalId: "goal-1",
 *   context,
 * });
 * ```
 */
export function reconcileEffortPreference(
  previous: EffortPreference | undefined,
  options: {
    readonly wasDraft: boolean;
    readonly draftSessionOpen: boolean;
    readonly goalId: string | undefined;
    readonly context: SessionModelContext;
  },
): EffortPreference | undefined {
  if (previous === undefined) return undefined;
  if (options.context.modelId === undefined) return previous;
  const nextKey = effortIdentity(options.draftSessionOpen, options.goalId, options.context);
  if (previous.key === nextKey) return previous;
  const nextModelKey = effortIdentity(false, undefined, options.context);
  if (
    options.wasDraft
    && !options.draftSessionOpen
    && options.goalId !== undefined
    && previous.modelKey === nextModelKey
  ) {
    return { key: nextKey, modelKey: nextModelKey, value: previous.value };
  }
  return undefined;
}

function nextModelDisplay(
  previous: RetainedModelDisplay | null,
  goalId: string | undefined,
  catalog: BrowserModelCatalog | null,
  label: string,
): RetainedModelDisplay | null {
  if (goalId === undefined) return null;
  if (catalog === null) return previous?.goalId === goalId ? previous : null;
  return { goalId, label, catalog };
}

function retainedModelDisplay(
  previous: RetainedModelDisplay | null,
  goalId: string | undefined,
  running: boolean,
  catalog: BrowserModelCatalog | null,
): RetainedModelDisplay | null {
  return running && catalog === null && previous?.goalId === goalId ? previous : null;
}

function effectiveCatalog(
  current: BrowserModelCatalog | null,
  retained: RetainedModelDisplay | null,
): BrowserModelCatalog | null {
  return current ?? retained?.catalog ?? null;
}

function resolveEffort(
  options: readonly BrowserReasoningEffort[],
  preference: EffortPreference | undefined,
  identity: string,
): BrowserReasoningEffort | undefined {
  const saved = preference?.key === identity ? preference.value : undefined;
  return options.find((option) => option === saved);
}

function thinkingEffortDisabled(
  commandBusy: boolean,
  draftSessionOpen: boolean,
  stale: boolean,
  running: boolean,
): boolean {
  return commandBusy || (!draftSessionOpen && (stale || running));
}

/**
 * 推导当前会话的模型按钮展示文案。
 *
 * @remarks
 * 存在可用目录（含加载或刷新失败时保留的上一份目录）时优先显示已选模型名称或标识；
 * 目录尚未就绪且无错误时显示 `Loading model…`，避免首屏加载或切换 Goal 时误报不可用；
 * 只有在目录或来源读取失败且没有可回退目录时显示 `Current model unavailable`。
 *
 * @param catalog - 当前已读到或保留的模型目录；尚未加载或失败时为 `null`。
 * @param error - 当前目录或来源读取错误；正在加载或空闲时为 `null`。
 * @returns 展示在模型选择器按钮上的标签文本。
 * @example
 * ```ts
 * selectCurrentModelName(null, null); // "Loading model…"
 * ```
 */
export function selectCurrentModelName(
  catalog: BrowserModelCatalog | null,
  error: string | null,
): string {
  if (catalog === null) {
    return error === null ? "Loading model…" : "Current model unavailable";
  }
  const displayName = catalog.models.find((model) => model.id === catalog.currentModelId)?.displayName;
  return displayName ?? (catalog.currentModelId.trim() !== "" ? catalog.currentModelId : "Current model unavailable");
}

/**
 * 当前输入框的模型标签与推理偏好。
 *
 * @remarks
 * 模型显示只在同一个 Goal 仍在运行且目录暂缺时回退到最后可用的标签与目录；切到另一个
 * Goal 时丢弃。推理偏好随草稿或 Goal、供应商、连接名与模型 ID 变化而重置，同一 Goal 内
 * 续发消息产生新 Run、目录短暂刷新或由草稿创建同模型 Goal 时保持原选择；模型不再声明原档位时
 * 回到 Default。`onChange` 记录的选择与渲染的 `value` 是同一份结果，提交方直接使用该 `value`。
 *
 * @param options - 当前会话、草稿与会话目录、模型名称、在途命令与状态过期标记。
 * @returns 运行中会话使用的模型标签，以及推理控件的档位、值、禁用态与选择入口。
 * @example
 * ```ts
 * const { retainedModelLabel, thinkingEffort } = useSessionModel({ ... });
 * ```
 */
export function useSessionModel({
  session,
  draftSessionOpen,
  draftModelCatalog,
  draftModelId,
  currentModelCatalog,
  currentModelName,
  commandBusy,
  stateStale,
}: {
  readonly session: BrowserGoalSessionState | null;
  readonly draftSessionOpen: boolean;
  readonly draftModelCatalog: BrowserModelCatalog | null;
  readonly draftModelId: string | null;
  readonly currentModelCatalog: BrowserModelCatalog | null;
  readonly currentModelName: string;
  readonly commandBusy: boolean;
  readonly stateStale: boolean;
}): {
  readonly retainedModelLabel: string;
  readonly thinkingEffort: SessionThinkingEffort;
} {
  const goalId = session?.goalId;
  const running = session?.runStatus === "running";
  const display = useRef<RetainedModelDisplay | null>(null);
  const wasDraftRef = useRef(draftSessionOpen);
  useLayoutEffect(() => {
    display.current = nextModelDisplay(display.current, goalId, currentModelCatalog, currentModelName);
  }, [goalId, currentModelCatalog, currentModelName]);
  const retained = retainedModelDisplay(display.current, goalId, running, currentModelCatalog);
  const context = selectSessionModel(
    draftSessionOpen,
    draftModelCatalog,
    draftModelId,
    effectiveCatalog(currentModelCatalog, retained),
  );
  const identity = effortIdentity(draftSessionOpen, goalId, context);
  const modelKey = effortIdentity(false, undefined, context);
  const [preference, setPreference] = useState<EffortPreference>();
  const reconciled = reconcileEffortPreference(preference, {
    wasDraft: wasDraftRef.current,
    draftSessionOpen,
    goalId,
    context,
  });
  useEffect(() => {
    const wasDraft = wasDraftRef.current;
    setPreference((current) => {
      const next = reconcileEffortPreference(current, {
        wasDraft,
        draftSessionOpen,
        goalId,
        context,
      });
      if (current?.key === next?.key && current?.modelKey === next?.modelKey && current?.value === next?.value) {
        return current;
      }
      return next;
    });
    if (draftSessionOpen) {
      wasDraftRef.current = true;
    } else if (context.modelId !== undefined) {
      wasDraftRef.current = false;
    }
  }, [draftSessionOpen, goalId, context.provider, context.connectionName, context.modelId]);
  return {
    retainedModelLabel: retained?.label ?? currentModelName,
    thinkingEffort: {
      options: context.reasoningEfforts,
      value: resolveEffort(context.reasoningEfforts, reconciled, identity),
      disabled: thinkingEffortDisabled(commandBusy, draftSessionOpen, stateStale, running),
      onChange: (value) => setPreference({ key: identity, modelKey, value }),
    },
  };
}

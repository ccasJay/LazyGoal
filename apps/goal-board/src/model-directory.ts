import type { BrowserModelCatalog, BrowserModelSources } from "../../../packages/web-contracts/src/index";
import { browserApi } from "./api";
import { errorMessage } from "./types";

export type ModelDirectoryTarget =
  | { readonly kind: "draft"; readonly generation: number }
  | { readonly kind: "goal"; readonly goalId: string; readonly runId: string };
export type ModelSource = BrowserModelSources["sources"][number];
export type ModelConnection = { readonly family: string; readonly name: string; readonly deleted: boolean };

type Read<T> =
  | { readonly kind: "idle" }
  | { readonly kind: "loading"; readonly value?: T | undefined }
  | { readonly kind: "ready"; readonly value: T }
  | { readonly kind: "failed"; readonly value?: T | undefined; readonly error: string };

export type ModelDirectoryView = {
  readonly sources: Read<BrowserModelSources>;
  readonly groups: ReadonlyMap<string, Read<BrowserModelCatalog>>;
  readonly current: Read<BrowserModelCatalog>;
  readonly currentSource?: string | undefined;
};

type Task<T = boolean> = { readonly controller: AbortController; readonly result: Promise<T> };
type SourcesRead = { readonly ok: false } | { readonly ok: true; readonly defaultRead?: Promise<boolean> | undefined };
type Entry = {
  readonly target: ModelDirectoryTarget;
  readonly groups: Map<string, Read<BrowserModelCatalog>>;
  readonly groupTasks: Map<string, Task>;
  readonly invalidGroups: Set<string>;
  readonly connectionVersions: Map<string, number>;
  sources: Read<BrowserModelSources>;
  sourcesDirty: boolean;
  sourceTask?: Task<SourcesRead> | undefined;
  current: Read<BrowserModelCatalog>;
  currentSource?: string | undefined;
  defaultTask?: Task | undefined;
  defaultSource?: string | undefined;
  selectionVersion: number;
};

const idle = { kind: "idle" } as const;
const emptyView: ModelDirectoryView = { sources: idle, groups: new Map(), current: idle };

export const modelSourceKey = (family: string, name?: string) => JSON.stringify([family, name]);
const sourceKey = (source: ModelSource) => modelSourceKey(source.kind, source.name);

export function modelDirectoryKey(target: ModelDirectoryTarget) {
  return target.kind === "draft" ? `draft:${target.generation}` : JSON.stringify([target.goalId, target.runId]);
}

export function directoryValue<T>(read: Read<T> | undefined): T | undefined {
  return read === undefined || read.kind === "idle" ? undefined : read.value;
}

/**
 * 在新桌面草稿中查找可以解释的预选项，不使用目录排序或相似显示名称。
 *
 * @param view - 当前草稿的来源和分组读取状态。读取失败或歧义时返回空。
 * @example
 * ```ts
 * const candidate = initialDraftModel(view);
 * ```
 */
export function initialDraftModel(view: ModelDirectoryView): { name: string; modelId: string } | undefined {
  if (view.sources.kind !== "ready" || view.sources.value.sources.length !== 1) return;
  const [source] = view.sources.value.sources;
  if (!source?.name) return;
  const group = view.groups.get(modelSourceKey(source.kind, source.name));
  if (group?.kind !== "ready" || group.value.name !== source.name) return;
  const selectable = group.value.models.filter(model => model.selectable);
  const confirmed = selectable.filter(model => model.availabilitySource === "live" && model.agentCapabilitiesConfirmed === true
    && Number.isSafeInteger(model.contextWindowTokens) && (model.contextWindowTokens ?? 0) > 0);
  const recommended = source.endpointHost === "api.mistral.ai" && ["openai", "openai-compatible"].includes(source.kind)
    ? confirmed.find(model => model.id === "mistral-small-latest") : undefined;
  const chosen = recommended ?? (selectable.length === 1 ? confirmed[0] : undefined);
  return chosen === undefined ? undefined : { name: source.name, modelId: chosen.id };
}

/** 从已声明连接及其实时目录投影新草稿；读取中的缓存不授予发送权限。 */
export function desktopDraftCatalog(view: ModelDirectoryView, choice?: {
  readonly name: string | undefined; readonly modelId: string; readonly fromDirectory?: true;
}) {
  const empty = { modelId: null, catalog: null, error: null, loading: false };
  if (view.sources.kind === "failed") return { ...empty, error: view.sources.error };
  if (view.sources.kind !== "ready") return { ...empty, loading: true };
  const { sources } = view.sources.value;
  if (sources.length === 0) return empty;
  const unavailable = "The selected model is unavailable. Choose another model.";
  if (choice) {
    const source = sources.find(item => item.name === choice.name);
    if (!source) return { ...empty, error: unavailable };
    const read = view.groups.get(sourceKey(source));
    if (read?.kind === "failed") return { ...empty, error: read.error };
    if (read?.kind !== "ready") return { ...empty, loading: true };
    if (read.value.name !== source.name || !read.value.models.some(model => model.id === choice.modelId && model.selectable)
      || (choice.fromDirectory && initialDraftModel(view)?.modelId !== choice.modelId)) {
      return { ...empty, error: unavailable };
    }
    return { ...empty, modelId: choice.modelId,
      catalog: { ...read.value, currentModelId: choice.modelId, defaultModelNotice: undefined } };
  }
  const groups = sources.map(source => view.groups.get(sourceKey(source)));
  if (groups.some(group => group?.kind === "ready" && group.value.models.some(model => model.selectable))) return empty;
  const failed = groups.find(group => group?.kind === "failed");
  if (failed?.kind === "failed") return { ...empty, error: failed.error };
  if (groups.some(group => group?.kind !== "ready")) return { ...empty, loading: true };
  return { ...empty, error: "No selectable models are available. Check your provider connection." };
}

/** 桌面新草稿显式选择连接，不读取仅供 Web 草稿或既有 Run 使用的默认模型。 */
export function createModelDirectory(client: Pick<typeof browserApi, "listModels" | "listModelSources"> = browserApi, desktop = false) {
  const entries = new Map<string, Entry>();
  const listeners = new Set<() => void>();
  let revision = 0;

  const publish = () => {
    revision += 1;
    for (const listener of listeners) listener();
  };

  const cancel = (entry: Entry) => {
    entry.sourceTask?.controller.abort();
    entry.defaultTask?.controller.abort();
    for (const task of entry.groupTasks.values()) task.controller.abort();
  };

  function get(target: ModelDirectoryTarget) {
    return entries.get(modelDirectoryKey(target));
  }

  function defaultGroup(entry: Entry, sources: BrowserModelSources, preferConfirmed: boolean) {
    const confirmed = preferConfirmed ? sources.sources.find(source => sourceKey(source) === entry.currentSource) : undefined;
    const current = sources.current;
    const configured = current === undefined ? undefined
      : sources.sources.find(source => source.kind === current.family && source.name === current.name);
    return confirmed ?? configured ?? sources.sources.find(source => source.active);
  }

  function cancelDefault(entry: Entry) {
    entry.defaultTask?.controller.abort();
    const key = entry.defaultSource;
    entry.defaultTask = undefined;
    entry.defaultSource = undefined;
    if (key === undefined || entry.groupTasks.has(key)) return;
    const group = entry.groups.get(key);
    if (group?.kind === "loading") {
      if (group.value === undefined) entry.groups.delete(key);
      else entry.groups.set(key, { kind: "ready", value: group.value });
    }
  }

  function readGroup(entry: Entry, source: ModelSource): Promise<boolean> {
    const key = sourceKey(source);
    const pending = entry.groupTasks.get(key);
    if (pending !== undefined) return pending.result;
    if (entry.defaultSource === key && entry.defaultTask !== undefined) return entry.defaultTask.result;
    const controller = new AbortController();
    const previous = directoryValue(entry.groups.get(key));
    entry.groups.set(key, { kind: "loading", value: previous });
    const result = client.listModels({
      ...(entry.target.kind === "goal" ? entry.target : {}),
      ...(source.name === undefined ? {} : { name: source.name }),
    }, controller.signal).then(catalog => {
      if (controller.signal.aborted) return false;
      entry.groups.set(key, { kind: "ready", value: catalog });
      entry.invalidGroups.delete(key);
      return true;
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) entry.groups.set(key, { kind: "failed", value: previous, error: errorMessage(error) });
      return false;
    }).finally(() => {
      if (!controller.signal.aborted) {
        entry.groupTasks.delete(key);
        publish();
      }
    });
    entry.groupTasks.set(key, { controller, result });
    publish();
    return result;
  }

  function readDefault(entry: Entry, preferConfirmed = true): Promise<boolean> {
    if (entry.defaultTask !== undefined) return entry.defaultTask.result;
    const sources = directoryValue(entry.sources);
    if (sources === undefined) return Promise.resolve(false);
    const expected = defaultGroup(entry, sources, preferConfirmed);
    const key = expected === undefined ? undefined : sourceKey(expected);
    const controller = new AbortController();
    const selectionVersion = entry.selectionVersion;
    const connectionVersions = new Map(entry.connectionVersions);
    const previous = directoryValue(entry.current);
    const previousGroup = key === undefined ? undefined : directoryValue(entry.groups.get(key));
    entry.current = { kind: "loading", value: previous };
    // 将默认目录请求同时登记为对应分组的读取，输入栏与下拉框共享这次结果。
    if (key !== undefined && !entry.groupTasks.has(key)) entry.groups.set(key, { kind: "loading", value: previousGroup });
    entry.defaultSource = key;
    const result = client.listModels(entry.target.kind === "goal" ? entry.target : undefined, controller.signal)
      .then(catalog => {
        if (controller.signal.aborted) return false;
        const matching = directoryValue(entry.sources)?.sources.find(source => source.name === catalog.name);
        if (matching === undefined) {
          if (entry.selectionVersion === selectionVersion) {
            entry.current = { kind: "failed", value: previous, error: "The selected provider is unavailable." };
          }
          if (key !== undefined && !entry.groupTasks.has(key)) {
            entry.groups.set(key, { kind: "failed", value: previousGroup, error: "The provider catalog is unavailable." });
          }
          return false;
        }
        const actual = sourceKey(matching);
        if (entry.connectionVersions.get(actual) !== connectionVersions.get(actual)) {
          if (entry.selectionVersion === selectionVersion) {
            entry.current = { kind: "failed", value: previous, error: "The selected provider changed. Refresh models to try again." };
          }
          return false;
        }
        if (actual === key && !entry.groupTasks.has(actual)) {
          entry.groups.set(actual, { kind: "ready", value: catalog });
          entry.invalidGroups.delete(actual);
        } else if (actual !== key && !entry.groups.has(actual) && !entry.invalidGroups.has(actual)) {
          entry.groups.set(actual, { kind: "ready", value: catalog });
        }
        if (expected !== undefined && key !== undefined && actual !== key && entry.groups.get(key)?.kind === "loading"
          && !entry.groupTasks.has(key)) {
          entry.defaultSource = undefined;
          void readGroup(entry, expected);
        }
        if (entry.selectionVersion !== selectionVersion) return false;
        if (entry.invalidGroups.has(actual)) {
          entry.current = { kind: "failed", value: previous, error: "The selected provider is being refreshed." };
          return false;
        }
        entry.current = { kind: "ready", value: catalog };
        entry.currentSource = actual;
        return true;
      }).catch((failure: unknown) => {
        if (!controller.signal.aborted) {
          const error = errorMessage(failure);
          if (entry.selectionVersion === selectionVersion) entry.current = { kind: "failed", value: previous, error };
          if (key !== undefined && !entry.groupTasks.has(key)) {
            entry.groups.set(key, { kind: "failed", value: previousGroup, error });
          }
        }
        return false;
      }).finally(() => {
        if (!controller.signal.aborted) {
          entry.defaultTask = undefined;
          entry.defaultSource = undefined;
          publish();
        }
      });
    entry.defaultTask = { controller, result };
    publish();
    return result;
  }

  function refresh(entry: Entry, all: boolean): Promise<SourcesRead> {
    if (entry.sourceTask !== undefined) return entry.sourceTask.result;
    const controller = new AbortController();
    const previous = directoryValue(entry.sources);
    entry.sources = { kind: "loading", value: previous };
    const result = client.listModelSources(entry.target.kind === "goal" ? entry.target : undefined, controller.signal)
      .then((sources): SourcesRead => {
        if (controller.signal.aborted) return { ok: false };
        entry.sources = { kind: "ready", value: sources };
        entry.sourcesDirty = false;
        const present = new Set(sources.sources.map(sourceKey));
        if (entry.defaultSource !== undefined && !present.has(entry.defaultSource)) cancelDefault(entry);
        for (const key of entry.groups.keys()) {
          if (present.has(key)) continue;
          entry.groupTasks.get(key)?.controller.abort();
          entry.groupTasks.delete(key);
          entry.groups.delete(key);
        }
        for (const key of entry.invalidGroups) if (!present.has(key)) entry.invalidGroups.delete(key);
        const needsDefault = !(desktop && entry.target.kind === "draft")
          && (all || entry.current.kind === "idle" || entry.current.kind === "loading"
            || (entry.currentSource !== undefined && !present.has(entry.currentSource)));
        const defaultRead = needsDefault ? readDefault(entry, false) : entry.defaultTask?.result;
        for (const source of sources.sources) {
          const key = sourceKey(source);
          if (key !== entry.defaultSource && (all || !entry.groups.has(key) || entry.invalidGroups.has(key))) {
            void readGroup(entry, source);
          }
        }
        publish();
        return { ok: true, defaultRead };
      }).catch((failure: unknown): SourcesRead => {
        if (!controller.signal.aborted) entry.sources = { kind: "failed", value: previous, error: errorMessage(failure) };
        return { ok: false };
      }).finally(() => {
        if (!controller.signal.aborted) {
          entry.sourceTask = undefined;
          publish();
        }
      });
    entry.sourceTask = { controller, result };
    publish();
    return result;
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    revision: () => revision,
    view(target: ModelDirectoryTarget | null): ModelDirectoryView {
      return (target === null ? undefined : get(target)) ?? emptyView;
    },
    activate(target: ModelDirectoryTarget | null) {
      for (const [key, entry] of entries) {
        const previousDraft = entry.target.kind === "draft"
          && (target?.kind !== "draft" || entry.target.generation !== target.generation);
        const previousRun = entry.target.kind === "goal" && target?.kind === "goal"
          && entry.target.goalId === target.goalId && entry.target.runId !== target.runId;
        if (!previousDraft && !previousRun) continue;
        cancel(entry);
        entries.delete(key);
      }
      if (target === null) return;
      let entry = get(target);
      if (entry === undefined) {
        entry = { target, groups: new Map(), groupTasks: new Map(), invalidGroups: new Set(), connectionVersions: new Map(),
          sources: idle, sourcesDirty: true, current: idle, selectionVersion: 0 };
        entries.set(modelDirectoryKey(target), entry);
      }
      if (entry.sourcesDirty) void refresh(entry, false);
    },
    refresh(target: ModelDirectoryTarget) {
      const entry = get(target);
      if (entry !== undefined) void refresh(entry, true);
    },
    async refreshCurrent(target: ModelDirectoryTarget): Promise<boolean> {
      const entry = get(target);
      if (entry === undefined) return false;
      if (entry.sourcesDirty) {
        const result = await refresh(entry, false);
        if (!result.ok || get(target) !== entry) return false;
        return result.defaultRead ?? readDefault(entry);
      }
      return readDefault(entry);
    },
    retryGroup(target: ModelDirectoryTarget, source: ModelSource) {
      const entry = get(target);
      const sources = entry === undefined ? undefined : directoryValue(entry.sources);
      if (entry === undefined || sources === undefined || !sources.sources.some(item => sourceKey(item) === sourceKey(source))) return;
      const expected = defaultGroup(entry, sources, true);
      if (entry.current.kind === "failed" && expected !== undefined && sourceKey(expected) === sourceKey(source)) {
        void readDefault(entry);
      } else {
        void readGroup(entry, source);
      }
    },
    /** 提交被权威端以目录错误拒绝：保留同一连接的候选名称，但必须重读后才能再用。 */
    rejectDraftCatalog(target: ModelDirectoryTarget, name: string | undefined, error: string): boolean {
      const entry = get(target);
      if (target.kind !== "draft" || !entry) return false;
      const source = directoryValue(entry.sources)?.sources.find(item =>
        item.name === name || (!desktop && name === undefined && sourceKey(item) === entry.currentSource));
      if (!source) return false;
      const key = sourceKey(source);
      const group = entry.groups.get(key);
      if (group?.kind !== "ready") return false;
      entry.groups.set(key, { kind: "failed", value: group.value, error });
      if (!desktop) entry.current = { kind: "failed", value: directoryValue(entry.current), error };
      publish();
      return true;
    },
    selectionConnectionVersion(target: ModelDirectoryTarget, catalog: BrowserModelCatalog): number {
      const entry = get(target);
      const source = entry === undefined ? undefined : directoryValue(entry.sources)?.sources.find(item => item.name === catalog.name);
      const group = source && entry?.groups.get(sourceKey(source));
      if (entry === undefined || source === undefined || entry.sources.kind !== "ready" || group?.kind !== "ready" || group.value !== catalog) {
        throw new Error("The provider catalog changed. Choose the model again.");
      }
      return entry.connectionVersions.get(sourceKey(source)) ?? 0;
    },
    confirm(target: ModelDirectoryTarget, catalog: BrowserModelCatalog, modelId: string, connectionVersion: number) {
      const entry = get(target);
      if (entry === undefined) return;
      entry.selectionVersion += 1;
      const source = directoryValue(entry.sources)?.sources.find(item => item.name === catalog.name);
      if (source === undefined || entry.invalidGroups.has(sourceKey(source))
        || (entry.connectionVersions.get(sourceKey(source)) ?? 0) !== connectionVersion) {
        cancelDefault(entry);
        entry.current = idle;
        if (entry.sourcesDirty) void refresh(entry, false);
        else void readDefault(entry);
        return;
      }
      entry.currentSource = sourceKey(source);
      entry.current = { kind: "ready", value: { ...catalog, currentModelId: modelId, defaultModelNotice: undefined } };
      publish();
    },
    invalidate(connections: readonly ModelConnection[], active: ModelDirectoryTarget | null) {
      if (connections.length === 0) return;
      const changed = new Set(connections.map(connection => modelSourceKey(connection.family, connection.name)));
      const deleted = new Set(connections.filter(connection => connection.deleted)
        .map(connection => modelSourceKey(connection.family, connection.name)));
      for (const entry of entries.values()) {
        entry.sourcesDirty = true;
        entry.sourceTask?.controller.abort();
        entry.sourceTask = undefined;
        const sources = directoryValue(entry.sources);
        const candidate = sources === undefined ? undefined : defaultGroup(entry, sources, false);
        entry.sources = sources === undefined ? idle : { kind: "ready", value: {
          ...sources, sources: sources.sources.filter(source => !deleted.has(sourceKey(source))),
        } };
        const defaultAffected = (entry.defaultSource !== undefined && changed.has(entry.defaultSource))
          || (entry.currentSource !== undefined && changed.has(entry.currentSource))
          || (entry.current.kind === "failed" && candidate !== undefined && changed.has(sourceKey(candidate)));
        if (defaultAffected) {
          cancelDefault(entry);
          entry.current = idle;
          entry.currentSource = undefined;
          entry.selectionVersion += 1;
        }
        for (const key of changed) {
          entry.invalidGroups.add(key);
          entry.connectionVersions.set(key, (entry.connectionVersions.get(key) ?? 0) + 1);
          entry.groupTasks.get(key)?.controller.abort();
          entry.groupTasks.delete(key);
          entry.groups.delete(key);
        }
      }
      publish();
      const entry = active === null ? undefined : get(active);
      if (entry !== undefined) void refresh(entry, false);
    },
    reset() {
      for (const entry of entries.values()) cancel(entry);
      entries.clear();
    },
  };
}

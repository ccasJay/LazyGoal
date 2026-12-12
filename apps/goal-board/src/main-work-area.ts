import { currentRelativePath, type FileTarget } from "./files/files-state";

/** 同一 Goal 的主区工具使用单例标签；Run 和事件只是 Trajectory 内的导航。 */
export type MainTool = "architecture" | "trajectory" | "plan";
type DocumentTarget = Exclude<FileTarget, { kind: "browse" }>;
export type MainTab =
  | { readonly id: MainTool; readonly kind: MainTool }
  | { readonly id: "files"; readonly kind: "files" }
  | { readonly id: `document-${number}`; readonly kind: "document"; readonly target: DocumentTarget; readonly preview: boolean };

/** 标签身份只在当前作用域有效；关闭标签不改变 Goal 或其执行。 */
export interface MainTabs {
  readonly tabs: readonly MainTab[];
  readonly active: MainTab["id"] | null;
  readonly nextDocumentId: number;
}

export const EMPTY_MAIN: MainTabs = { tabs: [], active: null, nextDocumentId: 1 };

export function activeMainTab(state: MainTabs): MainTab | undefined {
  return state.tabs.find(tab => tab.id === state.active);
}

/** 工具已打开时只激活，不重复创建或把它当作显隐开关。 */
export function openMainTool(state: MainTabs, tool: MainTool): MainTabs {
  return state.tabs.some(tab => tab.id === tool) ? activateMainTab(state, tool)
    : { ...state, tabs: [...state.tabs, { id: tool, kind: tool }], active: tool };
}

/** 已有文档优先；没有文档时使用唯一的文件浏览起点。 */
export function openMainFiles(state: MainTabs): MainTabs {
  if (activeMainTab(state)?.kind === "document") return state;
  const doc = state.tabs.filter(tab => tab.kind === "document").at(-1);
  if (doc !== undefined) return activateMainTab(state, doc.id);
  return state.tabs.some(tab => tab.id === "files") ? activateMainTab(state, "files")
    : { ...state, tabs: [...state.tabs, { id: "files", kind: "files" }], active: "files" };
}

function sameDocument(a: DocumentTarget, b: DocumentTarget): boolean {
  if (a.kind === "current" && b.kind === "current") return a.path === b.path;
  if (a.kind === "function" && b.kind === "function") return a.path === b.path && a.anchor === b.anchor;
  if (a.kind === "changes" && b.kind === "changes") return a.runId === b.runId && a.through === b.through;
  if (a.kind === "record" && b.kind === "record") {
    return a.record.runId === b.record.runId && a.record.actionId === b.record.actionId
      && a.record.sequence === b.record.sequence;
  }
  return false;
}

/**
 * 打开只读文档。同一 Scope 内相同来源复用标签；只有未固定的普通树预览可以被下一次树选择替换。
 * 签名只用于同进程匹配，不进入 DOM 标识或跨项目记忆。
 */
export function openMainDocument(state: MainTabs, target: DocumentTarget, asPreview = false): MainTabs {
  const preview = asPreview && target.kind === "current";
  const existing = state.tabs.find(tab => tab.kind === "document" && sameDocument(tab.target, target));
  if (existing?.kind === "document") {
    return {
      ...state, active: existing.id,
      tabs: state.tabs.map(tab => tab.id === existing.id ? {
        ...existing, target: target.kind === "current" && existing.target.kind === "current"
          ? { ...existing.target, ...target } : target,
        preview: preview && existing.preview,
      } : tab),
    };
  }
  const replacing = preview ? state.tabs.find(tab => tab.kind === "document" && tab.preview) : undefined;
  const emptyFiles = state.tabs.find(tab => tab.kind === "files");
  const placeholder = replacing?.id ?? emptyFiles?.id;
  const tab = { id: `document-${state.nextDocumentId}` as const, kind: "document" as const, target, preview };
  const tabs = placeholder === undefined ? [...state.tabs, tab] : state.tabs.map(current => current.id === placeholder ? tab : current);
  return { tabs, active: tab.id, nextDocumentId: state.nextDocumentId + 1 };
}

export function activateMainTab(state: MainTabs, id: MainTab["id"]): MainTabs {
  return id === state.active || !state.tabs.some(tab => tab.id === id) ? state : { ...state, active: id };
}

/** 关闭活动项选右邻，右侧没有则选左邻；最后一项回到同一 Goal 的主区概览。 */
export function closeMainTab(state: MainTabs, id: MainTab["id"]): MainTabs {
  const index = state.tabs.findIndex(tab => tab.id === id);
  if (index < 0) return state;
  const tabs = state.tabs.filter(tab => tab.id !== id);
  return { ...state, tabs, active: state.active === id ? (tabs[index] ?? tabs[index - 1])?.id ?? null : state.active };
}

export function pinMainTab(state: MainTabs, id: MainTab["id"]): MainTabs {
  if (!state.tabs.some(tab => tab.id === id && tab.kind === "document" && tab.preview)) return state;
  return { ...state, tabs: state.tabs.map(tab => tab.id === id && tab.kind === "document" ? { ...tab, preview: false } : tab) };
}

/**
 * 切项目后，仅保留安全的标签身份和明确打开的当前文件位置。历史正文、函数签名、DOM 与缓存都不跨 Shell。
 * 宿主变更会替换整个内存实例，不通过偏好 Cookie 或 localStorage 保存。
 */
export function createMainTabsMemory() {
  const byScope = new Map<string, MainTabs>();
  return {
    read: (scope: string): MainTabs | undefined => byScope.get(scope),
    remember(scope: string, state: MainTabs): void {
      const tabs: MainTab[] = [];
      for (const tab of state.tabs) {
        if (tab.kind !== "document") tabs.push(tab);
        else if (tab.target.kind === "current" && currentRelativePath(tab.target.path, "/") === tab.target.path) {
          const { path, line } = tab.target;
          tabs.push({ ...tab, target: { kind: "current", path, ...(line === undefined ? {} : { line }) } });
        }
      }
      const active = tabs.some(tab => tab.id === state.active) ? state.active : tabs.at(-1)?.id ?? null;
      byScope.delete(scope);
      if (tabs.length === 0) return;
      byScope.set(scope, { tabs, active, nextDocumentId: state.nextDocumentId });
      if (byScope.size > 24) {
        const oldest = byScope.keys().next();
        if (!oldest.done) byScope.delete(oldest.value);
      }
    },
  };
}

export function mainTabTitle(tab: MainTab) {
  if (tab.kind === "architecture") return { title: "Architecture", label: "Architecture", path: undefined };
  if (tab.kind === "trajectory") return { title: "Trajectory", label: "Trajectory", path: undefined };
  if (tab.kind === "plan") return { title: "Plan", label: "Plan", path: undefined };
  if (tab.kind === "files") return { title: "Files", label: "Files", path: undefined };
  if (tab.kind !== "document") throw new Error("Unknown Main tab");
  if (tab.target.kind === "changes") {
    const title = `Run ${tab.target.runNumber} changes`;
    return { title, label: title, path: undefined };
  }
  if (tab.target.kind === "function") return { title: tab.target.title, label: `Function: ${tab.target.title}`, path: tab.target.path };
  const path = tab.target.kind === "record" ? tab.target.record.path : tab.target.path;
  const leaf = path.split("/").at(-1) ?? path;
  return tab.target.kind === "record"
    ? { title: leaf, label: `Run record: ${leaf}`, path }
    : { title: leaf, label: leaf, path };
}

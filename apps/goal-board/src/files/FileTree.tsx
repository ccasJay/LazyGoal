import { createRef, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button as AriaButton, Tree, TreeItem, TreeItemContent, type Key } from "react-aria-components";
import { ChevronDown, ChevronRight, File, Folder, FolderOpen } from "lucide-react";
import { Button } from "../components/ui/button";
import { BrowserApiError, browserApi } from "../api";
import type { FilesScope } from "./files-context";
import { type DirectoryState, receiveDirectory } from "./directory-state";
import { fileError } from "./file-errors";

export function useFileTree(scope: FilesScope, visible: boolean) {
  const [pages, setPages] = useState<ReadonlyMap<string, DirectoryState>>(() => new Map());
  const [expanded, setExpanded] = useState<Set<Key>>(() => new Set());
  const requests = useRef(new Map<string, AbortController>());
  const pagesRef = useRef(pages);
  const update = (path: string, entry: DirectoryState) => {
    const changed = new Map(pagesRef.current).set(path, entry);
    pagesRef.current = changed;
    setPages(changed);
  };
  const load = useCallback(async (path: string, cursor?: string) => {
    if (requests.current.has(path)) return;
    const controller = new AbortController();
    const previous = pagesRef.current.get(path);
    requests.current.set(path, controller);
    update(path, { ...(previous ?? { entries: [] }), error: undefined, loading: true });
    try {
      const response = await browserApi.goalDirectory(scope.projectId, scope.goalId, path, cursor, controller.signal);
      if (!controller.signal.aborted) update(path, receiveDirectory(path, previous, cursor, response));
    } catch (e) {
      if (controller.signal.aborted) return;
      const stale = (e instanceof BrowserApiError && e.code === "directory_cursor_stale") ||
        (e instanceof Error && e.message === "directory_cursor_stale");
      update(path, { ...(previous ?? { entries: [] }), loading: false, stale,
        error: stale ? "This folder changed. Reload it from the first page." : fileError(e) });
    } finally { if (requests.current.get(path) === controller) requests.current.delete(path); }
  }, [scope.projectId, scope.goalId]);
  useEffect(() => () => { for (const ctl of requests.current.values()) ctl.abort(); requests.current.clear(); }, []);
  useEffect(() => { if (visible && (!pagesRef.current.has("") || pagesRef.current.get("")?.loading && !requests.current.has(""))) void load(""); }, [visible, load]);
  const expand = (keys: Set<Key>) => {
    setExpanded(keys);
    for (const key of keys) if (typeof key === "string" && !pagesRef.current.has(key)) void load(key);
  };
  return { pages, expanded, expand, load };
}

export function FileTree({ tree, selected, onChoose }: {
  tree: ReturnType<typeof useFileTree>; selected?: string; onChoose: (path: string, trigger: HTMLElement | null) => void;
}) {
  const { pages, expanded, expand, load } = tree;
  const footer = (path: string, state?: DirectoryState) => {
    if (!state || state.loading) return <span role="status">Loading folder…</span>;
    if (state.error) return <><span role="alert">{state.error}</span>
      <Button variant="ghost" size="sm" onClick={() => void load(path, state.stale ? undefined : state.nextCursor)}>
        {state.stale ? "Reload folder" : "Retry folder"}</Button></>;
    if (state.nextCursor) return <Button variant="ghost" size="sm" onClick={() => void load(path, state.nextCursor)}>Load more files</Button>;
    if (!state.entries.length) return <span>Empty folder</span>;
    return null;
  };
  const nodes = (path: string): ReactNode => {
    const state = pages.get(path);
    return state?.entries.map(item => {
      const directory = item.kind === "directory";
      const current = !directory && selected === item.path;
      const row = createRef<HTMLDivElement>();
      return <TreeItem data-current={current || undefined} key={item.path} id={item.path} textValue={item.name} hasChildItems={directory}
        ref={row}
        onAction={() => {
          if (!directory) { onChoose(item.path, row.current); return; }
          const next = new Set(expanded);
          if (next.has(item.path)) next.delete(item.path); else next.add(item.path);
          expand(next);
        }}>
        <TreeItemContent>{({ level, isExpanded }) => <div className="files-tree-row" style={{ paddingInlineStart: (level - 1) * 14 }}>
          {directory ? <AriaButton slot="chevron" aria-label={`${isExpanded ? "Collapse" : "Expand"} ${item.name}`}>
            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</AriaButton> : <span className="files-tree-gutter" />}
          {directory ? (isExpanded ? <FolderOpen size={15} /> : <Folder size={15} />) : <File size={15} />}
          <span className="files-tree-name" aria-current={current ? "location" : undefined}>{item.name}</span>
        </div>}</TreeItemContent>
        {directory && expanded.has(item.path) && nodes(item.path)}
        {directory && expanded.has(item.path) && folderStatus(item.path)}
      </TreeItem>;
    });
  };
  const folderStatus = (path: string) => {
    const content = footer(path, pages.get(path));
    if (!content) return null;
    // NUL 不可能是文件名，状态键与服务端路径不会相撞。
    return <TreeItem id={"\0status:" + path} textValue="Folder status" className="files-tree-status" key={"\0status:" + path}>
      <TreeItemContent><div>{content}</div></TreeItemContent>
    </TreeItem>;
  };
  return <div className="files-tree-scroll">
    {/* 文件树负责导航，不使用集合选择；即使已有当前文档，点击及 Enter 仍是主操作。 */}
    {pages.get("")?.entries.length ? <Tree aria-label="Execution files" selectionMode="none"
      expandedKeys={expanded} onExpandedChange={expand}>
      {nodes("")}
    </Tree> : null}
    <div className="files-root-status">{footer("", pages.get(""))}</div>
  </div>;
}

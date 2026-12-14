import { createRef, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button as AriaButton, Tree, TreeItem, TreeItemContent, type Key } from "react-aria-components";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../components/ui/dropdown-menu";
import { Plus, ChevronDown, ChevronRight, File, Folder, FolderOpen } from "lucide-react";
import { Button } from "../components/ui/button";
import { BrowserApiError, browserApi } from "../api";
import type { FilesScope } from "./files-context";
import { type DirectoryState, receiveDirectory } from "./directory-state";
import { fileError } from "./file-errors";
import { useGoalFileChanges } from "./file-changes";

export function useFileTree(scope: FilesScope, visible: boolean) {
  const [pages, setPages] = useState<ReadonlyMap<string, DirectoryState>>(() => new Map());
  const [expanded, setExpanded] = useState<Set<Key>>(() => new Set());
  const requests = useRef(new Map<string, AbortController>());
  const pendingRefresh = useRef(new Set<string>());
  const pagesRef = useRef(pages);
  const update = (path: string, entry: DirectoryState) => {
    const changed = new Map(pagesRef.current).set(path, entry);
    pagesRef.current = changed;
    setPages(changed);
  };
  const load = useCallback(async function loadDirectory(path: string, cursor?: string, refresh = false) {
    if (requests.current.has(path)) {
      if (refresh) pendingRefresh.current.add(path);
      return;
    }
    const controller = new AbortController();
    const previous = pagesRef.current.get(path);
    requests.current.set(path, controller);
    update(path, { ...(previous ?? { entries: [] }), error: undefined, loading: true });
    try {
      const page = async (after?: string) => browserApi.goalDirectory(scope.projectId, scope.goalId, path, after, controller.signal);
      let next = receiveDirectory(path, previous, cursor, await page(cursor));
      // 重新列出原来加载的范围，不把旧页的游标拼接到新版。
      while (refresh && next.nextCursor !== undefined && next.entries.length < (previous?.entries.length ?? 0)) {
        const after = next.nextCursor;
        next = receiveDirectory(path, next, after, await page(after));
      }
      if (!controller.signal.aborted) update(path, next);
    } catch (e) {
      if (controller.signal.aborted) return;
      const code = e instanceof BrowserApiError ? e.code : e instanceof Error ? e.message : undefined;
      const stale = code === "directory_cursor_stale";
      const invalid = code === "file_not_found" || code === "file_not_regular"
        || code === "file_access_denied" || code?.startsWith("goal_root_");
      update(path, { ...(invalid ? { entries: [] } : previous ?? { entries: [] }), loading: false, stale,
        error: stale ? "This folder changed. Reload it from the first page." : fileError(e) });
    } finally {
      if (requests.current.get(path) === controller) {
        requests.current.delete(path);
        if (!controller.signal.aborted && pendingRefresh.current.delete(path)) void loadDirectory(path, undefined, true);
      }
    }
  }, [scope.projectId, scope.goalId]);
  useEffect(() => () => {
    for (const ctl of requests.current.values()) ctl.abort();
    requests.current.clear();
    pendingRefresh.current.clear();
  }, []);
  const directories = [""];
  const visibleChildren = (parent: string) => {
    for (const child of pages.get(parent)?.entries ?? []) {
      if (child.kind === "directory" && expanded.has(child.path)) {
        directories.push(child.path);
        visibleChildren(child.path);
      }
    }
  };
  if (visible) visibleChildren("");
  const refresh = (paths: readonly string[]) => {
    for (const path of paths) void load(path, undefined, true);
  };
  useGoalFileChanges(scope, visible, directories, undefined, changes => refresh(changes.directories));
  useEffect(() => { if (visible) void load("", undefined, pagesRef.current.has("")); }, [visible, load]);
  const expand = (keys: Set<Key>) => {
    setExpanded(keys);
    for (const key of keys) if (typeof key === "string" && !pagesRef.current.has(key)) void load(key);
  };
  return { pages, expanded, expand, load, refresh: () => refresh(directories) };
}

export function FileTree({ tree, selected, onChoose, attachmentMenu }: {
  attachmentMenu?: { menuPath?: string; setMenuPath: (path?: string) => void; attach: (path: string) => void };
  tree: ReturnType<typeof useFileTree>; selected?: string; onChoose: (path: string, trigger: HTMLElement | null) => void;
}) {
  const { pages, expanded, expand, load } = tree;
  const footer = (path: string, state?: DirectoryState) => {
    if (!state || (state.loading && !state.loaded)) return <span role="status">Loading folder…</span>;
    if (state.error) return <><span role="alert">{state.error}</span>
      <Button variant="ghost" size="sm" onClick={() => void load(path, state.stale ? undefined : state.nextCursor)}>
        {state.stale ? "Reload folder" : "Retry folder"}</Button></>;
    if (state.nextCursor) return <Button variant="ghost" size="sm" disabled={state.loading} onClick={() => void load(path, state.nextCursor)}>Load more files</Button>;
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
        <TreeItemContent>{({ level, isExpanded }) => <div className="files-tree-row" onContextMenu={event => {
          if (attachmentMenu && !directory) { event.preventDefault(); attachmentMenu.setMenuPath(item.path); }
        }} style={{ paddingInlineStart: (level - 1) * 14 }}>
          {directory ? <AriaButton slot="chevron" aria-label={`${isExpanded ? "Collapse" : "Expand"} ${item.name}`}>
            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</AriaButton> : <span className="files-tree-gutter" />}
          {directory ? (isExpanded ? <FolderOpen size={15} /> : <Folder size={15} />) : <File size={15} />}
          <span className="files-tree-name" aria-current={current ? "location" : undefined}>{item.name}</span>
          {!directory && attachmentMenu && <DropdownMenu open={attachmentMenu.menuPath === item.path}
            onOpenChange={open => attachmentMenu.setMenuPath(open ? item.path : undefined)}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="files-attach" type="button" size="sm" aria-label={"Attach " + item.name}>
                <Plus aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => attachmentMenu.attach(item.path)}>Add to Chat</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>}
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

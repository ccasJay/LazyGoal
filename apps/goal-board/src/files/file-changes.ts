import { useEffect, useLayoutEffect, useRef } from "react";
import type { BrowserGoalFileInvalidation } from "../../../../packages/web-contracts/src";
import { browserApi } from "../api";
import type { FilesScope } from "./files-context";

const RETRY_MS = 3000;
const MAX_WATCHED_FOLDERS = 32;

/** 只订阅当前可见范围；重连、聚焦和重新可见都复核磁盘。 */
export function useGoalFileChanges(scope: FilesScope, enabled: boolean, directories: readonly string[], file: string | undefined,
    refresh: (changes: BrowserGoalFileInvalidation) => void) {
  const current = useRef(refresh);
  useLayoutEffect(() => { current.current = refresh; }, [refresh]);
  const directoryKey = JSON.stringify(directories);
  const { hostEpoch, projectId, goalId, root } = scope;
  useEffect(() => {
    if (!enabled) return;
    const folders: string[] = JSON.parse(directoryKey);
    const watched = folders.slice(0, MAX_WATCHED_FOLDERS);
    const overflow = folders.slice(MAX_WATCHED_FOLDERS);
    const ctl = new AbortController();
    let retry: number | undefined;
    const deliver = (changes: BrowserGoalFileInvalidation) => {
      if (!ctl.signal.aborted && document.visibilityState !== "hidden") current.current(changes);
    };
    const revalidate = () => deliver({ directories: folders, file: file !== undefined });
    const query = new URLSearchParams();
    for (const folder of watched) query.append("directory", folder);
    if (file !== undefined) query.set("file", file);
    const listen = async () => {
      let connected = false;
      try {
        for await (const changes of browserApi.goalFileChanges(projectId, goalId, query, ctl.signal)) {
          connected = true;
          deliver({ directories: changes.directories.filter(folder => watched.includes(folder)), file: file !== undefined && changes.file });
        }
      } catch {
        // 原生监听不可用或连接短暂断开时，现有授权读取仍可刷新。
      } finally {
        if (!ctl.signal.aborted) {
          if (connected) revalidate();
          retry = window.setTimeout(() => { revalidate(); void listen(); }, RETRY_MS);
        }
      }
    };
    window.addEventListener("focus", revalidate);
    document.addEventListener("visibilitychange", revalidate);
    void listen();
    const overflowTimer = overflow.length > 0
      ? window.setInterval(() => deliver({ directories: overflow, file: false }), RETRY_MS) : undefined;
    return () => {
      ctl.abort();
      window.clearTimeout(retry);
      window.clearInterval(overflowTimer);
      window.removeEventListener("focus", revalidate);
      document.removeEventListener("visibilitychange", revalidate);
    };
  }, [enabled, hostEpoch, projectId, goalId, root, directoryKey, file]);
}

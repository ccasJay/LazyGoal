import type { BrowserGoalDirectoryPage } from "../../../../packages/web-contracts/src";

export type DirectoryState = { entries: BrowserGoalDirectoryPage["entries"]; nextCursor?: string;
  loading?: boolean; error?: string; stale?: boolean; loaded?: boolean };

/** 不拼接其它目录、过时游标或包含重复路径的续页。刷新由调用方显式从第一页重新发起。 */
export function receiveDirectory(path: string, previous: DirectoryState | undefined, cursor: string | undefined,
    response: BrowserGoalDirectoryPage): DirectoryState {
  if (response.path !== path || (cursor !== undefined && cursor !== previous?.nextCursor)) {
    throw new Error("directory_cursor_stale");
  }
  const entries = cursor === undefined ? response.entries : [...previous!.entries, ...response.entries];
  if (new Set(entries.map(item => item.path)).size !== entries.length) throw new Error("directory_cursor_stale");
  return { entries, nextCursor: response.nextCursor, loaded: true };
}

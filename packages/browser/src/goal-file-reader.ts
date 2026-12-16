import { watch, type BigIntStats, type FSWatcher, type WatchEventType } from "node:fs";
import { lstat, opendir, readdir, realpath } from "node:fs/promises";
import { basename, join, posix } from "node:path";
import { createHash } from "node:crypto";
import type { BrowserGoalDirectoryPage } from "../../web-contracts/src/index";

import {
    WORKSPACE_FILE_RECOVERY_DIRECTORY,
    WorkspaceEntryError,
    containsPrivateKeyText,
    decodeWorkspaceUtf8,
    protectedFilePath,
    readVerifiedWorkspaceBytes,
    validRelativePath,
    withVerifiedWorkspaceEntry,
    type VerifiedWorkspaceEntry,
    type VerifiedWorkspaceRoot,
} from "../../sandbox/src/index";

export const GOAL_TEXT_MAX_BYTES = 256 * 1024;
export const GOAL_FILE_RECOVERY_DIRECTORY = WORKSPACE_FILE_RECOVERY_DIRECTORY;
export { protectedFilePath };

/** 文件读取 HTTP 错误只携带稳定码，不转发宿主路径、系统诊断或正文。 */
export class GoalFileError extends Error {
    constructor(readonly code: string, readonly status: 400 | 403 | 404 | 409 | 413 | 415 | 503) {
        super(code);
    }
}

/** 根以外的每一段路径都不得穿过受保护条目。 */
export function checkRelativePath(value: string, allowRoot: boolean): void {
    if (!validRelativePath(value, allowRoot)) throw new GoalFileError("invalid_file_request", 400);
    if (protectedFilePath(value)) throw new GoalFileError("file_access_denied", 403);
}

type NodeIdentity = Pick<BigIntStats, "dev" | "ino">;
/** 本次项目授权所确认的真实根路径与节点。 */
export type BoundGoalFileRoot = VerifiedWorkspaceRoot;
const sameNode = (a: NodeIdentity, b: NodeIdentity) => a.dev === b.dev && a.ino === b.ino;

function classify(error: unknown): never {
    if (error instanceof GoalFileError) throw error;
    if (error instanceof WorkspaceEntryError) {
        switch (error.code) {
            case "invalid_path": throw new GoalFileError("invalid_file_request", 400);
            case "root_missing": throw new GoalFileError("goal_root_missing", 503);
            case "root_unmounted": throw new GoalFileError("goal_root_unmounted", 403);
            case "entry_denied": throw new GoalFileError("file_access_denied", 403);
            case "entry_not_regular": throw new GoalFileError("file_not_regular", 415);
            case "entry_too_large": throw new GoalFileError("file_too_large", 413);
        }
    }
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") throw new GoalFileError("file_not_found", 404);
    if (code === "ELOOP" || code === "EACCES" || code === "EPERM" || code === "EMLINK") {
        throw new GoalFileError("file_access_denied", 403);
    }
    throw new GoalFileError("file_read_unavailable", 503);
}

async function withEntry<T>(
    root: BoundGoalFileRoot, path: string, directory: boolean,
    read: (entry: VerifiedWorkspaceEntry) => Promise<T>, writable = false,
): Promise<T> {
    try {
        return await withVerifiedWorkspaceEntry(root, path, directory, read, writable);
    } catch (error) {
        return classify(error);
    }
}

function decodeVerifiedGoalText(path: string, bytes: Uint8Array): string {
    if (/\.(?:png|jpe?g|gif|webp|ico|pdf|zip|gz|bz2|xz|7z|tar|wasm|exe|so|dylib|dll|class|sqlite3?|mp[34]|woff2?|ttf|otf)$/i.test(path)) {
        throw new GoalFileError("file_not_text", 415);
    }
    const text = decodeWorkspaceUtf8(bytes);
    if (text === undefined) throw new GoalFileError("file_not_text", 415);
    if (containsPrivateKeyText(text)) throw new GoalFileError("file_access_denied", 403);
    return text;
}

/** 文件预览和保存共用 256 KiB 的文本边界。 */
export function decodeGoalText(path: string, bytes: Uint8Array): string {
    if (bytes.byteLength > GOAL_TEXT_MAX_BYTES) throw new GoalFileError("file_too_large", 413);
    return decodeVerifiedGoalText(path, bytes);
}

/** 草稿采用一种行结束符；混用时只读，避免保存未编辑的行时改变字节。 */
export function checkEditableLineEndings(text: string): void {
    if (new Set(text.match(/\r\n|\r|\n/gu) ?? []).size > 1) throw new GoalFileError("file_mixed_line_endings", 415);
}

async function verifiedText(path: string, entry: VerifiedWorkspaceEntry) {
    return decodeGoalText(path, await readVerifiedWorkspaceBytes(entry, GOAL_TEXT_MAX_BYTES));
}

/** 共享执行根与内容校验；调用方在验证文件节点后、读取前决定自己的字节预算。 */
export async function readBoundedGoalText(
    root: BoundGoalFileRoot, path: string, byteLimit: (size: bigint) => number, signal?: AbortSignal,
): Promise<{ readonly text: string; readonly byteLength: number }> {
    checkRelativePath(path, false);
    const check = () => signal?.throwIfAborted();
    check();
    return withEntry(root, path, false, async entry => {
        check();
        const bytes = await readVerifiedWorkspaceBytes(entry, byteLimit(entry.stats.size), check);
        check();
        return { text: decodeVerifiedGoalText(path, bytes), byteLength: bytes.byteLength };
    });
}

export async function readGoalText(root: BoundGoalFileRoot, path: string, limit = GOAL_TEXT_MAX_BYTES): Promise<string> {
    const result = await readBoundedGoalText(root, path, () => Math.min(limit, GOAL_TEXT_MAX_BYTES));
    return result.text;
}

/** 在受限根中枚举有限个直接子目录；超限整体拒绝，避免截断后的结果随目录顺序变化。 */
export async function listBoundedDirectories(root: BoundGoalFileRoot, path: string, limit: number): Promise<string[]> {
    checkRelativePath(path, false);
    return withEntry(root, path, true, async ({ handle, path: full }) => {
        const iterator = await opendir(process.platform === "linux" ? `/proc/self/fd/${handle.fd}` : full);
        const names: string[] = [];
        let scanned = 0;
        for await (const entry of iterator) {
            if (++scanned > limit) throw new GoalFileError("directory_limit_exceeded", 413);
            if (entry.isDirectory()) names.push(entry.name);
        }
        return names.sort();
    });
}

/** 只打开已有、当前用户所有的普通文本；返回提交进程重验所需的实际节点与版本。 */
export async function readWritableGoalText(root: BoundGoalFileRoot, path: string) {
    checkRelativePath(path, false);
    return withEntry(root, path, false, async entry => {
        const { stats, parent } = entry;
        if (!parent || stats.uid !== BigInt(process.getuid?.() ?? -1)
            || (stats.mode & 0o200n) === 0n || (stats.mode & 0o7000n) !== 0n) {
            throw new GoalFileError("file_not_writable", 403);
        }
        const text = await verifiedText(path, entry);
        checkEditableLineEndings(text);
        const stamp = [stats.dev, stats.ino, stats.size, stats.mtimeNs, stats.ctimeNs, stats.mode, stats.uid, stats.gid].map(String);
        return { text, parent, leaf: basename(path), stamp, digest: createHash("sha256").update(text).digest("hex") };
    }, true);
}

/** 只监听已验证目录的直接变化，文件原子替换后父目录的监听保持有效。 */
export async function watchGoalDirectory(
    root: BoundGoalFileRoot, path: string, changed: (event: WatchEventType, name: string | null) => void, failed: () => void,
): Promise<{ close: () => void; valid: () => Promise<boolean> }> {
    let watcher: FSWatcher | undefined;
    try {
        const valid = await withEntry(root, path, true, async ({ handle, path: full, stats }) => {
            watcher = watch(process.platform === "linux" ? `/proc/self/fd/${handle.fd}` : full,
                { persistent: false }, (event, name) => changed(event, name));
            watcher.on("error", failed);
            return async () => {
                try { return await realpath(full) === full && sameNode(stats, await lstat(full, { bigint: true })); }
                catch { return false; }
            };
        });
        return { close: () => watcher?.close(), valid };
    } catch (error) {
        watcher?.close();
        throw error;
    }
}

export async function listGoalDirectory(root: BoundGoalFileRoot, path: string) {
    checkRelativePath(path, true);
    return withEntry(root, path, true, async ({ handle, path: full, stats }) => {
        const target = process.platform === "linux" ? `/proc/self/fd/${handle.fd}` : full;
        const entries: BrowserGoalDirectoryPage["entries"][number][] = [];
        for (const entry of await readdir(target, { withFileTypes: true })) {
            const childPath = posix.join(path, entry.name);
            if (!validRelativePath(childPath, false) || entry.name.includes("\uFFFD") || protectedFilePath(childPath)
                || (!entry.isDirectory() && !entry.isFile())) continue;
            const child = await lstat(join(target, entry.name), { bigint: true }).catch(() => undefined);
            if (child === undefined || (!child.isDirectory() && (!child.isFile() || child.nlink !== 1n))) continue;
            if (process.platform === "darwin") {
                // Darwin 的 readdir 接收路径；逐项用 O_NOFOLLOW_ANY 打开并确认节点后才公开其名字。
                const verified = await withEntry(root, childPath, child.isDirectory(), async bound => sameNode(child, bound.stats))
                    .catch(() => false);
                if (!verified) continue;
            }
            entries.push({ name: entry.name, path: childPath, kind: child.isDirectory() ? "directory" : "file" });
        }
        const after = await handle.stat({ bigint: true });
        if (stats.mtimeNs !== after.mtimeNs || stats.ctimeNs !== after.ctimeNs) throw new GoalFileError("directory_cursor_stale", 409);
        entries.sort((a, b) => a.kind !== b.kind ? (a.kind === "directory" ? -1 : 1) : a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
        const version = createHash("sha256").update(JSON.stringify([String(stats.dev), String(stats.ino), entries])).digest("hex");
        return { entries, version };
    });
}

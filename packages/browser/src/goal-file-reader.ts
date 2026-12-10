import { constants, type BigIntStats } from "node:fs";
import { lstat, open, opendir, readdir, realpath, type FileHandle } from "node:fs/promises";
import { basename, dirname, join, posix } from "node:path";
import { createHash } from "node:crypto";
import type { BrowserGoalDirectoryPage } from "../../web-contracts/src/index";

export const GOAL_TEXT_MAX_BYTES = 256 * 1024;
export const GOAL_FILE_RECOVERY_DIRECTORY = ".lazygoal-file-recovery";
const deniedNames = new Set([
    ".git", ".lazygoal", ".ssh", ".aws", ".gnupg", ".kube", ".docker", ".azure",
    ".netrc", "_netrc", ".npmrc", ".pypirc", ".git-credentials", ".gitconfig", ".envrc",
    ".bash_history", ".zsh_history", "credentials", "credentials.json", "credentials.toml",
    "application_default_credentials.json", "access_tokens.db", "credentials.db", "kubeconfig", ".terraform", ".secrets", ".authinfo", ".pgpass",
    "client_secret.json", "secrets.json", "auth.json", "keychain-db", ".ds_store", GOAL_FILE_RECOVERY_DIRECTORY,
]);

/** 文件读取 HTTP 错误只携带稳定码，不转发宿主路径、系统诊断或正文。 */
export class GoalFileError extends Error {
    constructor(readonly code: string, readonly status: 400 | 403 | 404 | 409 | 413 | 415 | 503) {
        super(code);
    }
}

export function protectedFileName(name: string): boolean {
    const value = name.toLowerCase().normalize("NFKC");
    return deniedNames.has(value) || value.startsWith(".lazygoal-editor-") || /^\.env(?:$|[.-])/.test(value)
        || /^id_(?:rsa|dsa|ecdsa|ed25519)(?:$|[._-])/.test(value)
        || /\.(?:pem|key|p12|pfx|ppk|kdbx|jks|keystore|keychain(?:-db)?)$/.test(value)
        || /^(?:service[_-]account|client[_-]secret)[._-].*\.json$/.test(value);
}

export function protectedFilePath(value: string): boolean {
    const canonical = value.toLowerCase().normalize("NFKC");
    return canonical.split("/").some(protectedFileName)
        || /(?:^|\/)\.config\/(?:gh|glab-cli|gcloud|op|rclone)(?:\/|$)/.test(canonical);
}

export function validRelativePath(value: string, allowRoot: boolean): boolean {
    if (value === "") return allowRoot;
    const components = value.split("/");
    return Buffer.byteLength(value) <= 4096 && !/[\\:\x00-\x1f\x7f]/u.test(value)
        && components.every(part => part !== "" && part !== "." && part !== ".." && Buffer.byteLength(part) <= 255);
}

/** 根以外的每一段路径都不得穿过受保护条目。 */
export function checkRelativePath(value: string, allowRoot: boolean): void {
    if (!validRelativePath(value, allowRoot)) throw new GoalFileError("invalid_file_request", 400);
    if (protectedFilePath(value)) throw new GoalFileError("file_access_denied", 403);
}

type NodeIdentity = Pick<BigIntStats, "dev" | "ino">;
/** 本次项目授权所确认的根路径及文件系统节点；任何根句柄都必须与此授权身份相同。 */
export type BoundGoalFileRoot = NodeIdentity & { readonly path: string };
const sameNode = (a: NodeIdentity, b: NodeIdentity) => a.dev === b.dev && a.ino === b.ino;
// Darwin 的 O_NOFOLLOW_ANY 拒绝路径上的任何符号链接；与 O_NOFOLLOW 同用时 open(2) 返回 EINVAL。
const darwinNoFollowAny = 0x20000000;
const readFlags = constants.O_RDONLY | constants.O_NONBLOCK;

function classify(error: unknown, missingRoot: boolean): never {
    if (error instanceof GoalFileError) throw error;
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
        throw new GoalFileError(missingRoot ? "goal_root_missing" : "file_not_found", missingRoot ? 503 : 404);
    }
    if (code === "ELOOP" || code === "EACCES" || code === "EPERM" || code === "EMLINK") {
        throw new GoalFileError("file_access_denied", 403);
    }
    throw new GoalFileError("file_read_unavailable", 503);
}

type Opened = { handle: FileHandle; path: string; stats: BigIntStats; parent?: BoundGoalFileRoot };

/** 先识别普通文件/目录再以只读方式打开；已打开句柄必须仍与当前授权路径指向同一节点。 */
async function withEntry<T>(
    root: BoundGoalFileRoot, path: string, directory: boolean, read: (entry: Opened) => Promise<T>, writable = false,
): Promise<T> {
    const handles: FileHandle[] = [];
    let missingRoot = true;
    try {
        if (process.platform !== "linux" && process.platform !== "darwin") throw new GoalFileError("file_read_unavailable", 503);
        if (await realpath(root.path) !== root.path) throw new GoalFileError("file_access_denied", 403);
        const flags = readFlags | (process.platform === "darwin" ? darwinNoFollowAny : constants.O_NOFOLLOW);
        const rootHandle = await open(root.path, flags | constants.O_DIRECTORY);
        handles.push(rootHandle);
        const rootStats = await rootHandle.stat({ bigint: true });
        if (!sameNode(root, rootStats)) throw new GoalFileError("goal_root_unmounted", 403);
        missingRoot = false;
        let current = rootHandle;
        let full = root.path;
        let parent: BoundGoalFileRoot | undefined;
        const parts = path === "" ? [] : path.split("/");
        for (const [index, part] of parts.entries()) {
            full = join(full, part);
            const target = process.platform === "linux" ? `/proc/self/fd/${current.fd}/${part}` : full;
            const info = await lstat(target, { bigint: true });
            if (info.isSymbolicLink()) throw new GoalFileError("file_access_denied", 403);
            const needsDirectory = index < parts.length - 1 || directory;
            if (needsDirectory ? !info.isDirectory() : !info.isFile()) throw new GoalFileError("file_not_regular", 415);
            if (info.isFile() && info.nlink !== 1n) throw new GoalFileError("file_access_denied", 403);
            if (writable && !needsDirectory) {
                const stats = await current.stat({ bigint: true });
                parent = { path: dirname(full), dev: stats.dev, ino: stats.ino };
            }
            current = await open(target, flags | (needsDirectory ? constants.O_DIRECTORY : writable ? constants.O_RDWR : 0));
            handles.push(current);
            if (!sameNode(info, await current.stat({ bigint: true }))) throw new GoalFileError("file_access_denied", 403);
        }
        const stats = await current.stat({ bigint: true });
        const validate = async () => {
            if (await realpath(full) !== full || !sameNode(rootStats, await lstat(root.path, { bigint: true }))
                || !sameNode(stats, await lstat(full, { bigint: true }))) throw new GoalFileError("file_access_denied", 403);
            if (parent !== undefined && (await realpath(parent.path) !== parent.path
                || !sameNode(parent, await lstat(parent.path, { bigint: true })))) throw new GoalFileError("goal_root_unmounted", 403);
            if (process.platform === "linux" && await realpath(`/proc/self/fd/${current.fd}`) !== full) {
                throw new GoalFileError("file_access_denied", 403);
            }
        };
        await validate();
        const result = await read({ handle: current, path: full, stats, ...(parent === undefined ? {} : { parent }) });
        await validate();
        return result;
    } catch (error) {
        return classify(error, missingRoot);
    } finally {
        for (const handle of handles.reverse()) await handle.close();
    }
}

/** 读取和保存共用同一文本边界；磁盘字节不能经替换字符或控制码伪装为文本。 */
export function decodeGoalText(path: string, bytes: Uint8Array): string {
    if (bytes.byteLength > GOAL_TEXT_MAX_BYTES) throw new GoalFileError("file_too_large", 413);
    if (/\.(?:png|jpe?g|gif|webp|ico|pdf|zip|gz|bz2|xz|7z|tar|wasm|exe|so|dylib|dll|class|sqlite3?|mp[34]|woff2?|ttf|otf)$/i.test(path)) {
        throw new GoalFileError("file_not_text", 415);
    }
    let text: string;
    try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); }
    catch { throw new GoalFileError("file_not_text", 415); }
    if (/[\x00-\x08\x0b\x0e-\x1f\x7f-\x9f]/u.test(text) || /^(?:%PDF-|GIF8[79]a)/.test(text)) throw new GoalFileError("file_not_text", 415);
    if (/-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----/.test(text)) throw new GoalFileError("file_access_denied", 403);
    return text;
}

/** 草稿采用一种行结束符；混用时只读，避免保存未编辑的行时改变字节。 */
export function checkEditableLineEndings(text: string): void {
    if (new Set(text.match(/\r\n|\r|\n/gu) ?? []).size > 1) throw new GoalFileError("file_mixed_line_endings", 415);
}

async function verifiedText(path: string, { handle, stats }: Opened, limit = GOAL_TEXT_MAX_BYTES) {
    if (stats.size > limit) throw new GoalFileError("file_too_large", 413);
    const bytes = Buffer.alloc(Number(stats.size) + 1);
    let size = 0;
    while (size < bytes.length) {
        const { bytesRead } = await handle.read(bytes, size, bytes.length - size, size);
        if (!bytesRead) break;
        size += bytesRead;
    }
    const text = decodeGoalText(path, bytes.subarray(0, size));
    const after = await handle.stat({ bigint: true });
    if (after.size !== BigInt(size) || stats.mtimeNs !== after.mtimeNs || stats.ctimeNs !== after.ctimeNs || after.nlink !== 1n) {
        throw new GoalFileError("file_read_unavailable", 503);
    }
    return text;
}

export async function readGoalText(root: BoundGoalFileRoot, path: string, limit = GOAL_TEXT_MAX_BYTES): Promise<string> {
    checkRelativePath(path, false);
    return withEntry(root, path, false, entry => verifiedText(path, entry, Math.min(limit, GOAL_TEXT_MAX_BYTES)));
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

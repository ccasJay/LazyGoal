import { constants, type BigIntStats } from "node:fs";
import { lstat, open, realpath, type FileHandle } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
    containsPrivateKeyText,
    decodeWorkspaceUtf8,
    protectedFilePath,
    validRelativePath,
} from "./protected-workspace-file";

type NodeIdentity = Pick<BigIntStats, "dev" | "ino">;

/** 调用方从已授权工作区确认的实路径和节点身份；不能由工具参数提供。 */
export type VerifiedWorkspaceRoot = NodeIdentity & { readonly path: string };

/** 仅在回调存续期间有效的文件或目录句柄。 */
export type VerifiedWorkspaceEntry = {
    readonly handle: FileHandle;
    readonly path: string;
    readonly stats: BigIntStats;
    readonly parent?: VerifiedWorkspaceRoot;
};

/** 文件操作未通过工作区校验，不向调用方暴露系统路径或正文。 */
export class WorkspaceEntryError extends Error {
    constructor(readonly code:
        | "invalid_path" | "root_missing" | "root_unmounted" | "entry_denied"
        | "entry_not_regular" | "entry_changed" | "entry_too_large" | "entry_unavailable") {
        super(code);
    }
}

const sameNode = (a: NodeIdentity, b: NodeIdentity) => a.dev === b.dev && a.ino === b.ino;
// Darwin 的 O_NOFOLLOW_ANY 拒绝路径中的全部符号链接，不能同时使用 O_NOFOLLOW。
const darwinNoFollowAny = 0x20000000;

/**
 * 校验从可信根到普通节点的路径，以借用的句柄执行回调。
 *
 * @remarks
 * Linux 逐段从已打开的目录句柄解析，Darwin 在打开时拒绝任意段的链接。受保护路径、
 * 符号链接和文件硬链接不会进入回调。前后复核路径和节点，确保结果仍属调用方绑定的根。
 * 默认只读；已有文件编辑入口才传入 writable。此函数不授予工作区权限。
 *
 * @param root - 调用方已经绑定的工作区真实节点。
 * @param path - 相对根的路径；目录调用可用空串表示根目录。
 * @param directory - 是否要求目录，否则只接受普通文件。
 * @param read - 使用有效句柄的回调，不得向外保留句柄。
 * @param writable - 是否为既有的文件编辑流程打开可写句柄。
 * @returns 复核成功后返回回调结果；文件系统失败与回调失败均不返回部分结果。
 */
export async function withVerifiedWorkspaceEntry<T>(
    root: VerifiedWorkspaceRoot, path: string, directory: boolean,
    read: (entry: VerifiedWorkspaceEntry) => Promise<T>, writable = false,
): Promise<T> {
    if (!validRelativePath(path, directory)) throw new WorkspaceEntryError("invalid_path");
    if (protectedFilePath(path)) throw new WorkspaceEntryError("entry_denied");
    if (process.platform !== "linux" && process.platform !== "darwin") throw new WorkspaceEntryError("entry_unavailable");

    const handles: FileHandle[] = [];
    let missingRoot = true;
    try {
        if (await realpath(root.path) !== root.path) throw new WorkspaceEntryError("entry_denied");
        const flags = constants.O_RDONLY | constants.O_NONBLOCK
            | (process.platform === "darwin" ? darwinNoFollowAny : constants.O_NOFOLLOW);
        const rootHandle = await open(root.path, flags | constants.O_DIRECTORY);
        handles.push(rootHandle);
        const rootStats = await rootHandle.stat({ bigint: true });
        if (!sameNode(root, rootStats)) throw new WorkspaceEntryError("root_unmounted");
        missingRoot = false;

        let current = rootHandle;
        let full = root.path;
        let parent: VerifiedWorkspaceRoot | undefined;
        const parts = path === "" ? [] : path.split("/");
        for (const [index, part] of parts.entries()) {
            full = join(full, part);
            const target = process.platform === "linux" ? `/proc/self/fd/${current.fd}/${part}` : full;
            const info = await lstat(target, { bigint: true });
            if (info.isSymbolicLink()) throw new WorkspaceEntryError("entry_denied");
            const needsDirectory = index < parts.length - 1 || directory;
            if (needsDirectory ? !info.isDirectory() : !info.isFile()) throw new WorkspaceEntryError("entry_not_regular");
            if (info.isFile() && info.nlink !== 1n) throw new WorkspaceEntryError("entry_denied");
            if (writable && !needsDirectory) {
                const stats = await current.stat({ bigint: true });
                parent = { path: dirname(full), dev: stats.dev, ino: stats.ino };
            }
            current = await open(target, flags | (needsDirectory ? constants.O_DIRECTORY : writable ? constants.O_RDWR : 0));
            handles.push(current);
            if (!sameNode(info, await current.stat({ bigint: true }))) throw new WorkspaceEntryError("entry_denied");
        }

        const stats = await current.stat({ bigint: true });
        const validate = async () => {
            if (await realpath(full) !== full || !sameNode(rootStats, await lstat(root.path, { bigint: true }))
                || !sameNode(stats, await lstat(full, { bigint: true }))) throw new WorkspaceEntryError("entry_denied");
            if (parent !== undefined && (await realpath(parent.path) !== parent.path
                || !sameNode(parent, await lstat(parent.path, { bigint: true })))) throw new WorkspaceEntryError("root_unmounted");
            if (process.platform === "linux" && await realpath(`/proc/self/fd/${current.fd}`) !== full) {
                throw new WorkspaceEntryError("entry_denied");
            }
        };
        await validate();
        const result = await read({ handle: current, path: full, stats, ...(parent === undefined ? {} : { parent }) });
        await validate();
        return result;
    } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (missingRoot && (code === "ENOENT" || code === "ENOTDIR")) throw new WorkspaceEntryError("root_missing");
        throw error;
    } finally {
        for (const handle of handles.reverse()) await handle.close();
    }
}

/**
 * 从已经验证的文件句柄读取至多 limit 字节；不返回可能被并发修改的文件正文。
 *
 * @param entry - withVerifiedWorkspaceEntry 提供的普通文件节点。
 * @param limit - 本次最大正文大小；多读取一个字节用于检验是否超限。
 * @param check - 调用方可选的预算或中止检查，在读取前和每个数据块之间触发。
 * @returns 完整文件字节，尚未解码。
 * @throws 文件超限、内容变化或读取失败时抛出；无部分返回。
 */
export async function readVerifiedWorkspaceBytes(
    { handle, stats }: VerifiedWorkspaceEntry, limit: number, check?: () => void,
): Promise<Buffer> {
    if (stats.size > limit) throw new WorkspaceEntryError("entry_too_large");
    const bytes = Buffer.alloc(Number(stats.size) + 1);
    let size = 0;
    while (size < bytes.length) {
        check?.();
        const { bytesRead } = await handle.read(bytes, size, bytes.length - size, size);
        if (!bytesRead) break;
        size += bytesRead;
    }
    if (size > limit) throw new WorkspaceEntryError("entry_too_large");
    const after = await handle.stat({ bigint: true });
    if (after.size !== BigInt(size) || stats.mtimeNs !== after.mtimeNs || stats.ctimeNs !== after.ctimeNs || after.nlink !== 1n) {
        throw new WorkspaceEntryError("entry_changed");
    }
    return bytes.subarray(0, size);
}

const MAX_VERIFIED_TEXT_BYTES = 1_048_576;

/**
 * 解析调用方已授权工作区根的实路径与节点身份。
 *
 * @remarks
 * 只接受真实路径本身，不跟随链接；缺失、非目录、链接或路径不匹配时返回 `undefined`。
 * 返回的身份只用于后续只读句柄校验，不授予文件或执行权限。
 *
 * @param path - 来自 Goal 或宿主绑定的工作区根路径。
 * @returns 可用于 withVerifiedWorkspaceEntry 的根身份；无法确认时返回 `undefined`。
 * @example
 * ```ts
 * const root = await verifyWorkspaceRoot(workspace);
 * if (root !== undefined) console.log(root.path);
 * ```
 */
export async function verifyWorkspaceRoot(path: string): Promise<VerifiedWorkspaceRoot | undefined> {
    if (path.length === 0 || path.includes("\0")) return undefined;
    try {
        if (await realpath(path) !== path) return undefined;
        const stats = await lstat(path, { bigint: true });
        if (!stats.isDirectory()) return undefined;
        return { path, dev: stats.dev, ino: stats.ino };
    } catch {
        return undefined;
    }
}

/**
 * 在已授权工作区根内只读读取一个大小受限的 UTF-8 文本文件。
 *
 * @remarks
 * 复用工作区句柄的路径、链接、受保护路径与节点复核规则；不执行进程、不写入文件，
 * 不跟随链接，保护路径、二进制、非法 UTF-8、私钥块、超限、取消与根不可用都返回
 * `undefined`，不返回部分内容或文件系统细节。
 *
 * @param rootPath - 已由宿主授权的工作区真实路径。
 * @param relativePath - 相对根的普通文件路径。
 * @param maxBytes - 本次最大读取字节数，介于 1 与 1 MiB。
 * @param signal - 可选中止信号；取消时不返回内容。
 * @returns 完整文本；无法安全读取时返回 `undefined`。
 * @example
 * ```ts
 * const text = await readVerifiedWorkspaceTextFile(root, "package.json", 64 * 1024);
 * ```
 */
export async function readVerifiedWorkspaceTextFile(
    rootPath: string,
    relativePath: string,
    maxBytes: number,
    signal?: AbortSignal,
): Promise<string | undefined> {
    if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_VERIFIED_TEXT_BYTES) return undefined;
    if (signal?.aborted) return undefined;
    const root = await verifyWorkspaceRoot(rootPath);
    if (root === undefined) return undefined;
    try {
        const bytes = await withVerifiedWorkspaceEntry(root, relativePath, false, (entry) =>
            readVerifiedWorkspaceBytes(entry, maxBytes, () => {
                if (signal?.aborted) throw new WorkspaceEntryError("entry_unavailable");
            }));
        if (signal?.aborted) return undefined;
        const text = decodeWorkspaceUtf8(bytes);
        if (text === undefined || containsPrivateKeyText(text)) return undefined;
        return text;
    } catch {
        return undefined;
    }
}

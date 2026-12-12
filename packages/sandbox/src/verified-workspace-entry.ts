import { constants, type BigIntStats } from "node:fs";
import { lstat, open, realpath, type FileHandle } from "node:fs/promises";
import { dirname, join } from "node:path";
import { protectedFilePath, validRelativePath } from "./protected-workspace-file";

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

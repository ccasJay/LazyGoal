import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, rename, unlink } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkEditableLineEndings, decodeGoalText, GoalFileError, GOAL_FILE_RECOVERY_DIRECTORY, GOAL_TEXT_MAX_BYTES,
    type BoundGoalFileRoot, type readWritableGoalText } from "./goal-file-reader";

type File = Awaited<ReturnType<typeof readWritableGoalText>>;
type Recovery = { text: string; before: string; after: string };
type Result = { status: "writable" | "saved" | "conflict" | "denied" | "metadata" | "unavailable" | "unconfirmed"; displaced?: string };
const helper = fileURLToPath(new URL("./goal-file-commit.mjs", import.meta.url));
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const outcomes = new Set(["writable", "saved", "conflict", "denied", "metadata", "unavailable", "unconfirmed"]);
const queues = new Map<string, Promise<unknown>>();

/** 同目录编辑明确串行，覆盖同一文件的不同 Goal 或系统大小写别名。 */
export async function serializeGoalFileEdit<T>(parent: BoundGoalFileRoot, action: () => Promise<T>): Promise<T> {
    const key = JSON.stringify([String(parent.dev), String(parent.ino)]);
    const queued = (queues.get(key) ?? Promise.resolve()).then(action, action);
    const settled = queued.then(() => undefined, () => undefined);
    queues.set(key, settled);
    try { return await queued; }
    finally { if (queues.get(key) === settled) queues.delete(key); }
}

function invokeEditor(root: BoundGoalFileRoot, file: File, action: { operation: "preflight" } | { operation: "save"; text: string }): Promise<Result> {
    const dir = ({ path, dev, ino }: BoundGoalFileRoot) => ({ path, node: [String(dev), String(ino)] });
    const request = { root: dir(root), parent: dir(file.parent), leaf: file.leaf, stamp: file.stamp, digest: file.digest, ...action };
    return new Promise(resolve => {
        const child = execFile(process.execPath, [helper], {
            cwd: file.parent.path, env: {}, encoding: "utf8", timeout: 5_000, killSignal: "SIGKILL", maxBuffer: GOAL_TEXT_MAX_BYTES * 2,
        }, (error, stdout) => {
            if (error) { resolve({ status: "unconfirmed" }); return; }
            try {
                const result = JSON.parse(stdout) as Result;
                const expected = result.status !== "writable" || action.operation === "preflight";
                resolve(expected && outcomes.has(result.status) ? result : { status: "unconfirmed" });
            } catch { resolve({ status: "unconfirmed" }); }
        });
        child.stdin?.on("error", () => { /* 子进程退出时由回调判定状态，不假定没写入。 */ });
        child.stdin?.end(JSON.stringify(request));
    });
}

/**
 * 本机 Desktop 装配的私有恢复写入口，不能把恢复放在用户源码树中。
 * @example
 * ```ts
 * const storage: GoalFileEditorStorage = { resolveDataDirectory: getPrivateProjectDirectory, writeAtomic: writePrivateRecord };
 * ```
 */
export interface GoalFileEditorStorage {
    /** 返回当前项目既有的规范数据目录；任何内部路径重定向都必须拒绝。 */
    readonly resolveDataDirectory: () => Promise<string>;
    /** 将记录持久写入指定恢复文件；覆盖仅针对应用内部的恢复记录。 */
    readonly writeAtomic: (path: string, value: unknown) => Promise<void>;
}

/** 恢复数据位于项目私有目录，只保留一次确认的保存和至多一次未确认尝试。 */
export function createGoalFileRecovery(storage: GoalFileEditorStorage) {
    const paths = async (scope: string, path: string) => {
        let directory: string;
        try { directory = join(await storage.resolveDataDirectory(), GOAL_FILE_RECOVERY_DIRECTORY); }
        catch { throw new GoalFileError("file_recovery_unavailable", 503); }
        const key = sha256(JSON.stringify([scope, path]));
        return { directory, previous: join(directory, `${key}.json`), pending: join(directory, `${key}.pending.json`) };
    };
    const checkDirectory = async (directory: string, create: boolean) => {
        try {
            if (create) await mkdir(directory, { mode: 0o700 }).catch((error: NodeJS.ErrnoException) => {
                if (error.code !== "EEXIST") throw error;
            });
            const info = await lstat(directory);
            if (!info.isDirectory() || (info.mode & 0o077) !== 0 || (process.getuid !== undefined && info.uid !== process.getuid())) {
                throw new Error("Invalid private recovery directory");
            }
            return true;
        } catch (error) {
            if (!create && (error as NodeJS.ErrnoException).code === "ENOENT") return false;
            throw new GoalFileError("file_recovery_unavailable", 503);
        }
    };
    const save = (path: string, value: Recovery) => storage.writeAtomic(path, value);
    const read = async (name: string): Promise<Recovery | undefined> => {
        let handle;
        try {
            const noFollow = process.platform === "darwin" ? 0x20000000 : constants.O_NOFOLLOW;
            handle = await open(name, constants.O_RDONLY | constants.O_NONBLOCK | noFollow);
            const stats = await handle.stat();
            if (!stats.isFile() || stats.nlink !== 1 || stats.size > GOAL_TEXT_MAX_BYTES * 6 + 256) throw new Error("Invalid recovery record");
            const limit = GOAL_TEXT_MAX_BYTES * 6 + 256;
            const buffer = Buffer.alloc(limit + 1);
            let length = 0;
            while (length < buffer.length) {
                const { bytesRead } = await handle.read(buffer, length, buffer.length - length, length);
                if (!bytesRead) break;
                length += bytesRead;
            }
            if (length > limit) throw new Error("Invalid recovery record");
            const value: unknown = JSON.parse(buffer.subarray(0, length).toString("utf8"));
            if (typeof value !== "object" || value === null) throw new Error("Invalid recovery record");
            const { text, before, after } = value as Record<string, unknown>;
            if (typeof text !== "string" || Buffer.byteLength(text) > GOAL_TEXT_MAX_BYTES || typeof before !== "string" || !/^[0-9a-f]{64}$/u.test(before)
                || typeof after !== "string" || !/^[0-9a-f]{64}$/u.test(after)) {
                throw new Error("Invalid recovery record");
            }
            return { text, before, after };
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
            throw new GoalFileError("file_recovery_unavailable", 503);
        } finally { await handle?.close(); }
    };
    const selected = async (scope: string, path: string, digest: string) => {
        const names = await paths(scope, path);
        if (!await checkDirectory(names.directory, false)) return undefined;
        const pending = await read(names.pending);
        // 若保存未得到确认，仍可读取它捕获的旧内容；未实际写入则保留上次确认的恢复记录。
        return pending !== undefined && pending.before !== digest ? pending : read(names.previous);
    };
    return {
        async preflight(root: BoundGoalFileRoot, current: File) {
            const { status } = await invokeEditor(root, current, { operation: "preflight" });
            if (status === "writable") return;
            if (status === "metadata") throw new GoalFileError("file_metadata_unsupported", 415);
            if (status === "denied") throw new GoalFileError("file_not_writable", 403);
            if (status === "conflict") throw new GoalFileError("file_version_changed", 409);
            throw new GoalFileError("file_save_unavailable", 503);
        },
        async previous(scope: string, path: string, digest: string) {
            const record = await selected(scope, path, digest);
            return record === undefined ? undefined : decodeGoalText(path, Buffer.from(record.text));
        },
        async write(root: BoundGoalFileRoot, scope: string, path: string, current: File, text: string, recheck: () => Promise<void>) {
            const seed = Buffer.from(text, "utf-8");
            if (decodeGoalText(path, seed) !== text) throw new GoalFileError("file_not_text", 415);
            checkEditableLineEndings(text);
            const { directory, pending, previous } = await paths(scope, path);
            const priorAttempt = await checkDirectory(directory, false) ? await read(pending) : undefined;
            if (priorAttempt !== undefined) {
                if (priorAttempt.after === current.digest) await rename(pending, previous);
                else if (priorAttempt.before === current.digest) await unlink(pending);
                else throw new GoalFileError("file_save_unconfirmed", 409);
            }
            if (text === current.text) return;
            await checkDirectory(directory, true);
            // 旧版先落保护目录；失败不移除此前确认的恢复版本，未知结果保留待确认副本。
            const recovery = { text: current.text, before: current.digest, after: sha256(text) };
            await save(pending, recovery);
            try { await recheck(); }
            catch (error) { await unlink(pending); throw error; }
            const result = await invokeEditor(root, current, { operation: "save", text });
            if (result.status === "saved") {
                try { await rename(pending, previous); }
                catch { throw new GoalFileError("file_save_unconfirmed", 409); }
                return;
            }
            if (result.status === "unconfirmed") {
                if (result.displaced !== undefined) {
                    let displaced: string | undefined;
                    try { displaced = decodeGoalText(path, Buffer.from(result.displaced, "base64")); } catch { /* 不保存不合格的内容。 */ }
                    if (displaced !== undefined) await save(pending, { ...recovery, text: displaced });
                }
                throw new GoalFileError("file_save_unconfirmed", 409);
            }
            await unlink(pending);
            if (result.status === "conflict") throw new GoalFileError("file_version_changed", 409);
            if (result.status === "denied") throw new GoalFileError("file_access_denied", 403);
            if (result.status === "metadata") throw new GoalFileError("file_metadata_unsupported", 415);
            throw new GoalFileError("file_save_unavailable", 503);
        },
    };
}

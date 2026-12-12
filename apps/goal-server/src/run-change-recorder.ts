import { createHash } from "node:crypto";
import { lstat, mkdir, opendir, realpath } from "node:fs/promises";
import { join } from "node:path";
import {
    checkRelativePath, decodeGoalText, GoalFileError, GOAL_TEXT_MAX_BYTES, readGoalText,
    type BoundGoalFileRoot, type GoalFileRoot,
} from "../../../packages/browser/src/index";
import { runFileVersionsDirectory } from "../../../packages/storage/src/index";
import { createTextFileWithoutOverwrite } from "../../../packages/storage/src/json-file-write";
import type { BeginFileChange } from "../../../packages/tools/src/index";

// 最多保存 128 个不同版本，每个沿用 256 KiB 的文件预览上限；重复文本只占一份。
const MAX_VERSIONS = 128;
const hash = (text: string | null) => text === null ? null : createHash("sha256").update(text, "utf8").digest("hex");

async function bindDirectory(path: string): Promise<BoundGoalFileRoot> {
    const info = await lstat(path, { bigint: true });
    if (!info.isDirectory() || await realpath(path) !== path) throw new Error("File directory is not available");
    return { path, dev: info.dev, ino: info.ino };
}

async function readVersion(root: BoundGoalFileRoot, path: string): Promise<string | null> {
    try {
        return await readGoalText(root, path);
    } catch (error) {
        if (error instanceof GoalFileError && error.code === "file_not_found") return null;
        throw error;
    }
}

async function saveVersions(directory: string, versions: Map<string, string>): Promise<void> {
    // 轨迹目录已由执行器创建。绝不沿重定向的目录保存源码。
    await bindDirectory(join(directory, ".."));
    await mkdir(directory, { mode: 0o700 }).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "EEXIST") throw error;
    });
    const bound = await bindDirectory(directory);
    let count = 0;
    for await (const entry of await opendir(directory)) {
        if (++count > MAX_VERSIONS) throw new Error("File snapshot budget exceeded");
        if (versions.has(entry.name)) {
            const prior = await readGoalText(bound, entry.name);
            if (prior !== versions.get(entry.name)) throw new Error("File version mismatch");
            versions.delete(entry.name);
        }
    }
    if (count + versions.size > MAX_VERSIONS) throw new Error("File snapshot budget exceeded");
    for (const [name, content] of versions) {
        const result = await createTextFileWithoutOverwrite({ targetPath: join(directory, name), content });
        if (result === "conflict") throw new Error("File version mismatch");
    }
}

/**
 * 为 Desktop 文件工具提供可选的只读取证。授权根和文件策略与 Goal 文件预览相同。
 * @remarks
 * 写前校验已有内容，写后只接受目标正文或确认的删除；不从工具参数推算历史版本。
 * 工具只把内容引用交给本次执行的提交点。取证失败不改变工具结果，不发起写入重试。
 * @example
 * ```ts
 * const beginFileChange = createRunChangeRecorder(goalsRoot, executionRoot, resolveRoot);
 * ```
 */
export function createRunChangeRecorder(
    goalsRoot: string,
    workspaceRoot: string,
    resolveRoot: (goalId: string) => Promise<GoalFileRoot>,
): BeginFileChange {
    return async ({ goalId, runId, path, expectedBeforeHash, after }) => {
        checkRelativePath(path, false);
        if (!path.trim() || (after !== null && Buffer.byteLength(after, "utf8") > GOAL_TEXT_MAX_BYTES)) return undefined;
        const authorized = await resolveRoot(goalId);
        if (!authorized.ok || authorized.root !== workspaceRoot) return undefined;
        const root = await bindDirectory(workspaceRoot);
        const before = await readVersion(root, path);
        const beforeHash = hash(before);
        if (expectedBeforeHash !== undefined && expectedBeforeHash !== beforeHash) return undefined;
        return async () => {
            const actual = await readVersion(root, path);
            if (actual !== after || (before === null && actual === null)) return undefined;
            const current = await resolveRoot(goalId);
            if (!current.ok || current.root !== workspaceRoot) return undefined;
            const afterHash = hash(actual);
            if (before !== actual) {
                const versions = new Map<string, string>();
                if (before !== null) versions.set(beforeHash + ".txt", before);
                if (actual !== null) versions.set(afterHash + ".txt", actual);
                const directory = runFileVersionsDirectory(await realpath(goalsRoot), goalId, runId);
                await saveVersions(directory, versions);
            }
            return { path, before: beforeHash, after: afterHash };
        };
    };
}

/**
 * 只读服务器已从提交事实选出的版本，在 Run 私有目录中核验内容地址和文件安全策略。
 * @example
 * ```ts
 * const text = await readRunFileVersion(goalsRoot, goalId, runId, path, digest);
 * ```
 */
export async function readRunFileVersion(
    goalsRoot: string, goalId: string, runId: string, path: string, digest: string,
): Promise<string> {
    if (!/^[a-f0-9]{64}$/.test(digest)) throw new Error("Invalid file version");
    checkRelativePath(path, false);
    const root = await bindDirectory(runFileVersionsDirectory(await realpath(goalsRoot), goalId, runId));
    const text = await readGoalText(root, digest + ".txt");
    if (hash(text) !== digest) throw new Error("File version mismatch");
    return decodeGoalText(path, Buffer.from(text, "utf8"));
}

import { createHash } from "node:crypto";
import { lstat, readdir, realpath } from "node:fs/promises";
import { join, posix } from "node:path";
import { performance } from "node:perf_hooks";
import { protectedFilePath, validRelativePath } from "./protected-workspace-file";
import { withVerifiedWorkspaceEntry } from "./verified-workspace-entry";

const EXCLUDED_DIRECTORIES = new Set(["node_modules", "coverage", ".cache"]);
const MAX_ENTRIES = 12_000;
const MAX_DEPTH = 24;
const MAX_MS = 1_500;
const MAX_PARALLEL_DIRECTORIES = 8;

const statKey = (stat: { dev: bigint; ino: bigint; size: bigint; mode: bigint; mtimeNs: bigint; ctimeNs: bigint }) =>
    [stat.dev, stat.ino, stat.size, stat.mode, stat.mtimeNs, stat.ctimeNs].map(String);

/**
 * 同一次扫描的工作区文件版本与 Node 默认规则可辨认的文件名。不保存正文。
 *
 * @example
 * ```ts
 * const snapshot = await readVerificationWorkspace(root);
 * ```
 */
export interface VerificationWorkspace {
    /** 绑定根身份、路径与文件版本的印记；只在能够完成该次有界扫描时返回。 */
    readonly stamp: string;
    /** 不含隐含依赖或未受支持文件；供判断明确要求的模块是否全覆盖。 */
    readonly testPaths: readonly string[];
}

function isNodeTestPath(path: string): boolean {
    const leaf = posix.basename(path);
    if (!/\.(?:[cm]?[jt]s)$/u.test(leaf)) return false;
    return /(?:\.test|-test|_test)\.(?:[cm]?[jt]s)$|^test(?:-.*)?\.(?:[cm]?[jt]s)$/u.test(leaf)
        || path.split("/").slice(0, -1).includes("test");
}

/**
 * 计算已绑定执行根的有界文件版本印记，用于判断一份测试记录是否仍可用。
 *
 * @remarks
 * 只检查文件身份与变更时间，不读取文件内容，也不执行进程。拒绝未绑定根、链接、
 * 摘要读取期间有目录变化、任何无法完成的扫描；不会借用附加工作区权限。
 * 受保护路径、安装的依赖与覆盖率缓存不属于该印记，也不声称验证它们。
 *
 * @param path - 调用方从目标 Goal 或当前工具绑定取得的执行根，不能由用户输入决定。
 * @param expectedFiles - 已解析的测试文件；未见到任意一个时不能生成印记。
 * @param signal - 可选取消信号；取消或超预算返回缺证，不影响测试本身。
 * @returns 可比较的版本印记与受支持的测试路径；范围不完整时返回 `undefined`。
 * @example
 * ```ts
 * const workspace = await readVerificationWorkspace(boundExecutionRoot, ["test/value.test.ts"]);
 * ```
 */
export async function readVerificationWorkspace(
    path: string,
    expectedFiles: readonly string[] = [],
    signal?: AbortSignal,
): Promise<VerificationWorkspace | undefined> {
    const started = performance.now();
    let entries = 0;
    const guard = () => {
        if (signal?.aborted || entries > MAX_ENTRIES || performance.now() - started > MAX_MS) throw new Error("Workspace stamp incomplete");
    };
    try {
        if (await realpath(path) !== path) return undefined;
        const original = await lstat(path, { bigint: true });
        if (!original.isDirectory()) return undefined;
        const root = { path, dev: original.dev, ino: original.ino };
        const missing = new Set(expectedFiles);
        const testPaths: string[] = [];
        const files: { relative: string; version: readonly string[] }[] = [];
        async function scan(directory: string): Promise<readonly string[]> {
            guard();
            return withVerifiedWorkspaceEntry(root, directory, true, async ({ handle, path: full, stats }) => {
                const anchor = process.platform === "linux" ? `/proc/self/fd/${handle.fd}` : full;
                const next: string[] = [];
                const found = await readdir(anchor, { withFileTypes: true });
                entries += found.length;
                guard();
                for (const entry of found.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
                    guard();
                    const relative = posix.join(directory, entry.name);
                    if (protectedFilePath(relative) || EXCLUDED_DIRECTORIES.has(entry.name)) continue;
                    if (!validRelativePath(relative, false) || entry.name.includes("\uFFFD")) throw new Error("Unsupported workspace path");
                    const file = await lstat(join(anchor, entry.name), { bigint: true });
                    if (file.isDirectory()) { next.push(relative); continue; }
                    if (!file.isFile() || file.nlink !== 1n) throw new Error("Unsupported workspace entry");
                    files.push({ relative, version: statKey(file) });
                    missing.delete(relative);
                    if (isNodeTestPath(relative)) testPaths.push(relative);
                }
                const after = await handle.stat({ bigint: true });
                if (after.mtimeNs !== stats.mtimeNs || after.ctimeNs !== stats.ctimeNs) throw new Error("Workspace directory changed");
                return next;
            });
        }
        for (let directories = [""], depth = 0; directories.length > 0; depth++) {
            if (depth > MAX_DEPTH) return undefined;
            const next: string[] = [];
            for (let offset = 0; offset < directories.length; offset += MAX_PARALLEL_DIRECTORIES) {
                guard();
                const batch = await Promise.allSettled(
                    directories.slice(offset, offset + MAX_PARALLEL_DIRECTORIES).map(scan),
                );
                for (const result of batch) {
                    if (result.status === "rejected") return undefined;
                    next.push(...result.value);
                }
            }
            directories = next;
        }
        guard();
        const after = await lstat(path, { bigint: true });
        if (after.dev !== root.dev || after.ino !== root.ino || after.mtimeNs !== original.mtimeNs
            || after.ctimeNs !== original.ctimeNs || missing.size !== 0) return undefined;
        const hash = createHash("sha256").update(JSON.stringify([path, String(root.dev), String(root.ino)]));
        files.sort((a, b) => a.relative < b.relative ? -1 : a.relative > b.relative ? 1 : 0);
        for (const file of files) hash.update(JSON.stringify([file.relative, ...file.version]));
        return { stamp: `workspace-v1:${hash.digest("hex")}`, testPaths: testPaths.sort() };
    } catch {
        return undefined;
    }
}

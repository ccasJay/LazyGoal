import { execFile as execFileCallback } from "node:child_process";
import { realpath } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);

/**
 * 解析进程的 workspace 身份根。
 *
 * @remarks
 * 身份根决定 workspace 数据目录与 supervisor 单例的作用域，因此必须稳定到「项目」而不是
 * 「启动目录」。解析顺序为：Git 公共目录的父目录（仅当其名为 `.git`）、Git toplevel、
 * 传入路径本身。前两步依赖 Git，非 Git 目录或 Git 调用失败时回退到最后一步。
 *
 * 同一仓库的普通检出、子目录与 linked worktree 都会解析到同一身份根，因此调用方不必区分
 * 执行根与身份根；执行根仍需单独传给沙箱与工具边界。
 *
 * @param workspaceRoot - 执行根候选路径；内部先做 `realpath` 规范化。
 * @returns 规范化后的身份根绝对路径。
 * @throws 底层 `realpath` 失败时传播文件系统错误；Git 调用失败不抛出。
 * @example
 * ```ts
 * const identityRoot = await resolveWorkspaceIdentityRoot("/project/.worktrees/goal-1");
 * // "/project"
 * ```
 */
export async function resolveWorkspaceIdentityRoot(workspaceRoot: string): Promise<string> {
    const executionRoot = await realpath(workspaceRoot);
    const commonDirectory = await readGitOutput(executionRoot, ["rev-parse", "--git-common-dir"]);
    if (commonDirectory !== undefined) {
        const canonical = await realpathOrUndefined(resolve(executionRoot, commonDirectory));
        if (canonical !== undefined && basename(canonical) === ".git") return dirname(canonical);
    }
    const topLevel = await readGitOutput(executionRoot, ["rev-parse", "--show-toplevel"]);
    if (topLevel !== undefined) {
        const canonical = await realpathOrUndefined(topLevel);
        if (canonical !== undefined) return canonical;
    }
    return executionRoot;
}

async function readGitOutput(cwd: string, args: readonly string[]): Promise<string | undefined> {
    try {
        const result = await execFile("git", ["-C", cwd, ...args], { encoding: "utf8", maxBuffer: 1024 * 1024 });
        const value = result.stdout.trim();
        return value.length === 0 ? undefined : value;
    } catch {
        return undefined;
    }
}

async function realpathOrUndefined(path: string): Promise<string | undefined> {
    try {
        return await realpath(path);
    } catch {
        return undefined;
    }
}

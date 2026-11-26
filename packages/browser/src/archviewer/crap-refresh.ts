import { spawn } from "node:child_process";
import { lstat, mkdtemp, readdir, readFile, realpath, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

import {
    analyzeCrapSourceFiles,
    type CrapSourceFile,
} from "./crap-analysis";
import {
    CRAP_SNAPSHOT_SCHEMA_VERSION,
    writeCrapSnapshot,
    type CrapSnapshot,
} from "./crap-snapshot";

const require = createRequire(import.meta.url);
const PACKAGE_SCOPE_PATTERN = /^packages\/[A-Za-z0-9._-]+$/;
// 首版应用范围只覆盖 Node 测试与包使用同一种采集方式的应用。
const APP_SCOPES: ReadonlySet<string> = new Set(["apps/goal-server"]);

/** CRAP 范围目录相对工作区根的存在状态。 */
type ScopeDirectoryState = "directory" | "missing" | "outside";

/** ArchViewer CRAP 刷新的输入。 */
export interface CrapRefreshOptions {
    /** 工作区绝对路径。 */
    readonly workspaceRoot: string;
    /** 需要采集的源码范围，例如 `packages/runtime`。 */
    readonly scope: string;
    /** 当前工作区的数据目录；快照写入其 `architecture-crap` 子目录。 */
    readonly workspaceDataDirectory: string;
}

/** CRAP 刷新成功结果。 */
export interface CrapRefreshSuccess {
    readonly ok: true;
    readonly scope: string;
    readonly collectedAt: string;
    readonly fileCount: number;
    readonly functionCount: number;
    readonly snapshotPath: string;
}

/** CRAP 刷新失败结果。 */
export interface CrapRefreshFailure {
    readonly ok: false;
    /** 面向 CLI 的稳定失败说明。 */
    readonly error: string;
}

/** CRAP 刷新结果。 */
export type CrapRefreshResult = CrapRefreshSuccess | CrapRefreshFailure;

/**
 * 采集指定源码范围的测试覆盖率并更新 CRAP 快照。
 *
 * @remarks
 * 支持 `packages/<name>` 与 `apps/goal-server` 范围。范围及其 `src` / `test` 目录必须是工作区内的
 * 真实目录，符号链接入口直接拒绝。只扫描 `<scope>/test` 下的 `.test.ts` / `.test.tsx`，用仓库
 * 锁定的 c8 在临时目录生成 LCOV，再分析 `<scope>/src` 的 TypeScript / TSX 函数。只有测试成功、
 * 报告有效且至少解析出一个函数时才原子替换该范围的快照；任何失败都保留上一份成功快照。
 *
 * @param options - 工作区、范围与快照数据目录。
 * @returns 成功摘要或稳定的失败说明。
 *
 * @example
 * ```ts
 * const result = await refreshArchitectureCrap({
 *   workspaceRoot,
 *   scope: "packages/runtime",
 *   workspaceDataDirectory,
 * });
 * ```
 */
export async function refreshArchitectureCrap(
    options: CrapRefreshOptions,
): Promise<CrapRefreshResult> {
    if (!isSupportedScope(options.scope)) {
        return { ok: false, error: `Invalid CRAP scope "${options.scope}".` };
    }

    let workspaceRoot: string;
    try {
        workspaceRoot = await realpath(options.workspaceRoot);
    } catch (error) {
        return { ok: false, error: `Cannot resolve workspace root: ${errorMessage(error)}` };
    }

    if (await hasEscapedScopeDirectory(workspaceRoot, options.scope)) {
        return {
            ok: false,
            error: `CRAP scope "${options.scope}" is not a real directory inside the workspace.`,
        };
    }

    const sourceFiles = await listSourceFiles(workspaceRoot, path.join(options.scope, "src"));
    if (sourceFiles.length === 0) {
        return { ok: false, error: `No source files found for ${options.scope}.` };
    }
    const testFiles = await listTestFiles(workspaceRoot, path.join(options.scope, "test"));
    if (testFiles.length === 0) {
        return { ok: false, error: `No tests found for ${options.scope}.` };
    }

    const reportDirectory = await mkdtemp(path.join(tmpdir(), "lazygoal-crap-"));
    try {
        const c8Bin = require.resolve("c8/bin/c8.js");
        const tsxLoader = require.resolve("tsx/esm");
        const c8Version = (require("c8/package.json") as { version: string }).version;
        const execution = await runCoverage({
            c8Bin,
            tsxLoader,
            reportDirectory,
            workspaceRoot,
            scope: options.scope,
            testFiles,
        });
        if (execution.exitCode !== 0) {
            return {
                ok: false,
                error: `CRAP tests failed for ${options.scope} (exit code ${execution.exitCode}).${outputTail(execution.output)}`,
            };
        }

        let lcovText: string;
        try {
            lcovText = await readFile(path.join(reportDirectory, "lcov.info"), "utf8");
        } catch (error) {
            return { ok: false, error: `Coverage report was not generated: ${errorMessage(error)}` };
        }
        if (!lcovText.includes("SF:")) {
            return { ok: false, error: `Coverage report for ${options.scope} contains no source records.${outputTail(execution.output)}` };
        }

        const sources: CrapSourceFile[] = [];
        for (const filePath of sourceFiles) {
            sources.push({
                path: toPosixPath(path.relative(workspaceRoot, filePath)),
                text: await readFile(filePath, "utf8"),
            });
        }

        let files;
        try {
            files = analyzeCrapSourceFiles(sources, lcovText, { workspaceRoot });
        } catch (error) {
            return { ok: false, error: `Cannot analyze ${options.scope}: ${errorMessage(error)}` };
        }
        const functionCount = files.reduce((total, file) => total + file.functions.length, 0);
        if (functionCount === 0) {
            return { ok: false, error: `No functions found in ${options.scope}/src.` };
        }

        const snapshot: CrapSnapshot = {
            schemaVersion: CRAP_SNAPSHOT_SCHEMA_VERSION,
            collectedAt: new Date().toISOString(),
            scope: options.scope,
            coverage: {
                tool: "c8",
                version: c8Version,
                format: "lcov",
            },
            files,
        };
        const snapshotPath = await writeCrapSnapshot(options.workspaceDataDirectory, snapshot);
        return {
            ok: true,
            scope: options.scope,
            collectedAt: snapshot.collectedAt,
            fileCount: files.length,
            functionCount,
            snapshotPath,
        };
    } catch (error) {
        return { ok: false, error: `CRAP refresh failed: ${errorMessage(error)}` };
    } finally {
        await rm(reportDirectory, { recursive: true, force: true });
    }
}

interface CoverageExecution {
    readonly exitCode: number;
    readonly output: string;
}

async function runCoverage(options: {
    readonly c8Bin: string;
    readonly tsxLoader: string;
    readonly reportDirectory: string;
    readonly workspaceRoot: string;
    readonly scope: string;
    readonly testFiles: readonly string[];
}): Promise<CoverageExecution> {
    const args = [
        options.c8Bin,
        "--reporter=lcovonly",
        "--reports-dir",
        options.reportDirectory,
        process.execPath,
        "--import",
        options.tsxLoader,
        "--test",
        ...options.testFiles,
    ];

    return new Promise((resolveExecution) => {
        const env: NodeJS.ProcessEnv = { ...process.env, NODE_NO_WARNINGS: "1" };
        // 外层测试进程的标记不能传给新的 c8 子进程，否则 V8 覆盖不会写回。
        delete env.NODE_TEST_CONTEXT;
        delete env.NODE_V8_COVERAGE;
        const child = spawn(process.execPath, args, {
            cwd: options.workspaceRoot,
            env,
            stdio: ["ignore", "pipe", "pipe"],
        });
        let output = "";
        const append = (chunk: Buffer): void => {
            output = `${output}${chunk.toString("utf8")}`.slice(-12_000);
        };
        child.stdout.on("data", append);
        child.stderr.on("data", append);
        child.once("error", (error) => {
            resolveExecution({ exitCode: 1, output: `${output}${errorMessage(error)}` });
        });
        child.once("close", (code) => {
            resolveExecution({ exitCode: code ?? 1, output });
        });
    });
}

async function listSourceFiles(workspaceRoot: string, relativeDirectory: string): Promise<string[]> {
    const files = await listFiles(workspaceRoot, relativeDirectory);
    return files.filter(
        (filePath) => /\.(ts|tsx)$/.test(filePath) && !filePath.endsWith(".d.ts"),
    );
}

async function listTestFiles(workspaceRoot: string, relativeDirectory: string): Promise<string[]> {
    const files = await listFiles(workspaceRoot, relativeDirectory);
    return files.filter((filePath) => /\.test\.(ts|tsx)$/.test(filePath));
}

function isSupportedScope(scope: string): boolean {
    if (APP_SCOPES.has(scope)) return true;
    return PACKAGE_SCOPE_PATTERN.test(scope)
        && !scope.split("/").some((segment) => segment === "." || segment === "..");
}

async function hasEscapedScopeDirectory(
    workspaceRoot: string,
    scope: string,
): Promise<boolean> {
    for (const relativePath of [scope, `${scope}/src`, `${scope}/test`]) {
        if (await scopeDirectoryState(workspaceRoot, relativePath) === "outside") return true;
    }
    return false;
}

async function scopeDirectoryState(
    workspaceRoot: string,
    relativePath: string,
): Promise<ScopeDirectoryState> {
    let current = workspaceRoot;
    for (const segment of relativePath.split("/")) {
        current = path.join(current, segment);
        const stat = await lstat(current).catch((error: unknown) => {
            if (isMissingDirectory(error)) return undefined;
            throw error;
        });
        if (stat === undefined) return "missing";
        if (stat.isSymbolicLink() || !stat.isDirectory()) return "outside";
    }
    return "directory";
}

async function listFiles(workspaceRoot: string, relativeDirectory: string): Promise<string[]> {
    const directory = path.join(workspaceRoot, relativeDirectory);
    let entries;
    try {
        entries = await readdir(directory, { withFileTypes: true });
    } catch (error) {
        if (isMissingDirectory(error)) return [];
        throw error;
    }
    const files: string[] = [];
    for (const entry of entries) {
        const fullPath = path.join(directory, entry.name);
        if (entry.isDirectory()) {
            files.push(...await listFiles(workspaceRoot, path.relative(workspaceRoot, fullPath)));
        } else if (entry.isFile()) {
            files.push(fullPath);
        }
    }
    return files.sort();
}

function outputTail(output: string): string {
    const tail = output.trim().split("\n").slice(-60).join("\n");
    return tail.length === 0 ? "" : `\n${tail}`;
}

function isMissingDirectory(error: unknown): boolean {
    return error instanceof Error
        && "code" in error
        && (error.code === "ENOENT" || error.code === "ENOTDIR");
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function toPosixPath(filePath: string): string {
    return filePath.split(path.sep).join("/");
}

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { lstat, mkdtemp, readdir, readFile, realpath, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import {
    analyzeCrapSourceFiles,
    type CrapSourceFile,
} from "./crap-analysis";
import {
    CRAP_SNAPSHOT_SCHEMA_VERSION,
    writeCrapSnapshot,
    type CrapSnapshot,
    type CrapSnapshotCoverage,
} from "./crap-snapshot";
import { hashSource } from "./source-fingerprint";

const require = createRequire(import.meta.url);
const PACKAGE_SCOPE_PATTERN = /^packages\/[A-Za-z0-9._-]+$/;
const GOAL_BOARD_SCOPE = "apps/goal-board";
const GOAL_BOARD_COVERAGE_ENTRY = "apps/goal-board/ui-harness/src/browser-coverage/coverage.ts";
// 首版应用范围只覆盖已有独立采集方式的应用。
const APP_SCOPES: ReadonlySet<string> = new Set(["apps/goal-server", GOAL_BOARD_SCOPE]);

/** CRAP 范围目录相对工作区根的存在状态。 */
type ScopeDirectoryState = "directory" | "missing" | "outside";

/**
 * ArchViewer CRAP 刷新的输入。
 *
 * @example
 * ```ts
 * const options: CrapRefreshOptions = { workspaceRoot, workspaceDataDirectory, scope: "packages/runtime" };
 * ```
 */
export interface CrapRefreshOptions {
    /** 工作区绝对路径。 */
    readonly workspaceRoot: string;
    /** 需要采集的源码范围，例如 `packages/runtime`。 */
    readonly scope: string;
    /** 当前工作区的数据目录；快照写入其 `architecture-crap` 子目录。 */
    readonly workspaceDataDirectory: string;
    /** 从所选工作区解析 c8 与 tsx，适用于未携带开发依赖的桌面 sidecar。默认从采集器所在安装解析。 */
    readonly useWorkspaceToolchain?: boolean;
    /** Goal Board 的覆盖率来源。省略时采集 Node 测试与浏览器场景；桌面刷新使用仅 Node 测试的来源。 */
    readonly goalBoardCoverageMode?: "node-tests";
    /** 取消尚未发布的采集，并终止正在运行的测试进程组。 */
    readonly signal?: AbortSignal;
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
 * 支持 `packages/<name>`、`apps/goal-server` 与 `apps/goal-board` 范围。范围及其 `src` / `test`
 * 目录必须是工作区内的真实目录，符号链接入口直接拒绝。包与 Goal Server 只扫描 `<scope>/test`
 * 下的 `.test.ts` / `.test.tsx`，用仓库锁定的 c8 在临时目录生成 LCOV。Goal Board 默认调用其
 * 完整覆盖率入口（Node 基线、带 source map 的构建、浏览器场景与 LCOV 合并），并要求至少一条
 * 记录关联到 Goal Board 源码。可通过 `goalBoardCoverageMode: "node-tests"` 仅采集 Goal Board
 * Node 测试；此模式用于 Desktop，快照来源标记为 `c8`，不包含浏览器场景。Goal Board 的 Node
 * 测试失败即中止，即使 c8 已写出基线；
 * 构建、浏览器采集、合并或源码关联失败同样中止。采集开始前记录范围内的文件清单与
 * SHA-256 指纹，分析前复核；文件清单或正文变化时中止并保留旧快照，避免把旧覆盖率绑定到
 * 采集期间编辑过的代码。两者都分析 `<scope>/src` 的 TypeScript / TSX 函数，只有报告有效、
 * 至少解析出一个函数且至少一个函数具有有效 CRAP 分数时才原子替换该范围的快照；缺少覆盖
 * 观测的函数不产生 CRAP，明确的 0% 覆盖率仍产生有效分数。任何未完成的采集都保留上一份成功快照。
 *
 * @param options - 工作区、范围与快照数据目录。
 * @returns 成功摘要或稳定的失败说明。
 * @throws 已取消时抛出信号原因。已提交的快照不会回滚。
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
    const { signal } = options;
    signal?.throwIfAborted();
    if (!isCollectableScope(options.scope)) {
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

    let fingerprintsBefore: Map<string, string>;
    try {
        fingerprintsBefore = await fingerprintSourceFiles(workspaceRoot, sourceFiles);
    } catch (error) {
        return { ok: false, error: `Cannot read sources for ${options.scope}: ${errorMessage(error)}` };
    }

    const requireTool = options.useWorkspaceToolchain
        ? createRequire(path.join(workspaceRoot, "package.json"))
        : require;
    let collected: CollectedCoverage;
    if (options.scope === GOAL_BOARD_SCOPE && options.goalBoardCoverageMode !== "node-tests") {
        const result = await collectGoalBoardCoverage(workspaceRoot, sourceFiles, requireTool, signal);
        signal?.throwIfAborted();
        if (!result.ok) return { ok: false, error: result.error };
        collected = result;
    } else {
        const testFiles = await listTestFiles(workspaceRoot, path.join(options.scope, "test"));
        if (testFiles.length === 0) {
            return { ok: false, error: `No tests found for ${options.scope}.` };
        }
        const result = await collectWithC8(options.scope, workspaceRoot, testFiles, requireTool, signal);
        signal?.throwIfAborted();
        if (!result.ok) return { ok: false, error: result.error };
        collected = result;
    }

    try {
        const currentSourceFiles = await listSourceFiles(workspaceRoot, path.join(options.scope, "src"));
        if (!sameSourceFiles(sourceFiles, currentSourceFiles)) {
            return { ok: false, error: sourceChangedError(options.scope) };
        }
        const sources: CrapSourceFile[] = [];
        for (const filePath of currentSourceFiles) {
            const relativePath = toPosixPath(path.relative(workspaceRoot, filePath));
            const text = await readFile(filePath, "utf8");
            if (fingerprintsBefore.get(relativePath) !== hashSource(text)) {
                return { ok: false, error: sourceChangedError(options.scope) };
            }
            sources.push({ path: relativePath, text });
        }

        let files;
        try {
            files = analyzeCrapSourceFiles(sources, collected.lcovText, { workspaceRoot });
        } catch (error) {
            return { ok: false, error: `Cannot analyze ${options.scope}: ${errorMessage(error)}` };
        }
        const functionCount = files.reduce((total, file) => total + file.functions.length, 0);
        if (functionCount === 0) {
            return { ok: false, error: `No functions found in ${options.scope}/src.` };
        }
        if (!files.some((file) => file.functions.some((fn) => fn.crap !== null))) {
            return { ok: false, error: `No CRAP scores found for ${options.scope}/src.` };
        }

        const snapshot: CrapSnapshot = {
            schemaVersion: CRAP_SNAPSHOT_SCHEMA_VERSION,
            collectedAt: new Date().toISOString(),
            scope: options.scope,
            coverage: collected.coverage,
            files,
        };
        const snapshotPath = await writeCrapSnapshot(options.workspaceDataDirectory, snapshot, signal);
        return {
            ok: true,
            scope: options.scope,
            collectedAt: snapshot.collectedAt,
            fileCount: files.length,
            functionCount,
            snapshotPath,
        };
    } catch (error) {
        signal?.throwIfAborted();
        return { ok: false, error: `CRAP refresh failed: ${errorMessage(error)}` };
    }
}

interface CollectedCoverage {
    readonly ok: true;
    readonly lcovText: string;
    readonly coverage: CrapSnapshotCoverage;
}

interface CoverageCollectionFailure {
    readonly ok: false;
    readonly error: string;
}

async function collectWithC8(
    scope: string,
    workspaceRoot: string,
    testFiles: readonly string[],
    requireTool: NodeJS.Require,
    signal: AbortSignal | undefined,
): Promise<CollectedCoverage | CoverageCollectionFailure> {
    const reportDirectory = await mkdtemp(path.join(tmpdir(), "lazygoal-crap-"));
    try {
        const tsxLoader = resolveCoverageTool(requireTool, "tsx/esm");
        const c8Bin = resolveCoverageTool(requireTool, "c8/bin/c8.js");
        const c8Version = (requireTool("c8/package.json") as { version: string }).version;
        const execution = await runNodeProcess([
            c8Bin,
            "--reporter=lcovonly",
            "--reports-dir",
            reportDirectory,
            process.execPath,
            "--import",
            tsxLoader,
            "--test",
            ...testFiles,
        ], workspaceRoot, signal);
        if (execution.exitCode !== 0) {
            return {
                ok: false,
                error: `CRAP tests failed for ${scope} (exit code ${execution.exitCode}).${outputTail(execution.output)}`,
            };
        }

        let lcovText: string;
        try {
            lcovText = await readFile(path.join(reportDirectory, "lcov.info"), "utf8");
        } catch (error) {
            return { ok: false, error: `Coverage report was not generated: ${errorMessage(error)}` };
        }
        if (!lcovText.includes("SF:")) {
            return { ok: false, error: `Coverage report for ${scope} contains no source records.${outputTail(execution.output)}` };
        }
        return { ok: true, lcovText, coverage: { tool: "c8", version: c8Version, format: "lcov" } };
    } catch (error) {
        return { ok: false, error: `CRAP refresh failed: ${errorMessage(error)}` };
    } finally {
        await rm(reportDirectory, { recursive: true, force: true });
    }
}

async function collectGoalBoardCoverage(
    workspaceRoot: string,
    sourceFiles: readonly string[],
    requireTool: NodeJS.Require,
    signal: AbortSignal | undefined,
): Promise<CollectedCoverage | CoverageCollectionFailure> {
    const entry = path.join(workspaceRoot, GOAL_BOARD_COVERAGE_ENTRY);
    if (!existsSync(entry)) {
        return {
            ok: false,
            error: `Goal Board coverage entry not found in the workspace: ${GOAL_BOARD_COVERAGE_ENTRY}.`,
        };
    }
    const outputRoot = await mkdtemp(path.join(tmpdir(), "lazygoal-goal-board-coverage-"));
    try {
        const execution = await runNodeProcess(
            [
                "--import",
                resolveCoverageTool(requireTool, "tsx/esm"),
                entry,
                "--output-root",
                outputRoot,
            ],
            workspaceRoot,
            signal,
        );
        if (execution.exitCode !== 0) {
            return {
                ok: false,
                error: `Goal Board coverage failed for ${GOAL_BOARD_SCOPE} (stage=${stageFromOutput(execution.output)}).${outputTail(execution.output)}`,
            };
        }

        let lcovText: string;
        try {
            lcovText = await readFile(path.join(outputRoot, "lcov.info"), "utf8");
        } catch (error) {
            return { ok: false, error: `Goal Board coverage report was not generated: ${errorMessage(error)}` };
        }
        if (!hasMatchingSourceRecord(lcovText, workspaceRoot, sourceFiles)) {
            return {
                ok: false,
                error: `Goal Board coverage failed for ${GOAL_BOARD_SCOPE} (stage=verify): no coverage records matched ${GOAL_BOARD_SCOPE}/src.`,
            };
        }
        const version = await readGoalBoardVersion(workspaceRoot);
        if (version === undefined) {
            return { ok: false, error: "Cannot read the version from apps/goal-board/package.json." };
        }
        return { ok: true, lcovText, coverage: { tool: "goal-board", version, format: "lcov" } };
    } catch (error) {
        return { ok: false, error: `Goal Board coverage failed: ${errorMessage(error)}` };
    } finally {
        await rm(outputRoot, { recursive: true, force: true });
    }
}

function resolveCoverageTool(requireTool: NodeJS.Require, entry: "c8/bin/c8.js" | "tsx/esm"): string {
    try {
        return requireTool.resolve(entry);
    } catch (error) {
        if (requireTool === require) throw error;
        throw new Error(`Missing ${entry.split("/")[0]}. Install the project's development dependencies and try again.`);
    }
}

async function readGoalBoardVersion(workspaceRoot: string): Promise<string | undefined> {
    try {
        const text = await readFile(path.join(workspaceRoot, "apps", "goal-board", "package.json"), "utf8");
        const parsed = JSON.parse(text) as { version?: unknown };
        return typeof parsed.version === "string" ? parsed.version : undefined;
    } catch {
        return undefined;
    }
}

function hasMatchingSourceRecord(
    lcovText: string,
    workspaceRoot: string,
    sourceFiles: readonly string[],
): boolean {
    const sources = new Set(sourceFiles.map(
        (filePath) => toPosixPath(path.relative(workspaceRoot, filePath)),
    ));
    for (const line of lcovText.split("\n")) {
        if (!line.startsWith("SF:")) continue;
        const record = line.slice(3).trim();
        const normalized = path.isAbsolute(record)
            ? path.relative(workspaceRoot, record)
            : record;
        if (sources.has(toPosixPath(normalized).replace(/^\.\//, ""))) return true;
    }
    return false;
}

function stageFromOutput(output: string): string {
    const matches = [...output.matchAll(/\bstage=([a-z-]+)/g)];
    return matches.at(-1)?.[1] ?? "collect";
}

interface CoverageExecution {
    readonly exitCode: number;
    readonly output: string;
}

async function runNodeProcess(
    args: readonly string[],
    cwd: string,
    signal: AbortSignal | undefined,
): Promise<CoverageExecution> {
    signal?.throwIfAborted();
    return new Promise((resolveExecution) => {
        const env: NodeJS.ProcessEnv = { ...process.env, NODE_NO_WARNINGS: "1" };
        // 外层测试进程的标记不能传给新的采集子进程，否则 V8 覆盖不会写回。
        delete env.NODE_TEST_CONTEXT;
        delete env.NODE_V8_COVERAGE;
        const useProcessGroup = signal !== undefined && process.platform !== "win32";
        const child = spawn(process.execPath, args, {
            cwd,
            env,
            detached: useProcessGroup,
            stdio: ["ignore", "pipe", "pipe"],
        });
        let termination: Promise<void> | undefined;
        const sendSignal = (terminationSignal: NodeJS.Signals): void => {
            if (child.pid === undefined) return;
            try {
                if (useProcessGroup) process.kill(-child.pid, terminationSignal);
                else child.kill(terminationSignal);
            } catch (error) {
                if ((error as NodeJS.ErrnoException).code !== "ESRCH") child.kill(terminationSignal);
            }
        };
        const cancel = (): void => {
            // SIGINT 允许测试进程清理资源；仍未退出时再终止整个采集进程组。
            sendSignal("SIGINT");
            termination = delay(1_000).then(() => sendSignal("SIGKILL"));
        };
        signal?.addEventListener("abort", cancel, { once: true });
        let output = "";
        const append = (chunk: Buffer): void => {
            output = `${output}${chunk.toString("utf8")}`.slice(-12_000);
        };
        child.stdout.on("data", append);
        child.stderr.on("data", append);
        child.once("error", (error) => {
            output = `${output}${errorMessage(error)}`;
        });
        child.once("close", async (code) => {
            signal?.removeEventListener("abort", cancel);
            await termination;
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

async function fingerprintSourceFiles(
    workspaceRoot: string,
    sourceFiles: readonly string[],
): Promise<Map<string, string>> {
    const fingerprints = new Map<string, string>();
    for (const filePath of sourceFiles) {
        const relativePath = toPosixPath(path.relative(workspaceRoot, filePath));
        fingerprints.set(relativePath, hashSource(await readFile(filePath, "utf8")));
    }
    return fingerprints;
}

function sameSourceFiles(left: readonly string[], right: readonly string[]): boolean {
    return left.length === right.length && left.every((filePath, index) => filePath === right[index]);
}

function sourceChangedError(scope: string): string {
    return `Source files for ${scope} changed during metrics collection.`;
}

async function listTestFiles(workspaceRoot: string, relativeDirectory: string): Promise<string[]> {
    const files = await listFiles(workspaceRoot, relativeDirectory);
    return files.filter((filePath) => /\.test\.(ts|tsx)$/.test(filePath));
}

/**
 * 判断一个范围是否可按当前 ArchViewer 规则采集 CRAP。
 *
 * @remarks
 * 支持 `packages/<name>`、`apps/goal-server` 与 `apps/goal-board`。这个判断只检查范围
 * 名称与采集规则，不检查目录、测试或快照数据是否存在；实际采集仍会做边界与输入校验。
 *
 * @param scope - 工作区相对范围，例如 `packages/runtime`。
 * @returns 规则支持该范围时返回 `true`。
 *
 * @example
 * ```ts
 * isCollectableScope("packages/runtime"); // true
 * isCollectableScope("src"); // false
 * ```
 */
export function isCollectableScope(scope: string): boolean {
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

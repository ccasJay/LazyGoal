import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { resolveCoveragePaths, type CoveragePaths } from "./paths";

const require = createRequire(import.meta.url);
const goalBoardRoot = path.resolve(import.meta.dirname, "../../..");
const repoRoot = path.resolve(goalBoardRoot, "../..");
const OUTPUT_TAIL_LINES = 60;

/** 一次 Goal Board 覆盖率采集的输入。 */
export interface GoalBoardCoverageOptions {
    /** 本轮输出根目录；省略时使用默认位置或 `GOAL_BOARD_COVERAGE_ROOT`。 */
    readonly outputRoot?: string;
}

/** 采集流程中可能失败的阶段。 */
export type GoalBoardCoverageStage = "node-baseline" | "build" | "browser" | "merge";

/** 一次 Goal Board 覆盖率采集的结果。 */
export type GoalBoardCoverageResult =
    | {
        readonly ok: true;
        /** 本轮合并后的 LCOV 路径。 */
        readonly lcovPath: string;
    }
    | {
        readonly ok: false;
        /** 失败阶段，用于 CLI 诊断。 */
        readonly stage: GoalBoardCoverageStage;
        /** 该阶段的稳定失败说明与输出尾部。 */
        readonly error: string;
    };

/**
 * 从空目录运行 Goal Board 的完整覆盖率采集。
 *
 * @remarks
 * 按 Node 基线、带 source map 的构建、浏览器场景采集、LCOV 合并的顺序执行，四个阶段
 * 共用同一个输出根目录，因此各轮采集不会读到上一轮产物。Node 测试失败时即使 c8 已写出
 * 基线也会中止，不发布部分覆盖结果；构建、浏览器采集或合并失败同样中止。浏览器场景
 * 失败时错误信息保留场景名。
 *
 * 输出根不得包含仓库；仓库内的输出只能位于 `target/` 下。
 *
 * @param options - 输出根目录；省略时使用默认位置。
 * @returns 成功时给出合并报告路径，失败时给出阶段与诊断。
 * @throws 输出根位于仓库内但不在 `target/` 下，或包含仓库时抛出异常。
 *
 * @example
 * ```ts
 * const result = await runGoalBoardCoverage({ outputRoot: "/tmp/goal-board-coverage" });
 * ```
 */
export async function runGoalBoardCoverage(
    options: GoalBoardCoverageOptions = {},
): Promise<GoalBoardCoverageResult> {
    const paths = resolveCoveragePaths(options.outputRoot);
    assertWritableRoot(paths.root);
    await clearCoverageArtifacts(paths);
    const environment = createChildEnvironment(paths);
    const tsxLoader = require.resolve("tsx/esm");

    const testFiles = await listTestFiles();
    if (testFiles.length === 0) {
        return { ok: false, stage: "node-baseline", error: "No Goal Board test files found." };
    }
    const baseline = await runProcess(
        process.execPath,
        [
            require.resolve("c8/bin/c8.js"),
            "--reporter=lcovonly",
            "--reports-dir",
            paths.nodeDir,
            process.execPath,
            "--import",
            tsxLoader,
            "--test",
            ...testFiles,
        ],
        { cwd: repoRoot, env: environment },
    );
    const nodeTestFailures = countFailedTests(baseline.output);
    if (baseline.exitCode !== 0) {
        return {
            ok: false,
            stage: "node-baseline",
            error: `Node coverage tests failed (exit code ${baseline.exitCode}, ${nodeTestFailures} failed).${outputTail(baseline.output)}`,
        };
    }
    if (!existsSync(paths.nodeLcovPath)) {
        return {
            ok: false,
            stage: "node-baseline",
            error: `Node coverage baseline was not generated.${outputTail(baseline.output)}`,
        };
    }

    const viteBin = path.join(path.dirname(require.resolve("vite/package.json")), "bin/vite.js");
    const build = await runProcess(
        process.execPath,
        [
            viteBin,
            "build",
            "--sourcemap",
            "--minify=false",
            "--outDir",
            paths.distDir,
            "--emptyOutDir",
        ],
        { cwd: goalBoardRoot, env: environment },
    );
    if (build.exitCode !== 0) {
        return { ok: false, stage: "build", error: `Coverage build failed.${outputTail(build.output)}` };
    }

    const collect = await runProcess(
        process.execPath,
        ["--import", tsxLoader, path.join(goalBoardRoot, "ui-harness/src/browser-coverage/collect.ts")],
        { cwd: repoRoot, env: environment },
    );
    if (collect.exitCode !== 0) {
        return { ok: false, stage: "browser", error: `Browser collection failed.${outputTail(collect.output)}` };
    }

    const merge = await runProcess(
        process.execPath,
        ["--import", tsxLoader, path.join(goalBoardRoot, "ui-harness/src/browser-coverage/report.ts")],
        { cwd: repoRoot, env: environment },
    );
    if (merge.exitCode !== 0) {
        return { ok: false, stage: "merge", error: `Coverage merge failed.${outputTail(merge.output)}` };
    }
    if (!existsSync(paths.mergedLcovPath)) {
        return { ok: false, stage: "merge", error: `Merged report was not generated at ${paths.mergedLcovPath}.` };
    }
    return { ok: true, lcovPath: paths.mergedLcovPath };
}

async function clearCoverageArtifacts(paths: CoveragePaths): Promise<void> {
    await Promise.all([
        rm(paths.distDir, { recursive: true, force: true }),
        rm(paths.nodeDir, { recursive: true, force: true }),
        rm(paths.browserDir, { recursive: true, force: true }),
        rm(paths.mergedLcovPath, { force: true }),
    ]);
    await mkdir(paths.root, { recursive: true });
}

function assertWritableRoot(root: string): void {
    if (contains(root, repoRoot) || contains(root, goalBoardRoot)) {
        throw new Error(`Refusing to use ${root} as a coverage output root: it contains the repository.`);
    }
    if (contains(repoRoot, root) && !contains(path.join(repoRoot, "target"), root)) {
        throw new Error(
            `Refusing to use ${root} as a coverage output root: outputs inside the repository must stay under target/.`,
        );
    }
}

function contains(parent: string, child: string): boolean {
    const relative = path.relative(parent, child);
    return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

async function listTestFiles(): Promise<string[]> {
    const testRoot = path.join(goalBoardRoot, "test");
    const names = await readdir(testRoot);
    return names
        .filter((name) => name.endsWith(".test.ts") || name.endsWith(".test.tsx"))
        .sort()
        .map((name) => path.join(testRoot, name));
}

function createChildEnvironment(paths: CoveragePaths): NodeJS.ProcessEnv {
    const environment: NodeJS.ProcessEnv = {
        ...process.env,
        GOAL_BOARD_COVERAGE_ROOT: paths.root,
        NODE_NO_WARNINGS: "1",
    };
    // 外层测试进程的标记不能传给新的采集进程，否则 V8 覆盖不会写回。
    delete environment.NODE_TEST_CONTEXT;
    delete environment.NODE_V8_COVERAGE;
    return environment;
}

interface ProcessExecution {
    readonly exitCode: number;
    readonly output: string;
}

async function runProcess(
    command: string,
    args: readonly string[],
    options: { readonly cwd: string; readonly env: NodeJS.ProcessEnv },
): Promise<ProcessExecution> {
    return new Promise((resolveExecution) => {
        const child = spawn(command, args, {
            cwd: options.cwd,
            env: options.env,
            stdio: ["ignore", "pipe", "pipe"],
        });
        let output = "";
        const append = (chunk: Buffer): void => {
            const text = chunk.toString("utf8");
            output = `${output}${text}`.slice(-12_000);
            process.stdout.write(text);
        };
        child.stdout.on("data", append);
        child.stderr.on("data", append);
        child.once("error", (error) => {
            resolveExecution({ exitCode: 1, output: `${output}${error.message}` });
        });
        child.once("close", (code) => {
            resolveExecution({ exitCode: code ?? 1, output });
        });
    });
}

function countFailedTests(output: string): number {
    const match = /# fail (\d+)/.exec(output);
    return match === null ? 0 : Number(match[1]);
}

function outputTail(output: string): string {
    const tail = output.trim().split("\n").slice(-OUTPUT_TAIL_LINES).join("\n");
    return tail.length === 0 ? "" : `\n${tail}`;
}

function readOutputRoot(argv: readonly string[]): string | undefined {
    if (argv.length === 0) return undefined;
    if (argv.length === 2 && argv[0] === "--output-root" && argv[1] !== undefined) return argv[1];
    throw new Error(`Unknown coverage arguments: ${argv.join(" ")}`);
}

const entrypoint = process.argv[1] === undefined ? undefined : path.resolve(process.argv[1]);

if (entrypoint === fileURLToPath(import.meta.url)) {
    try {
        const outputRoot = readOutputRoot(process.argv.slice(2));
        const result = await runGoalBoardCoverage(outputRoot === undefined ? {} : { outputRoot });
        if (!result.ok) {
            process.stderr.write(`coverage_failed stage=${result.stage}: ${result.error}\n`);
            process.exitCode = 1;
        } else {
            process.stdout.write(`coverage complete: ${result.lcovPath}\n`);
        }
    } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 2;
    }
}

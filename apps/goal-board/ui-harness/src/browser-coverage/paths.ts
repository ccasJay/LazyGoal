import { isAbsolute, join, resolve } from "node:path";

const goalBoardRoot = resolve(import.meta.dirname, "../../..");
const repoRoot = resolve(goalBoardRoot, "../..");

/** 未指定输出根目录时使用的默认位置，位于仓库 `target/ui-coverage`。 */
export const DEFAULT_COVERAGE_ROOT = join(repoRoot, "target/ui-coverage");

/** Goal Board 覆盖率四个阶段共享的路径配置。 */
export interface CoveragePaths {
    /** 本轮采集的输出根目录；每次采集独立使用一份。 */
    readonly root: string;
    /** 带 source map 的浏览器构建产物目录。 */
    readonly distDir: string;
    /** Node 基线目录。 */
    readonly nodeDir: string;
    /** Node 基线 LCOV 路径。 */
    readonly nodeLcovPath: string;
    /** 浏览器覆盖率中间物目录。 */
    readonly browserDir: string;
    /** 浏览器 scenarios 的原始 V8 覆盖率记录目录。 */
    readonly rawDir: string;
    /** 单场景转换后的 Istanbul JSON 目录。 */
    readonly istanbulDir: string;
    /** 合并后交给 nyc 的临时目录。 */
    readonly nycDir: string;
    /** 浏览器侧 LCOV 目录。 */
    readonly browserLcovDir: string;
    /** Node 基线与浏览器覆盖合并后的最终 LCOV。 */
    readonly mergedLcovPath: string;
}

/**
 * 解析 Goal Board 覆盖率的共享路径。
 *
 * @remarks
 * 显式参数优先，其次读取 `GOAL_BOARD_COVERAGE_ROOT`，最后回退到
 * `target/ui-coverage`。相对路径按仓库根解析，四个阶段因此读写同一份目录，
 * 不会读到上一次采集的产物。
 *
 * @param root - 本轮输出根目录；省略时读取环境变量或默认位置。
 * @returns 各阶段使用的绝对路径。
 *
 * @example
 * ```ts
 * const paths = resolveCoveragePaths("/tmp/goal-board-coverage");
 * const lcov = await readFile(paths.mergedLcovPath, "utf8");
 * ```
 */
export function resolveCoveragePaths(root?: string): CoveragePaths {
    const configured = root ?? process.env.GOAL_BOARD_COVERAGE_ROOT ?? DEFAULT_COVERAGE_ROOT;
    const absoluteRoot = isAbsolute(configured) ? configured : resolve(repoRoot, configured);
    const nodeDir = join(absoluteRoot, "node");
    const browserDir = join(absoluteRoot, "browser");
    return {
        root: absoluteRoot,
        distDir: join(absoluteRoot, "dist"),
        nodeDir,
        nodeLcovPath: join(nodeDir, "lcov.info"),
        browserDir,
        rawDir: join(browserDir, "raw"),
        istanbulDir: join(browserDir, "istanbul"),
        nycDir: join(browserDir, "nyc"),
        browserLcovDir: join(browserDir, "lcov"),
        mergedLcovPath: join(absoluteRoot, "lcov.info"),
    };
}

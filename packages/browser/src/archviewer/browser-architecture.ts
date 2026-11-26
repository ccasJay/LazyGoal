import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { Hono } from "hono";

import type {
    BrowserArchitectureComponent,
    BrowserArchitectureCrapFreshness,
    BrowserArchitectureCrapSummary,
    BrowserArchitectureDependency,
    BrowserArchitectureFile,
    BrowserArchitectureGraph,
    BrowserArchitectureMetricsRefreshStatus,
    BrowserArchitectureReferencePreview,
} from "../../../web-contracts/src/index";
import { browserArchitectureMetricsRefreshRequestBinding } from "../../../web-contracts/src/index";

import {
    APP_DEPENDENCY_RULE,
    PACKAGE_DEPENDENCY_RULE,
    isAppDependencyAllowed,
    isPackageDependencyAllowed,
    readArchitectureRules,
    type ArchitectureRulesReadResult,
} from "./architecture-rules.mjs";
import { extractModuleReferences, extractModuleSpecifiers } from "./module-specifiers.mjs";
import type { CrapFileMetric, CrapFunctionMetric } from "./crap-analysis";
import { isCollectableScope, refreshArchitectureCrap, type CrapRefreshResult } from "./crap-refresh";
import { readCrapSnapshots } from "./crap-snapshot";
import { hashSource } from "./source-fingerprint";

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx"]);
const COMPONENT_DIRECTORIES = [
    { directory: "apps", kind: "app" },
    { directory: "packages", kind: "package" },
] as const;
const WORKSPACE_SOURCE_ROOT = "src";
const REFERENCE_CONTEXT_LINES = 3;

interface DiscoveredComponent {
    readonly component: BrowserArchitectureComponent;
    readonly absoluteSourceRoot: string;
}

interface WorkspaceSourceIndex {
    readonly root: string;
    readonly components: readonly DiscoveredComponent[];
    readonly files: readonly BrowserArchitectureFile[];
    readonly absolutePathByFile: ReadonlyMap<string, string>;
}

/** 架构扫描读取指标快照所需的工作区数据目录。 */
export interface ArchitectureScanOptions {
    /** 当前工作区的数据目录；省略时不附带 CRAP 指标。 */
    readonly workspaceDataDirectory?: string;
}

/** 架构路由的装配选项。 */
export interface ArchitectureRouteOptions extends ArchitectureScanOptions {
    /** 已注入的指标采集入口；省略时按工作区数据目录调用 ArchViewer 采集。 */
    readonly refreshMetrics?: (scope: string) => Promise<CrapRefreshResult>;
}

/**
 * 扫描当前工作区中的应用与包，建立组件、源文件归属和相对导入依赖。
 *
 * @remarks
 * 只发现工作区根 `src/`、`apps/<name>/src` 与 `packages/<name>/src` 下的
 * TypeScript / TSX 生产源文件。工作区根先规范化为真实路径；符号链接的源码根入口与
 * 源文件不进入索引，因此指向工作区外部的链接不会出现在图中。相对说明符按源文件目录
 * 解析，支持省略扩展名、目录 `index.ts` / `index.tsx` 入口，以及指向 `.ts` / `.tsx`
 * 的 `./file.js` 形式。只有解析到已扫描文件时才产生依赖；外部包、非相对说明符与
 * 工作区外路径被忽略。结果按路径排序，同一文件对只返回一次。依赖规则只作用于已解析的
 * `app → package` 与 `package → package` 文件边；同包引用豁免。规则文件缺失或无效时只
 * 返回 `ruleStatus`，不产生违规标记。读取或解析失败直接抛错，不返回部分图。
 *
 * @param workspaceRoot - 服务端解析后的工作区绝对路径；读取前规范化为真实路径。
 * @returns 当前工作区的组件、文件归属与文件级依赖。
 * @throws 读取源文件或解析 TypeScript / TSX 失败时抛出异常。
 *
 * @example
 * ```ts
 * const graph = await scanWorkspaceArchitecture("/path/to/workspace");
 * ```
 */
export async function scanWorkspaceArchitecture(
    workspaceRoot: string,
    options: ArchitectureScanOptions = {},
): Promise<BrowserArchitectureGraph> {
    const index = await buildWorkspaceSourceIndex(workspaceRoot);
    const rules = await readArchitectureRules(index.root);
    const componentById = new Map(
        index.components.map(({ component }) => [component.id, component]),
    );
    const componentIdByFile = new Map(
        index.files.map((file) => [file.path, file.componentId]),
    );

    const dependencyKeys = new Map<string, BrowserArchitectureDependency>();
    const sourceHashes = new Map<string, string>();
    for (const file of index.files) {
        const absolutePath = index.absolutePathByFile.get(file.path);
        if (absolutePath === undefined) continue;
        const sourceText = await readFile(absolutePath, "utf8");
        sourceHashes.set(file.path, hashSource(sourceText));
        for (const specifier of extractModuleSpecifiers(sourceText, file.path)) {
            if (!isRelativeSpecifier(specifier)) continue;
            const target = resolveRelativeImport(file.path, specifier, index.absolutePathByFile);
            if (target === undefined) continue;
            const violation = dependencyViolation(
                file.path,
                target,
                componentIdByFile,
                componentById,
                rules,
            );
            const key = `${file.path}\u0000${target}`;
            dependencyKeys.set(key, {
                from: file.path,
                to: target,
                ...(violation === undefined ? {} : { violation }),
            });
        }
    }

    const dependencies = [...dependencyKeys.values()].sort(
        (left, right) => compareText(left.from, right.from) || compareText(left.to, right.to),
    );
    const files = await attachCrapMetrics(index.files, options.workspaceDataDirectory, sourceHashes);

    return {
        ...(rules.state === "loaded" ? {} : { ruleStatus: rules.state }),
        components: index.components.map(({ component }) => component),
        files,
        dependencies,
    };
}

function dependencyViolation(
    fromFile: string,
    toFile: string,
    componentIdByFile: ReadonlyMap<string, string>,
    componentById: ReadonlyMap<string, BrowserArchitectureComponent>,
    rules: ArchitectureRulesReadResult,
): typeof APP_DEPENDENCY_RULE | typeof PACKAGE_DEPENDENCY_RULE | undefined {
    if (rules.state !== "loaded") return undefined;
    const fromComponent = componentById.get(componentIdByFile.get(fromFile) ?? "");
    const toComponent = componentById.get(componentIdByFile.get(toFile) ?? "");
    if (fromComponent === undefined || toComponent === undefined) return undefined;
    if (fromComponent.kind === "app" && toComponent.kind === "package") {
        return isAppDependencyAllowed(rules.appDependencies, fromComponent.name, toComponent.name)
            ? undefined
            : APP_DEPENDENCY_RULE;
    }
    if (fromComponent.kind === "package" && toComponent.kind === "package") {
        return isPackageDependencyAllowed(
            rules.packageDependencies,
            fromComponent.name,
            toComponent.name,
        )
            ? undefined
            : PACKAGE_DEPENDENCY_RULE;
    }
    return undefined;
}

async function attachCrapMetrics(
    files: readonly BrowserArchitectureFile[],
    workspaceDataDirectory: string | undefined,
    sourceHashes: ReadonlyMap<string, string>,
): Promise<readonly BrowserArchitectureFile[]> {
    if (workspaceDataDirectory === undefined) return files;
    const snapshots = await readCrapSnapshots(workspaceDataDirectory);
    const summaries = new Map<string, BrowserArchitectureCrapSummary>();
    for (const snapshot of snapshots) {
        for (const file of snapshot.files) {
            const currentHash = sourceHashes.get(file.path);
            if (currentHash === undefined) continue;
            const highest = highestCrapFunction(file);
            if (highest === undefined
                || highest.crap === null
                || highest.coverage === null
                || highest.coverageKind === null) {
                continue;
            }
            const existing = summaries.get(file.path);
            if (existing !== undefined && existing.collectedAt >= snapshot.collectedAt) continue;
            const freshness: BrowserArchitectureCrapFreshness = file.sourceHash === undefined
                ? "unknown"
                : file.sourceHash === currentHash ? "current" : "stale";
            summaries.set(file.path, {
                functionName: highest.name,
                crap: highest.crap,
                cyclomaticComplexity: highest.cyclomaticComplexity,
                coverage: highest.coverage,
                coverageKind: highest.coverageKind,
                collectedAt: snapshot.collectedAt,
                scope: snapshot.scope,
                freshness,
            });
        }
    }
    return files.map((file) => {
        const crap = summaries.get(file.path);
        return crap === undefined ? file : { ...file, crap };
    });
}

function highestCrapFunction(file: CrapFileMetric): CrapFunctionMetric | undefined {
    let highest: CrapFunctionMetric | undefined;
    for (const fn of file.functions) {
        if (fn.crap === null || fn.coverage === null || fn.coverageKind === null) continue;
        if (highest === undefined) {
            highest = fn;
            continue;
        }
        const highestCrap = highest.crap;
        if (highestCrap === null) {
            highest = fn;
            continue;
        }
        if (fn.crap > highestCrap || (fn.crap === highestCrap && fn.name < highest.name)) {
            highest = fn;
        }
    }
    return highest;
}

/**
 * 两个已扫描源文件之间第一处相对导入的只读源码预览读取结果。
 *
 * @remarks
 * `reference_not_found` 表示文件对在后来的源码修改中不再有解析到目标的相对导入；
 * `reference_unavailable` 表示请求路径不在扫描范围内或指向工作区之外。
 *
 * @example
 * ```ts
 * const result = await readArchitectureReference(root, "apps/a/src/api.ts", "packages/b/src/index.ts");
 * ```
 */
export type ArchitectureReferencePreviewResult =
    | { readonly ok: true; readonly preview: BrowserArchitectureReferencePreview }
    | { readonly ok: false; readonly error: "reference_not_found" | "reference_unavailable" };

type ResolvedSourceFile =
    | { readonly ok: true; readonly path: string }
    | { readonly ok: false; readonly error: "reference_not_found" | "reference_unavailable" };

/**
 * 读取两个已扫描源文件之间第一处相对导入的只读预览。
 *
 * @remarks
 * `fromFile` 与 `toFile` 是扫描范围内的仓库相对 POSIX 路径。请求先按真实路径构建
 * 当前工作区源码索引，用同一索引验证两个文件并解析导入方中的相对说明符；目标文件
 * 只用于校验，不读取正文。符号链接的组件 `src` 入口与源文件不在索引中，因此指向
 * 工作区外部的链接不会被读取。候选顺序与扫描一致，导入已消失时返回
 * `reference_not_found`。
 *
 * @param workspaceRoot - 服务端解析后的工作区绝对路径；读取前规范化为真实路径。
 * @param fromFile - 导入方源文件的仓库相对 POSIX 路径。
 * @param toFile - 被导入方源文件的仓库相对 POSIX 路径。
 * @returns 引用存在时的行号与有限源码片段，或可区分的失败原因。
 * @throws 导入方文件读取或解析失败时抛出异常；文件不存在时返回 `reference_not_found`。
 *
 * @example
 * ```ts
 * const result = await readArchitectureReference(root, "apps/a/src/api.ts", "packages/b/src/index.ts");
 * ```
 */
export async function readArchitectureReference(
    workspaceRoot: string,
    fromFile: string,
    toFile: string,
): Promise<ArchitectureReferencePreviewResult> {
    let index: WorkspaceSourceIndex;
    try {
        index = await buildWorkspaceSourceIndex(workspaceRoot);
    } catch (error) {
        if (isMissingDirectory(error)) return { ok: false, error: "reference_not_found" };
        throw error;
    }

    const from = await resolveIndexedSourceFile(index, fromFile);
    if (!from.ok) return from;
    const to = await resolveIndexedSourceFile(index, toFile);
    if (!to.ok) return to;

    let sourceText: string;
    try {
        sourceText = await readFile(from.path, "utf8");
    } catch (error) {
        if (isMissingDirectory(error)) return { ok: false, error: "reference_not_found" };
        throw error;
    }

    const referenceStart = findReferenceStart(
        fromFile,
        sourceText,
        toFile,
        index.absolutePathByFile,
    );
    if (referenceStart === undefined) return { ok: false, error: "reference_not_found" };

    return { ok: true, preview: buildReferencePreview(sourceText, referenceStart) };
}

/**
 * 创建当前工作区源码架构图与引用预览的只读路由。
 *
 * @remarks
 * 提供 `GET /api/project/architecture` 与 `GET /api/project/architecture/reference`。
 * 路由复用工作区绝对路径与扫描结果，外层须挂载 BrowserSessionAccess。架构扫描失败
 * 返回稳定的 503 `architecture_unavailable`，不返回部分图；规则文件缺失或无效时仍在
 * 图中返回 `ruleStatus`，且不产生违规标记。引用预览对扫描范围外的
 * 路径返回 400 `reference_unavailable`，对已消失的文件或导入返回 404
 * `reference_not_found`，读取或解析失败返回 503 `reference_unavailable`。
 *
 * @param workspaceRoot - Composition Root 解析后的绝对执行工作目录。
 * @returns 提供架构图与引用预览的路由。
 *
 * @example
 * ```ts
 * httpService.mount("/", createBrowserArchitectureRoutes(root.workspaceRoot));
 * ```
 */
export function createBrowserArchitectureRoutes(
    workspaceRoot: string,
    options: ArchitectureRouteOptions = {},
): Hono {
    const workspaceDataDirectory = options.workspaceDataDirectory;
    const refreshMetrics = options.refreshMetrics ?? (workspaceDataDirectory === undefined
        ? undefined
        : (scope: string) => refreshArchitectureCrap({
            workspaceRoot,
            scope,
            workspaceDataDirectory,
        }));
    const scanOptions: ArchitectureScanOptions = workspaceDataDirectory === undefined
        ? {}
        : { workspaceDataDirectory };
    const metricsStatuses = new Map<string, BrowserArchitectureMetricsRefreshStatus>();
    let activeMetricsScope: string | undefined;

    const routes = new Hono();

    routes.post("/api/project/architecture/metrics/refresh", async (context) => {
        if (refreshMetrics === undefined) {
            return context.json({ error: "metrics_refresh_unavailable" }, 503);
        }
        let body: unknown;
        try {
            body = await context.req.json();
        } catch {
            return context.json({ error: "metrics_scope_invalid" }, 400);
        }
        const parsed = browserArchitectureMetricsRefreshRequestBinding.read(body, "strip");
        if (!parsed.ok || !isCollectableScope(parsed.data.scope)) {
            return context.json({ error: "metrics_scope_invalid" }, 400);
        }
        let collectable: boolean;
        try {
            collectable = await isCollectableComponent(workspaceRoot, parsed.data.scope);
        } catch {
            return context.json({ error: "metrics_refresh_unavailable" }, 503);
        }
        if (!collectable) {
            return context.json({ error: "metrics_scope_invalid" }, 400);
        }
        if (activeMetricsScope !== undefined) {
            return context.json({ error: "metrics_refresh_in_progress" }, 409);
        }

        const scope = parsed.data.scope;
        activeMetricsScope = scope;
        const running: BrowserArchitectureMetricsRefreshStatus = { scope, state: "running" };
        metricsStatuses.set(scope, running);
        void runMetricsRefresh(scope, refreshMetrics, metricsStatuses, () => {
            if (activeMetricsScope === scope) activeMetricsScope = undefined;
        });
        return context.json(running, 202);
    });

    routes.get("/api/project/architecture/metrics/refresh", (context) => {
        const scope = context.req.query("scope");
        if (scope === undefined || !isCollectableScope(scope)) {
            return context.json({ error: "metrics_scope_invalid" }, 400);
        }
        const status = metricsStatuses.get(scope) ?? { scope, state: "idle" };
        return context.json(status satisfies BrowserArchitectureMetricsRefreshStatus);
    });

    routes.get("/api/project/architecture", async (context) => {
        try {
            const graph = await scanWorkspaceArchitecture(workspaceRoot, scanOptions);
            return context.json(graph satisfies BrowserArchitectureGraph);
        } catch {
            return context.json({ error: "architecture_unavailable" }, 503);
        }
    });

    routes.get("/api/project/architecture/reference", async (context) => {
        const fromFile = context.req.query("from");
        const toFile = context.req.query("to");
        if (fromFile === undefined || toFile === undefined) {
            return context.json({ error: "reference_unavailable" }, 400);
        }
        try {
            const result = await readArchitectureReference(workspaceRoot, fromFile, toFile);
            if (!result.ok) {
                return context.json(
                    { error: result.error },
                    result.error === "reference_not_found" ? 404 : 400,
                );
            }
            return context.json(result.preview satisfies BrowserArchitectureReferencePreview);
        } catch {
            return context.json({ error: "reference_unavailable" }, 503);
        }
    });

    return routes;
}

/**
 * 执行一次采集并按结果更新任务状态。
 *
 * @remarks
 * 失败原因只保留首行，避免把测试日志整段返回页面；无论成功、失败还是抛错都会释放
 * 活动任务，使后续请求可以重新开始。
 */
async function runMetricsRefresh(
    scope: string,
    refresh: (scope: string) => Promise<CrapRefreshResult>,
    statuses: Map<string, BrowserArchitectureMetricsRefreshStatus>,
    release: () => void,
): Promise<void> {
    try {
        const result = await refresh(scope);
        statuses.set(scope, result.ok
            ? { scope, state: "succeeded", collectedAt: result.collectedAt }
            : { scope, state: "failed", error: metricsFailureReason(result.error) });
    } catch (error) {
        statuses.set(scope, {
            scope,
            state: "failed",
            error: metricsFailureReason(error instanceof Error ? error.message : String(error)),
        });
    } finally {
        release();
    }
}

function metricsFailureReason(message: string): string {
    const firstLine = message
        .split("\n")
        .map((line) => line.trim())
        .find((line) => line.length > 0) ?? "Metrics refresh failed.";
    return firstLine.length <= 500 ? firstLine : `${firstLine.slice(0, 497)}...`;
}

async function isCollectableComponent(workspaceRoot: string, scope: string): Promise<boolean> {
    const root = await realpath(workspaceRoot);
    const components = await discoverComponents(root);
    return components.some(({ component }) => component.id === scope && component.collectable);
}

function findReferenceStart(
    fromFile: string,
    sourceText: string,
    toFile: string,
    indexedFiles: ReadonlyMap<string, string>,
): number | undefined {
    for (const reference of extractModuleReferences(sourceText, fromFile)) {
        if (!isRelativeSpecifier(reference.specifier)) continue;
        const target = resolveRelativeImport(fromFile, reference.specifier, indexedFiles);
        if (target === toFile) return reference.start;
    }
    return undefined;
}

async function resolveIndexedSourceFile(
    index: WorkspaceSourceIndex,
    filePath: string,
): Promise<ResolvedSourceFile> {
    if (!isScannedSourcePath(filePath)) {
        return { ok: false, error: "reference_unavailable" };
    }
    const absolutePath = index.absolutePathByFile.get(filePath);
    if (absolutePath !== undefined) return { ok: true, path: absolutePath };
    try {
        await lstat(path.join(index.root, filePath));
    } catch (error) {
        if (isMissingDirectory(error)) return { ok: false, error: "reference_not_found" };
        throw error;
    }
    return { ok: false, error: "reference_unavailable" };
}

function buildReferencePreview(
    sourceText: string,
    referenceStart: number,
): BrowserArchitectureReferencePreview {
    const lines = sourceText
        .split("\n")
        .map((line) => line.endsWith("\r") ? line.slice(0, -1) : line);
    const referenceLine = lineNumberAt(sourceText, referenceStart);
    const startLine = Math.max(1, referenceLine - REFERENCE_CONTEXT_LINES);
    const endLine = Math.min(lines.length, referenceLine + REFERENCE_CONTEXT_LINES);
    return {
        startLine,
        referenceLine,
        lines: lines.slice(startLine - 1, endLine),
    };
}

function lineNumberAt(sourceText: string, offset: number): number {
    const limit = Math.min(offset, sourceText.length);
    let line = 1;
    for (let index = 0; index < limit; index += 1) {
        if (sourceText[index] === "\n") line += 1;
    }
    return line;
}

function isScannedSourcePath(filePath: string): boolean {
    const segments = filePath.split("/");
    if (segments.some((segment) => segment.length === 0 || segment === "." || segment === "..")) return false;
    if (!SOURCE_EXTENSIONS.has(path.posix.extname(filePath).toLowerCase())) return false;
    if (segments[0] === WORKSPACE_SOURCE_ROOT) return segments.length >= 2;
    if (segments.length < 4) return false;
    if (!COMPONENT_DIRECTORIES.some(({ directory }) => directory === segments[0])) return false;
    return segments[2] === "src";
}

async function discoverComponents(workspaceRoot: string): Promise<DiscoveredComponent[]> {
    const components: DiscoveredComponent[] = [];
    const workspaceSourceRoot = path.join(workspaceRoot, WORKSPACE_SOURCE_ROOT);
    const workspaceSourceStat = await lstat(workspaceSourceRoot).catch((error: unknown) => {
        if (isMissingDirectory(error)) return undefined;
        throw error;
    });
    if (workspaceSourceStat?.isDirectory() === true) {
        components.push({
            component: {
                id: WORKSPACE_SOURCE_ROOT,
                name: WORKSPACE_SOURCE_ROOT,
                kind: "workspace",
                sourceRoot: WORKSPACE_SOURCE_ROOT,
                collectable: isCollectableScope(WORKSPACE_SOURCE_ROOT),
            },
            absoluteSourceRoot: workspaceSourceRoot,
        });
    }

    for (const { directory, kind } of COMPONENT_DIRECTORIES) {
        let entries;
        try {
            entries = await readdir(path.join(workspaceRoot, directory), { withFileTypes: true });
        } catch (error) {
            if (isMissingDirectory(error)) continue;
            throw error;
        }
        for (const entry of entries) {
            if (!entry.isDirectory()) continue;
            const sourceRoot = `${directory}/${entry.name}/src`;
            const absoluteSourceRoot = path.join(workspaceRoot, directory, entry.name, "src");
            const sourceStat = await lstat(absoluteSourceRoot).catch((error: unknown) => {
                if (isMissingDirectory(error)) return undefined;
                throw error;
            });
            if (sourceStat?.isDirectory() !== true) continue;
            components.push({
                component: {
                    id: `${directory}/${entry.name}`,
                    name: entry.name,
                    kind,
                    sourceRoot,
                    collectable: isCollectableScope(`${directory}/${entry.name}`),
                },
                absoluteSourceRoot,
            });
        }
    }
    return components.sort((left, right) => compareText(left.component.id, right.component.id));
}

async function buildWorkspaceSourceIndex(workspaceRoot: string): Promise<WorkspaceSourceIndex> {
    const root = await realpath(workspaceRoot);
    const components = await discoverComponents(root);
    const files: BrowserArchitectureFile[] = [];
    const absolutePathByFile = new Map<string, string>();
    for (const { component, absoluteSourceRoot } of components) {
        for (const absolutePath of await collectSourceFiles(absoluteSourceRoot)) {
            const relativePath = toPosixPath(path.relative(root, absolutePath));
            files.push({ path: relativePath, componentId: component.id });
            absolutePathByFile.set(relativePath, absolutePath);
        }
    }
    files.sort((left, right) => compareText(left.path, right.path));
    return { root, components, files, absolutePathByFile };
}

async function collectSourceFiles(directory: string): Promise<string[]> {
    let entries;
    try {
        entries = await readdir(directory, { withFileTypes: true });
    } catch (error) {
        if (isMissingDirectory(error)) return [];
        throw error;
    }
    const files: string[] = [];
    for (const entry of entries) {
        const absolutePath = path.join(directory, entry.name);
        if (entry.isDirectory()) {
            files.push(...await collectSourceFiles(absolutePath));
        } else if (entry.isFile() && SOURCE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
            files.push(absolutePath);
        }
    }
    return files.sort(compareText);
}

function relativeImportCandidates(fromFile: string, specifier: string): readonly string[] {
    const base = path.posix.normalize(
        path.posix.join(path.posix.dirname(fromFile), specifier),
    );
    if (base === ".." || base.startsWith("../") || path.posix.isAbsolute(base)) return [];

    const extension = path.posix.extname(base).toLowerCase();
    if (extension === ".ts" || extension === ".tsx") {
        return [base];
    }
    if (extension === ".js" || extension === ".jsx") {
        const withoutExtension = base.slice(0, -extension.length);
        return [`${withoutExtension}.ts`, `${withoutExtension}.tsx`];
    }
    return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`];
}

function resolveRelativeImport(
    fromFile: string,
    specifier: string,
    indexedFiles: ReadonlyMap<string, string>,
): string | undefined {
    return relativeImportCandidates(fromFile, specifier)
        .find((candidate) => indexedFiles.has(candidate));
}

function isRelativeSpecifier(specifier: string): boolean {
    return specifier.startsWith("./") || specifier.startsWith("../");
}

function isMissingDirectory(error: unknown): boolean {
    return error instanceof Error
        && "code" in error
        && (error.code === "ENOENT" || error.code === "ENOTDIR");
}

function toPosixPath(filePath: string): string {
    return filePath.split(path.sep).join("/");
}

function compareText(left: string, right: string): number {
    return left < right ? -1 : left > right ? 1 : 0;
}

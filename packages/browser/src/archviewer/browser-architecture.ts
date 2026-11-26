import { lstat, readdir, readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { Hono } from "hono";

import type {
    BrowserArchitectureComponent,
    BrowserArchitectureDependency,
    BrowserArchitectureFile,
    BrowserArchitectureGraph,
    BrowserArchitectureReferencePreview,
} from "../../../web-contracts/src/index";

import {
    APP_DEPENDENCY_RULE,
    PACKAGE_DEPENDENCY_RULE,
    isAppDependencyAllowed,
    isPackageDependencyAllowed,
    readArchitectureRules,
    type ArchitectureRulesReadResult,
} from "./architecture-rules.mjs";
import { extractModuleReferences, extractModuleSpecifiers } from "./module-specifiers.mjs";

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx"]);
const COMPONENT_DIRECTORIES = [
    { directory: "apps", kind: "app" },
    { directory: "packages", kind: "package" },
] as const;
const REFERENCE_CONTEXT_LINES = 3;

interface DiscoveredComponent {
    readonly component: BrowserArchitectureComponent;
    readonly sourceRoot: string;
}

/**
 * 扫描当前工作区中的应用与包，建立组件、源文件归属和相对导入依赖。
 *
 * @remarks
 * 只发现直接位于 `apps/<name>/src` 与 `packages/<name>/src` 下的 TypeScript / TSX
 * 生产源文件。相对说明符按源文件目录解析，支持省略扩展名、目录 `index.ts` /
 * `index.tsx` 入口，以及指向 `.ts` / `.tsx` 的 `./file.js` 形式。只有解析到已扫描
 * 文件时才产生依赖；外部包、非相对说明符与工作区外路径被忽略。结果按路径排序，
 * 同一文件对只返回一次。依赖规则只作用于已解析的 `app → package` 与
 * `package → package` 文件边；同包引用豁免。规则文件缺失或无效时只返回
 * `ruleStatus`，不产生违规标记。读取或解析失败直接抛错，不返回部分图。
 *
 * @param workspaceRoot - 服务端解析后的工作区绝对路径。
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
): Promise<BrowserArchitectureGraph> {
    const components = await discoverComponents(workspaceRoot);
    const rules = await readArchitectureRules(workspaceRoot);
    const componentById = new Map(
        components.map(({ component }) => [component.id, component]),
    );
    const files: BrowserArchitectureFile[] = [];
    const absolutePathByFile = new Map<string, string>();

    for (const { component, sourceRoot } of components) {
        for (const absolutePath of await collectSourceFiles(sourceRoot)) {
            const relativePath = toPosixPath(path.relative(workspaceRoot, absolutePath));
            files.push({ path: relativePath, componentId: component.id });
            absolutePathByFile.set(relativePath, absolutePath);
        }
    }
    files.sort((left, right) => compareText(left.path, right.path));
    const componentIdByFile = new Map(files.map((file) => [file.path, file.componentId]));

    const dependencyKeys = new Map<string, BrowserArchitectureDependency>();
    for (const file of files) {
        const absolutePath = absolutePathByFile.get(file.path);
        if (absolutePath === undefined) continue;
        const sourceText = await readFile(absolutePath, "utf8");
        for (const specifier of extractModuleSpecifiers(sourceText, file.path)) {
            if (!isRelativeSpecifier(specifier)) continue;
            const target = resolveRelativeImport(file.path, specifier, absolutePathByFile);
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

    return {
        ...(rules.state === "loaded" ? {} : { ruleStatus: rules.state }),
        components: components.map(({ component }) => component),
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
 * `fromFile` 与 `toFile` 是扫描范围内的仓库相对 POSIX 路径。请求只读取导入方文件，
 * 按源码顺序查找第一处解析到 `toFile` 的相对说明符；目标文件只用于解析、存在性与
 * 工作区路径校验。读取前按真实路径重新验证两个文件都在工作区扫描范围内，指向
 * 工作区外部的符号链接不会被读取。
 *
 * @param workspaceRoot - 服务端解析后的工作区绝对路径。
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
    const from = await resolveScannedSourceFile(workspaceRoot, fromFile);
    if (!from.ok) return from;
    const to = await resolveScannedSourceFile(workspaceRoot, toFile);
    if (!to.ok) return to;

    let sourceText: string;
    try {
        sourceText = await readFile(from.path, "utf8");
    } catch (error) {
        if (isMissingDirectory(error)) return { ok: false, error: "reference_not_found" };
        throw error;
    }

    const referenceStart = await findReferenceStart(workspaceRoot, fromFile, sourceText, toFile);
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
export function createBrowserArchitectureRoutes(workspaceRoot: string): Hono {
    return new Hono()
        .get("/api/project/architecture", async (context) => {
            try {
                const graph = await scanWorkspaceArchitecture(workspaceRoot);
                return context.json(graph satisfies BrowserArchitectureGraph);
            } catch {
                return context.json({ error: "architecture_unavailable" }, 503);
            }
        })
        .get("/api/project/architecture/reference", async (context) => {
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
}

async function findReferenceStart(
    workspaceRoot: string,
    fromFile: string,
    sourceText: string,
    toFile: string,
): Promise<number | undefined> {
    for (const reference of extractModuleReferences(sourceText, fromFile)) {
        if (!isRelativeSpecifier(reference.specifier)) continue;
        const target = await resolveExistingImport(workspaceRoot, fromFile, reference.specifier);
        if (target === toFile) return reference.start;
    }
    return undefined;
}

async function resolveExistingImport(
    workspaceRoot: string,
    fromFile: string,
    specifier: string,
): Promise<string | undefined> {
    for (const candidate of relativeImportCandidates(fromFile, specifier)) {
        let candidateStat;
        try {
            candidateStat = await lstat(path.join(workspaceRoot, candidate));
        } catch (error) {
            if (isMissingDirectory(error)) continue;
            throw error;
        }
        if (candidateStat.isFile()) return candidate;
    }
    return undefined;
}

async function resolveScannedSourceFile(
    workspaceRoot: string,
    filePath: string,
): Promise<ResolvedSourceFile> {
    if (!isScannedSourcePath(filePath)) {
        return { ok: false, error: "reference_unavailable" };
    }

    const absolutePath = path.resolve(workspaceRoot, filePath);
    let realRoot: string;
    let realFile: string;
    try {
        realRoot = await realpath(workspaceRoot);
        realFile = await realpath(absolutePath);
    } catch (error) {
        if (isMissingDirectory(error)) return { ok: false, error: "reference_not_found" };
        throw error;
    }

    if (!isInside(realRoot, realFile)) {
        return { ok: false, error: "reference_unavailable" };
    }
    if (!isScannedSourcePath(toPosixPath(path.relative(realRoot, realFile)))) {
        return { ok: false, error: "reference_unavailable" };
    }
    return { ok: true, path: realFile };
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
    if (segments.length < 4) return false;
    if (segments.some((segment) => segment.length === 0 || segment === "." || segment === "..")) return false;
    if (!COMPONENT_DIRECTORIES.some(({ directory }) => directory === segments[0])) return false;
    if (segments[2] !== "src") return false;
    return SOURCE_EXTENSIONS.has(path.posix.extname(filePath).toLowerCase());
}

function isInside(root: string, candidate: string): boolean {
    const relative = path.relative(root, candidate);
    return relative.length > 0 && !relative.startsWith("..") && !path.isAbsolute(relative);
}

async function discoverComponents(workspaceRoot: string): Promise<DiscoveredComponent[]> {
    const components: DiscoveredComponent[] = [];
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
            const sourceRoot = path.join(workspaceRoot, directory, entry.name, "src");
            const sourceStat = await stat(sourceRoot).catch((error: unknown) => {
                if (isMissingDirectory(error)) return undefined;
                throw error;
            });
            if (sourceStat?.isDirectory() !== true) continue;
            components.push({
                component: {
                    id: `${directory}/${entry.name}`,
                    name: entry.name,
                    kind,
                },
                sourceRoot,
            });
        }
    }
    return components.sort((left, right) => compareText(left.component.id, right.component.id));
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

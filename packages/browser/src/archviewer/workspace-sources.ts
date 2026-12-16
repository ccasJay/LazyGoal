import type { Dirent } from "node:fs";
import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import path from "node:path";

import type { BrowserArchitectureComponent } from "../../../web-contracts/src/index";

import { isCollectableScope } from "./crap-refresh";

/** ArchViewer 工作区配置文件；只从工作区根目录读取。 */
export const ARCHVIEWER_CONFIG_FILE = "archviewer.json";

/** 首版配置接受 TypeScript（含 JavaScript）与 Rust 源码根。 */
const CONFIGURED_LANGUAGES = new Set(["typescript", "rust"]);

/** 显式配置源码根支持的语言。 */
export type ArchviewerLanguage = "typescript" | "rust";

/** 无配置时约定源码根扫描的扩展名；维持 TypeScript 专用范围。 */
export const CONVENTIONAL_SOURCE_EXTENSIONS: ReadonlySet<string> = new Set([".ts", ".tsx"]);

/** 显式配置为 `typescript` 的源码根扫描的 JavaScript 与 TypeScript 扩展名。 */
export const CONFIGURED_SOURCE_EXTENSIONS: ReadonlySet<string> = new Set([
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".mjs",
    ".cjs",
]);

/** 显式配置为 `rust` 的源码根扫描的扩展名。 */
export const RUST_SOURCE_EXTENSIONS: ReadonlySet<string> = new Set([".rs"]);

const WORKSPACE_SOURCE_ROOT = "src";
const CONVENTIONAL_COMPONENT_DIRECTORIES = [
    { directory: "apps", kind: "app" },
    { directory: "packages", kind: "package" },
] as const;

/** 一个已发现的源码组件及其绝对源码根。 */
export interface DiscoveredComponent {
    /** 组件身份、显示名与采集资格。 */
    readonly component: BrowserArchitectureComponent;
    /** 源码根的绝对路径，用于枚举源文件。 */
    readonly absoluteSourceRoot: string;
    /** 当前源码根的语言，决定扫描扩展名与提取方式。 */
    readonly language: ArchviewerLanguage;
    /** 当前源码根接受的源文件扩展名，包含前导点且为小写。 */
    readonly sourceExtensions: ReadonlySet<string>;
    /** 枚举源文件时是否跳过 `node_modules` 目录；显式配置的根为 `true`。 */
    readonly skipNodeModules: boolean;
}

/** `archviewer.json` 内容无效时抛出的错误。 */
export class ArchviewerConfigError extends Error {
    /**
     * @param message - 面向页面展示的配置诊断，包含文件名与配置项位置。
     */
    constructor(message: string) {
        super(message);
        this.name = "ArchviewerConfigError";
    }
}

/** 已在项目授权内的目录遍历；缺失目录以 undefined 表示，不能跟随链接。 */
export interface ArchitectureDirectories {
    /** 枚举工作区相对目录；非目录与缺失返回 undefined。 */
    readonly list: (relativePath: string) => Promise<readonly Dirent[] | undefined>;
    /** 验证配置或约定中的源码根；不枚举其内容。 */
    readonly exists: (relativePath: string) => Promise<boolean>;
}
type ConfiguredSource = {
    readonly root: string;
    readonly language: ArchviewerLanguage;
    readonly index: number;
};

type ArchviewerConfigReadResult =
    | { readonly state: "missing" }
    | { readonly state: "invalid"; readonly message: string }
    | { readonly state: "loaded"; readonly sources: readonly ConfiguredSource[] };

/**
 * 解析当前工作区的源码根清单。
 *
 * @remarks
 * 工作区根没有 `archviewer.json` 时沿用约定：发现根 `src/`、`apps/<name>/src` 与
 * `packages/<name>/src`，并只扫描 `.ts` / `.tsx`。配置文件存在时，`sources` 是完整的
 * 扫描清单，不再自动发现；`typescript` 扫描 `.ts`、`.tsx`、`.js`、`.jsx`、`.mjs` 与
 * `.cjs`，`rust` 扫描 `.rs`，两者都跳过 `node_modules`。显式列出约定根时保留原组件
 * 身份与采集资格，其余根以工作区相对路径作为工作区组件；Rust 根始终作为工作区组件。
 * 配置结构无效、根路径不合法、重复、嵌套、不存在或经符号链接访问时抛出
 * {@link ArchviewerConfigError}，不返回部分清单。每次调用都重新读取配置文件。
 *
 * @param workspaceRoot - 服务端解析后的工作区绝对路径；调用方应先规范化为真实路径。
 * @returns 按组件身份排序的源码组件。
 * @throws 配置无效时抛出 {@link ArchviewerConfigError}；读取目录失败时抛出原始异常。
 *
 * @example
 * ```ts
 * const components = await resolveWorkspaceComponents("/path/to/workspace");
 * ```
 */
export async function resolveWorkspaceComponents(
    workspaceRoot: string,
    readConfig?: (path: string) => Promise<string | undefined>,
    directories?: ArchitectureDirectories,
): Promise<DiscoveredComponent[]> {
    const config = await readArchviewerConfig(workspaceRoot, readConfig, directories);
    if (config.state === "invalid") throw new ArchviewerConfigError(config.message);
    if (config.state === "missing") return discoverConventionalComponents(workspaceRoot, directories);
    return config.sources
        .map((source) => ({
            component: componentForConfiguredRoot(source.root, source.language),
            absoluteSourceRoot: path.join(workspaceRoot, ...source.root.split("/")),
            language: source.language,
            sourceExtensions: sourceExtensionsFor(source.language),
            skipNodeModules: true,
        }))
        .sort((left, right) => compareText(left.component.id, right.component.id));
}

async function readArchviewerConfig(workspaceRoot: string,
    readConfig?: (path: string) => Promise<string | undefined>,
    directories?: ArchitectureDirectories,
): Promise<ArchviewerConfigReadResult> {
    let text: string | undefined;
    try {
        text = readConfig === undefined ? await readFile(path.join(workspaceRoot, ARCHVIEWER_CONFIG_FILE), "utf8")
            : await readConfig(ARCHVIEWER_CONFIG_FILE);
    } catch (error) {
        if (isMissingDirectory(error)) return { state: "missing" };
        return { state: "invalid", message: `${ARCHVIEWER_CONFIG_FILE} could not be read.` };
    }

    if (text === undefined) return { state: "missing" };
    let document: unknown;
    try {
        document = JSON.parse(text);
    } catch {
        return { state: "invalid", message: `${ARCHVIEWER_CONFIG_FILE} is not valid JSON.` };
    }
    if (document === null || typeof document !== "object" || Array.isArray(document)) {
        return {
            state: "invalid",
            message: `${ARCHVIEWER_CONFIG_FILE} must be a JSON object.`,
        };
    }

    const sources = (document as { readonly sources?: unknown }).sources;
    if (!Array.isArray(sources) || sources.length === 0) {
        return {
            state: "invalid",
            message: `${ARCHVIEWER_CONFIG_FILE} · sources must be a non-empty array.`,
        };
    }

    const configured: ConfiguredSource[] = [];
    for (let index = 0; index < sources.length; index += 1) {
        const entry: unknown = sources[index];
        if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
            return invalidConfig(index, undefined, "must be an object.");
        }
        const { root, language } = entry as { readonly root?: unknown; readonly language?: unknown };
        if (typeof language !== "string" || !CONFIGURED_LANGUAGES.has(language)) {
            return invalidConfig(index, "language", 'must be "typescript" or "rust".');
        }
        if (typeof root !== "string" || !isWorkspaceRelativeRoot(root)) {
            return invalidConfig(index, "root", "must be a workspace-relative POSIX path.");
        }
        configured.push({ root, language: language as ArchviewerLanguage, index });
    }

    const overlap = findRootOverlap(configured);
    if (overlap !== undefined) return overlap;

    for (const source of configured) {
        if (directories) {
            if (!await directories.exists(source.root)) return invalidConfig(source.index, "root", "is not an available directory.");
            continue;
        }
        const absoluteRoot = path.join(workspaceRoot, ...source.root.split("/"));
        let stat;
        try {
            stat = await lstat(absoluteRoot);
        } catch (error) {
            if (isMissingDirectory(error)) {
                return invalidConfig(source.index, "root", "does not exist.");
            }
            throw error;
        }
        if (stat.isSymbolicLink() || (await realpath(absoluteRoot)) !== absoluteRoot) {
            return invalidConfig(source.index, "root", "must not traverse symbolic links.");
        }
        if (!stat.isDirectory()) {
            return invalidConfig(source.index, "root", "is not a directory.");
        }
    }

    return { state: "loaded", sources: configured };
}

function findRootOverlap(
    sources: readonly ConfiguredSource[],
): { readonly state: "invalid"; readonly message: string } | undefined {
    for (let right = 1; right < sources.length; right += 1) {
        const rightSource = sources[right];
        if (rightSource === undefined) continue;
        for (let left = 0; left < right; left += 1) {
            const leftSource = sources[left];
            if (leftSource === undefined) continue;
            if (rightSource.root === leftSource.root) {
                return {
                    state: "invalid",
                    message: `${configItem(rightSource.index, "root")} duplicates `
                        + `sources[${leftSource.index}].root.`,
                };
            }
            const nestedFirst = rightSource.root.startsWith(`${leftSource.root}/`);
            const nestedSecond = leftSource.root.startsWith(`${rightSource.root}/`);
            if (!nestedFirst && !nestedSecond) continue;
            const nested = nestedFirst ? rightSource : leftSource;
            const parent = nestedFirst ? leftSource : rightSource;
            return {
                state: "invalid",
                message: `${configItem(nested.index, "root")} is nested inside `
                    + `sources[${parent.index}].root.`,
            };
        }
    }
    return undefined;
}

function isWorkspaceRelativeRoot(root: string): boolean {
    if (root.length === 0 || root.includes("\\") || path.posix.isAbsolute(root)) return false;
    return root.split("/").every(
        (segment) => segment.length > 0 && segment !== "." && segment !== "..",
    );
}

function componentForConfiguredRoot(
    root: string,
    language: ArchviewerLanguage,
): BrowserArchitectureComponent {
    if (language === "rust") {
        return {
            id: root,
            name: root,
            kind: "workspace",
            sourceRoot: root,
            collectable: false,
        };
    }
    if (root === WORKSPACE_SOURCE_ROOT) {
        return {
            id: WORKSPACE_SOURCE_ROOT,
            name: WORKSPACE_SOURCE_ROOT,
            kind: "workspace",
            sourceRoot: WORKSPACE_SOURCE_ROOT,
            collectable: isCollectableScope(WORKSPACE_SOURCE_ROOT),
        };
    }
    for (const { directory, kind } of CONVENTIONAL_COMPONENT_DIRECTORIES) {
        const segments = root.split("/");
        if (segments.length !== 3 || segments[0] !== directory || segments[2] !== "src") continue;
        const name = segments[1] ?? "";
        if (name.length === 0) continue;
        return {
            id: `${directory}/${name}`,
            name,
            kind,
            sourceRoot: root,
            collectable: isCollectableScope(`${directory}/${name}`),
        };
    }
    return {
        id: root,
        name: root,
        kind: "workspace",
        sourceRoot: root,
        collectable: false,
    };
}

function sourceExtensionsFor(language: ArchviewerLanguage): ReadonlySet<string> {
    return language === "rust" ? RUST_SOURCE_EXTENSIONS : CONFIGURED_SOURCE_EXTENSIONS;
}

async function discoverConventionalComponents(workspaceRoot: string, directories?: ArchitectureDirectories): Promise<DiscoveredComponent[]> {
    const components: DiscoveredComponent[] = [];
    const exists = directories?.exists ?? (async (name: string) => {
        try { return (await lstat(path.join(workspaceRoot, name))).isDirectory(); }
        catch (error) { if (isMissingDirectory(error)) return false; throw error; }
    });
    const workspaceSourceRoot = path.join(workspaceRoot, WORKSPACE_SOURCE_ROOT);
    if (await exists(WORKSPACE_SOURCE_ROOT)) {
        components.push({
            component: {
                id: WORKSPACE_SOURCE_ROOT,
                name: WORKSPACE_SOURCE_ROOT,
                kind: "workspace",
                sourceRoot: WORKSPACE_SOURCE_ROOT,
                collectable: isCollectableScope(WORKSPACE_SOURCE_ROOT),
            },
            absoluteSourceRoot: workspaceSourceRoot,
            language: "typescript",
            sourceExtensions: CONVENTIONAL_SOURCE_EXTENSIONS,
            skipNodeModules: false,
        });
    }

    for (const { directory, kind } of CONVENTIONAL_COMPONENT_DIRECTORIES) {
        let entries;
        try {
            entries = directories === undefined ? await readdir(path.join(workspaceRoot, directory), { withFileTypes: true })
                : await directories.list(directory) ?? [];
        } catch (error) {
            if (isMissingDirectory(error)) continue;
            throw error;
        }
        for (const entry of entries) {
            if (!entry.isDirectory()) continue;
            const sourceRoot = `${directory}/${entry.name}/src`;
            const absoluteSourceRoot = path.join(workspaceRoot, directory, entry.name, "src");
            if (!await exists(sourceRoot)) continue;
            components.push({
                component: {
                    id: `${directory}/${entry.name}`,
                    name: entry.name,
                    kind,
                    sourceRoot,
                    collectable: isCollectableScope(`${directory}/${entry.name}`),
                },
                absoluteSourceRoot,
                language: "typescript",
                sourceExtensions: CONVENTIONAL_SOURCE_EXTENSIONS,
                skipNodeModules: false,
            });
        }
    }
    return components.sort((left, right) => compareText(left.component.id, right.component.id));
}

function invalidConfig(
    index: number,
    field: string | undefined,
    reason: string,
): { readonly state: "invalid"; readonly message: string } {
    return {
        state: "invalid",
        message: field === undefined
            ? `${configItem(index)} ${reason}`
            : `${configItem(index, field)} ${reason}`,
    };
}

function configItem(index: number, field?: string): string {
    const path = field === undefined ? `sources[${index}]` : `sources[${index}].${field}`;
    return `${ARCHVIEWER_CONFIG_FILE} · ${path}`;
}

function isMissingDirectory(error: unknown): boolean {
    return error instanceof Error
        && "code" in error
        && (error.code === "ENOENT" || error.code === "ENOTDIR");
}

function compareText(left: string, right: string): number {
    return left < right ? -1 : left > right ? 1 : 0;
}

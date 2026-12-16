import { readFile } from "node:fs/promises";
import path from "node:path";

/** 从 `Cargo.toml` 解析出的库与依赖信息。 */
export interface CargoManifest {
    /** `[package]` 表中的包名。 */
    readonly packageName?: string;
    /** `[lib]` 表中的库 crate 名。 */
    readonly libName?: string;
    /** `[lib]` 表中的入口路径，相对包目录。 */
    readonly libPath?: string;
    /** 直接依赖：源码中的 crate 标识到实际包名。 */
    readonly dependencies: ReadonlyMap<string, string>;
}

/** 一个 Rust 源码根对应的包信息与模块入口。 */
export interface RustPackageInfo {
    /** 源码根的仓库相对 POSIX 路径。 */
    readonly sourceRoot: string;
    /** 找到的清单路径，仓库相对 POSIX；没有清单时省略。 */
    readonly manifestPath?: string;
    /** 同包内的库 crate 名；没有明确库入口时省略。 */
    readonly libraryName?: string;
    /** 库 crate 入口文件的仓库相对路径；入口不在索引范围时省略。 */
    readonly libraryEntry?: string;
    /** 模块树入口：库入口与约定 `main.rs`，均已确认在索引范围内。 */
    readonly entryFiles: ReadonlySet<string>;
    /** 直接依赖：源码中的 crate 标识到实际包名。 */
    readonly dependencies: ReadonlyMap<string, string>;
}

/**
 * 解析 `Cargo.toml` 中与源码关系相关的字段。
 *
 * @remarks
 * 只读取 `[package]` 的 `name`、`[lib]` 的 `name` / `path`，以及
 * `[dependencies]` 与 `[dependencies.<alias>]` 的直接依赖。内联依赖表中的
 * `package = "…"` 用作实际包名，因此 `wire = { package = "serde" }` 映射为
 * `wire → serde`。注释与不相关字段被忽略；不处理 workspace 继承、目标平台条件
 * 与传递依赖。
 *
 * @param text - `Cargo.toml` 内容。
 * @returns 解析出的包名、库入口与依赖映射。
 *
 * @example
 * ```ts
 * const manifest = parseCargoManifest('[lib]\nname = "demo_core"\npath = "src/entry.rs"\n');
 * ```
 */
export function parseCargoManifest(text: string): CargoManifest {
    let packageName: string | undefined;
    let libName: string | undefined;
    let libPath: string | undefined;
    const dependencies = new Map<string, string>();
    let section = "";

    for (const rawLine of text.split("\n")) {
        const line = stripTomlComment(rawLine).trim();
        if (line.length === 0) continue;
        if (line.startsWith("[") && line.endsWith("]")) {
            section = line.slice(1, -1).trim();
            continue;
        }
        const separator = line.indexOf("=");
        if (separator <= 0) continue;
        const key = unquote(line.slice(0, separator).trim());
        const value = line.slice(separator + 1).trim();

        if (section === "package" && key === "name") {
            packageName = readTomlString(value);
            continue;
        }
        if (section === "lib" && key === "name") {
            libName = readTomlString(value);
            continue;
        }
        if (section === "lib" && key === "path") {
            libPath = readTomlString(value);
            continue;
        }
        if (section === "dependencies") {
            dependencies.set(key, readInlineTablePackage(value) ?? key);
            continue;
        }
        if (section.startsWith("dependencies.")) {
            const alias = unquote(section.slice("dependencies.".length).trim());
            if (alias.length === 0) continue;
            if (!dependencies.has(alias)) dependencies.set(alias, alias);
            if (key === "package") {
                const packageNameValue = readTomlString(value);
                if (packageNameValue !== undefined) dependencies.set(alias, packageNameValue);
            }
        }
    }

    return {
        ...(packageName === undefined ? {} : { packageName }),
        ...(libName === undefined ? {} : { libName }),
        ...(libPath === undefined ? {} : { libPath }),
        dependencies,
    };
}

/**
 * 读取一个 Rust 源码根关联包的清单信息。
 *
 * @remarks
 * 从源码根目录向上查找最近的 `Cargo.toml`。库入口优先使用 `[lib] path`，
 * 否则使用包目录下的 `src/lib.rs`；入口必须是已索引文件，否则不产生库入口。
 * 约定的 `main.rs` 位于源码根下并按已索引文件加入入口集合。没有清单时，
 * 仅使用源码根下的 `lib.rs` 与 `main.rs`。库 crate 名优先取 `[lib] name`，
 * 其次取归一化后的 `[package] name`。
 *
 * @param workspaceRoot - 工作区绝对路径。
 * @param sourceRoot - Rust 源码根的仓库相对 POSIX 路径。
 * @param indexedFiles - 已索引源文件路径集合。
 * @returns 包信息与模块入口。
 * @throws 读取清单或目录失败时抛出非缺失类错误。
 *
 * @example
 * ```ts
 * const info = await readRustPackageInfo(root, "src-tauri/src", indexedFiles);
 * ```
 */
export async function readRustPackageInfo(
    workspaceRoot: string,
    sourceRoot: string,
    indexedFiles: ReadonlySet<string>,
    readConfig?: (path: string) => Promise<string | undefined>,
): Promise<RustPackageInfo> {
    const manifest = await findCargoManifest(workspaceRoot, sourceRoot, readConfig);
    const manifestData = manifest === undefined ? undefined : parseCargoManifest(manifest.text);
    const packageDirectory = manifest === undefined ? "" : directoryOf(manifest.path);

    const configuredLibPath = manifestData?.libPath;
    const libraryPath = manifest === undefined
        ? path.posix.join(sourceRoot, "lib.rs")
        : resolvePackagePath(
            packageDirectory,
            configuredLibPath === undefined ? "src/lib.rs" : configuredLibPath,
        );
    const libraryEntry = libraryPath !== undefined && indexedFiles.has(libraryPath)
        ? libraryPath
        : undefined;

    const mainEntry = path.posix.join(sourceRoot, "main.rs");
    const entryFiles = new Set<string>();
    if (libraryEntry !== undefined) entryFiles.add(libraryEntry);
    if (indexedFiles.has(mainEntry)) entryFiles.add(mainEntry);

    const libraryName = manifestData === undefined
        ? undefined
        : manifestData.libName
            ?? normalizeCrateName(manifestData.packageName ?? path.posix.basename(packageDirectory));

    return {
        sourceRoot,
        ...(manifest === undefined ? {} : { manifestPath: manifest.path }),
        ...(libraryName === undefined || libraryName.length === 0 ? {} : { libraryName }),
        ...(libraryEntry === undefined ? {} : { libraryEntry }),
        entryFiles,
        dependencies: manifestData?.dependencies ?? new Map(),
    };
}

async function findCargoManifest(
    workspaceRoot: string,
    sourceRoot: string,
    readConfig?: (path: string) => Promise<string | undefined>,
): Promise<{ readonly path: string; readonly text: string } | undefined> {
    let directory = sourceRoot;
    while (true) {
        const candidate = directory === "" ? "Cargo.toml" : `${directory}/Cargo.toml`;
        try {
            const text = readConfig === undefined ? await readFile(path.join(workspaceRoot, ...candidate.split("/")), "utf8")
                : await readConfig(candidate);
            if (text !== undefined) return { path: candidate, text };
        } catch (error) {
            if (!isMissingPath(error)) throw error;
        }
        if (directory === "") return undefined;
        const parent = directoryOf(directory);
        directory = parent === "." ? "" : parent;
    }
}

function directoryOf(filePath: string): string {
    const directory = path.posix.dirname(filePath);
    return directory === "." ? "" : directory;
}

function resolvePackagePath(packageDirectory: string, relativePath: string): string | undefined {
    if (path.posix.isAbsolute(relativePath)) return undefined;
    const resolved = path.posix.normalize(path.posix.join(packageDirectory, relativePath));
    if (resolved === "." || resolved === ".." || resolved.startsWith("../")) return undefined;
    return resolved;
}

function normalizeCrateName(name: string | undefined): string | undefined {
    return name?.replaceAll("-", "_");
}

function readTomlString(value: string): string | undefined {
    const match = /^"([^"]*)"/u.exec(value) ?? /^'([^']*)'/u.exec(value);
    return match?.[1];
}

function readInlineTablePackage(value: string): string | undefined {
    if (!value.startsWith("{")) return undefined;
    const match = /\bpackage\s*=\s*"([^"]*)"/u.exec(value)
        ?? /\bpackage\s*=\s*'([^']*)'/u.exec(value);
    return match?.[1];
}

function unquote(value: string): string {
    return value.replace(/^["']|["']$/gu, "");
}

function stripTomlComment(line: string): string {
    let quote: string | undefined;
    for (let index = 0; index < line.length; index += 1) {
        const char = line[index];
        if (quote !== undefined) {
            if (char === quote) quote = undefined;
            continue;
        }
        if (char === '"' || char === "'") {
            quote = char;
            continue;
        }
        if (char === "#") return line.slice(0, index);
    }
    return line;
}

function isMissingPath(error: unknown): boolean {
    return error instanceof Error
        && "code" in error
        && (error.code === "ENOENT" || error.code === "ENOTDIR");
}

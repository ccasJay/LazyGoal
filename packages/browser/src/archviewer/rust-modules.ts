import path from "node:path";

import { extractRustModuleDeclarations } from "./rust-source";

/** 一个 `mod name;` 声明可解析到的模块文件。 */
export type RustModuleResolution =
    | { readonly ok: true; readonly file: string }
    | { readonly ok: false; readonly reason: "missing" | "ambiguous" };

/** 模块树中的一条 `mod` 声明边。 */
export interface RustModuleEdge {
    /** 声明方源文件的仓库相对 POSIX 路径。 */
    readonly from: string;
    /** 被声明模块的源文件仓库相对 POSIX 路径。 */
    readonly to: string;
    /** `mod` 关键字在声明方源文件中的起始偏移。 */
    readonly declarationStart: number;
}

/** 模块树中的一个模块。 */
export interface RustModuleRecord {
    /** 所属 crate 的入口文件：`lib.rs` 或 `main.rs`。 */
    readonly crateEntry: string;
    /** 从 crate 根出发的逻辑模块路径；crate 根为空数组。 */
    readonly modulePath: readonly string[];
    /** 模块对应的源文件仓库相对 POSIX 路径。 */
    readonly file: string;
    /** 声明该模块的源文件与 `mod` 起始偏移；crate 根省略。 */
    readonly declaration?: { readonly file: string; readonly start: number };
}

/** 一次 Rust 根扫描得到的模块树。 */
export interface RustModuleTree {
    /** crate 根与所有可达模块。 */
    readonly records: readonly RustModuleRecord[];
    /** 可达的 `mod` 声明边，同一文件对只保留一次。 */
    readonly edges: readonly RustModuleEdge[];
}

/** 构建模块树所需的工作区索引与读取接口。 */
export interface RustModuleTreeOptions {
    /** 每个 Rust 源码根及其模块入口文件；入口均已由包信息确认。 */
    readonly roots: readonly RustModuleRoot[];
    /** 已索引源文件的仓库相对 POSIX 路径集合。 */
    readonly indexedFiles: ReadonlySet<string>;
    /** 按仓库相对路径读取源码；只对已索引文件调用。 */
    readonly readSource: (filePath: string) => Promise<string>;
}

/** 一个 Rust 源码根及其模块入口文件。 */
export interface RustModuleRoot {
    /** 源码根的仓库相对 POSIX 路径。 */
    readonly root: string;
    /** 模块树入口：库入口与约定 `main.rs`。 */
    readonly entryFiles: readonly string[];
}

/**
 * 解析一条 `mod name;` 声明指向的模块文件。
 *
 * @remarks
 * 按 Rust 默认规则确定搜索目录：入口文件与 `mod.rs` 使用所在目录，其余文件
 * 使用 `<文件名去扩展名>/` 子目录。入口集合由包信息提供，因此自定义库入口
 * （例如 `entry.rs`）能解析同级模块。候选为 `<name>.rs` 与 `<name>/mod.rs`；
 * 两者都存在时视为歧义，都不存在时视为缺失。只有已索引的候选才会被命中，
 * 因此显式 Rust 根范围外的文件不会被连接。
 *
 * @param declaredBy - 声明方源文件的仓库相对 POSIX 路径。
 * @param name - `mod` 后的模块名。
 * @param indexedFiles - 已索引源文件路径集合。
 * @param entryFiles - 模块树入口文件集合；入口文件在同级目录查找子模块。
 * @returns 唯一命中文件，或缺失/歧义原因。
 *
 * @example
 * ```ts
 * const result = resolveRustModuleFile(
 *   "src-tauri/src/lib.rs",
 *   "commands",
 *   new Set(["src-tauri/src/commands.rs"]),
 *   new Set(["src-tauri/src/lib.rs"]),
 * );
 * ```
 */
export function resolveRustModuleFile(
    declaredBy: string,
    name: string,
    indexedFiles: ReadonlySet<string>,
    entryFiles: ReadonlySet<string>,
): RustModuleResolution {
    const directory = path.posix.dirname(declaredBy);
    const base = path.posix.basename(declaredBy);
    const isEntry = entryFiles.has(declaredBy)
        || base === "mod.rs"
        || base === "lib.rs"
        || base === "main.rs";
    const searchDirectory = isEntry
        ? directory
        : path.posix.join(directory, base.slice(0, -".rs".length));
    const fileCandidate = path.posix.join(searchDirectory, `${name}.rs`);
    const directoryCandidate = path.posix.join(searchDirectory, name, "mod.rs");
    const fileExists = indexedFiles.has(fileCandidate);
    const directoryExists = indexedFiles.has(directoryCandidate);

    if (fileExists && directoryExists) return { ok: false, reason: "ambiguous" };
    if (fileExists) return { ok: true, file: fileCandidate };
    if (directoryExists) return { ok: true, file: directoryCandidate };
    return { ok: false, reason: "missing" };
}

/**
 * 从一个显式 Rust 根构建模块树。
 *
 * @remarks
 * 每个根分别从其入口文件出发（库入口与约定 `main.rs`），沿文件级 `mod name;`
 * 声明遍历；库与二进制入口同时存在时产生独立的 crate 上下文。歧义、缺失或不在
 * 索引范围的目标不会产生边，也不再向下遍历。内联模块与 `#[path]` 属性不参与
 * 解析。每个可达文件按 crate 与逻辑路径记录一次，供后续路径解析使用。
 *
 * @param options - Rust 根、已索引文件集合与源码读取接口。
 * @returns 模块记录与去重后的声明边。
 * @throws 读取已索引源文件失败时抛出异常。
 *
 * @example
 * ```ts
 * const tree = await buildRustModuleTree({
 *   rustRoots: ["src-tauri/src"],
 *   indexedFiles: new Set(["src-tauri/src/lib.rs"]),
 *   readSource: (file) => readFile(join(root, file), "utf8"),
 * });
 * ```
 */
export async function buildRustModuleTree(
    options: RustModuleTreeOptions,
): Promise<RustModuleTree> {
    const records: RustModuleRecord[] = [];
    const edges: RustModuleEdge[] = [];
    const visited = new Set<string>();
    const edgeKeys = new Set<string>();
    const entryFiles = new Set<string>();
    for (const { entryFiles: rootEntries } of options.roots) {
        for (const entry of rootEntries) entryFiles.add(entry);
    }

    for (const { entryFiles: rootEntries } of options.roots) {
        for (const entry of new Set(rootEntries)) {
            if (!options.indexedFiles.has(entry)) continue;
            await visitModule(entry, [], entry, undefined);
        }
    }

    return { records, edges };

    async function visitModule(
        file: string,
        modulePath: readonly string[],
        crateEntry: string,
        declaration: RustModuleRecord["declaration"],
    ): Promise<void> {
        const visitKey = `${crateEntry}\u0000${modulePath.join("::")}`;
        if (visited.has(visitKey)) return;
        visited.add(visitKey);
        records.push({
            crateEntry,
            modulePath,
            file,
            ...(declaration === undefined ? {} : { declaration }),
        });

        const sourceText = await options.readSource(file);
        for (const moduleDeclaration of extractRustModuleDeclarations(sourceText)) {
            const resolution = resolveRustModuleFile(
                file,
                moduleDeclaration.name,
                options.indexedFiles,
                entryFiles,
            );
            if (!resolution.ok) continue;
            const edgeKey = `${file}\u0000${resolution.file}`;
            if (!edgeKeys.has(edgeKey)) {
                edgeKeys.add(edgeKey);
                edges.push({
                    from: file,
                    to: resolution.file,
                    declarationStart: moduleDeclaration.start,
                });
            }
            await visitModule(
                resolution.file,
                [...modulePath, moduleDeclaration.name],
                crateEntry,
                { file, start: moduleDeclaration.start },
            );
        }
    }
}

/** Rust `use` 路径解析所需的模块上下文。 */
export interface RustModuleContext {
    /** 所属 crate 的入口文件：`lib.rs` 或 `main.rs`。 */
    readonly crateEntry: string;
    /** 当前模块从 crate 根出发的逻辑路径；crate 根为空数组。 */
    readonly modulePath: readonly string[];
}

/**
 * 按 crate 入口索引模块的逻辑路径到源文件。
 *
 * @remarks
 * 键是 `::` 连接后的完整逻辑路径，crate 根的键为空字符串。同名模块只要逻辑
 * 路径不同就保持为不同条目。
 *
 * @param records - 模块树记录。
 * @returns crate 入口到“逻辑路径 → 源文件”的映射。
 *
 * @example
 * ```ts
 * const modules = indexRustModules(tree.records);
 * modules.get("src-tauri/src/lib.rs")?.get("commands");
 * ```
 */
export function indexRustModules(
    records: readonly RustModuleRecord[],
): ReadonlyMap<string, ReadonlyMap<string, string>> {
    const modulesByCrate = new Map<string, Map<string, string>>();
    for (const record of records) {
        let modules = modulesByCrate.get(record.crateEntry);
        if (modules === undefined) {
            modules = new Map();
            modulesByCrate.set(record.crateEntry, modules);
        }
        modules.set(record.modulePath.join("::"), record.file);
    }
    return modulesByCrate;
}

/** 同一包内库 crate 的名称与入口文件。 */
export interface RustLibraryCrate {
    /** 库 crate 名，例如 `demo_core`。 */
    readonly name: string;
    /** 库入口文件的仓库相对 POSIX 路径。 */
    readonly entry: string;
}

/**
 * 按 `crate`、`self`、`super` 或同包库名解析一条 `use` 路径。
 *
 * @remarks
 * 关键字路径优先；首段等于 `library.name` 时从库入口 crate 根开始解析，用于
 * 二进制或测试代码引用同包库。`super` 可以重复。先按完整路径查找模块，未命中时
 * 去掉末段再查找，因此末段可以是模块成员。外部 crate、超出 crate 根的 `super`
 * 与未知路径返回 `undefined`。调用方负责忽略自引用并合并同一文件在多个 crate
 * 上下文中的结果。
 *
 * @param path - 展开后的路径段，例如 `["crate", "config", "Config"]`。
 * @param context - 当前文件所属的 crate 与逻辑模块路径。
 * @param modulesByCrate - `indexRustModules` 的结果。
 * @param library - 同包库 crate 信息；省略时不解析库名路径。
 * @returns 解析到的模块文件；无法解析时返回 `undefined`。
 *
 * @example
 * ```ts
 * const target = resolveRustUsePath(
 *   ["demo_core", "run"],
 *   { crateEntry: "src/main.rs", modulePath: [] },
 *   indexRustModules(tree.records),
 *   { name: "demo_core", entry: "src/entry.rs" },
 * );
 * ```
 */
export function resolveRustUsePath(
    path: readonly string[],
    context: RustModuleContext,
    modulesByCrate: ReadonlyMap<string, ReadonlyMap<string, string>>,
    library?: RustLibraryCrate,
): string | undefined {
    const first = path[0];
    let crateEntry = context.crateEntry;
    let base: readonly string[];
    let rest: readonly string[];
    if (first === "crate") {
        base = [];
        rest = path.slice(1);
    } else if (first === "self") {
        base = context.modulePath;
        rest = path.slice(1);
    } else if (first === "super") {
        let levelCount = 0;
        while (path[levelCount] === "super") levelCount += 1;
        if (context.modulePath.length < levelCount) return undefined;
        base = context.modulePath.slice(0, context.modulePath.length - levelCount);
        rest = path.slice(levelCount);
    } else if (library !== undefined && first === library.name) {
        crateEntry = library.entry;
        base = [];
        rest = path.slice(1);
    } else {
        return undefined;
    }

    const modules = modulesByCrate.get(crateEntry);
    if (modules === undefined) return undefined;

    const fullPath = [...base, ...rest];
    const direct = modules.get(fullPath.join("::"));
    if (direct !== undefined) return direct;
    if (fullPath.length === 0) return undefined;
    return modules.get(fullPath.slice(0, -1).join("::"));
}

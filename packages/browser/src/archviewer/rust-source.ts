/**
 * 从 Rust 源码提取 `#[tauri::command]` 注解的函数名。
 *
 * @remarks
 * 只做词法扫描：先把注释与字符串替换为等长空白，再匹配命令注解及其后的函数名。
 * 支持 `#[tauri::command]` 与带参数的 `#[tauri::command(...)]`，以及常见的
 * `pub`、`pub(...)`、`async`、`unsafe` 与 `extern "..."` 前缀。注释和字符串中的
 * 注解不会产生声明；同一声明在源码中出现两次时按两次记录，供调用方判定歧义。
 *
 * @param sourceText - Rust 源文件内容。
 * @returns 按源码顺序出现的命令名；没有注解函数时返回空数组。
 *
 * @example
 * ```ts
 * const commands = extractTauriCommandNames(
 *   "#[tauri::command]\npub async fn read_text() {}",
 * );
 * // ["read_text"]
 * ```
 */
export function extractTauriCommandNames(sourceText: string): readonly string[] {
    const masked = maskRustNonCode(sourceText);
    const names: string[] = [];
    for (const match of masked.matchAll(COMMAND_ATTRIBUTE)) {
        const headerStart = (match.index ?? 0) + match[0].length;
        const header = FUNCTION_HEADER.exec(masked.slice(headerStart));
        const name = header?.[1];
        if (name !== undefined) names.push(name);
    }
    return names;
}

/** 一个文件级 `mod` 声明及其在源码中的位置。 */
export interface RustModuleDeclaration {
    /** 声明的模块名。 */
    readonly name: string;
    /** `mod` 关键字在源文件中的起始偏移。 */
    readonly start: number;
}

/**
 * 从 Rust 源码提取文件级 `mod name;` 声明。
 *
 * @remarks
 * 与命令提取共用同一套词法屏蔽：注释、字符串、原始字符串与字符字面量中的
 * `mod` 不产生声明。只识别以分号结束的文件级模块声明，内联模块
 * `mod name { … }` 不在此列。
 *
 * @param sourceText - Rust 源文件内容。
 * @returns 按源码顺序排列的模块声明。
 *
 * @example
 * ```ts
 * const declarations = extractRustModuleDeclarations("pub mod commands;\n");
 * // [{ name: "commands", start: 4 }]
 * ```
 */
export function extractRustModuleDeclarations(sourceText: string): readonly RustModuleDeclaration[] {
    const masked = maskRustNonCode(sourceText);
    const declarations: RustModuleDeclaration[] = [];
    for (const match of masked.matchAll(MOD_DECLARATION)) {
        const name = match[1];
        const start = match.index;
        if (name === undefined || start === undefined) continue;
        declarations.push({ name, start });
    }
    return declarations;
}

/** 一个文件级 `use` 声明展开后的一条路径及其源码位置。 */
export interface RustUseDeclaration {
    /** 路径段，例如 `["crate", "config", "Config"]`；花括号分组已展开。 */
    readonly path: readonly string[];
    /** 本地绑定名：`as` 别名，或路径末段（`self` 取上一段）。 */
    readonly localName?: string;
    /** `use` 关键字在源文件中的起始偏移。 */
    readonly start: number;
}

/** 一个文件级公开函数声明。 */
export interface RustPublicFunction {
    /** 函数名。 */
    readonly name: string;
    /** `pub` 关键字在源文件中的起始偏移。 */
    readonly start: number;
}

/** 一个带 trait 路径的 `impl Trait for Type` 声明。 */
export interface RustTraitImplementation {
    /** trait 路径段，例如 `["crate", "store", "Store"]`。 */
    readonly path: readonly string[];
    /** trait 名称，即路径末段。 */
    readonly traitName: string;
    /** `impl` 关键字在源文件中的起始偏移。 */
    readonly start: number;
}

/**
 * 从 Rust 源码提取文件级 `use` 声明并展开花括号分组。
 *
 * @remarks
 * 与命令和模块提取共用同一套词法屏蔽：注释、字符串、原始字符串与字符字面量中的
 * `use` 不产生声明。支持直接路径、`as` 别名与常见花括号分组；通配导入 `*` 与
 * 前导全局路径 `::` 不产生结果。每条展开路径保留所属 `use` 关键字的起始偏移与
 * 本地绑定名，花括号中的多项共享同一位置。
 *
 * @param sourceText - Rust 源文件内容。
 * @returns 按源码顺序排列的展开路径。
 *
 * @example
 * ```ts
 * const uses = extractRustUseDeclarations("use crate::{config::Config, io::read as r};\n");
 * // [{ path: ["crate", "config", "Config"], localName: "Config", start: 0 }, …]
 * ```
 */
export function extractRustUseDeclarations(sourceText: string): readonly RustUseDeclaration[] {
    const masked = maskRustNonCode(sourceText);
    const declarations: RustUseDeclaration[] = [];
    for (const match of masked.matchAll(USE_STATEMENT)) {
        const start = match.index;
        const statement = match[1];
        if (start === undefined || statement === undefined) continue;
        for (const parsed of parseUseTree(statement)) {
            const localName = parsed.alias ?? localNameOf(parsed.path);
            declarations.push({
                path: parsed.path,
                ...(localName === undefined ? {} : { localName }),
                start,
            });
        }
    }
    return declarations;
}

/**
 * 从 Rust 源码提取文件级公开函数。
 *
 * @remarks
 * 只接受无限制可见性 `pub` 后的 `fn`，支持 `async`、`unsafe`、`const` 与
 * `extern "…"` 修饰；`pub(crate)`、`pub(super)` 与私有函数不产生结果。注释与
 * 字符串中的同名文本被词法屏蔽。
 *
 * @param sourceText - Rust 源文件内容。
 * @returns 按源码顺序排列的公开函数。
 *
 * @example
 * ```ts
 * const functions = extractRustPublicFunctions("pub async fn open() {}");
 * // [{ name: "open", start: 0 }]
 * ```
 */
export function extractRustPublicFunctions(sourceText: string): readonly RustPublicFunction[] {
    const masked = maskRustNonCode(sourceText);
    const functions: RustPublicFunction[] = [];
    for (const match of masked.matchAll(PUBLIC_FUNCTION)) {
        const name = match[1];
        const start = match.index;
        if (name === undefined || start === undefined) continue;
        functions.push({ name, start });
    }
    return functions;
}

/**
 * 从 Rust 源码提取 trait 声明名。
 *
 * @remarks
 * 接受可选的 `pub`、`unsafe` 与 `auto` 前缀；注释与字符串中的文本被屏蔽。
 * 只返回名称，不包含位置。
 *
 * @param sourceText - Rust 源文件内容。
 * @returns 按源码顺序排列的 trait 名。
 *
 * @example
 * ```ts
 * const traits = extractRustTraitNames("pub trait Store {}\n");
 * // ["Store"]
 * ```
 */
export function extractRustTraitNames(sourceText: string): readonly string[] {
    const masked = maskRustNonCode(sourceText);
    const names: string[] = [];
    for (const match of masked.matchAll(TRAIT_DECLARATION)) {
        const name = match[1];
        if (name !== undefined) names.push(name);
    }
    return names;
}

/**
 * 从 Rust 源码提取 `impl Trait for Type` 声明。
 *
 * @remarks
 * 只返回带 `for` 的 trait 实现；内联 `impl Type {}` 不产生结果。支持简单的
 * 前置泛型参数、trait 路径与 trait 泛型参数；注释与字符串中的文本被屏蔽。
 *
 * @param sourceText - Rust 源文件内容。
 * @returns 按源码顺序排列的实现声明。
 *
 * @example
 * ```ts
 * const impls = extractRustTraitImplementations("impl crate::store::Store for Disk {}\n");
 * // [{ path: ["crate", "store", "Store"], traitName: "Store", start: 0 }]
 * ```
 */
export function extractRustTraitImplementations(
    sourceText: string,
): readonly RustTraitImplementation[] {
    const masked = maskRustNonCode(sourceText);
    const implementations: RustTraitImplementation[] = [];
    for (const match of masked.matchAll(TRAIT_IMPLEMENTATION)) {
        const rawPath = match[1];
        const start = match.index;
        if (rawPath === undefined || start === undefined) continue;
        const path = rawPath
            .split("::")
            .map((segment) => segment.trim())
            .filter((segment) => segment.length > 0);
        const traitName = path[path.length - 1];
        if (traitName === undefined) continue;
        implementations.push({ path, traitName, start });
    }
    return implementations;
}

/** 推导 `use` 路径的本地绑定名；`self` 表示父模块自身。 */
function localNameOf(path: readonly string[]): string | undefined {
    const last = path[path.length - 1];
    if (last === "self") return path[path.length - 2];
    return last;
}

type RustUseToken =
    | { readonly kind: "identifier"; readonly value: string }
    | { readonly kind: "path" }
    | { readonly kind: "groupStart" }
    | { readonly kind: "groupEnd" }
    | { readonly kind: "comma" }
    | { readonly kind: "as" }
    | { readonly kind: "star" };

/** 把 `use` 语句内容拆成路径、分隔符、分组与别名关键字。 */
function tokenizeUseTree(text: string): RustUseToken[] {
    const tokens: RustUseToken[] = [];
    let index = 0;
    while (index < text.length) {
        const char = text[index];
        if (char === " " || char === "\t" || char === "\n" || char === "\r") {
            index += 1;
            continue;
        }
        if (char === ":" && text[index + 1] === ":") {
            tokens.push({ kind: "path" });
            index += 2;
            continue;
        }
        if (char === "{") {
            tokens.push({ kind: "groupStart" });
            index += 1;
            continue;
        }
        if (char === "}") {
            tokens.push({ kind: "groupEnd" });
            index += 1;
            continue;
        }
        if (char === ",") {
            tokens.push({ kind: "comma" });
            index += 1;
            continue;
        }
        if (char === "*") {
            tokens.push({ kind: "star" });
            index += 1;
            continue;
        }
        const identifier = /^(?:r#)?([A-Za-z_][A-Za-z0-9_]*)/u.exec(text.slice(index));
        const value = identifier?.[1];
        if (identifier !== null && value !== undefined) {
            tokens.push(value === "as" ? { kind: "as" } : { kind: "identifier", value });
            index += identifier[0].length;
            continue;
        }
        index += 1;
    }
    return tokens;
}

type RustUsePath = {
    readonly path: readonly string[];
    readonly alias?: string;
};

/** 展开一条 use tree；通配导入与无法识别的分支返回空数组。 */
function parseUseTree(text: string): readonly RustUsePath[] {
    const tokens = tokenizeUseTree(text);
    let index = 0;

    function parseGroup(prefix: readonly string[]): RustUsePath[] {
        const paths: RustUsePath[] = [];
        while (index < tokens.length && tokens[index]?.kind !== "groupEnd") {
            if (tokens[index]?.kind === "comma") {
                index += 1;
                continue;
            }
            const before = index;
            paths.push(...parsePath(prefix));
            if (index === before) index += 1;
        }
        if (tokens[index]?.kind === "groupEnd") index += 1;
        return paths;
    }

    function parsePath(prefix: readonly string[]): RustUsePath[] {
        if (tokens[index]?.kind === "groupStart") {
            index += 1;
            return parseGroup(prefix);
        }
        const segments: string[] = [];
        while (index < tokens.length) {
            const token = tokens[index];
            if (token?.kind === "star") {
                index += 1;
                return [];
            }
            if (token?.kind !== "identifier") break;
            index += 1;
            segments.push(token.value);
            const next = tokens[index];
            if (next?.kind === "as") {
                index += 1;
                const aliasToken = tokens[index];
                const alias = aliasToken?.kind === "identifier" ? aliasToken.value : undefined;
                if (alias !== undefined) index += 1;
                return [{
                    path: prefix.concat(segments),
                    ...(alias === undefined ? {} : { alias }),
                }];
            }
            if (next?.kind !== "path") break;
            index += 1;
            const afterSeparator = tokens[index];
            if (afterSeparator?.kind === "groupStart") {
                index += 1;
                return parseGroup(prefix.concat(segments));
            }
            if (afterSeparator?.kind === "star") {
                index += 1;
                return [];
            }
        }
        return segments.length === 0 ? [] : [{ path: prefix.concat(segments) }];
    }

    return parsePath([]);
}

const COMMAND_ATTRIBUTE = /#\[\s*tauri\s*::\s*command\b[^\]]*\]/gu;
const MOD_DECLARATION = /\bmod\s+([A-Za-z_][A-Za-z0-9_]*)\s*;/gu;
const USE_STATEMENT = /\buse\b([^;]*);/gu;
const PUBLIC_FUNCTION = /\bpub\s+(?:(?:async|unsafe|const)\s+)*(?:extern\s+"[^"]*"\s+)?fn\s+([A-Za-z_][A-Za-z0-9_]*)/gu;
const TRAIT_DECLARATION = /\b(?:unsafe\s+)?(?:auto\s+)?trait\s+([A-Za-z_][A-Za-z0-9_]*)/gu;
const TRAIT_IMPLEMENTATION = /\bimpl\b\s*(?:<[^>]*>\s*)?([A-Za-z_][A-Za-z0-9_]*(?:\s*::\s*[A-Za-z_][A-Za-z0-9_]*)*)\s*(?:<[^>]*>)?\s+for\s+/gu;
const FUNCTION_HEADER = /^\s*(?:#\[[^\]]*\]\s*)*(?:pub\s*(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?(?:extern\s+"[^"]*"\s+)?fn\s+([A-Za-z_][A-Za-z0-9_]*)/u;
const RAW_STRING_OPENER = /^(?:b|c)?r(#*)"/u;
const CHAR_LITERAL = /^'(?:\\.|[^\\'\n])'/u;

/**
 * 把注释、字符串与原始字符串替换为等长空白，保留换行以维持行号对应关系。
 */
function maskRustNonCode(sourceText: string): string {
    let masked = "";
    let index = 0;
    while (index < sourceText.length) {
        const char = sourceText[index];
        const next = sourceText[index + 1];

        if (char === "/" && next === "/") {
            while (index < sourceText.length && sourceText[index] !== "\n") {
                masked += " ";
                index += 1;
            }
            continue;
        }

        if (char === "/" && next === "*") {
            let depth = 1;
            masked += "  ";
            index += 2;
            while (index < sourceText.length && depth > 0) {
                if (sourceText[index] === "/" && sourceText[index + 1] === "*") {
                    depth += 1;
                    masked += "  ";
                    index += 2;
                    continue;
                }
                if (sourceText[index] === "*" && sourceText[index + 1] === "/") {
                    depth -= 1;
                    masked += "  ";
                    index += 2;
                    continue;
                }
                masked += sourceText[index] === "\n" ? "\n" : " ";
                index += 1;
            }
            continue;
        }

        if (char === "r" || char === "b" || char === "c") {
            const opener = RAW_STRING_OPENER.exec(sourceText.slice(index));
            const previous = index === 0 ? "" : sourceText[index - 1] ?? "";
            if (opener !== null && !isIdentifierPart(previous)) {
                const closing = `"${opener[1] ?? ""}`;
                const contentStart = index + opener[0].length;
                const closingIndex = sourceText.indexOf(closing, contentStart);
                const stop = closingIndex === -1 ? sourceText.length : closingIndex + closing.length;
                for (; index < stop; index += 1) {
                    masked += sourceText[index] === "\n" ? "\n" : " ";
                }
                continue;
            }
        }

        if (char === "'") {
            const charLiteral = CHAR_LITERAL.exec(sourceText.slice(index));
            const length = charLiteral?.[0].length;
            if (length !== undefined) {
                for (let offset = 0; offset < length; offset += 1) masked += " ";
                index += length;
                continue;
            }
        }

        if (char === '"') {
            masked += " ";
            index += 1;
            while (index < sourceText.length) {
                if (sourceText[index] === "\\") {
                    masked += "  ";
                    index += 2;
                    continue;
                }
                if (sourceText[index] === '"') {
                    masked += " ";
                    index += 1;
                    break;
                }
                masked += sourceText[index] === "\n" ? "\n" : " ";
                index += 1;
            }
            continue;
        }

        masked += char;
        index += 1;
    }
    return masked;
}

function isIdentifierPart(char: string): boolean {
    return char.length > 0 && /[A-Za-z0-9_]/u.test(char);
}

/**
 * 源码中的模块引用及其模块路径字面量位置。
 *
 * @remarks
 * `start` 是模块路径字符串字面量本身的源码偏移，而不是整个导入或导出声明的起始。
 *
 * @example
 * ```ts
 * const reference: ModuleReference = { specifier: "./local", start: 42 };
 * ```
 */
export interface ModuleReference {
    /** 模块说明符文本。 */
    readonly specifier: string;
    /** 模块路径字面量在源文件中的起始偏移。 */
    readonly start: number;
}

/**
 * 从 TypeScript / TSX 源码 AST 提取模块引用及其模块路径位置。
 *
 * @remarks
 * 与 `extractModuleSpecifiers` 共用同一遍历；结果按模块路径字面量的源码位置排序并
 * 去重，因此同一说明符只保留首次出现。
 *
 * @param sourceText - 待解析的源文件内容。
 * @param relativePath - 源文件相对仓库根的 POSIX 路径；决定是否启用 JSX 并出现在解析错误中。
 * @returns 按首次出现顺序去重的模块引用。
 * @throws 源文件无法按 TypeScript / TSX 解析时抛出包含相对路径与解析器消息的 Error。
 *
 * @example
 * ```ts
 * const references = extractModuleReferences(source, "packages/example/src/index.ts");
 * ```
 */
export function extractModuleReferences(sourceText: string, relativePath: string): ModuleReference[];

/**
 * 从 TypeScript / TSX 源码 AST 提取模块说明符。
 *
 * @remarks
 * 覆盖静态与侧效导入、类型导入与导出、字面量动态 `import()`、字面量 `require()`
 * 与 `import x = require("…")`；结果按源码首次出现顺序去重。注释、字符串、模板、
 * 正则与 `import.meta` 不产生引用。
 *
 * @param sourceText - 待解析的源文件内容。
 * @param relativePath - 源文件相对仓库根的 POSIX 路径；决定是否启用 JSX 并出现在解析错误中。
 * @returns 按首次出现顺序去重的模块说明符。
 * @throws 源文件无法按 TypeScript / TSX 解析时抛出包含相对路径与解析器消息的 Error。
 *
 * @example
 * ```ts
 * const specifiers = extractModuleSpecifiers(source, "packages/example/src/index.ts");
 * ```
 */
export function extractModuleSpecifiers(sourceText: string, relativePath: string): string[];

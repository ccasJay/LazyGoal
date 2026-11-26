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

/** 一处 Tauri `invoke` 调用及其调用位置。 */
export interface TauriInvocation {
    /** 字符串字面量命令名。 */
    readonly command: string;
    /** 调用表达式在源文件中的起始偏移。 */
    readonly start: number;
}

/** 一次解析得到的模块引用与 Tauri 调用。 */
export interface ModuleAnalysis {
    /** 按源码首次出现顺序去重的模块引用。 */
    readonly references: readonly ModuleReference[];
    /** 按源码顺序排列的 Tauri `invoke` 调用。 */
    readonly tauriInvocations: readonly TauriInvocation[];
}

/**
 * 从 JavaScript / TypeScript 源码 AST 提取模块引用及其模块路径位置。
 *
 * @remarks
 * 与 `extractModuleSpecifiers` 共用同一遍历；结果按模块路径字面量的源码位置排序并
 * 去重，因此同一说明符只保留首次出现。语法模式由扩展名决定，与
 * `extractModuleSpecifiers` 相同。
 *
 * @param sourceText - 待解析的源文件内容。
 * @param relativePath - 源文件相对仓库根的 POSIX 路径；决定语法模式并出现在解析错误中。
 * @returns 按首次出现顺序去重的模块引用。
 * @throws 源文件无法按所选 JavaScript / TypeScript 语法解析时抛出包含相对路径与解析器消息的 Error。
 *
 * @example
 * ```ts
 * const references = extractModuleReferences(source, "packages/example/src/index.ts");
 * ```
 */
export function extractModuleReferences(sourceText: string, relativePath: string): ModuleReference[];

/**
 * 从 JavaScript / TypeScript 源码 AST 提取模块说明符。
 *
 * @remarks
 * 覆盖静态与侧效导入、类型导入与导出、字面量动态 `import()`、字面量 `require()`
 * 与 `import x = require("…")`；结果按源码首次出现顺序去重。注释、字符串、模板、
 * 正则与 `import.meta` 不产生引用。`.ts` 使用 TypeScript 模块模式并禁用 JSX，
 * `.tsx` 与 `.jsx` 启用 JSX，`.mjs` 使用模块模式，`.cjs` 使用 CommonJS 模式，
 * 普通 `.js` 自动判别脚本或模块。
 *
 * @param sourceText - 待解析的源文件内容。
 * @param relativePath - 源文件相对仓库根的 POSIX 路径；决定语法模式并出现在解析错误中。
 * @returns 按首次出现顺序去重的模块说明符。
 * @throws 源文件无法按所选 JavaScript / TypeScript 语法解析时抛出包含相对路径与解析器消息的 Error。
 *
 * @example
 * ```ts
 * const specifiers = extractModuleSpecifiers(source, "packages/example/src/index.ts");
 * ```
 */
export function extractModuleSpecifiers(sourceText: string, relativePath: string): string[];

/**
 * 从 JavaScript / TypeScript 源码提取来自 `@tauri-apps/api/core` 的 `invoke` 调用。
 *
 * @remarks
 * 只识别命名导入（支持别名）后的直接调用，调用必须携带单一字符串字面量命令名。
 * 本地函数、参数或其他词法绑定遮蔽同一名字时，对应作用域内的调用被省略；动态
 * 命令名不产生结果。
 *
 * @param sourceText - 待解析的源文件内容。
 * @param relativePath - 源文件相对仓库根的 POSIX 路径；决定语法模式并出现在解析错误中。
 * @returns 按源码顺序排列的调用。
 * @throws 源文件无法按所选 JavaScript / TypeScript 语法解析时抛出包含相对路径与解析器消息的 Error。
 *
 * @example
 * ```ts
 * const calls = extractTauriInvocations(
 *   'import { invoke } from "@tauri-apps/api/core"; invoke("read_text");',
 *   "src/main.ts",
 * );
 * ```
 */
export function extractTauriInvocations(sourceText: string, relativePath: string): TauriInvocation[];

/**
 * 一次解析同时提取模块引用与 Tauri 调用。
 *
 * @remarks
 * 供架构扫描避免对同一文件重复解析；结果分别与 `extractModuleReferences` 和
 * `extractTauriInvocations` 一致。
 *
 * @param sourceText - 待解析的源文件内容。
 * @param relativePath - 源文件相对仓库根的 POSIX 路径；决定语法模式并出现在解析错误中。
 * @returns 去重的模块引用与按源码顺序排列的 Tauri 调用。
 * @throws 源文件无法按所选 JavaScript / TypeScript 语法解析时抛出包含相对路径与解析器消息的 Error。
 *
 * @example
 * ```ts
 * const { references, tauriInvocations } = extractModuleAnalysis(source, "src/main.ts");
 * ```
 */
export function extractModuleAnalysis(sourceText: string, relativePath: string): ModuleAnalysis;

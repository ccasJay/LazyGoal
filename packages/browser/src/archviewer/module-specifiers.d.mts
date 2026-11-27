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

/** 类中的一个构造函数或方法。 */
export interface ModuleClassMember {
    /** 成员名；构造函数固定为 `constructor`。 */
    readonly name: string;
    /** 成员类别。 */
    readonly kind: "constructor" | "method";
    /** 声明所在行的 1-based 行号。 */
    readonly line: number;
}

/** 文件中的一个顶层声明。 */
export interface ModuleDeclaration {
    /** 绑定作用域中的声明名。 */
    readonly name: string;
    /** 声明类别。 */
    readonly kind: "function" | "class" | "interface" | "type";
    /** 声明所在行的 1-based 行号。 */
    readonly line: number;
    /** 对外导出名；未导出时省略。 */
    readonly exportName?: string;
    /** 类的方法与构造函数，按源码顺序；非类声明省略。 */
    readonly members?: readonly ModuleClassMember[];
}

/** 文件中的一条 `export … from` 转导出。 */
export interface ModuleReExport {
    /** 对外可见的导出名；通配转导出为 `*`。 */
    readonly name: string;
    /** 被转出模块的源码说明符。 */
    readonly from: string;
    /** 导出所在行的 1-based 行号。 */
    readonly line: number;
    /** 该导出是否只能作为类型使用。 */
    readonly typeOnly?: boolean;
}

/** 文件的顶层声明与转导出摘要。 */
export interface ModuleMembers {
    /** 本地声明，按源码顺序。 */
    readonly declarations: readonly ModuleDeclaration[];
    /** 转导出，按源码顺序。 */
    readonly reExports: readonly ModuleReExport[];
}

/** 一次解析得到的模块引用、Tauri 调用与成员摘要。 */
export interface ModuleAnalysis {
    /** 按源码首次出现顺序去重的模块引用。 */
    readonly references: readonly ModuleReference[];
    /** 按源码顺序排列的 Tauri `invoke` 调用。 */
    readonly tauriInvocations: readonly TauriInvocation[];
    /** 顶层声明与转导出，按源码行号排序。 */
    readonly members: ModuleMembers;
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
 * 一次解析同时提取模块引用、Tauri 调用与顶层成员。
 *
 * @remarks
 * 供架构扫描避免对同一文件重复解析；`references` 与 `tauriInvocations` 分别与
 * `extractModuleReferences` 和 `extractTauriInvocations` 一致。`members` 只覆盖
 * 模块顶层的函数、函数型变量、类（含构造函数与方法）、接口、类型别名，以及
 * `export … from "…"` 转导出；名字或模块说明符不含非空白字符时不产生条目。
 *
 * @param sourceText - 待解析的源文件内容。
 * @param relativePath - 源文件相对仓库根的 POSIX 路径；决定语法模式并出现在解析错误中。
 * @returns 去重的模块引用、按源码顺序排列的 Tauri 调用，以及按行号排序的成员摘要。
 * @throws 源文件无法按所选 JavaScript / TypeScript 语法解析时抛出包含相对路径与解析器消息的 Error。
 *
 * @example
 * ```ts
 * const { references, tauriInvocations, members } = extractModuleAnalysis(source, "src/main.ts");
 * ```
 */
export function extractModuleAnalysis(sourceText: string, relativePath: string): ModuleAnalysis;

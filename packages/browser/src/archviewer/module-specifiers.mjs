import path from "node:path";

import { parse } from "@babel/parser";

/** AST 节点中不承载子节点的元数据字段；递归遍历时跳过位置、注释与原文信息。 */
const AST_METADATA_KEYS = new Set([
    "loc",
    "extra",
    "comments",
    "leadingComments",
    "trailingComments",
    "innerComments",
    "errors",
    "tokens",
]);

/**
 * 读取字符串字面量引用及其源码位置；动态表达式、模板与变量引用返回 undefined。
 *
 * @param node - 可能的模块来源节点。
 * @param fallbackStart - 字面量缺少位置时使用的所属节点起始偏移。
 */
function stringLiteralReference(node, fallbackStart) {
    if (node === null || typeof node !== "object" || node.type !== "StringLiteral") return undefined;
    const start = typeof node.start === "number"
        ? node.start
        : typeof fallbackStart === "number" ? fallbackStart : 0;
    return { specifier: node.value, start };
}

/** 返回单个 AST 节点声明的模块引用及模块路径位置；非引用节点返回 undefined。 */
function referenceOfAstNode(node) {
    switch (node.type) {
        case "ImportDeclaration":
        case "ExportNamedDeclaration":
        case "ExportAllDeclaration":
        case "TSImportType":
            return stringLiteralReference(node.source, node.start);
        case "TSExternalModuleReference":
            return stringLiteralReference(node.expression, node.start);
        case "ImportExpression":
            return stringLiteralReference(node.source, node.start);
        case "CallExpression":
            return node.callee?.type === "Identifier"
                && node.callee.name === "require"
                && node.arguments.length === 1
                ? stringLiteralReference(node.arguments[0], node.start)
                : undefined;
        default:
            return undefined;
    }
}

/** 递归收集 AST 中的模块引用节点及其源码起始位置。 */
function collectModuleReferenceNodes(node, references) {
    if (Array.isArray(node)) {
        for (const item of node) collectModuleReferenceNodes(item, references);
        return;
    }
    if (node === null || typeof node !== "object") return;

    const reference = referenceOfAstNode(node);
    if (reference !== undefined) references.push(reference);

    for (const [key, value] of Object.entries(node)) {
        if (AST_METADATA_KEYS.has(key)) continue;
        if (value !== null && typeof value === "object") collectModuleReferenceNodes(value, references);
    }
}

/**
 * 按文件扩展名选择 TypeScript / TSX 语法解析源文件。
 *
 * @param sourceText - 待解析的源文件内容。
 * @param relativePath - 源文件相对仓库根的 POSIX 路径；用于选择语法模式与报告错误。
 * @returns Babel 文件 AST。
 * @throws 源文件不符合所选语法时抛出包含相对路径与解析器消息的 Error。
 */
function parseModuleAst(sourceText, relativePath) {
    const plugins = ["typescript"];
    if (path.extname(relativePath).toLowerCase() === ".tsx") plugins.push("jsx");
    try {
        return parse(sourceText, { sourceType: "module", plugins });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`无法解析源文件：${relativePath}：${message}`);
    }
}

/**
 * 从源码 AST 提取模块引用及其模块路径位置。
 *
 * @remarks
 * 覆盖静态与侧效导入、`import type` / `export type … from`、命名与全部再导出、
 * 类型位置与字面量动态 `import()`、字面量 `require()` 与 `import x = require("…")`。
 * 结果按模块路径字面量的源码位置排序并去重，因此同一说明符只保留首次出现；注释、
 * 字符串、模板、正则与 `import.meta` 不产生引用。`.ts` 禁用 JSX 以接受尖括号类型
 * 断言，`.tsx` 启用 JSX。
 *
 * @param sourceText - 待解析的源文件内容。
 * @param relativePath - 源文件相对仓库根的 POSIX 路径；决定语法模式并出现在解析错误中。
 * @returns 按首次出现顺序去重的模块引用；`start` 是模块路径字面量的源码偏移。
 * @throws 源文件无法按 TypeScript/TSX 解析时抛出包含相对路径与解析器消息的 Error。
 *
 * @example
 * ```ts
 * const references = extractModuleReferences(source, "packages/example/src/index.ts");
 * ```
 */
export function extractModuleReferences(sourceText, relativePath) {
    const references = [];
    collectModuleReferenceNodes(parseModuleAst(sourceText, relativePath), references);
    references.sort((left, right) => left.start - right.start);
    const seen = new Set();
    return references.filter((reference) => {
        if (seen.has(reference.specifier)) return false;
        seen.add(reference.specifier);
        return true;
    });
}

/**
 * 从源码 AST 提取模块说明符。
 *
 * @remarks
 * 与 `extractModuleReferences` 共用同一遍历和顺序；仅返回说明符文本。
 *
 * @param sourceText - 待解析的源文件内容。
 * @param relativePath - 源文件相对仓库根的 POSIX 路径；决定语法模式并出现在解析错误中。
 * @returns 按首次出现顺序去重的模块说明符。
 * @throws 源文件无法按 TypeScript/TSX 解析时抛出包含相对路径与解析器消息的 Error。
 *
 * @example
 * ```ts
 * const specifiers = extractModuleSpecifiers(source, "packages/example/src/index.ts");
 * ```
 */
export function extractModuleSpecifiers(sourceText, relativePath) {
    return extractModuleReferences(sourceText, relativePath)
        .map((reference) => reference.specifier);
}

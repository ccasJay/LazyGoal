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

const TAURI_CORE_MODULE = "@tauri-apps/api/core";
const TAURI_INVOKE_NAME = "invoke";
const FUNCTION_VALUE_NODE_TYPES = new Set([
    "ArrowFunctionExpression",
    "FunctionExpression",
]);
const FUNCTION_NODE_TYPES = new Set([
    "FunctionDeclaration",
    "FunctionExpression",
    "ArrowFunctionExpression",
    "ObjectMethod",
    "ClassMethod",
    "ClassPrivateMethod",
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

/** 从 AST 收集按模块路径位置排序并去重的模块引用。 */
function collectModuleReferences(ast) {
    const references = [];
    collectModuleReferenceNodes(ast, references);
    references.sort((left, right) => left.start - right.start);
    const seen = new Set();
    return references.filter((reference) => {
        if (seen.has(reference.specifier)) return false;
        seen.add(reference.specifier);
        return true;
    });
}

/** 把解构模式中的绑定名加入作用域。 */
function addPatternNames(pattern, names) {
    if (pattern === null || typeof pattern !== "object") return;
    switch (pattern.type) {
        case "Identifier":
            names.add(pattern.name);
            return;
        case "ObjectPattern":
            for (const property of pattern.properties ?? []) {
                if (property.type === "RestElement") addPatternNames(property.argument, names);
                else addPatternNames(property.value, names);
            }
            return;
        case "ArrayPattern":
            for (const element of pattern.elements ?? []) addPatternNames(element, names);
            return;
        case "AssignmentPattern":
            addPatternNames(pattern.left, names);
            return;
        case "RestElement":
            addPatternNames(pattern.argument, names);
            return;
        case "TSParameterProperty":
            addPatternNames(pattern.parameter, names);
            return;
        default:
            return;
    }
}

/** 创建一个以父作用域串联的词法作用域。 */
function createScope(parent) {
    return { parent, names: new Set() };
}

/** 判断名字在作用域链中是否被非导入绑定遮蔽。 */
function isShadowed(scope, name) {
    for (let current = scope; current !== null; current = current.parent) {
        if (current.names.has(name)) return true;
    }
    return false;
}

/** 收集一条语句声明的绑定；`var` 由函数作用域单独收集。 */
function declareStatementBindings(statement, scope, tauriNames) {
    if (statement === null || typeof statement !== "object") return;
    switch (statement.type) {
        case "FunctionDeclaration":
        case "ClassDeclaration":
            if (statement.id?.type === "Identifier") scope.names.add(statement.id.name);
            return;
        case "VariableDeclaration":
            if (statement.kind === "var") return;
            for (const declarator of statement.declarations ?? []) addPatternNames(declarator.id, scope.names);
            return;
        case "ImportDeclaration": {
            const isTauriImport = statement.source?.value === TAURI_CORE_MODULE;
            for (const specifier of statement.specifiers ?? []) {
                if (isTauriImport && tauriNames.has(specifier.local.name)) continue;
                scope.names.add(specifier.local.name);
            }
            return;
        }
        case "ExportNamedDeclaration":
        case "ExportDefaultDeclaration":
            declareStatementBindings(statement.declaration, scope, tauriNames);
            return;
        default:
            return;
    }
}

/** 收集函数作用域内的 `var` 绑定；不进入嵌套函数。 */
function collectVarBindings(node, scope) {
    if (Array.isArray(node)) {
        for (const item of node) collectVarBindings(item, scope);
        return;
    }
    if (node === null || typeof node !== "object" || typeof node.type !== "string") return;
    if (FUNCTION_NODE_TYPES.has(node.type)) return;
    if (node.type === "VariableDeclaration" && node.kind === "var") {
        for (const declarator of node.declarations ?? []) addPatternNames(declarator.id, scope.names);
    }
    for (const [key, value] of Object.entries(node)) {
        if (AST_METADATA_KEYS.has(key)) continue;
        if (value !== null && typeof value === "object") collectVarBindings(value, scope);
    }
}

/**
 * 收集来自 `@tauri-apps/api/core` 的 `invoke` 调用。
 *
 * @remarks
 * 只接受命名导入（含别名）前的直接调用与单一字符串字面量参数；本地函数、参数或
 * 块级绑定遮蔽同一名字时省略该作用域内的调用。
 */
function collectTauriInvocations(ast) {
    const tauriNames = new Set();
    for (const statement of ast.program.body) {
        if (statement.type !== "ImportDeclaration" || statement.source?.value !== TAURI_CORE_MODULE) continue;
        if (statement.importKind === "type") continue;
        for (const specifier of statement.specifiers ?? []) {
            if (specifier.type !== "ImportSpecifier" || specifier.importKind === "type") continue;
            const importedName = specifier.imported?.type === "Identifier"
                ? specifier.imported.name
                : specifier.imported?.value;
            if (importedName === TAURI_INVOKE_NAME) tauriNames.add(specifier.local.name);
        }
    }
    if (tauriNames.size === 0) return [];

    const state = { tauriNames, invocations: [] };
    walkTauriScope(ast.program, null, state);
    return state.invocations.sort((left, right) => left.start - right.start);
}

/** 遍历 AST，在词法作用域内记录未被遮蔽的 `invoke("…")` 调用。 */
function walkTauriScope(node, scope, state) {
    if (Array.isArray(node)) {
        for (const item of node) walkTauriScope(item, scope, state);
        return;
    }
    if (node === null || typeof node !== "object" || typeof node.type !== "string") return;

    switch (node.type) {
        case "Program": {
            const programScope = createScope(null);
            for (const statement of node.body) declareStatementBindings(statement, programScope, state.tauriNames);
            for (const statement of node.body) walkTauriScope(statement, programScope, state);
            return;
        }
        case "FunctionDeclaration":
        case "FunctionExpression":
        case "ArrowFunctionExpression":
        case "ObjectMethod":
        case "ClassMethod":
        case "ClassPrivateMethod": {
            const functionScope = createScope(scope);
            if (node.type === "FunctionExpression" && node.id?.type === "Identifier") {
                functionScope.names.add(node.id.name);
            }
            for (const parameter of node.params ?? []) addPatternNames(parameter, functionScope.names);
            collectVarBindings(node.body, functionScope);
            walkTauriScope(node.body, functionScope, state);
            return;
        }
        case "BlockStatement": {
            const blockScope = createScope(scope);
            for (const statement of node.body) declareStatementBindings(statement, blockScope, state.tauriNames);
            for (const statement of node.body) walkTauriScope(statement, blockScope, state);
            return;
        }
        case "CatchClause": {
            const catchScope = createScope(scope);
            addPatternNames(node.param, catchScope.names);
            walkTauriScope(node.body, catchScope, state);
            return;
        }
        case "ForStatement":
        case "ForInStatement":
        case "ForOfStatement": {
            const loopScope = createScope(scope);
            const declaration = node.type === "ForStatement" ? node.init : node.left;
            if (declaration?.type === "VariableDeclaration" && declaration.kind !== "var") {
                for (const declarator of declaration.declarations ?? []) {
                    addPatternNames(declarator.id, loopScope.names);
                }
            }
            walkTauriScope(declaration, loopScope, state);
            walkTauriScope(node.test, loopScope, state);
            walkTauriScope(node.update, loopScope, state);
            walkTauriScope(node.body, loopScope, state);
            return;
        }
        case "SwitchStatement": {
            const switchScope = createScope(scope);
            for (const switchCase of node.cases ?? []) {
                for (const statement of switchCase.consequent ?? []) {
                    declareStatementBindings(statement, switchScope, state.tauriNames);
                }
            }
            walkTauriScope(node.discriminant, switchScope, state);
            for (const switchCase of node.cases ?? []) {
                walkTauriScope(switchCase.test, switchScope, state);
                for (const statement of switchCase.consequent ?? []) {
                    walkTauriScope(statement, switchScope, state);
                }
            }
            return;
        }
        case "CallExpression":
        case "OptionalCallExpression": {
            const callee = node.callee;
            if (callee?.type === "Identifier" && state.tauriNames.has(callee.name)
                && !isShadowed(scope, callee.name)) {
                const firstArgument = node.arguments?.[0];
                if (node.arguments?.length === 1 && firstArgument?.type === "StringLiteral") {
                    state.invocations.push({
                        command: firstArgument.value,
                        start: node.start ?? firstArgument.start ?? 0,
                    });
                }
            }
            break;
        }
        default:
            break;
    }

    for (const [key, value] of Object.entries(node)) {
        if (AST_METADATA_KEYS.has(key) || key === "type") continue;
        if (value !== null && typeof value === "object") walkTauriScope(value, scope, state);
    }
}

/** 读取节的 1-based 起始行号；缺少位置时回退到 1。 */
function startLineOf(node) {
    const line = node?.loc?.start?.line;
    return typeof line === "number" ? line : 1;
}

/** 判断名字或模块说明符是否包含非空白字符；契约要求非空文本。 */
function hasVisibleText(value) {
    return typeof value === "string" && /\S/.test(value);
}

/** 读取标识符、字面量或私有名的属性名；其他形式（如计算属性）返回 undefined。 */
function memberKeyName(key) {
    switch (key?.type) {
        case "Identifier":
            return key.name;
        case "StringLiteral":
            return key.value;
        case "NumericLiteral":
            return String(key.value);
        case "PrivateName":
            return key.id?.type === "Identifier" ? `#${key.id.name}` : undefined;
        default:
            return undefined;
    }
}

/** 收集类声明中的构造函数与方法；其他成员与抽象签名不产生条目。 */
function collectClassMembers(node) {
    const members = [];
    for (const member of node.body?.body ?? []) {
        if (member.type !== "ClassMethod" && member.type !== "ClassPrivateMethod") continue;
        if (member.kind === "constructor") {
            members.push({ name: "constructor", kind: "constructor", line: startLineOf(member) });
            continue;
        }
        const name = memberKeyName(member.key);
        if (!hasVisibleText(name)) continue;
        members.push({ name, kind: "method", line: startLineOf(member) });
    }
    return members;
}

/** 读取函数或类声明（含 `export default class Foo`）的声明名。 */
function declarationNameOf(node) {
    return node?.id?.type === "Identifier" ? node.id.name : undefined;
}

/** 把一个本地声明加入结果；`exportName` 由调用方按导出形式求值。 */
function addDeclaration(declarations, node, name, kind, exportName) {
    if (!hasVisibleText(name)) return;
    declarations.push({
        name,
        kind,
        line: startLineOf(node),
        ...(hasVisibleText(exportName) ? { exportName } : {}),
        ...(kind === "class" ? { members: collectClassMembers(node) } : {}),
    });
}

/**
 * 收集顶层声明与转导出。
 *
 * @remarks
 * 只处理模块顶层的函数、函数型变量、类、接口与类型别名。导出名合并两类来源：
 * 声明自身的 `export` 修饰，以及文件内的 `export { local as alias }` 与
 * `export default local`；后者优先，使别名出现在 `exportName`。转导出包括命名、
 * 通配与 `export * as ns from` 三种形式；名字或模块说明符不含非空白字符时省略，
 * 以满足契约的非空文本约束。
 */
function collectSourceMembers(ast) {
    const exportNames = new Map();
    for (const statement of ast.program.body) {
        if (statement.type === "ExportNamedDeclaration" && statement.source === null) {
            for (const specifier of statement.specifiers ?? []) {
                if (specifier.type !== "ExportSpecifier") continue;
                const localName = specifier.local?.type === "Identifier" ? specifier.local.name : undefined;
                const exportName = specifier.exported?.type === "Identifier"
                    ? specifier.exported.name
                    : specifier.exported?.value;
                if (localName === undefined || !hasVisibleText(exportName) || exportNames.has(localName)) continue;
                exportNames.set(localName, exportName);
            }
            continue;
        }
        if (statement.type === "ExportDefaultDeclaration") {
            const localName = statement.declaration?.type === "Identifier"
                ? statement.declaration.name
                : undefined;
            if (localName !== undefined && !exportNames.has(localName)) {
                exportNames.set(localName, "default");
            }
        }
    }

    const declarations = [];
    const reExports = [];
    const exportedAs = (name, inlineExportName) => exportNames.get(name) ?? inlineExportName;

    for (const statement of ast.program.body) {
        switch (statement.type) {
            case "FunctionDeclaration": {
                const name = declarationNameOf(statement);
                addDeclaration(declarations, statement, name, "function", exportedAs(name, undefined));
                break;
            }
            case "ClassDeclaration": {
                const name = declarationNameOf(statement);
                addDeclaration(declarations, statement, name, "class", exportedAs(name, undefined));
                break;
            }
            case "TSInterfaceDeclaration": {
                const name = declarationNameOf(statement);
                addDeclaration(declarations, statement, name, "interface", exportedAs(name, undefined));
                break;
            }
            case "TSTypeAliasDeclaration": {
                const name = declarationNameOf(statement);
                addDeclaration(declarations, statement, name, "type", exportedAs(name, undefined));
                break;
            }
            case "VariableDeclaration": {
                for (const declarator of statement.declarations ?? []) {
                    if (declarator.id?.type !== "Identifier") continue;
                    if (!FUNCTION_VALUE_NODE_TYPES.has(declarator.init?.type)) continue;
                    const name = declarator.id.name;
                    addDeclaration(declarations, declarator, name, "function", exportedAs(name, undefined));
                }
                break;
            }
            case "ExportNamedDeclaration": {
                if (statement.source !== null) {
                    const from = statement.source.value;
                    if (!hasVisibleText(from)) break;
                    const typeOnlyStatement = statement.exportKind === "type";
                    for (const specifier of statement.specifiers ?? []) {
                        const name = specifier.type === "ExportNamespaceSpecifier"
                            ? memberKeyName(specifier.exported)
                            : specifier.type === "ExportSpecifier"
                                ? specifier.exported?.type === "Identifier"
                                    ? specifier.exported.name
                                    : specifier.exported?.value
                                : undefined;
                        if (!hasVisibleText(name)) continue;
                        reExports.push({
                            name,
                            from,
                            line: startLineOf(specifier),
                            ...(typeOnlyStatement || specifier.exportKind === "type" ? { typeOnly: true } : {}),
                        });
                    }
                    break;
                }
                const declaration = statement.declaration;
                if (declaration === null) break;
                collectExportedDeclaration(declaration, declarations, exportedAs);
                break;
            }
            case "ExportDefaultDeclaration": {
                const declaration = statement.declaration;
                if (declaration?.type !== "FunctionDeclaration" && declaration?.type !== "ClassDeclaration") break;
                const name = declarationNameOf(declaration);
                addDeclaration(
                    declarations,
                    declaration,
                    name,
                    declaration.type === "ClassDeclaration" ? "class" : "function",
                    name === undefined ? undefined : exportedAs(name, "default"),
                );
                break;
            }
            case "ExportAllDeclaration": {
                const from = statement.source.value;
                const name = memberKeyName(statement.exported) ?? "*";
                if (!hasVisibleText(from) || !hasVisibleText(name)) break;
                reExports.push({
                    name,
                    from,
                    line: startLineOf(statement),
                    ...(statement.exportKind === "type" ? { typeOnly: true } : {}),
                });
                break;
            }
            default:
                break;
        }
    }

    declarations.sort((left, right) => left.line - right.line);
    reExports.sort((left, right) => left.line - right.line);
    return { declarations, reExports };
}

/** 处理 `export` 修饰的声明；导出名取声明名，别名由 `exportNames` 修正。 */
function collectExportedDeclaration(declaration, declarations, exportedAs) {
    switch (declaration.type) {
        case "FunctionDeclaration":
        case "ClassDeclaration": {
            const name = declarationNameOf(declaration);
            addDeclaration(
                declarations,
                declaration,
                name,
                declaration.type === "ClassDeclaration" ? "class" : "function",
                name === undefined ? undefined : exportedAs(name, name),
            );
            return;
        }
        case "TSInterfaceDeclaration":
        case "TSTypeAliasDeclaration": {
            const name = declarationNameOf(declaration);
            addDeclaration(
                declarations,
                declaration,
                name,
                declaration.type === "TSInterfaceDeclaration" ? "interface" : "type",
                name === undefined ? undefined : exportedAs(name, name),
            );
            return;
        }
        case "VariableDeclaration":
            for (const declarator of declaration.declarations ?? []) {
                if (declarator.id?.type !== "Identifier") continue;
                if (!FUNCTION_VALUE_NODE_TYPES.has(declarator.init?.type)) continue;
                const name = declarator.id.name;
                addDeclaration(declarations, declarator, name, "function", exportedAs(name, name));
            }
            return;
        default:
            return;
    }
}

/**
 * 按文件扩展名选择 JavaScript / TypeScript 语法模式。
 *
 * @remarks
 * `.ts` 使用 TypeScript 模块模式并禁用 JSX，`.tsx` 启用 JSX，`.jsx` 只启用 JSX，
 * `.mjs` 使用模块模式，`.cjs` 使用 CommonJS 模式，其余 `.js` 交给 Babel 自动判别
 * 脚本或模块。
 *
 * @param relativePath - 源文件相对仓库根的 POSIX 路径。
 * @returns Babel 解析选项。
 */
function parseOptionsFor(relativePath) {
    switch (path.extname(relativePath).toLowerCase()) {
        case ".ts":
            return { sourceType: "module", plugins: ["typescript"] };
        case ".tsx":
            return { sourceType: "module", plugins: ["typescript", "jsx"] };
        case ".jsx":
            return { sourceType: "module", plugins: ["jsx"] };
        case ".mjs":
            return { sourceType: "module", plugins: [] };
        case ".cjs":
            return { sourceType: "commonjs", plugins: [] };
        default:
            return { sourceType: "unambiguous", plugins: [] };
    }
}

/**
 * 按文件扩展名选择 JavaScript / TypeScript 语法解析源文件。
 *
 * @param sourceText - 待解析的源文件内容。
 * @param relativePath - 源文件相对仓库根的 POSIX 路径；用于选择语法模式与报告错误。
 * @returns Babel 文件 AST。
 * @throws 源文件不符合所选语法时抛出包含相对路径与解析器消息的 Error。
 */
function parseModuleAst(sourceText, relativePath) {
    try {
        return parse(sourceText, parseOptionsFor(relativePath));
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
 * 字符串、模板、正则与 `import.meta` 不产生引用。语法模式由扩展名决定：`.ts` 禁用
 * JSX 以接受尖括号类型断言，`.tsx` 与 `.jsx` 启用 JSX，`.mjs` 使用模块模式，`.cjs`
 * 使用 CommonJS 模式，普通 `.js` 自动判别脚本或模块。
 *
 * @param sourceText - 待解析的源文件内容。
 * @param relativePath - 源文件相对仓库根的 POSIX 路径；决定语法模式并出现在解析错误中。
 * @returns 按首次出现顺序去重的模块引用；`start` 是模块路径字面量的源码偏移。
 * @throws 源文件无法按所选 JavaScript / TypeScript 语法解析时抛出包含相对路径与解析器消息的 Error。
 *
 * @example
 * ```ts
 * const references = extractModuleReferences(source, "packages/example/src/index.ts");
 * ```
 */
export function extractModuleReferences(sourceText, relativePath) {
    return collectModuleReferences(parseModuleAst(sourceText, relativePath));
}

/**
 * 从源码提取来自 `@tauri-apps/api/core` 的 `invoke` 调用。
 *
 * @remarks
 * 只识别命名导入（支持 `invoke as tauriInvoke` 别名）后的直接调用，调用必须携带
 * 单一字符串字面量命令名。本地函数、参数、`var`/`let`/`const` 或其他块级绑定
 * 遮蔽同一名字时，对应作用域内的调用被省略；动态命令名不产生结果。
 *
 * @param sourceText - 待解析的源文件内容。
 * @param relativePath - 源文件相对仓库根的 POSIX 路径；决定语法模式并出现在解析错误中。
 * @returns 按源码顺序排列的调用；`start` 是调用表达式的源码偏移。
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
export function extractTauriInvocations(sourceText, relativePath) {
    return collectTauriInvocations(parseModuleAst(sourceText, relativePath));
}

/**
 * 一次解析同时提取相对导入引用、Tauri 调用与顶层成员。
 *
 * @remarks
 * 供架构扫描在单个源文件上同时收集三类信息，避免重复解析。结果分别与
 * `extractModuleReferences`、`extractTauriInvocations` 一致；`members` 只覆盖
 * 模块顶层的函数、函数型变量、类（含构造函数与方法）、接口、类型别名，以及
 * `export … from "…"` 转导出。
 *
 * @param sourceText - 待解析的源文件内容。
 * @param relativePath - 源文件相对仓库根的 POSIX 路径；决定语法模式并出现在解析错误中。
 * @returns 去重的模块引用、按源码顺序排列的 Tauri 调用，以及按行号排序的声明与转导出。
 * @throws 源文件无法按所选 JavaScript / TypeScript 语法解析时抛出包含相对路径与解析器消息的 Error。
 *
 * @example
 * ```ts
 * const { references, tauriInvocations, members } = extractModuleAnalysis(source, "src/main.ts");
 * ```
 */
export function extractModuleAnalysis(sourceText, relativePath) {
    const ast = parseModuleAst(sourceText, relativePath);
    return {
        references: collectModuleReferences(ast),
        tauriInvocations: collectTauriInvocations(ast),
        members: collectSourceMembers(ast),
    };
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
 * @throws 源文件无法按所选 JavaScript / TypeScript 语法解析时抛出包含相对路径与解析器消息的 Error。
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

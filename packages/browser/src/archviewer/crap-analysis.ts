import path from "node:path";

import { parse } from "@babel/parser";

import { hashSource } from "./source-fingerprint";

/** 函数覆盖率来自 LCOV 的哪种观测量。 */
export type CrapCoverageKind = "branch" | "line";

/** 单个函数的 CRAP 指标。 */
export interface CrapFunctionMetric {
    /** 源码中可读的函数名；匿名函数回退为 `anonymous`。 */
    readonly name: string;
    /** 函数起始行，从 1 开始。 */
    readonly startLine: number;
    /** 函数结束行，包含在源码范围内。 */
    readonly endLine: number;
    /** 圈复杂度，基础路径为 1。 */
    readonly cyclomaticComplexity: number;
    /** 函数范围内的覆盖率比例（0–1）；缺少覆盖观测时为 `null`。 */
    readonly coverage: number | null;
    /** 覆盖率来源；缺少覆盖观测时为 `null`。 */
    readonly coverageKind: CrapCoverageKind | null;
    /** CRAP 分数；缺少覆盖观测时为 `null`。 */
    readonly crap: number | null;
}

/** 单个源文件的函数指标。 */
export interface CrapFileMetric {
    /** 源文件的仓库相对 POSIX 路径。 */
    readonly path: string;
    /** 分析时源文件正文的 SHA-256 指纹；旧快照可能省略。 */
    readonly sourceHash?: string;
    /** 按源码顺序排列的函数指标。 */
    readonly functions: readonly CrapFunctionMetric[];
}

/** 参与 CRAP 分析的源文件。 */
export interface CrapSourceFile {
    /** 源文件的仓库相对 POSIX 路径；LCOV 必须使用同一完整路径。 */
    readonly path: string;
    /** 源文件正文。 */
    readonly text: string;
}

/** CRAP 分析选项。 */
export interface CrapAnalysisOptions {
    /** 工作区绝对路径；用于把 LCOV 的绝对 `SF:` 路径转换为完整相对路径。 */
    readonly workspaceRoot?: string;
}

interface LcovFileCoverage {
    readonly lines: Map<number, number>;
    readonly branches: Array<{ readonly line: number; readonly taken: number }>;
}

interface AstNode {
    readonly type: string;
    readonly start?: number | null;
    readonly end?: number | null;
    readonly loc?: {
        readonly start: { readonly line: number };
        readonly end: { readonly line: number };
    } | null;
    readonly [key: string]: unknown;
}

const AST_METADATA_KEYS = new Set([
    "loc",
    "start",
    "end",
    "extra",
    "comments",
    "leadingComments",
    "trailingComments",
    "innerComments",
    "errors",
    "tokens",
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
 * 计算 CRAP 分数。
 *
 * @param cyclomaticComplexity - 函数的圈复杂度。
 * @param coverage - 函数覆盖率比例（0–1）；缺少覆盖观测时为 `null`。
 * @returns `CC² × (1 − coverage)³ + CC`；覆盖缺失时返回 `null`。
 *
 * @example
 * ```ts
 * calculateCrap(2, 0.5); // 2.5
 * ```
 */
export function calculateCrap(
    cyclomaticComplexity: number,
    coverage: number | null,
): number | null {
    if (coverage === null) return null;
    return cyclomaticComplexity ** 2 * (1 - coverage) ** 3 + cyclomaticComplexity;
}

/**
 * 分析 TypeScript / TSX 源码中的函数，并按 LCOV 观测计算 CRAP。
 *
 * @remarks
 * LCOV 按 `SF:` 的完整相对路径匹配源文件，不按文件名或后缀匹配。函数覆盖率优先取
 * 函数行范围内的 `BRDA` 分支记录；范围内没有分支记录时回退到 `DA` 行记录；两者都
 * 缺失时覆盖率为 `null`，CRAP 也为 `null`。嵌套函数独立保留名称、范围和指标。
 *
 * @param sources - 待分析源文件。
 * @param lcovText - 本次采集生成的 LCOV 正文。
 * @param options - 路径归一化选项。
 * @returns 每个源文件按源码顺序排列的函数指标。
 * @throws 任一源文件无法按 TypeScript / TSX 解析时抛出异常。
 *
 * @example
 * ```ts
 * const [file] = analyzeCrapSourceFiles(
 *   [{ path: "packages/runtime/src/value.ts", text }],
 *   lcovText,
 * );
 * ```
 */
export function analyzeCrapSourceFiles(
    sources: readonly CrapSourceFile[],
    lcovText: string,
    options: CrapAnalysisOptions = {},
): CrapFileMetric[] {
    const coverageByFile = parseLcov(lcovText, options.workspaceRoot);
    return sources.map((source) => {
        const filePath = normalizeFilePath(source.path, options.workspaceRoot);
        const coverage = coverageByFile.get(filePath);
        const functions = collectFunctions(source.text, filePath).map(({ node, name }) => {
            const startLine = node.loc?.start.line ?? 1;
            const endLine = node.loc?.end.line ?? startLine;
            const functionCoverage = coverageForRange(coverage, startLine, endLine);
            const cyclomaticComplexity = cyclomaticComplexityOf(node);
            return {
                name,
                startLine,
                endLine,
                cyclomaticComplexity,
                coverage: functionCoverage.coverage,
                coverageKind: functionCoverage.kind,
                crap: calculateCrap(cyclomaticComplexity, functionCoverage.coverage),
            };
        });
        return { path: filePath, sourceHash: hashSource(source.text), functions };
    });
}

function parseLcov(text: string, workspaceRoot: string | undefined): Map<string, LcovFileCoverage> {
    const files = new Map<string, LcovFileCoverage>();
    let currentPath: string | undefined;
    let lines = new Map<number, number>();
    let branches: Array<{ line: number; taken: number }> = [];

    const commit = (): void => {
        if (currentPath === undefined) return;
        files.set(normalizeFilePath(currentPath, workspaceRoot), { lines, branches });
    };

    for (const raw of text.split("\n")) {
        const line = raw.trim();
        if (line.startsWith("SF:")) {
            commit();
            currentPath = line.slice(3);
            lines = new Map();
            branches = [];
        } else if (line === "end_of_record") {
            commit();
            currentPath = undefined;
        } else if (currentPath === undefined) {
            continue;
        } else if (line.startsWith("DA:")) {
            const [linePart, hitsPart] = line.slice(3).split(",");
            const lineNumber = Number(linePart);
            const hits = Number(hitsPart);
            if (Number.isInteger(lineNumber) && Number.isFinite(hits)) {
                lines.set(lineNumber, Math.max(lines.get(lineNumber) ?? 0, hits));
            }
        } else if (line.startsWith("BRDA:")) {
            const [linePart, , , takenPart] = line.slice(5).split(",");
            const lineNumber = Number(linePart);
            const taken = takenPart === "-" ? 0 : Number(takenPart);
            if (Number.isInteger(lineNumber) && Number.isFinite(taken)) {
                branches.push({ line: lineNumber, taken });
            }
        }
    }
    commit();
    return files;
}

function normalizeFilePath(filePath: string, workspaceRoot: string | undefined): string {
    const normalized = filePath.replace(/\\/g, "/");
    if (workspaceRoot !== undefined && path.isAbsolute(filePath)) {
        return path.relative(workspaceRoot, filePath).split(path.sep).join("/");
    }
    return normalized.replace(/^\.\//, "");
}

function coverageForRange(
    coverage: LcovFileCoverage | undefined,
    startLine: number,
    endLine: number,
): { readonly coverage: number | null; readonly kind: CrapCoverageKind | null } {
    if (coverage === undefined) return { coverage: null, kind: null };
    const branches = coverage.branches.filter(
        (branch) => branch.line >= startLine && branch.line <= endLine,
    );
    if (branches.length > 0) {
        return {
            coverage: branches.filter((branch) => branch.taken > 0).length / branches.length,
            kind: "branch",
        };
    }
    const lines = [...coverage.lines.entries()].filter(
        ([line]) => line >= startLine && line <= endLine,
    );
    if (lines.length > 0) {
        return {
            coverage: lines.filter(([, hits]) => hits > 0).length / lines.length,
            kind: "line",
        };
    }
    return { coverage: null, kind: null };
}

function collectFunctions(
    sourceText: string,
    filePath: string,
): Array<{ readonly node: AstNode; readonly name: string }> {
    const plugins: Array<"typescript" | "jsx"> = ["typescript"];
    if (path.extname(filePath).toLowerCase() === ".tsx") plugins.push("jsx");
    const ast = parse(sourceText, { sourceType: "module", plugins }) as unknown as AstNode;
    const functions: Array<{ node: AstNode; name: string }> = [];

    const visit = (node: AstNode, parent: AstNode | undefined, key: string | undefined): void => {
        if (FUNCTION_NODE_TYPES.has(node.type)) {
            functions.push({ node, name: functionNameOf(node, parent, key) });
        }
        forEachChild(node, (child, childKey) => visit(child, node, childKey));
    };
    visit(ast, undefined, undefined);
    return functions;
}

function forEachChild(
    node: AstNode,
    visit: (child: AstNode, key: string) => void,
): void {
    for (const [key, value] of Object.entries(node)) {
        if (AST_METADATA_KEYS.has(key)) continue;
        if (Array.isArray(value)) {
            for (const item of value) {
                if (isAstNode(item)) visit(item, key);
            }
        } else if (isAstNode(value)) {
            visit(value, key);
        }
    }
}

function isAstNode(value: unknown): value is AstNode {
    return value !== null
        && typeof value === "object"
        && "type" in value
        && typeof (value as { type?: unknown }).type === "string";
}

function functionNameOf(
    node: AstNode,
    parent: AstNode | undefined,
    key: string | undefined,
): string {
    if (node.type === "FunctionDeclaration") {
        return nameOfNode(node.id) ?? "anonymous";
    }
    if (node.type === "ObjectMethod" || node.type === "ClassMethod" || node.type === "ClassPrivateMethod") {
        return nameOfNode(node.key) ?? "anonymous";
    }
    const ownName = nameOfNode(node.id);
    if (ownName !== undefined) return ownName;
    if (parent?.type === "VariableDeclarator" && key === "init") {
        return nameOfNode(parent.id) ?? "anonymous";
    }
    if (parent?.type === "AssignmentExpression" && key === "right") {
        return nameOfNode(parent.left) ?? "anonymous";
    }
    if (parent?.type === "ObjectProperty" && key === "value") {
        return nameOfNode(parent.key) ?? "anonymous";
    }
    if (parent?.type === "ExportDefaultDeclaration") {
        return "default";
    }
    return "anonymous";
}

function nameOfNode(node: unknown): string | undefined {
    if (!isAstNode(node)) return undefined;
    if (node.type === "Identifier") return typeof node.name === "string" ? node.name : undefined;
    if (node.type === "StringLiteral" || node.type === "NumericLiteral") {
        return node.value === undefined ? undefined : String(node.value);
    }
    if (node.type === "PrivateName") return nameOfNode(node.id);
    if (node.type === "MemberExpression" || node.type === "OptionalMemberExpression") {
        return nameOfNode(node.property);
    }
    return undefined;
}

function cyclomaticComplexityOf(functionNode: AstNode): number {
    let complexity = 1;

    const visit = (node: AstNode): void => {
        if (FUNCTION_NODE_TYPES.has(node.type)) return;
        switch (node.type) {
            case "IfStatement":
            case "ConditionalExpression":
            case "ForStatement":
            case "ForInStatement":
            case "ForOfStatement":
            case "WhileStatement":
            case "DoWhileStatement":
            case "CatchClause":
                complexity += 1;
                break;
            case "LogicalExpression":
                if (node.operator === "&&" || node.operator === "||" || node.operator === "??") {
                    complexity += 1;
                }
                break;
            case "SwitchCase":
                if (node.test !== null && node.test !== undefined) complexity += 1;
                break;
            default:
                break;
        }
        forEachChild(node, visit);
    };

    const body = functionNode.body;
    if (isAstNode(body)) visit(body);
    return complexity;
}

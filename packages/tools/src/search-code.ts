import type { Dirent } from "node:fs";
import { lstat, opendir } from "node:fs/promises";
import { resolve } from "node:path";
import { throwIfAborted, type ExecutionControl } from "../../execution-control/src/index";
import {
    WorkspaceEntryError,
    containsPrivateKeyText,
    decodeWorkspaceUtf8,
    protectedFilePath,
    readVerifiedWorkspaceBytes,
    validRelativePath,
    withVerifiedWorkspaceEntry,
    type VerifiedWorkspaceRoot,
} from "../../sandbox/src/index";
import type {
    BoundTool, BoundToolDefinition, ToolExecutionRequest, ToolObservation, ToolValidationResult,
} from "../../tool-core/src/index";
import { searchCodeInputBinding } from "./generated/search-code/binding";
import { invalidInput } from "./internal/invalid-input";

/** 仓库正文搜索的稳定 Tool ID。 */
export const SEARCH_CODE_TOOL_ID = "search_code";

const MAX_ENTRIES = 5000;
const MAX_FILES = 1400;
const MAX_DEPTH = 24;
const MAX_FILE_BYTES = 256 * 1024;
const MAX_SCAN_BYTES = 24 * 1024 * 1024;
const MAX_RESULTS_BYTES = 8192;
const MAX_QUERY_BYTES = 256;
const MAX_SNIPPET_LENGTH = 320;
const SEARCH_TIME_MS = 5000;
const DEFAULT_MAX_RESULTS = 20;
const skippedDirectories = new Set(["build", "coverage", "dist", "generated", "node_modules", "target", "__pycache__"]);
const sourceDirectories = ["src", "Sources", "lib", "packages", "apps", "app", "crates", "cmd"];
const sourceExtension = /\.(?:[cm]?[jt]s|[jt]sx|astro|c|cc|clj[cs]?|cpp|cs|css|exs?|go|h|hpp|html|java|jsonc?|kts?|lua|mdx?|njk|php|pyi?|r|rb|rs|s[ac]ss|scala|sh|sql|svelte|swift|toml|vue|xml|ya?ml)$/iu;

type SearchLimit = "entry_limit" | "file_limit" | "scan_byte_limit" | "result_limit" | "result_byte_limit" | "time_limit";
type PartialReason = SearchLimit | "depth_limit" | "file_too_large" | "entry_unavailable";

class SearchBudgetExceeded extends Error {
    constructor(readonly reason: SearchLimit) {
        super(reason);
    }
}

/**
 * 搜索普通 UTF-8 文件的正文，不解释正则、命令、文件匹配模式或 URL。
 *
 * @remarks
 * 匹配区分大小写，不跨行。path 仅能缩小当前执行目录，不能扩大范围或覆盖排除项。
 *
 * @example
 * ```ts
 * const input: SearchCodeInput = { query: "attachArchitectureQuality", path: "packages/browser/src" };
 * ```
 */
export interface SearchCodeInput {
    /** 要定位的单行字面量；不得为空白，最多 256 字节。 */
    readonly query: string;
    /** 执行根内的相对子目录；省略或 "." 搜索执行根。 */
    readonly path?: string;
    /**
     * 最多返回的匹配行数；默认 20，还受响应大小上限约束。
     * @asType integer
     * @minimum 1
     * @maximum 100
     */
    readonly maxResults?: number;
}

export { searchCodeInputBinding };

/** 文件路径相对执行根，行号从 1 起始；预览过长时用省略号标识裁剪。 */
export type SearchCodeMatch = {
    readonly path: string;
    readonly line: number;
    readonly text: string;
};

/**
 * 本次搜索在所选目录和允许的文件范围内的结果。
 *
 * @remarks
 * scannedFiles 统计尝试过的候选文件，含未能读取的文件。只有 truncated 为 false 时，
 * 空结果才表示可搜索范围内没有匹配；排除项始终不在范围内。部分结果补充原因和
 * 经校验的超限文件数，不返回跳过项的路径、正文或系统错误。
 */
export type SearchCodeOutput = {
    readonly matches: readonly SearchCodeMatch[];
    readonly scannedEntries: number;
    readonly scannedFiles: number;
} & (
    | { readonly truncated: false }
    | { readonly truncated: true; readonly partialReasons: readonly PartialReason[]; readonly oversizedFiles: number }
);

function searchSummary(output: SearchCodeOutput): string {
    const count = `${output.matches.length} matching source line${output.matches.length === 1 ? "" : "s"}`;
    if (!output.truncated) {
        return output.matches.length === 0
            ? "Search complete: no matches in the searchable files in scope."
            : `Found ${count}.`;
    }
    const reasons = output.partialReasons.map(reason => reason === "file_too_large"
        ? `skipped ${output.oversizedFiles} file${output.oversizedFiles === 1 ? "" : "s"} over ${MAX_FILE_BYTES / 1024} KiB`
        : reason.replaceAll("_", " "));
    const summary = `Partial search: ${count} returned (${reasons.join("; ")}).`;
    if (output.oversizedFiles > 0) {
        return `${summary} Narrowing the search cannot include oversized files. If authorized, inspect known candidates by line range.`;
    }
    if (output.partialReasons.includes("result_limit") || output.partialReasons.includes("result_byte_limit")) {
        return `${summary} Narrow the directory or query.`;
    }
    if (output.partialReasons.some(reason => reason !== "entry_unavailable" && reason !== "depth_limit")) {
        return `${summary} Narrow the search directory.`;
    }
    return summary;
}

function excludedPath(path: string): boolean {
    return path.split("/").some(part => part.normalize("NFKC").startsWith(".")) || protectedFilePath(path);
}

function excludedDirectory(path: string): boolean {
    return excludedPath(path) || path.split("/").some(part => skippedDirectories.has(part.normalize("NFKC").toLowerCase()));
}

function comparePaths(left: string, right: string): number {
    return left < right ? -1 : left > right ? 1 : 0;
}

function directoryOrder(name: string): number {
    const position = sourceDirectories.indexOf(name);
    return position === -1 ? sourceDirectories.length : position;
}

function snippetOf(line: string, matchStart: number): string {
    if (line.length <= MAX_SNIPPET_LENGTH) return line;
    const start = Math.max(0, matchStart - 32);
    const end = start + MAX_SNIPPET_LENGTH;
    return (start > 0 ? "…" : "") + line.slice(start, end) + (end < line.length ? "…" : "");
}

function isRootUnusable(error: unknown): boolean {
    return error instanceof WorkspaceEntryError &&
        (error.code === "root_missing" || error.code === "root_unmounted" || error.code === "entry_unavailable");
}

function unavailable(error: unknown): ToolObservation {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR" || code === "entry_not_regular" || code === "root_missing") {
        return { kind: "failure", code: "SEARCH_PATH_NOT_FOUND", message: "Search directory is not available.", retryable: false };
    }
    if (code === "ELOOP" || code === "EACCES" || code === "EPERM" || code === "entry_denied") {
        return { kind: "failure", code: "SEARCH_PATH_ACCESS_DENIED", message: "Search directory is not accessible.", retryable: false };
    }
    return { kind: "failure", code: "SEARCH_CODE_UNAVAILABLE", message: "Cannot verify the workspace search directory.", retryable: false };
}

/**
 * 在宿主解析并授权的单一工作区执行根中进行有界正文搜索。
 *
 * @remarks
 * 直接遍历固定范围，不使用 Shell、子进程、网络或环境变量。排除隐藏、受保护、依赖和
 * 构建目录，以及链接与非 UTF-8、私钥、超限文件。用安全句柄复核目录和文件。只读、
 * 无持久状态；每次调用独立，部分结果不提供游标。
 *
 * @example
 * ```ts
 * const tool = new SearchCodeTool("/projects/my-worktree");
 * const registered = createToolRegistration(tool);
 * ```
 */
export class SearchCodeTool implements BoundTool<SearchCodeInput> {
    readonly definition: BoundToolDefinition<SearchCodeInput> = {
        id: SEARCH_CODE_TOOL_ID,
        description: "Search local workspace source text for a literal and return matching file paths, line numbers and excerpts.",
        discoveryAliases: [
            "search code", "code search", "search source", "source search", "search source code",
            "search repository", "search the repository", "search repo", "repository search", "search file contents",
            "grep", "ripgrep", "rg", "搜索代码", "代码搜索", "搜索源码", "源码搜索", "搜索仓库", "搜索文件内容",
        ],
        inputBinding: searchCodeInputBinding,
        isReadOnly: true,
    };

    readonly replayPolicy = "safe" as const;
    readonly parallelRead = true;
    private readonly workspaceRoot: string;

    /** @param workspaceRoot - 宿主确定并规范化的执行根；不能来自模型参数。 */
    constructor(workspaceRoot: string) {
        if (workspaceRoot.trim() === "") throw new Error("workspaceRoot must be non-empty");
        this.workspaceRoot = resolve(workspaceRoot);
    }

    /** 拒绝命令式参数与不合法或不可搜索的根相对路径。 */
    validate(input: SearchCodeInput): ToolValidationResult {
        if (input.query.trim() === "" || /[\x00-\x1f\x7f]/u.test(input.query)
            || Buffer.byteLength(input.query) > MAX_QUERY_BYTES) {
            return invalidInput("query must be a non-blank, single-line literal of at most 256 bytes.", ["query"]);
        }
        const path = input.path;
        if (path !== undefined && path !== "."
            && (path.trim() === "" || !validRelativePath(path, false)
                || path.split("/").length > MAX_DEPTH || excludedDirectory(path))) {
            return invalidInput("path must be a searchable workspace-relative directory.", ["path"]);
        }
        return { ok: true };
    }

    /** 搜索工作区局部快照；取消向上抛出，额度不足返回明确标记的部分结果。 */
    async execute(request: ToolExecutionRequest<SearchCodeInput>, control?: ExecutionControl): Promise<ToolObservation> {
        const startedAt = performance.now();
        const check = () => {
            throwIfAborted(control);
            if (performance.now() - startedAt >= SEARCH_TIME_MS) throw new SearchBudgetExceeded("time_limit");
        };
        throwIfAborted(control);
        const { input } = request;
        const path = input.path === "." ? "" : input.path ?? "";
        const maxResults = input.maxResults ?? DEFAULT_MAX_RESULTS;
        let root: VerifiedWorkspaceRoot;
        try {
            // 执行根由宿主绑定；受管 worktree 可以位于 .lazygoal 下，仅检查根内相对路径。
            const info = await lstat(this.workspaceRoot, { bigint: true });
            if (info.isSymbolicLink()) throw new WorkspaceEntryError("entry_denied");
            if (!info.isDirectory()) throw new WorkspaceEntryError("entry_not_regular");
            root = { path: this.workspaceRoot, dev: info.dev, ino: info.ino };
        } catch (error) {
            throwIfAborted(control);
            return unavailable(error);
        }

        const pending = [{ path, depth: path === "" ? 0 : path.split("/").length, order: 0 }];
        const matches: SearchCodeMatch[] = [];
        let scannedEntries = 0;
        let scannedFiles = 0;
        let reservedBytes = 0;
        let resultBytes = 2;
        let oversizedFiles = 0;
        const partialReasons = new Set<PartialReason>();

        try {
            while (pending.length > 0) {
                check();
                const directory = pending.pop()!;
                try {
                    const result = await withVerifiedWorkspaceEntry(root, directory.path, true, async ({ path: full, stats, handle }) => {
                        const hits: SearchCodeMatch[] = [];
                        const children: typeof pending = [];
                        let limit: SearchLimit | undefined;
                        let oversized = 0;
                        try {
                            const dir = await opendir(process.platform === "linux" ? `/proc/self/fd/${handle.fd}` : full);
                            const entries: Dirent[] = [];
                            for await (const entry of dir) {
                                check();
                                if (scannedEntries === MAX_ENTRIES) throw new SearchBudgetExceeded("entry_limit");
                                scannedEntries += 1;
                                entries.push(entry);
                            }

                            // 重用已验证目录的身份，从它读直接子项，不为每个文件重新逐段打开整条根路径。
                            const directoryRoot = { path: full, dev: stats.dev, ino: stats.ino };
                            for (const entry of entries.sort((a, b) => comparePaths(a.name, b.name))) {
                                check();
                                const relative = directory.path === "" ? entry.name : `${directory.path}/${entry.name}`;
                                if (!validRelativePath(relative, false) || relative.includes("\uFFFD") || excludedPath(relative)) continue;
                                if (entry.isDirectory()) {
                                    if (excludedDirectory(relative)) continue;
                                    if (directory.depth < MAX_DEPTH) {
                                        children.push({ path: relative, depth: directory.depth + 1, order: directoryOrder(entry.name) });
                                    } else {
                                        partialReasons.add("depth_limit");
                                    }
                                    continue;
                                }
                                if (!entry.isFile() || !sourceExtension.test(entry.name)) continue;
                                if (scannedFiles === MAX_FILES) throw new SearchBudgetExceeded("file_limit");
                                scannedFiles += 1;

                                let text: string | undefined | null;
                                try {
                                    text = await withVerifiedWorkspaceEntry(directoryRoot, entry.name, false, async (file) => {
                                        // 超限时返回 null 而不抛错，确保文件和父目录身份复核后才计数。
                                        if (file.stats.size > MAX_FILE_BYTES) return null;
                                        // 即使读取随后失败，也保守计入此次读取额度（含一个验证 EOF 的字节）。
                                        reservedBytes += Number(file.stats.size) + 1;
                                        if (reservedBytes > MAX_SCAN_BYTES) throw new SearchBudgetExceeded("scan_byte_limit");
                                        const bytes = await readVerifiedWorkspaceBytes(file, MAX_FILE_BYTES, check);
                                        return decodeWorkspaceUtf8(bytes);
                                    });
                                } catch (error) {
                                    throwIfAborted(control);
                                    if (error instanceof SearchBudgetExceeded || isRootUnusable(error)) throw error;
                                    partialReasons.add("entry_unavailable");
                                    continue;
                                }
                                if (text === null) {
                                    oversized += 1;
                                    continue;
                                }
                                if (text === undefined || containsPrivateKeyText(text)) continue;

                                for (const [offset, line] of text.split(/\r?\n/u).entries()) {
                                    check();
                                    const foundAt = line.indexOf(input.query);
                                    if (foundAt === -1) continue;
                                    const hit = { path: relative, line: offset + 1, text: snippetOf(line, foundAt) };
                                    resultBytes += Buffer.byteLength(JSON.stringify(hit)) + 1;
                                    if (matches.length + hits.length === maxResults) throw new SearchBudgetExceeded("result_limit");
                                    if (resultBytes > MAX_RESULTS_BYTES) throw new SearchBudgetExceeded("result_byte_limit");
                                    hits.push(hit);
                                }
                            }
                        } catch (error) {
                            if (!(error instanceof SearchBudgetExceeded)) throw error;
                            limit = error.reason;
                        }
                        return { hits, children, limit, oversized };
                    });
                    // 只有完整的目录身份复核通过，才公开这一目录内已找到的片段。
                    matches.push(...result.hits);
                    if (result.oversized > 0) {
                        oversizedFiles += result.oversized;
                        partialReasons.add("file_too_large");
                    }
                    if (result.limit !== undefined) {
                        partialReasons.add(result.limit);
                        break;
                    }
                    result.children.sort((a, b) => b.order - a.order || comparePaths(b.path, a.path));
                    pending.push(...result.children);
                } catch (error) {
                    throwIfAborted(control);
                    if (directory.path === path || isRootUnusable(error)) return unavailable(error);
                    partialReasons.add("entry_unavailable");
                }
            }
        } catch (error) {
            throwIfAborted(control);
            if (!(error instanceof SearchBudgetExceeded)) return unavailable(error);
            partialReasons.add(error.reason);
        }

        matches.sort((a, b) => comparePaths(a.path, b.path) || a.line - b.line);
        throwIfAborted(control);
        const output: SearchCodeOutput = {
            matches, scannedEntries, scannedFiles,
            ...(partialReasons.size === 0
                ? { truncated: false }
                : { truncated: true, partialReasons: [...partialReasons], oversizedFiles }),
        };
        return { kind: "success", output, summary: searchSummary(output) };
    }
}

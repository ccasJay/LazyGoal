import { createHash } from "node:crypto";
import type { BigIntStats } from "node:fs";
import { lstat, realpath, readdir } from "node:fs/promises";
import { join, posix } from "node:path";
import { performance } from "node:perf_hooks";
import { decodeWorkspaceUtf8, protectedFilePath, validRelativePath } from "./protected-workspace-file";
import {
    WorkspaceEntryError,
    readVerifiedWorkspaceBytes,
    withVerifiedWorkspaceEntry,
    type VerifiedWorkspaceRoot,
} from "./verified-workspace-entry";

/** `tool_finished` 工作区增量最多保留的条目数。 */
export const WORKSPACE_DELTA_MAX_ENTRIES = 100;
/** `tool_finished` 工作区增量最多保留的原因数。 */
export const WORKSPACE_DELTA_MAX_REASONS = 12;

const DEFAULT_MAX_SCAN_ENTRIES = 12_000;
const DEFAULT_MAX_SCAN_DEPTH = 24;
const DEFAULT_MAX_SCAN_DURATION_MS = 1_500;
const DEFAULT_MAX_HINT_PATHS = 64;
const DEFAULT_MAX_DIGEST_FILES = 32;
const DEFAULT_MAX_DIGEST_BYTES_PER_FILE = 256 * 1024;
const DEFAULT_MAX_DIGEST_TOTAL_BYTES = 1024 * 1024;
const MAX_OMITTED = 1_000_000;
const EXCLUDED_DIRECTORIES = new Set(["node_modules", "coverage", ".cache"]);
const GENERATED_DIRECTORIES = new Set(["dist", "build", "out", "target", "generated", "__generated__", ".next"]);
const DIGEST_PATTERN = /^[a-f0-9]{64}$/u;

/**
 * 工作区增量对本次动作可观察范围的覆盖程度。
 *
 * @remarks
 * `complete` 表示在声明的观察范围内完成了核对；`partial` 表示有界扫描、未支持条目或
 * 不完整范围使部分结果无法获得；`unavailable` 缺少完整基线、根目录被替换或采集被取消。
 */
export type WorkspaceDeltaCoverage = "complete" | "partial" | "unavailable";

/**
 * 工作区增量与执行动作之间的归属关系。
 *
 * @remarks
 * 只有 `action` 表示顺序执行的单一动作可独占本次变化；`batch` 表示并发动作、后台进程
 * 或程序范围使变化不能归给单一动作；`uncertain` 表示覆盖不完整或来源不可判定；
 * `aggregate` 是程序结算对外层动作的汇总，不独立计入动作产物。
 */
export type WorkspaceDeltaAttribution = "action" | "batch" | "uncertain" | "aggregate";
/** 工作区增量所属执行范围。 */
export type WorkspaceDeltaScope = "action" | "batch" | "program";

/**
 * 单条工作区变化的分类。
 *
 * @remarks
 * `renamed` 只在同一文件节点身份从旧路径移动到新路径且配对唯一时产生；`generated`
 * 是按生成目录约定识别的构建或生成产物；`uncertain` 表示只能确认路径受影响而无法
 * 安全判定变化种类或来源。
 */
export type WorkspaceChangeKind = "created" | "modified" | "deleted" | "renamed" | "generated" | "uncertain";

/**
 * 条目变化的采集来源。
 *
 * @remarks
 * `tool` 来自工具逐文件返回的核验引用；`hint` 表示经调用方给出的受控路径范围收窄后
 * 由元数据核验确认；`metadata` 表示工作区元数据扫描比较。
 */
export type WorkspaceDeltaSource = "tool" | "hint" | "metadata";

/** 工作区增量中可录音的有限原因编码。 */
export type WorkspaceDeltaReason =
    | "aborted"
    | "unsupported-platform"
    | "baseline-incomplete"
    | "root-changed"
    | "scan-changed"
    | "scan-time-limit"
    | "scan-entry-limit"
    | "scan-depth-limit"
    | "concurrent-activity"
    | "background-activity"
    | "program-scope"
    | "hint-rejected"
    | "excluded-changed"
    | "unsupported-entry"
    | "exact-ref-unavailable"
    | "entry-limit"
    | "digest-budget"
    | "binary-content"
    | "oversized-content"
    | "unreadable-content";

const REASON_ORDER: readonly WorkspaceDeltaReason[] = [
    "aborted",
    "unsupported-platform",
    "baseline-incomplete",
    "root-changed",
    "scan-changed",
    "scan-time-limit",
    "scan-entry-limit",
    "scan-depth-limit",
    "concurrent-activity",
    "background-activity",
    "program-scope",
    "hint-rejected",
    "excluded-changed",
    "unsupported-entry",
    "exact-ref-unavailable",
    "entry-limit",
    "digest-budget",
    "binary-content",
    "oversized-content",
    "unreadable-content",
];

/**
 * 单条工作区变化的元数据摘要；不包含文件正文。
 *
 * @remarks
 * 文本文件只保留有界 SHA-256 摘要；二进制、超出单文件或总量预算、读取失败的文件
 * 以显式未知原因记录。删除条目不携带摘要，重命名条目的摘要是移动后的文件内容。
 *
 * @example
 * ```ts
 * const content: WorkspaceDeltaContent = {
 *   kind: "digest",
 *   before: null,
 *   after: "a".repeat(64),
 * };
 * ```
 */
export type WorkspaceDeltaContent =
    | {
        readonly kind: "digest";
        /** 旧版本摘要；`null` 表示确认创建。缺失表示未采集旧版本。 */
        readonly before?: string | null;
        /** 新版本摘要；缺失表示文件已删除或未采集。 */
        readonly after?: string | null;
    }
    | {
        readonly kind: "unknown";
        /** 无法给出摘要的显式原因。 */
        readonly reason: "binary" | "oversized" | "unreadable" | "budget";
    };

/**
 * 工作区增量中的一条路径变化。
 *
 * @example
 * ```ts
 * const entry: WorkspaceDeltaEntry = {
 *   path: "src/new-file.ts",
 *   kind: "created",
 *   source: "metadata",
 *   content: { kind: "digest", before: null, after: "a".repeat(64) },
 * };
 * ```
 */
export interface WorkspaceDeltaEntry {
    /** 变化后的相对路径；删除条目为原路径。 */
    readonly path: string;
    /** 变化种类；生成目录中的普通变化归为 `generated`。 */
    readonly kind: WorkspaceChangeKind;
    /** 仅重命名条目存在：移动前的相对路径。 */
    readonly previousPath?: string;
    /** 采集来源；不包含文件正文。 */
    readonly source: WorkspaceDeltaSource;
    /** 可选的有界内容摘要或显式未知原因。 */
    readonly content?: WorkspaceDeltaContent;
}

/**
 * 一次工具尝试或程序结算的工作区增量元数据。
 *
 * @remarks
 * `coverage` 描述路径观察的完整性，`attribution` 与 `scope` 描述变化能否归给单一
 * 动作。结果始终有界且不含文件正文；它只进入 `tool_finished` 元数据，不进入模型
 * 输入、检索正文或 Goal 快照。
 *
 * @example
 * ```ts
 * const delta: WorkspaceDelta = {
 *   coverage: "complete",
 *   attribution: "action",
 *   scope: "action",
 *   entries: [],
 *   omitted: 0,
 *   reasons: [],
 * };
 * ```
 */
export interface WorkspaceDelta {
    readonly coverage: WorkspaceDeltaCoverage;
    readonly attribution: WorkspaceDeltaAttribution;
    readonly scope: WorkspaceDeltaScope;
    readonly entries: readonly WorkspaceDeltaEntry[];
    /** 因条目上限未列出的已确认变化数。 */
    readonly omitted: number;
    /** 有界、去重的覆盖或归属原因编码。 */
    readonly reasons: readonly WorkspaceDeltaReason[];
}

/**
 * 工具逐文件核验过的精确版本引用，形状与 `FileChangeRef` 一致。
 *
 * @example
 * ```ts
 * const ref: WorkspaceExactChangeRef = { path: "a.txt", before: null, after: "a".repeat(64) };
 * ```
 */
export interface WorkspaceExactChangeRef {
    readonly path: string;
    readonly before: string | null;
    readonly after: string | null;
}

/**
 * 工作区增量采集的有界预算。
 *
 * @remarks
 * 省略字段使用模块默认值；调用方设置的预算仍会被限制在协议允许的最大条目与
 * 原因数内。`maxScanDurationMs` 为 `0` 表示扫描立即因时间预算不足结束。
 *
 * @example
 * ```ts
 * const limits: WorkspaceObservationLimits = { maxScanEntries: 500, maxScanDurationMs: 500 };
 * ```
 */
export interface WorkspaceObservationLimits {
    /** 单次扫描读取的目录条目总数上限。 */
    readonly maxScanEntries?: number;
    /** 单次扫描允许进入的目录深度。 */
    readonly maxScanDepth?: number;
    /** 单次扫描时间预算（毫秒）。 */
    readonly maxScanDurationMs?: number;
    /** 最终增量最多列出的条目数。 */
    readonly maxDeltaEntries?: number;
    /** 单次动作最多接受的提示路径数。 */
    readonly maxHintPaths?: number;
    /** 最多读取摘要的变更文件数。 */
    readonly maxDigestFiles?: number;
    /** 单个文件摘要读取的字节上限。 */
    readonly maxDigestBytesPerFile?: number;
    /** 本次增量摘要读取的总字节上限。 */
    readonly maxDigestTotalBytes?: number;
}

/**
 * 调用方给出的受控变更范围提示。
 *
 * @remarks
 * `paths` 是工作区相对文件或目录前缀；调用方必须保证其覆盖本动作在工作区内可能
 * 写入的全部路径。非空提示会把基线与增量扫描收窄到这些路径；空列表或全部无效时
 * 回退为完整工作区扫描。提示不授予文件访问权，受保护路径、排除目录、绝对路径与
 * 越界路径会被拒绝。
 *
 * @example
 * ```ts
 * const hints: WorkspaceObservationHints = { paths: ["src", "tests/fixture.ts"] };
 * ```
 */
export interface WorkspaceObservationHints {
    readonly paths: readonly string[];
}

/**
 * 宿主为一次动作提供受控路径提示时收到的只读查询。
 *
 * @example
 * ```ts
 * const query: WorkspaceChangeHintQuery = {
 *   goalId: "goal-1",
 *   runId: "run-1",
 *   actionId: "action-1",
 *   toolId: "bash",
 *   input: { command: "printf ok > out.txt" },
 * };
 * ```
 */
export interface WorkspaceChangeHintQuery {
    readonly goalId: string;
    readonly runId: string;
    readonly actionId: string;
    readonly toolId: string;
    /** 已校验的工具输入；由提示实现按自身工具知识解释。 */
    readonly input: unknown;
    readonly signal?: AbortSignal;
}

/**
 * 可选的宿主提示来源；返回空列表表示不提供范围收窄。
 *
 * @example
 * ```ts
 * const source: WorkspaceChangeHintSource = {
 *   paths: (query) => query.toolId === "bash" ? ["out.txt"] : [],
 * };
 * ```
 */
export interface WorkspaceChangeHintSource {
    /**
     * @param query - 当前动作身份、工具输入与取消信号。
     * @returns 工作区相对路径或目录前缀列表；实现不得授予访问权限。
     */
    paths(query: WorkspaceChangeHintQuery): readonly string[] | Promise<readonly string[]>;
}

/**
 * 工作区基线捕获选项。
 *
 * @example
 * ```ts
 * const options: WorkspaceObservationOptions = { hints: { paths: ["src"] } };
 * ```
 */
export interface WorkspaceObservationOptions {
    readonly signal?: AbortSignal;
    readonly hints?: WorkspaceObservationHints;
    readonly limits?: WorkspaceObservationLimits;
}

/**
 * 工作区基线的公开摘要；完整元数据只保存在模块内部的弱引用表中。
 *
 * @remarks
 * 基线只保存受支持文件与目录的身份和修改元数据，不保存文件正文或路径正文之外的
 * 内容。`coverage` 不是 `complete` 时，后续增量采集返回 `unavailable` 并记录
 * `baseline-incomplete`，不会把未完整观察过的文件误报为创建或删除。
 *
 * @example
 * ```ts
 * const baseline = await captureWorkspaceBaseline(root);
 * console.log(baseline.coverage, baseline.reasons);
 * ```
 */
export interface WorkspaceBaseline {
    readonly coverage: WorkspaceDeltaCoverage;
    readonly reasons: readonly WorkspaceDeltaReason[];
    readonly omitted: number;
}

/**
 * 业务检查运行后收集工作区增量的选项。
 *
 * @remarks
 * `exactChanges` 非空或为空数组时直接以工具核验引用生成结果，不扫描工作区；
 * `"unavailable"` 显式声明精确引用不可用。精确引用不完整时传入
 * `exactChangesIncomplete`。没有精确引用时使用基线捕获时的范围提示与预算。
 *
 * @example
 * ```ts
 * const delta = await collectWorkspaceDelta(baseline, {
 *   concurrentActivity: true,
 * });
 * ```
 */
export interface WorkspaceDeltaCollectOptions extends Pick<WorkspaceObservationOptions, "signal" | "limits" | "hints"> {
    /** 工具核验的精确变更引用；`"unavailable"` 表示无法取得。 */
    readonly exactChanges?: readonly WorkspaceExactChangeRef[] | "unavailable";
    /** 精确引用的采集过程有失败，当前列表可能不完整。 */
    readonly exactChangesIncomplete?: boolean;
    /** 采集窗口内存在重叠的进程内工作区动作。 */
    readonly concurrentActivity?: boolean;
    /** 采集窗口内存在已受理或运行中的后台进程。 */
    readonly backgroundActivity?: boolean;
    /** 当前调用发生在 `execute_program` 子调用范围内。 */
    readonly program?: boolean;
}

interface FileIdentity {
    readonly dev: bigint;
    readonly ino: bigint;
    readonly size: bigint;
    readonly mode: bigint;
    readonly mtimeNs: bigint;
    readonly ctimeNs: bigint;
}

interface ResolvedLimits {
    readonly maxScanEntries: number;
    readonly maxScanDepth: number;
    readonly maxScanDurationMs: number;
    readonly maxDeltaEntries: number;
    readonly maxHintPaths: number;
    readonly maxDigestFiles: number;
    readonly maxDigestBytesPerFile: number;
    readonly maxDigestTotalBytes: number;
}

interface BaselineData {
    readonly root: VerifiedWorkspaceRoot;
    readonly files: ReadonlyMap<string, FileIdentity>;
    readonly unsupported: ReadonlyMap<string, FileIdentity>;
    readonly excluded: ReadonlyMap<string, FileIdentity>;
    readonly invalidNames: boolean;
    readonly hints: readonly string[] | undefined;
    readonly limits: ResolvedLimits;
}

const baselineStore = new WeakMap<WorkspaceBaseline, BaselineData>();

type ScanStopReason =
    | "aborted"
    | "unsupported-platform"
    | "root-changed"
    | "scan-changed"
    | "scan-time-limit"
    | "scan-entry-limit"
    | "scan-depth-limit";

class WorkspaceScanStop extends Error {
    constructor(readonly reason: ScanStopReason) {
        super(reason);
    }
}

interface ScanOutput {
    readonly files: Map<string, FileIdentity>;
    readonly unsupported: Map<string, FileIdentity>;
    readonly excluded: Map<string, FileIdentity>;
    invalidNames: boolean;
    readonly reasons: Set<WorkspaceDeltaReason>;
    fatal?: WorkspaceDeltaReason;
}

function resolveLimits(input: WorkspaceObservationLimits | undefined): ResolvedLimits {
    const numberOr = (value: number | undefined, fallback: number, minimum = 0, maximum = Number.MAX_SAFE_INTEGER) =>
        value !== undefined && Number.isFinite(value) && value >= minimum
            ? Math.min(maximum, Math.floor(value))
            : fallback;
    return {
        maxScanEntries: numberOr(input?.maxScanEntries, DEFAULT_MAX_SCAN_ENTRIES),
        maxScanDepth: numberOr(input?.maxScanDepth, DEFAULT_MAX_SCAN_DEPTH),
        maxScanDurationMs: numberOr(input?.maxScanDurationMs, DEFAULT_MAX_SCAN_DURATION_MS),
        maxDeltaEntries: Math.min(WORKSPACE_DELTA_MAX_ENTRIES, numberOr(input?.maxDeltaEntries, WORKSPACE_DELTA_MAX_ENTRIES, 1)),
        maxHintPaths: Math.max(1, numberOr(input?.maxHintPaths, DEFAULT_MAX_HINT_PATHS, 1)),
        maxDigestFiles: numberOr(input?.maxDigestFiles, DEFAULT_MAX_DIGEST_FILES),
        maxDigestBytesPerFile: numberOr(input?.maxDigestBytesPerFile, DEFAULT_MAX_DIGEST_BYTES_PER_FILE),
        maxDigestTotalBytes: numberOr(input?.maxDigestTotalBytes, DEFAULT_MAX_DIGEST_TOTAL_BYTES),
    };
}

function identityOf(stats: BigIntStats): FileIdentity {
    return {
        dev: stats.dev,
        ino: stats.ino,
        size: stats.size,
        mode: stats.mode,
        mtimeNs: stats.mtimeNs,
        ctimeNs: stats.ctimeNs,
    };
}

function identityKey(identity: FileIdentity): string {
    return [identity.dev, identity.ino, identity.size, identity.mode, identity.mtimeNs, identity.ctimeNs].map(String).join(":");
}

function inodeKey(identity: FileIdentity): string {
    return `${String(identity.dev)}:${String(identity.ino)}`;
}

function isGeneratedPath(path: string): boolean {
    return path.toLowerCase().split("/").some((segment) => GENERATED_DIRECTORIES.has(segment));
}

function hasExcludedSegment(path: string): boolean {
    return path.split("/").some((segment) => EXCLUDED_DIRECTORIES.has(segment));
}

function normalizeHints(
    paths: readonly string[],
    maxHintPaths: number,
): { readonly paths: readonly string[]; readonly rejected: boolean } {
    const accepted = new Set<string>();
    let rejected = false;
    for (const raw of paths) {
        if (accepted.size >= maxHintPaths) {
            rejected = true;
            break;
        }
        if (!validRelativePath(raw, false) || protectedFilePath(raw) || hasExcludedSegment(raw)) {
            rejected = true;
            continue;
        }
        accepted.add(raw);
    }
    return { paths: [...accepted].sort(), rejected };
}

function boundReasons(reasons: Iterable<WorkspaceDeltaReason>): readonly WorkspaceDeltaReason[] {
    const present = new Set(reasons);
    return REASON_ORDER.filter((reason) => present.has(reason)).slice(0, WORKSPACE_DELTA_MAX_REASONS);
}

function baselineObject(
    coverage: WorkspaceDeltaCoverage,
    reasons: Iterable<WorkspaceDeltaReason>,
    omitted: number,
    data?: BaselineData,
): WorkspaceBaseline {
    const baseline: WorkspaceBaseline = {
        coverage,
        reasons: boundReasons(reasons),
        omitted: Math.min(MAX_OMITTED, Math.max(0, Math.trunc(omitted))),
    };
    if (data !== undefined) baselineStore.set(baseline, data);
    return baseline;
}

function workspacePlatformSupported(): boolean {
    return process.platform === "linux" || process.platform === "darwin";
}

function classifyScanError(error: unknown): ScanStopReason {
    if (error instanceof WorkspaceScanStop) return error.reason;
    if (error instanceof WorkspaceEntryError) {
        switch (error.code) {
            case "root_missing":
            case "root_unmounted":
                return "root-changed";
            case "entry_unavailable":
                return "unsupported-platform";
            case "entry_changed":
                return "scan-changed";
            default:
                return "scan-changed";
        }
    }
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    if (code === "EACCES" || code === "EPERM" || code === "ENOENT" || code === "ENOTDIR"
        || code === "ELOOP" || code === "ENAMETOOLONG") {
        return "scan-changed";
    }
    return "scan-changed";
}

async function scanDirectory(
    root: VerifiedWorkspaceRoot,
    directory: string,
    output: ScanOutput,
    limits: ResolvedLimits,
    signal: AbortSignal | undefined,
    startedAt: number,
    counters: { entries: number },
): Promise<readonly string[]> {
    const guard = (): void => {
        if (signal?.aborted) throw new WorkspaceScanStop("aborted");
        if (performance.now() - startedAt >= limits.maxScanDurationMs) {
            throw new WorkspaceScanStop("scan-time-limit");
        }
    };
    guard();
    return withVerifiedWorkspaceEntry(root, directory, true, async ({ handle, path: full, stats }) => {
        const anchor = process.platform === "linux" ? `/proc/self/fd/${handle.fd}` : full;
        const entries = await readdir(anchor, { withFileTypes: true });
        counters.entries += entries.length;
        if (counters.entries > limits.maxScanEntries) throw new WorkspaceScanStop("scan-entry-limit");
        guard();
        const next: string[] = [];
        for (const entry of entries.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
            guard();
            const relative = posix.join(directory, entry.name);
            if (entry.name.includes("\uFFFD") || !validRelativePath(relative, false)) {
                output.invalidNames = true;
                output.reasons.add("unsupported-entry");
                continue;
            }
            if (protectedFilePath(relative)) continue;
            let info: BigIntStats;
            try {
                info = await lstat(join(anchor, entry.name), { bigint: true });
            } catch {
                throw new WorkspaceScanStop("scan-changed");
            }
            if (EXCLUDED_DIRECTORIES.has(entry.name)) {
                if (info.isDirectory()) output.excluded.set(relative, identityOf(info));
                else output.unsupported.set(relative, identityOf(info));
                continue;
            }
            if (info.isSymbolicLink()) {
                output.unsupported.set(relative, identityOf(info));
                continue;
            }
            if (info.isDirectory()) {
                next.push(relative);
                continue;
            }
            if (!info.isFile() || info.nlink !== 1n) {
                output.unsupported.set(relative, identityOf(info));
                continue;
            }
            output.files.set(relative, identityOf(info));
        }
        const after = await handle.stat({ bigint: true });
        if (after.mtimeNs !== stats.mtimeNs || after.ctimeNs !== stats.ctimeNs) {
            throw new WorkspaceScanStop("scan-changed");
        }
        return next;
    });
}

async function inspectHintFile(
    root: VerifiedWorkspaceRoot,
    relative: string,
    output: ScanOutput,
): Promise<"file" | "directory" | "unsupported" | "missing"> {
    const slash = relative.lastIndexOf("/");
    const parent = slash < 0 ? "" : relative.slice(0, slash);
    const name = slash < 0 ? relative : relative.slice(slash + 1);
    return withVerifiedWorkspaceEntry(root, parent, true, async ({ handle, path: full }) => {
        const anchor = process.platform === "linux" ? `/proc/self/fd/${handle.fd}` : full;
        let info: BigIntStats;
        try {
            info = await lstat(join(anchor, name), { bigint: true });
        } catch (error) {
            const code = (error as NodeJS.ErrnoException).code;
            if (code === "ENOENT" || code === "ENOTDIR") return "missing";
            throw error;
        }
        if (info.isDirectory()) return "directory";
        if (info.isSymbolicLink() || !info.isFile() || info.nlink !== 1n) {
            output.unsupported.set(relative, identityOf(info));
            return "unsupported";
        }
        output.files.set(relative, identityOf(info));
        return "file";
    }).catch((error: unknown) => {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === "ENOENT" || code === "ENOTDIR") return "missing" as const;
        throw error;
    });
}

async function scanWorkspace(
    root: VerifiedWorkspaceRoot,
    hints: readonly string[] | undefined,
    limits: ResolvedLimits,
    signal: AbortSignal | undefined,
    startedAt: number,
): Promise<ScanOutput> {
    const output: ScanOutput = {
        files: new Map(),
        unsupported: new Map(),
        excluded: new Map(),
        invalidNames: false,
        reasons: new Set(),
    };
    if (!workspacePlatformSupported()) {
        output.fatal = "unsupported-platform";
        output.reasons.add("unsupported-platform");
        return output;
    }
    const counters = { entries: 0 };
    const scanTree = async (start: readonly { readonly path: string; readonly depth: number }[]): Promise<void> => {
        let frontier = [...start];
        while (frontier.length > 0) {
            const next: { path: string; depth: number }[] = [];
            for (const directory of frontier) {
                if (directory.depth > limits.maxScanDepth) throw new WorkspaceScanStop("scan-depth-limit");
                const children = await scanDirectory(
                    root, directory.path, output, limits, signal, startedAt, counters,
                );
                for (const child of children) next.push({ path: child, depth: directory.depth + 1 });
            }
            frontier = next;
        }
    };
    try {
        if (signal?.aborted) throw new WorkspaceScanStop("aborted");
        if (performance.now() - startedAt >= limits.maxScanDurationMs) {
            throw new WorkspaceScanStop("scan-time-limit");
        }
        if (hints === undefined) {
            await scanTree([{ path: "", depth: 0 }]);
        } else {
            for (const hint of hints) {
                if (signal?.aborted) throw new WorkspaceScanStop("aborted");
                if (performance.now() - startedAt >= limits.maxScanDurationMs) {
                    throw new WorkspaceScanStop("scan-time-limit");
                }
                const inspected = await inspectHintFile(root, hint, output);
                if (inspected === "directory") {
                    await scanTree([{ path: hint, depth: hint.split("/").length }]);
                }
            }
        }
    } catch (error) {
        const reason = classifyScanError(error);
        output.fatal = reason;
        output.reasons.add(reason);
    }
    return output;
}

/**
 * 捕获绑定工作区根目录的有界元数据基线。
 *
 * @remarks
 * 只读取根目录及受支持普通文件的身份与修改元数据，不读取文件正文；跳过受保护路径、
 * 排除目录与符号链接/非普通文件/硬链接等不支持条目。取消、预算不足、根目录变化或
 * 平台不支持时返回覆盖不足的基线而不是抛出异常。失败不会修改工作区或工具结果。
 *
 * @param root - 工作区根目录；内部解析真实路径并绑定节点身份。
 * @param options - 可选的取消信号、受控范围提示与预算。
 * @returns 基线摘要；完整数据保存在模块内部且不持久化。
 * @example
 * ```ts
 * const baseline = await captureWorkspaceBaseline("/workspace/project");
 * ```
 */
export async function captureWorkspaceBaseline(
    root: string,
    options: WorkspaceObservationOptions = {},
): Promise<WorkspaceBaseline> {
    const limits = resolveLimits(options.limits);
    const reasons = new Set<WorkspaceDeltaReason>();
    if (options.signal?.aborted) {
        reasons.add("aborted");
        return baselineObject("unavailable", reasons, 0);
    }
    let hints: readonly string[] | undefined;
    if (options.hints !== undefined && options.hints.paths.length > 0) {
        const normalized = normalizeHints(options.hints.paths, limits.maxHintPaths);
        if (normalized.rejected) {
            reasons.add("hint-rejected");
        } else if (normalized.paths.length > 0) {
            hints = normalized.paths;
        }
    }
    const startedAt = performance.now();
    try {
        const realRoot = await realpath(root);
        if (options.signal?.aborted) {
            reasons.add("aborted");
            return baselineObject("unavailable", reasons, 0);
        }
        const original = await lstat(realRoot, { bigint: true });
        if (!original.isDirectory()) {
            reasons.add("root-changed");
            return baselineObject("unavailable", reasons, 0);
        }
        if (!workspacePlatformSupported()) {
            reasons.add("unsupported-platform");
            return baselineObject("unavailable", reasons, 0);
        }
        const verifiedRoot: VerifiedWorkspaceRoot = { path: realRoot, dev: original.dev, ino: original.ino };
        const scan = await scanWorkspace(verifiedRoot, hints, limits, options.signal, startedAt);
        for (const reason of scan.reasons) reasons.add(reason);
        if (scan.fatal !== undefined) {
            const unavailable = scan.fatal === "aborted"
                || scan.fatal === "root-changed"
                || scan.fatal === "unsupported-platform";
            return baselineObject(unavailable ? "unavailable" : "partial", reasons, 0);
        }
        const after = await lstat(realRoot, { bigint: true });
        if (after.dev !== original.dev || after.ino !== original.ino || await realpath(realRoot) !== realRoot) {
            reasons.add("root-changed");
            return baselineObject("unavailable", reasons, 0);
        }
        if (hints === undefined
            && (after.mtimeNs !== original.mtimeNs || after.ctimeNs !== original.ctimeNs)) {
            reasons.add("scan-changed");
            return baselineObject("partial", reasons, 0);
        }
        if (hints === undefined
            && (options.signal?.aborted || performance.now() - startedAt >= limits.maxScanDurationMs)) {
            reasons.add(options.signal?.aborted ? "aborted" : "scan-time-limit");
            return baselineObject("partial", reasons, 0);
        }
        const data: BaselineData = {
            root: verifiedRoot,
            files: scan.files,
            unsupported: scan.unsupported,
            excluded: scan.excluded,
            invalidNames: scan.invalidNames,
            hints,
            limits,
        };
        return baselineObject("complete", reasons, 0, data);
    } catch {
        reasons.add("scan-changed");
        return baselineObject("unavailable", reasons, 0);
    }
}

function digestValid(value: string | null): boolean {
    return value === null || DIGEST_PATTERN.test(value);
}

function exactKind(before: string | null, after: string | null): WorkspaceChangeKind | undefined {
    if (before === after) return undefined;
    if (before === null) return after === null ? undefined : "created";
    if (after === null) return "deleted";
    return "modified";
}

function buildExactDelta(
    refs: readonly WorkspaceExactChangeRef[],
    options: WorkspaceDeltaCollectOptions,
    limits: ResolvedLimits,
): WorkspaceDelta {
    const merged = new Map<string, { before: string | null; after: string | null }>();
    const reasons = new Set<WorkspaceDeltaReason>();
    let invalid = false;
    for (const ref of refs) {
        if (!validRelativePath(ref.path, false) || protectedFilePath(ref.path)
            || !digestValid(ref.before) || !digestValid(ref.after)
            || (ref.before === null && ref.after === null)) {
            invalid = true;
            continue;
        }
        const existing = merged.get(ref.path);
        if (existing === undefined) {
            merged.set(ref.path, { before: ref.before, after: ref.after });
        } else {
            existing.after = ref.after;
        }
    }
    const entries: WorkspaceDeltaEntry[] = [];
    for (const path of [...merged.keys()].sort()) {
        const change = merged.get(path)!;
        const kind = exactKind(change.before, change.after);
        if (kind === undefined) continue;
        entries.push({
            path,
            kind: isGeneratedPath(path) && kind !== "renamed" ? "generated" : kind,
            source: "tool",
            content: { kind: "digest", before: change.before, after: change.after },
        });
    }
    let omitted = 0;
    if (entries.length > limits.maxDeltaEntries) {
        omitted = entries.length - limits.maxDeltaEntries;
        entries.length = limits.maxDeltaEntries;
        reasons.add("entry-limit");
    }
    const incomplete = invalid || options.exactChangesIncomplete === true;
    if (incomplete) reasons.add("exact-ref-unavailable");
    return finalizeDelta({
        coverage: incomplete || omitted > 0 ? "partial" : "complete",
        entries,
        omitted,
        reasons,
    }, options);
}

function finalizeDelta(
    input: {
        readonly coverage: WorkspaceDeltaCoverage;
        readonly entries: readonly WorkspaceDeltaEntry[];
        readonly omitted: number;
        readonly reasons: Iterable<WorkspaceDeltaReason>;
    },
    options: Pick<WorkspaceDeltaCollectOptions, "concurrentActivity" | "backgroundActivity" | "program">,
): WorkspaceDelta {
    const reasons = new Set(input.reasons);
    if (options.concurrentActivity) reasons.add("concurrent-activity");
    if (options.backgroundActivity) reasons.add("background-activity");
    if (options.program) reasons.add("program-scope");
    const scope: WorkspaceDeltaScope = options.program
        ? "program"
        : options.concurrentActivity || options.backgroundActivity ? "batch" : "action";
    let attribution: WorkspaceDeltaAttribution;
    if (options.concurrentActivity || options.backgroundActivity || options.program) attribution = "batch";
    else if (input.coverage !== "complete") attribution = "uncertain";
    else attribution = "action";
    return {
        coverage: input.coverage,
        attribution,
        scope,
        entries: [...input.entries],
        omitted: Math.min(MAX_OMITTED, Math.max(0, Math.trunc(input.omitted))),
        reasons: boundReasons(reasons),
    };
}

interface DigestState {
    files: number;
    remainingBytes: number;
    readonly reasons: Set<WorkspaceDeltaReason>;
    raced: boolean;
}

async function readDigestContent(
    root: VerifiedWorkspaceRoot,
    path: string,
    kind: WorkspaceChangeKind,
    limits: ResolvedLimits,
    state: DigestState,
    signal: AbortSignal | undefined,
    startedAt: number,
): Promise<WorkspaceDeltaContent> {
    const file = await lstat(join(root.path, path), { bigint: true }).catch(() => undefined);
    if (file === undefined || !file.isFile()) {
        return { kind: "unknown", reason: "unreadable" };
    }
    if (file.size > BigInt(limits.maxDigestBytesPerFile)) {
        state.reasons.add("oversized-content");
        return { kind: "unknown", reason: "oversized" };
    }
    if (state.files >= limits.maxDigestFiles || BigInt(state.remainingBytes) < file.size) {
        state.reasons.add("digest-budget");
        return { kind: "unknown", reason: "budget" };
    }
    state.files += 1;
    state.remainingBytes -= Number(file.size);
    try {
        return await withVerifiedWorkspaceEntry(root, path, false, async (entry) => {
            if (signal?.aborted) throw new WorkspaceScanStop("aborted");
            if (performance.now() - startedAt >= limits.maxScanDurationMs) {
                throw new WorkspaceScanStop("scan-time-limit");
            }
            const check = (): void => {
                if (signal?.aborted) throw new WorkspaceScanStop("aborted");
                if (performance.now() - startedAt >= limits.maxScanDurationMs) {
                    throw new WorkspaceScanStop("scan-time-limit");
                }
            };
            let bytes: Buffer;
            try {
                bytes = await readVerifiedWorkspaceBytes(entry, limits.maxDigestBytesPerFile, check);
            } catch (error) {
                if (error instanceof WorkspaceEntryError && error.code === "entry_too_large") {
                    state.reasons.add("oversized-content");
                    return { kind: "unknown", reason: "oversized" } as const;
                }
                throw error;
            }
            if (decodeWorkspaceUtf8(bytes) === undefined) {
                state.reasons.add("binary-content");
                return { kind: "unknown", reason: "binary" } as const;
            }
            const after = createHash("sha256").update(bytes).digest("hex");
            return {
                kind: "digest",
                ...(kind === "created" ? { before: null } : {}),
                after,
            } as const;
        });
    } catch (error) {
        if (error instanceof WorkspaceScanStop) {
            if (error.reason === "aborted") state.reasons.add("aborted");
            else if (error.reason === "scan-time-limit") state.reasons.add("scan-time-limit");
            state.raced = true;
            return { kind: "unknown", reason: "unreadable" };
        }
        if (error instanceof WorkspaceEntryError
            && (error.code === "entry_changed" || error.code === "root_unmounted" || error.code === "root_missing")) {
            state.reasons.add("scan-changed");
            state.raced = true;
        } else {
            state.reasons.add("unreadable-content");
        }
        return { kind: "unknown", reason: "unreadable" };
    }
}

/**
 * 与基线比较并返回有界工作区增量；精确引用优先，不读取或输出文件正文。
 *
 * @remarks
 * 传入 `exactChanges` 时直接按工具核验引用生成结果，不扫描工作区；否则需要
 * `captureWorkspaceBaseline` 返回的完整基线。扫描失败、预算不足、根目录变化或并发
 * 写入竞争会记录 `partial`/`unavailable` 与原因编码，不抛出异常，也不修改工作区。
 * 并发、后台进程与程序子调用通过归属字段显式标记，供后续进度判断排除不可独占
 * 归属的变化。
 *
 * @param baseline - 基线捕获结果；提供精确引用时可省略。
 * @param options - 精确引用、取消信号、预算、范围提示与归属上下文。
 * @returns 有界、内容无关的工作区增量。
 * @example
 * ```ts
 * const delta = await collectWorkspaceDelta(baseline);
 * console.log(delta.coverage, delta.entries);
 * ```
 */
export async function collectWorkspaceDelta(
    baseline: WorkspaceBaseline | undefined,
    options: WorkspaceDeltaCollectOptions = {},
): Promise<WorkspaceDelta> {
    const limits = resolveLimits(options.limits);
    if (options.exactChanges !== undefined) {
        if (options.exactChanges === "unavailable") {
            return finalizeDelta({
                coverage: "unavailable",
                entries: [],
                omitted: 0,
                reasons: ["exact-ref-unavailable"],
            }, options);
        }
        return buildExactDelta(options.exactChanges, options, limits);
    }
    if (baseline === undefined) {
        return finalizeDelta({
            coverage: "unavailable",
            entries: [],
            omitted: 0,
            reasons: ["baseline-incomplete"],
        }, options);
    }
    const baselineReasons = new Set<WorkspaceDeltaReason>(baseline.reasons);
    const data = baselineStore.get(baseline);
    if (baseline.coverage !== "complete" || data === undefined) {
        baselineReasons.add("baseline-incomplete");
        return finalizeDelta({
            coverage: "unavailable",
            entries: [],
            omitted: 0,
            reasons: baselineReasons,
        }, options);
    }
    if (options.signal?.aborted) {
        baselineReasons.add("aborted");
        return finalizeDelta({
            coverage: "unavailable",
            entries: [],
            omitted: 0,
            reasons: baselineReasons,
        }, options);
    }
    const startedAt = performance.now();
    try {
        const before = await lstat(data.root.path, { bigint: true });
        if (!before.isDirectory() || before.dev !== data.root.dev || before.ino !== data.root.ino
            || await realpath(data.root.path) !== data.root.path) {
            baselineReasons.add("root-changed");
            return finalizeDelta({
                coverage: "unavailable",
                entries: [],
                omitted: 0,
                reasons: baselineReasons,
            }, options);
        }
        const scan = await scanWorkspace(data.root, data.hints, limits, options.signal, startedAt);
        const reasons = new Set<WorkspaceDeltaReason>(baselineReasons);
        for (const reason of scan.reasons) reasons.add(reason);
        if (scan.fatal !== undefined) {
            return finalizeDelta({
                coverage: scan.fatal === "root-changed"
                    || scan.fatal === "unsupported-platform"
                    || scan.fatal === "aborted"
                    ? "unavailable" : "partial",
                entries: [],
                omitted: 0,
                reasons,
            }, options);
        }
        const afterRoot = await lstat(data.root.path, { bigint: true });
        if (!afterRoot.isDirectory() || afterRoot.dev !== data.root.dev || afterRoot.ino !== data.root.ino
            || await realpath(data.root.path) !== data.root.path) {
            reasons.add("root-changed");
            return finalizeDelta({
                coverage: "unavailable",
                entries: [],
                omitted: 0,
                reasons,
            }, options);
        }
        if (data.hints === undefined
            && (afterRoot.mtimeNs !== before.mtimeNs || afterRoot.ctimeNs !== before.ctimeNs)) {
            reasons.add("scan-changed");
            return finalizeDelta({
                coverage: "partial",
                entries: [],
                omitted: 0,
                reasons,
            }, options);
        }
        const source: WorkspaceDeltaSource = data.hints === undefined ? "metadata" : "hint";
        const entries: WorkspaceDeltaEntry[] = [];
        let degraded = data.invalidNames || scan.invalidNames;
        if (degraded) reasons.add("unsupported-entry");

        const modified: string[] = [];
        const created: string[] = [];
        const deleted: string[] = [];
        const paths = new Set([
            ...data.files.keys(), ...scan.files.keys(),
            ...data.unsupported.keys(), ...scan.unsupported.keys(),
        ]);
        for (const path of [...paths].sort()) {
            const beforeFile = data.files.get(path);
            const afterFile = scan.files.get(path);
            const beforeUnsupported = data.unsupported.get(path);
            const afterUnsupported = scan.unsupported.get(path);
            if (beforeFile !== undefined && afterFile !== undefined) {
                if (identityKey(beforeFile) !== identityKey(afterFile)) modified.push(path);
                continue;
            }
            if (beforeFile !== undefined && afterFile === undefined) {
                if (afterUnsupported !== undefined) {
                    entries.push({ path, kind: "uncertain", source });
                    reasons.add("unsupported-entry");
                    degraded = true;
                } else if (beforeUnsupported === undefined) {
                    deleted.push(path);
                }
                continue;
            }
            if (beforeFile === undefined && afterFile !== undefined) {
                if (beforeUnsupported !== undefined) {
                    entries.push({ path, kind: "uncertain", source });
                    reasons.add("unsupported-entry");
                    degraded = true;
                } else if (afterUnsupported === undefined) {
                    created.push(path);
                }
                continue;
            }
            if (beforeUnsupported !== undefined || afterUnsupported !== undefined) {
                if (beforeUnsupported !== undefined && afterUnsupported !== undefined
                    && identityKey(beforeUnsupported) === identityKey(afterUnsupported)) {
                    continue;
                }
                entries.push({ path, kind: "uncertain", source });
                reasons.add("unsupported-entry");
                degraded = true;
            }
        }

        // 只把唯一节点身份配对的删除项与创建项视为重命名，避免猜测相似内容。
        const deletedByInode = new Map<string, string[]>();
        const createdByInode = new Map<string, string[]>();
        for (const path of deleted) {
            const key = inodeKey(data.files.get(path)!);
            if (!deletedByInode.has(key)) deletedByInode.set(key, []);
            deletedByInode.get(key)!.push(path);
        }
        for (const path of created) {
            const key = inodeKey(scan.files.get(path)!);
            if (!createdByInode.has(key)) createdByInode.set(key, []);
            createdByInode.get(key)!.push(path);
        }
        const renamed = new Set<string>();
        const moved = new Set<string>();
        const renamedEntries: WorkspaceDeltaEntry[] = [];
        for (const [key, deletedPaths] of deletedByInode) {
            const createdPaths = createdByInode.get(key);
            if (deletedPaths.length !== 1 || createdPaths?.length !== 1) continue;
            const from = deletedPaths[0]!;
            const to = createdPaths[0]!;
            moved.add(from);
            renamed.add(to);
            renamedEntries.push({ path: to, kind: "renamed", previousPath: from, source });
        }
        for (const path of deleted) {
            if (moved.has(path)) continue;
            entries.push({ path, kind: isGeneratedPath(path) ? "generated" : "deleted", source });
        }
        for (const path of created) {
            if (renamed.has(path)) continue;
            entries.push({ path, kind: isGeneratedPath(path) ? "generated" : "created", source });
        }
        for (const path of modified) {
            entries.push({ path, kind: isGeneratedPath(path) ? "generated" : "modified", source });
        }
        entries.push(...renamedEntries);
        entries.sort((left, right) =>
            left.path < right.path ? -1 : left.path > right.path ? 1
                : (left.previousPath ?? "") < (right.previousPath ?? "") ? -1 : 1);

        for (const [path, beforeExcluded] of data.excluded) {
            const afterExcluded = scan.excluded.get(path);
            if (afterExcluded === undefined || identityKey(beforeExcluded) !== identityKey(afterExcluded)) {
                reasons.add("excluded-changed");
                degraded = true;
            }
        }
        for (const path of scan.excluded.keys()) {
            if (!data.excluded.has(path)) {
                reasons.add("excluded-changed");
                degraded = true;
            }
        }

        let omitted = 0;
        if (entries.length > limits.maxDeltaEntries) {
            omitted = entries.length - limits.maxDeltaEntries;
            entries.length = limits.maxDeltaEntries;
            reasons.add("entry-limit");
            degraded = true;
        }
        const digestState: DigestState = {
            files: 0,
            remainingBytes: limits.maxDigestTotalBytes,
            reasons,
            raced: false,
        };
        for (const [index, entry] of entries.entries()) {
            if (entry.kind === "deleted" || entry.kind === "uncertain") continue;
            if (scan.files.get(entry.path) === undefined) continue;
            if (options.signal?.aborted) {
                reasons.add("aborted");
                degraded = true;
                break;
            }
            if (performance.now() - startedAt >= limits.maxScanDurationMs) {
                reasons.add("scan-time-limit");
                degraded = true;
                break;
            }
            entries[index] = {
                ...entry,
                content: await readDigestContent(
                    data.root, entry.path, entry.kind, limits, digestState, options.signal, startedAt,
                ),
            };
        }
        if (digestState.raced) degraded = true;
        const coverage: WorkspaceDeltaCoverage = degraded ? "partial" : "complete";
        return finalizeDelta({ coverage, entries, omitted, reasons }, options);
    } catch {
        baselineReasons.add("scan-changed");
        return finalizeDelta({
            coverage: "partial",
            entries: [],
            omitted: 0,
            reasons: baselineReasons,
        }, options);
    }
}

/**
 * 汇总一个 `execute_program` 期间已记录的子调用增量。
 *
 * @remarks
 * 返回值标记为 `scope: "program"`、`attribution: "aggregate"`，用于外层程序事件
 * 的只读汇总，不代表单一动作独占产物；消费方不得与子调用的动作级条目重复计数。
 * 子调用覆盖不足会向上汇总为 `partial` 或 `unavailable`。
 *
 * @param deltas - 已提交子调用的工作区增量，按发生顺序。
 * @param limits - 可选的条目预算。
 * @returns 有界且去重的程序级汇总增量。
 * @example
 * ```ts
 * const summary = aggregateProgramWorkspaceDelta([childDelta]);
 * ```
 */
export function aggregateProgramWorkspaceDelta(
    deltas: readonly WorkspaceDelta[],
    limits?: Pick<WorkspaceObservationLimits, "maxDeltaEntries">,
): WorkspaceDelta {
    const maxEntries = resolveLimits(limits).maxDeltaEntries;
    if (deltas.length === 0) {
        return {
            coverage: "complete",
            attribution: "aggregate",
            scope: "program",
            entries: [],
            omitted: 0,
            reasons: [],
        };
    }
    let coverage: WorkspaceDeltaCoverage = "complete";
    if (deltas.every((delta) => delta.coverage === "unavailable")) coverage = "unavailable";
    else if (deltas.some((delta) => delta.coverage !== "complete")) coverage = "partial";
    const entriesByPath = new Map<string, WorkspaceDeltaEntry>();
    const reasons = new Set<WorkspaceDeltaReason>();
    let omitted = 0;
    for (const delta of deltas) {
        omitted += delta.omitted;
        for (const reason of delta.reasons) reasons.add(reason);
        for (const entry of delta.entries) entriesByPath.set(entry.path, entry);
    }
    const allEntries = [...entriesByPath.values()].sort((left, right) =>
        left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
    const entries = allEntries.slice(0, maxEntries);
    if (allEntries.length > entries.length) {
        omitted += allEntries.length - entries.length;
        reasons.add("entry-limit");
        if (coverage === "complete") coverage = "partial";
    }
    return {
        coverage,
        attribution: "aggregate",
        scope: "program",
        entries,
        omitted: Math.min(MAX_OMITTED, Math.max(0, Math.trunc(omitted))),
        reasons: boundReasons(reasons),
    };
}

function validationRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
    return Object.keys(value).every((key) => allowed.includes(key));
}

function deltaPathValid(value: unknown): value is string {
    return typeof value === "string" && validRelativePath(value, false) && !protectedFilePath(value);
}

function digestValueValid(value: unknown): value is string | null {
    return value === null || (typeof value === "string" && DIGEST_PATTERN.test(value));
}

function validateEntry(value: unknown): string | undefined {
    if (!validationRecord(value)) return "workspace delta entry must be an object";
    if (!hasOnlyKeys(value, ["path", "kind", "previousPath", "source", "content"])) {
        return "workspace delta entry has unknown fields";
    }
    if (!deltaPathValid(value.path)) return "workspace delta entry path is invalid";
    if (!["created", "modified", "deleted", "renamed", "generated", "uncertain"].includes(value.kind as string)) {
        return "workspace delta entry kind is invalid";
    }
    if (!["tool", "hint", "metadata"].includes(value.source as string)) {
        return "workspace delta entry source is invalid";
    }
    if (value.kind === "renamed") {
        if (!deltaPathValid(value.previousPath) || value.previousPath === value.path) {
            return "workspace delta renamed entry requires a distinct previousPath";
        }
    } else if (value.previousPath !== undefined) {
        return "workspace delta previousPath is only valid for renamed entries";
    }
    if (value.content !== undefined) {
        const content = value.content;
        if (!validationRecord(content)) return "workspace delta entry content must be an object";
        if (content.kind === "digest") {
            if (!hasOnlyKeys(content, ["kind", "before", "after"])) {
                return "workspace delta digest content has unknown fields";
            }
            if (content.before === undefined && content.after === undefined) {
                return "workspace delta digest content requires a version";
            }
            if ((content.before !== undefined && !digestValueValid(content.before))
                || (content.after !== undefined && !digestValueValid(content.after))) {
                return "workspace delta digest content is invalid";
            }
        } else if (content.kind === "unknown") {
            if (!hasOnlyKeys(content, ["kind", "reason"])) {
                return "workspace delta unknown content has unknown fields";
            }
            if (!["binary", "oversized", "unreadable", "budget"].includes(content.reason as string)) {
                return "workspace delta unknown content reason is invalid";
            }
        } else {
            return "workspace delta entry content kind is invalid";
        }
    }
    return undefined;
}

/**
 * 校验 `workspaceDelta` 轨迹元数据的结构与边界。
 *
 * @remarks
 * 只接受当前版本的字段与有限原因编码，拒绝未知字段、重复路径、越界条目数、
 * 非法相对路径与格式错误的摘要；不读取或校验文件内容。
 *
 * @param value - 来自 Trajectory 边界的未知值。
 * @returns 合法时为 `undefined`，否则为可定位的英文错误说明。
 * @example
 * ```ts
 * const error = workspaceDeltaValidationError(event.workspaceDelta);
 * ```
 */
export function workspaceDeltaValidationError(value: unknown): string | undefined {
    if (!validationRecord(value)) return "workspace delta must be an object";
    if (!hasOnlyKeys(value, ["coverage", "attribution", "scope", "entries", "omitted", "reasons"])) {
        return "workspace delta has unknown fields";
    }
    if (!["complete", "partial", "unavailable"].includes(value.coverage as string)) {
        return "workspace delta coverage is invalid";
    }
    if (!["action", "batch", "uncertain", "aggregate"].includes(value.attribution as string)) {
        return "workspace delta attribution is invalid";
    }
    if (!["action", "batch", "program"].includes(value.scope as string)) {
        return "workspace delta scope is invalid";
    }
    if (typeof value.omitted !== "number" || !Number.isSafeInteger(value.omitted)
        || value.omitted < 0 || value.omitted > MAX_OMITTED) {
        return "workspace delta omitted count is invalid";
    }
    if (!Array.isArray(value.reasons) || value.reasons.length > WORKSPACE_DELTA_MAX_REASONS) {
        return "workspace delta reasons exceed their limit";
    }
    const seenReasons = new Set<string>();
    for (const reason of value.reasons) {
        if (typeof reason !== "string" || !REASON_ORDER.includes(reason as WorkspaceDeltaReason)
            || seenReasons.has(reason)) {
            return "workspace delta reason is invalid";
        }
        seenReasons.add(reason);
    }
    if (!Array.isArray(value.entries) || value.entries.length > WORKSPACE_DELTA_MAX_ENTRIES) {
        return "workspace delta entries exceed their limit";
    }
    const seenPaths = new Set<string>();
    for (const entry of value.entries) {
        const error = validateEntry(entry);
        if (error !== undefined) return error;
        const path = (entry as { path: string }).path;
        if (seenPaths.has(path)) return "workspace delta entries contain duplicate paths";
        seenPaths.add(path);
    }
    return undefined;
}

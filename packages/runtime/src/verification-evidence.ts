import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { isRecord } from "../../contracts/src/index";
import {
    WorkspaceEntryError,
    containsPrivateKeyText,
    decodeWorkspaceUtf8,
    protectedFilePath,
    readVerifiedWorkspaceBytes,
    validRelativePath,
    verifyWorkspaceRoot,
    withVerifiedWorkspaceEntry,
    type WorkspaceDelta,
    type WorkspaceDeltaEntry,
} from "../../sandbox/src/index";
import type { Observation } from "./domain";
import { parseNodeTestInvocation, readNodeTestCounts, type NodeTestCounts } from "./goal-verification";
import { readAcceptanceAttemptOutput, readAcceptanceAttemptStamp, type CheckAttempt } from "./acceptance";
import { recordsFileChanges, type TrajectoryEvent } from "./trajectory";
import { buildStatus, checkResult, verificationKind } from "./verification-kind";

/** 结构化验证报告的唯一支持协议标识。 */
export const VERIFICATION_REPORT_PROTOCOL = "lazygoal-verification@1" as const;

/** 单次提取最多保留的验证证据记录数。 */
export const VERIFICATION_EVIDENCE_MAX_RECORDS = 48;

const MAX_REPORT_BYTES = 128 * 1024;
const MAX_FILE_DIGEST_BYTES = 64 * 1024;
const MAX_REPORT_ENTRIES_PER_ACTION = 4;
const MAX_REPORT_FILES = 8;
const MAX_ARTIFACT_PATHS = 16;
const MAX_SCOPE_ITEMS = 16;
const MAX_SCOPE_TEXT = 200;
const MAX_DIAGNOSTIC_CODES = 8;
const MAX_METRICS_PER_RECORD = 8;
const MAX_TEST_NAMES = 64;
const MAX_COMMAND_LENGTH = 512;
const MAX_STRUCTURED_CHECKS = 16;

const GENERATED_SEGMENTS = new Set([
    "node_modules", "coverage", ".cache", ".git", ".nyc_output", ".pytest_cache",
    ".mypy_cache", ".ruff_cache", ".tox", ".venv", "venv", ".turbo", ".parcel-cache",
    "__pycache__", "dist", "build", "out", "target", "generated", "__generated__",
    ".next", ".nuxt", ".svelte-kit",
]);
const TEMPORARY_SEGMENTS = new Set(["tmp", "temp", ".tmp", ".temp"]);

/**
 * 单条验证证据能够客观证明的命题类型；不同类型之间不互相替代。
 *
 * @example
 * ```ts
 * const kind: VerificationEvidenceProofKind = "test_result";
 * ```
 */
export type VerificationEvidenceProofKind =
    | "tool_executed"
    | "artifact_exists"
    | "artifact_content"
    | "build_result"
    | "test_result"
    | "behavior_result"
    | "numeric_metric"
    | "model_association";

/**
 * 验证证据的提取适配器来源。
 *
 * @example
 * ```ts
 * const adapter: VerificationEvidenceAdapter = "junit";
 * ```
 */
export type VerificationEvidenceAdapter =
    | "command"
    | "junit"
    | "json"
    | "build"
    | "artifact"
    | "file"
    | "metric"
    | "model";

/**
 * 验证证据自身的客观结论，不包含未经证明的推断。
 *
 * @example
 * ```ts
 * const status: VerificationEvidenceStatus = "unverified";
 * ```
 */
export type VerificationEvidenceStatus = "passed" | "failed" | "unverified";

/**
 * 证据相对当前工作区与已提交事实的时效。
 *
 * @example
 * ```ts
 * const freshness: VerificationEvidenceFreshness = "current";
 * ```
 */
export type VerificationEvidenceFreshness = "current" | "stale" | "unknown";

/**
 * 验证证据状态的有界原因编码；不携带原始输出或文件正文。
 *
 * @example
 * ```ts
 * const reason: VerificationEvidenceReason = "artifact_changed";
 * ```
 */
export type VerificationEvidenceReason =
    | "verified"
    | "execution_only"
    | "exists_metadata_only"
    | "command_failed"
    | "command_rejected"
    | "tests_failed"
    | "tests_skipped"
    | "no_tests"
    | "test_unverified"
    | "build_failed"
    | "build_unverified"
    | "behavior_failed"
    | "artifact_check_failed"
    | "artifact_check_unverified"
    | "metric_threshold_failed"
    | "metric_uncompared"
    | "metric_unit_mismatch"
    | "metric_missing"
    | "artifact_changed"
    | "artifact_missing"
    | "artifact_unreadable"
    | "artifact_oversized"
    | "artifact_not_regular"
    | "file_missing"
    | "protected_path"
    | "protected_content"
    | "invalid_path"
    | "report_oversized"
    | "report_binary"
    | "report_malformed"
    | "unsupported_protocol"
    | "unsupported_field"
    | "count_mismatch"
    | "invalid_value"
    | "no_checks"
    | "digest_mismatch"
    | "workspace_unavailable"
    | "history_partial"
    | "aborted"
    | "model_suggestion_only"
    | "unverified";

/** 证据时效判定的有界原因编码。 */
export type VerificationFreshnessReason =
    | "exact_stamp"
    | "no_later_source_change"
    | "generated_change_ignored"
    | "scope_disjoint"
    | "target_unchanged"
    | "later_source_change"
    | "workspace_changed"
    | "workspace_unavailable"
    | "history_partial"
    | "missing_stamp"
    | "artifact_changed"
    | "artifact_missing"
    | "model_suggestion"
    | "aborted"
    | "unverified";

/**
 * 证据作用域的内容无关投影；只含受限标识、路径与诊断码。
 *
 * @example
 * ```ts
 * const scope: VerificationEvidenceScope = {
 *     commands: ["node scripts/verify.mjs"], tests: ["unit"], paths: ["src/a.ts"],
 * };
 * ```
 */
export interface VerificationEvidenceScope {
    readonly commands?: readonly string[];
    readonly tests?: readonly string[];
    readonly paths?: readonly string[];
    readonly names?: readonly string[];
    readonly codes?: readonly string[];
}

/**
 * 测试或构建证据的有界计数。
 *
 * @example
 * ```ts
 * const counts: VerificationEvidenceCounts = { tests: 2, passed: 2, failed: 0, skipped: 0 };
 * ```
 */
export interface VerificationEvidenceCounts {
    readonly tests?: number;
    readonly passed?: number;
    readonly failed?: number;
    readonly skipped?: number;
    readonly errors?: number;
    readonly warnings?: number;
}

/**
 * 数值指标观测；未绑定目标时保持未比较，由验收条件完成阈值判断。
 *
 * @example
 * ```ts
 * const metric: VerificationMetricObservation = { name: "latency", value: 12, unit: "ms" };
 * ```
 */
export interface VerificationMetricObservation {
    readonly name: string;
    readonly value: number;
    readonly unit: string;
    readonly operator?: ">=" | "<=";
    readonly target?: number;
    readonly status?: VerificationEvidenceStatus;
}

/**
 * 已核验文件的存在与内容摘要；不包含文件正文。
 *
 * @example
 * ```ts
 * const artifact: VerificationArtifactSummary = { path: "out.json", bytes: 2, kind: "text", digest: "a".repeat(64) };
 * ```
 */
export interface VerificationArtifactSummary {
    readonly path: string;
    readonly bytes: number;
    readonly digest?: string;
    readonly kind: "text" | "binary" | "oversized" | "unknown";
}

/**
 * 证据的来源边界，区分工具收据、结构化报告、只读文件与模型建议。
 *
 * @example
 * ```ts
 * const provenance: VerificationEvidenceProvenance = "structured_report";
 * ```
 */
export type VerificationEvidenceProvenance =
    | "tool_receipt"
    | "structured_report"
    | "verified_workspace_read"
    | "model_suggestion";

/**
 * 一条内容无关、可重建的验证证据记录。
 *
 * @remarks
 * `proofKind` 描述证据能证明的命题，`status` 只描述该证据本身的结果，`freshness` 描述它
 * 是否仍适用于当前工作区。模型关联记录始终为未验证建议；过期证据保留可见但不能使条件
 * 通过。记录不保存原始工具输出、完整文件正文或模型解释。
 *
 * @example
 * ```ts
 * const record: VerificationEvidenceRecord = {
 *     id: "ve_abc", proofKind: "test_result", adapter: "junit", status: "passed",
 *     reason: "verified", scope: { tests: ["unit"] }, counts: { tests: 1, passed: 1, failed: 0, skipped: 0 },
 *     runId: "run-1", runNumber: 1, sequence: 5, eventSequences: [3, 4, 5],
 *     freshness: "current", freshnessReason: "no_later_source_change", provenance: "structured_report",
 * };
 * ```
 */
export interface VerificationEvidenceRecord {
    readonly id: string;
    readonly proofKind: VerificationEvidenceProofKind;
    readonly adapter: VerificationEvidenceAdapter;
    readonly status: VerificationEvidenceStatus;
    readonly reason: VerificationEvidenceReason;
    readonly scope: VerificationEvidenceScope;
    readonly counts?: VerificationEvidenceCounts;
    readonly metrics?: readonly VerificationMetricObservation[];
    readonly artifact?: VerificationArtifactSummary;
    readonly runId: string;
    readonly runNumber: number;
    readonly sequence: number;
    readonly startedSequence?: number;
    readonly watermark?: number;
    readonly actionId?: string;
    readonly toolId?: string;
    readonly eventSequences: readonly number[];
    readonly workspaceVersion?: string;
    readonly freshness: VerificationEvidenceFreshness;
    readonly freshnessReason?: VerificationFreshnessReason;
    readonly provenance: VerificationEvidenceProvenance;
}

/**
 * 同一 Run 的已提交事件输入。
 *
 * @example
 * ```ts
 * const run: VerificationEvidenceRun = { runId: "run-1", runNumber: 1, events: [] };
 * ```
 */
export interface VerificationEvidenceRun {
    readonly runId: string;
    readonly runNumber: number;
    readonly events: readonly TrajectoryEvent[];
}

/**
 * 模型提出、只用于建议关联的事件序号。
 *
 * @example
 * ```ts
 * const association: VerificationEvidenceModelAssociation = { runId: "run-1", runNumber: 1, sequence: 4 };
 * ```
 */
export interface VerificationEvidenceModelAssociation {
    readonly runId: string;
    readonly runNumber: number;
    readonly sequence: number;
    readonly stageId?: string;
}

/**
 * 验证证据提取的确定性输入；不包含模型调用或命令执行入口。
 *
 * @example
 * ```ts
 * const input: VerificationEvidenceInput = {
 *     currentRunId: "run-1", checks: [], runs: [{ runId: "run-1", runNumber: 1, events: [] }],
 * };
 * ```
 */
export interface VerificationEvidenceInput {
    readonly currentRunId: string;
    readonly checks: readonly CheckAttempt[];
    readonly runs: readonly VerificationEvidenceRun[];
    readonly rootPath?: string | undefined;
    readonly workspaceStamp?: string | undefined;
    readonly signal?: AbortSignal | undefined;
    readonly artifactPaths?: readonly string[] | undefined;
    readonly modelAssociations?: readonly VerificationEvidenceModelAssociation[] | undefined;
    readonly missingThroughRun?: number | undefined;
    readonly historyPartial?: boolean | undefined;
}

/**
 * 有界的证据数量摘要，用于进展评估、风险与模型投影。
 *
 * @example
 * ```ts
 * const summary: VerificationEvidenceSummary = {
 *     total: 2, current: 2, stale: 0, unknown: 0, passed: 2, failed: 0, unverified: 0,
 *     byProofKind: [{ proofKind: "test_result", count: 2 }],
 * };
 * ```
 */
export interface VerificationEvidenceSummary {
    readonly total: number;
    readonly current: number;
    readonly stale: number;
    readonly unknown: number;
    readonly passed: number;
    readonly failed: number;
    readonly unverified: number;
    readonly byProofKind: readonly { readonly proofKind: VerificationEvidenceProofKind; readonly count: number }[];
}

/**
 * JUnit 报告计数。
 *
 * @example
 * ```ts
 * const counts: JUnitCounts = { tests: 2, failures: 0, errors: 0, skipped: 0 };
 * ```
 */
export interface JUnitCounts {
    readonly tests: number;
    readonly failures: number;
    readonly errors: number;
    readonly skipped: number;
}

/**
 * JUnit XML 严格解析结果；失败只返回有界原因，不抛出异常。
 *
 * @example
 * ```ts
 * const parsed = parseJUnitReport("<testsuite tests=\"1\"/>");
 * if (parsed.ok) console.log(parsed.counts.tests);
 * ```
 */
export type JUnitParseResult =
    | {
        readonly ok: true;
        readonly counts: JUnitCounts;
        readonly testNames: readonly string[];
        readonly failedNames: readonly string[];
    }
    | { readonly ok: false; readonly reason: VerificationEvidenceReason };

/**
 * 结构化验证报告中显式声明的路径/测试/名称作用域。
 *
 * @example
 * ```ts
 * const scope: StructuredVerificationScope = { paths: ["src/app.ts"], names: ["feature.works"] };
 * ```
 */
export interface StructuredVerificationScope {
    readonly paths?: readonly string[];
    readonly tests?: readonly string[];
    readonly names?: readonly string[];
}

/**
 * 结构化验证报告中显式 test 检查。
 *
 * @example
 * ```ts
 * const check: StructuredTestCheck = {
 *     kind: "test", name: "unit", status: "passed",
 *     counts: { tests: 1, passed: 1, failed: 0, skipped: 0 },
 * };
 * ```
 */
export interface StructuredTestCheck {
    readonly kind: "test";
    readonly name: string;
    readonly status: "passed" | "failed";
    readonly counts: { readonly tests: number; readonly passed: number; readonly failed: number; readonly skipped: number };
    readonly scope?: StructuredVerificationScope;
}

/**
 * 结构化验证报告中显式 build 检查。
 *
 * @example
 * ```ts
 * const check: StructuredBuildCheck = { kind: "build", name: "compile", status: "passed", errors: 0, warnings: 0 };
 * ```
 */
export interface StructuredBuildCheck {
    readonly kind: "build";
    readonly name: string;
    readonly status: "passed" | "failed";
    readonly errors: number;
    readonly warnings: number;
    readonly scope?: StructuredVerificationScope;
}

/**
 * 结构化验证报告中显式 artifact 检查。
 *
 * @example
 * ```ts
 * const check: StructuredArtifactCheck = {
 *     kind: "artifact", name: "report", status: "passed", paths: ["out/report.json"], digests: [],
 * };
 * ```
 */
export interface StructuredArtifactCheck {
    readonly kind: "artifact";
    readonly name: string;
    readonly status: "passed" | "failed";
    readonly paths: readonly string[];
    readonly digests: readonly { readonly path: string; readonly sha256: string }[];
    readonly scope?: StructuredVerificationScope;
}

/**
 * 结构化验证报告中显式 behavior 检查。
 *
 * @example
 * ```ts
 * const check: StructuredBehaviorCheck = { kind: "behavior", name: "CLI answers", status: "passed" };
 * ```
 */
export interface StructuredBehaviorCheck {
    readonly kind: "behavior";
    readonly name: string;
    readonly status: "passed" | "failed";
    readonly scope?: StructuredVerificationScope;
}

/**
 * 结构化验证报告中显式 metric 检查；状态由 Runtime 按阈值计算。
 *
 * @example
 * ```ts
 * const check: StructuredMetricCheck = {
 *     kind: "metric", name: "latency", value: 12, unit: "ms", operator: "<=", target: 20, status: "passed",
 * };
 * ```
 */
export interface StructuredMetricCheck {
    readonly kind: "metric";
    readonly name: string;
    readonly value: number;
    readonly unit: string;
    readonly operator: ">=" | "<=";
    readonly target: number;
    readonly status: "passed" | "failed";
    readonly scope?: StructuredVerificationScope;
}

/**
 * 结构化验证报告中的一条显式检查。
 *
 * @example
 * ```ts
 * const check: StructuredVerificationCheck = { kind: "behavior", name: "works", status: "passed" };
 * ```
 */
export type StructuredVerificationCheck =
    | StructuredTestCheck
    | StructuredBuildCheck
    | StructuredArtifactCheck
    | StructuredBehaviorCheck
    | StructuredMetricCheck;

/**
 * 结构化 JSON 验证报告解析结果。
 *
 * @example
 * ```ts
 * const parsed = parseStructuredVerificationReport(JSON.stringify({
 *     protocol: VERIFICATION_REPORT_PROTOCOL,
 *     checks: [{ kind: "behavior", name: "works", status: "passed" }],
 * }));
 * ```
 */
export type StructuredVerificationReportResult =
    | { readonly ok: true; readonly checks: readonly StructuredVerificationCheck[] }
    | { readonly ok: false; readonly reason: VerificationEvidenceReason };

/**
 * 工具返回的 Node 测试收据；缺失工作区版本印记的记录不能证明当前文件状态。
 *
 * @example
 * ```ts
 * const receipt = readNodeTestResult(observation);
 * console.log(receipt?.counts?.passed);
 * ```
 */
export interface NodeTestReceipt {
    readonly exitCode: number;
    readonly counts: NodeTestCounts | null;
    readonly stamp: string | null;
}

function hash(value: unknown): string {
    return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
}

function stableId(parts: readonly unknown[]): string {
    return `ve_${hash(parts)}`;
}

function boundedText(value: string, limit = MAX_SCOPE_TEXT): string {
    return value.length > limit ? value.slice(0, limit) : value;
}

function uniqueStrings(values: readonly (string | undefined)[], limit = MAX_SCOPE_ITEMS): readonly string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const value of values) {
        if (value === undefined || value.length === 0) continue;
        const bounded = boundedText(value);
        if (seen.has(bounded)) continue;
        seen.add(bounded);
        result.push(bounded);
        if (result.length >= limit) break;
    }
    return result;
}

function boundedCount(value: number): number {
    return Math.min(999_999_999, Math.max(0, Math.trunc(value)));
}

function scopePathValid(path: string): boolean {
    return validRelativePath(path, false) && !protectedFilePath(path);
}

function pathSegments(path: string): readonly string[] {
    return path.replace(/^\.\//u, "").split("/").filter((segment) => segment.length > 0);
}

function isExcludedPath(path: string): boolean {
    const segments = pathSegments(path);
    if (segments.some((segment) => GENERATED_SEGMENTS.has(segment.toLowerCase()))) return true;
    if (segments.some((segment) => TEMPORARY_SEGMENTS.has(segment.toLowerCase()))) return true;
    const file = segments.at(-1) ?? "";
    return /(?:\.tmp|\.temp|\.swp|\.swo|\.bak|~)$/iu.test(file) || file === ".DS_Store";
}

function isCreditedChangePath(path: string): boolean {
    return scopePathValid(path) && !isExcludedPath(path);
}

function pathsIntersect(left: string, right: string): boolean {
    return left === right || left.startsWith(`${right}/`) || right.startsWith(`${left}/`);
}

function scopeCoversPath(recordPath: string, requiredPath: string): boolean {
    return recordPath === requiredPath || recordPath.startsWith(`${requiredPath}/`)
        || requiredPath.startsWith(`${recordPath}/`);
}

function countResult(value: unknown): NodeTestCounts | null {
    if (!isRecord(value)) return null;
    const { tests, passed, failed, skipped, cancelled, todo } = value;
    if (typeof tests !== "number" || typeof passed !== "number" || typeof failed !== "number"
        || typeof skipped !== "number" || typeof cancelled !== "number" || typeof todo !== "number"
        || ![tests, passed, failed, skipped, cancelled, todo].every((n) => n >= 0 && Number.isSafeInteger(n))
        || passed + failed + skipped + cancelled + todo !== tests) return null;
    return { tests, passed, failed, skipped, cancelled, todo };
}

/**
 * 从工具收据读取测试终报，缺少工作区印记的历史结果不能证明当前文件已通过。
 *
 * @param observation - 已提交工具观察。
 * @returns 可比较的退出码、测试计数与印记；无法识别时返回 `undefined`。
 * @example
 * ```ts
 * const receipt = readNodeTestResult({ kind: "success", summary: "ok", output: { exitCode: 0 } });
 * ```
 */
export function readNodeTestResult(observation: Observation): NodeTestReceipt | undefined {
    const data = observation.kind === "success" ? observation.output
        : observation.kind === "failure" && observation.code === "COMMAND_FAILED" ? observation.details : undefined;
    if (isRecord(data) && isRecord(data.nodeTestResult)) {
        const { exitCode, counts, workspaceStamp } = data.nodeTestResult;
        if (typeof exitCode !== "number" || !Number.isSafeInteger(exitCode) || exitCode < 0 || exitCode > 255
            || (observation.kind === "success") !== (exitCode === 0)) return undefined;
        const stamp = typeof workspaceStamp === "string" && /^workspace-v1:[0-9a-f]{64}$/u.test(workspaceStamp)
            ? workspaceStamp : null;
        return { exitCode, counts: countResult(counts), stamp };
    }
    if (observation.kind === "success" && isRecord(observation.output) && observation.output.exitCode === 0) {
        const stdout = observation.output.stdout;
        return { exitCode: 0, counts: typeof stdout === "string" ? readNodeTestCounts(stdout) ?? null : null, stamp: null };
    }
    if (observation.kind === "failure" && observation.code === "COMMAND_FAILED") {
        const status = /^Command exited with code ([1-9][0-9]{0,2})(?:$|: )/u.exec(observation.message);
        const exitCode = status === null ? 0 : Number(status[1]);
        if (exitCode !== 0 && exitCode <= 255) {
            return { exitCode, counts: readNodeTestCounts(observation.message) ?? null, stamp: null };
        }
    }
    return undefined;
}

function decodeXmlEntities(value: string): string | undefined {
    let bad = false;
    const decoded = value.replace(/&([^;]+);/gu, (whole, entity: string) => {
        switch (entity) {
            case "lt": return "<";
            case "gt": return ">";
            case "amp": return "&";
            case "quot": return "\"";
            case "apos": return "'";
            default: {
                const numeric = /^#(\d{1,7})$/u.exec(entity);
                const hex = /^#x([0-9a-fA-F]{1,6})$/u.exec(entity);
                if (numeric !== null) {
                    const code = Number(numeric[1]);
                    if (code > 0 && code <= 0x10ffff) return String.fromCodePoint(code);
                } else if (hex !== null) {
                    const code = Number.parseInt(hex[1]!, 16);
                    if (code > 0 && code <= 0x10ffff) return String.fromCodePoint(code);
                }
                bad = true;
                return whole;
            }
        }
    });
    return bad ? undefined : decoded;
}

interface XmlTag {
    readonly name: string;
    readonly attributes: Readonly<Record<string, string>>;
    readonly closing: boolean;
    readonly selfClosing: boolean;
}

function readXmlTag(xml: string, start: number): { readonly tag: XmlTag; readonly end: number } | { readonly error: VerificationEvidenceReason } {
    if (xml[start] !== "<") return { error: "report_malformed" };
    if (xml.startsWith("</", start)) {
        const end = xml.indexOf(">", start + 2);
        if (end < 0) return { error: "report_malformed" };
        const name = xml.slice(start + 2, end).trim();
        if (!/^[A-Za-z_][\w:.-]*$/u.test(name)) return { error: "report_malformed" };
        return { tag: { name, attributes: {}, closing: true, selfClosing: false }, end: end + 1 };
    }
    let cursor = start + 1;
    const nameMatch = /^[A-Za-z_][\w:.-]*/u.exec(xml.slice(cursor));
    if (nameMatch === null) return { error: "report_malformed" };
    const name = nameMatch[0];
    cursor += name.length;
    const attributes: Record<string, string> = {};
    const seen = new Set<string>();
    while (cursor < xml.length) {
        while (/\s/u.test(xml[cursor] ?? "")) cursor += 1;
        if (xml.startsWith("/>", cursor)) {
            return { tag: { name, attributes, closing: false, selfClosing: true }, end: cursor + 2 };
        }
        if (xml[cursor] === ">") {
            return { tag: { name, attributes, closing: false, selfClosing: false }, end: cursor + 1 };
        }
        const attr = /^([A-Za-z_][\w:.-]*)\s*=\s*("[^"<]*"|'[^'<]*')/u.exec(xml.slice(cursor));
        if (attr === null || seen.has(attr[1]!)) return { error: "report_malformed" };
        seen.add(attr[1]!);
        const decoded = decodeXmlEntities(attr[2]!.slice(1, -1));
        if (decoded === undefined) return { error: "report_malformed" };
        attributes[attr[1]!] = decoded;
        cursor += attr[0].length;
    }
    return { error: "report_malformed" };
}

function optionalXmlCount(attributes: Readonly<Record<string, string>>, key: string): number | undefined | null {
    const raw = attributes[key];
    if (raw === undefined) return undefined;
    if (!/^\d{1,9}$/u.test(raw.trim())) return null;
    return Number(raw);
}

function parsedXmlCounts(attributes: Readonly<Record<string, string>>): JUnitCounts | undefined | null {
    const tests = optionalXmlCount(attributes, "tests");
    if (tests === null || tests === undefined) return tests === null ? null : undefined;
    const failures = optionalXmlCount(attributes, "failures");
    const errors = optionalXmlCount(attributes, "errors");
    const skipped = optionalXmlCount(attributes, "skipped");
    if (failures === null || errors === null || skipped === null) return null;
    const counts = { tests, failures: failures ?? 0, errors: errors ?? 0, skipped: skipped ?? 0 };
    if (counts.failures + counts.errors + counts.skipped > counts.tests) return null;
    return counts;
}

/**
 * 严格、有界地解析 JUnit XML 计数；拒绝 DTD、实体声明、超大、畸形或计数不一致报告。
 *
 * @param xml - JUnit `<testsuites>` 或 `<testsuite>` 文本。
 * @returns 计数与有界测试名称；无效时返回稳定原因。
 * @example
 * ```ts
 * const parsed = parseJUnitReport("<testsuite tests=\"1\"><testcase name=\"ok\"/></testsuite>");
 * ```
 */
export function parseJUnitReport(xml: string): JUnitParseResult {
    if (typeof xml !== "string" || Buffer.byteLength(xml) > MAX_REPORT_BYTES) {
        return { ok: false, reason: "report_oversized" };
    }
    if (/<!(?:DOCTYPE|ENTITY|ELEMENT|ATTLIST)\b/iu.test(xml)) {
        return { ok: false, reason: "unsupported_protocol" };
    }
    let cursor = xml.charCodeAt(0) === 0xfeff ? 1 : 0;
    const stack: string[] = [];
    let rootName: string | undefined;
    let rootAttributes: Readonly<Record<string, string>> = {};
    const suites: { name: string; attributes: Readonly<Record<string, string>>; testcaseCount: number }[] = [];
    const currentTestcase: { name: string; failure: boolean; skipped: boolean }[] = [];
    const testNames: string[] = [];
    const failedNames: string[] = [];
    let testcaseIndex = 0;
    let rootClosed = false;
    while (cursor < xml.length) {
        if (/\s/u.test(xml[cursor] ?? "")) { cursor += 1; continue; }
        if (rootClosed) return { ok: false, reason: "report_malformed" };
        if (xml.startsWith("<!--", cursor)) {
            const end = xml.indexOf("-->", cursor + 4);
            if (end < 0) return { ok: false, reason: "report_malformed" };
            cursor = end + 3;
            continue;
        }
        if (xml.startsWith("<![CDATA[", cursor)) {
            if (stack.length === 0) return { ok: false, reason: "report_malformed" };
            const end = xml.indexOf("]]>", cursor + 9);
            if (end < 0) return { ok: false, reason: "report_malformed" };
            cursor = end + 3;
            continue;
        }
        if (xml.startsWith("<?", cursor)) {
            const end = xml.indexOf("?>", cursor + 2);
            if (end < 0) return { ok: false, reason: "report_malformed" };
            cursor = end + 2;
            continue;
        }
        if (xml.startsWith("<!", cursor)) return { ok: false, reason: "unsupported_protocol" };
        if (xml[cursor] !== "<") {
            const next = xml.indexOf("<", cursor);
            cursor = next < 0 ? xml.length : next;
            continue;
        }
        const parsed = readXmlTag(xml, cursor);
        if ("error" in parsed) return { ok: false, reason: parsed.error };
        const { tag, end } = parsed;
        cursor = end;
        if (tag.closing) {
            if (stack.at(-1) !== tag.name) return { ok: false, reason: "report_malformed" };
            stack.pop();
            if (tag.name === "testcase") {
                const testcase = currentTestcase.pop();
                if (testcase === undefined) return { ok: false, reason: "report_malformed" };
                if (testcase.failure) {
                    if (failedNames.length < MAX_TEST_NAMES) failedNames.push(boundedText(testcase.name, 120));
                }
                const lastSuite = suites.at(-1);
                if (lastSuite !== undefined) (lastSuite as { testcaseCount: number }).testcaseCount += 1;
            }
            if (stack.length === 0) rootClosed = true;
            continue;
        }
        if (stack.length === 0) {
            if (rootName !== undefined) return { ok: false, reason: "report_malformed" };
            rootName = tag.name;
            rootAttributes = tag.attributes;
            if (rootName !== "testsuites" && rootName !== "testsuite") return { ok: false, reason: "report_malformed" };
        }
        if (tag.name === "testsuite") {
            if (stack.length === 0 || stack.length === 1) {
                suites.push({ name: tag.attributes.name ?? "testsuite", attributes: tag.attributes, testcaseCount: 0 });
            }
        }
        if (tag.name === "testcase") {
            testcaseIndex += 1;
            const name = tag.attributes.name ?? tag.attributes.classname ?? `testcase-${testcaseIndex}`;
            if (testNames.length < MAX_TEST_NAMES) testNames.push(boundedText(name, 120));
            if (!tag.selfClosing) currentTestcase.push({ name, failure: false, skipped: false });
        }
        if (tag.name === "failure" || tag.name === "error") {
            const testcase = currentTestcase.at(-1);
            if (testcase === undefined) return { ok: false, reason: "report_malformed" };
            testcase.failure = true;
        }
        if (tag.name === "skipped") {
            const testcase = currentTestcase.at(-1);
            if (testcase !== undefined) testcase.skipped = true;
        }
        if (!tag.selfClosing) stack.push(tag.name);
        if (tag.selfClosing && stack.length === 0) rootClosed = true;
    }
    if (!rootClosed || stack.length !== 0 || rootName === undefined) return { ok: false, reason: "report_malformed" };
    let counts: JUnitCounts | undefined | null = parsedXmlCounts(rootAttributes);
    if (counts === null) return { ok: false, reason: "count_mismatch" };
    if (counts === undefined && rootName === "testsuites") {
        const suiteCounts = suites
            .map((suite) => parsedXmlCounts(suite.attributes))
            .filter((item): item is JUnitCounts => item !== undefined && item !== null);
        if (suites.some((suite) => parsedXmlCounts(suite.attributes) === null)) {
            return { ok: false, reason: "count_mismatch" };
        }
        if (suiteCounts.length > 0) {
            counts = suiteCounts.reduce((total, item) => ({
                tests: total.tests + item.tests,
                failures: total.failures + item.failures,
                errors: total.errors + item.errors,
                skipped: total.skipped + item.skipped,
            }), { tests: 0, failures: 0, errors: 0, skipped: 0 });
        }
    }
    const failureElements = failedNames.length;
    const testcaseCount = testcaseIndex;
    if (counts === undefined || counts === null) {
        if (testcaseCount === 0) return { ok: false, reason: "no_tests" };
        const failureCount = failedNames.length;
        counts = { tests: testcaseCount, failures: failureCount, errors: 0, skipped: 0 };
    }
    if (testcaseCount > 0 && counts.tests !== testcaseCount) return { ok: false, reason: "count_mismatch" };
    if (counts.failures + counts.errors > 0 && failureElements > counts.failures + counts.errors) {
        return { ok: false, reason: "count_mismatch" };
    }
    if (counts.tests === 0) return { ok: false, reason: "no_tests" };
    return { ok: true, counts, testNames, failedNames };
}

function validateScope(value: unknown): StructuredVerificationScope | undefined | null {
    if (value === undefined) return undefined;
    if (!isRecord(value) || Object.keys(value).some((key) => !["paths", "tests", "names"].includes(key))) return null;
    const validateStrings = (input: unknown, paths: boolean): readonly string[] | null | undefined => {
        if (input === undefined) return undefined;
        if (!Array.isArray(input) || input.length === 0 || input.length > MAX_SCOPE_ITEMS) return null;
        const result: string[] = [];
        for (const item of input) {
            if (typeof item !== "string" || item.trim().length === 0 || item.length > MAX_SCOPE_TEXT) return null;
            if (paths && !scopePathValid(item)) return null;
            result.push(item);
        }
        return result;
    };
    const paths = validateStrings(value.paths, true);
    const tests = validateStrings(value.tests, false);
    const names = validateStrings(value.names, false);
    if (paths === null || tests === null || names === null) return null;
    return {
        ...(paths === undefined ? {} : { paths }),
        ...(tests === undefined ? {} : { tests }),
        ...(names === undefined ? {} : { names }),
    };
}

function nonNegativeInteger(value: unknown): value is number {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function finiteNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
}

function parseStructuredCheck(value: unknown): StructuredVerificationCheck | VerificationEvidenceReason {
    if (!isRecord(value)) return "invalid_value";
    if (typeof value.kind !== "string" || typeof value.name !== "string"
        || value.name.trim().length === 0 || value.name.length > 120) return "invalid_value";
    const kind = value.kind;
    const scope = validateScope(value.scope);
    if (scope === null) return "invalid_value";
    const baseKeys = ["kind", "name", "scope"];
    const allowed = kind === "test" ? [...baseKeys, "status", "counts"]
        : kind === "build" ? [...baseKeys, "status", "errors", "warnings"]
            : kind === "artifact" ? [...baseKeys, "status", "paths", "digests"]
                : kind === "behavior" ? [...baseKeys, "status"]
                    : kind === "metric" ? [...baseKeys, "status", "value", "unit", "operator", "target"]
                        : undefined;
    if (allowed === undefined || Object.keys(value).some((key) => !allowed.includes(key))) {
        return "unsupported_field";
    }
    const withScope = scope === undefined ? {} : { scope };
    if (kind === "test") {
        if (value.status !== "passed" && value.status !== "failed") return "invalid_value";
        if (!isRecord(value.counts) || Object.keys(value.counts).some((key) => !["tests", "passed", "failed", "skipped"].includes(key))) {
            return "invalid_value";
        }
        const { tests, passed, failed, skipped } = value.counts;
        if (!nonNegativeInteger(tests) || !nonNegativeInteger(passed)
            || !nonNegativeInteger(failed) || !nonNegativeInteger(skipped)) return "invalid_value";
        if (tests === 0 || passed + failed + skipped !== tests) return "count_mismatch";
        if (value.status === "passed" && (failed > 0 || skipped > 0)) return "count_mismatch";
        if (value.status === "failed" && failed === 0) return "count_mismatch";
        return {
            kind: "test", name: value.name, status: value.status,
            counts: { tests, passed, failed, skipped }, ...withScope,
        };
    }
    if (kind === "build") {
        if (value.status !== "passed" && value.status !== "failed") return "invalid_value";
        const errors = value.errors ?? 0;
        const warnings = value.warnings ?? 0;
        if (!nonNegativeInteger(errors) || !nonNegativeInteger(warnings)) return "invalid_value";
        if (value.status === "passed" && errors > 0) return "count_mismatch";
        if (value.status === "failed" && errors === 0) return "count_mismatch";
        return { kind: "build", name: value.name, status: value.status, errors, warnings, ...withScope };
    }
    if (kind === "artifact") {
        if (value.status !== "passed" && value.status !== "failed") return "invalid_value";
        if (!Array.isArray(value.paths) || value.paths.length === 0 || value.paths.length > MAX_SCOPE_ITEMS) return "invalid_value";
        const paths: string[] = [];
        for (const path of value.paths) {
            if (typeof path !== "string" || !scopePathValid(path)) return "invalid_value";
            paths.push(path);
        }
        const digests: { path: string; sha256: string }[] = [];
        if (value.digests !== undefined) {
            if (!Array.isArray(value.digests) || value.digests.length === 0 || value.digests.length > MAX_SCOPE_ITEMS) return "invalid_value";
            for (const item of value.digests) {
                if (!isRecord(item) || Object.keys(item).some((key) => !["path", "sha256"].includes(key))
                    || typeof item.path !== "string" || !paths.includes(item.path)
                    || typeof item.sha256 !== "string" || !/^[a-f0-9]{64}$/u.test(item.sha256)) return "invalid_value";
                digests.push({ path: item.path, sha256: item.sha256 });
            }
        }
        return { kind: "artifact", name: value.name, status: value.status, paths, digests, ...withScope };
    }
    if (kind === "behavior") {
        if (value.status !== "passed" && value.status !== "failed") return "invalid_value";
        return { kind: "behavior", name: value.name, status: value.status, ...withScope };
    }
    if (kind === "metric") {
        if (!finiteNumber(value.value) || !finiteNumber(value.target)) return "invalid_value";
        if (typeof value.unit !== "string" || value.unit.length > 24 || !/^[a-zA-Z%/]*$/u.test(value.unit)) return "invalid_value";
        if (value.operator !== ">=" && value.operator !== "<=") return "invalid_value";
        const met = value.operator === ">=" ? value.value >= value.target : value.value <= value.target;
        const status = met ? "passed" as const : "failed" as const;
        if (value.status !== undefined && value.status !== status) return "count_mismatch";
        return {
            kind: "metric", name: value.name, value: value.value, unit: value.unit,
            operator: value.operator, target: value.target, status, ...withScope,
        };
    }
    return "invalid_value";
}

/**
 * 解析 `lazygoal-verification@1` 结构化验证报告；拒绝未知字段、未知协议、越界与不一致计数。
 *
 * @param text - JSON 文本；大小上限 128 KiB。
 * @returns 已验证的显式检查列表；无效时返回稳定原因。
 * @example
 * ```ts
 * const parsed = parseStructuredVerificationReport(JSON.stringify({
 *     protocol: VERIFICATION_REPORT_PROTOCOL,
 *     checks: [{ kind: "metric", name: "latency", value: 12, unit: "ms", operator: "<=", target: 20 }],
 * }));
 * ```
 */
export function parseStructuredVerificationReport(text: string): StructuredVerificationReportResult {
    if (typeof text !== "string" || Buffer.byteLength(text) > MAX_REPORT_BYTES) {
        return { ok: false, reason: "report_oversized" };
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        return { ok: false, reason: "report_malformed" };
    }
    if (!isRecord(parsed) || Object.keys(parsed).some((key) => !["protocol", "checks"].includes(key))) {
        return { ok: false, reason: "unsupported_field" };
    }
    if (parsed.protocol !== VERIFICATION_REPORT_PROTOCOL) return { ok: false, reason: "unsupported_protocol" };
    if (!Array.isArray(parsed.checks)) return { ok: false, reason: "invalid_value" };
    if (parsed.checks.length === 0) return { ok: false, reason: "no_checks" };
    if (parsed.checks.length > MAX_STRUCTURED_CHECKS) return { ok: false, reason: "invalid_value" };
    const checks: StructuredVerificationCheck[] = [];
    for (const raw of parsed.checks) {
        const result = parseStructuredCheck(raw);
        if (typeof result === "string") return { ok: false, reason: result };
        checks.push(result);
    }
    return { ok: true, checks };
}

/**
 * 从编译器或构建输出中提取有界错误/警告计数及诊断码；不保存原始输出或路径。
 *
 * @param output - 已提交命令输出文本。
 * @returns 有界计数与诊断码。
 * @example
 * ```ts
 * const diagnostics = parseBuildDiagnostics("src/a.ts(1,2): error TS2322: mismatch");
 * ```
 */
export function parseBuildDiagnostics(output: string): { readonly errors: number; readonly warnings: number; readonly codes: readonly string[] } {
    const lines = output.slice(0, MAX_REPORT_BYTES).split(/\r?\n/u);
    let errors = 0;
    let warnings = 0;
    const codes: string[] = [];
    const seen = new Set<string>();
    for (const line of lines) {
        if (/\berror\b/iu.test(line)) errors += 1;
        if (/\bwarning\b/iu.test(line)) warnings += 1;
        for (const match of line.matchAll(/\b(TS\d{1,6}|[A-Z][A-Z0-9_-]{1,12}\d{1,6})\b/gu)) {
            const code = match[1]!;
            if (seen.has(code) || codes.length >= MAX_DIAGNOSTIC_CODES) continue;
            seen.add(code);
            codes.push(code);
        }
        if (codes.length >= MAX_DIAGNOSTIC_CODES && errors > 999_999 && warnings > 999_999) break;
    }
    return { errors: boundedCount(errors), warnings: boundedCount(warnings), codes };
}

interface SourceChange {
    readonly runNumber: number;
    readonly sequence: number;
    readonly paths: readonly string[];
}

interface NonSourceChange {
    readonly runNumber: number;
    readonly sequence: number;
}

interface FreshnessContext {
    readonly rootPath?: string | undefined;
    readonly workspaceStamp?: string | undefined;
    readonly currentRunId: string;
    readonly missingThroughRun: number;
    readonly historyPartial: boolean;
    readonly signal?: AbortSignal | undefined;
    readonly sourceChanges: readonly SourceChange[];
    readonly nonSourceChanges: readonly NonSourceChange[];
}

function isAfter(runNumber: number, sequence: number, recordRun: number, recordSequence: number): boolean {
    return runNumber > recordRun || (runNumber === recordRun && sequence > recordSequence);
}

function laterSourcePaths(ctx: FreshnessContext, runNumber: number, sequence: number): readonly string[] {
    const paths = new Set<string>();
    for (const change of ctx.sourceChanges) {
        if (!isAfter(change.runNumber, change.sequence, runNumber, sequence)) continue;
        for (const path of change.paths) paths.add(path);
    }
    return [...paths].sort();
}

function laterNonSourceObserved(ctx: FreshnessContext, runNumber: number, sequence: number): boolean {
    return ctx.nonSourceChanges.some((change) => isAfter(change.runNumber, change.sequence, runNumber, sequence));
}

function collectChanges(runs: readonly VerificationEvidenceRun[]): {
    readonly sourceChanges: readonly SourceChange[];
    readonly nonSourceChanges: readonly NonSourceChange[];
    readonly changesByPath: ReadonlyMap<string, { readonly runId: string; readonly runNumber: number; readonly sequence: number; readonly eventSequences: number[] }>;
} {
    const sortedRuns = [...runs].sort((left, right) =>
        left.runNumber - right.runNumber || left.runId.localeCompare(right.runId));
    const sourceChanges: SourceChange[] = [];
    const nonSourceChanges: NonSourceChange[] = [];
    const changesByPath = new Map<string, { readonly runId: string; readonly runNumber: number; readonly sequence: number; readonly eventSequences: number[] }>();
    for (const run of sortedRuns) {
        const events = [...run.events].sort((left, right) => left.sequence - right.sequence);
        for (const event of events) {
            if (event.eventType !== "tool_finished") continue;
            const sourcePaths = new Set<string>();
            let hadChange = false;
            for (const ref of event.fileChanges ?? []) {
                if (ref.before === ref.after) continue;
                hadChange = true;
                const change = changesByPath.get(ref.path);
                if (change === undefined) {
                    changesByPath.set(ref.path, { runId: run.runId, runNumber: run.runNumber, sequence: event.sequence, eventSequences: [event.sequence] });
                } else {
                    (change as { sequence: number }).sequence = event.sequence;
                    change.eventSequences.push(event.sequence);
                }
                if (isCreditedChangePath(ref.path)) sourcePaths.add(ref.path);
            }
            const delta = event.workspaceDelta;
            if (delta !== undefined && delta.attribution !== "aggregate") {
                for (const entry of delta.entries) {
                    hadChange = true;
                    const change = changesByPath.get(entry.path);
                    if (change === undefined) {
                        changesByPath.set(entry.path, { runId: run.runId, runNumber: run.runNumber, sequence: event.sequence, eventSequences: [event.sequence] });
                    } else {
                        (change as { sequence: number }).sequence = event.sequence;
                        change.eventSequences.push(event.sequence);
                    }
                    if (entry.kind === "generated" || entry.kind === "uncertain") continue;
                    if (isCreditedChangePath(entry.path)) sourcePaths.add(entry.path);
                    if (entry.previousPath !== undefined && isCreditedChangePath(entry.previousPath)) {
                        sourcePaths.add(entry.previousPath);
                    }
                }
            }
            if (sourcePaths.size > 0) {
                sourceChanges.push({
                    runNumber: run.runNumber,
                    sequence: event.sequence,
                    paths: [...sourcePaths].sort(),
                });
            } else if (hadChange) {
                nonSourceChanges.push({ runNumber: run.runNumber, sequence: event.sequence });
            }
        }
    }
    return { sourceChanges, nonSourceChanges, changesByPath };
}

type VerifiedFileRead =
    | {
        readonly kind: "ok";
        readonly bytes: number;
        readonly digest?: string;
        readonly text?: string;
        readonly binary: boolean;
        readonly oversized: boolean;
        readonly privateKey: boolean;
    }
    | { readonly kind: "missing" }
    | { readonly kind: "error"; readonly reason: VerificationEvidenceReason };

async function readWorkspaceFile(
    root: Awaited<ReturnType<typeof verifyWorkspaceRoot>>,
    path: string,
    options: { readonly maxBytes: number; readonly signal?: AbortSignal | undefined; readonly metadataBeyondLimit: boolean },
): Promise<VerifiedFileRead> {
    if (root === undefined) return { kind: "error", reason: "workspace_unavailable" };
    if (!scopePathValid(path)) {
        return { kind: "error", reason: protectedFilePath(path) ? "protected_path" : "invalid_path" };
    }
    if (options.signal?.aborted) return { kind: "error", reason: "aborted" };
    try {
        return await withVerifiedWorkspaceEntry(root, path, false, async (entry) => {
            const stats = entry.stats;
            if (stats.size > BigInt(options.maxBytes)) {
                if (options.metadataBeyondLimit) {
                    return { kind: "ok" as const, bytes: Number(stats.size), binary: false, oversized: true, privateKey: false };
                }
                return { kind: "error" as const, reason: "report_oversized" as const };
            }
            try {
                const bytes = await readVerifiedWorkspaceBytes(entry, options.maxBytes, () => {
                    if (options.signal?.aborted) throw new WorkspaceEntryError("entry_unavailable");
                });
                const digest = createHash("sha256").update(bytes).digest("hex");
                const text = decodeWorkspaceUtf8(bytes);
                if (text === undefined) {
                    return { kind: "ok" as const, bytes: bytes.length, digest, binary: true, oversized: false, privateKey: false };
                }
                return {
                    kind: "ok" as const,
                    bytes: bytes.length,
                    digest,
                    text,
                    binary: false,
                    oversized: false,
                    privateKey: containsPrivateKeyText(text),
                };
            } catch (error) {
                if (error instanceof WorkspaceEntryError) {
                    if (error.code === "entry_too_large") {
                        if (options.metadataBeyondLimit) {
                            return { kind: "ok" as const, bytes: Number(stats.size), binary: false, oversized: true, privateKey: false };
                        }
                        return { kind: "error" as const, reason: "report_oversized" as const };
                    }
                    if (error.code === "entry_changed") return { kind: "error" as const, reason: "artifact_unreadable" as const };
                }
                const code = (error as NodeJS.ErrnoException | undefined)?.code;
                if (code === "ENOENT" || code === "ENOTDIR") return { kind: "missing" as const };
                return { kind: "error" as const, reason: options.signal?.aborted ? "aborted" as const : "artifact_unreadable" as const };
            }
        });
    } catch (error) {
        if (error instanceof WorkspaceEntryError) {
            switch (error.code) {
                case "invalid_path": return { kind: "error", reason: "invalid_path" };
                case "root_missing":
                case "root_unmounted":
                case "entry_unavailable": return { kind: "error", reason: "workspace_unavailable" };
                case "entry_denied":
                case "entry_not_regular":
                case "entry_changed": return { kind: "error", reason: "artifact_unreadable" };
                case "entry_too_large": return { kind: "error", reason: "report_oversized" };
                default: return { kind: "error", reason: "artifact_unreadable" };
            }
        }
        const code = (error as NodeJS.ErrnoException | undefined)?.code;
        if (code === "ENOENT" || code === "ENOTDIR") return { kind: "missing" };
        return { kind: "error", reason: options.signal?.aborted ? "aborted" : "workspace_unavailable" };
    }
}

function baseRecord(input: {
    readonly id: string;
    readonly proofKind: VerificationEvidenceProofKind;
    readonly adapter: VerificationEvidenceAdapter;
    readonly status: VerificationEvidenceStatus;
    readonly reason: VerificationEvidenceReason;
    readonly scope: VerificationEvidenceScope;
    readonly counts?: VerificationEvidenceCounts;
    readonly metrics?: readonly VerificationMetricObservation[];
    readonly artifact?: VerificationArtifactSummary;
    readonly runId: string;
    readonly runNumber: number;
    readonly sequence: number;
    readonly startedSequence?: number;
    readonly watermark?: number;
    readonly actionId?: string;
    readonly toolId?: string;
    readonly eventSequences: readonly number[];
    readonly workspaceVersion?: string;
    readonly freshness: VerificationEvidenceFreshness;
    readonly freshnessReason?: VerificationFreshnessReason;
    readonly provenance: VerificationEvidenceProvenance;
}): VerificationEvidenceRecord {
    return {
        id: input.id,
        proofKind: input.proofKind,
        adapter: input.adapter,
        status: input.status,
        reason: input.reason,
        scope: input.scope,
        ...(input.counts === undefined ? {} : { counts: input.counts }),
        ...(input.metrics === undefined || input.metrics.length === 0 ? {} : { metrics: input.metrics }),
        ...(input.artifact === undefined ? {} : { artifact: input.artifact }),
        runId: input.runId,
        runNumber: input.runNumber,
        sequence: input.sequence,
        ...(input.startedSequence === undefined ? {} : { startedSequence: input.startedSequence }),
        ...(input.watermark === undefined ? {} : { watermark: input.watermark }),
        ...(input.actionId === undefined ? {} : { actionId: input.actionId }),
        ...(input.toolId === undefined ? {} : { toolId: input.toolId }),
        eventSequences: [...new Set(input.eventSequences)].sort((left, right) => left - right),
        ...(input.workspaceVersion === undefined ? {} : { workspaceVersion: input.workspaceVersion }),
        freshness: input.freshness,
        ...(input.freshnessReason === undefined ? {} : { freshnessReason: input.freshnessReason }),
        provenance: input.provenance,
    };
}

function checkFreshness(input: {
    readonly recordRunNumber: number;
    readonly recordSequence: number;
    readonly stamp: string | undefined;
    readonly ctx: FreshnessContext;
}): { readonly freshness: VerificationEvidenceFreshness; readonly freshnessReason: VerificationFreshnessReason } {
    const { ctx } = input;
    if (input.recordRunNumber <= ctx.missingThroughRun) {
        return { freshness: "unknown", freshnessReason: "history_partial" };
    }
    if (ctx.signal?.aborted) return { freshness: "unknown", freshnessReason: "aborted" };
    if (ctx.rootPath === undefined || ctx.workspaceStamp === undefined) {
        return { freshness: "unknown", freshnessReason: ctx.historyPartial ? "history_partial" : "workspace_unavailable" };
    }
    if (input.stamp === undefined) return { freshness: "unknown", freshnessReason: "missing_stamp" };
    if (input.stamp === ctx.workspaceStamp) return { freshness: "current", freshnessReason: "exact_stamp" };
    const later = laterSourcePaths(ctx, input.recordRunNumber, input.recordSequence);
    if (later.length > 0) return { freshness: "stale", freshnessReason: "later_source_change" };
    if (laterNonSourceObserved(ctx, input.recordRunNumber, input.recordSequence)) {
        return { freshness: "current", freshnessReason: "generated_change_ignored" };
    }
    return { freshness: "stale", freshnessReason: "workspace_changed" };
}

function reportFreshness(input: {
    readonly ctx: FreshnessContext;
    readonly recordRunNumber: number;
    readonly recordSequence: number;
    readonly declaredScopePaths: readonly string[];
}): { readonly freshness: VerificationEvidenceFreshness; readonly freshnessReason: VerificationFreshnessReason } {
    const { ctx } = input;
    if (input.recordRunNumber <= ctx.missingThroughRun) {
        return { freshness: "unknown", freshnessReason: "history_partial" };
    }
    if (ctx.signal?.aborted) return { freshness: "unknown", freshnessReason: "aborted" };
    if (ctx.rootPath === undefined || ctx.workspaceStamp === undefined) {
        return { freshness: "unknown", freshnessReason: ctx.historyPartial ? "history_partial" : "workspace_unavailable" };
    }
    const later = laterSourcePaths(ctx, input.recordRunNumber, input.recordSequence);
    if (later.length === 0) return { freshness: "current", freshnessReason: "no_later_source_change" };
    if (input.declaredScopePaths.length > 0
        && later.every((path) => !input.declaredScopePaths.some((scope) => pathsIntersect(scope, path)))) {
        return { freshness: "current", freshnessReason: "scope_disjoint" };
    }
    return { freshness: "stale", freshnessReason: "later_source_change" };
}

function parseStdoutMetrics(stdout: string): readonly { readonly name: string; readonly value: number; readonly unit: string }[] {
    if (stdout.length === 0 || stdout.length > MAX_REPORT_BYTES) return [];
    const counts = new Map<string, number>();
    const values: { name: string; value: number; unit: string }[] = [];
    for (const line of stdout.split(/\r?\n/u)) {
        const match = /^\s*([\w.-]{1,48}):\s*(-?\d+(?:\.\d+)?)([a-zA-Z%/]*)\s*$/u.exec(line);
        if (match === null) continue;
        const name = match[1]!;
        const value = Number(match[2]);
        if (!Number.isFinite(value)) continue;
        counts.set(name, (counts.get(name) ?? 0) + 1);
        values.push({ name, value, unit: match[3]! });
    }
    return values.filter((item) => counts.get(item.name) === 1).slice(0, MAX_METRICS_PER_RECORD);
}

function diagnosticOutput(observation: Observation): string {
    if (observation.kind === "success") {
        const output = observation.output;
        if (!isRecord(output)) return "";
        return [output.stdout, output.stderr].filter((value): value is string => typeof value === "string").join("\n");
    }
    if (observation.kind === "failure" && observation.code === "COMMAND_FAILED" && isRecord(observation.details)) {
        return [observation.details.stdout, observation.details.stderr]
            .filter((value): value is string => typeof value === "string").join("\n");
    }
    return "";
}

function artifactCheckPath(command: string): string | undefined {
    const match = /^test -[efs] ([\w./-]+)$/u.exec(command);
    const path = match?.[1];
    return path !== undefined && scopePathValid(path) ? path : undefined;
}

interface BoundToolAction {
    readonly runId: string;
    readonly runNumber: number;
    readonly actionId: string;
    readonly toolId: string;
    readonly startedSequence: number;
    readonly finishedSequence: number;
    readonly sequence: number;
    readonly eventSequences: readonly number[];
    readonly command?: string;
    readonly succeeded: boolean;
    readonly observation: Observation;
    readonly workspaceDelta?: WorkspaceDelta;
}

function collectBoundActions(runs: readonly VerificationEvidenceRun[]): readonly BoundToolAction[] {
    const actions: BoundToolAction[] = [];
    const sortedRuns = [...runs].sort((left, right) =>
        left.runNumber - right.runNumber || left.runId.localeCompare(right.runId));
    for (const run of sortedRuns) {
        const events = [...run.events].sort((left, right) => left.sequence - right.sequence);
        type Started = Extract<TrajectoryEvent, { eventType: "tool_started" }>;
        type Finished = Extract<TrajectoryEvent, { eventType: "tool_finished" }>;
        type Observed = Extract<TrajectoryEvent, { eventType: "observation_recorded" }>;
        const identity = (event: {
            readonly actionId?: string | undefined;
            readonly executionUnitId?: string | undefined;
            readonly programId?: string | undefined;
            readonly callIndex?: number | undefined;
        }) =>
            `${event.actionId ?? ""}|${event.executionUnitId ?? ""}|${event.programId ?? ""}|${event.callIndex ?? ""}`;
        const starts = new Map<string, Started>();
        const finished = new Map<string, Finished>();
        for (const event of events) {
            if (event.eventType === "tool_started") {
                starts.set(identity({ actionId: event.payload.actionId, executionUnitId: event.executionUnitId, programId: event.programId, callIndex: event.callIndex }), event);
            } else if (event.eventType === "tool_finished") {
                finished.set(identity({ actionId: event.payload.actionId, executionUnitId: event.executionUnitId, programId: event.programId, callIndex: event.callIndex }), event);
            } else if (event.eventType === "observation_recorded") {
                const key = identity({ actionId: event.payload.actionId, executionUnitId: event.executionUnitId, programId: event.programId, callIndex: event.callIndex });
                const began = starts.get(key);
                const ended = finished.get(key);
                if (began === undefined || ended === undefined || began.sequence >= ended.sequence || ended.sequence >= event.sequence) continue;
                if (!isDeepStrictEqual(ended.payload.observation, event.payload.observation)) continue;
                const observation = event.payload.observation;
                if (observation.kind === "rejected") continue;
                const toolId = began.payload.toolId;
                const input = began.payload.input;
                const command = toolId === "bash" && isRecord(input) && typeof input.command === "string"
                    && input.sandboxAccess === undefined ? input.command : undefined;
                if (toolId === "bash" && command === undefined) continue;
                const output = observation.kind === "success" ? observation.output
                    : observation.kind === "failure" && observation.code === "COMMAND_FAILED" ? observation.details
                        : undefined;
                const exitCode = isRecord(output) && typeof output.exitCode === "number" ? output.exitCode : undefined;
                const succeeded = observation.kind === "success" && (exitCode === undefined || exitCode === 0);
                actions.push({
                    runId: run.runId,
                    runNumber: run.runNumber,
                    actionId: began.payload.actionId,
                    toolId,
                    startedSequence: began.sequence,
                    finishedSequence: ended.sequence,
                    sequence: event.sequence,
                    eventSequences: [began.sequence, ended.sequence, event.sequence],
                    ...(command === undefined ? {} : { command }),
                    succeeded,
                    observation,
                    ...(ended.workspaceDelta === undefined ? {} : { workspaceDelta: ended.workspaceDelta }),
                });
            }
        }
    }
    return actions;
}

function summarizeCounts(counts: NodeTestCounts | null): VerificationEvidenceCounts | undefined {
    if (counts === null) return undefined;
    return {
        tests: boundedCount(counts.tests),
        passed: boundedCount(counts.passed),
        failed: boundedCount(counts.failed),
        skipped: boundedCount(counts.skipped),
    };
}

async function addReportEvidence(input: {
    readonly actions: readonly BoundToolAction[];
    readonly root: Awaited<ReturnType<typeof verifyWorkspaceRoot>>;
    readonly ctx: FreshnessContext;
    readonly signal?: AbortSignal | undefined;
    readonly evidence: VerificationEvidenceRecord[];
    readonly structuredArtifactPaths: Set<string>;
}): Promise<void> {
    const { actions, root, ctx, evidence, structuredArtifactPaths } = input;
    let processedReports = 0;
    for (const action of actions) {
        if (processedReports >= MAX_REPORT_FILES) break;
        if (action.workspaceDelta === undefined || action.workspaceDelta.attribution === "aggregate") continue;
        if (recordsFileChanges(action.toolId)) continue;
        const entriesByPath = new Map<string, WorkspaceDeltaEntry>();
        for (const entry of action.workspaceDelta.entries) {
            if (entry.kind !== "created" && entry.kind !== "modified") continue;
            if (!/\.(?:xml|json)$/iu.test(entry.path)) continue;
            if (!entriesByPath.has(entry.path)) entriesByPath.set(entry.path, entry);
        }
        const candidates = [...entriesByPath.values()]
            .sort((left, right) => left.path.localeCompare(right.path))
            .slice(0, MAX_REPORT_ENTRIES_PER_ACTION);
        for (const entry of candidates) {
            if (processedReports >= MAX_REPORT_FILES) break;
            if (input.signal?.aborted) {
                evidence.push(baseRecord({
                    id: stableId(["report-aborted", action.runId, action.sequence, entry.path]),
                    proofKind: "artifact_content", adapter: /\.xml$/iu.test(entry.path) ? "junit" : "json",
                    status: "unverified", reason: "aborted", scope: { paths: [entry.path] },
                    runId: action.runId, runNumber: action.runNumber, sequence: action.sequence,
                    startedSequence: action.startedSequence, actionId: action.actionId, toolId: action.toolId,
                    eventSequences: action.eventSequences, freshness: "unknown", freshnessReason: "aborted",
                    provenance: "structured_report",
                }));
                return;
            }
            processedReports += 1;
            const isXml = /\.xml$/iu.test(entry.path);
            const adapter: VerificationEvidenceAdapter = isXml ? "junit" : "json";
            const read = await readWorkspaceFile(root, entry.path, {
                maxBytes: MAX_REPORT_BYTES, signal: input.signal, metadataBeyondLimit: false,
            });
            const failArtifact = (
                reason: VerificationEvidenceReason,
                freshness: VerificationEvidenceFreshness,
                freshnessReason: VerificationFreshnessReason,
                extra: { readonly artifact?: VerificationArtifactSummary; readonly bytes?: number } = {},
            ): void => {
                evidence.push(baseRecord({
                    id: stableId(["report", action.runId, action.sequence, entry.path, reason, freshness]),
                    proofKind: "artifact_content", adapter, status: "unverified", reason,
                    scope: { paths: [entry.path] },
                    ...(extra.artifact === undefined ? {} : { artifact: extra.artifact }),
                    runId: action.runId, runNumber: action.runNumber, sequence: action.sequence,
                    startedSequence: action.startedSequence, actionId: action.actionId, toolId: action.toolId,
                    eventSequences: action.eventSequences,
                    ...(ctx.workspaceStamp === undefined ? {} : { workspaceVersion: ctx.workspaceStamp }),
                    freshness, freshnessReason,
                    provenance: "structured_report",
                }));
            };
            if (read.kind === "missing") {
                failArtifact("artifact_missing", "stale", "artifact_missing");
                continue;
            }
            if (read.kind === "error") {
                failArtifact(read.reason, read.reason === "workspace_unavailable" || read.reason === "aborted" ? "unknown" : "stale",
                    read.reason === "workspace_unavailable" || read.reason === "aborted" ? read.reason : "artifact_missing");
                continue;
            }
            const artifact: VerificationArtifactSummary = {
                path: entry.path, bytes: read.bytes, kind: "text",
                ...(read.digest === undefined ? {} : { digest: read.digest }),
            };
            if (read.binary) {
                failArtifact("report_binary", "current", "no_later_source_change", { artifact: { ...artifact, kind: "binary" } });
                continue;
            }
            if (read.oversized) {
                failArtifact("report_oversized", "current", "no_later_source_change", { artifact: { ...artifact, kind: "oversized" } });
                continue;
            }
            if (read.privateKey || read.text === undefined) {
                failArtifact("protected_content", "current", "no_later_source_change");
                continue;
            }
            if (entry.content?.kind === "digest" && entry.content.after !== undefined && entry.content.after !== null
                && read.digest !== entry.content.after) {
                failArtifact("artifact_changed", "stale", "artifact_changed", { artifact });
                continue;
            }
            const laterPaths = laterSourcePaths(ctx, action.runNumber, action.sequence);
            if (laterPaths.some((path) => pathsIntersect(path, entry.path))) {
                failArtifact("artifact_changed", "stale", "artifact_changed", { artifact });
                continue;
            }
            const reportLater = reportFreshness({
                ctx, recordRunNumber: action.runNumber, recordSequence: action.sequence, declaredScopePaths: [],
            });
            const failureOf = (reason: VerificationEvidenceReason, proofKind: VerificationEvidenceProofKind = "artifact_content"): void => {
                evidence.push(baseRecord({
                    id: stableId(["report-invalid", action.runId, action.sequence, entry.path, reason]),
                    proofKind, adapter, status: "unverified", reason, scope: { paths: [entry.path] },
                    artifact,
                    runId: action.runId, runNumber: action.runNumber, sequence: action.sequence,
                    startedSequence: action.startedSequence, actionId: action.actionId, toolId: action.toolId,
                    eventSequences: action.eventSequences,
                    ...(ctx.workspaceStamp === undefined ? {} : { workspaceVersion: ctx.workspaceStamp }),
                    freshness: reportLater.freshness, freshnessReason: reportLater.freshnessReason,
                    provenance: "structured_report",
                }));
            };
            if (isXml) {
                const parsed = parseJUnitReport(read.text);
                if (!parsed.ok) {
                    failureOf(parsed.reason, "test_result");
                    continue;
                }
                const counts = parsed.counts;
                const status: VerificationEvidenceStatus = counts.failures > 0 || counts.errors > 0 ? "failed"
                    : counts.skipped > 0 || counts.tests <= 0 || !action.succeeded ? "unverified" : "passed";
                const reason: VerificationEvidenceReason = status === "failed" ? "tests_failed"
                    : counts.skipped > 0 ? "tests_skipped"
                        : !action.succeeded ? "command_failed" : status === "passed" ? "verified" : "test_unverified";
                evidence.push(baseRecord({
                    id: stableId(["report", action.runId, action.sequence, entry.path, "junit"]),
                    proofKind: "test_result", adapter, status, reason,
                    scope: {
                        ...(action.command === undefined ? {} : { commands: [boundedText(action.command, MAX_COMMAND_LENGTH)] }),
                        ...(parsed.testNames.length > 0 ? { tests: parsed.testNames } : {}),
                    },
                    counts: {
                        tests: counts.tests, passed: Math.max(0, counts.tests - counts.failures - counts.errors - counts.skipped),
                        failed: counts.failures, errors: counts.errors, skipped: counts.skipped,
                    },
                    artifact,
                    runId: action.runId, runNumber: action.runNumber, sequence: action.sequence,
                    startedSequence: action.startedSequence, actionId: action.actionId, toolId: action.toolId,
                    eventSequences: action.eventSequences,
                    ...(ctx.workspaceStamp === undefined ? {} : { workspaceVersion: ctx.workspaceStamp }),
                    freshness: reportLater.freshness, freshnessReason: reportLater.freshnessReason,
                    provenance: "structured_report",
                }));
                continue;
            }
            const parsed = parseStructuredVerificationReport(read.text);
            if (!parsed.ok) {
                failureOf(parsed.reason, "artifact_content");
                continue;
            }
            for (const [index, check] of parsed.checks.entries()) {
                const declaredScopePaths = check.scope?.paths ?? [];
                for (const path of declaredScopePaths) structuredArtifactPaths.add(path);
                const freshness = reportFreshness({
                    ctx, recordRunNumber: action.runNumber, recordSequence: action.sequence,
                    declaredScopePaths,
                });
                const scope = {
                    ...(action.command === undefined ? {} : { commands: [boundedText(action.command, MAX_COMMAND_LENGTH)] }),
                    ...(declaredScopePaths.length === 0 ? {} : { paths: declaredScopePaths }),
                    ...(check.scope?.tests === undefined ? {} : { tests: check.scope.tests }),
                    names: uniqueStrings([check.name, ...(check.scope?.names ?? [])]),
                };
                const idBase = ["json-check", action.runId, action.sequence, entry.path, String(index), check.kind, check.name];
                if (check.kind === "test") {
                    const status: VerificationEvidenceStatus = check.status === "failed" ? "failed"
                        : !action.succeeded ? "unverified" : "passed";
                    evidence.push(baseRecord({
                        id: stableId(idBase), proofKind: "test_result", adapter: "json", status,
                        reason: status === "failed" ? "tests_failed" : status === "unverified" ? "command_failed" : "verified",
                        scope, counts: check.counts, artifact,
                        runId: action.runId, runNumber: action.runNumber, sequence: action.sequence,
                        startedSequence: action.startedSequence, actionId: action.actionId, toolId: action.toolId,
                        eventSequences: action.eventSequences,
                        ...(ctx.workspaceStamp === undefined ? {} : { workspaceVersion: ctx.workspaceStamp }),
                        freshness: freshness.freshness, freshnessReason: freshness.freshnessReason,
                        provenance: "structured_report",
                    }));
                    continue;
                }
                if (check.kind === "build") {
                    const status: VerificationEvidenceStatus = check.status === "failed" ? "failed"
                        : !action.succeeded ? "unverified" : "passed";
                    evidence.push(baseRecord({
                        id: stableId(idBase), proofKind: "build_result", adapter: "json", status,
                        reason: status === "failed" ? "build_failed" : status === "unverified" ? "command_failed" : "verified",
                        scope, counts: { errors: check.errors, warnings: check.warnings }, artifact,
                        runId: action.runId, runNumber: action.runNumber, sequence: action.sequence,
                        startedSequence: action.startedSequence, actionId: action.actionId, toolId: action.toolId,
                        eventSequences: action.eventSequences,
                        ...(ctx.workspaceStamp === undefined ? {} : { workspaceVersion: ctx.workspaceStamp }),
                        freshness: freshness.freshness, freshnessReason: freshness.freshnessReason,
                        provenance: "structured_report",
                    }));
                    continue;
                }
                if (check.kind === "artifact") {
                    for (const path of check.paths) structuredArtifactPaths.add(path);
                    let status: VerificationEvidenceStatus = check.status === "failed" ? "failed"
                        : !action.succeeded ? "unverified" : "passed";
                    let reason: VerificationEvidenceReason = check.status === "failed" ? "artifact_check_failed"
                        : !action.succeeded ? "command_failed" : "verified";
                    if (status === "passed") {
                        for (const path of check.paths) {
                            const target = await readWorkspaceFile(root, path, {
                                maxBytes: MAX_FILE_DIGEST_BYTES, signal: input.signal, metadataBeyondLimit: true,
                            });
                            if (target.kind === "missing") {
                                status = "unverified"; reason = "artifact_missing"; break;
                            }
                            if (target.kind === "error") {
                                status = "unverified"; reason = target.reason; break;
                            }
                            if (target.privateKey) {
                                status = "unverified"; reason = "protected_content"; break;
                            }
                            const expected = check.digests.find((item) => item.path === path);
                            if (expected !== undefined && (target.digest === undefined || target.digest !== expected.sha256)) {
                                status = "unverified"; reason = "digest_mismatch"; break;
                            }
                        }
                    }
                    const proofKind: VerificationEvidenceProofKind = check.digests.length > 0 ? "artifact_content" : "artifact_exists";
                    evidence.push(baseRecord({
                        id: stableId(idBase), proofKind, adapter: "json", status, reason,
                        scope: {
                            ...scope,
                            paths: uniqueStrings([...(scope.paths ?? []), ...check.paths]),
                        },
                        artifact,
                        runId: action.runId, runNumber: action.runNumber, sequence: action.sequence,
                        startedSequence: action.startedSequence, actionId: action.actionId, toolId: action.toolId,
                        eventSequences: action.eventSequences,
                        ...(ctx.workspaceStamp === undefined ? {} : { workspaceVersion: ctx.workspaceStamp }),
                        freshness: freshness.freshness, freshnessReason: freshness.freshnessReason,
                        provenance: "structured_report",
                    }));
                    continue;
                }
                if (check.kind === "behavior") {
                    const status: VerificationEvidenceStatus = check.status === "failed" ? "failed"
                        : !action.succeeded ? "unverified" : "passed";
                    evidence.push(baseRecord({
                        id: stableId(idBase), proofKind: "behavior_result", adapter: "json", status,
                        reason: status === "failed" ? "behavior_failed" : status === "unverified" ? "command_failed" : "verified",
                        scope, artifact,
                        runId: action.runId, runNumber: action.runNumber, sequence: action.sequence,
                        startedSequence: action.startedSequence, actionId: action.actionId, toolId: action.toolId,
                        eventSequences: action.eventSequences,
                        ...(ctx.workspaceStamp === undefined ? {} : { workspaceVersion: ctx.workspaceStamp }),
                        freshness: freshness.freshness, freshnessReason: freshness.freshnessReason,
                        provenance: "structured_report",
                    }));
                    continue;
                }
                const status: VerificationEvidenceStatus = check.status === "failed" ? "failed"
                    : !action.succeeded ? "unverified" : "passed";
                evidence.push(baseRecord({
                    id: stableId(idBase), proofKind: "numeric_metric", adapter: "json", status,
                    reason: status === "failed" ? "metric_threshold_failed"
                        : status === "unverified" ? "command_failed" : "verified",
                    scope, artifact,
                    metrics: [{
                        name: check.name, value: check.value, unit: check.unit,
                        operator: check.operator, target: check.target, status,
                    }],
                    runId: action.runId, runNumber: action.runNumber, sequence: action.sequence,
                    startedSequence: action.startedSequence, actionId: action.actionId, toolId: action.toolId,
                    eventSequences: action.eventSequences,
                    ...(ctx.workspaceStamp === undefined ? {} : { workspaceVersion: ctx.workspaceStamp }),
                    freshness: freshness.freshness, freshnessReason: freshness.freshnessReason,
                    provenance: "structured_report",
                }));
            }
        }
    }
}

async function addFileEvidence(input: {
    readonly paths: readonly string[];
    readonly runs: readonly VerificationEvidenceRun[];
    readonly root: Awaited<ReturnType<typeof verifyWorkspaceRoot>>;
    readonly ctx: FreshnessContext;
    readonly changesByPath: ReturnType<typeof collectChanges>["changesByPath"];
    readonly signal?: AbortSignal | undefined;
    readonly evidence: VerificationEvidenceRecord[];
}): Promise<void> {
    const { paths, root, ctx, changesByPath, evidence } = input;
    const unique = uniqueStrings(paths, MAX_ARTIFACT_PATHS);
    for (const path of unique) {
        if (ctx.signal?.aborted) break;
        if (!validRelativePath(path, false)) {
            evidence.push(baseRecord({
                id: stableId(["file", path, "invalid"]), proofKind: "artifact_exists", adapter: "file",
                status: "unverified", reason: "invalid_path", scope: { paths: [boundedText(path)] },
                runId: ctx.currentRunId, runNumber: 1, sequence: 0, eventSequences: [],
                freshness: "unknown", freshnessReason: "unverified", provenance: "verified_workspace_read",
            }));
            continue;
        }
        if (protectedFilePath(path)) {
            evidence.push(baseRecord({
                id: stableId(["file", path, "protected"]), proofKind: "artifact_exists", adapter: "file",
                status: "unverified", reason: "protected_path", scope: { paths: [boundedText(path)] },
                runId: ctx.currentRunId, runNumber: 1, sequence: 0, eventSequences: [],
                freshness: "unknown", freshnessReason: "unverified", provenance: "verified_workspace_read",
            }));
            continue;
        }
        const bound = changesByPath.get(path);
        const currentRun = input.runs.find((run) => run.runId === ctx.currentRunId);
        const fallbackRunNumber = currentRun?.runNumber ?? input.runs.at(-1)?.runNumber ?? 1;
        const read = await readWorkspaceFile(root, path, {
            maxBytes: MAX_FILE_DIGEST_BYTES, signal: input.signal, metadataBeyondLimit: true,
        });
        const base = {
            scope: { paths: [path] },
            runId: bound?.runId ?? ctx.currentRunId,
            runNumber: bound?.runNumber ?? fallbackRunNumber,
            sequence: bound?.sequence ?? 0,
            ...(bound === undefined ? {} : { startedSequence: bound.sequence }),
            eventSequences: bound?.eventSequences ?? [],
            ...(ctx.workspaceStamp === undefined ? {} : { workspaceVersion: ctx.workspaceStamp }),
            provenance: "verified_workspace_read" as const,
        };
        if (ctx.signal?.aborted) {
            evidence.push(baseRecord({
                ...base, id: stableId(["file", path, "aborted"]), proofKind: "artifact_exists", adapter: "file",
                status: "unverified", reason: "aborted", freshness: "unknown", freshnessReason: "aborted",
            }));
            continue;
        }
        if (base.runNumber <= ctx.missingThroughRun) {
            evidence.push(baseRecord({
                ...base, id: stableId(["file", path, "history-partial"]), proofKind: "artifact_exists", adapter: "file",
                status: "unverified", reason: "history_partial", freshness: "unknown", freshnessReason: "history_partial",
            }));
            continue;
        }
        if (read.kind === "missing") {
            evidence.push(baseRecord({
                ...base, id: stableId(["file", path, "missing"]), proofKind: "artifact_exists", adapter: "file",
                status: "unverified", reason: "file_missing", freshness: "unknown", freshnessReason: "artifact_missing",
            }));
            continue;
        }
        if (read.kind === "error") {
            const unavailable = read.reason === "workspace_unavailable" || read.reason === "aborted";
            evidence.push(baseRecord({
                ...base, id: stableId(["file", path, "error", read.reason]), proofKind: "artifact_exists", adapter: "file",
                status: "unverified", reason: read.reason,
                freshness: "unknown", freshnessReason: unavailable ? read.reason : "unverified",
            }));
            continue;
        }
        if (read.privateKey) {
            evidence.push(baseRecord({
                ...base, id: stableId(["file", path, "private"]), proofKind: "artifact_exists", adapter: "file",
                status: "unverified", reason: "protected_content", freshness: "unknown", freshnessReason: "unverified",
            }));
            continue;
        }
        if (read.binary || read.oversized) {
            const artifact: VerificationArtifactSummary = {
                path, bytes: read.bytes,
                ...(read.digest === undefined ? {} : { digest: read.digest }),
                kind: read.binary ? "binary" : "oversized",
            };
            evidence.push(baseRecord({
                ...base, id: stableId(["file", path, read.digest ?? read.bytes, "metadata"]),
                proofKind: "artifact_exists", adapter: "file", status: "passed", reason: "exists_metadata_only",
                artifact, freshness: "current", freshnessReason: "target_unchanged",
            }));
            continue;
        }
        const artifact: VerificationArtifactSummary = {
            path, bytes: read.bytes, kind: "text",
            ...(read.digest === undefined ? {} : { digest: read.digest }),
        };
        evidence.push(baseRecord({
            ...base, id: stableId(["file", path, read.digest ?? read.bytes]),
            proofKind: "artifact_content", adapter: "file", status: "passed", reason: "verified",
            artifact, freshness: "current", freshnessReason: "target_unchanged",
        }));
    }
}

function boundActionMap(actions: readonly BoundToolAction[]): ReadonlyMap<string, BoundToolAction> {
    const map = new Map<string, BoundToolAction>();
    for (const action of actions) {
        map.set(`${action.runId}:${action.sequence}`, action);
        map.set(`${action.runId}:${action.finishedSequence}`, action);
        for (const sequence of action.eventSequences) map.set(`${action.runId}:${sequence}`, action);
    }
    return map;
}

function makeMetricRecord(input: {
    readonly check: CheckAttempt;
    readonly runNumber: number;
    readonly stamp: string | undefined;
    readonly metric: { readonly name: string; readonly value: number; readonly unit: string };
    readonly freshness: { readonly freshness: VerificationEvidenceFreshness; readonly freshnessReason: VerificationFreshnessReason };
    readonly action?: BoundToolAction | undefined;
    readonly command: string;
}): VerificationEvidenceRecord {
    return baseRecord({
        id: stableId(["metric", input.check.runId, input.check.sequence, input.command, input.metric.name, input.metric.unit]),
        proofKind: "numeric_metric", adapter: "metric", status: "unverified", reason: "metric_uncompared",
        scope: { commands: [boundedText(input.command, MAX_COMMAND_LENGTH)] },
        metrics: [{ ...input.metric }],
        runId: input.check.runId,
        runNumber: input.runNumber,
        sequence: input.check.sequence,
        startedSequence: input.check.startedAt,
        ...(input.check.watermark === undefined ? {} : { watermark: input.check.watermark }),
        ...(input.action === undefined ? {} : { actionId: input.action.actionId, toolId: input.action.toolId }),
        eventSequences: input.check.eventSequences ?? [input.check.sequence],
        ...(input.stamp === undefined ? {} : { workspaceVersion: input.stamp }),
        freshness: input.freshness.freshness,
        freshnessReason: input.freshness.freshnessReason,
        provenance: "tool_receipt",
    });
}

/**
 * 从已提交检查收据、事件、文件与结构化报告确定性提取有界验证证据。
 *
 * @remarks
 * 只读取已授权工作区根内的候选 `.xml` / `.json` 报告与交付物；报告必须由已提交
 * 非文件写入工具的 `workspaceDelta` 创建或修改。模型建议只形成未验证关联记录。
 * 函数不执行命令、不调用模型、不修改工作区；取消、根不可用或历史缺失时返回有界
 * 未验证/未知时效记录而不是抛出异常。
 *
 * @param input - 当前 Run、检查收据、按 Run 的已提交事件、工作区版本与可选交付物路径。
 * @returns 按确定性顺序排列的内容无关证据记录，最多 48 条。
 * @example
 * ```ts
 * const evidence = await extractVerificationEvidence({
 *     currentRunId: "run-1", checks, runs, rootPath, workspaceStamp, signal,
 * });
 * ```
 */
export async function extractVerificationEvidence(input: VerificationEvidenceInput): Promise<readonly VerificationEvidenceRecord[]> {
    const { runs, checks } = input;
    const changes = collectChanges(runs);
    const ctx: FreshnessContext = {
        rootPath: input.rootPath,
        workspaceStamp: input.workspaceStamp,
        currentRunId: input.currentRunId,
        missingThroughRun: input.missingThroughRun ?? 0,
        historyPartial: input.historyPartial ?? (input.missingThroughRun ?? 0) > 0,
        signal: input.signal,
        sourceChanges: changes.sourceChanges,
        nonSourceChanges: changes.nonSourceChanges,
    };
    const evidence: VerificationEvidenceRecord[] = [];
    const actions = collectBoundActions(runs).filter((action) => !recordsFileChanges(action.toolId));
    const actionMap = boundActionMap(actions);
    const runNumberById = new Map(runs.map((run) => [run.runId, run.runNumber]));
    const orderedChecks = [...checks].sort((left, right) =>
        (runNumberById.get(left.runId) ?? left.runNumber ?? 1) - (runNumberById.get(right.runId) ?? right.runNumber ?? 1)
        || left.startedAt - right.startedAt
        || left.sequence - right.sequence
        || left.command.localeCompare(right.command));
    const MAX_INPUT_CHECKS = 48;
    const boundedChecks = orderedChecks.length > MAX_INPUT_CHECKS ? orderedChecks.slice(-MAX_INPUT_CHECKS) : orderedChecks;
    for (const check of boundedChecks) {
        if (input.signal?.aborted) break;
        const runNumber = check.runNumber ?? runNumberById.get(check.runId) ?? 1;
        const output = readAcceptanceAttemptOutput(check);
        const stamp = readAcceptanceAttemptStamp(check);
        const kind = verificationKind(check.command);
        const command = kind === "script" ? stableId(["script", check.command]) : boundedText(check.command, MAX_COMMAND_LENGTH);
        const matchedAction = actionMap.get(`${check.runId}:${check.sequence}`);
        const scopedCommand = actionMap.get(`${check.runId}:${check.startedAt}`);
        const action = matchedAction ?? scopedCommand;
        const sequence = check.sequence;
        const freshness = checkFreshness({
            recordRunNumber: runNumber, recordSequence: sequence, stamp, ctx,
        });
        const base = {
            runId: check.runId,
            runNumber,
            sequence,
            startedSequence: check.startedAt,
            ...(check.watermark === undefined ? {} : { watermark: check.watermark }),
            ...(action === undefined ? {} : { actionId: action.actionId, toolId: action.toolId }),
            eventSequences: check.eventSequences ?? [sequence],
            ...(stamp === undefined ? {} : { workspaceVersion: stamp }),
            freshness: freshness.freshness,
            freshnessReason: freshness.freshnessReason,
            provenance: "tool_receipt" as const,
        };
        if (output === undefined) {
            evidence.push(baseRecord({
                ...base, id: stableId(["check", check.runId, sequence, command, "rejected"]),
                proofKind: "tool_executed", adapter: "command", status: "unverified", reason: "command_rejected",
                scope: { commands: [command] }, freshness: "unknown", freshnessReason: "unverified",
            }));
            continue;
        }
        if (kind === "build") {
            const build = buildStatus(check.observation);
            const status: VerificationEvidenceStatus = build === "unknown" ? "unverified" : build;
            const diagnostics = parseBuildDiagnostics(diagnosticOutput(check.observation));
            evidence.push(baseRecord({
                ...base, id: stableId(["check", check.runId, sequence, command, "build"]),
                proofKind: "build_result", adapter: "build", status,
                reason: status === "passed" ? "verified" : status === "failed" ? "build_failed" : "build_unverified",
                scope: { commands: [command], ...(diagnostics.codes.length === 0 ? {} : { codes: diagnostics.codes }) },
                counts: { errors: diagnostics.errors, warnings: diagnostics.warnings },
            }));
            continue;
        }
        if (kind === "test") {
            const checked = checkResult(check.command, check.observation);
            const status: VerificationEvidenceStatus = checked === "passed" ? "passed"
                : checked === "failed" ? "failed" : "unverified";
            const receipt = readNodeTestResult(check.observation);
            const counts = summarizeCounts(receipt?.counts ?? null);
            const invocation = parseNodeTestInvocation(check.command);
            evidence.push(baseRecord({
                ...base, id: stableId(["check", check.runId, sequence, command, "test"]),
                proofKind: "test_result", adapter: "command", status,
                reason: status === "passed" ? "verified" : status === "failed" ? "tests_failed" : "test_unverified",
                scope: {
                    commands: [command],
                    ...(invocation === undefined || invocation.paths.length === 0 ? {} : { tests: invocation.paths }),
                },
                ...(counts === undefined ? {} : { counts }),
            }));
            continue;
        }
        if (kind === "artifact") {
            const artifactStatus = buildStatus(check.observation);
            const status: VerificationEvidenceStatus = artifactStatus === "unknown" ? "unverified" : artifactStatus;
            const path = artifactCheckPath(check.command);
            evidence.push(baseRecord({
                ...base, id: stableId(["check", check.runId, sequence, command, "artifact"]),
                proofKind: "artifact_exists", adapter: "command", status,
                reason: status === "passed" ? "verified" : status === "failed" ? "artifact_check_failed" : "artifact_check_unverified",
                scope: { commands: [command], ...(path === undefined ? {} : { paths: [path] }) },
            }));
            continue;
        }
        const checked = checkResult(check.command, check.observation);
        const build = buildStatus(check.observation);
        const result = checked ?? build;
        const status: VerificationEvidenceStatus = result === "passed" ? "passed"
            : result === "failed" ? "failed" : "unverified";
        evidence.push(baseRecord({
            ...base, id: stableId(["check", check.runId, sequence, command, "custom"]),
            proofKind: "tool_executed", adapter: "command", status,
            reason: status === "passed" ? "execution_only" : status === "failed" ? "command_failed" : "unverified",
            scope: { commands: [command] },
        }));
        if (kind === "script") continue;
        if (status === "passed" && isRecord(check.observation) && check.observation.kind === "success"
            && isRecord(check.observation.output) && check.observation.output.exitCode === 0
            && !check.observation.output.outputTruncation && typeof check.observation.output.stdout === "string") {
            for (const metric of parseStdoutMetrics(check.observation.output.stdout)) {
                evidence.push(makeMetricRecord({
                    check, runNumber, stamp, metric, freshness, action, command,
                }));
            }
        }
    }
    const root = input.rootPath !== undefined && !input.signal?.aborted
        ? await verifyWorkspaceRoot(input.rootPath) : undefined;
    const structuredArtifactPaths = new Set<string>();
    await addReportEvidence({
        actions, root, ctx, signal: input.signal, evidence, structuredArtifactPaths,
    });
    const artifactPaths: string[] = [...(input.artifactPaths ?? [])];
    for (const path of structuredArtifactPaths) artifactPaths.push(path);
    for (const check of checks) {
        if (verificationKind(check.command) === "artifact") {
            const path = artifactCheckPath(check.command);
            if (path !== undefined) artifactPaths.push(path);
        }
    }
    const allArtifactPaths = [...new Set(artifactPaths)];
    await addFileEvidence({
        paths: allArtifactPaths, runs, root, ctx, changesByPath: changes.changesByPath,
        signal: input.signal, evidence,
    });
    const associations = [...(input.modelAssociations ?? [])]
        .sort((left, right) => left.runNumber - right.runNumber || left.sequence - right.sequence || left.runId.localeCompare(right.runId))
        .slice(0, 16);
    for (const association of associations) {
        evidence.push(baseRecord({
            id: stableId(["model-association", association.runId, association.runNumber, association.sequence]),
            proofKind: "model_association", adapter: "model", status: "unverified", reason: "model_suggestion_only",
            scope: {},
            runId: association.runId, runNumber: association.runNumber, sequence: association.sequence,
            eventSequences: [association.sequence],
            freshness: "unknown", freshnessReason: "model_suggestion",
            provenance: "model_suggestion",
        }));
    }
    const deduped = new Map<string, VerificationEvidenceRecord>();
    for (const record of evidence) {
        if (!deduped.has(record.id)) deduped.set(record.id, record);
    }
    const ordered = [...deduped.values()].sort((left, right) =>
        left.runNumber - right.runNumber
        || left.sequence - right.sequence
        || left.id.localeCompare(right.id));
    return ordered.slice(-VERIFICATION_EVIDENCE_MAX_RECORDS);
}

/**
 * 汇总验证证据的有界计数；不包含路径、命令、正文或指标值。
 *
 * @param records - 已提取的证据记录。
 * @returns 状态与证明类型计数摘要。
 * @example
 * ```ts
 * const summary = summarizeVerificationEvidence(records);
 * console.log(summary.current, summary.total);
 * ```
 */
export function summarizeVerificationEvidence(records: readonly VerificationEvidenceRecord[]): VerificationEvidenceSummary {
    let current = 0;
    let stale = 0;
    let unknown = 0;
    let passed = 0;
    let failed = 0;
    let unverified = 0;
    const kinds = new Map<VerificationEvidenceProofKind, number>();
    for (const record of records) {
        if (record.freshness === "current") current += 1;
        else if (record.freshness === "stale") stale += 1;
        else unknown += 1;
        if (record.status === "passed") passed += 1;
        else if (record.status === "failed") failed += 1;
        else unverified += 1;
        kinds.set(record.proofKind, (kinds.get(record.proofKind) ?? 0) + 1);
    }
    const order: readonly VerificationEvidenceProofKind[] = [
        "tool_executed", "artifact_exists", "artifact_content", "build_result",
        "test_result", "behavior_result", "numeric_metric", "model_association",
    ];
    return {
        total: records.length,
        current,
        stale,
        unknown,
        passed,
        failed,
        unverified,
        byProofKind: order.flatMap((proofKind) => {
            const count = kinds.get(proofKind);
            return count === undefined ? [] : [{ proofKind, count }];
        }),
    };
}

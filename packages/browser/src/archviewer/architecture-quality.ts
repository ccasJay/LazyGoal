import { constants } from "node:fs";
import { lstat, open, opendir } from "node:fs/promises";
import path from "node:path";

import type {
    BrowserArchitectureCrapFreshness,
    BrowserArchitectureCrapSummary,
    BrowserArchitectureFile,
    BrowserArchitectureQualityFunction,
    BrowserArchitectureQualityIssues,
} from "../../../web-contracts/src/index";
import { readCrapSnapshots } from "./crap-snapshot";
import type { CrapFileMetric, CrapFunctionMetric } from "./crap-analysis";
import { ednMap, parseQualityEdn, type EdnMap } from "./quality-report-edn";
import { hashSource } from "./source-fingerprint";

const MAX_REPORT_SIZE = 2 * 1024 * 1024;
const MAX_REPORT_BYTES = 16 * 1024 * 1024;
const MAX_REPORT_FILES = 256;
const MAX_DIRECTORY_ENTRIES = 2048;
const MAX_MUTATION_SITES = 100_000_000;

type QualityFunction = {
    -readonly [Key in keyof BrowserArchitectureQualityFunction]: BrowserArchitectureQualityFunction[Key];
};
type Mutation = NonNullable<QualityFunction["mutation"]>;

interface SourceOperation {
    readonly path: string;
    readonly line: number;
    readonly name: string;
    readonly owner?: string;
}

interface MutationForm {
    readonly operation: SourceOperation;
    readonly namespace: string;
    readonly mutation: Mutation;
    readonly stamp: number;
}

const operationKey = (item: SourceOperation) => JSON.stringify([item.path, item.line, item.name, item.owner]);
const namespaceKey = (namespace: string, name: string) => JSON.stringify([namespace, name]);

/**
 * 将当前扫描能定位的已有质量报告附到文件，不运行测试或改变图拓扑。
 *
 * @remarks
 * c8 快照保留完整函数结果。项目报告以同一真实根为边界，不根据报告路径读取其他
 * 源码；符号链接与超出预算的产物不会影响源码图。Crapper 没有指纹，结果始终标未知，
 * 有同源 c8 结果时优先使用；Mutator 用其函数行块指纹仅核对当前源码。
 *
 * @param root - 已规范化的工作区实根。
 * @param files - 已扫描文件及其成员，不包含报告虚构的文件。
 * @param sources - 本轮已读的源码正文；不会按报告路径重新读文件。
 * @param hashes - 同一批文件的 SHA-256。
 * @param dataDirectory - 本地 c8 采集快照目录；不影响外部报告读取。
 * @returns 附加质量数据的文件和可选导入缺口。
 * @example
 * ```ts
 * const { files } = await attachArchitectureQuality(root, indexed, sources, hashes, dataDirectory);
 * ```
 */
export async function attachArchitectureQuality(
    root: string,
    files: readonly BrowserArchitectureFile[],
    sources: ReadonlyMap<string, string>,
    hashes: ReadonlyMap<string, string>,
    dataDirectory?: string,
): Promise<{ files: readonly BrowserArchitectureFile[]; issues?: BrowserArchitectureQualityIssues }> {
    const rowsByFile = new Map<string, QualityFunction[]>();
    const summaryByFile = new Map<string, BrowserArchitectureCrapSummary>();
    const collectedByFile = new Map<string, string>();
    for (const snapshot of dataDirectory === undefined ? [] : await readCrapSnapshots(dataDirectory)) {
        for (const file of snapshot.files) {
            const currentHash = hashes.get(file.path);
            if (currentHash === undefined) continue;
            const freshness = file.sourceHash === undefined ? "unknown" : file.sourceHash === currentHash ? "current" : "stale";
            if ((collectedByFile.get(file.path) ?? "") < snapshot.collectedAt) {
                collectedByFile.set(file.path, snapshot.collectedAt);
                rowsByFile.set(file.path, file.functions.map((fn) => ({
                    name: fn.name,
                    line: fn.startLine,
                    coverage: {
                        tool: "c8",
                        freshness,
                        complexity: fn.cyclomaticComplexity,
                        ...(fn.coverage === null ? {} : { ratio: fn.coverage }),
                        ...(fn.coverageKind === null ? {} : { kind: fn.coverageKind }),
                        ...(fn.crap === null ? {} : { crap: fn.crap }),
                    },
                })));
            }

            const highest = highestCrapFunction(file);
            if (highest?.crap == null || highest.coverage === null || highest.coverageKind === null) continue;
            if ((summaryByFile.get(file.path)?.collectedAt ?? "") >= snapshot.collectedAt) continue;
            summaryByFile.set(file.path, {
                functionName: highest.name,
                crap: highest.crap,
                cyclomaticComplexity: highest.cyclomaticComplexity,
                coverage: highest.coverage,
                coverageKind: highest.coverageKind,
                collectedAt: snapshot.collectedAt,
                scope: snapshot.scope,
                freshness,
            });
        }
    }

    const { crap, mutation, issues } = await readQualityReports(root);
    if (crap !== undefined || mutation.length > 0) {
        const candidates = indexSourceOperations(files);
        const reportForms = readMutationForms(mutation, sources, issues);
        for (const form of reportForms) {
            if (form.mutation.freshness !== "stale") indexCandidate(candidates, form.namespace, form.operation);
            const row = rowFor(rowsByFile, form.operation);
            row.mutation = form.mutation;
        }

        const matched = new Map<string, { row: QualityFunction; coverage: NonNullable<QualityFunction["coverage"]> }>();
        const duplicates = new Set<string>();
        for (const entry of crap ?? []) {
            const name = nonemptyString(entry.name);
            const namespace = nonemptyString(entry.namespace);
            const complexity = nonnegativeInteger(entry.complexity);
            const options = namespace === undefined || name === undefined ? undefined
                : candidates.get(namespaceKey(namespace, name));
            if (options?.size !== 1 || complexity === undefined || complexity < 1
                || !optionalMetric(entry.coverage, 100) || !optionalMetric(entry.crap)) {
                issues.unmatchedEntries += 1;
                continue;
            }
            const [operation] = options.values();
            if (operation === undefined) continue;
            const key = operationKey(operation);
            if (matched.has(key)) duplicates.add(key);
            matched.set(key, { row: rowFor(rowsByFile, operation), coverage: {
                tool: "crapper",
                freshness: "unknown",
                complexity,
                ...(typeof entry.coverage === "number" ? { ratio: entry.coverage / 100 } : {}),
                ...(typeof entry.crap === "number" && typeof entry.coverage === "number" ? { crap: entry.crap } : {}),
            } });
        }
        for (const [key, { row, coverage }] of matched) {
            if (duplicates.has(key)) {
                issues.unmatchedEntries += 1;
                continue;
            }
            row.coverage ??= coverage;
        }
    }

    return {
        files: files.map((file) => {
            const summary = summaryByFile.get(file.path);
            const quality = rowsByFile.get(file.path)
                ?.filter((row) => row.coverage !== undefined || row.mutation !== undefined)
                .sort((a, b) => a.line - b.line || a.name.localeCompare(b.name, "en"));
            return {
                ...file,
                ...(summary === undefined ? {} : { crap: summary }),
                ...(quality === undefined || quality.length === 0 ? {} : { quality }),
            };
        }),
        ...(issues.invalidReports === 0 && issues.unmatchedEntries === 0 && !issues.limited ? {} : { issues }),
    };
}

function indexSourceOperations(files: readonly BrowserArchitectureFile[]) {
    const candidates = new Map<string, Map<string, SourceOperation>>();
    for (const file of files) {
        if (!/\.[cm]?[jt]sx?$/u.test(file.path)) continue;
        // Crapper uses the part after the first src/ (or the full relative path).
        const namespace = moduleNamespace(file.path);
        // Dots in paths are legal, so keep all real candidates rather than resolving by suffix.
        for (const declaration of file.members?.declarations ?? []) {
            if (declaration.kind === "function") {
                indexCandidate(candidates, namespace, { path: file.path, name: declaration.name, line: declaration.line });
            }
            if (declaration.kind !== "class") continue;
            const owner = declaration.name;
            for (const member of declaration.members ?? []) {
                indexCandidate(candidates, `${namespace}.${owner}`, {
                    path: file.path, name: member.name, line: member.line, owner,
                });
            }
        }
    }
    return candidates;
}

function indexCandidate(candidates: Map<string, Map<string, SourceOperation>>, namespace: string, item: SourceOperation): void {
    const key = namespaceKey(namespace, item.name);
    let matches = candidates.get(key);
    if (matches === undefined) candidates.set(key, matches = new Map());
    matches.set(operationKey(item), item);
}

function rowFor(rowsByFile: Map<string, QualityFunction[]>, operation: SourceOperation): QualityFunction {
    let rows = rowsByFile.get(operation.path);
    if (rows === undefined) rowsByFile.set(operation.path, rows = []);
    const atLocation = rows.filter((row) => row.name === operation.name && row.line === operation.line);
    const exact = atLocation.filter((row) => row.owner === operation.owner);
    if (exact.length === 1) return exact[0]!;
    if (exact.length === 0 && atLocation.length === 1 && atLocation[0]!.owner === undefined) {
        if (operation.owner !== undefined) atLocation[0]!.owner = operation.owner;
        return atLocation[0]!;
    }
    const row = {
        name: operation.name,
        line: operation.line,
        ...(operation.owner === undefined ? {} : { owner: operation.owner }),
    };
    rows.push(row);
    return row;
}

function readMutationForms(
    reports: readonly { document: EdnMap; relativePath: string }[],
    sources: ReadonlyMap<string, string>,
    issues: { unmatchedEntries: number },
): readonly MutationForm[] {
    const best = new Map<string, MutationForm>();
    const linesByFile = new Map<string, string[]>();
    for (const { document: report } of reports) {
        const namespace = nonemptyString(report.namespace)!;
        const stamp = typeof report["tested-at"] === "string" ? Date.parse(report["tested-at"]) : Number.NaN;
        const inReport = new Set<string>();
        const duplicate = new Set<string>();
        const forms: Array<[string, MutationForm]> = [];
        for (const entry of report.forms as readonly EdnMap[]) {
            const place = nonemptyString(entry.file ?? report.source)?.replaceAll("\\", "/");
            const name = /^defn-?\/(.+)$/u.exec(nonemptyString(entry.id) ?? "")?.[1];
            const line = nonnegativeInteger(entry.line);
            const end = nonnegativeInteger(entry["end-line"]);
            const killed = nonnegativeInteger(entry.killed);
            const survived = nonnegativeInteger(entry.survived);
            const uncovered = nonnegativeInteger(entry.uncovered);
            const sites = nonnegativeInteger(entry.sites);
            const source = place === undefined ? undefined : sources.get(place);
            if (source === undefined || place === undefined || name === undefined || line === undefined || line < 1
                || end === undefined || end < line || killed === undefined || survived === undefined
                || uncovered === undefined || sites === undefined || sites > MAX_MUTATION_SITES
                || sites < killed + survived + uncovered) {
                issues.unmatchedEntries += 1;
                continue;
            }

            const digest = nonemptyString(entry.hash);
            let lines = linesByFile.get(place);
            if (lines === undefined) {
                lines = splitMutatorSource(source);
                linesByFile.set(place, lines);
            }
            // Imported reports identify whole lines; the hash verifies their source, not the tests.
            const freshness = digest === undefined || !/^[0-9a-f]{64}$/u.test(digest) ? "unknown"
                : end <= lines.length && hashSource(lines.slice(line - 1, end).join("\n")) === digest ? "current" : "stale";
            const owner = mutationOwner(place, namespace);
            const operation: SourceOperation = { path: place, line, name, ...(owner === undefined ? {} : { owner }) };
            const key = operationKey(operation);
            if (inReport.has(key)) duplicate.add(key);
            inReport.add(key);
            forms.push([key, { operation, namespace, stamp: Number.isFinite(stamp) ? stamp : 0,
                mutation: { freshness, killed, survived, uncovered, sites } }]);
        }
        for (const [key, form] of forms) {
            if (duplicate.has(key)) {
                issues.unmatchedEntries += 1;
                continue;
            }
            const old = best.get(key);
            if (old === undefined || freshnessRank(form.mutation.freshness) > freshnessRank(old.mutation.freshness)
                || (form.mutation.freshness === old.mutation.freshness && form.stamp > old.stamp)) best.set(key, form);
        }
    }
    return [...best.values()];
}

function moduleNamespace(file: string): string {
    return file.replace(/^(?:.*?\/)?src\//u, "").replace(/\.[^.]+$/u, "").replaceAll("/", ".");
}

function mutationOwner(file: string, namespace: string): string | undefined {
    if (file.endsWith(".rs")) return namespace;
    const moduleName = moduleNamespace(file);
    return moduleName === namespace ? undefined
        : namespace.startsWith(moduleName + ".") ? namespace.slice(moduleName.length + 1) : namespace;
}

function freshnessRank(freshness: BrowserArchitectureCrapFreshness): number {
    return freshness === "current" ? 2 : freshness === "unknown" ? 1 : 0;
}

function splitMutatorSource(source: string): string[] {
    const separator = /\r\n|[\n\r\v\f\u001c-\u001e\u0085\u2028\u2029]/u;
    const lines = source.split(separator);
    if (lines.at(-1) === "") lines.pop();
    return lines.map((line) => line.replace(/[\t-\r\u001c-\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+$/u, ""));
}

async function readQualityReports(root: string) {
    const issues = { invalidReports: 0, unmatchedEntries: 0, limited: false };
    const base = path.join(root, ".metrics");
    let bytes = 0;
    let count = 0;
    let entries = 0;
    const mutation: Array<{ document: EdnMap; relativePath: string }> = [];

    async function directoryExists(directory: string): Promise<boolean> {
        try {
            const metadata = await lstat(directory);
            if (metadata.isDirectory()) return true;
            issues.invalidReports += 1;
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== "ENOENT") issues.invalidReports += 1;
        }
        return false;
    }

    async function readReport(file: string): Promise<EdnMap | undefined> {
        if (count >= MAX_REPORT_FILES || bytes >= MAX_REPORT_BYTES) {
            issues.limited = true;
            return undefined;
        }
        try {
            if (!(await lstat(file)).isFile()) {
                issues.invalidReports += 1;
                return undefined;
            }
            const fileHandle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
            try {
                const metadata = await fileHandle.stat();
                if (!metadata.isFile()) {
                    issues.invalidReports += 1;
                    return undefined;
                }
                const available = Math.min(MAX_REPORT_SIZE, MAX_REPORT_BYTES - bytes);
                if (metadata.size > available) {
                    issues.limited = true;
                    return undefined;
                }
                count += 1;
                const buffer = Buffer.alloc(metadata.size + 1);
                let offset = 0;
                while (offset < buffer.length) {
                    const { bytesRead } = await fileHandle.read(buffer, offset, buffer.length - offset, offset);
                    if (bytesRead === 0) break;
                    offset += bytesRead;
                }
                bytes += offset;
                if (offset !== metadata.size) {
                    issues.invalidReports += 1;
                    return undefined;
                }
                return parseQualityEdn(buffer.subarray(0, offset).toString("utf8"));
            } finally {
                await fileHandle.close();
            }
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== "ENOENT") issues.invalidReports += 1;
            return undefined;
        }
    }

    async function walk(directory: string, depth: number): Promise<void> {
        if (depth > 8) {
            issues.limited = true;
            return;
        }
        if (!await directoryExists(directory)) return;
        try {
            for await (const entry of await opendir(directory)) {
                entries += 1;
                if (entries > MAX_DIRECTORY_ENTRIES || count >= MAX_REPORT_FILES || bytes >= MAX_REPORT_BYTES) {
                    issues.limited = true;
                    return;
                }
                const file = path.join(directory, entry.name);
                if (entry.isDirectory()) {
                    await walk(file, depth + 1);
                } else if (entry.name.endsWith(".edn")) {
                    const report = await readReport(file);
                    if (report === undefined) continue;
                    const forms = rows(report.forms);
                    if (report.version !== 1 || nonemptyString(report.namespace) === undefined || forms === undefined) {
                        issues.invalidReports += 1;
                        continue;
                    }
                    mutation.push({ document: { ...report, forms }, relativePath: path.relative(root, file) });
                }
            }
        } catch {
            issues.invalidReports += 1;
        }
    }

    let crap: EdnMap[] | undefined;
    if (await directoryExists(base)) {
        const coverageReport = await readReport(path.join(base, "crap.edn"));
        if (coverageReport !== undefined) {
            crap = rows(coverageReport.entries);
            if (crap === undefined) issues.invalidReports += 1;
        }
        await walk(path.join(base, "mutate"), 0);
    }
    mutation.sort((a, b) => a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0);
    return { crap, mutation, issues };
}

function rows(value: EdnMap[string] | undefined): EdnMap[] | undefined {
    if (!Array.isArray(value)) return undefined;
    const parsed = value.map(ednMap);
    return parsed.every((item) => item !== undefined) ? parsed : undefined;
}

function nonemptyString(value: unknown): string | undefined {
    return typeof value === "string" && value.length <= 2048 && value.trim().length > 0 ? value : undefined;
}

function nonnegativeInteger(value: unknown): number | undefined {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function optionalMetric(value: unknown, limit = Number.MAX_SAFE_INTEGER): boolean {
    return value === null || value === undefined || (typeof value === "number" && value >= 0 && value <= limit);
}
function highestCrapFunction(file: CrapFileMetric): CrapFunctionMetric | undefined {
    let highest: CrapFunctionMetric | undefined;
    for (const fn of file.functions) {
        if (fn.crap === null || fn.coverage === null || fn.coverageKind === null) continue;
        if (highest === undefined) {
            highest = fn;
            continue;
        }
        const highestCrap = highest.crap;
        if (highestCrap === null) {
            highest = fn;
            continue;
        }
        if (fn.crap > highestCrap || (fn.crap === highestCrap && fn.name < highest.name)) {
            highest = fn;
        }
    }
    return highest;
}

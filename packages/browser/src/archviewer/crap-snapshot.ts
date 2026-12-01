import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import type { CrapFileMetric, CrapFunctionMetric } from "./crap-analysis";

/** CRAP 快照在工作区数据目录中的子目录。 */
export const CRAP_SNAPSHOT_DIRECTORY = "architecture-crap";

/** 当前 CRAP 快照结构版本。 */
export const CRAP_SNAPSHOT_SCHEMA_VERSION = 1;

/** CRAP 快照支持的覆盖率采集来源。 */
export type CrapCoverageTool = "c8" | "goal-board";

/** CRAP 快照的采集口径。 */
export interface CrapSnapshotCoverage {
    /** 覆盖率数据来源：包与 Goal Server 的 c8 报告，或 Goal Board 的合并报告。 */
    readonly tool: CrapCoverageTool;
    /** 采集工具或应用版本。 */
    readonly version: string;
    /** 覆盖率报告格式。 */
    readonly format: "lcov";
}

/** 一次成功采集的 CRAP 快照。 */
export interface CrapSnapshot {
    /** 快照结构版本；当前只支持 1。 */
    readonly schemaVersion: 1;
    /** 采集完成时间，ISO 8601 字符串。 */
    readonly collectedAt: string;
    /** 采集范围，例如 `packages/runtime`。 */
    readonly scope: string;
    /** 覆盖率采集口径。 */
    readonly coverage: CrapSnapshotCoverage;
    /** 按源文件保存的函数指标。 */
    readonly files: readonly CrapFileMetric[];
}

/**
 * 读取工作区数据目录中的全部有效 CRAP 快照。
 *
 * @remarks
 * 每个采集范围一个文件；无法解析或结构不完整的快照会被忽略，不影响架构图读取。
 *
 * @param workspaceDataDirectory - 当前工作区的数据目录。
 * @returns 有效快照，按采集范围排序。
 *
 * @example
 * ```ts
 * const snapshots = await readCrapSnapshots(workspaceDataDirectory);
 * ```
 */
export async function readCrapSnapshots(
    workspaceDataDirectory: string,
): Promise<readonly CrapSnapshot[]> {
    let entries;
    try {
        entries = await readdir(snapshotDirectory(workspaceDataDirectory), { withFileTypes: true });
    } catch (error) {
        if (isMissingDirectory(error)) return [];
        throw error;
    }
    const snapshots: CrapSnapshot[] = [];
    for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
        try {
            const text = await readFile(path.join(snapshotDirectory(workspaceDataDirectory), entry.name), "utf8");
            const snapshot = parseCrapSnapshot(JSON.parse(text) as unknown);
            if (snapshot !== undefined) snapshots.push(snapshot);
        } catch {
            continue;
        }
    }
    return snapshots.sort((left, right) => compareText(left.scope, right.scope));
}

/**
 * 原子写入一次 CRAP 快照。
 *
 * @remarks
 * 快照先写入同目录临时文件，再替换目标文件；失败时不会破坏上一份成功快照。
 *
 * @param workspaceDataDirectory - 当前工作区的数据目录。
 * @param snapshot - 已通过分析得到的快照。
 * @param signal - 在原子替换开始前取消写入并清理临时文件；已经开始的替换会结算。
 * @returns 快照文件路径。
 * @throws 目录创建、文件写入失败或取消时传播异常。
 *
 * @example
 * ```ts
 * await writeCrapSnapshot(workspaceDataDirectory, snapshot);
 * ```
 */
export async function writeCrapSnapshot(
    workspaceDataDirectory: string,
    snapshot: CrapSnapshot,
    signal?: AbortSignal,
): Promise<string> {
    signal?.throwIfAborted();
    const directory = snapshotDirectory(workspaceDataDirectory);
    await mkdir(directory, { recursive: true });
    const target = path.join(directory, `${encodeURIComponent(snapshot.scope)}.json`);
    const temporary = path.join(directory, `${path.basename(target)}.${process.pid}.${randomUUID()}.tmp`);
    try {
        await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
        signal?.throwIfAborted();
        await rename(temporary, target);
    } catch (error) {
        await rm(temporary, { force: true }).catch(() => undefined);
        throw error;
    }
    return target;
}

function snapshotDirectory(workspaceDataDirectory: string): string {
    return path.join(workspaceDataDirectory, CRAP_SNAPSHOT_DIRECTORY);
}

function parseCrapSnapshot(value: unknown): CrapSnapshot | undefined {
    if (!isRecord(value) || value.schemaVersion !== CRAP_SNAPSHOT_SCHEMA_VERSION) return undefined;
    if (typeof value.collectedAt !== "string" || typeof value.scope !== "string") return undefined;
    if (!isRecord(value.coverage)
        || (value.coverage.tool !== "c8" && value.coverage.tool !== "goal-board")
        || typeof value.coverage.version !== "string"
        || value.coverage.format !== "lcov") {
        return undefined;
    }
    if (!Array.isArray(value.files)) return undefined;

    const files: CrapFileMetric[] = [];
    for (const file of value.files) {
        if (!isRecord(file) || typeof file.path !== "string" || !Array.isArray(file.functions)) {
            return undefined;
        }
        if (file.sourceHash !== undefined && typeof file.sourceHash !== "string") {
            return undefined;
        }
        const functions: CrapFunctionMetric[] = [];
        for (const fn of file.functions) {
            if (!isFunctionMetric(fn)) return undefined;
            functions.push(fn);
        }
        files.push({
            path: file.path,
            ...(typeof file.sourceHash === "string" ? { sourceHash: file.sourceHash } : {}),
            functions,
        });
    }
    return {
        schemaVersion: CRAP_SNAPSHOT_SCHEMA_VERSION,
        collectedAt: value.collectedAt,
        scope: value.scope,
        coverage: {
            tool: value.coverage.tool,
            version: value.coverage.version,
            format: "lcov",
        },
        files,
    };
}

function isFunctionMetric(value: unknown): value is CrapFunctionMetric {
    if (!isRecord(value)) return false;
    return typeof value.name === "string"
        && Number.isInteger(value.startLine)
        && Number.isInteger(value.endLine)
        && typeof value.cyclomaticComplexity === "number"
        && (value.coverage === null || typeof value.coverage === "number")
        && (value.coverageKind === null || value.coverageKind === "branch" || value.coverageKind === "line")
        && (value.crap === null || typeof value.crap === "number");
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isMissingDirectory(error: unknown): boolean {
    return error instanceof Error
        && "code" in error
        && (error.code === "ENOENT" || error.code === "ENOTDIR");
}

function compareText(left: string, right: string): number {
    return left < right ? -1 : left > right ? 1 : 0;
}

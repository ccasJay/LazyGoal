import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { cpus, release, totalmem } from "node:os";
import { join } from "node:path";
import { writeFileAtomic } from "../packages/config/src/index";
import { isRecord } from "../packages/contracts/src/index";
import { renderReport } from "./benchmark.html";

export const reportDirectory = join(import.meta.dirname, ".lg-report");

/** Node 评测进程从启动到当前记录的 RSS 高水位，不包含子进程和 WebView。 */
export function peakRssBytes() {
    return process.resourceUsage().maxRSS * 1024;
}

type Batch = {
    suite: string;
    batchId: string;
    startedAt: string;
    mode: string;
    model: string | null;
    head: string | null;
    dirty: boolean | null;
    requested: number;
    revision?: string;
    suiteDigest?: string;
    budget?: { maxSteps: number; timeoutMs: number };
};

type Measurement = {
    caseId: string;
    status: string;
    reason: string | null;
    elapsedMs: number;
    peakRssBytes: number | null;
    metrics: Record<string, number | boolean | null>;
};

export type ResultRow = Batch & Measurement & { environmentId: string };

function machine() {
    const processors = cpus();
    return {
        platform: process.platform, arch: process.arch, osRelease: release(), nodeVersion: process.version,
        cpuModel: processors[0]?.model ?? null, logicalCpus: processors.length, totalMemoryBytes: totalmem(),
    };
}

async function environments(path: string) {
    const text = await readFile(path, "utf8").catch(error => {
        if (error.code !== "ENOENT") throw error;
        return "{}";
    });
    const data: unknown = JSON.parse(text);
    if (!isRecord(data)) throw new Error("Expected an environment map in environment.json.");
    return data;
}

function parseRow(line: string, index: number): ResultRow {
    const row = JSON.parse(line);
    if (!isRecord(row) || typeof row.batchId !== "string" || typeof row.suite !== "string"
        || typeof row.caseId !== "string" || typeof row.startedAt !== "string" || !isRecord(row.metrics)
        || typeof row.environmentId !== "string" || typeof row.status !== "string"
        || (row.head !== null && typeof row.head !== "string")
        || typeof row.elapsedMs !== "number" || !Number.isFinite(row.elapsedMs) || row.elapsedMs < 0
        || (row.peakRssBytes !== null && !Number.isSafeInteger(row.peakRssBytes))) {
        throw new Error(`Invalid benchmark measurement at results.jsonl line ${index + 1}.`);
    }
    return row as ResultRow;
}

/** 每批只在结算时追加一次。机器配置按内容区分，跨机器比较时保留原来的对应关系。 */
export async function publishBatch(batch: Batch, measurements: Measurement[], directory = reportDirectory) {
    if (measurements.length === 0) return;
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const environmentPath = join(directory, "environment.json");
    const resultsPath = join(directory, "results.jsonl");
    const host = machine();
    const environmentId = createHash("sha256").update(JSON.stringify(host)).digest("hex").slice(0, 16);
    const registry = await environments(environmentPath);
    registry[environmentId] = host;
    await writeFileAtomic(environmentPath, JSON.stringify(registry, null, 2) + "\n");

    const rows = measurements.map(item => ({ ...batch, ...item, environmentId }));
    await appendFile(resultsPath, rows.map(row => JSON.stringify(row) + "\n").join(""), { mode: 0o600 });
    const all = (await readFile(resultsPath, "utf8")).trimEnd().split("\n").map(parseRow);
    const html = join(directory, "report.html");
    await writeFileAtomic(html, renderReport(all, registry));
    return html;
}

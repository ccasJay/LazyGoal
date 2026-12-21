import {
    mkdir,
    readFile,
} from "node:fs/promises";
import { dirname } from "node:path";
import { goalMetricsCoveragePath, runMetricsPath } from "./goal-workspace-layout";

import type {
    MetricsStore,
    ModelCallMetricsCoverage,
    ModelCallMetricsCoverageStore,
    ModelCallMetricsGap,
    ModelCallMetricReadQuery,
    ModelCallMetricRecord,
} from "../../runtime/src/index";
import { modelCallMetricFileBinding } from "./generated/model-call-metrics-binding";
import type { ModelCallMetricFileRecord, ModelCallMetricsCoverageFileRecord } from "./metrics-file";
import { modelCallMetricsCoverageFileBinding } from "./generated/model-call-metrics-coverage-binding";
import { appendJsonl } from "./json-file-write";
import { KeyedSerialQueue } from "./keyed-serial-queue";

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function hasValidOccurredAt(value: string): boolean {
    return ISO_DATE_TIME.test(value) && Number.isFinite(Date.parse(value));
}

function validateMetricRecord(record: ModelCallMetricFileRecord): readonly string[] {
    const issues: string[] = [];
    for (const [field, value] of [
        ["goalId", record.goalId],
        ["runId", record.runId],
        ["callId", record.callId],
        ["executionUnitId", record.executionUnitId],
        ["modelId", record.recordType === "call_started" ? record.modelId : undefined],
    ] as const) {
        if (value !== undefined && value.length === 0) issues.push(`${field} must be a non-empty string`);
    }
    if (!hasValidOccurredAt(record.occurredAt)) issues.push("occurredAt must be an ISO-8601 timestamp");
    if (record.recordType === "call_finished") {
        if (record.usage.source === "provider_reported" || record.usage.source === "estimated") {
            for (const [field, value] of [
                ["usage.inputTokens", record.usage.inputTokens],
                ["usage.outputTokens", record.usage.source === "provider_reported" ? record.usage.outputTokens : undefined],
                ["usage.reasoningTokens", record.usage.source === "provider_reported" ? record.usage.reasoningTokens : undefined],
                ["usage.cachedInputTokens", record.usage.source === "provider_reported" ? record.usage.cachedInputTokens : undefined],
            ] as const) {
                if (value !== undefined && (!Number.isInteger(value) || value < 0 || !Number.isSafeInteger(value))) {
                    issues.push(`${field} must be a non-negative safe integer`);
                }
            }
        }
        if (record.usage.source === "provider_reported" && record.usage.reasoningTokens !== undefined
            && record.usage.reasoningTokens > record.usage.outputTokens) {
            issues.push("usage.reasoningTokens exceeds total generation");
        }
        for (const [field, value] of [
            ["requestDurationMs", record.requestDurationMs],
            ["decodeDurationMs", record.decodeDurationMs],
        ] as const) {
            if (value !== undefined && (!Number.isFinite(value) || value <= 0)) {
                issues.push(`${field} must be a positive finite number`);
            }
        }
    }
    return issues;
}

function validateCoverageRecord(record: ModelCallMetricsCoverageFileRecord): readonly string[] {
    const issues: string[] = [];
    for (const [field, value] of [
        ["goalId", record.goalId],
        ["runId", record.recordType === "call_gap" ? record.runId : undefined],
        ["callId", record.recordType === "call_gap" ? record.callId : undefined],
    ] as const) {
        if (value !== undefined && value.length === 0) issues.push(`${field} must be a non-empty string`);
    }
    if (!hasValidOccurredAt(record.occurredAt)) issues.push("occurredAt must be an ISO-8601 timestamp");
    return issues;
}

/** JSONL 记录违反当前调用指标协议时的错误代码。 */
export const MODEL_CALL_METRIC_STORE_PROTOCOL_ERROR_CODE =
    "MODEL_CALL_METRIC_STORE_PROTOCOL_ERROR" as const;

/**
 * 指标 JSONL 损坏、字段非法或事实互相冲突时抛出的协议错误。
 *
 * @example
 * ```ts
 * if (error instanceof ModelCallMetricStoreProtocolError) {
 *     console.error(error.code);
 * }
 * ```
 */
export class ModelCallMetricStoreProtocolError extends Error {
    readonly code = MODEL_CALL_METRIC_STORE_PROTOCOL_ERROR_CODE;

    constructor(message: string) {
        super(message);
        this.name = "ModelCallMetricStoreProtocolError";
    }
}

/**
 * 将模型调用指标事实追加到工作区范围 JSONL 文件。
 *
 * @remarks
 * 每个 `(goalId, runId)` 独立写入一个文件；实例内追加按 Run 串行化，读取时
 * 校验每一行并拒绝冲突的同类调用事实。Store 不做聚合、调用去重或跨进程锁。
 *
 * @example
 * ```ts
 * const store = new JsonFileMetricsStore("/data/metrics");
 * const records = await store.read({ goalId: "goal-1", runId: "run-1" });
 * ```
 */
export class JsonFileMetricsStore implements MetricsStore, ModelCallMetricsCoverageStore {
    private readonly appendQueue = new KeyedSerialQueue();
    private readonly coverageQueue = new KeyedSerialQueue();

    /** @param directory - 指标 JSONL 根目录；追加时按需创建子目录。 */
    constructor(private readonly directory: string) {}

    /**
     * 追加一条经协议校验的调用事实。
     *
     * @param record - 一次调用的开始事实或结束事实。
     * @returns 文件追加完成后 resolve。
     * @throws 记录不符合当前协议或文件系统写入失败时 reject。
     */
    append(record: ModelCallMetricRecord): Promise<void> {
        const parsed = modelCallMetricFileBinding.read(record, "reject");
        if (!parsed.ok || validateMetricRecord(parsed.data).length > 0) {
            throw new ModelCallMetricStoreProtocolError(
                "Invalid model call metric record",
            );
        }
        const key = this.keyFor(record.goalId, record.runId);
        const filePath = this.filePath(record.goalId, record.runId);
        return this.appendQueue.run(key, async () => {
            await this.ensureRunDirectory(record.goalId, record.runId);
            await appendJsonl({
                path: filePath,
                value: parsed.data,
                durable: false,
            });
        });
    }

    /**
     * 严格读取一个 Goal/Run 的全部 JSONL 调用事实。
     *
     * @param query - 需要读取的 Goal 与 Run 身份。
     * @returns 按持久化追加顺序排列的不可变事实；文件不存在时返回空数组。
     * @throws 非法 JSON、协议字段、文件身份或冲突事实时抛出协议错误；其他文件系统错误原样传播。
     */
    async read(
        query: ModelCallMetricReadQuery,
    ): Promise<readonly ModelCallMetricRecord[]> {
        this.assertIdentifier(query.goalId, "goalId");
        this.assertIdentifier(query.runId, "runId");
        let contents: string;
        try {
            contents = await readFile(
                this.filePath(query.goalId, query.runId),
                "utf8",
            );
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") {
                return Object.freeze([]);
            }
            throw error;
        }

        const lines = contents.split("\n");
        if (lines.at(-1) === "") lines.pop();
        const records: ModelCallMetricRecord[] = [];
        const factsByCallAndType = new Map<string, string>();
        for (let index = 0; index < lines.length; index += 1) {
            const line = lines[index]!;
            if (line.length === 0) {
                throw new ModelCallMetricStoreProtocolError(
                    `Empty model call metric record at line ${index + 1}`,
                );
            }
            let decoded: unknown;
            try {
                decoded = JSON.parse(line);
            } catch {
                throw new ModelCallMetricStoreProtocolError(
                    `Invalid model call metric JSON at line ${index + 1}`,
                );
            }
            const parsed = modelCallMetricFileBinding.read(decoded, "reject");
            if (!parsed.ok || validateMetricRecord(parsed.data).length > 0) {
                throw new ModelCallMetricStoreProtocolError(
                    `Invalid model call metric record at line ${index + 1}`,
                );
            }
            const record = parsed.data;
            if (
                record.goalId !== query.goalId
                || record.runId !== query.runId
            ) {
                throw new ModelCallMetricStoreProtocolError(
                    `Model call metric identity mismatch at line ${index + 1}`,
                );
            }
            const factKey = `${record.callId}\u0000${record.recordType}`;
            const serialized = JSON.stringify(record);
            const existing = factsByCallAndType.get(factKey);
            if (existing !== undefined && existing !== serialized) {
                throw new ModelCallMetricStoreProtocolError(
                    `Conflicting ${record.recordType} facts for call ${record.callId}`,
                );
            }
            factsByCallAndType.set(factKey, serialized);
            records.push(Object.freeze(record));
        }
        return Object.freeze(records);
    }

    /**
     * 首次为 Goal 持久化历史覆盖状态；后续调用保留既有状态。
     *
     * @param goalId - Session 的稳定标识。
     * @param historyCovered - 新建 Goal 为 `true`，既有历史 Goal 为 `false`。
     * @throws 目录或 JSONL 写入失败时 reject。
     */
    initializeGoal(goalId: string, historyCovered: boolean): Promise<void> {
        this.assertIdentifier(goalId, "goalId");
        return this.enqueueCoverage(goalId, async () => {
            if (await this.readCoverage(goalId) !== undefined) return;
            await this.appendCoverageRecord({
                recordType: "goal_initialized",
                goalId,
                historyCovered,
                occurredAt: new Date().toISOString(),
            });
        });
    }

    /**
     * 追加一个可检测的指标写入缺口；相同调用缺口只记录一次。
     *
     * @param gap - 发生事实写入失败的 Goal、Run 与调用标识。
     * @throws 缺口记录无法持久化时 reject。
     */
    recordGap(gap: ModelCallMetricsGap): Promise<void> {
        this.assertIdentifier(gap.goalId, "goalId");
        this.assertIdentifier(gap.runId, "runId");
        this.assertIdentifier(gap.callId, "callId");
        return this.enqueueCoverage(gap.goalId, async () => {
            if (await this.readCoverage(gap.goalId) === undefined) {
                await this.appendCoverageRecord({
                    recordType: "goal_initialized",
                    goalId: gap.goalId,
                    historyCovered: false,
                    occurredAt: new Date().toISOString(),
                });
            }
            const coverage = await this.readCoverage(gap.goalId);
            if (coverage?.gaps.some((existing) => existing.runId === gap.runId && existing.callId === gap.callId)) {
                return;
            }
            await this.appendCoverageRecord({
                recordType: "call_gap",
                ...gap,
                occurredAt: new Date().toISOString(),
            });
        });
    }

    /**
     * 严格读取 Goal 的覆盖标记与已知写入缺口。
     *
     * @param goalId - Session 的稳定标识。
     * @returns 覆盖状态；没有标记文件时返回 `undefined`。
     * @throws 损坏、未知或身份不匹配的覆盖记录时抛出协议错误；文件系统错误原样传播。
     */
    async readCoverage(goalId: string): Promise<ModelCallMetricsCoverage | undefined> {
        this.assertIdentifier(goalId, "goalId");
        let contents: string;
        try {
            contents = await readFile(this.coverageFilePath(goalId), "utf8");
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
            throw error;
        }

        const lines = contents.split("\n");
        if (lines.at(-1) === "") lines.pop();
        let historyCovered: boolean | undefined;
        const gaps = new Map<string, ModelCallMetricsGap>();
        for (let index = 0; index < lines.length; index += 1) {
            let decoded: unknown;
            try {
                decoded = JSON.parse(lines[index]!);
            } catch {
                throw new ModelCallMetricStoreProtocolError(
                    `Invalid model call metric coverage JSON at line ${index + 1}`,
                );
            }
            const parsed = modelCallMetricsCoverageFileBinding.read(decoded, "reject");
            if (!parsed.ok || validateCoverageRecord(parsed.data).length > 0 || parsed.data.goalId !== goalId) {
                throw new ModelCallMetricStoreProtocolError(
                    `Invalid model call metric coverage record at line ${index + 1}`,
                );
            }
            const record = parsed.data;
            if (record.recordType === "goal_initialized") {
                if (historyCovered !== undefined && historyCovered !== record.historyCovered) {
                    throw new ModelCallMetricStoreProtocolError("Conflicting Goal metric coverage markers");
                }
                historyCovered = record.historyCovered;
            } else {
                const key = JSON.stringify([record.runId, record.callId]);
                gaps.set(key, { goalId: record.goalId, runId: record.runId, callId: record.callId });
            }
        }
        if (historyCovered === undefined) {
            throw new ModelCallMetricStoreProtocolError("Metric coverage file is missing its Goal marker");
        }
        return Object.freeze({
            goalId,
            historyCovered,
            gaps: Object.freeze([...gaps.values()]),
        });
    }

    private enqueueCoverage<T>(goalId: string, operation: () => Promise<T>): Promise<T> {
        return this.coverageQueue.run(goalId, operation);
    }

    private async appendCoverageRecord(record: ModelCallMetricsCoverageFileRecord): Promise<void> {
        const parsed = modelCallMetricsCoverageFileBinding.read(record, "reject");
        if (!parsed.ok || validateCoverageRecord(parsed.data).length > 0) {
            throw new ModelCallMetricStoreProtocolError("Invalid model call metric coverage record");
        }
        await this.ensureIndexesDirectory(record.goalId);
        await appendJsonl({
            path: this.coverageFilePath(record.goalId),
            value: parsed.data,
            durable: false,
        });
    }

    private async ensureRunDirectory(goalId: string, runId: string): Promise<void> {
        await mkdir(dirname(this.filePath(goalId, runId)), { recursive: true, mode: 0o700 });
    }

    private async ensureIndexesDirectory(goalId: string): Promise<void> {
        await mkdir(dirname(this.coverageFilePath(goalId)), { recursive: true, mode: 0o700 });
    }

    private filePath(goalId: string, runId: string): string {
        return runMetricsPath(this.directory, goalId, runId);
    }

    private coverageFilePath(goalId: string): string {
        return goalMetricsCoveragePath(this.directory, goalId);
    }

    private keyFor(goalId: string, runId: string): string {
        this.assertIdentifier(goalId, "goalId");
        this.assertIdentifier(runId, "runId");
        return JSON.stringify([goalId, runId]);
    }

    private assertIdentifier(value: string, field: string): void {
        if (typeof value !== "string" || value.length === 0) {
            throw new ModelCallMetricStoreProtocolError(
                `${field} must be a non-empty string`,
            );
        }
    }
}

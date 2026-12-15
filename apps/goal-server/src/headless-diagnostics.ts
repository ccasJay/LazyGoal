import type {
    ModelCallMetricsGap,
    ModelCallMetricRecord,
    ModelInputRecord,
    ProviderReportedModelCallUsage,
} from "../../../packages/runtime/src/index";
import { projectModelCallDetails } from "../../../packages/session-metrics/src/index";

/** 单次 Headless 执行导出的逐调用用量文件名。 */
export const MODEL_CALLS_FILE = "model-calls.jsonl";
/** 单次 Headless 执行导出的请求上下文估算文件名。 */
export const CONTEXT_FILE = "context.jsonl";
/** 单次 Headless 执行导出的工具动作文件名。 */
export const TOOL_CALLS_FILE = "tool-calls.jsonl";
/** 宿主同步边界接受的每份诊断文件最大字节数。 */
export const MAX_DIAGNOSTIC_FILE_BYTES = 2 * 1024 * 1024;

/** 模型调用在轨迹中的收束状态；`unresolved` 表示没有结束事实。 */
export type ModelCallDiagnosticOutcome = "completed" | "failed" | "cancelled" | "unresolved";
/** 模型调用用量的来源；null 表示没有结束事实。 */
export type ModelCallDiagnosticUsageSource = "provider_reported" | "estimated" | "unavailable";

/**
 * `model-calls.jsonl` 的单次调用完整行。
 *
 * @remarks
 * 每行只描述同一 Goal/Run 内由 `callId` 标识的一次调用。实报字段只保存供应商
 * 上报值，估算输入写入独立的 `estimatedInputTokens`；缺少缓存值用 null 表示，
 * 与已上报的 0 区分。`outcome` 为 `unresolved` 表示调用只有开始事实或记录缺口。
 *
 * @example
 * ```ts
 * const row: ModelCallDiagnosticRow = {
 *     goalId: "goal-1", runId: "run-1", callId: "call-1", stepIndex: 1,
 *     executionUnitId: null, stage: "decide", model: "model-1",
 *     startedAt: "2026-01-01T00:00:00.000Z", endedAt: null, outcome: "unresolved",
 *     gap: false, requestDurationMs: null, decodeDurationMs: null,
 *     usageSource: null, inputTokens: null, cachedInputTokens: null,
 *     outputTokens: null, estimatedInputTokens: null,
 * };
 * ```
 */
export interface ModelCallDiagnosticRow {
    readonly goalId: string;
    readonly runId: string;
    readonly callId: string;
    /** 模型调用所属 Step 序号；只有独立输入记录明确关联时才存在。 */
    readonly stepIndex: number | null;
    /** 显式归属的执行单元；未知时为 null。 */
    readonly executionUnitId: string | null;
    readonly stage: "think" | "decide" | null;
    /** 开始事实记录的请求模型；未知时为 null。 */
    readonly model: string | null;
    readonly startedAt: string | null;
    readonly endedAt: string | null;
    readonly outcome: ModelCallDiagnosticOutcome;
    /** 是否存在记录指标写入失败的缺口标记。 */
    readonly gap: boolean;
    readonly requestDurationMs: number | null;
    readonly decodeDurationMs: number | null;
    readonly usageSource: ModelCallDiagnosticUsageSource | null;
    /** 供应商上报的输入 Token；估算或未上报时为 null。 */
    readonly inputTokens: number | null;
    /** 供应商上报的缓存输入 Token；缺失时为 null，0 是已测得值。 */
    readonly cachedInputTokens: number | null;
    /** 供应商上报的输出 Token；估算或未上报时为 null。 */
    readonly outputTokens: number | null;
    /** 本地估算的输入 Token；不进入实报总量。 */
    readonly estimatedInputTokens: number | null;
}

/** 构建 `model-calls.jsonl` 所需的持久化事实。 */
export interface ModelCallRowsInput {
    readonly goalId: string;
    readonly runId: string;
    /** 同一 Goal/Run 的调用开始与结束事实。 */
    readonly records: readonly ModelCallMetricRecord[];
    /** 指标覆盖率文件中的全部缺口标记；其他 Run 的缺口会被忽略。 */
    readonly gaps: readonly ModelCallMetricsGap[];
    /** 完整模型输入记录，仅用于按 callId 附带明确的步序与执行单元。 */
    readonly modelInputs?: readonly ModelInputRecord[];
}

/**
 * 把调用指标事实投影为 `model-calls.jsonl` 行。
 *
 * @param input - 同一 Goal/Run 的指标事实、缺口与输入记录。
 * @returns 每个 `callId` 一行，顺序与指标事实首次出现顺序一致。
 * @throws SessionMetricsProjectionError 事实身份不匹配或同类事实冲突时抛出。
 * @example
 * ```ts
 * const rows = buildModelCallRows({ goalId, runId, records, gaps });
 * ```
 */
export function buildModelCallRows(input: ModelCallRowsInput): readonly ModelCallDiagnosticRow[] {
    const inputs = new Map<string, ModelInputRecord>();
    for (const record of input.modelInputs ?? []) {
        if (record.goalId !== input.goalId || record.runId !== input.runId || inputs.has(record.callId)) continue;
        inputs.set(record.callId, record);
    }
    return projectModelCallDetails(input.goalId, input.runId, input.records, input.gaps).map((detail) => {
        const started = detail.started;
        const finished = detail.finished;
        const modelInput = inputs.get(detail.callId);
        const usage = finished?.usage;
        const reported = usage?.source === "provider_reported" ? usage : undefined;
        const estimated = usage?.source === "estimated" ? usage : undefined;
        return {
            goalId: input.goalId,
            runId: input.runId,
            callId: detail.callId,
            stepIndex: modelInput?.stepIndex ?? null,
            executionUnitId: started?.executionUnitId ?? modelInput?.executionUnitId ?? null,
            stage: started?.stage ?? modelInput?.stage ?? null,
            model: started?.modelId ?? null,
            startedAt: started?.occurredAt ?? null,
            endedAt: finished?.occurredAt ?? null,
            outcome: finished?.outcome ?? "unresolved",
            gap: detail.gap,
            requestDurationMs: positiveDuration(finished?.requestDurationMs),
            decodeDurationMs: positiveDuration(finished?.decodeDurationMs),
            usageSource: usage?.source ?? null,
            inputTokens: reported?.inputTokens ?? null,
            cachedInputTokens: reported === undefined ? null : measuredCachedInputTokens(reported),
            outputTokens: reported?.outputTokens ?? null,
            estimatedInputTokens: estimated?.inputTokens ?? null,
        };
    });
}

function positiveDuration(value: number | undefined): number | null {
    return value !== undefined && Number.isFinite(value) && value > 0 ? value : null;
}

function measuredCachedInputTokens(usage: ProviderReportedModelCallUsage): number | null {
    const cached = usage.cachedInputTokens;
    if (cached === undefined || !Number.isSafeInteger(cached) || cached < 0) return null;
    if (usage.inputTokens <= 0 || cached > usage.inputTokens) return null;
    return cached;
}

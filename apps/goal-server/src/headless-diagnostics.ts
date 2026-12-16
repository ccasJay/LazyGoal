import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { classifyModelAdapterFailure } from "../../../packages/llm-adapters/src/index";
import { readModelOutputTruncation, type LLMAdapter, type NormalizedUsage } from "../../../packages/llm-core/src/index";
import type { ModelContextObservation } from "../../../packages/model-call/src/index";
import type {
    ModelCallMetricsGap,
    ModelCallMetricRecord,
    ModelInputRecord,
    ProviderReportedModelCallUsage,
    TrajectoryEvent,
} from "../../../packages/runtime/src/index";
import { projectModelCallDetails } from "../../../packages/session-metrics/src/index";

const MAX_ADAPTER_FAILURES = 24;

/**
 * 记录 Headless 适配器调用和归一化完成数，不改变返回值、错误类型或重试。
 *
 * @remarks
 * 调用序号只在本 CLI 内有效，未必发出了 HTTP。失败仅保留最近 24 条本地枚举；
 * 截断且用量实报时附独立计数，不进入完成调用用量。不保存异常消息、模型响应、请求或凭据。
 * 完成表示适配器已产生完整响应，不等于决策已提交或工具已执行。
 *
 * @param adapter - 本进程正常执行使用的适配器。
 * @returns 等价适配器和限量统计读取口。
 */
export function observeHeadlessAdapter(adapter: LLMAdapter) {
    let attempts = 0;
    let completed = 0;
    let omittedFailures = 0;
    const failures: Array<{ attempt: number; code: string; usage?: NormalizedUsage }> = [];

    function record(attempt: number, error: unknown): void {
        if (failures.length === MAX_ADAPTER_FAILURES) {
            failures.shift();
            omittedFailures += 1;
        }
        const usage = readModelOutputTruncation(error)?.usage;
        const verifiedUsage = usage !== undefined && Number.isSafeInteger(usage.inputTokens) && usage.inputTokens >= 0
            && Number.isSafeInteger(usage.outputTokens) && usage.outputTokens >= 0
            && (usage.cachedInputTokens === undefined || Number.isSafeInteger(usage.cachedInputTokens) && usage.cachedInputTokens >= 0)
            ? usage : undefined;
        failures.push({ attempt, code: classifyModelAdapterFailure(error),
            ...(verifiedUsage === undefined ? {} : { usage: verifiedUsage }) });
    }

    const stream = adapter.stream;
    const observed: LLMAdapter = {
        ...(adapter.nativeConversationIdentity === undefined ? {} : {
            nativeConversationIdentity: adapter.nativeConversationIdentity,
        }),
        async generate(request, control) {
            const attempt = ++attempts;
            try {
                const response = await adapter.generate(request, control);
                completed += 1;
                return response;
            } catch (error) {
                record(attempt, error);
                throw error;
            }
        },
        ...(stream === undefined ? {} : {
            async *stream(request, control) {
                const attempt = ++attempts;
                try {
                    let finished = false;
                    for await (const event of stream.call(adapter, request, control)) {
                        finished ||= event.kind === "completed";
                        yield event;
                    }
                    if (finished) completed += 1;
                } catch (error) {
                    record(attempt, error);
                    throw error;
                }
            },
        }),
    };
    return { adapter: observed, snapshot: () => ({ attempts, completed, omittedFailures, failures: [...failures] }) };
}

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

/** 一次请求上下文的互斥分项估算；各分项之和等于总数。 */
export interface ModelContextDiagnosticParts {
    readonly systemPrompt: number;
    readonly toolDefinitions: number;
    readonly currentTask: number;
    readonly historyMessages: number;
    readonly toolObservations: number;
    readonly other: number;
}

/**
 * `context.jsonl` 的单次实际请求上下文估算行。
 *
 * @remarks
 * 与 `model-calls.jsonl` 共用 `callId`。只保存估算方法、单位、数量与压缩截断状态，
 * 不保存消息正文或工具参数；未知压缩/截断事实写 null，不能当作未发生。
 *
 * @example
 * ```ts
 * const row: ModelContextDiagnosticRow = {
 *     goalId: "goal-1", runId: "run-1", callId: "call-1", stepIndex: 1,
 *     executionUnitId: null, stage: "decide", method: "character-v1", unit: "character",
 *     total: 120, messageCount: 2, toolCount: 0,
 *     parts: { systemPrompt: 20, toolDefinitions: 0, currentTask: 40,
 *         historyMessages: 30, toolObservations: 0, other: 30 },
 *     compaction: false, truncation: false,
 * };
 * ```
 */
export interface ModelContextDiagnosticRow {
    readonly goalId: string;
    readonly runId: string;
    readonly callId: string;
    readonly stepIndex: number | null;
    readonly executionUnitId: string | null;
    readonly stage: "think" | "decide" | null;
    /** 估算方法标识，与模型选择的输入估算器种类一致。 */
    readonly method: "character-v1" | "token-encoding";
    /** 计量单位。 */
    readonly unit: "character" | "token";
    /** Token 计量器使用的离线编码；字符计量时省略。 */
    readonly encoding?: "cl100k_base" | "o200k_base";
    /** 估算总数，等于 `parts` 各分项之和。 */
    readonly total: number;
    readonly messageCount: number;
    readonly toolCount: number;
    readonly parts: ModelContextDiagnosticParts;
    /** 本请求是否由压缩接续会话；null 表示组装来源不可判定。 */
    readonly compaction: boolean | null;
    /** 本请求是否因预算或 Epoch 边界移除了历史；null 表示不可判定。 */
    readonly truncation: boolean | null;
}

/**
 * 把实际请求的上下文观察投影为 `context.jsonl` 行。
 *
 * @param observations - 同一 Goal/Run 的观察事实，按实际调用顺序传入。
 * @returns 每个 `callId` 一行；完全相同的事实只保留一次。
 * @throws Error 身份不一致或同一 `callId` 存在互相冲突的事实时抛出。
 * @example
 * ```ts
 * const rows = buildContextRows(observations);
 * ```
 */
export function buildContextRows(
    observations: readonly ModelContextObservation[],
): readonly ModelContextDiagnosticRow[] {
    const seen = new Map<string, { readonly serialized: string; readonly row: ModelContextDiagnosticRow }>();
    for (const observation of observations) {
        const first = seen.values().next().value;
        if (first !== undefined
            && (first.row.goalId !== observation.goalId || first.row.runId !== observation.runId)) {
            throw new Error("Conflicting context observation identity");
        }
        const parts: ModelContextDiagnosticParts = {
            systemPrompt: observation.parts.systemPrompt,
            toolDefinitions: observation.parts.toolDefinitions,
            currentTask: observation.parts.currentTask,
            historyMessages: observation.parts.historyMessages,
            toolObservations: observation.parts.toolObservations,
            other: observation.parts.other,
        };
        const row: ModelContextDiagnosticRow = {
            goalId: observation.goalId,
            runId: observation.runId,
            callId: observation.callId,
            stepIndex: observation.stepIndex,
            executionUnitId: observation.executionUnitId ?? null,
            stage: observation.stage,
            method: observation.method,
            unit: observation.unit,
            ...(observation.encoding === undefined ? {} : { encoding: observation.encoding }),
            total: parts.systemPrompt + parts.toolDefinitions + parts.currentTask
                + parts.historyMessages + parts.toolObservations + parts.other,
            messageCount: observation.messageCount,
            toolCount: observation.toolCount,
            parts,
            compaction: observation.compaction,
            truncation: observation.truncation,
        };
        const serialized = JSON.stringify(row);
        const existing = seen.get(observation.callId);
        if (existing !== undefined) {
            if (existing.serialized !== serialized) throw new Error("Conflicting context observations");
            continue;
        }
        seen.set(observation.callId, { serialized, row });
    }
    return [...seen.values()].map(entry => entry.row);
}

/** 可用关联标识的安全格式；外部无法匹配的标识按 Trial 内局部编号替代。 */
const SAFE_IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
/** 已声明工具名的安全格式。 */
const SAFE_TOOL_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;
/** 受控错误码的安全格式。 */
const SAFE_ERROR_CODE = /^[A-Z][A-Z0-9_]{0,63}$/;

/**
 * `trajectory.jsonl` 的关联投影行。
 *
 * @remarks
 * 保留原序号、时间、类型与可用的内部关联标识；不包含工具参数、观察正文或其他自由文本。
 * 无法匹配合法格式的外部标识使用 Trial 内局部编号。
 *
 * @example
 * ```ts
 * const row: TrajectoryTraceRow = {
 *     sequence: 4, occurredAt: "2026-01-01T00:00:00.000Z", type: "tool_started",
 *     actionId: "action-1", toolId: "bash",
 * };
 * ```
 */
export interface TrajectoryTraceRow {
    readonly sequence: number;
    readonly occurredAt: string;
    readonly type: TrajectoryEvent["eventType"];
    readonly executionUnitId?: string;
    readonly stepIndex?: number;
    readonly actionId?: string;
    readonly toolId?: string;
    readonly outcome?: string;
    readonly callId?: string;
}

/**
 * 将已提交轨迹事件投影为带关联标识的 JSONL 行。
 *
 * @param events - 同一 Goal/Run 的已提交轨迹事件。
 * @returns 按 `sequence` 升序排列的投影行；不改变原始事件。
 * @throws Error 事件属于其他 Goal/Run 时抛出。
 * @example
 * ```ts
 * const trace = projectTrajectoryTrace(events);
 * ```
 */
export function projectTrajectoryTrace(events: readonly TrajectoryEvent[]): readonly TrajectoryTraceRow[] {
    const sorted = [...events].sort((left, right) => left.sequence - right.sequence);
    const identity = transitionIdentity(sorted);
    const actionIds = actionIdMap(sorted);
    return sorted.map((event) => {
        assertEventIdentity(event, identity);
        const rawActionId = eventActionId(event);
        const toolId = eventToolId(event);
        const outcome = eventOutcome(event);
        const callId = eventCallId(event);
        return {
            sequence: event.sequence,
            occurredAt: event.occurredAt,
            type: event.eventType,
            ...(event.executionUnitId !== undefined && SAFE_IDENTIFIER.test(event.executionUnitId)
                ? { executionUnitId: event.executionUnitId } : {}),
            ...(event.stepIndex === undefined ? {} : { stepIndex: event.stepIndex }),
            ...(rawActionId === undefined ? {} : { actionId: actionIds.get(rawActionId)! }),
            ...(toolId !== undefined && SAFE_TOOL_NAME.test(toolId) ? { toolId } : {}),
            ...(outcome === undefined ? {} : { outcome }),
            ...(callId !== undefined && SAFE_IDENTIFIER.test(callId) ? { callId } : {}),
        };
    });
}

/** 单次工具动作的 PowerShell 中立诊断结果类别。 */
export type ToolCallDiagnosticOutcome = "success" | "failure" | "rejected" | "cancelled" | "unknown";

/**
 * `tool-calls.jsonl` 的单个工具动作行。
 *
 * @remarks
 * 从已提交轨迹事件按 `actionId` 重建；耗时仅由有效的开始/结束时间对计算，无法确定的
 * 耗时、结果、输出字节数写 null，不从其它动作推算。字节数是紧凑 JSON 的 UTF-8 字节数。
 *
 * @example
 * ```ts
 * const row: ToolCallDiagnosticRow = {
 *     goalId: "goal-1", runId: "run-1", actionId: "action-1", toolId: "bash",
 *     executionUnitId: null, stepIndex: null, sequenceStart: 4, sequenceEnd: 7,
 *     startedAt: "2026-01-01T00:00:00.000Z", endedAt: "2026-01-01T00:00:01.000Z",
 *     durationMs: 1000, attempts: 1, outcome: "success", errorCode: null,
 *     inputBytes: 20, outputBytes: 80, inputTruncated: false, outputTruncated: null,
 * };
 * ```
 */
export interface ToolCallDiagnosticRow {
    readonly goalId: string;
    readonly runId: string;
    readonly actionId: string;
    readonly toolId: string;
    readonly executionUnitId: string | null;
    readonly stepIndex: number | null;
    readonly sequenceStart: number;
    readonly sequenceEnd: number;
    readonly startedAt: string | null;
    readonly endedAt: string | null;
    readonly durationMs: number | null;
    readonly attempts: number | null;
    readonly outcome: ToolCallDiagnosticOutcome;
    /** 受控错误码；缺失或非受控自由文本时为 null。 */
    readonly errorCode: string | null;
    readonly inputBytes: number | null;
    readonly outputBytes: number | null;
    /** 实际输入是否被截断；无输入事实时为 null。 */
    readonly inputTruncated: boolean | null;
    /** 最终观察是否声明了截断；工具未报告时为 null。 */
    readonly outputTruncated: boolean | null;
}

/** 构建 `tool-calls.jsonl` 所需的已提交轨迹。 */
export interface ToolCallRowsInput {
    readonly goalId: string;
    readonly runId: string;
    readonly events: readonly TrajectoryEvent[];
}

/**
 * 从已提交轨迹重建每个可执行工具动作的一行诊断。
 *
 * @param input - 同一 Goal/Run 已提交的轨迹事件，不得包含未提交尾部事件。
 * @returns 按首个关联事件序号升序排列的动作行。
 * @throws Error 事件属于其他 Goal/Run，或动作工具名缺失/冲突时抛出。
 * @example
 * ```ts
 * const rows = buildToolCallRows({ goalId, runId, events: committed });
 * ```
 */
export function buildToolCallRows(input: ToolCallRowsInput): readonly ToolCallDiagnosticRow[] {
    const sorted = [...input.events].sort((left, right) => left.sequence - right.sequence);
    const actionIds = actionIdMap(sorted);
    interface Group {
        readonly rawActionId: string;
        readonly events: TrajectoryEvent[];
        readonly toolIds: Set<string>;
        readonly executionUnits: Set<string>;
        readonly stepIndexes: Set<number>;
        attempts: number;
        firstStarted: TrajectoryEvent | null;
        lastStarted: TrajectoryEvent | null;
        finished: TrajectoryEvent | null;
        observed: TrajectoryEvent | null;
        interrupted: TrajectoryEvent | null;
        executable: boolean;
    }
    const groups = new Map<string, Group>();
    for (const event of sorted) {
        if (event.goalId !== input.goalId || event.runId !== input.runId) {
            throw new Error("Cross-run trajectory event");
        }
        const rawActionId = eventActionId(event);
        if (rawActionId === undefined) continue;
        let group = groups.get(rawActionId);
        if (group === undefined) {
            group = {
                rawActionId, events: [], toolIds: new Set(), executionUnits: new Set(), stepIndexes: new Set(),
                attempts: 0, firstStarted: null, lastStarted: null, finished: null, observed: null,
                interrupted: null, executable: false,
            };
            groups.set(rawActionId, group);
        }
        group.events.push(event);
        if (event.executionUnitId !== undefined) group.executionUnits.add(event.executionUnitId);
        if (event.stepIndex !== undefined) group.stepIndexes.add(event.stepIndex);
        const toolId = eventToolId(event);
        if (toolId !== undefined) group.toolIds.add(toolId);
        switch (event.eventType) {
            case "tool_attempt_started":
                group.attempts += 1;
                group.executable = true;
                break;
            case "tool_attempt_failed":
                group.executable = true;
                break;
            case "tool_started":
                group.executable = true;
                group.firstStarted ??= event;
                group.lastStarted = event;
                break;
            case "tool_finished":
                group.executable = true;
                group.finished = event;
                break;
            case "observation_recorded":
                group.executable = true;
                group.observed = event;
                break;
            case "run_interrupted_action_unknown":
                group.executable = true;
                group.interrupted = event;
                break;
        }
    }
    const rows: ToolCallDiagnosticRow[] = [];
    for (const group of groups.values()) {
        if (!group.executable) continue;
        if (group.toolIds.size !== 1) throw new Error("Missing or conflicting tool identifier");
        const toolId = [...group.toolIds][0]!;
        if (!SAFE_TOOL_NAME.test(toolId)) throw new Error("Unsafe tool identifier");
        const actionId = actionIds.get(group.rawActionId)!;
        const sequences = group.events.map(event => event.sequence);
        const startedAt = group.firstStarted?.occurredAt ?? null;
        const finalEvent = group.observed ?? group.finished;
        const endedAt = finalEvent?.occurredAt ?? null;
        const durationMs = startedAt === null || endedAt === null ? null : positiveElapsed(startedAt, endedAt);
        const observation = finalObservation(group.observed, group.finished);
        const outcome: ToolCallDiagnosticOutcome = observation !== undefined
            ? observation.kind
            : group.interrupted !== null ? "cancelled" : "unknown";
        const toolInput = group.lastStarted === null ? undefined : startedInput(group.lastStarted);
        const inputBytes = toolInput === undefined ? null : byteLength(toolInput);
        const outputBytes = observation === undefined ? null : byteLength(observation.raw);
        rows.push({
            goalId: input.goalId,
            runId: input.runId,
            actionId,
            toolId,
            executionUnitId: group.executionUnits.size === 1 ? [...group.executionUnits][0]! : null,
            stepIndex: group.stepIndexes.size === 1 ? [...group.stepIndexes][0]! : null,
            sequenceStart: Math.min(...sequences),
            sequenceEnd: Math.max(...sequences),
            startedAt,
            endedAt,
            durationMs,
            attempts: group.attempts > 0 ? group.attempts : null,
            outcome,
            errorCode: observation?.errorCode ?? null,
            inputBytes,
            outputBytes,
            inputTruncated: inputBytes === null ? null : false,
            outputTruncated: observation?.outputTruncated ?? null,
        });
    }
    return rows.sort((left, right) => left.sequenceStart - right.sequenceStart);
}

function actionIdMap(events: readonly TrajectoryEvent[]): ReadonlyMap<string, string> {
    const safe = new Set<string>();
    const mapping = new Map<string, string>();
    for (const event of events) {
        const raw = eventActionId(event);
        if (raw !== undefined && SAFE_IDENTIFIER.test(raw)) safe.add(raw);
    }
    let local = 0;
    for (const event of events) {
        const raw = eventActionId(event);
        if (raw === undefined || mapping.has(raw)) continue;
        if (SAFE_IDENTIFIER.test(raw)) {
            mapping.set(raw, raw);
            continue;
        }
        let candidate: string;
        do {
            local += 1;
            candidate = `action-${local}`;
        } while (safe.has(candidate));
        safe.add(candidate);
        mapping.set(raw, candidate);
    }
    return mapping;
}

function transitionIdentity(events: readonly TrajectoryEvent[]) {
    const first = events[0];
    return first === undefined ? undefined : { goalId: first.goalId, runId: first.runId };
}

function assertEventIdentity(
    event: TrajectoryEvent,
    identity: ReturnType<typeof transitionIdentity>,
): void {
    if (identity !== undefined && (event.goalId !== identity.goalId || event.runId !== identity.runId)) {
        throw new Error("Cross-run trajectory event");
    }
}

function eventActionId(event: TrajectoryEvent): string | undefined {
    if (event.actionId !== undefined && event.actionId.length > 0) return event.actionId;
    const payload = event.payload as { actionId?: unknown; action?: { actionId?: unknown } };
    if (typeof payload.actionId === "string" && payload.actionId.length > 0) return payload.actionId;
    if (typeof payload.action?.actionId === "string" && payload.action.actionId.length > 0) return payload.action.actionId;
    return undefined;
}

function eventToolId(event: TrajectoryEvent): string | undefined {
    const payload = event.payload as { toolId?: unknown; action?: { toolId?: unknown } };
    if (typeof payload.toolId === "string") return payload.toolId;
    if (typeof payload.action?.toolId === "string") return payload.action.toolId;
    return undefined;
}

function eventOutcome(event: TrajectoryEvent): string | undefined {
    if (event.eventType !== "tool_finished") return undefined;
    const observation = (event.payload as { observation?: { kind?: unknown } }).observation;
    return typeof observation?.kind === "string" ? observation.kind : undefined;
}

function eventCallId(event: TrajectoryEvent): string | undefined {
    const payload = event.payload as { modelCallId?: unknown };
    return typeof payload.modelCallId === "string" ? payload.modelCallId : undefined;
}

function startedInput(event: TrajectoryEvent): unknown {
    return event.eventType === "tool_started" ? (event.payload as { input?: unknown }).input : undefined;
}

interface FinalObservationView {
    readonly raw: unknown;
    readonly kind: "success" | "failure" | "rejected";
    readonly errorCode: string | null;
    readonly outputTruncated: boolean | null;
}

function finalObservation(
    observed: TrajectoryEvent | null,
    finished: TrajectoryEvent | null,
): FinalObservationView | undefined {
    const event = observed ?? finished;
    if (event === null) return undefined;
    const observation = (event.payload as { observation?: { kind?: unknown; output?: unknown; code?: unknown } }).observation;
    if (observation?.kind === "success") {
        const output = observation.output;
        const outputTruncated = typeof output === "object" && output !== null
            && typeof (output as { truncated?: unknown }).truncated === "boolean"
            ? (output as { truncated: boolean }).truncated : null;
        return { raw: observation, kind: "success", errorCode: null, outputTruncated };
    }
    if (observation?.kind === "failure") {
        const errorCode = typeof observation.code === "string" && SAFE_ERROR_CODE.test(observation.code)
            ? observation.code : null;
        return { raw: observation, kind: "failure", errorCode, outputTruncated: null };
    }
    if (observation?.kind === "rejected") {
        return { raw: observation, kind: "rejected", errorCode: null, outputTruncated: null };
    }
    return undefined;
}

function byteLength(value: unknown): number {
    return Buffer.byteLength(JSON.stringify(value) ?? "null", "utf8");
}

/** 诊断导出的逐文件结果；`written` 表示文件已落盘，`skipped` 表示该文件被隔离跳过。 */
export type TrialDiagnosticsExportStatus = Readonly<Record<"modelCalls" | "context" | "toolCalls", "written" | "skipped">>;

/**
 * `writeTrialDiagnostics` 的输入；所有事实均来自同一 Goal/Run 及其临时执行目录。
 *
 * @example
 * ```ts
 * const result = await writeTrialDiagnostics({
 *     outputDir, goalId, runId, modelCalls: null, observations, events,
 * });
 * ```
 */
export interface TrialDiagnosticsExportInput {
    readonly outputDir: string;
    readonly goalId: string;
    readonly runId: string;
    /** 调用指标不可读时用 null 跳过对应明细；仅缺模型输入时仍从指标投影。 */
    readonly modelCalls: Omit<ModelCallRowsInput, "goalId" | "runId"> | null;
    readonly observations: readonly ModelContextObservation[];
    readonly events: readonly TrajectoryEvent[];
}

/**
 * 在临时执行目录清理前写出三份受限诊断明细。
 *
 * @remarks
 * 每份文件独立构建、校验大小并写入；任何一份的构建、超限或写入失败只跳过该文件，
 * 不抛错、不删除其它文件、不重试模型，也不改变既有结果与退出码。每份文件至多
 * `MAX_DIAGNOSTIC_FILE_BYTES`；无内容的明细写为空文件。
 *
 * @param input - 同一 Goal/Run 的指标、缺口、输入记录、上下文观察与已提交事件。
 * @returns 每份明细的写入或跳过结果。
 * @example
 * ```ts
 * const status = await writeTrialDiagnostics(input);
 * ```
 */
export async function writeTrialDiagnostics(
    input: TrialDiagnosticsExportInput,
): Promise<TrialDiagnosticsExportStatus> {
    const status = { modelCalls: "skipped", context: "skipped", toolCalls: "skipped" } as {
        modelCalls: "written" | "skipped";
        context: "written" | "skipped";
        toolCalls: "written" | "skipped";
    };
    const artifacts = [
        ["modelCalls", MODEL_CALLS_FILE, () => input.modelCalls === null ? undefined : buildModelCallRows({
            ...input.modelCalls, goalId: input.goalId, runId: input.runId,
        })],
        ["context", CONTEXT_FILE, () => buildContextRows(input.observations.filter(
            observation => observation.goalId === input.goalId && observation.runId === input.runId,
        ))],
        ["toolCalls", TOOL_CALLS_FILE, () => buildToolCallRows({
            goalId: input.goalId, runId: input.runId, events: input.events,
        })],
    ] as const;
    for (const [key, name, build] of artifacts) {
        let attempted = false;
        try {
            const rows = build();
            if (rows === undefined) continue;
            const content = rows.map(row => JSON.stringify(row) + "\n").join("");
            if (Buffer.byteLength(content, "utf8") > MAX_DIAGNOSTIC_FILE_BYTES) continue;
            attempted = true;
            await writeFile(join(input.outputDir, name), content, { flag: "wx", mode: 0o600 });
            status[key] = "written";
        } catch {
            if (attempted) await rm(join(input.outputDir, name), { force: true }).catch(() => {});
        }
    }
    return status;
}

function positiveElapsed(startedAt: string, endedAt: string): number | null {
    const started = Date.parse(startedAt);
    const ended = Date.parse(endedAt);
    if (!Number.isFinite(started) || !Number.isFinite(ended) || ended < started) return null;
    return ended - started;
}

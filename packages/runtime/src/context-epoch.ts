import type { GoalMessage, ModelContextEpochState } from "./domain";
import type { EpochRange } from "./trajectory";

/** Context Epoch 运行时校验失败的稳定错误码。 */
export const MODEL_CONTEXT_CHECKPOINT_INVALID = "MODEL_CONTEXT_CHECKPOINT_INVALID" as const;

/** Epoch 检查点协议或边界非法时抛出的错误。 */
export class ModelContextCheckpointError extends Error {
    readonly code = MODEL_CONTEXT_CHECKPOINT_INVALID;
    constructor(message: string) {
        super(`${MODEL_CONTEXT_CHECKPOINT_INVALID}: ${message}`);
        this.name = "ModelContextCheckpointError";
    }
}

/** 创建新 Goal 的初始 Epoch。 */
export function createInitialContextEpoch(): ModelContextEpochState {
    return Object.freeze({
        version: 1 as const,
        number: 0,
        conversationStartIndex: 0,
        openedAtSequence: 0,
    });
}

/** 将当前 Epoch 投影为可写 Trajectory 范围。 */
export function toEpochRange(
    epoch: ModelContextEpochState,
    conversationLength: number,
    closedThroughSequence: number,
): EpochRange {
    assertEpoch(epoch);
    if (!Number.isSafeInteger(conversationLength) || conversationLength < epoch.conversationStartIndex) {
        throw new ModelContextCheckpointError("conversation length is outside epoch range");
    }
    if (!Number.isSafeInteger(closedThroughSequence) || closedThroughSequence < 0) {
        throw new ModelContextCheckpointError("closedThroughSequence is invalid");
    }
    return Object.freeze({
        number: epoch.number,
        conversationStartIndex: epoch.conversationStartIndex,
        conversationEndIndexExclusive: conversationLength,
        closedThroughSequence,
    });
}

/** 推进 Epoch 时可选的原点或压缩来源声明。 */
export type AdvanceContextEpochSource =
    | { readonly sourceRunId: string }
    | { readonly originRunId: string };

/** 基于完整消息边界打开下一个 Epoch。 */
export function advanceContextEpoch(
    current: ModelContextEpochState,
    messages: readonly GoalMessage[],
    newStartIndex: number,
    openedAtSequence: number,
    source?: AdvanceContextEpochSource,
): ModelContextEpochState {
    assertEpoch(current);
    if (!Array.isArray(messages)) throw new ModelContextCheckpointError("messages must be an array");
    if (!Number.isSafeInteger(newStartIndex) || newStartIndex < current.conversationStartIndex || (messages.length > 0 && newStartIndex >= messages.length)) {
        throw new ModelContextCheckpointError("new Epoch must retain at least one complete message");
    }
    if (!Number.isSafeInteger(openedAtSequence) || openedAtSequence < 0) {
        throw new ModelContextCheckpointError("openedAtSequence is invalid");
    }
    const originFields = resolveAdvancedOrigin(source, openedAtSequence);
    return Object.freeze({
        version: 1 as const,
        number: current.number + 1,
        conversationStartIndex: newStartIndex,
        openedAtSequence,
        ...originFields,
    });
}

function resolveAdvancedOrigin(
    source: AdvanceContextEpochSource | undefined,
    openedAtSequence: number,
): Pick<ModelContextEpochState, "originRunId" | "originOpenedAtSequence" | "compactionSourceRunId"> {
    if (source === undefined) return {};
    if ("sourceRunId" in source) {
        if (source.sourceRunId.length === 0) {
            throw new ModelContextCheckpointError("compaction source run must be non-empty");
        }
        return {
            originRunId: source.sourceRunId,
            originOpenedAtSequence: openedAtSequence,
            compactionSourceRunId: source.sourceRunId,
        };
    }
    if (source.originRunId.length === 0) {
        throw new ModelContextCheckpointError("origin run must be non-empty");
    }
    return {
        originRunId: source.originRunId,
        originOpenedAtSequence: openedAtSequence,
    };
}

/**
 * 为同一 Goal 的后继 Run 继承当前上下文 Epoch。
 *
 * @remarks
 * 编号为 0 的初始 Epoch 直接保持初始形态；已推进的 Epoch 保留编号、对话起点、
 * 压缩来源与原点坐标，并将新 Run 局部的 `openedAtSequence` 归零。
 *
 * @param previous - 上一个已结束 Run 的 Epoch 状态。
 * @param previousRunId - 上一个已结束 Run 的稳定标识。
 * @returns 冻结后的后继 Run 初始 Epoch 状态。
 * @throws `previous` 非法或 `previousRunId` 为空时抛出 {@link ModelContextCheckpointError}。
 * @example
 * ```ts
 * const nextEpoch = inheritContextEpochForNextRun(previousRun.contextEpoch, previousRun.id);
 * ```
 */
export function inheritContextEpochForNextRun(
    previous: ModelContextEpochState,
    previousRunId: string,
): ModelContextEpochState {
    assertEpoch(previous);
    if (previousRunId.length === 0) {
        throw new ModelContextCheckpointError("previous run id must be non-empty");
    }
    if (previous.number === 0) {
        return createInitialContextEpoch();
    }
    const originRunId = previous.originRunId ?? previousRunId;
    const originOpenedAtSequence = previous.originOpenedAtSequence ?? previous.openedAtSequence;
    return Object.freeze({
        version: 1 as const,
        number: previous.number,
        conversationStartIndex: previous.conversationStartIndex,
        openedAtSequence: 0,
        originRunId,
        originOpenedAtSequence,
        ...(previous.compactionSourceRunId === undefined
            ? {}
            : { compactionSourceRunId: previous.compactionSourceRunId }),
    });
}

/**
 * 为同一 Epoch 的后继 Run 继承已发现工具集合并按当前授权过滤。
 *
 * @remarks
 * 保持原有顺序并去重，剔除不在当前授权集合内的工具 ID。
 *
 * @param previousToolIds - 上一个 Run 已暴露的工具 ID 列表。
 * @param authorizedToolIds - 新 Run 允许使用的授权工具 ID 集合。
 * @returns 过滤并去重后的冻结工具 ID 列表。
 * @example
 * ```ts
 * const tools = inheritExposedToolIds(["read_file", "bash"], ["read_file"]);
 * ```
 */
export function inheritExposedToolIds(
    previousToolIds: readonly string[],
    authorizedToolIds: readonly string[],
): readonly string[] {
    const allowed = new Set(authorizedToolIds);
    const seen = new Set<string>();
    const retained: string[] = [];
    for (const toolId of previousToolIds) {
        if (!allowed.has(toolId) || seen.has(toolId)) continue;
        seen.add(toolId);
        retained.push(toolId);
    }
    return Object.freeze(retained);
}

/** 选择满足压力阈值的最大最新后缀起点。 */
export function selectEpochConversationStart(
    units: readonly { readonly startIndex: number; readonly endIndexExclusive: number; readonly tokens: number }[],
    pressureLimit: number,
): number {
    if (!Number.isSafeInteger(pressureLimit) || pressureLimit <= 0) {
        throw new ModelContextCheckpointError("pressureLimit is invalid");
    }
    let total = 0;
    let start = units.length > 0 ? units[units.length - 1]!.startIndex : 0;
    for (let index = units.length - 1; index >= 0; index -= 1) {
        const unit = units[index]!;
        if (!Number.isSafeInteger(unit.tokens) || unit.tokens < 0) {
            throw new ModelContextCheckpointError("conversation unit tokens are invalid");
        }
        if (total + unit.tokens > pressureLimit && index < units.length - 1) break;
        total += unit.tokens;
        start = unit.startIndex;
    }
    return start;
}

/** 选择当前完整 Conversation 后缀的合法起点，避免从 assistant 中间切入。 */
export function selectLatestConversationStart(
    messages: readonly GoalMessage[],
    minimumStartIndex = 0,
): number {
    if (!Array.isArray(messages)) throw new ModelContextCheckpointError("messages must be an array");
    if (!Number.isSafeInteger(minimumStartIndex) || minimumStartIndex < 0) {
        throw new ModelContextCheckpointError("minimumStartIndex is invalid");
    }
    if (messages.length === 0) return 0;
    let index = Math.min(messages.length - 1, Math.max(0, minimumStartIndex));
    while (index > minimumStartIndex && messages[index]?.role !== "user") index -= 1;
    if (messages[index]?.role !== "user") {
        // 当前 Epoch 起点本身应已是完整单元边界；若没有 user，保守地保留它。
        return Math.min(messages.length - 1, minimumStartIndex);
    }
    return index;
}

function isNonNegativeInt(value: unknown): value is number {
    return Number.isSafeInteger(value) && (value as number) >= 0;
}

function assertEpochOrigin(epoch: ModelContextEpochState): void {
    const hasOriginRun = epoch.originRunId !== undefined;
    const hasOriginSeq = epoch.originOpenedAtSequence !== undefined;
    if (hasOriginRun !== hasOriginSeq) {
        throw new ModelContextCheckpointError("Epoch originRunId and originOpenedAtSequence must be paired");
    }
    if (hasOriginRun && (epoch.originRunId!.length === 0 || !isNonNegativeInt(epoch.originOpenedAtSequence))) {
        throw new ModelContextCheckpointError("Epoch origin coordinates are invalid");
    }
}

function assertEpoch(epoch: ModelContextEpochState): void {
    const valid = Boolean(epoch)
        && epoch.version === 1
        && isNonNegativeInt(epoch.number)
        && isNonNegativeInt(epoch.conversationStartIndex)
        && isNonNegativeInt(epoch.openedAtSequence)
        && (epoch.compactionSourceRunId === undefined || epoch.compactionSourceRunId.length > 0);
    if (!valid) {
        throw new ModelContextCheckpointError("Epoch state is invalid");
    }
    assertEpochOrigin(epoch);
}

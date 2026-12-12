import { createHash } from "node:crypto";
import { canonicalJson } from "../../contracts/src/index";

import {
    isExecutionAbortedError,
    throwIfAborted,
    type ExecutionControl,
} from "../../execution-control/src/index";
import type { Goal } from "./domain";
import { trajectoryVisibility, type TrajectoryEventDraft, type TrajectoryPhase, type TrajectoryStore } from "./trajectory";
import { matchesExpandedContextObservation } from "./context-observation-source";
import {
    ContextLookupProtocolError,
    normalizeContextLookupRequest,
    normalizeContextLookupResult,
} from "../../context-retrieval/src/context-protocol";
import type { ContextLookupResult, ContextLookupRunBoundary } from "../../context-retrieval/src/types";
import type {
    ContextLookupFilters,
    ContextLookupNeed,
    ContextLookupOperation,
    ContextLookupRequest,
} from "../../model-contracts/src/index";

export type {
    ContextLookupFilters,
    ContextLookupNeed,
    ContextLookupOperation,
    ContextLookupRequest,
};

export type { ContextDocumentSource } from "../../context-retrieval/src/context-document";
export type {
    ContextLookupMatch,
    ContextLookupMatchedField,
    ContextLookupResult,
    ContextLookupRunBoundary,
    GoalContextDirectoryEntry,
    GoalContextExpandedSource,
} from "../../context-retrieval/src/types";

/** 交给检索实现的一次有界查询输入。 */
export interface ContextLookupExecutionInput {
    /** 当前完整 Goal；实现只能读取其身份、协议和 Snapshot 状态。 */
    readonly goal: Goal;
    /** 已通过 Runtime 协议校验的请求。 */
    readonly request: ContextLookupRequest;
    /** Runtime 为该请求计算的跨进程稳定 ID。 */
    readonly lookupId: string;
    /** 查询允许看到的最大 Snapshot committed boundary；各 Run 的局部边界从 Goal 读取。 */
    readonly committedThroughSequence: number;
    /** 当前调用的瞬时中止控制，不得写入结果。 */
    readonly control?: ExecutionControl;
}

/**
 * 从 Goal Snapshot 构造当前与已完成 Run 的读取边界。
 *
 * @param goal - 当前 Goal Snapshot。
 * @returns 按历史顺序再到当前 Run 排列的唯一边界。
 * @throws ContextLookupProtocolError 当历史 Run ID 或 boundary 损坏时。
 * @example
 * ```ts
 * const boundaries = getCommittedRunBoundaries(goal);
 * ```
 */
export function getCommittedRunBoundaries(
    goal: Pick<Goal, "id" | "state">,
): readonly ContextLookupRunBoundary[] {
    const boundaries: ContextLookupRunBoundary[] = [];
    const seen = new Set<string>();
    for (const record of goal.state.completedRuns ?? []) {
        if (
            typeof record.runId !== "string"
            || record.runId.trim().length === 0
            || !Number.isSafeInteger(record.committedThroughSequence)
            || record.committedThroughSequence < 0
            || seen.has(record.runId)
        ) {
            throw new ContextLookupProtocolError("completed Run history boundary is invalid");
        }
        seen.add(record.runId);
        boundaries.push({
            runId: record.runId,
            committedThroughSequence: record.committedThroughSequence,
        });
    }
    const currentRunId = goal.state.run.id;
    if (
        typeof currentRunId !== "string"
        || currentRunId.trim().length === 0
        || !Number.isSafeInteger(goal.state.run.committedThroughSequence)
        || goal.state.run.committedThroughSequence < 0
        || seen.has(currentRunId)
    ) {
        throw new ContextLookupProtocolError("current Run boundary is invalid or duplicated");
    }
    boundaries.push({
        runId: currentRunId,
        committedThroughSequence: goal.state.run.committedThroughSequence,
    });
    return Object.freeze(boundaries);
}

/** Runtime 使用的只读 Cold Trajectory 检索端口。 */
export interface ContextLookupPort {
    /**
     * 在当前 Goal 的当前及已完成 Run 的 committed 历史内执行一次查询。
     *
     * @param input - Goal 身份、规范化请求、稳定 lookupId 和提交边界。
     * @returns found、not_found 或 lookup_error；实现不得执行 Tool 或修改 Goal。
     * @throws 底层不可恢复 I/O/协议错误；Runtime 会将其归一化为 lookup_error。
     * @example
     * ```ts
     * const port: ContextLookupPort = {
     *     async lookup({ request, lookupId }) {
     *         return { status: "not_found", lookupId, reason: request.question };
     *     },
     * };
     * ```
     */
    lookup(input: ContextLookupExecutionInput): Promise<ContextLookupResult>;
}

/**
 * Runtime 执行一次历史查询所需的端口与事实元数据。
 *
 * @example
 * ```ts
 * const input: ContextLookupInvocationInput = {
 *     goal,
 *     request,
 *     phase: "executing",
 *     port,
 * };
 * ```
 */
export interface ContextLookupInvocationInput {
    /** 当前完整 Goal 快照；只读传给检索端口。 */
    readonly goal: Goal;
    /** 已通过请求协议校验的查询。 */
    readonly request: ContextLookupRequest;
    /** 事实所属的 Runtime 阶段。 */
    readonly phase: TrajectoryPhase;
    /** 可选的查询实现；缺失时产生结构化 unavailable 结果。 */
    readonly port?: ContextLookupPort;
    /** 展开事件正文时用于核验来源与切片的权威只读轨迹；缺失时不接纳事件结果。 */
    readonly trajectoryStore?: Pick<TrajectoryStore, "readWithBoundary">;
    /** 可选的执行单元关联键。 */
    readonly executionUnitId?: string;
    /** 当前调用级中止控制。 */
    readonly control?: ExecutionControl;
}

/**
 * 一次查询的稳定 ID、规范化结果与可提交事实。
 *
 * @example
 * ```ts
 * const invocation = await invokeContextLookup(input);
 * console.log(invocation.lookupId, invocation.result.status);
 * ```
 */
export interface ContextLookupInvocation {
    /** 去重同一 Goal/Run/请求的稳定 ID。 */
    readonly lookupId: string;
    /** 写入事实和下一轮模型输入的规范化请求。 */
    readonly request: ContextLookupRequest;
    /** found、not_found 或 lookup_error 之一。 */
    readonly result: ContextLookupResult;
    /** 按 requested → outcome 顺序排列的事实草稿。 */
    readonly facts: readonly TrajectoryEventDraft[];
}

export {
    CONTEXT_LOOKUP_PROTOCOL_ERROR_CODE,
    CONTEXT_LOOKUP_MAX_FILTER_ITEMS,
    CONTEXT_LOOKUP_MAX_QUESTION_LENGTH,
    ContextLookupProtocolError,
    isContextLookupRequest,
    normalizeContextLookupRequest,
    normalizeContextLookupResult,
    validateContextLookupResult,
    createContextLookupQueryHash,
} from "../../context-retrieval/src/context-protocol";
export {
    CONTEXT_LOOKUP_RESULT_VERSION,
    CONTEXT_LOOKUP_DEFAULT_INDEX_VERSION,
    CONTEXT_LOOKUP_MAX_MATCHES,
    CONTEXT_LOOKUP_MAX_PREVIEW_LENGTH,
    CONTEXT_LOOKUP_MAX_REASON_LENGTH,
    CONTEXT_LOOKUP_MAX_ERROR_CODE_LENGTH,
    CONTEXT_LOOKUP_MAX_ERROR_MESSAGE_LENGTH,
    CONTEXT_LOOKUP_MAX_RESULT_BYTES,
} from "../../context-retrieval/src/types";

/** Context Lookup 查询链超过限制时的稳定错误码。 */
export const CONTEXT_LOOKUP_CHAIN_LIMIT_CODE = "CONTEXT_LOOKUP_CHAIN_LIMIT" as const;

/** Context Lookup 端口不可用时的稳定错误码。 */
export const CONTEXT_LOOKUP_UNAVAILABLE_CODE = "CONTEXT_LOOKUP_UNAVAILABLE" as const;

/** 检索端口抛出非中止异常时的稳定结果错误码。 */
export const CONTEXT_LOOKUP_FAILED_CODE = "CONTEXT_LOOKUP_FAILED" as const;

/** 检索端口返回不符合结果协议时的稳定结果错误码。 */
export const CONTEXT_LOOKUP_INVALID_RESULT_CODE =
    "INVALID_CONTEXT_LOOKUP_RESULT" as const;

/**
 * 校验 found 结果的 Goal/Run 所有权。
 *
 * @remarks Context Lookup 可以引用同一 Goal 已知 Run 的 committed 文档；该校验
 * 不把历史命中升级为当前事实，也不接受来自其它 Session 或未知 Run 的 source ref。
 *
 * @param result - 已通过结构和预算校验的 found 结果。
 * @param goalId - 当前 Goal ID。
 * @param runId - 当前 Run ID。
 * @throws ContextLookupProtocolError 当命中身份不匹配时。
 * @example
 * ```ts
 * assertContextLookupResultOwnership(result, goal.id, goal.state.run.id);
 * ```
 */
export function assertContextLookupResultOwnership(
    result: Extract<ContextLookupResult, { readonly status: "found" }>,
    goalId: string,
    runId: string,
    allowedRuns?: readonly ContextLookupRunBoundary[],
): void {
    assertNonEmptyString(goalId, "goalId");
    assertNonEmptyString(runId, "runId");
    const currentBoundary = result.sourceRunBoundaries?.find((source) => source.runId === runId)?.committedThroughSequence
        ?? Number.MAX_SAFE_INTEGER;
    const boundaries = new Map<string, number>([[runId, currentBoundary]]);
    for (const source of allowedRuns ?? []) {
        if (boundaries.has(source.runId)) {
            if (boundaries.get(source.runId)! > source.committedThroughSequence) {
                boundaries.set(source.runId, source.committedThroughSequence);
            }
            continue;
        }
        boundaries.set(source.runId, source.committedThroughSequence);
    }
    for (const source of result.sourceRunBoundaries ?? []) {
        const allowedBoundary = boundaries.get(source.runId);
        if (allowedBoundary === undefined || source.committedThroughSequence > allowedBoundary) {
            throw new ContextLookupProtocolError(
                "found result references an unknown or uncommitted Run boundary",
            );
        }
    }
    for (const match of result.matches) {
        const boundary = boundaries.get(match.runId);
        if (
            match.goalId !== goalId
            || boundary === undefined
            || (match.source?.kind !== "conversation" && match.lastSequence > boundary)
        ) {
            throw new ContextLookupProtocolError(
                "found result references an unknown or uncommitted Goal/Run",
            );
        }
    }
    for (const entry of result.directoryEntries ?? []) {
        const boundary = boundaries.get(entry.runId);
        if (boundary === undefined) {
            throw new ContextLookupProtocolError(
                "found result references an unknown or uncommitted Goal/Run",
            );
        }
    }
    if (result.expandedSource?.runId !== undefined) {
        const boundary = boundaries.get(result.expandedSource.runId);
        if (boundary === undefined) {
            throw new ContextLookupProtocolError(
                "found result references an unknown or uncommitted Goal/Run",
            );
        }
    }
}

/** 为同一 Goal/Run 与规范化请求计算跨进程稳定的 lookupId。 */
export function createContextLookupId(
    goalId: string,
    runId: string,
    request: ContextLookupRequest,
): string {
    assertNonEmptyString(goalId, "goalId");
    assertNonEmptyString(runId, "runId");
    const normalized = normalizeContextLookupRequest(request);
    const canonical = canonicalJson({ version: 1, goalId, runId, request: normalized });
    return `lookup-${createHash("sha256").update(canonical, "utf8").digest("hex").slice(0, 32)}`;
}

/**
 * 执行一次只读 Context Lookup，并生成其 requested/outcome 事实。
 *
 * @remarks
 * 端口缺失、端口异常和端口返回非法 DTO 都归一化为 `lookup_error`；中止异常
 * 原样传播且不生成事实。结果边界不能超过 Goal Snapshot 当前边界，缺失边界的
 * `not_found`/`lookup_error` 会补齐为当前边界。该函数不保存 Goal，也不执行 Tool。
 *
 * @param input - Goal、规范化请求、阶段与可选检索端口。
 * @returns 稳定 lookupId、规范化结果和按提交顺序排列的事实草稿。
 * @throws ExecutionAbortedError 当 control 在查询前后被中止时。
 * @example
 * ```ts
 * const invocation = await invokeContextLookup({
 *     goal,
 *     request,
 *     phase: "executing",
 *     port,
 * });
 * await committer.commit(goal, { facts: invocation.facts });
 * ```
 */
export async function invokeContextLookup(
    input: ContextLookupInvocationInput,
): Promise<ContextLookupInvocation> {
    throwIfAborted(input.control);
    const request = normalizeContextLookupRequest(input.request);
    const runBoundaries = getCommittedRunBoundaries(input.goal);
    const lookupBoundary = Math.max(...runBoundaries.map((source) => source.committedThroughSequence));
    const lookupId = createContextLookupId(
        input.goal.id,
        input.goal.state.run.id,
        request,
    );
    const committedThroughSequence = input.goal.state.run.committedThroughSequence ?? 0;
    const sequenceRange = request.filters?.sequenceRange;
    if (sequenceRange !== undefined && sequenceRange.from < 1) {
        throw new ContextLookupProtocolError(
            "sequenceRange must be within the committed Trajectory boundary",
        );
    }

    let effectiveRequest = request;
    if (
        sequenceRange !== undefined
        && sequenceRange.from <= lookupBoundary
        && sequenceRange.to > lookupBoundary
    ) {
        effectiveRequest = {
            ...request,
            filters: {
                ...request.filters,
                sequenceRange: {
                    from: sequenceRange.from,
                    to: lookupBoundary,
                },
            },
        };
    }

    let result: ContextLookupResult;
    if (input.port === undefined) {
        result = {
            status: "lookup_error",
            lookupId,
            code: CONTEXT_LOOKUP_UNAVAILABLE_CODE,
            message: "Context Lookup port is unavailable",
            committedThroughSequence,
        };
    } else if (
        sequenceRange !== undefined
        && (lookupBoundary < 1 || sequenceRange.from > lookupBoundary)
    ) {
        result = {
            status: "not_found",
            lookupId,
            reason: "No committed trajectory events in requested sequence range",
            committedThroughSequence,
        };
    } else {
        let validatingResult = false;
        try {
            const rawResult = await input.port.lookup({
                goal: input.goal,
                request: effectiveRequest,
                lookupId,
                committedThroughSequence: lookupBoundary,
                ...(input.control === undefined ? {} : { control: input.control }),
            });
            throwIfAborted(input.control);
            validatingResult = true;
            result = normalizeContextLookupResult(
                rawResult,
                lookupId,
                lookupBoundary,
                effectiveRequest,
            );
            if (result.status === "found") {
                assertContextLookupResultOwnership(
                    result,
                    input.goal.id,
                    input.goal.state.run.id,
                    runBoundaries,
                );
                const expanded = result.expandedSource;
                if (expanded?.kind === "event") {
                    const owner = result.sourceRunBoundaries?.find(source => source.runId === expanded.runId);
                    if (owner === undefined || input.trajectoryStore === undefined) {
                        throw new ContextLookupProtocolError("Expanded observation has no verifiable committed source");
                    }
                    const excluded = new Set(trajectoryVisibility(input.goal, owner.runId).excludedSequences);
                    const read = await input.trajectoryStore.readWithBoundary({
                        goalId: input.goal.id, runId: owner.runId, excludedSequences: [...excluded],
                    }, owner.committedThroughSequence);
                    throwIfAborted(input.control);
                    if (!matchesExpandedContextObservation(expanded, read.committed.filter(event =>
                        event.goalId === input.goal.id && event.runId === owner.runId
                        && event.sequence > 0 && event.sequence <= owner.committedThroughSequence
                        && !excluded.has(event.sequence),
                    ))) {
                        throw new ContextLookupProtocolError("Expanded observation does not match its committed source");
                    }
                }
            }
            if (
                result.status !== "found"
                && result.committedThroughSequence === undefined
            ) {
                result = { ...result, committedThroughSequence };
            }
        } catch (error) {
            if (isExecutionAbortedError(error)) throw error;
            throwIfAborted(input.control);
            const isInvalidResult = validatingResult && error instanceof ContextLookupProtocolError;
            result = {
                status: "lookup_error",
                lookupId,
                code: isInvalidResult
                    ? CONTEXT_LOOKUP_INVALID_RESULT_CODE
                    : CONTEXT_LOOKUP_FAILED_CODE,
                message: error instanceof Error
                    && ((request.operation ?? "history_search") === "history_search" || error instanceof ContextLookupProtocolError)
                    ? error.message
                    : "Context Lookup failed",
                committedThroughSequence,
            };
        }
    }

    return {
        lookupId,
        request: effectiveRequest,
        result,
        facts: createContextLookupFacts({
            goal: input.goal,
            phase: input.phase,
            request: effectiveRequest,
            lookupId,
            result,
            ...(input.executionUnitId === undefined
                ? {}
                : { executionUnitId: input.executionUnitId }),
        }),
    };
}

/** 创建不包含 Snapshot 派生状态的 requested/outcome 事实草稿。 */
export function createContextLookupFacts(input: {
    readonly goal: Pick<Goal, "id" | "state">;
    readonly phase: TrajectoryPhase;
    readonly request: ContextLookupRequest;
    readonly lookupId: string;
    readonly result: ContextLookupResult;
    readonly executionUnitId?: string;
}): readonly TrajectoryEventDraft[] {
    const metadata = {
        goalId: input.goal.id,
        runId: input.goal.state.run.id,
        phase: input.phase,
        ...(input.executionUnitId === undefined
            ? {}
            : { executionUnitId: input.executionUnitId }),
    };
    const requested: TrajectoryEventDraft = {
        ...metadata,
        eventType: "context_lookup_requested",
        payload: {
            type: "context_lookup_requested",
            lookupId: input.lookupId,
            request: input.request,
        },
    };

    const outcome: TrajectoryEventDraft = input.result.status === "found"
        ? {
            ...metadata,
            eventType: "context_lookup_completed",
            payload: {
                type: "context_lookup_completed",
                lookupId: input.lookupId,
                result: input.result,
            },
        }
        : input.result.status === "not_found"
            ? {
                ...metadata,
                eventType: "context_lookup_not_found",
                payload: {
                    type: "context_lookup_not_found",
                    lookupId: input.lookupId,
                    result: input.result,
                },
            }
            : {
                ...metadata,
                eventType: "context_lookup_failed",
                payload: {
                    type: "context_lookup_failed",
                    lookupId: input.lookupId,
                    code: input.result.code,
                    message: input.result.message,
                },
            };

    return Object.freeze([requested, outcome]);
}

function assertNonEmptyString(value: string, field: string): void {
    if (value.trim() === "") throw new ContextLookupProtocolError(`${field} is required`);
}

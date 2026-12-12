import { createHash } from "node:crypto";
import { throwIfAborted } from "../../execution-control/src/index";
import { readExpandableContextObservation } from "./context-observation-source";
import type { Goal } from "./domain";
import { trajectoryVisibility, type TrajectoryEvent } from "./trajectory";
import type {
    ContextLookupExecutionInput,
    ContextLookupPort,
    ContextLookupResult,
    ContextLookupRunBoundary,
} from "./context-retrieval";
import { getCommittedRunBoundaries } from "./context-retrieval";
import type {
    ContextRetriever,
    ContextRetrieverInput,
    IndexedContextRetrieverOptions,
    TrajectoryRetrievalIndexStore,
    GoalSourceEnvelope,
} from "../../context-retrieval/src/index";
import {
    IndexedContextRetriever,
    buildGoalContextIndex,
    executeDirectoryBrowse,
    executeDirectorySearch,
    executeSourceExpand,
    parseContextSourceRef,
} from "../../context-retrieval/src/index";

/**
 * 运行时上下文检索适配器配置。
 *
 * @example
 * ```ts
 * const options: RuntimeContextLookupAdapterOptions = {
 *     trajectoryStore,
 *     retriever: new IndexedContextRetriever(),
 * };
 * ```
 */
export interface RuntimeContextLookupAdapterOptions {
    /** Trajectory 存储实例；省略时视为空历史。 */
    readonly trajectoryStore?: {
        readWithBoundary(
            query: { readonly goalId: string; readonly runId: string; readonly excludedSequences?: readonly number[] },
            boundary: number,
        ): Promise<Readonly<{ readonly committed: readonly TrajectoryEvent[] }>>;
    };
    /** 底层具体检索器实现。 */
    readonly retriever: ContextRetriever;
}

/**
 * 将运行时 Goal/Trajectory 数据投影并委托给 ContextRetriever 的适配器。
 *
 * @remarks
 * 实现了 Runtime 的 `ContextLookupPort`。适配器负责准备权威的已提交事件和消息信封，
 * 并将结构化只读输入传递给检索包；不直接操作状态机或持久化，保持检索实现与领域解耦。
 *
 * @example
 * ```ts
 * const adapter = new RuntimeContextLookupAdapter({
 *     trajectoryStore,
 *     retriever: new IndexedContextRetriever(),
 * });
 * const result = await adapter.lookup(input);
 * ```
 */
export class RuntimeContextLookupAdapter implements ContextLookupPort {
    protected readonly options: RuntimeContextLookupAdapterOptions;
    protected readonly retriever: ContextRetriever;

    constructor(options: RuntimeContextLookupAdapterOptions) {
        this.options = options;
        this.retriever = options.retriever;
    }

    async lookup(input: ContextLookupExecutionInput): Promise<ContextLookupResult> {
        const runBoundaries = getCommittedRunBoundaries(input.goal);
        const boundary = input.committedThroughSequence;

        const op = input.request.operation;
        const ref = op === "source_expand" && input.request.sourceRef !== undefined
            ? parseContextSourceRef(input.request.sourceRef)
            : undefined;
        const requiredRuns = ref?.kind === "message" ? []
            : ref !== undefined && "runId" in ref && ref.runId !== undefined
                ? runBoundaries.filter(run => run.runId === ref.runId)
                : runBoundaries;
        const events: TrajectoryEvent[] = [];
        if (this.options.trajectoryStore !== undefined) {
            for (const source of requiredRuns) {
                throwIfAborted(input.control);
                const { excludedSequences } = trajectoryVisibility(input.goal, source.runId);
                const raw = await this.options.trajectoryStore.readWithBoundary(
                    {
                        goalId: input.goal.id,
                        runId: source.runId,
                        ...(excludedSequences.length === 0 ? {} : { excludedSequences }),
                    },
                    source.committedThroughSequence,
                );
                if (op === "directory_browse" || op === "directory_search" || op === "source_expand") {
                    const excluded = new Set(excludedSequences);
                    for (const event of raw.committed) {
                        if (event.goalId === input.goal.id && event.runId === source.runId && event.sequence > 0
                            && event.sequence <= source.committedThroughSequence && !excluded.has(event.sequence)) {
                            events.push(event);
                        }
                    }
                } else {
                    events.push(...raw.committed);
                }
            }
        }
        throwIfAborted(input.control);
        if (op === "directory_browse" || op === "directory_search" || op === "source_expand") {
            const eventsByRun = new Map<string, TrajectoryEvent[]>();
            for (const event of events) {
                let list = eventsByRun.get(event.runId);
                if (list === undefined) {
                    list = [];
                    eventsByRun.set(event.runId, list);
                }
                list.push(event);
            }

            const envelope: GoalSourceEnvelope = {
                goalId: input.goal.id,
                runs: requiredRuns,
                messages: ref?.kind === "message"
                    ? input.goal.state.messages.flatMap((msg, messageIndex) =>
                        messageIndex === ref.messageIndex
                            ? [{ messageIndex, role: msg.role, contentHash: createHash("sha256").update(msg.content, "utf8").digest("hex"),
                                content: msg.content }]
                            : [])
                    : [],
                eventsByRun,
                readObservation: (runId, sequence) => {
                    const history = eventsByRun.get(runId);
                    if (history === undefined) return undefined;
                    const source = history.find(event => event.sequence === sequence);
                    return source === undefined ? undefined : readExpandableContextObservation(history, source);
                },
            };

            const goalIndex = buildGoalContextIndex(envelope);
            const common = {
                status: "found" as const,
                lookupId: input.lookupId,
                committedThroughSequence: boundary,
                matches: [],
            };
            const pageOptions = {
                ...(input.request.cursor === undefined ? {} : { cursor: input.request.cursor }),
                ...(input.request.limit === undefined ? {} : { limit: input.request.limit }),
                ...(input.request.category === undefined ? {} : { category: input.request.category }),
            };

            if (op === "directory_browse" || op === "directory_search") {
                const page = op === "directory_browse"
                    ? executeDirectoryBrowse(goalIndex, pageOptions)
                    : executeDirectorySearch(goalIndex, { ...pageOptions, query: input.request.query ?? "" });
                const owners = new Set(page.entries.map(entry => entry.runId));
                return {
                    ...common,
                    truncated: false,
                    ...(owners.size === 0 ? {} : { sourceRunBoundaries: runBoundaries.filter(run => owners.has(run.runId)) }),
                    operation: op,
                    directoryEntries: page.entries,
                    ...(page.nextCursor === undefined ? {} : { nextCursor: page.nextCursor }),
                    hasMore: page.hasMore,
                };
            }

            const expandedSource = executeSourceExpand(goalIndex, envelope, {
                sourceRef: input.request.sourceRef ?? "",
                ...(input.request.offset === undefined ? {} : { offset: input.request.offset }),
                ...(input.request.limit === undefined ? {} : { limit: input.request.limit }),
            });
            return {
                ...common,
                truncated: expandedSource.truncated,
                ...(expandedSource.runId === undefined ? {} : {
                    sourceRunBoundaries: runBoundaries.filter(run => run.runId === expandedSource.runId),
                }),
                operation: "source_expand",
                expandedSource,
            };
        }

        const completedRunMessageRanges = input.goal.state.completedRuns?.map((history) => ({
            runId: history.runId,
            messageRange: history.messageRange,
        }));

        const retrieverInput: ContextRetrieverInput = {
            goalId: input.goal.id,
            currentRunId: input.goal.state.run.id,
            lookupId: input.lookupId,
            request: input.request,
            committedThroughSequence: boundary,
            runBoundaries,
            events,
            messages: input.goal.state.messages,
            conversationStartIndex: input.goal.state.run.contextEpoch.conversationStartIndex,
            ...(completedRunMessageRanges === undefined ? {} : { completedRunMessageRanges }),
        };

        return this.retriever.retrieve(retrieverInput);
    }
}

/** 默认 Indexed 检索服务的配置选项。 */
export interface IndexedContextLookupServiceOptions {
    readonly trajectoryStore?: {
        readWithBoundary(
            query: { readonly goalId: string; readonly runId: string; readonly excludedSequences?: readonly number[] },
            boundary: number,
        ): Promise<Readonly<{ readonly committed: readonly TrajectoryEvent[] }>>;
    };
    readonly topK?: number;
    readonly minimumScore?: number;
    readonly indexStore?: TrajectoryRetrievalIndexStore;
}

/**
 * 默认使用 IndexedContextRetriever (BM25-lite) 的上下文检索服务。
 *
 * @remarks
 * 为现有代码与组合根提供开箱即用的默认实现。
 *
 * @example
 * ```ts
 * const service = new IndexedContextLookupService({
 *     trajectoryStore,
 *     indexStore,
 * });
 * const result = await service.lookup(input);
 * ```
 */
export class IndexedContextLookupService extends RuntimeContextLookupAdapter {
    constructor(options: IndexedContextLookupServiceOptions = {}) {
        const retriever = new IndexedContextRetriever({
            ...(options.topK !== undefined ? { topK: options.topK } : {}),
            ...(options.minimumScore !== undefined ? { minimumScore: options.minimumScore } : {}),
            ...(options.indexStore !== undefined ? { indexStore: options.indexStore } : {}),
        });
        super({
            ...(options.trajectoryStore !== undefined ? { trajectoryStore: options.trajectoryStore } : {}),
            retriever,
        });
    }
}

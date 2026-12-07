import { isRecord } from "../../contracts/src/index";
import type { ModelContextFrameForStage } from "./step-executor";
import type {
    Goal,
    GoalMessage,
    GoalMessagePosition,
    MemoryPatchAcceptedPayload,
} from "./domain";
import type {
    CanonicalMemoryOperation,
    MemoryRevision,
} from "../../working-memory/src/index";
import type { GoalStore } from "./goal-store";
import { withGoalMutationGate } from "./goal-mutation-gate";
import {
    isExecutionAbortedError,
    throwIfAborted,
    type ExecutionControl,
} from "../../execution-control/src/index";
import { isAskUserAttemptFact } from "./ask-user-settlement";
import {
    allocateDiagnosticTraceRecord,
    isRunTerminalFactType,
    TrajectoryAppendError,
    TrajectoryCommitMarkerError,
    type DiagnosticTraceSink,
    type TrajectoryEvent,
    type TrajectoryEventDraft,
    type TrajectoryPhase,
    type TrajectoryStore,
    type TrajectoryIndexFlushPort,
    type ModelContextFramePayload,
    computeContentHash,
} from "./trajectory";

/** Runtime 与 accepted Memory Patch 的来源标签。 */
export type MemoryPatchProducer = "model" | "tool_projector" | "runtime_lifecycle";

/**
 * 需要由共享提交器追加的规范化 Memory Patch。
 *
 * @remarks `operations` 必须已经通过 Working Memory Core 与业务分支校验；提交器
 * 在追加前可调用规则所有者的纯归约回调绑定实际序号，再把返回 Event 作为 Snapshot 的 memory revision。
 *
 * @example
 * ```ts
 * const patch: AcceptedMemoryPatchInput = {
 *   phase: "executing",
 *   producers: ["model"],
 *   operations: normalized.operations,
 * };
 * ```
 */
export interface AcceptedMemoryPatchInput {
    /** 产生 Patch 的业务阶段；省略时使用 Goal 当前阶段。 */
    readonly phase?: TrajectoryPhase;
    /** 组成该 Patch 的来源；提交器按 model、runtime_lifecycle 去重排序。 */
    readonly producers: readonly MemoryPatchProducer[];
    /** 已由 Core 规范化的候选操作；未提供序号回调时即最终操作。 */
    readonly operations: readonly CanonicalMemoryOperation[];
    /**
     * 在事实追加后按实际 Patch 序号重新生成操作，覆盖试归约身份。
     * @remarks 由规则所有者提供的纯函数；不得执行 I/O 或修改调用方状态。抛错时不提交 Snapshot。
     * @param sequence - 即将追加的 accepted Patch 序号。
     * @returns 已经过相同规则归约的最终操作。
     */
    readonly operationsAtSequence?: (sequence: number) => readonly CanonicalMemoryOperation[];
    /** 该 Patch 链头的父 accepted Event；省略时沿用 Goal 当前 revision。 */
    readonly parentRevisionEventId?: string;
    /** 可选的执行单元关联键。 */
    readonly executionUnitId?: string;
    /** 可选的 Action 关联键。 */
    readonly actionId?: string;
}

/**
 * 一次事实与 Snapshot 的原子边界提交请求。
 *
 * @remarks `facts` 按给定顺序追加；`acceptedPatch` 紧随其后追加。任一追加失败
 * 都不会保存 Snapshot。Snapshot 成功后 marker 失败不会回滚 Snapshot。
 *
 * @example
 * ```ts
 * const result = await committer.commit(goal, {
 *   facts: [factDraft],
 *   acceptedPatch: patch,
 * });
 * ```
 */
export interface TrajectoryCheckpointCommitRequest {
    /** 已经通过业务校验、需要进入本次边界的事实事件。 */
    readonly facts?: readonly TrajectoryEventDraft[];
    /**
     * 从当前 Run 未提交 tail 中认领既有事实的判定。
     *
     * @remarks
     * 判定只在 mutation gate 内、追加任何事实之前执行；命中时复用既有事件的
     * sequence 并纳入本次 Snapshot 边界，不重复追加。调用方必须按稳定业务身份
     * 匹配，不能按正文、展示文本或其他可变状态匹配。
     */
    readonly claimUncommittedFact?: (
        draft: TrajectoryEventDraft,
        event: Readonly<TrajectoryEvent>,
    ) => boolean;
    /** 可选的独立 accepted Memory Patch 事实。 */
    readonly acceptedPatch?: AcceptedMemoryPatchInput;
    /** 成功模型响应对应的已发送动态 Section frame。 */
    readonly modelContextFrame?: ModelContextFrameForStage & {
        readonly executionUnitId?: string;
        readonly stepIndex?: number;
    };
    /**
     * 会话输入账本与消息队列的写入权威。
     *
     * @remarks
     * 省略或传 `latest` 时，本次保存沿用最新快照的会话状态，避免基于旧快照的
     * 执行提交覆盖并发受理；只有已完成最新读取的会话受理与队列写入才传 `caller`。
     */
    readonly sessionState?: "latest" | "caller";
    /**
     * 在提交器唯一一次读取最新 Snapshot 后执行的前置检查或状态构造。
     *
     * @remarks
     * 回调在 mutation gate 内、任何事实或 Snapshot 写入之前运行；返回的 Goal 成为
     * 本次提交的业务转换结果，必须保持相同 Goal ID。抛错会中止提交且不写入事实。
     */
    readonly prepare?: (latest: Goal | undefined) => Goal | Promise<Goal>;
    /** 当前调用级中止控制。 */
    readonly control?: ExecutionControl;
}

/**
 * 将最新快照的输入账本和消息队列复制到候选 Goal。
 *
 * @remarks
 * 其它执行状态仍由候选 Goal 决定。只有已读取最新快照并声明会话状态写入权威的
 * 调用方才应使用此函数；快照提交修订由提交边界重新计算。
 *
 * @param goal - 本次业务转换后的候选 Goal。
 * @param latest - 同一 Goal 的最新已保存快照。
 * @returns 保留候选执行状态并携带最新会话输入状态的副本。
 * @example
 * ```ts
 * const candidate = withLatestSessionState(failedGoal, latestGoal);
 * ```
 */
export function withLatestSessionState(goal: Goal, latest: Goal): Goal {
    const { inputLedger: _inputLedger, messageQueue: _messageQueue, commitRevision: _commitRevision, ...rest } = goal.state;
    return {
        ...goal,
        state: {
            ...rest,
            ...(latest.state.inputLedger === undefined ? {} : { inputLedger: latest.state.inputLedger }),
            ...(latest.state.messageQueue === undefined ? {} : { messageQueue: latest.state.messageQueue }),
        },
    };
}

/**
 * 按共享提交边界保存 Goal，维护 Goal 提交修订与会话状态所有权。
 *
 * @remarks
 * 写入必须在同一 Store 实例的短 mutation Gate 内完成：本函数重新读取最新快照，
 * 把 `commitRevision` 推进为 `max(本地, 最新) + 1`，并在未声明会话权威时沿用
 * 最新快照的输入账本与消息队列。边界内不含模型、工具或人工等待。
 *
 * @param store - Goal 快照存储。
 * @param goal - 本次业务转换后的 Goal；不会被原地修改。
 * @param options - 会话状态写入权威；省略时沿用最新快照。
 * @returns 实际写入的 Goal 副本，含本次提交修订。
 * @throws Store 读取或写入失败时传播原始异常。
 * @example
 * ```ts
 * const saved = await saveGoalWithSessionState(store, goal);
 * ```
 */
export async function saveGoalWithSessionState(
    store: GoalStore,
    goal: Goal,
    options?: { readonly sessionState?: "latest" | "caller" },
): Promise<Goal> {
    return withGoalMutationGate(store, goal.id, async () => {
        const latest = await store.restore(goal.id);
        return writeGoalWithSessionState(store, goal, latest, options);
    });
}

async function saveGoalWithSessionStateFromLatest(
    store: GoalStore,
    goal: Goal,
    latest: Goal | undefined,
    options?: { readonly sessionState?: "latest" | "caller" },
): Promise<Goal> {
    return withGoalMutationGate(store, goal.id, () =>
        writeGoalWithSessionState(store, goal, latest, options));
}

async function writeGoalWithSessionState(
    store: GoalStore,
    goal: Goal,
    latest: Goal | undefined,
    options?: { readonly sessionState?: "latest" | "caller" },
): Promise<Goal> {
    const baseRevision = goal.state.commitRevision ?? 0;
    const latestRevision = latest?.state.commitRevision ?? 0;
    const merged = latest !== undefined && options?.sessionState !== "caller" && latestRevision > baseRevision
        ? withLatestSessionState(goal, latest)
        : goal;
    const checkpoint: Goal = {
        ...merged,
        state: {
            ...merged.state,
            commitRevision: Math.max(baseRevision, latestRevision) + 1,
        },
    };
    await store.save(checkpoint);
    return checkpoint;
}

/**
 * 共享提交器返回的事件与保存副本。
 *
 * @example
 * ```ts
 * const { goal: saved } = await committer.commit(goal);
 * console.log(saved.state.run.committedThroughSequence);
 * ```
 */
export interface TrajectoryCheckpointCommitResult {
    /** 已成功保存的 Goal Snapshot 副本。 */
    readonly goal: Goal;
    /** 本次追加的业务事实，按追加顺序返回。 */
    readonly events: readonly Readonly<TrajectoryEvent>[];
    /** 本次追加的 accepted Patch Event；未提交 Patch 时省略。 */
    readonly memoryPatchEvent?: Readonly<TrajectoryEvent>;
    /** 本次成功提交的模型可见 frame 事实；未提交 frame 时省略。 */
    readonly modelContextFrameEvent?: Extract<TrajectoryEvent, { readonly eventType: "model_context_frame" }>;
}

/**
 * 创建 {@link TrajectoryCheckpointCommitter} 所需的依赖。
 *
 * @example
 * ```ts
 * const committer = new TrajectoryCheckpointCommitter({ store, trajectoryStore });
 * ```
 */
export interface TrajectoryCheckpointCommitterDependencies {
    /** 保存最新 Goal Snapshot 的边界。 */
    readonly store: GoalStore;
    /** 可选的单一事实追加与 Snapshot 边界读取端口。 */
    readonly trajectoryStore?: TrajectoryStore;
    /** 可选旁路诊断端口。 */
    readonly traceSink?: DiagnosticTraceSink;
}

/**
 * Runtime 共享的 Trajectory 与 Snapshot 提交端口。
 *
 * @remarks
 * Coordinator、Runner 只依赖这个最小端口，以便在测试或组合根中替换提交实现；
 * 调用者必须遵守 `commit` 的事实、accepted Patch、Snapshot、marker 顺序契约。
 *
 * @example
 * ```ts
 * const port: TrajectoryCheckpointCommitterPort = committer;
 * await port.saveCheckpoint(goal);
 * ```
 */
export interface TrajectoryCheckpointCommitterPort {
    /** 追加一个事实事件；未启用 Trajectory 时返回 `undefined`。 */
    append(
        draft: TrajectoryEventDraft,
        control?: ExecutionControl,
        countAsFact?: boolean,
    ): Promise<Readonly<TrajectoryEvent> | undefined>;
    /** 按统一边界追加事实、Patch 并保存 Snapshot；gate 内只读取一次最新 Snapshot，`prepare` 可复用该读取。 */
    commit(
        goal: Goal,
        request?: TrajectoryCheckpointCommitRequest,
    ): Promise<TrajectoryCheckpointCommitResult>;
    /** 仅保存当前 Goal Snapshot。 */
    saveCheckpoint(goal: Goal, control?: ExecutionControl): Promise<Goal>;
}

function trajectoryKey(goal: Pick<Goal, "id" | "state">): string {
    return `${goal.id}\u0000${goal.state.run.id}`;
}

/**
 * 取指定事实类型在候选事件中的最新序列。
 *
 * @remarks
 * 同一 Run 可能多次恢复；恢复输入必须锚定最近一次恢复事实，取最早一次会让
 * 后继消息的位置回退到旧锚点，破坏 Run 内位置的单调性。
 *
 * @param candidates - 同一 Run 的候选事件。
 * @param payloadType - 目标事实负载类型。
 * @returns 最新一条匹配事实的序列；没有匹配事实时返回 `undefined`。
 */
function latestEventSequence(
    candidates: readonly Readonly<TrajectoryEvent>[],
    payloadType: "run_resumed",
): number | undefined {
    let latest: number | undefined;
    for (const event of candidates) {
        if (event.payload.type !== payloadType) continue;
        if (latest === undefined || event.sequence > latest) latest = event.sequence;
    }
    return latest;
}

function messageFactSequence(
    message: GoalMessage,
    events: readonly Readonly<TrajectoryEvent>[],
): number | undefined {
    const candidates = events.filter((event) => event.runId === message.runId);
    const source = message.source;
    switch (source.kind) {
        case "goal_intent":
            return 0;
        case "user_input": {
            const applied = candidates.find((event) => event.payload.type === "session_input_applied"
                && event.payload.inputId === source.inputId
                && event.payload.runId === message.runId);
            if (applied !== undefined) return applied.sequence;
            const steered = candidates.find((event) => event.payload.type === "steer_input_applied"
                && event.payload.messageId === source.inputId);
            if (steered !== undefined) return steered.sequence;
            // 恢复输入归属最近一次恢复事实；取最早的一次会把后继消息锚回旧位置。
            const resumed = latestEventSequence(candidates, "run_resumed");
            if (resumed !== undefined) return resumed;
            const created = candidates.find((event) => event.payload.type === "run_created");
            return created?.sequence;
        }
        case "interaction_response": {
            const applied = candidates.find((event) => (
                event.payload.type === "ask_user_answered"
                || event.payload.type === "ask_user_replied"
                || event.payload.type === "ask_user_skipped"
            ) && event.payload.requestId === source.requestId);
            return applied?.sequence;
        }
        case "model_text": {
            const response = candidates.find((event) => event.payload.type === "model_response_received"
                && event.payload.modelCallId === source.modelCallId);
            if (response !== undefined) return response.sequence;
            // 没有原生响应事实时仍以同一次调用先行提交的上下文帧定位正文：
            // 完成提交的水位还会越过决定之后的生命周期事实，不能把正文锚到它后面。
            return candidates.find((event) => event.payload.type === "model_context_frame"
                && event.payload.modelCallId === source.modelCallId)?.sequence;
        }
        case "stage_output":
            return candidates.find((event) => event.payload.type === "decision_received"
                && event.executionUnitId === source.executionUnitId)?.sequence;
        case "completion_candidate":
            return candidates.find((event) => event.payload.type === "run_completed")?.sequence
                ?? candidates.find((event) => event.payload.type === "decision_received")?.sequence;
        case "host_execution":
            return candidates.find((event) => event.payload.type === "observation_recorded"
                && event.payload.actionId === source.actionId)?.sequence;
        case "runtime_notice": {
            const [, requestId] = /^ask_user:(.+)$/.exec(source.noticeId) ?? [];
            if (requestId !== undefined) {
                const waiting = candidates.find((event) => event.payload.type === "run_waiting"
                    && event.payload.requestId === requestId);
                if (waiting !== undefined) return waiting.sequence;
            }
            const terminal = [...candidates].reverse().find((event) =>
                event.payload.type === "run_waiting"
                || event.payload.type === "run_failed"
                || event.payload.type === "run_completed");
            return terminal?.sequence;
        }
    }
}

function positionMessages(
    goal: Goal,
    persisted: Goal | undefined,
    events: readonly Readonly<TrajectoryEvent>[],
): readonly GoalMessage[] {
    const persistedById = new Map((persisted?.state.messages ?? []).map((message) => [message.messageId, message]));
    const positionsByAnchor = new Map<string, number>();
    const lastSequenceByRun = new Map<string, number>();
    const positioned: GoalMessage[] = [];
    for (const message of goal.state.messages) {
        const previous = persistedById.get(message.messageId);
        let afterSequence: number;
        if (previous !== undefined) {
            afterSequence = previous.position.afterSequence;
        } else {
            const completedRun = goal.state.completedRuns?.find((run) => run.runId === message.runId);
            const boundary = message.runId === goal.state.run.id
                ? goal.state.run.committedThroughSequence ?? 0
                : completedRun?.committedThroughSequence ?? 0;
            const excluded = new Set(
                message.runId === goal.state.run.id
                    ? goal.state.run.excludedFactSequences ?? []
                    : completedRun?.excludedFactSequences ?? [],
            );
            const anchored = messageFactSequence(message, events.filter((event) =>
                event.runId !== message.runId || !excluded.has(event.sequence))) ?? boundary;
            // 同一 Run 的消息位置必须单调：新点若落在已保存消息之前，推进到当前位置，
            // 由同锚点内的 order 保持提交顺序。
            const lastSequence = lastSequenceByRun.get(message.runId);
            afterSequence = lastSequence === undefined ? anchored : Math.max(lastSequence, anchored);
        }
        const lastSequence = lastSequenceByRun.get(message.runId);
        lastSequenceByRun.set(message.runId, Math.max(lastSequence ?? 0, afterSequence));
        const anchorKey = `${message.runId}\u0000${afterSequence}`;
        const order = positionsByAnchor.get(anchorKey) ?? 0;
        positionsByAnchor.set(anchorKey, order + 1);
        positioned.push({ ...message, position: { afterSequence, order } });
    }
    return positioned;
}

function normalizeProducers(
    producers: readonly MemoryPatchProducer[],
): readonly MemoryPatchProducer[] {
    const allowed = new Set<MemoryPatchProducer>([
        "model",
        "tool_projector",
        "runtime_lifecycle",
    ]);
    const unique = new Set<MemoryPatchProducer>();
    for (const producer of producers) {
        if (!allowed.has(producer)) {
            throw new TrajectoryAppendError("memory patch producer is invalid");
        }
        unique.add(producer);
    }
    return [
        ...(unique.has("model") ? ["model" as const] : []),
        ...(unique.has("tool_projector") ? ["tool_projector" as const] : []),
        ...(unique.has("runtime_lifecycle") ? ["runtime_lifecycle" as const] : []),
    ];
}

function assertOptionalNonEmpty(value: string | undefined, label: string): void {
    if (value !== undefined && value.trim().length === 0) {
        throw new TrajectoryAppendError(`${label} must be a non-empty string`);
    }
}

function asMemoryPatchPayload(
    input: AcceptedMemoryPatchInput,
    goal: Goal,
): MemoryPatchAcceptedPayload {
    const producers = normalizeProducers(input.producers);
    if (producers.length === 0) {
        throw new TrajectoryAppendError("memory patch must have at least one producer");
    }
    assertOptionalNonEmpty(input.parentRevisionEventId, "parentRevisionEventId");
    assertOptionalNonEmpty(input.executionUnitId, "executionUnitId");
    assertOptionalNonEmpty(input.actionId, "actionId");
    return {
        type: "memory_patch_accepted",
        protocolVersion: 1,
        producers,
        ...(input.parentRevisionEventId === undefined
            ? goal.state.run.memoryRevision?.eventId === undefined
                ? {}
                : { parentRevisionEventId: goal.state.run.memoryRevision.eventId }
            : { parentRevisionEventId: input.parentRevisionEventId }),
        operations: structuredClone(input.operations),
    };
}

/**
 * 统一 Coordinator 与 Runner 的 Trajectory/Snapshot 提交顺序。
 *
 * @remarks
 * 该对象维护的事实高水位只用于本进程内计算 Snapshot 边界；真正的恢复权威仍是
 * Snapshot。accepted Patch 的 revision 只有在 Snapshot 保存成功后才进入返回副本，
 * 调用方不应在提交失败时更新自己的 Working Memory。
 *
 * @example
 * ```ts
 * const committer = new TrajectoryCheckpointCommitter({ store, trajectoryStore });
 * const saved = await committer.commit(goal, { facts: [draft] });
 * ```
 */
export class TrajectoryCheckpointCommitter implements TrajectoryCheckpointCommitterPort {
    private readonly store: GoalStore;
    private readonly trajectoryStore: TrajectoryStore | undefined;
    private readonly trajectoryEnabled: boolean;
    private readonly traceSink: DiagnosticTraceSink | undefined;
    private readonly trajectoryFactSequences = new Map<string, number>();

    /** @param dependencies - Snapshot Store、可选 Trajectory 和诊断端口。 */
    constructor(dependencies: TrajectoryCheckpointCommitterDependencies) {
        this.store = dependencies.store;
        this.trajectoryStore = dependencies.trajectoryStore;
        this.trajectoryEnabled = this.trajectoryStore !== undefined;
        this.traceSink = dependencies.traceSink;
    }

    /**
     * 追加一个事实事件并更新本进程的边界高水位。
     *
     * @param draft - 已通过业务校验的事实草稿。
     * @param control - 当前调用级中止控制。
     * @param countAsFact - 是否纳入下一次 Snapshot 边界；marker 应传 false。
     * @returns 追加成功的事件；Trajectory 未启用时返回 `undefined`。
     * @throws TrajectoryAppendError 追加失败；中止时传播 `ExecutionAbortedError`。
     */
    async append(
        draft: TrajectoryEventDraft,
        control?: ExecutionControl,
        countAsFact = true,
    ): Promise<Readonly<TrajectoryEvent> | undefined> {
        if (!this.trajectoryEnabled) return undefined;
        const trajectoryStore = this.trajectoryStore;
        if (trajectoryStore === undefined) return undefined;
        throwIfAborted(control);
        let event: Readonly<TrajectoryEvent>;
        try {
            event = await trajectoryStore.append(draft);
        } catch (error) {
            if (isExecutionAbortedError(error)) throw error;
            throw new TrajectoryAppendError(
                error instanceof Error ? error.message : String(error),
                { cause: error },
            );
        }
        throwIfAborted(control);
        if (countAsFact && event.payload.type !== "state_committed") {
            const key = `${event.goalId}\u0000${event.runId}`;
            this.trajectoryFactSequences.set(
                key,
                Math.max(this.trajectoryFactSequences.get(key) ?? 0, event.sequence),
            );
        }
        return event;
    }

    /**
     * 在提交边界刷新本 Run 的派生索引。
     *
     * @remarks
     * 索引可从 JSONL 重建，刷新不属于提交成功条件；实现内部已经把事务失败
     * 降级为脏标记，这里额外忽略打开索引的瞬时错误。
     */
    private async flushTrajectoryIndex(goal: Goal): Promise<void> {
        const store = this.trajectoryStore;
        if (store === undefined) return;
        const flush = (store as Partial<TrajectoryIndexFlushPort>).flushIndex;
        if (flush === undefined) return;
        try {
            await flush.call(store, goal.id, goal.state.run.id);
        } catch {
            // 派生索引不是恢复权威；后续索引读取会从 JSONL 修复。
        }
    }

    /**
     * 按 facts → model context frame → accepted Patch → Snapshot → marker 顺序提交一次边界。
     *
     * @param goal - 本次业务转换后的 Goal 状态；不会被原地修改。
     * @param request - 可选事实、模型可见 frame、accepted Patch 与中止控制。
     * @returns 保存副本及本次追加事件。
     * @throws TrajectoryAppendError、GoalStore 写入异常或
     *   TrajectoryCommitMarkerError；Snapshot 失败时不会返回提交副本。
     */
    async commit(
        goal: Goal,
        request: TrajectoryCheckpointCommitRequest = {},
    ): Promise<TrajectoryCheckpointCommitResult> {
        return withGoalMutationGate(this.store, goal.id, () => this.commitWithinGate(goal, request));
    }

    private async commitWithinGate(
        goal: Goal,
        request: TrajectoryCheckpointCommitRequest,
    ): Promise<TrajectoryCheckpointCommitResult> {
        throwIfAborted(request.control);

        if (!this.trajectoryEnabled) {
            if (request.acceptedPatch !== undefined || request.modelContextFrame !== undefined) {
                throw new TrajectoryAppendError(
                    "accepted Memory Patch and model context frames require an enabled Trajectory sink",
                );
            }
            const persisted = await this.store.restore(goal.id);
            const prepared = await this.applyPrepare(goal, persisted, request);
            const positionedGoal: Goal = {
                ...prepared,
                state: {
                    ...prepared.state,
                    messages: positionMessages(prepared, persisted, []),
                },
            };
            const saved = await saveGoalWithSessionStateFromLatest(
                this.store,
                positionedGoal,
                persisted,
                {
                    ...(request.sessionState === undefined
                        ? {}
                        : { sessionState: request.sessionState }),
                },
            );
            throwIfAborted(request.control);
            return { goal: saved, events: [] };
        }

        const persisted = await this.store.restore(goal.id);
        goal = await this.applyPrepare(goal, persisted, request);
        throwIfAborted(request.control);

        const factDrafts = request.facts ?? [];
        const priorBoundary = goal.state.run.committedThroughSequence ?? 0;
        const persistedRun = persisted?.state.run.id === goal.state.run.id
            ? persisted.state.run
            : undefined;
        const inspectsUncommittedTail = request.claimUncommittedFact !== undefined
            || factDrafts.some((draft) => isRunTerminalFactType(draft.eventType))
            || factDrafts.some((draft) => isAskUserAttemptFact(draft))
            || factDrafts.some((draft) => draft.eventType === "run_interrupt_requested")
            || persistedRun?.pendingInteraction !== undefined
            || persistedRun?.pendingSpecSubmission !== undefined;
        const uncommittedTail: readonly Readonly<TrajectoryEvent>[] = inspectsUncommittedTail
            ? (await this.trajectoryStore!.readWithBoundary(
                {
                    goalId: goal.id,
                    runId: goal.state.run.id,
                    ...(persistedRun?.excludedFactSequences === undefined
                        ? {}
                        : { excludedSequences: persistedRun.excludedFactSequences }),
                },
                priorBoundary,
            )).uncommittedTail
            : [];

        if (request.modelContextFrame !== undefined) {
            if (request.modelContextFrame.epochNumber !== goal.state.run.contextEpoch.number) {
                throw new TrajectoryAppendError("model context frame Epoch does not match Goal Snapshot");
            }
            if (request.modelContextFrame.conversationPosition !== goal.state.messages.length) {
                throw new TrajectoryAppendError("model context frame Conversation position is stale");
            }
        }

        const events: Readonly<TrajectoryEvent>[] = [];
        const claimedEventIds = new Set<string>();
        const claimedFactSequences: number[] = [];
        for (const draft of factDrafts) {
            const claim = request.claimUncommittedFact;
            const claimed = claim === undefined
                ? undefined
                : uncommittedTail.find((event) =>
                    !claimedEventIds.has(event.eventId) && claim(draft, event));
            if (claimed !== undefined) {
                claimedEventIds.add(claimed.eventId);
                claimedFactSequences.push(claimed.sequence);
                events.push(claimed);
                continue;
            }
            const event = await this.append(draft, request.control);
            if (event !== undefined) events.push(event);
        }
        const appendedTerminal = events.some((event) =>
            !claimedEventIds.has(event.eventId) && isRunTerminalFactType(event.eventType));

        let modelContextFrameEvent: Extract<
            TrajectoryEvent,
            { readonly eventType: "model_context_frame" }
        > | undefined;
        if (request.modelContextFrame !== undefined) {
            const frame = request.modelContextFrame;
            if (frame.modelResponse !== undefined) {
                if (frame.modelCallId === undefined || frame.executionUnitId === undefined) {
                    throw new TrajectoryAppendError("Native model responses require call and execution unit identities");
                }
                const responseEvent = await this.append({
                    goalId: goal.id, runId: goal.state.run.id, phase: goal.state.workflow.phase,
                    executionUnitId: frame.executionUnitId,
                    ...(frame.stepIndex === undefined ? {} : { stepIndex: frame.stepIndex }),
                    eventType: "model_response_received",
                    payload: {
                        type: "model_response_received", modelCallId: frame.modelCallId, stage: frame.stage,
                        conversationPosition: frame.conversationPosition, epochNumber: frame.epochNumber,
                        message: structuredClone(frame.modelResponse.message),
                        form: frame.modelResponse.form,
                    },
                }, request.control);
                if (responseEvent !== undefined) events.push(responseEvent);
            }
            const event = await this.append({
                goalId: goal.id,
                runId: goal.state.run.id,
                phase: goal.state.workflow.phase,
                ...(frame.executionUnitId === undefined ? {} : { executionUnitId: frame.executionUnitId }),
                ...(frame.stepIndex === undefined ? {} : { stepIndex: frame.stepIndex }),
                eventType: "model_context_frame",
                payload: {
                    type: "model_context_frame",
                    ...(frame.modelCallId === undefined ? {} : { modelCallId: frame.modelCallId }),
                    stage: frame.stage,
                    ...(frame.nativeIdentity === undefined ? {} : { nativeIdentity: structuredClone(frame.nativeIdentity) }),
                    epochNumber: frame.epochNumber,
                    conversationPosition: frame.conversationPosition,
                    sections: structuredClone(frame.sections),
                },
            }, request.control);
            if (event?.eventType === "model_context_frame") {
                modelContextFrameEvent = event;
                events.push(event);
            }
        }

        let memoryPatchEvent: Readonly<TrajectoryEvent> | undefined;
        if (request.acceptedPatch !== undefined) {
            const patch = request.acceptedPatch;
            const phase = patch.phase ?? goal.state.workflow.phase;
            let finalPatch = patch;
            if (patch.operationsAtSequence !== undefined) {
                const lastSequence = events.length === 0
                    ? (await this.trajectoryStore!.read({ goalId: goal.id, runId: goal.state.run.id })).at(-1)?.sequence ?? 0
                    : events.reduce((max, event) => Math.max(max, event.sequence), 0);
                finalPatch = { ...patch, operations: patch.operationsAtSequence(lastSequence + 1) };
            }
            const payload = asMemoryPatchPayload(finalPatch, goal);
            memoryPatchEvent = await this.append({
                goalId: goal.id,
                runId: goal.state.run.id,
                phase,
                ...(patch.executionUnitId === undefined
                    ? {}
                    : { executionUnitId: patch.executionUnitId }),
                ...(patch.actionId === undefined ? {} : { actionId: patch.actionId }),
                ...(payload.parentRevisionEventId === undefined
                    ? {}
                    : { parentEventId: payload.parentRevisionEventId }),
                eventType: "memory_patch_accepted",
                payload,
            }, request.control);
        }
        if (memoryPatchEvent !== undefined) events.push(memoryPatchEvent);

        await this.flushTrajectoryIndex(goal);

        const key = trajectoryKey(goal);
        const claimedBoundary = claimedFactSequences.reduce(
            (max, sequence) => Math.max(max, sequence),
            0,
        );
        let committedThroughSequence = Math.max(
            priorBoundary,
            this.trajectoryFactSequences.get(key) ?? 0,
            claimedBoundary,
        );
        const conflictingTerminal = inspectsUncommittedTail
            ? uncommittedTail.find((event) =>
                !claimedEventIds.has(event.eventId)
                && isRunTerminalFactType(event.eventType))
            : undefined;
        if (conflictingTerminal !== undefined && !appendedTerminal) {
            // 未认领的既有终态事实不能被本次边界追认；本次追加了新的终态事实时，
            // 新终态取代旧终态，边界照常推进，由提交视图只保留最后一条终态事实。
            committedThroughSequence = priorBoundary;
        }
        // 水位越过未认领的问答决定时，该决定属于被放弃的尝试：它从未进入任何
        // Snapshot，因此必须继续对读取视图隐藏，直到运行归档。
        const excludedFactSequences = new Set(persistedRun?.excludedFactSequences ?? []);
        if (inspectsUncommittedTail) {
            for (const event of uncommittedTail) {
                if (event.sequence > committedThroughSequence) continue;
                if (claimedEventIds.has(event.eventId)) continue;
                if (!isAskUserAttemptFact(event)) continue;
                excludedFactSequences.add(event.sequence);
            }
        }
        const excludedSequences = [...excludedFactSequences].sort((left, right) => left - right);
        const revision: MemoryRevision | undefined = memoryPatchEvent === undefined
            ? goal.state.run.memoryRevision
            : {
                eventId: memoryPatchEvent.eventId,
                sequence: memoryPatchEvent.sequence,
            };
        const run = {
            ...goal.state.run,
            ...(committedThroughSequence === priorBoundary
                ? {}
                : { committedThroughSequence }),
            ...(excludedSequences.length === 0 ? {} : { excludedFactSequences: excludedSequences }),
            ...(revision === undefined ? {} : { memoryRevision: revision }),
        };
        const persistedMessageIds = new Set((persisted?.state.messages ?? []).map((message) => message.messageId));
        const newMessageRunIds = new Set(goal.state.messages
            .filter((message) => !persistedMessageIds.has(message.messageId))
            .map((message) => message.runId));
        const positioningEvents: Readonly<TrajectoryEvent>[] = [...events];
        for (const messageRunId of newMessageRunIds) {
            const messageBoundary = messageRunId === goal.state.run.id
                ? committedThroughSequence
                : goal.state.completedRuns?.find((history) => history.runId === messageRunId)?.committedThroughSequence ?? 0;
            const messageCompletedRun = goal.state.completedRuns
                ?.find((history) => history.runId === messageRunId);
            const messageExclusions = messageRunId === goal.state.run.id
                ? excludedSequences
                : messageCompletedRun?.excludedFactSequences;
            const messageEvents = await this.trajectoryStore!.readWithBoundary(
                {
                    goalId: goal.id,
                    runId: messageRunId,
                    ...(messageExclusions === undefined
                        ? {}
                        : { excludedSequences: messageExclusions }),
                },
                messageBoundary,
            );
            positioningEvents.push(...messageEvents.committed);
        }
        const checkpointBase: Goal = {
            ...goal,
            state: {
                ...goal.state,
                run,
            },
        };
        const checkpoint: Goal = {
            ...checkpointBase,
            state: {
                ...checkpointBase.state,
                messages: positionMessages(checkpointBase, persisted, positioningEvents),
            },
        };

        const saved = await saveGoalWithSessionStateFromLatest(
            this.store,
            checkpoint,
            persisted,
            {
                ...(request.sessionState === undefined
                    ? {}
                    : { sessionState: request.sessionState }),
            },
        );
        throwIfAborted(request.control);
        try {
            await this.append({
                goalId: saved.id,
                runId: saved.state.run.id,
                phase: saved.state.workflow.phase,
                eventType: "state_committed",
                payload: {
                    type: "state_committed",
                    committedThroughSequence,
                },
            }, request.control, false);
        } catch (error) {
            if (isExecutionAbortedError(error)) throw error;
            await this.recordMarkerDiagnostic(saved, error);
            throw new TrajectoryCommitMarkerError(
                error instanceof Error ? error.message : String(error),
                { cause: error },
            );
        }

        return {
            goal: saved,
            events: Object.freeze(events),
            ...(memoryPatchEvent === undefined ? {} : { memoryPatchEvent }),
            ...(modelContextFrameEvent === undefined ? {} : { modelContextFrameEvent }),
        };
    }

    /**
     * 仅保存已有事实高水位的 Goal。
     *
     * @param goal - 业务转换后的 Goal。
     * @param control - 当前调用级中止控制。
     * @returns 成功保存的 Goal 副本。
     */
    private async applyPrepare(
        goal: Goal,
        latest: Goal | undefined,
        request: TrajectoryCheckpointCommitRequest,
    ): Promise<Goal> {
        if (request.prepare === undefined) return goal;
        const prepared = await request.prepare(latest);
        if (prepared.id !== goal.id) {
            throw new TrajectoryAppendError(
                "prepare must return a Goal with the same Goal ID",
            );
        }
        return prepared;
    }

    async saveCheckpoint(goal: Goal, control?: ExecutionControl): Promise<Goal> {
        const result = await this.commit(goal, {
            ...(control === undefined ? {} : { control }),
        });
        return result.goal;
    }

    private async recordMarkerDiagnostic(goal: Goal, error: unknown): Promise<void> {
        if (this.traceSink === undefined) return;
        try {
            await this.traceSink.append(allocateDiagnosticTraceRecord({
                goalId: goal.id,
                runId: goal.state.run.id,
                kind: "trajectory_commit_marker_failed",
                payload: {
                    eventType: "state_committed",
                    error: error instanceof Error ? error.message : String(error),
                },
            }));
        } catch {
            // Diagnostic Trace 是旁路；其自身故障不能覆盖 marker 缺口。
        }
    }
}

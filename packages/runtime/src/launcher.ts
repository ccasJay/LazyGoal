import { SUPERVISOR_PROFILE_ID } from "./agent-profile";
import type { AgentProfileRegistry } from "./agent-profile";
import {
    createGoal,
    type Goal,
    type RunMode,
    type GoalModelSelection,
    type GoalProtocolValidator,
    type RunRef,
} from "./domain";
import {
    isExecutionAbortedError,
    throwIfAborted,
    type ExecutionControl,
} from "../../execution-control/src/index";
import type { GoalStore } from "./goal-store";
import type {
    GoalCoordinator,
    GoalProgressErrorCode,
    GoalProgressResult,
} from "./goal-coordinator";
import type { TrajectoryStore } from "./trajectory";
import {
    allocateDiagnosticTraceRecord,
    computeContentHash,
    TrajectoryAppendError,
    TrajectoryCommitMarkerError,
    type DiagnosticTraceSink,
} from "./trajectory";

/**
 * 创建并启动一个统一执行 Goal 的公开输入。
 *
 * @remarks
 * `intent` 是创建后冻结的原始用户意图；`maxSteps` 限制 executing 阶段的全部
 * Step（包括任务批准前的只读 Tool），省略或传 `0` 表示无限。
 *
 * @example
 * ```ts
 * const request: LaunchRequest = {
 *   goalId: "goal-1",
 *   intent: "Build a resumable session",
 *   profileId: "default",
 *   maxSteps: 10,
 * };
 * ```
 */
export interface LaunchRequest {
    /** 由调用方提供的稳定 Session 标识。 */
    readonly goalId: string;
    /** 按原文保存到 definition 和首条 user 消息的初始意图。 */
    readonly intent: string;
    /** 从 Registry 解析并冻结到 Goal 的 Profile ID。 */
    readonly profileId: string;
    /** 非负 executing Step 上限；`0` 或省略表示无限。 */
    readonly maxSteps?: number;
    /** 新 Goal 是否直接以 Plan Mode 启动；省略时为普通模式。 */
    readonly mode?: RunMode;
    /** 可选的初始模型选择状态；未提供时由 createGoal 赋予默认基准。 */
    readonly modelSelection?: GoalModelSelection | undefined;
}

/** 由调用方注入；生产环境可生成 UUID，测试可返回固定值。 */
export type RunIdGenerator = () => string;

/**
 * 创建 Goal 并保存首次检查点的请求。
 *
 * @remarks
 * 在 {@link LaunchRequest} 之上增加可选的首条输入身份：提供时，首次保存
 * 同时写入该输入的受理记录，使首条消息与 Goal、Run 和收据在同一提交边界
 * 生效。
 *
 * @example
 * ```ts
 * const request: CreateGoalRequest = {
 *   goalId: "goal-1",
 *   intent: "Build a session",
 *   profileId: "default",
 *   firstInput: { inputId: "input-1", digest: "sha256:..." },
 * };
 * ```
 */
export interface CreateGoalRequest extends LaunchRequest {
    /** 首条输入的稳定身份与规范化载荷摘要。 */
    readonly firstInput?: {
        readonly inputId: string;
        readonly digest: `sha256:${string}`;
    } | undefined;
}

/**
 * 保存 Goal 首次检查点的结果。
 *
 * @remarks `ok: true` 只表示 Goal、首条消息、Run 与可选受理记录已经提交；
 * 调用方仍需自行决定何时推进 Run。
 *
 * @example
 * ```ts
 * const created = await createGoalCheckpoint(request, dependencies);
 * ```
 */
export type CreateGoalResult =
    | { readonly ok: true; readonly goal: Goal; readonly ref: RunRef }
    | {
        readonly ok: false;
        readonly error: {
            readonly code: "INVALID_GOAL_INPUT" | "PROFILE_NOT_FOUND";
            readonly message: string;
        };
    };

/** Launcher 的 Goal 推进结果，额外包含 Profile 查找失败。 */
export type LaunchResult =
    | GoalProgressResult
    | {
        readonly ok: false;
        readonly error: {
            readonly code: GoalProgressErrorCode | "PROFILE_NOT_FOUND";
            readonly message: string;
        };
    };

/**
 * Launcher 的 Profile、身份生成、持久化与协调依赖。
 *
 * @remarks
 * `store` 必须与 Coordinator 使用同一持久化边界，否则 Coordinator 无法恢复
 * Launcher 刚保存的初始 Goal。
 *
 * @example
 * ```ts
 * const dependencies: LauncherDependencies = {
 *   profiles,
 *   runIdGenerator: () => crypto.randomUUID(),
 *   store,
 *   coordinator,
 * };
 * ```
 */
export interface LauncherDependencies {
    /** 用于按 ID 解析待冻结 Profile。 */
    readonly profiles: AgentProfileRegistry;
    /** 每次合法 launch 调用一次，用于生成当前 runId。 */
    readonly runIdGenerator: RunIdGenerator;
    /** 在首次统一执行推进前保存初始完整 Goal。 */
    readonly store: Pick<GoalStore, "save">;
    /** 从已保存的 executing Goal 推进到下一等待点或终态。 */
    readonly coordinator: Pick<GoalCoordinator, "advance">;
    /**
     * 在首次 Profile lookup、保存或模型调用前执行额外 Prompt/Memory 组合校验
     * 的边界；Goal 创建本身始终由 Runtime 固定当前组合。
     */
    readonly protocolValidator?: GoalProtocolValidator;
    /** 可选 Domain Event Store；省略时只保存 Snapshot，不追加事件。 */
    readonly trajectoryStore?: TrajectoryStore;
    /** 可选诊断边界；写入失败不回滚已保存的初始 Snapshot。 */
    readonly traceSink?: DiagnosticTraceSink;
}

/**
 * 创建、保存并自动推进一个统一执行 Goal。
 *
 * @remarks
 * 固定顺序为：输入校验 → Profile lookup → 生成 runId → 保存
 * `executing/created` Goal → Coordinator.advance。intent 为空白或
 * maxSteps 非非负整数时返回 `INVALID_GOAL_INPUT`，且不会查找 Profile、生成
 * runId、保存或调用 Coordinator。初始快照未保存成功时同样不会推进。
 *
 * @param request - Goal ID、原始意图、Profile ID 与可选 Step 上限。
 * @param dependencies - Profile Registry、Run ID 生成器、Store 与 Coordinator。
 * @param control - 当前 Goal 启动调用共享的中止控制。
 * @returns Coordinator 的最新 Goal 结果或稳定输入/Profile 业务失败。
 * @throws Run ID 生成、GoalStore 或 Coordinator 依赖失败时传播原始异常；中止时
 *   抛出 `ExecutionAbortedError`。
 *
 * @example
 * ```ts
 * const result = await launch(
 *   { goalId: "goal-1", intent: "Build a session", profileId: "default" },
 *   { profiles, runIdGenerator, store, coordinator },
 * );
 * ```
 */
export async function launch(
    request: LaunchRequest,
    dependencies: LauncherDependencies,
    control?: ExecutionControl,
): Promise<LaunchResult> {
    const created = await createGoalCheckpoint(request, dependencies, control);
    if (!created.ok) return created;
    const result = await dependencies.coordinator.advance(created.ref, control);
    throwIfAborted(control);
    return result;
}

/**
 * 校验创建输入、冻结 Profile 并保存 Goal 首次检查点。
 *
 * @remarks
 * 固定顺序为：输入校验 → Profile lookup → 生成 runId → 保存
 * `executing/created` Goal。intent 为空白或 maxSteps 非非负整数时返回
 * `INVALID_GOAL_INPUT`，且不会查找 Profile、生成 runId 或保存。初始快照未
 * 保存成功时不会推进 Run，也不会调用模型或工具。提供 `firstInput` 时，首次
 * 保存同时写入该输入的受理记录，使首条消息、Run 与收据在同一提交边界生效。
 *
 * @param request - Goal ID、原始意图、Profile ID、可选 Step 上限与首条输入身份。
 * @param dependencies - Profile Registry、Run ID 生成器、Store 与可选 Trajectory。
 * @param control - 当前 Goal 创建调用共享的中止控制。
 * @returns 已保存的 Goal 与首次 Run 引用，或稳定输入/Profile 业务失败。
 * @throws Run ID 生成、GoalStore 或 Trajectory 依赖失败时传播原始异常；中止时
 *   抛出 `ExecutionAbortedError`。
 *
 * @example
 * ```ts
 * const created = await createGoalCheckpoint(
 *   { goalId: "goal-1", intent: "Build a session", profileId: "default" },
 *   { profiles, runIdGenerator, store, coordinator },
 * );
 * ```
 */
export async function createGoalCheckpoint(
    request: CreateGoalRequest,
    dependencies: LauncherDependencies,
    control?: ExecutionControl,
): Promise<CreateGoalResult> {
    throwIfAborted(control);

    if (request.intent.trim().length === 0) {
        return invalidGoalInput("Intent must not be empty");
    }

    const maxSteps = request.maxSteps ?? 0;

    if (!Number.isInteger(maxSteps) || maxSteps < 0) {
        return invalidGoalInput("maxSteps must be a non-negative integer");
    }

    dependencies.protocolValidator?.validate({
        promptBundleVersion: 1,
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    });

    if (request.profileId === SUPERVISOR_PROFILE_ID) {
        return {
            ok: false,
            error: {
                code: "PROFILE_NOT_FOUND",
                message: `Profile "${request.profileId}" is reserved for supervisor promotion and cannot create a Goal`,
            },
        };
    }

    const profile = dependencies.profiles.get(request.profileId);
    throwIfAborted(control);

    if (profile === undefined) {
        return {
            ok: false,
            error: {
                code: "PROFILE_NOT_FOUND",
                message: `Profile "${request.profileId}" was not found`,
            },
        };
    }

    const runId = dependencies.runIdGenerator();
    throwIfAborted(control);
    const goal = createGoal({
        id: request.goalId,
        intent: request.intent,
        promptBundleVersion: 1,
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
        profile,
        runId,
        maxSteps,
        ...(request.mode === undefined ? {} : { mode: request.mode }),
        ...(request.modelSelection !== undefined ? { modelSelection: request.modelSelection } : {}),
    });
    const ref = { goalId: goal.id, runId };

    let initialGoal: Goal = request.firstInput === undefined
        ? goal
        : {
            ...goal,
            state: {
                ...goal.state,
                // 首条输入就是本 Goal 的意图消息：来源指向该输入账本条目。
                messages: goal.state.messages.map((message, index) => index === 0 && message.role === "user"
                    ? {
                        ...message,
                        source: { kind: "user_input", inputId: request.firstInput!.inputId },
                    }
                    : message),
                inputLedger: [{
                    inputId: request.firstInput.inputId,
                    kind: "message",
                    digest: request.firstInput.digest,
                    sequence: 1,
                    status: "applied",
                    admittedAtRevision: 1,
                    appliedRunId: runId,
                    messageIndex: 0,
                }],
            },
        };
    if (dependencies.trajectoryStore !== undefined) {
        throwIfAborted(control);
        let goalCreatedEvent;
        try {
            goalCreatedEvent = await dependencies.trajectoryStore.append({
                goalId: goal.id,
                runId,
                phase: "executing",
                eventType: "goal_created",
                payload: { type: "goal_created", intent: request.intent },
            });
        } catch (error) {
            if (isExecutionAbortedError(error)) throw error;
            throw new TrajectoryAppendError(
                error instanceof Error ? error.message : String(error),
                { cause: error },
            );
        }
        initialGoal = {
            ...initialGoal,
            state: {
                ...initialGoal.state,
                run: {
                    ...initialGoal.state.run,
                    committedThroughSequence: goalCreatedEvent.sequence,
                },
            },
        };
    }

    throwIfAborted(control);
    initialGoal = {
        ...initialGoal,
        state: { ...initialGoal.state, commitRevision: 1 },
    };
    await dependencies.store.save(initialGoal);
    throwIfAborted(control);
    if (dependencies.trajectoryStore !== undefined) {
        try {
            await dependencies.trajectoryStore.append({
                goalId: initialGoal.id,
                runId,
                phase: "executing",
                eventType: "state_committed",
                payload: {
                    type: "state_committed",
                    committedThroughSequence: initialGoal.state.run.committedThroughSequence,
                },
            });
        } catch (error) {
            if (isExecutionAbortedError(error)) throw error;
            if (dependencies.traceSink !== undefined) {
                try {
                    await dependencies.traceSink.append(allocateDiagnosticTraceRecord({
                        goalId: initialGoal.id,
                        runId,
                        kind: "trajectory_commit_marker_failed",
                        payload: {
                            eventType: "state_committed",
                            error: error instanceof Error ? error.message : String(error),
                        },
                    }));
                } catch {
                    // Trace 是旁路，不能覆盖已经持久化的初始 Snapshot。
                }
            }
            throw new TrajectoryCommitMarkerError(
                error instanceof Error ? error.message : String(error),
                { cause: error },
            );
        }
        throwIfAborted(control);
    }

    return { ok: true, goal: initialGoal, ref };
}

function invalidGoalInput(message: string): CreateGoalResult {
    return {
        ok: false,
        error: {
            code: "INVALID_GOAL_INPUT",
            message,
        },
    };
}

import type { Goal, GoalModelSelection, RunRef } from "./domain.js";
import { isRunEnded } from "./domain.js";
import { throwIfAborted, type ExecutionControl } from "../../execution-control/src/index";
import type { GoalStore } from "./goal-store.js";
import { withGoalMutationGate } from "./goal-mutation-gate";
import { saveGoalWithSessionState } from "./trajectory-checkpoint-committer";

/**
 * 切换模型选择请求的稳定业务错误分类。
 */
export type GoalModelSelectionErrorCode =
    | "GOAL_NOT_FOUND"
    | "RUN_MISMATCH"
    | "STALE_REVISION"
    | "GOAL_NOT_WAITING"
    | "SAVE_FAILED";

/**
 * 提交 Goal 模型选择更新的请求参数。
 *
 * @remarks
 * 等待点提交必须携带发起时读取的 `expectedRevision`；协调器在同一 Goal 变更门内复核
 * Run、修订与安全等待状态。终态 Run 的下一轮预选不绑定等待修订。
 *
 * @example
 * ```ts
 * const request: GoalModelSelectionRequest = {
 *   ref: { goalId: "goal-1", runId: "run-1" },
 *   expectedRevision: 7,
 *   selection: newSelection,
 * };
 * ```
 */
export interface GoalModelSelectionRequest {
    /** 目标 Goal 与当前 Run 的关联引用。 */
    readonly ref: RunRef;
    /** 等待点换模时客户端读取的提交修订；终态下一轮预选可省略。 */
    readonly expectedRevision?: number;
    /** 用户确认的合法模型选择状态。 */
    readonly selection: GoalModelSelection;
}

/**
 * Goal 模型选择协调更新的结果契约。
 */
export type GoalModelSelectionResult =
    | {
        readonly ok: true;
        readonly goal: Goal;
    }
    | {
        readonly ok: false;
        readonly error: {
            readonly code: GoalModelSelectionErrorCode;
            readonly message: string;
        };
        readonly goal?: Goal | undefined;
    };

/**
 * Goal 模型选择协调器契约。
 *
 * @remarks
 * 在安全等待点或已结算的终态 Run 上将新模型选择原子持久化到 Goal 快照中。
 * 运行中、中断尚未结算、Run 不匹配或 Action 审批等待点拒绝保存。
 *
 * @example
 * ```ts
 * const coordinator = new DefaultGoalModelSelectionCoordinator({ store });
 * const result = await coordinator.updateModelSelection({
 *   ref: { goalId: "goal-1", runId: "run-1" },
 *   selection: newSelection,
 * });
 * ```
 */
export interface GoalModelSelectionCoordinator {
    /**
     * 在匹配的安全等待点或已结算的终态 Run 上持久化 Goal 的模型选择。
     *
     * @param request - 包含目标 Goal 引用与新模型选择。
     * @param control - 可选的执行中止信号控制。
     * @returns 切换结果；包含成功后的新 Goal 或失败原因及旧 Goal。
     */
    updateModelSelection(
        request: GoalModelSelectionRequest,
        control?: ExecutionControl,
    ): Promise<GoalModelSelectionResult>;
}

/**
 * 判断指定 Goal 是否处于允许保存模型选择的安全状态。
 *
 * @remarks
 * 统一等待仅限没有 pending 问答、Action 或停止决定的 blocked 状态。终态允许为下一 Run
 * 预选，已有中断须结算。
 *
 * @param goal - 当前目标 Goal 聚合。
 * @returns 是否为安全等待点。
 *
 * @example
 * ```ts
 * if (isSafeWaitingPointForModelSwitching(goal)) {
 *   // 允许弹出模型选择器
 * }
 * ```
 */
export function isSafeWaitingPointForModelSwitching(goal: Goal): boolean {
    const run = goal.state.run;

    if (isRunEnded(run.status)) return run.interruption === undefined || run.interruption.status === "finished";

    // 统一执行流的交互或 blocked 等待：Action 审批/恢复期间不切换模型。
    if (run.status === "waiting" && run.pendingInteraction === undefined
        && run.pendingAction === undefined && run.stopReason === undefined && run.interruption === undefined) {
        return true;
    }

    return false;
}

function cloneModelSelection(selection: GoalModelSelection): GoalModelSelection {
    return {
        provider: selection.provider,
        ...(selection.name === undefined ? {} : { name: selection.name }),
        modelId: selection.modelId,
        ...(selection.protocol === undefined ? {} : { protocol: selection.protocol }),
        ...(selection.contextWindowTokens !== undefined ? { contextWindowTokens: selection.contextWindowTokens } : {}),
        ...(selection.maxOutputTokens !== undefined ? { maxOutputTokens: selection.maxOutputTokens } : {}),
        ...(selection.reasoning !== undefined ? { reasoning: selection.reasoning } : {}),
        ...(selection.vision !== undefined ? { vision: selection.vision } : {}),
        ...(selection.supportsRequiredToolChoice !== undefined
            ? { supportsRequiredToolChoice: selection.supportsRequiredToolChoice }
            : {}),
        inputEstimator: selection.inputEstimator.kind === "character-v1"
            ? { kind: "character-v1" }
            : { kind: "token-encoding", encoding: selection.inputEstimator.encoding },
    };
}

/**
 * 默认的 Goal 模型选择协调器实现。
 */
export class DefaultGoalModelSelectionCoordinator implements GoalModelSelectionCoordinator {
    constructor(
        private readonly dependencies: {
            readonly store: GoalStore;
        },
    ) {}

    public async updateModelSelection(
        request: GoalModelSelectionRequest,
        control?: ExecutionControl,
    ): Promise<GoalModelSelectionResult> {
        return withGoalMutationGate(
            this.dependencies.store,
            request.ref.goalId,
            () => this.updateModelSelectionWithinGate(request, control),
        );
    }

    private async updateModelSelectionWithinGate(
        request: GoalModelSelectionRequest,
        control?: ExecutionControl,
    ): Promise<GoalModelSelectionResult> {
        throwIfAborted(control);

        const goal = await this.dependencies.store.restore(request.ref.goalId);
        if (goal === undefined) {
            return {
                ok: false,
                error: {
                    code: "GOAL_NOT_FOUND",
                    message: `Goal "${request.ref.goalId}" was not found`,
                },
            };
        }

        if (goal.state.run.id !== request.ref.runId) {
            return {
                ok: false,
                error: {
                    code: "RUN_MISMATCH",
                    message: `Run ID "${request.ref.runId}" does not match active Run "${goal.state.run.id}"`,
                },
                goal,
            };
        }

        if (request.expectedRevision !== undefined
            && (goal.state.commitRevision ?? 0) !== request.expectedRevision) {
            return {
                ok: false,
                error: {
                    code: "STALE_REVISION",
                    message: "Goal commit revision changed before model selection was applied",
                },
                goal,
            };
        }

        if (!isSafeWaitingPointForModelSwitching(goal)) {
            return {
                ok: false,
                error: {
                    code: "GOAL_NOT_WAITING",
                    message: "Goal is not in a safe text waiting state for model switching",
                },
                goal,
            };
        }

        const updatedGoal: Goal = {
            ...goal,
            state: {
                ...goal.state,
                modelSelection: cloneModelSelection(request.selection),
            },
        };

        throwIfAborted(control);

        try {
            const saved = await saveGoalWithSessionState(this.dependencies.store, updatedGoal);
            return {
                ok: true,
                goal: saved,
            };
        } catch (error) {
            return {
                ok: false,
                error: {
                    code: "SAVE_FAILED",
                    message: error instanceof Error ? error.message : String(error),
                },
                goal,
            };
        }
    }
}

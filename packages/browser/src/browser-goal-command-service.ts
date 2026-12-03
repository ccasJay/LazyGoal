import type {
    AgentProfile,
    Goal,
    GoalModelSelection,
    GoalModelSelectionCoordinator,
    GoalModelSelectionErrorCode,
    GoalCoordinator,
    GoalModelSelectionRequest,
    GoalStore,
    JsonValue,
} from "../../runtime/src/index";
import {
    isRunEnded,
    isSafeWaitingPointForModelSwitching,
    isRevisionBoundWaitingPointForModelSwitching,
    readInteractionDetail,
    type ActionApprovalReviewErrorCode,
    type InteractionDetail,
} from "../../runtime/src/index";
import {
    PermissionProfileConflictError,
    type PermissionExemptionSummary,
    type PermissionProfile,
    type ProjectPermissionProfile,
} from "../../permission/src/index";
import type {
    BrowserActionDetailsResult,
    BrowserActionReviewCommand,
    BrowserActionReviewResult,
    BrowserGoalSupervisorCommand,
    BrowserGoalSupervisorResult,
    BrowserInteractionDetail,
    BrowserInteractionDetailResult,
    BrowserModelPreferenceOutcome,
    BrowserModelSelectionCommand,
    BrowserModelSelectionResult,
    BrowserPermissionExemptionResult,
    BrowserPermissionExemptionRevokeCommand,
    BrowserPermissionExemptionSummary,
    BrowserPermissionProfile,
    BrowserPermissionProfileCommand,
    BrowserPermissionProfileResult,
} from "../../web-contracts/src/index";

export type {
    BrowserActionDetailsResult,
    BrowserActionReviewCommand,
    BrowserActionReviewResult,
    BrowserGoalSupervisorCommand,
    BrowserGoalSupervisorResult,
    BrowserInteractionDetail,
    BrowserInteractionDetailResult,
    BrowserModelSelectionCommand,
    BrowserModelSelectionResult,
    BrowserPermissionExemptionResult,
    BrowserPermissionExemptionRevokeCommand,
    BrowserPermissionExemptionSummary,
    BrowserPermissionProfile,
    BrowserPermissionProfileCommand,
    BrowserPermissionProfileResult,
};

type BrowserModelSelectionError = Extract<BrowserModelSelectionResult, { readonly ok: false }>["error"];

/**
 * 浏览器管理命令使用的最小 GoalCoordinator 适配边界。
 *
 * @remarks
 * 只覆盖仍保留独立入口的管理操作：supervisor 提升与授权查询／撤销。普通消息、
 * Steer、Interrupt、交互回答与恢复统一走会话 inputs 入口，不再经过本服务。
 *
 * @example
 * ```ts
 * const coordinator: BrowserGoalCoordinator = {
 *     promoteSupervisor: (ref, input, control) => goalCoordinator.promoteSupervisor(ref, input, control),
 * };
 * ```
 */
export interface BrowserGoalCoordinator {
    /**
     * 依据当前 Goal/Run 身份把该 Goal 提升为 workspace 的 supervisor。
     *
     * @remarks 省略时提升路由返回稳定失败，不提供替代路径。
     */
    /** 依据当前 Goal/Run 身份卸任该 Goal 的 supervisor 身份。 */
    releaseSupervisor?(
        ref: Parameters<GoalCoordinator["releaseSupervisor"]>[0],
        control?: Parameters<GoalCoordinator["releaseSupervisor"]>[1],
    ): ReturnType<GoalCoordinator["releaseSupervisor"]>;

    promoteSupervisor?(
        ref: Parameters<GoalCoordinator["promoteSupervisor"]>[0],
        input: Parameters<GoalCoordinator["promoteSupervisor"]>[1],
        control?: Parameters<GoalCoordinator["promoteSupervisor"]>[2],
    ): ReturnType<GoalCoordinator["promoteSupervisor"]>;

    /** 当前 Goal 下列出 goal 与 workspace 边界豁免。 */
    listPermissionExemptions?(ref: {
        readonly goalId: string;
        readonly runId: string;
    }): Promise<readonly BrowserPermissionExemptionSummary[]>;
    /** 撤销由当前 Goal/Run 限定的一条边界豁免。 */
    revokePermissionExemption?(request: {
        readonly ref: { readonly goalId: string; readonly runId: string };
        readonly exemptionId: string;
    }): Promise<void>;
    /** 查询当前工作区权限档位。 */
    getPermissionProfile?(): Promise<ProjectPermissionProfile>;
    /** 以乐观并发写入当前工作区权限档位。 */
    setPermissionProfile?(profile: PermissionProfile, expectedRevision: number): Promise<ProjectPermissionProfile>;
    /**
     * 只读预检同一工具的最终参数与实际权限范围。
     *
     * @remarks 省略时审批审阅路由返回 500 `review_unavailable`，不提供替代路径。
     */
    reviewActionApproval?(
        request: Parameters<GoalCoordinator["reviewActionApproval"]>[0],
        control?: Parameters<GoalCoordinator["reviewActionApproval"]>[1],
    ): ReturnType<GoalCoordinator["reviewActionApproval"]>;
}

/**
 * 浏览器管理命令所需依赖。
 *
 * @remarks
 * 本服务不再持有执行预约、内存受理去重或后台推进：会话执行所有权属于 Runtime
 * 会话所有者，`activeGoalIds` 提供管理写入与 supervisor busy 判定所需的全部活动 Goal。
 *
 * @example
 * ```ts
 * const dependencies: BrowserGoalCommandDependencies = {
 *     store, coordinator, profileId: "default",
 *     activeGoalIds: () => sessions.activeGoalIds(),
 * };
 * ```
 */
export interface BrowserGoalCommandDependencies {
    /** 只指向正式工作区 Goal 文件的 Snapshot 读取端口。 */
    readonly store: Pick<GoalStore, "restore">;
    /** 复用本机 GoalCoordinator；浏览器不能直接修改 Goal Snapshot。 */
    readonly coordinator: BrowserGoalCoordinator;
    /** 由本机模型目录验证 ID 并构造完整非敏感选择。 */
    /**
     * 按模型与连接解析可选型。
     *
     * @param modelId - 目标模型标识；省略时按连接声明的候选解析。
     * @param current - Goal 当前保存的选择；尚未绑定工作模型时为 `undefined`。
     * @param name - 目标连接实例名；省略时按默认候选来源解析。
     */
    readonly resolveModelSelection?: (
        modelId: string | undefined,
        current: GoalModelSelection | undefined,
        name?: string,
    ) => Promise<GoalModelSelection | undefined>;
    /** 在安全等待点或已结算终态持久化已验证的模型选择。 */
    readonly modelSelectionCoordinator?: GoalModelSelectionCoordinator;
    /** Desktop 等拥有外部执行进程的宿主，将等待点选模提交到当前 Goal 的 Worker。 */
    readonly selectWaitingModelSelection?: (
        request: GoalModelSelectionRequest & { readonly expectedRevision: number },
    ) => Promise<
        | { readonly ok: true }
        | { readonly ok: false; readonly error: GoalModelSelectionErrorCode | "RUN_NOT_RUNNING" | "RUN_CONTROL_UNAVAILABLE" }
    >;
    /** Goal 模型提交后保存 Web 工作区偏好；失败不会撤销已提交选择。 */
    readonly saveModelPreference?: (selection: GoalModelSelection) => Promise<void>;
    /** 读取 Runtime 会话所有者当前持有的全部活动 Goal；按目标身份检查，避免遗漏并行绑定。 */
    readonly activeGoalIds?: () => readonly string[];
    /** 当前加载的 supervisor Profile；缺失时提升返回稳定错误。 */
    readonly supervisorProfile?: () => AgentProfile | undefined;
    /** 返回同一 workspace 中已持有 supervisor 身份的非终态 Goal。 */
    readonly findSupervisorGoalId?: () => Promise<string | undefined>;
    /** 是否允许在安全文本等待点切换模型；Desktop 必须同时提供 Worker 提交端口。 */
    readonly allowWaitingModelSelection?: boolean;
    /** 回复提交后才绑定模型的宿主可以开放 ask_user 等待点。 */
    readonly allowQuestionWaitingModelSelection?: boolean;
    /** 与宿主关闭共享的可选信号；中止后拒绝尚未开始的写命令。 */
    readonly control?: { readonly signal?: AbortSignal };
}

/**
 * 单进程浏览器会话的管理命令受理器。
 *
 * @remarks
 * 只保留未迁入统一 inputs 入口的管理写入：模型选择、Action 详情、
 * 授权与权限模式，以及终态 Goal 的归档／删除前置检查。会话创建、消息、Steer、
 * Interrupt、交互回答与恢复都由 Runtime 会话所有者在同一提交边界内完成。
 *
 * @example
 * ```ts
 * const commands = new BrowserGoalCommandService(dependencies);
 * const result = await commands.selectModel("goal-1", { runId: "run-1", modelId: "gpt-4.1" });
 * ```
 */
export class BrowserGoalCommandService {
    /**
     * @param dependencies - 正式 Snapshot 读取、管理 Coordinator 与 Runtime 活动事实读取。
     */
    private supervisorOperations: Promise<unknown> = Promise.resolve();

    constructor(private readonly dependencies: BrowserGoalCommandDependencies) {}

    /**
     * 在终态 Goal 上执行归档或删除，拒绝仍持有会话工作的 Goal。
     *
     * @param goalId - 要管理的 Goal 身份。
     * @param operation - 已验证终态后执行的持久化操作。
     * @returns 成功、关闭期间拒绝或其他稳定拒绝码；存储异常原样向路由传播。
     * @example
     * ```ts
     * await commands.manageTerminalGoal("goal-1", () => archive("goal-1"));
     * ```
     */
    async manageTerminalGoal(goalId: string, operation: () => Promise<void>): Promise<"ok" | "goal_not_found" | "goal_not_terminal" | "service_shutting_down"> {
        if (this.isShuttingDown()) return "service_shutting_down";
        const goal = await this.dependencies.store.restore(goalId);
        if (goal === undefined) return "goal_not_found";
        const status = goal.state.run.status;
        if (!isRunEnded(status)) return "goal_not_terminal";
        if (this.activeGoalIds().includes(goalId)) return "goal_not_terminal";
        if (this.isShuttingDown()) return "service_shutting_down";
        await operation();
        return "ok";
    }

    /**
     * 在允许的 Run 边界提交已重新验证的模型选择。
     *
     * @remarks
     * 带会话修订的命令只针对发起时的 blocked 等待点。具备独立 Worker 的宿主把该提交交给执行所有者。
     * 终态 Run 仍可预选下一轮模型，且由 activeGoalIds 阻止结算中的写入。
     *
     * @param goalId - URL 路径中的 Goal 身份。
     * @param command - 当前 Run 身份及模型 ID。
     * @returns 保存成功后的身份，或关闭、身份与模型校验失败等稳定拒绝码。
     */
    async selectModel(goalId: string, command: BrowserModelSelectionCommand): Promise<BrowserModelSelectionResult> {
        if (this.isShuttingDown()) return { ok: false, error: "service_shutting_down" };
        const goal = await this.dependencies.store.restore(goalId);
        if (goal === undefined) return { ok: false, error: "goal_not_found" };
        if (goal.state.run.id !== command.runId) return { ok: false, error: "stale_run" };
        if (this.dependencies.resolveModelSelection === undefined || this.dependencies.modelSelectionCoordinator === undefined) {
            return { ok: false, error: "model_catalog_unavailable" };
        }
        const runEnded = isRunEnded(goal.state.run.status);
        const waiting = goal.state.run.status === "waiting";
        const expectedRevision = command.commitRevision;
        const selectWaiting = this.dependencies.selectWaitingModelSelection;
        const targetsBoundWait = expectedRevision !== undefined || (waiting && selectWaiting !== undefined);
        const canSwitch = targetsBoundWait
            ? isRevisionBoundWaitingPointForModelSwitching(goal, this.dependencies.allowQuestionWaitingModelSelection)
            : isSafeWaitingPointForModelSwitching(goal);
        if (!canSwitch
            || (this.dependencies.allowWaitingModelSelection === false && !runEnded)
            || (waiting && this.dependencies.allowWaitingModelSelection === true
                && selectWaiting === undefined)
            || (runEnded && this.activeGoalIds().includes(goalId))) {
            return { ok: false, error: "model_switch_not_allowed" };
        }
        if (targetsBoundWait && expectedRevision === undefined) {
            return { ok: false, error: "stale_revision" };
        }
        let selection: GoalModelSelection | undefined;
        try {
            selection = await this.dependencies.resolveModelSelection(
                command.modelId,
                goal.state.modelSelection,
                command.name,
            );
        } catch {
            return { ok: false, error: "model_catalog_unavailable" };
        }
        if (selection === undefined) return { ok: false, error: "model_not_selectable" };
        if (this.isShuttingDown()) return { ok: false, error: "service_shutting_down" };
        if (expectedRevision !== undefined && selectWaiting !== undefined) {
            const result = await selectWaiting({
                ref: { goalId, runId: command.runId },
                expectedRevision,
                selection,
            });
            if (!result.ok) {
                return { ok: false, error: mapModelSelectionError(result.error) };
            }
        } else {
            const saved = await this.dependencies.modelSelectionCoordinator.updateModelSelection({
                ref: { goalId, runId: command.runId },
                ...(expectedRevision === undefined ? {} : { expectedRevision }),
                selection,
            }, this.dependencies.control);
            if (!saved.ok) {
                return { ok: false, error: mapModelSelectionError(saved.error.code) };
            }
        }
        let defaultPreference: BrowserModelPreferenceOutcome | undefined;
        if (
            command.persistAsDefault === true &&
            (runEnded || (waiting && this.dependencies.allowWaitingModelSelection !== true))
        ) {
            defaultPreference = { ok: false, error: "model_preference_save_failed" };
            if (this.dependencies.saveModelPreference !== undefined && !this.isShuttingDown()) {
                try {
                    await this.dependencies.saveModelPreference(selection);
                    defaultPreference = { ok: true };
                } catch {
                    // Goal 模型已提交；偏好失败作为独立子结果报告，不回滚选择。
                }
            }
        }
        return {
            ok: true,
            goalId,
            runId: command.runId,
            selection: {
                modelId: selection.modelId,
                ...(selection.name === undefined ? {} : { name: selection.name }),
            },
            ...(defaultPreference === undefined ? {} : { defaultPreference }),
        };
    }

    /**
     * 将当前 Goal 提升为 workspace 的 supervisor。
     *
     * @remarks
     * 提升在进程内串行执行：先确认没有其他非终态 supervisor，再把 Profile 与授权写入
     * 一次快照提交。Run 必须处于 `created` 或已终态，否则返回稳定拒绝。
     *
     * @param goalId - 路径中的 Goal 稳定身份。
     * @param command - 带当前 Run 身份的提升命令。
     * @returns 提升完成后的受理结果或稳定拒绝码。
     * @throws 正式 Snapshot 读取或协调器持久化失败时拒绝。
     */
    async promoteSupervisor(
        goalId: string,
        command: BrowserGoalSupervisorCommand,
    ): Promise<BrowserGoalSupervisorResult> {
        return this.serializeSupervisorOperation(async () => {
            if (this.isShuttingDown()) return { ok: false, error: "service_shutting_down" };
            const active = this.activeGoalIds();
            if (active.some(activeId => activeId !== goalId)) return { ok: false, error: "goal_busy" };
            const goal = await this.dependencies.store.restore(goalId);
            if (goal === undefined) return { ok: false, error: "goal_not_found" };
            if (goal.state.run.id !== command.runId) return { ok: false, error: "stale_run" };
            if (goal.definition.supervisor !== undefined) {
                return { ok: true, goalId, runId: command.runId, existing: true };
            }
            const status = goal.state.run.status;
            if (status !== "created" && !isRunEnded(status)) {
                return { ok: false, error: "supervisor_busy" };
            }
            const profile = this.dependencies.supervisorProfile?.();
            if (profile === undefined) return { ok: false, error: "supervisor_profile_unavailable" };
            const findSupervisorGoalId = this.dependencies.findSupervisorGoalId;
            if (findSupervisorGoalId === undefined) return { ok: false, error: "supervisor_failed" };
            if (await findSupervisorGoalId() !== undefined) return { ok: false, error: "supervisor_exists" };
            if (this.isShuttingDown()) return { ok: false, error: "service_shutting_down" };
            if (this.dependencies.coordinator.promoteSupervisor === undefined) {
                return { ok: false, error: "supervisor_failed" };
            }
            try {
                const result = await this.dependencies.coordinator.promoteSupervisor(
                    { goalId, runId: command.runId },
                    { profile, promotedBy: command.runId },
                );
                return result.ok
                    ? { ok: true, goalId, runId: command.runId, existing: false }
                    : {
                        ok: false,
                        error: result.error.code === "RUN_NOT_FOUND" ? "stale_run"
                            : result.error.code === "SUPERVISOR_BUSY" ? "supervisor_busy"
                                : "supervisor_failed",
                    };
            } catch {
                return { ok: false, error: "supervisor_failed" };
            }
        });
    }

    /**
     * 卸任当前 Goal 的 supervisor 身份。
     *
     * @remarks
     * 没有绑定时返回 `existing: true`，不写快照。Run 不在边界时返回稳定拒绝。
     *
     * @param goalId - 路径中的 Goal 稳定身份。
     * @param command - 带当前 Run 身份的卸任命令。
     * @returns 卸任完成后的受理结果或稳定拒绝码。
     * @throws 正式 Snapshot 读取或协调器持久化失败时拒绝。
     */
    async releaseSupervisor(
        goalId: string,
        command: BrowserGoalSupervisorCommand,
    ): Promise<BrowserGoalSupervisorResult> {
        return this.serializeSupervisorOperation(async () => {
            if (this.isShuttingDown()) return { ok: false, error: "service_shutting_down" };
            const active = this.activeGoalIds();
            if (active.some(activeId => activeId !== goalId)) return { ok: false, error: "goal_busy" };
            const goal = await this.dependencies.store.restore(goalId);
            if (goal === undefined) return { ok: false, error: "goal_not_found" };
            if (goal.state.run.id !== command.runId) return { ok: false, error: "stale_run" };
            if (goal.definition.supervisor === undefined) {
                return { ok: true, goalId, runId: command.runId, existing: true };
            }
            const status = goal.state.run.status;
            if (status !== "created" && !isRunEnded(status)) {
                return { ok: false, error: "supervisor_busy" };
            }
            if (this.dependencies.coordinator.releaseSupervisor === undefined) {
                return { ok: false, error: "supervisor_failed" };
            }
            try {
                const result = await this.dependencies.coordinator.releaseSupervisor(
                    { goalId, runId: command.runId },
                );
                return result.ok
                    ? { ok: true, goalId, runId: command.runId, existing: false }
                    : {
                        ok: false,
                        error: result.error.code === "RUN_NOT_FOUND" ? "stale_run"
                            : result.error.code === "SUPERVISOR_BUSY" ? "supervisor_busy"
                                : "supervisor_failed",
                    };
            } catch {
                return { ok: false, error: "supervisor_failed" };
            }
        });
    }

    private serializeSupervisorOperation<T>(operation: () => Promise<T>): Promise<T> {
        const next = this.supervisorOperations.then(operation, operation);
        this.supervisorOperations = next.then(() => undefined, () => undefined);
        return next;
    }

    /**
     * 按当前 Goal/Run/Action 身份读取完整待审批输入。
     *
     * @param goalId - 路径中的 Goal 身份。
     * @param runId - 当前 Run 身份。
     * @param actionId - 当前等待中的 Action 身份。
     * @returns 完整 canonical Tool 输入；身份过期或 Action 不再等待时返回稳定错误。
     */
    async readActionDetails(goalId: string, runId: string, actionId: string): Promise<BrowserActionDetailsResult> {
        let goal: Goal | undefined;
        try { goal = await this.dependencies.store.restore(goalId); }
        catch { return { ok: false, error: "action_details_unavailable" }; }
        if (goal === undefined) return { ok: false, error: "goal_not_found" };
        if (goal.state.run.id !== runId) return { ok: false, error: "stale_run" };
        const pending = goal.state.run.pendingAction;
        if (
            goal.state.run.status !== "waiting"
            || pending === undefined
            || pending.action.actionId !== actionId
            || (pending.status !== "awaiting_approval" && pending.status !== "outcome_unknown")
        ) return { ok: false, error: "action_not_waiting" };
        return {
            ok: true,
            goalId,
            runId,
            actionId,
            toolId: pending.action.toolId,
            input: structuredClone(pending.action.input),
        };
    }

    /**
     * 按当前 Goal/Run/交互身份读取完整审阅内容。
     *
     * @param goalId - 路径中的 Goal 身份。
     * @param runId - 当前 Run 身份。
     * @param interactionId - 当前等待的稳定交互引用。
     * @returns 完整问题／任务范围／Action 输入；引用过期或不再等待时返回稳定错误。
     * @remarks 读取不推进等待，也不返回其他 Action 的参数。
     */
    async readInteractionDetails(
        goalId: string,
        runId: string,
        interactionId: string,
    ): Promise<BrowserInteractionDetailResult> {
        let goal: Goal | undefined;
        try { goal = await this.dependencies.store.restore(goalId); }
        catch { return { ok: false, error: "interaction_details_unavailable" }; }
        if (goal === undefined) return { ok: false, error: "goal_not_found" };
        if (goal.state.run.id !== runId) return { ok: false, error: "stale_run" };
        const result = readInteractionDetail(goal, { runId, interactionId });
        if (!result.ok) {
            return {
                ok: false,
                error: result.code === "INTERACTION_NOT_WAITING" ? "interaction_not_waiting" : "interaction_mismatch",
            };
        }
        return {
            ok: true,
            goalId,
            runId,
            interactionId,
            detail: toBrowserInteractionDetail(result.detail),
        };
    }

    /**
     * 只读预检同一工具的最终参数与实际权限范围。
     *
     * @remarks
     * 预检只重新准备参数、规划执行准入、权限与沙箱范围，并返回可审阅结果；它
     * 不保存批准、不暂存或激活授权、不解除等待，也不调用业务工具。多个客户端
     * 各自预检时互不覆盖草稿或持久化候选。
     *
     * @param goalId - 路径中的 Goal 身份。
     * @param command - 当前 Run、Action、拟修订参数与拟授权期限。
     * @returns 可审阅结果，或可定位的稳定拒绝。
     * @throws Snapshot 读取或预检失败时返回稳定错误，不抛出到 wire 层。
     * @example
     * ```ts
     * const result = await service.reviewActionApproval("goal-1", {
     *     runId: "run-1", actionId: "action-1", scope: "action",
     *     input: { path: "b.txt" },
     * });
     * ```
     */
    async reviewActionApproval(
        goalId: string,
        command: BrowserActionReviewCommand,
    ): Promise<BrowserActionReviewResult> {
        const coordinator = this.dependencies.coordinator;
        if (coordinator.reviewActionApproval === undefined) {
            return { ok: false, error: "review_unavailable" };
        }
        let goal: Goal | undefined;
        try { goal = await this.dependencies.store.restore(goalId); }
        catch { return { ok: false, error: "review_unavailable" }; }
        if (goal === undefined) return { ok: false, error: "goal_not_found" };
        if (goal.state.run.id !== command.runId) return { ok: false, error: "stale_run" };

        let result: Awaited<ReturnType<NonNullable<typeof coordinator.reviewActionApproval>>>;
        try {
            result = await coordinator.reviewActionApproval({
                ref: { goalId, runId: command.runId },
                actionId: command.actionId,
                ...(command.input === undefined ? {} : { input: command.input as JsonValue }),
                ...(command.scope === undefined ? {} : { scope: command.scope }),
            });
        } catch { return { ok: false, error: "review_unavailable" }; }

        if (!result.ok) {
            return {
                ok: false,
                error: toBrowserReviewError(result.code),
                ...(result.issues === undefined ? {} : { issues: result.issues.map((issue) => ({ path: [...issue.path], message: issue.message })) }),
            };
        }
        return {
            ok: true,
            goalId,
            runId: command.runId,
            review: {
                actionId: result.review.actionId,
                toolId: result.review.toolId,
                originalInput: result.review.originalInput,
                finalInput: result.review.finalInput,
                changed: result.review.changed,
                scope: result.review.scope,
                availableScopes: [...result.review.availableScopes],
                capability: {
                    network: result.review.capability.network,
                    extraFiles: result.review.capability.extraFiles.map((file) => ({
                        canonicalPath: file.canonicalPath,
                        access: file.access,
                        kind: file.kind,
                    })),
                    targetPaths: [...result.review.capability.targetPaths],
                },
                requiresSandboxApproval: result.review.requiresSandboxApproval,
                reviewRef: result.review.reviewRef,
            },
        };
    }

    /** 列出当前 Goal 与 workspace 的边界豁免摘要。 */
    async listPermissionExemptions(goalId: string, runId: string): Promise<BrowserPermissionExemptionResult> {
        const coordinator = this.dependencies.coordinator;
        if (coordinator.listPermissionExemptions === undefined) {
            return { ok: false, error: "permissions_unavailable" };
        }
        let goal: Goal | undefined;
        try { goal = await this.dependencies.store.restore(goalId); }
        catch { return { ok: false, error: "exemption_failed" }; }
        if (goal === undefined) return { ok: false, error: "goal_not_found" };
        if (goal.state.run.id !== runId) return { ok: false, error: "stale_run" };
        try {
            const exemptions = await coordinator.listPermissionExemptions({ goalId, runId });
            return { ok: true, goalId, runId, exemptions };
        } catch { return { ok: false, error: "exemption_failed" }; }
    }

    /**
     * 撤销绑定当前 Goal/Run 身份的边界豁免。
     *
     * @param goalId - 豁免所属 Goal。
     * @param command - 当前 Run 与待撤销豁免身份。
     * @returns 更新后的豁免列表；关闭期间返回 `service_shutting_down` 且不写入。
     * @example
     * ```ts
     * await service.revokePermissionExemption("goal-1", { runId: "run-1", exemptionId: "grant-1" });
     * ```
     */
    async revokePermissionExemption(goalId: string, command: BrowserPermissionExemptionRevokeCommand): Promise<BrowserPermissionExemptionResult> {
        if (this.isShuttingDown()) return { ok: false, error: "service_shutting_down" };
        const coordinator = this.dependencies.coordinator;
        if (coordinator.revokePermissionExemption === undefined) {
            return { ok: false, error: "permissions_unavailable" };
        }
        let goal: Goal | undefined;
        try { goal = await this.dependencies.store.restore(goalId); }
        catch { return { ok: false, error: "exemption_failed" }; }
        if (goal === undefined) return { ok: false, error: "goal_not_found" };
        if (goal.state.run.id !== command.runId) return { ok: false, error: "stale_run" };
        if (this.isShuttingDown()) return { ok: false, error: "service_shutting_down" };
        try {
            await coordinator.revokePermissionExemption({
                ref: { goalId, runId: command.runId },
                exemptionId: command.exemptionId,
            });
            return this.listPermissionExemptions(goalId, command.runId);
        } catch { return { ok: false, error: "exemption_failed" }; }
    }

    /**
     * 查询当前工作区的权限档位。
     *
     * @returns 当前完整档位与版本；服务不可用时返回稳定错误。
     * @example
     * ```ts
     * const result = await service.getPermissionProfile();
     * ```
     */
    async getPermissionProfile(): Promise<BrowserPermissionProfileResult> {
        const coordinator = this.dependencies.coordinator;
        if (coordinator.getPermissionProfile === undefined) {
            return { ok: false, error: "permissions_unavailable" };
        }
        try {
            const current = await coordinator.getPermissionProfile();
            return { ok: true, profile: toBrowserPermissionProfile(current.profile), revision: current.revision };
        } catch {
            return { ok: false, error: "permissions_unavailable" };
        }
    }

    /**
     * 切换当前工作区的权限档位。
     *
     * @param command - 目标档位与期望修订号。
     * @returns 成功切换后的权限档位；版本冲突时返回当前已持久化的档位与版本，
     * 关闭或底层存储故障时返回稳定错误。
     * @example
     * ```ts
     * const result = await service.setPermissionProfile({ profile, expectedRevision: 0 });
     * ```
     */
    async setPermissionProfile(command: BrowserPermissionProfileCommand): Promise<BrowserPermissionProfileResult> {
        if (this.isShuttingDown()) return { ok: false, error: "service_shutting_down" };
        const coordinator = this.dependencies.coordinator;
        if (coordinator.setPermissionProfile === undefined) {
            return { ok: false, error: "permissions_unavailable" };
        }
        try {
            const updated = await coordinator.setPermissionProfile(
                toPermissionProfile(command.profile),
                command.expectedRevision,
            );
            return { ok: true, profile: toBrowserPermissionProfile(updated.profile), revision: updated.revision };
        } catch (error) {
            if (error instanceof PermissionProfileConflictError) return this.conflictPermissionProfileResult();
            return { ok: false, error: "permissions_unavailable" };
        }
    }

    /** 冲突时重新读取当前档位；读取失败也只报告冲突，不退回任何默认档。 */
    private async conflictPermissionProfileResult(): Promise<BrowserPermissionProfileResult> {
        const coordinator = this.dependencies.coordinator;
        if (coordinator.getPermissionProfile === undefined) return { ok: false, error: "conflict" };
        try {
            const current = await coordinator.getPermissionProfile();
            return {
                ok: false,
                error: "conflict",
                profile: toBrowserPermissionProfile(current.profile),
                revision: current.revision,
            };
        } catch {
            return { ok: false, error: "conflict" };
        }
    }

    private isShuttingDown(): boolean {
        return this.dependencies.control?.signal?.aborted === true;
    }

    private activeGoalIds(): readonly string[] {
        return this.dependencies.activeGoalIds?.() ?? [];
    }
}

function mapModelSelectionError(
    error: GoalModelSelectionErrorCode | "RUN_NOT_RUNNING" | "RUN_CONTROL_UNAVAILABLE",
): BrowserModelSelectionError {
    switch (error) {
        case "GOAL_NOT_FOUND": return "goal_not_found";
        case "RUN_MISMATCH": return "stale_run";
        case "STALE_REVISION": return "stale_revision";
        case "GOAL_NOT_WAITING":
        case "RUN_NOT_RUNNING": return "model_switch_not_allowed";
        case "SAVE_FAILED":
        case "RUN_CONTROL_UNAVAILABLE": return "model_selection_failed";
    }
}

/** 把已持久化的权限档位投影为 wire 形状。 */
function toBrowserPermissionProfile(profile: PermissionProfile): BrowserPermissionProfile {
    return {
        sandbox: profile.sandbox,
        approvals: profile.approvals,
        reviewer: profile.reviewer,
        writableRoots: [...profile.writableRoots],
    };
}

/** 把 wire 权限档位投影为持久化档位，避免把请求体数组直接交给存储。 */
function toPermissionProfile(profile: BrowserPermissionProfile): PermissionProfile {
    return {
        sandbox: profile.sandbox,
        approvals: profile.approvals,
        reviewer: profile.reviewer,
        writableRoots: [...profile.writableRoots],
    };
}

/**
 * 把 Runtime 已持久化的边界豁免投影为 wire 摘要。
 *
 * @remarks
 * 只发布界面列出与撤销所需的身份、范围与能力字段；Tool 身份摘要、workspace 与
 * Goal 归属等内部记录不进入 wire。
 *
 * @param exemptions - `listGrants` 返回的统一授权列表。
 * @returns 与输入同序的 wire 摘要。
 * @example
 * ```ts
 * const exemptions = toBrowserPermissionExemptions(await coordinator.listGrants({ goalId, runId }));
 * ```
 */
export function toBrowserPermissionExemptions(
    exemptions: readonly PermissionExemptionSummary[],
): readonly BrowserPermissionExemptionSummary[] {
    return exemptions.map((exemption) => ({
        id: exemption.id,
        scope: exemption.scope,
        network: exemption.network,
        extraFiles: exemption.extraFiles.map((file) => ({
            canonicalPath: file.canonicalPath,
            access: file.access,
            kind: file.kind,
        })),
        status: exemption.status,
    }));
}

/** 把 Runtime 审批预检拒绝码投影为 wire 稳定错误码。 */
function toBrowserReviewError(
    code: ActionApprovalReviewErrorCode,
): Extract<BrowserActionReviewResult, { readonly ok: false }>["error"] {
    switch (code) {
        case "ACTION_NOT_AWAITING_APPROVAL": return "action_not_waiting";
        case "ACTION_ID_MISMATCH": return "action_id_mismatch";
        case "TOOL_NOT_FOUND": return "tool_not_found";
        case "INVALID_TOOL_INPUT": return "invalid_tool_input";
        case "SCOPE_UNAVAILABLE": return "scope_unavailable";
        case "SANDBOX_SCOPE_UNAVAILABLE": return "sandbox_scope_unavailable";
        case "REVIEW_UNAVAILABLE": return "review_unavailable";
    }
}

/**
 * 把 Runtime 完整审阅内容投影为 wire DTO；阶段只保留目标与验收条件。
 *
 * @remarks
 * 只提炼等待本身的公开字段，不包含 Goal、Run 或执行历史；同一 `detail` 在项目作用域
 * HTTP 与 Web 适配器中产生相同的 wire 形状。
 *
 * @param detail - 当前等待的 Runtime 审阅内容。
 * @returns 只含问题或待审 Action 字段的 wire 投影。
 * @example
 * ```ts
 * const wireDetail = toBrowserInteractionDetail(detail);
 * ```
 */
export function toBrowserInteractionDetail(detail: InteractionDetail): BrowserInteractionDetail {
    switch (detail.kind) {
        case "question":
            return {
                kind: "question",
                questions: detail.questions.map((question) => ({
                    id: question.id,
                    header: question.header,
                    question: question.question,
                    multiSelect: question.multiSelect,
                    options: question.options.map((option) => ({
                        id: option.id,
                        label: option.label,
                        ...(option.description === undefined ? {} : { description: option.description }),
                    })),
                })),
            };
        case "action_approval":
        case "action_recovery":
            return {
                kind: detail.kind,
                actionId: detail.actionId,
                toolId: detail.toolId,
                ...(detail.approvalKind === undefined ? {} : { approvalKind: detail.approvalKind }),
                input: detail.input,
                ...(detail.recoveryRef === undefined ? {} : { recoveryRef: detail.recoveryRef }),
                ...(detail.parentProgram === undefined ? {} : { parentProgram: detail.parentProgram }),
            };
    }
}

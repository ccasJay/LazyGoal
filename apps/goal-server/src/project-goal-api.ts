import {
    BrowserGoalCommandService,
    projectBrowserModelCatalog,
    readBrowserGoalActivity,
    readBrowserGoalSession,
    toBrowserInteractionDetail,
    toBrowserPermissionExemptions,
    type BrowserGoalApiPort,
    type BrowserModelCatalog,
    type BrowserModelSource,
} from "../../../packages/browser/src/index";
import {
    isRunEnded,
    SUPERVISOR_PROFILE_ID,
    type GoalModelSelection,
} from "../../../packages/runtime/src/index";
import type { TriggerStore } from "../../../packages/storage/src/trigger-store";
import type { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import type {
    BrowserModelCatalogReadResult,
    BrowserModelSources,
} from "../../../packages/web-contracts/src/index";
import { createTriggerBrowserSessionPort } from "./browser-session-port";
import { listProjectGoals, projectGoalExecutionState } from "./project-execution";
import type { ProjectInstance } from "./project-instance";
import type { RuntimeComposition, WorkerScheduler } from "./runtime/index";

/**
 * 构造项目作用域 Goal API 端口所需的项目所有者与装配。
 *
 * @remarks
 * 所有字段都来自同一个已打开项目实例；端口不新建 Store、Scheduler 或 Worker 通道。
 *
 * @example
 * ```ts
 * const port = createProjectGoalApiPort({ project, runtime, triggers, goals, scheduler, externalId });
 * ```
 */
export interface ProjectGoalApiDependencies {
    /** 已打开的项目实例；创建、回复、收据与订阅都委派它。 */
    readonly project: ProjectInstance;
    /** 同一项目的 Runtime 装配。 */
    readonly runtime: RuntimeComposition;
    /** 同一项目的 Trigger 账本。 */
    readonly triggers: TriggerStore;
    /** 同一项目的正式 Goal Store。 */
    readonly goals: JsonFileGoalStore;
    /** 同一项目的 Worker 调度器。 */
    readonly scheduler: WorkerScheduler;
    /** 写入 Trigger 来源与授权账本的外部身份。 */
    readonly externalId: string;
}

/**
 * 构造与 Web 入口共用创建、回复、收据与事件来源的项目 Goal API 端口。
 *
 * @remarks
 * 端口把项目实例的现有操作投影为 `createBrowserGoalRoutes` 所需的窄接口。
 * 模型目录只发布项目当前配置的默认模型及其来源：桌面首版以默认模型创建 Goal，
 * 不提供在线目录、模型切换或默认偏好写入。默认选择在每次目录读取与创建受理时从
 * Runtime 读取，设置文件热加载后立即生效。读取类操作不推进执行，也不修改快照。
 * Action 详情、审批预检、权限档位与豁免都委派同一项目的 Runtime 命令；终态 Goal
 * 的归档与删除先经管理服务确认终态与关闭状态，再交给 Runtime 写入。Supervisor
 * 提升与卸任复用同一项目的 Profile、Goal Store 与 Runtime 命令，项目之间互不共享绑定。
 *
 * @param dependencies - 同一项目实例及其 Runtime、Trigger、Store 与调度器。
 * @returns 可按 `workspaceId` 挂载到 `createBrowserGoalRoutes` 的端口。
 * @example
 * ```ts
 * const port = createProjectGoalApiPort({ project, runtime, triggers, goals, scheduler, externalId });
 * const routes = createBrowserGoalRoutes(port);
 * ```
 */
export function createProjectGoalApiPort(dependencies: ProjectGoalApiDependencies): BrowserGoalApiPort {
    const { project, runtime, triggers, goals, scheduler, externalId } = dependencies;
    const session = createTriggerBrowserSessionPort({
        externalId,
        root: runtime,
        triggers,
        scheduler,
        goals,
        project,
        resolveModelSelection: async (command) => {
            // 设置文件热加载会替换实例默认选择；受理时读取当前值，不使用端口构造时的快照。
            const selection = runtime.defaultModelSelection;
            if (command.modelId !== undefined && command.modelId !== selection.modelId) {
                return { ok: false, error: "model_not_selectable" };
            }
            return { ok: true, selection };
        },
    });

    const commandService = new BrowserGoalCommandService({
        store: goals,
        coordinator: {
            listPermissionExemptions: async (ref) =>
                toBrowserPermissionExemptions(await runtime.commands.listGrants(ref)),
            revokePermissionExemption: ({ ref, exemptionId }) =>
                runtime.commands.revokeGrant({ ref, grantId: exemptionId }),
            reviewActionApproval: (request, control) => runtime.commands.reviewActionApproval(request, control),
            promoteSupervisor: (ref, input, control) =>
                runtime.commands.promoteSupervisor(ref, input, control),
            releaseSupervisor: (ref, control) => runtime.commands.releaseSupervisor(ref, control),
            getPermissionProfile: () => runtime.commands.getPermissionProfile(),
            setPermissionProfile: (profile, expectedRevision) =>
                runtime.commands.setPermissionProfile(profile, expectedRevision),
        },
        supervisorProfile: () => runtime.profiles.get(SUPERVISOR_PROFILE_ID),
        findSupervisorGoalId: async () => {
            const history = await goals.listHistory();
            for (const entry of history.entries) {
                if (isRunEnded(entry.runStatus)) continue;
                const candidate = await goals.restore(entry.goalId).catch(() => undefined);
                if (candidate?.definition.supervisor !== undefined) return candidate.id;
            }
            return undefined;
        },
        activeGoalIds: () => scheduler.assignments()
            .flatMap((assignment) => assignment.goalId === undefined ? [] : [assignment.goalId]),
        control: { signal: runtime.abortController.signal },
    });

    /** Runtime 对终态 Goal 写入的稳定结果。 */
    type GoalManagementOutcome = "ok" | "goal_not_found" | "goal_not_terminal" | "goal_has_pending_inputs";

    /**
     * 在终态 Goal 上执行归档或删除，保留管理命令与 Runtime 两层的拒绝码。
     *
     * @param goalId - 要管理的 Goal 身份。
     * @param operation - Runtime 已受理的终态写入。
     * @returns 成功，或关闭、缺失、非终态与未结算输入的稳定拒绝码。
     */
    const manageTerminalGoal = async (
        goalId: string,
        operation: () => Promise<GoalManagementOutcome>,
    ): Promise<
        | { readonly ok: true }
        | { readonly ok: false; readonly error: Exclude<GoalManagementOutcome, "ok"> | "service_shutting_down" }
    > => {
        let outcome: GoalManagementOutcome = "ok";
        const guard = await commandService.manageTerminalGoal(goalId, async () => {
            outcome = await operation();
        });
        if (guard !== "ok") return { ok: false, error: guard };
        return outcome === "ok" ? { ok: true } : { ok: false, error: outcome };
    };

    const modelSource = (selection: GoalModelSelection): BrowserModelSource => ({
        provider: selection.provider,
        id: selection.modelId,
        displayName: selection.modelId,
        availabilitySource: "configured",
        metadataSource: "configured",
        selectable: true,
        ...(selection.contextWindowTokens === undefined ? {} : { contextWindowTokens: selection.contextWindowTokens }),
        ...(selection.maxOutputTokens === undefined ? {} : { maxOutputTokens: selection.maxOutputTokens }),
        ...(selection.reasoning === undefined ? {} : { reasoning: selection.reasoning }),
        ...(selection.vision === undefined ? {} : { vision: selection.vision }),
    });

    const catalogFor = (selection: GoalModelSelection): BrowserModelCatalog =>
        projectBrowserModelCatalog(selection.provider, selection.modelId, [modelSource(selection)], undefined, {
            ...(selection.name === undefined ? {} : { name: selection.name }),
            sources: [{
                kind: selection.provider,
                ...(selection.name === undefined ? {} : { name: selection.name }),
                label: selection.name ?? selection.provider,
                active: true,
            }],
        });

    const sourcesFor = (selection: GoalModelSelection): BrowserModelSources => ({
        current: {
            family: selection.provider,
            ...(selection.name === undefined ? {} : { name: selection.name }),
            modelId: selection.modelId,
        },
        sources: [{
            kind: selection.provider,
            ...(selection.name === undefined ? {} : { name: selection.name }),
            label: selection.name ?? selection.provider,
            active: true,
        }],
    });

    /**
     * 解析目录目标对应的模型选择。
     *
     * @returns 省略目标时为项目默认选择；目标存在但不匹配当前 Run 时为稳定错误。
     */
    const selectionFor = async (
        target?: { readonly goalId: string; readonly runId: string },
    ): Promise<GoalModelSelection | { readonly error: "goal_not_found" | "stale_run" }> => {
        if (target === undefined) return runtime.defaultModelSelection;
        const goal = await goals.restore(target.goalId);
        if (goal === undefined) return { error: "goal_not_found" };
        if (goal.state.run.id !== target.runId) return { error: "stale_run" };
        return goal.state.modelSelection;
    };

    return {
        list: () => listProjectGoals(goals, triggers, scheduler),
        setArchived: (goalId, archived) =>
            manageTerminalGoal(goalId, () => runtime.manageGoal.setArchived(goalId, archived)),
        deleteGoal: (goalId) => manageTerminalGoal(goalId, () => runtime.manageGoal.delete(goalId)),
        read: async (goalId) => {
            const goal = await readBrowserGoalSession(goalId, goals, runtime.readWorkspaceTrajectory);
            if (goal === undefined) return undefined;
            return {
                ...goal,
                execution: {
                    state: projectGoalExecutionState(goalId, triggers, scheduler),
                    committedThroughSequence: goal.execution?.committedThroughSequence ?? 0,
                },
            };
        },
        readState: (goalId) => session.readControlSnapshot(goalId),
        readActivity: (goalId, query) =>
            readBrowserGoalActivity(goalId, query, goals, runtime.readWorkspaceTrajectory),
        readActionDetails: (goalId, runId, actionId) =>
            commandService.readActionDetails(goalId, runId, actionId),
        reviewActionApproval: (goalId, command) =>
            commandService.reviewActionApproval(goalId, command),
        listPermissionExemptions: (goalId, runId) =>
            commandService.listPermissionExemptions(goalId, runId),
        revokePermissionExemption: (goalId, command) =>
            commandService.revokePermissionExemption(goalId, command),
        promoteSupervisor: (goalId, command) => commandService.promoteSupervisor(goalId, command),
        releaseSupervisor: (goalId, command) => commandService.releaseSupervisor(goalId, command),
        getPermissionProfile: () => commandService.getPermissionProfile(),
        setPermissionProfile: (command) => commandService.setPermissionProfile(command),
        readInteractionDetails: async (goalId, runId, interactionId) => {
            let goal;
            try {
                goal = await project.readGoalState(goalId);
            } catch {
                return { ok: false, error: "interaction_details_unavailable" };
            }
            if (goal === undefined) return { ok: false, error: "goal_not_found" };
            if (goal.state.run.id !== runId) return { ok: false, error: "stale_run" };
            try {
                const result = await project.readInteractionDetail(goalId, { runId, interactionId });
                if (!result.ok) {
                    return {
                        ok: false,
                        error: result.code === "INTERACTION_NOT_WAITING"
                            ? "interaction_not_waiting"
                            : "interaction_mismatch",
                    };
                }
                return {
                    ok: true,
                    goalId,
                    runId,
                    interactionId,
                    detail: toBrowserInteractionDetail(result.detail),
                };
            } catch {
                return { ok: false, error: "interaction_details_unavailable" };
            }
        },
        session,
        models: async (target, _signal, name): Promise<BrowserModelCatalogReadResult> => {
            try {
                const selection = await selectionFor(target);
                if ("error" in selection) return { ok: false, error: selection.error };
                if (name !== undefined && name !== selection.name) {
                    return { ok: false, error: "model_catalog_unavailable" };
                }
                return { ok: true, catalog: catalogFor(selection) };
            } catch {
                return { ok: false, error: "model_catalog_unavailable" };
            }
        },
        modelSources: async (target) => {
            try {
                const selection = await selectionFor(target);
                if ("error" in selection) return { ok: false, error: selection.error };
                return { ok: true, data: sourcesFor(selection) };
            } catch {
                return { ok: false, error: "model_catalog_unavailable" };
            }
        },
        setModelPreference: async () => ({ ok: false, error: "model_preference_unavailable" }),
        selectModel: async () => ({ ok: false, error: "model_catalog_unavailable" }),
    };
}

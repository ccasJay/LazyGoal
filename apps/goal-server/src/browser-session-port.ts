import { projectSuperGoalStatus } from "./runtime/index";
import { createHash } from "node:crypto";
import { resolveOpenAICompatibleReasoningEfforts } from "../../../packages/llm-adapters/src/index";
import { canonicalJson, type JsonValue } from "../../../packages/contracts/src/index";
import {
    queryGoalMessages,
    hasArchitectureProposalAuthorization,
    isArchitectureProposalActive,
    readGoalMessageBody,
    computeSessionInputDigest,
    findSessionInputRecord,
    type Goal,
    type GoalModelSelection,
    type SessionInputDigest,
    type SessionMessageQuery,
    type GoalUserAction,
} from "../../../packages/runtime/src/index";
import {
    WorkerExecutionUnavailableError,
    WorkerScheduler,
    type RuntimeComposition,
} from "./runtime/index";
import type { Trigger } from "../../../packages/runtime/src/trigger";
import type { ProjectGoalEvent, ProjectGoalSubscription, ProjectInstance } from "./project-instance";
import {
    projectSessionInputReceipt,
    readPublishedArchitectureProposal,
    readBrowserControlSnapshot,
    LiveEventQueue,
    type BrowserGoalLiveFeed,
    type BrowserGoalSessionPort,
    type BrowserSessionEventsResult,
} from "../../../packages/browser/src/index";
import type {
    BrowserControlScope,
    BrowserControlSnapshot,
    BrowserCreateSessionCommand,
    BrowserCreateSessionResult,
    BrowserGoalContinuation,
    BrowserGoalEvent,
    BrowserSessionInputCommand,
    BrowserSessionInputErrorCode,
    BrowserSessionInputQueryResult,
    BrowserSessionInputReceipt,
    BrowserSessionInputResult,
    BrowserSessionInteractionResponse,
} from "../../../packages/web-contracts/src/index";
import { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import { listRuntimeSkills } from "./skill-catalog";
import { TriggerStore } from "../../../packages/storage/src/trigger-store";
import { resolveTextAttachments, textAttachmentsDigest } from "./text-attachments";
import { projectGoalExecutionState } from "./project-execution";

const OPENAI_STANDARD_EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;

/** 目录显示与 Run 受理共用的档位规则。套餐连接优先采用该账户发布的模型能力。 */
export function projectReasoningEfforts(
    root: Pick<RuntimeComposition, "providerDeclarations" | "resolveModelCatalogConnection">,
    target: { family: string; name?: string; modelId: string },
): readonly NonNullable<GoalModelSelection["reasoningEffort"]>[] | undefined {
    if (target.family === "openai" && target.name !== undefined) {
        const connection = root.providerDeclarations().find(entry => entry.provider === target.name);
        if (connection?.chatGPTPlan !== true) return undefined;
        const model = connection.models.find(entry => entry.id === target.modelId);
        if (model === undefined) return undefined;
        if (model.reasoningEfforts !== undefined) return model.reasoningEfforts;
        switch (model.id) {
            case "gpt-6.2-astra":
            case "gpt-6.2-sol":
            case "gpt-6.1-sol":
            case "gpt-6-astra":
                return OPENAI_STANDARD_EFFORTS;
            case "gpt-6.1-terra":
            case "gpt-6-luna":
            case "gpt-6-sol":
            case "gpt-5.6-luna":
                return ["none", ...OPENAI_STANDARD_EFFORTS];
            default:
                return undefined;
        }
    }
    if (target.family !== "openai-compatible") return undefined;
    try {
        return resolveOpenAICompatibleReasoningEfforts(root.resolveModelCatalogConnection(target));
    } catch {
        return undefined;
    }
}

const MAX_UNSYNCED_ACTIVITY_EVENTS = 128;

/**
 * 把 Web 创建与交互端口接到 Supervisor 的 Trigger 队列和 Worker 调度器。
 *
 * @remarks 新 Goal 的创建、取消、续聊、Spec、结构化回答及已确认 Worker 退出后的恢复均以
 * Trigger 持久化；运行中的 Steer 经 Worker IPC 实时写入 Runtime 并在下个检查点注入；
 * Desktop 明确排队的消息和队列命令写入 Runtime 账本。读取从 Supervisor 持有的 Goal 快照与已提交消息构造。
 * 事件流轮询提交修订，另转发 Worker 的公开生成活动。
 * @param dependencies - 当前宿主的认证外部 Actor ID、模型选择器、项目实例、Goal Store、Trigger Store 与调度器。
 * @returns 可交给浏览器路由的 Trigger 驱动端口。
 * @example
 * ```ts
 * const session = createTriggerBrowserSessionPort({ externalId: access.externalId, root, project, triggers, scheduler, goals, resolveModelSelection });
 * ```
 */
export function createTriggerBrowserSessionPort(dependencies: TriggerBrowserSessionPortDependencies): BrowserGoalSessionPort & {
    /** 从同一提交读取当前 Goal 控制状态，Goal 不存在时返回 undefined。 */
    readControlSnapshot(goalId: string): Promise<BrowserControlSnapshot | undefined>;
} {
    const { root, project, triggers, scheduler, goals } = dependencies;
    const browserActor = { role: "external" as const, externalId: dependencies.externalId };
    const browserPrincipal = { role: "user" as const, externalId: dependencies.externalId, mayCreateGoal: true, goalIds: [] as readonly string[] };
    const isShuttingDown = (): boolean => project.isClosing || root.abortController.signal.aborted;
    const workingModelAvailable = async (selection: GoalModelSelection): Promise<boolean> => {
        try {
            await root.refreshSettings();
            root.resolveModelCatalogConnection({
                family: selection.provider,
                ...(selection.name === undefined ? {} : { name: selection.name }),
                modelId: selection.modelId,
            });
            return true;
        } catch {
            return false;
        }
    };
    async function availableSkill(selection: { readonly id: string; readonly version: string }, goalId?: string): Promise<boolean> {
        if (root.skillHomeDirectory === undefined) return false;
        try {
            let projectRoot: string | null = null;
            if (selection.id.startsWith("project:")) {
                if (goalId === undefined) projectRoot = await project.currentSkillProjectRoot();
                else {
                    const bound = await project.createReadApiDependencies().goalFileRoot(goalId);
                    if (bound.ok) projectRoot = bound.root;
                }
            }
            const skills = await listRuntimeSkills(root.skillHomeDirectory, projectRoot);
            return skills.some(skill => skill.id === selection.id && skill.version === selection.version);
        } catch {
            return false;
        }
    }
    const executionOwner = (goalId: string): boolean => scheduler.assignments().some((assignment) => assignment.goalId === goalId);
    const executionState = (goalId: string) => projectGoalExecutionState(goalId, triggers, scheduler);
    const continuationState = (goal: Goal): BrowserGoalContinuation => {
        if (goal.state.supergoalDelegation?.runId === goal.state.run.id) {
            return { available: false, reason: "run_settling" };
        }
        const triggerId = goal.definition.triggerContext?.triggerId;
        if (triggerId === undefined || triggers.goalOrigin(triggerId) !== "web-manual") {
            return { available: false, reason: "not_web_created" };
        }
        const status = goal.state.run.status;
        if (status !== "completed" && status !== "failed" && status !== "cancelled") {
            return { available: false, reason: "run_not_terminal" };
        }
        if (dependencies.desktopMessageQueue && (goal.state.messageQueue?.items.length ?? 0) > 0) {
            return { available: false, reason: "queue_pending" };
        }
        const settled = triggers.queueRecord(goal.id)?.status === "terminal"
            && triggers.workerRecovery(goal.id)?.status !== "pending";
        return settled ? { available: true } : { available: false, reason: "run_settling" };
    };

    async function readSnapshot(goalId: string): Promise<BrowserControlSnapshot | undefined> {
        const snapshot = await readBrowserControlSnapshot(
            goalId,
            goals,
            () => executionOwner(goalId),
            (goal) => {
                const supergoal = projectSuperGoalStatus(goal, triggers);
                return { continuation: continuationState(goal), ...(supergoal === undefined ? {} : { supergoal }) };
            },
        );
        if (snapshot === undefined) return undefined;
        return {
            goal: {
                ...snapshot.goal,
                execution: {
                    state: executionState(goalId),
                    committedThroughSequence: snapshot.goal.execution?.committedThroughSequence ?? 0,
                },
            },
            session: {
                ...snapshot.session,
                needsRecovery: !snapshot.session.executionOwner && (triggers.startBlocked(goalId) || triggers.workerRecovery(goalId)?.status === "pending"),
                ...(triggers.startBlocked(goalId) ? { startBlocked: true } : {}),
            },
        };
    }

    function supportsReasoningEffort(
        selection: GoalModelSelection,
        effort: NonNullable<GoalModelSelection["reasoningEffort"]>,
    ): boolean {
        if (selection.provider === "opencode-go") return selection.reasoningEfforts?.includes(effort) === true;
        return projectReasoningEfforts(root, {
            family: selection.provider,
            modelId: selection.modelId,
            ...(selection.name === undefined ? {} : { name: selection.name }),
        })?.includes(effort) === true;
    }

    function toReceipt(
        trigger: Trigger,
        triggerStore: TriggerStore,
        goalId: string,
        kind: BrowserSessionInputReceipt["kind"],
        sequence: number,
        admittedAtRevision: number,
        targetRunId?: string,
        appliedRunId?: string,
    ): BrowserSessionInputReceipt {
        const routeStatus = triggerStore.routeStatus(trigger.id);
        if (routeStatus === undefined) throw new Error("Stored Trigger route state is unavailable");
        const status: BrowserSessionInputReceipt["status"] = routeStatus === "unrouted" ? "pending"
            : kind === "message" && triggerStore.queuedGoalForTrigger(trigger.id) === undefined ? "cleared" : "applied";
        return {
            goalId,
            inputId: trigger.id,
            kind,
            sequence,
            status,
            admittedAtRevision,
            ...(targetRunId === undefined ? {} : { targetRunId }),
            ...(appliedRunId === undefined ? {} : { appliedRunId }),
        };
    }

    /**
     * 按输入身份读取已提交的 blocked 恢复收据。
     *
     * @remarks
     * 恢复收据与普通控制输入不同：它只存在于 Goal 的 Runtime 输入账本，不生成
     * Trigger。同身份重试必须命中同一种类与规范化载荷；载荷不一致时返回冲突，
     * 而不是重复提交。
     */
    async function readResumeReceipt(
        goalId: string,
        input: Extract<BrowserSessionInputCommand, { readonly kind: "resume" }>,
    ): Promise<
        | { readonly kind: "existing"; readonly receipt: BrowserSessionInputReceipt }
        | { readonly kind: "conflict" }
        | undefined
    > {
        const goal = await goals.restore(goalId);
        const record = goal?.state.inputLedger?.find((item) => item.inputId === input.inputId);
        if (record === undefined) return undefined;
        if (record.kind !== "resume" || record.digest !== resumeInputDigest(input)) return { kind: "conflict" };
        return {
            kind: "existing",
            receipt: {
                goalId,
                inputId: record.inputId,
                kind: record.kind,
                sequence: record.sequence,
                status: record.status,
                admittedAtRevision: record.admittedAtRevision,
                ...(record.targetRunId === undefined ? {} : { targetRunId: record.targetRunId }),
                ...(record.appliedRunId === undefined ? {} : { appliedRunId: record.appliedRunId }),
                ...(record.messageIndex === undefined ? {} : { messageIndex: record.messageIndex }),
            },
        };
    }

    /**
     * 按输入身份读取已提交的模型阶段重试收据。
     *
     * @remarks
     * 重试收据只存在于 Goal 的 Runtime 输入账本；同身份重试必须命中同一种类与规范化
     * 载荷，载荷不一致时返回冲突，而不是再次恢复失败 Run。
     */
    async function readRetryReceipt(
        goalId: string,
        input: Extract<BrowserSessionInputCommand, { readonly kind: "retry" }>,
    ): Promise<
        | { readonly kind: "existing"; readonly receipt: BrowserSessionInputReceipt }
        | { readonly kind: "conflict" }
        | undefined
    > {
        const goal = await goals.restore(goalId);
        const record = goal?.state.inputLedger?.find((item) => item.inputId === input.inputId);
        if (record === undefined) return undefined;
        const digest = computeSessionInputDigest({
            kind: "retry",
            inputId: input.inputId,
            runId: input.runId,
            commitRevision: input.commitRevision,
        });
        if (record.kind !== "retry" || record.digest !== digest) return { kind: "conflict" };
        return {
            kind: "existing",
            receipt: {
                goalId,
                inputId: record.inputId,
                kind: record.kind,
                sequence: record.sequence,
                status: record.status,
                admittedAtRevision: record.admittedAtRevision,
                ...(record.targetRunId === undefined ? {} : { targetRunId: record.targetRunId }),
                ...(record.appliedRunId === undefined ? {} : { appliedRunId: record.appliedRunId }),
            },
        };
    }

    /** 与 Worker Runtime 相同的恢复载荷摘要；显式排除不进入摘要的选项字段。 */
    function resumeInputDigest(
        input: Extract<BrowserSessionInputCommand, { readonly kind: "resume" }>,
    ): SessionInputDigest {
        return computeSessionInputDigest({
            kind: "resume",
            inputId: input.inputId,
            runId: input.runId,
            commitRevision: input.commitRevision,
            ...(input.content === undefined ? {} : { content: input.content }),
        });
    }

    async function submit(goalId: string, input: BrowserSessionInputCommand): Promise<BrowserSessionInputResult> {
        if (isShuttingDown()) return { ok: false, error: "session_unavailable" };
        if (input.kind === "interrupt") {
            const trigger: Trigger = {
                id: input.inputId,
                name: "Cancel Goal run",
                type: "instruction",
                source: browserActor,
                target: "worker",
                goalId,
                payload: { action: "cancel", runId: input.runId },
                sentAt: triggerSentAt(triggers, input.inputId),
            };

            const principal = { ...browserPrincipal, goalIds: [goalId] } as const;
            // 保存后只读原收据，不等待 Worker 或项目全局调度。存储异常由路由作为结果不明处理。
            const result = await scheduler.admitCancellation(trigger, principal);
            if (!result.ok) return { ok: false, error: result.error };
            const saved = await project.readInput(goalId, input.inputId);
            if (!saved.ok || !saved.found) throw new Error("Durable cancellation receipt is unavailable");
            return { ok: true, existing: result.existing, receipt: projectSessionInputReceipt(saved.receipt) };
        }
        if (triggers.read(input.inputId) !== undefined) {
            const existing = existingMessageReceipt(goalId, input);
            return existing ?? { ok: false, error: "INPUT_CONFLICT" };
        }
        // 已受理的排队重试仍必须返回原收据或冲突，不因之后撤销版本而改变已有结果。
        if (input.kind === "message" && input.skillSelection != null
            && !(input.delivery === "queue" && (await goals.restore(goalId))?.state.inputLedger?.some(item => item.inputId === input.inputId))
            && !await availableSkill(input.skillSelection, goalId)) return { ok: false, error: "SKILL_UNAVAILABLE" };
        const kind = input.kind;
        const admittedAtRevision = input.kind === "resume" ? input.commitRevision : 0;

        if (input.kind === "queue_control" || (input.kind === "message" && input.delivery === "queue")) {
            if (!dependencies.desktopMessageQueue) return { ok: false, error: "RUN_CONTROL_UNAVAILABLE" };
            if (input.kind === "message" && input.textAttachments?.length) return { ok: false, error: "ATTACHMENT_UNAVAILABLE" };
            if (input.kind === "message" && input.reasoningEffort !== undefined) return { ok: false, error: "INVALID_INPUT" };
            try {
                const result = await project.submitQueueInput(goalId, input.kind === "queue_control" ? input : {
                    kind: "message", inputId: input.inputId, content: input.content, enqueueForRunId: input.runId,
                    ...(input.skillSelection === undefined ? {} : { skillSelection: input.skillSelection }),
                });
                if (!result.ok) return { ok: false, error: result.error };
                const settled = await project.readInput(goalId, input.inputId);
                return settled.ok && settled.found
                    ? { ok: true, existing: result.existing, receipt: projectSessionInputReceipt(settled.receipt) }
                    : { ok: false, error: "input_admission_failed" };
            } catch {
                return { ok: false, error: isShuttingDown() ? "session_unavailable" : "input_admission_failed" };
            }
        }

        if (input.kind === "respond") {
            const goal = await goals.restore(goalId);
            if (goal === undefined) return { ok: false, error: "GOAL_NOT_FOUND" };
            const answer = toGoalUserAction(input.response, input.requestId, input.inputId);
            const commitRevision = goal.state.commitRevision ?? 0;
            try {
                await project.respond({
                    goalId,
                    runId: input.runId,
                    requestId: input.requestId,
                    inputId: input.inputId,
                    action: answer,
                });
            } catch (error) {
                if (isTriggerIdentityConflict(error)) return { ok: false, error: "INPUT_CONFLICT" };
                return { ok: false, error: isShuttingDown() ? "session_unavailable" : "INTERACTION_MISMATCH" };
            }
            const saved = triggers.read(input.inputId);
            if (saved === undefined) return { ok: false, error: "input_admission_failed" };
            const current = await goals.restore(goalId);
            return { ok: true, existing: false, receipt: toReceipt(saved, triggers, goalId, "respond",
                requiredTriggerSequence(triggers, input.inputId), commitRevision, input.runId, current?.state.run.id) };
        }

        if (input.kind === "retry") {
            const recorded = await readRetryReceipt(goalId, input);
            if (recorded?.kind === "conflict") return { ok: false, error: "INPUT_CONFLICT" };
            if (recorded?.kind === "existing") return { ok: true, existing: true, receipt: recorded.receipt };
            const goal = await goals.restore(goalId);
            if (goal === undefined) return { ok: false, error: "GOAL_NOT_FOUND" };
            if (goal.state.run.id !== input.runId) return { ok: false, error: "RUN_NOT_FOUND" };
            if ((goal.state.commitRevision ?? 0) !== input.commitRevision) {
                return { ok: false, error: "STALE_REVISION" };
            }
            if (goal.state.run.status !== "failed") return { ok: false, error: "RUN_NOT_RESUMABLE" };
            const retried = await project.retryFailedRun({
                goalId,
                runId: input.runId,
                commitRevision: input.commitRevision,
                inputId: input.inputId,
            }).catch(() => ({
                ok: false as const,
                error: isShuttingDown() ? "session_unavailable" : "RUN_CONTROL_UNAVAILABLE",
            }));
            const committed = await readRetryReceipt(goalId, input);
            if (committed?.kind === "existing") {
                return { ok: true, existing: !retried.ok, receipt: committed.receipt };
            }
            if (committed?.kind === "conflict") return { ok: false, error: "INPUT_CONFLICT" };
            return { ok: false, error: retried.ok ? "input_admission_failed" : resumeRejection(retried.error) };
        }

        if (input.kind === "resume") {
            const recorded = await readResumeReceipt(goalId, input);
            if (recorded?.kind === "conflict") return { ok: false, error: "INPUT_CONFLICT" };
            if (recorded?.kind === "existing") return { ok: true, existing: true, receipt: recorded.receipt };
            const goal = await goals.restore(goalId);
            if (goal === undefined) return { ok: false, error: "GOAL_NOT_FOUND" };
            if (goal.state.run.id !== input.runId) return { ok: false, error: "RUN_NOT_FOUND" };
            if ((goal.state.commitRevision ?? 0) !== input.commitRevision) {
                return { ok: false, error: "STALE_REVISION" };
            }
            if (input.content !== undefined) {
                if (goal.state.run.status === "waiting"
                    && (goal.state.run.pendingInteraction !== undefined || goal.state.run.pendingAction !== undefined)) {
                    return { ok: false, error: "INTERACTION_REQUIRED" };
                }
                if (input.content.trim().length === 0) return { ok: false, error: "INVALID_INPUT" };
                if (goal.state.run.status !== "waiting") return { ok: false, error: "RUN_NOT_RESUMABLE" };
                const resumed = await project.resumeBlocked({
                    goalId,
                    runId: input.runId,
                    commitRevision: input.commitRevision,
                    inputId: input.inputId,
                    content: input.content,
                }).catch(() => ({
                    ok: false as const,
                    error: isShuttingDown() ? "session_unavailable" : "RUN_CONTROL_UNAVAILABLE",
                }));
                const committed = await readResumeReceipt(goalId, input);
                if (committed?.kind === "existing") {
                    return { ok: true, existing: !resumed.ok, receipt: committed.receipt };
                }
                if (committed?.kind === "conflict") return { ok: false, error: "INPUT_CONFLICT" };
                return { ok: false, error: resumed.ok ? "input_admission_failed" : resumeRejection(resumed.error) };
            }
            if (!triggers.startBlocked(goalId) && triggers.workerRecovery(goalId)?.status !== "pending") {
                const replay = existingMessageReceipt(goalId, input);
                if (replay) return replay;
                if (triggers.read(input.inputId) !== undefined) return { ok: false, error: "INPUT_CONFLICT" };
                return {
                    ok: false,
                    error: goal.state.run.status === "waiting" ? "RUN_NOT_RESUMABLE" : "RUN_CONTROL_UNAVAILABLE",
                };
            }
            try {
                await project.resume({
                    goalId,
                    runId: input.runId,
                    commitRevision: input.commitRevision,
                    inputId: input.inputId,
                    acknowledgeUnknownEffects: input.acknowledgeUnknownEffects === true,
                });
            } catch (error) {
                // 同身份并发可能在第一次查收据后由另一个调用完成。必须先复核冻结参数，不能把重复上报成冲突。
                const replay = existingMessageReceipt(goalId, input);
                if (replay) return replay;
                if (isTriggerIdentityConflict(error) || triggers.read(input.inputId) !== undefined) return { ok: false, error: "INPUT_CONFLICT" };
                return { ok: false, error: isShuttingDown() ? "session_unavailable" : "RUN_CONTROL_UNAVAILABLE" };
            }
            const saved = triggers.read(input.inputId);
            if (saved === undefined) return { ok: false, error: "input_admission_failed" };
            const current = await goals.restore(goalId);
            return { ok: true, existing: false, receipt: toReceipt(saved, triggers, goalId, kind,
                requiredTriggerSequence(triggers, input.inputId), admittedAtRevision, input.runId, current?.state.run.id) };
        }

        if (input.kind === "spec") {
            const goal = await goals.restore(goalId);
            if (goal === undefined) return { ok: false, error: "GOAL_NOT_FOUND" };
            if (goal.state.modelSelection === undefined || !await workingModelAvailable(goal.state.modelSelection)) {
                return { ok: false, error: "model_selection_required" };
            }
            if (input.content.trim().length === 0) return { ok: false, error: "INVALID_INPUT" };
            if (dependencies.desktopMessageQueue && findSessionInputRecord(goal, input.inputId) !== undefined) {
                return { ok: false, error: "INPUT_CONFLICT" };
            }
            if (continuationState(goal).reason === "queue_pending") return { ok: false, error: "QUEUE_PAUSED" };
            if (!continuationState(goal).available || isArchitectureProposalActive(goal.state.run)) {
                return { ok: false, error: "SPEC_UNAVAILABLE" };
            }
            if (dependencies.assertSpecWritingAvailable === undefined) {
                return { ok: false, error: "SPEC_CHECKER_UNAVAILABLE" };
            }
            try {
                await dependencies.assertSpecWritingAvailable();
            } catch {
                return { ok: false, error: "SPEC_CHECKER_UNAVAILABLE" };
            }
            const runId = goal.state.run.id;
            const replyTo = latestTerminalResponse(goalId, runId);
            if (replyTo === undefined) return { ok: false, error: "SPEC_UNAVAILABLE" };
            const trigger: Trigger = {
                id: input.inputId,
                name: "Start spec writing",
                type: "instruction",
                source: browserActor,
                target: "supervisor",
                goalId,
                replyTo,
                payload: {
                    action: "continue",
                    runId,
                    content: input.content,
                    purpose: "spec",
                },
                sentAt: triggerSentAt(triggers, input.inputId),
            };
            let result;
            try {
                result = await scheduler.handleContinueTrigger(trigger, { ...browserPrincipal, goalIds: [goalId] });
            } catch (error) {
                if (isTriggerIdentityConflict(error)) return { ok: false, error: "INPUT_CONFLICT" };
                return { ok: false, error: isShuttingDown() ? "session_unavailable" : "SPEC_UNAVAILABLE" };
            }
            if (result.kind === "rejected") {
                if (result.code === "QUEUE_PAUSED") return { ok: false, error: "QUEUE_PAUSED" };
                return { ok: false, error: result.code === "INVALID_GOAL_INPUT" ? "INVALID_INPUT" : "SPEC_UNAVAILABLE" };
            }
            const saved = triggers.read(input.inputId);
            if (saved === undefined) return { ok: false, error: "input_admission_failed" };
            return {
                ok: true,
                existing: false,
                receipt: toReceipt(saved, triggers, goalId, "spec",
                    requiredTriggerSequence(triggers, input.inputId), 0, runId, result.runId),
            };
        }

        if (input.kind === "message") {
            const goal = await goals.restore(goalId);
            if (goal === undefined) return { ok: false, error: "GOAL_NOT_FOUND" };
            if (goal.state.modelSelection === undefined || !await workingModelAvailable(goal.state.modelSelection)) {
                return { ok: false, error: "model_selection_required" };
            }
            if (input.content.trim().length === 0) return { ok: false, error: "INVALID_INPUT" };
            if (dependencies.desktopMessageQueue && findSessionInputRecord(goal, input.inputId) !== undefined) {
                return { ok: false, error: "INPUT_CONFLICT" };
            }
            if (continuationState(goal).reason === "queue_pending") return { ok: false, error: "QUEUE_PAUSED" };
            if (!continuationState(goal).available) return { ok: false, error: "CONTINUATION_UNAVAILABLE" };
            if (goal.state.run.id !== input.runId) return { ok: false, error: "RUN_NOT_FOUND" };
            if (input.reasoningEffort !== undefined && !supportsReasoningEffort(goal.state.modelSelection, input.reasoningEffort)) {
                return { ok: false, error: "reasoning_effort_unsupported" };
            }
            const replyTo = latestTerminalResponse(goalId, input.runId);
            if (replyTo === undefined) return { ok: false, error: "CONTINUATION_UNAVAILABLE" };
            const proposalMode = isArchitectureProposalActive(goal.state.run);
            const implementation = input.textAttachments?.some(attachment => attachment.kind === "architecture-implementation") ?? false;
            const proposal = !implementation && (proposalMode
                || (input.textAttachments?.some(attachment => attachment.kind === "architecture" && attachment.propose === true) ?? false));
            if (proposal && (!hasArchitectureProposalAuthorization(goal)
                || !["read_architecture", "propose_architecture"].every(id => root.toolRegistry.get(id)?.definition.isReadOnly))) {
                return { ok: false, error: "ATTACHMENT_UNAVAILABLE" };
            }
            if ((implementation && !proposalMode)
                || (proposal && (input.skillSelection !== undefined || input.textAttachments?.some(attachment => attachment.kind !== "architecture")))) {
                return { ok: false, error: "ATTACHMENT_INVALID" };
            }
            const attachmentDigest = textAttachmentsDigest(input.textAttachments);
            const attachmentScope = attachmentDigest === undefined ? undefined : project.createReadApiDependencies();
            const attachments = await resolveTextAttachments(input.textAttachments, attachmentScope === undefined ? undefined : {
                goalId, resolveRoot: attachmentScope.goalFileRoot, projectDataDirectory: attachmentScope.workspaceDataDirectory,
                readProposal: (runId, sequence) => readPublishedArchitectureProposal(
                    attachmentScope.workspaceGoalStore, attachmentScope.workspaceTrajectoryStore, goalId, runId, sequence),
            });
            if (!attachments.ok) return attachments;
            const trigger: Trigger = {
                id: input.inputId,
                name: "Continue goal",
                type: "instruction",
                source: browserActor,
                target: "supervisor",
                goalId,
                replyTo,
                payload: {
                    action: "continue",
                    runId: input.runId,
                    content: input.content,
                    ...(proposal ? { purpose: "architecture-proposal" as const } : {}),
                    ...(attachments.attachments === undefined ? {} : { textAttachments: attachments.attachments }),
                    ...(attachmentDigest === undefined ? {} : { textAttachmentsDigest: attachmentDigest }),
                    ...(input.reasoningEffort === undefined ? {} : { reasoningEffort: input.reasoningEffort }),
                    ...(input.skillSelection === undefined ? {} : { skillSelection: input.skillSelection }),
                },
                sentAt: triggerSentAt(triggers, input.inputId),
            };
            let result;
            try {
                result = await scheduler.handleContinueTrigger(trigger, { ...browserPrincipal, goalIds: [goalId] });
            } catch (error) {
                if (isTriggerIdentityConflict(error)) return { ok: false, error: "INPUT_CONFLICT" };
                return { ok: false, error: isShuttingDown() ? "session_unavailable" : "CONTINUATION_UNAVAILABLE" };
            }
            if (result.kind === "rejected") {
                if (result.code === "QUEUE_PAUSED") return { ok: false, error: "QUEUE_PAUSED" };
                if (result.code === "ATTACHMENT_STALE" || result.code === "ATTACHMENT_UNAVAILABLE") return { ok: false, error: result.code };
                return { ok: false, error: result.code === "INVALID_GOAL_INPUT" ? "INVALID_INPUT" : "CONTINUATION_UNAVAILABLE" };
            }
            const saved = triggers.read(input.inputId);
            if (saved === undefined) return { ok: false, error: "input_admission_failed" };
            return { ok: true, existing: false, receipt: toReceipt(saved, triggers, goalId, "message",
                requiredTriggerSequence(triggers, input.inputId), 0, input.runId, result.runId) };
        }

        if (input.kind === "steer") {
            return submitSteer(goalId, input);
        }

        if (input.kind === "compact") {
            if (isShuttingDown()) return { ok: false, error: "session_unavailable" };
            const goal = await goals.restore(goalId);
            if (goal === undefined) return { ok: false, error: "GOAL_NOT_FOUND" };
            if (executionState(goalId) === "active") return { ok: false, error: "BUSY" };
            if (goal.state.modelSelection !== undefined) {
                try {
                    await root.alignModelBinding(goal.state.modelSelection);
                } catch {
                    return { ok: false, error: "CONTEXT_COMPACTION_UNAVAILABLE" };
                }
            }
            try {
                const result = await root.sessions.sendSessionInput(goalId, {
                    kind: "compact",
                    inputId: input.inputId,
                    runId: input.runId,
                });
                return result.ok
                    ? { ok: true, existing: result.existing, receipt: projectSessionInputReceipt(result.receipt) }
                    : { ok: false, error: result.code };
            } catch {
                return { ok: false, error: isShuttingDown() ? "session_unavailable" : "input_admission_failed" };
            }
        }

        return { ok: false, error: "RUN_CONTROL_UNAVAILABLE" };
    }

    async function submitSteer(
        goalId: string,
        input: Extract<BrowserSessionInputCommand, { readonly kind: "steer" }>,
    ): Promise<BrowserSessionInputResult> {
        if (input.content.trim().length === 0) return { ok: false, error: "INVALID_INPUT" };
        if (input.content.length > 64_000) return { ok: false, error: "TEXT_TOO_LARGE" };
        const goal = await goals.restore(goalId);
        if (goal === undefined) return { ok: false, error: "GOAL_NOT_FOUND" };
        if (goal.state.run.id !== input.runId) return { ok: false, error: "RUN_NOT_FOUND" };
        if (goal.state.run.status !== "running") return { ok: false, error: "RUN_NOT_RUNNING" };
        const result = await scheduler.steerGoalRun(goalId, input.runId, input.inputId, input.content);
        if (!result.ok) return { ok: false, error: result.error };
        const queried = await root.sessions.querySessionInput(goalId, input.inputId);
        if (queried.ok && queried.found) {
            return { ok: true, existing: result.existing, receipt: projectSessionInputReceipt(queried.receipt) };
        }
        return { ok: false, error: "input_admission_failed" };
    }

    function existingMessageReceipt(goalId: string, input: BrowserSessionInputCommand): BrowserSessionInputResult | undefined {
        if (input.kind === "resume" && input.content === undefined) {
            const saved = triggers.read(input.inputId);
            if (saved?.type === "instruction" && saved.payload.action === "resume" && triggers.startRetryRevision(saved.id) === input.commitRevision
                && "goalId" in saved && saved.goalId === goalId && saved.payload.runId === input.runId
                && saved.payload.acknowledgeUnknownEffects === (input.acknowledgeUnknownEffects === true)) {
                return { ok: true, existing: true, receipt: toReceipt(saved, triggers, goalId, "resume", requiredTriggerSequence(triggers, saved.id),
                    input.commitRevision, input.runId, input.runId) };
            }
        }
        if (input.kind !== "message" && input.kind !== "spec") return undefined;
        if (input.kind === "message" && input.delivery === "queue") return undefined;
        const stored = triggers.read(input.inputId);
        if (input.kind === "spec") {
            if (stored === undefined || stored.type !== "instruction" || stored.payload.action !== "continue"
                || !("goalId" in stored) || stored.goalId !== goalId
                || stored.payload.purpose !== "spec" || stored.payload.content !== input.content) {
                return undefined;
            }
            const appliedRunId = triggers.continuationForTrigger(stored.id)?.appliedRunId;
            return {
                ok: true,
                existing: true,
                receipt: toReceipt(stored, triggers, goalId, "spec", requiredTriggerSequence(triggers, stored.id), 0,
                    stored.payload.runId, appliedRunId),
            };
        }
        if (stored === undefined || stored.type !== "instruction" || stored.payload.action !== "continue"
            || !("goalId" in stored) || stored.goalId !== goalId
            || stored.payload.purpose === "spec" || stored.payload.runId !== input.runId || stored.payload.content !== input.content
            || stored.payload.reasoningEffort !== input.reasoningEffort
            || stored.payload.textAttachmentsDigest !== textAttachmentsDigest(input.textAttachments)
            || (stored.payload.skillSelection === null) !== (input.skillSelection === null)
            || stored.payload.skillSelection?.id !== input.skillSelection?.id || stored.payload.skillSelection?.version !== input.skillSelection?.version) {
            return undefined;
        }
        const appliedRunId = triggers.continuationForTrigger(stored.id)?.appliedRunId;
        if (!appliedRunId && triggers.routeStatus(stored.id) === "routed"
            && input.textAttachments?.some(attachment => attachment.kind === "architecture-implementation")) {
            return { ok: false, error: "ATTACHMENT_STALE" };
        }
        return {
            ok: true,
            existing: true,
            receipt: toReceipt(stored, triggers, goalId, "message", requiredTriggerSequence(triggers, stored.id), 0,
                input.runId, appliedRunId),
        };
    }

    function latestTerminalResponse(goalId: string, runId: string): string | undefined {
        const candidates = triggers.listGoalTriggers(goalId).filter((trigger) => trigger.type === "response"
            && "runId" in trigger.payload && trigger.payload.runId === runId
            && (trigger.payload.action === "completed" || trigger.payload.action === "failed" || trigger.payload.action === "cancelled")
            && triggers.routeStatus(trigger.id) === "routed");
        return candidates.at(-1)?.id;
    }

    // 摘要只包含公开的创建命令。之后移除提供商或更改当前模型，不能改变已受理的收据。
    function createKey(command: BrowserCreateSessionCommand): string {
        const attachmentDigest = textAttachmentsDigest(command.textAttachments);
        return createHash("sha256").update(canonicalJson({ goalId: command.goalId, intent: command.intent,
            ...(command.goalMode === "supergoal" ? { goalMode: command.goalMode } : {}),
            modelId: command.modelId ?? null, name: command.name ?? null, reasoningEffort: command.reasoningEffort ?? null,
            skillSelection: command.skillSelection ?? null,
            ...(attachmentDigest === undefined ? {} : { textAttachments: attachmentDigest }),
        })).digest("hex");
    }
    async function previousCreate(command: BrowserCreateSessionCommand): Promise<BrowserCreateSessionResult | undefined> {
        const saved = triggers.read(command.inputId);
        if (!saved) return undefined;
        if (triggers.goalOrigin(command.inputId) !== "web-manual" || triggers.manualRequestKey(command.inputId) !== createKey(command)) {
            return { ok: false, error: "input_conflict" };
        }
        const original = triggers.frozenGoal(command.inputId);
        if (original === undefined || original.id !== command.goalId) return { ok: false, error: "input_conflict" };
        if (triggers.routeStatus(command.inputId) === "unrouted") {
            try { await project.finishManualPublication(command.inputId, command.goalId); }
            catch { return { ok: false, error: "create_failed" }; }
        }
        if (triggers.queuedGoalForTrigger(command.inputId) !== command.goalId) {
            return { ok: false, error: triggers.routeStatus(command.inputId) === "routed" ? "goal_id_conflict" : "create_failed" };
        }
        return { ok: true, existing: true, goalId: original.id, runId: original.state.run.id,
            receipt: toReceipt(saved, triggers, original.id, "message", requiredTriggerSequence(triggers, command.inputId), 0,
                original.state.run.id, original.state.run.id) };
    }

    return {
        create: async (command: BrowserCreateSessionCommand): Promise<BrowserCreateSessionResult> => {
            if (isShuttingDown()) return { ok: false, error: "service_shutting_down" };
            const previous = await previousCreate(command);
            if (previous) return previous;
            if (command.skillSelection != null && !await availableSkill(command.skillSelection)) return { ok: false, error: "skill_unavailable" };
            if (command.name !== undefined && command.modelId === undefined) {
                return { ok: false, error: "model_not_selectable" };
            }
            // 创建不要求工作模型：只有请求点名模型时才解析连接与模型目录，解析失败按拒绝处理。
            // 省略 `modelId` 时先建成没有选型的 Goal，首次发送前再由选模命令补上。
            let selected: GoalModelSelection | undefined;
            if (command.modelId !== undefined) {
                const resolved = await dependencies.resolveModelSelection(command);
                if (!resolved.ok) return { ok: false, error: resolved.error };
                selected = resolved.selection;
            }
            if (command.reasoningEffort !== undefined
                && (selected === undefined || !supportsReasoningEffort(selected, command.reasoningEffort))) {
                return { ok: false, error: "reasoning_effort_unsupported" };
            }
            const modelSelection = selected === undefined
                ? undefined
                : command.reasoningEffort === undefined
                    ? selected
                    : { ...selected, reasoningEffort: command.reasoningEffort };
            const attachments = await resolveTextAttachments(command.textAttachments);
            if (!attachments.ok) return attachments;
            try {
                const goal = await project.createGoal({
                    goalId: command.goalId,
                    requestKey: createKey(command),
                    inputId: command.inputId,
                    intent: command.intent,
                    ...(command.goalMode === "supergoal" ? { goalMode: command.goalMode } : {}),
                    ...(attachments.attachments === undefined ? {} : { textAttachments: attachments.attachments }),
                    ...(command.skillSelection === undefined ? {} : { skillSelection: command.skillSelection }),
                    ...(modelSelection === undefined ? {} : { modelSelection }),
                });
                const saved = triggers.read(command.inputId);
                if (saved === undefined) return { ok: false, error: "create_failed" };
                return {
                    ok: true,
                    existing: false,
                    goalId: goal.id,
                    runId: goal.state.run.id,
                    receipt: toReceipt(saved, triggers, goal.id, "message",
                        requiredTriggerSequence(triggers, command.inputId), 0, goal.state.run.id, goal.state.run.id),
                };
            } catch (error) {
                const replay = await previousCreate(command);
                if (replay) return replay;
                if (isTriggerIdentityConflict(error)) return { ok: false, error: "input_conflict" };
                if (error instanceof WorkerExecutionUnavailableError) {
                    reportExecutionUnavailable(error);
                    return { ok: false, error: "execution_unavailable" };
                }
                if (isShuttingDown()) return { ok: false, error: "service_shutting_down" };
                if (error instanceof Error && error.message.includes("Input ID already exists")) {
                    return { ok: false, error: "input_conflict" };
                }
                if (error instanceof Error && error.message.includes("Goal ID conflicts")) {
                    return { ok: false, error: "goal_id_conflict" };
                }
                return { ok: false, error: "create_failed" };
            }
        },
        submit,
        readInput: async (goalId: string, inputId: string): Promise<BrowserSessionInputQueryResult> => {
            const result = await project.readInput(goalId, inputId);
            if (!result.ok || !result.found) return result;
            return { ok: true, found: true, receipt: projectSessionInputReceipt(result.receipt) };
        },
        readState: async (goalId) => (await readSnapshot(goalId))?.session,
        readControlSnapshot: readSnapshot,
        openEvents: async (goalId: string, signal?: AbortSignal): Promise<BrowserSessionEventsResult> => {
            let subscription: ProjectGoalSubscription | undefined;
            try {
                subscription = await project.subscribeGoal(goalId);
            } catch {
                return { ok: false, error: "goal_unreadable" };
            }
            if (subscription === undefined) return { ok: false, error: "goal_not_found" };
            let initial: BrowserControlSnapshot | undefined;
            try {
                initial = await readSnapshot(goalId);
            } catch {
                subscription.close();
                return { ok: false, error: "goal_unreadable" };
            }
            if (initial === undefined) {
                subscription.close();
                return { ok: false, error: "goal_not_found" };
            }
            const events = new LiveEventQueue();
            const lifetime = new AbortController();
            const pending: Extract<BrowserGoalEvent, { type: "activity" }>[] = [];
            let currentRunId = initial.session.runId;
            let previousSnapshot = initial;
            let closed = false;
            function close(): void {
                if (closed) return;
                closed = true;
                events.close();
                lifetime.abort();
                subscription?.close();
                signal?.removeEventListener("abort", close);
            }
            const push = (event: BrowserGoalEvent): void => {
                if (closed) return;
                if (!events.push(event)) close();
            };
            const syncFromSnapshot = async (): Promise<void> => {
                let current: BrowserControlSnapshot | undefined;
                try {
                    current = await readSnapshot(goalId);
                } catch {
                    push({ type: "stream_fault", goalId, code: "read_failed", resync: ["session"] });
                    return;
                }
                if (current === undefined) {
                    push({ type: "stream_fault", goalId, code: "read_failed", resync: ["session"] });
                    return;
                }
                if (JSON.stringify(current) === JSON.stringify(previousSnapshot)) return;
                const changed: BrowserControlScope[] = current.session.commitRevision === previousSnapshot.session.commitRevision
                    ? [] : ["session", "activity", "trajectory", "metrics"];
                const waitingChanged = current.session.runStatus === "waiting" && (
                    current.session.waitingFor !== previousSnapshot.session.waitingFor
                    || (current.session.interruption?.status === "requested") !== (previousSnapshot.session.interruption?.status === "requested")
                    || (current.goal.pendingAction?.status === "approved") !== (previousSnapshot.goal.pendingAction?.status === "approved")
                );
                if (current.session.runId !== previousSnapshot.session.runId
                    || current.session.runStatus !== previousSnapshot.session.runStatus
                    || current.goal.execution?.state !== previousSnapshot.goal.execution?.state
                    || waitingChanged) {
                    changed.push("goals");
                }
                if (changed.length > 0) {
                    push({
                        type: "state_committed",
                        goalId,
                        runId: current.session.runId,
                        commitRevision: current.session.commitRevision,
                        changed,
                    });
                }
                push({ type: "state_sync", goalId, state: current.session, snapshot: current });
                previousSnapshot = current;
                if (currentRunId === current.session.runId) return;
                currentRunId = current.session.runId;
                for (const activity of pending.splice(0)) {
                    if (activity.runId === currentRunId) push(activity);
                }
            };
            const onWorkerEvent = (event: BrowserGoalEvent): void => {
                if (event.goalId !== goalId) return;
                if (event.type === "stream_fault") {
                    if (event.code === "backpressure") {
                        push(event);
                        close();
                    }
                    return;
                }
                if (event.type !== "activity") return;
                if (event.runId === currentRunId) {
                    push(event);
                } else if (pending.length < MAX_UNSYNCED_ACTIVITY_EVENTS) {
                    pending.push(event);
                } else {
                    push({ type: "stream_fault", goalId, code: "backpressure", resync: ["session"] });
                    close();
                }
            };
            const onProjectEvent = async (event: ProjectGoalEvent): Promise<void> => {
                switch (event.type) {
                    case "state_sync":
                        await syncFromSnapshot();
                        return;
                    case "worker":
                        onWorkerEvent(event.event);
                        return;
                    case "committed_answer":
                        push({
                            type: "message_committed",
                            goalId,
                            runId: event.push.runId,
                            message: event.push.message,
                        });
                        return;
                    case "session":
                        if (event.event.type !== "generation_event" && event.event.type !== "tool_activity") {
                            await syncFromSnapshot();
                        }
                        return;
                    case "stream_fault":
                        push({
                            type: "stream_fault",
                            goalId,
                            code: event.code,
                            resync: event.resync as readonly BrowserControlScope[],
                        });
                        if (event.code === "backpressure") close();
                        return;
                    case "closed":
                        push({ type: "closed", goalId, reason: event.reason });
                        close();
                        return;
                }
            };
            if (signal?.aborted === true) close();
            else signal?.addEventListener("abort", close, { once: true });
            push({ type: "state_sync", goalId, state: initial.session, snapshot: initial });
            void (async () => {
                try {
                    for await (const event of subscription.events) {
                        if (lifetime.signal.aborted) return;
                        await onProjectEvent(event);
                    }
                } finally {
                    if (!closed) close();
                }
            })();
            const feed: BrowserGoalLiveFeed = { events, close };
            return { ok: true, feed };
        },
        listMessages: async (goalId: string, query: SessionMessageQuery) => {
            const goal = await goals.restore(goalId);
            if (goal === undefined) return { ok: false, error: "goal_not_found" };
            const result = queryGoalMessages(goal.state.messages, query);
            if (!result.ok) return { ok: false, error: "message_range_invalid" };
            return {
                ok: true,
                messages: result.messages.map((message) => {
                    const { purpose, ...entry } = message;
                    return { ...entry, ...(purpose === undefined ? {} : { purpose }) };
                }),
                ...(result.nextAfterMessageId === undefined ? {} : { nextAfterMessageId: result.nextAfterMessageId }),
                ...(result.throughMessageId === undefined ? {} : { throughMessageId: result.throughMessageId }),
                total: result.total,
            };
        },
        readMessage: async (goalId: string, messageId: string, offset?: number) => {
            const goal = await goals.restore(goalId);
            if (goal === undefined) return { ok: false, error: "goal_not_found" };
            const result = readGoalMessageBody(goal.state.messages, messageId, offset);
            if (!result.ok) return { ok: false, error: "message_not_found" };
            const { purpose, ...entry } = result.entry;
            return { ok: true, message: { ...entry, ...(purpose === undefined ? {} : { purpose }) },
                ...(result.nextOffset === undefined ? {} : { nextOffset: result.nextOffset }) };
        },
    };
}

function isTriggerIdentityConflict(error: unknown): boolean {
    return error instanceof Error && error.message === "Trigger identity conflict";
}

/**
 * 把 Worker Runtime 的恢复拒绝码映射为稳定的 wire 错误码。
 *
 * @remarks
 * 只有调用方需要区分的等待冲突与修订冲突原样透传；其余底层拒绝收敛为
 * `RUN_CONTROL_UNAVAILABLE`，不把内部错误文本暴露给客户端。
 */
function resumeRejection(code: string): BrowserSessionInputErrorCode {
    switch (code) {
        case "session_unavailable":
        case "STALE_REVISION":
        case "INTERACTION_REQUIRED":
        case "RUN_NOT_RESUMABLE":
        case "RUN_NOT_FOUND":
        case "RUN_NOT_RUNNING":
        case "INPUT_CONFLICT":
        case "GOAL_NOT_FOUND":
        case "INVALID_INPUT":
            return code;
        default:
            return "RUN_CONTROL_UNAVAILABLE";
    }
}

/**
 * 记录本机执行通道不可用的分类诊断。
 *
 * @remarks
 * 只输出失败类别与有界错误文本；不输出堆栈，也不把内部路径返回浏览器。诊断写入失败
 * 不改变创建结果。
 */
function reportExecutionUnavailable(error: WorkerExecutionUnavailableError): void {
    try {
        process.stderr.write(`[lazygoal] Goal creation could not reach local execution (${error.kind}): ${error.message}\n`);
    } catch {
        // Diagnostic output must not change the creation result.
    }
}

function requiredTriggerSequence(triggers: TriggerStore, triggerId: string): number {
    const sequence = triggers.sequence(triggerId);
    if (sequence === undefined) throw new Error("Trigger sequence is unavailable");
    return sequence;
}

interface TriggerBrowserSessionPortDependencies {
    readonly externalId: string;
    readonly root: RuntimeComposition;
    readonly triggers: TriggerStore;
    readonly scheduler: WorkerScheduler;
    readonly goals: JsonFileGoalStore;
    /** 与本地宿主共享的 Goal 创建与人工回复入口。 */
    readonly project: ProjectInstance;
    /** 启动 Spec Run 前确认当前宿主校验器可用；省略时拒绝 spec 输入。 */
    readonly assertSpecWritingAvailable?: (() => Promise<void>) | undefined;
    /** Desktop 接受显式排队消息及队列管理，续接需遵守同一队列顺序。 */
    readonly desktopMessageQueue?: boolean;
    readonly resolveModelSelection: (command: BrowserCreateSessionCommand) => Promise<
        | { readonly ok: true; readonly selection: GoalModelSelection }
        | { readonly ok: false; readonly error: "model_not_selectable" | "model_catalog_unavailable" }
    >;
}

function toGoalUserAction(
    response: BrowserSessionInteractionResponse,
    requestId: string,
    approvalInputId: string,
): GoalUserAction {
    switch (response.kind) {
        case "answer_ask_user": return { kind: "answer_ask_user", requestId, answers: response.answers };
        case "reply_to_question": return { kind: "reply_to_question", requestId, content: response.content };
        case "skip_question": return { kind: "skip_question", requestId };
        case "approve_action": return {
            kind: "approve_action", actionId: response.actionId,
            ...(response.scope === undefined ? {} : { scope: response.scope }), approvalInputId,
        };
        case "approve_action_revision": return {
            kind: "approve_action_revision", actionId: response.actionId,
            input: response.input as JsonValue, reviewRef: response.reviewRef,
            ...(response.scope === undefined ? {} : { scope: response.scope }), approvalInputId,
        };
        case "reject_action": return { kind: "reject_action", actionId: response.actionId, reason: response.reason };
        case "retry_unknown_action": return {
            kind: "retry_unknown_action", actionId: response.actionId, recoveryRef: response.recoveryRef,
        };
        case "decline_unknown_action_retry": return {
            kind: "decline_unknown_action_retry", actionId: response.actionId,
            recoveryRef: response.recoveryRef, reason: response.reason,
        };
    }
}



function triggerSentAt(triggers: TriggerStore, triggerId: string): string {
    return triggers.read(triggerId)?.sentAt ?? new Date().toISOString();
}

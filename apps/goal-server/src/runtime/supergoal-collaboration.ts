import { createHash } from "node:crypto";
import type { Goal, SuperGoalResult } from "../../../../packages/runtime/src/domain";
import type { Trigger } from "../../../../packages/runtime/src/trigger";
import type { JsonFileGoalStore } from "../../../../packages/storage/src/goal-store";
import type { SupervisorOwnership } from "../../../../packages/storage/src/supervisor-ownership";
import { receiveAuthorizedTrigger } from "../../../../packages/storage/src/trigger-ingress";
import { publishTriggerGoal } from "../../../../packages/storage/src/trigger-goal-publication";
import type { TriggerStore } from "../../../../packages/storage/src/trigger-store";

type Delegation = NonNullable<Goal["state"]["supergoalDelegation"]>;

function identity(parentGoalId: string, delegation: Delegation) {
    const key = createHash("sha256").update(JSON.stringify([parentGoalId, delegation.runId, delegation.actionId])).digest("hex");
    return { requestId: `collaboration-request-${key}`, resultId: `collaboration-result-${key}`,
        childGoalId: `worker-goal-${key}`, workId: `collaboration-work-${key}` };
}

/**
 * 项目宿主的唯一父子路由：以父快照、现有 Work 队列和已提交子响应为权威。
 * @example
 * await processSuperGoalCollaborations({ owner, triggers, goals, createChild, commitResult });
 */
export async function processSuperGoalCollaborations(options: {
    readonly owner: SupervisorOwnership;
    readonly triggers: TriggerStore;
    readonly goals: JsonFileGoalStore;
    readonly createChild: (parent: Goal, id: string, task: string, workId: string) => Promise<Goal>;
    readonly commitResult: (parent: Goal, result: SuperGoalResult) => Promise<string>;
}, candidates?: readonly string[]): Promise<void> {
    const { owner, triggers, goals } = options;
    // 启动扫描后，普通派发周期只读取新结算的父级及尚未消费的协作事件。
    const parentIds = candidates === undefined
        ? triggers.goalQueueRecords().filter(record => record.status === "terminal").map(record => record.goalId)
        : new Set([...candidates, ...triggers.unroutedTriggers().flatMap(trigger =>
            trigger.type === "collaboration" && trigger.source.role === "supervisor" ? [trigger.goalId] : [])]);
    for (const parentId of parentIds) {
        if (triggers.queueRecord(parentId)?.status !== "terminal") continue;
        const parent = await goals.restore(parentId).catch(() => undefined);
        if (parent?.definition.supergoal === undefined || parent.state.supergoalDelegation === undefined) continue;
        const delegation = parent.state.supergoalDelegation;
        const ids = identity(parent.id, delegation);
        if (triggers.routeStatus(ids.resultId) === "routed") continue;
        const resumed = parent.state.run.supergoalResult;
        if (resumed?.id === ids.resultId) {
            triggers.completeSuperGoalContinuation(parent.id, delegation.runId, ids.resultId, parent.state.run.id);
            continue;
        }
        if (parent.state.run.id !== delegation.runId || parent.state.run.status !== "completed") continue;

        if (triggers.read(ids.requestId) === undefined) {
            receiveAuthorizedTrigger(triggers, {
                id: ids.requestId, name: "SuperGoal delegation", type: "collaboration",
                source: { role: "supervisor" }, target: "supervisor", goalId: parent.id,
                sentAt: new Date().toISOString(),
                payload: { action: "requested", parentRunId: delegation.runId, childGoalId: ids.childGoalId },
            }, { role: "supervisor", mayCreateGoal: false, goalIds: [parent.id] });
        }

        if (triggers.read(ids.resultId) === undefined) {
            let invalidWorkspace = false;
            if (triggers.queuedGoalForTrigger(ids.workId) === undefined) {
                if (triggers.read(ids.workId) === undefined) {
                    receiveAuthorizedTrigger(triggers, {
                        id: ids.workId, name: "Delegated task", type: "work",
                        source: { role: "supervisor" }, target: "supervisor", sentAt: new Date().toISOString(),
                        payload: { action: "submitted", material: { kind: "text", text: delegation.task }, delegationId: ids.requestId },
                    }, { role: "supervisor", mayCreateGoal: true, goalIds: [] });
                }
                const work = triggers.read(ids.workId);
                if (work?.type !== "work" || work.source.role !== "supervisor"
                    || work.payload.delegationId !== ids.requestId || work.payload.material.text !== delegation.task) {
                    throw new Error("SuperGoal work identity conflict");
                }
                if (triggers.routeStatus(ids.workId) === "routed") {
                    invalidWorkspace = true;
                } else {
                    triggers.reserveGoal(ids.workId, ids.childGoalId);
                    if (triggers.frozenGoal(ids.workId) === undefined) {
                        try {
                            const child = await options.createChild(parent, ids.childGoalId, delegation.task, ids.workId);
                            triggers.freezeGoal(ids.workId, child);
                        } catch (error) {
                            if (!(error instanceof SuperGoalWorkspaceUnavailableError)) throw error;
                            invalidWorkspace = true;
                            triggers.markRouted(ids.workId);
                        }
                    }
                    if (!invalidWorkspace) {
                        const published = await publishTriggerGoal(owner, triggers, goals, ids.workId);
                        invalidWorkspace = published.kind === "rejected";
                    }
                }
            }
            if (triggers.routeStatus(ids.requestId) !== "routed") triggers.markRouted(ids.requestId);
            if (invalidWorkspace) {
                writeResult(triggers, parent.id, ids, {
                    action: "result", status: "dispatch_failed",
                    answer: "Could not allocate an isolated worker workspace. The project needs a clean Git root with a committed branch.",
                });
            } else {
                const childQueue = triggers.queueRecord(ids.childGoalId);
                if (childQueue?.status !== "terminal") continue;
                const child = await goals.restore(ids.childGoalId);
                if (child?.definition.parentGoalId !== parent.id || childQueue.triggerId !== ids.workId
                    || childQueue.workerId === undefined || childQueue.generation === undefined) continue;
                const response = triggers.listGoalTriggers(child.id).find(event =>
                    event.type === "response" && (event.payload.action === "completed" || event.payload.action === "failed"
                        || event.payload.action === "cancelled") && event.payload.runId === child.state.run.id
                    && event.payload.action === child.state.run.status && event.replyTo === ids.workId
                    && event.source.role === "worker" && event.source.workerId === childQueue.workerId
                    && event.source.generation === childQueue.generation);
                if (response?.type !== "response" || response.payload.action !== "completed"
                    && response.payload.action !== "failed" && response.payload.action !== "cancelled") continue;
                writeResult(triggers, parent.id, ids, {
                    action: "result",
                    status: response.payload.action,
                    childGoalId: child.id,
                    childRunId: child.state.run.id,
                    responseId: response.id,
                    ...(response.payload.action === "completed" ? { answer: Array.from(response.payload.answer).slice(0, 8000).join("") } : {}),
                });
            }
        }
        const result = triggers.read(ids.resultId);
        if (result?.type !== "collaboration" || result.payload.action !== "result"
            || result.source.role !== "supervisor" || result.goalId !== parent.id || !("replyTo" in result) || result.replyTo !== ids.requestId) {
            throw new Error("Unexpected SuperGoal result identity");
        }
        if (result.payload.childGoalId !== undefined
            && triggers.queueRecord(result.payload.childGoalId)?.status !== "terminal") continue;
        triggers.reserveContinuation(parent.id, delegation.runId, result.id);
        const next = await options.commitResult(parent, {
            id: result.id, status: result.payload.status,
            ...(result.payload.childGoalId === undefined ? {} : { childGoalId: result.payload.childGoalId }),
            ...(result.payload.answer === undefined ? {} : { answer: result.payload.answer }),
        });
        triggers.completeSuperGoalContinuation(parent.id, delegation.runId, result.id, next);
    }
}

type ResultPayload = Extract<Trigger, { type: "collaboration"; replyTo: string }>["payload"];

function writeResult(triggers: TriggerStore, parentGoalId: string, ids: ReturnType<typeof identity>, payload: ResultPayload): void {
    receiveAuthorizedTrigger(triggers, {
        id: ids.resultId, name: "SuperGoal worker result", type: "collaboration",
        source: { role: "supervisor" }, target: "supervisor", goalId: parentGoalId, replyTo: ids.requestId,
        sentAt: new Date().toISOString(), payload,
    }, { role: "supervisor", mayCreateGoal: false, goalIds: [parentGoalId] });
}

/**
 * 由持有退出证据且已结算取消快照的宿主记录结果，不虚构 Worker 回应。收据先于队列结算保存。
 * @example
 * await recordSuperGoalRecoveryCancellation(child, goals, triggers);
 */
export async function recordSuperGoalRecoveryCancellation(child: Goal, goals: JsonFileGoalStore, triggers: TriggerStore): Promise<void> {
    const parentId = child.definition.parentGoalId;
    if (parentId === undefined || child.state.run.status !== "cancelled") return;
    const parent = await goals.restore(parentId);
    const delegation = parent?.state.supergoalDelegation;
    if (parent?.definition.supergoal === undefined || delegation === undefined) return;
    const ids = identity(parentId, delegation);
    if (ids.childGoalId !== child.id || ids.workId !== child.definition.triggerContext?.triggerId
        || triggers.read(ids.requestId) === undefined || triggers.read(ids.resultId) !== undefined) return;
    writeResult(triggers, parentId, ids, {
        action: "result", status: "cancelled", childGoalId: child.id, childRunId: child.state.run.id,
    });
}

/**
 * 分配隔离目录失败时结束本次委派；Worker 断开不属于此错误。
 * @example
 * throw new SuperGoalWorkspaceUnavailableError("Worker needs a clean Git root");
 */
export class SuperGoalWorkspaceUnavailableError extends Error {}

/**
 * 从已发布子 Goal 和父级提交点投影桌面状态，不新建等待状态机。
 * @example
 * const status = projectSuperGoalStatus(goal, triggers);
 */
export function projectSuperGoalStatus(goal: Goal, triggers: TriggerStore):
    { readonly status: "waiting" | "settled"; readonly childGoalId?: string } | undefined {
    const delegation = goal.state.supergoalDelegation;
    if (goal.definition.supergoal === undefined || delegation === undefined) return undefined;
    const ids = identity(goal.id, delegation);
    return {
        status: goal.state.run.id === delegation.runId ? "waiting" : "settled",
        ...((goal.state.run.id === delegation.runId || triggers.queuedGoalForTrigger(ids.workId) !== undefined)
            ? { childGoalId: ids.childGoalId } : {}),
    };
}

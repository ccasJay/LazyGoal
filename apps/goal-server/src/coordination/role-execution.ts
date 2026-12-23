import {
    executeSession, type SessionCheckpoint, type SessionInput, type SessionPorts,
} from "../../../../packages/agent-execution/src/index.js";
import { EnvironmentRoles, GoalAdmissionError, type CoordinationRole, type RoleRun } from "./roles.js";

type Ports = Omit<SessionPorts, "store">;

// 这些是协调权限而非工具注册表。新的控制能力须在相应角色内显式开放。
const roleActions: Record<Exclude<CoordinationRole, "worker">, ReadonlySet<string>> = {
    assistant: new Set(["submit_goal", "list_goals", "get_goal", "list_decisions", "request_user_decision"]),
    supervisor: new Set(["list_workers", "list_artifacts", "list_requests", "get_goal", "delegate_worker",
        "release_invitation", "send_trigger", "request_user_decision", "pause_delegation", "resume_delegation",
        "cancel_delegation", "integrate_artifact", "begin_review", "read_review", "decide_review", "reassign_artifact","retire_delegation"]),
};
const workerForbidden = new Set(["submit_goal","list_goals","list_decisions","delegate_worker","release_invitation",
    "request_user_decision","pause_delegation","resume_delegation","cancel_delegation","integrate_artifact","begin_review","read_review","decide_review","reassign_artifact","retire_delegation"]);

/** 根据角色筛选宿主实际授予的工具；角色不能扩大挂载、系统工具或批准范围。 */
export function roleToolNames(role: CoordinationRole, registered: readonly string[]): string[] {
    return registered.filter(name => role === "worker" ? !workerForbidden.has(name) : roleActions[role].has(name));
}

/**
 * 用持久化角色绑定和 Goal 共享账本包装核心端口；非 Worker 的仓库和 Shell 工具在这里再次拒绝。
 * executionPorts 由可信宿主注入，候选名称只影响可见性，不取代底层工具逐次授权。
 */
export function wrapRolePorts(roles: EnvironmentRoles, binding: RoleRun, ports: Ports, toolNames: readonly string[] = []): Ports {
    const run = roles.getRun(binding.runId);
    if (run.environmentId !== binding.environmentId || run.goalId !== binding.goalId || run.sessionId !== binding.sessionId
        || run.identityId !== binding.identityId || run.role !== binding.role || run.delegationId !== binding.delegationId) {
        throw new Error("Mismatched role execution binding");
    }
    const allowed = new Set(roleToolNames(run.role, toolNames));
    function requireActive() {
        if (roles.getRun(run.runId).state !== "active") throw new Error("Run has finished");
        if (roles.getGoal(run.environmentId,run.goalId).blocked) throw new GoalAdmissionError("decision_required");
    }
    return {
        async decide(checkpoint, signal) {
            signal?.throwIfAborted();
            if (checkpoint.runId !== run.runId) throw new Error("Mismatched model Run");
            roles.chargeRequest(run.runId, checkpoint.requests);
            return ports.decide(checkpoint,signal);
        },
        async authorize(operation,signal) {
            requireActive();
            return allowed.has(operation.name) && await ports.authorize(operation,signal);
        },
        async execute(operation,signal) {
            requireActive();
            if (!allowed.has(operation.name)) throw new Error("Tool is unavailable for this role");
            return ports.execute(operation,signal);
        },
        ...(ports.receipt ? { async receipt(operation,signal) {
            return allowed.has(operation.name) ? ports.receipt!(operation,signal) : undefined;
        } } : {}),
    };
}

/** 三种角色均使用同一个独立执行核心；停在等待或未知副作用的 Run 保留原绑定。 */
export async function executeRoleSession(options: {roles: EnvironmentRoles; runId: string; ports: SessionPorts;
    input: SessionInput; toolNames?: readonly string[]; signal?: AbortSignal}): Promise<SessionCheckpoint> {
    const { roles, runId, ports, input, signal } = options;
    if (runId !== input.runId) throw new Error("Mismatched execution input");
    const run = roles.getRun(runId);
    const checkpoint = await executeSession({store: ports.store, ...wrapRolePorts(roles,run,ports,options.toolNames)}, input, signal);
    if (checkpoint.position.kind === "completed" || checkpoint.position.kind === "stopped") roles.finishRun(runId);
    return checkpoint;
}

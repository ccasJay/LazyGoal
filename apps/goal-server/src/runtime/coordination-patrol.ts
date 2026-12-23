import type { CoordinationMessages } from "./coordination-messages";

type Directory = {
    listGoals(env: string): readonly { goalId: string; maxRequests: number; usedRequests: number }[];
    listDelegations(env: string, goal: string): readonly { workerId: string }[];
};
type Requests = { listRequests(env: string, goal: string): readonly {
    requestId: string; state: "open"|"invited"|"claimed"; invitedWorkerId: string | null;
}[] };
type Finding =
  | { kind:"open"|"invited"; goalId:string; requestId:string }
  | { kind:"wait-cycle"; goalId:string; workerIds:string[] }
  | { kind:"budget"; goalId:string; remaining:number };

/**
 * 在宿主时钟发起一次有界巡检。只报告事实，由 Supervisor 决定是否重新派发；邀请没有自动过期时间。
 * @returns 本次需要决策的事项；不存在时不调用传入的 Supervisor 端口。
 * @example
 * await patrolEnvironment(env, roles, catalog, messages, runSupervisor);
 */
export async function patrolEnvironment(env: string, roles: Directory, catalog: Requests, messages: CoordinationMessages,
    runSupervisor: (findings:readonly Finding[])=>void|Promise<void>) {
    const findings: Finding[] = [];
    for (const goal of roles.listGoals(env)) {
        const goalId = goal.goalId;
        const requests = catalog.listRequests(env,goalId);
        for (const request of requests) {
            if (request.state === "open" || request.state === "invited")
                findings.push({goalId,kind:request.state,requestId:request.requestId});
        }
        const edges = new Map<string,string>();
        let active = false;
        for (const {workerId} of roles.listDelegations(env,goalId)) {
            const progress = messages.progress(env,goalId,workerId);
            active ||= progress.state === "running" || progress.state === "waiting" || messages.pendingWakes(env,goalId,workerId).length>0;
            if (progress.state === "waiting" && progress.waitingOn) edges.set(workerId,progress.waitingOn);
        }
        const visited = new Set<string>();
        for (const start of edges.keys()) {
            const path = new Map<string,number>();
            let worker: string | undefined = start;
            while (worker && edges.has(worker) && !visited.has(worker)) {
                const cycle = path.get(worker);
                if (cycle !== undefined) {
                    findings.push({goalId,kind:"wait-cycle",workerIds:[...path.keys()].slice(cycle).sort()});
                    break;
                }
                path.set(worker,path.size);
                worker = edges.get(worker);
            }
            for (const id of path.keys()) visited.add(id);
        }
        const remaining = goal.maxRequests-goal.usedRequests;
        if (remaining <= 0 && (active || requests.some(r=>r.state !== "claimed")))
            findings.push({goalId,kind:"budget",remaining});
    }
    if (findings.length) await runSupervisor(findings);
    return findings;
}

import type { DatabaseSync } from "node:sqlite";
import type { Data, Operation } from "../../../../packages/agent-execution/src/index.js";
import { canonicalJson } from "../../../../packages/contracts/src/json.js";
import type { AssistantInbox } from "../assistant/inbox.js";
import type { GoalCatalog, CatalogEvent } from "./catalog.js";
import type { DelegationRecord, EnvironmentRoles } from "./roles.js";

type BrowserAssistantProposal = Parameters<AssistantInbox["request"]>[1]["proposal"];

type ExtendedTools = {
    names: readonly string[];
    descriptions?: Readonly<Record<string,string>>;
    execute(operation: Operation, signal?: AbortSignal): Promise<Data> | Data;
    receipt(operation: Operation): {output: Data} | undefined;
};
type SupervisorDependencies = {
    db: DatabaseSync;
    runId: string;
    roles: EnvironmentRoles;
    catalog: GoalCatalog;
    assign(delegation: DelegationRecord): string;
    publishCatalog(event: CatalogEvent): void;
    workerStatus?(delegation: DelegationRecord): {runId:string;generation:string;state:string} | undefined;
    deliveryTools?: ExtendedTools;
    controls?: ExtendedTools;
    inbox?: Pick<AssistantInbox, "request">;
};
const descriptions = {
    get_goal: "Read the current Goal's objective, criteria and remaining request budget. Input: {}.",
    list_workers: "List this Goal's active delegations and public responsibilities with execution.runId/generation/state when known. Input: {}.",
    list_artifacts: "List declarations and their current owners; specify artifactId for immutable versions.",
    list_requests: "List this Goal's requests, owner, invited Worker and expected revision. Input: {}.",
    delegate_worker: "Delegate a distinct responsibility within the current Goal and notify the new Worker. Input: responsibility, optional maxRequests.",
    release_invitation: "Reopen the current invitation. Input: requestId, revision from list_requests.",
    reassign_artifact: "Reassign a logical artifact to an active delegation of this Goal. Input: artifactId, previousDelegationId, currentVersion (0 if unpublished), nextDelegationId. Past versions do not change.",
    retire_delegation: "Release a delegation with no active Run and reopen unanswered invitations. Input: delegationId.",
    request_user_decision: "Send a decision to the Assistant and pause the affected Goal. Input: delegationId, impact, proposal. Proposal: {kind:'budget',additionalRequests} or {kind:'criteria',acceptanceCriteria} or {kind:'permission',operationId,tool,scope}. This does not grant permission.",
} as const;
const deliveryDescriptions: Record<string,string> = {
    integrate_artifact: "Integrate a published version. Input: artifactId, version.",
    begin_review: "Open an independent review with a fresh verifier. Input: required (array of artifactId/version references); optional verifierDelegationId for an existing idle verifier.",
    read_review: "Read evidence for a review. Input: reviewId.",
    decide_review: "Adjudicate a review. Input: reviewId, decision ('accept' or 'return').",
};
type Args = Record<string, Data>;
function args(input: Data, keys: readonly string[]): Args {
    if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key => !keys.includes(key))) {
        throw new Error("Invalid Supervisor tool arguments");
    }
    return input as Args;
}
function text(value: Data | undefined, limit = 256): string {
    if (typeof value !== "string" || !value.trim() || value.length > limit || value.includes("\0")) throw new Error("Invalid text argument");
    return value;
}
function count(value: Data | undefined, min=1): number {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min) throw new Error("Invalid count");
    return value;
}
function proposal(raw: Data | undefined): BrowserAssistantProposal {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Invalid decision proposal");
    const kind = (raw as Args).kind;
    if (kind === "budget") return {kind, additionalRequests:count(args(raw,["kind","additionalRequests"]).additionalRequests)};
    if (kind === "permission") {
        const input = args(raw,["kind","operationId","tool","scope"]);
        return {kind,operationId:text(input.operationId),tool:text(input.tool),scope:text(input.scope,8192)};
    }
    if (kind === "criteria") {
        const values = args(raw,["kind","acceptanceCriteria"]).acceptanceCriteria;
        if (!Array.isArray(values) || !values.length || values.length > 64) throw new Error("Invalid criteria");
        return {kind,acceptanceCriteria:values.map((value:Data)=>text(value,8192))};
    }
    throw new Error("Unknown decision proposal");
}

/**
 * 仅从持久化的活动 Supervisor Run 获取权限范围。角色可读协作投影，不获得文件或 Shell 能力。
 * 目录、决定和派工与本工具收据同一 SQLite 事务；异步 Git 与进程控制使用各自所有者的收据。
 * @example
 * const tool = createSupervisorTools({db,roles,runId,catalog,assign:d=>host.assign(d),publishCatalog:e=>bus.publishCatalog(e)});
 * const goal = await tool.execute({id:"r:0",name:"get_goal",input:{}});
 */
export function createSupervisorTools(options: SupervisorDependencies) {
    const {db, roles, runId, catalog, inbox} = options;
    const run = roles.getRun(runId);
    const {environmentId,goalId,identityId:supervisorId} = run;
    const scope = {environmentId,goalId};
    function requireSupervisor() {
        const current = roles.getRun(runId);
        if (current.role !== "supervisor" || current.state !== "active" || current.goalId !== goalId ||
            current.environmentId !== environmentId || current.identityId !== supervisorId ||
            roles.ensureEnvironment(environmentId).supervisorId !== supervisorId) {
            throw new Error("Only the current environment Supervisor may operate on this Goal");
        }
    }
    requireSupervisor();
    db.exec(`CREATE TABLE IF NOT EXISTS coordination_supervisor_receipts (
        runId TEXT NOT NULL, operationId TEXT NOT NULL, name TEXT NOT NULL, args TEXT NOT NULL,
        output TEXT NOT NULL, PRIMARY KEY(runId,operationId)
    ) STRICT`);
    const notes: Record<string,string> = {...descriptions};
    if (!inbox) delete notes.request_user_decision;
    const extensions = new Map<string,ExtendedTools>();
    for (const set of [options.deliveryTools, options.controls]) {
        if (!set) continue;
        for (const name of set.names) {
            const allowed = set === options.deliveryTools ? Object.hasOwn(deliveryDescriptions,name)
                : ["send_trigger","pause_delegation","resume_delegation","cancel_delegation"].includes(name);
            if (!allowed) throw new Error("Action is not a Supervisor capability");
            if (Object.hasOwn(notes,name)) throw new Error("Duplicate Supervisor tool registration");
            const description = set.descriptions?.[name] ?? deliveryDescriptions[name];
            if (!description) throw new Error("Missing Supervisor tool description: "+name);
            extensions.set(name,set);
            notes[name] = description;
        }
    }

    function lookup(operation: Operation): {output:Data}|undefined {
        const row = db.prepare("SELECT name,args,output FROM coordination_supervisor_receipts WHERE runId=? AND operationId=?")
            .get(runId,operation.id);
        if (!row) return undefined;
        if (row.name !== operation.name || row.args !== canonicalJson(operation.input) || typeof row.output !== "string")
            throw new Error("Supervisor operation identity conflict");
        return {output:JSON.parse(row.output) as Data};
    }
    function executeLocal(operation: Operation): Data {
        const {name,input} = operation;
        if (name === "get_goal") { args(input,[]); return roles.getGoal(environmentId,goalId); }
        if (name === "list_workers") {
            args(input,[]);
            return roles.listDelegations(environmentId,goalId).map(d=>{
                const current = options.workerStatus?.(d);
                return current ? {...d,execution:current} : d;
            });
        }
        if (name === "list_requests") { args(input,[]); return catalog.listRequests(environmentId,goalId); }
        if (name === "list_artifacts") {
            const value = args(input,["artifactId"]).artifactId;
            return value === undefined ? catalog.listArtifacts(environmentId,goalId) : catalog.listVersions(environmentId,goalId,text(value));
        }
        if (name === "delegate_worker") {
            const p = args(input,["responsibility","maxRequests"]);
            const delegation = roles.createDelegation({...scope,supervisorId,responsibility:text(p.responsibility,8192),
                ...(p.maxRequests === undefined ? {} : {maxRequests:count(p.maxRequests,0)})});
            const deliveryId = options.assign(delegation);
            return {delegationId:delegation.delegationId,workerId:delegation.workerId,deliveryId};
        }
        if (name === "release_invitation") {
            const p = args(input,["requestId","revision"]);
            return catalog.releaseInvitation(scope,text(p.requestId),count(p.revision));
        }
        if (name === "retire_delegation") {
            const id = text(args(input,["delegationId"]).delegationId);
            const old = roles.getDelegation(environmentId,goalId,id);
            roles.retireDelegation(environmentId,goalId,id,supervisorId);
            return {delegationId:id,reopenedInvitations:catalog.releaseTerminatedWorker(scope,old.workerId)};
        }
        if (name === "reassign_artifact") {
            const p = args(input,["artifactId","previousDelegationId","nextDelegationId","currentVersion"]);
            const previousDelegationId = text(p.previousDelegationId);
            roles.getDelegation(environmentId,goalId,previousDelegationId);
            const next = roles.getDelegation(environmentId,goalId,text(p.nextDelegationId));
            if (next.state !== "active") throw new Error("Replacement delegation is not active");
            return catalog.reassignArtifact(scope,text(p.artifactId),{previousDelegationId,
                currentVersion:count(p.currentVersion,0),nextDelegationId:next.delegationId,nextWorkerId:next.workerId});
        }
        if (name === "request_user_decision" && inbox) {
            const p = args(input,["delegationId","impact","proposal"]);
            const decisionId = JSON.stringify([runId,operation.id]);
            inbox.request(runId,{decisionId,delegationId:text(p.delegationId),impact:text(p.impact,8192),proposal:proposal(p.proposal)});
            return {decisionId,state:"pending"};
        }
        throw new Error("Unregistered Supervisor tool");
    }
    return {
        names:Object.keys(notes), descriptions:notes,
        async execute(operation: Operation, signal?: AbortSignal): Promise<Data> {
            signal?.throwIfAborted();
            requireSupervisor();
            const extension = extensions.get(operation.name);
            if (extension) {
                if (roles.getGoal(environmentId,goalId).blocked && operation.name !== "read_review") {
                    throw new Error("Goal is awaiting a user decision");
                }
                return extension.execute(operation,signal);
            }
            const nested = db.isTransaction;
            db.exec(nested ? "SAVEPOINT supervisor_tool" : "BEGIN IMMEDIATE");
            let result: Data;
            try {
                requireSupervisor();
                const saved = lookup(operation);
                if (saved) result = saved.output;
                else {
                    if (roles.getGoal(environmentId,goalId).blocked) throw new Error("Goal is awaiting a user decision");
                    result = executeLocal(operation);
                    db.prepare("INSERT INTO coordination_supervisor_receipts VALUES (?,?,?,?,?)")
                        .run(runId,operation.id,operation.name,canonicalJson(operation.input),JSON.stringify(result));
                }
                db.exec(nested ? "RELEASE supervisor_tool" : "COMMIT");
            } catch (error) {
                db.exec(nested ? "ROLLBACK TO supervisor_tool; RELEASE supervisor_tool" : "ROLLBACK");
                throw error;
            }
            catalog.flushEvents(options.publishCatalog);
            return result;
        },
        receipt(operation: Operation): {output:Data}|undefined {
            requireSupervisor();
            const extension=extensions.get(operation.name);
            return extension ? extension.receipt(operation) : lookup(operation);
        },
    };
}

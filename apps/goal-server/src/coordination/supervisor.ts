import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { SessionCheckpoint, SessionInput, SessionStore } from "../../../../packages/agent-execution/src/index.js";
import { SupervisorOwnership } from "../../../../packages/storage/src/supervisor-ownership";
import type { ProjectInstance } from "../project-instance.js";
import { describeTools, type RoleToolset } from "./production-worker.js";
import { executeRoleSession } from "./role-execution.js";
import type { EnvironmentRoles, RoleRun } from "./roles.js";

function parseCheckpoint(json:string, runId:string): SessionCheckpoint {
    const item = JSON.parse(json) as SessionCheckpoint;
    if (!item || item.runId !== runId || !Number.isSafeInteger(item.revision) || item.revision < 0 ||
        !Number.isSafeInteger(item.requests) || item.requests < 0 || !Number.isSafeInteger(item.steps) || item.steps < 0 ||
        typeof item.model !== "string" || !Array.isArray(item.history) || !item.position ||
        !["ready","tool","waiting","unknown","completed","stopped"].includes(item.position.kind)) {
        throw new Error("Invalid coordination checkpoint");
    }
    return item;
}

type SupervisorInput = {
    environmentId:string; goalId:string; inputId:string; summary:string;
    project:Pick<ProjectInstance,"coordinationModel">; tools:(run:RoleRun)=>RoleToolset;
    signal?:AbortSignal;
};

/**
 * 按环境内的 Goal 隔离 Supervisor 上下文。宿主在出现待决事项时调用；同一输入重送只读既有结果。
 * 进程崩溃后文件锁由内核释放，执行先核实核心记录的未决操作；没有收据不重放。
 * @example
 * const supervisor = new SupervisorSessions(db,roles,privateDataDirectory);
 * const result = await supervisor.advance(input);
 */
export class SupervisorSessions {
    constructor(private readonly db:DatabaseSync,private readonly roles:EnvironmentRoles,private readonly dataDirectory:string) {
        db.exec(`CREATE TABLE IF NOT EXISTS coordination_supervisor_work (
            environmentId TEXT NOT NULL, goalId TEXT NOT NULL, inputId TEXT NOT NULL, summary TEXT NOT NULL,
            runId TEXT NOT NULL, replyRevision INTEGER, result TEXT, PRIMARY KEY(environmentId,goalId,inputId)
        ) STRICT;
        CREATE TABLE IF NOT EXISTS coordination_supervisor_checkpoints (runId TEXT PRIMARY KEY, json TEXT NOT NULL) STRICT;`);
    }

    /** 先恢复未完成的事实，之后才接收新增事件；只向本 Goal 的宿主返回原始输入。 */
    pending(environmentId: string, goalId: string): {inputId: string; summary: string} | undefined {
        this.roles.getGoal(environmentId, goalId);
        const row = this.db.prepare(`SELECT inputId,summary FROM coordination_supervisor_work
            WHERE environmentId=? AND goalId=? AND result IS NULL ORDER BY rowid LIMIT 1`).get(environmentId, goalId);
        return row && { inputId: String(row.inputId), summary: String(row.summary) };
    }

    /** 只有有待处理的公开事实才推进；返回核心实际检查点，未知副作用不得当成已处理回执。 */
    async advance(input:SupervisorInput):Promise<SessionCheckpoint> {
        const {environmentId,goalId,inputId,summary,project} = input;
        if (!inputId || !summary) throw new Error("Expected a supervisor event");
        const goal = this.roles.getGoal(environmentId,goalId);
        const directory = join(this.dataDirectory,"supervisor-ownership");
        mkdirSync(directory,{recursive:true,mode:0o700});
        const owner = new SupervisorOwnership(join(directory,createHash("sha256").update(JSON.stringify([environmentId,goalId])).digest("hex")+".db"));
        try {
            const query = this.db.prepare("SELECT runId,result,summary,replyRevision FROM coordination_supervisor_work WHERE environmentId=? AND goalId=? AND inputId=?");
            const prior = query.get(environmentId,goalId,inputId);
            if (prior && prior.summary !== summary) throw new Error("Supervisor event replay mismatch");
            if (prior?.result) return parseCheckpoint(String(prior.result),String(prior.runId));
            const unfinished = this.pending(environmentId,goalId);
            if (unfinished && unfinished.inputId !== inputId) throw new Error("The previous supervisor event needs recovery first");
            let run:RoleRun;
            let replyRevision = prior?.replyRevision ?? null;
            this.db.exec("SAVEPOINT coordination_supervisor_work");
            try {
                if (prior) run=this.roles.getRun(String(prior.runId));
                else {
                    run = this.roles.activeSupervisorRun(environmentId,goalId) ?? this.roles.beginRun({environmentId,goalId,role:"supervisor"});
                    const row = this.db.prepare("SELECT json FROM coordination_supervisor_checkpoints WHERE runId=?").get(run.runId);
                    if (row) {
                        const checkpoint = parseCheckpoint(String(row.json),run.runId);
                        if (checkpoint.position.kind === "waiting") replyRevision = checkpoint.revision;
                    }
                    this.db.prepare("INSERT INTO coordination_supervisor_work VALUES(?,?,?,?,?,?,NULL)")
                        .run(environmentId,goalId,inputId,summary,run.runId,replyRevision);
                }
                this.db.exec("RELEASE coordination_supervisor_work");
            } catch(error) {this.db.exec("ROLLBACK TO coordination_supervisor_work; RELEASE coordination_supervisor_work");throw error;}
            const ports=input.tools(run);
            const declarations=describeTools(ports.names,ports.descriptions ?? {});
            const model=await project.coordinationModel(run,declarations);
            const row=this.db.prepare("SELECT json FROM coordination_supervisor_checkpoints WHERE runId=?").get(run.runId);
            const saved=row ? parseCheckpoint(String(row.json),run.runId):undefined;
            const task=JSON.stringify({objective:goal.objective,acceptanceCriteria:goal.acceptanceCriteria,remainingRequests:goal.maxRequests-goal.usedRequests,
                event:summary});
            const command:SessionInput=saved ? {kind:"resume",runId:run.runId,
                ...(saved.position.kind==="waiting" && saved.revision===replyRevision ? {reply:{revision:saved.revision,text:task}}:{})} :
                {kind:"start",runId:run.runId,model:model.model,task};
            const store:SessionStore={exclusive:async (target,use)=>{
                if(target!==run.runId) throw new Error("Supervisor checkpoint belongs to another Run");
                return use(saved,async next=>{
                    this.db.prepare("INSERT INTO coordination_supervisor_checkpoints VALUES(?,?) ON CONFLICT(runId) DO UPDATE SET json=excluded.json")
                        .run(target,JSON.stringify(next));
                });
            }};
            const result=await executeRoleSession({roles:this.roles,runId:run.runId,input:command,toolNames:ports.names,
                ...(input.signal?{signal:input.signal}:{}),ports:{store,decide:model.decide,authorize:async (op,signal)=>
                    ports.names.includes(op.name) && (!ports.authorize || await ports.authorize(op,signal)),
                    execute:async(op,signal)=>ports.execute(op,signal),receipt:async(op,signal)=>ports.receipt?.(op,signal)}});
            if (result.position.kind!=="unknown") this.db.prepare("UPDATE coordination_supervisor_work SET result=? WHERE environmentId=? AND goalId=? AND inputId=?")
                .run(JSON.stringify(result),environmentId,goalId,inputId);
            return result;
        } finally {await owner.close();}
    }
}

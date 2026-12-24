import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Data, Operation, SessionCheckpoint, SessionInput, SessionPorts } from "../../../../packages/agent-execution/src/index.js";
import { GoalCatalog } from "./catalog.js";
import { catalogToolDescriptions, createCatalogTools } from "./catalog-tools.js";
import { wrapRolePorts } from "./role-execution.js";
import { EnvironmentRoles, openCoordinationGoal, type GoalInput, type RoleRun } from "./roles.js";
import { createSupervisorTools } from "./supervisor-tools.js";
import { SupervisorSessions } from "./supervisor.js";
import type { ProjectInstance } from "../project-instance.js";
import type { AssistantInbox } from "../assistant/inbox.js";
import {
    CoordinationMessages, type CoordinationCondition, type CoordinationMessage,
    CoordinationSources, patrolEnvironment, createDeliveryTools, DelegationWorkers,
    type DelegationControl, type DelegationMount, type DelegationWorkspace, GoalDelivery,
} from "../runtime";

type Scope = {environmentId:string; goalId:string; delegationId:string};
type ControlRequest = Scope & {runId:string;generation:string;requestId:string;action:"pause"|"resume"|"cancel"};
type WorkerPorts=Omit<SessionPorts,"store"> & {toolNames?:readonly string[];canWriteArtifact?:()=>boolean|Promise<boolean>};
type Job = Scope & {mount:DelegationMount;model:string;
    ports:(context:{run:RoleRun;workspace:DelegationWorkspace;toolDescriptions:Readonly<Record<string,string>>})
        => WorkerPorts|Promise<WorkerPorts>};
type Repository = (env:string,goal:string,repoId:string)=>{root:string;baseCommit:string};
type Wait = {condition:CoordinationCondition;workerId?:string};
const descriptions = {
    ...catalogToolDescriptions,
    send_trigger:"Publish an informational notice; never assign or authorize another Worker. Input: subjectId, text, optional targetId (a peer in this Goal); omit targetId to broadcast without waking everyone.",
    read_inbox:"Read your Goal inbox in pages; optional after (deliveryId) and limit (1..100). Output: events, more, cursor.",
    subscribe_event:"Subscribe to a public event and check the latest match. Input: {subjectId, kind?, source?, version?, workerId?}. If blocked on this dependency, return a wait decision.",
};
function transaction<T>(db:DatabaseSync,fn:()=>T) {
    db.exec("SAVEPOINT dispatch_command");
    try { const result=fn();db.exec("RELEASE dispatch_command");return result; }
    catch(error){db.exec("ROLLBACK TO dispatch_command; RELEASE dispatch_command");throw error;}
}
function waitInput(value: Data): Wait {
    if (!value || typeof value!=="object" || Array.isArray(value)) throw new Error("Invalid subscription");
    const input=value as Record<string, Data>;
    if (typeof input.subjectId!=="string" || !input.subjectId || Object.entries(input).some(([k,v])=>
        !["subjectId","kind","source","version","workerId"].includes(k) || typeof v!=="string" || !v || v.length>1024))
        throw new Error("Invalid subscription condition");
    if (input.kind && !["artifact.published","artifact.declared","request.claimed","request.open","request.reopened","request.invited",
        "peer.notice","worker.idle","delivery.rework","delivery.evidence"].includes(String(input.kind)) && !String(input.kind).startsWith("external."))
        throw new Error("Unrecognized subscription event");
    const {workerId,...condition}=input;
    return {condition:condition as CoordinationCondition,...(workerId ? {workerId:String(workerId)}:{})};
}

/**
 * Environment 的宿主装配：先固化委派与消息，再在授权仓库的隔离 Worker 运行。收件不是启动成功的证明。
 * @example
 * const host = new EnvironmentDispatch(db, roles, privateDataDirectory);
 * const submitted = host.submit({environmentId:"env",objective:"Check the build",acceptanceCriteria:["Build passes"],maxRequests:4});
 */
export class EnvironmentDispatch {
    readonly messages: CoordinationMessages;
    readonly sources: CoordinationSources;
    readonly catalog: GoalCatalog;
    readonly workers: DelegationWorkers;
    readonly delivery: GoalDelivery;
    private readonly supervisors:SupervisorSessions;
    constructor(private readonly db: DatabaseSync, private readonly roles:EnvironmentRoles, dataDirectory:string,
        repository:Repository=()=>{throw new Error("No authorized integration repository configured");}) {
        this.messages = new CoordinationMessages(db,roles);
        this.sources = new CoordinationSources(this.messages);
        this.supervisors = new SupervisorSessions(db,roles,dataDirectory);
        this.catalog = new GoalCatalog(db);
        this.workers = new DelegationWorkers(db,dataDirectory);
        this.delivery = new GoalDelivery(db,{roles,catalog:this.catalog,repository,emit:event=>this.messages.publishDelivery(event)});
        db.exec(`
          CREATE TABLE IF NOT EXISTS dispatch_commands(delivery TEXT NOT NULL,worker TEXT NOT NULL,run TEXT NOT NULL,input TEXT NOT NULL,PRIMARY KEY(delivery,worker)) STRICT;
          CREATE TABLE IF NOT EXISTS dispatch_result(run TEXT PRIMARY KEY,revision INTEGER NOT NULL,position TEXT NOT NULL,summary TEXT NOT NULL) STRICT;
          CREATE TABLE IF NOT EXISTS dispatch_receipts(run TEXT NOT NULL,revision INTEGER NOT NULL,position TEXT NOT NULL,summary TEXT NOT NULL,PRIMARY KEY(run,revision)) STRICT;
          CREATE TABLE IF NOT EXISTS dispatch_approvals(env TEXT NOT NULL,goal TEXT NOT NULL,decision TEXT NOT NULL,delegation TEXT NOT NULL,delivery TEXT NOT NULL,PRIMARY KEY(env,goal,decision)) STRICT;
          CREATE TABLE IF NOT EXISTS dispatch_resume(delivery TEXT PRIMARY KEY,run TEXT NOT NULL,control TEXT NOT NULL) STRICT;
          CREATE TABLE IF NOT EXISTS dispatch_control_ops(run TEXT NOT NULL,op TEXT NOT NULL,name TEXT NOT NULL,args TEXT NOT NULL,result TEXT NOT NULL,PRIMARY KEY(run,op)) STRICT;
          CREATE TABLE IF NOT EXISTS dispatch_wait_conditions(run TEXT PRIMARY KEY,params TEXT NOT NULL) STRICT;
          CREATE TABLE IF NOT EXISTS dispatch_subscriptions(operation TEXT PRIMARY KEY,run TEXT NOT NULL,params TEXT NOT NULL,result TEXT NOT NULL) STRICT;
        `);
        this.flushCatalog();
    }
    /** 重启和目录操作后补投尚未送达的目录通知。 */
    flushCatalog() {this.catalog.flushEvents(event=>this.messages.publishCatalog(event));}
    /** 通过可信 Assistant 登记一个 Goal；相同意图的重试复用同一默认委派与投递。 */
    submit(input:GoalInput) {
        return transaction(this.db,()=>{
            const opened=openCoordinationGoal(this.roles,input);
            this.assign(opened.delegation);
            return opened;
        });
    }
    /** Supervisor 派发工作，始终从当前委派取收件人，不接受模型报文指定身份。 */
    assign(scope:Scope) {
        const {environmentId,goalId,delegationId}=scope;
        const delegation=this.roles.getDelegation(environmentId,goalId,delegationId);
        return this.messages.dispatch(this.roles.ensureEnvironment(environmentId).supervisorId,{
            environmentId,goalId,id:"assign:"+delegationId,kind:"delegation.assigned",targetId:delegation.workerId,subjectId:delegationId});
    }
    /** 决定结算后向原委派投递；批准额度或改标准不等于解除人手动按下的暂停。 */
    notifyResume(scope:Scope & {decisionId:string},explicitUnpause=false) {
        return transaction(this.db,()=>{
            const {environmentId,goalId,delegationId,decisionId}=scope;
            const prior=this.db.prepare("SELECT delegation,delivery FROM dispatch_approvals WHERE env=? AND goal=? AND decision=?").get(environmentId,goalId,decisionId);
            if(prior && prior.delegation!==delegationId) throw new Error("Resume intent changed its target");
            if(prior) return String(prior.delivery);
            const goal=this.roles.getGoal(environmentId,goalId);
            if(goal.blocked) throw new Error("Goal is awaiting user authorization");
            const worker=this.roles.getDelegation(environmentId,goalId,delegationId).workerId;
            const run=this.roles.activeWorkerRun(delegationId);
            const paused=this.messages.progress(environmentId,goalId,worker).state==="paused";
            const control=paused && explicitUnpause && run ? this.workers.current(run):undefined;
            if(explicitUnpause) this.messages.allowResume(environmentId,goalId,worker);
            const delivery=this.messages.dispatch(this.roles.ensureEnvironment(environmentId).supervisorId,{
                environmentId,goalId,id:"decision:"+decisionId,kind:"delegation.resume",targetId:worker,subjectId:delegationId});
            this.db.prepare("INSERT INTO dispatch_approvals VALUES(?,?,?,?,?)").run(environmentId,goalId,decisionId,delegationId,delivery);
            if(control) this.db.prepare("INSERT INTO dispatch_resume VALUES(?,?,?) ON CONFLICT DO NOTHING").run(delivery,control.runId,JSON.stringify(control));
            return delivery;
        });
    }
    /** 只从交付服务读取候选与裁决，不以 Worker 运行终态代替验收证明。 */
    status(environmentId:string,goalId:string) {
        this.roles.getGoal(environmentId,goalId);
        return this.delivery.getStatus(environmentId,goalId);
    }
    /** 查看这次已投递汇报的公开摘要，不提供 Worker 的私有历史。 */
    report(environmentId:string,goalId:string,runId:string) {
        const run=this.roles.getRun(runId);
        if(run.environmentId!==environmentId || run.goalId!==goalId || run.role!=="worker") throw new Error("Report is outside Goal");
        return this.db.prepare("SELECT revision,position,summary FROM dispatch_result WHERE run=?").get(runId);
    }
    /** 委派最近已提交的公开报告；新 Run 不会把旧报告误认成当前运行状态。 */
    latestReport(scope:Scope) {
        const delegation=this.roles.getDelegation(scope.environmentId,scope.goalId,scope.delegationId);
        const row=this.db.prepare(`SELECT result.run, result.position, result.summary FROM dispatch_result result
            JOIN coordination_runs r ON r.runId=result.run WHERE r.delegationId=? ORDER BY r.rowid DESC LIMIT 1`)
            .get(delegation.delegationId);
        return row ? {runId:String(row.run),position:String(row.position),summary:String(row.summary)} : undefined;
    }
    /** 单次宿主定时器触发。所有 Worker 休眠且无待决事项时，Supervisor 模型不会被调用。 */
    patrol(environmentId:string, decide:Parameters<typeof patrolEnvironment>[4]) {
        return patrolEnvironment(environmentId,this.roles,this.catalog,this.messages,decide);
    }

    /**
     * 巡检与未读定向汇报是环境 Supervisor 的输入。按 Goal 隔离模型上下文；
     * 回调提交成功才确认该批回执，不因轮询次数调用空闲 Supervisor。
     */
    async supervision(environmentId:string, decide:(goalId:string,
        findings:Awaited<ReturnType<typeof patrolEnvironment>>, reports:readonly
        {deliveryId:string;delegationId:string;runId:string;summary:string;state:string}[])=>Promise<void|boolean|readonly string[]>) {
        const all=await this.patrol(environmentId,()=>{});
        const supervisor=this.roles.ensureEnvironment(environmentId).supervisorId;
        const failed:unknown[]=[];
        for (const {goalId} of this.roles.listGoals(environmentId)) {
            const findings=all.filter(f=>f.goalId===goalId);
            const events=this.messages.pendingWakes(environmentId,goalId,supervisor);
            const reports=events.map(event=>{
                const result=event.kind==="worker.report" && event.version ? this.db.prepare(
                    "SELECT summary,position FROM dispatch_receipts WHERE run=? AND json_array(run,revision)=?"
                ).get(event.version,event.id):undefined;
                return {deliveryId:event.deliveryId,delegationId:event.subjectId,runId:event.version??"",
                    summary:result ? String(result.summary):JSON.stringify(event),state:result ? String(result.position):event.kind};
            });
            if(!findings.length && !reports.length && !this.hasPendingSupervisor(environmentId,goalId)) continue;
            try {
                const accepted=await decide(goalId,findings,reports);
                if(accepted===false) continue;
                for(const event of events) if(!Array.isArray(accepted) || accepted.includes(event.deliveryId))
                    this.messages.ackWake(environmentId,goalId,supervisor,event.deliveryId);
            } catch(error) {failed.push(error);}
        }
        if(failed.length) throw new AggregateError(failed,"One or more Supervisor sessions need attention");
    }

    /** 上次巡检尚未结算时，即使新事实已经变化，也应恢复原输入。 */
    hasPendingSupervisor(environmentId:string,goalId:string) {
        return !!this.supervisors.pending(environmentId,goalId);
    }

    /** 真实宿主从显式授权环境中取项目模型；没有汇报或巡检发现时不解析模型、不扣预算。
     * 提供仓库核对入口时，Supervisor 的交付操作执行前重新确认登记。 */
    async patrolProject(environmentId:string, project:Pick<ProjectInstance,"coordinationModel">, inbox:AssistantInbox,
        signal?:AbortSignal, allowedGoalIds?:readonly string[], authorizeRepository?:(goalId:string)=>Promise<void>) {
        return this.supervision(environmentId,async(goalId,findings,reports)=>{
            if(allowedGoalIds && !allowedGoalIds.includes(goalId)) return false;
            const goal=this.roles.getGoal(environmentId,goalId);
            if(goal.blocked || signal?.aborted) return false;
            if(goal.usedRequests>=goal.maxRequests) {
                // 没有预算时由宿主登记一个具体决定，不额外调用模型去申请额度。
                const work=this.roles.listDelegations(environmentId,goalId);
                const delegation=work.find(d=>reports.some(r=>r.delegationId===d.delegationId)) ??
                    work.find(d=>this.messages.pendingWakes(environmentId,goalId,d.workerId).length) ?? work[0];
                if(delegation) transaction(this.db,()=>{
                    const decisionId=JSON.stringify(["request-budget",goalId,goal.maxRequests]);
                    if(inbox.list(environmentId,goalId).some(d=>d.decisionId===decisionId)) return;
                    const previous=this.roles.activeSupervisorRun(environmentId,goalId);
                    const run=previous ?? this.roles.beginRun({environmentId,goalId,role:"supervisor"});
                    inbox.request(run.runId,{delegationId:delegation.delegationId,decisionId,
                        proposal:{kind:"budget",additionalRequests:1},impact:"The Goal has no model requests left. Allow one more request to continue."});
                    if(!previous) this.roles.finishRun(run.runId);
                });
                return false;
            }
            const earlier=this.supervisors.pending(environmentId,goalId);
            const summary=earlier?.summary ?? JSON.stringify({findings,reports});
            const inputId=earlier?.inputId ?? createHash("sha256").update(summary).digest("hex");
            const result=await this.supervisors.advance({environmentId,goalId,inputId,summary,project,...(signal?{signal}:{}),
                tools:run=>{
                    const delivery=createDeliveryTools({delivery:this.delivery,runId:run.runId,role:"supervisor"});
                    return createSupervisorTools({db:this.db,roles:this.roles,runId:run.runId,catalog:this.catalog,inbox,
                        assign:d=>this.assign(d),publishCatalog:e=>{this.messages.publishCatalog(e);},
                        workerStatus:d=>{
                            const workerRun=this.roles.activeWorkerRun(d.delegationId);
                            const ref=workerRun && this.workers.current(workerRun);
                            return ref ? {runId:ref.runId,generation:ref.generation,state:this.messages.progress(environmentId,goalId,d.workerId).state}:undefined;
                        },
                        deliveryTools:{...delivery,async execute(op,signal){
                            await authorizeRepository?.(goalId);
                            return delivery.execute(op,signal);
                        }},
                        controls:this.controlTools(run)});
                }});
            if(result.position.kind==="unknown") return false;
            // 新到的报告不属于卡住的旧批，下一次巡检再进入模型。
            return earlier ? (JSON.parse(summary) as {reports:{deliveryId:string}[]}).reports.map(r=>r.deliveryId):true;
        });
    }

    private controlTools(issuer:RoleRun) {
        const controlDescriptions={
            send_trigger:descriptions.send_trigger,
            cancel_delegation:"Permanently cancel a current Run of this delegation. Input: delegationId,runId,generation from list_workers. Historical checkpoints remain; the same Run cannot resume.",
            pause_delegation:"Pause only the specified currently active run of this Goal's Worker. Input: delegationId,runId,generation from list_workers.",
            resume_delegation:"Resume the specified paused run after authorization. Input: delegationId,runId,generation from list_workers.",
        };
        const receipt=(op:Operation)=>{
            const row=this.db.prepare("SELECT result,name,args FROM dispatch_control_ops WHERE run=? AND op=?").get(issuer.runId,op.id);
            if(!row) return undefined;
            if(row.name!==op.name || row.args!==JSON.stringify(op.input)) throw new Error("Control operation has different arguments");
            return {output:JSON.parse(String(row.result)) as Data};
        };
        return {names:Object.keys(controlDescriptions),descriptions:controlDescriptions,receipt,execute:(op:Operation)=>transaction(this.db,()=>{
            const previous=receipt(op);
            if(previous) return previous.output;
            if(this.roles.getRun(issuer.runId).state!=="active" || issuer.role!=="supervisor") throw new Error("Inactive supervisor");
            if(op.name==="send_trigger") return this.sendNotice(issuer,op);
            if(!op.input || typeof op.input!=="object" || Array.isArray(op.input)) throw new Error("Expected control target");
            const {delegationId,runId,generation}=op.input as Record<string,Data>;
            if(typeof delegationId!=="string" || typeof runId!=="string" || typeof generation!=="string" ||
                Object.keys(op.input).some(k=>!["delegationId","runId","generation"].includes(k))) throw new Error("Expected the delegation, Run and generation");
            const actions={pause_delegation:"pause",resume_delegation:"resume",cancel_delegation:"cancel"} as const;
            const action=actions[op.name as keyof typeof actions];
            if(!action) throw new Error("Unsupported supervisor control");
            const result=this.applyControl({environmentId:issuer.environmentId,goalId:issuer.goalId,delegationId,runId,generation,
                action,requestId:JSON.stringify(["supervisor",issuer.runId,op.id])});
            this.db.prepare("INSERT INTO dispatch_control_ops VALUES(?,?,?,?,?)").run(issuer.runId,op.id,op.name,JSON.stringify(op.input),JSON.stringify(result));
            return result;
        })};
    }

    /** 已认证 Desktop 操作；输入必须携带界面实际观察到的运行代次。迟到命令不重新解析新执行目标。 */
    controlByUser(input:ControlRequest) {
        return transaction(this.db,()=>{
            const owner=JSON.stringify(["desktop",input.environmentId,input.goalId]);
            const params=JSON.stringify([input.delegationId,input.runId,input.generation,input.action]);
            const prior=this.db.prepare("SELECT args,result FROM dispatch_control_ops WHERE run=? AND op=?").get(owner,input.requestId);
            if(prior && prior.args!==params) throw new Error("User control intent changed");
            if(prior) return JSON.parse(String(prior.result)) as {accepted:true;delegationId:string;runId:string};
            const result=this.applyControl({...input,requestId:JSON.stringify([owner,input.requestId])});
            this.db.prepare("INSERT INTO dispatch_control_ops VALUES(?,?,?,?,?)").run(owner,input.requestId,input.action,params,JSON.stringify(result));
            return result;
        });
    }

    private applyControl(input:ControlRequest) {
        const {environmentId:env,goalId:goal,delegationId,runId,generation,action}=input;
        const d=this.roles.getDelegation(env,goal,delegationId);
        const run=this.roles.activeWorkerRun(delegationId);
        const ref=run && this.workers.current(run);
        if(!run || run.runId!==runId || !ref || ref.generation!==generation) throw new Error("Stale control: Worker run or generation changed");
        if(action==="pause") {
            if(!this.workers.stop(ref)) throw new Error("This exact Worker is not running");
            this.messages.pause(env,goal,d.workerId);
        } else if(action==="cancel") {
            if(!this.workers.cancel(ref)) throw new Error("This exact Worker cannot be cancelled");
            this.messages.allowResume(env,goal,d.workerId);
            for(const event of this.messages.pendingWakes(env,goal,d.workerId)) {
                const bound=this.db.prepare("SELECT run FROM dispatch_commands WHERE worker=? AND delivery=?").get(d.workerId,event.deliveryId);
                if(bound?.run===runId || event.kind==="delegation.resume") this.messages.ackWake(env,goal,d.workerId,event.deliveryId);
            }
            this.messages.releaseRun(env,goal,d.workerId,runId);
            this.roles.finishRun(runId);
        } else if(action==="resume") {
            if(this.messages.progress(env,goal,d.workerId).state!=="paused") throw new Error("Worker is not explicitly paused");
            this.notifyResume({environmentId:env,goalId:goal,delegationId,decisionId:input.requestId},true);
        } else throw new Error("Unsupported Worker control");
        return {accepted:true as const,delegationId,runId};
    }

    private sendNotice(run:RoleRun,op:Operation):string {
        if(this.roles.getRun(run.runId).state!=="active" || run.role==="assistant") throw new Error("Only an active coordinating role can publish a notice");
        if(!op.input || typeof op.input!=="object" || Array.isArray(op.input)) throw new Error("Invalid notice");
        const {subjectId,text,targetId}=op.input as Record<string,Data>;
        if(typeof subjectId!=="string" || !subjectId.trim() || subjectId.length>256 || typeof text!=="string" ||
            !text.trim() || text.length>4096 || (targetId!==undefined && (typeof targetId!=="string" || !targetId.trim())) ||
            Object.keys(op.input).some(k=>!["subjectId","text","targetId"].includes(k))) throw new Error("Invalid notice fields");
        return transaction(this.db,()=>{
            const args=JSON.stringify(op.input);
            const saved=this.db.prepare("SELECT name,args,result FROM dispatch_control_ops WHERE run=? AND op=?").get(run.runId,op.id);
            if(saved && (saved.name!==op.name || saved.args!==args)) throw new Error("Notice replay mismatch");
            if(saved) return JSON.parse(String(saved.result)) as string;
            const id=this.messages.notice(run.identityId,{environmentId:run.environmentId,goalId:run.goalId,
                id:JSON.stringify([run.runId,op.id]),subjectId,text,...(typeof targetId==="string"?{targetId}:{})});
            this.db.prepare("INSERT INTO dispatch_control_ops VALUES(?,?,?,?,?)").run(run.runId,op.id,op.name,args,JSON.stringify(id));
            return id;
        });
    }

    private waitCondition(runId:string): Wait | undefined {
        const saved=this.db.prepare("SELECT params FROM dispatch_wait_conditions WHERE run=?").get(runId);
        return saved ? waitInput(JSON.parse(String(saved.params))) : undefined;
    }
    private prepareCommand(job:Job, worker:string, wakes:CoordinationMessage[]) {
        return transaction(this.db,()=>{
            const {environmentId,goalId,delegationId}=job;
            const active=this.roles.activeWorkerRun(delegationId);
            const pending=active && this.db.prepare("SELECT revision,position FROM dispatch_result WHERE run=?").get(active.runId);
            const waiting=active && this.waitCondition(active.runId);
            // 主动暂停的在途输入也可能仍未确认；凭原代控制恢复后一起结算，不能先无凭重启旧投递。
            const priority=(wake:CoordinationMessage) => wake.kind==="delegation.resume" ? 2 : wake.kind==="delivery.review" ? 1 : 0;
            const commandOrder=[...wakes].sort((a,b)=>priority(b)-priority(a));
            for(const wake of commandOrder) {
                const previous=this.db.prepare("SELECT run,input FROM dispatch_commands WHERE delivery=? AND worker=?").get(wake.deliveryId,worker);
                if(previous) return {wake,run:this.roles.getRun(String(previous.run)),input:JSON.parse(String(previous.input)) as SessionInput};
                if (pending?.position === "waiting" && wake.kind !== "delegation.resume") {
                    const reply = wake.kind === "peer.notice" && wake.targetId === worker;
                    if (waiting ? !this.messages.matches(wake,waiting.condition) : !reply) continue;
                }
                if(pending?.position==="unknown" && wake.kind!=="delegation.resume") continue;
                // 返工开启新 Run；不可占用仍未结束、可能持有未知副作用的原执行。
                if(active && wake.kind==="delivery.rework") continue;
                if(wake.kind==="delivery.review" && (!active || this.delivery.reviewRun(environmentId,goalId,wake.subjectId)!==active.runId)) continue;
                const run=active ?? this.roles.beginRun({environmentId,goalId,delegationId,role:"worker"});
                const {responsibility} = this.roles.getDelegation(environmentId,goalId,delegationId);
                const {objective,acceptanceCriteria} = this.roles.getGoal(environmentId,goalId);
                const task = JSON.stringify({objective,responsibility,acceptanceCriteria,event:wake});
                const input:SessionInput=!active || (wake.kind==="delivery.review" && !pending && !this.workers.current(run))
                    ? {kind:"start",runId:run.runId,model:job.model,task}
                    : {kind:"resume",runId:run.runId,...(pending?.position==="waiting" ?
                        {reply:{revision:Number(pending.revision),text:task}}:{})};
                this.db.prepare("INSERT INTO dispatch_commands VALUES(?,?,?,?)").run(wake.deliveryId,worker,run.runId,JSON.stringify(input));
                return {wake,run,input};
            }
            return undefined;
        });
    }

    /**
     * 消费一个已持久唤醒，在真实委派子进程推进同一核心；失败保持待投。模型与仓库工具必须由宿主按配置提供。
     * @returns 无可执行消息时返回 undefined，否则返回已保存的核心检查点。Run 完成不改变 Goal 的验收结论。
     */
    async runWorker(job:Job):Promise<SessionCheckpoint|undefined> {
        const {environmentId:env,goalId:goal,delegationId}=job;
        if(this.roles.getGoal(env,goal).blocked) return undefined;
        const worker=this.roles.getDelegation(env,goal,delegationId).workerId;
        const command=this.prepareCommand(job,worker,this.messages.pendingWakes(env,goal,worker));
        if(!command) return undefined;
        const {run,wake,input}=command;
        const workspace=await this.workers.prepare(run,job.mount);
        const external=await job.ports({run,workspace,toolDescriptions:descriptions});
        if(input.kind==="start" && "model" in external && external.model!==input.model) throw new Error("Worker model selection changed during admission");
        const catalog=createCatalogTools(this.catalog,this.roles,{environmentId:env,goalId:goal,delegationId,workerId:worker},
            event=>this.messages.publishCatalog(event),this.workers.artifactWorkspace(run,workspace));
        const changesCheckout=(name:string)=>name==="publish_artifact" || name==="use_artifact_version";
        const mayWrite=async()=>!!(await external.canWriteArtifact?.());
        const builtin=(name:string)=>Object.hasOwn(descriptions,name);
        const doSubscribe=(op:Operation):Data=>transaction(this.db,()=>{
            const prior=this.db.prepare("SELECT run,params,result FROM dispatch_subscriptions WHERE operation=?").get(op.id);
            const encoded=JSON.stringify(op.input);
            if(prior) {
                if(prior.run!==run.runId || prior.params!==encoded) throw new Error("Subscription operation replay mismatch");
                return JSON.parse(String(prior.result)) as Data;
            }
            const wait=waitInput(op.input);
            if(wait.workerId && !this.roles.listDelegations(env,goal).some(w=>w.workerId===wait.workerId)) throw new Error("Wait dependency is outside Goal");
            const match=this.messages.subscribe(env,goal,worker,"wait:"+run.runId,wait.condition) ?? null;
            this.db.prepare("INSERT INTO dispatch_wait_conditions VALUES(?,?) ON CONFLICT(run) DO UPDATE SET params=excluded.params").run(run.runId,encoded);
            this.db.prepare("INSERT INTO dispatch_subscriptions VALUES(?,?,?,?)").run(op.id,run.runId,encoded,JSON.stringify(match));
            return match;
        });
        const routed=wrapRolePorts(this.roles,run,{
            decide:(...args)=>external.decide(...args),
            authorize:async(op,sig)=>changesCheckout(op.name) ? mayWrite() : builtin(op.name) || external.authorize(op,sig),
            execute:async(op,sig)=>{
                // 许可可能在模型决策、授权与文件动作之间改变；在提交或采纳快照前再次核对宿主权限。
                if(changesCheckout(op.name) && !await mayWrite()) throw new Error("Workspace no longer authorized for artifact writes");
                return op.name==="send_trigger" ? this.sendNotice(run,op) : op.name==="subscribe_event" ? doSubscribe(op) : op.name==="read_inbox" ? this.messages.inboxPage(env,goal,worker,op.input) :
                builtin(op.name) ? catalog.execute(op) : external.execute(op,sig);
            },
            receipt:async(op,sig)=>{
                if(op.name==="send_trigger") {
                    const note=this.db.prepare("SELECT result FROM dispatch_control_ops WHERE run=? AND op=? AND name=? AND args=?")
                        .get(run.runId,op.id,op.name,JSON.stringify(op.input));
                    return note ? {output:JSON.parse(String(note.result)) as Data}:undefined;
                }
                if(op.name==="subscribe_event") {
                    const prior=this.db.prepare("SELECT result FROM dispatch_subscriptions WHERE operation=? AND run=? AND params=?").get(op.id,run.runId,JSON.stringify(op.input));
                    return prior ? {output:JSON.parse(String(prior.result)) as Data}:undefined;
                }
                return builtin(op.name) ? catalog.receipt(op) : external.receipt?.(op,sig);
            },
        },[...Object.keys(descriptions),...(external.toolNames??[])]);
        this.messages.running(env,goal,worker,run.runId);
        const authorization=this.db.prepare("SELECT control FROM dispatch_resume WHERE delivery=? AND run=?").get(wake.deliveryId,run.runId);
        let result: SessionCheckpoint;
        try {
            result = await this.workers.advance(run,workspace,input,routed,wake.deliveryId,
                authorization ? JSON.parse(String(authorization.control)) as DelegationControl:undefined);
        } catch (error) {
            // 已受理的暂停或取消会中止在途调用，不能由此把整个 Goal 标成执行失败。
            if (this.roles.getRun(run.runId).state === "finished" ||
                this.messages.progress(env,goal,worker).state === "paused") return undefined;
            throw error;
        }
        transaction(this.db,()=>{
            const p=result.position;
            const summary=p.kind==="completed" ? p.answer : p.kind==="waiting" ? p.question : p.kind==="stopped" ? p.reason : p.kind;
            this.db.prepare(`INSERT INTO dispatch_result VALUES(?,?,?,?) ON CONFLICT(run) DO UPDATE SET
                revision=excluded.revision,position=excluded.position,summary=excluded.summary`).run(run.runId,result.revision,p.kind,summary);
            this.db.prepare("INSERT INTO dispatch_receipts VALUES(?,?,?,?) ON CONFLICT DO NOTHING").run(run.runId,result.revision,p.kind,summary);
            this.messages.ackWake(env,goal,worker,wake.deliveryId);
            if(wake.kind==="delivery.review") {
                for(const older of this.messages.pendingWakes(env,goal,worker))
                    if(older.kind==="delegation.assigned" && Number(older.deliveryId)<Number(wake.deliveryId))
                        this.messages.ackWake(env,goal,worker,older.deliveryId);
            }
            if(wake.kind==="delegation.resume") {
                const handled=this.db.prepare("SELECT delivery FROM dispatch_commands WHERE worker=? AND run=? AND CAST(delivery AS INTEGER)<?")
                    .all(worker,run.runId,Number(wake.deliveryId));
                for(const row of handled) this.messages.ackWake(env,goal,worker,String(row.delivery));
            }
            const supervisor=this.roles.ensureEnvironment(env).supervisorId;
            this.messages.dispatch(worker,{environmentId:env,goalId:goal,id:JSON.stringify([run.runId,result.revision]),kind:"worker.report",
                targetId:supervisor,subjectId:delegationId,version:run.runId});
            if(p.kind==="completed"||p.kind==="stopped") {
                this.roles.finishRun(run.runId);
                // 不能把执行期间新到、尚未检查的消息算成已读。
                if(!this.messages.idle(env,goal,worker,run.runId,wake.deliveryId,()=>this.catalog.listRequests(env,goal).some(r=>
                    r.state==="open" || (r.state==="invited" && r.invitedWorkerId===worker)))) this.messages.releaseRun(env,goal,worker,run.runId);
            } else if(p.kind==="waiting") {
                const wait=this.waitCondition(run.runId);
                if(wait) this.messages.wait(env,goal,worker,run.runId,wait.condition,wait.workerId);
                else this.messages.waitForReply(env,goal,worker,run.runId);
            }
        });
        return result;
    }
}

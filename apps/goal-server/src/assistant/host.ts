import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync } from "node:fs";
import { realpath } from "node:fs/promises";
import { join } from "node:path";
import type { BrowserAssistantCommand, BrowserAssistantSnapshot } from "../../../../packages/web-contracts/src/index";
import { EnvironmentRoles, GoalAdmissionError } from "../coordination/roles";
import { EnvironmentDispatch } from "../coordination/dispatch";
import { createProductionWorkerPorts } from "../coordination/production-worker";
import { createCandidateVerifier, createDeliveryTools, deliveryToolDescriptions, type CandidateVerifier } from "../runtime";
import type { LocalHost } from "../local-host";
import type { ProjectRegistry } from "../project-registry";
import { mainFolderPath } from "../project-folders";
import { AssistantConflict, AssistantInbox } from "./inbox";
import { desktopAssistantRoutes, type AssistantEnvironmentPort } from "./routes";
import { AssistantChecks } from "./checks";

type Execution = BrowserAssistantSnapshot["goals"][number]["execution"];
type Model = NonNullable<BrowserAssistantSnapshot["goals"][number]["model"]>;
type Mount = {environmentId:string;goalId:string;repositoryId:string;root:string;execution:Execution};
const confirmable=new Set(["write_file","edit_file","apply_patch"]);
const loadSql = "SELECT environmentId,goalId,repositoryId,root,execution FROM assistant_mounts";

/** 按 Goal 绑定登记时的仓库，不允许换一个同名目录冒充原授权。旧项目不因安装新版而启动任何运行。 */
class AssistantHost implements AssistantEnvironmentPort {
    readonly roles: EnvironmentRoles;
    readonly inbox: AssistantInbox;
    readonly dispatch: EnvironmentDispatch;
    private readonly active = new Map<string,Promise<void>>();
    private readonly patrols = new Map<string,Promise<void>>();
    private readonly authorized = new Map<string,string>();
    private readonly mountRefreshes = new Map<string,Promise<NonNullable<Awaited<ReturnType<ProjectRegistry["findById"]>>>>>();
    private readonly clock: ReturnType<typeof setInterval>;
    private readonly stop = new AbortController();
    private readonly checks: AssistantChecks;
    private readonly verify: CandidateVerifier | undefined;

    constructor(private readonly db:DatabaseSync, directory:string,
        private readonly registry:ProjectRegistry, private readonly host:LocalHost, verifierFactory:typeof createCandidateVerifier) {
        db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
        this.roles = new EnvironmentRoles(db);
        this.inbox = new AssistantInbox(db,this.roles);
        this.dispatch = new EnvironmentDispatch(db,this.roles,directory,(env,goal,repo) => {
            const captured = this.authorized.get(JSON.stringify([env,goal,repo]));
            const bound = this.dispatch.workers.repository(env,goal,repo);
            if (!captured || !bound || bound.root !== captured) throw new Error("No authorized repository binding");
            return bound;
        });
        db.exec(`CREATE TABLE IF NOT EXISTS assistant_mounts(environmentId TEXT NOT NULL,goalId TEXT PRIMARY KEY,
            repositoryId TEXT NOT NULL,root TEXT NOT NULL,intent TEXT NOT NULL,execution TEXT NOT NULL) STRICT;
            CREATE TABLE IF NOT EXISTS assistant_goal_models(goal TEXT PRIMARY KEY REFERENCES assistant_mounts(goalId), connection TEXT NOT NULL, model TEXT NOT NULL) STRICT;
            CREATE TABLE IF NOT EXISTS assistant_effect_receipts(
              env TEXT NOT NULL, goal TEXT NOT NULL, delegation TEXT NOT NULL, run TEXT NOT NULL, generation TEXT NOT NULL,
              operation TEXT NOT NULL, revision INTEGER NOT NULL, tool TEXT NOT NULL, observed TEXT NOT NULL,
              PRIMARY KEY(run,operation)) STRICT;`);
        this.checks = new AssistantChecks(db);
        this.verify = verifierFactory(runId => this.grants(runId));
        this.clock = setInterval(() => this.tick(),3000);
        this.clock.unref();
    }

    /** 决策仅允许已认证的用户入口；事务内固化投递意图后再唤醒执行器。 */
    async command(env:string, command:BrowserAssistantCommand) {
        if (command.kind==="delegate") {
            const entry=await this.registry.findById(env);
            const folder=entry?.folders.find(f=>f.folderId===entry.mainFolderId);
            if (!folder) throw new AssistantConflict("Select a registered main folder");
            const root=await realpath(folder.path).catch(()=>undefined);
            if(!root) throw new AssistantConflict("Main folder is unavailable");
            if (command.checks && !this.verify) throw new AssistantConflict("Candidate check execution is unavailable");
            const intent=JSON.stringify([command.objective,command.acceptanceCriteria,command.maxRequests,
                ...(command.model?[command.model.name,command.model.modelId]:[]),...(command.checks?[command.checks]:[])]);
            this.db.exec("BEGIN IMMEDIATE");
            try {
                const prior=this.db.prepare("SELECT environmentId,intent FROM assistant_mounts WHERE goalId=?").get(command.requestId);
                if(prior && (prior.environmentId!==env || prior.intent!==intent)) throw new AssistantConflict("Submission conflicts with prior intent");
                this.dispatch.submit({environmentId:env,goalId:command.requestId,objective:command.objective,
                    acceptanceCriteria:command.acceptanceCriteria,maxRequests:command.maxRequests});
                this.db.prepare("INSERT INTO assistant_mounts VALUES(?,?,?,?,?,'queued') ON CONFLICT(goalId) DO NOTHING")
                    .run(env,command.requestId,folder.folderId,root,intent);
                if(command.model) this.bindGoalModel(command.requestId,command.model);
                if(command.checks) this.checks.bind(command.requestId,command.checks);
                this.db.exec("COMMIT");
            } catch(error) { this.db.exec("ROLLBACK"); throw error; }
        } else {
            if(!this.mount(env,command.goalId)) throw new AssistantConflict("Unknown Goal");
            if (command.kind==="control") {
                try {this.dispatch.controlByUser({environmentId:env,...command});}
                catch {throw new AssistantConflict("Worker control is stale or unavailable");}
            } else if (command.kind==="confirm_effect") this.confirmEffect(env,command);
            else if (command.kind==="answer") this.inbox.answer(env,command.goalId,command.decisionId,command.approved);
            else {
                if(this.roles.getGoal(env,command.goalId).blocked) throw new AssistantConflict("Decision required");
                if(command.model) this.bindGoalModel(command.goalId,command.model);
            }
            this.db.prepare("UPDATE assistant_mounts SET execution='queued' WHERE goalId=? AND execution='needs_attention'").run(command.goalId);
        }
        this.tick();
    }

    /** 按实际登记和所选目标投影公开信息，不复制模型历史或凭证。 */
    snapshot(environmentId:string):BrowserAssistantSnapshot {
        return {environmentId,checksAvailable:!!this.verify,goals:this.roles.listGoals(environmentId).flatMap(g=>{
            const mount=this.mount(environmentId,g.goalId);
            if(!mount) return [];
            const result=this.dispatch.status(environmentId,g.goalId);
            return [{goalId:g.goalId,objective:g.objective,acceptanceCriteria:g.acceptanceCriteria,maxRequests:g.maxRequests,
                usedRequests:g.usedRequests,blocked:g.blocked,execution:mount.execution,verdict:result.state,model:this.goalModel(g.goalId)??null,
                checks:this.checks.original(g.goalId),evidence:result.evidence??[],
                workers:this.roles.listDelegations(environmentId,g.goalId).map(d=>{
                    const run=this.roles.activeWorkerRun(d.delegationId);
                    const ref=run && this.dispatch.workers.current(run);
                    const unknown=run && ref ? this.dispatch.workers.unknownOperation(run):undefined;
                    return {delegationId:d.delegationId,responsibility:d.responsibility,
                        state:this.dispatch.messages.progress(environmentId,g.goalId,d.workerId).state,
                        report:this.dispatch.latestReport(d)??null,
                        control:ref?{runId:ref.runId,generation:ref.generation,unknown:unknown && confirmable.has(unknown.tool)?unknown:null}:null};
                }),
                candidates:Object.entries(result.candidates).map(([repositoryId,commit])=>({repositoryId,commit})),
                decisions:this.inbox.list(environmentId,g.goalId)}];
        })};
    }

    private confirmEffect(env:string, c:Extract<BrowserAssistantCommand,{kind:"confirm_effect"}>) {
        this.db.exec("SAVEPOINT assistant_observed");
        try {
            const old=this.db.prepare("SELECT * FROM assistant_effect_receipts WHERE run=? AND operation=?").get(c.runId,c.operationId);
            if(old) {
                if(old.env!==env || old.goal!==c.goalId || old.delegation!==c.delegationId || old.generation!==c.generation ||
                    old.revision!==c.revision || old.observed!==c.observed) throw new AssistantConflict("Conflicting observation");
            } else {
                const d=this.roles.listDelegations(env,c.goalId).find(d=>d.delegationId===c.delegationId);
                const run=d && this.roles.activeWorkerRun(d.delegationId);
                if(!run || run.runId!==c.runId || this.dispatch.workers.current(run)?.generation!==c.generation)
                    throw new AssistantConflict("Stale observation");
                const op=this.dispatch.workers.unknownOperation(run);
                if(!op || op.revision!==c.revision || op.operationId!==c.operationId || !confirmable.has(op.tool)) throw new AssistantConflict("Operation is not awaiting an observation");
                this.db.prepare("INSERT INTO assistant_effect_receipts VALUES(?,?,?,?,?,?,?,?,?)")
                    .run(env,c.goalId,c.delegationId,c.runId,c.generation,c.operationId,c.revision,op.tool,c.observed);
                if(this.roles.getGoal(env,c.goalId).blocked) throw new AssistantConflict("Decision required before resuming");
                this.dispatch.notifyResume({environmentId:env,goalId:c.goalId,delegationId:c.delegationId,decisionId:JSON.stringify(["observed",c.runId,c.operationId])});
            }
            this.db.exec("RELEASE assistant_observed");
        } catch(error) {this.db.exec("ROLLBACK TO assistant_observed; RELEASE assistant_observed");throw error;}
    }

    async refreshBindings(env:string) {
        for(const row of this.db.prepare(loadSql+" WHERE environmentId=?").all(env) as Mount[])
            await this.authorizeMount(row).catch(()=>undefined);
    }

    private grants(runId:string) {
        const run=this.roles.getRun(runId);
        if (run.role!=="worker" || run.state!=="active" || !this.dispatch.delivery.isReviewRun(runId)) return undefined;
        const mount=this.mount(run.environmentId,run.goalId);
        if (!mount) return undefined;
        return this.checks.grants(run.goalId,mount.repositoryId,this.roles.getGoal(run.environmentId,run.goalId).acceptanceCriteria);
    }

    private goalModel(goalId:string):Model|undefined {
        const row=this.db.prepare("SELECT connection,model FROM assistant_goal_models WHERE goal=?").get(goalId);
        return row ? {name:String(row.connection),modelId:String(row.model)} : undefined;
    }

    /** 新委派显式选型。未选型的旧草稿可补选一次，既有工作不能默默改用另一连接。 */
    private bindGoalModel(goalId:string, model:Model) {
        this.db.prepare("INSERT INTO assistant_goal_models VALUES(?,?,?) ON CONFLICT DO NOTHING").run(goalId,model.name,model.modelId);
        const saved=this.goalModel(goalId);
        if(saved?.name!==model.name || saved.modelId!==model.modelId) throw new AssistantConflict("Original Goal model is immutable");
    }

    private mount(env:string,goal:string) {
        return this.db.prepare(loadSql+" WHERE environmentId=? AND goalId=?").get(env,goal) as Mount|undefined;
    }

    /** 读取登记表而不是信任客户端提供的路径；目录移走或取消挂载时停止，不跟随到新仓库。 */
    private async authorizeMount(mount:Mount) {
        const key=JSON.stringify([mount.environmentId,mount.goalId,mount.repositoryId]);
        const existing=this.mountRefreshes.get(key);
        if (existing) return existing;
        // 轮询快照与工具执行可同时核对同一挂载。核对同一登记期间不能人为制造一次撤权。
        const refresh=(async()=>{
            try {
                const entry=await this.registry.findById(mount.environmentId);
                const folder=entry?.folders.find(f=>f.folderId===mount.repositoryId);
                if (!entry || !folder || (await realpath(folder.path).catch(()=>undefined))!==mount.root) {
                    throw new Error("Registered repository is unavailable");
                }
                this.authorized.set(key,mount.root);
                return entry;
            } catch(error) {
                this.authorized.delete(key);
                throw error;
            }
        })();
        this.mountRefreshes.set(key,refresh);
        try {return await refresh;}
        finally {this.mountRefreshes.delete(key);}
    }

    private async run(m:Mount) {
        const env=m.environmentId,goal=m.goalId;
        const list=this.roles.listDelegations(env,goal);
        const ready=list.filter(d=>this.dispatch.messages.pendingWakes(env,goal,d.workerId).length);
        if(!ready.length || this.stop.signal.aborted) return;
        const entry=await this.authorizeMount(m);
        const project=await this.host.openProject({projectId:env,mainFolderRoot:mainFolderPath(entry)??null});
        const choice=this.goalModel(goal);
        if(!choice) throw new Error("No model selected for this Goal");
        const model=await project.coordinationModelId(choice);
        this.db.prepare("UPDATE assistant_mounts SET execution='running' WHERE goalId=?").run(goal);
        const outcomes=await Promise.allSettled(ready.map(async d=>{
            const active=()=>!this.stop.signal.aborted && !this.roles.getGoal(env,goal).blocked;
            if(!active()) return;
            await this.dispatch.runWorker({environmentId:env,goalId:goal,delegationId:d.delegationId,model,
                mount:{repositoryId:m.repositoryId,projectRoot:m.root},ports:async ({run,workspace,toolDescriptions})=>{
                    const verify=this.verify && this.grants(run.runId) ? this.verify : undefined;
                    const delivery=createDeliveryTools({delivery:this.dispatch.delivery,runId:run.runId,role:run.role,...(verify?{verify}:{})});
                    const p=await createProductionWorkerPorts({
                        coordinationWorkerToolNames:()=>project.coordinationWorkerToolNames(),
                        coordinationModel:(r,tools)=>project.coordinationModel(r,tools,choice),
                    },run,workspace,toolDescriptions,[{...delivery,descriptions:Object.fromEntries(delivery.names.map(name=>[name,deliveryToolDescriptions[name as keyof typeof deliveryToolDescriptions]]))}]);
                    return {...p,canWriteArtifact:async()=>{
                        if(!active()) return false;
                        await this.authorizeMount(m);
                        return (await project.coordinationWorkerToolNames()).includes("write_file");
                    },decide:async(cp,sig)=>{
                        this.stop.signal.throwIfAborted();
                        return p.decide(cp,sig?AbortSignal.any([sig,this.stop.signal]):this.stop.signal);
                    },authorize:async(op,sig)=>{
                        if(!active()) return false;
                        await this.authorizeMount(m);
                        return this.inbox.permitsOperation({environmentId:env,goalId:goal,delegationId:d.delegationId},op) && p.authorize(op,sig);
                    },receipt:async(op,sig)=>{
                        const receipt=await p.receipt?.(op,sig);
                        if(receipt || !confirmable.has(op.name)) return receipt;
                        const observed=this.db.prepare("SELECT observed FROM assistant_effect_receipts WHERE env=? AND goal=? AND delegation=? AND run=? AND operation=? AND tool=?")
                            .get(env,goal,d.delegationId,run.runId,op.id,op.name)?.observed;
                        return typeof observed==="string" ? {output:{kind:"user_observed",observed}} : undefined;
                    },execute:async(op,sig)=>{
                        if(!active() || !this.inbox.permitsOperation({environmentId:env,goalId:goal,delegationId:d.delegationId},op)) throw new Error("Goal is no longer authorized");
                        await this.authorizeMount(m);
                        return p.execute(op,sig);
                    }};
                }});
        }));
        const failed=outcomes.find(r=>r.status==="rejected");
        if(failed?.status==="rejected") throw failed.reason;
        this.db.prepare("UPDATE assistant_mounts SET execution='idle' WHERE goalId=?").run(goal);
    }

    tick() {
        if(this.stop.signal.aborted) return;
        const rows=this.db.prepare(loadSql+" ORDER BY rowid").all() as Mount[];
        const environments=new Set(rows.map(m=>m.environmentId));
        const skipped=new Set<string>();
        for (const env of environments) {
            try { this.inbox.publishResumes(a=>this.dispatch.notifyResume(a),env); }
            catch { skipped.add(env);continue; } // 未落盘的通知留给下次定时恢复；不运行该环境。
            if (!this.patrols.has(env)) {
                const work=this.patrol(env,rows.filter(m=>m.environmentId===env)).catch(()=>{
                    // 巡检下次仍能恢复未确认的投递，不能冒充验收通过。
                }).finally(()=>this.patrols.delete(env));
                this.patrols.set(env,work);
            }
        }
        for(const m of rows) {
            if(skipped.has(m.environmentId) || this.active.has(m.goalId) || m.execution==="needs_attention" || this.roles.getGoal(m.environmentId,m.goalId).blocked) continue;
            const work=this.run(m).catch(error=>{
                if(this.stop.signal.aborted) return;
                const g=this.roles.getGoal(m.environmentId,m.goalId);
                const denied=g.blocked || g.usedRequests>=g.maxRequests || error instanceof GoalAdmissionError;
                this.db.prepare("UPDATE assistant_mounts SET execution=? WHERE goalId=?").run(denied?"idle":"needs_attention",m.goalId);
            }).finally(()=>this.active.delete(m.goalId));
            this.active.set(m.goalId,work);
        }
    }

    private async patrol(env:string,mounts:Mount[]) {
        // 只轮询本入口委派的环境。项目未打开且没有新报告或真实待处理事项时不启动模型。
        const active = mounts.filter(m => {
            const goal = this.roles.getGoal(env,m.goalId);
            // 最后一次请求在发出前已经扣费。等在途 Worker 保存回答或工具结果后再请求加额。
            const finishing = this.active.has(m.goalId) && goal.usedRequests >= goal.maxRequests;
            return !finishing && m.execution !== "needs_attention" && !goal.blocked;
        });
        if(!active.length) return;
        const supervisor=this.roles.ensureEnvironment(env).supervisorId;
        const reports=active.some(m=>this.dispatch.hasPendingSupervisor(env,m.goalId) || this.dispatch.messages.pendingWakes(env,m.goalId,supervisor).length>0);
        const findings=await this.dispatch.patrol(env,()=>{});
        if(!reports && !findings.length) return;
        const allowed:string[]=[];
        for(const m of active) {
            try {await this.authorizeMount(m);allowed.push(m.goalId);}
            catch {this.db.prepare("UPDATE assistant_mounts SET execution='needs_attention' WHERE goalId=?").run(m.goalId);}
        }
        if(!allowed.length) return;
        const entry=await this.registry.findById(env);
        if(!entry || this.stop.signal.aborted) return;
        const project=await this.host.openProject({projectId:env,mainFolderRoot:mainFolderPath(entry)??null});
        await this.dispatch.patrolProject(env,{coordinationModel:(r,tools)=>{
            const choice=r.environmentId===env && allowed.includes(r.goalId) ? this.goalModel(r.goalId):undefined;
            if(!choice) throw new Error("No model selected for this Goal");
            return project.coordinationModel(r,tools,choice);
        }},this.inbox,this.stop.signal,allowed,async goalId=>{
            const mount=this.mount(env,goalId);
            if (!mount) throw new Error("Unknown Goal mount");
            await this.authorizeMount(mount);
        });
    }

    async close() {
        clearInterval(this.clock);
        this.stop.abort();
        await Promise.allSettled([...this.active.values(),...this.patrols.values()]);
        this.db.close();
    }
}

/** 旧版本未登记协作 Goal 时不创建数据库；sidecar 重启后恢复已授权的任务，不需要打开弹窗。 */
export function createDesktopAssistant(home:string,registry:ProjectRegistry,host:LocalHost,verifierFactory:typeof createCandidateVerifier=createCandidateVerifier) {
    const file=join(home,"coordination.sqlite");
    let instance:AssistantHost|undefined;
    const open=()=>{
        if(!instance) {
            mkdirSync(home,{recursive:true,mode:0o700});
            const db=new DatabaseSync(file);
            try { instance=new AssistantHost(db,home,registry,host,verifierFactory); } catch(error){db.close();throw error;}
        }
        return instance;
    };
    return {
        middleware:desktopAssistantRoutes(async env=>{
            if(!await registry.findById(env)) return undefined;
            const service=open(); await service.refreshBindings(env); return service;
        }),
        start:()=>{if(existsSync(file)) open().tick();},
        close:async()=>{await instance?.close();},
    };
}

import { createHash, randomUUID } from "node:crypto";
import type { Data, Operation } from "../../../../packages/agent-execution/src/index.js";
import type { DatabaseSync } from "node:sqlite";
import type { ArtifactRef, GoalCatalog, PublishedArtifact } from "../coordination/catalog.js";
import type { EnvironmentRoles } from "../coordination/roles.js";
import { goalIntegrationBranch } from "./delegation-workspace.js";
import { advanceIntegration, applyIncrement, inCandidateCheckout, integrationTip } from "./delivery-git.js";
import type { DeliveryRepository } from "./delivery-git.js";

type Scope = { environmentId: string; goalId: string };
type Notice = Scope & {id: string; kind: "delivery.rework" | "delivery.evidence" | "delivery.review"; targetId: string; subjectId: string; version?: string; text?:string};
type DeliveryPorts = {
    roles: Pick<EnvironmentRoles, "getRun" | "getGoal" | "getDelegation" | "beginRun" | "createDelegation">;
    catalog: Pick<GoalCatalog, "getArtifact" | "getVersion" | "latestVersion">;
    repository: (environmentId: string, goalId: string, repoId: string) => Omit<DeliveryRepository, "branch">;
    /** 必须同步写入共享事务，重复 id 不得再唤醒。 */
    emit: (notice: Notice) => void;
};

/** 每条结果只对应 Goal 的一个原始验收标准；evidence 是可回查的检查结果，而非 Run 结束状态。 */
export type CriterionEvidence = { readonly criterion: string; readonly passed: boolean; readonly evidence: string };
type Snapshot = { commits: Record<string,string>; versions: ArtifactRef[]; required: ArtifactRef[]; criteria: string[] };
type ReviewRow = {id:string; supervisor:string; verifier:string; worker:string; snapshot:string; state:string; evidence:string|null};
type Receipt = {repo:string; previous:string; next:string; artifact:string; version:number; removed:string};
type Integrated = {artifact:string; version:number; repo:string};
type IntegrationResult = {status: "integrated"; commit:string} | {status:"waiting" | "conflict" | "stale"; reason:string};
type Selection = {state:"unreviewed" | "pending" | "failed" | "stale" | "accepted"; reviewId?:string; candidates:Readonly<Record<string,string>>; evidence?:readonly CriterionEvidence[]};

const params = (s:Scope) => [s.environmentId,s.goalId] as const;
const key = (r:ArtifactRef) => JSON.stringify([r.artifactId,r.version]);
const refs = (a:Pick<PublishedArtifact,"artifactId"|"version">):ArtifactRef => ({artifactId:a.artifactId,version:a.version});
function transaction<T>(db:DatabaseSync, work:()=>T):T {
    db.exec("BEGIN IMMEDIATE");
    try { const result=work(); db.exec("COMMIT"); return result; }
    catch (error) {db.exec("ROLLBACK"); throw error;}
}

/**
 * 管理 Goal 内的增量集成、独立验收和裁决。所有模型操作均由宿主绑定的 Run 身份进入。
 * @remarks SQLite 记录待提交的 Git 引用交换，重启时只恢复至原值或目标值；
 * 外部变动不会被强制覆盖。仓库和分支由宿主授权，发布物不指定绝对路径。
 * @example
 * const delivery = new GoalDelivery(db, hostPorts);
 * const result = delivery.integrate(supervisorRunId, { artifactId: "api", version: 1 });
 */
export class GoalDelivery {
    constructor(private readonly db:DatabaseSync, private readonly ports:DeliveryPorts) {
        db.exec(`
            CREATE TABLE IF NOT EXISTS delivery_tips (
                env TEXT NOT NULL, goal TEXT NOT NULL, repo TEXT NOT NULL, tip TEXT NOT NULL,
                PRIMARY KEY(env,goal,repo)
            );
            CREATE TABLE IF NOT EXISTS delivery_integrated (
                env TEXT NOT NULL, goal TEXT NOT NULL, repo TEXT NOT NULL, artifact TEXT NOT NULL, version INTEGER NOT NULL,
                UNIQUE(env,goal,artifact)
            );
            CREATE TABLE IF NOT EXISTS delivery_pending_refs (
                env TEXT NOT NULL, goal TEXT NOT NULL, repo TEXT NOT NULL, previous TEXT NOT NULL, next TEXT NOT NULL,
                artifact TEXT NOT NULL, version INTEGER NOT NULL, removed TEXT NOT NULL, PRIMARY KEY(env,goal,repo)
            );
            CREATE TABLE IF NOT EXISTS delivery_queue (
                env TEXT NOT NULL, goal TEXT NOT NULL, artifact TEXT NOT NULL, version INTEGER NOT NULL,
                PRIMARY KEY(env,goal,artifact,version)
            );
            CREATE TABLE IF NOT EXISTS delivery_tool_receipts (
                run TEXT NOT NULL, operation TEXT NOT NULL, name TEXT NOT NULL, input TEXT NOT NULL, output TEXT,
                PRIMARY KEY(run,operation)
            );
            CREATE TABLE IF NOT EXISTS delivery_reviews (
                id TEXT PRIMARY KEY, env TEXT NOT NULL, goal TEXT NOT NULL, supervisor TEXT NOT NULL,
                verifier TEXT UNIQUE NOT NULL, worker TEXT NOT NULL, snapshot TEXT NOT NULL, state TEXT NOT NULL,
                evidence TEXT
            );
        `);
    }

    /** 核对宿主 Run 与原操作参数，只返回已提交结果；未确认的副作用没有成功收据。 */
    receipt(runId:string,op:Operation):{output:Data}|undefined {
        this.ports.roles.getRun(runId);
        const row=this.db.prepare("SELECT name,input,output FROM delivery_tool_receipts WHERE run=? AND operation=?").get(runId,op.id);
        if (!row) return undefined;
        if (row.name!==op.name || row.input!==JSON.stringify(op.input)) throw new Error("Delivery operation identity conflict");
        return typeof row.output==="string" ? {output:JSON.parse(row.output) as Data} : undefined;
    }
    /** 先登记操作，后保存结果。跨进程中断且结果未知时阻止盲目重放。 */
    async executeOnce(runId:string,op:Operation,action:()=>Promise<Data>):Promise<Data> {
        const prior=this.receipt(runId,op);
        if (prior) return prior.output;
        const inserted=this.db.prepare("INSERT OR IGNORE INTO delivery_tool_receipts VALUES(?,?,?,?,NULL)")
            .run(runId,op.id,op.name,JSON.stringify(op.input));
        if (!inserted.changes) throw new Error("Previous delivery operation has an unknown result");
        const output=await action();
        this.db.prepare("UPDATE delivery_tool_receipts SET output=? WHERE run=? AND operation=?").run(JSON.stringify(output),runId,op.id);
        return output;
    }

    private actor(runId:string, role:"worker"|"supervisor") {
        const run = this.ports.roles.getRun(runId);
        if (run.role !== role || run.state !== "active" || !run.goalId) throw new Error("Delivery operation is not authorized for this run");
        return {...run, goalId:run.goalId};
    }
    private repo(s:Scope, repoId:string):DeliveryRepository {
        return {...this.ports.repository(...params(s),repoId),branch:goalIntegrationBranch(...params(s))};
    }
    private integrated(s:Scope):Integrated[] {
        return this.db.prepare("SELECT artifact,version,repo FROM delivery_integrated WHERE env=? AND goal=? ORDER BY rowid")
            .all(...params(s)) as Integrated[];
    }
    private version(s:Scope, ref:ArtifactRef):PublishedArtifact {
        const version=this.ports.catalog.getVersion(...params(s),ref);
        if (!version) throw new Error("Unknown published artifact version");
        return version;
    }
    private isCurrent(s:Scope, v:PublishedArtifact, checked = new Set<string>()):boolean {
        if (this.ports.catalog.latestVersion(...params(s),v.artifactId)?.version !== v.version) return false;
        if (checked.has(key(v))) return true;
        checked.add(key(v));
        return v.dependsOn.every(ref=>this.isCurrent(s,this.version(s,ref),checked));
    }
    private rework(s:Scope,version:PublishedArtifact,cause:string,text?:string) {
        const owner = this.ports.catalog.getArtifact(...params(s), version.artifactId);
        if (!owner) throw new Error("Cannot dispatch rework for an undeclared artifact");
        this.notice(s,"delivery.rework",owner.publisherId,version.artifactId,cause,version.version,text);
    }
    private staleVersion(s:Scope,version:PublishedArtifact) {
        const affected=new Map<string,number|undefined>();
        const visit=(v:PublishedArtifact)=>{
            if (affected.has(v.artifactId)) return;
            affected.set(v.artifactId,this.ports.catalog.latestVersion(...params(s),v.artifactId)?.version);
            for (const dep of v.dependsOn) visit(this.version(s,dep));
        };
        visit(version);
        this.rework(s,version,"replaced:"+JSON.stringify([...affected.entries()].sort(([a],[b])=>a.localeCompare(b))));
    }
    private notice(s:Scope, kind:Notice["kind"], targetId:string, subjectId:string, cause:string, version?:number, text?:string) {
        const id=createHash("sha256").update(JSON.stringify([...params(s),kind,targetId,subjectId,version,cause])).digest("hex");
        this.ports.emit({environmentId:s.environmentId,goalId:s.goalId,id,kind,targetId,subjectId,...(version === undefined ? {} : {version:String(version)}),...(text===undefined?{}:{text})});
    }

    private finishPending(s:Scope):void {
        transaction(this.db,()=>{
            const pending=this.db.prepare("SELECT * FROM delivery_pending_refs WHERE env=? AND goal=? ORDER BY repo").all(...params(s)) as Receipt[];
            for (const row of pending) {
                advanceIntegration(this.repo(s,row.repo),row.previous,row.next);
                const removed:unknown=JSON.parse(row.removed);
                if (!Array.isArray(removed) || !removed.every(v=>typeof v==="string"))
                    throw new Error("Invalid integration receipt");
                for (const id of removed) {
                    const old=this.integrated(s).find(r=>r.artifact===id);
                    if (!old) continue;
                    const v=this.version(s,{artifactId:id,version:old.version});
                    this.db.prepare("DELETE FROM delivery_integrated WHERE env=? AND goal=? AND artifact=?").run(...params(s),id);
                    if (id!==row.artifact) this.staleVersion(s,v);
                }
                this.db.prepare("INSERT INTO delivery_integrated(env,goal,repo,artifact,version) VALUES(?,?,?,?,?)")
                    .run(...params(s),row.repo,row.artifact,row.version);
                this.db.prepare("INSERT INTO delivery_tips VALUES(?,?,?,?) ON CONFLICT(env,goal,repo) DO UPDATE SET tip=excluded.tip")
                    .run(...params(s),row.repo,row.next);
                this.db.prepare("DELETE FROM delivery_pending_refs WHERE env=? AND goal=? AND repo=?").run(...params(s),row.repo);
                // Advancing a different repository may invalidate consumers in this one.
                for (const item of this.integrated(s)) {
                    const v=this.version(s,{artifactId:item.artifact,version:item.version});
                    if (!this.isCurrent(s,v)) this.staleVersion(s,v);
                }
            }
        });
    }

    /** 集成单个最新发布版本；依赖未就绪暂缓，版本失效或 Git 冲突则通知原执行者，原引用保持不动。 */
    integrate(supervisorRunId:string, ref:ArtifactRef):IntegrationResult {
        const s=this.actor(supervisorRunId,"supervisor");
        this.version(s,ref);
        this.db.prepare("INSERT OR IGNORE INTO delivery_queue VALUES(?,?,?,?)").run(...params(s),ref.artifactId,ref.version);
        const result=this.applyQueued(s,ref);
        this.resumeIntegrations(supervisorRunId);
        return result;
    }

    /** 进程重启或依赖合入后重试持久队列；没有可推进的版本时立即结束。 */
    resumeIntegrations(supervisorRunId:string):void {
        const s=this.actor(supervisorRunId,"supervisor");
        this.finishPending(s);
        let changed:boolean;
        do {
            changed=false;
            const queue=this.db.prepare("SELECT artifact,version FROM delivery_queue WHERE env=? AND goal=? ORDER BY rowid")
                .all(...params(s)) as {artifact:string;version:number}[];
            for (const r of queue) {
                if (this.applyQueued(s,{artifactId:r.artifact,version:r.version}).status!=="waiting") changed=true;
            }
        } while(changed);
    }

    private applyQueued(s:Scope,ref:ArtifactRef):IntegrationResult {
        this.finishPending(s);
        const result=transaction(this.db,():IntegrationResult=>{
            if (this.db.prepare("SELECT 1 FROM delivery_pending_refs WHERE env=? AND goal=?").get(...params(s)))
                return {status:"waiting",reason:"Another integration is publishing its receipt"};
            const v=this.version(s,ref);
            if (!this.isCurrent(s,v)) {
                this.staleVersion(s,v);
                return {status:"stale",reason:"Published version or dependency was replaced"};
            }
            const integrated=this.integrated(s);
            const applied=new Set(integrated.map(r=>key({artifactId:r.artifact,version:r.version})));
            if (v.dependsOn.some(r=>!applied.has(key(r)))) return {status:"waiting",reason:"Dependency is not integrated"};
            const repo=this.repo(s,v.repoId);
            const previous=integrationTip(repo);
            const saved=this.db.prepare("SELECT tip FROM delivery_tips WHERE env=? AND goal=? AND repo=?").get(...params(s),v.repoId);
            if ((saved?.tip ?? repo.baseCommit)!==previous) throw new Error("Integration branch does not match its recorded baseline");
            if (applied.has(key(v))) return {status:"integrated",commit:previous};
            const prior = integrated.filter(r=>r.repo===v.repoId).map(r=>this.version(s,{artifactId:r.artifact,version:r.version}));
            const removed = prior.filter(p=>p.artifactId===v.artifactId || !this.isCurrent(s,p)).map(p=>p.artifactId);
            // Rebuild from the authorized base on replacement: stale dependent code must not survive in the new tree.
            const apply = removed.length ? [...prior.filter(p=>!removed.includes(p.artifactId)),v] : [v];
            let next=removed.length ? repo.baseCommit : previous;
            for (const entry of apply) {
                const merged=applyIncrement(repo,next,entry.baseCommit,entry.headCommit);
                if (!merged) {
                    this.rework(s,entry,"conflict:"+previous);
                    return {status:"conflict",reason:"Published increment conflicts with the candidate"};
                }
                next=merged;
            }
            this.db.prepare("INSERT INTO delivery_pending_refs VALUES(?,?,?,?,?,?,?,?)")
                .run(...params(s),v.repoId,previous,next,v.artifactId,v.version,JSON.stringify(removed));
            return {status:"integrated",commit:next};
        });
        this.finishPending(s);
        if (result.status!=="waiting") this.db.prepare("DELETE FROM delivery_queue WHERE env=? AND goal=? AND artifact=? AND version=?")
            .run(...params(s),ref.artifactId,ref.version);
        return result;
    }

    private tips(s:Scope) {
        return this.db.prepare("SELECT repo,tip FROM delivery_tips WHERE env=? AND goal=? ORDER BY repo")
            .all(...params(s)) as {repo:string;tip:string}[];
    }

    private snapshot(s:Scope, required:readonly ArtifactRef[]):Snapshot {
        if (!required.length || new Set(required.map(v=>v.artifactId)).size!==required.length)
            throw new Error("A review needs distinct required artifacts");
        const all=this.integrated(s);
        const versions=all.map(r=>({artifactId:r.artifact,version:r.version})).sort((a,b)=>a.artifactId.localeCompare(b.artifactId));
        const applied=new Set(versions.map(key));
        if (required.some(ref=>!applied.has(key(ref)))) throw new Error("Required version is not integrated");
        for (const ref of versions) {
            const v=this.version(s,ref);
            if (!this.isCurrent(s,v) || v.dependsOn.some(dep=>!applied.has(key(dep)))) throw new Error("Integrated dependency is stale");
        }
        const commits:Record<string,string>=Object.create(null);
        for (const r of this.tips(s)) {
            if (r.tip!==integrationTip(this.repo(s,r.repo))) throw new Error("Candidate branch changed outside the sequencer");
            commits[r.repo]=r.tip;
        }
        return {commits,versions,required:[...required].map(refs),criteria:[...this.ports.roles.getGoal(...params(s)).acceptanceCriteria]};
    }

    /** Supervisor 为该 Goal 的全新独立验收 Run 固定候选提交、产物版本与验收标准。 */
    beginReview(supervisorRunId:string,verifierRunId:string,required:readonly ArtifactRef[]):string {
        const s=this.actor(supervisorRunId,"supervisor"), verifier=this.actor(verifierRunId,"worker");
        if (s.environmentId!==verifier.environmentId || s.goalId!==verifier.goalId) throw new Error("Verifier belongs to a different goal");
        this.finishPending(s);
        return transaction(this.db,()=>{
            return this.reviewDraft(s,verifier,required);
        });
    }

    /** 创建干净会话中的独立验收 Run，并向该验收委派发送绑定 reviewId 的定向通知。 */
    assignReview(supervisorRunId:string,verifierDelegationId:string|undefined,required:readonly ArtifactRef[]) {
        const s=this.actor(supervisorRunId,"supervisor");
        this.finishPending(s);
        return transaction(this.db,()=>{
            // 新验收委派与验收通知一起提交，不能先收到普通派工再争用同一活动 Run。
            const delegationId=verifierDelegationId??this.ports.roles.createDelegation({
                ...s,supervisorId:s.identityId,responsibility:"Independently verify the integrated candidate"
            }).delegationId;
            const verifier=this.ports.roles.beginRun({environmentId:s.environmentId,goalId:s.goalId,
                role:"worker",delegationId});
            const reviewId=this.reviewDraft(s,verifier,required);
            this.notice(s,"delivery.review",verifier.identityId,reviewId,"assigned");
            return {reviewId,verifierRunId:verifier.runId};
        });
    }

    private reviewDraft(s:Scope & {identityId:string},verifier:{identityId:string;runId:string},required:readonly ArtifactRef[]) {
            const snap=this.snapshot(s,required);
            if (snap.versions.some(ref=>this.version(s,ref).publisherId===verifier.identityId))
                throw new Error("Implementer cannot verify the candidate");
            const id=randomUUID();
            this.db.prepare("INSERT INTO delivery_reviews VALUES(?,?,?,?,?,?,?,?,NULL)").run(id,...params(s),s.identityId,verifier.runId,verifier.identityId,JSON.stringify(snap),"pending");
            return id;
    }
    private review(s:Scope,id:string):ReviewRow {
        const row=this.db.prepare("SELECT * FROM delivery_reviews WHERE env=? AND goal=? AND id=?").get(...params(s),id);
        if (!row) throw new Error("Review does not belong to this goal");
        return row as ReviewRow;
    }
    /** 受信唤醒调度器用验收通知定位已建立的目标 Run；不得另开一个带实现者历史的会话。 */
    reviewRun(environmentId:string,goalId:string,id:string):string {
        return this.review({environmentId,goalId},id).verifier;
    }
    private current(s:Scope,r:ReviewRow):boolean {
        const newest = this.db.prepare("SELECT id FROM delivery_reviews WHERE env=? AND goal=? ORDER BY rowid DESC LIMIT 1")
            .get(...params(s));
        if (newest?.id !== r.id) return false;
        const snap=JSON.parse(r.snapshot) as Snapshot;
        try {return JSON.stringify(this.snapshot(s,snap.required))===r.snapshot;}
        catch {return false;}
    }

    /** 只有绑定验收的 Run 获得检查入口。过期或已核验的候选仍拒绝执行，已保存收据可恢复。 */
    isReviewRun(runId:string):boolean {
        const run=this.ports.roles.getRun(runId);
        return run.role==="worker" && run.state==="active" &&
            !!this.db.prepare("SELECT 1 FROM delivery_reviews WHERE verifier=?").get(runId);
    }

    /**
     * 由宿主在授权的验收 Worker 内运行回调；传入独立干净检出的各仓库路径，不继承实现者的历史。
     * 回调应返回每条目标标准的证据。路径只在本次调用有效；返回前再次核对候选与提交。
     */
    async withReviewWorktrees(
        verifierRunId:string,id:string,verify:(directories:Readonly<Record<string,string>>,criteria:readonly string[])=>Promise<readonly CriterionEvidence[]>,
    ):Promise<void> {
        const s=this.actor(verifierRunId,"worker"),row=this.review(s,id);
        if (row.verifier!==verifierRunId || row.state!=="pending" || row.evidence!==null || !this.current(s,row))
            throw new Error("Review is not current or belongs to another verifier");
        const snap=JSON.parse(row.snapshot) as Snapshot;
        const items=Object.entries(snap.commits);
        const dirs:Record<string,string>=Object.create(null);
        const check=async(i:number):Promise<readonly CriterionEvidence[]>=>{
            const item=items[i];
            if (!item) return verify(dirs,snap.criteria);
            const [repo,commit]=item;
            return inCandidateCheckout(this.repo(s,repo),commit,async dir=>{dirs[repo]=dir; return check(i+1);});
        };
        const evidence=await check(0);
        if (!Array.isArray(evidence) || !snap.criteria.length || evidence.length!==snap.criteria.length ||
            snap.criteria.some(c=>evidence.filter(e=>e && e.criterion===c && typeof e.passed==="boolean" && typeof e.evidence==="string" && e.evidence.trim()).length!==1))
            throw new Error("Evidence must identify an observed result for each original criterion");
        transaction(this.db,()=>{
            this.actor(verifierRunId,"worker");
            const active=this.review(s,id);
            if (active.state!=="pending" || active.evidence!==null || !this.current(s,active)) throw new Error("Candidate or review changed during verification");
            this.db.prepare("UPDATE delivery_reviews SET evidence=? WHERE id=?").run(JSON.stringify(evidence),id);
            this.notice(s,"delivery.evidence",row.supervisor,id,"recorded");
        });
    }

    /** 查看指定候选的原始标准、逐项结果及其绑定的仓库提交，供 Supervisor 裁决。 */
    readEvidence(supervisorRunId:string,id:string) {
        const s=this.actor(supervisorRunId,"supervisor"),r=this.review(s,id);
        return {snapshot:JSON.parse(r.snapshot) as Snapshot,
            evidence:r.evidence===null ? undefined : JSON.parse(r.evidence) as CriterionEvidence[],
            current:this.current(s,r), state:r.state};
    }

    /** 仅环境 Supervisor 可裁决；缺失、过期或属于另一候选的证据均不能证明目标达成。 */
    decide(supervisorRunId:string,id:string,decision:"accept"|"return"="accept"):"accepted"|"failed" {
        const s=this.actor(supervisorRunId,"supervisor");
        this.finishPending(s);
        return transaction(this.db,()=>{
            const r=this.review(s,id);
            if (r.supervisor!==s.identityId || r.state!=="pending" || !this.current(s,r) || !r.evidence)
                throw new Error("Review is missing current independent evidence");
            const evidence=JSON.parse(r.evidence) as CriterionEvidence[];
            const state=decision==="accept" && evidence.every(e=>e.passed) ? "accepted" : "failed";
            this.db.prepare("UPDATE delivery_reviews SET state=? WHERE id=?").run(state,id);
            if (state==="failed") for (const ref of (JSON.parse(r.snapshot) as Snapshot).required) {
                const v=this.version(s,ref);
                this.rework(s,v,id,JSON.stringify({reviewId:id,evidence}));
            }
            return state;
        });
    }

    /** 候选提交来自当前集成收据；裁决只适用于被核验的快照，提交或版本替换后返回 stale。 */
    getStatus(environmentId:string,goalId:string):Selection {
        const s={environmentId,goalId};
        const row=this.db.prepare("SELECT * FROM delivery_reviews WHERE env=? AND goal=? ORDER BY rowid DESC LIMIT 1").get(...params(s)) as ReviewRow|undefined;
        const candidates = Object.fromEntries(this.tips(s).map(({repo,tip}) => [repo,tip]));
        if (!row) return {state:"unreviewed",candidates};
        const current=this.current(s,row);
        return {state:current?row.state as "pending"|"failed"|"accepted":"stale",reviewId:row.id,candidates,
            ...(current && row.evidence!==null ? {evidence:JSON.parse(row.evidence) as CriterionEvidence[]}:{})};
    }
}

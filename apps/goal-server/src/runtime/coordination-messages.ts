import { DatabaseSync } from "node:sqlite";

/** 授权收件人从宿主的环境与委派目录取得，不从消息报文取得。 */
type Directory = {
    ensureEnvironment(environmentId: string): { supervisorId: string };
    listGoals(environmentId: string): readonly { goalId: string }[];
    listDelegations(environmentId: string, goalId: string): readonly { delegationId: string; workerId: string }[];
};
type Scope = { environmentId: string; goalId: string };
type Address = Scope & { id: string; subjectId: string; version?: string; text?: string; targetId?: string };
type CatalogKind = "request.open" | "request.invited" | "request.claimed" | "request.reopened" | "artifact.declared" | "artifact.published";
type DirectKind = "delegation.assigned" | "delegation.resume" | "worker.report";
type DeliveryKind = "delivery.rework" | "delivery.evidence" | "delivery.review";
type Kind = CatalogKind | DirectKind | DeliveryKind | "peer.notice" | "worker.idle" | `external.${string}`;
type Progress = "available" | "idle" | "waiting" | "running" | "paused";
export type CoordinationCondition = { kind?: Kind; subjectId?: string; source?: string; version?: string };
export type CoordinationMessage = Address & { kind: Kind; source: string; deliveryId: string };
type Row = { seq: number; source: string; event: string; env: string; goal: string; kind: Kind; subject: string; version: string | null; text:string|null; target: string | null };
type Status = { state: Progress; runId: string | null; waitingOn: string | null };

function transaction<T>(db: DatabaseSync, fn: () => T): T {
    db.exec("SAVEPOINT coordination_messages");
    try {
        const value = fn();
        db.exec("RELEASE coordination_messages");
        return value;
    } catch (error) {
        db.exec("ROLLBACK TO coordination_messages; RELEASE coordination_messages");
        throw error;
    }
}
function message(row: Row): CoordinationMessage {
    return {
        deliveryId: String(row.seq), id: row.event, source: row.source, environmentId: row.env, goalId: row.goal,
        kind: row.kind, subjectId: row.subject, ...(row.text === null ? {}:{text:row.text}), ...(row.version === null ? {} : { version: row.version }),
        ...(row.target === null ? {} : { targetId: row.target }),
    };
}

/**
 * 环境收件箱。事件、投递范围、订阅和待唤醒标记在同一存储事务中落盘；模型不负责路由。
 * @example
 * const messages = new CoordinationMessages(db, roles);
 * const pending = messages.pendingWakes("env", "goal", workerId);
 */
export class CoordinationMessages {
    constructor(private readonly db: DatabaseSync, private readonly directory: Directory) {
        db.exec(`
          CREATE TABLE IF NOT EXISTS coordination_message(
            seq INTEGER PRIMARY KEY, env TEXT NOT NULL, goal TEXT NOT NULL, source TEXT NOT NULL, event TEXT NOT NULL,
            kind TEXT NOT NULL, subject TEXT NOT NULL, version TEXT, text TEXT, target TEXT, UNIQUE(env,goal,source,event)
          ) STRICT;
          CREATE TABLE IF NOT EXISTS coordination_inbox(
            seq INTEGER NOT NULL REFERENCES coordination_message(seq), env TEXT NOT NULL, goal TEXT NOT NULL,
            recipient TEXT NOT NULL, wake TEXT CHECK(wake IN ('pending','delivered')), PRIMARY KEY(seq,recipient)
          ) STRICT;
          CREATE INDEX IF NOT EXISTS coordination_recipient ON coordination_inbox(env,goal,recipient,seq);
          CREATE TABLE IF NOT EXISTS coordination_progress(
            env TEXT NOT NULL,goal TEXT NOT NULL,actor TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN('available','idle','waiting','paused','running')),
            runId TEXT,waitingOn TEXT,PRIMARY KEY(env,goal,actor)
          ) STRICT;
          CREATE TABLE IF NOT EXISTS coordination_subscription(
            env TEXT NOT NULL,goal TEXT NOT NULL,actor TEXT NOT NULL,subscription TEXT NOT NULL,
            kind TEXT,subject TEXT,source TEXT,version TEXT,PRIMARY KEY(env,goal,actor,subscription)
          ) STRICT;
        `);
    }

    private audience(scope: Scope) {
        if (!this.directory.listGoals(scope.environmentId).some(g => g.goalId === scope.goalId))
            throw new Error("Goal is outside the authorized environment");
        return {
            supervisor: this.directory.ensureEnvironment(scope.environmentId).supervisorId,
            workers: this.directory.listDelegations(scope.environmentId, scope.goalId),
        };
    }
    private member(environmentId: string, goalId: string, actor: string) {
        const audience = this.audience({ environmentId, goalId });
        if (actor !== audience.supervisor && !audience.workers.some(w => w.workerId === actor))
            throw new Error("Identity is not authorized for this Goal");
        return audience;
    }

    /** 来源是宿主认证后的身份；定向委派和恢复仅 Supervisor 能发，Worker 仅能汇报自己的委派。 */
    dispatch(sender: string, event: Address & { kind: DirectKind; targetId: string }) {
        const { workers, supervisor } = this.member(event.environmentId, event.goalId, sender);
        const owner = workers.find(w => w.delegationId === event.subjectId)?.workerId;
        if (!owner || (event.kind === "worker.report"
            ? sender !== owner || event.targetId !== supervisor
            : (event.kind !== "delegation.assigned" && event.kind !== "delegation.resume") || sender !== supervisor || event.targetId !== owner))
            throw new Error("Message is not authorized for this delegation");
        return this.record(event, "actor:" + sender, [event.targetId], event.targetId);
    }

    /** 受信 Role Run 发布协作说明，不允许在模型输入中指定来源、派发权限或验收结论。 */
    notice(sender:string,event:Address & {targetId?:string}) {
        const {workers,supervisor}=this.member(event.environmentId,event.goalId,sender);
        const members=[supervisor,...workers.map(w=>w.workerId)];
        if(event.targetId && (event.targetId===sender || !members.includes(event.targetId))) throw new Error("Peer target is outside this Goal");
        const recipients=event.targetId ? [event.targetId]:members.filter(id=>id!==sender);
        return this.record({...event,kind:"peer.notice"},"actor:"+sender,recipients,event.targetId);
    }

    /** 目录提交后的事实向同一 Goal 发布；优先邀请对同伴可见，但只主动唤醒受邀者。 */
    publishCatalog(event: Address & { kind: CatalogKind }) {
        const { workers, supervisor } = this.audience(event);
        if ((event.kind === "request.invited") !== (event.targetId !== undefined)
            || (event.targetId && !workers.some(w => w.workerId === event.targetId)))
            throw new Error("Catalog invitation is not addressed to a Goal worker");
        return this.record(event, "catalog", [supervisor, ...workers.map(w => w.workerId)], event.targetId);
    }

    /** 交付服务把验收证据只送给 Supervisor，返工只送给同一 Goal 已登记的 Worker。 */
    publishDelivery(event: Address & { kind: DeliveryKind; targetId: string }) {
        const { workers, supervisor } = this.audience(event);
        if (event.kind !== "delivery.evidence" ? !workers.some(w => w.workerId === event.targetId) : event.targetId !== supervisor)
            throw new Error("Delivery recipient is outside its authorized role");
        return this.record(event, "delivery", [event.targetId], event.targetId);
    }

    /**
     * 仅接受受信的适配宿主已核验并归一的事实。来源、环境、Goal 均由注册关系提供，报文不能选收件人。
     * @remarks 同一来源重试必须携带相同事件及内容，不会重复投递。
     */
    external(scope: Scope, source: string, fact: { id: string; kind: `external.${string}`; subjectId: string; version?: string }) {
        const { workers, supervisor } = this.audience(scope);
        if (!fact.kind.startsWith("external.")) throw new Error("External facts cannot issue internal commands");
        return this.record({ ...fact, ...scope }, "external:" + source, [supervisor, ...workers.map(w => w.workerId)]);
    }

    private record(event: Address & {kind: Kind}, source: string, recipients: readonly string[], wake?: string, environmentBroadcast = false) {
        return transaction(this.db, () => {
            const {environmentId: env, goalId: goal, id, kind, subjectId, version, text, targetId} = event;
            const existing = this.db.prepare("SELECT * FROM coordination_message WHERE env=? AND goal=? AND source=? AND event=?")
                .get(env,goal,source,id) as Row | undefined;
            if (existing) {
                if (existing.kind !== kind || existing.subject !== subjectId || existing.version !== (version ?? null) || existing.target !== (targetId ?? null) || existing.text !== (text ?? null))
                    throw new Error("Message ID has already been used for different content");
                return String(existing.seq);
            }
            const seq = this.db.prepare("INSERT INTO coordination_message(env,goal,source,event,kind,subject,version,text,target) VALUES(?,?,?,?,?,?,?,?,?)")
                .run(env,goal,source,id,kind,subjectId,version ?? null,text ?? null,targetId ?? null).lastInsertRowid;
            const deliver = this.db.prepare("INSERT INTO coordination_inbox(seq,env,goal,recipient,wake) VALUES(?,?,?,?,?)");
            const subscribed = this.db.prepare(`SELECT 1 FROM coordination_subscription WHERE env=? AND goal=? AND actor=?
                AND (kind IS NULL OR kind=?) AND (subject IS NULL OR subject=?) AND (source IS NULL OR source=?)
                AND (version IS NULL OR version=?) LIMIT 1`);
            const deliverTo = (actor: string, inboxGoal: string) => {
                const activity = this.readProgress(env,inboxGoal,actor);
                const matched = subscribed.get(env,inboxGoal,actor,kind,subjectId,source,version ?? null);
                const ready = activity.state !== "paused" && (wake === actor || !!matched);
                deliver.run(seq,env,inboxGoal,actor,ready ? "pending" : null);
            };
            for (const actor of new Set(recipients)) deliverTo(actor,goal);
            if (environmentBroadcast) {
                for (const peer of this.directory.listGoals(env)) {
                    if (peer.goalId === goal) continue;
                    for (const worker of this.directory.listDelegations(env,peer.goalId)) deliverTo(worker.workerId,peer.goalId);
                }
            }
            return String(seq);
        });
    }

    /** 仅查询本身份所在环境与 Goal 的收件箱，可用上次读取的 deliveryId 增量查询。 */
    inbox(env: string, goal: string, actor: string, after = "0"): CoordinationMessage[] {
        this.member(env,goal,actor);
        return (this.db.prepare(`SELECT m.* FROM coordination_inbox i JOIN coordination_message m USING(seq)
          WHERE i.env=? AND i.goal=? AND recipient=? AND seq>? ORDER BY seq`).all(env,goal,actor,after) as Row[]).map(message);
    }
    /** 模型只分页读取自己的信箱。标明截断，以最后一个 deliveryId 继续，不随长期运行无限增长。 */
    inboxPage(env:string,goal:string,actor:string,input:unknown) {
        if(!input || typeof input!=="object" || Array.isArray(input) || Object.keys(input).some(k=>!["after","limit"].includes(k))) {
            throw new Error("Expected inbox cursor and limit");
        }
        const {after="0",limit=40}=input as {after?:unknown;limit?:unknown};
        if(typeof after!=="string" || !/^(0|[1-9][0-9]{0,15})$/.test(after) || !Number.isSafeInteger(Number(after)) ||
            typeof limit!=="number" || !Number.isSafeInteger(limit) || limit<1 || limit>100) throw new Error("Invalid inbox page");
        this.member(env,goal,actor);
        const rows=this.db.prepare(`SELECT m.* FROM coordination_inbox i JOIN coordination_message m USING(seq)
            WHERE i.env=? AND i.goal=? AND recipient=? AND seq>? ORDER BY seq LIMIT ?`).all(env,goal,actor,after,limit+1) as Row[];
        const events=rows.slice(0,limit).map(message);
        return {events,more:rows.length>limit,cursor:events.at(-1)?.deliveryId??after};
    }

    /** 已暂停的身份不交给调度器；同一标记在调度器持久接受后由 ackWake 清除。 */
    pendingWakes(env: string, goal: string, actor: string): CoordinationMessage[] {
        this.member(env,goal,actor);
        if (this.readProgress(env,goal,actor).state === "paused") return [];
        return (this.db.prepare(`SELECT m.* FROM coordination_inbox i JOIN coordination_message m USING(seq)
          WHERE i.env=? AND i.goal=? AND recipient=? AND wake='pending' ORDER BY seq`).all(env,goal,actor) as Row[]).map(message);
    }
    /** 只确认该收件人的待唤醒标记；成功确认可安全重试。 */
    ackWake(env: string, goal: string, actor: string, deliveryId: string) {
        this.member(env,goal,actor);
        this.db.prepare("UPDATE coordination_inbox SET wake='delivered' WHERE env=? AND goal=? AND recipient=? AND seq=? AND wake='pending'")
            .run(env,goal,actor,deliveryId);
    }
    private readProgress(env: string, goal: string, actor: string): Status {
        return this.db.prepare("SELECT state,runId,waitingOn FROM coordination_progress WHERE env=? AND goal=? AND actor=?")
            .get(env,goal,actor) as Status | undefined ?? { state: "idle", runId: null, waitingOn: null };
    }
    /** 等待保留原 Run；缺少记录的身份尚未开始工作。 */
    progress(env: string, goal: string, actor: string): Readonly<Status> {
        this.member(env,goal,actor);
        return this.readProgress(env,goal,actor);
    }
    private writeProgress(env: string, goal: string, actor: string, state: Progress, runId: string | null, waitingOn: string | null) {
        this.db.prepare(`INSERT INTO coordination_progress(env,goal,actor,state,runId,waitingOn) VALUES(?,?,?,?,?,?)
          ON CONFLICT(env,goal,actor) DO UPDATE SET state=excluded.state,runId=excluded.runId,waitingOn=excluded.waitingOn`)
            .run(env,goal,actor,state,runId,waitingOn);
    }
    /** 开始或显式恢复工作，不能用旧 Run 覆盖另一个正在执行的 Run。 */
    running(env: string, goal: string, actor: string, runId: string) {
        this.member(env,goal,actor);
        const prior = this.readProgress(env,goal,actor);
        if (prior.state === "paused") throw new Error("Explicitly paused Worker cannot start");
        if (prior.runId && prior.runId !== runId) throw new Error("Worker is still bound to another Run");
        this.writeProgress(env,goal,actor,"running",runId,null);
    }
    /** 主动暂停只保留收件，不触发调度；已有等待状态随原 Run 保留。 */
    pause(env: string, goal: string, actor: string) {
        const prior = this.progress(env,goal,actor);
        this.writeProgress(env,goal,actor,"paused",prior.runId,prior.waitingOn);
    }
    /**
     * 注册持久订阅并检查已发布的最新匹配，不会因先发布后订阅错过等待。
     * @remarks 仅当前身份可见的收件记录或同 Goal 的公开目录可回读，不回放私有汇报。
     */
    subscribe(env: string, goal: string, actor: string, key: string, condition: CoordinationCondition): CoordinationMessage | undefined {
        this.member(env,goal,actor);
        if (!(condition.kind || condition.subjectId || condition.source)) throw new Error("A subscription must specify a condition");
        const params = [condition.kind ?? null, condition.subjectId ?? null, condition.source ?? null, condition.version ?? null];
        return transaction(this.db, () => {
            this.db.prepare(`INSERT INTO coordination_subscription(env,goal,actor,subscription,kind,subject,source,version)
                VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(env,goal,actor,subscription) DO UPDATE SET
                kind=excluded.kind,subject=excluded.subject,source=excluded.source,version=excluded.version`).run(env,goal,actor,key,...params);
            const found = this.db.prepare(`SELECT m.* FROM coordination_message m WHERE m.env=?
              AND ((m.goal=? AND m.source='catalog') OR EXISTS(SELECT 1 FROM coordination_inbox i WHERE i.seq=m.seq AND i.goal=? AND i.recipient=?))
              AND (COALESCE(?,m.kind)=m.kind) AND (COALESCE(?,m.subject)=m.subject)
              AND (COALESCE(?,m.source)=m.source) AND (? IS NULL OR m.version=?) ORDER BY m.seq DESC LIMIT 1`)
                .get(env,goal,goal,actor,...params,condition.version ?? null) as Row | undefined;
            if (!found) return undefined;
            const ready = this.readProgress(env,goal,actor).state !== "paused" ? "pending" : null;
            this.db.prepare(`INSERT INTO coordination_inbox(seq,env,goal,recipient,wake) VALUES(?,?,?,?,?)
                ON CONFLICT(seq,recipient) DO UPDATE SET wake=COALESCE(coordination_inbox.wake,excluded.wake)`)
                .run(found.seq,env,goal,actor,ready);
            return message(found);
        });
    }
    /** 已运行的 Worker 因依赖阻塞；订阅与待恢复的原 Run 作为同一事务保存。 */
    wait(env: string, goal: string, actor: string, runId: string, condition: CoordinationCondition, waitingOn?: string) {
        return transaction(this.db, () => {
            const prior = this.progress(env,goal,actor);
            if (prior.runId !== runId || !["running","waiting"].includes(prior.state)) throw new Error("Only the current Run can wait");
            if (waitingOn) this.member(env,goal,waitingOn);
            this.writeProgress(env,goal,actor,"waiting",runId,waitingOn ?? null);
            return this.subscribe(env,goal,actor,"wait:" + runId,condition);
        });
    }
    /** 等待显式回复时保留原 Run；没有用户声明条件就不能按自然语言广播唤醒。 */
    waitForReply(env:string,goal:string,actor:string,runId:string) {
        const prior=this.progress(env,goal,actor);
        if(prior.runId!==runId || prior.state!=="running") throw new Error("Only the active Run can wait");
        this.writeProgress(env,goal,actor,"waiting",runId,null);
    }
    /** 已结算 Run 仍有其他消息或公开工作时，释放运行身份但不宣告空闲。 */
    releaseRun(env: string, goal: string, actor: string, runId: string) {
        const prior = this.progress(env,goal,actor);
        if (prior.runId !== runId) return;
        this.db.prepare("DELETE FROM coordination_subscription WHERE env=? AND goal=? AND actor=? AND subscription=?")
            .run(env,goal,actor,"wait:" + runId);
        this.writeProgress(env,goal,actor,"available",null,null);
    }
    /** 只有显式授权恢复才能重新开放被主动暂停的身份；不会自行重放暂停期间的消息。 */
    allowResume(env: string, goal: string, actor: string) {
        const prior = this.progress(env,goal,actor);
        if (prior.state === "paused") this.writeProgress(env,goal,actor,
            prior.runId ? "waiting" : "available",prior.runId,prior.waitingOn);
    }
    /** 由上层持久等待条件匹配投递；不以自然语言问题推断依赖。 */
    matches(event: CoordinationMessage, condition: CoordinationCondition) {
        return (condition.kind === undefined || event.kind === condition.kind)
            && (condition.subjectId === undefined || event.subjectId === condition.subjectId)
            && (condition.source === undefined || event.source === condition.source)
            && (condition.version === undefined || event.version === condition.version);
    }
    /**
     * 检查本次看到的收件游标和可承接请求，确认没有新工作才置为空闲并向环境广播最小状态。
     * @remarks 调用者在原 Run 结束时调用，等待依赖、主动暂停、待唤醒和有未读变更时均不会进入空闲。
     */
    idle(env: string, goal: string, actor: string, runId: string, lastSeen: string, hasEligibleWork: () => boolean) {
        return transaction(this.db, () => {
            const prior = this.progress(env,goal,actor);
            if (prior.state !== "running" || prior.runId !== runId || this.pendingWakes(env,goal,actor).length ||
                this.inbox(env,goal,actor,lastSeen).length || hasEligibleWork()) return false;
            this.db.prepare("DELETE FROM coordination_subscription WHERE env=? AND goal=? AND actor=? AND subscription=?")
                .run(env,goal,actor,"wait:" + runId);
            this.writeProgress(env,goal,actor,"idle",null,null);
            const {workers, supervisor} = this.audience({environmentId:env,goalId:goal});
            this.record({environmentId:env,goalId:goal,id:runId,subjectId:actor,kind:"worker.idle"},"presence",
                [supervisor,...workers.map(w=>w.workerId)],undefined,true);
            return true;
        });
    }
}

import { fork, type ChildProcess } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import type { Operation, SessionCheckpoint, SessionInput, SessionPorts } from "../../../../packages/agent-execution/src/index.js";
import { protectedFilePath, validRelativePath } from "../../../../packages/sandbox/src/index";
import { SupervisorOwnership } from "../../../../packages/storage/src/supervisor-ownership";
import { bindArtifactWorkspace, installArtifactWorkspace } from "./delegation-artifacts";
import { PACKAGED_DELEGATION_ENTRY, PACKAGED_DESKTOP_ENTRY } from "../packaging-paths";
import { DelegationWorkspaces, type DelegationMount, type DelegationWorkspace } from "./delegation-workspace";

/** 来自已核对委派的宿主身份，不能由模型指定工作区、进程或 Run。 */
export type DelegatedRun = { environmentId: string; goalId: string; identityId: string; role: string;
    delegationId?: string; sessionId: string; runId: string };
/** 精确绑定当前进程代次的控制凭证；同一 Run 续跑也会换代。 */
export type DelegationControl = DelegatedRun & { generation: string };
const ownerKey = (run: DelegatedRun) => JSON.stringify([run.environmentId, run.goalId, run.delegationId, run.identityId]);
const ownerOf = (run: DelegatedRun) => {
    if (run.role !== "worker" || !run.delegationId || !run.runId || !run.sessionId) throw new Error("Expected a delegated worker Run");
    return { environmentId: run.environmentId, goalId: run.goalId, delegationId: run.delegationId, workerId: run.identityId };
};
type Ports = Omit<SessionPorts, "store">;
function record(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isOperation(value: unknown): value is Operation {
    return record(value) && typeof value.id === "string" && typeof value.name === "string" && "input" in value;
}
function checkpoint(value: unknown, runId: string): SessionCheckpoint {
    if (!record(value) || value.runId !== runId || typeof value.model !== "string" || !Array.isArray(value.history)
        || ![value.revision, value.steps, value.requests].every(n => Number.isSafeInteger(n) && Number(n) >= 0)
        || !record(value.position)) throw new Error("Invalid worker checkpoint");
    if (![value.maxSteps, value.maxRequests].every(n => n === undefined || (Number.isSafeInteger(n) && Number(n) >= 0))
        || !value.history.every(entry => {
            if (!record(entry)) return false;
            if (entry.kind === "tool") return isOperation(entry.operation) && "output" in entry;
            if (entry.kind === "denied") return isOperation(entry.operation);
            return ["answer", "input", "question"].includes(String(entry.kind)) && typeof entry.text === "string";
        })) throw new Error("Invalid worker checkpoint history or limits");
    const p = value.position;
    switch(p.kind) {
        case "ready": break;
        case "waiting": if (typeof p.question !== "string") throw new Error("Invalid worker question"); break;
        case "completed": if (typeof p.answer !== "string") throw new Error("Invalid worker answer"); break;
        case "stopped": if (!["max_steps_exceeded","max_model_requests_exceeded","time_limit_exceeded"].includes(String(p.reason))) throw new Error("Invalid worker stop"); break;
        case "tool": case "unknown":
            if (!isOperation(p.operation) || (p.kind === "tool" && typeof p.started !== "boolean")) throw new Error("Invalid pending worker tool");
            break;
        default: throw new Error("Unrecognized worker checkpoint position");
    }
    return value as SessionCheckpoint;
}

/**
 * 按委派恢复执行根和核心检查点。每次推进由实际 OS 子进程运行共享核心，
 * 宿主代办经授权的模型和工具端口；子进程无 DB、模型凭据或其他会话历史。
 * @example
 * const workspace = await workers.prepare(run, authorizedMount);
 * const result = await workers.advance(run, workspace, input, rolePorts, deliveryId);
 */
export class DelegationWorkers {
    private readonly workspaces: DelegationWorkspaces;
    private readonly active = new Map<string, { generation: string; cancel: AbortController }>();
    constructor(private readonly db: DatabaseSync, private readonly dataDirectory: string) {
        mkdirSync(dataDirectory, { recursive: true, mode: 0o700 });
        this.workspaces = new DelegationWorkspaces(db, dataDirectory);
        installArtifactWorkspace(db);
        db.exec(`
            CREATE TABLE IF NOT EXISTS coordination_worker_slots (
                owner TEXT PRIMARY KEY, run TEXT NOT NULL UNIQUE, session TEXT NOT NULL,
                generation TEXT NOT NULL, paused INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS coordination_worker_runs (
                run TEXT PRIMARY KEY, owner TEXT NOT NULL, session TEXT NOT NULL, repository TEXT NOT NULL,
                initial TEXT NOT NULL, checkpoint TEXT, cancelled INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS coordination_worker_wakes (
                owner TEXT NOT NULL, id TEXT NOT NULL, run TEXT NOT NULL, input TEXT NOT NULL, result TEXT,
                PRIMARY KEY(owner, id));
        `);
    }

    /** 根据环境和 Goal 解析已登记仓库及基线，未分配的返回空值。 */
    repository(environmentId: string, goalId: string, repositoryId: string) {
        return this.workspaces.repository(environmentId, goalId, repositoryId);
    }

    /** 挂载由环境解析；验证 Root 不会扩大原有授权。 */
    async prepare(run: DelegatedRun, mount: DelegationMount): Promise<DelegationWorkspace> {
        return this.workspaces.prepare(ownerOf(run), mount);
    }
    /** 限定在当前执行会话；任何旧 Run 或不相符的身份得到空值。 */
    current(run: DelegatedRun): DelegationControl | undefined {
        ownerOf(run);
        const slot = this.db.prepare("SELECT generation FROM coordination_worker_slots WHERE owner=? AND run=? AND session=?")
            .get(ownerKey(run),run.runId,run.sessionId);
        return slot ? { ...run, generation: String(slot.generation) } : undefined;
    }
    /** 保存暂停后中止同代的在途请求。进程、Run 或身份已变化时不产生副作用。 */
    stop(ref: DelegationControl): boolean {
        ownerOf(ref);
        const key = ownerKey(ref);
        if (this.db.prepare("UPDATE coordination_worker_slots SET paused=1 WHERE owner=? AND run=? AND session=? AND generation=? AND paused=0 AND NOT EXISTS (SELECT 1 FROM coordination_worker_runs r WHERE r.run=coordination_worker_slots.run AND (r.cancelled=1 OR json_extract(r.checkpoint,'$.position.kind') IN ('completed','stopped')))")
            .run(key,ref.runId,ref.sessionId,ref.generation).changes !== 1) return false;
        const active = this.active.get(key);
        if (active?.generation === ref.generation) active.cancel.abort();
        return true;
    }

    /** 终止精确匹配的 Run，而非暂停；审计收据和未知结果保留，但此 Run 不能再续跑。 */
    cancel(ref: DelegationControl): boolean {
        ownerOf(ref);
        const key = ownerKey(ref);
        const changed = this.db.prepare(`
            UPDATE coordination_worker_runs SET cancelled=1
            WHERE run=? AND owner=? AND session=? AND cancelled=0
              AND COALESCE(json_extract(checkpoint,'$.position.kind'),'ready') NOT IN ('completed','stopped')
              AND EXISTS (SELECT 1 FROM coordination_worker_slots s
                WHERE s.owner=coordination_worker_runs.owner AND s.run=coordination_worker_runs.run AND s.generation=?)
        `).run(ref.runId,key,ref.sessionId,ref.generation);
        if (changed.changes !== 1) return false;
        const active = this.active.get(key);
        if (active?.generation === ref.generation) active.cancel.abort();
        return true;
    }

    /** 只显示当前 Run 的不确定操作身份。不会公开参数、模型历史或把声明解释为工具成功。 */
    unknownOperation(run:DelegatedRun):{revision:number;operationId:string;tool:string;targetHint?:string}|undefined {
        ownerOf(run);
        const row=this.db.prepare(`SELECT r.checkpoint FROM coordination_worker_slots s JOIN coordination_worker_runs r ON r.run=s.run
            WHERE s.owner=? AND s.run=? AND s.session=? AND r.cancelled=0`).get(ownerKey(run),run.runId,run.sessionId);
        if (!row?.checkpoint) return undefined;
        const cp=checkpoint(JSON.parse(String(row.checkpoint)),run.runId);
        if (cp.position.kind!=="unknown") return undefined;
        const op=cp.position.operation;
        const hint=(op.name==="write_file" || op.name==="edit_file") && record(op.input) ? op.input.path : undefined;
        return {revision:cp.revision,operationId:op.id,tool:op.name,...(typeof hint==="string" && validRelativePath(hint,false) && !protectedFilePath(hint) ? {targetHint:hint} : {})};
    }

    /** 给目录工具的受限宿主适配，只有当前 Run 已持久化、已获授权的 publish/use 动作可以访问。 */
    artifactWorkspace(run:DelegatedRun,workspace:DelegationWorkspace) {
        const owner=ownerOf(run),repo=workspace.repositoryId;
        return bindArtifactWorkspace(this.db,repo,(operationId,tool)=>{
            const row=this.db.prepare(`SELECT r.checkpoint FROM coordination_worker_slots s JOIN coordination_worker_runs r ON r.run=s.run
                WHERE s.owner=? AND s.run=? AND s.session=? AND r.repository=? AND r.cancelled=0 AND s.paused=0`)
                .get(ownerKey(run),run.runId,run.sessionId,repo);
            const cp=row?.checkpoint ? checkpoint(JSON.parse(String(row.checkpoint)),run.runId) : undefined;
            if (!cp || cp.position.kind!=="tool" || !cp.position.started ||
                cp.position.operation.id!==operationId || cp.position.operation.name!==tool) throw new Error("Artifact access requires the active delegated operation");
            const canonical=this.workspaces.registered(owner,repo);
            if (canonical.executionRoot!==workspace.executionRoot || canonical.branch!==workspace.branch) throw new Error("Artifact workspace binding mismatch");
            return canonical;
        });
    }

    /** 只在已知工作区内推进。相同投递复用已提交结果；后继 Run 不覆盖前一 Run 的检查点。 */
    async advance(run: DelegatedRun, workspace: DelegationWorkspace, input: SessionInput, ports: Ports, wakeId?: string, resumeControl?: DelegationControl): Promise<SessionCheckpoint> {
        if (input.runId !== run.runId) throw new Error("Worker Run does not match its command");
        const owner = ownerOf(run);
        if (owner.delegationId !== workspace.delegationId || owner.workerId !== workspace.workerId ||
            owner.goalId !== workspace.goalId || owner.environmentId !== workspace.environmentId) throw new Error("Worker workspace owner mismatch");
        const registration = this.repository(owner.environmentId,owner.goalId,workspace.repositoryId);
        if (!registration || registration.root !== realpathSync(workspace.projectRoot) ||
            !this.workspaces.hasPrepared(owner,workspace.repositoryId)) throw new Error("Worker checkout is not registered");
        const canonical = await this.prepare(run, workspace);
        if (canonical.executionRoot !== workspace.executionRoot || canonical.branch !== workspace.branch) throw new Error("Worker checkout changed");
        const key = ownerKey(run);
        const lockDirectory = join(this.dataDirectory, "delegation-locks");
        mkdirSync(lockDirectory, { recursive: true, mode: 0o700 });
        // 锁随宿主退出由内核释放；不靠超时或 PID 抢占一个仍在执行的 Worker。
        const lock = new SupervisorOwnership(join(lockDirectory, createHash("sha256").update(key).digest("hex") + ".sqlite"));
        try {
            const serialized = JSON.stringify(input);
            this.db.exec("BEGIN IMMEDIATE");
            let saved: SessionCheckpoint | undefined;
            let command: SessionInput = input;
            const generation = randomUUID();
            try {
                const job = this.db.prepare("SELECT * FROM coordination_worker_runs WHERE run=?").get(run.runId);
                const slot = this.db.prepare("SELECT * FROM coordination_worker_slots WHERE owner=?").get(key);
                if (job?.cancelled === 1) throw new Error("Worker Run is cancelled");
                if (job && job.repository !== canonical.repositoryId) throw new Error("Worker Run belongs to a different repository");
                if (job && (job.owner !== key || job.session !== run.sessionId)) throw new Error("Stale worker Run");
                const wake = wakeId === undefined ? undefined : this.db.prepare("SELECT * FROM coordination_worker_wakes WHERE owner=? AND id=?").get(key,wakeId);
                if (wake && (wake.run !== run.runId || wake.input !== serialized)) throw new Error("Wake identity already used by another command");
                if (wake?.result) {
                    const result = checkpoint(JSON.parse(String(wake.result)), run.runId);
                    this.db.exec("COMMIT");
                    return result;
                }
                if (job && slot?.run !== run.runId) throw new Error("Stale worker Run");
                if (!job && input.kind !== "start") throw new Error("Worker Run not found");
                if (!job && slot) {
                    const previous = this.db.prepare("SELECT checkpoint,cancelled FROM coordination_worker_runs WHERE run=?").get(slot.run!);
                    const previousPosition = previous?.checkpoint && checkpoint(JSON.parse(String(previous.checkpoint)), String(slot.run)).position.kind;
                    if (previous?.cancelled !== 1 && previousPosition !== "completed" && previousPosition !== "stopped") throw new Error("Delegation has an unfinished Run");
                }
                if (slot?.run === run.runId && slot?.paused === 1 && input.kind !== "resume") throw new Error("Worker is paused");
                const authorizedResume = resumeControl && ownerKey(resumeControl) === key && resumeControl.role === "worker" &&
                    resumeControl.sessionId === run.sessionId && resumeControl.runId === run.runId && resumeControl.generation === slot?.generation;
                if (resumeControl && !authorizedResume && !wake) throw new Error("Stale worker resume control");
                if (slot?.run === run.runId && slot?.paused === 1 && wakeId !== undefined && !authorizedResume) {
                    throw new Error("Paused worker requires explicit resume");
                }
                if (job && input.kind === "start" && !wake) throw new Error("Worker Run already exists");
                if (job?.checkpoint) saved = checkpoint(JSON.parse(String(job.checkpoint)), run.runId);
                if (!wake && input.kind === "resume" && input.reply && (saved?.position.kind !== "waiting" || saved.revision !== input.reply.revision)) {
                    throw new Error("Reply does not match the waiting checkpoint");
                }
                if (!job) {
                    this.db.prepare("INSERT INTO coordination_worker_runs(run,owner,session,repository,initial) VALUES(?,?,?,?,?)")
                        .run(run.runId,key,run.sessionId,canonical.repositoryId,serialized);
                }
                if (wakeId !== undefined && !wake) this.db.prepare("INSERT INTO coordination_worker_wakes(owner,id,run,input) VALUES(?,?,?,?)")
                    .run(key,wakeId,run.runId,serialized);
                if (saved && input.kind === "start") command = { kind:"resume",runId:run.runId };
                if (saved && wake && input.kind === "resume" && input.reply && saved.revision > input.reply.revision) {
                    command = { kind:"resume",runId:run.runId };
                }
                if (!saved && input.kind === "resume" && job) command = JSON.parse(String(job.initial)) as SessionInput;
                this.db.prepare("INSERT INTO coordination_worker_slots(owner,run,session,generation) VALUES(?,?,?,?) ON CONFLICT(owner) DO UPDATE SET run=excluded.run,session=excluded.session,generation=excluded.generation,paused=0")
                    .run(key,run.runId,run.sessionId,generation);
                this.db.exec("COMMIT");
            } catch (error) { this.db.exec("ROLLBACK"); throw error; }

            const controller = new AbortController();
            const check = () => {
                const slot = this.db.prepare("SELECT generation,paused,cancelled FROM coordination_worker_slots s JOIN coordination_worker_runs r ON r.run=s.run WHERE s.owner=?").get(key);
                if (slot?.generation !== generation || slot.paused !== 0 || slot.cancelled !== 0) controller.abort();
                controller.signal.throwIfAborted();
            };
            this.active.set(key,{generation,cancel:controller});
            // 另一个宿主实例也能收到 stop；仅观察持久控制记录，不以超时认领进程。
            const controls = setInterval(() => {
                try { check(); } catch (error) { controller.abort(error); }
            }, 100);
            controls.unref();
            let requestGranted: string | undefined;
            try {
                await this.fork(canonical.executionRoot, command, saved, controller, async (method, payload) => {
                    check();
                    if (method === "save") {
                        const next = checkpoint(payload, run.runId);
                        if (next.revision !== (saved?.revision ?? -1) + 1) throw new Error("Stale worker checkpoint");
                        const changed = this.db.prepare(`
                            UPDATE coordination_worker_runs SET checkpoint=?
                            WHERE run=? AND owner=? AND cancelled=0 AND EXISTS (
                                SELECT 1 FROM coordination_worker_slots s WHERE s.owner=coordination_worker_runs.owner
                                AND s.run=coordination_worker_runs.run AND s.generation=? AND s.paused=0)
                        `).run(JSON.stringify(next),run.runId,key,generation);
                        if (changed.changes !== 1) throw new Error("Worker control changed before checkpoint commit");
                        saved = next;
                        return;
                    }
                    if (!saved) throw new Error("Worker has no durable checkpoint");
                    if (method === "decide" && saved.position.kind === "ready") return ports.decide(saved, controller.signal);
                    const position = saved.position;
                    if ((position.kind !== "tool" && position.kind !== "unknown") || payload !== position.operation.id) throw new Error("Worker operation mismatch");
                    if (method === "receipt") return ports.receipt?.(position.operation,controller.signal);
                    if (method === "authorize" && position.kind === "tool" && !position.started) {
                        const allowed = await ports.authorize(position.operation,controller.signal);
                        requestGranted = allowed ? position.operation.id : undefined;
                        return allowed;
                    }
                    if (method === "execute" && position.kind === "tool" && position.started && requestGranted === payload) {
                        requestGranted = undefined;
                        return ports.execute(position.operation,controller.signal);
                    }
                    throw new Error("Unexpected worker request");
                });
                check();
                if (!saved) throw new Error("Worker exited without a checkpoint");
                if (wakeId !== undefined) this.db.prepare("UPDATE coordination_worker_wakes SET result=? WHERE owner=? AND id=?").run(JSON.stringify(saved),key,wakeId);
                return saved;
            } finally { clearInterval(controls); this.active.delete(key); }
        } finally { await lock.close(); }
    }
    private fork(cwd: string, input: SessionInput, saved: SessionCheckpoint | undefined, controller: AbortController,
        onCall: (method: string, payload: unknown) => Promise<unknown>): Promise<void> {
        // 打包后 import.meta.url 指向 sidecar 自身，委派入口与它同目录。
        const packaged = import.meta.url.endsWith("/" + PACKAGED_DESKTOP_ENTRY);
        const entry = fileURLToPath(new URL(packaged ? PACKAGED_DELEGATION_ENTRY : "./delegation-worker-process.ts", import.meta.url));
        const child = fork(entry, [], {
            cwd, execArgv: packaged ? [] : ["--import",import.meta.resolve("tsx")],
            env: {}, stdio: ["ignore","ignore","ignore","ipc"],
        });
        return new Promise((resolve,reject) => {
            let settled = false, busy = false, inflight: Promise<void> | undefined, lastId = 0;
            const signal = controller.signal;
            const finish = (error?: Error) => {
                if (settled) return;
                settled = true;
                signal.removeEventListener("abort",abort);
                if (error && !signal.aborted) controller.abort(error);
                child.kill();
                // 即便子进程先退出，也不能在宿主工具尚在写文件时让另一代取得委派锁。
                void Promise.resolve(inflight).then(() => error ? reject(error) : resolve());
            };
            const abort = () => finish(new Error("Worker execution aborted"));
            const fail = (err: Error) => finish(err);
            const send = (value: Parameters<ChildProcess["send"]>[0]) => {
                if (!settled) child.send(value, error => { if (error) fail(error); });
            };
            signal.addEventListener("abort", abort,{once:true});
            child.once("error",fail);
            child.once("exit",() => finish(new Error("Worker exited before returning a result")));
            child.on("message",(msg: unknown) => {
                if (settled) return;
                if (!record(msg)) return fail(new Error("Invalid worker message"));
                if (msg.kind === "error") return fail(new Error(String(msg.message)));
                if (msg.kind === "done" && !busy) return finish();
                if (busy || msg.kind !== "call" || msg.id !== lastId + 1 || typeof msg.method !== "string") return fail(new Error("Invalid worker request sequence"));
                busy = true;
                const id = ++lastId;
                inflight = Promise.resolve().then(() => onCall(String(msg.method),msg.payload)).then(value => {
                    busy = false; send({kind:"reply",id,value});
                },err => {busy = false; send({kind:"reply",id,error:err instanceof Error ? err.message : "Worker port failed"});});
            });
            send({kind:"start",input,checkpoint:saved ?? null});
        });
    }
}

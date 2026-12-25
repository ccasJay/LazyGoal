import { Worker } from "node:worker_threads";
import { mkdir, lstat, realpath } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

type RequestRole = "reader" | "writer";
export type DatabaseRequest = <T>(role: RequestRole, method: string, input?: unknown) => Promise<T>;
type Waiter = { resolve(value: unknown): void; reject(error: Error): void };
type Receipt = { ready?: boolean; id?: number; ok?: boolean; result?: unknown; error?: string };
class Lane {
    readonly ready = Promise.withResolvers<void>();
    readonly pending = new Map<number, Waiter>();
    readonly worker: Worker;
    private sequence = 0;
    private disposed = false;
    private readonly abandoned = new Set<number>();
    constructor(path: string, role: RequestRole, failed: (error: Error) => void) {
        const script = new URL("./database-worker.mjs", import.meta.url);
        this.worker = new Worker(fileURLToPath(script), { workerData: {path, role}, execArgv: [] });
        this.worker.on("message", (msg: Receipt) => {
            if (this.disposed) return;
            if (msg?.ready === true) { this.ready.resolve(); return; }
            if (!msg || typeof msg.id !== "number" || typeof msg.ok !== "boolean") {
                failed(new Error("Invalid database receipt"));
                return;
            }
            const waiter = this.pending.get(msg.id);
            if (!waiter) {
                if (this.abandoned.delete(msg.id)) return;
                failed(new Error("Invalid database receipt"));
                return;
            }
            this.pending.delete(msg.id);
            if (msg.ok) waiter.resolve(msg.result);
            else waiter.reject(new Error(msg.error ?? "Database command failed"));
        });
        this.worker.on("error", (error: Error) => { if (!this.disposed) failed(error); });
        this.worker.on("exit", () => {
            if (!this.disposed) failed(new Error("Database worker stopped; pending writes require reconciliation"));
        });
    }
    fail(error: Error) {
        this.ready.reject(error);
        for (const [id, waiter] of this.pending) {
            this.abandoned.add(id);
            waiter.reject(error);
        }
        this.pending.clear();
    }
    async dispose(error: Error) {
        this.disposed = true;
        this.fail(error);
        await this.worker.terminate().catch(() => undefined);
    }
    async request<T>(method: string, input: unknown): Promise<T> {
        const id = ++this.sequence;
        const deferred = Promise.withResolvers<unknown>();
        this.pending.set(id, deferred);
        this.worker.postMessage({id, method, input});
        return await deferred.promise as T;
    }
}
/**
 * 独立命名空间中的 WAL 库。读写线程各自持有租约；任一线程退出后立即冻结双方，
 * 拒绝未结请求，只重建故障线程，保留健康线程的租约，危险写入须经对账再恢复。
 */
export class SupervisionDatabase {
    private reader?: Lane | undefined;
    private writer?: Lane | undefined;
    private failure?: Error | undefined;
    private opening?: Promise<void> | undefined;
    private databasePath?: string | undefined;
    private opened = false;
    private closing = false;
    private recovering?: Promise<void> | undefined;
    private recoveryFailed = false;
    private readonly failedRoles = new Set<RequestRole>();
    onFreeze = () => {};
    /** 故障线程重建后、解除冻结前执行对账；仅通过传入的 request 访问重建后的线程。 */
    onRecovered?: (request: DatabaseRequest) => Promise<void>;
    onRecoveryFailed: (error: Error) => void = () => {};
    onResume = () => {};
    constructor(private readonly directory: string) {}
    private lane(role: RequestRole) { return role === "reader" ? this.reader : this.writer; }
    private createLane(role: RequestRole, path: string) {
        let lane!: Lane;
        lane = new Lane(path, role, error => this.laneFailed(role, lane, error));
        return lane;
    }
    private laneFailed(role: RequestRole, lane: Lane | undefined, error: Error) {
        if (this.closing || !lane || lane !== this.lane(role) || this.failedRoles.has(role)) return;
        this.failedRoles.add(role);
        if (!this.failure) {
            this.failure = error;
            try { this.onFreeze(); } catch {}
        }
        const failure = this.failure;
        this.reader?.fail(failure);
        this.writer?.fail(failure);
        if (!this.opened) return;
        if (!this.recovering) this.startRecovery();
    }
    private startRecovery() {
        if (this.closing || !this.opened || this.recovering) return this.recovering;
        this.recoveryFailed = false;
        this.recovering = this.rebuild();
        return this.recovering;
    }
    private async rebuild() {
        try {
            for (;;) {
                while (this.failedRoles.size > 0) {
                    if (this.closing) return;
                    const role = this.failedRoles.values().next().value!;
                    this.failedRoles.delete(role);
                    const previous = this.lane(role);
                    if (previous) await previous.dispose(this.failure ?? new Error("Database worker stopped"));
                    if (this.closing) return;
                    const path = this.databasePath;
                    if (!path) throw new Error("Database path unavailable");
                    const replacement = this.createLane(role, path);
                    this[role] = replacement;
                    try {
                        await replacement.ready.promise;
                    } catch (error) {
                        await replacement.dispose(error instanceof Error ? error : new Error(String(error)));
                        if (this[role] === replacement) this[role] = undefined;
                        this.failedRoles.add(role);
                        throw error;
                    }
                }
                if (this.closing) return;
                if (this.onRecovered) await this.onRecovered((r, method, input) => this.recoveryRequest(r, method, input));
                if (this.failedRoles.size > 0) continue;
                break;
            }
            if (this.closing) return;
            this.failure = undefined;
            this.recoveryFailed = false;
            this.recovering = undefined;
            try { this.onResume(); } catch {}
        } catch (error) {
            this.failure = error instanceof Error ? error : new Error(String(error));
            this.recoveryFailed = true;
            this.recovering = undefined;
            try { this.onRecoveryFailed(this.failure); } catch {}
        }
    }
    private async open() {
        await mkdir(this.directory,{recursive:true, mode:0o700});
        if (await realpath(this.directory) !== resolve(this.directory)) throw Error("Invalid supervision directory");
        const directory = await lstat(this.directory);
        if (directory.mode & 0o077) throw Error("Supervision directory must be private");
        const path = join(this.directory,"supervision.sqlite");
        const existing = await lstat(path).catch((e: NodeJS.ErrnoException) => { if(e.code !== "ENOENT") throw e; });
        if (existing && (!existing.isFile() || existing.nlink !== 1)) throw Error("Unsupported supervision database");
        for(const suffix of [".writer.lease",".reader.lease"]){
            const info=await lstat(path+suffix).catch((e:NodeJS.ErrnoException)=>{if(e.code!=="ENOENT")throw e;});
            if(info && (!info.isFile() || info.nlink!==1))throw Error("Invalid supervision lease");
        }
        this.databasePath = path;
        this.writer = this.createLane("writer", path);
        await this.writer.ready.promise;
        this.reader = this.createLane("reader", path);
        await this.reader.ready.promise;
        this.opened = true;
    }
    private recoveryRequest<T>(role: RequestRole, method: string, input?: unknown): Promise<T> {
        const lane = this.lane(role);
        if (!lane) return Promise.reject(this.failure ?? new Error("Database unavailable"));
        return lane.request<T>(method, input);
    }
    async request<T>(role: RequestRole, method: string, input: unknown = {}): Promise<T> {
        if (this.closing) throw this.failure ?? new Error("Supervision database closed");
        if (this.failure) {
            if (this.recoveryFailed && this.opened && !this.recovering) {
                await this.startRecovery()?.catch(() => undefined);
            }
            if (this.failure) throw this.failure;
        }
        await (this.opening ??= this.open());
        if (this.failure) throw this.failure;
        if (this.closing) throw this.failure ?? new Error("Supervision database closed");
        const lane = this.lane(role);
        if (!lane) throw new Error("Database lane unavailable");
        return lane.request<T>(method,input);
    }
    async close() {
        if (this.closing) return;
        this.closing = true;
        const error = new Error("Supervision database closed");
        if (!this.failure) {
            this.failure = error;
            try { this.onFreeze(); } catch {}
        }
        this.reader?.fail(this.failure ?? error);
        this.writer?.fail(this.failure ?? error);
        await this.opening?.catch(() => undefined);
        await this.recovering?.catch(() => undefined);
        await Promise.all([this.reader, this.writer].map(lane => lane?.dispose(this.failure ?? error)));
        this.reader = undefined;
        this.writer = undefined;
        this.recovering = undefined;
    }
}

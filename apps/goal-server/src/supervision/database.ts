import { Worker } from "node:worker_threads";
import { mkdir, lstat, realpath } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

type Waiter = { resolve(value: unknown): void; reject(error: Error): void };
class Lane {
    readonly ready = Promise.withResolvers<void>();
    readonly pending = new Map<number, Waiter>();
    readonly worker: Worker;
    private sequence = 0;
    constructor(path: string, role: "reader" | "writer", freeze: (error: Error) => void) {
        const script = new URL("./database-worker.mjs", import.meta.url);
        this.worker = new Worker(fileURLToPath(script), { workerData: {path, role}, execArgv: [] });
        this.worker.on("message", (msg: {ready?: boolean; id: number; ok: boolean; result?: unknown; error?: string}) => {
            if (msg?.ready === true) { this.ready.resolve(); return; }
            const waiter = msg && this.pending.get(msg.id);
            if (!waiter || typeof msg.ok !== "boolean") { freeze(new Error("Invalid database receipt")); return; }
            this.pending.delete(msg.id);
            if (msg.ok) waiter.resolve(msg.result);
            else waiter.reject(new Error(msg.error ?? "Database command failed"));
        });
        this.worker.on("error", freeze);
        this.worker.on("exit", () => freeze(new Error("Database worker stopped; pending writes require reconciliation")));
    }
    fail(error: Error) {
        this.ready.reject(error);
        for (const waiter of this.pending.values()) waiter.reject(error);
        this.pending.clear();
    }
    async request<T>(method: string, input: unknown): Promise<T> {
        const id = ++this.sequence;
        const deferred = Promise.withResolvers<unknown>();
        this.pending.set(id, deferred);
        this.worker.postMessage({id, method, input});
        return await deferred.promise as T;
    }
}
/** 独立命名空间中的 WAL 库；任一线程退出后冻结双方，绝不主线程回退或重放未结写入。 */
export class SupervisionDatabase {
    private reader?: Lane;
    private writer?: Lane;
    private failure?: Error;
    private opening?: Promise<void>;
    onFreeze=()=>{};
    constructor(private readonly directory: string) {}
    private freeze = (error: Error) => {
        if(!this.failure)this.onFreeze();
        this.failure ??= error;
        this.reader?.fail(this.failure);
        this.writer?.fail(this.failure);
    };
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
        this.writer = new Lane(path,"writer",this.freeze);
        await this.writer.ready.promise;
        this.reader = new Lane(path,"reader",this.freeze);
        await this.reader.ready.promise;
    }
    async request<T>(role: "reader" | "writer", method: string, input: unknown = {}): Promise<T> {
        if (this.failure) throw this.failure;
        await (this.opening ??= this.open());
        if (this.failure) throw this.failure;
        return (role === "reader" ? this.reader! : this.writer!).request<T>(method,input);
    }
    async close() {
        this.freeze(new Error("Supervision database closed"));
        await this.opening?.catch(() => undefined);
        await Promise.all([this.reader, this.writer].map(lane => lane?.worker.terminate()));
    }
}

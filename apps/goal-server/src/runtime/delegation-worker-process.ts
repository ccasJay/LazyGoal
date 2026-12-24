import { executeSession, type Data, type Decision, type SessionCheckpoint, type SessionInput } from "../../../../packages/agent-execution/src/index.js";

// 此入口只在宿主 fork 的独立进程中加载；模型连接、授权器和存储句柄均不传入。
type Method = "save" | "decide" | "authorize" | "execute" | "receipt";
let sequence = 0;
let started = false;
let pending: { id: number; resolve(value: unknown): void; reject(error: Error): void } | undefined;
function call(method: Method, payload?: unknown): Promise<unknown> {
    if (!process.connected) return Promise.reject(new Error("Worker host disconnected"));
    if (pending) throw new Error("Concurrent worker operation");
    const id = ++sequence;
    return new Promise((resolve, reject) => {
        pending = { id, resolve, reject };
        process.send!({ kind: "call", id, method, payload }, (error: Error | null) => {
            if (!error || pending?.id !== id) return;
            pending = undefined;
            reject(error);
        });
    });
}
process.once("disconnect", () => {
    // 断连时不再向宿主发送结果。释放等候中的调用，IPC 关闭后进程自然退出。
    const call = pending;
    pending = undefined;
    call?.reject(new Error("Worker host disconnected"));
});
function report(message: object): void {
    if (process.connected) process.send!(message, () => {});
}
process.on("message", (msg: unknown) => {
    if (typeof msg !== "object" || msg === null || !("kind" in msg)) return;
    if (msg.kind === "reply" && "id" in msg && pending && msg.id === pending.id) {
        const p = pending;
        pending = undefined;
        if ("error" in msg) p.reject(new Error(String(msg.error)));
        else p.resolve("value" in msg ? msg.value : undefined);
        return;
    }
    if (started || msg.kind !== "start" || !("input" in msg) || !("checkpoint" in msg)) return;
    started = true;
    const input = msg.input as SessionInput;
    void executeSession({
        store: { exclusive: async (_id, use) => use(msg.checkpoint as SessionCheckpoint | undefined,
            async next => { await call("save", next); }) },
        decide: async () => await call("decide") as Decision,
        authorize: async op => await call("authorize", op.id) === true,
        execute: async op => await call("execute", op.id) as Data,
        receipt: async op => await call("receipt", op.id) as { output: Data } | undefined,
    }, input).then(() => report({ kind: "done" }), error =>
        report({ kind: "error", message: error instanceof Error ? error.message : "Worker execution failed" }));
});

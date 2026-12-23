import { driveExecution, type BudgetStop } from "./loop.js";

/** 由宿主适配器解码的、可记录为 JSON 的模型与工具数据。 */
export type Data = null | boolean | number | string | readonly Data[] | { readonly [key: string]: Data };
/** 单次决策；等待问题及最终答复是可恢复的执行结果，不隐含工具授权。 */
export type Decision =
    | { kind: "tool"; name: string; input: Data }
    | { kind: "wait"; question: string }
    | { kind: "complete"; answer: string };
/** 操作标识由核心按 Run 与步骤生成，重启后仍可向外部资源核实同一操作。 */
export type Operation = { id: string; name: string; input: Data };
/** 已提交的对话与工具事实。模型凭据、函数和连接不能进入检查点。 */
export type Entry =
    | { kind: "input"; text: string }
    | { kind: "tool"; operation: Operation; output: Data }
    | { kind: "denied"; operation: Operation }
    | { kind: "question"; text: string }
    | { kind: "answer"; text: string };
type Position =
    | { kind: "ready" }
    | { kind: "tool"; operation: Operation; started: boolean }
    | { kind: "waiting"; question: string }
    | { kind: "unknown"; operation: Operation }
    | { kind: "completed"; answer: string }
    | { kind: "stopped"; reason: BudgetStop };
/** 单个 Run 的当前检查点；revision 用于校验回答，模型请求先记账再发出。 */
export type SessionCheckpoint = {
    runId: string; revision: number; model: string;
    steps: number; requests: number; maxSteps?: number; maxRequests?: number;
    history: readonly Entry[]; position: Position;
};
/** 宿主拥有存储和独占权。同一 Run 的回调必须串行（包括重建后的实例）。 */
export type SessionStore = {
    /** 读取时校验持久化格式；save 原子替换。写入失败必须拒绝，不能在失败后沿用旧游标继续工作。 */
    exclusive<T>(runId: string, use: (current: SessionCheckpoint | undefined,
        save: (next: SessionCheckpoint) => Promise<void>) => Promise<T>): Promise<T>;
};
/**
 * 宿主提供模型、权限、工具与存储。所有端口接受当前调用的中止信号；查询收据不得重做工具。
 * @example
 * ```ts
 * const checkpoint = await executeSession(ports, { kind: "resume", runId: "r" });
 * ```
 */
export interface SessionPorts {
    readonly store: SessionStore;
    /** 模型只能提出动作；访问外部资源前必须另行授权。 */
    decide(checkpoint: Readonly<SessionCheckpoint>, signal?: AbortSignal): Promise<Decision>;
    /** 在开始每个新操作前，根据当前宿主权限判断是否允许执行。 */
    authorize(operation: Operation, signal?: AbortSignal): Promise<boolean>;
    /** 仅在已持久化开始标记后调用；中断或抛错可能意味着结果未知。 */
    execute(operation: Operation, signal?: AbortSignal): Promise<Data>;
    /** 读取原操作的可信收据。无法核实时返回 undefined，不能默认为未执行。 */
    receipt?(operation: Operation, signal?: AbortSignal): Promise<{ output: Data } | undefined>;
}
/** 新建与续跑分开。回答必须指向观察到的等待版本，不能重复作用于另一问题。 */
export type SessionInput =
    | { kind: "start"; runId: string; model: string; task: string; maxSteps?: number; maxRequests?: number }
    | { kind: "resume"; runId: string; reply?: { revision: number; text: string } };

/**
 * 在宿主持有独占权期间推进同一 Run。等候且无新输入、已完成或已耗尽的 Run 只读返回；
 * 中止不意味着重做正在执行的操作。宿主必须以同一存储和授权主体重建实例。
 * @throws 存储、工具或模型错误原样返回；调用者可在修复宿主故障后按原 runId 恢复。
 */
export function executeSession(ports: SessionPorts, input: SessionInput, signal?: AbortSignal): Promise<SessionCheckpoint> {
    return ports.store.exclusive(input.runId, async (saved, save) => {
        signal?.throwIfAborted();
        let checkpoint: SessionCheckpoint;
        if (input.kind === "start") {
            if (saved) throw new Error("Run already exists");
            checkpoint = {
                runId: input.runId, revision: 0, model: input.model, steps: 0, requests: 0,
                ...(input.maxSteps === undefined ? {} : { maxSteps: input.maxSteps }),
                ...(input.maxRequests === undefined ? {} : { maxRequests: input.maxRequests }),
                history: [{ kind: "input", text: input.task }], position: { kind: "ready" },
            };
            await save(checkpoint);
        } else {
            if (!saved || saved.runId !== input.runId) throw new Error("Run not found");
            checkpoint = saved;
        }
        async function commit(patch: Partial<SessionCheckpoint>) {
            const next = { ...checkpoint, ...patch, revision: checkpoint.revision + 1 };
            await save(next);
            checkpoint = next;
        }
        async function record(entry: Entry, position: Position) {
            await commit({ history: [...checkpoint.history, entry], position });
        }
        if (input.kind === "resume" && input.reply) {
            if (checkpoint.position.kind !== "waiting" || input.reply.revision !== checkpoint.revision) {
                throw new Error("Reply does not match the waiting checkpoint");
            }
            await record({ kind: "input", text: input.reply.text }, { kind: "ready" });
        }

        // 核实只读收据，不因重复打开而反复修改未知操作的修订号。
        const position = checkpoint.position;
        if (position.kind === "unknown" || (position.kind === "tool" && position.started)) {
            const receipt = await ports.receipt?.(position.operation, signal);
            if (receipt) await record({ kind: "tool", operation: position.operation, output: receipt.output }, { kind: "ready" });
            else if (position.kind !== "unknown") await commit({ position: { kind: "unknown", operation: position.operation } });
        }
        return driveExecution<SessionCheckpoint>({
            settled: () => ["ready", "tool"].includes(checkpoint.position.kind) ? undefined : { result: checkpoint },
            budget: () => checkpoint.maxSteps === undefined ? {} : {
                remainingSteps: Math.max(0, checkpoint.maxSteps - checkpoint.steps),
            },
            stop: async reason => {
                await commit({ position: { kind: "stopped", reason } });
                return checkpoint;
            },
            pending: () => {
                const pending = checkpoint.position;
                if (pending.kind !== "tool") return undefined;
                return async () => {
                    const operation = pending.operation;
                    if (!await ports.authorize(operation, signal)) {
                        await record({ kind: "denied", operation }, { kind: "ready" });
                        return;
                    }
                    signal?.throwIfAborted();
                    await commit({ position: { ...pending, started: true } });
                    signal?.throwIfAborted();
                    const output = await ports.execute(operation, signal);
                    await record({ kind: "tool", operation, output }, { kind: "ready" });
                };
            },
            decide: async () => {
                if (checkpoint.maxRequests !== undefined && checkpoint.requests >= checkpoint.maxRequests) {
                    await commit({ position: { kind: "stopped", reason: "max_model_requests_exceeded" } });
                    return;
                }
                await commit({ requests: checkpoint.requests + 1 });
                signal?.throwIfAborted();
                const decision = await ports.decide(checkpoint, signal);
                signal?.throwIfAborted();
                const steps = checkpoint.steps + 1;
                if (decision.kind === "tool") {
                    const operation = { id: checkpoint.runId + ":" + steps, name: decision.name, input: decision.input };
                    await commit({ steps, position: { kind: "tool", operation, started: false } });
                } else if (decision.kind === "wait") {
                    await commit({ steps, position: { kind: "waiting", question: decision.question },
                        history: [...checkpoint.history, { kind: "question", text: decision.question }] });
                } else {
                    await commit({ steps, position: { kind: "completed", answer: decision.answer },
                        history: [...checkpoint.history, { kind: "answer", text: decision.answer }] });
                }
            },
        }, () => signal?.throwIfAborted());
    });
}

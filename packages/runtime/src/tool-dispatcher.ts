import { isDeepStrictEqual } from "node:util";
import { throwIfAborted, type ExecutionControl } from "../../execution-control/src/index";
import type { SandboxExecutionPlan } from "../../sandbox/src/index";
import type { ToolObservation, ToolRegistration } from "../../tool-core/src/index";
import type { ToolCallAction } from "./domain";

type Read = {
    readonly registration: ToolRegistration;
    readonly action: ToolCallAction;
    readonly stream?: unknown;
    execute(control?: ExecutionControl, plan?: SandboxExecutionPlan): Promise<ToolObservation>;
};

type Ready = { readonly tool: Read; readonly plan: SandboxExecutionPlan | undefined };
type Receipt = Ready & { readonly result: PromiseSettledResult<ToolObservation> };

export function supportsParallelRead(tool: Read): boolean {
    return tool.registration.parallelRead === true && tool.registration.definition.isReadOnly
        && tool.registration.replayPolicy === "safe" && tool.registration.kind !== "program"
        && tool.stream === undefined;
}

/**
 * 只在已提交的队列里预读独立数据。所有读取均须事先获准，交付时再次核对授权、
 * 输入与沙箱。预读不会推进游标，崩溃后仍从已提交 Action 恢复。
 */
export class ToolDispatcher {
    private readonly receipts = new Map<string, Receipt>();

    async bind<T extends Read>(
        current: T,
        plan: SandboxExecutionPlan | undefined,
        candidates: readonly ToolCallAction[],
        authorize: (action: ToolCallAction) => Promise<Ready | undefined>,
    ): Promise<T> {
        const cached = this.receipts.get(current.action.actionId);
        this.receipts.delete(current.action.actionId);
        if (!supportsParallelRead(current)) {
            this.receipts.clear();
            return current;
        }
        if (cached && cached.tool.registration === current.registration
            && isDeepStrictEqual(cached.tool.action, current.action) && isDeepStrictEqual(cached.plan, plan)) {
            return once(current, async () => unwrap(cached.result));
        }
        this.receipts.clear();
        const others = await followingReads(current.action.actionId, candidates, authorize);
        if (!others.length) return current;
        return once(current, async control => {
            const reads = [{ tool: current, plan }, ...others];
            const [first, ...results] = await Promise.allSettled(reads.map(async ({ tool, plan }) => {
                throwIfAborted(control);
                return tool.execute(control, plan);
            }));
            throwIfAborted(control);
            for (const [index, read] of others.entries()) {
                this.receipts.set(read.tool.action.actionId, { ...read, result: results[index]! });
            }
            return unwrap(first!);
        });
    }
}

async function followingReads(
    currentId: string,
    candidates: readonly ToolCallAction[],
    authorize: (action: ToolCallAction) => Promise<Ready | undefined>,
): Promise<Ready[]> {
    const ids = new Set([currentId]);
    const reads: Ready[] = [];
    for (const action of candidates.slice(0, 3)) {
        if (ids.has(action.actionId)) break;
        ids.add(action.actionId);
        const ready = await authorize(action);
        if (!ready) break;
        reads.push(ready);
    }
    return reads;
}

function unwrap(result: PromiseSettledResult<ToolObservation>): ToolObservation {
    if (result.status === "rejected") throw result.reason;
    return result.value;
}

/** 瞬时故障重试只重执行当前 Action。 */
function once<T extends Read>(tool: T, execute: Read["execute"]): T {
    let first = true;
    return {
        ...tool,
        execute(control, plan) {
            if (!first) return tool.execute(control, plan);
            first = false;
            return execute(control, plan);
        },
    };
}

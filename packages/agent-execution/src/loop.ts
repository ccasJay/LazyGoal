/** 时间预算涵盖恢复操作；步数限制只阻止新的决策，不截断已批准的操作。 */
export type BudgetStop = "time_limit_exceeded" | "max_steps_exceeded" | "max_model_requests_exceeded";

/**
 * 一个执行所有者在当前已提交检查点上提供的操作。回调只在其 Promise 成功后推进游标；
 * 与外部副作用相关的恢复和新决策不能同时进行。
 * @example
 * ```ts
 * const result = await driveExecution(host, () => signal.throwIfAborted());
 * ```
 */
export interface ExecutionHost<Result> {
    /** 读取已提交的等待或终态；仍可推进时返回 undefined。 */
    settled(): { result: Result } | undefined;
    /** 读取当前预算余量；未指定的维度不参与该项检查。 */
    budget(): { remainingSteps?: number; remainingTimeMs?: number };
    /** 保存对应的预算结论并返回可见结果。 */
    stop(reason: BudgetStop): Promise<Result>;
    /** 返回恢复已暂存操作的函数；没有待处理操作时才允许新决策。 */
    pending(): (() => Promise<void>) | undefined;
    /** 应用已接受的宿主输入，可以令当前执行停止。 */
    steer?(): Promise<void>;
    /** 准备下一次模型决策的上下文，不执行工具。 */
    prepare?(): Promise<void>;
    /** 识别准备上下文时由请求准入或时间产生的硬限制；其他异常原样传播。 */
    budgetFailure?(error: unknown): BudgetStop | undefined;
    /** 消费一次模型决策，将结果或待执行操作保存为下一检查点。 */
    decide(): Promise<void>;
}

/**
 * 从当前游标推进至等待或终态。恢复优先于决策；每个边界重新检查中止与硬预算。
 * 执行所有者提供独占游标、持久化与资源清理，内核不启动进程。
 */
export async function driveExecution<Result>(host: ExecutionHost<Result>, checkAbort: () => void): Promise<Result> {
    for (;;) {
        const settled = host.settled();
        if (settled) return settled.result;
        checkAbort();
        if (host.budget().remainingTimeMs === 0) return host.stop("time_limit_exceeded");
        const recover = host.pending();
        if (recover) {
            await recover();
            continue;
        }
        await host.steer?.();
        const steered = host.settled();
        if (steered) return steered.result;
        checkAbort();
        const budget = host.budget();
        if (budget.remainingTimeMs === 0) return host.stop("time_limit_exceeded");
        if (budget.remainingSteps === 0) return host.stop("max_steps_exceeded");
        try {
            await host.prepare?.();
        } catch (error) {
            const reason = host.budgetFailure?.(error);
            if (reason) return host.stop(reason);
            throw error;
        }
        checkAbort();
        await host.decide();
    }
}

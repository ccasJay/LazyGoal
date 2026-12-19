import { DatabaseSync } from "node:sqlite";
import { closeSync, openSync } from "node:fs";
import { canonicalJson } from "../../contracts/src/index";
import { readTrigger } from "./trigger-wire";
import type { Goal } from "../../runtime/src/domain";
import type { Trigger } from "../../runtime/src/trigger";
import { goalSnapshotCodec } from "./goal-snapshot-codec";
import { SupervisorOwnership } from "./supervisor-ownership";
import { decodeTriggerActionPermissionReply, decodeTriggerActionPermissionRequest } from "./trigger-permission-codec";


/**
 * 已接受 Goal 在持久派发队列中的当前记录。
 *
 * @example
 * ```ts
 * const item: TriggerGoalQueueRecord = { sequence: 1, goalId: "goal-1", triggerId: "trigger-1", status: "queued" };
 * ```
 */
export interface TriggerGoalQueueRecord {
    readonly sequence: number;
    readonly goalId: string;
    readonly triggerId: string;
    readonly status: "queued" | "claimed" | "waiting" | "terminal";
    readonly workerId?: string;
    readonly generation?: string;
}

/**
 * 已观察到 Worker 退出或失联、等待恢复决定的 Goal 绑定。
 *
 * @remarks
 * 此记录不会清除原 Worker 身份或自动重放 Goal；只有经过认证的恢复 Trigger 才能
 * 将其重新放回队列。`resumed` 表示显式恢复已经提交。
 *
 * @example
 * ```ts
 * const recovery: TriggerWorkerRecoveryRecord = {
 *   goalId: "goal-1", workerId: "worker-1", generation: "generation-1",
 *   lifecycleTriggerId: "trigger-exit-1", status: "pending",
 * };
 * ```
 */
export interface TriggerWorkerRecoveryRecord {
    readonly goalId: string;
    readonly workerId: string;
    readonly generation: string;
    readonly lifecycleTriggerId: string;
    readonly status: "pending" | "resumed";
}

/**
 * Action 权限请求在人工介入前保留的失败关闭原因。
 *
 * @remarks
 * 分类只说明等待为何未自动结算，不携带模型正文或 Action 输入；请求仍保持待处理。
 *
 * @example
 * ```ts
 * const reason: TriggerActionPermissionFailureReason = "model-failed";
 * ```
 */
export type TriggerActionPermissionFailureReason =
    | "missing-goal-ceiling"
    | "goal-scope-exceeded"
    | "model-failed"
    | "invalid-model-result"
    | "worker-unavailable"
    | "reply-rejected";

/** 已受理取消经当前 Run 或 Worker 明确拒绝的稳定原因。 */
export type TriggerCancellationRejection = "RUN_NOT_FOUND" | "RUN_NOT_RUNNING" | "INTERRUPT_CONFLICT";

/** work Trigger 路由期间可重试的准入故障分类。 */
export type TriggerAdmissionFailureReason = "model-failed" | "invalid-model-result" | "invalid-work";

/**
 * Goal 的宿主创建来源。
 *
 * @remarks
 * 由 Supervisor 在受理 work Trigger 时按已认证入口写入，与 Trigger 一起持久化。
 * `web-manual` 表示宿主确认的手动 Web 创建入口；记录缺失代表非手动来源，不根据
 * Actor、工作区或当前浏览器身份推测。
 *
 * @example
 * ```ts
 * const origin: TriggerGoalOrigin = "web-manual";
 * ```
 */
export type TriggerGoalOrigin = "web-manual";

/**
 * 已结算终态 Run 上的唯一续接输入。
 *
 * @remarks
 * `appliedRunId` 只在下一 Run 的 Snapshot 提交后写入；未绑定的记录表示输入已占用该终态
 * 但提交尚未完成，恢复时按原身份补做。
 *
 * @example
 * ```ts
 * const record: TriggerGoalContinuationRecord = {
 *     goalId: "goal-1", targetRunId: "run-1", triggerId: "input-1", appliedRunId: "run-2",
 * };
 * ```
 */
export interface TriggerGoalContinuationRecord {
    readonly goalId: string;
    readonly targetRunId: string;
    readonly triggerId: string;
    readonly appliedRunId?: string;
}

/**
 * 使用 SQLite 事务保存不可变 Trigger、路由标记和 Goal 派发状态。
 *
 * @remarks
 * Trigger ID 是唯一事件身份；任何重复 ID 都冲突，即使内容完全相同。路由标记与
 * Trigger JSON 分开保存。此存储不验证发送者身份和目标授权，调用方必须先验证。
 * 多进程可并发打开同一数据库；数据库父目录由宿主创建并保护，完成后必须关闭实例。
 *
 * @example
 * ```ts
 * const store = new TriggerStore("/private/trigger.db");
 * store.receive(trigger);
 * store.close();
 * ```
 */
export class TriggerStore {
    private readonly database: DatabaseSync;

    /** @param path - 数据库路径，其父目录必须已存在。 */
    constructor(path: string) {
        if (path !== ":memory:") closeSync(openSync(path, "a", 0o600));
        this.database = new DatabaseSync(path);
        this.database.exec(`
            PRAGMA busy_timeout = 5000;
            PRAGMA synchronous = FULL;
            CREATE TABLE IF NOT EXISTS trigger_events (
                id TEXT PRIMARY KEY,
                content TEXT NOT NULL,
                routed INTEGER NOT NULL DEFAULT 0 CHECK (routed IN (0, 1))
            ) STRICT;
            CREATE TABLE IF NOT EXISTS trigger_goal_reservations (
                trigger_id TEXT PRIMARY KEY REFERENCES trigger_events(id),
                goal_id TEXT NOT NULL UNIQUE,
                snapshot TEXT
            ) STRICT;
            CREATE TABLE IF NOT EXISTS manual_goal_submissions (
                trigger_id TEXT PRIMARY KEY REFERENCES trigger_events(id),
                request_key TEXT NOT NULL
            ) STRICT;
            CREATE TABLE IF NOT EXISTS goal_start_retries (
                trigger_id TEXT PRIMARY KEY REFERENCES trigger_events(id),
                commit_revision INTEGER NOT NULL
            ) STRICT;
            CREATE TABLE IF NOT EXISTS goal_first_claims (
                goal_id TEXT PRIMARY KEY
            ) STRICT;
            CREATE TABLE IF NOT EXISTS goal_start_holds (
                goal_id TEXT PRIMARY KEY
            ) STRICT;
            CREATE TABLE IF NOT EXISTS trigger_goal_queue (
                sequence INTEGER PRIMARY KEY,
                trigger_id TEXT NOT NULL UNIQUE REFERENCES trigger_events(id),
                goal_id TEXT NOT NULL UNIQUE,
                worker_id TEXT,
                generation TEXT,
                status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'claimed', 'waiting', 'terminal')),
                CHECK ((worker_id IS NULL AND generation IS NULL) OR (worker_id IS NOT NULL AND generation IS NOT NULL))
            ) STRICT;
            CREATE INDEX IF NOT EXISTS trigger_events_goal ON trigger_events(json_extract(content, '$.goalId'));
            CREATE TABLE IF NOT EXISTS trigger_worker_recoveries (
                goal_id TEXT PRIMARY KEY REFERENCES trigger_goal_queue(goal_id),
                worker_id TEXT NOT NULL,
                generation TEXT NOT NULL,
                lifecycle_trigger_id TEXT NOT NULL REFERENCES trigger_events(id),
                status TEXT NOT NULL CHECK (status IN ('pending', 'resumed'))
            ) STRICT;
            CREATE UNIQUE INDEX IF NOT EXISTS trigger_goal_queue_worker ON trigger_goal_queue(worker_id) WHERE worker_id IS NOT NULL AND status IN ('claimed', 'waiting');
            CREATE TABLE IF NOT EXISTS trigger_permission_failures (
                trigger_id TEXT PRIMARY KEY REFERENCES trigger_events(id),
                reason TEXT NOT NULL CHECK (reason IN ('missing-goal-ceiling', 'goal-scope-exceeded', 'model-failed', 'invalid-model-result', 'worker-unavailable', 'reply-rejected'))
            ) STRICT;
            CREATE TABLE IF NOT EXISTS trigger_admission_failures (
                trigger_id TEXT PRIMARY KEY REFERENCES trigger_events(id),
                reason TEXT NOT NULL CHECK (reason IN ('model-failed', 'invalid-model-result', 'invalid-work'))
            ) STRICT;
            CREATE TABLE IF NOT EXISTS trigger_cancel_rejections (
                trigger_id TEXT PRIMARY KEY REFERENCES trigger_events(id),
                reason TEXT NOT NULL CHECK (reason IN ('RUN_NOT_FOUND', 'RUN_NOT_RUNNING', 'INTERRUPT_CONFLICT'))
            ) STRICT;
            CREATE TABLE IF NOT EXISTS trigger_goal_origins (
                trigger_id TEXT PRIMARY KEY REFERENCES trigger_events(id),
                origin TEXT NOT NULL CHECK (origin IN ('web-manual'))
            ) STRICT;
            CREATE TABLE IF NOT EXISTS trigger_goal_continuations (
                goal_id TEXT NOT NULL,
                target_run_id TEXT NOT NULL,
                trigger_id TEXT NOT NULL UNIQUE REFERENCES trigger_events(id),
                applied_run_id TEXT,
                PRIMARY KEY (goal_id, target_run_id)
            ) STRICT;
            PRAGMA foreign_keys = ON;
        `);
    }

    /**
     * 持久化新的不可变 Trigger。
     *
     * @param input - 已认证来源及目标授权的 Trigger；结构仍在此边界校验。
     * @param goalOrigin - 宿主确认的 Goal 创建来源，只在同一事务内随新建 Goal 的 work Trigger 写入。
     * @param initial - 已由可信 Worker 构造并绑定的手动首个 Goal 与指纹；与事件原子持久化。
     * @returns 新写入的 Trigger。
     * @throws Trigger 结构或身份无效、创建来源不属于新 Goal 的 work Trigger、ID 已存在或 SQLite 写入失败时抛出；事务不会部分提交。
     */
    receive(input: unknown, goalOrigin?: TriggerGoalOrigin, initial?: { readonly goal: Goal; readonly requestKey: string }): Trigger {
        const trigger = normalizeTrigger(input);
        if (goalOrigin !== undefined && (trigger.type !== "work" || "goalId" in trigger)) {
            throw new Error("Goal origin requires a new Goal work Trigger");
        }
        const content = canonicalJson(trigger);
        this.database.exec("BEGIN IMMEDIATE");
        try {
            const existing = this.database.prepare("SELECT 1 AS present FROM trigger_events WHERE id = ?").get(trigger.id);
            if (existing !== undefined) throw new Error("Trigger identity conflict");
            this.database.prepare("INSERT INTO trigger_events (id, content, routed) VALUES (?, ?, 0)").run(trigger.id, content);
            if (goalOrigin !== undefined) {
                this.database.prepare("INSERT INTO trigger_goal_origins (trigger_id, origin) VALUES (?, ?)").run(trigger.id, goalOrigin);
            }
            if (initial !== undefined) {
                if (goalOrigin !== "web-manual" || initial.goal.definition.triggerContext?.triggerId !== trigger.id) {
                    throw new Error("Manual Goal identity does not match its Trigger");
                }
                if (this.database.prepare("SELECT 1 FROM trigger_goal_reservations WHERE goal_id = ?").get(initial.goal.id)) {
                    throw new Error("Goal ID conflicts with an existing Goal");
                }
                this.database.prepare("INSERT INTO trigger_goal_reservations (trigger_id, goal_id, snapshot) VALUES (?, ?, ?)")
                    .run(trigger.id, initial.goal.id, canonicalJson(goalSnapshotCodec.encode(initial.goal)));
                this.database.prepare("INSERT INTO manual_goal_submissions (trigger_id, request_key) VALUES (?, ?)")
                    .run(trigger.id, initial.requestKey);
            }
            this.database.exec("COMMIT");
            return trigger;
        } catch (error) {
            this.database.exec("ROLLBACK");
            throw error;
        }
    }

    /** 返回手动提交原始参数的指纹；旧条目不推断等价性。 */
    manualRequestKey(triggerId: string): string | undefined {
        const row = this.database.prepare("SELECT request_key FROM manual_goal_submissions WHERE trigger_id = ?")
            .get(triggerId) as { request_key: string } | undefined;
        return row?.request_key;
    }

    /** 校验不可更改的首个 Run 和认领史，不能用当前队列已解除绑定推断“从未认领”。 */
    isUnclaimedFirstRun(goalId: string, originalInputId: string, runId: string): boolean {
        const initial = this.frozenGoal(originalInputId);
        return initial?.id === goalId && initial.state.run.id === runId && initial.state.run.status === "created"
            && this.goalOrigin(originalInputId) === "web-manual"
            && (this.manualRequestKey(originalInputId) !== undefined || initial.state.modelSelection === undefined)
            && this.workerRecovery(goalId) === undefined
            && this.database.prepare("SELECT 1 FROM goal_first_claims WHERE goal_id = ?").get(goalId) === undefined;
    }

    /** 只冻结从未派发的首个 Run；不隔离续接、已产生过副作用或证据不足的任务。 */
    holdUnclaimedStart(goalId: string, runId: string): boolean {
        const queued = this.queueRecord(goalId);
        if (queued?.status !== "queued" || !this.isUnclaimedFirstRun(goalId, queued.triggerId, runId)) return false;
        this.database.prepare(`INSERT OR IGNORE INTO goal_start_holds (goal_id)
            SELECT goal_id FROM trigger_goal_queue WHERE goal_id = ? AND status = 'queued' AND worker_id IS NULL`).run(goalId);
        return this.startBlocked(goalId);
    }

    /** 已落盘但明确尚未认领的启动，即使重启也须等用户决定。 */
    startBlocked(goalId: string): boolean {
        return this.database.prepare("SELECT 1 FROM goal_start_holds WHERE goal_id = ?").get(goalId) !== undefined;
    }

    /** 用户已确认删除：先让记录永久退出候选队列，保留屏障直到文件清理成功，中断后只能继续清理。 */
    beginDiscardUnclaimed(goalId: string): void {
        if (!this.startBlocked(goalId)) throw new Error("Goal start is not blocked");
        const queued = this.queueRecord(goalId);
        if (queued !== undefined && (queued.status !== "queued" || queued.workerId !== undefined)) throw new Error("Goal already has a Worker");
        this.database.prepare("DELETE FROM trigger_goal_queue WHERE goal_id = ? AND status = 'queued' AND worker_id IS NULL").run(goalId);
    }

    /** 删除完成后清除启动屏障；保留原请求的已路由身份，防止迟到重试重建 Goal。 */
    finishDiscardUnclaimed(goalId: string): void {
        if (this.queueRecord(goalId) !== undefined) throw new Error("Cannot discard an admitted Goal");
        this.database.prepare("DELETE FROM goal_start_holds WHERE goal_id = ?").run(goalId);
    }

    /** 在同一事务中释放启动屏障并写入已认证恢复收据；旧收据不能再次释放新一轮失败。 */
    retryUnclaimedStart(goalId: string, input: Trigger, commitRevision: number): void {
        const trigger = normalizeTrigger(input);
        if (trigger.type !== "instruction" || !("goalId" in trigger) || trigger.goalId !== goalId
            || trigger.payload.action !== "resume") throw new Error("Invalid Goal start retry");
        this.database.exec("BEGIN IMMEDIATE");
        try {
            if (this.read(trigger.id) !== undefined) throw new Error("Trigger identity conflict");
            if (!this.startBlocked(goalId) || this.queueRecord(goalId)?.status !== "queued") throw new Error("Goal start is not blocked");
            this.database.prepare("INSERT INTO trigger_events (id, content, routed) VALUES (?, ?, 1)").run(trigger.id, canonicalJson(trigger));
            this.database.prepare("INSERT INTO goal_start_retries (trigger_id, commit_revision) VALUES (?, ?)").run(trigger.id, commitRevision);
            this.database.prepare("DELETE FROM goal_start_holds WHERE goal_id = ?").run(goalId);
            this.database.exec("COMMIT");
        } catch (error) { this.database.exec("ROLLBACK"); throw error; }
    }

    /** 正式受理的首启重试修订；不用名称或内容推断来源。 */
    startRetryRevision(triggerId: string): number | undefined {
        const row = this.database.prepare("SELECT commit_revision FROM goal_start_retries WHERE trigger_id = ?")
            .get(triggerId) as { commit_revision: number } | undefined;
        return row?.commit_revision;
    }

    /**
     * 读取新建 Goal 的宿主创建来源。
     *
     * @param triggerId - 创建该 Goal 的 work Trigger 身份。
     * @returns 已记录的来源；未记录或 Trigger 不存在时返回 `undefined`。
     * @throws 来源记录损坏或 SQLite 读取失败时抛出。
     * @example
     * ```ts
     * const origin = store.goalOrigin("trigger-1");
     * ```
     */
    goalOrigin(triggerId: string): TriggerGoalOrigin | undefined {
        const row = this.database.prepare("SELECT origin FROM trigger_goal_origins WHERE trigger_id = ?")
            .get(triggerId) as { origin: string } | undefined;
        if (row === undefined) return undefined;
        if (row.origin !== "web-manual") throw new Error("Invalid stored Goal origin");
        return row.origin;
    }

    /**
     * 为已结算终态占用唯一的一次续接输入。
     *
     * @remarks
     * `(goalId, targetRunId)` 只允许一个输入身份。相同身份的重复受理是幂等的；
     * 不同身份争用同一终态时抛出冲突，不创建第二条记录。
     *
     * @param goalId - 被续接的 Goal。
     * @param targetRunId - 必须仍为当前已结算终态的 Run。
     * @param triggerId - 提交续接的输入身份。
     * @returns `reserved` 表示本次写入，`existing` 表示同一身份已经占用。
     * @throws 已有其他输入占用该终态、Trigger 不存在或 SQLite 写入失败时抛出。
     * @example
     * ```ts
     * const state = store.reserveContinuation("goal-1", "run-1", "input-1");
     * ```
     */
    reserveContinuation(goalId: string, targetRunId: string, triggerId: string): "reserved" | "existing" {
        this.database.exec("BEGIN IMMEDIATE");
        try {
            const existing = this.database.prepare("SELECT trigger_id FROM trigger_goal_continuations WHERE goal_id = ? AND target_run_id = ?")
                .get(goalId, targetRunId) as { trigger_id: string } | undefined;
            let state: "reserved" | "existing";
            if (existing !== undefined) {
                if (existing.trigger_id !== triggerId) throw new Error("Goal terminal Run already has a continuation input");
                state = "existing";
            } else {
                this.database.prepare("INSERT INTO trigger_goal_continuations (goal_id, target_run_id, trigger_id) VALUES (?, ?, ?)")
                    .run(goalId, targetRunId, triggerId);
                state = "reserved";
            }
            this.database.exec("COMMIT");
            return state;
        } catch (error) {
            this.database.exec("ROLLBACK");
            throw error;
        }
    }

    /**
     * 记录续接输入已经提交的新 Run。
     *
     * @param goalId - 被续接的 Goal。
     * @param targetRunId - 续接前的已结算终态 Run。
     * @param triggerId - 提交续接的输入身份。
     * @param appliedRunId - 新创建的 Run。
     * @throws 记录不存在、身份不符或 Snapshot 与已绑定 Run 不一致时抛出。
     * @example
     * ```ts
     * store.bindContinuationRun("goal-1", "run-1", "input-1", "run-2");
     * ```
     */
    bindContinuationRun(goalId: string, targetRunId: string, triggerId: string, appliedRunId: string): void {
        this.database.exec("BEGIN IMMEDIATE");
        try {
            const row = this.database.prepare("SELECT trigger_id, applied_run_id FROM trigger_goal_continuations WHERE goal_id = ? AND target_run_id = ?")
                .get(goalId, targetRunId) as { trigger_id: string; applied_run_id: string | null } | undefined;
            if (row === undefined || row.trigger_id !== triggerId) throw new Error("Continuation record does not match the input");
            if (row.applied_run_id !== null && row.applied_run_id !== appliedRunId) {
                throw new Error("Continuation record already points to a different Run");
            }
            this.database.prepare("UPDATE trigger_goal_continuations SET applied_run_id = ? WHERE goal_id = ? AND target_run_id = ?")
                .run(appliedRunId, goalId, targetRunId);
            this.database.exec("COMMIT");
        } catch (error) {
            this.database.exec("ROLLBACK");
            throw error;
        }
    }

    /**
     * 读取指定终态 Run 的续接占用。
     *
     * @param goalId - 被续接的 Goal。
     * @param targetRunId - 续接前的已结算终态 Run。
     * @returns 占用记录；尚未有输入时返回 `undefined`。
     * @throws 记录值无效或 SQLite 读取失败时抛出。
     * @example
     * ```ts
     * const record = store.continuationRecord("goal-1", "run-1");
     * ```
     */
    continuationRecord(goalId: string, targetRunId: string): TriggerGoalContinuationRecord | undefined {
        const row = this.database.prepare("SELECT trigger_id, applied_run_id FROM trigger_goal_continuations WHERE goal_id = ? AND target_run_id = ?")
            .get(goalId, targetRunId) as { trigger_id: string; applied_run_id: string | null } | undefined;
        return row === undefined ? undefined : toContinuationRecord(goalId, targetRunId, row);
    }

    /**
     * 按输入身份读取续接记录。
     *
     * @param triggerId - 提交续接的输入身份。
     * @returns 占用记录；该身份不是续接输入时返回 `undefined`。
     * @throws 记录值无效或 SQLite 读取失败时抛出。
     * @example
     * ```ts
     * const record = store.continuationForTrigger("input-1");
     * ```
     */
    continuationForTrigger(triggerId: string): TriggerGoalContinuationRecord | undefined {
        const row = this.database.prepare("SELECT goal_id, target_run_id, applied_run_id FROM trigger_goal_continuations WHERE trigger_id = ?")
            .get(triggerId) as { goal_id: string; target_run_id: string; applied_run_id: string | null } | undefined;
        return row === undefined ? undefined : toContinuationRecord(row.goal_id, row.target_run_id, { trigger_id: triggerId, applied_run_id: row.applied_run_id });
    }

    /**
     * 将已完成终态的 Goal 按当前受理顺序重新放入派发队列。
     *
     * @remarks 只接受已终态、无待恢复记录的队列项；清除原 Worker 绑定并追加到队列末尾。
     * @param goalId - 要重新派发的 Goal。
     * @throws 队列项不存在、尚未终态、存在待恢复记录或 SQLite 写入失败时抛出。
     * @example
     * ```ts
     * store.requeueGoalForContinuation("goal-1");
     * ```
     */
    requeueGoalForContinuation(goalId: string): void {
        this.database.exec("BEGIN IMMEDIATE");
        try {
            const row = this.database.prepare("SELECT status FROM trigger_goal_queue WHERE goal_id = ?")
                .get(goalId) as { status: string } | undefined;
            if (row === undefined) throw new Error("Goal has no dispatch record");
            if (row.status !== "terminal") throw new Error("Goal dispatch record is not terminal");
            const recovery = this.database.prepare("SELECT status FROM trigger_worker_recoveries WHERE goal_id = ?")
                .get(goalId) as { status: string } | undefined;
            if (recovery?.status === "pending") throw new Error("Goal has a pending Worker recovery");
            const nextSequence = (this.database.prepare("SELECT COALESCE(MAX(sequence), 0) + 1 AS next FROM trigger_goal_queue")
                .get() as { next: number }).next;
            this.database.prepare("UPDATE trigger_goal_queue SET sequence = ?, status = 'queued', worker_id = NULL, generation = NULL WHERE goal_id = ?")
                .run(nextSequence, goalId);
            this.database.exec("COMMIT");
        } catch (error) {
            this.database.exec("ROLLBACK");
            throw error;
        }
    }

    /**
     * 在父级后继 Run 已提交后，原子收束结果收据和队列，避免已路由但未重新派发。
     * @example
     * store.completeSuperGoalContinuation("parent", "run-1", "result", "run-2");
     */
    completeSuperGoalContinuation(goalId: string, previousRunId: string, resultId: string, newRunId: string): void {
        this.database.exec("BEGIN IMMEDIATE");
        try {
            const result = this.read(resultId);
            const record = this.continuationRecord(goalId, previousRunId);
            if (result?.type !== "collaboration" || result.payload.action !== "result"
                || result.goalId !== goalId || record?.triggerId !== resultId
                || record.appliedRunId !== undefined && record.appliedRunId !== newRunId) {
                throw new Error("Supervisor result does not match parent continuation");
            }
            if (record.appliedRunId === undefined) {
                if (this.queueRecord(goalId)?.status !== "terminal" || this.workerRecovery(goalId)?.status === "pending") {
                    throw new Error("Parent continuation is not settled");
                }
                const nextSequence = (this.database.prepare("SELECT COALESCE(MAX(sequence), 0) + 1 AS next FROM trigger_goal_queue")
                    .get() as { next: number }).next;
                this.database.prepare("UPDATE trigger_goal_queue SET sequence = ?, status = 'queued', worker_id = NULL, generation = NULL WHERE goal_id = ?")
                    .run(nextSequence, goalId);
                this.database.prepare("UPDATE trigger_goal_continuations SET applied_run_id = ? WHERE goal_id = ? AND target_run_id = ?")
                    .run(newRunId, goalId, previousRunId);
            }
            this.database.prepare("UPDATE trigger_events SET routed = 1 WHERE id = ?").run(resultId);
            this.database.exec("COMMIT");
        } catch (error) {
            this.database.exec("ROLLBACK");
            throw error;
        }
    }

    /** @returns 按 Trigger ID 读取已校验事件；不存在时返回 `undefined`，损坏时抛出。 */
    read(triggerId: string): Trigger | undefined {
        const row = this.database.prepare("SELECT id, content FROM trigger_events WHERE id = ?").get(triggerId) as { id: string; content: string } | undefined;
        if (row === undefined) return undefined;
        const trigger = readTrigger(JSON.parse(row.content) as unknown);
        if (trigger === undefined || trigger.id !== row.id || canonicalJson(trigger) !== row.content) {
            throw new Error("Invalid stored Trigger");
        }
        return normalizeTrigger(trigger);
    }

    /**
     * 读取 Trigger 是否已持久交接给其所属处理器。
     *
     * @param triggerId - 已接收事件的稳定身份。
     * @returns 未路由、已路由或不存在；路由标记不表示 Goal 已完成。
     * @throws 路由元数据损坏或数据库读取失败时抛出。
     */
    routeStatus(triggerId: string): "unrouted" | "routed" | undefined {
        const row = this.database.prepare("SELECT routed FROM trigger_events WHERE id = ?").get(triggerId) as { routed: number } | undefined;
        if (row === undefined) return undefined;
        if (row.routed !== 0 && row.routed !== 1) throw new Error("Invalid stored Trigger route state");
        return row.routed === 1 ? "routed" : "unrouted";
    }

    /**
     * 列出尚未路由的 Trigger，按首次持久化顺序返回。
     *
     * @returns 每个 Trigger 均通过当前生成绑定验证的不可变事件。
     * @throws 持久事件损坏或 SQLite 读取失败时抛出。
     */
    unroutedTriggers(): readonly Trigger[] {
        const rows = this.database.prepare("SELECT id FROM trigger_events WHERE routed = 0 ORDER BY rowid").all() as { id: string }[];
        return rows.map(({ id }) => {
            const trigger = this.read(id);
            if (trigger === undefined) throw new Error("Unrouted Trigger disappeared");
            return trigger;
        });
    }

    /**
     * 在所属处理器完成持久交接后记录路由完成；重复确认不改变事件内容。
     *
     * @param triggerId - 已持久化 Trigger 的身份。
     * @throws Trigger 不存在、路由元数据损坏或 SQLite 写入失败时抛出。
     */
    markRouted(triggerId: string, rejectedContinuation?: { readonly goalId: string; readonly runId: string }): void {
        this.database.exec("BEGIN IMMEDIATE");
        try {
            const state = this.routeStatus(triggerId);
            if (state === undefined) throw new Error("Trigger does not exist");
            if (state === "unrouted") {
                const trigger = this.read(triggerId);
                if (trigger?.type === "instruction" && trigger.payload.action === "continue"
                    && trigger.payload.textAttachments !== undefined) {
                    const { textAttachments: _pendingInput, ...payload } = trigger.payload;
                    this.database.prepare("UPDATE trigger_events SET content = ?, routed = 1 WHERE id = ?")
                        .run(canonicalJson({ ...trigger, payload }), triggerId);
                } else {
                    this.database.prepare("UPDATE trigger_events SET routed = 1 WHERE id = ?").run(triggerId);
                }
                if (trigger?.type === "work" && !("goalId" in trigger)) this.clearFrozenAttachments(triggerId);
            }
            this.database.prepare("DELETE FROM trigger_admission_failures WHERE trigger_id = ?").run(triggerId);
            if (rejectedContinuation !== undefined && state === "unrouted") {
                // 只释放同一已拒绝输入的未应用占用；已绑定到后继 Run 的记录绝不可删除。
                this.database.prepare("DELETE FROM trigger_goal_continuations WHERE trigger_id = ? AND goal_id = ? AND target_run_id = ? AND applied_run_id IS NULL")
                    .run(triggerId, rejectedContinuation.goalId, rejectedContinuation.runId);
            }
            this.database.exec("COMMIT");
        } catch (error) {
            this.database.exec("ROLLBACK");
            throw error;
        }
    }

    /**
     * 读取这一 Run 首条仍需派发或结算的取消，恢复时复用原输入。
     *
     * @example store.pendingCancellation("goal-1", "run-1");
     */
    pendingCancellation(goalId: string, runId: string): string | undefined {
        const row = this.database.prepare(`SELECT id FROM trigger_events
            WHERE routed = 0 AND json_extract(content, '$.goalId') = ?
                AND json_extract(content, '$.type') = 'instruction'
                AND json_extract(content, '$.payload.action') = 'cancel'
                AND json_extract(content, '$.payload.runId') = ?
            ORDER BY rowid LIMIT 1`).get(goalId, runId) as { id: string } | undefined;
        return row?.id;
    }

    /**
     * 原子保存确定的取消拒绝并结束路由；传输失败不得调用。首个已结算结果不可改写。
     *
     * @example store.rejectCancellation("stop-1", "RUN_NOT_FOUND");
     */
    rejectCancellation(triggerId: string, reason: TriggerCancellationRejection): void {
        const trigger = this.read(triggerId);
        if (trigger?.type !== "instruction" || trigger.payload.action !== "cancel") {
            throw new Error("Cancellation rejection requires a stored cancel Trigger");
        }
        this.database.exec("BEGIN IMMEDIATE");
        try {
            if (this.routeStatus(triggerId) === "unrouted") {
                this.database.prepare("INSERT INTO trigger_cancel_rejections (trigger_id, reason) VALUES (?, ?)")
                    .run(triggerId, reason);
                this.database.prepare("UPDATE trigger_events SET routed = 1 WHERE id = ?").run(triggerId);
            }
            this.database.exec("COMMIT");
        } catch (error) {
            this.database.exec("ROLLBACK");
            throw error;
        }
    }

    /** @returns 已结算取消的明确拒绝；未拒绝或未结算时不返回值。 */
    cancellationRejection(triggerId: string): TriggerCancellationRejection | undefined {
        const row = this.database.prepare("SELECT reason FROM trigger_cancel_rejections WHERE trigger_id = ?")
            .get(triggerId) as { reason: TriggerCancellationRejection } | undefined;
        return row?.reason;
    }

    /**
     * 读取 Trigger 首次写入时由 SQLite 分配的稳定顺序号。
     *
     * @param triggerId - 事件的稳定身份。
     * @returns 数据库插入顺序；Trigger 不存在时返回 `undefined`。
     * @throws SQLite 读取失败时抛出。
     * @example
     * ```ts
     * const sequence = store.sequence("trigger-1");
     * ```
     */
    sequence(triggerId: string): number | undefined {
        const row = this.database.prepare("SELECT rowid AS sequence FROM trigger_events WHERE id = ?")
            .get(triggerId) as { sequence: number } | undefined;
        if (row === undefined) return undefined;
        if (!Number.isSafeInteger(row.sequence) || row.sequence < 1) throw new Error("Invalid Trigger sequence");
        return row.sequence;
    }

    /**
     * 按接收顺序读取关联指定 Goal 的不可变 Trigger。
     *
     * @param goalId - Trigger 顶层关联的 Goal 身份。
     * @returns 该 Goal 的已校验事件；没有事件时返回空数组。
     * @throws 持久记录损坏或数据库读取失败时抛出。
     * @example
     * ```ts
     * const reports = store.listGoalTriggers("goal-1");
     * ```
     */
    listGoalTriggers(goalId: string): readonly Trigger[] {
        if (!goalId.trim()) throw new Error("Goal identity is required");
        const rows = this.database.prepare("SELECT id FROM trigger_events WHERE json_extract(content, '$.goalId') = ? ORDER BY rowid").all(goalId) as { id: string }[];
        return rows.map(({ id }) => {
            const trigger = this.read(id);
            if (trigger === undefined) throw new Error("Goal Trigger disappeared");
            return trigger;
        });
    }


    /**
     * 保存 Action 权限请求等待人工处理时的失败关闭原因。
     *
     * @param triggerId - 持久化的 `permission.requested` Trigger ID。
     * @param reason - 不含原始 Action 参数的稳定故障分类。
     * @throws Trigger 不是有效的 Worker Action 权限请求或存储失败时抛出。
     */
    recordActionPermissionFailure(triggerId: string, reason: TriggerActionPermissionFailureReason): void {
        const trigger = this.read(triggerId);
        if (trigger === undefined || trigger.type !== "permission" || trigger.payload.action !== "requested"
            || trigger.target !== "supervisor" || trigger.source.role !== "worker" || !("goalId" in trigger)
            || !trigger.source.workerId.trim() || !trigger.source.generation.trim()) {
            throw new Error("Action permission failure requires a stored permission request Trigger");
        }
        const request = decodeTriggerActionPermissionRequest(trigger);
        if (request.requestId !== trigger.id) throw new Error("Action permission failure request identity is invalid");
        this.database.prepare(`INSERT INTO trigger_permission_failures (trigger_id, reason) VALUES (?, ?)
            ON CONFLICT(trigger_id) DO UPDATE SET reason = excluded.reason`).run(triggerId, reason);
    }

    /** @returns 指定权限请求 Trigger 的失败关闭原因；尚未失败或不存在时返回 undefined。 */
    actionPermissionFailure(triggerId: string): TriggerActionPermissionFailureReason | undefined {
        const row = this.database.prepare("SELECT reason FROM trigger_permission_failures WHERE trigger_id = ?").get(triggerId) as { reason: TriggerActionPermissionFailureReason } | undefined;
        return row?.reason;
    }

    /**
     * 保存 work Trigger 尚未路由的准入故障，供 Supervisor 恢复处理时诊断。
     *
     * @param triggerId - 已持久化的 work Trigger ID。
     * @param reason - 不含原始材料的准入故障分类。
     * @throws Trigger 不存在、已路由、不是 work Trigger 或 SQLite 写入失败时抛出。
     * @example
     * ```ts
     * store.recordAdmissionFailure("work-1", "model-failed");
     * ```
     */
    recordAdmissionFailure(triggerId: string, reason: TriggerAdmissionFailureReason): void {
        const trigger = this.read(triggerId);
        if (trigger === undefined || !isWorkTrigger(trigger) || this.routeStatus(triggerId) !== "unrouted") {
            throw new Error("Admission failure requires an unrouted work Trigger");
        }
        this.database.prepare(`INSERT INTO trigger_admission_failures (trigger_id, reason) VALUES (?, ?)
            ON CONFLICT(trigger_id) DO UPDATE SET reason = excluded.reason`).run(triggerId, reason);
    }

    /** @returns 指定 work Trigger 的准入故障；未记录或 Trigger 不存在时返回 undefined。 */
    admissionFailure(triggerId: string): TriggerAdmissionFailureReason | undefined {
        const row = this.database.prepare("SELECT reason FROM trigger_admission_failures WHERE trigger_id = ?").get(triggerId) as { reason: TriggerAdmissionFailureReason } | undefined;
        return row?.reason;
    }

    /**
     * 原子确认权限请求与已应用回复的持久路由状态。
     *
     * @remarks 仅在 Worker 已应用回复并持久化 Goal 进度后调用；请求和回复必须绑定同一 Goal 与 Worker 代次。
     * @param requestTriggerId - Worker 发出的权限请求 Trigger ID。
     * @param replyTriggerId - 已应用的 permission 或 interaction 回复 Trigger ID。
     * @throws 请求、回复、Action、Goal 或 Worker 身份不匹配时回滚并抛出。
     * @example
     * ```ts
     * store.markActionPermissionReplyRouted("permission-request-1", "interaction-reply-1");
     * ```
     */
    markActionPermissionReplyRouted(requestTriggerId: string, replyTriggerId: string): void {
        this.database.exec("BEGIN IMMEDIATE");
        try {
            const request = this.read(requestTriggerId);
            const reply = this.read(replyTriggerId);
            if (request === undefined || request.type !== "permission" || request.payload.action !== "requested"
                || request.target !== "supervisor" || request.source.role !== "worker" || !("goalId" in request)) {
                throw new Error("Action permission request Trigger is invalid");
            }
            const requestPayload = decodeTriggerActionPermissionRequest(request);
            if (request.id !== requestPayload.requestId) throw new Error("Action permission request identity is invalid");
            if (reply === undefined || !("goalId" in reply) || reply.goalId !== request.goalId || !("replyTo" in reply)
                || reply.replyTo !== request.id || reply.target !== "worker"
                || (reply.source.role !== "external" && reply.source.role !== "supervisor")) {
                throw new Error("Action permission reply identity is inconsistent");
            }
            if (reply.type === "permission" && reply.payload.action === "decided") {
                const replyPayload = decodeTriggerActionPermissionReply(reply, request);
                if (replyPayload.requestId !== requestTriggerId
                    || replyPayload.actionId !== requestPayload.actionId || replyPayload.runId !== requestPayload.runId
                    || replyPayload.interactionId !== requestPayload.interactionId || replyPayload.commitRevision !== requestPayload.commitRevision
                    || replyPayload.workerId !== request.source.workerId || replyPayload.generation !== request.source.generation) {
                    throw new Error("Action permission reply payload identity is inconsistent");
                }
            } else if (reply.type === "interaction" && reply.payload.action === "answered") {
                const answer = reply.payload.answer;
                const isActionDecision = answer.kind === "approve_action" || answer.kind === "approve_action_revision" || answer.kind === "reject_action";
                if (!isActionDecision || answer.actionId !== requestPayload.actionId
                    || ((answer.kind === "approve_action" || answer.kind === "approve_action_revision") && answer.approvalInputId !== reply.id)
                    || (answer.kind === "reject_action" && !answer.reason.trim())) {
                    throw new Error("Action permission interaction payload is inconsistent");
                }
            } else {
                throw new Error("Trigger is not an Action permission reply");
            }
            this.database.prepare("UPDATE trigger_events SET routed = 1 WHERE id IN (?, ?)").run(requestTriggerId, replyTriggerId);
            this.database.prepare("DELETE FROM trigger_permission_failures WHERE trigger_id = ?").run(requestTriggerId);
            this.database.exec("COMMIT");
        } catch (error) {
            this.database.exec("ROLLBACK");
            throw error;
        }
    }


    /**
     * 为尚未路由的 work Trigger 保留 Goal 身份，以便故障恢复使用同一身份。
     *
     * @remarks 同一 Trigger 的重复保留必须使用同一 Goal ID；其他 Trigger 不能占用该 ID。
     * @param triggerId - 已保存 work Trigger 的 ID。
     * @param goalId - 该事件拟创建的 Goal 身份。
     * @throws Trigger 不存在、已路由、不是 Supervisor-targeted work 或身份冲突时抛出。
     */
    reserveGoal(triggerId: string, goalId: string): void {
        if (!goalId.trim()) throw new Error("Invalid Goal identity");
        this.database.exec("BEGIN IMMEDIATE");
        try {
            const trigger = this.read(triggerId);
            if (trigger === undefined || this.routeStatus(triggerId) !== "unrouted" || !isWorkTrigger(trigger)
                || trigger.target !== "supervisor") throw new Error("Goal reservation requires an unrouted work Trigger");
            const current = this.database.prepare("SELECT goal_id FROM trigger_goal_reservations WHERE trigger_id = ?").get(triggerId) as { goal_id: string } | undefined;
            if (current !== undefined && current.goal_id !== goalId) throw new Error("Goal reservation conflict");
            const owner = this.database.prepare("SELECT trigger_id FROM trigger_goal_reservations WHERE goal_id = ?").get(goalId) as { trigger_id: string } | undefined;
            if (owner !== undefined && owner.trigger_id !== triggerId) throw new Error("Goal identity already reserved");
            if (current === undefined) this.database.prepare("INSERT INTO trigger_goal_reservations (trigger_id, goal_id) VALUES (?, ?)").run(triggerId, goalId);
            this.database.exec("COMMIT");
        } catch (error) {
            this.database.exec("ROLLBACK");
            throw error;
        }
    }

    /** @returns 此 Trigger 已保留的 Goal ID，尚未保留时返回 `undefined`。 */
    reservedGoal(triggerId: string): string | undefined {
        const row = this.database.prepare("SELECT goal_id FROM trigger_goal_reservations WHERE trigger_id = ?").get(triggerId) as { goal_id: string } | undefined;
        return row?.goal_id;
    }

    /**
     * 冻结完整 Goal 创建意图，用于发布中断后恢复相同内容。
     *
     * @param triggerId - 已保留 Goal ID 的 work Trigger。
     * @param goal - 尚未发布的完整 Goal；重试须使用相同内容。
     * @throws Goal 与保留身份不符、Trigger 已路由、意图冲突或存储失败时抛出。
     */
    freezeGoal(triggerId: string, goal: Goal): void {
        const snapshot = canonicalJson(goalSnapshotCodec.encode(goal));
        this.database.exec("BEGIN IMMEDIATE");
        try {
            const row = this.database.prepare("SELECT goal_id, snapshot FROM trigger_goal_reservations WHERE trigger_id = ?").get(triggerId) as { goal_id: string; snapshot: string | null } | undefined;
            if (row === undefined || this.routeStatus(triggerId) !== "unrouted" || row.goal_id !== goal.id) throw new Error("Goal reservation does not match unrouted Trigger");
            if (row.snapshot !== null && row.snapshot !== snapshot) throw new Error("Goal creation intent conflict");
            if (row.snapshot === null) this.database.prepare("UPDATE trigger_goal_reservations SET snapshot = ? WHERE trigger_id = ?").run(snapshot, triggerId);
            this.database.exec("COMMIT");
        } catch (error) {
            this.database.exec("ROLLBACK");
            throw error;
        }
    }

    /** @returns 经过当前快照协议校验的已冻结 Goal；尚未冻结时返回 `undefined`。 */
    frozenGoal(triggerId: string): Goal | undefined {
        const row = this.database.prepare("SELECT goal_id, snapshot FROM trigger_goal_reservations WHERE trigger_id = ?").get(triggerId) as { goal_id: string; snapshot: string | null } | undefined;
        if (row === undefined || row.snapshot === null) return undefined;
        const goal = goalSnapshotCodec.decode(JSON.parse(row.snapshot));
        if (goal.id !== row.goal_id) throw new Error("Goal creation intent identity conflict");
        return goal;
    }

    /**
     * 原子写入已发布 Goal 的 FIFO 派发队列。
     *
     * @remarks 队列记录 Goal 的 FIFO 准入与 Worker 所有权；入队和 Trigger 路由标记在同一事务提交。
     * @param triggerId - 保留 Goal 身份的 work Trigger ID。
     * @throws Goal 未保留或未冻结、队列绑定冲突或存储失败时抛出。
     */
    acceptGoal(triggerId: string): void {
        this.database.exec("BEGIN IMMEDIATE");
        try {
            const trigger = this.read(triggerId);
            const goalId = this.reservedGoal(triggerId);
            if (trigger === undefined || !isWorkTrigger(trigger) || goalId === undefined) throw new Error("Goal reservation does not exist");
            if (this.frozenGoal(triggerId) === undefined) throw new Error("Goal creation intent is not frozen");
            const queued = this.database.prepare("SELECT goal_id FROM trigger_goal_queue WHERE trigger_id = ?").get(triggerId) as { goal_id: string } | undefined;
            if (queued !== undefined && queued.goal_id !== goalId) throw new Error("Goal queue identity conflict");
            if (queued === undefined) this.database.prepare("INSERT INTO trigger_goal_queue (trigger_id, goal_id) VALUES (?, ?)").run(triggerId, goalId);
            this.database.prepare("UPDATE trigger_events SET routed = 1 WHERE id = ?").run(triggerId);
            this.clearFrozenAttachments(triggerId);
            this.database.prepare("DELETE FROM trigger_admission_failures WHERE trigger_id = ?").run(triggerId);
            this.database.exec("COMMIT");
        } catch (error) {
            this.database.exec("ROLLBACK");
            throw error;
        }
    }

    /** 发布或拒绝后只保留首个 Run 的收据信息，不在 SQLite 预备快照保留附件副本。 */
    private clearFrozenAttachments(triggerId: string): void {
        const goal = this.frozenGoal(triggerId);
        if (!goal?.state.messages.some(message => message.role === "user" && message.textAttachments !== undefined)) return;
        const messages = goal.state.messages.map(message => {
            if (message.role !== "user" || message.textAttachments === undefined) return message;
            const { textAttachments: _pendingInput, ...identity } = message;
            return identity;
        });
        const snapshot = goalSnapshotCodec.encode({ ...goal, state: { ...goal.state, messages } });
        this.database.prepare("UPDATE trigger_goal_reservations SET snapshot = ? WHERE trigger_id = ?")
            .run(canonicalJson(snapshot), triggerId);
    }

    /** @returns 已由指定 Trigger 入队的 Goal ID；尚未入队时返回 `undefined`。 */
    queuedGoalForTrigger(triggerId: string): string | undefined {
        const row = this.database.prepare("SELECT goal_id FROM trigger_goal_queue WHERE trigger_id = ?").get(triggerId) as { goal_id: string } | undefined;
        return row?.goal_id;
    }

    /** @returns 已准入 Goal 的身份，按队列事务提交顺序排列。 */
    queuedGoalIds(): readonly string[] {
        const rows = this.database.prepare("SELECT goal_id FROM trigger_goal_queue WHERE status <> 'terminal' ORDER BY sequence").all() as { goal_id: string }[];
        return rows.map(({ goal_id }) => goal_id);
    }

    /**
     * 列出持久 Goal 队列记录，用于在 Supervisor 重启后结算已路由 Goal 的文件创建意图。
     *
     * @returns 按 FIFO 顺序返回当前和终态 Goal 的队列记录。
     * @throws 队列记录损坏或 SQLite 读取失败时抛出。
     * @example
     * ```ts
     * for (const item of store.goalQueueRecords()) await cleanup(item.triggerId);
     * ```
     */
    goalQueueRecords(): readonly TriggerGoalQueueRecord[] {
        const rows = this.database.prepare("SELECT goal_id FROM trigger_goal_queue ORDER BY sequence").all() as { goal_id: string }[];
        return rows.map(({ goal_id }) => {
            const record = this.queueRecord(goal_id);
            if (record === undefined) throw new Error("Goal queue record disappeared");
            return record;
        });
    }

    /** 仅列出仍可能派发的 Goal，不扫描历史终态或显式暂停项。 */
    dispatchCandidates(): readonly string[] {
        const rows = this.database.prepare(`SELECT goal_id FROM trigger_goal_queue WHERE status = 'queued'
            AND goal_id NOT IN (SELECT goal_id FROM goal_start_holds) ORDER BY sequence`).all() as { goal_id: string }[];
        return rows.map(row => row.goal_id);
    }

    /** @returns 当前队首未绑定 Goal；已认领和终态项目不会被再次派发。 */
    nextQueuedGoal(): string | undefined {
        const row = this.database.prepare("SELECT goal_id FROM trigger_goal_queue WHERE status = 'queued' ORDER BY sequence LIMIT 1").get() as { goal_id: string } | undefined;
        return row?.goal_id;
    }

    /** @returns 持久队列中的指定 Goal 记录；不存在时返回 `undefined`。 */
    queueRecord(goalId: string): TriggerGoalQueueRecord | undefined {
        const row = this.database.prepare("SELECT sequence, goal_id, trigger_id, status, worker_id, generation FROM trigger_goal_queue WHERE goal_id = ?").get(goalId) as {
            sequence: number; goal_id: string; trigger_id: string; status: TriggerGoalQueueRecord["status"]; worker_id: string | null; generation: string | null;
        } | undefined;
        if (row === undefined) return undefined;
        if ((row.worker_id === null) !== (row.generation === null)
            || (row.status === "queued" && row.worker_id !== null)
            || (row.status !== "queued" && row.worker_id === null)) throw new Error("Invalid stored Goal queue record");
        return {
            sequence: row.sequence,
            goalId: row.goal_id,
            triggerId: row.trigger_id,
            status: row.status,
            ...(row.worker_id === null ? {} : { workerId: row.worker_id }),
            ...(row.generation === null ? {} : { generation: row.generation }),
        };
    }

    /**
     * 按入队顺序把队首 Goal 持久绑定到空闲 Worker 进程。
     *
     * @remarks
     * 调用方须持有 Supervisor 所有权并确认 Worker 身份。绑定只表示派发意图，
     * 不证明进程已收到或完成；中断后不得仅凭超时解除绑定或盲目重派。
     *
     * @param owner - 当前工作区的 Supervisor 所有权。
     * @param workerId - 空闲逻辑 Worker 身份。
     * @param generation - 已确认的 Worker 进程代次。
     * @param eligibleGoalId - 调度器从 FIFO 候选中验证的可运行 Goal。指定时不会因抢占而误领其它 Goal。
     * @returns 已领取的 Goal ID；没有可用项时返回 undefined。
     * @throws 身份为空、Worker 已绑定 Goal 或存储失败时抛出。
     */
    async claimNextGoal(owner: SupervisorOwnership, workerId: string, generation: string, eligibleGoalId?: string): Promise<string | undefined> {
        return owner.run(async () => this.claimNextGoalOwned(workerId, generation, eligibleGoalId));
    }

    private claimNextGoalOwned(workerId: string, generation: string, eligibleGoalId?: string): string | undefined {
        if (!workerId.trim() || !generation.trim()) throw new Error("Invalid Worker identity");
        this.database.exec("BEGIN IMMEDIATE");
        try {
            const busy = this.database.prepare("SELECT goal_id FROM trigger_goal_queue WHERE worker_id = ? AND status IN ('claimed', 'waiting')").get(workerId);
            if (busy !== undefined) throw new Error("Worker already has a Goal");
            const row = this.database.prepare(`SELECT goal_id FROM trigger_goal_queue WHERE status = 'queued'
                AND goal_id NOT IN (SELECT goal_id FROM goal_start_holds) AND (? IS NULL OR goal_id = ?)
                ORDER BY sequence LIMIT 1`).get(eligibleGoalId ?? null, eligibleGoalId ?? null) as { goal_id: string } | undefined;
            if (row !== undefined) {
                this.database.prepare("UPDATE trigger_goal_queue SET worker_id = ?, generation = ?, status = 'claimed' WHERE goal_id = ? AND status = 'queued'").run(workerId, generation, row.goal_id);
                this.database.prepare("INSERT OR IGNORE INTO goal_first_claims (goal_id) VALUES (?)").run(row.goal_id);
            }
            this.database.exec("COMMIT");
            return row?.goal_id;
        } catch (error) {
            this.database.exec("ROLLBACK");
            throw error;
        }
    }

    /**
     * 查询 Worker 的持久派发绑定，供响应丢失和重启后的身份核对使用。
     *
     * @param workerId - 逻辑 Worker 身份。
     * @param generation - 待核对的进程代次。
     * @returns 该进程绑定的 Goal ID；无绑定时返回 undefined。
     * @throws 存在其他进程代次的绑定或存储失败时抛出。
     */
    workerClaim(workerId: string, generation: string): string | undefined {
        const row = this.database.prepare("SELECT goal_id, generation FROM trigger_goal_queue WHERE worker_id = ? AND status IN ('claimed', 'waiting')").get(workerId) as { goal_id: string; generation: string } | undefined;
        if (row !== undefined && row.generation !== generation) throw new Error("Worker process generation does not match its Goal binding");
        return row?.goal_id;
    }

    /**
     * 记录失联或退出 Worker 的待恢复 Goal。
     *
     * @remarks
     * 需要 Supervisor 已路由的异常退出观察和匹配的活动绑定。同代次的已确认
     * 进程退出证据可以补齐仅失联的记录；其他证据冲突不得覆盖已有记录。
     *
     * @param owner - 当前工作区的 Supervisor 所有权。
     * @param input - 已观察到退出的 Worker 与 Goal 身份。
     * @returns 已存在或新建的待恢复记录。
     * @throws 生命周期证据、队列绑定或存储失败时抛出。
     */
    async recordWorkerRecovery(
        owner: SupervisorOwnership,
        input: Omit<TriggerWorkerRecoveryRecord, "status">,
    ): Promise<TriggerWorkerRecoveryRecord> {
        return owner.runExclusive(JSON.stringify(["worker-recovery", input.goalId]), async () => {
            this.database.exec("BEGIN IMMEDIATE");
            try {
                this.assertWorkerRecoveryBinding(input);
                const processExit = this.assertUnexpectedExitLifecycle(input);
                const existing = this.workerRecovery(input.goalId);
                if (existing !== undefined) {
                    if (existing.workerId !== input.workerId || existing.generation !== input.generation) {
                        throw new Error("Worker recovery identity conflict");
                    }
                    if (existing.lifecycleTriggerId === input.lifecycleTriggerId) {
                        this.database.exec("COMMIT");
                        return existing;
                    }
                    if (existing.status !== "pending" || processExit === undefined
                        || this.assertUnexpectedExitLifecycle(existing) !== undefined) {
                        throw new Error("Worker recovery identity conflict");
                    }
                    this.database.prepare("UPDATE trigger_worker_recoveries SET lifecycle_trigger_id = ? WHERE goal_id = ?")
                        .run(input.lifecycleTriggerId, input.goalId);
                    this.database.exec("COMMIT");
                    return { ...existing, lifecycleTriggerId: input.lifecycleTriggerId };
                }
                this.database.prepare(`INSERT INTO trigger_worker_recoveries
                    (goal_id, worker_id, generation, lifecycle_trigger_id, status) VALUES (?, ?, ?, ?, 'pending')`)
                    .run(input.goalId, input.workerId, input.generation, input.lifecycleTriggerId);
                this.database.exec("COMMIT");
                return { ...input, status: "pending" };
            } catch (error) {
                this.database.exec("ROLLBACK");
                throw error;
            }
        });
    }

    private assertWorkerRecoveryBinding(
        input: Pick<TriggerWorkerRecoveryRecord, "goalId" | "workerId" | "generation">,
        includeTerminal = false,
    ): TriggerGoalQueueRecord {
        const queue = this.queueRecord(input.goalId);
        if (queue === undefined || queue.workerId !== input.workerId || queue.generation !== input.generation
            || (queue.status !== "claimed" && queue.status !== "waiting" && !(includeTerminal && queue.status === "terminal"))) {
            throw new Error("Worker recovery does not match an active Goal binding");
        }
        return queue;
    }

    private assertUnexpectedExitLifecycle(
        { lifecycleTriggerId, workerId, generation }: Pick<TriggerWorkerRecoveryRecord, "lifecycleTriggerId" | "workerId" | "generation">,
    ) {
        const lifecycle = this.read(lifecycleTriggerId);
        if (lifecycle?.type !== "lifecycle" || this.routeStatus(lifecycleTriggerId) !== "routed"
            || lifecycle.source.role !== "supervisor" || lifecycle.target !== "supervisor"
            || lifecycle.payload.action !== "exited" || lifecycle.payload.outcome !== "unexpected") {
            throw new Error("Worker recovery requires a routed Supervisor unexpected-exit observation");
        }
        const exit = lifecycle.payload.processExit;
        if (exit !== undefined && (exit.workerId !== workerId || exit.generation !== generation)) {
            throw new Error("Worker exit evidence does not match the recovery binding");
        }
        return exit;
    }

    /** @returns 指定 Goal 的 Worker 恢复记录；尚未观察到可信退出时返回 `undefined`。 */
    workerRecovery(goalId: string): TriggerWorkerRecoveryRecord | undefined {
        const row = this.database.prepare(`SELECT goal_id, worker_id, generation, lifecycle_trigger_id, status
            FROM trigger_worker_recoveries WHERE goal_id = ?`).get(goalId) as {
            goal_id: string; worker_id: string; generation: string; lifecycle_trigger_id: string; status: "pending" | "resumed";
        } | undefined;
        return row === undefined ? undefined : {
            goalId: row.goal_id,
            workerId: row.worker_id,
            generation: row.generation,
            lifecycleTriggerId: row.lifecycle_trigger_id,
            status: row.status,
        };
    }

    /** @returns 尚待明确恢复决定的 Worker Goal，按原队列顺序排列。 */
    workerRecoveries(): readonly TriggerWorkerRecoveryRecord[] {
        const rows = this.database.prepare(`SELECT r.goal_id, r.worker_id, r.generation, r.lifecycle_trigger_id, r.status
            FROM trigger_worker_recoveries r JOIN trigger_goal_queue q ON q.goal_id = r.goal_id
            WHERE r.status = 'pending' ORDER BY q.sequence`).all() as {
            goal_id: string; worker_id: string; generation: string; lifecycle_trigger_id: string; status: "pending" | "resumed";
        }[];
        return rows.map((row) => ({ goalId: row.goal_id, workerId: row.worker_id, generation: row.generation,
            lifecycleTriggerId: row.lifecycle_trigger_id, status: row.status }));
    }

    /**
     * 在已验证的显式恢复决定后，保留队列顺序并释放原 Worker 绑定。
     *
     * @param owner - 当前工作区的 Supervisor 所有权。
     * @param goalId - 等待恢复决定的 Goal。
     * @param workerId - 生命周期证据中的 Worker。
     * @param generation - 生命周期证据中的 OS 进程代次。
     * @returns 首次恢复时返回 `true`；重复调用返回 `false`。
     * @throws 恢复记录、原队列绑定不匹配或存储失败时抛出。
     */
    async requeueRecoveredGoal(owner: SupervisorOwnership, goalId: string, workerId: string, generation: string): Promise<boolean> {
        return owner.runExclusive(JSON.stringify(["worker-recovery", goalId]), async () => {
            this.database.exec("BEGIN IMMEDIATE");
            try {
                const recovery = this.workerRecovery(goalId);
                if (recovery === undefined || recovery.workerId !== workerId || recovery.generation !== generation) {
                    throw new Error("Goal has no matching confirmed Worker recovery");
                }
                if (recovery.status === "resumed") {
                    this.database.exec("COMMIT");
                    return false;
                }
                const queue = this.queueRecord(goalId);
                if (queue === undefined || queue.workerId !== workerId || queue.generation !== generation
                    || (queue.status !== "claimed" && queue.status !== "waiting")) {
                    throw new Error("Goal queue assignment changed before recovery");
                }
                this.database.prepare(`UPDATE trigger_goal_queue SET worker_id = NULL, generation = NULL, status = 'queued'
                    WHERE goal_id = ? AND worker_id = ? AND generation = ?`).run(goalId, workerId, generation);
                this.database.prepare("UPDATE trigger_worker_recoveries SET status = 'resumed' WHERE goal_id = ?").run(goalId);
                this.database.exec("COMMIT");
                return true;
            } catch (error) {
                this.database.exec("ROLLBACK");
                throw error;
            }
        });
    }

    /**
     * 在已确认退出的 Worker 所持 Run 结算为取消后，释放队列绑定并移除恢复记录。
     *
     * @remarks
     * 在与 Resume 共用的 Goal 恢复锁内核对生命周期证据和队列绑定。调用方在 finalize
     * 内结算 Run；只有它成功返回才结束队列并删除恢复记录。失败时可按原身份重试。
     *
     * @param owner - 当前工作区的 Supervisor 所有权。
     * @param input - 当前待恢复的 Worker、Goal 和退出记录身份。
     * @param finalize - 原绑定仍在时执行的短提交；队列已终态时只核对已取消快照，返回 false 时保留恢复记录。
     * @returns 本次是否清理了恢复记录。
     * @throws 恢复记录与队列绑定不匹配或存储失败时抛出。
     * @example
     * ```ts
     * await store.settleCancelledRecovery(owner, recovery, finalizeRun);
     * ```
     */
    async settleCancelledRecovery(
        owner: SupervisorOwnership,
        input: TriggerWorkerRecoveryRecord,
        finalize: (queue: TriggerGoalQueueRecord) => Promise<boolean>,
    ): Promise<boolean> {
        return owner.runExclusive(JSON.stringify(["worker-recovery", input.goalId]), async () => {
            const recovery = this.workerRecovery(input.goalId);
            if (recovery?.status !== "pending" || recovery.workerId !== input.workerId
                || recovery.generation !== input.generation || recovery.lifecycleTriggerId !== input.lifecycleTriggerId) return false;
            const queue = this.assertWorkerRecoveryBinding(recovery, true);
            this.assertUnexpectedExitLifecycle(recovery);
            if (!await finalize(queue)) return false;
            this.database.exec("BEGIN IMMEDIATE");
            try {
                this.assertWorkerRecoveryBinding(recovery, true);
                this.database.prepare(`UPDATE trigger_goal_queue SET status = 'terminal'
                    WHERE goal_id = ? AND worker_id = ? AND generation = ?`)
                    .run(input.goalId, input.workerId, input.generation);
                this.database.prepare("DELETE FROM trigger_worker_recoveries WHERE goal_id = ?").run(input.goalId);
                this.database.exec("COMMIT");
                return true;
            } catch (error) {
                this.database.exec("ROLLBACK");
                throw error;
            }
        });
    }

    /**
     * 持久化 Worker 对 Goal 的等待或终态报告。
     *
     * @remarks
     * 只有当前 generation 对应的活动绑定可更新。终态收据保留原 Worker 身份作审计，
     * 但释放 Worker 独占约束，后续可复用同一进程；重复写入相同状态幂等，终态不能回退。
     *
     * @param owner - 当前 Supervisor 所有权。
     * @param workerId - 已登记的逻辑 Worker。
     * @param generation - 本次 OS 进程代次。
     * @param goalId - 当前绑定的 Goal。
     * @param status - Runtime 已报告的等待或终态。
     * @throws 身份、绑定或状态转换不一致时抛出。
     * @example
     * ```ts
     * await store.markWorkerGoalStatus(owner, "worker-1", "generation-1", "goal-1", "waiting");
     * ```
     */
    async markWorkerGoalStatus(
        owner: SupervisorOwnership,
        workerId: string,
        generation: string,
        goalId: string,
        status: "waiting" | "terminal",
    ): Promise<void> {
        await owner.runExclusive(JSON.stringify(["worker-status", workerId, goalId]), async () => {
            this.database.exec("BEGIN IMMEDIATE");
            try {
                const row = this.database.prepare("SELECT generation, status FROM trigger_goal_queue WHERE worker_id = ? AND goal_id = ?").get(workerId, goalId) as { generation: string; status: string } | undefined;
                const isActive = row?.status === "claimed" || row?.status === "waiting";
                const isRepeatedTerminal = row?.status === "terminal" && status === "terminal";
                if (row === undefined || row.generation !== generation || (!isActive && !isRepeatedTerminal)) {
                    throw new Error("Worker Goal status binding conflict");
                }
                if (row.status !== status) {
                    this.database.prepare("UPDATE trigger_goal_queue SET status = ? WHERE worker_id = ? AND goal_id = ?").run(status, workerId, goalId);
                }
                this.database.exec("COMMIT");
            } catch (error) {
                this.database.exec("ROLLBACK");
                throw error;
            }
        });
    }


    /** 释放数据库连接。 */
    close(): void { this.database.close(); }
}

function normalizeTrigger(input: unknown): Trigger {
    const trigger = readTrigger(input);
    if (trigger === undefined) throw new Error("Invalid Trigger");
    const goalId = "goalId" in trigger ? trigger.goalId : undefined;
    if (!trigger.id.trim() || (goalId !== undefined && !goalId.trim())
        || (trigger.source.role === "worker" && (!trigger.source.workerId.trim() || !trigger.source.generation.trim()))
        || (trigger.source.role === "external" && !trigger.source.externalId.trim())) {
        throw new Error("Invalid Trigger identity");
    }
    return trigger;
}

function isWorkTrigger(trigger: Trigger): trigger is Extract<Trigger, { readonly type: "work" }> {
    return trigger.type === "work";
}

function toContinuationRecord(
    goalId: string,
    targetRunId: string,
    row: { readonly trigger_id: string; readonly applied_run_id: string | null },
): TriggerGoalContinuationRecord {
    if (!goalId.trim() || !targetRunId.trim() || !row.trigger_id.trim()) throw new Error("Invalid continuation record");
    return {
        goalId,
        targetRunId,
        triggerId: row.trigger_id,
        ...(row.applied_run_id === null ? {} : { appliedRunId: row.applied_run_id }),
    };
}

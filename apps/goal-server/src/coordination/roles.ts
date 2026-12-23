import { randomUUID } from "node:crypto";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";

export const ASSISTANT_ID = "assistant";
export type CoordinationRole = "assistant" | "supervisor" | "worker";
export type EnvironmentRecord = { environmentId: string; supervisorId: string };
export type GoalRecord = {
    environmentId: string; goalId: string; objective: string; acceptanceCriteria: readonly string[];
    maxRequests: number; usedRequests: number; blocked: boolean;
};
export type GoalInput = Omit<GoalRecord, "goalId" | "usedRequests" | "blocked"> & { goalId?: string };
export type DelegationRecord = {
    environmentId: string; goalId: string; delegationId: string; workerId: string; responsibility: string;
    /** 未另设委派上限时使用该 Goal 的剩余额度，不预占其他 Worker 的请求。 */
    maxRequests: number | null; state: "active" | "released";
};
export type RoleRun = {
    environmentId: string; goalId: string; identityId: string; role: CoordinationRole;
    delegationId?: string; sessionId: string; runId: string; state: "active" | "finished";
};
type RunInput = Pick<RoleRun, "environmentId" | "goalId" | "role" | "delegationId"> &
    Partial<Pick<RoleRun, "sessionId" | "runId">>;
type BudgetDecision = { operation: "increase" | "criteria"; value: number | readonly string[] };

const schema = `
CREATE TABLE IF NOT EXISTS coordination_environments (
    environmentId TEXT PRIMARY KEY, supervisorId TEXT NOT NULL UNIQUE
) STRICT;
CREATE TABLE IF NOT EXISTS coordination_goals (
    goalId TEXT PRIMARY KEY, environmentId TEXT NOT NULL REFERENCES coordination_environments(environmentId),
    objective TEXT NOT NULL, acceptanceCriteria TEXT NOT NULL, maxRequests INTEGER NOT NULL CHECK(maxRequests >= 0)
) STRICT;
CREATE INDEX IF NOT EXISTS coordination_goals_environment ON coordination_goals(environmentId);
CREATE TABLE IF NOT EXISTS coordination_delegations (
    delegationId TEXT PRIMARY KEY, workerId TEXT NOT NULL UNIQUE, goalId TEXT NOT NULL REFERENCES coordination_goals(goalId),
    responsibility TEXT NOT NULL, maxRequests INTEGER CHECK(maxRequests >= 0),
    state TEXT NOT NULL DEFAULT 'active' CHECK(state IN ('active','released'))
) STRICT;
CREATE INDEX IF NOT EXISTS coordination_delegations_goal ON coordination_delegations(goalId);
CREATE TABLE IF NOT EXISTS coordination_primary_delegations (
    intent TEXT NOT NULL, goalId TEXT PRIMARY KEY REFERENCES coordination_goals(goalId), delegationId TEXT NOT NULL UNIQUE REFERENCES coordination_delegations(delegationId)
) STRICT;
CREATE TABLE IF NOT EXISTS coordination_sessions (
    sessionId TEXT PRIMARY KEY, goalId TEXT NOT NULL REFERENCES coordination_goals(goalId),
    identityId TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('worker','assistant','supervisor'))
) STRICT;
CREATE TABLE IF NOT EXISTS coordination_runs (
    runId TEXT PRIMARY KEY, sessionId TEXT NOT NULL REFERENCES coordination_sessions(sessionId),
    delegationId TEXT REFERENCES coordination_delegations(delegationId), state TEXT NOT NULL CHECK(state IN ('active','finished'))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS coordination_active_delegation ON coordination_runs(delegationId) WHERE state='active';
CREATE UNIQUE INDEX IF NOT EXISTS coordination_active_session ON coordination_runs(sessionId) WHERE state='active';
CREATE TABLE IF NOT EXISTS coordination_request_charges (
    runId TEXT NOT NULL REFERENCES coordination_runs(runId), requestNumber INTEGER NOT NULL,
    PRIMARY KEY(runId,requestNumber)
) STRICT;
CREATE TABLE IF NOT EXISTS coordination_decision_gates (
    decisionId TEXT PRIMARY KEY, goalId TEXT NOT NULL REFERENCES coordination_goals(goalId),
    status TEXT NOT NULL CHECK(status IN ('pending','approved','denied'))
) STRICT;
CREATE INDEX IF NOT EXISTS coordination_gate_goal ON coordination_decision_gates(goalId,status);
CREATE TABLE IF NOT EXISTS coordination_goal_changes (
    decisionId TEXT PRIMARY KEY, goalId TEXT NOT NULL REFERENCES coordination_goals(goalId), change TEXT NOT NULL
) STRICT;`;

function limit(value: number, minimum = 0) {
    if (!Number.isSafeInteger(value) || value < minimum) throw new Error("Invalid request budget");
    return value;
}
function validateCriteria(value: readonly string[]) {
    if (!Array.isArray(value) || !value.length || value.some(v => typeof v !== "string" || !v.trim())) {
        throw new Error("Acceptance criteria must contain non-empty text");
    }
}
function tx<T>(db: DatabaseSync, use: () => T): T {
    const nested = db.isTransaction;
    db.exec(nested ? "SAVEPOINT role_write" : "BEGIN IMMEDIATE");
    try {
        const result = use();
        db.exec(nested ? "RELEASE role_write" : "COMMIT");
        return result;
    } catch (error) {
        db.exec(nested ? "ROLLBACK TO role_write; RELEASE role_write" : "ROLLBACK");
        throw error;
    }
}

/** 拒绝本次模型调用；阻塞原因属于该 Goal，不应终止其他目标或自动增加额度。 */
export class GoalAdmissionError extends Error {
    constructor(readonly reason: "decision_required" | "budget_exhausted" | "delegation_budget_exhausted") {
        super(`Model request not admitted: ${reason}`);
    }
}

/**
 * Environment 的稳定身份、委派和请求账本。数据库由宿主打开和关闭；进程代次、工作区和核心检查点由运行宿主管理。
 * @example
 * const roles = new EnvironmentRoles(db);
 * const { supervisorId } = roles.ensureEnvironment("env");
 */
export class EnvironmentRoles {
    constructor(private readonly db: DatabaseSync) {
        db.exec("PRAGMA busy_timeout=5000");
        db.exec(schema);
    }

    /** 仅宿主从登记环境创建 Supervisor；反复打开同一环境不能轮换身份。 */
    ensureEnvironment(environmentId: string): EnvironmentRecord {
        if (!environmentId.trim()) throw new Error("Missing environment");
        this.db.prepare("INSERT INTO coordination_environments VALUES (?,?) ON CONFLICT(environmentId) DO NOTHING")
            .run(environmentId, randomUUID());
        return this.db.prepare("SELECT * FROM coordination_environments WHERE environmentId=?").get(environmentId) as EnvironmentRecord;
    }

    /** 创建全新 Goal；重送已有目标由 openGoal 按初始意图判断。 */
    createGoal(input: GoalInput): GoalRecord {
        limit(input.maxRequests);
        validateCriteria(input.acceptanceCriteria);
        if (!input.objective.trim()) throw new Error("Missing objective");
        if (input.goalId !== undefined && !input.goalId.trim()) throw new Error("Missing Goal identifier");
        this.ensureEnvironment(input.environmentId);
        const goalId = input.goalId ?? randomUUID();
        this.db.prepare("INSERT INTO coordination_goals VALUES (?,?,?,?,?)")
            .run(goalId, input.environmentId, input.objective, JSON.stringify(input.acceptanceCriteria), input.maxRequests);
        return this.getGoal(input.environmentId, goalId);
    }

    /** 跨环境读取或不存在的目标均失败，不向调用方返回其他目标。 */
    getGoal(environmentId: string, goalId: string): GoalRecord {
        const row = this.db.prepare(`SELECT g.*, (SELECT COUNT(*) FROM coordination_request_charges c
            JOIN coordination_runs r USING(runId) JOIN coordination_sessions s USING(sessionId) WHERE s.goalId=g.goalId) AS usedRequests,
            EXISTS(SELECT 1 FROM coordination_decision_gates x WHERE x.goalId=g.goalId AND x.status!='approved') AS blocked
            FROM coordination_goals g WHERE environmentId=? AND goalId=?`).get(environmentId, goalId);
        if (!row) throw new Error("Goal not found in environment");
        const criteria: unknown = JSON.parse(row.acceptanceCriteria as string);
        if (!Array.isArray(criteria)) throw new Error("Invalid stored acceptance criteria");
        validateCriteria(criteria);
        return { environmentId, goalId, objective: row.objective as string, acceptanceCriteria: criteria,
            maxRequests: Number(row.maxRequests), usedRequests: Number(row.usedRequests), blocked: Boolean(row.blocked) };
    }

    /** 仅返回本环境的目标，不读取会话私有历史。 */
    listGoals(environmentId: string): GoalRecord[] {
        return this.db.prepare("SELECT goalId FROM coordination_goals WHERE environmentId=? ORDER BY rowid").all(environmentId)
            .map(row => this.getGoal(environmentId, row.goalId as string));
    }

    /** 将追加的独立职责绑定到新 Worker；委派不能给另一项目的 Supervisor 创建。 */
    createDelegation(input: { environmentId: string; goalId: string; supervisorId: string; responsibility: string; maxRequests?: number }): DelegationRecord {
        const goal = this.getGoal(input.environmentId, input.goalId);
        if (this.ensureEnvironment(input.environmentId).supervisorId !== input.supervisorId) throw new Error("Supervisor does not own environment");
        if (!input.responsibility.trim()) throw new Error("Missing delegation responsibility");
        if (input.maxRequests !== undefined && limit(input.maxRequests) > goal.maxRequests) throw new Error("Delegation exceeds Goal request budget");
        const delegationId = randomUUID();
        this.db.prepare("INSERT INTO coordination_delegations(delegationId,workerId,goalId,responsibility,maxRequests) VALUES (?,?,?,?,?)").run(delegationId, randomUUID(), input.goalId,
            input.responsibility, input.maxRequests ?? null);
        return this.getDelegation(input.environmentId, input.goalId, delegationId);
    }

    /** 原子接单，初次只创建一个默认委派，重复读取不会新增 Worker。 */
    openGoal(input: GoalInput) {
        return tx(this.db, () => {
            const intent = JSON.stringify([input.environmentId,input.objective,input.acceptanceCriteria,input.maxRequests]);
            const old = input.goalId ? this.db.prepare("SELECT * FROM coordination_primary_delegations WHERE goalId=?").get(input.goalId) : undefined;
            if (old && input.goalId) {
                const goal = this.getGoal(input.environmentId, input.goalId);
                if (old.intent !== intent) throw new Error("Goal intent mismatch");
                return { goal, supervisor: this.ensureEnvironment(input.environmentId),
                    delegation: this.getDelegation(input.environmentId, input.goalId, old.delegationId as string) };
            }
            const goal = this.createGoal(input);
            const supervisor = this.ensureEnvironment(input.environmentId);
            const delegation = this.createDelegation({ environmentId: input.environmentId, goalId: goal.goalId,
                responsibility: input.objective, supervisorId: supervisor.supervisorId });
            this.db.prepare("INSERT INTO coordination_primary_delegations VALUES (?,?,?)").run(intent,goal.goalId, delegation.delegationId);
            return { goal, supervisor, delegation };
        });
    }

    /** 按环境和目标一起检查委派，不将裸 Worker 标识当成授权。 */
    getDelegation(environmentId: string, goalId: string, delegationId: string): DelegationRecord {
        const row = this.db.prepare(`SELECT environmentId,goalId,delegationId,workerId,responsibility,d.maxRequests,d.state FROM coordination_delegations d
            JOIN coordination_goals g USING(goalId) WHERE g.environmentId=? AND d.goalId=? AND d.delegationId=?`).get(environmentId, goalId, delegationId);
        if (!row) throw new Error("Delegation not found in Goal");
        return row as DelegationRecord;
    }

    /** 返回 Goal 内公开的职责，不包含上下文和检查点。 */
    listDelegations(environmentId: string, goalId: string) {
        this.getGoal(environmentId, goalId);
        return this.db.prepare("SELECT delegationId FROM coordination_delegations WHERE goalId=? AND state='active' ORDER BY rowid").all(goalId)
            .map(row => this.getDelegation(environmentId, goalId, row.delegationId as string));
    }

    /** 只允许负责该环境的 Supervisor 解除没有活动 Run 的委派；历史仍可查阅。 */
    retireDelegation(environmentId: string, goalId: string, delegationId: string, supervisorId: string) {
        tx(this.db, () => {
            this.getDelegation(environmentId,goalId,delegationId);
            if (this.ensureEnvironment(environmentId).supervisorId !== supervisorId || this.activeWorkerRun(delegationId)) {
                throw new Error("Delegation cannot be released");
            }
            this.db.prepare("UPDATE coordination_delegations SET state='released' WHERE delegationId=?").run(delegationId);
        });
    }

    /** 指派唯一运行主体；没有委派的 Worker 或带委派的其他角色均拒绝。新 Run 不能覆盖旧 Run。 */
    beginRun(input: RunInput): RoleRun {
        return tx(this.db, () => {
            this.getGoal(input.environmentId, input.goalId);
            if ((input.role === "worker") !== (input.delegationId !== undefined)) throw new Error("Wrong role for delegation");
            const delegation = input.delegationId !== undefined
                ? this.getDelegation(input.environmentId, input.goalId, input.delegationId) : undefined;
            if (delegation?.state === "released") throw new Error("Delegation has been released");
            const identityId = delegation?.workerId ?? (input.role === "assistant" ? ASSISTANT_ID : this.ensureEnvironment(input.environmentId).supervisorId);
            const persistentSession = JSON.stringify([identityId, input.goalId]);
            if (input.role !== "worker" && input.sessionId !== undefined && input.sessionId !== persistentSession) {
                throw new Error("Cannot replace a persistent role session");
            }
            const sessionId = input.sessionId ?? (input.role === "worker" ? randomUUID() : persistentSession);
            const runId = input.runId ?? randomUUID();
            this.db.prepare("INSERT INTO coordination_sessions VALUES (?,?,?,?) ON CONFLICT(sessionId) DO NOTHING")
                .run(sessionId, input.goalId, identityId, input.role);
            const owned = this.db.prepare("SELECT 1 FROM coordination_sessions WHERE sessionId=? AND goalId=? AND identityId=? AND role=?")
                .get(sessionId, input.goalId, identityId, input.role);
            if (!owned) throw new Error("Session belongs to another actor");
            this.db.prepare("INSERT INTO coordination_runs VALUES (?,?,?,'active')").run(runId, sessionId, input.delegationId ?? null);
            return this.getRun(runId);
        });
    }

    /** 重建主体时按持久化绑定读取，不接受模型在请求中声明的角色或身份。 */
    getRun(runId: string): RoleRun {
        const row = this.db.prepare(`SELECT g.environmentId,s.goalId,s.identityId,s.role,r.delegationId,s.sessionId,r.runId,r.state
            FROM coordination_runs r JOIN coordination_sessions s USING(sessionId) JOIN coordination_goals g USING(goalId) WHERE r.runId=?`).get(runId);
        if (!row) throw new Error("Run not found");
        if (row.delegationId === null) delete row.delegationId;
        return row as RoleRun;
    }

    /** 每个 Goal 的 Supervisor 上下文至多有一个当前 Run，查找不会启动执行。 */
    activeSupervisorRun(environmentId: string, goalId: string): RoleRun | undefined {
        const goal = this.getGoal(environmentId, goalId);
        const row = this.db.prepare(`SELECT r.runId FROM coordination_runs r
            JOIN coordination_sessions s USING(sessionId)
            JOIN coordination_environments e ON e.supervisorId=s.identityId
            WHERE e.environmentId=? AND s.goalId=? AND s.role='supervisor' AND r.state='active'`)
            .get(goal.environmentId, goal.goalId);
        return row && this.getRun(row.runId as string);
    }

    /** 返回委派唯一活动的 Run；等待中的 Run 仍然活动。 */
    activeWorkerRun(delegationId: string): RoleRun | undefined {
        const row = this.db.prepare("SELECT runId FROM coordination_runs WHERE delegationId=? AND state='active'").get(delegationId);
        return row && this.getRun(row.runId as string);
    }

    /** 仅按传入的精确 Run 标识结束；不触及后来开始的 Run 或 Goal 验收状态。 */
    finishRun(runId: string) {
        this.db.prepare("UPDATE coordination_runs SET state='finished' WHERE runId=? AND state='active'").run(runId);
    }

    /** 在调用模型之前原子预扣一次。被拒绝不计费、重复请求不发第二次，已发请求报错不退款。 */
    chargeRequest(runId: string, requestNumber: number) {
        limit(requestNumber, 1);
        tx(this.db, () => {
            const run = this.getRun(runId);
            if (run.state !== "active") throw new Error("Run has finished");
            const goal = this.getGoal(run.environmentId, run.goalId);
            if (goal.blocked) throw new GoalAdmissionError("decision_required");
            if (goal.usedRequests >= goal.maxRequests) throw new GoalAdmissionError("budget_exhausted");
            if (run.delegationId) {
                const delegation = this.getDelegation(run.environmentId, run.goalId, run.delegationId);
                const row = this.db.prepare(`SELECT COUNT(*) AS n FROM coordination_request_charges
                    JOIN coordination_runs USING(runId) WHERE delegationId=?`).get(run.delegationId)!;
                if (delegation.maxRequests !== null && Number(row.n) >= delegation.maxRequests) {
                    throw new GoalAdmissionError("delegation_budget_exhausted");
                }
            }
            this.db.prepare("INSERT INTO coordination_request_charges VALUES (?,?)").run(runId, requestNumber);
        });
    }

    /** 由可信的决定收件箱调用。重复登记同一个决定不会复活已解决的门。 */
    blockGoal(environmentId: string, goalId: string, decisionId: string) {
        this.getGoal(environmentId, goalId);
        this.db.prepare("INSERT INTO coordination_decision_gates VALUES (?,?,'pending') ON CONFLICT(decisionId) DO NOTHING").run(decisionId, goalId);
        if (!this.db.prepare("SELECT 1 FROM coordination_decision_gates WHERE goalId=? AND decisionId=?").get(goalId,decisionId)) {
            throw new Error("Decision belongs to another Goal");
        }
    }

    /** 批准只释放本决定；拒绝保留阻塞。相同结论可重送，不可覆盖首次结论。 */
    settleGoalGate(environmentId: string, goalId: string, decisionId: string, approved: boolean) {
        this.getGoal(environmentId, goalId);
        const status = approved ? "approved" : "denied";
        const result = this.db.prepare(`UPDATE coordination_decision_gates SET status=? WHERE goalId=? AND decisionId=?
            AND status IN ('pending',?)`).run(status, goalId, decisionId, status);
        if (!result.changes) throw new Error("Decision unavailable or already resolved differently");
    }

    private change(environmentId: string, goalId: string, decisionId: string, change: BudgetDecision, query: string, value: SQLInputValue) {
        return tx(this.db, () => {
            const goal = this.getGoal(environmentId, goalId);
            const encoded = JSON.stringify(change);
            const prior = this.db.prepare("SELECT goalId,change FROM coordination_goal_changes WHERE decisionId=?").get(decisionId);
            if (prior) {
                if (prior.goalId !== goalId || prior.change !== encoded) throw new Error("Decision replay mismatch");
                return this.getGoal(environmentId, goalId);
            }
            if (change.operation === "increase") limit(goal.maxRequests + Number(value));
            this.db.prepare(query).run(value, goalId);
            this.db.prepare("INSERT INTO coordination_goal_changes VALUES (?,?,?)").run(decisionId, goalId, encoded);
            return this.getGoal(environmentId, goalId);
        });
    }

    /** 仅在用户批准后调用；决定重送不会二次追加。 */
    addBudget(environmentId: string, goalId: string, additionalRequests: number, decisionId: string) {
        limit(additionalRequests, 1);
        return this.change(environmentId, goalId, decisionId, { operation: "increase", value: additionalRequests },
            "UPDATE coordination_goals SET maxRequests=maxRequests+? WHERE goalId=?", additionalRequests);
    }

    /** 由宿主结算显式批准的标准变更，不能从外部事实或模型声明推断批准。 */
    setAcceptanceCriteria(environmentId: string, goalId: string, criteria: readonly string[], decisionId: string) {
        validateCriteria(criteria);
        return this.change(environmentId, goalId, decisionId, { operation: "criteria", value: criteria },
            "UPDATE coordination_goals SET acceptanceCriteria=? WHERE goalId=?", JSON.stringify(criteria));
    }
}

/** 受信宿主完成 Environment、Goal 和默认委派的持久登记；未执行模型，也不代表已派送。 */
export function openCoordinationGoal(roles: EnvironmentRoles, input: GoalInput) {
    return roles.openGoal(input);
}

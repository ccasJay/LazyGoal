import type { DatabaseSync, SQLOutputValue } from "node:sqlite";
import type { Operation } from "../../../../packages/agent-execution/src/index";
import type { BrowserAssistantProposal, BrowserAssistantSnapshot } from "../../../../packages/web-contracts/src/index";
import type { EnvironmentRoles } from "../coordination/roles";

type Decision = BrowserAssistantSnapshot["goals"][number]["decisions"][number];
type Address = { environmentId: string; goalId: string; delegationId: string; decisionId: string };

function positive(value: unknown): value is number {
    return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
function text(value: unknown): value is string {
    return typeof value === "string" && value.trim().length > 0 && value.length <= 8192;
}
function decodeProposal(value: unknown): BrowserAssistantProposal {
    if (value && typeof value === "object" && "kind" in value) {
        if (value.kind === "budget" && "additionalRequests" in value && positive(value.additionalRequests)) {
            return {kind: "budget", additionalRequests: value.additionalRequests};
        }
        if (value.kind === "criteria" && "acceptanceCriteria" in value && Array.isArray(value.acceptanceCriteria)
            && value.acceptanceCriteria.length > 0 && value.acceptanceCriteria.length <= 64 && value.acceptanceCriteria.every(text)) {
            return {kind: "criteria", acceptanceCriteria: value.acceptanceCriteria};
        }
        if (value.kind === "permission" && "operationId" in value && text(value.operationId)
            && "tool" in value && text(value.tool) && "scope" in value && text(value.scope)) {
            return {kind: "permission", operationId: value.operationId, tool: value.tool, scope: value.scope};
        }
    }
    throw new Error("Invalid decision proposal");
}
function decode(row: Record<string, SQLOutputValue>): Decision {
    if (!text(row.decisionId) || !text(row.delegationId) || !text(row.impact) || typeof row.proposal !== "string"
        || (row.state !== "pending" && row.state !== "approved" && row.state !== "declined")) throw new Error("Invalid stored decision");
    return {decisionId: row.decisionId, delegationId: row.delegationId, impact: row.impact,
        proposal: decodeProposal(JSON.parse(row.proposal)), state: row.state};
}

/** 变更未结算或已按另一结论结算。HTTP 可报告冲突，不对客户端披露其他环境的存在。 */
export class AssistantConflict extends Error {}

/** Assistant 持久化需要用户作答的具体事项；模型和外部事件均不能代替用户作答。 */
export class AssistantInbox {
    constructor(private readonly db: DatabaseSync, private readonly roles: EnvironmentRoles) {
        db.exec(`CREATE TABLE IF NOT EXISTS assistant_decisions (
            decisionId TEXT PRIMARY KEY, environmentId TEXT NOT NULL, goalId TEXT NOT NULL,
            delegationId TEXT NOT NULL, impact TEXT NOT NULL, proposal TEXT NOT NULL, state TEXT NOT NULL
            CHECK(state IN ('pending','approved','declined')), notify INTEGER NOT NULL DEFAULT 0 CHECK(notify IN(0,1))
        ) STRICT;
        CREATE INDEX IF NOT EXISTS assistant_decisions_by_goal ON assistant_decisions(environmentId,goalId);`);
    }

    /** 仅接受真实、活动的 Supervisor Run；环境、Goal 和身份从该 Run 派生。重放不能改变请求原文。 */
    request(supervisorRunId: string, input: {delegationId: string; decisionId: string; proposal: BrowserAssistantProposal; impact: string}): void {
        this.transaction(() => {
            const run = this.roles.getRun(supervisorRunId);
            if (run.role !== "supervisor" || run.state !== "active") throw new AssistantConflict("An active supervisor is required");
            this.roles.getDelegation(run.environmentId, run.goalId, input.delegationId);
            if (!text(input.decisionId) || !text(input.impact)) throw new AssistantConflict("Missing decision details");
            const proposal = JSON.stringify(decodeProposal(input.proposal));
            const values = [run.environmentId, run.goalId, input.delegationId, input.impact, proposal, input.decisionId] as const;
            this.db.prepare(`INSERT INTO assistant_decisions(environmentId,goalId,delegationId,impact,proposal,decisionId,state)
                VALUES (?,?,?,?,?,?,'pending') ON CONFLICT(decisionId) DO NOTHING`).run(...values);
            if (!this.db.prepare(`SELECT 1 FROM assistant_decisions WHERE environmentId=? AND goalId=? AND delegationId=?
                AND impact=? AND proposal=? AND decisionId=?`).get(...values)) throw new AssistantConflict("Decision already exists");
            if (this.list(run.environmentId, run.goalId).some(d => d.decisionId === input.decisionId && d.state === "pending"))
                this.roles.blockGoal(run.environmentId, run.goalId, input.decisionId);
        });
    }

    /** 从用户已选环境和原 Goal 结算一次；拒绝不加额、不叫醒 Worker，其他 Goal 的门不变。 */
    answer(environmentId: string, goalId: string, decisionId: string, approved: boolean) {
        this.transaction(() => {
            const row = this.db.prepare(`SELECT * FROM assistant_decisions WHERE environmentId=? AND goalId=? AND decisionId=?`)
                .get(environmentId, goalId, decisionId);
            if (!row) throw new AssistantConflict("Decision unavailable");
            const decision = decode(row);
            const state = approved ? "approved" : "declined";
            if (decision.state === state) return;
            if (decision.state !== "pending") throw new AssistantConflict("Decision already answered");
            const proposal = decision.proposal;
            if (approved && proposal.kind === "budget") this.roles.addBudget(environmentId, goalId, proposal.additionalRequests, decisionId);
            if (approved && proposal.kind === "criteria") this.roles.setAcceptanceCriteria(environmentId, goalId, proposal.acceptanceCriteria, decisionId);
            this.roles.settleGoalGate(environmentId, goalId, decisionId, approved);
            // 额度耗尽时原投递仍待处理，可能只剩 Supervisor 的汇报。加额不能再给 Worker 派一轮工作。
            const notify = approved && proposal.kind !== "budget";
            this.db.prepare("UPDATE assistant_decisions SET state=?, notify=? WHERE decisionId=?").run(state, notify ? 1 : 0, decisionId);
        });
    }

    /** 幂等恢复通知须按 decisionId 去重；只有原委派的通知持久化成功才清除发件箱。 */
    publishResumes(notify: (address: Address) => void, environmentId?: string) {
        const rows = this.db.prepare(`SELECT environmentId,goalId,delegationId,decisionId FROM assistant_decisions
            WHERE notify=1 AND (? IS NULL OR environmentId=?) ORDER BY rowid`).all(environmentId ?? null, environmentId ?? null);
        for (const row of rows) {
            if (!text(row.environmentId) || !text(row.goalId) || !text(row.delegationId) || !text(row.decisionId)) throw new Error("Invalid decision target");
            if (this.roles.getGoal(row.environmentId,row.goalId).blocked) continue;
            notify({environmentId: row.environmentId, goalId: row.goalId, delegationId: row.delegationId, decisionId: row.decisionId});
            this.db.prepare("UPDATE assistant_decisions SET notify=0 WHERE decisionId=?").run(row.decisionId);
        }
    }

    /** 决定归属原委派和操作；不是全局工具许可。实际执行仍由沙箱和工具权限校验。 */
    confirmsPermission(target: Address, operation: {operationId:string; tool:string; scope:string}) {
        const row = this.db.prepare(`SELECT * FROM assistant_decisions WHERE decisionId=? AND environmentId=?
            AND goalId=? AND delegationId=? AND state='approved'`).get(target.decisionId,target.environmentId,target.goalId,target.delegationId);
        if (!row) return false;
        const {proposal} = decode(row);
        return proposal.kind === "permission" && proposal.operationId === operation.operationId && proposal.tool === operation.tool && proposal.scope === operation.scope;
    }

    /** 指向此操作的用户裁决只收窄权限。工具未获项目授权时，即使此处通过也不能执行。 */
    permitsOperation(target: Omit<Address,"decisionId">, op: Operation): boolean {
        const proposals=this.db.prepare(`SELECT decisionId FROM assistant_decisions WHERE environmentId=? AND goalId=? AND delegationId=?
            AND json_extract(proposal,'$.kind')='permission' AND json_extract(proposal,'$.operationId')=?`)
            .all(target.environmentId,target.goalId,target.delegationId,op.id);
        if(!proposals.length) return true;
        // 已支持的精确文件参数。没有已知作用域语义的工具不能通过文字相似或通配符获得批准。
        const arg=op.input;
        const path=arg && typeof arg==="object" && !Array.isArray(arg) && "path" in arg ? arg.path : undefined;
        if(!["read_file","write_file","edit_file"].includes(op.name) || typeof path!=="string") return false;
        return proposals.every(row=>typeof row.decisionId==="string" && this.confirmsPermission({...target,decisionId:row.decisionId},
            {operationId:op.id,tool:op.name,scope:path}));
    }

    /** 返回一个环境内一个目标的决定；普通进度不进入收件箱。 */
    list(environmentId: string, goalId: string): Decision[] {
        return this.db.prepare("SELECT * FROM assistant_decisions WHERE environmentId=? AND goalId=? ORDER BY rowid")
            .all(environmentId,goalId).map(decode);
    }

    private transaction<T>(write: () => T) {
        const nested = this.db.isTransaction;
        this.db.exec(nested ? "SAVEPOINT assistant_decision" : "BEGIN IMMEDIATE");
        try {
            const result = write();
            this.db.exec(nested ? "RELEASE assistant_decision" : "COMMIT");
            return result;
        } catch (error) {
            this.db.exec(nested ? "ROLLBACK TO assistant_decision; RELEASE assistant_decision" : "ROLLBACK");
            throw error;
        }
    }
}

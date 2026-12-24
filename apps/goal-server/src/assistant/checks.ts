import { isAbsolute } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { BrowserAssistantCheck } from "../../../../packages/web-contracts/src/index";
import type { AuthorizedCandidateCheck } from "../runtime";

/** 用户入口与持久化读取共用约束；确切参数向量由用户提供，不经过 shell 展开。 */
export function validChecks(value: unknown, criteria: readonly string[]): value is readonly BrowserAssistantCheck[] {
    if (!Array.isArray(value) || !value.length || value.length !== criteria.length || value.length > 64 ||
        criteria.some(criterion => typeof criterion !== "string" || !criterion.trim() || criterion.length > 8192) ||
        new Set(criteria).size !== criteria.length) return false;
    return criteria.every(criterion => {
        const matches = value.filter(check => check && typeof check === "object" && check.criterion === criterion);
        if (matches.length !== 1) return false;
        const check = matches[0];
        return Object.keys(check).every(key => ["criterion","executable","args"].includes(key)) &&
            typeof check.executable === "string" && isAbsolute(check.executable) &&
            check.executable.length <= 4096 && !check.executable.includes("\0") &&
            Array.isArray(check.args) && check.args.length <= 64 &&
            check.args.every((arg:unknown) => typeof arg === "string" && arg.length <= 4096 && !arg.includes("\0"));
    });
}

/**
 * 原始目标委托的检查授权与其他委托意图同事务提交，不接受模型对命令或目录的覆盖。
 * @example
 * const checks = new AssistantChecks(db);
 * const grants = checks.grants(goalId, repositoryId, criteria);
 */
export class AssistantChecks {
    constructor(private readonly db:DatabaseSync) {
        db.exec(`CREATE TABLE IF NOT EXISTS assistant_candidate_checks(
            goal TEXT PRIMARY KEY REFERENCES assistant_mounts(goalId), checks TEXT NOT NULL) STRICT`);
    }

    /** 在目标登记事务中保存授权。重复提交沿用原授权，不覆盖已保存的检查。 */
    bind(goalId:string, checks:readonly BrowserAssistantCheck[]) {
        this.db.prepare("INSERT INTO assistant_candidate_checks VALUES(?,?) ON CONFLICT(goal) DO NOTHING")
            .run(goalId, JSON.stringify(checks));
    }

    /** 返回原始检查而非当下权限；损坏记录拒绝读取。 */
    original(goalId:string):readonly BrowserAssistantCheck[] {
        const row = this.db.prepare("SELECT checks FROM assistant_candidate_checks WHERE goal=?").get(goalId);
        if (!row) return [];
        const value:unknown = JSON.parse(String(row.checks));
        if (!Array.isArray(value) || !validChecks(value,value.map(check => check?.criterion))) {
            throw new Error("Invalid stored candidate check authorization");
        }
        return value;
    }

    /** 仅当前标准与逐项授权全部匹配时返回登记仓库的检查。 */
    grants(goalId:string, repositoryId:string, criteria:readonly string[]):readonly AuthorizedCandidateCheck[] | undefined {
        const checks=this.original(goalId);
        if (!validChecks(checks,criteria)) return undefined;
        return checks.map(check => ({...check,repoId:repositoryId,timeoutMs:60_000}));
    }
}

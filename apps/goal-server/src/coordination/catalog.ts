import { randomUUID } from "node:crypto";
import { canonicalJson } from "../../../../packages/contracts/src/json.js";
import type { DatabaseSync, SQLOutputValue } from "node:sqlite";
import type { Data, Operation } from "../../../../packages/agent-execution/src/index.js";
import { catalogSchema } from "./catalog-schema.js";

/** 引用同一 Goal 内已经发布的精确版本，不依赖分支名或“最新”指针。 */
export type ArtifactRef = { artifactId: string; version: number };
/** 声明的身份与描述先于具体版本存在；声明本身不能作为已集成的证据。 */
export type DeclaredArtifact = { artifactId: string; description: string; publisherId: string; delegationId: string };
/** 发布之后不可修改。提交来自受托工作树，能否集成由集成方独立核实。 */
export type PublishedArtifact = ArtifactRef & {
    publisherId: string; delegationId: string; repoId: string;
    baseCommit: string; headCommit: string; dependsOn: ArtifactRef[];
};
/** 每次状态变更递增 revision。邀请无自动过期，承接后负责人具有排他性。 */
export type ArtifactRequest = {
    environmentId: string; goalId: string; requestId: string; description: string;
    createdBy: string; revision: number; state: "open" | "invited" | "claimed";
    invitedWorkerId: string | null; ownerId: string | null;
};
/** 来自宿主当前委派，不从模型参数解出环境、Goal、调用者或委派身份。 */
export type CatalogScope = { environmentId: string; goalId: string; workerId: string; delegationId: string };
/** 与变更同事务记录。发送端重试沿用原 id；收件人和唤醒权限由消息模块裁定。 */
export type CatalogEvent = {
    id: string; environmentId: string; goalId: string; subjectId: string;
    kind: "request.open" | "request.invited" | "request.claimed" | "request.reopened"
        | "artifact.declared" | "artifact.published";
    targetId?: string; version?: string;
};
type Row = Record<string, SQLOutputValue>;
type GoalKey = Pick<CatalogScope, "environmentId" | "goalId">;
function string(row: Row, key: string): string {
    const value = row[key];
    if (typeof value !== "string") throw new Error(`Invalid catalog column: ${key}`);
    return value;
}
function integer(row: Row, key: string): number {
    const value = row[key];
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) throw new Error(`Invalid catalog number: ${key}`);
    return value;
}
function declaration(row: Row): DeclaredArtifact {
    return { artifactId: string(row, "artifactId"), publisherId: string(row, "publisherId"),
        delegationId: string(row, "delegationId"), description: string(row, "description") };
}
function request(row: Row): ArtifactRequest {
    const state = string(row, "state");
    if (state !== "open" && state !== "invited" && state !== "claimed") throw new Error("Invalid request state");
    return { state, environmentId: string(row, "environmentId"), goalId: string(row, "goalId"),
        requestId: string(row, "requestId"), description: string(row, "description"), createdBy: string(row, "createdBy"),
        revision: integer(row, "revision"), invitedWorkerId: row.invitedWorkerId === null ? null : string(row, "invitedWorkerId"),
        ownerId: row.ownerId === null ? null : string(row, "ownerId") };
}
/**
 * 单个宿主数据库内的协作目录。同步接口可在同一连接上的更大写事务内调用。
 * 目录只记录声明与不可变版本，不判定 Git 集成、验收或消息是否已送达。
 * @example
 * const catalog = new GoalCatalog(db);
 * const version = catalog.getVersion("env", "goal", { artifactId: "api", version: 1 });
 */
export class GoalCatalog {
    constructor(private readonly db: DatabaseSync) {
        db.exec(catalogSchema);
    }

    private write<T>(change: () => T): T {
        const nested = this.db.isTransaction;
        this.db.exec(nested ? "SAVEPOINT catalog_change" : "BEGIN IMMEDIATE");
        try {
            const result = change();
            this.db.exec(nested ? "RELEASE catalog_change" : "COMMIT");
            return result;
        } catch (error) {
            this.db.exec(nested ? "ROLLBACK TO catalog_change; RELEASE catalog_change" : "ROLLBACK");
            throw error;
        }
    }

    /** 枚举本 Goal 的声明，不含其他 Worker 的运行记录和私有上下文。 */
    listArtifacts(environmentId: string, goalId: string): DeclaredArtifact[] {
        return this.db.prepare("SELECT * FROM catalog_artifacts WHERE environmentId=? AND goalId=? ORDER BY artifactId")
            .all(environmentId,goalId).map(declaration);
    }
    /** 当前负责委派可因 Supervisor 的明确改派而变化，历史版本的发布者不随之改变。 */
    getArtifact(environmentId: string, goalId: string, artifactId: string): DeclaredArtifact | undefined {
        const row = this.db.prepare("SELECT * FROM catalog_artifacts WHERE environmentId=? AND goalId=? AND artifactId=?")
            .get(environmentId, goalId, artifactId);
        return row ? declaration(row) : undefined;
    }
    /** 仅供所属 Supervisor 的宿主在核实新委派后使用；过期提交或旧负责人不能改变目录。 */
    reassignArtifact(scope: GoalKey, artifactId: string, transition: {
        previousDelegationId: string; currentVersion: number; nextDelegationId: string; nextWorkerId: string;
    }): DeclaredArtifact {
        return this.write(() => {
            const latest = this.latestVersion(scope.environmentId, scope.goalId, artifactId)?.version ?? 0;
            if (latest !== transition.currentVersion) throw new Error("Artifact version changed before reassignment");
            const result = this.db.prepare(`UPDATE catalog_artifacts SET delegationId=?,publisherId=?
                WHERE environmentId=? AND goalId=? AND artifactId=? AND delegationId=?`)
                .run(transition.nextDelegationId, transition.nextWorkerId, scope.environmentId,
                    scope.goalId, artifactId, transition.previousDelegationId);
            if (!result.changes) throw new Error("Artifact no longer belongs to the expected delegation");
            return this.getArtifact(scope.environmentId, scope.goalId, artifactId)!;
        });
    }
    /** 查询已声明但尚未发布时返回 undefined。 */
    latestVersion(environmentId: string, goalId: string, artifactId: string): PublishedArtifact | undefined {
        const row = this.db.prepare(`SELECT MAX(version) AS version FROM catalog_versions
            WHERE environmentId=? AND goalId=? AND artifactId=?`).get(environmentId,goalId,artifactId);
        return !row || row.version === null ? undefined : this.getVersion(environmentId,goalId,{artifactId,version:integer(row,"version")});
    }
    /** 只读取给定版本及它发布时的依赖；后续的上游发布不会改写此结果。 */
    getVersion(environmentId: string, goalId: string, ref: ArtifactRef): PublishedArtifact | undefined {
        const params = [environmentId,goalId,ref.artifactId,ref.version] as const;
        const row = this.db.prepare(`SELECT v.* FROM catalog_versions AS v
            WHERE v.environmentId=? AND v.goalId=? AND v.artifactId=? AND v.version=?`).get(...params);
        if (!row) return undefined;
        const dependsOn = this.db.prepare(`SELECT dependencyId,dependencyVersion FROM catalog_dependencies
            WHERE environmentId=? AND goalId=? AND artifactId=? AND version=? ORDER BY dependencyId`)
            .all(...params).map(dep => ({artifactId:string(dep,"dependencyId"),version:integer(dep,"dependencyVersion")}));
        return { artifactId:ref.artifactId, version:ref.version, repoId:string(row,"repoId"), baseCommit:string(row,"baseCommit"),
            headCommit:string(row,"headCommit"), publisherId:string(row,"publisherId"),delegationId:string(row,"delegationId"),dependsOn };
    }
    /** 按发布顺序返回同一声明的版本。 */
    listVersions(environmentId: string, goalId: string, artifactId: string): PublishedArtifact[] {
        return this.db.prepare(`SELECT version FROM catalog_versions WHERE environmentId=? AND goalId=? AND artifactId=?
            ORDER BY version`).all(environmentId,goalId,artifactId).map(row =>
            this.getVersion(environmentId,goalId,{artifactId,version:integer(row,"version")})!);
    }
    /** 登记同 Goal 唯一的逻辑产物；声明不要求提交已经生成。 */
    declare(scope: CatalogScope, artifactId: string, description: string): DeclaredArtifact {
        const {environmentId,goalId,workerId:publisherId,delegationId} = scope;
        return this.write(() => {
            this.db.prepare("INSERT INTO catalog_artifacts VALUES (?,?,?,?,?,?)")
                .run(environmentId,goalId,artifactId,description,publisherId,delegationId);
            this.event(scope,"artifact.declared",artifactId);
            return {artifactId,description,publisherId,delegationId};
        });
    }
    /** 仅声明的所有者可发布；未发布依赖、重复依赖或仓库变化导致整次回滚。 */
    publish(scope: CatalogScope, artifactId: string,
        input: Pick<PublishedArtifact,"repoId"|"baseCommit"|"headCommit"|"dependsOn">): PublishedArtifact {
        return this.write(() => {
            const {environmentId,goalId,workerId,delegationId} = scope;
            const artifact = this.db.prepare("SELECT * FROM catalog_artifacts WHERE environmentId=? AND goalId=? AND artifactId=?")
                .get(environmentId,goalId,artifactId);
            if (!artifact || artifact.publisherId !== workerId || artifact.delegationId !== delegationId)
                throw new Error("Only the declaring Worker may publish this artifact");
            const previous = this.latestVersion(environmentId,goalId,artifactId);
            if (previous && previous.repoId !== input.repoId) throw new Error("Artifact repository cannot change");
            const version = (previous?.version ?? 0) + 1;
            const params = [environmentId,goalId,artifactId,version] as const;
            for (const dep of input.dependsOn) {
                if (!this.getVersion(environmentId,goalId,dep)) throw new Error("Dependency version has not been published in this Goal");
            }
            this.db.prepare("INSERT INTO catalog_versions VALUES (?,?,?,?,?,?,?,?,?)")
                .run(...params,input.repoId,workerId,delegationId,input.baseCommit,input.headCommit);
            const insert = this.db.prepare("INSERT INTO catalog_dependencies VALUES (?,?,?,?,?,?)");
            for (const dep of input.dependsOn) insert.run(...params,dep.artifactId,dep.version);
            this.event(scope,"artifact.published",artifactId,{version:String(version)});
            return this.getVersion(environmentId,goalId,{artifactId,version})!;
        });
    }

    /** 未承接记录供 Supervisor 巡检；没有按时间自动释放的路径。 */
    listRequests(environmentId: string, goalId: string): ArtifactRequest[] {
        return this.db.prepare("SELECT * FROM catalog_requests WHERE environmentId=? AND goalId=? ORDER BY requestId")
            .all(environmentId,goalId).map(request);
    }
    private getRequest(scope: GoalKey, requestId: string): ArtifactRequest {
        const row = this.db.prepare("SELECT * FROM catalog_requests WHERE environmentId=? AND goalId=? AND requestId=?")
            .get(scope.environmentId,scope.goalId,requestId);
        if (!row) throw new Error("Artifact request not found");
        return request(row);
    }
    /** 发起公开需求或对单一已获授权同伴的邀请。邀请目标由工具宿主先校验。 */
    request(scope: CatalogScope, requestId: string, description: string, invitedWorkerId?: string): ArtifactRequest {
        return this.write(() => {
            const state = invitedWorkerId === undefined ? "open" : "invited";
            this.db.prepare("INSERT INTO catalog_requests VALUES (?,?,?,?,?,1,?,?,NULL)")
                .run(scope.environmentId,scope.goalId,requestId,description,scope.workerId,state,invitedWorkerId ?? null);
            this.event(scope,invitedWorkerId === undefined ? "request.open" : "request.invited",requestId,
                invitedWorkerId === undefined ? {} : {targetId:invitedWorkerId});
            return this.getRequest(scope,requestId);
        });
    }
    /** 仅一位当前有权同伴能接受观察到的版本；迟到或错误受邀者不产生通知。 */
    claim(scope: CatalogScope, requestId: string, revision: number): ArtifactRequest {
        return this.write(() => {
            const result = this.db.prepare(`UPDATE catalog_requests SET state='claimed',ownerId=?,invitedWorkerId=NULL,revision=revision+1
                WHERE environmentId=? AND goalId=? AND requestId=? AND revision=? AND createdBy!=?
                  AND (state='open' OR (state='invited' AND invitedWorkerId=?))`)
                .run(scope.workerId,scope.environmentId,scope.goalId,requestId,revision,scope.workerId,scope.workerId);
            if (!result.changes) throw new Error("Request cannot be claimed at this revision by this Worker");
            this.event(scope,"request.claimed",requestId);
            return this.getRequest(scope,requestId);
        });
    }
    /** 受邀 Worker 拒绝；只释放它看见的邀请，不影响后续负责人。 */
    decline(scope: CatalogScope, requestId: string, revision: number): ArtifactRequest {
        return this.reopen(scope,requestId,revision,scope.workerId);
    }
    /** 仅由已授权的 Supervisor 宿主调用；不向普通 Worker 工具暴露。 */
    releaseInvitation(scope: GoalKey, requestId: string, revision: number): ArtifactRequest {
        return this.reopen(scope,requestId,revision);
    }
    /** 宿主确认 Worker 职责终止后，释放其尚未承接的邀请；暂停/进程断线不适用。 */
    releaseTerminatedWorker(scope: GoalKey, workerId: string): number {
        return this.write(() => {
            const pending = this.db.prepare(`SELECT requestId,revision FROM catalog_requests
                WHERE environmentId=? AND goalId=? AND state='invited' AND invitedWorkerId=?`)
                .all(scope.environmentId,scope.goalId,workerId);
            for (const row of pending) this.reopen(scope,string(row,"requestId"),integer(row,"revision"),workerId);
            return pending.length;
        });
    }
    private reopen(scope: GoalKey, requestId: string, revision: number, invitedWorkerId?: string): ArtifactRequest {
        return this.write(() => {
            const result = this.db.prepare(`UPDATE catalog_requests SET state='open',invitedWorkerId=NULL,revision=revision+1
                WHERE environmentId=? AND goalId=? AND requestId=? AND state='invited' AND revision=?
                  AND (? IS NULL OR invitedWorkerId=?)`).run(scope.environmentId,scope.goalId,requestId,revision,
                    invitedWorkerId ?? null,invitedWorkerId ?? null);
            if (!result.changes) throw new Error("Invitation is not current or belongs to a different Worker");
            this.event(scope,"request.reopened",requestId);
            return this.getRequest(scope,requestId);
        });
    }
    private event(scope: GoalKey, kind: CatalogEvent["kind"], subjectId: string, fields: Pick<CatalogEvent,"targetId"|"version">={}): void {
        this.db.prepare("INSERT INTO catalog_outbox(id,environmentId,goalId,kind,subjectId,version,targetId) VALUES (?,?,?,?,?,?,?)")
            .run(randomUUID(),scope.environmentId,scope.goalId,kind,subjectId,fields.version ?? null,fields.targetId ?? null);
    }
    /** 消费者持久受理才确认；发送中断时以同一 ID 重投，不能把调用次数当成消息数。 */
    flushEvents(publish: (event: CatalogEvent) => void): void {
        if (this.db.isTransaction) return; // 宿主的外层事务尚可回滚。
        const rows = this.db.prepare("SELECT * FROM catalog_outbox ORDER BY seq").all();
        for (const row of rows) {
            const id = string(row,"id");
            publish({id,environmentId:string(row,"environmentId"),goalId:string(row,"goalId"),kind:string(row,"kind") as CatalogEvent["kind"],
                subjectId:string(row,"subjectId"),...(row.version === null ? {} : {version:string(row,"version")}),
                ...(row.targetId === null ? {} : {targetId:string(row,"targetId")})});
            this.db.prepare("DELETE FROM catalog_outbox WHERE id=?").run(id);
        }
    }
    /** 收据绑定到稳定委派与参数；同 ID 不得用于另一种操作。 */
    receipt(scope: CatalogScope, op: Operation): {output:Data}|undefined {
        const row = this.db.prepare("SELECT name,input,output FROM catalog_receipts WHERE environmentId=? AND goalId=? AND delegationId=? AND operationId=?")
            .get(scope.environmentId,scope.goalId,scope.delegationId,op.id);
        if (!row) return undefined;
        if (row.name !== op.name || row.input !== canonicalJson(op.input)) throw new Error("Catalog operation identity conflict");
        return {output:JSON.parse(string(row,"output")) as Data};
    }
    /** 写入领域变更、待投递事件和原操作收据，在重启后不重做已提交操作。 */
    executeOnce(scope: CatalogScope, op: Operation, authorize: () => void, execute: () => Data): Data {
        return this.write(() => {
            authorize();
            const prior = this.receipt(scope,op);
            if (prior) return prior.output;
            const output = execute();
            this.db.prepare("INSERT INTO catalog_receipts VALUES (?,?,?,?,?,?,?)")
                .run(scope.environmentId,scope.goalId,scope.delegationId,op.id,op.name,canonicalJson(op.input),JSON.stringify(output));
            return output;
        });
    }
}

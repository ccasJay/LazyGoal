import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import type { DatabaseSync } from "node:sqlite";

/** 可信环境配置提供的仓库登记；仓库路径不来自模型输入。 */
export type DelegationMount = { repositoryId: string; projectRoot: string };
/** 委派所属仓库的执行根。原始授权根和 Goal 集成基线不随 Worker 提交变化。 */
export type DelegationWorkspace = {
    environmentId: string; goalId: string; delegationId: string; workerId: string; repositoryId: string;
    projectRoot: string; executionRoot: string; branch: string; integrationBranch: string; baseCommit: string;
};
type Owner = Pick<DelegationWorkspace, "environmentId" | "goalId" | "delegationId" | "workerId">;
const digest = (...ids: string[]) => createHash("sha256").update(JSON.stringify(ids)).digest("hex");
const git = (cwd: string, ...args: string[]) => execFileSync("git", [
    "-c", "core.hooksPath=/dev/null", "-C", cwd, ...args,
], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

/** 同一环境、Goal 在每个登记仓库中的内部集成分支名，不指向用户当前分支。 */
export const goalIntegrationBranch = (environmentId: string, goalId: string) =>
    "lazygoal/integration-" + digest(environmentId, goalId);

/** 用于记住按委派分配的 Git 目录；恢复前须再次验证 Git 本身的注册信息。 */
export class DelegationWorkspaces {
    constructor(private readonly db: DatabaseSync, private readonly dataDirectory: string) {
        db.exec(`
            CREATE TABLE IF NOT EXISTS coordination_git_repos (
                environment TEXT NOT NULL, goal TEXT NOT NULL, repo TEXT NOT NULL,
                root TEXT NOT NULL, initial_oid TEXT NOT NULL, ready INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY(environment, goal, repo), UNIQUE(environment, goal, root)
            );
            CREATE TABLE IF NOT EXISTS coordination_git_worktrees (
                environment TEXT NOT NULL, goal TEXT NOT NULL, delegation TEXT NOT NULL, repo TEXT NOT NULL,
                worker TEXT NOT NULL, initial_oid TEXT NOT NULL, ready INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY(environment, goal, delegation, repo)
            );
        `);
    }

    /** 从已授权仓库的集成分支分配新的写入目录。重启只认原登记，不重置或重建已交付给 Worker 的目录。 */
    prepare(owner: Owner, mount: DelegationMount): DelegationWorkspace {
        const { environmentId: env, goalId: goal, delegationId: delegation, workerId } = owner;
        const { repositoryId: repo } = mount;
        const projectRoot = realpathSync(mount.projectRoot);
        if (realpathSync(git(projectRoot, "rev-parse", "--show-toplevel").trimEnd()) !== projectRoot) {
            throw new Error("Registered mount is not the repository root");
        }
        const dataRoot = realpathSync(this.dataDirectory);
        const inside = relative(projectRoot, dataRoot);
        if (inside === "" || (!isAbsolute(inside) && inside.split("/")[0] !== "..")) {
            throw new Error("Delegated worktrees must be stored outside the user checkout");
        }
        const parent = join(dataRoot, "delegated-worktrees");
        mkdirSync(parent, { recursive: true, mode: 0o700 });
        if (realpathSync(parent) !== parent) throw new Error("Worker storage root was replaced");
        const integrationBranch = goalIntegrationBranch(env, goal);
        const key = digest(env, goal, delegation, repo);
        const branch = "lazygoal/worker-" + key;
        const executionRoot = join(parent, key);
        // 先登记意图，再调用 Git；中断后的处理只能接管与登记身份、预期基线同时吻合的资源。
        this.db.exec("BEGIN IMMEDIATE");
        try {
            let repository = this.db.prepare("SELECT * FROM coordination_git_repos WHERE environment=? AND goal=? AND repo=?").get(env, goal, repo);
            if (!repository) {
                if (this.ref(projectRoot, integrationBranch) !== undefined) throw new Error("Unowned integration branch exists");
                const oid = git(projectRoot, "rev-parse", "--verify", "HEAD^{commit}").trim();
                this.db.prepare("INSERT INTO coordination_git_repos(environment,goal,repo,root,initial_oid) VALUES (?,?,?,?,?)")
                    .run(env, goal, repo, projectRoot, oid);
                repository = { root: projectRoot, initial_oid: oid, ready: 0 };
            }
            if (repository.root !== projectRoot) throw new Error("Repository mount identity changed");
            this.db.exec("COMMIT");
        } catch (error) { this.db.exec("ROLLBACK"); throw error; }

        // 同一短临界区内串行 Git 注册；事务不跨模型或工具调用。
        this.db.exec("BEGIN IMMEDIATE");
        try {
            const registry = this.db.prepare("SELECT * FROM coordination_git_repos WHERE environment=? AND goal=? AND repo=?").get(env, goal, repo)!;
            let active = this.ref(projectRoot, integrationBranch);
            if (!active) {
                if (registry.ready === 1) throw new Error("Registered integration branch is missing");
                active = String(registry.initial_oid);
                git(projectRoot, "branch", integrationBranch, active);
            } else if (registry.ready !== 1 && active !== registry.initial_oid) {
                throw new Error("Uncommitted integration branch registration changed");
            }
            this.db.prepare("UPDATE coordination_git_repos SET ready=1 WHERE environment=? AND goal=? AND repo=?").run(env, goal, repo);
            const prior = this.db.prepare("SELECT * FROM coordination_git_worktrees WHERE environment=? AND goal=? AND delegation=? AND repo=?").get(env, goal, delegation, repo);
            if (prior && prior.worker !== workerId) throw new Error("Delegation workspace belongs to another worker");
            if (!prior) {
                if (this.ref(projectRoot, branch) !== undefined || existsSync(executionRoot)) throw new Error("Unowned worker workspace exists");
                this.db.prepare("INSERT INTO coordination_git_worktrees(environment,goal,delegation,repo,worker,initial_oid) VALUES (?,?,?,?,?,?)")
                    .run(env, goal, delegation, repo, workerId, active);
            }
            this.db.exec("COMMIT");
        } catch (error) { this.db.exec("ROLLBACK"); throw error; }

        this.db.exec("BEGIN IMMEDIATE");
        try {
            const record = this.db.prepare("SELECT * FROM coordination_git_worktrees WHERE environment=? AND goal=? AND delegation=? AND repo=?").get(env, goal, delegation, repo)!;
            const baseCommit = String(record.initial_oid);
            const objects = git(projectRoot, "worktree", "list", "--porcelain", "-z").split("\0\0");
            const registered = objects.find(block => block.split("\0").includes("worktree " + executionRoot));
            if (registered) {
                if (!registered.split("\0").includes("branch refs/heads/" + branch) || realpathSync(executionRoot) !== executionRoot
                    || git(executionRoot, "symbolic-ref", "HEAD").trimEnd() !== "refs/heads/" + branch
                    || realpathSync(git(executionRoot, "rev-parse", "--show-toplevel").trimEnd()) !== executionRoot) {
                    throw new Error("Registered worker checkout no longer matches its assignment");
                }
                if (record.ready !== 1 && this.ref(projectRoot, branch) !== baseCommit) throw new Error("Incomplete worker checkout moved");
            } else {
                if (record.ready === 1 || existsSync(executionRoot) || this.ref(projectRoot, branch) !== undefined) {
                    throw new Error("Worker checkout is missing or changed; recovery cannot replace it");
                }
                git(projectRoot, "worktree", "add", "-b", branch, executionRoot, baseCommit);
            }
            this.db.prepare("UPDATE coordination_git_worktrees SET ready=1 WHERE environment=? AND goal=? AND delegation=? AND repo=?")
                .run(env, goal, delegation, repo);
            this.db.exec("COMMIT");
            return { ...owner, repositoryId: repo, projectRoot, executionRoot, branch, integrationBranch, baseCommit };
        } catch (error) { this.db.exec("ROLLBACK"); throw error; }
    }

    /** 推进既有 Run 前检查此委派确实分到过该工作树，不能用命令参数自行登记。 */
    hasPrepared(owner: Owner, repositoryId: string): boolean {
        return !!this.db.prepare("SELECT 1 FROM coordination_git_worktrees WHERE environment=? AND goal=? AND delegation=? AND worker=? AND repo=? AND ready=1")
            .get(owner.environmentId,owner.goalId,owner.delegationId,owner.workerId,repositoryId);
    }

    /** 从受信任登记重建执行根，不创建新工作树，也不在调用方的事务中开启事务。 */
    registered(owner:Owner,repositoryId:string):DelegationWorkspace {
        const {environmentId:env,goalId:goal,delegationId:delegation,workerId}=owner;
        const repo=this.repository(env,goal,repositoryId);
        const row=this.db.prepare("SELECT initial_oid FROM coordination_git_worktrees WHERE environment=? AND goal=? AND delegation=? AND repo=? AND worker=? AND ready=1")
            .get(env,goal,delegation,repositoryId,workerId);
        if (!repo || !row) throw new Error("Delegation has no registered workspace");
        const key=digest(env,goal,delegation,repositoryId), branch="lazygoal/worker-"+key;
        const executionRoot=join(realpathSync(this.dataDirectory),"delegated-worktrees",key);
        const common=(dir:string)=>realpathSync(git(dir,"rev-parse","--path-format=absolute","--git-common-dir").trimEnd());
        if (realpathSync(executionRoot)!==executionRoot || common(executionRoot)!==common(repo.root) ||
            git(executionRoot,"symbolic-ref","HEAD").trimEnd()!=="refs/heads/"+branch ||
            realpathSync(git(executionRoot,"rev-parse","--show-toplevel").trimEnd())!==executionRoot) throw new Error("Worker checkout no longer matches its registration");
        return {...owner,repositoryId,projectRoot:repo.root,executionRoot,branch,integrationBranch:goalIntegrationBranch(env,goal),baseCommit:String(row.initial_oid)};
    }

    /** 仅返回已完成登记的环境仓库；集成入口据此解析真实根而非信任调用方路径。 */
    repository(environmentId: string, goalId: string, repositoryId: string): { root: string; baseCommit: string } | undefined {
        const row = this.db.prepare("SELECT root,initial_oid FROM coordination_git_repos WHERE environment=? AND goal=? AND repo=? AND ready=1")
            .get(environmentId, goalId, repositoryId);
        return row ? { root: String(row.root), baseCommit: String(row.initial_oid) } : undefined;
    }

    private ref(projectRoot: string, branch: string): string | undefined {
        return git(projectRoot, "for-each-ref", "--format=%(refname) %(objectname)", "refs/heads/" + branch)
            .split("\n").find(line => line.startsWith("refs/heads/" + branch + " "))?.split(" ")[1];
    }
}

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";

const fullOid = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const options = ["--no-replace-objects", "-c", "core.hooksPath=" + devNull,
    "-c", "user.name=LazyGoal", "-c", "user.email=lazygoal@localhost"];

/** 宿主已授权的仓库与内部集成分支；不得接受模型传来的路径或分支名。 */
export type DeliveryRepository = { readonly root: string; readonly baseCommit: string; readonly branch: string };

function git(root: string, argv: string[], input?: Buffer | string, env = process.env): Buffer {
    return execFileSync("git", [...options, "-C", root, ...argv], {
        env, input, maxBuffer: 64 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"],
    });
}

function oid(root: string, argv: string[], input?: string): string {
    const value = git(root, argv, input).toString().trim();
    if (!fullOid.test(value)) throw new Error("Git did not return a commit or tree identifier");
    return value;
}

function requireCommit(root: string, value: string): void {
    if (!fullOid.test(value) || git(root, ["cat-file", "-t", value]).toString().trim() !== "commit")
        throw new Error("Published version does not identify a full commit");
}

/** 只读取宿主创建的 Goal 集成引用，不解析提交内传来的引用名称。 */
export function integrationTip(repo: DeliveryRepository): string {
    if (!/^lazygoal\/integration-[a-f0-9]+$/.test(repo.branch)) throw new Error("Not an internal integration branch");
    return oid(repo.root, ["rev-parse", "--verify", "refs/heads/" + repo.branch]);
}

/** 并发或崩溃恢复时用原提交作比较再交换；不检出、推送或更新用户分支。 */
export function advanceIntegration(repo: DeliveryRepository, previous: string, next: string): void {
    const current = integrationTip(repo);
    if (current === next) return;
    if (current !== previous) throw new Error("Integration branch changed outside the sequencer");
    const ref = "refs/heads/" + repo.branch;
    const records = git(repo.root, ["worktree", "list", "--porcelain", "-z"]).toString().split("\0");
    if (records.includes("branch " + ref)) throw new Error("Cannot replace a checked-out integration branch");
    git(repo.root, ["update-ref", ref, next, previous]);
}

/** 将发布者 base→head 的增量应用到指定候选树。不把发布者未声明的父分支作为候选父提交。 */
export function applyIncrement(repo: DeliveryRepository, target: string, base: string, head: string): string | undefined {
    requireCommit(repo.root, base);
    requireCommit(repo.root, head);
    git(repo.root, ["merge-base", "--is-ancestor", base, head]);
    const patch = git(repo.root, ["diff", "--binary", "--full-index", "--no-ext-diff", "--no-textconv",
        "--no-color", "--no-renames", "--src-prefix=a/", "--dst-prefix=b/", base, head, "--"]);
    if (!patch.length) return target;
    const temp = mkdtempSync(join(tmpdir(), "lg-integration-index-"));
    try {
        const env = { ...process.env, GIT_INDEX_FILE: join(temp, "index") };
        git(repo.root, ["read-tree", target], undefined, env);
        const result = spawnSync("git", [...options, "-C", repo.root, "apply", "--cached", "--3way",
            "--whitespace=nowarn", "-"], {env, input: patch, stdio: ["pipe", "pipe", "pipe"]});
        if (result.error) throw result.error;
        if (result.status !== 0) {
            // Git apply also returns 1 for path conflicts (added/deleted), without index stages.
            if (result.status === 1) return undefined;
            throw new Error("Git could not apply the published increment", { cause: result.stderr.toString() });
        }
        const tree = git(repo.root, ["write-tree"], undefined, env).toString().trim();
        if (!fullOid.test(tree)) throw new Error("Invalid candidate tree");
        return oid(repo.root, ["commit-tree", tree, "-p", target], "Apply published increment\n");
    } finally {
        rmSync(temp, { force: true, recursive: true });
    }
}

/** 在干净、分离的候选工作区执行宿主委派的验收，核对受控文件与 HEAD 后释放工作区。 */
export async function inCandidateCheckout<T>(
    repo: DeliveryRepository, commit: string, verify: (worktree: string) => Promise<T>,
): Promise<T> {
    requireCommit(repo.root, commit);
    const parent = mkdtempSync(join(tmpdir(), "lg-candidate-review-"));
    const dir = join(parent, "review");
    let registered = false;
    try {
        git(repo.root, ["worktree", "add", "--detach", "--quiet", dir, commit]);
        registered = true;
        if (git(dir, ["status", "--porcelain", "--untracked-files=all"]).length)
            throw new Error("Review workspace is not clean");
        const result = await verify(dir);
        if (oid(dir, ["rev-parse", "--verify", "HEAD"]) !== commit ||
            git(dir, ["status", "--porcelain", "--untracked-files=no"]).length)
            throw new Error("Review changed the candidate source");
        return result;
    } finally {
        if (registered) git(repo.root, ["worktree", "remove", "--force", dir]);
        rmSync(parent, { recursive: true, force: true });
    }
}

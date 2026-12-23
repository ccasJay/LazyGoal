import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, mkdtempSync, openSync, readSync, realpathSync, rmSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { containsPrivateKeyText, protectedFilePath, validRelativePath } from "../../../../packages/sandbox/src/index";
import type { DelegationWorkspace } from "./delegation-workspace";

type Prior = {artifactId:string;version:number;publisherId:string;delegationId:string;repoId:string;baseCommit:string;headCommit:string};
type Capture = {operationId:string;artifactId:string;paths:string[];predecessors:string[];priorVersion?:Prior};
type Adopt = {operationId:string;artifactId:string;version:number;headCommit:string};
type Delta = {baseCommit:string;headCommit:string};
type Verify = (operationId:string,tool:string) => DelegationWorkspace;
const fullOid = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const digest = (...ids:string[]) => createHash("sha256").update(JSON.stringify(ids)).digest("hex");

function command(root:string) {
    const env = {PATH:process.env.PATH, LANG:"C", GIT_CONFIG_NOSYSTEM:"1", GIT_CONFIG_GLOBAL:devNull,
        GIT_TERMINAL_PROMPT:"0", GIT_NO_REPLACE_OBJECTS:"1", GIT_LITERAL_PATHSPECS:"1"};
    const flags = ["-C",root,"-c","core.hooksPath="+devNull,"-c","core.fsmonitor=false","-c","submodule.recurse=false",
        "-c","commit.gpgSign=false","-c","core.splitIndex=false","-c","user.name=LazyGoal","-c","user.email=lazygoal@localhost"];
    // 工作区内声明的过滤器不能借一次捕获/切换启动外部命令。
    const names = execFileSync("git",[...flags,"config","--name-only","--list","--null"],{env,encoding:"utf8"}).split("\0");
    for (const key of names) if (/^filter\..+\.(?:process|smudge|clean|required)$/i.test(key)) {
        flags.push("-c",key+"="+(key.endsWith(".required") ? "false" : ""));
    }
    return (args:string[], input?:Buffer|string, index?:string):string => execFileSync("git",[...flags,...args],{
        env:index ? {...env,GIT_INDEX_FILE:index} : env, input, maxBuffer:16*1024*1024, stdio:["pipe","pipe","pipe"],encoding:"utf8",
    });
}

function selectedFile(root:string,path:string,left:number):{mode:string;bytes:Buffer}|undefined {
    if (!validRelativePath(path,false) || protectedFilePath(path)) throw new Error("Invalid or protected artifact path");
    const file = join(root,path);
    // 不将父目录符号链接、特殊文件、硬链接或读取中替换的节点送入 Git 对象库。
    for (let current=dirname(file); current!==root; current=dirname(current)) {
        const entry=lstatSync(current,{throwIfNoEntry:false});
        if (entry && (!entry.isDirectory() || entry.isSymbolicLink())) throw new Error("Artifact parent is not a workspace directory");
    }
    const entry=lstatSync(file,{throwIfNoEntry:false});
    if (!entry) return undefined;
    if (!entry.isFile() || entry.nlink!==1 || entry.size>left || realpathSync(file)!==file) throw new Error("Artifact is not a bounded regular workspace file");
    const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
    try {
        const before=fstatSync(fd,{bigint:true});
        if (!before.isFile() || before.nlink!==1n || before.size>BigInt(left)) throw new Error("Artifact file changed");
        const bytes=Buffer.alloc(Number(before.size)+1);
        let offset=0, n;
        while (offset<bytes.length && (n=readSync(fd,bytes,offset,bytes.length-offset,offset))!==0) offset+=n;
        const after=fstatSync(fd,{bigint:true}), named=lstatSync(file,{bigint:true});
        if (BigInt(offset)!==before.size || after.nlink!==1n || before.mtimeNs!==after.mtimeNs || before.ctimeNs!==after.ctimeNs ||
            named.dev!==before.dev || named.ino!==before.ino || realpathSync(file)!==file) throw new Error("Artifact file changed while reading");
        if (containsPrivateKeyText(bytes.subarray(0,offset).toString("latin1"))) throw new Error("Protected credential content cannot be published");
        return {mode:(before.mode & 0o111n)!==0n ? "100755" : "100644",bytes:bytes.subarray(0,offset)};
    } finally {closeSync(fd);}
}

/** 宿主登记不可变交付收据及私有工作树的输入基线；复用目录调用方的同一个 SQLite 事务。 */
export function installArtifactWorkspace(db:DatabaseSync):void {
    db.exec(`CREATE TABLE IF NOT EXISTS coordination_capture_receipts (
        environment TEXT NOT NULL, goal TEXT NOT NULL, repo TEXT NOT NULL, worker TEXT NOT NULL, delegation TEXT NOT NULL,
        operation TEXT NOT NULL, purpose TEXT NOT NULL, artifact TEXT NOT NULL, version INTEGER NOT NULL,
        base TEXT NOT NULL, head TEXT NOT NULL, PRIMARY KEY(environment,goal,repo,worker,delegation,operation));
        CREATE TABLE IF NOT EXISTS coordination_capture_cursors (
        environment TEXT NOT NULL,goal TEXT NOT NULL,repo TEXT NOT NULL,worker TEXT NOT NULL,delegation TEXT NOT NULL,
        base TEXT NOT NULL,tip TEXT NOT NULL,PRIMARY KEY(environment,goal,repo,worker,delegation));`);
}

/** 仅接收目录服务解析过的版本；模型只能选择相对文件，不能选择待发布提交或任意 Git 命令。 */
export function bindArtifactWorkspace(db:DatabaseSync, repoId:string, verify:Verify) {
    const owner=(w:DelegationWorkspace) => [w.environmentId,w.goalId,w.repositoryId,w.workerId,w.delegationId] as const;
    const filter="environment=? AND goal=? AND repo=? AND worker=? AND delegation=?";
    function context(operation:string,purpose:string) {
        if (!db.isTransaction) throw new Error("Artifact operations require the catalog transaction");
        const w=verify(operation,purpose), git=command(w.executionRoot), scope=owner(w);
        const c=db.prepare("SELECT base,tip FROM coordination_capture_cursors WHERE "+filter).get(...scope);
        const base=String(c?.base ?? w.baseCommit), tip=String(c?.tip ?? w.baseCommit);
        const marker="refs/lazygoal/operations/"+digest(...scope,operation);
        const marked=git(["for-each-ref","--format=%(refname)",marker]).trim()===marker;
        // 目录工具总是优先读 SQLite 收据。仅 Git 有痕迹时，不能把外层事务回滚伪装成成功或重放。
        if (marked) throw new Error("Artifact operation already has a Git marker; consult its receipt, otherwise outcome is unknown");
        if (git(["rev-parse","HEAD"]).trim()!==tip || git(["symbolic-ref","HEAD"]).trim()!=="refs/heads/"+w.branch) {
            throw new Error("Delegation branch changed; publication outcome requires inspection");
        }
        if (git(["diff","--cached","--no-ext-diff","--no-textconv","--name-only","-z","--"]).length) throw new Error("Worker staged changes must be preserved");
        const pin=(oid:string) => git(["update-ref",marker,oid,"0".repeat(oid.length)]);
        const remember=(artifact:string,version:number,baseCommit:string,headCommit:string,nextBase:string) => {
            db.prepare("INSERT INTO coordination_capture_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?)")
                .run(...scope,operation,purpose,artifact,version,baseCommit,headCommit);
            db.prepare(`INSERT INTO coordination_capture_cursors VALUES(?,?,?,?,?,?,?) ON CONFLICT(environment,goal,repo,worker,delegation)
                DO UPDATE SET base=excluded.base,tip=excluded.tip`).run(...scope,nextBase,headCommit);
        };
        return {w,git,scope,base,tip,pin,remember};
    }
    function capture(arg:Capture): Delta {
        const {w,git,scope,base,tip,pin,remember}=context(arg.operationId,"publish_artifact");
        if (!arg.paths.length || arg.paths.length>256 || new Set(arg.paths).size!==arg.paths.length) throw new Error("Select 1–256 distinct files");
        let start=base, publicationBase=base;
        if (arg.priorVersion) {
            const v=arg.priorVersion;
            if (v.artifactId!==arg.artifactId || v.repoId!==repoId ||
                !db.prepare("SELECT 1 FROM coordination_capture_receipts WHERE "+filter+" AND purpose='publish_artifact' AND artifact=? AND version=? AND base=? AND head=?")
                    .get(w.environmentId,w.goalId,repoId,v.publisherId,v.delegationId,v.artifactId,v.version,v.baseCommit,v.headCommit)) throw new Error("Previous artifact was not captured by this delegation");
            // 接任者可以从准确的上一版继续。新版本仍是对原基线的完整替换，而非仅保留 v1→v2。
            if (v.headCommit===base) { start=v.headCommit; publicationBase=v.baseCommit; }
            else if (v.baseCommit===base && v.publisherId===w.workerId && v.delegationId===w.delegationId) start=v.headCommit;
            else {
                const priorFiles=git(["diff","--no-renames","--name-only","-z",v.baseCommit,v.headCommit,"--"]).split("\0").filter(Boolean);
                if (priorFiles.some(p=>!arg.paths.includes(p))) throw new Error("Select the whole previous increment when changing author or dependency baseline");
            }
        }
        if (publicationBase!==w.baseCommit && !arg.predecessors.includes(publicationBase)) throw new Error("Declare the exact adopted dependency version");
        for (const p of arg.predecessors) {
            if (!fullOid.test(p)) throw new Error("Invalid published predecessor");
            try { git(["merge-base","--is-ancestor",p,publicationBase]); } catch { throw new Error("Adopt the published predecessor before implementing this artifact"); }
        }
        const tmp=mkdtempSync(join(tmpdir(),"lg-capture-")),index=join(tmp,"index");
        try {
            git(["read-tree",start],undefined,index);
            let remaining=16*1024*1024;
            for (const p of arg.paths) {
                const file=selectedFile(w.executionRoot,p,remaining);
                if (file) {
                    remaining-=file.bytes.length;
                    const existing=git(["ls-files","--stage","-z","--",p],undefined,index);
                    if (existing.split("\0").filter(Boolean).some(row=>row.slice(row.indexOf("\t")+1)!==p || !/^100(?:644|755) /.test(row))) {
                        throw new Error("Refusing to replace a directory, symlink or submodule");
                    }
                    const blob=git(["hash-object","--no-filters","-w","--stdin"],file.bytes).trim();
                    git(["update-index","--add","--cacheinfo",file.mode,blob,p],undefined,index);
                } else {
                    const matching=git(["ls-files","--stage","-z","--",p],undefined,index).split("\0").filter(Boolean);
                    if (matching.length!==1 || matching[0]!.slice(matching[0]!.indexOf("\t")+1)!==p || !/^100(?:644|755) /.test(matching[0]!)) {
                        throw new Error("Cannot publish a missing, non-regular or untracked deletion");
                    }
                    git(["update-index","--force-remove","--",p],undefined,index);
                }
            }
            const tree=git(["write-tree"],undefined,index).trim();
            const changed=git(["diff","--no-renames","--no-ext-diff","--no-textconv","--name-only","-z",start,tree,"--"]).split("\0").filter(Boolean);
            if (changed.some(path=>!arg.paths.includes(path))) throw new Error("Selected files would replace an unselected path");
            if (tree===git(["rev-parse",start+"^{tree}"]).trim() || tree===git(["rev-parse",publicationBase+"^{tree}"]).trim()) throw new Error("No selected artifact changes");
            const head=git(["commit-tree",tree,"-p",publicationBase], "LazyGoal scoped artifact\n").trim();
            pin(head);
            // 只改独占 Worker 的私有分支与索引，不改文件字节；未选的修改依旧保留。
            git(["update-ref","refs/heads/"+w.branch,head,tip]);
            git(["read-tree",head]);
            remember(arg.artifactId,(arg.priorVersion?.version ?? 0)+1,publicationBase,head,publicationBase);
            return {baseCommit:publicationBase,headCommit:head};
        } finally { rmSync(tmp,{recursive:true,force:true}); }
    }
    function adopt(arg:Adopt):void {
        const {w,git,base,pin,remember}=context(arg.operationId,"use_artifact_version");
        if (!fullOid.test(arg.headCommit) || !db.prepare(`SELECT 1 FROM coordination_capture_receipts WHERE
            environment=? AND goal=? AND repo=? AND artifact=? AND version=? AND head=? AND purpose='publish_artifact'`)
            .get(w.environmentId,w.goalId,repoId,arg.artifactId,arg.version,arg.headCommit)) throw new Error("Only a captured version from this Goal can be adopted");
        if (git(["status","--porcelain","-z","--untracked-files=all","--ignored=matching"]).length) throw new Error("Dependency adoption requires a clean delegated worktree");
        pin(arg.headCommit);
        git(["reset","--keep",arg.headCommit]);
        if (git(["rev-parse","HEAD"]).trim()!==arg.headCommit) throw new Error("Dependency checkout could not be verified");
        remember(arg.artifactId,arg.version,base,arg.headCommit,arg.headCommit);
    }
    return {repoId,capture,adopt};
}

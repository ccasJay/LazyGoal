import { execFile } from "node:child_process";
import { realpath, stat } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { promisify } from "node:util";
import type { SupervisionRepository } from "../../../../packages/web-contracts/src/wire";
const git=promisify(execFile);
export async function repositoryIdentity(input: string): Promise<SupervisionRepository> {
    if (!isAbsolute(input)) throw Error("Choose an absolute repository root");
    const root = await realpath(input);
    const {stdout} = await git("git",["-C",root,"rev-parse","--show-toplevel","--absolute-git-dir","HEAD^{commit}"],
        {timeout:4000, maxBuffer:32*1024,env: {PATH:process.env.PATH, GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:"/dev/null"}});
    const [top,dir,baseline] = stdout.trimEnd().split("\n");
    if (!top || !dir || root !== await realpath(top) || !baseline || !/^(?:[a-f\d]{40}|[a-f\d]{64})$/.test(baseline)) {
        throw Error("Choose the root of a repository with a commit");
    }
    const gitDir = await realpath(dir);
    const [folder,gitFolder] = await Promise.all([stat(root,{bigint:true}),stat(gitDir,{bigint:true})]);
    return {root,device:String(folder.dev),inode:String(folder.ino),gitDir,gitDevice:String(gitFolder.dev),gitInode:String(gitFolder.ino),baseline};
}

import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {join,dirname} from "node:path";
import {mkdir,lstat,realpath,readFile,mkdtemp,rm} from "node:fs/promises";
import type {SupervisionRepository} from "../../../../packages/web-contracts/src/wire";
import {repositoryIdentity} from "./repository";
import {writableFile} from "./brief";

const execute=promisify(execFile);
export type Workspace={repository:SupervisionRepository;env:string;id:string;base:string;files:string[];device?:string;inode?:string};
export async function git(root:string,args:string[],index?:string){
    const {stdout}=await execute("/usr/bin/git",["--no-replace-objects","-C",root,"-c","core.hooksPath=/dev/null",
        "-c","core.fsmonitor=false","-c","commit.gpgSign=false","-c","user.name=LazyGoal","-c","user.email=local@lazygoal.invalid",...args],
        {env:{PATH:"/usr/bin:/bin",GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:"/dev/null",GIT_TERMINAL_PROMPT:"0",
            ...(index?{GIT_INDEX_FILE:index}:{})},timeout:30000,maxBuffer:8*1024*1024});
    return stdout.trimEnd();
}

export async function verifyRepo(repo:SupervisionRepository){
    const current=await repositoryIdentity(repo.root);
    for(const k of ["root","device","inode","gitDir","gitDevice","gitInode"] as const){
        if(current[k]!==repo[k])throw Error("Registered repository changed");
    }
}

export async function checkFile(root:string,path:string,create=false){
    if(!writableFile(path))throw Error("Invalid file");
    let current=root;
    for(const part of path.split("/")){
        current=join(current,part);
        const last=current===join(root,path);
        if(create && !last)await mkdir(current,{recursive:false}).catch((e:NodeJS.ErrnoException)=>{
            if(e.code!=="EEXIST")throw e;
        });
        const stat=await lstat(current).catch((e:NodeJS.ErrnoException)=>{
            if(e.code!=="ENOENT")throw e;
        });
        if(!stat)return;
        if(last ? !stat.isFile() || stat.nlink!==1 || stat.size>4*1024*1024 : !stat.isDirectory())throw Error("Unsafe path");
    }
    return current;
}

export class Workspaces {
    constructor(readonly home:string){}
    directory(w:Workspace){return join(this.home,"worktrees",w.env,w.id);}
    async inspect(w:Workspace){
        await verifyRepo(w.repository);
        const dir=this.directory(w);
        if(await realpath(dir)!==dir)throw Error("Worktree moved");
        const info=await repositoryIdentity(dir);
        if(info.baseline!==w.base || w.inode && (info.inode!==w.inode || info.device!==w.device) ||
            await realpath(await git(dir,["rev-parse","--path-format=absolute","--git-common-dir"]))!==
            await realpath(await git(w.repository.root,["rev-parse","--path-format=absolute","--git-common-dir"])))
            throw Error("Worktree identity changed");
        for(const path of w.files)await checkFile(dir,path);
        return {device:info.device,inode:info.inode};
    }
    async prepare(w:Workspace){
        if(w.inode)return this.inspect(w);
        const dir=this.directory(w);
        await verifyRepo(w.repository);
        await mkdir(dirname(dir),{recursive:true,mode:0o700});
        if(await realpath(dirname(dir))!==dirname(dir))throw Error("Invalid workspace parent");
        await git(w.repository.root,["worktree","add","--detach","--no-checkout",dir,w.base]);
        await this.checkout(w.repository.root,w.base,dir);
        for(const path of w.files)await checkFile(dir,path,true);
        return this.inspect(w);
    }
    // 直接读取 Git 对象，避免在用户仓库运行 checkout 过滤器、钩子或仓库内的可执行代码。
    async checkout(root:string,commit:string,dir:string){
        const {writeFile}=await import("node:fs/promises");
        const tree=await git(root,["ls-tree","-rz",commit]);
        for(const entry of tree.split("\0").filter(Boolean)){
            const match=/^(100644|100755) blob ([a-f0-9]+)\t(.+)$/.exec(entry);
            if(!match)throw Error("Unsupported tree entry");
            const path=match[3]!;
            if(path.split("/").some(p=>!p || p===".." || p==="." || /^\.git$/i.test(p)))throw Error("Unsafe tree entry");
            const dest=join(dir,path);
            await mkdir(dirname(dest),{recursive:true});
            const {stdout}=await execute("/usr/bin/git",["--no-replace-objects","-C",root,"cat-file","blob",match[2]!],
                {env:{PATH:"/usr/bin:/bin",GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:"/dev/null"},encoding:"buffer",timeout:10000,maxBuffer:32*1024*1024});
            await writeFile(dest,stdout,{flag:"wx",mode:match[1]==="100755"?0o700:0o600});
        }
    }
    async publish(w:Workspace){
        await this.inspect(w);
        const dir=this.directory(w);
        const temp=await mkdtemp(join(this.home,"index-"));
        try{
            const run=(...args:string[])=>git(dir,args,join(temp,"index"));
            await run("read-tree",w.base);
            for(const path of w.files){
                const file=await checkFile(dir,path);
                if(!file){
                    await run("update-index","--force-remove","--",path);
                    continue;
                }
                const hash=await run("hash-object","--no-filters","-w","--",path);
                const mode=(await lstat(file)).mode&0o111?"100755":"100644";
                await run("update-index","--add","--cacheinfo",mode,hash,path);
            }
            const tree=await run("write-tree");
            if(tree===await run("rev-parse",w.base+"^{tree}"))throw Error("No file changes");
            return await run("commit-tree",tree,"-p",w.base,"-m","Delegation "+w.id);
        }finally{await rm(temp,{recursive:true,force:true});}
    }
    async read(w:Workspace,path:string){
        await this.inspect(w);
        const file=await checkFile(this.directory(w),path);
        if(!file)return "File does not exist";
        return (await readFile(file,"utf8")).slice(0,32000);
    }
}

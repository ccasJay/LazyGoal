import type {SupervisionDatabase} from "./database";
import type {Workspace} from "./workspace";
import {git,verifyRepo,Workspaces} from "./workspace";

type Ref={id:string;intent:{ref:string;version:string;previous?:string;repository?:Workspace["repository"];work?:Workspace}};

/** 重开时只承认实际引用，不从文件内容或任务终态推断进程已退出。 */
export async function reconcile(db:SupervisionDatabase,trees:Workspaces){
    await db.request("writer","recover");
    for(const {id,intent} of await db.request<Ref[]>("reader","pendingRefs")){
        let matched=false;
        try{
            const repo=intent.work?.repository??intent.repository!;
            if(intent.work)await trees.inspect(intent.work);
            await verifyRepo(repo);
            const current=await git(repo.root,["for-each-ref","--format=%(objectname)",intent.ref]);
            matched=current===intent.version;
            if(!matched && current===(intent.previous??"") && await db.request("writer","mayRecoverRef",{id})){
                await git(repo.root,["update-ref",intent.ref,intent.version,current||"0".repeat(intent.version.length)]);
                matched=await git(repo.root,["rev-parse","--verify",intent.ref])===intent.version;
            }
        }catch{ /* 不可读取的引用继续阻塞。 */ }
        await db.request("writer","recoverRef",{id,matched});
    }
}

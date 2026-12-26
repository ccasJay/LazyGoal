import type {SupervisionDatabase} from "./database";
import {verifyBaseline} from "./exploration";
import type {Workspace} from "./workspace";
import {git,verifyRepo,Workspaces} from "./workspace";

type Ref={id:string;intent:{ref:string;version:string;previous?:string;repository?:Workspace["repository"];work?:Workspace}};
type DatabaseRequest=<T>(role:"reader"|"writer",method:string,input?:unknown)=>Promise<T>;

/** 重开时先核对 Git 引用收据，再用 A2A Task、Codex Thread/Turn 与原生收据结算未结尝试。 */
export async function reconcile(db:SupervisionDatabase,trees:Workspaces,request:DatabaseRequest=(role,method,input)=>db.request(role,method,input)){
    for(const {id,intent} of await request<Ref[]>("reader","pendingRefs")){
        let matched=false;
        try{
            const repo=intent.work?.repository??intent.repository!;
            if(intent.work)await trees.inspect(intent.work);
            await verifyRepo(repo);
            const current=await git(repo.root,["for-each-ref","--format=%(objectname)",intent.ref]);
            matched=current===intent.version;
            if(!matched && current===(intent.previous??"") && await request<boolean>("writer","mayRecoverRef",{id})){
                await git(repo.root,["update-ref",intent.ref,intent.version,current||"0".repeat(intent.version.length)]);
                matched=await git(repo.root,["rev-parse","--verify",intent.ref])===intent.version;
            }
        }catch{ /* 不可读取的引用继续阻塞。 */ }
        await request("writer","recoverRef",{id,matched});
    }
    const scopes=await request<Workspace["repository"][]>("reader","recoveryScopes");
    const invalidRepositories=[];
    for(const repository of scopes){
        try{await verifyBaseline(repository);}catch{invalidRepositories.push(repository);}
    }
    await request("writer","recover",{invalidRepositories});
}

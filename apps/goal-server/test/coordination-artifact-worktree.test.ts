import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import test from "node:test";
import type {Data,Decision} from "../../../packages/agent-execution/src/index.js";
import {GoalCatalog} from "../src/coordination/catalog.js";
import {createCatalogTools} from "../src/coordination/catalog-tools.js";
import {DelegationWorkers} from "../src/runtime/delegation-worker.js";
import {workerTools} from "../src/runtime/delegation-worker-tools.js";

test("Worker file and catalog tools publish only selected changes and a peer uses their unintegrated exact base",async t=>{
    const root=mkdtempSync(join(tmpdir(),"lg-catalog-git-")),projectRoot=join(root,"repo"),stateRoot=join(root,"state");
    const db=new DatabaseSync(":memory:");
    t.after(()=>{db.close();rmSync(root,{recursive:true,force:true});});
    mkdirSync(projectRoot);mkdirSync(stateRoot);
    const git=(...args:string[])=>execFileSync("git",["-C",projectRoot,...args],{encoding:"utf8"}).trimEnd();
    git("init","-q","-b","main");git("config","user.name","Test");git("config","user.email","test@example.invalid");
    writeFileSync(join(projectRoot,"README"),"initial");git("add","README");git("-c","core.hooksPath=/dev/null","commit","-qm","baseline");
    const before=git("rev-parse","main");
    const mount={projectRoot,repositoryId:"repo"}, catalog=new GoalCatalog(db),host=new DelegationWorkers(db,stateRoot);
    const env="env",goal="goal",ref={artifactId:"API",version:1};
    const delegates=["A","B"].map(id=>({workerId:id,delegationId:"d-"+id,responsibility:id}));
    const op=(name:string,input:Data):Decision=>({kind:"tool",name,input});
    const roles={listDelegations:(e:string,g:string)=>e===env && g===goal ? delegates : []};
    const job=async(id:string,sequence:Decision[])=>{
        const run={environmentId:env,goalId:goal,role:"worker",identityId:id,delegationId:"d-"+id,runId:"run-"+id,sessionId:"s-"+id};
        const work=await host.prepare(run,mount);
        const tools=createCatalogTools(catalog,roles,{...run,workerId:id},undefined,host.artifactWorkspace(run,work));
        const files=workerTools(work,run,["read_file","write_file"]);
        const checkpoint=await host.advance(run,work,{kind:"start",runId:run.runId,model:"scripted",task:"Publish selected work"},{
            async authorize(operation,signal){return tools.names.includes(operation.name) || files.authorize(operation,signal);},
            async execute(operation,signal){return tools.names.includes(operation.name)?tools.execute(operation):files.execute(operation,signal);},
            async receipt(operation){return tools.receipt(operation);},
            async decide(cp){return sequence[cp.steps]??{kind:"complete",answer:"done"};}
        },"assignment-"+id);
        assert.equal(checkpoint.position.kind,"completed");
        return {work,checkpoint};
    };
    const a=await job("A",[
        op("declare_artifact",{artifactId:"API",description:"Published interface"}),
        op("write_file",{path:"api.txt",content:"contract-v1"}),
        op("write_file",{path:"draft.txt",content:"private draft"}),
        op("publish_artifact",{artifactId:"API",paths:["api.txt"],dependsOn:[]}),
    ]);
    const api=catalog.getVersion(env,goal,ref)!;
    assert.equal(api.baseCommit,before);assert.equal(git("show",api.headCommit+":api.txt"),"contract-v1");
    assert.deepEqual(git("diff","--name-only",api.baseCommit,api.headCommit).split("\n"),["api.txt"]);
    assert.equal(readFileSync(join(a.work.executionRoot,"draft.txt"),"utf8"),"private draft");
    assert.equal(git("rev-parse",a.work.integrationBranch),before);
    const b=await job("B",[
        op("use_artifact_version",ref),
        op("read_file",{path:"api.txt"}),
        op("declare_artifact",{artifactId:"caller",description:"API client"}),
        op("write_file",{path:"client.txt",content:"uses contract-v1"}),
        op("publish_artifact",{artifactId:"caller",paths:["client.txt"],dependsOn:[ref]}),
    ]);
    const read=b.checkpoint.history.find(entry=>entry.kind==="tool" && entry.operation.name==="read_file");
    assert.match(JSON.stringify(read),/contract-v1/);
    const client=catalog.latestVersion(env,goal,"caller")!;
    assert.equal(client.baseCommit,api.headCommit);assert.deepEqual(client.dependsOn,[ref]);
    assert.deepEqual(git("diff","--name-only",client.baseCommit,client.headCommit).split("\n"),["client.txt"]);
    assert.equal(git("rev-parse","main"),before);assert.equal(git("rev-parse",b.work.integrationBranch),before);
    assert.equal(git("status","--porcelain"),"");
});

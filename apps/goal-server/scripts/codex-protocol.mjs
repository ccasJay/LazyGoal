import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,writeFile,mkdir,rm} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";

const repo=fileURLToPath(new URL("../../../",import.meta.url));
const bin=join(repo,"node_modules/.bin/codex");
if(execFileSync(bin,["--version"],{encoding:"utf8"}).trim()!=="codex-cli 0.180.0") throw Error("Unsupported Codex version");
const temp=await mkdtemp(join(tmpdir(),"lg-protocol-"));
const roots=["v2/ConfigReadParams","v2/ThreadResumeParams","v2/ModelListParams","v2/ThreadStartParams","v2/TurnStartParams","v2/DynamicToolCallResponse","v2/TurnInterruptParams","InitializeParams"];
const out=join(repo,"apps/goal-server/src/supervision/codex/generated");
const files=new Set();
async function include(id) {
    if(files.has(id))return;
    files.add(id);
    const content=await readFile(join(temp,id+".ts"),"utf8");
    const target=join(out,id+".ts");
    if(process.argv.includes("--check")){
        if(await readFile(target,"utf8")!==content)throw Error("Generated type differs: "+id);
    }else{
        await mkdir(dirname(target),{recursive:true});await writeFile(target,content);
    }
    for(const [,path] of content.matchAll(/from "([^"]+)"/g)){
        const imported=resolve(temp,dirname(id),path).slice(temp.length+1);
        await include(imported);
    }
}
try {
    execFileSync(bin,["app-server","generate-ts","--experimental","--out",temp]);
    for(const id of roots)await include(id);
}finally{await rm(temp,{recursive:true,force:true});}

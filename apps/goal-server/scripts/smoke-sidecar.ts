import {spawn} from "node:child_process";
import {once} from "node:events";
import {createInterface} from "node:readline";
import {randomBytes} from "node:crypto";
import {join,resolve} from "node:path";
import {mkdtemp,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import assert from "node:assert/strict";
import {SIDECAR_OUTPUT_DIR} from "./sidecar-manifest";

const [mode,path]=process.argv.slice(2);
const linux=mode==="--extracted-deb";
if(mode && (!path || !["--packaged-app","--extracted-deb"].includes(mode)))throw Error("Unsupported launch arguments");
const location=resolve(path??".");
const binary=linux?join(location,"usr/bin/lazygoal-node"):mode?join(location,"Contents/MacOS/lazygoal-node"):process.execPath;
const assets=linux?join(location,"usr/lib/LazyGoal Desktop/sidecar"):mode?join(location,"Contents/Resources/sidecar"):SIDECAR_OUTPUT_DIR;
const home=await mkdtemp(join(await realpath(tmpdir()),"lg-package-"));
const token=randomBytes(32).toString("base64url");
const child=spawn(binary,[join(assets,"desktop-sidecar.mjs")],{cwd:home,
    env:{HOME:home,LAZYGOAL_HOME:home,PATH:"/usr/bin:/bin:/usr/sbin:/sbin"},stdio:["pipe","pipe","pipe"]});
const exit=once(child,"close");
const watchdog=setTimeout(()=>child.kill("SIGKILL"),30000);
child.stderr.resume();
try{
    const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
    child.stdin.write(JSON.stringify({kind:"start",protocol:1,token})+"\n");
    const first=await lines.next();
    assert.ok(!first.done && first.value.startsWith("LAZYGOAL_SIDECAR_READY "));
    const ready=JSON.parse(first.value.slice("LAZYGOAL_SIDECAR_READY ".length));
    assert.equal(ready.pid,child.pid);
    const origin="http://127.0.0.1:"+ready.port;
    const headers={authorization:"Bearer "+token};
    assert.equal((await fetch(origin+"/api/supervision")).status,401);
    for(const path of ["/api/projects","/api/goals","/api/assistant","/api/triggers","/supergoal","/internal/chatgpt-plan/token"]){
        assert.equal((await fetch(origin+path,{headers,method:"POST"})).status,process.platform==="linux"?403:404);
    }
    if(process.platform==="linux"){
        assert.equal((await fetch(origin+"/api/preview",{headers})).status,200);
        assert.equal((await fetch(origin+"/api/supervision",{headers})).status,403);
    }else{
        assert.deepEqual(await (await fetch(origin+"/api/supervision",{headers})).json(),{connections:[],environments:[]});
    }
    child.stdin.end('{"kind":"shutdown"}\n');
    assert.equal((await lines.next()).value,"LAZYGOAL_SIDECAR_CLOSED");
    assert.equal((await exit)[0],0);
    await assert.rejects(fetch(origin+"/api/supervision"));
    console.log("ok - authenticated startup, retired routes and shutdown");
}finally{
    if(child.exitCode===null && !child.signalCode)child.kill();
    await exit;
    clearTimeout(watchdog);
    await rm(home,{recursive:true,force:true});
}

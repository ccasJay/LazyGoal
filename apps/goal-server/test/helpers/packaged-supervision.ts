import {spawn} from "node:child_process";
import {join} from "node:path";
import {createInterface} from "node:readline";
import {once} from "node:events";
import assert from "node:assert/strict";

export async function packagedSupervision(app:string,home:string,token:string){
    const contents=join(app,"Contents");
    const child=spawn(join(contents,"MacOS/lazygoal-node"),[join(contents,"Resources/sidecar/desktop-sidecar.mjs")],{
        cwd:home,env:{HOME:home,LAZYGOAL_HOME:home,PATH:"/usr/bin:/bin:/usr/sbin:/sbin",LAZYGOAL_ALLOWED_ORIGINS:"tauri://localhost"},
        stdio:["pipe","pipe","pipe"]
    });
    child.stderr.resume();
    const exit=once(child,"close");
    const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
    child.stdin.write(JSON.stringify({kind:"start",protocol:1,token})+"\n");
    const ready=await lines.next();
    if(ready.done || !ready.value.startsWith("LAZYGOAL_SIDECAR_READY ")){
        child.stdin.end();
        throw Error("Packaged host did not become ready");
    }
    const payload=JSON.parse(ready.value.slice("LAZYGOAL_SIDECAR_READY ".length));
    assert.equal(payload.pid,child.pid);
    assert.equal(payload.protocol,1);
    const origin="http://127.0.0.1:"+payload.port;
    assert.equal((await fetch(origin+"/api/supervision")).status,401);
    let closing:Promise<void>|undefined;
    async function shutdown(){
        child.stdin.end(JSON.stringify({kind:"shutdown"})+"\n");
        assert.equal((await lines.next()).value,"LAZYGOAL_SIDECAR_CLOSED");
        assert.equal((await exit)[0],0);
    }
    return {origin,server:{close:()=>closing??=shutdown()}};
}

import {test} from "node:test";
import assert from "node:assert/strict";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {setTimeout as delay} from "node:timers/promises";
import {runConfined} from "../src/supervision/native";

test("the verifier cannot fork, modify its checkout or read outside it, and cancellation waits for exit",
    {skip:process.platform!=="darwin"},async t=>{
        const cwd=await mkdtemp(join(await realpath(tmpdir()),"lg-check-"));
        t.after(()=>rm(cwd,{recursive:true,force:true}));
        const run=(script:string)=>runConfined(cwd,"/bin/sh",["-c",script],[],new AbortController().signal);
        const outside=cwd+"-private";
        await writeFile(outside,"private",{flag:"wx"});
        t.after(()=>rm(outside,{force:true}));
        assert.notEqual((await run('read value < "'+outside+'"')).code,0);
        await writeFile(join(cwd,"file"),"initial");
        assert.notEqual((await run("echo bad > file")).code,0);
        assert.equal(await readFile(join(cwd,"file"),"utf8"),"initial");
        assert.notEqual((await run("sleep 1 & wait")).code,0);
        const controller=new AbortController();
        const child=runConfined(cwd,"/bin/sleep",["30"],[],controller.signal);
        await delay(100);
        controller.abort();
        const receipt=await child;
        assert.equal(receipt.signal,"SIGKILL");
        assert.throws(()=>process.kill(receipt.pid!,0),{code:"ESRCH"});
    });

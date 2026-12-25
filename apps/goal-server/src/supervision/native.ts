import {spawn} from "node:child_process";
import {realpath} from "node:fs/promises";
import {join} from "node:path";

/** Seatbelt 在 exec 前禁止 fork 和网络。只等待自己创建的唯一进程，不按 PID 或进程组推断后代。 */
export async function runConfined(cwd:string, program:string, args:string[], files:string[], signal:AbortSignal) {
    if(process.platform!=="darwin" || await realpath(cwd)!==cwd || await realpath(program)!==program)
        throw Error("Native isolation unavailable");
    const literal=(value:string)=>"(literal "+JSON.stringify(value)+")";
    const profile=[
        '(version 1)(deny default)(import "system.sb")',
        '(deny process-fork network* file-write*)',
        '(allow process-exec '+literal(program)+')',
        '(allow file-map-executable file-read* '+literal(program)+')',
        '(allow file-read* (subpath '+JSON.stringify(cwd)+'))',
        ...files.map(file=>'(allow file-write* '+literal(join(cwd,file))+')')
    ].join("\n");
    signal.throwIfAborted();
    const child=spawn("/usr/bin/sandbox-exec",["-p",profile,program,...args],{
        cwd,env:{HOME:cwd,LANG:"C",PATH:"/usr/bin:/bin"},stdio:"ignore"
    });
    return new Promise<{code:number|null;signal:string|null;pid:number|undefined}>((resolve,reject)=>{
        const stop=()=>{child.kill("SIGKILL");};
        const timer=setTimeout(stop,60000);
        signal.addEventListener("abort",stop,{once:true});
        child.once("error",reject);
        child.once("close",(code,reason)=>{
            clearTimeout(timer);
            signal.removeEventListener("abort",stop);
            resolve({code,signal:reason,pid:child.pid});
        });
    });
}

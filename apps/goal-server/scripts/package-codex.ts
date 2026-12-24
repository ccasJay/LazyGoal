import {cp,mkdir,readFile,copyFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {dirname,join} from "node:path";
import {REPOSITORY_ROOT} from "./sidecar-manifest";

/** 打包只接受当前目标架构的固定 npm 产物，不依赖系统 PATH 上的 codex。 */
export async function packageCodex(output:string) {
    if((process.platform!=="darwin" && process.platform!=="linux") ||
       (process.arch!=="arm64" && process.arch!=="x64"))throw Error("Unsupported Codex target");
    const hostRequire=createRequire(join(REPOSITORY_ROOT,"package.json"));
    const platform="@openai/codex-"+process.platform+"-"+process.arch;
    const arch=process.arch==="arm64"?"aarch64":"x86_64";
    const target=arch+(process.platform==="darwin"?"-apple-darwin":"-unknown-linux-musl");
    const manifest=hostRequire.resolve(platform+"/vendor/"+target+"/codex-package.json");
    const info=JSON.parse(await readFile(manifest,"utf8"));
    if(info.version!=="0.180.0" || info.target!==target || info.entrypoint!=="bin/codex")throw Error("Incorrect Codex package");
    const root=join(output,"codex");
    await cp(dirname(manifest),root,{recursive:true});
    const notices=join(output,"licenses");
    await mkdir(notices,{recursive:true});
    for(const name of ["LICENSE","NOTICE"])await copyFile(join(REPOSITORY_ROOT,"apps/goal-server/vendor/codex",name),join(notices,"codex-"+name));
    await copyFile(join(REPOSITORY_ROOT,"node_modules/@a2a-js/sdk/LICENSE"),join(notices,"a2a-LICENSE"));
}

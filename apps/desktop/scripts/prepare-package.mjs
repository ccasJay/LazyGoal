import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {join} from "node:path";
import {ensureNodeBinary} from "./fetch-node.mjs";

const node=await ensureNodeBinary();
const bin=join(import.meta.dirname,"../../goal-server/build/sidecar/codex/bin");
const execute=promisify(execFile);
if(process.platform==="darwin"){
    for(const name of ["codex","codex-code-mode-host"]){
        await execute("codesign",["--verify","--strict",join(bin,name)]);
    }
}
const {stdout}=await execute(join(bin,"codex"),["--version"]);
if(!stdout.includes("0.180.0"))throw Error("Unexpected bundled Codex");
console.log("Ready",node,stdout.trim());

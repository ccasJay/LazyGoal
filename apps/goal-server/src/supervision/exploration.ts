import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {repositoryIdentity} from "./repository";
import type {SupervisionRepository} from "../../../../packages/web-contracts/src/wire";

const execute=promisify(execFile);
const safeName=/^[a-zA-Z0-9_@+-][a-zA-Z0-9_.@+-]*$/;
const privateName=/(?:^|[_.-])(?:credentials?|secrets?|token|passwd|password|private|keys?|keychain|certificates?|id_(?:rsa|ed25519|ecdsa|dsa)|auth)(?:[_.-]|$)|\.(?:pem|key|p12|pfx|env|jks|keystore)$/i;
const secretContent=/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-[A-Za-z0-9_-]{12,}|oc_sk_\S+|gh[pousr]_\w+|AKIA[A-Z0-9]{16})|(?:password|secret|api[_-]?key|access[_-]?token)\s*["']?\s*[:=]\s*["'][^"']{6,}/i;
export function readablePaths(value:unknown):value is string[] {
    return Array.isArray(value) && value.length>0 && value.length<=8 && new Set(value).size===value.length &&
        value.every(path=>typeof path==="string" && path.length<=256 && path.split("/").every(p=>safeName.test(p) && !privateName.test(p)));
}
export async function verifyBaseline(expected:SupervisionRepository) {
    const current=await repositoryIdentity(expected.root);
    if((Object.keys(expected) as Array<keyof SupervisionRepository>).some(key=>expected[key]!==current[key]))
        throw Error("Repository baseline changed");
}
export async function gitObject(root: string, args: string[], maxBuffer: number) {
    const {stdout} = await execute("/usr/bin/git", ["--no-replace-objects", "-C", root, ...args], {
        env: {
            PATH: "/usr/bin:/bin",
            GIT_CONFIG_NOSYSTEM: "1",
            GIT_CONFIG_GLOBAL: "/dev/null",
            GIT_TERMINAL_PROMPT: "0",
            GIT_ALLOW_PROTOCOL: "",
            // Apple Git 2.39.5 支持用环境变量禁止按需拉取，但不识别 --no-lazy-fetch。
            GIT_NO_LAZY_FETCH: "1",
        },
        timeout: 4000,
        maxBuffer,
        encoding: "buffer",
    });
    return stdout;
}
// 只解释已固定提交中的普通 blob；不经过工作树、过滤器、钩子或用户自定义 diff。
export async function readBaseline(repo:SupervisionRepository,path:string){
    if(!readablePaths([path]))throw Error("File is not eligible for exploration");
    await verifyBaseline(repo);
    const entry=(await gitObject(repo.root,["ls-tree","-z","--full-tree",repo.baseline,"--",":(literal)"+path],2048)).toString();
    const match=/^100(?:644|755) blob ([a-f0-9]{40,64})\t([^\0]+)\0$/.exec(entry);
    if(!match || match[2]!==path)throw Error("Not a regular baseline file");
    const size=Number((await gitObject(repo.root,["cat-file","-s",match[1]!],128)).toString());
    if(!Number.isSafeInteger(size) || size<0 || size>8192)throw Error("Baseline text exceeds limit");
    const data=await gitObject(repo.root,["cat-file","blob",match[1]!],8193);
    const text=new TextDecoder("utf-8",{fatal:true}).decode(data);
    if(data.length!==size || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text) || secretContent.test(text))
        throw Error("File is not eligible for exploration");
    return text;
}

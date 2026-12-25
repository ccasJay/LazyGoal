import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { NODE_VERSION } from "./fetch-node.mjs";

const execFileAsync = promisify(execFile);

const appRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const repositoryRoot = dirname(dirname(appRoot));
const defaultApp = join(
    appRoot,
    "src-tauri",
    "target",
    "release",
    "bundle",
    "macos",
    "LazyGoal Desktop.app",
);

const app = resolve(process.argv[2] ?? defaultApp);

/** 核对正式包的架构、签名、隔离资产和实际启动入口。 */
async function verifyPackage() {
    if (!existsSync(app)) throw new Error(`app bundle not found: ${app}`);

    const node = join(app, "Contents", "MacOS", "lazygoal-node");
    const host = join(app, "Contents", "MacOS", "lazygoal-desktop");
    const sidecar = join(app, "Contents", "Resources", "sidecar");
    const required = [
        node,
        host,
        join(sidecar, "desktop-sidecar.mjs"),
        ...["database-worker.mjs","ledger.mjs","collaboration.mjs","conversation.mjs","codex/bin/codex","licenses/codex-LICENSE",
            "licenses/codex-NOTICE","licenses/a2a-LICENSE"].map(name=>join(sidecar,name))
    ];
    for(const name of ["worker-process-entry.mjs","delegation-worker.mjs","program-worker.cjs","prompting","assets/spec-prompt.md"]){
        if(existsSync(join(sidecar,name)))throw Error("Retired asset in bundle: "+name);
    }
    const missing = required.filter((file) => !existsSync(file));
    if (missing.length > 0) throw new Error(`app bundle is missing:\n${missing.join("\n")}`);
    process.stdout.write("ok - bundle layout contains the host, Node, sidecar entries and assets\n");

    await execFileAsync("codesign", ["--verify", "--deep", "--strict", app]);
    process.stdout.write("ok - the app bundle passes deep strict signature verification\n");

    const entitlements = await execFileAsync("codesign", ["-d", "--entitlements", ":-", node]);
    const entitlementsOutput = `${entitlements.stdout}\n${entitlements.stderr}`;
    if (!entitlementsOutput.includes("com.apple.security.cs.allow-jit")) {
        throw new Error("the bundled Node runtime is missing the allow-jit entitlement");
    }
    process.stdout.write("ok - the bundled Node runtime carries the allow-jit entitlement\n");

    const { stdout: version } = await execFileAsync(node, ["--version"], { encoding: "utf8" });
    if (version.trim() !== `v${NODE_VERSION}`) throw new Error(`unexpected bundled Node version: ${version.trim()}`);
    const { stdout: jit } = await execFileAsync(node, ["-e", "process.stdout.write(String(2 ** 10))"], { encoding: "utf8" });
    if (jit !== "1024") throw new Error("the bundled Node runtime could not execute JavaScript");
    process.stdout.write("ok - the bundled Node runtime executes JavaScript under the hardened runtime\n");

    const codex=join(sidecar,"codex/bin/codex");
    for(const file of [host,node,codex]){
        await execFileAsync("lipo",[file,"-verify_arch","arm64"]);
        await execFileAsync("codesign",["--verify","--strict",file]);
    }
    if(!(await execFileAsync(codex,["--version"])).stdout.includes("0.180.0"))throw Error("Unexpected Codex version");
    const tsx = join(repositoryRoot, "node_modules", ".bin", "tsx");
    if (!existsSync(tsx)) throw new Error("tsx is missing; run `npm install` at the repository root");
    await new Promise((resolveSmoke, rejectSmoke) => {
        const smoke = spawn(
            tsx,
            [join(repositoryRoot, "apps", "goal-server", "scripts", "smoke-sidecar.ts"), "--packaged-app", app],
            { stdio: "inherit" },
        );
        smoke.once("error", rejectSmoke);
        smoke.once("exit", (code, signal) => {
            if (signal !== null) rejectSmoke(new Error(`the packaged sidecar smoke was terminated by ${signal}`));
            else if (code !== 0) rejectSmoke(new Error(`the packaged sidecar smoke exited with code ${code}`));
            else resolveSmoke();
        });
    });

    process.stdout.write(`\nVerified ${app}\n`);
}

await verifyPackage();
await new Promise((resolve,reject)=>{
    const run=spawn(process.execPath,["--import","tsx","--test","apps/goal-server/test/supervision-product.test.ts"],{
        cwd:repositoryRoot,stdio:"inherit",env:{...process.env,LAZYGOAL_TEST_APP:app}});
    run.once("error",reject);
    run.once("exit",code=>code===0?resolve():reject(Error("Packaged supervision failed")));
});

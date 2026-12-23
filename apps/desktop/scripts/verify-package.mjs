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

/**
 * 校验打包后的 `.app` 是否可以直接运行。
 *
 * @remarks
 * 依次检查 bundle 布局、深度签名、Node 的 JIT entitlement 与实际执行能力、随包
 * `rg`，最后把 READY、鉴权、打开项目、脚本化 Goal、关闭与无残留进程这些行为检查
 * 交给 sidecar 冒烟的 `--packaged-app` 模式。检查只读，不修改 bundle。任一步失败
 * 即以非零状态退出。
 *
 * @example
 * ```sh
 * npm --prefix apps/desktop run verify-package
 * ```
 */
async function verifyPackage() {
    if (!existsSync(app)) throw new Error(`app bundle not found: ${app}`);

    const node = join(app, "Contents", "MacOS", "lazygoal-node");
    const host = join(app, "Contents", "MacOS", "lazygoal-desktop");
    const sidecar = join(app, "Contents", "Resources", "sidecar");
    const required = [
        node,
        host,
        join(sidecar, "desktop-sidecar.mjs"),
        join(sidecar, "worker-process-entry.mjs"),
        join(sidecar, "delegation-worker.mjs"),
        join(sidecar, "program-worker.cjs"),
        join(sidecar, "bin", "rg"),
        join(sidecar, "bin", "goal-file-metadata"),
        join(sidecar, "prompting", "profile@1.njk"),
        join(sidecar, "assets", "spec-prompt.md"),
    ];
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

    for (const name of ["rg", "goal-file-metadata"]) {
        await execFileAsync("codesign", ["--verify", "--strict", join(sidecar, "bin", name)]);
    }
    const { stdout: ripgrep } = await execFileAsync(join(sidecar, "bin", "rg"), ["--version"], { encoding: "utf8" });
    if (!ripgrep.startsWith("ripgrep ")) throw new Error("the bundled rg did not report its version");
    process.stdout.write("ok - the bundled rg is signed and runnable\n");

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

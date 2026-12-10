import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import { checkInstall } from "./check-install.mjs";

const executable = fileURLToPath(new URL("./check-install.mjs", import.meta.url));

async function put(root, file, contents) {
    const target = join(root, file);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, contents);
}

function manifest(dependencies, extra = {}) {
    return `${JSON.stringify({ name: "sample", dependencies, ...extra })}\n`;
}

function lockfile(entries) {
    const packages = {};
    for (const [name, version] of Object.entries(entries)) {
        packages[`node_modules/${name}`] = { version };
    }
    return `${JSON.stringify({ lockfileVersion: 3, packages })}\n`;
}

async function project(files) {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-install-"));
    for (const [file, contents] of Object.entries(files)) await put(root, file, contents);
    return root;
}

test("installed dependencies pass and the CLI reports the checked roots", async t => {
    const root = await project({
        "package.json": manifest({ alpha: "1.0.0" }),
        "package-lock.json": lockfile({ alpha: "1.0.0" }),
        "node_modules/alpha/package.json": '{"version":"1.0.0"}\n',
        "apps/board/package.json": manifest({ beta: "2.0.0" }),
        "apps/board/package-lock.json": lockfile({ beta: "2.0.0" }),
        "apps/board/node_modules/beta/package.json": '{"version":"2.0.0"}\n',
        // 无 package-lock.json 的 app 不独立安装，其依赖由上层解析，不应参与校验。
        "apps/shared/package.json": manifest({ gamma: "3.0.0" }),
    });
    t.after(() => rm(root, { recursive: true, force: true }));

    assert.deepEqual((await checkInstall(root)).errors, []);
    const result = spawnSync(process.execPath, [executable, root], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /2 个安装根，2 个声明依赖/);
});

test("a declared but uninstalled dependency fails with the install command", async t => {
    const root = await project({
        "package.json": manifest({}),
        "package-lock.json": lockfile({}),
        "apps/board/package.json": manifest({ dragger: "6.13.0" }),
        "apps/board/package-lock.json": lockfile({ dragger: "6.13.0" }),
    });
    t.after(() => rm(root, { recursive: true, force: true }));

    const { errors } = await checkInstall(root);
    assert.deepEqual(errors, [
        "apps/board 未安装依赖 dragger@6.13.0",
        "修复：npm --prefix apps/board install",
    ]);
    const result = spawnSync(process.execPath, [executable, root], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /apps\/board 未安装依赖 dragger@6\.13\.0/);
});

test("a pinned dependency installed at another version fails", async t => {
    const root = await project({
        "package.json": manifest({ pinned: "1.2.0" }),
        "package-lock.json": lockfile({ pinned: "1.2.0" }),
        "node_modules/pinned/package.json": '{"version":"1.1.0"}\n',
    });
    t.after(() => rm(root, { recursive: true, force: true }));

    const { errors } = await checkInstall(root);
    assert.deepEqual(errors, [
        ". pinned 声明 1.2.0，已安装 1.1.0",
        "修复：npm install",
    ]);
});

test("a stale lockfile is reported instead of the installed version", async t => {
    const root = await project({
        "package.json": manifest({ pinned: "1.3.0" }),
        "package-lock.json": lockfile({ pinned: "1.2.0" }),
        "node_modules/pinned/package.json": '{"version":"1.3.0"}\n',
    });
    t.after(() => rm(root, { recursive: true, force: true }));

    const { errors } = await checkInstall(root);
    assert.deepEqual(errors, [
        ". pinned 声明 1.3.0，package-lock.json 锁定 1.2.0",
        "修复：npm install",
    ]);
});

test("optional and ranged dependencies do not fail the check", async t => {
    const root = await project({
        // optional 依赖允许按平台缺席；范围声明只校验存在性，不复算具体版本。
        "package.json": manifest({ ranged: "^4.0.0" }, { optionalDependencies: { platform: "1.0.0" } }),
        "package-lock.json": lockfile({ ranged: "4.5.0", platform: "1.0.0" }),
        "node_modules/ranged/package.json": '{"version":"4.9.0"}\n',
    });
    t.after(() => rm(root, { recursive: true, force: true }));

    assert.deepEqual((await checkInstall(root)).errors, []);
});

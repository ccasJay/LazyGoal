import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const source = fileURLToPath(new URL("../packages/agent-execution/", import.meta.url));
const tsc = fileURLToPath(new URL("../node_modules/typescript/bin/tsc", import.meta.url));

// 只借仓库已安装的声明编译器，不给临时项目安装同仓源码或运行时依赖。
test("the execution package compiles, exports declarations and runs its public consumer outside the monorepo", async t => {
    const dir = await mkdtemp(join(tmpdir(), "standalone-agent-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    await Promise.all(["package.json", "tsconfig.json", "src", "test"].map(
        entry => cp(join(source, entry), join(dir, entry), { recursive: true })));
    const home = join(dir, "empty-home");
    await mkdir(home);
    for (const args of [[tsc, "-p", "tsconfig.json"], ["--test", "test/session.test.mjs"]]) {
        const run = spawnSync(process.execPath, args, {
            cwd: dir, env: { HOME: home, PATH: process.env.PATH }, encoding: "utf8", timeout: 60_000,
        });
        assert.equal(run.status, 0, run.error?.message ?? run.stdout + run.stderr);
    }
});

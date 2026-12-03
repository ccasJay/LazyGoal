import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import test from "node:test";

const ROOT = resolve(import.meta.dirname, "..");
const BIN_PATH = resolve(ROOT, "bin/lazygoal.cjs");

test("lazygoal CLI eval gaia 显式拒绝 --tui 选项并返回退出码 2", () => {
    const res = spawnSync(process.execPath, [BIN_PATH, "eval", "gaia", "--tui", "--manifest", "m.json"], {
        encoding: "utf8",
    });
    assert.equal(res.status, 2);
    assert.match(res.stderr, /--tui 交互模式已被移除/);
});

test("lazygoal CLI eval swebench 显式拒绝 --tui 选项并返回退出码 2", () => {
    const res = spawnSync(process.execPath, [BIN_PATH, "eval", "swebench", "--tui", "--manifest", "m.json"], {
        encoding: "utf8",
    });
    assert.equal(res.status, 2);
    assert.match(res.stderr, /--tui 交互模式已被移除/);
});

test("lazygoal CLI grade swebench 缺少参数返回退出码 2", () => {
    const res = spawnSync(process.execPath, [BIN_PATH, "grade", "swebench"], {
        encoding: "utf8",
    });
    assert.equal(res.status, 2);
});

test("lazygoal CLI 显式拒绝旧终端命令 -c / resume / inspect 并返回退出码 2", () => {
    for (const cmd of ["-c", "resume", "inspect"]) {
        const res = spawnSync(process.execPath, [BIN_PATH, cmd], {
            encoding: "utf8",
        });
        assert.equal(res.status, 2, `command ${cmd} should exit with code 2`);
        assert.match(res.stderr, /was removed.*lazygoal/);
    }
});

test("lazygoal CLI 默认入口列出可用命令且不启动 Web 服务", () => {
    const res = spawnSync(process.execPath, [BIN_PATH], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /Usage:/);
    assert.match(res.stdout, /lazygoal metrics refresh --scope <scope>/);
    assert.match(res.stdout, /lazygoal eval <suite> \[options\]/);
    assert.equal(res.stderr, "");
    assert.doesNotMatch(res.stdout, /https?:\/\//);
    assert.doesNotMatch(res.stdout, /Collecting|LazyGoal CLI .*service/i);
});

test("lazygoal CLI 将 web 子命令按未知命令处理且不启动 Web 服务", () => {
    const res = spawnSync(process.execPath, [BIN_PATH, "web"], { encoding: "utf8" });
    assert.equal(res.status, 2);
    assert.match(res.stderr, /Unknown command line arguments: web/);
    assert.equal(res.stdout, "");
});

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
    aggregateProgramWorkspaceDelta,
    captureWorkspaceBaseline,
    collectWorkspaceDelta,
    workspaceDeltaValidationError,
    WORKSPACE_DELTA_MAX_ENTRIES,
} from "../src/index";

const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

async function workspace(t: { after(fn: () => Promise<void>): void }): Promise<string> {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-workspace-delta-")));
    t.after(() => rm(root, { recursive: true, force: true }));
    return root;
}

function entryMap(delta: Awaited<ReturnType<typeof collectWorkspaceDelta>>) {
    return new Map(delta.entries.map((entry) => [entry.path, entry]));
}

test("基线到增量记录创建、修改、删除、重命名、生成物与二进制元数据且不保存正文", async t => {
    const root = await workspace(t);
    await mkdir(join(root, "dist"));
    await writeFile(join(root, "modify.txt"), "before body");
    await writeFile(join(root, "delete.txt"), "delete body");
    await writeFile(join(root, "rename-old.txt"), "rename body");
    const baseline = await captureWorkspaceBaseline(root);
    assert.equal(baseline.coverage, "complete");

    await writeFile(join(root, "new.txt"), "new body");
    await writeFile(join(root, "modify.txt"), "modified body");
    await rm(join(root, "delete.txt"));
    await rename(join(root, "rename-old.txt"), join(root, "rename-new.txt"));
    await writeFile(join(root, "binary.dat"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0xfe]));
    await writeFile(join(root, "dist", "out.js"), "built output");

    const delta = await collectWorkspaceDelta(baseline);
    assert.equal(delta.coverage, "complete");
    assert.equal(delta.attribution, "action");
    assert.equal(delta.scope, "action");
    assert.equal(delta.omitted, 0);
    const entries = entryMap(delta);
    assert.deepEqual(entries.get("new.txt"), {
        path: "new.txt", kind: "created", source: "metadata",
        content: { kind: "digest", before: null, after: sha("new body") },
    });
    assert.equal(entries.get("modify.txt")?.kind, "modified");
    assert.deepEqual(entries.get("modify.txt")?.content, {
        kind: "digest", after: sha("modified body"),
    });
    assert.equal(entries.get("delete.txt")?.kind, "deleted");
    assert.equal(entries.get("rename-new.txt")?.kind, "renamed");
    assert.equal(entries.get("rename-new.txt")?.previousPath, "rename-old.txt");
    assert.deepEqual(entries.get("rename-new.txt")?.content, {
        kind: "digest", after: sha("rename body"),
    });
    assert.deepEqual(entries.get("binary.dat"), {
        path: "binary.dat", kind: "created", source: "metadata",
        content: { kind: "unknown", reason: "binary" },
    });
    assert.equal(entries.get("dist/out.js")?.kind, "generated");
    assert.ok(delta.reasons.includes("binary-content"));
    const serialized = JSON.stringify(delta);
    for (const content of ["new body", "modified body", "delete body", "rename body", "built output"]) {
        assert.equal(serialized.includes(content), false, content);
    }
});

test("显式文件引用优先合并且不需要基线扫描", async () => {
    const exact = await collectWorkspaceDelta(undefined, {
        exactChanges: [
            { path: "created.txt", before: null, after: sha("a") },
            { path: "deleted.txt", before: sha("b"), after: null },
            { path: "modified.txt", before: sha("c1"), after: sha("c2") },
            { path: "same.txt", before: sha("s"), after: sha("s") },
            { path: "chain.txt", before: null, after: sha("step-1") },
            { path: "chain.txt", before: sha("step-1"), after: sha("step-2") },
            { path: "dist/generated.js", before: null, after: sha("g") },
        ],
    });
    assert.equal(exact.coverage, "complete");
    assert.equal(exact.attribution, "action");
    const entries = entryMap(exact);
    assert.equal(entries.get("created.txt")?.source, "tool");
    assert.equal(entries.get("created.txt")?.kind, "created");
    assert.equal(entries.get("deleted.txt")?.kind, "deleted");
    assert.equal(entries.get("modified.txt")?.kind, "modified");
    assert.equal(entries.has("same.txt"), false);
    assert.deepEqual(entries.get("chain.txt")?.content, {
        kind: "digest", before: null, after: sha("step-2"),
    });
    assert.equal(entries.get("dist/generated.js")?.kind, "generated");

    const unavailable = await collectWorkspaceDelta(undefined, { exactChanges: "unavailable" });
    assert.equal(unavailable.coverage, "unavailable");
    assert.equal(unavailable.attribution, "uncertain");
    assert.deepEqual(unavailable.entries, []);
    assert.deepEqual(unavailable.reasons, ["exact-ref-unavailable"]);

    const incomplete = await collectWorkspaceDelta(undefined, {
        exactChanges: [{ path: "kept.txt", before: null, after: sha("kept") }],
        exactChangesIncomplete: true,
    });
    assert.equal(incomplete.coverage, "partial");
    assert.equal(incomplete.attribution, "uncertain");
    assert.equal(incomplete.entries.length, 1);
    assert.ok(incomplete.reasons.includes("exact-ref-unavailable"));

    const empty = await collectWorkspaceDelta(undefined, { exactChanges: [] });
    assert.equal(empty.coverage, "complete");
    assert.deepEqual(empty.entries, []);
});

test("摘要读取受单文件、文件数与总量预算约束并显式标记未知", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "base.txt"), "base");
    const baseline = await captureWorkspaceBaseline(root);
    await writeFile(join(root, "big.txt"), "hello");
    const oversized = await collectWorkspaceDelta(baseline, { limits: { maxDigestBytesPerFile: 4 } });
    const big = oversized.entries.find((entry) => entry.path === "big.txt");
    assert.deepEqual(big?.content, { kind: "unknown", reason: "oversized" });
    assert.ok(oversized.reasons.includes("oversized-content"));
    assert.equal(oversized.coverage, "complete");
    assert.equal(oversized.attribution, "action");

    const root2 = await workspace(t);
    const baseline2 = await captureWorkspaceBaseline(root2);
    await writeFile(join(root2, "a.txt"), "hi");
    await writeFile(join(root2, "b.txt"), "hi");
    const limited = await collectWorkspaceDelta(baseline2, { limits: { maxDigestFiles: 1 } });
    assert.deepEqual(entryMap(limited).get("a.txt")?.content, {
        kind: "digest", before: null, after: sha("hi"),
    });
    assert.deepEqual(entryMap(limited).get("b.txt")?.content, {
        kind: "unknown", reason: "budget",
    });
    assert.ok(limited.reasons.includes("digest-budget"));

    const root3 = await workspace(t);
    const baseline3 = await captureWorkspaceBaseline(root3);
    await writeFile(join(root3, "a.txt"), "a");
    await writeFile(join(root3, "b.txt"), "b");
    await writeFile(join(root3, "c.txt"), "c");
    const bounded = await collectWorkspaceDelta(baseline3, { limits: { maxDeltaEntries: 1 } });
    assert.equal(bounded.entries.length, 1);
    assert.equal(bounded.omitted, 2);
    assert.equal(bounded.coverage, "partial");
    assert.equal(bounded.attribution, "uncertain");
    assert.ok(bounded.reasons.includes("entry-limit"));
});

test("受保护路径、排除目录与符号链接不进入正文或误导归属", async t => {
    const root = await workspace(t);
    await mkdir(join(root, ".git"));
    await writeFile(join(root, ".git", "HEAD"), "ref: main");
    await writeFile(join(root, ".env"), "SECRET=1");
    await mkdir(join(root, "node_modules"));
    await writeFile(join(root, "node_modules", "pkg.js"), "module.exports = 1");
    const baseline = await captureWorkspaceBaseline(root);
    assert.equal(baseline.coverage, "complete");

    await writeFile(join(root, ".git", "HEAD"), "ref: other");
    await writeFile(join(root, ".env"), "SECRET=2");
    const protectedDelta = await collectWorkspaceDelta(baseline);
    assert.equal(protectedDelta.coverage, "complete");
    assert.deepEqual(protectedDelta.entries, []);
    assert.equal(JSON.stringify(protectedDelta).includes(".env"), false);
    assert.equal(JSON.stringify(protectedDelta).includes(".git"), false);

    await writeFile(join(root, "node_modules", "added.js"), "new dependency");
    const excludedDelta = await collectWorkspaceDelta(baseline);
    assert.equal(excludedDelta.coverage, "partial");
    assert.equal(excludedDelta.attribution, "uncertain");
    assert.deepEqual(excludedDelta.entries, []);
    assert.ok(excludedDelta.reasons.includes("excluded-changed"));

    const root2 = await workspace(t);
    await writeFile(join(root2, "target.txt"), "target");
    const baseline2 = await captureWorkspaceBaseline(root2);
    await symlink(join(root2, "target.txt"), join(root2, "new-link"));
    const linkDelta = await collectWorkspaceDelta(baseline2);
    assert.equal(linkDelta.coverage, "partial");
    assert.equal(linkDelta.attribution, "uncertain");
    assert.deepEqual(linkDelta.entries.map((entry) => ({
        path: entry.path, kind: entry.kind, source: entry.source,
    })), [{ path: "new-link", kind: "uncertain", source: "metadata" }]);
    assert.ok(linkDelta.reasons.includes("unsupported-entry"));
    assert.equal(JSON.stringify(linkDelta).includes("target.txt"), false);
});

test("受控提示仅核对提示范围并拒绝越界或受保护路径", async t => {
    const root = await workspace(t);
    await mkdir(join(root, "src"));
    const hints = { paths: ["src"] };
    const baseline = await captureWorkspaceBaseline(root, { hints });
    await writeFile(join(root, "src", "inside.txt"), "inside");
    await writeFile(join(root, "outside.txt"), "outside");
    const delta = await collectWorkspaceDelta(baseline, { hints });
    assert.equal(delta.coverage, "complete");
    assert.deepEqual(delta.entries.map((entry) => ({
        path: entry.path, kind: entry.kind, source: entry.source,
    })), [{ path: "src/inside.txt", kind: "created", source: "hint" }]);

    const root2 = await workspace(t);
    const invalidHints = { paths: ["../outside.txt", "/etc/passwd", ".git/config", "src"] };
    const baseline2 = await captureWorkspaceBaseline(root2, { hints: invalidHints });
    await writeFile(join(root2, "file.txt"), "data");
    const fallback = await collectWorkspaceDelta(baseline2, { hints: invalidHints });
    assert.equal(fallback.coverage, "complete");
    assert.equal(entryMap(fallback).get("file.txt")?.kind, "created");
    assert.ok(fallback.reasons.includes("hint-rejected"));
    assert.equal(JSON.stringify(fallback).includes("passwd"), false);

    const root3 = await workspace(t);
    const allInvalid = await captureWorkspaceBaseline(root3, {
        hints: { paths: ["../outside", "/etc/passwd"] },
    });
    await writeFile(join(root3, "still-seen.txt"), "data");
    const scanned = await collectWorkspaceDelta(allInvalid, {
        hints: { paths: ["../outside", "/etc/passwd"] },
    });
    assert.equal(entryMap(scanned).get("still-seen.txt")?.kind, "created");
    assert.ok(scanned.reasons.includes("hint-rejected"));
});

test("Git 与普通根目录使用同一工作区观测且跳过 Git 元数据", async t => {
    for (const git of [false, true]) {
        const root = await workspace(t);
        if (git) {
            await mkdir(join(root, ".git"));
            await writeFile(join(root, ".git", "index"), "git-index");
        }
        await writeFile(join(root, "keep.txt"), "before");
        const baseline = await captureWorkspaceBaseline(root);
        await writeFile(join(root, "created.txt"), "created");
        if (git) await writeFile(join(root, ".git", "index"), "changed-index");
        const delta = await collectWorkspaceDelta(baseline);
        assert.equal(delta.coverage, "complete", String(git));
        assert.equal(delta.attribution, "action", String(git));
        assert.deepEqual(delta.entries.map((entry) => entry.path), ["created.txt"]);
    }
});

test("扫描数量、深度、时间预算不足时返回部分或不可用而非伪造无变更", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "a.txt"), "a");
    await writeFile(join(root, "b.txt"), "b");
    await writeFile(join(root, "c.txt"), "c");
    const baselineLimited = await captureWorkspaceBaseline(root, { limits: { maxScanEntries: 2 } });
    assert.equal(baselineLimited.coverage, "partial");
    assert.ok(baselineLimited.reasons.includes("scan-entry-limit"));
    const unavailable = await collectWorkspaceDelta(baselineLimited, {
        limits: { maxScanEntries: 2 },
    });
    assert.equal(unavailable.coverage, "unavailable");
    assert.equal(unavailable.attribution, "uncertain");
    assert.deepEqual(unavailable.entries, []);
    assert.ok(unavailable.reasons.includes("baseline-incomplete"));

    const baseline = await captureWorkspaceBaseline(root);
    await writeFile(join(root, "d.txt"), "d");
    await writeFile(join(root, "e.txt"), "e");
    const afterLimited = await collectWorkspaceDelta(baseline, { limits: { maxScanEntries: 2 } });
    assert.equal(afterLimited.coverage, "partial");
    assert.equal(afterLimited.attribution, "uncertain");
    assert.deepEqual(afterLimited.entries, []);
    assert.ok(afterLimited.reasons.includes("scan-entry-limit"));

    const timed = await captureWorkspaceBaseline(root, { limits: { maxScanDurationMs: 0 } });
    assert.notEqual(timed.coverage, "complete");
    assert.ok(timed.reasons.includes("scan-time-limit"));

    await mkdir(join(root, "deep"));
    await writeFile(join(root, "deep", "f.txt"), "f");
    const deepBaseline = await captureWorkspaceBaseline(root, { limits: { maxScanDepth: 0 } });
    assert.equal(deepBaseline.coverage, "partial");
    assert.ok(deepBaseline.reasons.includes("scan-depth-limit"));
});

test("根目录替换、并发写入竞争与取消均不抛出或错误归属", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "keep.txt"), "keep");
    const baseline = await captureWorkspaceBaseline(root);
    await rename(root, `${root}-old`);
    await mkdir(root);
    await writeFile(join(root, "new.txt"), "new");
    t.after(() => rm(`${root}-old`, { recursive: true, force: true }));
    const replaced = await collectWorkspaceDelta(baseline);
    assert.equal(replaced.coverage, "unavailable");
    assert.equal(replaced.attribution, "uncertain");
    assert.deepEqual(replaced.entries, []);
    assert.ok(replaced.reasons.includes("root-changed"));

    const root2 = await workspace(t);
    for (let index = 0; index < 800; index += 1) {
        await writeFile(join(root2, `file-${index}.txt`), "x");
    }
    const baseline2 = await captureWorkspaceBaseline(root2);
    const racedWrite = new Promise<void>((resolve) => {
        setTimeout(() => {
            void writeFile(join(root2, "race.txt"), "race").then(() => resolve(), () => resolve());
        }, 5);
    });
    const raced = await collectWorkspaceDelta(baseline2);
    await racedWrite;
    assert.equal(raced.coverage, "partial");
    assert.equal(raced.attribution, "uncertain");
    assert.deepEqual(raced.entries, []);
    assert.ok(raced.reasons.includes("scan-changed"));

    const aborted = new AbortController();
    aborted.abort();
    const abortedBaseline = await captureWorkspaceBaseline(root2, { signal: aborted.signal });
    assert.equal(abortedBaseline.coverage, "unavailable");
    assert.ok(abortedBaseline.reasons.includes("aborted"));
    const abortedDelta = await collectWorkspaceDelta(abortedBaseline);
    assert.equal(abortedDelta.coverage, "unavailable");
    assert.ok(abortedDelta.reasons.includes("aborted"));
});

test("并发、后台、程序与聚合归属显式区分，不重复归属单动作", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "base.txt"), "base");
    const baseline = await captureWorkspaceBaseline(root);
    await writeFile(join(root, "changed.txt"), "changed");
    const concurrent = await collectWorkspaceDelta(baseline, { concurrentActivity: true });
    assert.equal(concurrent.coverage, "complete");
    assert.equal(concurrent.attribution, "batch");
    assert.equal(concurrent.scope, "batch");
    assert.ok(concurrent.reasons.includes("concurrent-activity"));

    const background = await collectWorkspaceDelta(baseline, { backgroundActivity: true });
    assert.equal(background.attribution, "batch");
    assert.equal(background.scope, "batch");
    assert.ok(background.reasons.includes("background-activity"));

    const program = await collectWorkspaceDelta(baseline, { program: true });
    assert.equal(program.attribution, "batch");
    assert.equal(program.scope, "program");
    assert.ok(program.reasons.includes("program-scope"));

    const unavailable = await collectWorkspaceDelta(undefined, { exactChanges: "unavailable" });
    const aggregate = aggregateProgramWorkspaceDelta([program, unavailable]);
    assert.equal(aggregate.coverage, "partial");
    assert.equal(aggregate.attribution, "aggregate");
    assert.equal(aggregate.scope, "program");
    assert.equal(aggregate.entries.length, 1);
    assert.equal(aggregate.entries[0]?.path, "changed.txt");
    assert.ok(aggregate.reasons.includes("exact-ref-unavailable"));
    const emptyAggregate = aggregateProgramWorkspaceDelta([]);
    assert.equal(emptyAggregate.coverage, "complete");
    assert.equal(emptyAggregate.attribution, "aggregate");
    assert.equal(emptyAggregate.scope, "program");
    assert.deepEqual(emptyAggregate.entries, []);
});

test("增量协议校验拒绝未知字段、越界条目、非法路径与原因", async () => {
    const valid = await collectWorkspaceDelta(undefined, { exactChanges: [] });
    assert.equal(workspaceDeltaValidationError(valid), undefined);
    assert.notEqual(workspaceDeltaValidationError({ ...valid, extra: true }), undefined);
    assert.notEqual(workspaceDeltaValidationError({
        ...valid,
        entries: Array.from({ length: WORKSPACE_DELTA_MAX_ENTRIES + 1 }, (_, index) => ({
            path: `f-${index}.txt`, kind: "created", source: "tool",
        })),
    }), undefined);
    assert.notEqual(workspaceDeltaValidationError({
        ...valid,
        entries: [{ path: "../escape.txt", kind: "created", source: "tool" }],
    }), undefined);
    assert.notEqual(workspaceDeltaValidationError({ ...valid, reasons: ["unknown-reason"] }), undefined);
    assert.notEqual(workspaceDeltaValidationError({
        ...valid,
        entries: [{ path: "a.txt", kind: "created", source: "tool", content: { kind: "unknown", reason: "huge" } }],
    }), undefined);
    assert.notEqual(workspaceDeltaValidationError({ ...valid, coverage: "maybe" }), undefined);
    assert.notEqual(workspaceDeltaValidationError({
        ...valid,
        entries: [{ path: "a.txt", kind: "renamed", source: "tool", content: { kind: "digest", after: "bad" } }],
    }), undefined);
});

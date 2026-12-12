import assert from "node:assert/strict";
import { link, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import type { JsonValue } from "../../contracts/src/index";
import { ExecutionAbortedError } from "../../execution-control/src/index";
import { createToolRegistration } from "../../tool-core/src/index";
import { createDefaultToolRegistrations, SearchCodeTool, SEARCH_CODE_TOOL_ID, type SearchCodeOutput } from "../src/index";

async function fixture(t: TestContext) {
    const home = await realpath(await mkdtemp(join(tmpdir(), "lg-search-code-")));
    t.after(() => rm(home, { recursive: true, force: true }));
    const root = join(home, ".lazygoal", "projects", "test", "worktrees", "goal");
    await mkdir(root, { recursive: true });
    const write = async (path: string, content: string | Uint8Array) => {
        const file = join(root, path);
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, content);
    };
    const tool = createDefaultToolRegistrations(root, { additionalRoots: [home] })
        .find(({ definition }) => definition.id === SEARCH_CODE_TOOL_ID)!;
    const run = async (args: JsonValue) => {
        const prepared = tool.prepare(args);
        assert.equal(prepared.ok, true, JSON.stringify(prepared));
        return prepared.execute("search-test", { goalId: "goal", runId: "run" });
    };
    const search = async (args: JsonValue) => {
        const observation = await run(args);
        assert.equal(observation.kind, "success", JSON.stringify(observation));
        return observation.output as SearchCodeOutput;
    };
    return { home, root, write, run, search, tool };
}

test("registered source search finds literal text and line numbers only in the active worktree", async t => {
    const { home, root, write, search } = await fixture(t);
    const query = "value[A].local";
    await write("src/a.ts", "one\r\nexport const x = 'value[A].local';\r\n");
    await write("docs/nested.md", "value[A].local\n");
    await write("src/c.ts", "valueA.local\n");
    await write("src/value[A].local.ts", "name only\n");
    await writeFile(join(home, "main.ts"), "value[A].local\n");
    await write(".git", "gitdir: value[A].local\n");

    assert.deepEqual((await search({ query })).matches, [
        { path: "docs/nested.md", line: 1, text: query },
        { path: "src/a.ts", line: 2, text: "export const x = 'value[A].local';" },
    ]);
    assert.deepEqual((await search({ query, path: "src" })).matches.map(hit => hit.path), ["src/a.ts"]);
    assert.deepEqual((await search({ query: query.toUpperCase() })).matches, []);
    assert.equal(await readFile(join(root, "src/a.ts"), "utf8"), "one\r\nexport const x = 'value[A].local';\r\n");
});

test("scoped search does not return protected paths, links, binary or private-key data", async t => {
    const { home, root, write, search, run, tool } = await fixture(t);
    const query = "fixture_value";
    await write("src/visible.ts", query);
    for (const path of [
        ".env", "src/.ENV.LOCAL", "auth.json", "src/credentials.json", "keys.pem", ".ssh/settings.ts",
        ".lazygoal/persisted.ts", "src/.git/config.ts", "node_modules/dependency.ts",
        ".worktrees/another.ts", "src/BUILD/bundle.js", "src/generated/output.ts",
    ]) {
        await write(path, query + "\nignored fixture");
    }
    const keyHeader = "-----BEGIN " + "PRIVATE KEY-----";
    await write("src/ordinary-name.ts", keyHeader + "\n" + query);
    await write("src/binary.ts", Buffer.from(query + "\0"));
    await write("src/invalid-utf8.ts", Buffer.concat([Buffer.from(query), Buffer.from([0xff])]));
    await mkdir(join(home, "neighbor"));
    await writeFile(join(home, "neighbor", "external.ts"), query);
    await symlink(join(home, "neighbor"), join(root, "src", "linked-dir"));
    await symlink(join(root, "src", "credentials.json"), join(root, "src", "linked-file.ts"));
    await link(join(home, "neighbor", "external.ts"), join(root, "src", "hard-file.ts"));

    const result = await search({ query, include: "**/*" });
    assert.deepEqual(result.matches.map(hit => hit.path), ["src/visible.ts"]);
    assert.equal(result.truncated, true);
    assert.deepEqual(result.partialReasons, ["entry_unavailable"]);
    assert.equal(result.oversizedFiles, 0);
    assert.doesNotMatch(JSON.stringify(result), /hard-file|linked-file|credentials|ordinary-name|external\.ts/);
    for (const path of [
        home, "../", "src/../docs", "https://example.invalid/repo", "/src", "src\\docs",
        ".lazygoal", "src/.git", "src/BUILD", "node_modules", "src/generated",
    ]) {
        assert.equal(tool.prepare({ query, path }).ok, false, path);
    }
    const linked = await run({ query, path: "src/linked-dir" });
    assert.equal(linked.kind === "failure" && linked.code, "SEARCH_PATH_ACCESS_DENIED");
    for (const args of [{ query: "" }, { query: " \t" }, { query: "one\nnext" }, { query: "汉".repeat(100) }, { query, maxResults: 101 }]) {
        assert.equal(tool.prepare(args).ok, false, JSON.stringify(args));
    }
});

test("an empty search distinguishes a complete miss from files over the per-file limit", async t => {
    const { root, write, run } = await fixture(t);
    const path = "src/large.ts";
    const query = "class Example";
    const atLimit = ("x".repeat(511) + "\n").repeat(512);
    await write(path, atLimit);
    await write("src/.hidden.ts", atLimit + query);
    const complete = await run({ query, path: "src" });
    assert.equal(complete.kind, "success");
    assert.deepEqual(complete.output, { matches: [], scannedEntries: 2, scannedFiles: 1, truncated: false });
    assert.match(complete.summary ?? "", /no matches/i);

    await write(path, atLimit + query);
    const partial = await run({ query, path: "src" });
    assert.equal(partial.kind, "success");
    assert.deepEqual(partial.output, {
        matches: [], scannedEntries: 2, scannedFiles: 1, truncated: true,
        partialReasons: ["file_too_large"], oversizedFiles: 1,
    });
    assert.match(partial.summary ?? "", /256 KiB/);
    assert.match(partial.summary ?? "", /line range/);
    assert.doesNotMatch(JSON.stringify(partial), /large\.ts|hidden\.ts|class Example/);

    const reader = createDefaultToolRegistrations(root).find(({ definition }) => definition.id === "read_file")!;
    const prepared = reader.prepare({ path, startLine: 513, endLine: 513 });
    assert.equal(prepared.ok, true);
    const read = await prepared.execute("read-test", { goalId: "goal", runId: "run" });
    assert.equal(read.kind, "success");
    assert.equal((read.output as { text: string }).text, query);
});

test("bounds results and declares oversized and result-limited scans partial", async t => {
    const { write, search } = await fixture(t);
    await write("a.ts", "X".repeat(300 * 1024) + "needle");
    await write("b.ts", "needle\n".repeat(3));
    const limited = await search({ query: "needle", maxResults: 2 });
    assert.deepEqual(limited.matches.map(hit => hit.line), [1, 2]);
    assert.equal(limited.truncated, true);
    assert.equal(limited.scannedFiles, 2);
    assert.deepEqual(limited.partialReasons, ["file_too_large", "result_limit"]);
    assert.equal(limited.oversizedFiles, 1);
    await write("a2.ts", "X".repeat(300 * 1024));
    await write("c.ts", ("prefix.".repeat(100) + "marker" + "suffix.".repeat(100) + "\n").repeat(100));
    const result = await search({ query: "marker", maxResults: 100 });
    assert.ok(result.matches.length > 0 && result.matches.length < 100);
    assert.ok(result.matches.every(hit => hit.text.startsWith("…") && hit.text.endsWith("…") && hit.text.includes("marker")));
    assert.ok(Buffer.byteLength(JSON.stringify(result)) < 8400);
    assert.equal(result.truncated, true);
    assert.deepEqual(result.partialReasons, ["file_too_large", "result_byte_limit"]);
    assert.equal(result.oversizedFiles, 2);
});

test("file-count limit returns a partial result even when there are no matches", async t => {
    const { write, search } = await fixture(t);
    for (let index = 0; index < 1401; index += 1) await write(`source/${index}.ts`, "");
    // 这里独立验证文件数上限；耗时上限另有确定性测试。
    t.mock.method(performance, "now", () => 0);
    const result = await search({ query: "not_present" });
    assert.equal(result.scannedFiles, 1400);
    assert.equal(result.scannedEntries, 1402);
    assert.equal(result.truncated, true);
    assert.deepEqual(result.partialReasons, ["file_limit"]);
    assert.deepEqual(result.matches, []);
});

test("elapsed budget is explicit and caller cancellation is not a successful observation", async t => {
    const { root, write, search } = await fixture(t);
    await write("tiny.ts", "needle");
    let checks = 0;
    const clock = t.mock.method(performance, "now", () => checks++ === 0 ? 0 : 5001);
    try {
        const result = await search({ query: "needle" });
        assert.equal(result.truncated, true);
        assert.deepEqual(result.partialReasons, ["time_limit"]);
        assert.deepEqual(result.matches, []);
    } finally {
        clock.mock.restore();
    }
    await assert.rejects(
        new SearchCodeTool(root).execute(
            { actionId: "cancel", input: { query: "needle" } },
            { signal: AbortSignal.abort() },
        ),
        ExecutionAbortedError,
    );
});

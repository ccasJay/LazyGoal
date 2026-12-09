import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import fs, { link, lstat, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { GoalFileError, listGoalDirectory, readGoalText } from "../src/goal-file-reader";
import { createBrowserGoalFiles } from "../src/browser-goal-files";
import type { BrowserGoalDirectoryPage } from "../../web-contracts/src/index";

async function fixture(run: (root: string) => Promise<void>) {
    const home = await realpath(await mkdtemp(join(tmpdir(), "lg-files-")));
    try { await run(home); } finally { await rm(home, { recursive: true, force: true }); }
}

test("file reads use the no-symlink flag for their platform without combining it with another", t => fixture(async root => {
    await writeFile(join(root, "note"), "local synthetic text");
    const { dev, ino } = await lstat(root, { bigint: true });
    const host = process.platform;
    const noFollowAny = 0x20000000;
    const flagsUsed: number[] = [];
    const open = fs.open;
    const mock = t.mock.method(fs, "open", (...args: Parameters<typeof fs.open>) => {
        const [path, flags, mode] = args;
        if (typeof flags !== "number") return open(...args);
        flagsUsed.push(flags);
        // Linux can exercise the Darwin branch, but only the native kernel interprets its own flags.
        if (host === "linux" && process.platform === "darwin") {
            return open(path, (flags & ~noFollowAny) | constants.O_NOFOLLOW, mode);
        }
        return open(...args);
    });
    syncBuiltinESMExports();
    try {
        for (const platform of host === "linux" ? ["linux", "darwin"] : ["darwin"]) {
            Object.defineProperty(process, "platform", { value: platform });
            flagsUsed.length = 0;
            assert.equal(await readGoalText({ path: root, dev, ino }, "note"), "local synthetic text");
            const flags = constants.O_RDONLY | constants.O_NONBLOCK | (platform === "darwin" ? noFollowAny : constants.O_NOFOLLOW);
            assert.deepEqual(flagsUsed, [flags | constants.O_DIRECTORY, flags], platform);
        }
    } finally {
        Object.defineProperty(process, "platform", { value: host });
        mock.mock.restore();
        syncBuiltinESMExports();
    }
}));

test("directory pages contain only direct children and reject stale and foreign cursors", async () => fixture(async root => {
    const folder = join(root, "a");
    await mkdir(folder);
    await mkdir(join(folder, "empty"));
    await Promise.all(Array.from({ length: 201 }, (_, index) => writeFile(join(root, `file-${String(index).padStart(3, "0")}`), "")));
    const { routes } = createBrowserGoalFiles(async () => ({ ok: true, root }));
    const get = (id: string, p: string, cursor?: string) => routes.request("/goals/" + id + "/files/directory?" +
        new URLSearchParams({ path: p, limit: "200", ...(cursor === undefined ? {} : { cursor }) }));
    const page = await (await get("a", "")).json() as BrowserGoalDirectoryPage;
    assert.equal(page.entries.length, 200); assert.deepEqual(page.entries[0], { name: "a", path: "a", kind: "directory" });
    assert.ok(!JSON.stringify(page).includes("empty")); assert.ok(page.nextCursor);
    const last = await (await get("a", "", page.nextCursor)).json() as BrowserGoalDirectoryPage;
    assert.deepEqual(last.entries.map(entry => entry.name), ["file-199", "file-200"]); assert.equal(last.nextCursor, undefined);
    assert.deepEqual((await (await get("a", "a/empty")).json() as BrowserGoalDirectoryPage).entries, []);
    assert.equal((await get("a", "a", page.nextCursor)).status, 409);
    assert.equal((await get("b", "", page.nextCursor)).status, 409);
    await writeFile(join(root, "added"), "");
    assert.deepEqual(await (await get("a", "", page.nextCursor)).json(), { error: "directory_cursor_stale" });
    for (const query of ["limit=201", "limit=0", "limit=1&limit=2", "path=a&path=b"]) {
        assert.equal((await routes.request("/goals/a/files/directory?" + query)).status, 400);
    }
}));

test("text responses enforce type, strict UTF-8, size, protected names and regular file boundaries", async () => fixture(async root => {
    const { routes } = createBrowserGoalFiles(async () => ({ ok: true, root }));
    const base = "/goals/a/files/", get = (path: string) => routes.request(base + "text?" + new URLSearchParams({ path }));
    const secretNames = [".git", ".lazygoal", ".ssh", ".aws", ".env", ".env.production", ".npmrc", "credentials.json", "id_ed25519", "demo.key"];
    await Promise.all(secretNames.map(name => writeFile(join(root, name), "synthetic")));
    await mkdir(join(root, "folder"));
    await writeFile(join(root, "empty"), "");
    await writeFile(join(root, "limit"), Buffer.alloc(256 * 1024, 65));
    await writeFile(join(root, "large"), Buffer.alloc(256 * 1024 + 1, 65));
    await writeFile(join(root, "binary"), Buffer.from([0, 1, 2]));
    await writeFile(join(root, "bad-utf8"), Buffer.from([0xC3, 0x28]));
    await writeFile(join(root, "diagram.pdf"), "%PDF-1.4");
    await writeFile(join(root, "literal.html"), "<script>not executed</script>\n");
    await symlink(join(root, "literal.html"), join(root, "linked"));
    await symlink(join(root, "folder"), join(root, "linked-directory"));
    await link(join(root, "demo.key"), join(root, "other-name"));
    const listing = await (await routes.request(base + "directory")).json() as BrowserGoalDirectoryPage;
    for (const name of [...secretNames, "other-name", "linked", "linked-directory"]) {
        assert.ok(!listing.entries.some(entry => entry.name === name), name);
        assert.deepEqual(await (await get(name)).json(), { error: "file_access_denied" });
    }
    const expected = new Map([["missing", 404], ["../x", 400], ["/absolute", 400], ["C:\\file", 400], ["folder", 415],
        ["bad-utf8", 415], ["binary", 415], ["diagram.pdf", 415], ["large", 413]]);
    for (const [name, status] of expected) assert.equal((await get(name)).status, status, name);
    const bytes = await readFile(join(root, "literal.html")), checksum = createHash("sha256").update(bytes).digest("hex");
    assert.deepEqual(await (await get("empty")).json(), { path: "empty", text: "" });
    assert.equal((await get("limit")).status, 200);
    const html = await get("literal.html");
    assert.match(html.headers.get("content-type")!, /application\/json/);
    assert.deepEqual(await html.json(), { path: "literal.html", text: bytes.toString() });
    assert.equal(createHash("sha256").update(await readFile(join(root, "literal.html"))).digest("hex"), checksum);
}));

test("the file owner rechecks permission before releasing an otherwise successful response", async () => fixture(async root => {
    await writeFile(join(root, "note"), "local synthetic text");
    let checks = 0;
    const files = createBrowserGoalFiles(async () => ++checks === 1 ? { ok: true, root } : { ok: false, error: "goal_root_unmounted" });
    const response = await files.routes.request("/goals/a/files/text?path=note");
    assert.equal(response.status, 403); assert.deepEqual(await response.json(), { error: "goal_root_unmounted" });
    assert.equal(response.headers.get("cache-control"), "no-store"); assert.equal(checks, 2);
}));

test("opening a file or listing a directory requires the exact root node approved by its owner", async () => fixture(async root => {
    const first = join(root, "first"), second = join(root, "second");
    await Promise.all([mkdir(first), mkdir(second)]);
    await writeFile(join(second, "note"), "independent fixture");
    const approved = await lstat(first, { bigint: true });
    const mismatched = { path: second, dev: approved.dev, ino: approved.ino };
    for (const read of [() => readGoalText(mismatched, "note"), () => listGoalDirectory(mismatched, "")]) {
        await assert.rejects(read, (error: unknown) => error instanceof GoalFileError
            && error.code === "goal_root_unmounted" && error.status === 403);
    }
}));

import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { constants } from "node:fs";
import fs, { chmod, link, lstat, mkdir, mkdtemp, readFile, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { GoalFileError, listGoalDirectory, readGoalText } from "../src/goal-file-reader";
import { createBrowserGoalFiles } from "../src/browser-goal-files";
import { atomicWriteJson } from "../../storage/src/json-file-write";
import type { BrowserGoalDirectoryPage, BrowserGoalFileInvalidation } from "../../web-contracts/src/index";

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

test("Goal change hints cover repeated atomic replacements without publishing raw paths", { timeout: 8000 }, () => fixture(async home => {
    const root = join(home, "project");
    const data = join(home, "data");
    await mkdir(join(root, "sub"), { recursive: true });
    await mkdir(data);
    await writeFile(join(root, "sub", "note.txt"), "one");
    let allowed = true;
    const { routes } = createBrowserGoalFiles(async () => allowed ? { ok: true, root } : { ok: false, error: "goal_root_unmounted" }, {
        resolveDataDirectory: async () => data,
        writeAtomic: async () => { throw new Error("A read-only subscription must not write."); },
    });
    const path = "/goals/a/files/changes?";
    const request = (params: URLSearchParams) => routes.request(path + params);
    for (const [directory, code] of [["../project", 400], [root, 400], [".git", 403]] as const) {
        assert.equal((await request(new URLSearchParams({ directory }))).status, code);
    }
    const response = await request(new URLSearchParams([["directory", ""], ["directory", "sub"], ["file", "sub/note.txt"]]));
    assert.equal(response.status, 200);
    const reader = response.body!.getReader();
    const hint = async () => {
        const { value, done } = await reader.read();
        assert.equal(done, false);
        const data = new TextDecoder().decode(value);
        assert.match(data, /event: invalidate/u);
        assert.ok(!data.includes(root));
        const change: BrowserGoalFileInvalidation = JSON.parse(data.split("\n").find(line => line.startsWith("data: "))!.slice(6));
        return { ...change, directories: [...change.directories].sort() };
    };
    try {
        assert.deepEqual(await hint(), { directories: ["", "sub"], file: true });
        for (const text of ["two", "three"]) {
            await writeFile(join(root, "sub", "replace.tmp"), text);
            await rename(join(root, "sub", "replace.tmp"), join(root, "sub", "note.txt"));
            const change = await hint();
            // 已订阅的根目录通知也可能与子目录变化合并，事件不承诺目录顺序。
            assert.deepEqual(change, { directories: change.directories.includes("") ? ["", "sub"] : ["sub"], file: true });
            const current = await routes.request("/goals/a/files/text?path=sub%2Fnote.txt");
            assert.equal(current.status, 200);
            assert.deepEqual(await current.json(), { path: "sub/note.txt", text });
        }
        allowed = false;
        await writeFile(join(root, "create.txt"), "");
        assert.equal((await reader.read()).done, true);
    } finally {
        await reader.cancel();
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

function recoveryStorage(dataDirectory: string) {
    return { resolveDataDirectory: async () => {
        await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
        return dataDirectory;
    }, writeAtomic: (path: string, value: unknown) => atomicWriteJson({
        path, value, durable: true, indent: undefined, trailingNewline: false,
    }) };
}

test("Desktop preflights current files without replacing them and still checks permissions on save", async () => fixture(async home => {
    const root = join(home, "project");
    await mkdir(root);
    const { routes } = createBrowserGoalFiles(async () => ({ ok: true, root }), recoveryStorage(join(home, "private")));
    for (const path of ["question-report.md", "package.json"]) {
        const file = join(root, path);
        const url = "/goals/demo/files/editor?path=" + path;
        await writeFile(file, "original");
        const before = await lstat(file);
        const opened = await routes.request(url);
        assert.equal(opened.status, 200);
        const { version } = await opened.json() as { version: string };
        assert.equal((await lstat(file)).ino, before.ino);
        await chmod(file, 0o400);
        assert.equal((await routes.request(url)).status, 403);
        const save = await routes.request(url, { method: "PUT", body: JSON.stringify({ version, text: "edited" }) });
        assert.equal(save.status, 403);
        assert.equal(await readFile(file, "utf8"), "original");
        assert.equal((await routes.request("/goals/demo/files/text?path=" + path)).status, 200);
    }
}));

test("macOS metadata prevents an editor grant and is preserved if added after opening", {
    skip: process.platform !== "darwin",
}, async () => fixture(async home => {
    const root = join(home, "project");
    await mkdir(root);
    const { routes } = createBrowserGoalFiles(async () => ({ ok: true, root }), recoveryStorage(join(home, "private")));
    for (const path of ["question-report.md", "package.json"]) {
        const file = join(root, path);
        const url = "/goals/demo/files/editor?path=" + path;
        await writeFile(file, "original");
        const opened = await routes.request(url);
        assert.equal(opened.status, 200);
        const { version } = await opened.json() as { version: string };
        const attr = "com.lazygoal.fixture";
        execFileSync("/usr/bin/xattr", ["-w", attr, "preserve", file]);
        const restricted = await routes.request(url);
        assert.equal(restricted.status, 415);
        assert.deepEqual(await restricted.json(), { error: "file_metadata_unsupported" });
        const save = await routes.request(url, { method: "PUT", body: JSON.stringify({ version, text: "edited" }) });
        assert.ok([409, 415].includes(save.status));
        assert.equal(await readFile(file, "utf8"), "original");
        assert.equal(execFileSync("/usr/bin/xattr", ["-p", attr, file], { encoding: "utf8" }).trim(), "preserve");
        assert.equal((await routes.request("/goals/demo/files/text?path=" + path)).status, 200);
    }
}));

test("Desktop editor saves one exact version, preserves mode and exposes only the previous successful version", async () => fixture(async home => {
    const root = join(home, "project"), storage = join(home, "private");
    await mkdir(root);
    const target = join(root, "fix.txt");
    await writeFile(target, "old\r\n", { mode: 0o640 });
    const { routes } = createBrowserGoalFiles(async () => ({ ok: true, root }), recoveryStorage(storage));
    const path = "/goals/demo/files/editor?path=fix.txt";
    const get = () => routes.request(path);
    const put = (version: string, text: string) => routes.request(path, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ version, text }),
    });
    const start = await get();
    assert.equal(start.status, 200);
    assert.equal(start.headers.get("cache-control"), "no-store");
    const before = await start.json() as { version: string; text: string; hasPrevious: boolean };
    assert.equal(before.text, "old\r\n");
    assert.equal(before.hasPrevious, false);
    const attempts = await Promise.all([put(before.version, "first\r\n"), put(before.version, "second\r\n")]);
    assert.deepEqual(attempts.map(response => response.status).sort(), [200, 409]);
    const saved = await attempts.find(response => response.status === 200)!.json() as typeof before;
    assert.notEqual(saved.version, before.version);
    assert.equal(saved.hasPrevious, true);
    assert.equal(await readFile(target, "utf8"), saved.text);
    assert.equal((await lstat(target)).mode & 0o777, 0o640);
    const previous = () => routes.request("/goals/demo/files/previous?path=fix.txt");
    assert.deepEqual(await (await previous()).json(), { path: "fix.txt", text: before.text });
    await writeFile(target, "updated by another editor\r\n");
    const conflict = await put(saved.version, "would overwrite\r\n");
    assert.equal(conflict.status, 409);
    assert.deepEqual(await conflict.json(), { error: "file_version_changed" });
    assert.equal(await readFile(target, "utf8"), "updated by another editor\r\n");
    assert.deepEqual(await (await previous()).json(), { path: "fix.txt", text: before.text });
    const latest = await (await get()).json() as typeof before;
    assert.equal((await put(latest.version, before.text)).status, 200);
    assert.equal(await readFile(target, "utf8"), before.text);
    assert.deepEqual(await (await previous()).json(), { path: "fix.txt", text: "updated by another editor\r\n" });
}));

test("Desktop editor never creates files or writes unsafe, stale, withdrawn or different Goal sources", async () => fixture(async home => {
    const root = join(home, "project"), storage = join(home, "private");
    await mkdir(root);
    const target = join(root, "note.txt");
    await writeFile(target, "original");
    await writeFile(join(root, ".env"), "synthetic");
    await writeFile(join(root, "readonly.txt"), "read only", { mode: 0o400 });
    await writeFile(join(root, "mixed.txt"), "a\r\nb\n");
    await writeFile(join(home, "unrelated"), "synthetic outside the scope");
    await symlink(join(home, "unrelated"), join(root, "link.txt"));
    let allowed = true;
    const { routes } = createBrowserGoalFiles(async () => allowed ? { ok: true, root } : { ok: false, error: "goal_root_unmounted" }, recoveryStorage(storage));
    const editor = (name: string, goal = "a") => `/goals/${goal}/files/editor?${new URLSearchParams({ path: name })}`;
    const response = await (await routes.request(editor("note.txt"))).json() as { version: string };
    const command = { version: response.version, text: "edited" };
    const put = (name: string, value: unknown = command, goal = "a") => routes.request(editor(name, goal), {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value),
    });
    const denials = [[".env", 403], ["link.txt", 403], ["../unrelated", 400], ["missing.txt", 404], ["readonly.txt", 403], ["mixed.txt", 415], [".lazygoal-file-recovery/value", 403]] as const;
    for (const [name, status] of denials) assert.equal((await put(name)).status, status, name);
    assert.equal((await put("note.txt", command, "b")).status, 409);
    assert.equal((await put("note.txt", { ...command, force: true })).status, 400);
    assert.equal((await put("note.txt", { ...command, text: "a\r\nb\n" })).status, 415);
    assert.equal((await put("note.txt", { ...command, text: "雨".repeat(100_000) })).status, 413);
    assert.equal((await put("note.txt", { ...command, text: "\ud800" })).status, 415);
    assert.equal((await createBrowserGoalFiles(async () => ({ ok: true, root })).routes.request(editor("note.txt"))).status, 404);
    allowed = false;
    assert.equal((await put("note.txt")).status, 403);
    assert.equal(await readFile(target, "utf8"), "original");
    assert.equal(await readFile(join(home, "unrelated"), "utf8"), "synthetic outside the scope");
}));


test("Desktop save rechecks the exact mounted root immediately before dispatch", async () => fixture(async home => {
    const root = join(home, "project"), archive = join(home, "old-project");
    await mkdir(root);
    await writeFile(join(root, "note.txt"), "original root contents");
    let writes = false;
    let checks = 0;
    const { routes } = createBrowserGoalFiles(async () => writes && ++checks >= 3
        ? { ok: false, error: "goal_root_unmounted" } : { ok: true, root }, recoveryStorage(join(home, "private")));
    const path = "/goals/a/files/editor?path=note.txt";
    const edit = await (await routes.request(path)).json() as { version: string };
    const request = () => routes.request(path, { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: edit.version, text: "external location must remain unchanged" }) });
    writes = true;
    assert.equal((await request()).status, 403);
    assert.equal(checks, 3);
    assert.equal(await readFile(join(root, "note.txt"), "utf8"), "original root contents");
    writes = false;
    await rename(root, archive);
    await mkdir(root);
    await writeFile(join(root, "note.txt"), "replacement root contents");
    assert.equal((await request()).status, 409);
    assert.equal(await readFile(join(root, "note.txt"), "utf8"), "replacement root contents");
    assert.equal(await readFile(join(archive, "note.txt"), "utf8"), "original root contents");
}));

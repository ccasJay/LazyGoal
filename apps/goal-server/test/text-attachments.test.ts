import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { architectureContextBinding, createBrowserGoalRoutes, resolveGoalFileScope,
    scanArchitectureEvidence } from "../../../packages/browser/src/index";
import { encodeArchitectureCitation } from "../../../packages/web-contracts/src/index";
import { resolveTextAttachments, textAttachmentsDigest } from "../src/text-attachments";

const hash = (text: string) => createHash("sha256").update(text).digest("hex");

test("Desktop resolves a project attachment only in its Goal and freezes the confirmed revision", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "lg-attachment-scope-"));
    const project = await realpath(temporary);
    try {
        const scoped = join(project, "scoped");
        await mkdir(scoped);
        await writeFile(join(scoped, "code.ts"), "const VERSION = 1;");
        await writeFile(join(project, "outside.ts"), "const OUTSIDE = 1;");
        await symlink(join(project, "outside.ts"), join(scoped, "link.ts"));
        const workspace = {
            goalId: "one",
            resolveRoot: async (goalId: string) => goalId === "one"
                ? { ok: true as const, root: scoped }
                : { ok: false as const, error: "goal_not_found" as const },
        };
        const reference = { kind: "workspace-file", path: "code.ts", digest: hash("const VERSION = 1;") } as const;
        const selection = { kind: "selection", path: "code.ts", name: "code.ts", startLine: 1, endLine: 1, text: "unsaved draft" } as const;
        const frozen = await resolveTextAttachments([reference, selection], workspace);
        assert.deepEqual(frozen, { ok: true, attachments: [
            { name: "code.ts", text: "const VERSION = 1;" },
            { name: "code.ts:1–1 (editor selection)", text: "unsaved draft" },
        ] });
        assert.deepEqual(await resolveTextAttachments([reference], { ...workspace, goalId: "two" }),
            { ok: false, error: "ATTACHMENT_UNAVAILABLE" });
        assert.deepEqual(await resolveTextAttachments([{ ...reference, path: "link.ts" }], workspace),
            { ok: false, error: "ATTACHMENT_INVALID" });
        assert.deepEqual(await resolveTextAttachments([{ ...reference, path: "../outside.ts" }], workspace),
            { ok: false, error: "ATTACHMENT_INVALID" });
        await writeFile(join(scoped, "code.ts"), "const VERSION = 2;");
        assert.deepEqual(await resolveTextAttachments([reference], workspace), { ok: false, error: "ATTACHMENT_STALE" });
        assert.ok(frozen.ok && frozen.attachments?.[0]?.text === "const VERSION = 1;");
    } finally { await rm(project, { recursive: true, force: true }); }
});

test("the control command routes plain text attachments but rejects unknown attachment data", async () => {
    const route = createBrowserGoalRoutes({} as Parameters<typeof createBrowserGoalRoutes>[0]);
    const create = { kind: "create_session", goalId: "one", inputId: "start", intentId: "start", intent: "Inspect" };
    const upload = { kind: "upload", name: "one.txt", text: "recognizable UTF-8 文本" } as const;
    const post = (attachment: unknown) => route.request("/api/control", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...create, textAttachments: [attachment] }),
    });
    assert.equal((await post(upload)).status, 503); // 通过 wire 校验，只缺测试未提供的 Session。
    assert.equal((await post({ ...upload, absolutePath: "/fixture/file" })).status, 400);
    assert.equal((await post({ ...upload, kind: "image" })).status, 400);
    assert.equal((await post({ kind: "workspace-file", path: "one.txt", digest: "bad digest" })).status, 400);
    assert.equal(textAttachmentsDigest([upload]), textAttachmentsDigest([{ text: upload.text, name: upload.name, kind: "upload" }]));
    assert.notEqual(textAttachmentsDigest([upload]), textAttachmentsDigest([{ ...upload, text: "changed text" }]));
    assert.deepEqual(await resolveTextAttachments([{ ...upload, text: "字".repeat(11000) }]),
        { ok: false, error: "ATTACHMENT_TOO_LARGE" });
});

test("architecture evidence is target-bounded and binds a Goal, project, root, sources and active rules", async t => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lg-architecture-attachments-")));
    t.after(() => rm(root, { recursive: true, force: true }));
    const workspace = { projectDataDirectory: join(root, "project-one"), goalId: "one",
        resolveRoot: async () => ({ ok: true as const, root }) };
    const scan = async () => {
        const scope = await resolveGoalFileScope(workspace.resolveRoot, workspace.goalId);
        return scanArchitectureEvidence({ root: scope.root, binding: architectureContextBinding(workspace.projectDataDirectory, scope.scope) });
    };
    const a = "packages/a/src";
    const b = "packages/b/src";
    await mkdir(join(root, a), { recursive: true });
    await mkdir(join(root, b), { recursive: true });
    const rules = (allowed: string[]) => writeFile(join(root, "architecture-rules.json"),
        JSON.stringify({ schemaVersion: 1, packageDependencies: { a: allowed } }));
    await rules(["b"]);
    await writeFile(join(root, b, "index.ts"), "export const SECRET_FROM_SOURCE = 1;");
    for (let n = 0; n < 30; n++) await writeFile(join(root, a, `file-${n}.ts`),
        'import { SECRET_FROM_SOURCE } from "../../b/src/index"; export const value = SECRET_FROM_SOURCE;');
    const before = await scan();
    assert.ok(before.contextRevision);
    const make = (from: string, to: string) => ({ kind: "architecture" as const, reference: encodeArchitectureCitation({
        revision: before.contextRevision!, scope: "packages", target: { kind: "edge", from, to },
    }) });
    const item = make("packages/a", "packages/b");
    const accepted = await resolveTextAttachments([item], workspace);
    assert.ok(accepted.ok && accepted.attachments);
    assert.equal(accepted.attachments[0]?.architectureReference, item.reference);
    const text = accepted.attachments[0]!.text;
    const data = JSON.parse(text);
    assert.equal(data.count, 30);
    assert.equal(data.evidence.length, 12);
    assert.equal(data.omitted, 18);
    assert.equal(data.violations, 0);
    assert.doesNotMatch(text, /SECRET_FROM_SOURCE|architecture-attachments/);
    assert.deepEqual(await resolveTextAttachments([item], { ...workspace, projectDataDirectory: join(root, "project-two") }),
        { ok: false, error: "ATTACHMENT_STALE" });
    assert.deepEqual(await resolveTextAttachments([item], { ...workspace, goalId: "two" }),
        { ok: false, error: "ATTACHMENT_STALE" });
    assert.deepEqual(await resolveTextAttachments([item]), { ok: false, error: "ATTACHMENT_UNAVAILABLE" });
    assert.deepEqual(await resolveTextAttachments([make("packages/b", "packages/a")], workspace),
        { ok: false, error: "ATTACHMENT_UNAVAILABLE" });
    assert.deepEqual(await resolveTextAttachments([make("../outside", "packages/a")], workspace),
        { ok: false, error: "ATTACHMENT_INVALID" });
    await rules([]);
    const after = await scan();
    assert.notEqual(before.sourceRevision, after.sourceRevision, "rule-only changes must prompt a Desktop refresh");
    assert.notEqual(before.contextRevision, after.contextRevision);
    assert.deepEqual(await resolveTextAttachments([item], workspace), { ok: false, error: "ATTACHMENT_STALE" });
    const refreshed = await resolveTextAttachments([{ ...item, reference: encodeArchitectureCitation({
        revision: after.contextRevision!, scope: "packages", target: { kind: "edge", from: "packages/a", to: "packages/b" },
    }) }], workspace);
    assert.ok(refreshed.ok && refreshed.attachments);
    assert.equal(JSON.parse(refreshed.attachments[0]!.text).violations, 30);
    assert.equal(JSON.parse(accepted.attachments[0]!.text).violations, 0, "accepted snapshot is not rewritten");
    await rules(["b"]);
    await writeFile(join(root, b, "index.ts"), "export const SECRET_FROM_SOURCE = 2;");
    assert.deepEqual(await resolveTextAttachments([item], workspace), { ok: false, error: "ATTACHMENT_STALE" });
});

test("an empty graph cannot cite a nonexistent node", async t => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lg-architecture-empty-")));
    t.after(() => rm(root, { recursive: true, force: true }));
    const workspace = { goalId: "empty", projectDataDirectory: join(root, "data"),
        resolveRoot: async () => ({ ok: true as const, root }) };
    const scope = await resolveGoalFileScope(workspace.resolveRoot, workspace.goalId);
    const graph = await scanArchitectureEvidence({ root: scope.root, binding: architectureContextBinding(workspace.projectDataDirectory, scope.scope) });
    assert.equal(graph.files.length, 0);
    assert.deepEqual(await resolveTextAttachments([{ kind: "architecture", reference: encodeArchitectureCitation({
        revision: graph.contextRevision!, scope: null, target: { kind: "node", id: "phantom" },
    }) }], workspace), { ok: false, error: "ATTACHMENT_UNAVAILABLE" });
});

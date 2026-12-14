import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBrowserGoalRoutes } from "../../../packages/browser/src/index";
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

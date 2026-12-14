import assert from "node:assert/strict";
import { test } from "node:test";
import { createFollowUpDrafts } from "../src/follow-up-drafts";
import { addAttachments, importTextFiles, type DraftAttachment } from "../src/text-attachments";

function file(text: string, name = "sample.txt"): DraftAttachment {
  return { input: { kind: "upload", name, text }, preview: text };
}

test("导入只读取小型 UTF-8 文本，多选失败不返回部分正文", async () => {
  const local = new File(["检查\n"], "example.ts");
  assert.deepEqual(await importTextFiles([local]), [file("检查\n", "example.ts")]);
  const broken = new File([new Uint8Array([0xff])], "binary.txt");
  await assert.rejects(importTextFiles([local, broken]), /UTF-8/);
  await assert.rejects(importTextFiles([new File(["x".repeat(32769)], "large.txt")]), /32 KiB/);
  await assert.rejects(importTextFiles(Array(5).fill(local)), /four/);
});

test("引用按预览实际 UTF-8 字节计入总额；超限、二进制与密钥不加入草稿", () => {
  const reference: DraftAttachment = {
    input: { kind: "workspace-file", path: "src/example.ts", digest: "a".repeat(64) },
    preview: "测".repeat(10922),
  };
  assert.equal(addAttachments([reference], [file("ab")]).length, 2);
  assert.throws(() => addAttachments([reference], [file("试")]), /32 KiB/);
  assert.throws(() => addAttachments(Array(4).fill(file("a")), [file("b")]), /four/);
  for (const invalid of [file("\u0000x"), file("pdf", "doc.pdf"), file("   "), file("x", ".env.local"), file("-----BEGIN " + "PRIVATE KEY-----")]) {
    assert.throws(() => addAttachments([], [invalid]));
  }
});

test("项目与 Goal 的附件独立；清空文字、修改技能、收到迟来的成功回执不吞掉新输入", () => {
  const drafts = createFollowUpDrafts();
  const first = [file("one")];
  drafts.attach("a", "g1", first);
  assert.equal(drafts.read("b", "g1"), undefined);
  assert.equal(drafts.read("a", "g2"), undefined);
  drafts.update("a", "g1", "task");
  drafts.update("a", "g1", "");
  drafts.selectSkill("a", "g1", null);
  drafts.selectSkill("a", "g1", undefined);
  assert.equal(drafts.read("a", "g1")?.attachments, first);
  drafts.update("a", "g1", "send this");
  const sent = drafts.read("a", "g1");
  drafts.update("a", "g1", "new message");
  drafts.clearSubmitted("a", "g1", sent);
  assert.equal(drafts.read("a", "g1")?.text, "new message");
  assert.equal(drafts.read("a", "g1")?.attachments?.length, 0);
  const next = [file("one")];
  drafts.attach("a", "g1", next);
  drafts.clearSubmitted("a", "g1", sent);
  assert.equal(drafts.read("a", "g1")?.attachments, next);
  drafts.clearSubmitted("a", "g1", drafts.read("a", "g1"));
  assert.equal(drafts.read("a", "g1"), undefined);
  drafts.attach("a", "g2", first);
  drafts.discard("a", "g2");
  assert.equal(drafts.read("a", "g2"), undefined);
});

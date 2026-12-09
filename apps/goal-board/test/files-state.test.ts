import assert from "node:assert/strict";
import test from "node:test";
import { currentRelativePath, fileLayoutForWidth, sourceLineNumber } from "../src/files/files-state";

test("文件分栏只按可用内容宽度变化", () => {
  assert.deepEqual([390, 699, 700, 1049, 1050, 1440].map(fileLayoutForWidth),
    ["narrow", "narrow", "medium", "medium", "wide", "wide"]);
});

test("当前文件入口不把同名目录或根外历史路径当作当前文件", () => {
  assert.equal(currentRelativePath("/project/src/a.ts", "/project"), "src/a.ts");
  for (const path of ["/project-other/src/a.ts", "../a.ts", "src/../a.ts", "a\\b", "x\0y"])
    assert.equal(currentRelativePath(path, "/project"), undefined);
});

test("历史末尾换行不增加一行记录编号，当前文件的编辑器行号仍完整", () => {
  const lines = Array.from({ length: 14 }, (_, i) => i + 1);
  assert.deepEqual(lines.map(n => sourceLineNumber(n, 12, 24)),
    [...Array.from({ length: 13 }, (_, i) => String(12 + i)), ""]);
  assert.equal(sourceLineNumber(14, 1), "14");
});

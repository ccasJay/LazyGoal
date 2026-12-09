import assert from "node:assert/strict";
import test from "node:test";
import { currentRelativePath, fileLayoutForWidth } from "../src/files/files-state";

test("文件分栏只按可用内容宽度变化", () => {
  assert.deepEqual([390, 699, 700, 1049, 1050, 1440].map(fileLayoutForWidth),
    ["narrow", "narrow", "medium", "medium", "wide", "wide"]);
});

test("当前文件入口不把同名目录或根外历史路径当作当前文件", () => {
  assert.equal(currentRelativePath("/project/src/a.ts", "/project"), "src/a.ts");
  for (const path of ["/project-other/src/a.ts", "../a.ts", "src/../a.ts", "a\\b", "x\0y"])
    assert.equal(currentRelativePath(path, "/project"), undefined);
});

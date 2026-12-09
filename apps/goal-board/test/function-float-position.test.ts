import assert from "node:assert/strict";
import test from "node:test";
import { clampFunctionWindow } from "../src/archviewer/function-float-position";

test("窄窗拖至边缘或缩小时，标题与关闭按钮都保持可见", () => {
  const viewport = { width: 390, height: 660 };
  assert.deepEqual(clampFunctionWindow({ x: -600, y: 1000 }, 374, 450, viewport), { x: 8, y: 202 });
  assert.deepEqual(clampFunctionWindow({ x: 500, y: -80 }, 360, 500, viewport), { x: 22, y: 8 });
});

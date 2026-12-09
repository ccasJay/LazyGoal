import assert from "node:assert/strict";
import { test } from "node:test";
import { canDockGoalInformation, clampGoalInformationWidth, DEFAULT_GOAL_INFORMATION } from "../src/goal-information-layout";

test("只有充足的会话内容面积才并排显示 Goal 信息", () => {
  assert.equal(canDockGoalInformation(1200, 780, true), true);
  assert.equal(canDockGoalInformation(980, 500, true), true);
  assert.equal(canDockGoalInformation(979, 780, true), false);
  assert.equal(canDockGoalInformation(1200, 499, true), false);
  assert.equal(canDockGoalInformation(390, 650, true), false);
  assert.equal(canDockGoalInformation(1200, 780, false), false);
});

test("栏宽适配临时窗口，优先保留 680 像素给会话", () => {
  assert.deepEqual(DEFAULT_GOAL_INFORMATION, { open: false, width: 344 });
  assert.equal(clampGoalInformationWidth(432, 1010), 330);
  assert.equal(clampGoalInformationWidth(432, 1200), 432);
  assert.equal(clampGoalInformationWidth(600, 1400), 460);
  assert.equal(clampGoalInformationWidth(20, 980), 300);
});

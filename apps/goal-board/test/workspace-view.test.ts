import assert from "node:assert/strict";
import { test } from "node:test";

import { resolveWorkspaceView, viewAfterGoalSelected } from "../src/workspace-view";

test("会话与架构都可用时保留用户请求的视图", () => {
  assert.equal(resolveWorkspaceView("project", { conversation: true, architecture: true }), "project");
  assert.equal(resolveWorkspaceView("conversation", { conversation: true, architecture: true }), "conversation");
  assert.equal(resolveWorkspaceView("architecture", { conversation: true, architecture: true }), "architecture");
});

test("没有选中 Goal 时架构视图回到项目概览", () => {
  assert.equal(resolveWorkspaceView("architecture", { conversation: true, architecture: false }), "project");
});

test("草稿关闭后会话视图回到项目概览", () => {
  assert.equal(resolveWorkspaceView("conversation", { conversation: false, architecture: false }), "project");
});

test("从架构选择另一个 Goal 仍停留在架构视图", () => {
  assert.equal(viewAfterGoalSelected("architecture"), "architecture");
});

test("从项目概览或会话选择 Goal 进入会话", () => {
  assert.equal(viewAfterGoalSelected("project"), "conversation");
  assert.equal(viewAfterGoalSelected("conversation"), "conversation");
});

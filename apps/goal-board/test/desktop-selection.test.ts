import assert from "node:assert/strict";
import { test } from "node:test";

import { discardProjectIntent, requestProjectIntent, takeProjectIntent } from "../src/desktop-selection";
import { describeProjectState, projectName } from "../src/desktop-project-presentation";
import type { DesktopRegisteredProject } from "../src/desktop-projects";

test("takeProjectIntent 只把意图交给记录时的项目并消费一次", () => {
  assert.equal(takeProjectIntent("ws-1"), null);

  requestProjectIntent("ws-1", { kind: "draft" });
  assert.deepEqual(takeProjectIntent("ws-1"), { kind: "draft" });
  assert.equal(takeProjectIntent("ws-1"), null);
});

test("takeProjectIntent 只有目标项目匹配时才消费意图", () => {
  requestProjectIntent("ws-1", { kind: "goal", goalId: "goal-1" });

  assert.equal(takeProjectIntent("ws-2"), null);
  assert.deepEqual(takeProjectIntent("ws-1"), { kind: "goal", goalId: "goal-1" });
  assert.equal(takeProjectIntent("ws-1"), null);
});

test("discardProjectIntent 在界面切到其他项目时丢弃遗留意图", () => {
  requestProjectIntent("ws-1", { kind: "draft" });
  discardProjectIntent("ws-1");
  assert.deepEqual(takeProjectIntent("ws-1"), { kind: "draft" });

  requestProjectIntent("ws-1", { kind: "draft" });
  discardProjectIntent("ws-2");
  assert.equal(takeProjectIntent("ws-1"), null);
});

test("describeProjectState 只报告阻塞打开的原因", () => {
  const base: DesktopRegisteredProject = { workspaceId: "ws-1", workspaceRoot: "/workspace/a", state: "closed" };
  assert.equal(describeProjectState(base), undefined);
  assert.equal(describeProjectState({ ...base, state: "opened" }), undefined);
  assert.match(
    describeProjectState({ ...base, state: "unavailable", error: "directory_missing" }) ?? "",
    /directory is missing/,
  );
  assert.match(
    describeProjectState({
      ...base,
      state: "failed",
      error: "project_goal_unreadable",
      diagnosis: { goalId: "goal-1", category: "invalid_snapshot" },
    }) ?? "",
    /goal-1.*invalid_snapshot/,
  );
});

test("projectName 使用路径末段作为项目名", () => {
  assert.equal(projectName("/workspace/project"), "project");
  assert.equal(projectName("/"), "/");
});

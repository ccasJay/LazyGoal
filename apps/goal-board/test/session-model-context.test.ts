import assert from "node:assert/strict";
import { test } from "node:test";
import { effortIdentity, type SessionModelContext } from "../src/hooks/useSessionModel";

const context: SessionModelContext = {
  provider: "default",
  connectionName: "primary",
  modelId: "model-1",
  reasoningEfforts: ["high"],
};

test("推理偏好身份区分草稿、Goal、Run、模型与连接", () => {
  assert.equal(
    effortIdentity(false, "goal-1", "run-1", context),
    effortIdentity(false, "goal-1", "run-1", { ...context }),
  );
  assert.notEqual(
    effortIdentity(false, "goal-1", "run-1", context),
    effortIdentity(false, "goal-2", "run-1", context),
  );
  assert.notEqual(
    effortIdentity(false, "goal-1", "run-1", context),
    effortIdentity(false, "goal-1", "run-2", context),
  );
  assert.notEqual(
    effortIdentity(false, "goal-1", "run-1", context),
    effortIdentity(false, "goal-1", "run-1", { ...context, modelId: "model-2" }),
  );
  assert.notEqual(
    effortIdentity(false, "goal-1", "run-1", context),
    effortIdentity(false, "goal-1", "run-1", { ...context, connectionName: "secondary" }),
  );
  assert.notEqual(
    effortIdentity(false, "goal-1", "run-1", context),
    effortIdentity(true, "goal-1", "run-1", context),
  );
});

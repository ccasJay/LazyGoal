import assert from "node:assert/strict";
import { test } from "node:test";
import type { BrowserModelCatalog } from "../../../packages/web-contracts/src/index";
import { effortIdentity, selectCurrentModelName, type SessionModelContext } from "../src/hooks/useSessionModel";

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

test("当前模型文案区分加载中、不可用与已加载目录", () => {
  const catalog: BrowserModelCatalog = {
    provider: "openai",
    name: "primary",
    currentModelId: "gpt-4o",
    models: [{
      id: "gpt-4o",
      displayName: "GPT-4o",
      availabilitySource: "live",
      metadataSource: "live",
      selectable: true,
    }],
  };

  assert.equal(selectCurrentModelName(null, null), "Loading model…");
  assert.equal(selectCurrentModelName(null, "Request failed"), "Current model unavailable");
  assert.equal(selectCurrentModelName(catalog, null), "GPT-4o");
  assert.equal(selectCurrentModelName(catalog, "Refresh failed"), "GPT-4o");
  assert.equal(selectCurrentModelName({ ...catalog, currentModelId: "custom-id", models: [] }, null), "custom-id");
});

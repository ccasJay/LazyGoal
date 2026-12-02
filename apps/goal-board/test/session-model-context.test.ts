import assert from "node:assert/strict";
import { test } from "node:test";
import type { BrowserModelCatalog } from "../../../packages/web-contracts/src/index";
import {
  effortIdentity,
  reconcileEffortPreference,
  resolveRetainedDisplay,
  selectCurrentModelName,
  type SessionModelContext,
} from "../src/hooks/useSessionModel";

const context: SessionModelContext = {
  provider: "default",
  connectionName: "primary",
  modelId: "model-1",
  reasoningEfforts: ["low", "medium", "high"],
};

test("推理偏好身份在同一 Goal 跨 Run 时保持不变，切 Goal、模型、连接或草稿时区分", () => {
  assert.equal(
    effortIdentity(false, "goal-1", context),
    effortIdentity(false, "goal-1", { ...context }),
  );
  assert.notEqual(
    effortIdentity(false, "goal-1", context),
    effortIdentity(false, "goal-2", context),
  );
  assert.notEqual(
    effortIdentity(false, "goal-1", context),
    effortIdentity(false, "goal-1", { ...context, modelId: "model-2" }),
  );
  assert.notEqual(
    effortIdentity(false, "goal-1", context),
    effortIdentity(false, "goal-1", { ...context, connectionName: "secondary" }),
  );
  assert.notEqual(
    effortIdentity(false, "goal-1", context),
    effortIdentity(true, "goal-1", context),
  );
});

test("重新发送消息、目录短暂重载或草稿创建 Goal 时保留已选思考强度，切 Goal 或模型时重置", () => {
  const goal1Key = effortIdentity(false, "goal-1", context);
  const saved = { key: goal1Key, modelKey: effortIdentity(false, undefined, context), value: "high" as const };

  // 同一 Goal 内目录短暂缺失（刷新过渡）时保留原选择
  const loadingContext: SessionModelContext = {
    provider: undefined,
    connectionName: undefined,
    modelId: undefined,
    reasoningEfforts: [],
  };
  const duringRefresh = reconcileEffortPreference(saved, {
    wasDraft: false,
    draftSessionOpen: false,
    goalId: "goal-1",
    context: loadingContext,
  });
  assert.deepEqual(duringRefresh, saved);

  // 目录恢复后仍匹配同一 Goal 身份
  const afterRefresh = reconcileEffortPreference(duringRefresh, {
    wasDraft: false,
    draftSessionOpen: false,
    goalId: "goal-1",
    context,
  });
  assert.deepEqual(afterRefresh, saved);

  // 草稿选定后发送首条消息进入新创建的 Goal（模型不变），继承已选思考强度
  const draftKey = effortIdentity(true, undefined, context);
  const draftSaved = { key: draftKey, modelKey: effortIdentity(false, undefined, context), value: "high" as const };
  const afterCreate = reconcileEffortPreference(draftSaved, {
    wasDraft: true,
    draftSessionOpen: false,
    goalId: "goal-created",
    context,
  });
  assert.equal(afterCreate?.key, effortIdentity(false, "goal-created", context));
  assert.equal(afterCreate?.value, "high");

  // 切换到另一个 Goal 时重置
  const switchedGoal = reconcileEffortPreference(saved, {
    wasDraft: false,
    draftSessionOpen: false,
    goalId: "goal-2",
    context,
  });
  assert.equal(switchedGoal, undefined);

  // 切换到另一个模型时重置
  const switchedModel = reconcileEffortPreference(saved, {
    wasDraft: false,
    draftSessionOpen: false,
    goalId: "goal-1",
    context: { ...context, modelId: "model-2" },
  });
  assert.equal(switchedModel, undefined);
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
  assert.equal(selectCurrentModelName(null, "Model catalog unavailable", "bound-model"), "bound-model");
  assert.equal(selectCurrentModelName(catalog, null, "bound-model"), "bound-model");
  assert.equal(selectCurrentModelName(catalog, "Refresh failed", "gpt-4o"), "GPT-4o");
});

test("新建 Goal 运行初期和同 Goal 切 Run 刷新期间保留模型标签与目录", () => {
  const draftCatalog: BrowserModelCatalog = {
    provider: "openai-compatible",
    name: "default",
    currentModelId: "deepseek-v4-1-flash-1017",
    models: [{
      id: "deepseek-v4-1-flash-1017",
      displayName: "deepseek-v4-1-flash-1017",
      availabilitySource: "live",
      metadataSource: "live",
      selectable: true,
      reasoningEfforts: ["low", "medium", "high"],
    }],
  };
  const draftDisplay = { label: "deepseek-v4-1-flash-1017", catalog: draftCatalog };

  // 从草稿刚创建进入新 Goal 且目录尚在加载时，继承草稿模型显示
  const inherited = resolveRetainedDisplay(null, draftDisplay, {
    goalId: "goal-new",
    running: true,
    wasDraft: true,
    catalog: null,
  });
  assert.deepEqual(inherited, { goalId: "goal-new", ...draftDisplay });

  // 同一 Goal 运行中切 Run 目录暂缺时继续保留原显示
  const kept = resolveRetainedDisplay(inherited, null, {
    goalId: "goal-new",
    running: true,
    wasDraft: false,
    catalog: null,
  });
  assert.deepEqual(kept, inherited);

  // 切换到其他 Goal 且非草稿创建时不复用旧 Goal 模型
  const otherGoal = resolveRetainedDisplay(inherited, draftDisplay, {
    goalId: "goal-other",
    running: true,
    wasDraft: false,
    catalog: null,
  });
  assert.equal(otherGoal, null);

  // 新建 Goal 刚切换过来尚未进入 running、目录仍在加载时继续保留同 Goal 模型，避免 Loading model… 闪烁
  const loadingTransition = resolveRetainedDisplay(inherited, null, {
    goalId: "goal-new",
    running: false,
    wasDraft: false,
    catalog: null,
    loading: true,
  });
  assert.deepEqual(loadingTransition, inherited);

  // 非运行态目录读取失败（非 loading）时不掩盖错误
  const failedNonRunning = resolveRetainedDisplay(inherited, null, {
    goalId: "goal-new",
    running: false,
    wasDraft: false,
    catalog: null,
    loading: false,
  });
  assert.equal(failedNonRunning, null);
});

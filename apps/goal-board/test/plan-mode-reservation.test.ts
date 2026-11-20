import assert from "node:assert/strict";
import { test } from "node:test";

import type { BrowserControlIntentCommand } from "../../../packages/web-contracts/src/index";
import {
  PLAN_MODE_STORAGE_KEY,
  hasUnsettledPlanModeIntent,
  readStoredPlanModeIntents,
  rememberPlanModeIntent,
  restorePlanModeIntents,
  syncPlanModeIntents,
  type PlanModeIntent,
} from "../src/control/plan-mode";
import { beginControlIntent, createControlState, selectControlGoal } from "../src/control/reducer";
import type { ControlIntentState } from "../src/control/types";

class MemoryStorage implements Storage {
  private readonly items = new Map<string, string>();

  get length(): number {
    return this.items.size;
  }

  clear(): void {
    this.items.clear();
  }

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.items.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
}

const first: PlanModeIntent = { kind: "plan_mode", intentId: "intent-1", goalId: "goal-1", runId: "run-1" };
const second: PlanModeIntent = { kind: "plan_mode", intentId: "intent-2", goalId: "goal-2", runId: "run-2" };

function entry(intent: BrowserControlIntentCommand, phase: ControlIntentState["phase"]): ControlIntentState {
  return { intent, phase };
}

test("同标签页记录保留冻结预约，同一身份不重复追加", () => {
  const storage = new MemoryStorage();
  rememberPlanModeIntent(first, storage);
  rememberPlanModeIntent(second, storage);
  rememberPlanModeIntent(first, storage);

  assert.deepEqual(readStoredPlanModeIntents(storage), [first, second]);
});

test("无效内容与不可读记录按无预约处理", () => {
  const storage = new MemoryStorage();
  assert.deepEqual(readStoredPlanModeIntents(storage), []);

  storage.setItem(PLAN_MODE_STORAGE_KEY, "{not json");
  assert.deepEqual(readStoredPlanModeIntents(storage), []);

  storage.setItem(PLAN_MODE_STORAGE_KEY, JSON.stringify([
    { kind: "plan_mode", intentId: "", goalId: "goal-1", runId: "run-1" },
    { kind: "plan_mode", intentId: "intent-1", goalId: "goal-1" },
    { kind: "session_input", intentId: "intent-2", goalId: "goal-1" },
    first,
  ]));
  assert.deepEqual(readStoredPlanModeIntents(storage), [first]);
});

test("存储不可用时记录失败会抛出，调用方不得继续提交", () => {
  const storage = new MemoryStorage();
  storage.setItem = () => {
    throw new Error("quota exceeded");
  };
  assert.throws(() => rememberPlanModeIntent(first, storage), /quota exceeded/);
  assert.deepEqual(readStoredPlanModeIntents(undefined), []);
});

test("记录镜像只保留尚未结算的预约", () => {
  const storage = new MemoryStorage();
  rememberPlanModeIntent(first, storage);

  syncPlanModeIntents([
    entry(first, "pending"),
    entry(second, "rejected"),
  ], storage);
  assert.deepEqual(readStoredPlanModeIntents(storage), [first]);

  syncPlanModeIntents([entry(first, "applied")], storage);
  assert.equal(storage.getItem(PLAN_MODE_STORAGE_KEY), null);
});

test("门禁只由同一 Goal 的未结算预约组成", () => {
  const intents: readonly ControlIntentState[] = [
    entry(first, "pending"),
    entry({ ...second, intentId: "intent-3" }, "accepted"),
    entry({ ...second, intentId: "intent-4" }, "unknown"),
    entry({ ...first, intentId: "intent-5" }, "applied"),
    entry({ ...first, intentId: "intent-6" }, "rejected"),
    entry({ kind: "goal_archive", intentId: "intent-7", goalId: "goal-1", archived: true }, "unknown"),
  ];

  assert.equal(hasUnsettledPlanModeIntent(intents, "goal-1"), true);
  assert.equal(hasUnsettledPlanModeIntent(intents, "goal-2"), true);
  assert.equal(hasUnsettledPlanModeIntent([intents[3]!, intents[4]!, intents[5]!], "goal-1"), false);
  assert.equal(hasUnsettledPlanModeIntent([intents[2]!], "goal-1"), false);
});

test("整页刷新后按 unknown 接回预约，避免把可能已保存的请求当作成功", () => {
  const storage = new MemoryStorage();
  rememberPlanModeIntent(first, storage);
  const restored = restorePlanModeIntents(selectControlGoal(createControlState(), "goal-1"), storage);
  assert.equal(restored.intents.length, 1);
  assert.equal(restored.intents[0]?.phase, "unknown");
  assert.deepEqual(restored.intents[0]?.intent, first);

  const alreadyRegistered = beginControlIntent(restored, first);
  assert.equal(alreadyRegistered.intents.length, 1);
});

import assert from "node:assert/strict";
import { test } from "node:test";

import type { BrowserControlIntentCommand } from "../../../packages/web-contracts/src/index";

const sessionGoal = {
  goalId: "goal-1",
  intent: "验证核验路径",
  currentRunId: "run-1",
  runStatus: "waiting",
  currentRunMode: "normal",
  currentRunStepCount: 0,
  history: {
    messages: { included: false, source: "activity" },
    steps: { included: false, source: "activity" },
    stages: { included: false, source: "activity" },
  },
};

function installWindow(): PropertyDescriptor | undefined {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#test-access" } } });
  return previous;
}

function restoreWindow(previous: PropertyDescriptor | undefined): void {
  if (previous) Object.defineProperty(globalThis, "window", previous);
  else Reflect.deleteProperty(globalThis, "window");
}

test("控制入口把拒绝收据作为结果返回，网络失败才归为 unknown", async (t) => {
  const previous = installWindow();
  try {
    const { browserApi } = await import("../src/api");
    t.mock.method(globalThis, "fetch", async () => Response.json(
      { intentId: "intent-1", status: "rejected", error: "stale_run", refresh: true },
      { status: 409 },
    ));
    const rejected = await browserApi.submitControl({ kind: "plan_mode", intentId: "intent-1", goalId: "goal-1", runId: "run-1" });
    assert.deepEqual(rejected, { intentId: "intent-1", status: "rejected", error: "stale_run", refresh: true });

    t.mock.method(globalThis, "fetch", async () => {
      throw new Error("network down");
    });
    const unknown = await browserApi.submitControl({ kind: "plan_mode", intentId: "intent-2", goalId: "goal-1", runId: "run-1" });
    assert.deepEqual(unknown, { intentId: "intent-2", status: "unknown" });
  } finally {
    restoreWindow(previous);
  }
});

test("统一核验复用各资源现有身份", async (t) => {
  const previous = installWindow();
  try {
    const { verifyControlIntent } = await import("../src/control/verify");
    const routes = new Map<string, () => Response>();
    t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
      const url = String(input);
      const match = [...routes.entries()]
        .filter(([prefix]) => url === prefix || url.startsWith(`${prefix}?`) || url.startsWith(`${prefix}/`))
        .sort(([left], [right]) => right.length - left.length)[0];
      return match === undefined ? Response.json({ error: "not_found" }, { status: 404 }) : match[1]();
    });

    // SessionInput：只有 applied 收据确认已保存；未命中收据要求按原身份重试。
    routes.set("/api/goals/goal-1/inputs/input-applied", () => Response.json({
      ok: true,
      found: true,
      receipt: { goalId: "goal-1", inputId: "input-applied", kind: "message", sequence: 1, status: "applied", admittedAtRevision: 1 },
    }));
    routes.set("/api/goals/goal-1/inputs/input-pending", () => Response.json({
      ok: true,
      found: true,
      receipt: { goalId: "goal-1", inputId: "input-pending", kind: "message", sequence: 2, status: "pending", admittedAtRevision: 2 },
    }));
    routes.set("/api/goals/goal-1/inputs/input-missing", () => Response.json({ ok: true, found: false }));
    assert.equal(await verifyControlIntent(sessionInput("input-applied")), "applied");
    assert.equal(await verifyControlIntent(sessionInput("input-pending")), "unknown");
    assert.equal(await verifyControlIntent(sessionInput("input-missing")), "not_applied");

    // 权限档位：三轴与目标档位一致即已应用；同一 revision 且不一致即未应用。
    const workspaceWrite = {
      sandbox: "workspace-write" as const,
      approvals: "on-request" as const,
      reviewer: "auto_review" as const,
      writableRoots: [] as string[],
    };
    routes.set("/api/project/permission-profile", () => Response.json({ ok: true, profile: workspaceWrite, revision: 3 }));
    assert.equal(await verifyControlIntent({
      kind: "permission_profile", intentId: "permission-1", profile: workspaceWrite, expectedRevision: 2,
    }), "applied");
    assert.equal(await verifyControlIntent({
      kind: "permission_profile", intentId: "permission-2",
      profile: { ...workspaceWrite, reviewer: "user" }, expectedRevision: 3,
    }), "not_applied");
    assert.equal(await verifyControlIntent({
      kind: "permission_profile", intentId: "permission-3",
      profile: { ...workspaceWrite, reviewer: "user" }, expectedRevision: 2,
    }), "unknown");

    // 边界豁免：列表仍存在同 id 且未撤销即未撤销。
    routes.set("/api/goals/goal-1/exemptions", () => Response.json({
      ok: true,
      goalId: "goal-1",
      runId: "run-1",
      exemptions: [{
        id: "exemption-1",
        scope: "goal",
        network: "all_outbound",
        extraFiles: [],
        status: "active",
      }],
    }));
    assert.equal(await verifyControlIntent({
      kind: "exemption_revoke", intentId: "exemption-a", goalId: "goal-1", runId: "run-1", exemptionId: "exemption-1",
    }), "not_applied");
    assert.equal(await verifyControlIntent({
      kind: "exemption_revoke", intentId: "exemption-b", goalId: "goal-1", runId: "run-1", exemptionId: "exemption-2",
    }), "applied");

    // Goal：存在即删除未应用，不存在即删除已应用。
    routes.set("/api/goals", () => Response.json({ goals: [{ goalId: "goal-1", runId: "run-1", intent: "x", workflowPhase: "executing", runStatus: "completed", updatedAt: "2026-01-01T00:00:00.000Z", archived: false }], unreadableCount: 0 }));
    assert.equal(await verifyControlIntent({ kind: "goal_delete", intentId: "delete-1", goalId: "goal-1" }), "not_applied");
    assert.equal(await verifyControlIntent({ kind: "goal_delete", intentId: "delete-2", goalId: "goal-absent" }), "applied");

    // 模型选择：当前目录的选择一致即已应用。
    routes.set("/api/models", () => Response.json({
      provider: "openai",
      currentModelId: "model-2",
      models: [
        { id: "model-1", displayName: "Model 1", availabilitySource: "live", metadataSource: "live", selectable: true },
        { id: "model-2", displayName: "Model 2", availabilitySource: "live", metadataSource: "live", selectable: true },
      ],
    }));
    assert.equal(await verifyControlIntent({
      kind: "model_selection", intentId: "model-1", goalId: "goal-1", runId: "run-1", modelId: "model-2", persistAsDefault: false,
    }), "applied");

    // 审批预检：等待中的 Action 仍存在时才允许重新预检。
    routes.set("/api/goals/goal-1", () => Response.json({ goal: { ...sessionGoal, pendingAction: { actionId: "action-1", toolId: "write_file", status: "awaiting_approval", inputPreview: "{}", inputPreviewTruncated: false } } }));
    assert.equal(await verifyControlIntent({
      kind: "action_review", intentId: "review-1", goalId: "goal-1", runId: "run-1", actionId: "action-1",
    }), "not_applied");
    assert.equal(await verifyControlIntent({
      kind: "action_review", intentId: "review-2", goalId: "goal-1", runId: "run-1", actionId: "action-2",
    }), "unknown");
  } finally {
    restoreWindow(previous);
  }
});

test("核验读取失败返回 unknown，不推断未执行", async (t) => {
  const previous = installWindow();
  try {
    const { verifyControlIntent } = await import("../src/control/verify");
    t.mock.method(globalThis, "fetch", async () => {
      throw new Error("network down");
    });
    assert.equal(await verifyControlIntent(sessionInput("input-1")), "unknown");
    assert.equal(await verifyControlIntent({
      kind: "permission_profile", intentId: "permission-1",
      profile: { sandbox: "workspace-write", approvals: "on-request", reviewer: "user", writableRoots: [] },
      expectedRevision: 1,
    }), "unknown");
  } finally {
    restoreWindow(previous);
  }
});

function sessionInput(inputId: string): BrowserControlIntentCommand {
  return {
    kind: "session_input",
    intentId: inputId,
    goalId: "goal-1",
    input: { kind: "message", inputId, content: "继续" },
  };
}

function planMode(goalId: string, runId: string): BrowserControlIntentCommand {
  return { kind: "plan_mode", intentId: `plan-${goalId}-${runId}`, goalId, runId };
}

test("Plan Mode 预约只按同一目标 Run 的权威 nextRunMode 确认", async (t) => {
  const previous = installWindow();
  try {
    const { verifyControlIntent } = await import("../src/control/verify");
    let goal: Record<string, unknown> = { ...sessionGoal, runStatus: "completed" };
    t.mock.method(globalThis, "fetch", async () => Response.json({ goal }));

    // 同一终态 Run 尚未显示预约：保持可核验，不推断为未执行。
    assert.equal(await verifyControlIntent(planMode("goal-1", "run-1")), "not_applied");

    goal = { ...goal, nextRunMode: "plan" };
    assert.equal(await verifyControlIntent(planMode("goal-1", "run-1")), "applied");

    // 目标 Run 变化后原意图过期；新 Run 自身的模式另由自己的目标确认。
    goal = { ...sessionGoal, currentRunId: "run-2", runStatus: "created", currentRunMode: "plan" };
    assert.equal(await verifyControlIntent(planMode("goal-1", "run-1")), "expired");
    assert.equal(await verifyControlIntent(planMode("goal-1", "run-2")), "applied");

    t.mock.method(globalThis, "fetch", async () => {
      throw new Error("network down");
    });
    assert.equal(await verifyControlIntent(planMode("goal-1", "run-2")), "unknown");
  } finally {
    restoreWindow(previous);
  }
});

test("只有 applied 收据确认已保存：pending 与 cleared 保持可核验", async (t) => {
  const previous = installWindow();
  try {
    const { verifyControlIntent } = await import("../src/control/verify");
    const receipt = (status: "pending" | "applied" | "cleared") => ({
      goalId: "goal-1",
      inputId: "input-1",
      kind: "respond",
      digest: `sha256:${"0".repeat(64)}`,
      sequence: 1,
      status,
      admittedAtRevision: 1,
    });
    let body: Record<string, unknown> = { ok: true, found: true, receipt: receipt("pending") };
    t.mock.method(globalThis, "fetch", async () => Response.json(body));

    assert.equal(await verifyControlIntent(sessionInput("input-1")), "unknown", "pending 收据不得显示为已保存");

    body = { ok: true, found: true, receipt: receipt("cleared") };
    assert.equal(await verifyControlIntent(sessionInput("input-1")), "unknown");

    body = { ok: true, found: true, receipt: receipt("applied") };
    assert.equal(await verifyControlIntent(sessionInput("input-1")), "applied");

    body = { ok: true, found: false };
    assert.equal(await verifyControlIntent(sessionInput("input-1")), "not_applied", "未命中收据才允许原身份重试");
  } finally {
    restoreWindow(previous);
  }
});

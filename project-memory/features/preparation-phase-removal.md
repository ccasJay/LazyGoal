---
feature: preparation-phase-removal
status: active
summary: "统一 executing 生命周期、普通读取 Step 与可恢复交互（原 Plan 任务审批与 TaskProposalPanel 已废弃）"
source_spec: specs/preparation-phase-removal/
distilled_at: 2026-09-18
reviewed_at: 2026-11-25
tags: [lifecycle, interaction, ask-user, task-approval, ordinary-step, action-observation, evidence, persistence, tui]
authorities: [packages/runtime/notes/overview.md, packages/agent/notes/overview.md, apps/goal-server/notes/overview.md, packages/runtime/src/domain.ts, packages/runtime/src/runner.ts, specs/remove-plan-mode/spec.md, packages/model-context/src/trajectory-execution-unit-adapter.ts, packages/prompt-bundle/src/step-prompt/agent-decision@1.njk, packages/model-contracts/src/model-output/bound-factory.ts, packages/storage/src/goal-snapshot-codec.ts, apps/goal-server/src/composition-root.ts]
supersedes: [project-memory/features/goal-preparation-workflow.md, project-memory/features/preparation-runtime-flow.md]
---

# Preparation Phase Removal

## Purpose

- Preparation 的提问与只读读取和会话投影均位于单一 executing Goal 生命周期；Goal 保存 Run 等候点、独立计划与可恢复事实时间线（原可选 Plan 任务提案审批已随 `specs/remove-plan-mode/spec.md` 废弃）。 [S1, S2, S3, S4, S5, S14]

## Durable Decisions

- D1 — Goal 生命周期保持 phase: executing；所有普通 Run 直接推进用户请求，普通只读环境读取使用普通 Action/Observation Step（原 Plan Run 模式、`approvedTask` 与任务提案审批已废弃）。 [S1, S2, S4, S6, S7, S13, S14]
- D2 — pendingInteraction 是当前 Run 等待结构化交互（当前为 `ask_user`）的持久化状态，回答必须匹配当前 Goal、Run、request ID，进入等待点后先提交再停止模型与 Tool 调用（原 Plan `task_approval`、`proposal` 与 `approvedTask` 已废弃）。 [S1, S2, S6, S7, S13, S14]
- D3 — ask_user 请求由 Runtime 分配 request ID、问题和选项 ID；完整回答先保存为结构化事实和真实消息，再恢复模型，回答不是 Tool Observation（原 plan/execution 模式区分已随 Plan Mode 移除而废弃）。 [S1, S2, S6, S8, S13, S14]
- D4 — 普通只读 Tool 和其他业务 Tool 都使用普通 tool_call、Action/Observation、stage_action 与 observe_action；读取成功或失败都形成普通 Step，旧 planProbe、observe_probe、probeCount 和专用进度事件不是当前协议。 [S2, S4, S6, S7, S12, S16]
- D5 — Snapshot 是交互恢复权威，Trajectory committed boundary 控制可见事实；保存、协议解析、身份关联或旧 Preparation/Probe/Plan 数据校验失败时 fail-closed，不迁移、不猜测、不继续模型或 Tool。 [S1, S2, S4, S9, S13, S14]
- D6 — SessionController 是唯一累计时间线所有者；PlanPanel 从 Goal Snapshot 展示已提交 GoalPlan（原由 `task_approval` 驱动的 `TaskProposalPanel` 已随 Plan Mode 移除而废弃）。 [S1, S2, S5, S10, S11, S14, S17]
- D7 — executionPolicy.maxSteps 按 stepCount 限制所有已完成 executing Step，包括普通 Run 的只读 Tool；读取消耗同一预算（不再存在 Plan Run 获批前阶段）。 [S2, S4, S7, S12, S14]

## Guardrails

- 业务 Tool 授权和 Action 审批始终由 Runtime 的既有授权路径决定；原 Plan Prompt 先提案与 `task_approval` 等待分支已废弃，不得恢复。 [S1, S2, S6, S7, S8, S14]
- 用户回答、模型自述和历史 Lookup 不能替代当前 Run 已提交的 Tool/Observation 事实。 [S1, S2, S7, S15]
- 前端与宿主不复制或修改 Runtime 状态；跨身份、旧 Run 或未提交尾部不能通过恢复或上下文组装进入当前会话。 [S2, S4, S5, S9, S10, S17]
- System Prompt 不替代 Runtime 对等待点、Tool 授权、Evidence 和持久化恢复的校验。 [S1, S2, S7, S8, S15]

## Revisit When

- Goal 再次引入独立 lifecycle 阶段、第二套交互等待或多 Goal 并发推进时。
- `ask_user` 等候点、Snapshot/Trajectory 提交边界或普通 Step 计数发生变化时。
- 宿主需要跨进程后台会话、第二条可推进时间线，或真实 LLM 验收暴露自动化测试未覆盖的交互差异时。

## Sources

- S1: `specs/mode-driven-task-proposal/requirements.md`
- S2: `specs/mode-driven-task-proposal/design.md`
- S3: `specs/mode-driven-task-proposal/tasks.md`
- S4: `packages/runtime/notes/overview.md`
- S5: `apps/goal-server/notes/overview.md`
- S6: `packages/runtime/src/domain.ts`
- S7: `packages/runtime/src/runner.ts`
- S8: `packages/model-contracts/src/model-output/bound-factory.ts`
- S9: `packages/storage/src/goal-snapshot-codec.ts`
- S10: `apps/goal-server/src/composition-root.ts`
- S11: `apps/goal-server/test/composition-root-model-switching.test.ts`
- S12: `packages/runtime/test/runner-pretask-read.test.ts`
- S13: `packages/runtime/test/goal-coordinator-task-interaction.test.ts`
- S14: `specs/remove-plan-mode/spec.md`
- S15: `packages/runtime/src/evidence-gate.ts`
- S16: `packages/runtime/test/goal-plan-run.test.ts`
- S17: `apps/goal-server/test/process-lifecycle.integration.test.ts`

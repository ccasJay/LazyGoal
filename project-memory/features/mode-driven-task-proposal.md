---
feature: mode-driven-task-proposal
status: obsolete
status_reason: "Plan Mode 执行链路、/plan 预约、任务提案审批与 run-mode-capabilities 已由 specs/remove-plan-mode/spec.md 整体移除；所有新 Run 统一走普通执行流程，旧 Plan 快照在解码边界被显式拒绝。"
summary: "【已废弃】按 Run 选择任务提案审批模式并独立持久化 GoalPlan，支持多 Todo 与恢复"
source_spec: specs/mode-driven-task-proposal/
distilled_at: 2026-09-23
reviewed_at: 2026-11-25
tags: [runtime, run-mode, task-proposal, goal-plan, todo, recovery, tui, benchmark]
authorities: [specs/remove-plan-mode/spec.md, packages/runtime/notes/overview.md, apps/goal-server/notes/overview.md, packages/runtime/src/domain.ts, packages/runtime/src/goal-coordinator.ts, packages/runtime/src/runner.ts, packages/model-contracts/src/model-output/bound-factory.ts, packages/storage/src/goal-snapshot-codec.ts, apps/goal-server/src/composition-root.ts, specs/environment-goal-coordination/cutover.md]
supersedes: [project-memory/features/goal-multi-run-session.md]
---

# Run 模式、任务提案与独立 GoalPlan

> [!CAUTION]
> **已废弃（Obsolete）**：本 Capsule 记录的 Plan Mode 执行链路（`Run.mode`、`/plan` 预约、`nextRunMode`、`task_proposal`、任务提案审批与 `approvedTask`）已由 [specs/remove-plan-mode/spec.md](../../specs/remove-plan-mode/spec.md) 整体移除。当前所有新 Run 均走统一普通执行流程，旧 Plan 快照在读取边界会被显式拒绝恢复。保留本文档仅作历史设计背景与负面护栏，**切勿恢复或重新引入 Plan Mode 路径**；普通 Run 仍保留独立 `GoalPlan`、Todo 进度与 Trajectory 隔离能力。

> 涉及早期无头评测或旧数据集的段落只记录历史；当前产品与优化器入口见边界切换规格。

## Purpose

- 【历史设计，Plan Mode 已整体废弃】原设计旨在让每个 Run 独立选择直接执行或提案审批，并以 GoalPlan 作为可选的 Goal 级计划跨 Run 保留；其中 Plan Mode 与任务提案审批已整体移除，所有新 Run 统一走普通执行流程。 [S1, S2, S3, S6]

## Durable Decisions

- D1 — 【已废弃】原设计以 `Run.mode` 保存当前 Run 的 normal 或 plan 模式，通过无参数 `/plan` 预约 `Goal.nextRunMode` 并按 Snapshot/Trajectory 提交顺序线性化；`Run.mode`、`/plan`、`nextRunMode` 与 `approvedTask` 已由 `specs/remove-plan-mode/spec.md` 整体移除。 [S1, S2, S4, S5, S6]
- D2 — 【已废弃】原设计在 Plan Run 中通过 Prompt 引导先提交任务提案并写入 `pendingInteraction` 等待用户批准或反馈；`task_proposal` 与任务提案审批已整体移除，当前所有普通 Run 直接以用户请求执行，Profile、Tool Policy 与 Action 审批继续生效。 [S1, S2, S6, S8, S12, S21]
- D3 — 【部分已废弃】GoalPlan 作为可选 Goal 状态跨 Run 保留，通过稳定 Todo ID、revision 和原子 patch 校验，且不授予业务 Tool 权限（普通 Run 仍保留）；原按 `Run.mode` 能力区分写权与任务提案边界的约束已随 Plan Mode 移除而废弃。 [S1, S2, S6, S7, S8, S10]
- D4 — 【普通 Run 仍有效，Plan 语义已废弃】Todo 不与 Run 一对一绑定，一个 Run 可顺序推进多个 Todo；完成 Todo 必须引用当前 Run 已提交 Observation，Run 依据自身请求与适用证据校验完成，不自动完成、取消 Todo 或启动后继 Run。 [S1, S2, S6, S8, S10, S13]
- D5 — 【部分已废弃】waiting Run 的有效问答或 Action 审批恢复同一 Run，completed Run 上的新任务通过 continue 归档前一 Run 并创建新 Run（仍有效）；原提案批准/反馈、`nextRunMode` 与 `approvedTask` 语义已随 Plan Mode 移除而废弃。 [S1, S2, S5, S6, S11, S12]
- D6 — 【仍有效】Trajectory 事实与 Step 身份按 Goal/Run 隔离；旧 Run Lookup 和未提交尾部不能成为当前 Run 的完成证据。 [S2, S13, S14, S20]
- D7 — 【部分已废弃】PlanPanel 从 Goal Snapshot 展示已提交 GoalPlan、SessionController 丢弃迟到通知（仍有效）；原基于 Plan 任务提案的审批面板与 `Run.mode` 投影已随 Plan Mode 移除而废弃。 [S1, S2, S6, S15, S16, S17, S18, S19]

## Guardrails

- 【废弃护栏】禁止重新引入 `/plan`、`Run.mode`、`nextRunMode`、`task_proposal` 或绕过 `specs/remove-plan-mode/spec.md` 的旧 Plan 快照解码拒绝边界；旧 Plan 状态不得隐式迁移为普通 Run。 [S6, S14]
- 原先“仅通过 Runtime `/plan` 改变模式”的约束已随模式入口删除而终结；模型、聊天文本和 UI 本地状态仍不得直接写 GoalPlan。 [S1, S2, S5, S6]
- 不因剩余 pending Todo 自动启动 Run；不可用旧 Run、用户回答或未提交尾部关闭当前 Run 的证据缺口。 [S1, S2, S10, S13, S14]
- Snapshot、Trajectory 或 Goal/Run 身份校验失败（包括读取到旧 Plan 状态）时 fail-closed 停在最后有效提交边界，不迁移旧开发协议或推测审批结果。 [S1, S2, S6, S14]

## Revisit When

- 本 Capsule 为终态 `obsolete`，不再因 Plan Mode 演进而重新激活。
- 仅当未来明确重新设计独立于旧 Plan Mode 的多阶段规划/审批机制（或调整普通 Run 下的 GoalPlan/Todo 契约）时，应新建独立 Spec 与 Capsule，而非恢复本设计。

## Sources

- S1: `specs/mode-driven-task-proposal/requirements.md`
- S2: `specs/mode-driven-task-proposal/design.md`
- S3: `specs/mode-driven-task-proposal/tasks.md`
- S4: `packages/runtime/src/domain.ts`
- S5: `packages/runtime/src/goal-coordinator.ts`
- S6: `specs/remove-plan-mode/spec.md`
- S7: `packages/runtime/src/goal-plan.ts`
- S8: `packages/runtime/src/runner.ts`
- S10: `packages/runtime/test/goal-plan-run.test.ts`
- S11: `packages/runtime/test/goal-coordinator.test.ts`
- S12: `packages/runtime/test/goal-coordinator-task-interaction.test.ts`
- S13: `packages/runtime/src/evidence-gate.ts`
- S14: `packages/storage/src/goal-snapshot-codec.ts`
- S15: `packages/runtime/notes/overview.md`
- S16: `apps/goal-server/notes/overview.md`
- S17: `apps/goal-server/src/composition-root.ts`
- S18: `specs/environment-goal-coordination/cutover.md#旧工作台归档范围与恢复`
- S19: `apps/goal-server/test/prompt-bundle-integration.test.ts`
- S20: `packages/runtime/test/goal-multi-run-session.test.ts`
- S21: `packages/model-contracts/src/model-output/bound-factory.ts`

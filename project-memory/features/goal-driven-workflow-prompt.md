---
feature: goal-driven-workflow-prompt
status: active
summary: "引导普通 Run 与 Spec Mode 路由、获授权工具及证据闭环的统一工作流 Prompt（Plan 提案审批分支已废弃）"
source_spec: specs/goal-driven-workflow-prompt/
distilled_at: 2026-08-25
reviewed_at: 2026-11-25
tags: [prompt, workflow, evidence, planning, completion]
authorities: [packages/agent/notes/overview.md, packages/prompt-bundle/src/step-prompt/agent-decision@1.njk, packages/model-request/src/prompt.ts, packages/model-contracts/src/model-output/bound-factory.ts, specs/remove-plan-mode/spec.md]
---

# Goal-Driven Workflow Prompt

## Purpose

- 统一引导普通 Run 直接执行与 Spec Mode（`run.purpose === "spec"`）路由，并让 Agent 用已提交 Observation 支撑可验证完成声明（原 Plan 提案审批分支已废弃）。 [S1, S2, S3, S4, S5, S12, S13]

## Durable Decisions

- D1 — 决策契约与工具声明由当前 Run 用途和 Context Checkpoint 状态决定：Checkpoint 必需时切换为 `createBoundCheckpointToolDeclarations`；普通 Run 直接以用户请求为目标，使用 `createBoundUnifiedToolDeclarations`（含阶段、已授权工具、提问、完成等决策）；`run.purpose === "spec"` 的 Spec Mode 注入 `buildSpecWritingSection()` 并路由至 `createBoundSpecWritingToolDeclarations`。原 Plan Mode 的 `Run.mode`、`approvedTask` 与先提案审批分支已随 `specs/remove-plan-mode/spec.md` 废弃。 [S1, S2, S4, S5, S6, S7, S12, S13]
- D2 — Prompt 保留单一 executing 工作流与统一 AgentDecision 协议；每轮事实依据来自已提交 Observation，不重复生成 Runtime ID、Step、Epoch 或 Action 元数据。 [S3, S4, S5, S7, S12]
- D3 — 完成条件只能由有效 Observation Evidence 覆盖；Evidence Ledger 保留缺口与不可验证外部依赖，用户回答、模型自述和历史 Lookup 不能闭合证据缺口（不再以 Plan `approvedTask` 为前提）。 [S3, S8, S9, S10, S11, S13]

## Guardrails

- 原 Plan Prompt 的先提案顺序与 `approvedTask` 已废弃，Decide 模板明确要求直接响应当前用户请求、禁止虚构 `approvedTask`、任务提案要求或模式切换；实际 Tool 授权和 Action 审批由 Runtime 执行。 [S1, S2, S4, S5, S6, S7, S13]
- Prompt 不替代 Runtime 对当前 Run、Observation 提交状态和完成条件的校验。 [S3, S8, S10, S11]

## Revisit When

- 普通 Run 与 Spec Mode 路由、completion criteria、Evidence Ledger 或 AgentDecision 分支发生变化时。
- Runtime 提供新的可验证能力、外部依赖表达方式或新的 Prompt Bundle 版本时。

## Sources

- S1: `specs/mode-driven-task-proposal/requirements.md`
- S2: `specs/mode-driven-task-proposal/design.md`
- S3: `specs/goal-driven-workflow-prompt/requirements.md`
- S4: `packages/agent/notes/overview.md`
- S5: `packages/prompt-bundle/src/step-prompt/agent-decision@1.njk`
- S6: `packages/model-contracts/src/model-output/bound-factory.ts`
- S7: `packages/prompt-bundle/test/prompting-default-bundles.test.ts`
- S8: `specs/verifiable-completion-evidence/requirements.md`
- S9: `packages/runtime/src/evidence-gate.ts`
- S10: `packages/runtime/test/runner.test.ts`
- S11: `apps/goal-server/test/prompt-bundle-integration.test.ts`
- S12: `packages/model-request/src/prompt.ts`
- S13: `specs/remove-plan-mode/spec.md`

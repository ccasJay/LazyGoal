---
feature: execution-trajectory
status: active
summary: "Runtime 事实轨迹、Snapshot 提交边界与诊断 Trace 分流"
source_spec: specs/execution-trajectory/
distilled_at: 2026-08-26
reviewed_at: 2026-11-25
tags: [trajectory, domain-events, snapshot-boundary, diagnostic-trace, recovery, audit]
authorities: [packages/runtime/notes/overview.md, packages/storage/notes/overview.md, packages/agent/notes/overview.md, apps/goal-server/notes/overview.md, packages/runtime/src/trajectory.ts, packages/runtime/src/trajectory-checkpoint-committer.ts, packages/runtime/src/runner.ts, packages/runtime/src/goal-coordinator.ts, packages/storage/src/goal-snapshot-codec.ts, packages/storage/src/json-file-trajectory-store.ts, packages/storage/src/trajectory-index.ts, packages/model-call/src/llm-diagnostic-trace.ts, apps/goal-server/src/composition-root.ts]
---

# Execution Trajectory

## Purpose

- Runtime 通过独立 Trajectory 追加不可变事实型 Domain Event，记录统一 executing 生命周期中的 ask_user、Action、Tool、Observation、等待与终态过程（历史设计曾包含 task proposal）；Runtime State 仍由 Goal Snapshot 拥有。 [S1, S2, S3, S4, S5, S6, S11]
- Snapshot 是恢复权威，Diagnostic Trace 是与领域事件分离的诊断旁路；轨迹不会隐式 replay 回 Runtime。 [S1, S2, S7, S9, S10]

## Durable Decisions

- D1 — Trajectory Event 只保存已经发生的事实，禁止把 `currentRunStatus`、`currentPlan` 或 `currentPendingAction` 等派生状态写入 payload；每个事件带有 `eventId`、Run 内单调 `sequence`、Goal/Run、phase 和可选执行单元、Action 关联；草稿与信封协议校验在 `trajectory.ts` 内分层组织为元数据信封、事件类型分派与子结构校验，保持 fail-closed。 [S1, S2, S5, S6, S11, S25]
- D2 — Runtime 在外部 Tool 效果或状态转换前追加必要事实；追加失败采用 fail-closed。`tool_started` 后若 Tool 未返回，不伪造 `tool_finished` 或成功 Observation；已有 pending Action 保持可恢复。 [S1, S2, S6, S11]
- D3 — 当前 Goal Snapshot 的 `schemaVersion: 1`、`committedThroughSequence` 与 `excludedFactSequences` 共同定义恢复与可见性边界；事实追加后先保存 Snapshot，成功后再追加 `state_committed` marker，未提交 tail 永不自动 replay。提交水位越过未认领的问答尝试事实时，将其序号记录到 Snapshot 的 `excludedFactSequences`（详见 `project-memory/features/ask-user-settlement.md`）；同一 Run 出现多种终态事实时，读取视图只保留最后一种终态类型，更早的不同类型终态事实留作物理轨迹审计（详见 `project-memory/features/native-spec-mode.md`）。 [S1, S2, S3, S4, S5, S7, S11, S12, S21, S22, S23, S24]
- D4 — `JsonFileTrajectoryStore` 使用 Goal/Run 安全编码路径和 JSONL，按 Run 串行追加、严格校验、支持序列范围读取与 committed/tail 查询；存储编码 v2 将大 payload 外置到内容寻址 Blob 并支持 JSONL 分段，并在追加前通过核对当前段与下一段文件大小在外部跨进程写入发生时失效陈旧的段状态与序号缓存。查询侧使用同一 Run 的可重建 SQLite 索引、固定 Snapshot 水位与 `excludedFactSequences`，索引只提供定位与关联，不构成事实来源；当前不提供跨进程锁或 exactly-once。新增的 `TrajectoryIncrementalReadPort.readAfter` 只服务已通过同一 Store 实例校验过前缀的同进程调用方：用索引定位并只校验后缀，索引缺失、身份不匹配或读取失败时回退全量 `read`，不改变 `read`／`readWithBoundary` 的全量 fail-closed 契约。 [S1, S2, S8, S12, S13, S17, S18, S19, S20, S24]
- D5 — LLM 请求、响应、Provider metadata、耗时和异常进入独立 Diagnostic Trace；上游负责递归脱敏与大小限制，Trace 缺失或写入失败不得改变 Snapshot、Domain Event 或执行结果。 [S1, S2, S9, S13]
- D6 — TUI 与浏览器通过 Composition Root 提供按 Goal/Run 读取轨迹的只读入口；两者投影已提交领域事实，浏览器轨迹查询以固定水位、排除集合和可重建索引分页，且不修改事件、Snapshot、执行或授权状态。Context Adapter 也不能修改这些权威数据，且不会自动加入当前 Prompt。 [S1, S2, S3, S4, S10, S13, S14, S16, S18, S24]
- D7 — 当前只支持 Snapshot v1；历史版本、旧 Preparation 字段和未知协议在 Codec/Trajectory 边界拒绝，不实现 Durable Outbox、异步重试、exactly-once 或 Trajectory replay 恢复。 [S1, S2, S3, S4, S7, S12, S15]

## Guardrails

- Runtime State、Trajectory Event 和 Diagnostic Trace 是不同数据面；消费者不得用事件流覆盖或推导当前 Runtime State。 [S1, S2, S5, S9]
- `state_committed` 只证明 Snapshot 持久化成功，不得作为恢复边界的唯一来源；恢复必须读取最新有效 Snapshot（含 `committedThroughSequence` 与 `excludedFactSequences`）。 [S1, S2, S7, S11, S21]
- 查询索引只提供定位与关联，不得作为事实来源、恢复输入或可见性权威；物理轨迹中被 `excludedFactSequences` 隐藏的放弃尝试和被更晚终态取代的早期终态只保留作审计，不得重新暴露到已提交读取视图。 [S5, S17, S18, S19, S21, S24]
- Domain Event 追加失败不得继续外部 Action、伪造成功结果或创建新的提交快照；Snapshot 已成功但 marker 追加失败时保留 Snapshot，并以 Trace 暴露缺口。 [S1, S2, S6, S7, S11, S12]
- 进程 Abort/shutdown 不会隐式写入 `cancelled`、失败状态或新 Snapshot；`run_cancelled` 只在用户显式 Interrupt 结算取消时由 Runtime 生产并经统一边界提交。 [S1, S2, S5, S6, S11]
- TUI 与浏览器使用独立只读轨迹投影；Agent 不自动把 Trajectory 注入 Prompt，浏览器不得反向覆盖 Runtime State。 [S1, S2, S3, S4, S10, S13, S14, S16]

## Revisit When

- 需要 Snapshot 与 Trajectory 原子双写、异步重试、跨进程并发保护或 exactly-once 时。
- Trajectory 成为模型上下文正式数据源，或新增不同于现有 TUI/浏览器只读投影的消费者时。
- JSONL 分段、Blob 外置或查询索引需要压缩、回收或跨进程协调时。
- `excludedFactSequences`、多终态裁剪语义或外部写入缓存失效策略无法满足更大规模轨迹或跨进程并发写入时。
- 事件 Schema、恢复协议或 Snapshot 版本策略再次变化时。

## Sources

- S1: `specs/execution-trajectory/requirements.md`
- S2: `specs/execution-trajectory/design.md`
- S3: `specs/execution-trajectory/tasks.md`
- S4: `packages/runtime/notes/overview.md`
- S5: `packages/runtime/src/trajectory.ts`
- S6: `packages/runtime/src/runner.ts`
- S7: `packages/storage/src/goal-snapshot-codec.ts`
- S8: `packages/storage/src/json-file-trajectory-store.ts`
- S9: `packages/model-call/src/llm-diagnostic-trace.ts`
- S10: `apps/goal-server/src/composition-root.ts`
- S11: `packages/runtime/test/trajectory-lifecycle.test.ts`
- S12: `packages/runtime/test/trajectory-failure.test.ts`
- S13: `packages/storage/test/trajectory-store.test.ts`
- S14: `apps/goal-board/e2e/board.test.mjs`
- S15: `specs/preparation-phase-removal/design.md`
- S16: `packages/browser/notes/overview.md`
- S17: `packages/storage/src/trajectory-index.ts`
- S18: `project-memory/features/trajectory-query-contract.md`
- S19: `packages/storage/test/trajectory-index-recovery.test.ts`
- S20: `specs/long-session-performance/spec.md`
- S21: `packages/runtime/src/trajectory-checkpoint-committer.ts`
- S22: `project-memory/features/ask-user-settlement.md`
- S23: `project-memory/features/native-spec-mode.md`
- S24: `packages/storage/test/trajectory-exclusion-view.test.ts`
- S25: `packages/runtime/test/trajectory.test.ts`

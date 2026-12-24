---
feature: ask-user-settlement
status: needs-review
status_reason: "旧工作台呈现已归档，涉及的历史来源保留于 dev@f3fa0b21；执行数据与后端保障仍保留，重新核对后才能恢复默认召回。"
summary: 独立 ask_user 问卷契约、问答尝试稳定身份幂等认领、Snapshot 放弃序号排除与改答停止线性化结算
source_spec: specs/ask-user-settlement/
distilled_at: 2026-11-25
reviewed_at: 2026-11-25
tags: [ask-user, interaction, settlement, idempotency, trajectory, recovery, goal-board]
authorities: [packages/runtime/src/ask-user-settlement.ts, packages/runtime/src/trajectory-checkpoint-committer.ts, packages/runtime/src/trajectory.ts, packages/runtime/src/trajectory-query.ts, packages/runtime/src/working-memory-session.ts, packages/storage/src/goal-snapshot-codec.ts, packages/storage/src/json-file-trajectory-store.ts, specs/environment-goal-coordination/cutover.md]
---

# 独立问答契约与幂等结算

## Purpose

- 为普通 Run 与 Spec Run 提供统一的 `ask_user` 独立结构化问卷契约，让模型在不增加 Step 的前提下发起可恢复的多题澄清，并由人类或宿主提交唯一决定。 [S1, S2, S3, S12]
- 确保问答结算在轨迹写入中断、进程重启、客户端重投、改答或 Stop 竞争后只呈现实际提交的决定，保持 Snapshot、Trajectory、Activity、消息锚点与 Working Memory 一致。 [S1, S3, S4, S5, S7]

## Durable Decisions

- D1 — `ask_user` 是 Agent Decide 共用的独立内置问答工具，一次声明 1–3 道题并以单一 `requestId` 建立持久化等待，服务普通 Run 与 Spec Run；用户可在单选、多选、常驻自填、多题翻页、部分或全空提交、非空整体回复与显式跳过间任选一种决定，`validateAskUserAnswers` 与 `planAskUserDecision` 集中完成校验与规划，三种决定共用同一结算路径并均无权授予工具权限或修改路线（历史上并存的 Plan 路线审批已随 Plan Mode 移除而废弃）。 [S1, S2, S3, S12]
- D2 — 每次问答尝试携带稳定身份：会话输入入口按 `(requestId, inputId, digest)` 派生 `sessionAskUserAttemptId`，无输入账本的直接 Runtime 入口按 `(requestId, decision)` 派生 `directAskUserAttemptId`，统一以 `ask-user:` 前缀写入 `run_resumed` 与 `ask_user_answered`／`ask_user_replied`／`ask_user_skipped` 的 `executionUnitId`；Snapshot 保存失败后重启重投时，提交器通过 `claimUncommittedFact`（`claimsAskUserFact`）按稳定身份与事实种类认领既有未提交事实并补齐缺项，确保累计只提交一对事实、一条用户消息并至多触发一次后续模型调用。 [S1, S3, S4, S12]
- D3 — 当提交水位越过未认领的问答尝试事实时，Runtime 将这些被放弃尝试的序号升序记录到当前 Run（及归档 `completedRuns`）的 `excludedFactSequences` 中并随 Snapshot 持久化；`classifyTrajectoryTail`、`trajectoryVisibility`、`positionMessages`、`rebuildWorkingMemory` 与 Storage 的完整读取、增量查询、分页、计数、时间线及索引重建统一先排除被放弃或被替代的事实再计算可见性与锚点，物理轨迹保留原始记录而不删改历史文件。 [S1, S4, S5, S6, S7, S8, S9, S12, S13, S14]
- D4 — 问答决定、改答与 Stop 竞态在同一 Goal 提交门禁内线性化：改答仅提交最后受理的决定并排除旧尝试事实，用户消息锚定本次实际认领或追加的回答事实；Stop 先受理时旧问答尝试整对隐藏且零续跑，回答先提交时 Stop 作用于最新状态且已提交决定仍可查询；Web 侧按持久化应用收据对账，同 `inputId` 同载荷并发或失联重投返回原收据，同 ID 异载荷明确拒绝。 [S1, S2, S4, S12]
- D5 — Goal Board 将问答容器与展示分离：`QuestionInteractionRegion` 协调详情读取、草稿与提交，`QuestionInteractionView` 负责单题/多题翻页、整体回复往返、跳过确认与操作反馈；草稿按请求 `key` 隔离并在提交结果不明时复用冻结的原 `inputId` 与载荷核验或重试，权威状态确认结算后表单退场，过期请求的异步结果不得覆盖新问卷的草稿、状态或焦点。 [S1, S2, S10, S11, S15]

## Guardrails

- 问答尝试认领必须同时核对稳定身份与事实种类，严禁按消息正文、事件顺序或仅 `requestId` 认领，以免混淆改答或不同载荷。 [S1, S3, S4]
- 被放弃的问答尝试和被更晚终态取代的旧终态事实只能通过 Snapshot 的 `excludedFactSequences` 与统一读取视图隐藏，不得直接删除物理轨迹记录或在各 UI／模型消费者里各自去重。 [S1, S4, S5, S6, S9, S13, S14]
- 逐题回答允许部分与全空提交，但必须拒绝空白文本、未知或重复题目与选项、单选冲突及过期 `requestId`；普通 `message` 只入队，不得代答等待中的问卷，问答结果也不得产生任何审批授权。 [S1, S2, S3, S12]
- 客户端不得以请求已发出、当前等待消失或下一轮模型执行完成推断回答已应用；只有持久化应用收据可确认已保存的决定。 [S1, S2, S10, S11]

## Revisit When

- `ask_user` 的响应种类、题目数量上限或模型输入格式化协议变化时。
- Trajectory 引入物理裁剪、跨进程原子双写或新的排除语义消费者时。
- Goal Board 更换交互容器架构或引入跨刷新草稿持久化时。

## Sources

- S1: `specs/ask-user-settlement/spec.md`
- S2: `specs/ask-user-independence/spec.md`
- S3: `packages/runtime/src/ask-user-settlement.ts`
- S4: `packages/runtime/src/trajectory-checkpoint-committer.ts`
- S5: `packages/runtime/src/trajectory.ts`
- S6: `packages/runtime/src/trajectory-query.ts`
- S7: `packages/runtime/src/working-memory-session.ts`
- S8: `packages/storage/src/goal-snapshot-codec.ts`
- S9: `packages/storage/src/json-file-trajectory-store.ts`
- S10: `specs/environment-goal-coordination/cutover.md#旧工作台归档范围与恢复`
- S11: `specs/environment-goal-coordination/cutover.md#旧工作台归档范围与恢复`
- S12: `packages/runtime/test/ask-user-settlement.test.ts`
- S13: `packages/storage/test/trajectory-exclusion-view.test.ts`
- S14: `packages/browser/test/browser-trajectory-exclusion.test.ts`
- S15: `specs/environment-goal-coordination/cutover.md#旧工作台归档范围与恢复`

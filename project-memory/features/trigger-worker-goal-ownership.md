---
feature: trigger-worker-goal-ownership
status: active
summary: "Trigger 传递不可变事件；Supervisor 负责 Goal 持久化、路由与恢复，Worker 使用内部配置构造并执行 Goal"
source_spec: specs/trigger-worker-goal-ownership/
distilled_at: 2026-11-10
reviewed_at: 2026-11-10
tags: [trigger, worker, supervisor, goal-ownership, persistence, recovery, cross-process]
authorities: [apps/goal-server/notes/overview.md, packages/runtime/notes/semantics.md, packages/storage/notes/overview.md, packages/storage/notes/semantics.md, packages/runtime/src/trigger.ts, packages/runtime/src/domain.ts, packages/storage/src/trigger-ingress.ts, packages/storage/src/trigger-store.ts, apps/goal-server/src/runtime/worker-process.ts, apps/goal-server/src/runtime/worker-scheduler.ts, apps/goal-server/src/worker-process-entry.ts]
---

# Trigger、Supervisor、Worker 与 Goal 的所有权模型

## Purpose

- LazyGoal 用 Trigger 在外部参与者、Supervisor 与 Worker 之间传递不可变工作、控制和结果事件；Supervisor 是控制与持久化边界，Worker 是可恢复、可复用的执行进程。 [S1, S2, S6, S12, S13]
- Goal 是持久化的工作身份，不等同于创建它的 Trigger 或执行它的 Worker 进程；Worker 断开、退出或重建不改变 Goal 的身份。 [S2, S4, S5, S12, S13]

## Durable Decisions

- D1 — Trigger 表达一个不可变事件，而不是 Goal、Worker 或一次可变的 Delivery 尝试。Trigger ID 标识事件；`source` 标识 Actor，`target` 指向 Supervisor 或逻辑 Worker，`type` 与 `payload.action` 决定封闭消息形状；`replyTo` 让新的响应事件因果关联原请求。事件内容不携带可变路由状态，路由与派发事实由 Supervisor 存储。 [S2, S5, S6, S8, S9, S15]
- D2 — Goal 与 Worker 是两种不同的身份和所有权。Goal Snapshot 是可恢复工作的权威状态，由 Supervisor 独占写入；Supervisor 同时拥有 Trigger 接收/准入、派发队列、Worker 绑定及恢复记录。Worker 代次标识独立 OS 进程，负责推进当前获派 Goal、持有进程内执行状态与离线消息日志；它必须经 Supervisor 请求 Goal Snapshot 持久化，不能直接写 Goal 文件。 [S2, S3, S4, S5, S12, S13, S14, S19, S20]
- D3 — 初始工作输入与执行配置分离。`work.submitted` 的 material 只携带原始文本；Worker 创建请求只承载 Goal 身份、原始意图、首个 Run 模式和可选的已解析模型选择。Profile、Prompt Bundle、Memory/Model Context/检索协议和执行策略来自 Worker 内部配置；工作区及权限上限由可信 Supervisor 决定并随 Goal 冻结。Worker 先返回未持久化的 Goal 候选，Supervisor 保存 Snapshot 和派发状态后才发布创建结果。 [S2, S3, S6, S7, S10, S11, S12, S13, S14, S19]
- D4 — Supervisor 是所有 Worker-target 路由的中介，不建立 Worker 之间的直接连接。连接认证形成可信 Actor；每条 Trigger 仍分别校验 payload、Actor 身份、Goal 访问范围与当前 Run/等待身份。Worker 的 `workerId`/`generation` 是进程来源身份，不是 Goal 身份；PID 只作退出观察，不作恢复授权或所有权证明。 [S2, S5, S6, S8, S12, S13, S20, S21]
- D5 — 业务回复只携带完成后续处理所需的关联身份和结果：progress 标识 Run 与当前状态，完成答复来自已持久化的最终助手 `answer` 消息，失败与取消不转发 Runtime 诊断正文。权限、交互、取消与恢复都关联匹配的 Goal、Run、请求或 Worker 退出事件；状态不匹配时保留未路由，不解除其它等待。 [S2, S6, S12, S13, S16, S17, S18, S20, S21, S22]
- D6 — Trigger ID 是事件唯一身份，不是幂等重试键。重复 ID 冲突且不回放旧结果；新 ID 是新事件，可能重复工作。已持久接收但未路由的事件由 Supervisor 从本地存储恢复处理，不要求来源重新提交；这不提供 exactly-once 保证。 [S2, S5, S9, S15, S16, S17, S18]

## Guardrails

- 不把 Goal 配置、Profile、Prompt、上下文协议、执行策略或权限上限塞进外部 work payload；只将 Worker 可构造所需的最小工作材料传给它。 [S2, S6, S7, S12, S14]
- 不把 Goal ID、Worker ID、Worker generation 与 PID 混为同一身份，也不因 Worker 断开、超时或 PID 变化就释放 Goal 绑定或重放未知副作用。 [S2, S4, S5, S12, S13, S14]
- 不把 Trigger 接收/路由当成 Goal 完成，不将同一 ID 当成可查询旧结果的重试，也不为新 ID 假设去重或 exactly-once。 [S2, S5, S9, S15, S17]
- 不将此工作/控制协议扩展为普通多轮 Session 输入、Steer 或队列控制；Runtime 等待与 Session 输入语义仍归各自领域所有。保留的 `collaboration` 动作标签也不定义任意 JSON payload 或处理行为。 [S2, S5, S22, S23]

## Revisit When

- 引入多 Supervisor、跨机器租约或 Worker 直连时，重新审视 Supervisor 的单写入与路由所有权。
- 需要来源重试幂等、结果查询、exactly-once 或不同的 Goal/Worker 生命周期时。
- 工作 material 增加非文本种类，或普通多轮输入、Steer、队列控制、协作 payload 获得明确契约时。
- Goal 配置、工作区授权上限或 Snapshot 写入权从现有所有者转移时。

## Sources

- S1: `specs/trigger-worker-goal-ownership/spec.md`
- S2: `apps/goal-server/notes/overview.md`
- S3: `packages/runtime/notes/semantics.md`
- S4: `packages/storage/notes/overview.md`
- S5: `packages/storage/notes/semantics.md`
- S6: `packages/runtime/src/trigger.ts`
- S7: `packages/runtime/src/domain.ts`
- S8: `packages/storage/src/trigger-ingress.ts`
- S9: `packages/storage/src/trigger-store.ts`
- S10: `packages/storage/src/trigger-work-publication.ts`
- S11: `packages/storage/src/trigger-goal-publication.ts`
- S12: `apps/goal-server/src/runtime/worker-process.ts`
- S13: `apps/goal-server/src/runtime/worker-scheduler.ts`
- S14: `apps/goal-server/src/worker-process-entry.ts`
- S15: `packages/storage/test/trigger-contract.test.ts`
- S16: `packages/storage/test/trigger-ingress.test.ts`
- S17: `packages/storage/test/trigger-store.test.ts`
- S18: `packages/storage/test/trigger-goal-publication.test.ts`
- S19: `apps/goal-server/test/worker-scheduler.test.ts`
- S20: `apps/goal-server/test/worker-permission.integration.test.ts`
- S21: `apps/goal-server/test/worker-interaction.integration.test.ts`
- S22: `project-memory/features/human-interaction.md`
- S23: `project-memory/features/streaming-session.md`

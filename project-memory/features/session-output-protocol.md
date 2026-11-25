---
feature: session-output-protocol
status: active
summary: 用单一类型化会话输出区分生成、候选、正式消息与 Run 结算，并让正式消息具备稳定身份、来源与有界只读查询
source_spec: specs/session-output-protocol/
distilled_at: 2026-10-21
reviewed_at: 2026-11-25
tags: [session-output, message-identity, message-source, candidate-preview, source-dedup, bounded-query, wire-protocol, sse, reasoning-stream]
authorities: [packages/runtime/src/session-output.ts, packages/runtime/src/session-stream.ts, packages/runtime/src/session-message-query.ts, packages/runtime/src/domain.ts, packages/runtime/src/goal-message.ts, packages/runtime/src/runner.ts, packages/model-execution/src/summary-preview.ts, packages/model-request/src/process-message-dedup.ts, packages/browser/src/browser-goal-routes.ts, packages/browser/src/browser-projection.ts, packages/web-contracts/src/session.ts, packages/web-contracts/src/wire.ts]
---

# 会话输出协议与正式消息

## Purpose

- 把同一 Goal 的输入结果、公开生成、公开原生推理流、正式消息、工具活动、人工交互与 Run 结算组织为一条类型化会话输出，让消费者能区分“正在生成”“候选待确认”“已保存消息”“Run 已完成”。 [S1, S2, S3, S18]
- 让正式消息在刷新、重试或切换 Run 后仍可定位，并为最终答复候选提供始终未确认的流式逐段预览、保存后直接推送正文投影与按稳定身份的有界只读查询。 [S1, S2, S6, S17]

## Durable Decisions

- D1 — 正式消息身份与单调位置在所属提交边界分配：每条真实消息保存 `messageId`、`runId`、Run 内 `position`、角色、助手用途（process／answer／notice）与来源判别式；身份不由正文哈希或数组位置推导，同源重试复用原身份，不同来源同文保留为两条消息；同一次模型调用产生的过程正文以先于对应决定生效的已提交事实锚定，确保单 Run 内消息位置单调。 [S1, S2, S4, S10, S19]
- D2 — 消息通知只在保存成功后发布并直接推送最终答复投影：`message_committed` 携带 `messageId`、提交修订、被替换的 `previewId` 以及最终答复的有界 Activity 消息投影，重复通知只更新同一条消息，页面收到事件即可原位接管而无需回读 Snapshot 或 Activity；保存结果不明时先按来源读取核对，不得用新身份绕过不确定提交。 [S1, S2, S3, S11, S17]
- D3 — 完成候选预览只暴露已声明的单一字段并支持流式逐段预览：仅在 Decide 请求声明 `system_complete_task` 且工具身份可靠时投影顶层 `summary` 字符串，真实流式与整块供应商统一按解码后字段值给出 `startOffset`；单条预览与活动流消息投影公开正文上限统一对齐 64,000 UTF-16 code unit，超限只停止增加公开正文并在截断时显式提示而不取消生成。 [S1, S2, S7, S13, S17, S23]
- D4 — 预览未确认、候选作废与正式结算三者分离：拒绝、取消、失败、被替代或歧义只作废对应预览且不等同 Run 失败；Normal 与 Plan 的最终 `complete` 取消额外 `completion_review` 模型审核，经确定性校验与提交门保存后即以正式消息结算候选，中间阶段 `run_stage_complete` 仍保留原有模型审核，阶段接受只产生过程正文。 [S1, S2, S5, S11, S17]
- D5 — 过程正文按模型调用来源去重：只有本次请求实际选入、协议身份匹配且已结算的原生交换才覆盖同源过程正文，覆盖以 `modelCallId` 关联而非比较正文字符串；交换未结算、被预算淘汰或模型身份切换时保留仍在对话预算范围内的正文。 [S1, S2, S8, S16]
- D6 — 消息查询按稳定身份分页且有界：首批由服务端确定 `throughMessageId` 固定读取范围，`afterMessageId` 定位起点，默认 50 条、最多 100 条；单条正文每次最多 64,000 UTF-16 code unit 并返回实际范围、截断标记与后续位置，不拆 Unicode 代理项。 [S1, S2, S6, S12]
- D7 — 统一输出 wire 契约：会话输出是可辨识判别联合（`state_sync`／`input_result`／`generation_event`／`message_committed`／`tool_activity`／`interaction_required`／`interaction_settled`／`run_status`／`run_result`／`stream_fault`／`commit_boundary`／`closed`）；实时 cursor 与持久化提交修订语义分离，wire 只做受授权序列化与边界校验，不反向推断 Runtime 状态。 [S1, S2, S3, S9, S15, S24]
- D8 — 公开正文流与公开原生推理流按来源键与块内偏移交付：`text_delta` / `text_invalidated` 与 `reasoning_delta`（浏览器 SSE 对应 `assistant_text_delta` / `assistant_reasoning_delta`）携带 Runtime 稳定来源键与块内 UTF-16 起始偏移；未见来源仅由位置 `0` 开启，位置跳跃或部分重叠终止当前观察并重同步；原生推理流经独立通道投递并参与同 Run 同来源背压合并，不写入持久化正式消息，结构化协议 JSON 与工具参数仍留在非公开通道。 [S3, S18, S20, S21, S22, S24, S25]

## Guardrails

- 预览不进入 Snapshot、不进入模型上下文，不授权工具、不代替审批、不充当完成证据；已提交正文不可被迟到分片改写，同源重试不增消息。 [S1, S2, S7, S17]
- 受理不等于应用、模型结束不等于正式消息或 Run 完成、工具实时返回不等于 Observation 已提交；waiting 不得发布 completed，Run 终态按 `runId` 归并。 [S1, S2, S3]
- 读取故障与背压只报告为 `stream_fault`，不得撤销真实提交、自动重发输入或自动恢复执行；当前不承诺 token exactly-once 与跨重启 cursor 续传。 [S1, S2, S14, S20]
- 演进说明与现存限制：原“逐字增量预览尚未在真实流式供应商上接通”的限制已解除（现已支持流式逐段 `summary` 预览与 `message_committed` 直接推送正文投影）；`action-approval-revision` 的修订／恢复引用与 PTC 父程序身份已在组合交付中复核（按最终获批版本执行并结算正式答复）；公开原生推理流仅作实时观察，不进入持久化消息查询。 [S2, S17, S25]

## Revisit When

- 需要跨重启 cursor 续传或 token exactly-once 语义时。
- 引入图片、MCP、子代理等新的公开内容块，或需要持久化原生推理流历史时。
- `action-approval-revision` 合入、参数修订可能触发候选作废或替换时。
- 正式消息 Schema、来源判别式或会话输出联合需要新增成员时。

## Sources

- S1: `specs/session-output-protocol/spec.md`
- S2: `specs/session-output-protocol/plan.md`
- S3: `packages/runtime/src/session-output.ts`
- S4: `packages/runtime/src/domain.ts`
- S5: `packages/runtime/src/runner.ts`
- S6: `packages/runtime/src/session-message-query.ts`
- S7: `packages/model-execution/src/summary-preview.ts`
- S8: `packages/model-request/src/process-message-dedup.ts`
- S9: `packages/browser/src/browser-goal-routes.ts`
- S10: `packages/runtime/test/message-identity.test.ts`
- S11: `packages/runtime/test/candidate-message-commit.test.ts`
- S12: `packages/runtime/test/session-message-query.test.ts`
- S13: `packages/model-execution/test/summary-preview.test.ts`
- S14: `packages/runtime/test/session-output-recovery.test.ts`
- S15: `packages/browser/test/browser-session-output.test.ts`
- S16: `packages/model-request/test/process-message-dedup.test.ts`
- S17: `specs/final-completion-streaming/spec.md`
- S18: `specs/runtime-web-text-streaming/spec.md`
- S19: `specs/agent-rendering-settlement/spec.md`
- S20: `packages/runtime/src/session-stream.ts`
- S21: `packages/runtime/src/goal-message.ts`
- S22: `packages/browser/src/browser-session-port.ts`
- S23: `packages/browser/src/browser-projection.ts`
- S24: `packages/web-contracts/src/wire.ts`
- S25: `packages/runtime/test/session-output.test.ts`

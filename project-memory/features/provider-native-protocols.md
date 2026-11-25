---
feature: provider-native-protocols
status: active
summary: Anthropic 走原生 Messages、Google 投影迁入 wire 包、协议按模型声明分发，并在覆盖矩阵全绿后删除 pi-ai
source_spec: specs/provider-native-protocols/
distilled_at: 2026-11-17
reviewed_at: 2026-11-25
tags: [llm, anthropic-messages, google-generate-content, thinking-signature, pi-ai-removal, protocol-dispatch, coverage-matrix]
authorities: [packages/wire-anthropic-messages/src/index.ts, packages/wire-google-generate-content/src/index.ts, packages/llm-adapters/src/anthropic.ts, packages/llm-adapters/src/google.ts, packages/llm-google/src/gemini.ts, packages/llm-adapters/test/dispatch-rejection.test.ts, packages/storage/test/goal-snapshot-current.test.ts]
supersedes: [project-memory/features/llm-component-extraction.md]
---

# 原生协议接入与 pi-ai 移除

## Purpose

- 让 Anthropic 与 Google 各自走原生线格式，并用覆盖矩阵证明功能不减少后再删除 pi-ai。 [S1]

## Durable Decisions

- D1 — Anthropic 走原生 Messages：请求、SSE 分帧、事件映射与协议错误码由 `wire-anthropic-messages` 提供；thinking 签名按块保存并原样回放，正文不混入推理文本。 [S1, S2]
- D2 — 原生续接身份归适配器、续接载荷归 wire：适配器声明端点与认证，wire 产出可回放载荷；不用 chat 翻译路径。 [S1, S2]
- D3 — Google 只做搬移：schema 投影与空值哨兵原样进入 `wire-google-generate-content`，`llm-google` 保留为薄适配器，不再包含投影代码。 [S1, S3, S4, S5]
- D4 — 协议按模型声明分发：Goal 选择记录 `protocol` 取代 `executionApi`，随快照往返；恢复后按注册表分发给对应 wire。 [S1, S6, S7, S9]
- D5 — 删除以矩阵为前提：pi-ai 与其余 LLM SDK 只在覆盖矩阵无缺口时删除，并保留可回滚提交点。 [S1, S8]
- D6 — 缺失协议明确失败：模型声明的协议没有对应 wire 时直接失败并指明缺失协议，不回退到其它协议或 chat 翻译。 [S1, S6]

## Guardrails

- 不得在覆盖矩阵存在缺口时删除 pi-ai。 [S1]
- 不得为缺失协议静默降级到 chat 翻译。 [S1]
- 不得在 wire 包内引入供应商分支。 [S1]
- 不得借搬移机会改写 Gemini 投影规则或改写既有断言。 [S1]

## Revisit When

- 需要接入新协议（例如 OpenAI Responses）或新的推理/缓存语义时。
- Anthropic 提示缓存等扩展能力需要在 wire 层表达时。
- 覆盖矩阵的模型清单与真实供应商能力发生漂移时。

## Sources

- S1: `specs/provider-native-protocols/spec.md`
- S2: `packages/wire-anthropic-messages/src/index.ts`
- S3: `packages/wire-google-generate-content/src/index.ts`
- S4: `packages/llm-google/src/gemini.ts`
- S5: `packages/llm-adapters/src/google.ts`
- S6: `packages/llm-adapters/src/anthropic.ts`
- S7: `packages/llm-adapters/src/registry.ts`
- S8: `packages/llm-adapters/test/dispatch-rejection.test.ts`
- S9: `packages/storage/test/goal-snapshot-current.test.ts`

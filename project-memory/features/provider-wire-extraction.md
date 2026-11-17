---
feature: provider-wire-extraction
status: active
summary: LLM 层按职责拆为 llm-core、model-catalog、wire-*、llm-adapters 与 llm，线格式按协议成包，供应商事实进适配器，删除全部 LLM SDK 改 fetch 与自解析 SSE
source_spec: specs/provider-wire-extraction/
distilled_at: 2026-11-17
reviewed_at: 2026-11-17
tags: [llm, wire-format, chat-completions, provider-adapter, model-catalog, sse, sdk-removal, dependency-direction]
authorities: [packages/llm-core/src/index.ts, packages/model-catalog/src/index.ts, packages/wire-chat-completions/src/index.ts, packages/llm-adapters/src/registry.ts, packages/llm-adapters/src/configured-catalog.ts, packages/llm/src/default-adapters.ts, scripts/check-dependencies.mjs, packages/llm-adapters/test/coverage-matrix.test.ts]
---

# 线格式拆包与供应商适配层

## Purpose

- 把协议实现、供应商事实与目录计算拆成互不越界的包，使新增供应商只改一个适配器文件、新增协议只加一个 wire 包，并移除全部 LLM SDK。 [S1, S2]

## Durable Decisions

- D1 — 五层职责与依赖方向：`llm-core` 只放契约词汇；`model-catalog` 只做合并、排序、可选性与降级；`wire-*` 只放线格式；`llm-adapters` 每家一个文件；`llm` 只保存默认装配。依赖方向为 `llm-core ← model-catalog ← llm-adapters ← llm`，`wire-*` 只依赖 `llm-core`。 [S1, S2, S5, S6, S7]
- D2 — 线格式按协议成包：不建 `wire-openai`，也不建单一多协议包；同厂不兼容的两条线分属两个包。 [S1, S2, S9]
- D3 — 供应商事实归适配器，目录不 import 协议：`model-catalog` 不得依赖 `wire-*` 或 `llm-adapters`，"协议是否已实现"由组合根注入；`wire-*` 不得依赖 `model-catalog`。 [S1, S2, S7]
- D4 — 自定义兼容供应商与内置同构：由配置生成 `CatalogSource`，与内置供应商走同一条适配器路径，不新增专门适配器文件。 [S1, S2, S3]
- D5 — 移除 SDK 与分层错误：全部改为 fetch 与自解析 SSE；通用传输分类留在 `llm-core`，协议特有错误码归各自 wire 包。 [S1, S2, S4, S9]
- D6 — 等价迁移靠夹具：预录 SSE fixture 逐帧比对、请求 golden 逐字段比对，迁移不得改变任何既有供应商的可观察请求形态。 [S1, S2, S8]

## Guardrails

- 供应商差异不得写进 wire 包；wire 包不得持有端点、凭据或供应商分支。 [S1]
- 不得为尚未使用的协议提前建包。 [S1]
- 不得让目录 import wire 判断可选性，也不得让 wire 依赖目录。 [S1, S7]
- 迁移不得改变既有供应商的请求字段、块顺序与工具调用组装。 [S1]

## Revisit When

- 需要 OpenAI Responses API 或新的线格式时（应新增独立 wire 包，不并入既有包）。
- 供应商出现无法用现有协议包承载的形态时。
- 目录需要缓存或后台刷新时（当前明确不做）。

## Sources

- S1: `specs/provider-wire-extraction/spec.md`
- S2: `packages/llm-adapters/src/registry.ts`
- S3: `packages/llm-adapters/src/configured-catalog.ts`
- S4: `packages/llm/src/default-adapters.ts`
- S5: `packages/llm-core/src/index.ts`
- S6: `packages/model-catalog/src/index.ts`
- S7: `scripts/check-dependencies.mjs`
- S8: `packages/llm-adapters/test/coverage-matrix.test.ts`
- S9: `packages/wire-chat-completions/src/index.ts`

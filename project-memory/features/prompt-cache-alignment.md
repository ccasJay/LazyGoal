---
feature: prompt-cache-alignment
status: active
summary: "实现 Goal-stable → Epoch-stable → Step-dynamic 三层请求拓扑，并贯通 Goal 级缓存亲和标识、Anthropic system 末尾断点与 Gemini 隐式缓存以最大化前缀缓存命中"
source_spec: specs/prompt-cache-alignment/
distilled_at: 2026-09-03
reviewed_at: 2026-11-25
tags: [prompt-cache, kv-cache, prompt-topology, cache-affinity, cache-breakpoint, token-budget, stateless-render]
authorities: [packages/agent/notes/overview.md, packages/model-view/src/model-inference-view.ts, packages/model-request/src/render.ts, packages/prompt-bundle/src/step-prompt/agent-decision@1.njk, packages/model-call/src/model-call.ts, packages/wire-chat-completions/src/request.ts, packages/wire-anthropic-messages/src/request.ts, packages/llm-adapters/src/openai-compatible.ts]
---

# Prompt Cache Alignment

## Purpose

- 构建面向大语言模型 KV 缓存对齐的三层请求拓扑，固化高生命周期前缀并隔离浮动水位，同时按连接能力透传 Goal 级缓存亲和标识与执行 Step 的 system 末尾断点，使长任务多轮步骤共享前缀并保持纯函数无状态恢复契约。 [S1, S2, S7]

## Durable Decisions

- D1 — 提升 Approved Task Contract（`objective` 与带索引编号的 `completionCriteria`）至 `Goal-stable` 根前缀（System Message），在整个执行阶段跨步 100% 逐字相同（注：该任务前缀放置在后续 prompt-context-layering 中进一步演进为动态 section）。 [S1, S2, S3, S5]
- D2 — 隔离 `Epoch-stable` 中间前缀的微观 Token 水位（`inputTokens` 与 `remainingTokens`），仅在超限时注入离散 `checkpointRequired: true` 信号，保证同一 Epoch 内对话消息前缀 100% 逐字固定。 [S1, S2, S3, S4]
- D3 — 精简 `Step-dynamic` 尾部控制消息为纯增量 `StepDynamicPayload`，彻底剔除重复的 `intent`、`task`、`contextEpoch` 及内部 `budget` 报告，降低单次传输开销与注意力干扰。 [S1, S2, S3, S4]
- D4 — 保持 `renderRequest` 的纯函数无状态特性，断点恢复完全基于已持久化 Snapshot 与 Trajectory committed boundary，不依赖任何外部有状态连接。 [S1, S2, S4, S6]
- D5 — Goal 级缓存亲和标识与端点投影：`callModel` 根据 Goal 身份注入 `LLMRequest.promptCacheAffinity`（等于 `goalId`，同一 Goal 跨 Run 保持一致，无 Goal 身份时省略）；连接工厂按规范化官方端点声明亲和能力（`openai-compatible` 仅对 `https://api.mistral.ai/v1` 启用，OpenAI/OpenRouter 仅对各自官方端点启用），Chat Completions 线格式在流式与非流式下对 Mistral/OpenAI 在请求体写入 `prompt_cache_key`、对 OpenRouter 在请求头写入 `x-session-id`，未声明支持或空值时省略。 [S7, S8, S9, S11]
- D6 — Anthropic 执行 Step system 末尾断点与 Gemini 隐式缓存：`model-request` 在最终执行 Step 的非空 system 末尾设置独立逻辑断点 `promptCacheBreakpoints: [{ after: "system" }]`（完成审查及其他调用默认省略）；Anthropic 官方连接在流式与非流式下将其投影为合并后 system 文本块的 `cache_control: { type: "ephemeral" }` 并在适配边界将普通输入、缓存写入与缓存读取合并计入总输入（缓存读取量继续单独报告）；Google GenerateContent 收到亲和标识或断点时沿用隐式缓存并省略 `cachedContent`。 [S4, S7, S10, S12]

## Guardrails

- 尾部 Step-dynamic 消息严禁重复全量序列化已在 System Message 声明的任务契约与目标。 [S1, S2, S4]
- 严禁将微观浮动 Token 数字或动态时间戳注入 Goal-stable 或 Epoch-stable 前缀。 [S1, S2, S3, S4]
- Tool Action 必须将参数放置于 `input` 对象中，严禁将工具参数平铺在 `action` 顶层。 [S2, S5]
- 恢复后的首次请求必须与同状态中断前生成的请求完全幂等。 [S1, S2, S6]
- 缓存亲和与断点投影严格按连接能力与规范化官方端点启用，不得按模型名或连接别名猜测，也不得在未知网关强行注入额外字段。 [S7, S9, S10, S11]

## Revisit When

- 引入支持会话级持久连接（Stateful Session API）的专属模型运行时时。
- 任务执行期支持动态重协商或运行时增加 Completion Criterion 时。
- 需要接入 Gemini 显式 `cachedContent` 资源生命周期管理或新增多位置显式缓存断点时。

## Sources

- S1: `specs/prompt-cache-alignment/requirements.md`
- S2: `specs/prompt-cache-alignment/design.md`
- S3: `packages/model-view/src/model-inference-view.ts`
- S4: `packages/model-request/src/render.ts`
- S5: `packages/prompt-bundle/src/step-prompt/agent-decision@1.njk`
- S6: `packages/model-request/test/prompt-cache-alignment.test.ts`
- S7: `specs/prompt-cache-affinity/spec.md`
- S8: `packages/model-call/src/model-call.ts`
- S9: `packages/wire-chat-completions/src/request.ts`
- S10: `packages/wire-anthropic-messages/src/request.ts`
- S11: `packages/llm-adapters/src/openai-compatible.ts`
- S12: `packages/wire-google-generate-content/test/request.test.ts`


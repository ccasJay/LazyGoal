---
feature: prompt-cache-affinity
status: proposed
risk: medium
created_at: 2026-11-18
delivered_at: null
supersedes: []
superseded_by: null
---

# 提示词缓存亲和性契约

## 目标与范围

Goal 执行的每次模型请求携带该 Goal 的稳定缓存亲和标识，使支持该机制的供应商把它用于缓存路由，同一 Goal 的全部 Run 与续聊共用同一标识。
不实现缓存断点、TTL、缓存写入计量与用量归一化，不改变任何指标数值或持久化结构；Anthropic 与 Google 不投影该标识。

## 结构图

```mermaid
flowchart TD
    G["Goal 执行路径"]
    R["LLMRequest.promptCacheAffinity<br/>取值 = goalId"]
    W{"线格式投影"}
    C["chat-completions<br/>请求体 prompt_cache_key"]
    A["anthropic-messages<br/>不投影"]
    B["google-generate-content<br/>不投影"]
    P["供应商缓存路由"]
    N["缓存行为保持现状"]
    T["Diagnostic Trace<br/>保留原值"]

    G -->|"发起调用"| R
    R --> W
    W -->|"已声明支持"| C
    W -->|"无客户端标识"| A
    W -->|"无请求级标识"| B
    C --> P
    A --> N
    B --> N
    R -.->|"请求记录"| T
```

## 用户故事

- **S1** 作为 Goal 执行路径，我希望每次模型请求携带该 Goal 的稳定亲和标识，以便支持的供应商把同一 Goal 的请求路由到同一份缓存。
- **S2** 作为仓库维护者，我希望该标识只影响出站请求投影，以便它能在不改变用量与指标的前提下独立验收与回退。

## 验收标准

| ID | 故事 | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|---|
| R1.1 | S1 | 事件 | Goal 执行发起一次模型调用时 | 出站请求的 `promptCacheAffinity` 等于该 Goal 的 `goalId` | `npx tsx --test packages/model-call/test/*.test.ts` |
| R1.2 | S1 | 状态 | 同一 Goal 的后续 Run 或续聊再次发起调用时 | 仍然使用同一 `goalId` 作为该值 | `npx tsx --test packages/model-call/test/*.test.ts` |
| R1.3 | S2 | 可选 | 调用方未提供该值时 | 请求省略该字段，不写空字符串或占位值 | `npx tsx --test packages/model-call/test/*.test.ts` |
| R2.1 | S1 | 事件 | Chat Completions 请求体构造且请求带有该值时 | 请求体写入 `prompt_cache_key`，值原样透传 | `npx tsx --test packages/wire-chat-completions/test/*.test.ts` |
| R2.2 | S2 | 可选 | 请求未带该值时 | 请求体不包含 `prompt_cache_key` | `npx tsx --test packages/wire-chat-completions/test/*.test.ts` |
| R2.3 | S1 | 状态 | 调用以流式方式发起时 | 流式请求体同样携带该值，且响应解析与现有流结构不变 | `npx tsx --test packages/wire-chat-completions/test/*.test.ts` |
| R3.1 | S2 | 异常 | 协议为 Anthropic Messages 时 | 请求体不新增 `cache_control` 或其他缓存字段 | `npx tsx --test packages/wire-anthropic-messages/test/*.test.ts` |
| R3.2 | S2 | 异常 | 协议为 Google GenerateContent 时 | 请求体不新增 `cachedContent` 或其他缓存字段 | `npx tsx --test packages/wire-google-generate-content/test/*.test.ts` |
| R3.3 | S1 | 状态 | 连接来自配置的 openai-compatible 实例时 | 与内置 Chat Completions 供应商同样投影 `prompt_cache_key` | `npx tsx --test packages/llm-adapters/test/*.test.ts` |
| R4.1 | S2 | 状态 | 记录诊断请求时 | 该值按原样保留在请求记录中，不被脱敏替换 | `npx tsx --test packages/model-call/test/*.test.ts` |

组合：Goal 执行到 Chat Completions 请求体的完整投影（`npm test`，在最终验证阶段执行）。

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| `LLMRequest.promptCacheAffinity?: string` 由 `callModel` 填入 `context.goalId` | `callModel` 是 Goal 身份与出站请求的唯一交汇处，请求装配层无需感知供应商缓存 | 复用既有 `sessionId`（值同为 `goalId`）：它承载原生对话续接语义，合并会让缓存路由与对话身份无法独立演进或独立关闭 |
| 以「亲和性」而非「键」命名该契约 | 供应商文档将其定义为提高命中概率的提示，OpenAI 在 GPT-5.6 之后更把它降级为计费分组而非命中优化 | `promptCacheKey` 绑定单一供应商字段；`PromptCachePolicy` 对象承载尚未实现的断点与 TTL |
| 仅 chat-completions 投影为 `prompt_cache_key`，Anthropic 与 Google 忽略该值 | 两家都没有客户端可指定的缓存标识：Anthropic 用 `cache_control` 断点加服务端前缀哈希，Google 用显式缓存资源或默认开启的隐式缓存 | 为 Anthropic 投影顶层 `cache_control`：那是「开启缓存」而非亲和性，会产生 1.25x 写入费用，且用量归一化未修时命中率会显示错误值 |
| 缺省即不发送：无值时不写空字符串或占位值；无 Goal 身份的调用路径（GEPA 反射、评测适配器）不设置该值 | 空字符串在供应商侧不是有效标识且会掩盖「未启用」；这些路径没有 Goal 身份，缓存分组策略尚未定义 | 增加供应商能力标志位；为无 Goal 身份路径生成合成标识 |
| 请求侧亲和标识归本 Spec，前缀稳定性归 `prompt-cache-alignment`，用量记录与命中率投影归 `model-usage-recording` 与 `session-metrics-projection` | 三份既有 Spec 均已实现且各自拥有数据归属，本 Spec 只新增出站字段，可与之并行验收 | 在本 Spec 内一并修改用量语义或指标公式 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| medium | 跨包公共接口 `LLMRequest` 新增字段，并改变所有 Goal 调用的出站请求体；严格的 openai-compatible 网关可能拒绝未知字段 | 在真实第三方网关发起付费请求前需显式授权 |
| low | 该值取自 `goalId`，会随请求进入 Diagnostic Trace 与模型输入记录 | 无 |
| low | 该值只是提示，本 Spec 不使缓存命中可观测 | 无 |

否定性保证：不改变 `cacheHitRate`、token 用量、缓存写入计费与任何持久化结构；不发送 `cache_control`、`cachedContent` 或 `stream_options`。

## 任务

- [ ] //TODO 1. 在共享请求契约新增可选 `promptCacheAffinity` 并补齐中文 TSDoc 与最小示例 → R1.3；检查：`npx tsc --noEmit`
- [ ] //TODO 2. 在有 Goal 身份的调用路径上以 `goalId` 填充该字段 → R1.1、R1.2、R1.3；检查：`npx tsx --test packages/model-call/test/*.test.ts`
- [ ] //TODO 3. 让 Chat Completions 非流式请求体投影 `prompt_cache_key`，无非空值时省略 → R2.1、R2.2；检查：`npx tsx --test packages/wire-chat-completions/test/*.test.ts`
- [ ] //TODO 4. 让流式请求体同样携带该字段且保持现有流结构 → R2.3；检查：`npx tsx --test packages/wire-chat-completions/test/*.test.ts`
- [ ] //TODO 5. 确认配置的 openai-compatible 连接走同一投影 → R3.3；检查：`npx tsx --test packages/llm-adapters/test/*.test.ts`
- [ ] //TODO 6. 固定 Anthropic Messages 忽略该字段的行为 → R3.1；检查：`npx tsx --test packages/wire-anthropic-messages/test/*.test.ts`
- [ ] //TODO 7. 固定 Google GenerateContent 忽略该字段的行为 → R3.2；检查：`npx tsx --test packages/wire-google-generate-content/test/*.test.ts`
- [ ] //TODO 8. 确认诊断请求记录保留该值原样 → R4.1；检查：`npx tsx --test packages/model-call/test/*.test.ts`
- [ ] //TODO 9. 同步 `llm-core`、`wire-chat-completions` 与 `llm-adapters` 的 overview 与语义表 → R2.1；检查：`npm run check:docs`

## 执行记录

- 状态：未执行
- 验证：-
- 结果：-
- 未决：无

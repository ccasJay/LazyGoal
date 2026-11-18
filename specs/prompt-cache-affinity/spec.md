---
feature: prompt-cache-affinity
status: proposed
risk: medium
created_at: 2026-11-18
delivered_at: null
supersedes: []
superseded_by: null
---

# 提示词缓存亲和性与断点

## 目标与范围

首版为 Mistral、OpenAI 和 OpenRouter 投影 Goal 级缓存亲和标识，为 Anthropic 投影执行 Step 的 system 末尾断点，并沿用 Gemini 的隐式缓存行为。
真实调用验收使用当前 Mistral 官方连接，其他供应商通过本地请求体与请求头测试验收。

## 结构图

```mermaid
flowchart LR
    G["Goal 模型调用"] --> A["共享请求 · Goal 亲和标识"]
    A --> P{"按连接能力投影"}
    P -->|"Mistral / OpenAI 官方端点"| O["请求体 · prompt_cache_key"]
    P -->|"OpenRouter 官方端点"| R["请求头 · x-session-id"]
    S["执行 Step 请求装配"] --> B["共享断点 · system 末尾"]
    B --> P
    P -->|"Anthropic 官方端点"| C["system 文本块 · cache_control"]
    P -->|"缺省或能力未声明"| N["沿用连接的默认缓存行为"]
```

## 用户故事

- **S1** 作为 Goal 执行者，我希望同一 Goal 的模型调用携带稳定亲和标识，以便支持的供应商按 Goal 分组。
- **S2** 作为维护者，我希望缓存投影遵循连接声明与既有诊断边界，以便接入不同供应商时维持请求兼容。
- **S5** 作为 Goal 执行者，我希望显式标记执行 Step 的 system 前缀终点，以便支持的供应商复用相同前缀。

## 验收标准

| ID | 故事 | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|---|
| R1.1 | S1 | 事件 | Goal 发起模型调用 | 传给 Adapter 的 `promptCacheAffinity` 等于该 Goal 的 `goalId` | `npx tsx --test packages/model-call/test/*.test.ts` |
| R1.2 | S1 | 状态 | 同一 Goal 跨 Run 或续聊，或另一 Goal 发起调用 | 同一 Goal 保持同值，不同 Goal 使用各自标识 | Goal 执行集成测试 |
| R1.3 | S1 | 可选 | 调用缺少 Goal 身份且调用方未显式提供亲和标识 | 共享请求省略该字段 | 模型调用与直接 Adapter 调用测试 |
| R2.1 | S1 | 事件 | 声明支持亲和性的 Chat Completions 连接收到非空标识 | Mistral 与 OpenAI 在请求体原样发送 `prompt_cache_key`，OpenRouter 在请求头原样发送 `x-session-id` | `npx tsx --test packages/wire-chat-completions/test/*.test.ts` |
| R2.2 | S2 | 可选 | Chat Completions 请求缺少亲和值、值为空，或连接未声明支持 | 省略本功能的 `prompt_cache_key` 与 `x-session-id` 投影 | Chat Completions 请求体测试 |
| R2.3 | S2 | 状态 | 支持亲和标识的调用采用流式方式 | 应用同一亲和标识投影规则，并沿用原有 `includeUsage` 与流响应行为 | Chat Completions 流式请求及响应测试 |
| R3.1 | S2 | 状态 | Anthropic Messages 收到亲和标识但没有可投影的断点 | 沿用原有 system 编码，省略 `cache_control` | Anthropic 请求体测试 |
| R3.2 | S2 | 状态 | Google GenerateContent 收到亲和标识或断点 | 继续使用隐式缓存，请求省略 `cachedContent` | Google 请求体测试 |
| R3.3 | S2 | 状态 | 解析连接能力 | 现有 openai-compatible 工厂只为 `https://api.mistral.ai/v1` 启用亲和性；OpenAI、OpenRouter 和 Anthropic 工厂只为各自官方端点启用相应能力；按规范化 Base URL 判定 | `npx tsx --test packages/llm-adapters/test/*.test.ts` |
| R4.1 | S2 | 状态 | 记录 Goal 模型请求诊断 | 通过 Trace 外层 `goalId` 关联亲和标识，模型输入记录沿用现有结构 | `npx tsx --test packages/model-call/test/llm-diagnostic-trace.test.ts packages/model-call/test/model-input-recording.test.ts` |
| R5.1 | S5 | 事件 | 装配最终执行 Step 请求 | 非空 system 消息末尾生成一个逻辑断点；完成审查及其他调用默认省略 | `npx tsx --test packages/model-request/test/*.test.ts` |
| R5.2 | S5 | 事件 | Anthropic 官方连接收到可映射的 system 断点 | 流式和非流式均在 system 末尾的 text 块写入 `cache_control: { type: "ephemeral" }`，正文与顺序保持一致；响应总输入计入普通输入、缓存写入与缓存读取，读量继续单独报告 | Anthropic 请求构造、mock HTTP 和流式／非流式用量 fixture |

组合：执行 `npm test` 验证跨 Run 与 Provider 投影。使用当前 Mistral 官方连接和固定合成 Prompt，在同一 Goal 下发起两次限量真实模型调用，验证请求成功及出站 key 一致，记录供应商返回的缓存 token（若有）。

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| `LLMRequest.promptCacheAffinity?: string` 由 `callModel` 根据 Goal 身份注入 | 稳定标识由 Goal 调用层提供，各连接自行映射 | 复用 `sessionId` 会耦合会话身份与缓存分组 |
| 连接工厂声明亲和投影方式，Chat Completions 线格式负责请求体或请求头编码 | Mistral 与 OpenAI 接受调用方分组值；OpenRouter 将会话值用于上游粘性路由。[Mistral Chat API](https://docs.mistral.ai/api/endpoint/chat) · [OpenAI 缓存文档](https://developers.openai.com/api/docs/guides/prompt-caching) · [OpenRouter sticky routing](https://openrouter.ai/blog/tutorials/prompt-caching-sticky-routing/) | 按协议、模型厂牌、连接别名推断能力 |
| `model-request` 在最终执行 Step 请求中设置独立的可选 `LLMRequest.promptCacheBreakpoints`，首版只支持一个 `{ after: "system" }` | 按本次请求的逻辑前缀定位，与调用分组及历史索引无关 | 用 Goal 标识选择断点，或使用供应商块索引 |
| Anthropic 保留现有合并后的 system 文本，在单个 text 块上承载断点 | 流式与非流式复用投影，保留现有正文和换行。[Anthropic 缓存文档](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) | 顶层自动断点，由供应商选择落点 |
| Gemini 沿用隐式缓存。显式缓存另行设计资源选择和生命周期 | `cachedContent` 引用已创建的对象，其有效性受模型、内容和 TTL 约束。[Gemini 缓存文档](https://ai.google.dev/gemini-api/docs/caching) | 将 `goalId` 当作缓存资源名 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| medium | 未知网关可能拒绝新增字段，OpenRouter 会优先复用同一上游 | 非 Mistral 的首版验收使用 mock HTTP |
| medium | Anthropic 显式断点可能产生缓存写入费用 | 测试使用替身；正常运行按连接能力投影 |
| medium | 当前 Mistral 托管模型的缓存命中取决于实际前缀、服务端状态和路由 | 仅使用已指定的 Mistral 官方连接做两次限量真实调用 |

Anthropic 在适配边界合并缓存计数后归一化总输入，其他供应商沿用原有解析。指标公式和持久化结构保持现有语义。供应商返回的缓存用量可随实际命中变化。

## 任务

- [x] //TODO 1. 在共享请求契约与 Goal 调用中接入亲和标识并补齐中文 TSDoc → R1.1、R1.2、R1.3、R4.1；检查：`npx tsc --noEmit`
- [x] //TODO 2. 贯通 Mistral、OpenAI 和 OpenRouter 连接声明与流式、非流式亲和投影 → R2.1、R2.2、R2.3、R3.3；检查：`npx tsx --test packages/wire-chat-completions/test/chat-completions.test.ts`
- [x] //TODO 3. 在最终执行 Step 标记 system 末尾并补齐中文 TSDoc → R5.1；检查：`npx tsx --test packages/model-request/test/prompt-cache-alignment.test.ts`
- [x] //TODO 4. 贯通 Anthropic system 断点投影与总输入归一化 → R3.1、R3.3、R5.2；检查：`npx tsx --test packages/wire-anthropic-messages/test/*.test.ts`
- [x] //TODO 5. 新增 Gemini 请求体测试验证隐式缓存路径 → R3.2；检查：`npx tsx --test packages/wire-google-generate-content/test/request.test.ts`
- [x] //TODO 6. 同步受影响模块的 overview 和语义表 → R1.1、R2.1、R3.3、R5.1、R5.2；检查：`npm run check:docs`

## 执行记录

- 状态：failed
- 验证：09bd4e64 · 2026-11-18T17:19:39+08:00
- 结果：R1.1–R5.2 本地相关测试 285/285 通过。Mistral 官方模型两次 HTTP 200，同 Goal 跨 Run 出站 key 一致，缓存读取分别为 0、1664，总输入各 1790。契约生成、类型、文档、依赖和 GEPA 199 项通过；全量 TS 3069/3070，独立脚本 100/101。
- 未决：dev 基线 7eae24f6 可复现两个全量失败：Node 26 下 json-file-write 测试的 FileHandle 未显式关闭，契约目录测试期望 18 个边界而实际为 17。

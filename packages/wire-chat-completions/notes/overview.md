# Chat Completions 线格式模块说明

连接声明支持流式用量请求时，适配器可在流式请求中启用用量尾帧。显式请求的用量选项优先。

流式与非流式按连接能力发送请求体 `prompt_cache_key` 或请求头 `x-session-id`。

## 职责

把 OpenAI Chat Completions 协议转换为 `llm-core` 的中性请求与响应契约。本包不持有端点、凭据与供应商分支：适配器提供完整 URL与请求头，能力开关由模型事实决定。

请求提供诊断标识时仅通过 `X-Client-Request-Id` 请求头发送。长度截断时，已开始工具调用块或参数（即使参数为空）的响应标记为 `tool_arguments`，已收到可见正文的响应标记为 `visible_text`，仅收到推理的响应标记为 `reasoning_only`，没有确认内容的响应保持未知；类型化错误同时保留供应商实报用量。

## 数据流

1. `buildChatCompletionsRequest` / `buildChatCompletionsStreamRequest` 把 `LLMRequest` 与历史消息编码为请求体；
2. `generateChatCompletions` 用 `fetch` 发起非流式调用，校验 HTTP 状态后归一化为 `LLMResponse`；
3. `streamChatCompletions` 消费响应体，经 `llm-core` 的 SSE 分帧器逐条映射为 `LLMStreamEvent`，并由 `ChatCompletionsStreamAssembler` 校验终态、组装完成块与唯一 `completed`；
4. 协议特有失败（截断、内容过滤、缺失终态、拒绝、缺少调用身份、非法内容）在这里以稳定分类拒绝；通用传输分类复用 `llm-core`。

## 能力开关

- `nativeStructuredOutput=false`：不发送 `response_format`，正文在可提取时用 `llm-core` 的文本转 JSON 提取与修复归一化；
- `supportsRequiredToolChoice=false`：`tool_choice: "required"` 降级为 `"auto"`；
- `replayReasoningExtensions=true`：把 reasoning 扩展写入续接载荷，供同一供应商回放；
- `reasoningEfforts` 声明连接和模型接受的档位。显式值经校验后编码为 `reasoning_effort`，不支持的值在联网前拒绝。
- `thinkingChunks` 允许响应正文使用文本和 thinking 块。Thinking 归一化为受限 reasoning，同一连接和模型的原生历史可按助手内容块续接。
- `toolCallIds`：缺失供应商调用身份时的分配或拒绝策略，由适配器按供应商事实选择。

## 生命周期与错误

流未收齐可接受终态时不产生 `completed`；已发布分片只用于观察。声明可接受终态的请求可接收同一响应、同一候选的空重复成功终态，已有用量不能冲突；重复帧不产生新块，不重复交付工具。身份不明、冲突终态或追加内容继续拒绝。`length` 永远不是成功终态；类型化错误保留可用的实报用量供诊断，不交付部分决策或工具参数。本层不重发请求或降级协议。上下文窗口拒绝和暂时故障由通用分类决定恢复方式；其余非 2xx 响应以 `ModelRequestFailure` 结算，公开原因只含 HTTP 状态码，不包含响应正文，也不触发模型输出纠错。

## 限制

只实现 Chat Completions；多模态 Part 与连接未声明支持的内容形状会被拒绝。SSE 分帧在 `llm-core`，本包只消费其事件。

## 推理计量

读取 `completion_tokens_details.reasoning_tokens`，按[用量契约](../../llm-core/notes/overview.md)校验，生成总量不变。

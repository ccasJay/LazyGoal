# Chat Completions 线格式语义表

本表只概括本模块负责的概念；字段、事件顺序与错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 推理计量 | 提取实报的推理子集。 | [Chat Completions 线格式](../README.md) | [源码](../src/events.ts) |
| 请求构造 | 把中性请求与历史消息编码为 Chat Completions 请求体，只发送本次显式声明的字段。 | [Chat Completions 线格式](../README.md) | [请求构造](../src/request.ts) |
| 流式请求 | 在请求体上追加 `stream` 与可选 `stream_options.include_usage`。 | [Chat Completions 线格式](../README.md) | [请求构造](../src/request.ts) |
| 事件映射 | 把 SSE 数据帧转换为块开始、增量、完成与唯一 `completed`。 | [Chat Completions 线格式](../README.md) | [事件映射](../src/events.ts) |
| 终态校验 | 只接受请求声明的 `stop`／`tool_calls`，拒绝截断、过滤、空流与冲突终态；长度截断区分工具参数（含已开始但空参数的工具块）、可见正文、仅推理和未知；同一响应和候选的空重复成功终态不重复交付。 | [Chat Completions 线格式](../README.md) | [事件映射](../src/events.ts) |
| 调用身份策略 | 供应商未返回调用 ID 时按适配器策略分配或拒绝。 | [Chat Completions 线格式](../README.md) | [事件映射](../src/events.ts) |
| HTTP 拒绝 | 优先区分窗口拒绝与暂时故障；其余 HTTP 拒绝是请求失败，不是输出格式错误。 | [Chat Completions 线格式](../README.md) | [请求结算](../src/client.ts) |
| 协议错误 | 不完整响应与模型拒绝的稳定分类；通用传输分类归 `llm-core`。 | [Chat Completions 线格式](../README.md) | [错误分类](../src/errors.ts) |
| 文本转 JSON 兜底 | 供应商无原生结构约束时，用 `llm-core` 的提取与修复归一化正文。 | [LLM 核心契约](../../llm-core/README.md) | [事件映射](../src/events.ts) |
| SSE 分帧 | 字节流到 `ServerSentEvent` 的增量切分，归 `llm-core`。 | [LLM 核心契约](../../llm-core/README.md) | [SSE 分帧](../../llm-core/src/sse.ts) |
| 缓存亲和投影 | 流式与非流式按连接能力发送请求体 `prompt_cache_key` 或请求头 `x-session-id`。 | [Chat Completions 线格式](../README.md) | [连接投影](../src/client.ts) |
| 推理档位与内容块 | 流式和非流式共用档位校验。Thinking 解析为受限块，并可在同一原生对话身份下回放。 | [Chat Completions 线格式](../README.md) | [请求构造](../src/request.ts)、[事件映射](../src/events.ts) |

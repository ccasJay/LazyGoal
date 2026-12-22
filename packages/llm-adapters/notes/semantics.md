# 供应商适配层语义表

本表只概括本模块负责的概念；字段与错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| Anthropic 容量 | 提供已登记的模型生成上限。 | [供应商适配层](../README.md) | [源码](../src/anthropic.ts) |
| CatalogSource | 供应商目录来源：协议、静态模型与可选在线发现；类型归 `llm-core`。 | [LLM 核心契约](../../llm-core/README.md) | [模型元数据](../../llm-core/src/model-metadata.ts) |
| ProviderModel | 在线发现映射出的统一模型事实；与静态事实共用词表。 | [LLM 核心契约](../../llm-core/README.md) | [模型元数据](../../llm-core/src/model-metadata.ts) |
| 静态目录 | 固化在包内的模型名称、容量与模态事实。 | [供应商适配层](../README.md) | [静态目录数据](../src/static-catalog-data.json) |
| 官方预设 | 由适配器家族与官方端点识别，支持直接选用在线模型。 | [供应商适配层](../README.md) | [预设识别](../src/configured-catalog.ts) |
| 在线发现 | 各供应商端点、认证与分页；成功映射为 `ProviderModel`，失败映射为脱敏目录错误。 | [供应商适配层](../README.md) | [在线发现](../src/catalog-fetchers.ts) |
| 目录降级 | 目录算法在允许的故障下回退静态或配置来源。 | [模型目录](../../model-catalog/README.md) | [目录算法](../../model-catalog/src/model-catalog.ts) |
| OpenCode Go 执行登记 | 已知模型的容量、能力与协议回退；已登记回退为 Chat Completions；在线目录优先选择 Go 模型直接声明的 Chat Completions 或 Responses 协议，并携带已公布的推理档位。 | [供应商适配层](../README.md) | [目录来源](../src/catalog-sources.ts) |
| 适配错误诊断码 | 只分类已知请求和线格式错误，保留既有协议截断码并将其他类型化截断归为 `MODEL_OUTPUT_TRUNCATED`，未知值固定为 `ADAPTER_ERROR`；不调整原异常或重试。 | [供应商适配层](../README.md) | [分类](../src/diagnostic-code.ts) |
| 协议实现清单 | 已实现 wire 的协议集合；分发前校验，未实现时明确失败。 | [供应商适配层](../README.md) | [协议清单](../src/protocols.ts) |
| 执行适配器 | 以线格式实现供应商调用的入口；七家内置供应商全部接入。 | [供应商适配层](../README.md) | [默认注册表](../src/default-registry.ts) |
| 开放注册表 | 供应商标识、协议、目录来源与执行工厂的开放声明。 | [供应商适配层](../README.md) | [注册表](../src/registry.ts) |
| 会话头 | 为支持的供应商在请求上附加稳定会话标识；缺失会话身份时不发送。 | [Chat Completions 线格式](../../wire-chat-completions/README.md) | [请求头](../../wire-chat-completions/src/client.ts) |
| 原生续接身份 | 无凭据的供应商、端点、模型与协议身份；决定历史能否原生回放。 | [供应商适配层](../README.md) | [Chat Completions 适配器](../src/chat-completions-adapter.ts)、[Anthropic 适配器](../src/anthropic.ts) |
| 缓存能力声明 | 仅官方连接启用供应商缓存投影。Mistral／OpenAI 使用请求体 key，OpenRouter 使用粘性路由头，Anthropic 支持 system 断点。 | [供应商适配层](../README.md) | [Mistral 连接](../src/openai-compatible.ts) |
| 推理档位支持 | 按端点、模型和连接声明确定可请求档位，与本次选择分开。 | [供应商适配层](../README.md) | [Mistral 连接](../src/openai-compatible.ts) |
| OpenAI 执行协议 | 连接显式选择 Responses 或使用默认 Chat Completions；套餐令牌使用官方 Responses 端点。 | [供应商适配层](../README.md) | [OpenAI 适配器](../src/openai.ts) |

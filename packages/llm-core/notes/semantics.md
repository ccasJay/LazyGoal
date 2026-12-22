# LLM 核心契约语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 推理用量 | 总生成量中的可选实报子集。 | [LLM 核心契约](../README.md) | [源码](../src/usage.ts) |
| 输出截断 | 报告可用计数及可确定的输出类型（工具参数／可见正文／仅推理／未知），不持有残片。 | [LLM 核心契约](../README.md) | [截断错误](../src/output-truncation.ts) |
| 截断输出分类 | 按已开始工具调用块、可见正文与推理证据推断截断类型，证据不足保持未知。 | [LLM 核心契约](../README.md) | [分类函数](../src/output-truncation.ts) |
| LLMAdapter | 供应商无关调用接口；生成约束由单次请求表达。 | [LLM 核心契约](../README.md) | [模块说明](./overview.md) |
| LLMRequest / LLMResponse / LLMStreamEvent | 请求历史复用对话消息契约，响应以有序完整块为权威，流事件按块索引交付。 | [LLM 核心契约](../README.md) | [请求与响应契约](../src/types.ts) |
| LLMMessage | 语义文本与 OpenAI-compatible blocks-only assistant 历史共用的请求消息词表。 | [LLM 核心契约](../README.md) | [模型对话契约](../../model-contracts/src/model-conversation.ts) |
| LLMContentBlock | 从 model-contracts 共享的 `text`／`reasoning`／`tool_call` 块类型；正文格式与工具参数来源。 | [LLM 核心契约](../README.md) | [块类型](../src/types.ts)、[共享词表](../../model-contracts/src/model-conversation.ts) |
| 内容块读投影 | 按块顺序派生正文、reasoning 与工具调用，不持有第二份状态。 | [LLM 核心契约](../README.md) | [content-blocks](../src/content-blocks.ts) |
| 内容块流协议 | 响应开始、块开始／增量／完整结束与唯一成功完成；whole 交付不伪造分片；参数增量可以携带工具名供观察。 | [LLM 核心契约](../README.md) | [content-block-stream](../src/content-block-stream.ts) |
| LLMConfig / LLMConfigurationError | 共享连接配置与唯一配置错误构造器；读取归 Config。 | [LLM 核心契约](../README.md) | [配置契约](../src/llm-config.ts) |
| LLMExecutionApi | 供应商无关配置中的协议族标识；当前用于服务端目录确认可执行的 OpenCode Go 在线文本模型。 | [LLM 核心契约](../README.md) | [配置契约](../src/llm-config.ts) |
| NormalizedUsage / readNormalizedUsage | 归一化用量形态与安全读取；缺失不补零。 | [LLM 核心契约](../README.md) | [用量契约](../src/usage.ts) |
| 模型输出截断 | 供应商确认输出达到长度上限时交付中性错误，可携带实报用量，不产生可执行响应。 | [LLM 核心契约](../README.md) | [截断事实](../src/output-truncation.ts) |
| 暂时故障分类 | 把结构化识别的限流、5xx、连接与超时映射为 execution-control 身份。 | [LLM 核心契约](../README.md) | [故障分类](../src/model-request-failure.ts) |
| 窗口拒绝分类 | 把供应商明确以超窗拒绝的请求映射为 `ContextWindowRejectedError`；不匹配的 4xx 不归入。 | [LLM 核心契约](../README.md) | [故障分类](../src/model-request-failure.ts) |
| ProviderId / ProtocolId | 供应商与线格式协议的开放字符串标识；闭合清单归组合根注册表。 | [LLM 核心契约](../README.md) | [标识](../src/ids.ts) |
| LlmModelDescriptor | 供应商模型的可选择描述：模型标识、协议、容量、能力与来源。 | [LLM 核心契约](../README.md) | [模型描述](../src/model-descriptor.ts) |
| ModelMetadata | Provider 模型的能力与容量词表；缺省表示未声明，不表示 `false`。 | [LLM 核心契约](../README.md) | [模型元数据](../src/model-metadata.ts) |
| ProviderModel / CatalogModel | 在线发现与静态声明共用的模型事实，只增加 `id`。 | [LLM 核心契约](../README.md) | [模型元数据](../src/model-metadata.ts) |
| CatalogSource / ModelDiscoveryConnection | 适配器声明的目录来源与发现连接；发现不要求已选模型。 | [LLM 核心契约](../README.md) | [模型元数据](../src/model-metadata.ts) |
| ModelCatalogError | 脱敏目录错误与分类；鉴权、权限、协议与取消不降级。 | [LLM 核心契约](../README.md) | [目录错误](../src/model-catalog-error.ts) |
| SSE 分帧 | 字节或文本流到 `ServerSentEvent` 的增量切分；支持任意分片边界。 | [LLM 核心契约](../README.md) | [SSE](../src/sse.ts) |
| 文本转 JSON | 严格提取裸 JSON 或完整代码块，并修复无语义歧义的末尾逗号与不可见字符。 | [LLM 核心契约](../README.md) | [JSON 文本](../src/json-text.ts) |
| 传输错误 | 非 2xx 响应的状态码、供应商错误代码与重试提示；通用分类器据此收窄。 | [LLM 核心契约](../README.md) | [传输错误](../src/http-error.ts) |
| 提示词缓存请求 | 亲和标识用于跨请求分组，断点定位本次请求的可复用前缀末尾。 | [LLM 核心契约](../README.md) | [共享请求](../src/types.ts) |
| 请求推理档位 | 作用于单次调用。省略时采用供应商默认行为，显式值须由连接和模型支持。 | [LLM 核心契约](../README.md) | [共享请求](../src/types.ts) |

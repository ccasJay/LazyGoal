# LLM 核心契约

亲和标识用于跨请求分组，断点定位本次请求的可复用前缀末尾。

本包承载 Agent、供应商适配包与配置之间的共享模型调用契约，不执行供应商通信，也不读取环境或配置来源。

目录相关只定义 Provider 模型事实与来源契约；合并、排序、可选性、降级与设置页发现读取归模型目录包，Provider 原生接口解析归供应商适配包。

## 职责

- [输出截断](../src/output-truncation.ts) 只携带已核验的用量、可选调用身份及已确认的输出类型（`reasoning_only`、`tool_arguments`、`visible_text` 或缺省未知）。分类只依据已观察到的工具调用块、可见正文或推理证据，优先级为工具参数、可见正文、仅推理、未知；没有证据时返回未知，不根据结束原因或请求契约猜测。

- [LLMAdapter](../src/adapter.ts) 定义供应商无关的最小调用边界；生成约束由单次请求表达，由 `LLMRequest` 提供 `structuredOutput`、`toolChoice`、结束原因和可选推理档位。省略档位沿用供应商默认值。显式档位由模型和连接能力校验。
- [LLMRequest / LLMResponse / LLMStreamEvent](../src/types.ts) 以 `ModelConversationMessage` 表示请求历史，以共享 `ModelContentBlock` 表示响应正文、受限 reasoning 与工具调用；响应仍由有序 `blocks` 作为唯一权威并承载协议续接字段。
- [content-blocks](../src/content-blocks.ts) 提供无 I/O 的纯读投影：按块顺序派生既有正文（不隐式 trim 或插入换行）、受限 reasoning 与工具调用列表，供阶段解码与原生历史使用；投影不是第二份可变状态，文本格式（`plain`／`json`）只来自请求的结构化输出契约。
- [content-block-stream](../src/content-block-stream.ts) 定义流式块协议：响应开始、块开始（含 `incremental`／`whole` 交付方式）、类型化块增量（工具参数可携带供应商已提供的工具名）、块完整结束与唯一成功完成；追踪器只做无 I/O 序列核验与最终结果比对，未知索引、重复边界、类型冲突、结束后追加、未封口块与最终失配都是协议错误。
- [ids](../src/ids.ts) 定义开放的 `ProviderId` 与 `ProtocolId`；本包不维护供应商或协议闭合清单。
- [model-metadata](../src/model-metadata.ts) 定义 Provider 模型事实与目录来源契约：`ModelMetadata` 是能力与容量词表，`ProviderModel` 与 `CatalogModel` 只增加 `id`，`CatalogSource` 声明协议、静态模型与可选 `discover`。字段缺省表示 Provider 未声明，不等于 `false`；本文件不实现合并、排序、可选性或降级。
- [model-catalog-error](../src/model-catalog-error.ts) 定义脱敏的 `ModelCatalogError` 与 `ModelCatalogErrorKind`；目录实现据此区分可降级故障与必须暴露的鉴权、权限、协议和取消。
- [model-descriptor](../src/model-descriptor.ts) 定义目录与组合根共享的 `LlmModelDescriptor`：模型身份、协议、容量、能力与来源。
- [sse](../src/sse.ts) 提供增量 Server-Sent Events 分帧：任意字符边界、CRLF、多行 `data`、注释与 EOF 派发。
- [json-text](../src/json-text.ts) 提供文本转 JSON 的严格提取与无语义修复；无原生结构约束的线格式用它归一化正文。
- [http-error](../src/http-error.ts) 提供不携带响应正文的 HTTP 失败形状与 `Retry-After` 解析，供通用分类器识别。
- [LLMConfig / LLMConfigurationError](../src/llm-config.ts) 提供无 I/O 的共享连接配置与唯一配置错误构造器。动态 OpenCode Go 配置可携带服务端目录解析的 `protocol`、容量、推理、视觉和工具选择能力，不携带执行端点；环境、TOML/Profile 的读取、合并与校验仍在 [Config](../../config/notes/overview.md)，不会从客户端接收这些执行字段。解析与默认工厂引用同一错误类。
- [NormalizedUsage / toSafeTokenCount / readNormalizedUsage](../src/usage.ts) 定义归一化 token 用量形态与数字守卫；供应商原始字段提取归各供应商适配包，缺失或非法计数整体缺省，不以 0 或估算值代替。
- [classifyTransientModelFailure](../src/model-request-failure.ts) 只做结构化识别（限流、暂时性 5xx、连接与超时），结果身份来自 [execution-control](../../execution-control/notes/overview.md)；鉴权、配额、协议与未知错误原样返回。
- [classifyContextWindowRejection](../src/model-request-failure.ts) 只从已知窗口拒绝代码或拒绝状态（400/413/422）加窗口文案识别，结果身份为 execution-control 的 `ContextWindowRejectedError`；其它 4xx 与传输故障不会被归入。

## 依赖方向与限制

本包只依赖 `contracts`、`model-contracts` 与 `execution-control`；不包含供应商 SDK、不读环境、不建网络连接、不拥有 Runtime 状态、重试次数或模型目录实现。原生消息与 continuation 引用 `model-contracts`，JSON/Schema 类型引用 `contracts`，不在本包复制对话或决策协议。公共契约见 [src/index.ts](../src/index.ts)。

首个 Goal 的模型预选区分「可手选」与「已确认可用于 Agent」：只有目录明确支持文本生成及工具调用才给出 `agentCapabilitiesConfirmed`，未知能力不会投影为已确认。

[模型输出截断](../src/output-truncation.ts)由本模块承载中性错误、实报用量事实与内容无关的截断类型分类；只有供应商明确报告达到输出上限时，适配器与调用层才传播可纠错截断。

## 推理用量

`outputTokens` 包含已计量的推理部分。`reasoningTokens` 只接收范围内的非负安全整数。零表示明确报告没有推理，缺省表示未知。

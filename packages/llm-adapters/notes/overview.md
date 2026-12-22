# 供应商适配层模块说明

仅官方连接启用供应商缓存投影。Mistral／OpenAI 使用请求体 key，OpenRouter 使用粘性路由头，Anthropic 支持 system 断点。

## 职责

集中供应商专属事实，避免线格式与目录算法出现供应商分支：

- [目录来源](../src/catalog-sources.ts)：为 OpenAI、Anthropic、Google、DeepSeek、OpenRouter、OpenCode Go 与 `openai-compatible` 声明 `CatalogSource`（类型归 `llm-core`）。静态模型元数据来自 [锁定静态目录数据](../src/static-catalog-data.json)（迁移前锁定版本目录的逐项固化）；在线发现委托同一适配器拥有的 fetcher，并把原生响应映射为 `ProviderModel`。
- [在线发现](../src/catalog-fetchers.ts)：按供应商拼装端点与认证头，处理 Google `pageToken`、Anthropic cursor 分页、共享超时与取消；成功响应映射为统一的 `ProviderModel`，失败映射为脱敏的 `ModelCatalogError`。
- [开放注册表](../src/registry.ts)：供应商标识为开放字符串，声明协议、目录来源与执行工厂；未注册标识在解析时以 `LLMConfigurationError` 拒绝并列出已知供应商。
- [适配错误分类](../src/diagnostic-code.ts)：把已知请求和协议错误投影为受控的诊断码，不写响应内容、不改变重试；保留既有 Chat Completions 截断码，其他携带类型化截断事实的错误统一归类为 `MODEL_OUTPUT_TRUNCATED`。
- [协议实现清单](../src/protocols.ts)：登记已实现 wire 的协议；分发前校验，未实现时明确失败并列出已实现协议，不回退到其它协议。
- [OpenAI 适配器](../src/openai.ts)：声明官方端点、Bearer 认证、目录来源与执行工厂。OpenAI 连接默认使用 Chat Completions，连接声明 `protocol: "responses"` 时使用 [Responses](../../wire-openai-responses/notes/overview.md)。套餐推理工厂接收宿主提供的令牌读取函数。
- [Anthropic 适配器](../src/anthropic.ts)：声明官方端点、`x-api-key` 认证与 Messages 执行工厂；thinking 签名续接与事件映射归 [wire-anthropic-messages](../../wire-anthropic-messages/notes/overview.md)。
- [Google 适配器](../src/google.ts)：声明官方端点前缀与 GenerateContent 执行工厂，委托 [llm-google](../../llm-google/notes/overview.md) 的原生适配器；Schema 投影与哨兵归 [wire-google-generate-content](../../wire-google-generate-content/notes/overview.md)。
- [DeepSeek 适配器](../src/deepseek.ts) 与 [OpenRouter 适配器](../src/openrouter.ts)：复用同一 Chat Completions 线格式，DeepSeek 直连沿用连接声明的档位，未选择时使用供应商默认值。通用兼容连接优先使用已验证的端点约束，其余使用连接声明。
- [OpenCode Go 适配器](../src/opencode-go.ts)：固定端点、LazyGoal User-Agent 与稳定会话头；模型不支持时把 `required` 工具选择降级为 `auto`，在线目录为模型记录线格式和可选推理强度。Chat Completions 与 Responses 使用各自的请求字段；其他已知文本协议继续使用 Go 网关的 Chat Completions 翻译。对供应商声明超大输出容量的模型，执行容量留足固定输入预算。
- [Chat Completions 适配器](../src/chat-completions-adapter.ts)：把线格式连接接入 `LLMAdapter`，供应商差异只体现在连接事实。

DeepSeek、官方 OpenAI、OpenRouter 与 OpenCode Go 的 Chat Completions 连接主动请求流式用量。自定义兼容端点沿用供应商默认行为。

Mistral 官方 `/v1` 连接声明的推理档位按模型决定。Small 4（`mistral-small-2603`）支持 `none` 和 `high`。托管 DeepSeek（`deepseek-v4-1-flash-1017`）支持 `none`、`low`、`high`、`xhigh` 和 `max`。模型目录只标记推理能力，档位由适配器声明。参见 [兼容连接工厂](../src/openai-compatible.ts)。

## 数据流

`model-catalog` 只消费 `CatalogSource`：在线结果决定可用集合，静态事实补全元数据；配置实例声明 `includeStaticModelsWhenLive`，使在线列表未返回的已配置模型仍保留为可选；适配器只从 `llm-core` 导入 `CatalogSource` 与 `ProviderModel`，本包不执行排序或可选性判定，也不构造生成响应。执行侧由注册表把 `(providerId, modelId)` 分发到声明的协议适配器。

[官方预设识别](../src/configured-catalog.ts)按适配器家族和官方端点判断连接是否支持直接在线选模。Mistral 采用兼容协议时按官方端点匹配。

## 依赖与限制

本包依赖 `llm-core`、各协议的 `wire-*` 包、`llm-google` 与 `execution-control`；生产源码不引用任何供应商 SDK，也不依赖 `model-catalog`。静态目录数据固化在包内，不再依赖外部目录运行时。

## Anthropic 容量

向 Messages 协议提供已知模型的容量，供必填生成上限的选择和校验使用。

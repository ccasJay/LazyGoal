# OpenAI Responses 线格式模块说明

[执行入口](../src/index.ts)把通用模型请求转换为 `POST /v1/responses`。流式和只读终态的调用方共用 SSE 路径。请求使用 `store: false`，每次带上调用方提供的上下文。已提交的原生消息、函数调用和带加密内容的推理项按顺序回传，函数结果用原 `call_id` 配对。续接身份由[模型对话契约](../../model-contracts/src/model-conversation.ts)校验。

正文增量用于展示。函数调用开始事件登记 `output_index`、`call_id` 与工具名，随后的参数片段按同一 `output_index` 累积为增量内容块并带上工具名，因此交错到达的多个调用不会串段；只在终态出现的调用仍按整块交付。终态确认输出完整后才交付工具调用、回放项和用量，已发出的片段与终态参数或调用身份不一致时该次调用失败。断流、拒答、未完成响应和不支持的输出项均会使该次模型调用失败；`response.incomplete` 且 `incomplete_details.reason` 为 `max_output_tokens` 时抛出类型化截断错误，保留用量并按已观察到的函数调用、可见正文或推理内容分类（证据不足保持未知），内容过滤与其他原因仍为普通请求失败。用量保留明确上报的零缓存命中值。凭据从调用方按请求读取，不进入回放或诊断。

同一推理项只选一个公开来源。非套餐连接可接收 `response.reasoning_text.delta` 和 `response.reasoning_summary_text.delta`，首个非空增量决定展示哪一种。增量的输出序号、项 ID、分段顺序与内容须和终态一致。无增量时，终态优先使用非空 `summary`，否则使用 `content` 中的 `reasoning_text`。整块只交付一次，不把终态拆成伪增量。若前序推理项尚未确认是否可见，暂存后续真实片段，确认后按原顺序分配连续块索引。前序位置确定时，`response.output_item.done` 已完成的推理项会立即交付可见整块或跳过不透明项，均不阻塞后续正文。

ChatGPT 套餐连接使用 developer 消息和工具 namespace，并省略预览接口禁用的输出上限；每次请求保留当前 reasoning effort，并请求 `reasoning.summary: "auto"`。只有 `response.reasoning_summary_text.delta` 作为 reasoning 内容块增量发布，原始 `response.reasoning_text.delta` 不公开；终态摘要与已发布增量核对，加密推理项仍按原样回放。模型或上游未返回摘要时不产生 reasoning 正文。登录、授权、账户模型目录和令牌续期由宿主负责。当前将文本和客户端函数工具映射到线格式。HTTP 和 SSE 的套餐额度耗尽归为需用户处理的请求失败，额度查询暂不可用沿用 Runtime 的有限重试。

## 推理计量

读取 `output_tokens_details.reasoning_tokens`，按[用量契约](../../llm-core/notes/overview.md)校验，生成总量不变。

# 模型调用语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 附件诊断投影 | 附件与 Skill 可在同次调用中分别脱敏。 | [模型调用](../README.md) | [源码](../src/model-call.ts) |
| 请求诊断标识 | 启用上下文观察时用 callId 和反馈序号关联本次请求，不复用会话身份。 | [模型调用](../README.md) | [调用实现](../src/model-call.ts) |
| callModel | 一次 Adapter 调用、记录与流收集的完整生命周期。 | [模型调用](../README.md) | [调用实现](../src/model-call.ts) |
| ModelCallContext | 收窄后的调用身份、会话与来源上下文。 | [模型调用](../README.md) | [调用实现](../src/model-call.ts) |
| 调用输入记录 | Adapter 调用前保存消息正文与来源的诊断投影，助手历史只保留正文和工具调用。 | [模型调用](../README.md) | [调用实现](../src/model-call.ts) |
| 调用指标 | call_started/call_finished 事实与 best effort 隔离。 | [模型调用](../README.md) | [调用实现](../src/model-call.ts) |
| 流收集 | 唯一 completed 响应、块身份事件映射与最终一致性核验。 | [模型调用](../README.md) | [调用实现](../src/model-call.ts) |
| 调用终止摘要 | 失败／取消的安全摘要，只带调用身份与未完成块索引。 | [模型调用](../README.md) | [调用实现](../src/model-call.ts) |
| 调用诊断 | 有界脱敏的请求、响应与错误 Trace。 | [模型调用](../README.md) | [诊断实现](../src/llm-diagnostic-trace.ts) |
| 模型公开生命周期 | 模型开始事件携带真实协议阶段与调用身份。 | [模型调用](../README.md) | [调用实现](../src/model-call.ts) |
| 上下文估算观察 | 在 Adapter 调用前回调最终请求的互斥分项、消息/工具数与压缩截断状态；失败隔离且不修改请求。 | [模型调用](../README.md) | [调用实现](../src/model-call.ts) |
| 模型生命周期端口 | 可选 ModelCallInput.modelLifecycle 只接收响应开始与内容无关进度（完成时含可选实报 `outputTokens`）；失败隔离且不携带正文或参数。 | [模型调用](../README.md) | [调用实现](../src/model-call.ts) |
| Goal 缓存亲和 | 从 Goal 身份注入亲和值，同一 Goal 跨 Run 保持一致。诊断用现有 Goal 身份关联。 | [模型调用](../README.md) | [调用入口](../src/model-call.ts) |
| 请求期限中止 | 控制信号因 `ModelRequestDeadlineError` 中止时抛出期限错误、失败指标记 failed 且不伪造用量；外部取消仍按 `ExecutionAbortedError` 传播。 | [模型调用](../README.md) | [调用实现](../src/model-call.ts)、[请求期限](../../execution-control/src/request-deadline.ts) |

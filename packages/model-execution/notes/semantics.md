# 模型执行协调语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 可选生成上限 | 已知上下文窗口即可使用 Token 估算。 | [模型执行协调](../README.md) | [源码](../src/model-execution-binding.ts) |
| 阶段输入脱敏 | Decide 与 Think 传递请求计划中的诊断替换位置和摘要。 | [模型执行协调](../README.md) | [源码](../src/llm-step-executor.ts) |
| Decide 预算快照 | 每次 Decide 及纠错重试消费 Runtime 传入的统一预算快照、进展与可选 `finalizationGuidance`／`resumeBriefing`（写入 Working Context `execution`）；Think 不发送预算、进展或简报，也不改变推理档位或输出上限。 | [模型执行协调](../README.md) | [执行器](../src/llm-step-executor.ts) |
| 请求准入与耗时计量 | 进入适配器前由 Runtime 端口准入并记账；成功、流式、失败、超时与取消均记录耗时，准入拒绝不调用适配器。 | [模型执行协调](../README.md) | [执行器](../src/llm-step-executor.ts) |
| 请求级期限控制 | 优先使用 `admitRequest` 返回的期限为单次调用合并独立截止信号，超时以 `ModelRequestDeadlineError` 传播；省略时回退既有 `admit` 且不施加请求级截止。 | [模型执行协调](../README.md) | [执行器](../src/llm-step-executor.ts)、[请求期限](../../execution-control/src/request-deadline.ts) |
| 阶段推理档位 | Decide 与 Think 请求始终使用当前 Run 选择的推理档位，未配置时省略并沿用供应商默认值。 | [模型执行协调](../README.md) | [源码](../src/llm-step-executor.ts) |
| LLMStepExecutor | Decide/Think 的阶段执行器；最终 `complete` 由 Runtime 按确定性门禁提交。 | [模型执行协调](../README.md) | [执行器](../src/llm-step-executor.ts) |
| ModelExecutionBinding | 单代固定 Adapter、预算与组装器的原子绑定。 | [模型执行协调](../README.md) | [绑定契约](../src/model-execution-binding.ts) |
| MutableModelBinding | 提供当前绑定的可替换 provider。 | [模型执行协调](../README.md) | [绑定契约](../src/model-execution-binding.ts) |
| 动作身份分配 | 原生/供应商/契约 actionId 的既有优先级。 | [模型执行协调](../README.md) | [执行器](../src/llm-step-executor.ts) |
| 阶段 frame | 关联 modelCallId 与原生响应的阶段结果元数据。 | [模型执行协调](../README.md) | [执行器](../src/llm-step-executor.ts) |
| 阶段上下文观察 | 阶段调用携带请求计划状态与消息来源类别，转发可选上下文估算通道。 | [模型执行协调](../README.md) | [执行器](../src/llm-step-executor.ts) |
| 生命周期端口转发 | 执行器把 Runtime 提供的可选模型生命周期端口转发给 callModel，只报告响应开始与内容无关进度。 | [模型执行协调](../README.md) | [执行器](../src/llm-step-executor.ts) |
| 公开正文块结果 | 混合响应中被接受后应保存为过程正文的公开正文块与块下标。 | [模型执行协调](../README.md) | [执行器](../src/llm-step-executor.ts) |
| 阶段反馈转换 | 协议错误或 Decide／Think 输出截断转换为有界 RuntimeFeedback；按截断类型给出分类约束与问题码，固定类型诊断保留期望 JSON 类型，不回传参数值、截断正文或任意错误正文。 | [模型执行协调](../README.md) | [反馈转换](../src/stage-feedback.ts) |
| 字面量纠错提示 | 保留 Schema 期望值及 JSON 类型的有界反馈。 | [模型执行协调](../README.md) | [反馈转换](../src/stage-feedback.ts) |
| 无人值守决策 | 执行器传递无人值守属性，无人值守时不声明额外 Think。交互请求保留可选 Think。 | [model-execution](../README.md) | [源码](../src/llm-step-executor.ts) |
| 监督提示 | Decide 透传单次监督提示与恢复反馈。网络重试复用输入，截断恢复由请求层重组上下文。 | [model-execution](../README.md) | [源码](../src/llm-step-executor.ts) |

# 模型执行协调语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 阶段输入脱敏 | Decide 与 Think 传递请求计划中的诊断替换位置和摘要。 | [模型执行协调](../README.md) | [源码](../src/llm-step-executor.ts) |
| 阶段推理档位 | 阶段请求携带当前 Run 的显式档位。 | [模型执行协调](../README.md) | [源码](../src/llm-step-executor.ts) |
| LLMStepExecutor | Decide/Think 的阶段执行器；最终 `complete` 由 Runtime 按确定性门禁提交。 | [模型执行协调](../README.md) | [执行器](../src/llm-step-executor.ts) |
| ModelExecutionBinding | 单代固定 Adapter、预算与组装器的原子绑定。 | [模型执行协调](../README.md) | [绑定契约](../src/model-execution-binding.ts) |
| MutableModelBinding | 提供当前绑定的可替换 provider。 | [模型执行协调](../README.md) | [绑定契约](../src/model-execution-binding.ts) |
| 动作身份分配 | 原生/供应商/契约 actionId 的既有优先级。 | [模型执行协调](../README.md) | [执行器](../src/llm-step-executor.ts) |
| 阶段 frame | 关联 modelCallId 与原生响应的阶段结果元数据。 | [模型执行协调](../README.md) | [执行器](../src/llm-step-executor.ts) |
| 阶段上下文观察 | 阶段调用携带请求计划状态与消息来源类别，转发可选上下文估算通道。 | [模型执行协调](../README.md) | [执行器](../src/llm-step-executor.ts) |
| 公开正文块结果 | 混合响应中被接受后应保存为过程正文的公开正文块与块下标。 | [模型执行协调](../README.md) | [执行器](../src/llm-step-executor.ts) |
| 阶段反馈转换 | 协议错误到有界 RuntimeFeedback 的转换；固定类型诊断保留期望 JSON 类型，不回传参数值或任意错误正文。 | [模型执行协调](../README.md) | [反馈转换](../src/stage-feedback.ts) |
| 字面量纠错提示 | 保留 Schema 期望值及 JSON 类型的有界反馈。 | [模型执行协调](../README.md) | [反馈转换](../src/stage-feedback.ts) |
| 截断反馈 | Decide 或 Think 收到长度截断后丢弃残缺输出，请求缩短重写，沿用 Runtime 当前阶段最多三次尝试的纠错预算。 | [本模块](../README.md) | [源码](../src/stage-feedback.ts) |

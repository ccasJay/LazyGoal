# 模型视图语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 恢复进度 | 当前目标未解除的截断次数和最近截断序号。 | [模型视图](../README.md) | [源码](../src/model-inference-view.ts) |
| progress.criteria | 向模型展示条件来源、验证状态、观察位置和同范围指标。 | [模型视图](../README.md) | [源码](../src/model-inference-view.ts) |
| progress.acceptance | 向模型展示 Goal 级活跃验收条件的有界摘要：身份、来源、类型、截断标签、状态、必需要求或建议标记、修订与证据数量；项目候选为建议未验证，不授权执行。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts)、[Runtime 验收条件账本](../../runtime/src/acceptance-ledger.ts) |
| progress.assessment | 向模型展示五个独立进展维度的状态、有界计数、证据时效计数与事实序号；无统一分数，证据不足为 `unknown`，不含路径、命令或正文。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts)、[Runtime 进展评估](../../runtime/src/progress-assessment.ts) |
| progress.evidenceSummary | 向模型展示验证证据的有界计数：总数、当前/过期/未知、通过/失败/未验证与按证明类型计数；不含原始输出或报告正文。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts)、[Runtime 验证证据](../../runtime/src/verification-evidence.ts) |
| progress.risk | 向模型展示有界风险信号、干预等级与显式失败标记；只指导决策，不限制探索轮次或改变预算与推理档位。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts)、[Runtime 风险派生](../../runtime/src/progress-assessment.ts) |
| execution.finalization | 预算/资源压力存在时向 Decide 展示提前收尾客观事实：固定优先提示、可选剩余时间/预计请求数、交付物与验证缺口有界摘要（至多 4 条安全路径或短标签）；未知或充裕时省略，只指导决策，不强制停止或改变请求配置。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts)、[Runtime 提前收尾推导](../../runtime/src/finalization-guidance.ts) |
| execution.resume | 向 Decide 展示最新归档终结报告的有界恢复简报：先前交付状态、终态/终止原因、交付物与未满足条件计数及至多 4 条路径/标签、最近失败与恢复提示；非当前交付状态，不读取当前 Run 终结报告，不持久化。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts)、[Runtime 恢复简报推导](../../runtime/src/finalization-guidance.ts) |
| requestedChecks | 正式用户要求的验证范围、时效与缺口。 | [模型视图](../README.md) | [工作上下文](../src/model-inference-view.ts) |
| ModelInferenceView | 一次模型推理的完整只读输入投影。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts) |
| Working Context 执行余量 | 本轮 Decide 的可选 Step、时间及请求余量，Step／时间／请求消耗比例，耗时估算与验证优先提示。独立的 progress 描述只读轮次、修改和检查时效。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts) |
| PromptContext | 固定 system Prompt 渲染所需的冻结上下文。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts) |
| ModelDynamicContext | 动态 section 的当前运行状态；可见工具定义与未暴露授权数量分开表示。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts) |
| ModelConversationMessage | 保留 Goal 原始索引的真实会话消息投影，并携带该消息的真实来源。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts) |
| ModelMessageSource | 模型可见消息的来源投影：基础输入、交互回复、模型正文块、被接受的完成候选、宿主执行或 Runtime 通知。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts) |
| ModelTrajectoryContext | 一轮 Hot/Warm 与预算报告的模型视图。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts) |
| ModelExecutionUnitProjection | 可进入历史预算的完整执行单元表示。 | [模型视图](../README.md) | [历史结果表示](../src/model-history-view.ts) |
| ModelTrajectoryEvent | 模型可见的单个 Trajectory 事件 DTO。 | [模型视图](../README.md) | [历史结果表示](../src/model-history-view.ts) |
| NativeModelExchange | 不可拆分的原生响应交换，携带产出形态与产生该响应的模型调用身份；正文回答只含该响应，工具调用回答连同已提交结果。 | [模型视图](../README.md) | [历史结果表示](../src/model-history-view.ts) |
| WarmCompactEntry | 可进入 Warm 层的有损语义条目。 | [模型视图](../README.md) | [历史结果表示](../src/model-history-view.ts) |
| ModelContextLookupResult | 历史 Lookup 的只读模型投影。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts) |
| ModelCompactionEvidence | 压缩前已记录的文件变更、检查与失败，携带轨迹来源；检查保留印记和后续变更提示。 | [模型视图](../README.md) | [视图契约](../src/model-inference-view.ts) |

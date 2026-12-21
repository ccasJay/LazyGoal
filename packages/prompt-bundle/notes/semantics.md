# Prompt Bundle 语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 检查趋势 | 提示模型依据当次与历史指标调整方案。 | [Prompt Bundle](../README.md) | [源码](../src/step-prompt/agent-decision@1.njk) |
| 进展与风险摘要 | Runtime 通过 Working Context 的 `progress.assessment`／`risk` 提供只读事实；模板不复制字段、不设固定轮次上限，也不强制只读任务写入。 | [Prompt Bundle](../README.md) | [Decide](../src/step-prompt/agent-decision@1.njk)、[Runtime 进展评估](../../runtime/src/progress-assessment.ts) |
| 提前收尾与恢复提示 | 模板提示模型依据 `execution.finalization` 优先关键验证并保留已有交付物，自主继续、验证或给出准确部分答复，并把 `execution.resume` 视为先前归档 Run 的简报而非当前交付状态；不强制停止或改变请求配置。 | [Prompt Bundle](../README.md) | [Decide](../src/step-prompt/agent-decision@1.njk)、[Runtime 收尾与恢复推导](../../runtime/src/finalization-guidance.ts) |
| 模板真源 | 当前唯一 `.njk` 资产与其稳定 ID、来源 URL。 | [Prompt Bundle](../README.md) | [默认装配](../src/default-bundles.ts) |
| Bundle v1 Manifest | 固定 slot 顺序与 Decide/Think 映射的当前组合。 | [Prompt Bundle](../README.md) | [默认装配](../src/default-bundles.ts) |
| 默认动态 Section | run_mode、GoalPlan、授权工具、Working Memory 与目标工作导航的投影定义。 | [Prompt Bundle](../README.md) | [默认 Section](../src/default-dynamic-sections.ts) |
| 默认协议适配 | 只接受 structured@1 + trajectory-layered@1 + bm25-lite@1 + v1。 | [Prompt Bundle](../README.md) | [默认装配](../src/default-bundles.ts) |
| 默认 Renderer | 显式加载当前资产并装配注册机制的工厂。 | [Prompt Bundle](../README.md) | [默认装配](../src/default-bundles.ts) |
| 阶段操作提示 | 明示阶段状态，按当前状态提示开始、修订或完成。 | [Prompt Bundle](../README.md) | [动态 Section](../src/default-dynamic-sections.ts) |
| 验收条件核对 | Decide 按 `progress.acceptance` 与用户明确条件核对证据和缺口；项目候选是未授权且未验证的建议，不产生 Goal 验收状态。 | [Prompt Bundle](../README.md) | [Decide](../src/step-prompt/agent-decision@1.njk) |
| 全局回复语言 | 优先遵循用户明确指定的语言，否则跟随当前输入的主要交流语言；Decide 与 Think 共用。 | [Prompt Bundle](../README.md) | [Global Overview](../src/global-system-prompt/global-overview@1.njk) |
| Spec 写作片段 | 只进入 Spec Run system message 的固定上游规则、探针与模板。 | [Prompt Bundle](../README.md) | [Global Overview](../src/global-system-prompt/global-overview@1.njk)、[动态 Section](../src/default-dynamic-sections.ts) |
| 工具用途提示 | Decide 区分有效授权总数和已暴露数量；只列明已暴露的定义和用途。 | [Prompt Bundle](../README.md) | [授权工具模板](../src/prompting/authorized-tools@1.njk) |
| 自主决策 | 普通 Decide 可直接回答、调用工具或提交独立业务动作批次。控制工具单独调用，不为探索设轮次和进度比例门槛。 | [prompt-bundle](../README.md) | [源码](../src/step-prompt/agent-decision@1.njk) |

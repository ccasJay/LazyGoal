# 会话指标语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 生成明细 | 在已计入调用范围内拆分推理与其他输出。 | [会话指标](../README.md) | [源码](../src/session-metrics-service.ts) |
| SessionMetricsSnapshot | 查询时计算的指标快照；Context 容量独立于调用状态，展示用 `contextUsage` 在进行中/失败或未跨 Compact 边界的新 Run 未结算时保留同模型最近已结算占用。 | [会话指标](../README.md) | [模块说明](./overview.md) |
| SettledContextOccupancy | `readSettledContextOccupancy` 返回的当前 Run 严格已结算上下文占用，供阈值压缩判定，绝不回退旧值。 | [会话指标](../README.md) | [模块说明](./overview.md) |
| Context 工作窗口容量 | 模型窗口或用户配置的容量，不依赖调用用量是否已结算。 | [会话指标](../README.md) | [模块说明](./overview.md) |
| Goal 累计 Token | 跨 Run 累加供应商已上报的调用用量，包括截断失败调用。重复发送的上下文逐调用计数，未计入的已知调用单列。 | [会话指标](../README.md) | [模块说明](./overview.md#数据流与覆盖状态) |
| 缓存用量覆盖 | 命中 Token 与可测输入 Token 使用同一批调用；缓存数据不可测不等于命中量为零。 | [会话指标](../README.md) | [模块说明](./overview.md#数据流与覆盖状态) |
| MetricsCoverage | 用量事实覆盖状态。 | [会话指标](../README.md) | [模块说明](./overview.md) |
| 逐调用指标明细 | 按 `callId` 返回开始/结束事实与缺口标记，沿用汇总投影的去重与冲突拒绝规则。 | [会话指标](../README.md) | [模块说明](./overview.md#数据流与覆盖状态) |
| 指标路由 Origin 策略 | Host 必须为回环地址；Origin 默认必须与 Host 同源，可注入 `allowOrigin` 放行指定跨源来源；路由不添加 CORS 响应头。 | [会话指标](../README.md) | [HTTP 路由](../src/session-metrics-http.ts) |

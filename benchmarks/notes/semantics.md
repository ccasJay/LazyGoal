# 产品 Benchmark 语义

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 场景 | 测量固定输入下的产品行为，不评价模型能力。 | [产品 Benchmark](../README.md) | [产品 Benchmark](../README.md) |
| 正确性 | 真断线、同 Run、单一完整的持久答复为硬性断言。 | [产品 Benchmark](../README.md) | [场景实现](../../apps/desktop/ui-harness/support/board-reconnect.mjs) |
| 补显与续流 | 分别记录重连至遗漏文字首次可见的时间，以及末段放行前新增文字是否流式可见。 | [产品 Benchmark](../README.md) | [观测口径](../board-sse-reconnect/README.md#正确性和时间口径) |
| 指标 | 诊断值不设通过阈值；仅在同构建且至少三个成功样本时给中位数。 | [产品 Benchmark](../README.md) | [汇总](../board-sse-reconnect/board-sse.report.mjs) |
| 平台 | 不支持时无样本；不将 Chromium 称为原生 WebView。 | [产品 Benchmark](../README.md) | [显式入口](../board-sse-reconnect/board-sse.run.mjs) |

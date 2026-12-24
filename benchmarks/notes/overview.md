# 产品 Benchmark 概览

[根入口](../README.md)管理手动样本与报告。真正的桌面操作、SSE 探针和隔离启动由 [Desktop UI Harness](../../apps/desktop/README.md) 维护。`npm test` 仅发现独立的逻辑断言，不触发这个原生场景。

[文件搜索评测集](../file-search/notes/overview.md)按路径集合与工具证据验收每个 Goal，分别报告脚本回放与指定模型执行。题目来自脱敏的真实故障，不为提示词优化器提供分数。

已归档的 [Board SSE 重连](https://github.com/ccasJay/LazyGoal/blob/f3fa0b215e4e79b707449b27edc02202604f248d/benchmarks/board-sse-reconnect/README.md) 历史样本分别记录断线内容的首次补显和重连后新片段的流式显示。报告核对同一 Run 的页面时间戳、独立订阅和最终持久化结果，分开统计可见性和耗时。

## 运行结果

两套评测共用仓库内的 `benchmarks/.lg-report/`，由[报告写入器](../benchmark.report.ts)维护，Git 忽略该目录。已有测量的批次结算时追加记录，未启动的题不写测量行。授权预检失败或平台不支持时不覆盖已有报告。场景草稿、原始诊断、截图和日志仍由各自的执行器管理。

| 文件 | 使用方式 |
| --- | --- |
| `report.html` | [自包含页面](../benchmark.html.ts)，直接打开。按批次展示结果，默认展开各场景和模式最近一次测量。回放只验证链路。 |
| `results.jsonl` | 每个已结算的题目或样本占一行。按 `batchId` 分组，用 `requested` 核对计划数量。对比前核对 `suite`、`mode`、`model`、构建、题集和预算。场景专用指标在 `metrics` 中。 |
| `environment.json` | 用每条测量的 `environmentId` 查询系统、架构、CPU 型号、逻辑核数、总内存字节数与 Node 版本。只记录机器特征，不收集主机名、账户、凭据或环境变量。 |

`elapsedMs` 的单位为毫秒。文件搜索计量 Goal 启动到返回的时间；旧桌面重连计量一次 Harness 尝试，首轮包含构建，比较重连本身用 `metrics.cutToLinkedMs`。各记录的 `peakRssBytes` 是 Node 评测进程从启动到该次测量结束的最大常驻内存字节数。它可能沿用较早样本的峰值，不能相加或当作单题增量，也不包含子进程和 WebView。没有采集的值用 `null` 表示。

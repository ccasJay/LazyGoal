# 产品 Benchmark

这里放 LazyGoal 产品行为的手动实测，覆盖真实任务交付与桌面行为。优化器与单步 Prompt 判分独立维护。日常回归仍由各模块自主管理；`npm test` 和 CI 不启动产品实测。

运行后直接打开 `benchmarks/.lg-report/report.html`。脚本可读取同目录的 `results.jsonl` 与 `environment.json`，[按批次和环境比较结果](notes/overview.md#运行结果)。

- [文件搜索效率评测集](file-search/README.md)：在固定语料中定位目标文件，分别评估检索效率和最终答案的准确性。
- [旧 Board SSE 生成中重连](https://github.com/ccasJay/LazyGoal/blob/f3fa0b215e4e79b707449b27edc02202604f248d/benchmarks/board-sse-reconnect/README.md)：历史评测，随旧工作台界面退出。
- [优化器与离线判分任务](../prompt-evaluation/tasksets/README.md)：不读取实测报告。

[模块概览](notes/overview.md) · [语义表](notes/semantics.md)

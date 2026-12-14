# 文件搜索效率评测

给每个独立 Goal 同一份冻结的 LazyGoal 源码和测试文件，让它只读查找与用户任务相关的文件。每题先验收路径与工具证据，再统计找到目标需要多少次调用、多少读取量和多长时间。

[语料、判分与指标](notes/overview.md) · [语义表](notes/semantics.md) · [评测维护指南](../AGENTS.md)

## 运行

需要仓库开发依赖、Node.js 22、Git、tar 和[题库](file-search.cases.ts)固定的 Git 提交。从仓库根目录执行。用 `list` 查看题目 ID，`--case` 指定单题，省略时按题库顺序逐题运行一次。

```bash
npm run benchmark:file-search -- list
npm run benchmark:file-search -- replay
npm run benchmark:file-search -- replay --case "$CASE_ID"
npm run benchmark:file-search -- run --model "$MODEL_ID" --case "$CASE_ID"
npm run benchmark:file-search -- run --model "$MODEL_ID"
```

- `replay` 用已知查询验证文件工具和判分逻辑，不调用外部模型，不产生模型成绩。
- `run` 需要已授权且支持工具调用的模型。请求包含题面、执行上下文和工具返回的源码片段，可能产生费用。

每题最多 20 个执行步骤，启动后 180 秒触发中止。步骤数与模型请求数可能不同。

## 从 Goal 出题

已有用户描述、截图或可追溯的历史故障时，按[出题规则](../AGENTS.md#从真实-goal-出题)提炼检索题。若来源是指定的当前版 Goal 快照，先导出本地草稿。

```bash
npm run benchmark:file-search -- draft --snapshot "$SNAPSHOT"
```

草稿存放在忽略目录 `.artifacts/drafts/`，只取原始意图。意图本身可能含敏感信息。脱敏后再提炼为检索题，核对目标路径、源码片段和回放查询，加入[题库](file-search.cases.ts)。草稿不会自动执行。

## 报告

打开 `benchmarks/.lg-report/report.html` 查看结果。每题的耗时、峰值 RSS、工具调用与用量进入[统一测量记录](../notes/overview.md#运行结果)。脚本按 `suite=file-search` 和 `mode` 区分实跑与回放。

详细证据保存在 `.artifacts/<批次>/report.json`。先核对模式、模型、语料版本、题集摘要、预算与 `summary`，再查看每题的 `score`、`search` 和 `evidence`。原始证据含工具查询、命中路径和额外提交的路径，分享前检查内容。

退出码 0 表示成功，1 表示有未通过题，2 表示参数、配置、授权或运行错误。未完成的批次不计算通过率。重新运行会创建新报告。详细口径见[评测说明](notes/overview.md)。

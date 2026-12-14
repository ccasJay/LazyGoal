# 文件搜索效率评测语义

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 检索题 | 一个脱敏目标及其独立核对的文件集合、源码片段和回放查询。 | [产品 Benchmark](../../README.md) | [题库](../file-search.cases.ts) |
| 语料 | 所有题目共用的固定提交与文件范围。 | [产品 Benchmark](../../README.md) | [选择规则](../file-search.cases.ts) |
| 已提交轨迹 | 在当前快照可见范围内的执行事实。 | [Goal Runtime](../../../packages/runtime/README.md) | [轨迹契约](../../../packages/runtime/src/trajectory.ts) |
| 路径命中 | 成功工具输出中出现了目标路径，含目录列举和文件名匹配。 | [产品 Benchmark](../../README.md) | [判分器](../file-search.grade.ts) |
| 通过 | Run 完成，最终答案格式有效且路径集合准确，所有目标均有命中证据。 | [产品 Benchmark](../../README.md) | [判分与效率](overview.md#判分与效率) |

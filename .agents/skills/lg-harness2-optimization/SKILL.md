---
name: lg-harness2-optimization
description: "Harness2 优化器验证：检查现行 LazyGoal 优化器的离线协议、配置和产物。"
---

# Harness2 优化器验证

使用 `npm run test:harness2` 验证分区、已提交轨迹、候选和新报告；没有可靠轨迹时健康指标保持未知。`status` 和 `report` 保留；`apply` 只在用户明确指定产物和目标时执行，测试只在临时 Git worktree 执行。当前 `start/resume/worker` 禁用。详细边界见 [Harness2 优化说明](../../../prompt-evaluation/harness2/README.md)。

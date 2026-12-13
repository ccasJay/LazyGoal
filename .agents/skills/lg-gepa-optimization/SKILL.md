---
name: lg-gepa-optimization
description: "GEPA 优化器验证：检查现行 LazyGoal 优化器的离线协议、配置和产物。"
---

# GEPA 优化器验证

GEPA 依赖真实渲染与独立 task 断言。用 `npm run test:gepa-adapter` 验证离线协议；`lazygoal gepa reflect` 和 `resolve-models` 属于独立诊断，不应自动调用真实 Provider。训练、验证和留出保持互斥；禁止用留出数据选候选。 [任务和判分](../../../prompt-evaluation/tasksets/README.md)。

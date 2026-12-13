---
name: lg-gepa-loop
description: "GEPA 生命周期核查：检查现行 LazyGoal 优化器的离线协议、配置和产物。"
---

# GEPA 生命周期核查

读取本地 GEPA 的 `preflight --request`、`status`、`report`、`wait`。只有明确请求时才执行 `stop`。当前 `start`、`resume` 和 `worker` 不受支持，不尝试绕过。只读验证使用 [通用 CLI](../../../prompt-evaluation/gepa/notes/usage.md) 与 [中性任务集](../../../prompt-evaluation/tasksets/README.md)，不访问真实模型。

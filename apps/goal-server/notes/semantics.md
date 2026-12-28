# Goal Server 语义表

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 监督环境 | 限定仓库、角色模型和 Worker 并发，空闲时可更新角色绑定。 | [Goal Server](../README.md) | [概览](overview.md) |
| Goal | 经用户确认的目标、检查和预算。 | [Goal Server](../README.md) | [概览](overview.md) |
| Turn 预扣 | 未知结果保留额度。 | [Goal Server](../README.md) | [概览](overview.md) |
| 委派 | 持续责任。返工使用原工作树和新尝试。 | [Goal Server](../README.md) | [概览](overview.md) |
| 停止中 | 等待原执行及受管操作终止。 | [Goal Server](../README.md) | [概览](overview.md) |
| 集成候选 | 内部引用指向的交付组合。 | [Goal Server](../README.md) | [概览](overview.md) |
| 独立验收 | 单独的线程在干净检出上逐项检查。 | [Goal Server](../README.md) | [概览](overview.md) |
| OpenCode Go 连接 | 固定官方 Responses 入口、按连接修订核验目录，不改变 Turn 账本及角色授权。 | [Goal Server](../README.md) | [概览](overview.md) |
| 指导回执 | 已接收仅指当前 Supervisor 的精确出站输入获得受控连接经验证的模型输出，不等于 Worker 已调整。 | [Goal Server](../README.md) | [概览](overview.md) |
| 中断的对话回复 | 未确认完成的尝试保留原消息，不自动重放授权、模型调用或派发。 | [Goal Server](../README.md) | [桌面 API](desktop-api.md) |
| 对话提案 | Assistant 拟定的目标、写入范围、固定路径的只读检查和 Turn 上限。用户确认后才创建 Goal。 | [Goal Server](../README.md) | [提案校验](../src/supervision/brief.ts) |
| Assistant 回复状态 | 宿主按环境和委托查找当前消息的派发记录。每个 Assistant Turn 最多保存一条回复。 | [Goal Server](../README.md) | [概览](overview.md) |
| 委派时间线 | 仅供查看的宿主事件，按委派隔离。 | [Goal Server](../README.md) | [概览](overview.md#委派时间线与成果) |

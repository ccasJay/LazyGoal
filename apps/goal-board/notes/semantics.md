# Goal Board 语义表

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 消息草稿 | 在窗口内按环境和 Goal 隔离保存，首次配置后需要主动发送。 | [Goal Board](../README.md) | [恢复](overview.md#恢复) |
| Goal 对话 | 按委托与 Goal 标识筛选当前环境的消息和宿主记录。 | [Goal Board](../README.md) | [对话与进度](overview.md#对话与进度) |
| 委派列表 | 展示宿主报告的执行阶段、额度和决定。仅凭 Worker 交付不能判定验收通过。 | [Goal Board](../README.md) | [对话投影](../src/assistant/conversation.ts) |
| 待决事项 | 对话内展示精确增量与拒绝后果；只有用户决定能批准或拒绝。 | [Goal Board](../README.md) | [概览](overview.md) |
| 候选证据 | 展示候选提交和逐项检查结果。 | [Goal Board](../README.md) | [概览](overview.md) |
| 环境模型 | 当前环境共用或按角色指定的连接与模型。 | [Goal Board](../README.md) | [切换模型](usage.md#开始对话) |
| OpenCode Go 模型选择 | 只展示该连接当前修订的文本工具模型；目录失效须刷新。 | [Goal Board](../README.md) | [使用说明](usage.md) |
| 陈旧快照 | 上次成功读取的环境视图；恢复实时状态前不能用于执行决定。 | [Goal Board](../README.md) | [使用说明](usage.md) |
| 等待回复 | 消息下方的提示只表示该次 Assistant 请求的状态。 | [Goal Board](../README.md) | [概览](overview.md) |
| 任务侧栏 | 按环境分组并汇总任务状态，支持跨环境搜索和聚焦。 | [Goal Board](../README.md) | [对话与进度](overview.md#对话与进度) |

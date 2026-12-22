# 持久化实现语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 文本附件快照 | 用户消息的文本附件随 Goal Snapshot 保存与恢复，普通续聊的 Trigger 另存原始选择的摘要用于幂等校验。 | [Storage](../README.md) | [源码](../src/goal-snapshot.ts) |
| 手动 Goal 启动账本 | 同事务保存创建参数指纹与冻结快照，分别记录未认领启动屏障和恢复收据；原有 Worker 归属不变。 | [Storage](../README.md) | [TriggerStore](../src/trigger-store.ts) |
| 推理档位快照 | 随 Goal 模型选择保存并恢复当前 Run 的档位与已选 OpenCode Go 模型的档位能力。 | [Storage](../README.md) | [源码](../src/goal-snapshot.ts) |
| Supervisor 所有权锁 | 同一路径由单个存活进程持有；已关闭所有者拒绝新操作。 | [持久化实现](../README.md) | [锁实现](../src/supervisor-ownership.ts) |
| Trigger 事件与路由状态 | SQLite 直接保存经 `runtime.trigger` 生成绑定校验的不可变 Trigger；唯一 ID 冲突拒绝，独立路由标记与 FIFO Worker 绑定、权限请求结算和恢复状态分别持久化。Worker 离线 outbox 归 Worker 进程日志所有。 | [持久化实现](../README.md) | [Trigger 契约](../../runtime/src/trigger.ts)、[TriggerStore](../src/trigger-store.ts)、[Worker 进程日志](../../../apps/goal-server/src/worker-process-entry.ts) |
| Trigger ingress validation | `validateAuthorizedTrigger` 严格校验消息、Actor 和 Goal 访问权但不写入；`receiveAuthorizedTrigger` 才在校验后持久接收。当前 Run 身份核对属于 Goal Server 路由，不属于 Storage。 | [持久化实现](../README.md) | [认证与接收](../src/trigger-ingress.ts)、[取消路由](../../../apps/goal-server/src/runtime/worker-scheduler.ts) |
| Skill 绑定 | 快照保存生效的来源与版本引用；待处理选择与该条消息一起消费或撤回。 | [持久化实现](../README.md) | [Snapshot 契约](../src/goal-snapshot.ts) |
| 固定 Agent 兼容文件 | 不枚举目录，只读工作区的旧默认定义或可选 Supervisor 角色；文件无效则拒绝，不回写快照。 | [Storage](../README.md) | [兼容读取](../src/json-file-agent-profile-store.ts) |
| Snapshot | Goal 最新完整持久化状态。 | [持久化实现](../README.md) | [模块说明](./overview.md) |
| 等待问答快照 | 保存待回答请求及有序问题，按原身份恢复。 | [持久化实现](../README.md) | [Snapshot 契约](../src/goal-snapshot.ts) |
| 动态模型执行快照 | Goal 选择保存协议、已知容量与能力；具名连接在字符估算下允许省略未知容量。 | [持久化实现](../README.md) | [Snapshot Schema](../src/goal-snapshot.ts) |
| 输入账本快照 | 每条已受理输入的稳定身份、载荷摘要、受理序号与状态；不复制正文。 | [持久化实现](../README.md) | [Snapshot Schema](../src/goal-snapshot.ts) |
| 消息队列快照 | 尚未应用的普通消息 FIFO、队列修订与暂停原因。 | [持久化实现](../README.md) | [Snapshot Schema](../src/goal-snapshot.ts) |
| 消息身份快照 | 每条正式消息持久化 `messageId`、所属 `runId`、Run 内 `position`、判别式来源与助手用途；位置受 Run 边界和 Snapshot 顺序约束。 | [持久化实现](../README.md) | [Snapshot Schema](../src/goal-snapshot.ts) |
| 提交修订快照 | Goal 级单调提交修订，随每次成功提交递增。 | [持久化实现](../README.md) | [Snapshot Schema](../src/goal-snapshot.ts) |
| Trajectory | 已提交执行事实记录。 | [持久化实现](../README.md) | [模块说明](./overview.md) |
| 轨迹可见性排除项 | 与提交水位一起保存的被放弃事实序号；分页、计数、详情、时间线与增量读取先排除再聚合。 | [持久化实现](../README.md) | [Snapshot Schema](../src/goal-snapshot.ts)、[Trajectory Store](../src/json-file-trajectory-store.ts) |
| Goal 目录扫描 | 正式快照目录的摘要扫描：可恢复扫描遇损坏快照失败关闭；历史扫描跳过无法解码的快照并计数上报。派生摘要版本与当前支持快照集合绑定，旧摘要按未命中处理并回退快照解码。 | [持久化实现](../README.md) | [Goal Store](../src/goal-store.ts) |
| 模型调用指标 JSONL | 保存总用量、可选推理用量、请求耗时及覆盖缺口；不参与 Goal 恢复。 | [持久化实现](../README.md) | [指标 Store](../src/json-file-metrics-store.ts) |
| 阶段快照 | Goal Snapshot 中 Run 内部活动阶段或最新已接受阶段的可恢复状态。 | [持久化实现](../README.md) | [模块说明](./overview.md) |
| 旧 Plan Mode 快照拒绝 | decode 对残留 Plan Mode 字段或等待点的快照抛出 `INVALID_GOAL_SNAPSHOT` 并说明 `Plan Mode state is no longer supported`；读取不回写、不删除原文件。 | [持久化实现](../README.md) | [Codec](../src/goal-snapshot-codec.ts) |
| 批次进度指针 | 多调用批次中尚未暂存的业务 Action 及其顺序，与队首共同决定恢复位置。 | [Storage](../README.md) | [Goal Snapshot 协议](../src/goal-snapshot.ts) |
| 最终执行版本快照 | 已获批 Action 的原请求引用与最终 canonical 参数；获批后不可再编辑，恢复沿用同一版本。 | [持久化实现](../README.md) | [Snapshot Schema](../src/goal-snapshot.ts) |
| 恢复身份快照 | 结果未知等待的稳定恢复身份；跨重启保留，同一 Action 再次未知时改变。 | [持久化实现](../README.md) | [Snapshot Schema](../src/goal-snapshot.ts) |
| 取消拒绝 | TriggerStore 将稳定拒绝原因与路由结算同事务保存；通道未知不写成拒绝。 | [Storage](../README.md) | [TriggerStore](../src/trigger-store.ts) |
| 用户中断状态 | 已受理到取消结算的两阶段记录及未知工具效果，不含模型收尾。 | [Goal Runtime](../../runtime/README.md) | [Runtime 中断语义](../../runtime/notes/overview.md) |
| 生成文件绑定 | Catalog 从 Storage 文件 DTO 生成的结构 Schema 与 `contract-binding` 读取器；真实读取路径以 `reject` 策略消费，不维护第二份字段表。 | [持久化实现](../README.md) | [模块说明](./overview.md) |
| 文件语义校验 | 生成结构绑定无法表达的字段级约束、摘要格式、身份一致性、版本与跨字段不变量；留在对应 Store 或 Codec。 | [持久化实现](../README.md) | [文件契约清单](./file-contracts.md) |
| 写入原语 | `atomicWriteJson`、`appendJsonl` 与 `appendFileChunk` 的统一实现：临时文件、创建权限、可选 `fsync`、核对后重试与失败清理。 | [持久化实现](../README.md) | [写入原语](../src/json-file-write.ts) |
| 创建权限策略 | storage 新建文件为 `0600`、新建目录为 `0700`；只作用于创建，不追溯已有路径。 | [持久化实现](../README.md) | [模块说明](./overview.md) |
| 按键串行队列 | 同一 key 的进程内 FIFO 执行、失败隔离、簿记释放与 `drain` 读己之写。 | [持久化实现](../README.md) | [串行队列](../src/keyed-serial-queue.ts) |
| 缺失目录阶段语义 | 原子替换默认逐阶段抛出 `ENOENT`；只有调用点显式声明时才缩小静默范围。 | [持久化实现](../README.md) | [模块说明](./overview.md) |
| 轨迹查询索引 | 单 Run 的 SQLite 元数据索引：事件顺序、JSONL 字节位置与 Action/ModelCall/Program 关联；可删除并从 JSONL 重建。 | [持久化实现](../README.md) | [轨迹索引](../src/trajectory-index.ts) |
| TriggerStore | 按 Trigger ID 保存不可变事件；分别持久化路由位、准入失败分类、冻结 Goal 创建意图、宿主确认的创建来源、按终态唯一的续接占位、FIFO Worker 状态与恢复记录，并在与重新入队共用的锁内结算 Run 并清理匹配的恢复记录；权限请求与已应用回复可原子标记路由。 | [持久化实现](../README.md) | [Trigger 契约](../../runtime/src/trigger.ts)、[TriggerStore](../src/trigger-store.ts) |
| Action 权限 Trigger | `permission.requested` 携带 Run、Action、交互与提交修订，Worker 身份位于 source；`permission.decided` 仅携带决定并通过 `goalId`/`replyTo` 关联请求。失败原因留在待处理请求上。 | [持久化实现](../README.md) | [Trigger 契约](../../runtime/src/trigger.ts)、[权限投影 Codec](../src/trigger-permission-codec.ts) |
| GoalTriggerContext 快照 | 随 Goal 保存创建它的 Trigger ID、冻结的工作区与工具暴露范围；资源边界由 workspace 级权限档位在执行期决定。 | [Runtime](../../runtime/README.md) | [Snapshot DTO](../src/goal-snapshot.ts)、[领域契约](../../runtime/src/domain.ts) |
| Profile 目录列举 | 加载目录下全部 `.json` 普通文件并按 `id` 升序返回；任一条目非法即失败，不跳过。 | [持久化实现](../README.md) | [Profile Store](../src/json-file-agent-profile-store.ts) |
| supervisor 快照字段 | 快照 `definition.supervisor` 保存提升时刻、触发身份与提升前 Profile；Run 终态不自动清除，删除 Goal 时随快照消失。 | [持久化实现](../README.md) | [Snapshot DTO](../src/goal-snapshot.ts)、[Codec](../src/goal-snapshot-codec.ts) |
| Run 文件版本 | 每个 Run 的私有 file-versions 目录，仅供已提交的文件写入引用查阅。 | [持久化实现](../README.md) | [目录布局](../src/goal-workspace-layout.ts) |
| Run 草案文件 | 每个 Run 的 `spec.md`；不覆盖发布，内容不一致时保留原文件；读取核对记录摘要。 | [持久化实现](../README.md) | [草案 Store](../src/run-spec-store.ts)、[布局](../src/goal-workspace-layout.ts) |
| 执行预算快照 | `executionPolicy` 冻结可选请求与活跃时间上限，`run.executionBudgetUsage` 保存请求计数与活跃耗时；预算终止原因随 failed Run 持久化。 | [持久化实现](../README.md) | [Snapshot 契约](../src/goal-snapshot.ts)、[Codec](../src/goal-snapshot-codec.ts) |
| 终结报告快照 | 终态 Run 与归档记录保存有界、内容无关的 `finalization`：终止原因、交付状态、交付物、证据引用、未满足必需条件、失败摘要与恢复提示；等待状态不得携带，状态矩阵与边界由生成 Schema 和语义校验共同约束。 | [持久化实现](../README.md) | [Snapshot 契约](../src/goal-snapshot.ts)、[Codec](../src/goal-snapshot-codec.ts)、[模块说明](./overview.md) |

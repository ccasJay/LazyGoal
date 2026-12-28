# Web Contracts

[wire.ts](../src/wire.ts) 定义 Desktop 监督命令与快照。运行 `npm run contracts:generate -- --write` 生成绑定，消费者使用严格读取策略。

## 监督环境

SupervisionCommand 与 SupervisionSnapshot 是环境和连接的 Desktop 边界。命令允许显式更新凭据，快照不含凭据。`models` 携带环境标识、原角色绑定和新角色绑定。宿主拒绝基于过期绑定的修改。

消息的可选字段 `replyState` 表示等待回复、中断或失败。字段缺省时不能推断请求成功，也不能据此判断 Goal 是否启动。

SupervisionBrief 在草稿与确认之间共享目标、准确文件路径、逐项检查和 Turn 上限。SupervisionDeskState 按环境返回有来源标识的消息、单次探索授权、带版本的提案与关联 Goal。提案投影列出角色连接修订与端点，不含认证信息；提案确认与普通聊天使用不同命令。

OpenCodeGoModelCatalog 仅包含当前连接标识、修订和可选文本工具模型标识及名称，不暴露密钥或供应商原始元数据。

变更提案的原 Goal 处置命令绑定提案、原目标及双方修订，不确认新任务。追加预算、允许新路径仍使用现有用户决定；投影上的停止中不是终止证明。

## 任务详情

快照提供 Goal 的创建时间和委派文件范围。按需读取的 `SupervisionDetail` 通过 `kind` 区分单个委派的时间线和已验收候选的文本成果。事件标识决定顺序，消息更新保留原标识。成果包含候选标识、补丁和文件，删除项的正文为 null。

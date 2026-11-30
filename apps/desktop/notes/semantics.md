# Desktop 宿主语义表

本表只概括本模块当前负责的概念；字段与行为以引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 桌面宿主 | Tauri 2 应用边界；创建窗口、注册单实例、托管 sidecar 监管，不解析业务请求。 | [Desktop 宿主](../README.md) | [应用入口](../src-tauri/src/main.rs)、[模块说明](./overview.md) |
| sidecar 监管 | 生成一次性令牌，经 stdin 启动 sidecar，按 stdout 的 READY / CLOSED 推进状态；非预期终止按 1/2/4/8/16 秒退避重启，最多 5 次后进入 failed。 | [Desktop 宿主](../README.md) | [监管实现](../src-tauri/src/sidecar.rs)、[模块说明](./overview.md#生命周期) |
| backend_connection | 页面读取当前连接的 Tauri 命令；READY 之前返回 `backend_not_ready` 或最近失败原因，不返回过期端口。 | [Desktop 宿主](../README.md) | [应用入口](../src-tauri/src/main.rs)、[模块说明](./overview.md#数据流) |
| backend://status | 状态事件，携带 `state`、`hostEpoch`、`port` 与最近错误；每次启动、重启、失败都会推送。 | [Desktop 宿主](../README.md) | [监管实现](../src-tauri/src/sidecar.rs) |
| sidecar 日志 | stderr 与生命周期事件追加写入 `~/Library/Logs/LazyGoal/sidecar.log`，达到 10MB 时下次启动轮转为 `sidecar.log.1`；不记录令牌。 | [Desktop 宿主](../README.md) | [日志实现](../src-tauri/src/sidecar.rs)、[模块说明](./overview.md#日志) |
| 关窗与退出 | 关闭窗口只隐藏并保留应用与 sidecar；Cmd+Q 与系统退出走同一优雅关闭，等待 CLOSED 后超时 kill。 | [Desktop 宿主](../README.md) | [应用入口](../src-tauri/src/main.rs)、[模块说明](./overview.md#生命周期) |
| 单实例 | 第二次启动聚焦已有窗口，不产生第二个 sidecar。 | [Desktop 宿主](../README.md) | [应用入口](../src-tauri/src/main.rs) |
| 项目目录选择 | 主窗口通过 dialog 插件的 `dialog:allow-open` 权限打开系统目录选择器；其他原生对话框不授权。 | [Desktop 宿主](../README.md) | [权限](../src-tauri/capabilities/default.json)、[应用入口](../src-tauri/src/main.rs) |
| 项目选择页 | sidecar 就绪但未打开项目时，页面列出已打开项目、选择目录打开新项目或关闭项目；页面持有当前项目，宿主不参与。 | [Goal Board](../../goal-board/README.md) | [选择页](../../goal-board/src/components/ProjectPicker.tsx)、[项目请求](../../goal-board/src/desktop-projects.ts) |
| 项目切换 | 回到项目选择页或选择另一个项目只重建页面状态，不关闭 sidecar 中的项目，也不停止其中的 Goal。 | [Goal Board](../../goal-board/README.md) | [连接 store](../../goal-board/src/api-connection.ts)、[启动门控](../../goal-board/src/main.tsx) |

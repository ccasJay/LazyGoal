# Desktop 宿主语义表

本表只概括本模块当前负责的概念；字段与行为以引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 桌面宿主 | Tauri 2 应用边界；创建窗口、注册单实例、托管 sidecar 监管，不解析业务请求。 | [Desktop 宿主](../README.md) | [应用入口](../src-tauri/src/main.rs)、[模块说明](./overview.md) |
| sidecar 监管 | 生成一次性令牌，经 stdin 启动 sidecar，按 stdout 的 READY / CLOSED 推进状态；非预期终止按 1/2/4/8/16 秒退避重启，最多 5 次后进入 failed。 | [Desktop 宿主](../README.md) | [监管实现](../src-tauri/src/sidecar.rs)、[模块说明](./overview.md#生命周期) |
| 系统代理 | sidecar 启动时继承 macOS 静态 HTTP(S) 代理，工作进程沿用同一环境，本机回环通信保持直达。 | [Desktop 宿主](../README.md) | [系统代理装配](../src-tauri/src/system_proxy.rs) |
| backend_connection | 页面读取当前 sidecar 的地址、令牌和启动实例标识；READY 之前返回 `backend_not_ready` 或最近失败原因，不返回过期端口；环境选择由 Goal Board 页面持有；Linux 预览通过 `linuxPreview` 不进入项目界面。 | [Desktop 宿主](../README.md) | [应用入口](../src-tauri/src/main.rs)、[连接结构](../src-tauri/src/sidecar.rs)、[模块说明](./overview.md#数据流) |
| backend://status | 状态事件，携带 `state`、`hostEpoch`、`port` 与最近错误；每次启动、重启、失败都会推送。 | [Desktop 宿主](../README.md) | [监管实现](../src-tauri/src/sidecar.rs) |
| sidecar 日志 | stderr 与生命周期事件写入平台日志目录的 `sidecar.log`，达到 10MB 时下次启动轮转为 `sidecar.log.1`；不记录令牌。 | [Desktop 宿主](../README.md) | [日志实现](../src-tauri/src/sidecar.rs)、[模块说明](./overview.md#日志) |
| 固定回归 | 在原生窗口验证对话隔离、用户授权、返工验收与进程回收。 | [Desktop](../README.md) | [窗口断言](../ui-harness/test/assistant.spec.mjs) |
| 安装包 | 交付宿主、Node、Codex 和监督 sidecar。 | [Desktop](../README.md) | [验收脚本](../scripts/verify-package.mjs) |
| save_result | 由用户选择保存文件或补丁的目标路径。 | [Desktop](../README.md) | [保存成果](overview.md#保存成果) |

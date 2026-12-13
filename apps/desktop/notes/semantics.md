# Desktop 宿主语义表

本表只概括本模块当前负责的概念；字段与行为以引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 桌面宿主 | Tauri 2 应用边界；创建窗口、注册单实例、托管 sidecar 监管，不解析业务请求。 | [Desktop 宿主](../README.md) | [应用入口](../src-tauri/src/main.rs)、[模块说明](./overview.md) |
| sidecar 监管 | 生成一次性令牌，经 stdin 启动 sidecar，按 stdout 的 READY / CLOSED 推进状态；非预期终止按 1/2/4/8/16 秒退避重启，最多 5 次后进入 failed。 | [Desktop 宿主](../README.md) | [监管实现](../src-tauri/src/sidecar.rs)、[模块说明](./overview.md#生命周期) |
| 系统代理 | sidecar 启动时继承 macOS 静态 HTTP(S) 代理，工作进程沿用同一环境，本机回环通信保持直达。 | [Desktop 宿主](../README.md) | [系统代理装配](../src-tauri/src/system_proxy.rs) |
| backend_connection | 页面读取当前 sidecar 的地址、令牌和启动实例标识；READY 之前返回 `backend_not_ready` 或最近失败原因，不返回过期端口；项目选择由 Goal Board 页面持有；Linux 预览通过 `linuxPreview` 不进入项目界面。 | [Desktop 宿主](../README.md) | [应用入口](../src-tauri/src/main.rs)、[连接结构](../src-tauri/src/sidecar.rs)、[模块说明](./overview.md#数据流) |
| backend://status | 状态事件，携带 `state`、`hostEpoch`、`port` 与最近错误；每次启动、重启、失败都会推送。 | [Desktop 宿主](../README.md) | [监管实现](../src-tauri/src/sidecar.rs) |
| sidecar 日志 | stderr 与生命周期事件写入平台日志目录的 `sidecar.log`，达到 10MB 时下次启动轮转为 `sidecar.log.1`；不记录令牌。 | [Desktop 宿主](../README.md) | [日志实现](../src-tauri/src/sidecar.rs)、[模块说明](./overview.md#日志) |
| 关窗与退出 | macOS 关闭窗口只隐藏，Linux 关最后一个窗口即退出；退出等待 CLOSED，超时 kill。 | [Desktop 宿主](../README.md) | [应用入口](../src-tauri/src/main.rs)、[模块说明](./overview.md#生命周期) |
| Linux 启动预览 | 原生窗口验证 sidecar 就绪；不启用项目、Provider 或 Worker。 | [Desktop 宿主](../README.md) | [Linux 打包说明](../README.md#linux-amd64-启动预览)、[预览服务](../../goal-server/src/desktop-preview-http.ts) |
| 单实例 | 第二次启动聚焦已有窗口，不产生第二个 sidecar。 | [Desktop 宿主](../README.md) | [应用入口](../src-tauri/src/main.rs) |
| 项目目录选择 | 主窗口通过 dialog 插件的 `dialog:allow-open` 权限打开系统目录选择器；其他原生对话框不授权。 | [Desktop 宿主](../README.md) | [权限](../src-tauri/capabilities/default.json)、[应用入口](../src-tauri/src/main.rs) |
| 项目选择页 | sidecar 就绪但未打开项目时，页面列出已打开项目、选择目录打开新项目或关闭项目；打开失败按稳定错误码提示配置缺失或设置文件无效。页面持有当前项目，宿主不参与。 | [Goal Board](../../goal-board/README.md) | [选择页](../../goal-board/src/components/ProjectPicker.tsx)、[项目请求](../../goal-board/src/desktop-projects.ts) |
| 项目切换 | 回到项目选择页或选择另一个项目只重建页面状态，不关闭 sidecar 中的项目，也不停止其中的 Goal。 | [Goal Board](../../goal-board/README.md) | [连接 store](../../goal-board/src/api-connection.ts)、[启动门控](../../goal-board/src/main.tsx) |
| UI harness 构建 | `ui-harness` feature 注册 WDIO 测试插件并暴露测试命令；独立配置切换应用标识与前端产物，正式构建不包含这些内容。 | [Desktop 宿主](../README.md) | [Cargo 配置](../src-tauri/Cargo.toml)、[测试配置](../src-tauri/tauri.ui-harness.conf.json)、[应用入口](../src-tauri/src/main.rs) |
| WDIO 交互会话 | 跨命令保留隔离测试窗口，可选离线夹具或指定真实模型并采集证据；不替代固定回归用例。 | [Desktop 宿主](../README.md) | [会话操作](../README.md#wdio-session)、[字面填字与按键动作](../ui-harness/session/actions.mjs) |
| 会话证据索引 | 在会话目录追加命令、发送标记与结局，分开记录动作结果与取证完整性；不保存表单内容或重放动作。 | [Desktop 宿主](../README.md) | [索引说明](../README.md#会话证据索引)、[证据采集](../ui-harness/session/evidence.mjs) |
| Linux WDIO 验收 | 外部驱动验证生产预览的 WebView；窗口管理器执行最大化、还原和关闭，关闭后检查宿主与 sidecar 回收。 | [Desktop 宿主](../README.md) | [测试入口](../ui-harness/run-linux-preview.sh)、[说明](../README.md#linux-启动预览webdriverio) |
| Steer 模型夹具 | 专用离线模型依次响应非流式命名、等待释放的首段流及含本轮 Steer 的续接。漏调、额外调用、错误请求、取消或未释放都不能通过正常完成断言。 | [Desktop 宿主](../README.md) | [夹具实现](../ui-harness/support/model-scenario.cjs)、[窗口断言](../ui-harness/test/flow.spec.mjs) |
| 固定回归截图 | 按 WebView 可视区保存，去除嵌入式驱动快照的底部背景。 | [Desktop 宿主](../README.md) | [截图入口](../ui-harness/support/ui.mjs) |
| Desktop 架构指标验收 | WebdriverIO 在测试 `.app` 中刷新 `packages/<name>` 与 `apps/goal-board` 范围的 CRAP 指标，核对界面显示、后端写出的快照内容，以及采集失败后仍显示并保留旧快照。 | [Desktop 宿主](../README.md) | [双项目流程](../ui-harness/test/flow.spec.mjs)、[测试入口](../ui-harness/run.mjs)、[模块说明](./overview.md#ui-harness) |
| 测试目录与退出命令 | `ui_harness_project_directory` 从环境变量指定的文件读取目录，替代系统目录选择器；`ui_harness_quit` 走 `AppHandle::exit` 与正式退出相同的关闭路径。 | [Desktop 宿主](../README.md) | [应用入口](../src-tauri/src/main.rs)、[UI harness 说明](./overview.md#ui-harness) |
| 打包输入 | Node 22.22.2 按官方 SHA-256 校验后交付 `externalBin`；macOS 随包 `rg` 在打包前完成 ad-hoc 签名。 | [Desktop 宿主](../README.md) | [Node 获取](../scripts/fetch-node.mjs)、[打包准备](../scripts/prepare-package.mjs) |
| 应用签名与 entitlement | Tauri 重签 `Contents/MacOS` 下的应用与 Node，并对两者应用 `allow-jit`；资源目录中的 `rg` 不被重签。 | [Desktop 宿主](../README.md) | [打包配置](../src-tauri/tauri.conf.json)、[entitlement](../src-tauri/entitlements/desktop.plist)、[模块说明](./overview.md#打包与签名) |
| Spec Run 草案校验 | 桌面 sidecar 和执行进程使用内置校验器。 | [Spec Writing](../../../packages/spec-writing/README.md) | [计划规则](../../../packages/spec-writing/notes/overview.md) |
| 架构指标刷新 | 使用随包 Node 运行所选项目的测试，并从该项目解析采集依赖。 | [Goal Server](../../goal-server/README.md) | [项目请求](../../goal-server/notes/desktop-api.md#项目请求) |
| 打包验收 | 校验布局、深度签名、Node entitlement 与 JIT 执行、`rg` 签名，并在真实 `.app` 上重跑 sidecar 冒烟。 | [Desktop 宿主](../README.md) | [验收脚本](../scripts/verify-package.mjs)、[sidecar 冒烟](../../goal-server/scripts/smoke-sidecar.ts) |
| 首次配置 | 项目选择页可通过宿主 HTTP 配置 Provider；工作模型在 Goal 内选择。 | [Goal Board](../../goal-board/README.md) | [Desktop API 对齐表](../../goal-server/notes/desktop-api.md) |

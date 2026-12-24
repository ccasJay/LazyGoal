# Goal Board

Desktop WebView 前端。选择环境、通过 Assistant 委托 Goal、查看 Worker 与验收结论、处理决定和运行控制；项目目录与 Provider 设置保留独立维护入口。

阅读 [模块说明](./notes/overview.md)、[语义表](./notes/semantics.md)、[使用说明](./notes/usage.md)。

- `src/main.tsx`：宿主连接和重连，挂载 Assistant。
- `src/assistant/`：环境目标、验收标准、请求预算、模型选择、决定与原 Run 控制。
- `src/components/`：Provider 设置、项目创建、共享组件。
- `src/api-connection.ts`、`src/desktop-projects.ts`、`src/api.ts`：连接、目录登记和受保护的 HTTP 契约；原协议暂保留以免破坏现有调用方。

旧工作台呈现，包括 Chat、Dock、文件编辑器、架构视图、轨迹和指标，已归档至 [切换前基线](https://github.com/ccasJay/LazyGoal/tree/f3fa0b215e4e79b707449b27edc02202604f248d/apps/goal-board)。不迁移或删除旧数据。恢复方法与验收边界见 [切换说明](../../specs/environment-goal-coordination/cutover.md)。

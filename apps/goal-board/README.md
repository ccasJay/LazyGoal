# Goal Board

React 浏览器前端，呈现固定水位 Activity 时间线、GoalPlan 与按需会话视图。

阅读 [模块说明](./notes/overview.md)、[语义表](./notes/semantics.md)、[使用说明](./notes/usage.md)、[UI 验收工具](./notes/ui-harness.md)。

## 代码架构与目录拓扑

- `src/components/`：展示与交互子组件及业务主视图（`GoalBoard.tsx`、`GoalSession.tsx`、`GoalCard.tsx`、`ModelPicker.tsx`、`MessageComposer.tsx`、`PermissionControl.tsx`、`WorkspaceContext.tsx` 等）。
- `src/hooks/`：领域自治 Hooks，封装网络流与异步状态机（`useRunStream.ts`、`useGoalSession.ts`、`useRunCommands.ts`、`useGoals.ts`、`usePermissions.ts`、`useModelSelection.ts` 等）。
- `src/context/`：局部隔离的双 Context（`GoalSessionContext.tsx` 会话快照、`RunControlContext.tsx` 支持的运行命令）。
- `src/main.tsx`：应用入口；Web 直接挂载 `WorkspaceShell`，桌面先通过 `backend_connection` 取得连接，未打开项目时显示项目选择页。
- `src/api-connection.ts`：后端连接 store、项目作用域路径改写、宿主状态解析与 Tauri 运行时判断。
- `src/desktop-projects.ts`：桌面项目列表、打开与关闭请求，以及返回载荷的边界解析。
- `src/components/ProjectPicker.tsx`：桌面项目选择页，串联目录选择与项目路由。
- `src/api.ts`：HTTP/SSE 协议请求契约封装，所有请求经连接 store 解析实际地址。
- `ui-harness/`：独立的 Playwright UI 验收、确定性截图、视觉回归与声明式交互流程工具集。

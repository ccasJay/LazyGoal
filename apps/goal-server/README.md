# Goal Server

本机 Web Composition Root，连接 Browser、HTTP、Supervisor、Trigger 持久化与独立 Worker，并提供不含诊断信息的 `/healthz` 存活探针。Goal Board 的创建、结构化交互、取消和显式恢复经 Trigger 路径处理；普通后续消息不受支持。模型执行协议由服务端目录解析并随 Goal 安全恢复。

同一模块还提供不启动 HTTP 的 `LocalHost` 与 `ProjectInstance`。本地宿主按工作区身份打开项目，按 `workspaceId` 查找已打开实例、列出可受理项目，并按版本写入 Home 设置。项目实例持有该工作区的 Supervisor 锁、Trigger Store、Goal Store 与 Worker 调度器，供同一进程内的调用方创建和查找 Goal、读取状态与交互详情、查询输入收据、预检审批、提交人工回复、恢复 Worker 检查点和订阅事件。项目关闭保留 Worker 供下一次打开时接管；宿主退出终止仍持有 Goal 的 Worker，并等待恢复证据落盘。

同一模块还提供桌面 sidecar 入口 `createDesktopHttpServer`：在本机回环创建一个 `LocalHost` 和一个 HTTP 服务，按 `workspaceId` 服务多个项目，并复用现有 Goal 路由、投影与 SSE 编码。打包进程入口 `desktop-sidecar-entry.ts` 按 stdin 启动命令报告回环端口，并按协议完成关闭。打包构建与端到端冒烟在 `apps/goal-server` 下由 `npm run build:sidecar` 与 `npm run smoke:sidecar` 提供。

阅读 [模块说明](./notes/overview.md)、[语义表](./notes/semantics.md)。

## 无界面宿主示例

[examples/headless-interaction-handlers.ts](./examples/headless-interaction-handlers.ts) 演示内部 Runtime 会话装配的交互处理器：程序化回答等待、把下一个等待交给真人并解除句柄。该示例不代表 Goal Board 的 Worker/Trigger 用户入口。

```sh
npx tsx apps/goal-server/examples/headless-interaction-handlers.ts
```

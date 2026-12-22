# Goal Server

本机运行时组合根与桌面 sidecar 服务器，连接 Browser 投影、HTTP、Supervisor、Trigger 持久化与独立 Worker。Goal 的创建、结构化交互、取消和显式恢复经 Trigger 路径处理；普通后续消息不受支持。模型执行协议由服务端目录解析并随 Goal 安全恢复。

同一模块还提供不启动 HTTP 的 `LocalHost` 与 `ProjectInstance`。本地宿主按工作区身份打开项目，按 `workspaceId` 查找已打开实例、列出可受理项目，并按版本写入 Home 设置。项目实例持有该工作区的 Supervisor 锁、Trigger Store、Goal Store 与 Worker 调度器，供同一进程内的调用方创建和查找 Goal、读取状态与交互详情、查询输入收据、预检审批、提交人工回复、恢复 Worker 检查点和订阅事件。项目关闭保留 Worker 供下一次打开时接管；宿主退出终止仍持有 Goal 的 Worker，并等待恢复证据落盘。

同一模块还提供桌面 sidecar 入口 `createDesktopHttpServer`：在本机回环创建一个 `LocalHost` 和一个 HTTP 服务，按 `workspaceId` 服务多个项目，并复用现有 Goal 路由、投影与 SSE 编码。打包进程入口 `desktop-sidecar-entry.ts` 按 stdin 启动命令报告回环端口，并按协议完成关闭。打包构建与端到端冒烟在 `apps/goal-server` 下由 `npm run build:sidecar` 与 `npm run smoke:sidecar` 提供。

阅读 [模块说明](./notes/overview.md)、[语义表](./notes/semantics.md)。

## 无界面宿主示例

[examples/headless-interaction-handlers.ts](./examples/headless-interaction-handlers.ts) 演示内部 Runtime 会话装配的交互处理器：程序化回答等待、把下一个等待交给真人并解除句柄。该示例不代表 Goal Board 的 Worker/Trigger 用户入口。

```sh
npx tsx apps/goal-server/examples/headless-interaction-handlers.ts
```

## 单任务 CLI

```sh
LAZYGOAL_HOME=/path/to/isolated-settings node bin/lazygoal.cjs run --headless \
  --workspace /path/to/checkout --model my-model --max-steps 24 \
  --timeout-ms 300000 --output-dir /path/to/new-results < task.md
```

从 stdin 读取一个 UTF-8 任务（上限 1 MiB），使用外部 `LAZYGOAL_HOME/settings.json` 明确选中的模型，只执行一个 Goal。路径必须为绝对路径。步数、请求次数与时限独立可选，显式指定时须为正整数；结果目录必须是 checkout 之外的全新目录。适配器不换模型、不启动 Desktop/HTTP、越界操作直接拒绝并将原因交给模型继续处理，首版不启用 ChatGPT 套餐。Shell 不是通用本地隔离器，可信调用方负责工作区授权与容器隔离；独立配置不是给工具透传凭据的方式。

可用 `--max-requests` 限制模型请求次数，用 `--reasoning-effort` 从连接声明的 `reasoningEfforts` 中选择推理档位；同一 Run 的所有模型请求沿用该档位，省略时使用供应商默认值。stdout 输出一条脱敏 JSON。`completed` 表示执行结束，测试证据见 `verification.lastCheck` 与 `verification.requestedTests`。终态 Run 另输出由已提交证据派生的 `deliveryStatus` 与紧凑 `finalization` 摘要（终态、终止原因、可选 `stopCode`、交付物／证据／未满足计数、最近失败码与恢复提示，不含路径、标签或失败正文）；`waiting` 或尚未终结时不包含这些字段，退出码与验证摘要语义不变。本地 `trajectory.jsonl` 保留完整已提交事件，含模型正文、工具输入与输出，请按私有文件保管。同目录在清理前同时导出经过字段投影的 `model-calls.jsonl`、`context.jsonl` 与 `tool-calls.jsonl` 诊断明细，字段、缺口与限制见 [CLI 契约](notes/overview.md#单任务执行)。打包用 `npm --prefix apps/goal-server run build:headless`（Linux x64、Node 24.24.0）。可选 Harbor 调用见 [独立集成](../../integrations/harbor/README.md)。

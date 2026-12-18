# Goal Board

React 工作区运行在 LazyGoal Desktop 的 WebView 中，通过桌面 sidecar 的项目级 HTTP/SSE 接口读取真实 Goal 摘要和已保存会话。没有可恢复的会话时，它打开当前工作区的 Architecture 视图；工作区标识、面包屑与关闭会话控件都会返回该视图。它支持从初始意图创建 Goal、检索活动与已归档的 Goal、查看已提交的消息与步骤、跟随临时活动、答复当前结构化请求、停止 Worker，以及显式恢复已确认的 Worker 退出。归档与取消归档位于 Goal 信息面板。已有 Goal 不接受普通后续消息。页面不保留示例 Goal；只有工作区布局与选中的 Goal 保存在按工作区隔离的 cookie 中。

## 构建与运行

页面构建到桌面 bundle 中，由 Tauri WebView 加载：

```sh
npm run build:web
npm run desktop
```

`npm run desktop` 重新构建页面、sidecar 与随包运行时，生成 release `.app` 并打开；应用启动 sidecar 并注入后端连接。打包与验收命令见 [Desktop 打包说明](../../desktop/README.md#打包)；不存在独立的浏览器入口。

## 审批修订与重新执行

工具调用等待审批时，审批区域展示完整的工具输入。用 **Edit parameters** 把同一工具的输入改为 JSON，再用 **Preview changes** 执行只读审阅：区域展示原始参数、最终参数与重新计算的作用范围。再次编辑或更改授权范围会使之前的审阅失效，审批按钮只确认当前正在审阅的参数。取消编辑器不会改动原请求。

影响未知的工具结果以独立恢复提示展示：它提供 **Retry action** 与 **Do not run again**，从不提供参数编辑或持续授权。若 Run 进行中 Worker 退出，恢复还需要在已保存的检查点续接之前，显式确认上一次动作可能已产生未知的外部影响。

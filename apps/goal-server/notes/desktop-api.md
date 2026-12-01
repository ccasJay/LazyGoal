# Desktop API 对齐表

以桌面界面发出的请求为准。Tauri IPC 只交付连接和状态，并打开系统目录选择器。页面向 sidecar 发送带 Bearer 令牌的 HTTP/SSE 请求，跨源时校验页面 Origin。宿主请求在零项目时即可使用。项目请求的 `{workspaceId}` 来自打开项目的响应。切换项目只改变当前选中项，关闭项目才调用删除接口。见 [前端路径改写](../../goal-board/src/api-connection.ts)、[sidecar 路由装配](../src/desktop-http.ts) 和 [项目路由](../../../packages/browser/src/browser-project-routes.ts)。

## 宿主请求

| 桌面操作 | 实际请求 | 后端与验收证据 |
| --- | --- | --- |
| 列出、打开、关闭项目 | `GET/POST /api/projects`、`DELETE /api/projects/{workspaceId}` | 路由按项目身份委派给 LocalHost。WDIO 覆盖列出、打开和返回已打开项目。关闭有 [HTTP 集成测试](../test/desktop-http.integration.test.ts)。 |
| 打开 Settings、编辑 Provider、保存默认模型 | `GET/PATCH /api/settings` | 空 Home 返回可用于首次保存的版本。支持 Provider 与完整默认选择，凭据脱敏，版本冲突时拒绝写入。有 [HTTP 验收](../test/desktop-http.integration.test.ts) 和 WDIO 首次配置流程。 |
| 浏览连接的模型 | `POST /api/providers/models` | 支持测试表单中的连接和从 Home 读取凭据的已保存连接。WDIO 使用测试目录响应。 |
| 测试已保存的 Provider 连接 | `POST /api/providers/{connectionName}/test` | 后端已挂载，共用 [Provider HTTP 契约测试](../../../packages/browser/test/browser-provider-actions.test.ts)。当前 Settings 页面没有调用该动作。 |

## 项目请求

下表中的路径接在 `/api/projects/{workspaceId}` 后面。使用界面当前发出的路径，包括项目段后的 `/api` 和会话指标使用的 `/goals`。

| 桌面操作 | 项目段后的实际请求 | 后端与验收证据 |
| --- | --- | --- |
| 查找、打开 Goal 和读会话 | `GET /api/goals`、`GET /api/goals/{goalId}`、同一路径的 `?view=state`、`GET /api/goals/{goalId}/activity` | 已挂载。WDIO 覆盖新建后显示会话和切回后读取原 Goal。 |
| 创建 Goal、继续发消息、回复问题、停止、归档或删除 | `POST /api/control`，通过命令 `kind` 区分动作 | 已挂载。WDIO 覆盖创建，其他命令见 [控制契约](../../../packages/browser/test/browser-control-intents.test.ts) 和 [桌面 HTTP 行为测试](../test/desktop-http.integration.test.ts)。HTTP 行为测试也直接调用对应的子路由。 |
| 会话状态和 SSE | `GET /api/goals/{goalId}/events` | WDIO 覆盖流式提示、切走后继续执行与切回后的最终正文。HTTP 测试覆盖订阅关闭、状态恢复和按项目隔离。 |
| 审批、权限档位与豁免 | `GET /api/project/permission-profile`、`GET /api/goals/{goalId}/interaction-details`、`GET /api/goals/{goalId}/exemptions`、`POST /api/control` | 已挂载。桌面 HTTP 验证询问、审批及权限按项目隔离。 |
| 模型选择器 | `GET /api/models`、`GET /api/goals/{goalId}/models`，含 `view=sources` | 桌面目录只发布项目默认模型或该 Run 已绑定的模型。工作区模型偏好写入和当前 Run 换模型仍不可用。宿主级默认模型通过 Settings 修改。 [项目 Goal 端口](../src/project-goal-api.ts) |
| 工作区和架构视图 | `GET /api/project/workspace`、`GET /api/project/architecture`、`GET /api/project/architecture/source-revision`、`GET /api/project/architecture/reference` | 已挂载。[只读路由集成测试](../test/desktop-project-routes.integration.test.ts)验证入口。架构指标刷新 `GET/POST /api/project/architecture/metrics/refresh` 没有可用的桌面采集端口，启动请求返回 503。 |
| Trajectory、模型输入、Spec 草稿 | `GET /api/goals/{goalId}/trajectory` 及 `runs`、`timeline`、`events/{sequence}` 子路径，`GET /api/goals/{goalId}/model-inputs`、`GET /api/goals/{goalId}/spec-drafts/{runId}` | 已挂载。[只读路由集成测试](../test/desktop-project-routes.integration.test.ts)验证各路由组，当前 WDIO 流程未进入这些页面。 |
| Goal 指标读取与订阅 | `GET /goals/{goalId}/metrics`、`GET /goals/{goalId}/metrics/stream` | 已挂载。[只读路由集成测试](../test/desktop-project-routes.integration.test.ts)覆盖读取入口，WDIO 未单独断言指标流。 |
| 获取或释放 Supervisor | `POST/DELETE /api/goals/{goalId}/supervisor` | 界面调用与路由存在，桌面项目端口缺少处理函数，返回 `supervisor_failed`。 [共享路由](../../../packages/browser/src/browser-goal-routes.ts) · [项目 Goal 端口](../src/project-goal-api.ts) |

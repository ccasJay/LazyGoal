# Desktop API 对齐表

以桌面界面发出的请求为准。Tauri IPC 只交付连接和状态，并打开系统目录选择器。页面向 sidecar 发送带 Bearer 令牌的 HTTP/SSE 请求，跨源时校验页面 Origin。宿主请求在零项目时即可使用。项目请求的 `{workspaceId}` 来自打开项目的响应。切换项目只改变当前选中项，关闭项目才调用删除接口。见 [前端路径改写](../../goal-board/src/api-connection.ts)、[sidecar 路由装配](../src/desktop-http.ts) 和 [项目路由](../../../packages/browser/src/browser-project-routes.ts)。

## 宿主请求

| 桌面操作 | 实际请求 | 后端与验收证据 |
| --- | --- | --- |
| 列出、打开、关闭项目 | `GET/POST /api/projects`、`DELETE /api/projects/{workspaceId}` | 路由按项目身份委派给 LocalHost。WDIO 覆盖列出、打开和返回已打开项目。关闭有 [HTTP 集成测试](../test/desktop-http.integration.test.ts)。 |
| 打开 Settings、编辑 Provider、保存默认模型 | `GET/PATCH /api/settings` | 空 Home 返回可用于首次保存的版本。支持 Provider 与默认选择；默认选择可以省略，Desktop 打开项目、读取历史与列候选都不依赖它。凭据脱敏，版本冲突时拒绝写入。有 [HTTP 验收](../test/desktop-http.integration.test.ts) 和 WDIO 首次配置流程。 |
| 浏览连接的模型 | `POST /api/providers/models` | 支持测试表单中的连接和从 Home 读取凭据的已保存连接。WDIO 使用测试目录响应。 |
| 测试已保存的 Provider 连接 | `POST /api/providers/{connectionName}/test` | Settings 编辑页仅在连接凭据和端点没有未保存改动时提供测试按钮。成功要求供应商实际返回非空模型目录，超时和上游失败显示为失败。 |

## 项目请求

下表中的路径接在 `/api/projects/{workspaceId}` 后面。使用界面当前发出的路径，包括项目段后的 `/api` 和会话指标使用的 `/goals`。

| 桌面操作 | 项目段后的实际请求 | 后端与验收证据 |
| --- | --- | --- |
| 查找、打开 Goal 和读会话 | `GET /api/goals`、`GET /api/goals/{goalId}`、同一路径的 `?view=state`、`GET /api/goals/{goalId}/activity` | 已挂载。WDIO 覆盖新建后显示会话和切回后读取原 Goal。 |
| 创建 Goal、继续发消息、回复问题、停止、解除 blocked 等待、归档或删除 | `POST /api/control`，通过命令 `kind` 区分动作；blocked 等待用 `resume` 携带非空 `content` | 已挂载。[桌面 HTTP 验收](../test/desktop-http.integration.test.ts) 覆盖 blocked 文本恢复、同身份重试、旧修订与待交互拒绝；其他命令见 [控制契约](../../../packages/browser/test/browser-control-intents.test.ts)。 |
| 新建 Goal 时选模 | `POST /api/control` 的 `create_session` 携带 `modelId`，可选 `name`（连接名）与 `reasoningEffort` | 项目端口解析已保存连接和可用模型，选择只绑定到新 Goal。未知连接或不可选模型返回 `409 model_not_selectable`；只给 `name` 不给 `modelId` 直接拒绝。创建不要求选模：省略 `modelId` 时创建不带选型的 Goal，不套用 Settings 默认模型，`reasoningEffort` 也随之拒绝。未选型的 Goal 首次发送返回 `409 model_selection_required`；同路径 `POST /model-selection` 选定后立即派发首个 Run。 |
| 启动 Spec Run | `POST /api/control` 的 `session_input.spec` | 上一 Run 结算后开始新的写作 Run。桌面内置校验器在 Node 中检查草案，已提交内容由 Spec 草案接口读取。 |
| 下一轮消息队列 | `session_input.message` 加 `delivery: queue`，管理用 `session_input.queue_control` | 当前 Run 运行或等待文本输入时可排队。成功结算后按 FIFO 启动后继 Run，失败或取消后等待显式继续。管理命令使用 `queueRevision`。 |
| 打开或定位 Run 产物 | `POST /api/goals/{goalId}/runs/{runId}/artifacts/{open\|reveal}` 携带 `path` | 项目服务核对 Run 的已提交文件结果和当前执行目录。`open` 在文本编辑器中打开，`reveal` 在 Finder 中定位。文件缺失、替换为符号链接或不属于该 Run 时返回 `404 artifact_not_found`。 |
| 会话状态和 SSE | `GET /api/goals/{goalId}/events` | WDIO 覆盖流式提示、切走后继续执行与切回后的最终正文。HTTP 测试覆盖订阅关闭、状态恢复和按项目隔离。 |
| 审批、权限档位与豁免 | `GET /api/project/permission-profile`、`GET /api/goals/{goalId}/interaction-details`、`GET /api/goals/{goalId}/exemptions`、`POST /api/control` | 已挂载。桌面 HTTP 验证询问、审批及权限按项目隔离。 |
| 草稿候选与来源 | `GET /api/projects/{workspaceId}/models`（可选 `?name=`）、`GET /api/projects/{workspaceId}/models?view=sources` | 草稿没有工作模型时按 Home 已声明连接列候选：`?name=` 指定连接，省略时用首个可列目录的连接，有默认选择时优先默认选择所属连接。来源列出已声明连接；草稿未选模时省略 `current`。没有任何连接时来源为空、候选读取返回 `503 model_catalog_unavailable`，界面提示先配置 Provider。[桌面 HTTP 验收](../test/desktop-http.integration.test.ts) 以无默认选择与无连接的临时 Home 覆盖打开、历史读取与候选。 |
| 项目模型选择器 | `GET /api/projects/{workspaceId}/goals/{goalId}/models`（可选 `?runId=` 与 `?name=`）、同路径下 `POST /model-selection` 携带 `runId`、`modelId`，等待点另带 `commitRevision` | 候选来自 Home 中已保存连接。当前 `blocked` 或 `ask_user` 等待点的请求由持有 Goal 的 Worker Runtime 提交；成功后保持同一 Run 与历史，恢复后的模型调用使用新选择。带修订的等待点请求在等待失效后以 `stale_revision` 拒绝。终态 Run 仍可在 Worker 释放后为下一轮预选。等待点选模不改 Home 默认值；新 Goal 默认模型仍在 Settings 修改。 |
| 工作区和架构视图 | `GET /api/project/workspace`、`GET /api/project/architecture`、`GET /api/project/architecture/source-revision`、`GET /api/project/architecture/reference` | 已挂载。[项目路由集成测试](../test/desktop-project-routes.integration.test.ts)验证入口。 |
| 刷新架构指标 | `GET/POST /api/project/architecture/metrics/refresh` | POST 受理后返回 `202 running`，GET 按范围查询结果。同一项目已有采集时返回 409。测试或工具链失败保留旧快照，关闭项目取消采集。见 [项目路由集成测试](../test/desktop-project-routes.integration.test.ts)。 |
| Trajectory、模型输入、Spec 草稿 | `GET /api/goals/{goalId}/trajectory` 及 `runs`、`timeline`、`events/{sequence}` 子路径，`GET /api/goals/{goalId}/model-inputs?runId=`，`GET /api/goals/{goalId}/spec-drafts/{runId}` | [只读路由集成测试](../test/desktop-project-routes.integration.test.ts)用已保存的 Goal 断言 `trajectory/runs` 与 `model-inputs` 返回 `200`；`spec-drafts` 在无草稿产物的 Run 上返回 `404 spec_draft_not_found`，成功读取形态由 [草稿路由测试](../../../packages/browser/test/browser-run-spec.test.ts) 覆盖。当前 WDIO 流程未进入这些页面。 |
| Goal 指标读取与订阅 | `GET /goals/{goalId}/metrics`、`GET /goals/{goalId}/metrics/stream` | 已挂载。[只读路由集成测试](../test/desktop-project-routes.integration.test.ts)用已保存的 Goal 断言读取返回 `200` 且载荷带 `goalId` 与数字 `roundCount`，指标流首帧为 `snapshot`；WDIO 未单独断言指标流。 |
| 获取或释放 Supervisor | `POST/DELETE /api/goals/{goalId}/supervisor` 携带 `{ "runId": "..." }` | 项目端口复用 Goal 命令服务与 Runtime 协调器，资格检查、幂等和快照写入只作用于目标项目。当前 Run 不匹配返回 `stale_run`，Run 运行或等待中返回 `supervisor_busy`，另一项目已持有身份时按项目隔离。 |

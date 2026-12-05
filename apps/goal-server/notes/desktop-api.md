# Desktop API 对齐表

以桌面界面发出的请求为准。Tauri IPC 交付连接和状态，打开系统目录选择器及 ChatGPT 系统浏览器授权。页面向 sidecar 发送带 Bearer 令牌的 HTTP/SSE 请求，跨源时校验页面 Origin。宿主请求在零项目时即可使用。项目请求的 `{workspaceId}` 来自打开项目的响应。切换项目只改变当前选中项，关闭项目才调用删除接口。见 [前端路径改写](../../goal-board/src/api-connection.ts)、[sidecar 路由装配](../src/desktop-http.ts) 和 [项目路由](../../../packages/browser/src/browser-project-routes.ts)。

## 宿主请求

| 桌面操作 | 实际请求 | 后端与验收证据 |
| --- | --- | --- |
| 列出、打开、关闭项目 | `GET/POST /api/projects`、`DELETE /api/projects/{workspaceId}` | 路由按项目身份委派给 LocalHost。桌面侧栏通过项目菜单关闭实例，保留登记项。WDIO 覆盖关闭当前项目、重开登记项，以及关闭后台项目后仍在当前项目工作；关闭有 [HTTP 集成测试](../test/desktop-http.integration.test.ts)。 |
| 读取、添加已登记项目并按标识打开 | `GET/POST /api/project-registry`、`POST /api/project-registry/{workspaceId}/open` | 登记表来自 Home 的 `projects.json`；登记项报告 `opened`／`closed`／`failed`／`unavailable`。重复添加返回同一条目，目录缺失仍保留登记项，打开失败的原因留在侧栏。[HTTP 集成测试](../test/desktop-project-registry.integration.test.ts)覆盖添加、去重、重启读取、目录缺失、并发添加与失败隔离。 |
| 打开 Settings、编辑 Provider | `GET/PATCH /api/settings` | 空 Home 返回可用于首次保存的版本。写入范围为 Provider。旧模型选择仍可用于配置引用诊断。凭据脱敏，版本冲突时拒绝写入。有 [HTTP 验收](../test/desktop-http.integration.test.ts) 和 WDIO 首次配置流程。 |
| 浏览连接的模型 | `POST /api/providers/models` | 支持测试表单中的连接和从 Home 读取凭据的已保存连接。WDIO 使用测试目录响应。 |
| 测试已保存的 Provider 连接 | `POST /api/providers/{connectionName}/test` | Settings 编辑页仅在连接凭据和端点没有未保存改动时提供测试按钮。成功要求供应商实际返回非空模型目录，超时和上游失败显示为失败。 |
| 刷新 ChatGPT 套餐模型 | `POST /api/providers/chatgpt-plan/models` | 使用当前授权重新获取账户模型、容量和可选推理档位。失败时保留已保存的目录。 [HTTP 集成测试](../test/chatgpt-plan.test.ts) |
| ChatGPT 套餐连接 | `GET/POST/PATCH/DELETE /api/providers/chatgpt-plan` | 读取脱敏状态、启动授权、取消和断开。回调绑定本机回环地址，凭据由宿主保存及刷新，成功后账户模型进入项目选择器。 [OAuth 集成测试](../test/chatgpt-plan.test.ts) |

## 项目请求

下表中的路径接在 `/api/projects/{workspaceId}` 后面。使用界面当前发出的路径，包括项目段后的 `/api` 和会话指标使用的 `/goals`。

| 桌面操作 | 项目段后的实际请求 | 后端与验收证据 |
| --- | --- | --- |
| 查找、打开 Goal 和读会话 | `GET /api/goals`、`GET /api/goals/{goalId}`、同一路径的 `?view=state`、`GET /api/goals/{goalId}/activity` | 已挂载。WDIO 覆盖新建后显示会话和切回后读取原 Goal。 |
| 创建 Goal、继续发消息、回复问题、停止、解除 blocked 等待、归档或删除 | `POST /api/control`，通过命令 `kind` 区分动作；blocked 等待用 `resume` 携带非空 `content` | 已挂载。[桌面 HTTP 验收](../test/desktop-http.integration.test.ts) 覆盖 blocked 文本恢复、同身份重试、旧修订与待交互拒绝；其他命令见 [控制契约](../../../packages/browser/test/browser-control-intents.test.ts)。 |
| 新建 Goal 时选模 | `POST /api/control` 的 `create_session` 携带模型 ID 与连接名 | 项目端口解析已保存连接和可用模型，选择只绑定到新 Goal。未知连接或不可选模型返回 `409 model_not_selectable`。 |
| 启动 Spec Run | `POST /api/control` 的 `session_input.spec` | 上一 Run 结算后开始新的写作 Run。桌面内置校验器在 Node 中检查草案，已提交内容由 Spec 草案接口读取。 |
| 下一轮消息队列 | `session_input.message` 加 `delivery: queue`，管理用 `session_input.queue_control` | 当前 Run 运行或等待文本输入时可排队。成功结算后按 FIFO 启动后继 Run，失败或取消后等待显式继续。管理命令使用 `queueRevision`。 |
| 打开或定位 Run 产物 | `POST /api/goals/{goalId}/runs/{runId}/artifacts/{open\|reveal}` 携带 `path` | 项目服务核对 Run 的已提交文件结果和当前执行目录。`open` 在文本编辑器中打开，`reveal` 在 Finder 中定位。文件缺失、替换为符号链接或不属于该 Run 时返回 `404 artifact_not_found`。 |
| 会话状态和 SSE | `GET /api/goals/{goalId}/events` | WDIO 覆盖流式提示、切走后继续执行与切回后的最终正文。HTTP 测试覆盖订阅关闭、状态恢复和按项目隔离。 |
| 审批、权限档位与豁免 | `GET /api/project/permission-profile`、`GET /api/goals/{goalId}/interaction-details`、`GET /api/goals/{goalId}/exemptions`、`POST /api/control` | 已挂载。桌面 HTTP 验证询问、审批及权限按项目隔离。 |
| 项目模型选择器 | `GET /api/projects/{workspaceId}/goals/{goalId}/models`、同路径下 `POST /model-selection` | 候选来自 Home 中已保存连接。当前 `blocked` 或 `ask_user` 等待点的请求携带 `commitRevision` 并由持有 Goal 的 Worker Runtime 提交；成功后保持同一 Run 与历史，恢复后的模型调用使用新选择。带修订的等待点请求在等待失效后拒绝。终态 Run 仍可在 Worker 释放后为下一轮预选。工作模型保存在 Goal 快照。新 Goal 首次发送须选择连接和模型。 |
| 工作区和架构视图 | `GET /api/project/workspace`、`GET /api/project/architecture`、`GET /api/project/architecture/source-revision`、`GET /api/project/architecture/reference` | 已挂载。[项目路由集成测试](../test/desktop-project-routes.integration.test.ts)验证入口。 |
| 刷新架构指标 | `GET/POST /api/project/architecture/metrics/refresh` | POST 受理后返回 `202 running`，GET 按范围查询结果。同一项目已有采集时返回 409。测试或工具链失败保留旧快照，关闭项目取消采集。见 [项目路由集成测试](../test/desktop-project-routes.integration.test.ts)。 |
| Trajectory、模型输入、Spec 草稿 | `GET /api/goals/{goalId}/trajectory` 及 `runs`、`timeline`、`events/{sequence}` 子路径，`GET /api/goals/{goalId}/model-inputs`、`GET /api/goals/{goalId}/spec-drafts/{runId}` | 已挂载。[只读路由集成测试](../test/desktop-project-routes.integration.test.ts)验证各路由组，当前 WDIO 流程未进入这些页面。 |
| Goal 指标读取与订阅 | `GET /goals/{goalId}/metrics`、`GET /goals/{goalId}/metrics/stream` | 已挂载。[只读路由集成测试](../test/desktop-project-routes.integration.test.ts)覆盖读取入口，WDIO 未单独断言指标流。 |
| 获取或释放 Supervisor | `POST/DELETE /api/goals/{goalId}/supervisor` | 项目端口复用 Goal 命令服务与 Runtime 协调器，资格检查、幂等和快照写入只作用于目标项目。当前 Run、运行状态与其他项目都由后端校验。 |

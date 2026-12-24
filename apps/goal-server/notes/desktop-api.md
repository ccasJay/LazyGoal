# Desktop API 对齐表

以桌面界面发出的请求为准。Tauri IPC 交付连接和状态，打开系统目录选择器及 ChatGPT 系统浏览器授权。页面向 sidecar 发送带 Bearer 令牌的 HTTP/SSE 请求，跨源时校验页面 Origin。宿主请求在零项目时即可使用。项目请求的 `{projectId}` 来自项目登记表的响应，与目录无关。切换项目只改变当前选中项，关闭项目才调用删除接口。见 [前端路径改写](../../goal-board/src/api-connection.ts)、[sidecar 路由装配](../src/desktop-http.ts) 和 [项目路由](../../../packages/browser/src/browser-project-routes.ts)。

## 宿主请求

| 桌面操作 | 实际请求 | 后端与验收证据 |
| --- | --- | --- |
| 列出、关闭已打开项目 | `GET /api/projects`、`DELETE /api/projects/{projectId}` | `GET` 返回已打开项目的 `projectId`、登记名称与主目录；`DELETE` 按项目标识关闭实例并保留登记项，未知项目视为已关闭，路由按项目身份委派给 LocalHost。打开一律走项目登记表，不再提供 `POST /api/projects`。桌面侧栏通过项目菜单关闭实例。WDIO 覆盖关闭当前项目、重开登记项，以及关闭后台项目后仍在当前项目工作；关闭有 [HTTP 集成测试](../test/desktop-http.integration.test.ts)。 |
| 读取、创建项目、增删目录、设置主目录并按标识打开 | `GET/POST /api/project-registry`、`POST/DELETE /api/project-registry/{projectId}/folders`、`PUT /api/project-registry/{projectId}/main-folder`、`POST /api/project-registry/{projectId}/open` | 登记表来自 Home 的 `projects.json`（schemaVersion 2）；登记项携带与目录无关的 `projectId`、`name`、`mainFolderId`、每个目录的 `branch`／`missing`，并报告 `opened`／`closed`／`failed`／`unavailable`。添加目录响应随项目返回事务回执 `folderAddition: {folderId, added}`；规范化后已存在时为同一 ID、`added: false`，不重复写入。目录缺失仍保留登记项，没有主目录时打开返回 `409 project_main_folder_required`，打开失败的原因留在侧栏。[HTTP 集成测试](../test/desktop-project-registry.integration.test.ts)覆盖添加、去重、重启读取、同一仓库两个子目录、目录缺失、并发创建与失败隔离。 |
| 修改主目录、增删目录后让打开的项目反映新状态 | 登记表写操作不关闭已打开项目，新建 Goal 与项目级架构按当前主目录取数 | 数据目录、已有 Goal 的快照与执行目录都不变，运行中的 Worker 按既有分离语义保留。切换主目录后新建的 Goal 从新目录启动。 |
| 打开 Settings、编辑 Provider、保存默认模型 | `GET/PATCH /api/settings` | 空 Home 返回可用于首次保存的版本。该端点通过 `providers.<family>.<name>` 创建或删除单个连接，或通过其子路径更新既有连接；完整连接写入只创建，任何协议的同名连接都返回 `409`，并发时由原子版本检查保证不覆盖。默认选择可省略，打开项目、读取历史与列候选都不依赖它，旧模型选择仍可用于配置引用诊断。凭据脱敏，版本冲突时拒绝写入。有 [HTTP 验收](../test/desktop-http.integration.test.ts) 和 WDIO 首次配置流程。 |
| 浏览连接的模型 | `POST /api/providers/models` | 支持测试表单中的连接和从 Home 读取凭据的已保存连接。WDIO 使用测试目录响应。 |
| 测试已保存的 Provider 连接 | `POST /api/providers/{connectionName}/test` | Settings 编辑页仅在连接凭据和端点没有未保存改动时提供测试按钮。成功要求供应商实际返回非空模型目录，超时和上游失败显示为失败。 |
| 刷新 ChatGPT 套餐模型 | `POST /api/providers/chatgpt-plan/models` | 使用当前授权重新获取账户模型、容量和可选推理档位。失败时保留已保存的目录。 [HTTP 集成测试](../test/chatgpt-plan.test.ts) |
| ChatGPT 套餐连接 | `GET/POST/PATCH/DELETE /api/providers/chatgpt-plan` | 读取脱敏状态、启动授权、取消和断开。回调绑定本机回环地址，凭据由宿主保存及刷新，成功后账户模型进入项目选择器。 [OAuth 集成测试](../test/chatgpt-plan.test.ts) |

## 项目请求

下表中的路径接在 `/api/projects/{projectId}` 后面。使用界面当前发出的路径，包括项目段后的 `/api` 和会话指标使用的 `/goals`。

| 桌面操作 | 项目段后的实际请求 | 后端与验收证据 |
| --- | --- | --- |
| Assistant 查看、委托、审批和控制 | `GET/POST /assistant` | [路由](../src/assistant/routes.ts)按已登记项目返回协作快照。控制操作绑定委派、Run 和执行代次。参见[隔离与恢复测试](../test/desktop-assistant.integration.test.ts)和[模型传输测试](../test/desktop-assistant-transport.test.ts)。 |
| Goal 文件树、当前文本及 ArchViewer 函数 | `GET /api/projects/{projectId}/goals/{goalId}/files/{directory,text,function}` | [受鉴权项目路由](../src/desktop-project-read-routes.ts)每次复核仍挂载的冻结根。目录按相对路径/游标分层查询，正文上限 256 KiB；函数凭据失效不回退到当前文件。[真实 HTTP 验收](../test/desktop-project-routes.integration.test.ts) |
| Goal 当前文件编辑 | `GET /api/projects/{projectId}/goals/{goalId}/files/editor?path=…`，`PUT` 同路径接收 `version` 与 `text`；`GET .../files/previous?path=…` | 只向鉴权的已打开项目提供。打开时预检父目录权限与文件元数据。macOS 随包辅助程序在 APFS 上可保留已支持的 Finder 标签和备注；不能安全保留时返回 `415 file_metadata_unsupported`，只读正文另行授权。保存复核通过、版本匹配且冻结执行根仍授权时，才原子替换已有普通 UTF-8 文件；版本变更返回 `409`。上一版来自私有恢复副本，读取不自动恢复。 |
| 查看 Goal 测试验收 | `GET /api/goals/{goalId}/verification` | 只读已提交的受支持测试收据和仍挂载的执行根；明确要求、历史执行、当前覆盖分别给出。不触发测试或模型。见 [持久证据回归](../test/goal-verification.test.ts)。 |
| 查找、打开 Goal 和读会话 | `GET /api/goals`、`GET /api/goals/{goalId}`、同一路径的 `?view=state`、`GET /api/goals/{goalId}/activity` | 已挂载。WDIO 覆盖新建后显示会话和切回后读取原 Goal。 |
| 停止当前 Run | `POST /api/control` 的 `session_input.interrupt`；`GET /api/goals/:goalId/inputs/:inputId` 查询原收据 | 首次持久受理返回 202；同身份与同载荷返回当前收据（200），异载荷或过期的新请求拒绝。收据与 Run 是否结束分别观察。 |
| 创建 Goal、继续发消息、回复问题、解除 blocked 等待、归档或删除 | `POST /api/control`，通过命令 `kind` 区分动作；blocked 等待用 `resume` 携带非空 `content` | 已挂载。[桌面 HTTP 验收](../test/desktop-http.integration.test.ts) 覆盖 blocked 文本恢复、同身份重试、旧修订与待交互拒绝；其他命令见 [控制契约](../../../packages/browser/test/browser-control-intents.test.ts)。Goal 的项目目录已从登记表移除时，会推进执行的输入（含 `/api/control` 的 `session_input`）返回 `400 goal_workspace_unmounted`，直接输入路由另带原目录；读取详情、轨迹与归档不受影响。 |
| 新建 Goal 时选模 | `POST /api/control` 的 `create_session` 携带模型 ID 与连接名 | 项目端口解析已保存连接和可用模型，选择只绑定到新 Goal。未知连接或不可选模型返回 `409 model_not_selectable`。 |
| 启动 Spec Run | `POST /api/control` 的 `session_input.spec` | 上一 Run 结算后开始新的写作 Run。桌面内置校验器在 Node 中检查草案，已提交内容由 Spec 草案接口读取。 |
| 下一轮消息队列 | `session_input.message` 加 `delivery: queue`，管理用 `session_input.queue_control` | 当前 Run 运行或等待文本输入时可排队。成功结算后按 FIFO 启动后继 Run，失败或取消后等待显式继续。管理命令使用 `queueRevision`。 |
| 只读审阅 Run 写入 | `GET /api/projects/{projectId}/goals/{goalId}/runs/{runId}/changes?through=…`；单文件使用 `changes/file?through=…&path=…` | 已结算 Run 才可读取，水位不符返回 409。按提交事实显示连续的写前与写后版本，不接受客户端提供根、Git 基准或摘要。缺口和不可用不解释为零改动。 |
| 打开或定位 Run 产物 | `POST /api/goals/{goalId}/runs/{runId}/artifacts/{open\|reveal}` 携带 `path` | 项目服务核对 Run 的已提交文件结果和当前执行目录。`open` 在文本编辑器中打开，`reveal` 在 Finder 中定位。文件缺失、替换为符号链接或不属于该 Run 时返回 `404 artifact_not_found`。 |
| 当前文件变化提示 | `GET /api/goals/{goalId}/files/changes` | 仅 Desktop。`directory` 可重复（最多 32），`file` 可选，路径相对 Goal 执行根。订阅和重连先提示重读；只发送失效提示，正文和列表仍走现有授权端口。 |
| 会话状态和 SSE | `GET /api/goals/{goalId}/events` | WDIO 覆盖流式提示、切走后继续执行与切回后的最终正文。HTTP 测试覆盖订阅关闭、状态恢复和按项目隔离。 |
| 审批、权限档位与豁免 | `GET /api/project/permission-profile`、`GET /api/goals/{goalId}/interaction-details`、`GET /api/goals/{goalId}/exemptions`、`POST /api/control` | 已挂载。桌面 HTTP 验证询问、审批及权限按项目隔离。 |
| 项目模型选择器 | `GET /api/goals/{goalId}/models`、同路径下 `POST /model-selection` | 候选来自 Home 中已保存连接。当前 `blocked` 或 `ask_user` 等待点的请求携带 `commitRevision` 并由持有 Goal 的 Worker Runtime 提交；成功后保持同一 Run 与历史，恢复后的模型调用使用新选择。带修订的等待点请求在等待失效后拒绝。终态 Run 仍可在 Worker 释放后为下一轮预选。工作模型保存在 Goal 快照，新 Goal 首次发送须选择连接和模型；等待点选模不改 Home 默认值，新 Goal 默认模型仍在 Settings 修改。 |
| 工作区和架构视图 | `GET /api/project/workspace`、`GET /api/project/architecture`、`GET /api/project/architecture/source-revision`、`GET /api/project/architecture/reference` | 已挂载。[项目路由集成测试](../test/desktop-project-routes.integration.test.ts)验证入口。项目级架构按项目执行根读取，供尚未按 Goal 读取的调用方使用。 |
| 查看某个 Goal 的实际执行目录架构 | `GET /api/goals/{goalId}/architecture`、同前缀的 `/source-revision` 与 `/reference?from=…&to=…` | 扫描根取该 Goal 快照的 `authorization.workspace.executionRoot`：本地执行读原目录，worktree 执行读该 worktree，切换项目主目录不影响旧 Goal。执行目录已删除时返回 `503 architecture_source_missing` 与原目录，不退化为项目根；Goal 不存在返回 `404 goal_not_found`。[执行目录集成测试](../test/goal-execution-directory.integration.test.ts)覆盖两个源码可区分的目录与目录删除。 |
| 刷新某个 Goal 执行目录的架构指标 | `GET/POST /api/goals/{goalId}/architecture/metrics/refresh` | 采集在该 Goal 的执行目录运行，快照仍写入项目数据目录。POST 受理返回 `202 running`，同一 Goal 已有采集返回 `409 metrics_refresh_in_progress`，非法范围返回 `400 metrics_scope_invalid`，执行目录已删除返回 `503 architecture_source_missing`。 |
| 刷新架构指标 | `GET/POST /api/project/architecture/metrics/refresh` | POST 受理后返回 `202 running`，GET 按范围查询结果。同一项目已有采集时返回 409。测试或工具链失败保留旧快照，关闭项目取消采集。见 [项目路由集成测试](../test/desktop-project-routes.integration.test.ts)。 |
| 程序活动预览 | `GET /api/projects/{projectId}/api/goals/{goalId}/trajectory/events/{sequence}/program?runId=…&watermark=…` | 继承项目路由与 Trajectory 鉴权；按展开时的提交水位读取程序、子调用摘要和结果。 [轨迹预览测试](../../../packages/browser/test/browser-program-activity.test.ts) |
| Trajectory、模型输入、Spec 草稿 | `GET /api/goals/{goalId}/trajectory` 及 `runs`、`timeline`、`events/{sequence}` 子路径，`GET /api/goals/{goalId}/model-inputs`、`GET /api/goals/{goalId}/spec-drafts/{runId}` | 已挂载。[只读路由集成测试](../test/desktop-project-routes.integration.test.ts)验证各路由组，当前 WDIO 流程未进入这些页面。 |
| Goal 指标读取与订阅 | `GET /goals/{goalId}/metrics`、`GET /goals/{goalId}/metrics/stream` | 已挂载。[只读路由集成测试](../test/desktop-project-routes.integration.test.ts)覆盖读取入口，WDIO 未单独断言指标流。 |
| 获取或释放 Supervisor | `POST/DELETE /api/goals/{goalId}/supervisor` | 项目端口复用 Goal 命令服务与 Runtime 协调器，资格检查、幂等和快照写入只作用于目标项目。当前 Run、运行状态与其他项目都由后端校验。 |

Architecture 可分享引用随已有普通续接消息提交。Sidecar 在受理前验证原 Goal 当前仍挂载的执行目录、证据版本与目标，冻结有限摘要；已有回执仍按原输入去重，不再读盘。

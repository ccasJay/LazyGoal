# 浏览器服务边界

桌面项目作用域与本机进程内宿主共用的访问检查、Goal 命令、历史读取与投影路由；不拥有前端视图。本文描述当前实现、使用边界与限制；[公开入口](../src/index.ts)。


会话投影从当前 Snapshot 公开用户中断的 `requested`／`finished` 状态及未知工具效果标记，不推断模型收尾进度。执行语义见 [Runtime](../../runtime/notes/overview.md)。

## 职责

正式消息投影保留 Snapshot 中的稳定消息身份、所属 Run 和事实锚点位置；窄状态摘要、Activity 历史、消息读取与 SSE 提交通知复用同一位置，不依据连接到达时间排序。已提交模型／阶段正文的实时通知携带用途与正文来源键，客户端可将短检查点与仍在增长的同源预览合并显示。

[`@lazygoal/browser`](../src/index.ts) 负责本机入口的短期能力令牌、Host/Origin 检查、安全响应头、正式工作区 Goal 投影、类型化命令、当前工作区源码架构扫描和实时事件。它不拥有 Goal 状态或持久化。

## 入口与访问边界

进程内宿主通过 `createBrowserSessionAccess` 创建随机能力令牌，并从同一令牌派生不含凭据的稳定 `externalId`，供 Goal Server 把通过 Bearer 校验的连接映射为 Trigger Actor。绑定监听 Origin 后，请求须匹配精确 Host、同源约束与 Bearer 令牌；安全响应头禁止缓存与嵌套。桌面 sidecar 使用自己的随机令牌与 CORS 中间件，复用同一 Bearer 语义。

授权后，`GET /api/goals` 从正式工作区 Catalog 返回真实 Goal 摘要，并同时给出 `unreadableCount`：无法解码的旧版本快照按条跳过并计数，搜索面板据此说明列表不完整，而不是把不可读数据当作不存在；只有目录级读取失败才返回 `goal_list_unavailable`。`GET /api/goals/:goalId` 从正式 Snapshot 和各 Run 的 Trajectory 返回完整会话投影。`GET /api/goals/:goalId?view=state` 返回 Snapshot-only 窄状态，不内嵌消息、步骤和阶段历史；当前失败 Run 的错误摘要从 Snapshot stopReason 投影到 `currentRunTerminalDetail`，无需读取 Trajectory；它保留当前 Run、等待与 Action、队列、中断、GoalPlan 及当前会话摘要。Goal 列表读取使用 Composition Root 暴露的正式工作区 Store 与 Trajectory 读取器，不经过含 Benchmark 的聚合目录。

`GET /api/goals/:goalId/activity` 提供默认 50、最大 100 个原子项的 Activity 窗口，接受可选 Run 过滤和互斥的 `before`／`after` cursor。消息最多返回 4,000 UTF-16 code unit 摘要；截断正文按 messageId 使用既有消息详情读取。助手过程消息按 Snapshot 位置与已提交阶段事件关联；显式 Think 按请求序号关联。两者参与阶段跨页完整性判断。事实投影只公开白名单事件类型、稳定身份、必要 Action／阶段关联，以及同一 Action 的最终安全工具状态与生命周期记录，不发送事件 payload、原始 Observation、工具参数或模型内部内容。cursor 固定首次窗口内每个 Run 的 messageCount、throughMessageId 和 Snapshot 已提交 Trajectory 序号；后续正文、Observation、后继 Run 与未提交 tail 不进入该窗口。页面给出实际页范围、两侧未加载缺口的准确项数与首尾位置、Run 水位及跨页阶段／Action 组完整性提示。Activity 和窄状态路由均位于 BrowserSessionAccess 之后，Host、Origin 与 Bearer 校验在 Snapshot/Trajectory 读取之前执行。

Activity 助手消息附带 Runtime 明确写入的 `process`、`answer` 或 `notice` 用途，用户消息不带此字段。来源为已保存 `model_text` 或 `stage_output` 的助手消息另行携带 Runtime 正文来源键，供前端接管同来源的临时正文。`run_stage_declared` 事实可额外带最多 1,000 字符的声明目标；其他事件不能携带该字段。前端按 Activity position 交错显示消息、白名单事实与 Run 边界；Run 完成状态仍取自 Snapshot 状态，不由阶段接受或过程正文推断。

Activity 响应项数有界；当前文件 JSONL 读取器仍可扫描整个 Run 文件，接口不承诺磁盘随机访问或 I/O 成本有界。完整会话投影仍限制历史数量、消息正文长度（每条最多 64,000 字符）及其他预览文本，并省略 Profile、模型配置、供应商隐藏推理、原始事件及完整 Tool 输入/输出。内置文件、搜索和网页工具仅投影有界路径或查询摘要，用于 Activity 操作标题；写入正文和其他参数仍不投影。Bash 步骤按 Action 身份合并模型决定与执行事件；展开后只显示限长命令，以及已提交 Observation 中的成功输出白名单字段或失败说明，整个会话最多投影 100 组 Bash 详情。步骤可显示已提交的模型纠错和模型/Tool 重试摘要，逐次模型请求尝试以可读原因与状态码呈现；Run 终态显示稳定失败原因或等待原因，模型请求失败沿用 Runtime 记录的可读摘要而不是通用文案。终态 `complete` 决策由 Run 状态显示，不另生成一条步骤。Tool 结果只有在 Snapshot 纳入 `observation_recorded` 后才显示为已完成步骤；恢复后被纳入的新提交边界可能包含旧的 `tool_finished`，单独该事件不会确认结果。缺失 Goal 与不可读数据分别返回 404 和稳定的 500 错误码。在包含内部阶段的 Run 中，完整会话投影仍可从已提交轨迹事件聚合阶段上下文（`stages`），按首次声明顺序保留阶段身份及修订、验收条件、生命周期状态和审查反馈，步骤携带其 `stageId`。Activity 页则逐项呈现安全事实和有界阶段声明目标；跨页阶段上下文从已提交声明提取至多 1,000 个 UTF-16 代码单元的目标，并提供阶段和 Action 来源是否完整位于本页的 `completeWithinPage`。中间阶段接受不标记 Run 完成，审查拒绝后的阶段维持进行中；刷新或重连后来源身份保持稳定。

Goal 列表包含持久化的归档标记。Goal information 面板仅允许对已完成、失败或取消的 Goal 归档与删除；归档保留 Snapshot 和运行记录，从最近列表隐藏但仍可由搜索打开，可取消归档。`POST /api/goals/:goalId/archive` 设置或清除归档标记。`DELETE /api/goals/:goalId` 清理该 Goal 的 Snapshot、Trajectory、模型输入、指标、诊断 Trace、检索 Sidecar 和 Goal 级授权，保留 Workspace 级授权与工作区文件。终态管理拒绝仍有未处理输入或未完成收尾的 Goal；删除先清理附属数据、最后删除快照，清理失败时可重试。两条路由都受会话令牌保护，缺失返回 404，非终态返回 409。

`POST /api/goals` 只接受有界 JSON 中的稳定 Goal ID、稳定首条 `inputId`、非空意图与可选的模型 ID 和连接名，并委派现有无界面装配的会话所有者创建 Session。省略模型时解析当前工作区 Web 模型偏好，也可由装配提供进程默认选择；模型 ID 由服务端目录重新验证，Agent 定义和执行策略由本机装配，旧 Profile 选择字段会被拒绝。受理仅在 Goal、首条用户消息、Run 与受理收据成功保存后返回，执行由 Runtime 会话所有者在后台推进；同身份同载荷的重试返回既有收据与原 Goal，异载荷返回身份冲突。另一个 Goal 持有实例执行名额时拒绝新建。页面断开不会取消已受理的执行。

所有 JSON 请求体先经传输层校验（Content-Type、字节上限与 UTF-8/JSON 解码），再由 `@lazygoal/web-contracts` 生成的命令绑定读取并剥离未知字段；route 保留 wire ID、路径身份、kind/跨字段关系、固定 HTTP 错误映射与有界未知字段诊断，不维护第二套 body 字段白名单。Provider 动作端点只接受已声明的查询字段，`apiKey: null` 与空白值被合同拒绝。

`POST /api/goals/:goalId/inputs` 受理统一会话输入联合：`message`、`steer`、`interrupt`、`respond`、`resume`、`queue_control` 与 `compact`，每项都携带 Goal 内稳定 `inputId`。端口通过 `goalWorkspaceMount` 报告 Goal 授权的项目目录是否仍在项目挂载范围内：`unmounted` 时 `message`、`spec`、`respond`、`resume` 与 `retry` 在受理前返回 `400 goal_workspace_unmounted` 与 `directory`，`interrupt`、`steer`、`queue_control` 与 `compact` 不推进执行因此不受限制；`POST /api/goals/:goalId/supervisor` 的提升同样先做该判定，卸任不做；`POST /api/control` 的 `session_input` 以同一错误码拒绝同一组输入（收据只携带错误码，原目录来自 Goal 列表的执行位置）。读取列表、详情、Activity、Trajectory 与归档不经过该判定。端口省略该能力或判定失败时不阻止受理，由既有受理路径给出结论。`compact` 只携带目标 `runId`，由 Runtime 绑定 Goal 的当前 Epoch 执行一轮整理：不写入对话、不创建业务 Run；无法切换窗口时以 `context_compaction_unavailable` 返回稳定原因。Browser 只做严格 wire 校验与安全投影，受理、去重、队列、执行所有权与恢复判定全部委派 Runtime 会话所有者：新受理返回 202，同身份同载荷的既有收据返回 200，业务拒绝返回稳定错误码（字段错误 400、文本超限 413、Goal 缺失 404、身份／状态／容量冲突与 busy 409、关闭或保存结果不明 503）。`respond` 携带当前 `runId`、`requestId` 与问答回答或 Action 批准／拒绝／恢复载荷，由 Runtime 再次校验等待类型与身份；旧身份、错配等待点或载荷冲突不写入收据，普通文本也不能代答结构化等待。`GET /api/goals/:goalId/inputs/:inputId` 按身份返回持久化收据及应用关联，未找到与读取失败分别返回明确结果。

`GET /api/goals/:goalId/actions/:actionId?runId=...` 仅在该 Goal/Run 仍处于对应 Action 审批等待时返回完整 canonical Tool 输入。常规会话投影只携带限长输入预览；写入类 Tool 额外投影目标路径。`GET /api/goals/:goalId/exemptions?runId=...` 只列出当前 Goal 与 workspace 的边界越界豁免摘要，不暴露精确输入摘要；`DELETE /api/goals/:goalId/exemptions/:exemptionId` 按豁免身份撤销并返回更新后的列表。`GET /api/project/permission-profile` 读取工作区当前档位与修订；`POST /api/project/permission-profile` 携带读取到的修订提交 `sandbox`、`approvals`、`reviewer` 与 `writableRoots`，并发覆盖返回冲突。这些端点均受 BrowserSessionAccess 保护；按 Goal 读取或撤销豁免时，服务层重验当前 Run 身份。

普通 `message` 不绑定发送时的旧 Run：运行中或等待交互时按受理顺序进入该 Goal 的持久化队列，Goal 处于可启动终态且无恢复或队列暂停约束时由 Runtime 为队首创建后继 Run。终止态或 Interrupt 暂停保留队列与暂停原因，只有显式 `queue_control` 继续才解除。`steer` 只面向当前 running Run，受理不取消在途调用，应用发生在既有模型安全边界并写入真实用户消息；旧 Run、已进入中断或非 running 目标明确拒绝，不会静默降级为普通队列消息。`interrupt` 按目标 Run 与稳定身份在同一提交内保存中断意图并暂停队列，随后委派执行器中止执行并直接结算取消，不再调用模型，重复请求返回同一收据。用户终止只影响目标 Run，最终以 cancelled 结算；普通服务关闭或断连不生成该意图。会话投影按顺序公开已受理、尚未应用的 Steer，并区分队列、暂停、提交修订、中断阶段与是否需要显式恢复。

`POST /api/goals/:goalId/supervisor` 提升当前 Goal，`DELETE /api/goals/:goalId/supervisor` 卸任；两者只接受当前 `runId`，由管理命令服务串行校验 Run 边界与单例后交给 Coordinator。单例查询范围由当前 API 端口的数据所有者决定；桌面端在项目实例内查询与保存。只有已装配独立角色且没有其他 supervisor 时才能提升；调用不携带替代定义。角色未配置时返回稳定拒绝码；重复提升与无绑定的卸任返回 `existing: true`。

`GET /api/goals/:goalId/events` 订阅整个 Goal，不再要求客户端绑定单一当前 Run，也不接受 `runId` 查询参数。该路由用 Hono `streamSSE` 写出 `event: update` 与 JSON `data:`，并在返回前恢复 `cache-control: no-cache, no-transform` 与 `x-accel-buffering: no`；客户端断开、feed 正常结束或迭代失败都会结束响应，并只释放本连接的一次 Browser feed 订阅。Goal 事件不设置 metrics 的 5 秒写超时：慢客户端由 128 项有界 `LiveEventQueue` 关闭本连接订阅，HTTP 连接可能保持到客户端断开。首项是 `state_sync` 安全会话状态，并可携带同一提交的 `BrowserControlSnapshot`；其后按来源顺序输出 `input_result`（按 `inputId` 关联受理与拒绝）、控制事实与公开执行活动；后继 Run 开始不关闭订阅、不遗漏开始事件。事件仅投影白名单活动和长度受限的助手文本与公开思考流：内部块协议中公开普通正文增量与整块完成映射为 `assistant_text_delta`，公开原生推理增量与整块完成映射为 `assistant_reasoning_delta`，两者均携带独立来源键与块内起始位置；正文来源确定不会提交时另发 `assistant_text_invalidated`，结构化 JSON、Tool 参数、调用失败摘要及未识别载荷不转发。Trajectory／Checkpoint 事件与 Goal 保存发送带 `eventTypes`、可选 `actionId`／`executionUnitId` 与提交修订的 `state_committed`，并只声明实际变化的 `ControlScope`；订阅缺口、同步读取失败、背压关闭或连接故障发送带稳定 `code` 与 `resync` 的 `stream_fault`，不代表 Run 完成。

模型开始事件投影真实来源时间，以及来源提供的调用阶段、调用身份和执行单元；不复制模型输入或输出。Bash 的实时及已提交活动输入摘要只公开至多 240 字符的命令，不带环境或其它参数。实时工具活动的安全 DTO 附带 ExecutionStream 自己的 `sourceEventId` 与 `sourceCursor`，并保留跨流调用对齐所需的 `actionId` 与 `executionUnitId`。这些来源标识不等同于 Trajectory 中同名字段；`actionId` 与 `executionUnitId` 用于将同一调用的暂时活动与已提交步骤对齐。输入与结果仅允许投影白名单摘要，不发送任意 Tool 参数、原始 Tool 输出或隐藏推理。助手可见回复投影为 `assistant_reply` 内容边界；等待建立与结算、Run 状态与终态、工具尝试分别投影为 `interaction_opened`／`interaction_settled`、`run_status_changed`／`run_result` 与 `tool_activity`，不再压扁为通用活动边界。

## 项目作用域路由

`createBrowserProjectRoutes` 只提供 `GET /api/projects` 与 `DELETE /api/projects/:projectId`：前者把已打开项目与登记名称委派给宿主端口，登记表损坏时返回 `500 project_registry_invalid`；后者关闭成功返回 `204`，上一实例仍在结算返回 `409 project_closing`，结算未完整完成返回 `500 project_close_failed`，未知项目视为已关闭。项目只能通过登记表路由创建与打开，按目录打开不再提供。

`createBrowserProjectRegistryRoutes` 提供项目登记表的六条路由：`GET /api/project-registry` 返回 `{ projects }`；
`POST /api/project-registry` 接收 `{ name, directory? }`，可在创建时一起登记主目录，不提供目录则创建空项目；`POST /api/project-registry/:projectId/folders` 接收
`{ directory }` 添加目录；`DELETE /api/project-registry/:projectId/folders/:folderId` 移除目录；
`PUT /api/project-registry/:projectId/main-folder` 接收 `{ folderId }`（或 `null` 清除）设置主目录；`POST
/api/project-registry/:projectId/open` 打开实例。写操作都返回 `{ project }`。登记项携带登记表中的 `projectId`、`name`、
`mainFolderId` 与 `folders[]`（含 `branch` 与 `missing`）以及本次读取状态：`opened` 表示已装配，`closed` 表示尚未打开，
`failed` 携带最近一次打开失败的错误码与不可读 Goal 诊断，`unavailable` 表示没有主目录或主目录当前缺失。
未登记项目返回 `404 project_not_registered`，项目内无该目录返回 `404 project_folder_not_found`，磁盘上没有该目录返回
`400 project_not_found`，没有主目录时打开返回 `409 project_main_folder_required`，请求无效返回 `400 invalid_project_request`，
登记表文件损坏返回 `500 project_registry_invalid`。登记表持久化与串行化属于宿主，路由只做请求校验与状态码映射。

`createBrowserGoalArchitectureRoutes` 提供 Goal 级架构路由 `GET /api/goals/:goalId/architecture`、同前缀的 `/source-revision`、`/reference` 与 `GET/POST /metrics/refresh`，项目子应用按 `/api` 前缀挂载后即 `/api/projects/:projectId/api/goals/:goalId/architecture…`。每条请求按 Goal 快照的 `authorization.workspace.executionRoot` 解析扫描根：本地执行读原目录，worktree 执行读该 worktree，切换项目主目录不影响旧 Goal。执行目录不存在或不是目录时返回 `503 architecture_source_missing` 与原目录，不退化为项目根；Goal 不存在返回 `404 goal_not_found`，快照没有授权工作区时返回同样的 503 且不带目录。指标任务按 Goal 串行：同一 Goal 已有采集返回 `409 metrics_refresh_in_progress`，不同 Goal 可以并行，任务状态只在当前路由实例内。项目级 `createBrowserArchitectureRoutes` 仍按项目执行根提供同一组路由。

`createBrowserProjectGoalRoutes` 把现有 Goal 路由整组挂载到 `/api/projects/:projectId` 下：项目段后的路径以 `/api/` 开头时原样交给 `createBrowserGoalRoutes`，其余简写（如 `/goals/...`）补上 `/api`，因此 JSON 校验、状态码、窄投影与 SSE 编码与单项目 Web 入口共用同一实现。未打开或正在关闭的项目返回 `404 project_not_open`。调用方可通过 `createExtraRoutes(projectId)` 为同一项目追加路由；每条路由按自身 `prefix` 挂载，用于补齐 Web 现有只读路由。宿主访问控制由挂载方负责；桌面 sidecar 用独立 Bearer 令牌与 CORS allowlist 保护全部路由。

## 当前文件变化

Desktop 文件变化订阅由已打开项目装配，在冻结 Goal 执行根内监听请求目录与当前文件的父目录，不递归扫描。提示只说明订阅项需要重读，不能代替授权后的目录或正文读取，不属于可回放的运行记录。客户端在切换目标或隐藏对应面板时取消订阅，恢复则重新读取；监听不可用时限频复核当前可见范围。

## 工作区源码架构

`GET /api/project/architecture` 与工作区上下文共享同一 Host、Origin 与 Bearer 边界。默认从 Composition Root 的当前工作目录发现工作区根 `src/`、`apps/<name>/src` 与 `packages/<name>/src`；工作区根存在 `archviewer.json` 时，其 `sources` 清单取代约定发现并成为完整扫描清单。清单接受 `typescript` 与 `rust` 根：`typescript` 扫描 JavaScript 与 TypeScript 文件（`.ts`、`.tsx`、`.js`、`.jsx`、`.mjs`、`.cjs`），`rust` 扫描 `.rs`，两者都跳过 `node_modules`；无配置时约定根仍只扫描 `.ts` / `.tsx`。显式列出的约定根保留原组件身份与采集资格，其余根以工作区相对路径作为工作区组件，Rust 根始终作为工作区组件。配置结构无效、根路径不合法、重复、嵌套、不存在或经符号链接访问时拒绝扫描，返回 503 `architecture_unavailable` 与指向具体配置项的 `message`。所有源码根共享同一文件索引与相对导入解析。工作区根先规范化为真实路径，符号链接的源码根入口与源文件不进入索引，因此指向工作区外部的链接不会出现在图中。明确扩展名的引用只匹配同名文件；`./file.js` / `./file.jsx` 先匹配同名 JS 文件，再回退到 `.ts` / `.tsx`；省略扩展名时依次尝试 TS/TSX、JS/JSX 与 `index.ts` / `index.tsx` / `index.js` / `index.jsx` 目录入口，`.mjs` / `.cjs` 只使用显式扩展名。这些形式只在对已索引文件可见时产生依赖。TypeScript / JavaScript 中来自 `@tauri-apps/api/core` 的命名 `invoke` 导入（支持别名）与单一字符串字面量命令名参与匹配；本地函数、参数或其他词法绑定遮蔽同名调用、动态命令名或调用形式不完整时不产生边。已扫描 Rust 文件中 `#[tauri::command]` 注解的函数按命令名唯一匹配时生成 `kind: "tauri-command"` 文件边；同名声明多处或找不到声明时省略。Rust 声明提取只做词法扫描，跳过注释与字符串，`generate_handler!` 注册与命令重命名不参与。每个 Rust 根向上查找最近的 `Cargo.toml`：`[lib] path` 或包目录下的 `src/lib.rs` 作为库入口，`[lib] name` 或归一化的 `[package] name` 作为库 crate 名，直接依赖解析为源码 crate 标识与实际包名；入口必须是已索引文件。模块树从库入口与源码根下的 `main.rs` 出发，沿文件级 `mod name;` 遍历：入口文件与 `mod.rs` 在所在目录、其余文件在 `<文件名>/` 子目录下匹配 `name.rs` 或 `name/mod.rs`；两者都存在、都不存在或目标超出索引范围时省略边，其余产生 `kind: "rust-module"` 文件边。没有清单时沿用 `lib.rs` / `main.rs` 约定入口。内联模块、`#[path]`、条件编译与自定义二进制入口不参与。可达模块中的 `use` 路径按 `crate`、`self`、`super` 或同包库名解析，支持 `as` 别名与常见花括号分组：先匹配完整逻辑路径，未命中时去掉末段定位所属模块；外部 crate、通配导入、重导出链、超出 crate 根的 `super` 与未知路径省略。同一文件在多个 crate 上下文里得到不同目标时省略；解析成功时产生 `kind: "rust-use"` 文件边，同一文件对可以同时存在模块与 `use` 两种关系。扫描同时收集公开 `pub fn`（含 `async` 等修饰）、trait 声明与 `impl Trait for Type`：公开函数以名称与行号进入文件摘要，`#[tauri::command]` 函数带标记；trait 实现通过模块树与直接 `use` 绑定定位实际声明文件，多个候选、未解析或只有 `impl Type` 时省略，成功时产生 `kind: "rust-implements"` 文件边。TypeScript / JavaScript 文件在同一次 AST 解析中提取顶层函数、函数型变量、类（含构造函数与方法）、接口与类型别名的声明名、类别、行号与导出名，以及 `export … from` 转导出；条目按源码行排序，两类都为空时省略文件摘要。源码 `use` 路径首段匹配当前包直接依赖时，按别名聚合为 `externalCrates`：节点身份为 `external:<componentId>:<alias>`，携带实际包名与引用文件；只在清单声明但源码未使用的依赖不进入图。响应只提供组件列表、文件归属、文件成员摘要与文件级依赖，不提前聚合组件连线；裸模块、非字面量动态引用与工作区外路径不进入结果。依赖规则只作用于已解析出的 `app → package` 与 `package → package` 导入边；同包引用豁免，违规边携带 `app_dependency_not_allowed` 或 `package_dependency_not_allowed`，Rust 与 Tauri 边不参与违规判定。规则从工作区根目录的 `architecture-rules.json` 的 `appDependencies` 与 `packageDependencies` 读取，并与 `scripts/check-dependencies.mjs` 共用加载与判定；CLI 从实际存在的 `packages/<name>/src` 发现源码包，并要求每个源码包在 `packageDependencies` 中有条目，缺失时列出包名并失败。缺失的映射视为空；文件缺失返回 `ruleStatus: "missing"`，无法读取或格式无效返回 `ruleStatus: "invalid"`，两者都不产生违规标记，也不阻断图。只有应用规则的规则文件仅供架构图使用。每次请求重新扫描并重新读取配置，返回稳定排序；读取或解析失败返回 503 `architecture_unavailable`，不返回部分图。

`GET /api/project/architecture/reference?from=…&to=…` 复用同一访问边界、源码索引与匹配规则。`from` 与 `to` 是扫描范围内的仓库相对路径；范围由当前配置或约定发现的源码根决定。可选的 `kind` 参数选择 `tauri-command`、`rust-module`、`rust-use` 或 `rust-implements`；省略时 Rust → Rust 推断为 `rust-module`，TypeScript → Rust 推断为 `tauri-command`，其余按相对导入处理。请求先构建与架构图相同的源码索引，用索引验证两个文件，只读取调用、声明或导入方文件。`rust-module` 按扫描时的入口与候选规则取第一处解析到目标文件的文件级 `mod` 声明；`rust-use` 按与扫描相同的模块树、同包库名与路径规则取第一处解析到目标文件的 `use` 路径；`rust-implements` 按模块树与直接 `use` 绑定取第一处解析到目标 trait 声明文件的 `impl`；`tauri-command` 按唯一声明规则取第一处命令名映射到目标文件的 `invoke` 调用；其余情况按源码顺序取第一处解析到 `to` 的相对导入。返回引用行号与附近有限源码。符号链接入口与源文件不在索引中，指向外部的链接不会被读取；扫描范围外或未知 `kind` 返回 400 `reference_unavailable`，文件、调用、声明、模块声明或导入已消失返回 404 `reference_not_found`，读取或解析失败返回 503 `reference_unavailable`。

`refreshArchitectureCrap` 是 ArchViewer 内的 CRAP 刷新入口：它只接受 `packages/<name>`、`apps/goal-server` 与 `apps/goal-board` 范围，并拒绝经符号链接离开工作区的范围、`src` 或 `test` 目录。各范围都发现 `<scope>/test` 下的 `.test.ts` / `.test.tsx`，使用根依赖锁定的 c8 在临时目录生成 LCOV；Goal Board 还要求报告中至少一条记录关联到自身源码，Node 测试失败或缺少关联记录即中止。所有范围都分析 `<scope>/src` 的 TypeScript / TSX 函数；测试失败、报告无效、没有匹配源码或至少一个函数都没有有效 CRAP 分数时不写入该范围的新结果。采集开始前记录源文件清单与 SHA-256 指纹，分析前复核；采集期间源码变化时中止并保留旧快照。成功快照按文件保存该指纹，架构扫描用当前源码重新计算并投影 `current`、`stale` 或 `unknown` 新鲜度。成功快照按范围原子保存到工作区数据目录的 `architecture-crap`，`coverage.tool` 记录采集来源 `c8`，各范围互不覆盖。架构扫描按完整文件路径附加逐函数指标并保留最高分摘要；同一张图可以混合不同采集范围。CLI、桌面项目路由与 Web 装配只负责传入实际工作区数据目录和范围。

工作区已存在的 Crapper `.metrics/crap.edn` 与 Mutator `.metrics/mutate/**/*.edn` 由[质量报告导入](../src/archviewer/architecture-quality.ts)只读解析；打开或刷新架构图不运行工具，不需要编写配置。Crapper 没有源码版本，只有命名空间及名字唯一匹配已扫描文件和操作时才附带，标为未核实。Mutator 按已扫描路径和报告的操作行块匹配，能比较函数 SHA-256，不声称测试环境未变化。缺失、过期或不足的报告不改图、不过度推断分数；解析、匹配或预算有缺口时由图接口报告。

`POST /api/project/architecture/metrics/refresh` 在现有会话边界内接受 `{ scope }`，只允许当前架构组件中标记为可采集的范围，因此配置为自定义源码根的组件不可采集；受理后立即返回 `202` 与 `running`，同一路由实例已有任务时返回 `409 metrics_refresh_in_progress`，非法范围与无效请求返回 `400 metrics_scope_invalid`。`GET /api/project/architecture/metrics/refresh?scope=…` 返回 `idle`、`running`、`succeeded` 或 `failed`；成功带快照采集时间，失败带首行原因。任务状态只保存在路由实例内，页面离开或重载后可继续查询；成功后仍由 `refreshArchitectureCrap` 原子写入同一工作区数据目录，CLI 与网页读取同一快照。`workspaceDataDirectory` 只用于读取快照，不会自动开放采集；只有显式注入 `refreshMetrics` 时才允许启动与查询任务。未注入采集入口时，GET 状态查询与 POST 启动都返回 `503 metrics_refresh_unavailable`。桌面入口从所选工作区解析开发依赖。宿主取消采集时会终止测试进程组，尚未进入原子替换阶段的快照不会发布。

## 控制协议投影

`GET /api/goals/:goalId?view=state` 从一次 Snapshot 读取生成 Goal 和 Runtime 窄状态。`state_sync` 携带的组合快照也来自单次 Snapshot 读取。若快照与同步事件的 Goal、Run 或提交修订不一致，省略组合快照，由客户端定向读取窄状态。`state_committed` 按提交批次内的来源事件类型映射作用域：授权撤销只声明 `grants`，状态提交与 Run 事实声明 `session`，活动事实声明 `activity`／`trajectory`，无法识别时保守声明 `session`。Observation 提交边界额外投影一条 `observed_committed` 工具活动，使工具返回与已提交结果分离。

Browser 不向 SSE 写入客户端 `intentId`、客户端派生的 `intent_applied`／`intent_rejected`、旧 `snapshot_changed`／`refresh_required` 或旧 `interaction_required`；控制事实只有本模块定义的显式事件。

SIGINT 通过 Runtime 已有关闭协调器冻结检查点、取消执行并关闭 HTTP Host。关闭信号生效后，HTTP Host 拒绝新的写请求；已排队的命令在预约锁释放后返回 `service_shutting_down`，不再进入 Runtime 或持久化操作。

`resume` 输入要求页面提交当前 Run 与页面读取到的 `commitRevision`，由 Runtime 会话所有者重新读取 Snapshot 并核验修订；重建实例、只读连接与新普通消息都不会自动恢复旧工作，匹配修订才推进当前 Run 或已受理队首，等待交互时报告所需交互并保持等待。无问答与审批的 blocked 等待必须显式携带文本指令，恢复不代答。列表和会话的 `execution.state` 结合 Snapshot 与会话所有者的活动名额投影；进程活动状态不写入 Goal。

## 轨迹查看

Activity 按已提交来源关联问卷与队列。问卷通知投影为可读文字与交互身份，当前待答表单由会话状态决定。Run 的队列来源取自首条用户消息对应的应用事实。由执行所有者退出产生的取消在 Run 终态摘要中说明原因；结算后的产物路径来自已提交的文件工具结果，供 Desktop [产物操作](../../../apps/goal-server/notes/desktop-api.md#项目请求) 复核。

PTC 子操作沿用普通 Action 的审批入口；待审视图额外展示父程序 Action 和调用序号。会话步骤只计父 `execute_program`，内部调用保留在原始轨迹，轨迹摘要可通过 `programId` 与 `program_started` 反查父 Action。资源预留事件不产生会话步骤。

[`browser-trajectory`](../src/browser-trajectory.ts) 使用正式工作区快照与可重建索引，提供同一访问控制下的只读 Run 目录、轨迹摘要分页和按需事件详情。Run 目录独立分页，不受 Activity 的历史数量限制。目录、事件页和执行单元页从同一 Goal 的归档顺序投影零基 `runOrder`，当前 Run 排在全部已归档 Run 之后。模型请求与反馈采用已保存的语义摘要；若索引只存了原始事件名，列表保留中性标题和阶段，不按预览或计数推断纠错，也不预读事件详情。每个查询必须携带首次读取的 `committedThroughSequence`，服务端同时按 Snapshot 的 `excludedFactSequences` 排除被放弃事实后再分页与计数；分页游标是不透明字符串并绑定 Run、水位与过滤条件，跨水位或跨过滤复用返回 400，不静默改写可见边界。分类、序列范围、执行单元、Action 与模型调用筛选只匹配显式归属的已提交事件，正文全文搜索已移除。执行单元定位只返回首条已提交序号，精确查询只返回显式携带该单元身份的事件，不混入上下文邻居。读取时额外限定到本次 Snapshot 边界，不返回未提交 tail；未知 Run、事件或执行单元明确返回不存在，索引或 JSONL 读取失败返回稳定错误码。

展开程序活动按 `GET /api/goals/:goalId/trajectory/events/:sequence/program?runId=…&watermark=…` 读取单个父 Action 的只读预览。入口沿用 Trajectory 的项目、Goal、Run 和访问权限，仅返回固定 Activity 水位内且未被放弃的记录。父程序由 `program_started` 的 `programId` / `parentActionId` 确认，子调用按 `programId` 和 `callIndex` 对应并按 Action 聚合。代码来自 `tool_started`，返回值只取提交的 `observation_recorded`。源代码和父返回分别限 2,400 和 1,200 个 UTF-16 代码单元，至多返回八条子调用摘要；子工具原始内容和异常不进入预览。未知关联或未结算、截断和已确认空列表分开表示。预览不缓存，文件 Trajectory 读取仍可能扫描完整 Run。

详情保留事件信封，并按同一 Run/Action 关联输入、工具结束记录及已提交 Observation。工具结束与观察确认分别表示；工具耗时只取真实起止时间，缺失、无效或负值不可用，模型耗时不估算。列表明确标记预览截断，公开载荷超过 256 KiB 时拒绝详情，不把截断载荷当作完整 Raw。模型响应的详情、复制与独立载荷统一排除原生续接和私有推理，仅显示公开内容；ChatGPT 套餐的推理块还须匹配公开摘要。独立载荷读取保留原始 8 MiB 上限。接口不附带 Diagnostic Trace 或领域事件以外的配置。

页面以 Trajectory 替换 Details 标签，概览明确仅覆盖当前事件页。轨道支持按指针位置缩放、横向平移和恢复全范围；视觉缩放不改变事件查询，普通拖动框选仍按序列筛选。切换 Run、事件页或时间/序列轴时重置视窗。紧凑列表每条记录占一行，轮次与请求入口位于左侧；工具输入和结果并排预览，完整内容按需读取。缺少执行单元或 Step 身份的记录保留在 Run 层级；列表保持真实序列顺序。Activity 展开 Step 底部的按钮按 Run 与执行单元定位首条已提交记录，跨页读取、选中并打开详情。Goal info 面板保留信息和授权操作。页面复用已提交会话刷新通知更新轨迹，保留历史 Run 选择、筛选、已选事件及阅读位置；末页跟随与 Latest 入口用于查看新增事实。切换 Run 或关闭视图取消在途读取，迟到响应不能覆盖当前视图。

[`browser-model-input`](../src/browser-model-input.ts) 在同一授权边界读取正式工作区的独立模型消息日志。输入在 Adapter 调用前保存，不证明供应商已接收。只读取 Snapshot 水位内能关联已提交模型事件的调用。搜索、差异、预览和详情均按公开消息字段投影，不检索或返回原生续接与私有推理。列表按调用分页，新增消息预览与首次/变更的 System 行附在相关记录前，领域事件保持序列顺序。输入与领域轨迹分别分页；搜索完整的公开消息正文。成功 frame 的 modelCallId 精确关联请求，历史未记录时明确显示缺失。输入列表和详情读取失败可局部重试，不重置轨迹筛选、视窗或已选事件。

旧工作台的 [`Trajectory`](https://github.com/ccasJay/LazyGoal/blob/f3fa0b215e4e79b707449b27edc02202604f248d/apps/goal-board/src/trajectory.tsx)（界面已归档）持有唯一的详情选择，事件详情与模型输入互斥，使用记录区内的同一侧栏；窄屏时详情与列表上下排列，时间轴始终可操作。消息行按保存索引定位、展开并标记对应消息，同一次调用内切换消息复用已加载详情。检查器展示完整消息顺序、System Prompt、与同一 Run 前次请求的系统文本比较、来源及 Raw。System 正文按内容引用复用，不在每次请求中重复落盘。详情超过 2 MiB 时拒绝，Diff 超过 2,000 行时改用完整 System/Raw 阅读；不提供当前配置重建历史的路径。原生工具声明与供应商转换后的 Wire 参数不属于该消息日志。

新增消息按角色、来源和正文比较，不依赖对象字段顺序。请求的 Output accepted 只取精确 callId 的已提交上下文帧；Output rejected 按同执行单元、同阶段的严格准备时间窗口关联唯一已提交校验反馈，并以下一次尝试限制窗口。分页、过滤或异常时间使证据不足时保留 Input prepared。失败重试默认折叠，搜索或定位到其中的事件时展开；Prompt 与反馈详情可以互相跳转。工具预览直接展示文本正文或 stdout，完整原始载荷仍保留在详情中。

响应与调用分页有界；Trajectory 列表按索引分页且不读取 payload，详情与 payload 只按位置读取目标事件。模型输入 Run 清单仍整文件读取，但只暴露 Snapshot 水位内已提交的模型调用；孤立输入不进入历史，只能由显式 maintenance 命令清理。

## 模型目录

Goal 窄状态从同一 Snapshot 读取当前模型标识，显示时无需查询模型目录。

`GET /api/models` 从工作区私有偏好和当前 Provider 目录解析草稿实际默认模型，必要时返回 Provider 改变或模型不可用的回退原因；读取故障返回错误，不清除偏好。`GET /api/goals/:goalId/models?runId=...` 先核对最新 Goal/Run，再返回该 Goal 自身保存的选择。Composition Root 使用现有模型目录服务获取在线结果或离线目录兜底。浏览器边界仅投影模型标识、展示名、容量、能力和可用性来源。鉴权、权限、协议及目录不可用故障返回稳定错误码，不传递凭据或 Provider 原始响应。
`POST /api/project/model-preference` 验证当前 Provider 下的模型可选后保存工作区默认偏好。`POST /api/goals/:goalId/model-selection` 接收当前 Run 身份与模型 ID；浏览器命令服务核对 Run 并重新校验目录中的模型可选性。Web 可在安全问答、blocked 等待或中断已结算的终态选模。Desktop 等待点请求以 `commitRevision` 绑定当前安全文本等待快照，Runtime 在同一提交边界复核状态和修订。终态选择与下一 Run 消息共享浏览器受理锁；先保存的选择由下一 Run 继承，新 Run 已提交时旧 Run 请求被拒绝。Goal 选择提交后可选地再写偏好，写入失败仅以 `defaultPreference: false` 报告，不回滚 Goal。桌面项目端口把等待点选模交给持有该 Goal 的 Worker，在 Worker Runtime 的相同提交边界内排序选模与恢复；blocked 选择只写当前 Goal，不写 Home 默认值。Desktop 的等待点命令在等待失效后被拒绝，即使同一 Run 已结算。其他 Goal 的执行不影响本 Goal 保存选择。
模型选择在安全等待点由 Runtime 模型选择协调器提交。执行前由装配按最新 Goal 快照重新对齐模型 Binding：无法由本进程服务的 Provider 明确失败并中止本次推进，不回退其他 Goal 或进程默认配置。进程重启或多个 Goal 交替使用时，每次推进均以对应 Snapshot 为准，不继承上一个 Goal 的进程全局 Binding。

## Provider 动作端点

设置与 Provider 路由可通过 [createBrowserHostSettingsRoutes](../src/browser-goal-routes.ts) 独立挂载，鉴权由宿主中间件负责。配置读写通过 `/api/settings`；受管 Provider 档案的列出、创建、更新、删除与激活路由已删除，
`/api/providers` 及其子路径的 CRUD 请求不再匹配任何路由。保留两个只读动作端点：

`POST /api/providers/models` 接受未保存的连接参数 `{family, name?, apiKey?, baseURL?}`，经共享合同与 wire
文本上限校验后调用只读模型查询端口；省略 `apiKey` 时按 `name` 取设置文件中的连接凭据。`POST
/api/providers/:connectionName/test` 按设置文件的连接名测试已保存连接，并把请求取消信号传给端口。两者都只拉取在线模型列表，不发起
生成请求，不写入设置文件，响应仅含模型 ID/名称或稳定错误分类，不包含凭据与供应商原始响应，并按
`provider_connection_not_found`、`provider_connection_invalid` 与鉴权、权限、协议、不可用分类。连接测试成功需要供应商实际返回非空目录。

模型目录投影保留来源维度：`BrowserModelCatalog` 可携带连接名 `name` 与 `sources`（`kind` 是适配器家族，含 `active` 标记），
`GET /api/models` 与 `GET /api/goals/:goalId/models` 接受可选 `name` 查询参数。组合根只投影启动连接，
携带无法解析的连接名时返回 `model_catalog_unavailable`，不回退到其它来源。

所有动作端点与其它路由一样受同源检查、Bearer 令牌与 `Origin` 要求保护。

会话步骤按已提交的 `think_requested` 请求身份独立投影显式 Think，配对同执行单元的 `think_completed` 输出；请求和完成保持同一来源身份。目标最多 4,000 字符，输出最多 64,000 字符，超限标记 `think.truncated`，完整事件通过轨迹详情读取。未提交输出不进入会话；只有请求时保留未完成状态，后续 Run 失败或取消事实使未完成 Think 显示失败。Think 与同执行单元的最终 Action 分开显示，保持实际先后顺序与原 Step 序号，不修改 Runtime 的 Step 计数。

Activity 白名单同时投影已提交的模型纠错、请求失败、历史检索与审批状态。诊断说明只由来源枚举、步骤/尝试次数和安全 HTTP 状态生成，不复制原始反馈、约束或检索内容；终态 `INVALID_AGENT_DECISION` 摘要在最近一次已提交 Decide 纠错来源为输出契约或响应解析时给出格式纠错尝试次数，其余情况沿用稳定的通用说明。同一 Action 的决策、审批、执行、重试与结果事实都携带该动作的最终工具状态和按来源顺序排列的生命周期记录；前端按 Action 身份将这些事实折叠为一个活动，授权过程只在活动详情中展开，正在等待授权的活动仍以 `Awaiting approval` 明确显示。已计算的 Action 阶段关联进入外层事实 `stageId`，供前端将工具放回真实 Stage。实时私有事件仍不公开，前端经提交通知刷新同一持久化 Activity 页。

四种历史检索事实额外携带原有 `lookupId`；请求类别仅由 `operation`、`need` 枚举生成，失败只公开已知错误码。原始查询、结果命中与错误消息仍留在 Trajectory，不进入 Activity 响应。

Activity 页的 Run 上下文可带安全终态摘要，仅从该 Run 固定提交水位内的失败事实生成。公开受限错误代码与固定说明，不复制异常正文；未记录原因时省略，不能借用当前 Run 的错误。工具状态也按同一提交水位构建。该摘要仅服务历史折叠行，不产生第二份 Runtime 状态。


## 已提交草案

完整会话与窄状态都从当前和历史 Run 的产物引用投影 `specDrafts` 摘要，保留在 Goal 内的准确轮次。`GET /api/goals/:goalId/spec-drafts/:runId` 只读取已提交引用对应的正文，并在服务端核对字节数与摘要；未提交、跨 Goal 或损坏文件返回稳定错误。

## Goal 只读文件

[Run 写入审阅](../src/browser-run-changes.ts)与可在系统打开的 Files 产物分开。Activity 在终态水位复用已读轨迹，按同一清单规则统计可核实的净变更文件，含删除；不按每个 Run 重读轨迹或正文。窗口早于终态时省略摘要。除 Snapshot 显式排除项外，轨迹缺口即使可能来自旧终态过滤，也不能证明范围完整。Desktop 只读查询绑定已结算的 Goal、Run、水位及排除集，按同一次调用的正式 Observation 确认写入。文件以首次写前和最后写后版本比较，按连续摘要折叠重复操作；相同文本、已应用的重放和完整回退不算净变化。删除仍保留旧侧，补丁晚期失败只认已应用项。最多列 128 个路径。命令行等未覆盖写入、无法确认的尝试、缺少历史版本或同文件断链都明确降级，不用当前磁盘内容补历史。请求正文时再次核对文件范围和授权。

[文件路由](../src/browser-goal-files.ts)只挂在 Desktop 的已打开项目下。目录查询只枚举目标目录的直接子项，目录在前、组内按名称排序；每页最多 200 项。游标绑定当前实例、Goal、执行根节点、目录及可见列表版本，失效时只重读该目录第一页。文本查询只返回普通、非硬链接且不超过 256 KiB 的合法 UTF-8 文件；拒绝符号链接、敏感路径、私钥、二进制、特殊文件及不可读节点。响应禁止缓存，也不写入 Goal、SSE 或模型上下文。

Goal 级架构图只为同一文件中可区分的函数或带所属类的成员签发不透明凭据。查询验证当前授权、文件指纹和凭据绑定的声明行；缺失、歧义与过期均不按名字或旧行号回落。项目级图与既有依赖引用预览不签发这种入口。

Desktop 对已有常规文本额外提供显式编辑。编辑读取先在已核验的父目录下预检替换权限和文件访问控制标记，不写临时文件；预检通过才签发绑定项目实例、Goal、根、父目录、相对路径、文件节点及内容的版本。可读但无法保留权限或元数据的文件只能独立请求只读正文。保存串行核对同一父目录内的 LazyGoal 写入，比较内容和节点后，由[单叶提交进程](../src/goal-file-commit.mjs)在已经确认的父目录内原子替换并复核。它保留常规权限位与所有权；检测到无法可靠复制的额外访问控制或系统标记时拒绝。不创建、移动或删除源文件。只编辑当前用户拥有且可写的单链接 UTF-8 文件，不支持混用的行结束符、敏感名或特殊权限位。外部进程不共享这个锁；可检测的变化拒绝保存，结果不明时不报告成功。项目私有区在替换前留下恢复副本，每个文件至多保留最近确认版本和一次未确认尝试。Desktop 规范化宿主配置的 Home，不接受 Home 下的项目数据或恢复目录重定向；恢复目录和记录均不通过 Files 暴露。

认证后的项目 `/api/skills` 与 `/api/goals/:id/skills` 只提供该项目/Goal 的 Skill 目录及活动引用，不返回文件路径或正文，也不能传入宿主路径。未绑定或不再挂载的 Goal 根不返回项目级条目；宿主安装的全局条目独立发现。

首个 Goal 的模型预选区分「可手选」与「已确认可用于 Agent」：只有目录明确支持文本生成及工具调用才给出 `agentCapabilitiesConfirmed`，未知能力不会投影为已确认。

### 聊天证据与虚拟架构提案

在 Goal 架构图中选节点或有向边，可把有界证据加入聊天草稿；只在用户主动发送时进入模型上下文。正式消息引用由宿主签发并按项目、Goal、物理执行根、扫描内容和规则版本复核。回答下的入口返回同一节点或边及其源码位置；过期必须刷新后重选。

`read_architecture` 由同一个工作区 Agent 按需发现，不依赖已打开的架构页。提案沿用正式 Run 并只授权 `read_architecture`、`propose_architecture`。只有冻结授权包含两项的新 Goal 才能进入。提案只提交真实组件的虚拟层顺序；未分层关系单列，向外依赖只计算内层到外层的真实静态关系。它不会写入源码、真实架构规则或 Goal 执行计划。

比较入口 `GET /api/goals/:goalId/architecture/proposal?runId=…&sequence=…` 从当前项目和 Goal 的已提交工具事实读提案，比较已保存基准及重新扫描结果。失败、取消、放弃或过期的提案可回看但不可实施。用户要实施，须自行编写执行指令并主动发送已确认提案；宿主在受理和首次派发前重验，首次写入前再重验。明确放弃当前终态提案不会运行模型或改源码。实施后使用 Re-scan 检查真实图，报告是静态分析而非测试或运行时保证。

### macOS 文件编辑元数据

打包版通过已打开的文件描述符预检现有文件，只在 APFS 上支持可逐字节保留的 Finder 标签和备注，不修改原件的 ACL、受保护属性、未知属性或特殊文件标志。遇到不能识别或不能保留的元数据时，编辑请求拒绝，前端可独立请求只读正文。保存时先在同目录的新文件上写正文和支持的元数据并核对，再按原版本门禁原子替换；读写失败不会降级为原地覆盖。Linux 不启用这条原生分支。

[测试验收路由](../src/browser-goal-verification.ts)与 Headless 共用 [Runtime 验收归约](../../runtime/src/verification-report.ts)。只核对已提交证据和明确请求的范围，不改变 Run 终态。

## 验收条件查询

[验收路由](../src/browser-goal-verification.ts)返回 [BrowserGoalVerification](../../web-contracts/src/wire.ts) 的可选条件列表。仅由 [Runtime](../../runtime/src/verification-report.ts) 判断证据是否仍然适用；Runtime 内部账本与验证证据记录不进入 wire 响应。

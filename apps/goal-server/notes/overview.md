# Goal Server

本机运行时组合根与桌面 sidecar 服务，连接 Browser 投影、HTTP、Supervisor、Trigger 持久化与独立 Worker。本文描述当前实现、使用边界与限制；[公开入口](../src/index.ts)。

## 指标刷新命令

`node bin/lazygoal.cjs metrics refresh --scope packages/runtime`、`--scope apps/goal-server` 与 `--scope apps/goal-board` 直接分派到 ArchViewer 的 CRAP 刷新入口。命令按实际工作区根解析数据目录，linked worktree 使用各自的真实路径；桌面项目路由读取同一目录下的快照。每个范围都用锁定的 c8 采集 `<scope>/test`，Goal Board 还要求报告至少关联一条自身源码记录。每个范围独立采集并原子替换自己的快照，刷新一个范围不会改动其他范围。刷新成功输出范围、文件数、函数数与采集时间，失败返回非零退出码并保留该范围的上一份成功快照。桌面 sidecar 还挂载 `POST /api/project/architecture/metrics/refresh` 与对应的 `GET` 状态查询；桌面 ArchViewer 启动的采集使用同一工作区数据目录与采集入口，任务状态属于当前路由实例，成功后页面重新读取架构图即可看到新快照。

Supervisor 保存 Worker 快照后会通知桌面指标订阅重新读取用量。订阅读取同一 Run 的持久化调用记录，因此 Activity 与 Context 指标可以在页面保持打开时一起更新。

桌面项目把 Goal 的创建与控制命令交给 [Trigger Browser Session Port](../src/browser-session-port.ts)。Bearer 连接映射为认证 `externalId`；Supervisor 在持久化前校验 Trigger.source 与连接 Actor。所有 Worker-target 消息先经 Supervisor；当前支持的取消、交互与权限决定由 WorkerScheduler 按 Goal 路由，Worker 之间没有直接连接。取消 Trigger 在持久接收前匹配当前 Run，并在路由时复核；过期 Run 保持未路由。`collaboration.requested/result` 仅保留动作标签；payload 与处理行为未定义，Supervisor 不解释额外内容。Supervisor 独占 Goal Store 写入权，并用 SQLite 直接保存不可变 Trigger、独立路由状态和 FIFO 派发队列；重复 Trigger ID 冲突，不回放旧准入结果。Goal Snapshot 发布后，队列插入与 Trigger 路由完成在同一 SQLite 事务提交。启动时清理已排队 Goal 的残留创建意图，并从存储的未路由 work Trigger 继续准入，不等待来源重交；已有冻结 Goal 创建意图优先于当前配置。未冻结的工作在恢复时重新执行模型准入，因为持久化 Actor 不能区分 Browser user 与 external。Worker 重新接管后，Supervisor 还会尝试原样路由当前状态允许的取消、交互、权限决定和 checkpoint resume；交互回答须匹配 Goal、replyTo 与当前等待，并在 Runtime 应用且 Snapshot 保存后标记路由。checkpoint resume 以 replyTo 关联已记录的 lifecycle.exited，并要求显式确认未知副作用。不适用的事件保留未路由，协作 payload 仍不解释。独立 Worker 进程推进获派 Goal，检查点、进度、交互、取消和生命周期报告经 Trigger 与 Supervisor 协调。列表、会话状态及实时流都按 Goal 查询，不把单个活动 Goal 当作全局状态。

workspace 身份由 Git 主项目根派生：先取 `--git-common-dir` 的父目录，其次 Git toplevel，最后 `realpath(cwd)`。普通检出、子目录与 linked worktree 因此归并到同一 workspace，manifest 记录身份根，执行根仍单独传给工具与沙箱。`/supergoal` 把一个 Goal 提升为 workspace 的 supervisor：管理命令服务串行检查 Run 边界与单例，随后由 Coordinator 在一次快照提交中切换角色 Profile，并保存原定义供卸任恢复。提升的候选工具不得超出原定义和 Goal 授权，卸任也不改写授权。Run 进入终态不释放身份，因为 completed、failed 与 cancelled 都能通过 continue 开启新 Run；身份只由显式卸任或删除 Goal 结束。Supervisor Goal 的 Worker 异常退出后，只有当快照没有 `outcome_unknown`、没有在途 `manual` Tool Action、没有 Interrupt 与进行中 Program 时才自动 resume，其余情况仍要求人工确认。`agent-profiles/supervisor.json` 在启动时校验，Tool 集合限定为 `bash`、Git 只读与只读文件工具。

Web 创建 work Trigger 前，服务端按该命令已解析的 `GoalModelSelection` 构造一次性摘要 Adapter，不修改进程级模型绑定；随后 Supervisor 请求一次纯文本名称摘要。摘要请求使用创建命令的 `goalId` 作为稳定 `sessionId`，OpenCode Go Adapter 据此发送 `x-opencode-session`；不携带结构化输出与工具，输出预算最多 256 token，模型选择包含最大输出容量时取较小值。该名称只用于识别，不替代 `{ kind: "text", text }` material。摘要是 best-effort：空正文、仅 reasoning、Markdown 围栏、超长输出、调用异常或超过默认 5 秒等待上限都回退到由原始意图派生的本地名称（去围栏与引号、折叠空白、截断到 120 字符，全空时为 `New goal`），创建继续并持久化 Trigger。控制事件使用由程序确定的名称；Trigger 只记录创建时的 `sentAt`，不另存接收或完成时间。

创建失败按原因分类：Worker 注册、进程启动、身份握手或控制通道不可用时返回 `execution_unavailable`（HTTP 503），并在服务端按失败类别记录诊断；准入失败、存储失败与 Worker 明确拒绝构造 Goal 保持 `create_failed`（HTTP 500）。Worker 本机 socket 在注册时按平台 `sun_path` 可用字节上限解析（macOS 103、Linux 107），优先使用仅本人可访问的短私有根 `/tmp/lazygoal-<uid>`，回退到平台临时目录；没有可用路径或根不可复用时按上述通道失败处理，不做静默截断。注册与重新接管复用同一已解析路径。

浏览器入口支持创建 Goal、结构化交互、停止运行、对明确待恢复记录的恢复、blocked 等待的显式文本恢复，以及手动创建 Goal 在当前 Run 已结算终态后的普通消息续接。blocked 恢复把用户文本、等待解除与输入收据作为一次 Worker Runtime 提交，继续原 Run；同身份重试返回既有收据，存在待回答问卷或待审批 Action 时按 `INTERACTION_REQUIRED` 拒绝且不写快照。续接要求消息绑定该终态 Run 身份，后端重新核对创建来源与结算状态；非手动来源、运行中或仍在结算的 Goal 一律拒绝且不写输入。Steer 与消息队列控制仍返回不支持；已有运行快照保留原样，不自动接回旧 Runtime 会话，也不因缺少 Worker 恢复记录而重新执行。恢复运行中检查点要求用户明确承认最后动作可能产生了未知外部效果。已受理 Stop 的 Run 不再 Resume；确认原 Worker 进程退出、恢复记录与队列绑定相符且没有存活执行者时，桌面宿主直接请求 Runtime 结算 Stop。仅失联时保留原状态，不重放模型或工具。

Worker 遇到越界 Action 时由 [WorkerScheduler](../src/runtime/worker-scheduler.ts) 根据已持久化的 Goal 等待创建权限请求 Trigger，并在决策期读取工作区当前权限档位按边界规则裁决。手动创建的 Goal 使用持久化的 `web-manual` 来源，并保留工作区选定的审阅者：`user` 档位的待审动作留在 Chat，刷新后仍可处理；显式选择 `auto_review` 时按规则裁决，但工具策略单独要求的审批仍需人工决定。后台 Trigger 创建的 Goal 沿用无人值守规则：越界命中风险规则时等待人工，其余越界可自动放行。档位拒绝或读取失败时不执行该动作。裁决只决定是否放行，不改写 Action 输入、路径或网络范围。用户回复与自动回复都要匹配同一请求、Run、Action、提交修订和 Worker generation；Worker Runtime 应用决定后，Scheduler 才原子结算请求与回复。

## 环境协作执行

[Assistant 宿主](../src/assistant/host.ts)将目标、验收条件、具名模型和请求预算绑定到登记项目，协作状态保存在 Home 下的 `coordination.sqlite`。首次委派与回答等待问题时，Worker 收到目标、职责、当前验收条件和触发事件。面板从集成收据读取各仓库候选提交、当前候选逐项证据与各委派最近一次公开汇报。旧验收快照只用于核对证据，不能代替当前候选。用户可在委托时为每条验收标准明确批准一条检查；[授权记录](../src/assistant/checks.ts)与委托同事务写入，以原登记主目录、验收标准、绝对命令和参数向量为边界。固定时限 60 秒；改动标准后不使用不匹配的旧检查。只有绑定的独立验收 Run 获得检查入口，宿主隔离能力不足时拒绝含检查授权的提交。

[公开交付目录与需求承接](./coordination-catalog.md)记录声明、版本、邀请与权属变更。[候选集成与独立验收](./delivery-integration.md)区分集成提交、核验事实与目标裁决。

[角色账本](../src/coordination/roles.ts)为每个登记环境保存一个 Supervisor，为每份委派保存一个稳定的 Worker 身份。Supervisor 在不同 Goal 间不共用会话；Worker 恢复当前 Run 时不换身份，返工可以在同一委派上开始新 Run。同一委派不可并发运行。结束 Run 不等于解除委派或验收交付。

Assistant、Supervisor、Worker 同用[会话执行端口](../src/coordination/role-execution.ts)。首次派送、后续事件和进程重建必须使用持久化归属，不能把来信字段当身份。每次实际请求模型前，账本原子检查当下的 Goal 与委派剩余额度。模型请求报错不退款；并发占用最后一份额度时，另一请求不会发给供应商。用户决定只解除对应的阻塞，不能增加另一 Goal 的预算。

[项目模型装配](../src/coordination/role-model.ts)用与 Goal Composer 相同的目录核对用户选择的具名连接和模型。没有显式启动模型且未选型时，不发送请求，也不借用 GEPA 的旧设置。Assistant 和 Supervisor 不持有仓库或 Shell 工具；Worker 的文件工具须同时满足当前项目边界与委派工作树约束。[Supervisor 会话](../src/coordination/supervisor.ts)按已登记事件执行，等待不调用模型。重送同一事实不会重复回答新的问题；副作用收据不明确时保留原检查点，不自动重复执行。

## 职责与使用

通过本模块的公开入口使用上述能力；[公开入口](../src/index.ts)。状态或副作用由调用方在所属边界控制。

## 边界与限制

本模块不替代其依赖模块的协议或持久化职责；具体输入、失败语义与类型以链接的源码契约为准。

## 内部 Runtime 会话入口

`RuntimeComposition.sessions` 仍提供仓库内部的通用 Runtime 会话能力；默认 Goal Board HTTP 入口不通过它创建或续聊 Goal，而使用前述 Trigger Browser Session Port。

无界面装配在 `RuntimeComposition.sessions` 暴露内部会话操作（`SessionManager`），由 `@lazygoal/runtime` 的会话所有者与命令、Runner、提交器和生命周期共用同一 Store 与提交边界：

- `sessions.create` 先持久化 Goal、首条用户消息、Run 与受理收据，再返回句柄并以被生命周期追踪的后台任务推进首个 Run；返回不等待 Run 完成，首次保存失败不会调用模型或工具。
- `session.send`／`consume`／`events`／`read`／`getInput`／`detach` 委派同一状态所有者；`sessions.query` 是同一执行链上的单消息封装。
- `lifecycle.close()` 先停止会话订阅、输入消费与提交核对任务，再按期限结算后台执行与自有资源；未结算时抛出 `SessionManagerCloseError`，不报告安全关闭。
- 该入口是仓库内调用边界，不是对外稳定的 SDK API；默认装配位置、环境解析、工具与预算语义保持不变。

Headless Composition Root 继续使用同一 Runtime 执行链（Launcher、Coordinator、Runner、共享提交器与工具授权）装配 Benchmark Episode，不迁移默认装配、不重写评分器；会话能力通过同一 Runtime 模块提供，Benchmark 的单次运行与观察边界保持不变。

## 宿主审批预检与恢复决定

无界面宿主通过 `RuntimeComposition.interactions.attach` 注册处理函数。工具审批处理函数会收到只读 `review` 入口：宿主可先对同一工具的拟修订参数调用该入口，取得原参数、最终参数、实际能力范围与审阅引用，再返回绑定该引用的修订决定；宿主不得把未审阅的参数直接交给执行器。`onActionRecovery` 单独处理结果未知的等待，其请求携带本次恢复身份，宿主据此返回明确的重执行或拒绝决定；普通审批处理函数不会收到恢复请求。

注册、读取与预检都不触发历史任务执行，也不创建任何授权。

## 本地项目宿主

`LocalHost.openProject({ projectId, mainFolderRoot })` 按登记项装配项目：`projectId` 来自项目登记表，主目录规范化后是执行根，数据目录固定为 `<home>/projects/<projectId>`。打开前校验规范化路径确实是目录，普通文件按无效目录拒绝，项目没有主目录时抛出 `project_main_folder_required`。同一 `projectId` 的并发调用共享启动，项目锁在调度和恢复前取得。启动失败时结算已经取得的资源。结算完成后允许重试，结算不完整时由宿主保留错误，关闭宿主时汇总报告。上一实例仍在结算时打开立即返回仍在关闭，不等待结算完成。`findProject(projectId)` 返回已打开且未进入关闭的实例，`listProjects()` 返回当前可受理的项目标识与执行根；两者供项目作用域路由解析实例，不改变关闭入口。

本地宿主与 HTTP 入口使用同一项目装配。项目关闭（`LocalHost.closeProject`）先停止受理调用，在有界期限内等待已受理调用结算后分离 Worker；Worker 进程与持久绑定保留，下一次打开该项目时重新接管。关闭请求的等待期限与资源结算分开：请求超时后原实例继续结算，期间打开同一项目立即返回仍在关闭，结算完成并释放锁后才允许重开；结算失败时保留关闭状态。宿主退出（`LocalHost.close`）走另一条入口：同时终止仍持有 Goal 的 Worker，并等待退出观察写入的恢复记录落盘，再关闭 Runtime 与项目存储。宿主退出也等待仍在进行的结算再汇总结果。

项目启动在派发前核对需要读取的 Goal 快照：待派发、正在执行或存在待恢复记录的 Goal 不可读时拒绝打开，返回带 Goal 标识与失败类别的诊断，快照与恢复记录保持原样；已结算、无执行者且无待恢复记录的 Goal 只隔离本次启动的自动派发，项目与其他可读 Goal 正常打开，诊断随项目摘要提供。桌面项目在确认执行所有者退出后，把无交互 `blocked` 等待的原 Run 结算为 `cancelled`，按既有取消规则暂停队列、清除恢复记录，并保留已提交的会话历史与产物。

[本地宿主](../src/local-host.ts)与 [HTTP 宿主](../src/composition-root.ts)经同一写入逻辑按版本更新 `LAZYGOAL_HOME` 的设置文件。项目开关独立于设置写入。宿主关闭时停止受理新写入并等待在途写入结算。

`ProjectInstance` 是 HTTP 与本地宿主共用的项目应用接口。创建走 Trigger 准入与 Worker 调度。宿主提供项目登记表时，新建 Goal 的项目根按 `projectId` 从登记表当前主目录解析，而不是实例装配时缓存的执行根：切换主目录后新建的 Goal 从新目录启动，已有 Goal 快照里的授权工作区保持不变。同一份登记表同时给出该项目的附加目录（已挂载目录中排除主根），装配时作为工具与沙箱的附加根，只扩大合法路径集合，读写仍按现有权限与审批裁决。Goal 授权的项目目录被移出登记表后，会推进执行的输入与 supervisor 提升在受理前返回 `400 goal_workspace_unmounted` 与原目录，读取详情、轨迹与归档不受影响；重新挂载同一路径即恢复。查询从正式 Goal Store 读取目录、状态、消息与当前交互，输入收据同时查 Worker Trigger 和 Runtime 输入账本。预检只读，回复由 Worker 应用且持久化为已路由后才确认成功。显式恢复要求已记录的 Worker 退出检查点。运行中的 Goal 还需用户确认动作可能产生了未知副作用，恢复继续原 Run。blocked 等待的显式文本恢复由 Scheduler 派发给当前持有该 Goal 的 Worker，输入收据与等待解除在同一次提交中落定，提交后立即确认受理，后续 Run 进度独立报告。没有活跃 Worker 时不自动启动进程。失败模型阶段的手动重试只在目标 Goal 已结算、没有活跃 Worker 绑定且没有待处理恢复检查点时受理：Supervisor 的 Runtime 在 Goal 提交边界内把原 Run 从 `failed` 恢复为 `running` 并写入 `applied` 重试收据与 `run_retry_requested` 事实，随后由同一 Goal 的排他区间将队列重新入队并派发新的 Worker 继续原 Run；提交失败时队列保持终态。

`subscribeGoal` 首先发送 `state_sync`，随后合并 Runtime 输出、Worker 实时活动、正式答复和恢复状态变化。结束迭代或显式关闭都会释放订阅资源，Goal 继续执行。Web 适配器将浏览器命令转换为项目调用，并把项目事件编码为 SSE。

## 桌面 sidecar 与项目作用域路由
创建登记项可同时验证并设定首个主目录，失败不会留下空项目；选择目录不等于启动 Goal。


Linux 桌面启动预览沿用回环监听、READY/CLOSED 和 Bearer 鉴权，但只响应 `GET /api/preview`。其他已认证业务请求返回 `403 linux_preview_execution_disabled`；入口不创建本地项目执行宿主或读取设置。完整桌面路由说明见下文。

桌面端的调用路径和验证状态见 [Desktop API 对齐表](./desktop-api.md)。

`createDesktopHttpServer({ token })` 在 `127.0.0.1:0` 启动一个 `LocalHost` 和一个 HTTP 服务，返回实际监听地址，供 Tauri 主进程报告端口。所有路由都要求 Tauri 主进程通过私有通道交付的随机 Bearer 令牌；没有令牌返回 `401 unauthorized`。跨源页面请求先按 `LAZYGOAL_ALLOWED_ORIGINS` 的逗号分隔 allowlist 精确校验：允许的来源预检返回 `204`，其他带 `Origin` 的请求返回 `403 origin_not_allowed`；不带 `Origin` 的 CLI 请求保持原有 Bearer 行为。项目作用域路由直接返回子应用构造的 Response；CORS 中间件在结算后把 `Access-Control-Allow-Origin` 与 `Vary` 重新写入最终响应，SSE 同样适用。宿主设置与 Provider 动作在打开项目之前即可使用，并共用同一个 Bearer 与 Origin 校验。静态资源由 Tauri 交付。启动尚未完成时调用关闭会先等待本次启动结算，再停止监听并结算项目；关闭开始后不再接受新的启动请求。

项目只能通过项目登记表创建与打开，不再提供按目录打开。`GET /api/projects` 列出当前已打开项目的 `projectId`、登记名称与主目录，`DELETE /api/projects/:projectId` 关闭项目后可重新打开。项目没有主目录时打开返回 `409 project_main_folder_required`；主目录不存在或不是目录时返回 `400 project_not_found`。上一实例仍在结算时打开或关闭返回 `409 project_closing`，结算完成并释放锁后才允许重开。启动期缺少可用的模型配置时返回 `409 project_model_configuration_required`，`settings.json` 语法或结构无效时返回 `409 project_settings_invalid`；结算完成的启动失败不会留在项目列表中，补齐或修正 Home 的 `settings.json` 后可以重新打开同一项目。`/api/projects/:projectId/*` 按项目复用同一个 Goal 路由组：项目段后的路径以 `/api/` 开头时原样交给子应用，否则视为简写并补上 `/api`，因此完整 API 路径与 `/goals/...` 形式都可命中。Goal 列表、创建、状态、消息、交互详情、输入收据与 SSE 都与 Web 入口共用解析、状态码与投影。多个项目可以同时使用相同的 `goalId`，路由按项目标识隔离，订阅互不影响。

`<home>/projects.json` 是项目登记表：用户创建的项目按创建顺序保存与目录无关的 `projectId`、`name`、`mainFolderId`
与本项目内的 `folders[]`。登记表只表示用户希望项目留在列表里，与实例是否装配无关。`GET /api/project-registry`
把登记项与本次进程状态合并报告，并为每个目录给出当前 Git 分支与是否缺失：已装配为 `opened`，最近一次打开失败
保留稳定错误码（不可读 Goal 另带诊断），没有主目录报告 `unavailable` 与 `project_main_folder_required`，
主目录当前缺失报告 `unavailable` 与 `directory_missing`，其余为 `closed`。失败原因只存在内存中，宿主重启后
项目回到 `closed`，重新打开即可得到新结论。`POST /api/project-registry` 接收项目名，可同时传入绝对 `directory` 以一次落盘登记主目录；不提供目录时仍可创建空项目。`POST
/api/project-registry/:projectId/folders` 规范化并添加目录（同一项目内重复添加同一路径返回已有条目），
`DELETE /api/project-registry/:projectId/folders/:folderId` 移除目录（移除主目录会让项目回到没有主目录的状态），
`PUT /api/project-registry/:projectId/main-folder` 设置或清除主目录，`POST /api/project-registry/:projectId/open`
从登记表取主目录并复用 `LocalHost.openProject`。主目录切换、添加目录与移除目录只更新登记表，不关闭已打开的项目：
新建 Goal 与项目级架构按登记表当前主目录解析，数据目录与已有 Goal 的快照和执行目录不变，运行中的 Worker 按既有分离语义保留。登记表损坏时读取与写操作都返回 `500 project_registry_invalid`；
未登记项目返回 `404 project_not_registered`，项目内无该目录返回 `404 project_folder_not_found`，
磁盘上没有该目录返回 `400 project_not_found`。

桌面消息队列的收据与 FIFO 保存在 Goal 快照。当前拥有执行权的进程提交在途操作，释放后的 Goal 由项目调度器管理。队首应用与创建后继 Run 同次提交，重开项目时调度器凭已提交的后继 Run 重新派发。问答回复和换模由同一个执行进程按 Goal 串行提交，回复提交后才绑定模型并推进。

Desktop 默认文件工具由[写入取证](../src/run-change-recorder.ts)在实际写入前后读取授权执行根。编辑与补丁先验证读取基准，结束后核对实际文本或已删除状态。只保存通过文件预览安全策略的文本，每份上限 256 KiB，每个 Run 至多 128 个不同的版本；同一内容按 SHA-256 复用。采集失败不改变工具结果。只有[项目审阅接口](./desktop-api.md)从同一 Run 的已提交记录取回对应版本，校验摘要并按需返回两侧正文；不扫描 Git 或执行模型。

每个已打开项目还挂载 workspace、architecture、trajectory、model-inputs、spec-drafts 等 Web 共用查询路由；metrics 的公开路径不带 `/api`，因此挂到子应用 `/api` 前缀下，并使用同一 Origin allowlist。架构路由从项目数据目录读取 CRAP 快照，刷新任务也由项目实例受理。Goal 级架构路由挂在 `/api/goals/{goalId}/architecture`：扫描根取该 Goal 快照的 `authorization.workspace.executionRoot`，执行目录已删除时返回 `503 architecture_source_missing` 与原目录，不退化为项目根；项目级架构路由仍按项目执行根提供。采集使用 sidecar 当前的 Node，从所选项目解析已安装的开发依赖与测试，复用 ArchViewer 采集器，每个打开的项目同时运行一项采集。所有范围都由仓库锁定的 c8 采集 Node 测试，`coverage.tool` 记为 `c8`；Goal Board 还要求报告关联自身源码。切换界面后任务继续，关闭项目或退出应用会取消采集并等待结算。具体范围与失败语义见 [ArchViewer 采集](../../../packages/browser/notes/overview.md#工作区源码架构)。

`ProjectInstance.createGoalApiPort()` 按实例缓存一个与 Web 入口共用 Runtime、Trigger、Scheduler 与 Goal Store 的端口；创建、回复、恢复、收据与事件都委派同一实例，不另建 Store 或 Worker 通道。Action 详情、审批预检、权限档位与豁免、Supervisor 提升与卸任、终态 Goal 的归档与删除同样委派该实例的 Runtime 命令。桌面模型目录列出 Home 已保存连接中的候选；当前 `blocked` Run 的选择带 `commitRevision` 并交给持有该 Goal 的 Worker Runtime，在与恢复共用的短提交边界内排序。成功只更新该 Goal 的模型，保持同一 Run 与历史；后续恢复按新选择发起请求。终态 Run 仍须 Worker 释放后才能为下一轮预选。创建 Goal 时，项目端口通过保存的连接名和模型 ID 解析本次选择，并将它绑定到创建的 Goal。无选型可先保存空 Goal；首次执行要求先选模。Goal 列表的状态由 [project-execution.ts](../src/project-execution.ts) 从最新快照的当前 Run、恢复记录、持久队列与 Worker 归属投影。等待原因来自 Run 记录，不从标题或泛化的 `waiting` 推测。列表只为最近 20 个未归档 Goal 查看近三次已结算 Run，取最近一份包含文件记录的至多 3 个相对路径样例，按提交水位复用。不可读时省略样例，不读取磁盘文件或推断完整差异。Run 身份、等待原因与执行状态等变化通过 SSE 声明列表失效。

## Sidecar 进程契约

`desktop-sidecar-entry.ts` 是打包 sidecar 的进程入口，协议与生命周期在 [desktop-sidecar.ts](../src/desktop-sidecar.ts)。Rust 通过 stdin 发送一行启动命令 `{"kind":"start","protocol":1,"token":"<43 字符 base64url>"}`；令牌不进入 argv 或环境变量。服务在 `127.0.0.1:0` 监听成功后，stdout 写一行 `LAZYGOAL_SIDECAR_READY {"protocol":1,"port":...,"pid":...}`；此后才按需打开项目。关闭命令、stdin 结束与 SIGTERM/SIGINT 共用同一关闭入口，`DesktopHttpServer.close()` 终止 Worker 后写出 `LAZYGOAL_SIDECAR_CLOSED`。

只有成功写出 READY 才写出 CLOSED。启动期间收到关闭时不写 READY，退出码为 1；启动失败不写任何协议行，诊断只写 stderr。关闭不完整时仍写 CLOSED，退出码为 1。stdout 只承载协议行；打包模式下 Worker 不继承 stdout，stderr 继续继承，因此 Worker 日志不会阻塞协议管道。

打包后，[委派 Worker](../src/runtime/delegation-worker.ts) 从 `desktop-sidecar.mjs` 所在目录启动 `delegation-worker.mjs`，只通过 IPC 与宿主通信。原有 Worker 仍从宿主传入的 `LAZYGOAL_WORKER_ENTRY` 读取 `worker-process-entry.mjs` 的绝对路径。`SupervisorWorkerProcess.start()` 检查该文件存在且为普通文件，使用固定的 `--disable-warning=ExperimentalWarning`，不继承宿主 `execArgv`。开发模式使用源码 `.ts` 入口。

外部 Actor 身份尚未设计；sidecar 使用默认 `externalId`，令牌不写入 Trigger 来源。

打包产物由 `npm --prefix apps/goal-server run build:sidecar` 生成到 `apps/goal-server/build/sidecar/`（[清单](../scripts/sidecar-manifest.ts)、[构建](../scripts/build-sidecar.ts)）。各入口分别打成一个 ESM 文件，只把 Node 内建模块留作外部依赖；被内联的 CJS 依赖需要一个基于产物位置的 `require`，构建统一注入 `createRequire` 横幅，并优先选择依赖的 ESM 入口，避免相对 `require` 在打包后失效。

产物目录同时是资产根：`new URL(specifier, import.meta.url)` 在打包后相对产物文件解析，因此模板、Spec 资产与程序沙箱 worker 按源码 specifier 的路径复制到同一目录，不保留源码的子目录结构。`sidecar-assets.test.ts` 把清单与源码中的 specifier 双向核对，新增资产漏拷或多拷都会失败。

产物还包含随包 `rg`：构建从 `packages/tools` 的平台可选包解析二进制，复制到 `bin/rg` 并设为可执行，平台包缺失时构建失败。sidecar 入口在存在该文件时把绝对路径写入 `LAZYGOAL_RG_PATH`；Bash 工具优先使用该路径，不再依赖系统命令。

Node 可执行文件不在该目录内，由 Tauri `externalBin` 提供；运行时依赖 `node:sqlite`，因此要求 Node 22 及以上（CI 固定 22.22.2）。桌面宿主和执行进程都使用 [内置 Spec 草案校验](../../../packages/spec-writing/notes/overview.md)。

`npm --prefix apps/goal-server run smoke:sidecar` 在仓库外的临时目录构建并启动产物，`PATH` 固定为 Finder 启动 `.app` 的默认值，端到端验收：随包 `rg` 在没有开发机 PATH 时可执行、令牌握手、鉴权、打开项目（读取全部模板资产）、读取模型目录、完成一个脚本化 Goal、Worker 继承随包 rg 路径、在第二个 Goal 占用 Worker 时关闭宿主，并断言 CLOSED、退出码 0、stdout 只有协议行与无残留 Worker。传入 `--packaged-app <path>` 时跳过构建，直接对 `.app` 内的 Node、入口与资源执行同一组检查。

## Worker 装配与主流程



```mermaid
flowchart LR
    WB[apps/goal-board WebView] -->|项目级 HTTP / SSE| WS[apps/goal-server sidecar]
    WS --> BR[Browser routes]
    BR -->|work / interaction / cancel / recovery| AD[Trigger admission and routing]
    AD --> DB[(Supervisor SQLite state)]
    AD -->|raw work material| WR[Worker Runtime Goal construction]
    WR -->|Goal candidate| AD
    AD --> GOAL[Supervisor Goal Store]
    DB --> SCH[WorkerScheduler]
    SCH --> WP[Independent Worker processes]
    WP -->|checkpoint / progress / result| DB
    WP -->|Runtime execution| RT[Runtime and Agent]
    RT --> GOAL
    RT --> TOOLS[Tool Registry and Sandbox]
    WS --> SSE[Per-Goal state projection and SSE]
    SSE --> WB
    BM[Benchmark commands] --> HR[Headless Composition Root]
```

## 主流程

1. Web 创建命令校验模型选择并提交以 Trigger ID 标识的工作事件。Supervisor 对显式用户工作走确定性 Fast path；其他来源由 Supervisor 模型决定接受或忽略并选择工作区策略，不得改写 Trigger 中的原始工作文本。
手动创建以首次请求身份为准。执行服务在构造前不可用时，不登记 Trigger 或 Goal，用户可以用原身份原样重试。成功构造后，Trigger、原始请求指纹、预留 Goal 身份和完整初始快照（含模型和授权）一起落盘；相同输入返回首次收据，修改内容复用身份则冲突。发布中断后只补发同一个冻结快照。已接受但尚未被 Worker 认领的首启若失败，会持久显示为可恢复，显式重试复用原 Run 和选模；确认删除仅限从未派发且没有待处理输入的该 Goal。旧 Trigger 如缺少初始身份和模型，不用当前默认值生成 Goal。没有模型或等待用户决定的队列项不阻塞其它 Goal。这些判断不依赖超时，也不自动重放已认领任务。

2. 对已接受的工作 Trigger，Worker Runtime 使用原始 material 和自己的 Profile、Prompt Bundle、上下文协议及执行策略构造 Goal。Supervisor 加入来源、工作区与工具暴露范围，持久化 Goal Snapshot 后再写入 FIFO Worker 队列、标记原 Trigger 已路由并发布 `response.goal_created`。准入故障保留未路由 Trigger 及失败分类；Goal ID 冲突不会覆盖现有快照。
3. WorkerScheduler 按派发顺序为 Goal 选择匹配的空闲 Worker，或启动独立进程；不同 Goal 可并行。Supervisor 是 Goal Snapshot 的唯一写入者，Worker Snapshot 经 Supervisor 持久化；Run 的 `running` 进度在对应 Snapshot 保存后发布，`waiting` 与终态响应在 Worker 报告且 Snapshot 核对后发布。所有 Run 响应以 `replyTo` 关联创建该 Goal 的 work Trigger；完成响应的 `answer` 取自已持久化的最终助手答复，失败与取消响应只暴露 `runId`。
4. 结构化回答、取消、权限请求、blocked 恢复与恢复决定都绑定 Goal、Run、请求身份及必要的 Worker generation。blocked 恢复与 Steer 一样经 Worker 控制通道直接派发到当前执行所有者。若 blocked 快照先于本次推进的进度结算可见，恢复有界等待同代 Worker 结算，再复核绑定、Run 与修订；超时或断连不派发恢复。其余命令经 Trigger 往返。取消在接收和路由时核对当前 Run；checkpoint resume 绑定对应的 Worker 退出 Trigger。未知工具副作用只有用户明确确认恢复后才可能重试。
5. Supervisor 重启时先清理已入队 Goal 的残留创建意图、补发缺失的创建响应，并重试存储中的未路由新 Goal work Trigger；这不依赖来源重新提交。随后核对所有权和存活 Worker、处理离线积压，再尝试路由仍适用于当前 Goal/Worker 状态的已存储控制 Trigger；不凭 PID 或超时重派未知动作，只有确认退出的 Worker 才形成显式恢复记录。
6. Browser 从 Supervisor 保存的 Goal 与 Trigger 状态构造列表和详情，窄会话 HTTP 与 Goal SSE 的控制快照由一次 Goal Snapshot 读取投影。Goal SSE 初始发送 `state_sync`，后续按提交修订刷新；断线后重新连接会重新读取权威状态。
7. Benchmark 仍有自己的 Headless Composition Root；Prompt Evaluation 执行、GEPA 与 Harness2 的优化执行入口明确返回不支持，不回退旧执行链。

`RuntimeComposition.interactions` 暴露无界面宿主的窄交互接入：`attach` 打开 Goal 会话并注册按交互种类分派的处理函数，`read` 只读返回当前等待的类型化视图；两者都不需要 HTTP、进程信号或前端，决定仍经统一 `send` 与既有身份、授权和提交规则受理。注册处理器只做一致同步：连接之前已有的历史等待不会被自动回答，宿主显式 `resume` 发现仍需交互时只解锁该请求并把结果交给已注册的处理函数；同一 Goal 已有自动所有者时第二次连接被明确拒绝，解除句柄不取消 Goal。可运行示例见 [headless-interaction-handlers.ts](../examples/headless-interaction-handlers.ts)（`npx tsx apps/goal-server/examples/headless-interaction-handlers.ts`）。

实时事件通过独立的 `execution-stream` Core 旁路发送：它只分配 Goal/Run 内 cursor、执行可见性过滤、增量合并和慢订阅者关闭，不拥有 Goal 状态转换、Trajectory 写入、Provider/Tool 调用或 UI 渲染。Runtime 负责把生命周期和提交边界映射成领域事件；Agent/LLM 负责把模型流归一化后发布；Tool 可选地发布输出分片；Web 服务把事件适配为同源 SSE，前端维护瞬时活动视图，恢复仍以 Snapshot/Trajectory 为准。

## 执行装配组件

`src/runtime/` 提供按职责组织的执行装配：`execution-composition.ts` 接收调用方准备
的 StepExecutor、唯一的新 Goal 定义、Store、工具与可选 Port，内部组合 Launcher、
Runner、InlineScheduler、共享 `TrajectoryCheckpointCommitter` 与 GoalCoordinator，
并只暴露调用方需要的执行与控制命令；目录入口 `src/runtime/index.ts` 不重新导出内部
执行对象。该层不解析配置、不创建模型供应商或默认文件存储、不启动 HTTP、不注册
进程信号，也不接管注入依赖的所有权。

`composition.ts` 提供 `createRuntimeComposition`：在调用方提供的工作区、LazyGoal
Home 与数据目录上装配模型、存储、工具与上下文默认实现，组合执行装配组件与
`RuntimeLifecycle`，并使用同一 Checkpoint Gate、实例控制器与受理边界。它返回执行与
控制命令、只读恢复与查询 Port、`manageGoal`、模型选择协调器以及生命周期与资源集合，
不创建 HTTP 服务、不注册进程信号；`runTrackedOperation` 供宿主把已受理的写操作纳入
同一关闭结算边界。装配同时注入工作区权限档位存储与边界豁免账本，供 Runner 在每个 Action 决策期读取当前档位、Coordinator 暂存与撤销边界豁免；并注入沙箱计划解析器：仅从已核准的 `effectiveScope` 为当前工作区和 Action 重建进程内执行计划，服务重建后的审批恢复使用同一路径，不重新授权或扩大范围。借用依赖不被接管，装配失败时只结算本层自有的受管资源并保留初始故障。

`composition-root.ts` 是无界面装配之上的 HTTP 宿主：创建 HTTP 服务、挂载指标路由与
浏览器访问控制、追加关闭准入中间件，并构造宿主退出协调器。Web 会话通过共享项目入口装配调度、恢复和关闭。

恢复接线沿用既有 RecoveryReader、Coordinator、Tool replay policy 与模型绑定规则：
重建实例后 `restore` 只读不推进，`resume` 必须匹配 Goal、Run、requestId 与 actionId；
结果未知的 `manual` Tool 只进入等待，不被包装层重试；终态后由显式 `continue` 归档旧
Run 并创建后继 Run。包装层不引入迁移、后继 Run 自动调度或第二套状态真相。

`scripts/check-dependencies.mjs` 以现有依赖门强制这些目录的边界：`src/runtime/` 不得
反向导入宿主 CLI、组合根、Browser/HTTP/Web wire 或 Node HTTP 服务实现，也不得直接
请求进程退出或注册进程信号；`execution-composition.ts` 只能引用现有 Runtime、工具与
执行控制契约。目录之外的调用方必须通过 `src/runtime/index.ts` 入口访问，组件源码与
其消费型测试不得解析到项目内 `dist`/`lib`/`build` 产物。

## 宿主退出与实例关闭

Composition Root 构造 `RuntimeLifecycle` 并把实例 Gate、`ManagedResourceRegistry`、实例 AbortController 交付给它；HTTP 关闭后写请求的拒绝继续读取实例控制器信号，不为关闭另建状态。`HostShutdownCoordinator`（[进程退出适配](../src/process-exit.ts)）幂等地并发执行实例关闭与应用资源清理（HTTP 服务），再经 `ExitPort` 请求退出码 130；实例关闭失败或应用清理失败都会上报，但退出请求始终已发出，`ProcessExitPort` 是本应用直接调用 `process.exit` 的唯一实现。CLI 的 SIGINT 与普通退出路径共用该协调器，关闭不完整时记录 `RuntimeLifecycleIncompleteError` 的原因后仍返回 130。

受管进程（`ProcessManager`）与执行流发布者注册在实例注册表中，随实例关闭结算；HTTP 与浏览器连接由应用自己的关闭流程处理，不注册为 Runtime 自有资源。模型与配置写操作（设置文件写入、模型偏好、权限档位、归档与终态删除）通过 `runTrackedOperation` 纳入同一受理与关闭结算边界；进程信号注册与退出决策不进入 Runtime。

`ProjectInstance.closeForHostExit()` 与 `close()` 是两个关闭入口。前者立即启动 `WorkerScheduler.terminateAll()`，在有界等待在途调用后关闭存储；后者保持分离 Worker 的既有链路。终止不区分 Run 状态，`SIGTERM` 超时后升级为 `SIGKILL`，被接管 Worker 的 socket 断开同样产生退出信号；只有退出观察写入 lifecycle 与恢复记录后才关闭 Trigger 与 Owner 存储。

## 正式 Agent 定义

[定义解析](../src/runtime/agent-definition.ts)是正式 System Prompt、Instructions 与候选工具的单一来源。Desktop、Headless（含 Harbor）和 File Search 在新 Goal 装配时绑定此定义的宿主范围。创建命令不接受 Agent 选择或运行时替换，也不把旧 Profile 选择静默回退为默认。模型、连接、工作区权限和审批仍独立。

Desktop 只读取旧目录中的固定 `agent-profiles/default.json` 和可选 `agent-profiles/supervisor.json`，不枚举其他文件。存在有效的 `default.json` 时，保留其中的提示、指令和候选工具，坏文件停止装配，不回退到更广工具；没有该文件时使用正式定义。其他旧定义不会被重写或自动生效。若确需延续某个旧自定义配置，先备份现有文件、核对工具范围与指令，再显式决定是否把选中的单份配置作为 `default.json`（文件内 `id` 要为 `default`）；移除已有默认配置可能改变后续 Goal 的候选和指令。Headless 与 File Search 不读取这些工作区兼容文件。

Supervisor 角色由宿主绑定，显式提升时才在安全边界保存角色；单次命令不携带替代 Prompt 或工具。恢复、续接和已归档历史始终使用各自快照的定义，保留历史助手身份与轨迹，不做批量迁移。

## 启动连接解析

Composition Root 可以通过完整的 `LLM_*` 环境变量或注入 Adapter 显式绑定进程模型。Desktop 从
`<home>/settings.json` 读取供应商连接，并允许在没有启动模型时打开项目。Home 的旧 `selection`
供 GEPA 使用。设置文件缺失而存在旧布局文件时，启动报告具体配置路径。

`RuntimeComposition.providerDeclarations()` 暴露供应商声明，热加载更新声明、模型目录与连接配置。
Goal 的工作模型按其快照解析。连接不可用时明确拒绝执行，历史仍可读。

## Provider 动作端点

配置读写通过 `GET/PATCH /api/settings`。桌面 sidecar 从 Home 读取脱敏投影；文件缺失时 GET 返回空投影和首次写入令牌。PATCH 接受 Provider 字段，校验结果后按版本原子保存。删除整条连接时，宿主在同一次写入中清除家族和连接名均匹配的 `selection` 和 `gepa.reflection`，保留其他选型。若已有进程抢先创建文件或修改基线，返回冲突。桌面动作与 Web 共用[宿主设置端口](../src/host-settings-ports.ts)。

Desktop 的 [ChatGPT 套餐连接](../src/chatgpt-plan.ts) 通过独立回环回调完成授权。宿主校验 OAuth state、PKCE、OpenID Connect 身份与套餐授权，按 Home 保存一份账户注册、凭据以及已授权模型目录。宿主内串行刷新，工作进程通过独立认证的回环接口请求令牌。设置页只收到脱敏状态，`settings.json` 只保存连接与模型。设置页可显式刷新当前账户的目录，失败时保留上一份可用目录。模型容量和推理档位优先采用账户返回的元数据，已知模型可采用公开目录。项目目录与 Run 受理共用档位规则。

Provider 的两个只读动作是 `POST /api/providers/models` 与 `POST /api/providers/:connectionName/test`。在线列模型在请求携带 `name` 且省略 `apiKey` 时，按连接名从设置文件读取凭据，连接不存在或 family 不匹配
时返回 `provider_connection_not_found`；在线目录可按已注册 `CatalogSource` 的目录策略补充静态模型。连接测试按设置文件的连接名取凭据与端点，直接查询供应商在线模型接口；只有在线返回非空列表才成功，超时、不可用、认证、权限或协议错误都返回失败，不以静态模型回退表示连通。连接测试沿请求取消信号结束。两者不调用生成、不写入设置文件，错误归一为脱敏的稳定分类。

设置文件为权威时，恢复按 `(family, name)` 读取当前凭据和端点。自定义连接要求模型仍在 `models[]` 声明中；官方预设也接受由服务端在线目录验证并记录协议的 Goal 选型。连接不可解析时要求重新选择。环境变量权威的进程没有设置文档，此时只存在启动连接：不带连接名的选择
按该连接服务，模型可换为该供应商内的其它 ID，记录的线格式协议仍决定 wire 分发。

## 模型目录与动态执行恢复

模型目录从适配器读取已验证的推理档位。新建或续接 Goal 时用实际连接验档，接受后随首个或后继 Run 提交。

模型路由的 `view=sources` 经串行热加载器检查最新设置版本，返回来源与当前模型坐标，无需等待供应商。设置文件为权威时，来源包含官方预设和有模型声明的自定义连接。官方预设显示在线返回的所有不同模型 ID，并显示不可用原因；自定义连接的在线结果按已声明模型筛选。在线目录验证后可选中尚未声明的预设模型，选型记录协议和已知容量。环境变量为权威时只列启动连接。Desktop 选模提交连接名和模型 ID；进程固定的环境变量连接可使用模型 ID。Goal Server 从当前连接的目录描述生成 `GoalModelSelection`（`provider` 为家族，`name` 为连接实例名）；浏览器目录投影不包含 `protocol`、执行端点或凭据。

OpenCode Go 在线文本模型按实时模型元数据确认文本生成、工具调用和容量后可选，并按 `GoalModelSelection` 记录的线格式协议分发到对应 wire 适配器。`GoalModelSelection` 与 Snapshot 保存家族、连接名、协议、容量、推理档位能力、当前 Run 档位、视觉和工具选择能力；每次恢复按连接名从设置文件解析凭据与端点，端点由供应商适配器固定，API Key 与 Base URL 不写入 Goal 状态。上游可能限制部分免费模型只能在 OpenCode 内调用，外部客户端请求可能收到 403。

共享启动入口在推进前把请求选型（省略时为实例默认选型）对齐为当前模型执行绑定，使所选模型的容量、输入估算器与上下文预算在首次模型调用前生效；选型无法由当前连接服务时在创建 Goal 前拒绝。Headless、Session 与 Worker 执行路径遵循同一对齐规则，选择记录的推理档位与输出上限不因预算压力改变。

[Trigger 准入组件](../src/runtime/trigger-admission.ts) 对显式用户工作使用确定性 Fast path；其他来源由 Supervisor 直接调用模型执行 Slow path，OpenCode Go 请求以稳定 Trigger ID 作为 `sessionId`。手动 Web 创建入口在受理时与 Trigger 同事务写入宿主持久来源，Supervisor 重启后以该记录判断创建来源，缺少记录时保守地重新执行模型准入。准入失败分类随未路由 Trigger 保存，Supervisor 重启时会直接从该事件恢复处理。默认浏览器入口使用该准入路径。

[独立 Worker](../src/runtime/worker-process.ts) 以 OS 子进程复用执行 Runtime。Goal 快照经 generation 与持久队列绑定核验后由 Supervisor 保存。Worker 将执行检查点和待确认的结果保存在本地 outbox。

[Worker 进程](../src/worker-process-entry.ts) 在执行 Run 前订阅公开生成事件，经现有认证进程通道转发给 Supervisor。[浏览器会话端口](../src/browser-session-port.ts) 核对 Goal 和 Run 后即时写入 SSE，已提交状态仍按快照轮询读取。实时分片不写入 outbox，断线后从已提交状态重新同步；流积压超限时通知浏览器重新同步。

[Worker 调度器](../src/runtime/worker-scheduler.ts) 在 Supervisor 把 Worker 快照写入 Goal Store 之后、回应 Worker 之前，额外把本次保存产生的最终答复投影为一条 `message_committed` 推送给当前 Goal 订阅：身份、位置、提交修订和不超过 64,000 个 UTF-16 code unit 的正文都取自已保存快照，因此页面无需等待快照轮询或额外回读即可显示正式答复。同一 Goal 的同一答复只推送一次；推送失败不改变已保存的提交结果。运行时组件只产出内部答复载荷，wire DTO 由浏览器会话端口构造。

Worker 推进 Run 或应用交互与权限回复前，从 Supervisor 读取已提交的 Goal 快照，按其中的 `GoalModelSelection` 装配执行模型。断开连接时沿用本地快照。选择引用的连接无法解析时拒绝本次执行命令。

[停止命令](../src/runtime/worker-scheduler.ts)核对当前 Run 并持久保存原取消 Trigger 后即可回答；同来源、同 Goal、同 Run、同输入身份返回原收据，不等待 Worker 或项目队列。已确认绑定时按 Goal 后台派发，不阻塞其他 Goal；项目重新打开后按原身份路由未结算记录。Worker 将中断与暂停队列、输入账本同次提交，收据应用不等于 Run 终止。明确的拒绝持久可查，通道断开或读取失败不改判为已终止，也不释放绑定。

[Worker 调度器](../src/runtime/worker-scheduler.ts) 按持久队列顺序认领 Goal，匹配同一授权工作区的空闲 Worker，需要时启动新进程。等待中的 Goal 保持 Worker 占用。原操作返回、终态 Snapshot 与响应保存、队列提交终态后，Worker 才可复用。取消在路由前遇到已自然结束的 Run 时不改写其终态。

[Goal 工作区管理器](../src/runtime/goal-workspace.ts) 根据准入选择使用共享目录或在干净 Git 项目中创建可恢复的独立 worktree。项目权限身份保持在项目根；合并前需要绑定 Goal、目标分支、head 和变更摘要的用户确认，合并后才清理 worktree。


## 固定上游草案校验

`packages/spec-writing/vendor` 随发行物提供固定提交的 LazySpec plan 检查器。Spec 输入在创建 Run 前检查解释器与检查器；Worker 在提交草案时用临时逻辑路径调用同一检查器，正文问题作为模型反馈，不写入工作区。

## Goal 的只读执行目录

Desktop 的 Files 路由仅使用 [冻结根检查](../src/project-file-root.ts)成功返回的位置。共享模式要求项目仍挂载原目录并复核原根，独立 worktree 还要匹配本项目数据目录中的 Goal 工作树及 Git 分支登记。读取前后重新核对挂载，丢失时不使用现主目录/其他目录，也不影响现有 Trajectory 的历史读取。

## 使用本地 Skill

将一个普通 UTF-8 文件放在 `$LAZYGOAL_HOME/skills/<name>/SKILL.md`（默认 `~/.lazygoal/skills`）可供各项目使用；放在项目的 `.agents/skills/<name>/SKILL.md` 则仅在该项目的授权执行根中可见。独立 Git worktree 只读自己的那份，取消挂载不会改读其他目录。无需安装服务或联网，也不扫描父目录、其他工具的 Home 或任意子目录。

文件使用前置的 `name` 和 `description`，后面是给模型的 Markdown 参考资料。名称须与目录一致，最长 64 个小写字母、数字和分隔用短横线，不允许连续短横线；说明最长 1024 字符。每文件最多 32 KiB，只读常规文件，不跟随目录或文件的符号链接。每个来源最多使用按名称排序的 64 个候选；超过 256 个目录项的来源不参与发现。

```markdown
---
name: review-notes
description: Review a change against this project's documentation conventions.
---
Check that the public behavior described in the notes matches the change.
```

在普通聊天输入框输入 `$review-notes` 并选择来源，再填写任务。或者不指定，让拥有 `load_skill` 的 Agent 按目录说明选择。相同名称的全局条目和项目条目始终分开，不相互覆盖。一个 Goal 同时绑定一个版本；不带选择的后续消息保留它，下一条显式选择能替换或清除它。队列消息在真正成为新 Run 时才应用，不改变正在进行的调用。内容改变、删除或授权收回后需重新选择或清除；不会自动换版。调用不会执行项目提供的脚本、不会自动读取其引用文件，也不会扩大现有工具或文件权限。详见[目录实现](../src/skill-catalog.ts)及[请求访问边界](../src/runtime/skill-access.ts)。

## Chat 文本附件

普通新 Goal 接收用户明确选中的外部 UTF-8 文件；终态续聊也可引用当前 Goal 文件，或提交编辑器选区（包括未保存内容）。每次最多四项、正文合计 32 KiB。选中文件只在草稿中预览，发送才提交。服务端[复核相对路径、执行根身份和文件版本](../src/text-attachments.ts)，不因此扩大工具权限；内容自提交起随 Goal 保存并只用于该 Run。已受理输入的重试按原命令摘要返回收据，不会重读项目文件。图片、文档容器、排队消息和 Steer 不接收附件。

## 单任务执行

Headless 通过 [Runtime 宿主适配器](../../../packages/runtime/src/agent-loop.ts) 使用[独立执行核心](../../../packages/agent-execution/README.md)；CLI 仍按原格式报告 Goal/Run 标识、轨迹与退出码。这里使用一次性运行目录，不提供跨命令续跑参数。需要自行持久化和重建实例的宿主可直接调用核心会话端口。

[Headless CLI](../src/headless.ts)从标准输入读取单一任务，直接以已显式选定的配置装配生产 Runtime，保存并读取同一个 Run 的收束快照。交互式 Goal、浏览器会话和项目宿主不参与该入口。Headless 在首次推进前把选定模型选择对齐为 Runtime 模型绑定，容量、估算器与上下文预算按所选模型在发送请求前生效。每次执行使用新的 Home 和状态目录；先中止模型请求（包括上下文提炼）与受管工具，再提交取消事实、导出结果并关闭 Runtime。系统隔离由宿主负责。Headless 仅将显式提供的 `--max-steps`、`--max-requests` 与 `--timeout-ms` 写入新 Goal 的 `executionPolicy`，由 [Runtime 统一计量和判断多维预算](../../../packages/runtime/notes/overview.md#多维执行预算)：请求在实际进入适配器前记账并在耗尽前阻止下一次调用，活跃时间排除等待且随快照恢复，剩余量、比例、最近请求均值、预计次数与验证优先提示由同一预算快照派生。仅指定时限时，Headless 从启动开始计墙钟时间，覆盖初始化与运行兜底；未设置请求上限时不产生请求余量字段。Headless 用 `--reasoning-effort` 选择连接支持的推理档位，同一 Run 的所有模型请求（包括上下文提炼）沿用该档位；省略时使用供应商默认值。上下文提炼请求使用当前 Goal 选型的推理档位与输出上限，适配器仍校验档位能力，并受 Runtime 请求级预算与期限约束。工作区和 Headless 普通任务首次 Decide 直接声明已授权的核心读写、搜索和 Bash 工具。Headless 不声明问卷和额外 Think，保留等待出口与 [Runtime 进展提示](../../../packages/runtime/notes/overview.md)。模型按事实自主选择是否继续探索。只读轮次没有上限。

单任务摘要中的 `completed` 表示执行结束。独立的 `verification.lastCheck` 是最近可识别检查的状态。`verification.requestedTests` 通过[共享测试验收](../../../packages/runtime/src/verification-report.ts)核对用户明确要求的 Node 测试和当前工作区版本。没有识别到测试要求时为 `not_requested`，要求或证据不完整时为 `unverified`。失败优先，所有要求通过才为 `passed`。两项都不能替代外部任务评分。

终态 Run 的摘要额外包含来自 `RunState.finalization` 的顶层 `deliveryStatus` 与紧凑 `finalization` 对象：`status`、规范化 `terminationReason`、`deliveryStatus`、可选 `stopCode`、`deliverablesCount`、`evidenceCount`、`unmetCount`、可选 `recentFailure.code` 与 `recovery` 布尔提示；它只由已提交证据派生，不采信模型完成声明，且与执行状态、退出码和 `verification` 分开报告，保持既有字段兼容。`waiting` 或未终结 Run 不输出这两个字段。该摘要不包含交付物路径、条件标签或失败正文，完整的有界 `RunFinalization` 保留在 Goal Snapshot 与归档记录中；浏览器 HTTP 契约维持现有验证投影，本次不扩展终结报告或交付状态。

单任务 CLI 启动前在临时状态目录设置 `workspace-write` 和 `approvals: never`。越界操作由[权限边界](../../../packages/permission/src/permission-boundary.ts)拒绝，Runner 将 `TOOL_NOT_AUTHORIZED` 和原因交给模型继续处理。模型主动请求用户输入仍可结束为 `waiting`。[默认 Agent](../src/runtime/agent-definition.ts)在工作区和 Headless 实现任务时，确认接口后先做能独立验证的小改动，检查通过后再扩展。证据已定位缺陷时先局部修复并复测。Headless 还要求按实际交付条件验证，不能用更新计划、编译成功或自造替身代替运行验证。这些指令计入归档的 Prompt 指纹。

`result.json` 与 stdout 的结构化摘要包含实际模型、推理强度、状态、原因、Run ID、耗时、步骤、工具次数和用量覆盖。生成总量与推理明细沿用[会话指标](../../../packages/session-metrics/notes/overview.md)，未实报的明细为 null。若已创建 Goal，`headlessAgent` 从冻结快照与工具注册表记录 Agent ID、静态 System Prompt 和 Instructions 的 SHA-256、实际候选 Tool ID 顺序。Linux 归档记录构建时的对应值，供 Harbor 核对；摘要不包含 Prompt 原文，摘要中的候选工具也不等于模型已发现或已调用的工具。本地 `trajectory.jsonl` 按提交顺序逐行保留完整 TrajectoryEvent，包括模型响应、动作输入和工具实际返回的 Observation。工具自身的截断与未提交的流片段无法从轨迹还原。轨迹可能包含任务、文件内容及工具返回的敏感数据，按私有结果保管。可选 `--max-requests` 对流式与非流式模型调用联合计数；Runtime 在每次进入适配器前先持久化请求消耗并在耗尽时阻止下一次调用，Run 以 `max_model_requests_exceeded` 失败并导出已提交结果；最后一次允许请求产生的合法工具批次在 Step 与时间允许时仍可执行。自动重试前已无额度时不等待退避；超窗后的提炼和重发需剩两次，额度不足时不发提炼，保留已提交结果。设置上限时，每次 Decide 发送前读到同一 Runtime 预算快照的剩余请求数（包含本次）；未设置时不发送该字段。退出 0 只代表完成；1 失败，2 无效输入，3 等待，4 耗尽步骤，5 认证失败，6 模型故障，7 请求额度耗尽（request_limit），70 环境/输出错误，124 超时，130 主动取消。未结算、隔离不成立或产物丢失不能转换为能力分数。

摘要的 `modelAdapter` 单独记录适配器尝试数、完成归一化的次数，以及最近 24 条失败的本地序号和受控分类；已省略失败另计数。该观察器不再计算或限制请求额度，额度由 Runtime 统一计量。序号只在该 Headless 进程内有效，适配器尝试未必发出 HTTP，归一化完成也不等于实际调用工具。拒绝、协议错误、连接失败和取消可区分；未知异常只输出 `ADAPTER_ERROR`，从不写异常消息、正文、路径或参数。截断响应实报用量与完整响应用量分列；摘要通过已提交轨迹独立记录决策与纠错反馈次数。诊断不改变重试、退出码和评分。

执行在临时目录清理前还导出 `model-calls.jsonl`、`context.jsonl` 与 `tool-calls.jsonl` 三份受限诊断明细：`model-calls.jsonl` 按 `callId` 记录每次调用的阶段、模型、起止时间、结果、耗时、用量来源与 Token，缺失值与估算值分列，沿用 [指标明细投影](../../../packages/session-metrics/src/session-metrics-service.ts) 的去重与缺口规则；`context.jsonl` 以同一 `callId` 记录交付给适配器的最终请求的估算方法、单位、消息/工具数与互斥分项（系统提示、工具定义、当前任务、历史消息、工具观察、其他），未知压缩/截断状态写 `null`；`tool-calls.jsonl` 从已提交轨迹按 `actionId` 记录每个工具动作的序号范围、起止时间、耗时、尝试数、结果类别、受控错误码、输入/输出 UTF-8 字节数与截断状态。三份文件独立生成，每份至多 2 MiB 并独占创建。模型输入回读失败时，逐调用明细仍保留指标事实，缺少的步序显示为未知；调用指标或覆盖读取失败时只跳过逐调用明细。任一文件构建、超限或写入失败只跳过该文件，不重试模型，不影响 Run 终态、轨迹、退出码与清理。明细只包含安全标识、所选模型与工具名、枚举、时间和数值，不包含任务正文、模型正文、工具参数或凭据；上下文观察通道的失败也不进入模型消息、Goal 快照或恢复状态。

## 单任务验收摘要

[Headless](../src/headless.ts) 在存在通用条件时输出 `acceptance` 数组。仅保留来源、状态和可选观察序号，省略条件正文、命令及输出。Node 范围核对沿用 `verification.requestedTests`。两者均来自 [Runtime](../../../packages/runtime/src/verification-report.ts)。

### Headless 退出协议

[退出表](../src/headless-outcomes.json)按 CLI 状态声明退出码和可接受的 Run 生命周期。Runtime 的预算拒绝会产生 failed，外部计时或请求中断可产生 cancelled。接入方按表校验，不从退出码反推唯一生命周期。交付状态由 Run 终结报告独立给出。

### 委派 Worker 的工作树与恢复

委派宿主在环境授权的仓库中创建 Goal 内部集成分支，并为每项委派单独登记 Git 工作树和初始提交。接管时核对登记、分支与真实路径；不会还原未提交的文件，也不会把缺失的工作树重建成一个干净目录冒充恢复。调用方必须先从环境授权信息解析挂载，不接受模型传入的仓库路径。见[工作区](../src/runtime/delegation-workspace.ts)。

[Worker 宿主](../src/runtime/delegation-worker.ts) 使用本地子进程与继承的 IPC 通道执行共享会话核心，不创建监听 socket。SQLite 检查点按 Run 保存；每次恢复的执行代次不同，暂停只影响匹配该代次的 Run。取消比暂停更强：保留检查点与收据供审计，但原 Run 即使重启也不能再执行。进程退出时在途的工具没有收据就保持结果未知，不能自动重做。模型和工具由宿主在原有权限内执行，子进程不持有凭据。


委派的 `publish_artifact` 只捕获该 Worker 明确选定的普通文件及删除，不接受模型指定 Git 提交。宿主将增量固定为独立提交及只写一次的内部引用，未选的本地修改不会进入交付。消费者的 `use_artifact_version` 仅将同 Goal、同仓库已发布的准确版本放进干净的私有工作树；依赖未采用或工作树有未保存内容时拒绝。Git 已写而目录事务无收据时保持未知，不盲目重放。见[交付捕获与版本采用](../src/runtime/delegation-artifacts.ts)。

### 环境协作的收件和巡检

[环境宿主](../src/coordination/dispatch.ts)按已登记环境、Goal 和委派投递；[收件箱](../src/runtime/coordination-messages.ts)持久区分“已收到”和“可以唤醒”。[外部适配器](../src/runtime/coordination-source.ts)校验上游，再将授权资源映射到本地 Goal；内部事务不依赖外部连接。普通广播不启动模型，定向通知或命中订阅才唤醒，同一来源的相同事件不会重复派工。先发布后订阅可读取已存在的最新匹配。

[环境巡检](../src/runtime/coordination-patrol.ts)汇总公开需求、未答邀请、依赖环和预算耗尽。有待决事项或定向汇报才推进该 Goal 的 Supervisor 会话。邀请不会自动过期。桌面宿主等最后一次在途请求结算后再申请加额。批准加额后，宿主继续处理原来的待办，不重新派发已完成的 Worker，也不解除手动暂停。每次控制携带运行身份与进程代次。


### 监督环境

独立监督库由 Desktop 认证入口 /api/supervision 管理。SQLite 读写分别在线程中运行。登记时核对仓库根及 Git 身份；响应只返回连接标识和修订，不返回凭据。

认证入口按环境保存对话和草稿。确认事务核对修订和完整内容，同时登记 Goal、检查授权与首条监督事实。相同请求只返回原结果。

监督调度器只合并未消费的事实。写线程在派发前按尝试预扣 Turn，绑定实际 Turn 时转为已用，确认未派发才释放。追加决定只给原尝试预留一轮。

实现 Worker 在独立 linked worktree 中通过宿主调用随包 Codex 的原生补丁程序。Responses 入口仅转发已登记的动态工具，不开放通用 Shell。macOS 沙箱只允许准确文件写入，禁止联网和派生进程。写线程保存操作身份、授权和退出收据。新增路径必须由 Desktop 确认。宿主异步使用私有 Git 索引生成提交并以空旧值创建内部版本引用，不修改用户分支。暂不支持包含符号链接或子模块的树。

协作请求按修订承接或释放。订阅锁定上游版本，换版使下游交付与验收失效。集成使用独立 Git 索引按依赖排序，先保存目标提交，再按预期旧值更新内部引用。冲突时保留工作树和原引用。

定向控制按委派修订冻结新派发，授权随暂停或取消过期。中断应答只表示已请求，原 Turn 终态与所有未结原生操作的停止凭据齐全后才结算。等待写锁时返回 HTTP 202 和上次提交的状态。

读写线程持有独立 SQLite 租约。重开时先核对未结尝试和内部引用。引用已到目标只补收据，仍为旧值时复查权限、依赖和仓库再条件更新。第三方值、缺失停止凭据或无法核清的执行保持阻塞。宿主退出前等待已准入的回调和任务收据。

Supervisor 用 begin_review 冻结集成版本、依赖与检查授权。独立 Verifier 在每条标准的干净目录中运行原参数向量，沙箱只读、断网、禁止派生进程，单项最多 60 秒。Supervisor 必须在当前尝试中读取证据。裁决会重新核对版本、标准、检查退出码和验收身份。退回后原责任使用原工作树返工，新候选由新线程复验。

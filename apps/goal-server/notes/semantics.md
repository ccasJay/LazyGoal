# Goal Server语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 环境协作身份 | 同一环境复用一个 Supervisor，委派绑定稳定 Worker；跨 Goal 隔离会话，等待和进程重建保留原 Run。 | [Goal Server](../README.md) | [角色绑定](../src/coordination/roles.ts)、[执行端口](../src/coordination/role-execution.ts) |
| Goal 共享额度 | 模型调用在发送前按 Run 预扣请求，同 Goal 各角色共用上限，另设委派上限时还需同时满足。批准加额不产生新委派。 | [Goal Server](../README.md) | [请求账本](../src/coordination/roles.ts)、[决定收件箱](../src/assistant/inbox.ts) |
| 候选检查授权 | 随 Goal 固定逐项检查及主目录，独立验收 Run 才可使用；改变标准不扩大既有权限。 | [Goal Server](../README.md) | [检查授权](../src/assistant/checks.ts)、[宿主验收器](../src/runtime/candidate-verifier.ts) |
| 集成候选 | 每个仓库最新入账的集成提交，验收证据另行绑定到受验快照。 | [Goal Server](../README.md) | [独立验收](./delivery-integration.md) |
| 委派信箱与待唤醒 | 收件、事件匹配和确认分别持久化。等待依赖保留原 Run；手动暂停只收件；空闲只公开协作状态。 | [Goal Server](../README.md) | [宿主](../src/coordination/dispatch.ts)、[收件箱](../src/runtime/coordination-messages.ts) |
| 单任务验收摘要 | 从共享报告投影来源、状态和可选观察序号。 | [Goal Server](../README.md) | [源码](../src/headless.ts) |
| 单任务终结摘要 | 终态 Run 输出已提交证据派生的 `deliveryStatus` 与紧凑 `finalization`（状态、终止原因、可选 `stopCode`、交付物/证据/未满足计数、最近失败码与恢复提示）；与执行状态/退出码/验证分开，不包含路径、标签或失败正文，未终结或等待 Run 省略；浏览器 HTTP 契约不变。 | [Goal Server](../README.md) | [Headless](../src/headless.ts)、[模块说明](./overview.md#单任务执行) |
| 手动 Goal 首启 | 构造前失败不登记；已受理后返回原创建收据。仅确认从未认领的首启可显式重试或删除。 | [Goal Server](../README.md) | [Web 受理](../src/browser-session-port.ts)、[项目实例](../src/project-instance.ts) |
| Web 推理档位受理 | 模型目录和提交校验共享适配器声明。 | [Goal Server](../README.md) | [源码](../src/browser-session-port.ts) |
| Composition Root | 服务依赖装配边界；可为已解析模型选择构造不发布进程级绑定的 Decide Adapter。 | [Goal Server](../README.md) | [模块说明](./overview.md)、[运行时装配](../src/runtime/composition.ts) |
| 本地项目宿主 | 按项目标识打开、共享或并发启动项目，主目录规范化后是执行根，数据目录是 `<home>/projects/<projectId>`；没有主目录时拒绝打开。可按 `projectId` 查找可受理实例并列出当前项目。关闭先停止新调用并结算已受理调用；关闭请求的等待期限与资源结算分开，结算期间打开同一项目立即报告仍在关闭，结算完成并释放锁后才允许重开。宿主退出时终止仍持有 Goal 的 Worker，并等待退出证据落盘后再关闭 Runtime 与项目存储、释放锁；项目关闭入口保留 Worker 进程与持久绑定，供下一次打开该项目时接管。结算失败保留关闭状态，防止同一目录提前装配第二个实例。启动派发前核对需要读取的 Goal 快照：不可读时拒绝打开并返回 Goal 标识与失败类别，已结算且无待恢复记录的 Goal 只隔离本次启动的自动派发。 | [Goal Server](../README.md) | [本地宿主](../src/local-host.ts)、[模块说明](./overview.md#本地项目宿主) |
| 项目实例 | 本地和 Web 共用的项目应用装配，持有 Supervisor 锁、Trigger Store、Goal Store 与 Worker 调度器。提供 Goal 查询、人工交互、显式检查点恢复、blocked 等待的显式文本恢复、项目事件流与按实例缓存的 Goal API 端口。blocked 恢复派发给当前持有该 Goal 的 Worker，不自动启动进程。结束事件迭代会释放订阅，Goal 继续执行。`close()` 结算已受理调用后分离 Worker；`closeForHostExit()` 在有界等待在途调用的同时终止持有 Goal 的 Worker。两条入口都在退出证据落盘后才关闭存储，锁随资源结算释放。 | [Goal Server](../README.md) | [项目实例](../src/project-instance.ts)、[模块说明](./overview.md#本地项目宿主) |
| 桌面 sidecar | 单进程创建一个 `LocalHost` 和回环 HTTP 服务；Tauri 主进程交付随机 Bearer 令牌，所有路由要求该令牌。项目只能通过登记表创建与打开，按 `projectId` 列出和关闭，非目录主目录在打开时拒绝；启动中的关闭先等待启动结算再停止监听。上一实例仍在结算时打开与关闭返回 `409 project_closing`，结算完成后才允许重开。启动期缺少可用的模型配置返回 `409 project_model_configuration_required`，`settings.json` 语法或结构无效返回 `409 project_settings_invalid`，结算完成的失败记录会被移除，补齐或修正 Home 设置后可用同一宿主重试。Goal 路由复用 Web 的解析、状态码、投影与 SSE 编码。 | [Goal Server](../README.md) | [sidecar](../src/desktop-http.ts)、[项目路由](../../../packages/browser/src/browser-project-routes.ts)、[模块说明](./overview.md#桌面-sidecar-与项目作用域路由) |
| Linux 桌面预览服务 | 回环上只提供经鉴权的就绪检查，其他已认证业务请求返回 403；不装配项目、模型或执行宿主。 | [Goal Server](../README.md) | [预览服务](../src/desktop-preview-http.ts)、[进程入口](../src/desktop-sidecar-entry.ts) |
| 桌面项目登记表 | 用户创建的项目保存在 Home 的 `projects.json`：与目录无关的 `projectId`、1..72 字符的 `name`、`mainFolderId` 与本项目内的 `folders[]`，读改写按文件串行并原子替换。带目录创建会先验证目录再一次写入；空项目首次挂载目录也自动设为主目录，后续添加不覆盖已有选择。登记项与本次进程状态分开：已装配为 `opened`，最近一次打开失败保留错误码与不可读 Goal 诊断，没有主目录报告 `project_main_folder_required`，主目录缺失报告 `directory_missing`，其余为 `closed`；每个目录另带当前 Git 分支与是否缺失。登记表写操作不关闭已打开项目：切换主目录或增删目录后，新建 Goal 与项目级架构按当前主目录解析，已有 Goal 的快照与执行目录不变。 | [Goal Server](../README.md) | [项目登记表](../src/project-registry.ts)、[登记表端口](../src/desktop-project-registry-port.ts)、[模块说明](./overview.md#桌面-sidecar-与项目作用域路由) |
| 桌面 CORS | 页面 Origin 必须精确匹配 `LAZYGOAL_ALLOWED_ORIGINS`；预检在 Bearer 之前返回 `204`，不允许的来源返回 `403`，不带 `Origin` 的请求保持 CLI 行为。项目作用域路由返回的子应用响应也会在结算后补回响应头。 | [Goal Server](../README.md) | [CORS 中间件](../src/desktop-cors.ts)、[sidecar](../src/desktop-http.ts) |
| 桌面项目附加路由 | 打开项目后补齐 workspace、architecture、trajectory、model-inputs、spec-drafts 与 metrics。架构快照读写使用同一项目数据目录；刷新从项目解析开发依赖并运行测试，关闭项目会取消采集。Goal 级 architecture 路由按该 Goal 快照的执行目录扫描与采集，执行目录已删除时返回 `503 architecture_source_missing` 与原目录。 | [Goal Server](../README.md) | [只读路由](../src/desktop-project-read-routes.ts)、[项目依赖](../src/project-instance.ts)、[ArchViewer 路由](../../../packages/browser/src/archviewer/browser-architecture.ts) |
| Sidecar 进程契约 | Rust 经 stdin 交付令牌；READY 在监听成功后报告端口，CLOSED 只在成功启动后出现。启动期关闭不写 READY；打包 Worker 不继承 stdout，入口由绝对路径覆盖。 | [Goal Server](../README.md) | [进程入口](../src/desktop-sidecar-entry.ts)、[协议与运行器](../src/desktop-sidecar.ts) |
| sidecar 打包产物 | 构建生成两个单文件 ESM 入口、共享资产根与随包 rg；资产路径由源码 `new URL` specifier 决定，rg 由平台可选包解析，入口把 rg 路径设为 `LAZYGOAL_RG_PATH`。Node 可执行文件由 Tauri `externalBin` 提供，桌面 Spec 草案校验随 Node 入口提供。 | [Goal Server](../README.md) | [构建清单](../scripts/sidecar-manifest.ts)、[构建实现](../scripts/build-sidecar.ts)、[模块说明](./overview.md#sidecar-进程契约) |
| 项目作用域 Goal API 端口 | 项目实例按需构造并缓存与 Web 共用 Runtime、Trigger、Scheduler 与 Goal Store 的端口；Action 详情、审批预检、权限档位与豁免、Supervisor 提升与卸任、终态 Goal 归档与删除都委派本项目 Runtime 命令；模型来源来自 Home 声明，首次执行需明确选择连接与模型，后续选型写入该 Goal；等待点与已结算终态的选型都不改 Home 默认模型。 | [Goal Server](../README.md) | [Goal API 端口](../src/project-goal-api.ts)、[项目实例](../src/project-instance.ts) |
| 执行状态投影 | 从恢复记录、持久队列与 Worker 归属派生 `recoverable`、`active` 或 `inactive`；Goal 列表与单次状态读取共用同一投影，Web 与桌面不各自解释。列表项另按各自快照报告执行位置 `{ mode, root, projectRoot }`，没有授权工作区的 Goal 省略该字段。 | [Goal Server](../README.md) | [执行投影](../src/project-execution.ts) |
| Goal 处理与产物摘要 | 读取已提交等待原因与结算事实；仅为最近未归档 Goal 投影少量已结算 Run 的文件样例，不枚举工作区或暗示最新磁盘状态。 | [Goal Server](../README.md) | [项目执行投影](../src/project-execution.ts) |
| Goal 项目根解析 | 新建 Goal 的项目根来自登记表当前主目录，不取实例装配时缓存的执行根；宿主没有登记表时以实例执行根为项目根。切换主目录后新建的 Goal 从新目录启动，已有 Goal 的快照不变。 | [Goal Server](../README.md) | [项目实例](../src/project-instance.ts)、[登记表](../src/project-registry.ts) |
| 项目附加目录 | 登记表中已挂载目录排除主根后的规范化绝对路径；装配时作为工具与沙箱的附加根，Worker 注册随启动时的根集合持久化。它只扩大合法路径集合，读写仍按现有权限与审批裁决，其他项目的目录不进入该集合。 | [Goal Server](../README.md) | [目录范围](../src/project-folders.ts)、[Worker 调度](../src/runtime/worker-scheduler.ts)、[Worker 注册](../src/runtime/worker-process-registry.ts) |
| Goal 目录挂载门禁 | 续跑入口在受理前判断 Goal 快照授权的项目目录是否仍在登记表的挂载列表中；已移除时会推进执行的输入与 supervisor 提升返回 `400 goal_workspace_unmounted` 与原目录，读取详情、轨迹与归档不受影响，重新挂载同一路径即恢复。判定与目录当前是否存在无关。 | [Goal Server](../README.md) | [项目实例](../src/project-instance.ts)、[Goal 路由](../../../packages/browser/src/browser-goal-routes.ts) |
| 宿主设置写入 | 桌面 sidecar 按版本原子写入 Home 的 Provider 声明与默认选择，空 Home 也可完成首次保存。宿主关闭会结算已受理的写入。 | [Goal Server](../README.md) | [宿主设置](../src/host-settings.ts) |
| Worker 实时活动 | 已绑定 Goal 的公开生成事件经认证进程通道进入项目事件源，再由浏览器适配器编码为 SSE；临时正文不落盘或离线重放，已提交状态仍来自快照。 | [Goal Server](../README.md) | [项目实例](../src/project-instance.ts)、[浏览器会话端口](../src/browser-session-port.ts) |
| 已保存答复推送 | Supervisor 写入快照后直接把本次最终答复身份、位置、修订与有界正文推送给 Goal 订阅；同答复只推送一次，页面无需等待轮询或回读。 | [Goal Server](../README.md) | [Worker 调度器](../src/runtime/worker-scheduler.ts)、[浏览器会话端口](../src/browser-session-port.ts) |
| Worker 指标更新 | Supervisor 成功保存 Worker 快照后通知指标订阅重新读取持久化调用记录。 | [Goal Server](../README.md) | [宿主设置端口](../src/host-settings-ports.ts)、[Worker 调度](../src/runtime/worker-scheduler.ts) |
| Desktop Goal 创建选模 | 项目端口核对保存的连接和模型目录，选择用于新 Goal 的创建与执行。Settings 持有 Home 默认值。 | [Goal Server](../README.md) | [项目 Goal API](../src/project-goal-api.ts) |
| Trigger Browser Session Port | 创建及续聊采用已选 OpenCode Go 模型声明的档位，省略则由供应商决定。Web 创建与控制命令接入 Supervisor 的准入、Trigger 路由和 Worker 调度；创建、结构化回复、恢复、blocked 文本恢复、输入收据查询与 Goal 事件流委托项目实例，浏览器命令由适配器转换为 `CreateGoalRequest` 与 `GoalUserAction`；按持久创建来源与当前 Run / 队列结算状态投影普通消息续接可用性；work 名称由本次已解析模型选择的一次性纯文本 Adapter 摘要，输出预算受已知模型容量约束，OpenCode Go 请求以 Goal ID 作为 `sessionId`；空正文、异常、超时都回退到本地派生名称且不阻塞创建。blocked 恢复要求当前修订、没有待回答问答或待审批 Action，并以输入账本判定同身份重试与载荷冲突。Worker 执行通道不可用返回 `execution_unavailable`，准入、存储与 Worker 明确拒绝构造返回 `create_failed`。控制名称确定，`sentAt` 仅记创建时间。停止请求以原身份、同载荷读取既有结果；异载荷返回冲突。 | [Goal Server](../README.md) | [Trigger 浏览器端口](../src/browser-session-port.ts)、[项目实例](../src/project-instance.ts)、[名称摘要](../src/runtime/trigger-name.ts) |
| CRAP 刷新命令 | 按实际工作区根解析数据目录，调用 ArchViewer 采集测试覆盖并原子写入所选范围的快照；支持 `packages/<name>`、`apps/goal-server` 与 `apps/goal-board`，各范围都用锁定的 c8，Goal Board 还要求报告关联自身源码，失败保留该范围上一份成功结果。 | [Goal Server](../README.md) | [CLI 装配](../src/cli.ts)、[ArchViewer 刷新](../../../packages/browser/src/archviewer/crap-refresh.ts) |
| Trigger 本地传输 | loopback 凭据映射到可信 Worker generation、externalId 或 Supervisor Actor；Supervisor 严格校验来源与 Goal 目标，Worker-target 控制消息经 WorkerScheduler 路由，Worker 间没有直接连接。 | [Goal Server](../README.md) | [传输组件](../src/runtime/trigger-wire-server.ts)、[认证与接收](../../../packages/storage/src/trigger-ingress.ts) |
| 启动连接解析 | 显式环境变量或注入 Adapter 可绑定启动模型；Desktop 从 Home 读取连接声明与目录，执行时以 Goal 选型解析。 | [Goal Server](../README.md) | [Composition Root](../src/composition-root.ts) |
| 启动模型绑定对齐 | 共享启动入口与命令在推进前按请求选型（省略时用实例默认选型）对齐模型执行绑定，使容量、估算器与上下文预算在首次调用前生效；不可服务的选择在创建 Goal 前拒绝。 | [Goal Server](../README.md) | [运行时装配](../src/runtime/composition.ts) |
| 桌面 Goal 模型选择 | 候选来自 Home 的连接声明；blocked 等待点提交带会话修订并交给当前 Worker Runtime，终态只在 Scheduler 已释放 Goal 后预选；等待点选择不写 Home 默认值。 | [Goal Server](../README.md) | [项目 Goal API](../src/project-goal-api.ts)、[管理服务](../../../packages/browser/src/browser-goal-command-service.ts) |
| 连接删除 | 宿主按家族和连接名匹配 GEPA 选型，与连接一并原子删除。 | [Goal Server](../README.md) | [宿主设置端口](../src/host-settings-ports.ts) |
| Provider 动作端点 | 在线列模型按目录策略返回可用候选；连接测试必须取得非空在线目录，不以静态回退判定连通。按连接名从设置文件取凭据，请求取消会结束在线查询，不写入设置文件。 | [Goal Server](../README.md) | [宿主设置端口](../src/host-settings-ports.ts) |
| 模型来源清单 | 当前设置版本、连接与模型坐标的脱敏投影；不用读取供应商目录即可列出来源。 | [Goal Server](../README.md) | [项目 Goal API](../src/project-goal-api.ts) |
| 动态模型选择与恢复 | 服务端验证官方预设的在线模型并记录协议与已知容量；按连接名恢复当前凭据和端点。自定义连接仍要求模型声明。 | [Goal Server](../README.md) | [运行时装配](../src/runtime/composition.ts) |
| 沙箱计划恢复 | 从核准范围重建绑定当前 Action 与工作区的进程内计划。 | [Goal Server](../README.md) | [运行时装配](../src/runtime/composition.ts) |
| 执行装配 | 注入现有 Port 组合 Launcher/Runner/Coordinator，只暴露命令 Port，不创建具体模型或文件存储。 | [Goal Server](../README.md) | [执行装配](../src/runtime/execution-composition.ts) |
| 内部 Runtime 会话入口 | `RuntimeComposition.sessions` 提供仓库内部通用会话操作，不承载默认 Goal Board Web 创建或续聊。 | [Goal Server](../README.md) | [运行时装配](../src/runtime/composition.ts) |
| 交互接入端口 | `RuntimeComposition.interactions` 的 `attach`／`read`：程序化决定、真人接手与显式恢复都复用同一 Runtime 会话边界。 | [Goal Server](../README.md) | [运行时装配](../src/runtime/composition.ts)、[宿主示例](../examples/headless-interaction-handlers.ts) |
| 无界面运行时装配 | 在显式工作区与数据目录上装配默认实现与实例生命周期，暴露命令、查询与管理 Port，不创建 HTTP 或进程信号。 | [Goal Server](../README.md) | [运行时装配](../src/runtime/composition.ts) |
| 宿主退出协调 | 调用唯一实例关闭入口，宿主退出路径终止仍持有 Goal 的 Worker，再结算运行时资源，并由应用请求退出码 130；进程信号与退出不进入 Runtime。 | [Goal Server](../README.md) | [进程退出适配](../src/process-exit.ts) |
| 宿主审批预检 | 无界面宿主经同一只读预检返回绑定审阅引用的修订决定；恢复决定只由专用恢复处理器提交。 | [Goal Server](../README.md) | [运行时装配](../src/runtime/composition.ts) |
| Trigger Admission | 显式用户工作走确定性 Fast path；其它来源使用 Supervisor Slow path 决定接受与工作区策略，OpenCode Go 请求以 Trigger ID 作为 `sessionId`。手动 Web 创建入口在受理时与 Trigger 同事务持久化创建来源，重启后的准入以该记录为唯一依据；缺少记录的未冻结工作仍走 Slow path。Goal 意图保持 Trigger 的原始文本。 | [Goal Server](../README.md) | [准入实现](../src/runtime/trigger-admission.ts) |
| Goal continuation | Web 普通消息与授权 `instruction.continue` 共用同一受理路径：核对创建来源、当前终态 Run、队列结算与终态响应，按 `(goal, run)` 只接受一个输入身份，提交下一 Run 后重新入队。Web 消息用原 `inputId` 查询收据。 | [Goal Server](../README.md) | [调度实现](../src/runtime/worker-scheduler.ts)、[Trigger 浏览器端口](../src/browser-session-port.ts) |
| SupervisorWorkerProcess | Worker Runtime 使用内部 Profile 与执行协议从 work material 构造 Goal 候选。推进前按已提交 Goal 快照绑定阶段适配器，桌面问答提交后重新读取模型选择；等待点换模与恢复可并发到达，最终由 Worker Runtime 的同一按 Goal mutation gate 根据状态与修订排序。选择未变化时不重建适配器，也不递增 generation。检查点与离线 outbox 经 generation 核验后由 Supervisor 保存或结算。打包入口由 `LAZYGOAL_WORKER_ENTRY` 指定；该模式不继承宿主 `execArgv`，并丢弃 stdout 以免污染 sidecar 协议管道。 | [Goal Server](../README.md) | [Worker 实现](../src/runtime/worker-process.ts)、[进程入口](../src/worker-process-entry.ts) |
| 桌面消息队列派发 | 终态且未暂停的 Goal 由项目调度器原子应用队首并建立后继 Run。重新打开项目时核对已应用收据与当前 Run 后重新派发。 | [Goal Server](../README.md) | [项目调度器](../src/runtime/worker-scheduler.ts) |
| WorkerScheduler | 按入队次序认领 Goal 并匹配授权 workspace；创建候选由 Worker Runtime 构造，Snapshot 由 Supervisor 持久化；仅在确认终态后复用 Worker。Run 响应在状态 Snapshot 持久化后发布，以 `replyTo` 关联来源 work Trigger；完成答复取自已保存的最终助手消息，失败与取消只带 `runId`。当前持有 Goal 的 Worker 可直接接收 Steer、blocked 恢复与 blocked 换模；这三种命令都不在缺少活跃 Worker 时自动启动进程。宿主退出时 `terminateAll()` 关闭空闲进程并终止仍持有 Goal 的进程，不按 Run 状态分流；被接管进程的退出同样写入 lifecycle 与恢复记录；桌面项目会结算退出 Worker 的无交互 blocked 等待；已有 Stop 的 Run 另须同代次进程退出证据和无存活执行者，才直接结算为 cancelled。两条路径都在完成 Runtime 提交后清理匹配的队列绑定与恢复记录。 | [Goal Server](../README.md) | [调度实现](../src/runtime/worker-scheduler.ts) |
| 执行通道不可用 | Worker 注册、启动、身份握手或控制通道失败属于可重试的环境问题，与准入、存储和 Worker 明确拒绝构造区分；服务端只记录失败类别与本机通道长度诊断。 | [Goal Server](../README.md) | [错误契约](../src/runtime/worker-execution-error.ts)、[Trigger 浏览器端口](../src/browser-session-port.ts) |
| Worker socket 路径 | 注册时按平台 `sun_path` 可用字节解析：优先使用 `0700` 且属主校验通过的短私有根，再回退平台临时目录；不静默截断，注册与 attach 复用同一已存储路径。 | [Goal Server](../README.md) | [注册实现](../src/runtime/worker-process-registry.ts) |
| Worker interaction Trigger | 回答以顶层 Goal 和 `replyTo` 关联当前等待；Worker Runtime 应用且 Snapshot 保存后才标记已路由。Supervisor `pump()` 重试存储中的未路由回答。 | [Goal Server](../README.md) | [交互路由](../src/runtime/worker-scheduler.ts)、[Trigger 契约](../../../packages/runtime/src/trigger.ts) |
| Worker blocked 恢复 | 显式用户文本经 Supervisor 派发到当前持有 Goal 的 Worker，在 Worker Runtime 内与等待解除、输入收据同次提交。提交后确认受理，原 Run 继续推进并独立报告进度。同代 Worker 的推进尚未结算时有界等待，复核绑定、Run 和快照修订后方可派发；超时与断连不派发。相同输入身份与载荷重试返回既有收据。待回答问卷或待审批 Action、过期修订与旧 Run 均拒绝且不写快照。 | [Goal Server](../README.md) | [控制路由](../src/runtime/worker-scheduler.ts)、[Worker 实现](../src/runtime/worker-process.ts)、[进程入口](../src/worker-process-entry.ts) |
| Worker cancel and checkpoint resume | 取消先按原身份持久受理，再按当前 Run 与 Worker 代次独立派发。明确拒绝与 Runtime 应用可读取，不把收据当作终态。resume 以 `replyTo` 关联 `lifecycle.exited`，仅在恢复资格与未知副作用确认匹配后路由。 | [Goal Server](../README.md) | [控制路由](../src/runtime/worker-scheduler.ts)、[Trigger 契约](../../../packages/runtime/src/trigger.ts) |
| Worker Action 权限回复 | 手动创建的 Goal 按工作区指定的审阅者处理，后台 Goal 沿用确定性规则。人工等待持久保留；回复须匹配当前请求与 Worker generation，并经 Runtime 应用后结算。 | [Goal Server](../README.md) | [权限调度](../src/runtime/worker-scheduler.ts)、[权限决策](../src/runtime/worker-permission.ts) |
| Goal Workspace | 将项目授权根与共享或隔离的执行目录分开持久映射；worktree 合并需精确用户确认。 | [Goal Server](../README.md) | [工作区实现](../src/runtime/goal-workspace.ts) |
| workspace 身份根 | 由 Git 主项目根（`--git-common-dir` 的父目录）派生，其次 toplevel，最后 `realpath(cwd)`；子目录与 linked worktree 归并到同一 workspace，manifest 记录身份根。 | [Goal Server](../README.md) | [身份解析](../src/runtime/workspace-identity.ts) |
| supervisor 提升与卸任 | 管理服务串行检查 Run 边界与单例，Runtime 命令交给 Coordinator 以一次快照提交替换 Profile 与授权；卸任恢复提升前的 Profile。Desktop 每个项目按自己的 Goal Store 查找身份与写入快照。 | [Goal Server](../README.md) | [项目 Goal API](../src/project-goal-api.ts)、[执行命令](../src/runtime/execution-composition.ts)、[Coordinator](../../../packages/runtime/src/goal-coordinator.ts) |
| supervisor 自动恢复 | Supervisor Goal 的 Worker 异常退出后，仅当快照无 `outcome_unknown`、无在途 `manual` Tool Action、无 Interrupt 与进行中 Program 时自动 resume；其他情况要求人工确认。 | [Goal Server](../README.md) | [恢复判定](../src/runtime/supervisor-recovery.ts)、[Worker 调度](../src/runtime/worker-scheduler.ts) |
| supervisor Profile 校验 | 启动时校验 `supervisor.json` 的 Tool 集合仅含 `bash`、Git 只读与只读文件工具，越界或未注册即失败。 | [Goal Server](../README.md) | [Profile 校验](../src/runtime/supervisor-profile.ts) |
| 固定上游草案校验 | 随源码提供的 LazySpec plan 检查器；启动前可用性检查与提交期正文校验使用同一份资产。打包产物不包含该脚本，缺失时报告为不可用。 | [Goal Server](../README.md) | [校验适配](../src/runtime/spec-writing-service.ts)、[固定资产](../../../packages/spec-writing/notes/overview.md) |
| Spec 续接 Trigger | `instruction.continue` 的 `purpose: "spec"` 让下一 Run 以写作目的开始；只接受 web-manual Goal。 | [Goal Server](../README.md) | [浏览器端口](../src/browser-session-port.ts)、[Worker 调度](../src/runtime/worker-scheduler.ts) |
| ChatGPT 套餐连接 | Desktop 宿主拥有授权尝试、账户令牌、模型目录刷新与断开。项目按连接选模，并根据该模型目录校验推理档位。 | [Goal Server](../README.md) | [套餐连接](../src/chatgpt-plan.ts) |
| Run 文件取证 | Desktop 在授权执行根内核验写入前后文本，保存有限的 Run 私有版本；归属以轨迹正式提交为准。 | [Goal Server](../README.md) | [版本采集](../src/run-change-recorder.ts)、[项目查询](./desktop-api.md) |
| Files 执行根 | 由当前项目登记及指定 Goal 的工作区授权共同确认；不回退当前主目录。 | [Goal 服务](../README.md) | [项目文件根](../src/project-file-root.ts) |

| Chat 文本附件 | 用户提交的有界文本快照或需要复核版本的当前 Goal 文件引用；解析后写入普通用户消息，不改变工作区授权。 | [Goal Server](../README.md) | [附件受理](../src/text-attachments.ts)、[浏览器会话端口](../src/browser-session-port.ts) |
| 正式 Agent 定义 | 只在装配时绑定新 Goal；宿主按固定范围收窄，不接受 Profile 选择。工作区只读兼容固定旧定义，恢复不重算。 | [Goal Server](../README.md) | [定义解析](../src/runtime/agent-definition.ts) |
| 单任务 Headless CLI | 临时工作区拒绝越界动作并回传原因，模型可继续选用已授权工具。执行指令要求尽早交付并复测。摘要记录 Agent 指纹和候选工具。Headless 仅冻结显式预算，提供时限时启动墙钟计时器；请求计量、活跃时间、统一预算快照、验证优先提示和耗尽判断由 [Runtime](../../../packages/runtime/notes/overview.md#多维执行预算) 负责。完成、验证证据派生的交付状态/终结摘要、最近检查和用户要求的测试验收独立报告。请求或时间预算耗尽分别以 request_limit 或 timeout 收束，轨迹保留完整已提交事件。 | [Goal Server](../README.md) | [单任务执行](./overview.md#单任务执行)、[CLI](../src/headless.ts) |
| 单任务诊断明细 | 摘要附适配器尝试及完成数和有界枚举失败，只观察不执行预算限制；清理前按固定文件名导出逐调用用量、请求上下文估算与工具动作；按 `callId`/`actionId` 关联并限制为安全字段。输入不可读只省略缺失的步序，指标不可读只跳过调用明细，不影响其余文件或执行结果。 | [Goal Server](../README.md) | [诊断导出](../src/headless-diagnostics.ts)、[模块说明](./overview.md#单任务执行) |
| 上下文提炼模型选择 | 提炼请求使用当前 Goal 模型选择的 `reasoningEffort`（未配置时省略）与 `maxOutputTokens`，适配器仍校验档位能力，并受 Runtime 请求预算与期限约束。 | [Goal Server](../README.md) | [运行时装配](../src/runtime/composition.ts)、[Runtime 提炼输入](../../../packages/runtime/src/context-compaction.ts) |

架构工具由宿主按当前 Goal 与 Run 装配，经正常工具发现和授权使用，不依赖打开 Architecture 页面。它复用 Browser 扫描器，但不会向工作区执行测试、采集指标或授予读写范围；Headless 和 File Search 的工具边界不变。
| Headless 退出协议 | CLI 退出码与可接受的 Run 状态；[独立执行核心](../../../packages/agent-execution/README.md)不决定进程退出码 | Goal Server | [退出表](../src/headless-outcomes.json) |


| 概念 | 简明含义 | 归属模块 | 权威说明 |
|---|---|---|---|
| 监督环境 | 独立监督库由 Desktop 认证入口 /api/supervision 管理。SQLite 读写分别在线程中运行。登记时核对仓库根及 Git 身份；响应只返回连接标识和修订，不返回凭据。 | goal-server | [概览](./overview.md) |
| 监督委托 | 认证入口按环境保存对话和草稿。确认事务核对修订和完整内容，同时登记 Goal、检查授权与首条监督事实。相同请求只返回原结果。 | goal-server | [概览](./overview.md) |
| Turn 预扣 | 同一启动号只占一次额度，未知结果继续占用。 | goal-server | [概览](./overview.md) |
| 发布版本 | 由获准文件生成并经内部引用核实的提交。 | goal-server | [概览](./overview.md) |
| 集成候选 | 由确切交付版本形成、仍待独立验收的内部提交。 | goal-server | [概览](./overview.md) |
| 停止中 | 已冻结工作，等待执行和原生操作终止。 | goal-server | [概览](./overview.md) |
| 对账 | 核实已提交效果，未证实的执行不重放。 | goal-server | [概览](./overview.md) |
| 独立验收 | 针对冻结候选逐条执行获准检查，只有当前证据可以用于裁决。 | goal-server | [概览](./overview.md) |

# Goal Server语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| Web 推理档位受理 | 模型目录和提交校验共享适配器声明。 | [Goal Server](../README.md) | [源码](../src/browser-session-port.ts) |
| Composition Root | 服务依赖装配边界；可为已解析模型选择构造不发布进程级绑定的 Decide Adapter。 | [Goal Server](../README.md) | [模块说明](./overview.md)、[运行时装配](../src/runtime/composition.ts) |
| 本地项目宿主 | 按工作区身份打开、共享或并发启动项目；打开前校验规范化路径确实是目录。可按 `workspaceId` 查找可受理实例并列出当前项目。关闭先停止新调用并结算已受理调用，再分离 Worker、关闭 Runtime 与项目存储并释放锁。关闭失败保留关闭状态，防止同一目录提前装配第二个实例。 | [Goal Server](../README.md) | [本地宿主](../src/local-host.ts)、[模块说明](./overview.md#本地项目宿主) |
| 项目实例 | 本地和 Web 共用的项目应用装配，持有 Supervisor 锁、Trigger Store、Goal Store 与 Worker 调度器。提供 Goal 查询、人工交互、显式检查点恢复、项目事件流与按实例缓存的 Goal API 端口。结束事件迭代会释放订阅，Goal 继续执行。关闭先结算已受理调用并分离 Worker，锁随资源结算释放。 | [Goal Server](../README.md) | [项目实例](../src/project-instance.ts)、[模块说明](./overview.md#本地项目宿主) |
| 桌面 sidecar | 单进程创建一个 `LocalHost` 和回环 HTTP 服务；Tauri 主进程交付随机 Bearer 令牌，所有路由要求该令牌。项目按 `workspaceId` 打开、列出和关闭，非目录路径在身份解析阶段拒绝；启动中的关闭先等待启动结算再停止监听。Goal 路由复用 Web 的解析、状态码、投影与 SSE 编码。 | [Goal Server](../README.md) | [sidecar](../src/desktop-http.ts)、[项目路由](../../../packages/browser/src/browser-project-routes.ts)、[模块说明](./overview.md#桌面-sidecar-与项目作用域路由) |
| 项目作用域 Goal API 端口 | 项目实例按需构造并缓存与 Web 共用 Runtime、Trigger、Scheduler 与 Goal Store 的端口；默认模型选择在每次目录读取与创建受理时重新读取，设置热加载后立即跟随，在线目录与模型切换尚未接入。 | [Goal Server](../README.md) | [Goal API 端口](../src/project-goal-api.ts)、[项目实例](../src/project-instance.ts) |
| 执行状态投影 | 从恢复记录、持久队列与 Worker 归属派生 `recoverable`、`active` 或 `inactive`；Goal 列表与单次状态读取共用同一投影，Web 与桌面不各自解释。 | [Goal Server](../README.md) | [执行投影](../src/project-execution.ts) |
| 宿主设置写入 | 本地与 HTTP 宿主按版本原子写入自身 Home 的设置文件。没有打开项目时仍可写入。宿主关闭会结算已受理的写入。 | [Goal Server](../README.md) | [宿主设置](../src/host-settings.ts) |
| 出站代理 | Web 入口在启动时解析显式代理或 macOS 系统代理，新建 Worker 继承。代理连接失败会终止对应请求。 | [Goal Server](../README.md) | [模块说明](./overview.md#出站代理)、[启动解析](../../../bin/web-proxy.cjs) |
| Worker 实时活动 | 已绑定 Goal 的公开生成事件经认证进程通道进入项目事件源，再由浏览器适配器编码为 SSE；临时正文不落盘或离线重放，已提交状态仍来自快照。 | [Goal Server](../README.md) | [项目实例](../src/project-instance.ts)、[浏览器会话端口](../src/browser-session-port.ts) |
| 已保存答复推送 | Supervisor 写入快照后直接把本次最终答复身份、位置、修订与有界正文推送给 Goal 订阅；同答复只推送一次，页面无需等待轮询或回读。 | [Goal Server](../README.md) | [Worker 调度器](../src/runtime/worker-scheduler.ts)、[浏览器会话端口](../src/browser-session-port.ts) |
| Worker 指标更新 | Supervisor 成功保存 Worker 快照后通知指标订阅重新读取持久化调用记录。 | [Goal Server](../README.md) | [CLI 装配](../src/cli.ts)、[Worker 调度](../src/runtime/worker-scheduler.ts) |
| Trigger Browser Session Port | Web 创建与控制命令接入 Supervisor 的准入、Trigger 路由和 Worker 调度；创建、结构化回复、恢复、输入收据查询与 Goal 事件流委托项目实例，浏览器命令由适配器转换为 `CreateGoalRequest` 与 `GoalUserAction`；按持久创建来源与当前 Run / 队列结算状态投影普通消息续接可用性；work 名称由本次已解析模型选择的一次性纯文本 Adapter 摘要，输出预算受已知模型容量约束，OpenCode Go 请求以 Goal ID 作为 `sessionId`；空正文、异常、超时都回退到本地派生名称且不阻塞创建。Worker 执行通道不可用返回 `execution_unavailable`，准入、存储与 Worker 明确拒绝构造返回 `create_failed`。控制名称确定，`sentAt` 仅记创建时间。重复 Trigger ID 返回冲突，不回放旧结果。 | [Goal Server](../README.md) | [Trigger 浏览器端口](../src/browser-session-port.ts)、[项目实例](../src/project-instance.ts)、[名称摘要](../src/runtime/trigger-name.ts) |
| Web service | 同源浏览器接口的显式启停入口；控制快照从一次 Goal Snapshot 读取投影，支持的控制经 Trigger 路径接收。 | [Goal Server](../README.md) | [CLI 装配](../src/cli.ts) |
| CRAP 刷新命令 | 在启动 Web 前按实际工作区根解析数据目录，调用 ArchViewer 采集测试覆盖并原子写入所选范围的快照；支持 `packages/<name>`、`apps/goal-server` 与 `apps/goal-board`，Goal Board 使用其完整覆盖率入口，失败保留该范围上一份成功结果。 | [Goal Server](../README.md) | [CLI 装配](../src/cli.ts)、[ArchViewer 刷新](../../../packages/browser/src/archviewer/crap-refresh.ts) |
| Web 指标采集 | 同一服务的架构路由接受网页启动请求并返回 `running`，重复启动返回 `409`；状态查询返回 `idle`、`running`、`succeeded` 或 `failed`，采集结果写入与 CLI 相同的数据目录。 | [Goal Server](../README.md) | [路由装配](../src/cli.ts)、[ArchViewer 路由](../../../packages/browser/src/archviewer/browser-architecture.ts) |
| Trigger 本地传输 | loopback 凭据映射到可信 Worker generation、externalId 或 Supervisor Actor；Supervisor 严格校验来源与 Goal 目标，Worker-target 控制消息经 WorkerScheduler 路由，Worker 间没有直接连接。 | [Goal Server](../README.md) | [传输组件](../src/runtime/trigger-wire-server.ts)、[认证与接收](../../../packages/storage/src/trigger-ingress.ts) |
| Health probe | 精确的 `GET /healthz` 返回固定 `{"status":"ok"}`，不读取业务依赖或诊断信息；仅该路由免 Bearer 校验，Host 与已提供的 Origin／Fetch Metadata 校验仍生效。 | [Goal Server](../README.md) | [路由](../../../packages/browser/src/browser-healthz.ts)、[浏览器访问控制](../../../packages/browser/src/browser-session-access.ts) |
| 启动连接解析 | 环境变量优先、否则设置文件 `selection`；设置热加载成功后刷新供应商声明与模型目录来源，无法解析的选择显式失败。 | [Goal Server](../README.md) | [Composition Root](../src/composition-root.ts) |
| Provider 动作端点 | 在线列模型与按连接名连接测试；复用已注册目录来源与降级分类，按连接名从设置文件取凭据，不写入设置文件。 | [Goal Server](../README.md) | [CLI 装配](../src/cli.ts) |
| 模型来源清单 | 当前设置版本、连接与模型坐标的脱敏投影；不用读取供应商目录即可列出来源。 | [Goal Server](../README.md) | [CLI 装配](../src/cli.ts) |
| 动态模型选择与恢复 | 服务端验证官方预设的在线模型并记录协议与已知容量；按连接名恢复当前凭据和端点。自定义连接仍要求模型声明。 | [Goal Server](../README.md) | [运行时装配](../src/runtime/composition.ts) |
| 沙箱计划恢复 | 从核准范围重建绑定当前 Action 与工作区的进程内计划。 | [Goal Server](../README.md) | [运行时装配](../src/runtime/composition.ts) |
| 执行装配 | 注入现有 Port 组合 Launcher/Runner/Coordinator，只暴露命令 Port，不创建具体模型或文件存储。 | [Goal Server](../README.md) | [执行装配](../src/runtime/execution-composition.ts) |
| 内部 Runtime 会话入口 | `RuntimeComposition.sessions` 提供仓库内部通用会话操作，不承载默认 Goal Board Web 创建或续聊。 | [Goal Server](../README.md) | [运行时装配](../src/runtime/composition.ts) |
| 交互接入端口 | `RuntimeComposition.interactions` 的 `attach`／`read`：程序化决定、真人接手与显式恢复都复用同一 Runtime 会话边界。 | [Goal Server](../README.md) | [运行时装配](../src/runtime/composition.ts)、[宿主示例](../examples/headless-interaction-handlers.ts) |
| 无界面运行时装配 | 在显式工作区与数据目录上装配默认实现与实例生命周期，暴露命令、查询与管理 Port，不创建 HTTP 或进程信号。 | [Goal Server](../README.md) | [运行时装配](../src/runtime/composition.ts) |
| 宿主退出协调 | 调用唯一实例关闭核心结算运行时资源，并由应用请求退出码 130；进程信号与退出不进入 Runtime。 | [Goal Server](../README.md) | [进程退出适配](../src/process-exit.ts) |
| 宿主审批预检 | 无界面宿主经同一只读预检返回绑定审阅引用的修订决定；恢复决定只由专用恢复处理器提交。 | [Goal Server](../README.md) | [运行时装配](../src/runtime/composition.ts) |
| Trigger Admission | 显式用户工作走确定性 Fast path；其它来源使用 Supervisor Slow path 决定接受与工作区策略，OpenCode Go 请求以 Trigger ID 作为 `sessionId`。手动 Web 创建入口在受理时与 Trigger 同事务持久化创建来源，重启后的准入以该记录为唯一依据；缺少记录的未冻结工作仍走 Slow path。Goal 意图保持 Trigger 的原始文本。 | [Goal Server](../README.md) | [准入实现](../src/runtime/trigger-admission.ts) |
| Goal continuation | Web 普通消息与授权 `instruction.continue` 共用同一受理路径：核对创建来源、当前终态 Run、队列结算与终态响应，按 `(goal, run)` 只接受一个输入身份，提交下一 Run 后重新入队。Web 消息用原 `inputId` 查询收据。 | [Goal Server](../README.md) | [调度实现](../src/runtime/worker-scheduler.ts)、[Trigger 浏览器端口](../src/browser-session-port.ts) |
| SupervisorWorkerProcess | Worker Runtime 使用内部 Profile 与执行协议从 work material 构造 Goal 候选。推进或应用回复前，按已提交 Goal 快照的模型选择绑定阶段适配器；选择未变化时不重建适配器，也不递增 generation。检查点与离线 outbox 经 generation 核验后由 Supervisor 保存或结算。 | [Goal Server](../README.md) | [Worker 实现](../src/runtime/worker-process.ts)、[进程入口](../src/worker-process-entry.ts) |
| WorkerScheduler | 按入队次序认领 Goal 并匹配授权 workspace；创建候选由 Worker Runtime 构造，Snapshot 由 Supervisor 持久化；仅在确认终态后复用 Worker。Run 响应在状态 Snapshot 持久化后发布，以 `replyTo` 关联来源 work Trigger；完成答复取自已保存的最终助手消息，失败与取消只带 `runId`。 | [Goal Server](../README.md) | [调度实现](../src/runtime/worker-scheduler.ts) |
| 执行通道不可用 | Worker 注册、启动、身份握手或控制通道失败属于可重试的环境问题，与准入、存储和 Worker 明确拒绝构造区分；服务端只记录失败类别与本机通道长度诊断。 | [Goal Server](../README.md) | [错误契约](../src/runtime/worker-execution-error.ts)、[Trigger 浏览器端口](../src/browser-session-port.ts) |
| Worker socket 路径 | 注册时按平台 `sun_path` 可用字节解析：优先使用 `0700` 且属主校验通过的短私有根，再回退平台临时目录；不静默截断，注册与 attach 复用同一已存储路径。 | [Goal Server](../README.md) | [注册实现](../src/runtime/worker-process-registry.ts) |
| Worker interaction Trigger | 回答以顶层 Goal 和 `replyTo` 关联当前等待；Worker Runtime 应用且 Snapshot 保存后才标记已路由。Supervisor `pump()` 重试存储中的未路由回答。 | [Goal Server](../README.md) | [交互路由](../src/runtime/worker-scheduler.ts)、[Trigger 契约](../../../packages/runtime/src/trigger.ts) |
| Worker cancel and checkpoint resume | 取消在持久接收前与路由时核对当前 Run。已确认绑定时，原命令提交后即可派发取消，终态返回仍依赖原操作与持久结算。resume 以 `replyTo` 关联 `lifecycle.exited`，仅在恢复资格与未知副作用确认匹配后路由。 | [Goal Server](../README.md) | [控制路由](../src/runtime/worker-scheduler.ts)、[Trigger 契约](../../../packages/runtime/src/trigger.ts) |
| Worker Action 权限回复 | Supervisor 直接调用 LLM 决定当前 Action 是否一次性批准，OpenCode Go 请求以 Goal ID 作为 `sessionId`；失败保留待处理请求，回复须精确匹配 Worker generation 并经 Runtime 应用后结算。 | [Goal Server](../README.md) | [权限调度](../src/runtime/worker-scheduler.ts)、[权限决策](../src/runtime/worker-permission.ts) |
| Goal Workspace | 将项目授权根与共享或隔离的执行目录分开持久映射；worktree 合并需精确用户确认。 | [Goal Server](../README.md) | [工作区实现](../src/runtime/goal-workspace.ts) |
| workspace 身份根 | 由 Git 主项目根（`--git-common-dir` 的父目录）派生，其次 toplevel，最后 `realpath(cwd)`；子目录与 linked worktree 归并到同一 workspace，manifest 记录身份根。 | [Goal Server](../README.md) | [身份解析](../src/runtime/workspace-identity.ts) |
| supervisor 提升与卸任 | 管理服务串行检查 Run 边界与单例，Coordinator 以一次快照提交替换 Profile 与授权并写入绑定；卸任恢复提升前的 Profile。 | [Goal Server](../README.md) | [管理命令](../../../packages/browser/src/browser-goal-command-service.ts)、[Coordinator](../../../packages/runtime/src/goal-coordinator.ts) |
| supervisor 自动恢复 | Supervisor Goal 的 Worker 异常退出后，仅当快照无 `outcome_unknown`、无在途 `manual` Tool Action、无 Interrupt 与进行中 Program 时自动 resume；其他情况要求人工确认。 | [Goal Server](../README.md) | [恢复判定](../src/runtime/supervisor-recovery.ts)、[Worker 调度](../src/runtime/worker-scheduler.ts) |
| supervisor Profile 校验 | 启动时校验 `supervisor.json` 的 Tool 集合仅含 `bash`、Git 只读与只读文件工具，越界或未注册即失败。 | [Goal Server](../README.md) | [Profile 校验](../src/runtime/supervisor-profile.ts) |
| 固定上游草案校验 | 随包提供的 LazySpec plan 检查器；启动前可用性检查与提交期正文校验使用同一份资产。 | [Goal Server](../README.md) | [校验适配](../src/runtime/spec-writing-service.ts)、[固定资产](../../../packages/spec-writing/notes/overview.md) |
| Spec 续接 Trigger | `instruction.continue` 的 `purpose: "spec"` 让下一 Run 以写作目的开始；只接受 web-manual Goal。 | [Goal Server](../README.md) | [浏览器端口](../src/browser-session-port.ts)、[Worker 调度](../src/runtime/worker-scheduler.ts) |

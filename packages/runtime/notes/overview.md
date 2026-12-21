# Goal Runtime

Goal、Run、Step 状态转换及持久化、调度、恢复和工具授权。本文描述当前实现、使用边界与限制；[公开入口](../src/index.ts)。


## 摘要

Runtime 是控制平面：拥有 Goal/Run/Step 状态、GoalPlan、统一推进循环、Trajectory、结构化 Working Memory 和持久化 Port。它不构造 Prompt、不解析供应商格式或直接读写项目文件；文件授权身份解析只读取路径元数据，不读取文件内容。

[执行循环](../src/agent-loop.ts)按已提交状态决定恢复程序、接手获批动作或进入新的模型决策。新决策前接收用户干预、核对时间与 Step 并准备上下文。[决策会话](../src/model-session.ts)优先消费已提交批次的剩余项，只有需要新决定时才向执行器传递已提交 Think 历史、当前预算快照和纠错反馈。Runner 负责装配操作、授权和提交，[纠错策略](../src/model-repair-policy.ts)从已保存尝试判定能否再次请求。循环自身不保存第二份 Goal。

## 职责速查

| 组件 | 负责 | 不负责 |
| --- | --- | --- |
| [Domain](../src/domain.ts) | Goal definition/state、GoalPlan、Action/Observation 和交互等待契约 | I/O 和模型调用 |
| [Launcher](../src/launcher.ts) | 校验输入与协议、冻结已装配的 Agent 定义、创建并保存 Goal、启动 Coordinator | 恢复已有 Goal |

`GoalCoordinator.promoteSupervisor` 与 `releaseSupervisor` 只在已提交的 Run 边界改写 `definition`：提升切换 `profile` 并写入 `definition.supervisor`，卸任恢复提升前的 Profile 并删除绑定。提升不会加入原 Profile 不具有的候选工具；两种角色仍受快照已有的 `triggerContext.authorization` 限制。角色切换不替换该授权。Launcher 只接受宿主已装配的一份新 Goal 定义，不解析 Profile ID，也不接受旧选择。Supervisor 角色由宿主预先绑定，只能通过显式提升写入。两条命令各写一条 `supervisor_promoted` / `supervisor_released` 轨迹事实，Run 终态不清除绑定。
| [GoalCoordinator](../src/goal-coordinator.ts) | 统一推进、以最新 Snapshot 提交 waiting resume、越界审批与边界豁免撤销、权限档位读写、completed continue、委派 Scheduler | 直接执行 Tool，或在 Goal mutation Gate 内等待 Run 完成 |
| [Runner](../src/runner.ts) | 保持 RunScheduler 调度入口并委派执行器 | Goal 状态推进和恢复读取实现 |
| [RunExecutor](../src/runner.ts) | 持有单次活动执行的最新已提交 Goal，负责模型决策、工作区权限边界判定、Action/Observation、PTC、Evidence 和 Run 转换；失败终态与队列暂停在同一 Snapshot 提交 | 供应商协议和 UI |
| [RunRecoveryReader](../src/run-recovery-reader.ts) | 按 Goal/Run 身份恢复最新快照，按各 Run 自身的 Snapshot 提交边界读取 Trajectory 与导航历史 | 推进 Run 或写入持久化 |
| [RunFinalization](../src/run-finalization.ts) | 从已提交事实、验收账本与验证证据确定性派生有界终结报告与交付状态 | 调用模型或 Tool、读取文件、写入状态或回滚工作区 |
| [Finalization guidance](../src/finalization-guidance.ts) | 在预算压力下派生提前收尾客观事实，并从最新归档终结报告派生恢复简报 | 调用模型或 Tool、改变预算或推理档位、强制停止或写入状态 |
| [WorkingMemorySession](../src/working-memory-session.ts) | 按 Snapshot 边界重建临时 Working Memory，校验 Patch/Evidence | 保存 Memory 内容到 Snapshot |
| [TrajectoryCheckpointCommitter](../src/trajectory-checkpoint-committer.ts) | 统一事实、Patch、Snapshot 和提交 marker 的顺序；gate 内只读取一次最新 Snapshot 并通过 `prepare(latest)` 复用给前置检查或状态构造；在保存前按原提交事实确定新消息位置；维护 Goal 提交修订并在未声明会话权威时保留最新会话状态 | 业务分支和模型调用 |
| [SessionInputAdmission](../src/session-admission.ts) | 在共享短提交边界内持久化受理会话输入、按 `inputId` 与载荷摘要去重、维护输入账本与待处理消息队列、返回稳定收据 | 推进 Run、调用模型或工具、调度后继 Run |
| [SessionManager](../src/session-manager.ts) | 按 Goal 提交裁决首次创建与首条输入身份、统一推进名额与后台交接、被追踪的后台执行与安全状态投影 | 复制执行循环、直接执行 Tool、跨进程租约 |
| [Session](../src/session.ts) | Goal 句柄：读取安全状态、受理输入、查询收据、解除连接 | 拥有实例关闭权、改写 Goal 快照 |
| [Goal mutation gate](../src/goal-mutation-gate.ts) | 按 Goal 串行化读取与 Snapshot 提交的进程内短边界，允许同一异步调用链安全重入 | 承载模型、工具或人工等待 |
| [GoalStore](../src/goal-store.ts) | 保存/恢复最新 Goal Snapshot | 历史查询和文件格式 |
| [GoalCatalog](../src/goal-store.ts) | 扫描正式快照目录返回 Goal 摘要；历史扫描跳过无法解码的快照并计数上报，恢复用途的可恢复扫描保持失败关闭 | 快照写入与文件格式 |
| [RuntimeLifecycle](../src/lifecycle/runtime-lifecycle.ts) | 实例关闭：冻结 Checkpoint Gate、中止实例控制器，并按期限结算已受理操作与自有资源 | Agent/Storage 实现、HTTP、进程信号与宿主退出 |
| [ManagedResourceRegistry](../src/lifecycle/managed-resources.ts) | 实例自有资源的注册、正常/强制关闭与失败原因保留 | 具体资源的内部句柄和退出算法 |
| [Model Call Metrics](../src/model-call-metrics.ts) | 模型调用开始/结束事实、请求/解码计时、用量覆盖标记及追加/读取 Port | Goal 恢复状态、指标汇总与诊断 Trace |
| [RunStage](../src/run-stage.ts) | Run 内部阶段声明、修订与流转纯规则、前序接受约束与审查拒绝记录 | 执行调度与模型调用 |
| [Trajectory](../src/trajectory.ts) | 追加事实事件、提交 marker 和只读恢复查询；`read` 全量校验，`readAfter` 仅向已持有已校验前缀的调用方提供后缀增量读取 | 改写 Runtime State |
| [Trajectory query](../src/trajectory-query.ts) | 浏览器查询的水位上下文、事件关联、有界摘要，以及分页／详情／执行单元／时间线查询 Port | 写入事实、索引实现与 HTTP 投影 |
| [Tool Core](../../tool-core/src/index.ts) | 通用 Tool 接口、输入 Contract 准备、Registry 与暂时故障分类 | Goal/Run 状态与授权策略 |
| [Tool contracts](../src/tool.ts) | Tool Policy 边界、授权过滤与运行时上下文绑定 | 具体 Tool 业务逻辑与通用输入准备 |
| [Tool Grant](../src/tool-grant.ts) | 汇总 Permission 包的授权契约与匹配器：Sandbox Grant 身份、权限档位读写 Port 与审批服务 | 执行 Tool、判定边界或创建工具级审批 |
| [Context Retrieval](../src/context-retrieval.ts) | 历史查询校验、边界门禁及向 `@lazygoal/context-retrieval` 委托的适配层 | 读取当前 Workspace/Environment |

阶段工具的编号和版本来自模型请求的 Run 快照。Runner 在接受阶段结果和提交检查点时核对阶段身份、revision 与 status；请求期间状态变化则丢弃旧结果、清除旧纠错链并从权威快照重新决策，不将旧命令绑定到新阶段。恢复输入边界包含同一阶段状态指纹；阶段持久化事实、审查和审批规则保持由既有提交路径负责。

## 状态与推进

正式消息保存稳定身份、来源、所属 Run 和 Run 内位置。位置优先锚定与该来源对应、先于决定生效的已提交事实：模型公开正文取同一次调用的原生响应事实，缺少原生响应时取同一次调用的上下文帧；其余消息取原始提交边界中最后一条已提交事实。首条事实前为 0，同一锚点按 Snapshot 顺序编号，同一 Run 内的位置保持单调。恢复与会话摘要复用已保存位置，不从到达时间、Step 或未提交 Trajectory tail 推断。Goal 创建时只存在首个 Run，因此创建路径把初始消息集统一归属该 Run，并按初始次序分配 `afterSequence: 0` 的连续 `order`；调用方不能在创建时指定消息的 Run 归属或位置。恢复输入按最近一次恢复事实锚定，不会回退到更早的恢复事实。

Goal workflow 只有 `phase: "executing"`。Goal 是可持续恢复的会话聚合，保存完整 messages、独立 GoalPlan 和 `completedRuns`；Run 是一次执行边界，保存自己的 `status`、`stepCount`、最新 Step、内部阶段（`currentStage`）、等待点、Context Epoch、Trajectory 提交边界和 Working Memory revision。Run 结束态与共用判定由[领域契约](../src/domain.ts)集中定义；`waiting` 仍可恢复，不属于结束态。GoalPlan Todo 不绑定 Run；同一 Run 可依次更新多个 Todo，结束时未完成项保留原状态。

创建 Goal 或直接续聊时，附件快照跟随本次用户消息，不并入 Goal 意图。相同消息来源的附件发生变化视为冲突，不覆盖已提交内容。附件名称只是显示标签，不授予文件访问权限。

每条正式消息都带稳定 `messageId`、所属 `runId` 与判别式 `source`；助手消息另有 `purpose` 区分 `process`（模型公开过程正文）、`answer`（Run 正常结束时的最终答复）与 `notice`（等待、失败等 Runtime 通知）。[GoalMessage](../src/goal-message.ts) 拥有身份分配、来源比较键、同源幂等追加与按偏移合并正文增量：同一来源重试返回已提交的原消息身份，同一来源正文不一致时明确失败且不覆盖已提交正文；正文相同但来源不同的消息保持为两条独立记录。来源同时是后续按模型调用与内容块判定原生历史去重的依据；没有模型调用身份的执行方只使用真实执行来源，不虚构模型调用或 Provider 块身份。

`model-call` 将普通正文增量实时发布，并按批次调用 Runtime 提交边界更新同源 `process` 消息；工具参数和结构化 JSON 不进入用户正文。响应含工具调用时，Runner 执行工具并保留过程消息；响应正常结束且无工具调用时，Runner 将同源正文提升为 `answer` 并与 Run 终态一起提交。已落盘的部分正文在模型失败或用户中断后保留为过程消息；中断前最后一个未提交批次仍可能丢失。推理内容与工具参数不保存为正文。


waiting 输入调用 `resume` 并保留当前 Run；浏览器可从 AskUser 表单取消当前询问。Runtime 清除该待处理交互，记录询问取消事件，并将“跳过此询问、继续当前任务”的控制消息交给同一 Run；Run 不会因此进入取消终态。completed、failed 或 cancelled 输入调用 `continue`，在追加用户消息前归档上一 Run 的终态、保存新 Run，再交给现有 Scheduler。宿主需要自行分配执行时改用 `commitContinuation`：它只做同一提交并返回新 Run，不调用 Scheduler。失败 Run 不会原地恢复；只有用户提交新输入才会创建后续 Run。未完成 Todo 不会自动推进。

运行中的 Run 可通过 `Runner.steer` 按稳定消息身份持久化接收补充输入；受理只表示 Snapshot 已保存，不会中断当前模型或 Tool。Runtime 按当前 Run 内的受理顺序，在下一模型边界将消息追加到 Goal Conversation 并记录应用位置。Steer 受理与 Run 检查点共用按 Goal 的短暂提交边界：若受理先于旧模型决策提交，旧决策会被丢弃并以新输入重新采样；已开始的 Tool 先提交真实 Observation，再应用 Steer。`RunState.steerInputs` 区分 pending 正文和已应用消息位置，重启后 pending 项仍属于同一 Run，且应用记录防止重复注入。

会话受理路径把 Steer 同时写入统一输入账本：`SessionManager` 先按 `inputId` 与规范化载荷摘要判定重复与身份冲突，再委派执行所有者；提供账本条目时，受理事实、`RunState.steerInputs` 与账本记录在同一 Snapshot 提交中写入，应用时在同一提交中标记为 `applied` 并记录消息位置。提供 `queueBinding` 时，Runtime 在同一提交中核对队列修订与来源正文、移除该排队消息并标记原消息已清除，再写入 Steer；修订过期或原消息不匹配时明确拒绝。目标 Run 非 running、已进入 Interrupt、旧 Run 或身份冲突时明确拒绝，不写入收据，也不降级为普通队列消息。

会话输入受理由 [SessionInputAdmission](../src/session-admission.ts) 拥有：它在 [Goal mutation gate](../src/goal-mutation-gate.ts) 内读取最新快照并提交单次变更，先按 `inputId` 与规范化载荷摘要判定重复受理或身份冲突，再校验文本额度，然后追加 `GoalState.inputLedger` 记录与 `messageQueue` 队列项。`queue_control remove` 按队列修订删除单条待处理消息并将其账本状态标记为 `cleared`；Steer 来源绑定在 Run 执行所有者内与队列变更一同提交。受理成功只表示输入已保存，不表示消息已应用、工具已停止或 Run 已完成；受理本身不调用模型或工具。保存失败或结果不明时抛出 `SessionInputAdmissionError`，调用方必须使用原 `inputId` 查询或重试。普通消息与 Steer 共享单条 64,000、128 项与合计 1,048,576 个 UTF-16 code unit 的额度；中断、回答、恢复与队列清空不受文本额度阻塞。

会话模块把交互回答与显式恢复接入同一输入边界：`respond` 与带正文的 blocked `resume` 在 Goal mutation Gate 内重新读取最新快照，先按 `inputId` 与摘要判定既有收据或载荷冲突，再由既有 Coordinator 等待恢复规则构造转换；等待解除、真实用户消息与 `applied` 收据经同一 Snapshot 提交写入，因此决定返回时收据已可查询，下一轮模型或工具仍挂起也不影响读取。新受理随后交给后台执行所有者推进；同一身份的重复提交只返回原收据，不重新解除等待，也不重新触发推进。旧请求、错身份或等待已失效的新输入不解除等待也不写收据。`resume` 必须匹配最新 Run 与当前 Goal 提交修订：等待交互时报告所需交互，失败导致的队列暂停时拒绝并要求显式继续队列，只有可恢复的当前 Run 或已受理队首才唤醒执行所有者。已受理的 Interrupt 若因进程中断而尚未完成取消结算，`resume` 只重新唤醒该 Run 完成取消结算，仍保持队列暂停；它不代答等待，也不解除队列暂停。新 Run 启动前后台执行在推进与创建后继 Run 前按最新快照的 `modelSelection` 重新对齐模型 Binding，避免继承另一个 Goal 的进程绑定。

`GoalModelSelection` 记录适配器家族（`provider`）、连接实例名（`name`）、模型 ID 与可选的线格式协议，并为 OpenCode Go 在线模型保存上下文容量、输出上限、推理、视觉和工具选择能力，供进程恢复时重建同一执行行为。浏览器只提交模型 ID 和可选连接名；凭据、端点与执行 API 由服务端按家族与连接名从设置文件解析。该领域状态不保存 Base URL 或凭据。

[Session](../src/session.ts) 句柄提供 `read`、`send`、`consume`、`events`、`getInput` 与 `detach`：所有操作委派同一 Runtime 状态所有者，句柄自身不改写快照、不拥有实例关闭权。`consume` 逐条等待持久化受理结果后才读取下一项，不等待业务执行结束；业务拒绝作为输入结果继续消费，保存或受理基础设施失败时停止该来源、不预取后续项并报告原始错误。停止消费或解除句柄后，迟到的 `next()` 结果不再受理，来源资源归宿主；Runtime 至多请求一次 `iterator.return()`，同步抛错与异步拒绝通过既有宿主诊断通道报告 Goal、清理阶段与原因，挂起的清理不会阻塞停止或关闭，受理失败仍是主错误。`sessions.query` 是同一执行链上的单消息封装：等待指定 Run 到达等待或终态后返回真实结果与可恢复身份，等待交互时立即返回，只释放自己的资源，不关闭借用实例。`SessionManager.close` 先停止订阅、输入消费与核对任务并拒绝新的推进受理，再按可选期限结算在途受理写入与后台执行；期限届满时抛出 `SessionManagerCloseError` 并保留未结算的 Goal 身份，不报告安全关闭、不伪造 Run 取消。

会话输出由 [GoalSessionStream](../src/session-stream.ts) 提供：`session.events()` 调用时先向事件 Core 注册 Goal 范围缓冲，再在同一提交协调边界读取一致快照，首项输出 `state_sync` 与 Goal 提交修订，随后按来源顺序交接缓冲。订阅持有当前观察身份：同步修订单调接纳，低于已接纳提交修订的快照被丢弃，旧快照不能切回前一 Run 或撤回已显示状态。后继 Run 的临时增量先按一致快照确认身份再交接，确认切换后迟到的前一 Run 临时增量被过滤，而前一 Run 已提交的正式事实与控制结果仍按来源交付；模型或工具分片不会被当作已提交结果。输入受理与拒绝以 `session_input_result` 控制事件发布并按 `inputId` 关联；Run 结束与切换不关闭订阅。

输出语义由 [会话输出分类器](../src/session-output.ts) 拥有：[`SessionOutputEvent`](../src/session-output.ts) 是可辨识联合，成员为 `state_sync`、`input_result`、`generation_event`、`message_committed`、`tool_activity`、`interaction_required`、`interaction_settled`、`run_status`、`run_result`、`stream_fault`、`commit_boundary` 与 `closed`。分类器只依据来源事件自身的事实：公开生成、工具活动与分组边界在 Runtime 内判定，Browser 与 wire 只做受授权的序列化，不再按任意 `kind: string` 猜测业务；结构化协议 JSON、工具原始参数与私有阶段输出不进入公开信封。`text_delta` 携带 Runtime 正文来源键（`model_text` 或 `stage_output` 与块下标）与块内起始位置，`reasoning_delta` 携带独立推理来源键（`model_reasoning` 或 `stage_reasoning` 与块下标）与块内起始位置，仅承载供应商提供的公开思考摘要并用于运行期展示；两者位置均按未截断文本的 UTF-16 code unit 计数；Runtime 已确认不会提交的正文来源以 `text_invalidated` 发布一次作废，前端据此释放临时正文。模型开始事件只保留白名单调用阶段、调用身份与执行单元，来源未提供的元数据不推断；工具输入摘要可包含有界 Bash 命令，不包含环境或其它任意参数。`state_sync` 同时携带当前等待的规范交互引用与已提交消息的有界范围（总数、末尾身份与最近摘要）；同步时新出现的消息按稳定身份发出 `message_committed`，模型／阶段正文消息同时携带来源键，供客户端关联同源实时正文；新建立的等待发出 `interaction_required`，重复同步不追加第二条通知。`commit_boundary` 携带本批次 `eventTypes` 以及来源可用的 `actionId`／`executionUnitId`，消费者据此声明实际变化范围；工具活动事件在来源提供时携带执行单元，使同一 Action 的尝试与结果保持稳定身份。

存在订阅时，[GoalRevisionMonitor](../src/session-stream.ts) 按不超过一秒的间隔（默认 1000ms，可注入定时器与间隔）合并核对被观察 Goal 的最新提交修订，弥补末次提交通知丢失；提供了 `GoalStore.readRevision` 时优先使用轻量修订提示，避免每秒完整 `restore`，否则回退完整读取。没有观察者时停止核对，核对只读、不调度执行。读取失败作为同步故障报告，不伪装业务结果。订阅沿用 Core 的有界背压，并在此基础上约束最终消费者：从 Core 到调用方的待交付输出共享同一固定上限（`policy.maxQueueSize`，默认 128），初始同步、派生通知与实时事件都计入该上限。上限不足时先合并相邻同 Run、同来源键、位置连续且未截断的公开正文增量，合并结果保留首个片段的块内起始位置并仍受公开投影长度约束；仍无法保留临时内容时报告一次 `stream_fault` 缺口并在消费者腾出容量后重新核对，无法保留控制事件时该订阅以 `backpressure` 结束，执行不受影响。关闭、退出迭代或解除句柄只释放该订阅自己的积压、监听与核对注册。


[会话消息查询](../src/session-message-query.ts) 提供按稳定身份的有界只读能力：`queryGoalMessages` 按 `throughMessageId` 固定区间、按 `afterMessageId` 追加翻页，页大小默认 50、最多 100 条；`readGoalMessageBody` 每次最多返回 64,000 个 UTF-16 code unit 的正文，并给出截断标记与后续位置。截断边界不落在 Unicode 代理项中间。未知或跨 Goal 的身份明确不存在，读取失败不与空页混淆；所有读取都不调用模型或工具、不写任何状态。

`GoalState.commitRevision` 是 Goal 级单调提交修订，跨 Run 递增，由 Launcher 的首次保存与 `TrajectoryCheckpointCommitter` 的每次成功提交维护。基于旧快照的执行提交在提交边界重新读取最新修订：未声明会话权威时沿用最新快照的输入账本与消息队列，避免旧快照覆盖并发受理。

[SessionManager](../src/session-manager.ts) 拥有长期会话的创建、只读连接与实例级执行名额。`sessions.create` 在按 Goal 的 mutation Gate 内重新读取存在性、核对首条输入身份并在同一短边界内提交首 Run、首条用户消息与首条收据（`createGoalCheckpoint` 复用既有 Launcher 校验、Profile 冻结与首次提交），再返回句柄并以被追踪的后台任务推进首个 Run；返回不等待 Run 完成，首次保存或提交 marker 失败不会调用模型或工具。并发的同 Goal 首次创建只有一方能提交首 Run，另一方按权威快照连接原收据。创建身份以 Goal ID、首个 `inputId` 与规范化正文摘要为准：相同身份与载荷的重试返回原收据，不同 `inputId`、不同正文或用后续普通消息冒充首条输入返回 `INPUT_CONFLICT`。重试只连接原 Goal：不推进 Run，也不把创建重试当作恢复指令。`sessions.open` 只读取快照并投影安全状态，不推进、不消费队列；缺失 Goal 返回 `GOAL_NOT_FOUND`，损坏快照返回 `GOAL_UNREADABLE`。

一个实例同时只运行一个 Goal：其他 Goal 的新执行、交互推进与输入受理返回 `BUSY`，不会进入全局调度队列；活动 Goal 的输入受理、读取与控制不等待其长调用。模型或工具等待期间不持有 Goal 短提交边界。会话级推进（创建、回答、显式恢复与队列唤醒）在提交前取得名额：其他 Goal 占用时拒绝且不产生部分受理，同一 Goal 已有执行所有者时由它接手；提交完成后才把已持久化目标交给后台推进。状态投影只在真正无执行所有者时报告 `needsRecovery`。后台执行异常被观察并保留真实恢复状态（Run 保持 `created`／`running`）；重建实例后的只读连接与新的普通消息都不会自动恢复执行。

同一执行所有者在 Run 结束后继续消费持久化队列：Run `completed` 且队列未暂停时，按 FIFO 为队首消息创建后继 Run——归档旧 Run、追加真实用户消息、创建新 Run 与应用队首输入在同一 Snapshot 提交中完成（`GoalCoordinator.continue` 的队列绑定），因此崩溃或响应丢失不会重复创建 Run。Run `waiting` 时队列不出队、不启动后继；Run `failed` 时，RunExecutor 在保存失败终态的同一 Snapshot 内记录队列暂停，避免失败提交与暂停提交之间的崩溃窗口；即使队列为空也保留暂停事实。用户 Interrupt 在受理 Snapshot 立即暂停队列并保存中断收据；SessionManager 只在终态快照缺少暂停标记时幂等补齐。暂停时仍有积压消息，须显式 `queue_control continue` 才从原队首启动；Run 已结束且队列为空时，受理新消息会在同一 Snapshot 提交中解除暂停，随后由执行所有者创建后继 Run。`queue_control clear` 只清除尚未应用的普通消息：保留收据、真实对话和当前 Run。

用户 Interrupt 通过稳定请求身份持久化到 `RunState.interruption`，并同时暂停该 Goal 的消息队列（`user_interrupt`）与写入统一输入账本收据，再中止目标 Run 的进程内信号；受理不等待停止完成，宿主关闭仍使用独立调用信号。等待决定在 Goal mutation Gate 内重读最新 Snapshot 并与 Interrupt 顺序提交；决定先提交后，Gate 在调度前释放，Runner 收到授权 Action ID 时仍先处理已经提交的 Interrupt。停止受理与 Run 取消结算在同一 Gate 上重读并串行化，重复收尾只消费当前未完成的中断。已开始但结果未知的直接 Tool 或 PTC 操作会写入不可重试的失败 Observation 和原 Action 来源，原操作不重放。RunExecutor 不再调用模型或执行核查/修复工具，直接在同一提交中保存未知结果事实与 `run_cancelled` 并结算 `cancelled`。该终态可通过 `continue` 在同一 Goal 创建新 Run。普通服务关闭不会创建 Interrupt 记录。

执行所有者确认退出后，桌面项目可调用 `Runner.settleExitedBlockedRun` 将无交互 `blocked` 等待的 Run 结算为 `cancelled`：在同一提交中清除等待、按既有 `user_interrupt` 规则暂停消息队列，并写入带原因的 `run_cancelled` 事实；已提交历史与产物保持不变，已结算的同一 Run 重复调用只报告 `alreadySettled`，供调用方重试后续清理。

Runner 将调度契约委派给 RunExecutor；RunExecutor 按当前 Run 的已提交状态推进：

- 每个 Run 直接以当前用户请求为目标；完成声明按当前 Run 已提交的 Tool/Observation Evidence 校验。
- Executing 请求始终提供 `goal_plan_update` 决策与 `system_update_goal_plan` 声明；GoalPlan 状态本身不授予业务 Tool 权限。
- Tool 调用统一沿用 Tool Registry、Action ID、Policy、Trajectory 和 Observation 提交路径。
- 每个初始 Epoch 从空 `exposedToolIds` 开始。普通 Run 的 Runner 在每次组装前把宿主指定的核心工具与实际授权目录取交集后补入，压缩后的首轮也适用。同一 Epoch 内创建后继 Run 时继承上一 Run 的 `contextEpoch`（保留编号、对话起点、原点坐标与压缩指针，并将新 Run 局部 `openedAtSequence` 归零）与已发现工具集合（按新 Run 授权交集与 Spec 模式只读约束过滤），触发 Compact 或检查点推进新 Epoch 时清空 `exposedToolIds`。Decide 的 `system_find_tools` 只搜索冻结定义、Goal 授权（如有）、Registry 和当前 Run 模式允许的交集：依次按 Tool ID、完整能力别名、剩余词项与 Profile 顺序排序，最多 5 项；明确的本地代码/文件名搜索不回退成网页搜索。已授权的 Bash 和[文件写入工具](../../tools/notes/overview.md)支持中英文操作短语。写入和编辑查询可在动词与文件之间带量词、冠词或格式名，如“创建一个 HTML 文件”。查询源码、文件名、网页或资料时，搜索目标中的执行和写入短语不作为操作别名。Runtime 将命中 ID 累积到 Run 并计入一次 Step。别名不进入返回值或模型 Schema。Schema 暴露不授予执行权：直接 Action 和 PTC 子调用仍须命中该 Run 的暴露集合，再经过现有 Profile、Registry、输入校验与工作区权限档位判定。
- 默认本机 Profile 授权 `execute_program` 时，模型可显式选择程序调用；Runner 将程序作为一个父 Step，在独立 Seatbelt worker 内运行 JavaScript。每个内部业务 Tool 调用重新经过冻结 Profile、输入 Contract、Tool Policy 与工作区权限档位判定；程序入口的许可不授予内部操作。子调用按顺序提交，模型只收到父程序的显式返回或失败。
- Action 审批可由 Tool Policy 的 `require_approval` 或工作区权限档位的越界判定产生；Tool Policy 先于沙箱边界放行与既有豁免生效，档位 `deny` 优先。Tool Policy 审批记为 `tool`，越界审批记为 `sandbox`。审批可获准一次、当前 Goal 或当前 workspace；持续授权只有 Sandbox Grant：`{ toolId, inputDigest, scope, version: 1 }` 绑定规范化输入摘要与沙箱能力范围，不再硬编码仅限 bash。持续授权始终在 Profile、输入、Tool Policy 与档位判定之后查询；Tool Grant 账本保留读写入口但不再参与授权判定。
- Runner 将当前尝试的[文件写入引用](../../tool-core/src/types.ts)与注册项的只读分类附在 `tool_finished` 事件上。引用和分类不进入 Observation、事件 payload、模型历史或检索正文。审阅时必须在同一 Goal、Run 的 Snapshot 提交边界内关联同一次调用的 `observation_recorded`；未返回引用不表示没有副作用。工具实例配置了逐文件写入核验入口时声明 `exactFileChanges`，Runner 据此直接采用精确引用且不扫描工作区；未声明或引用被报告不可用时回退有界工作区元数据观测。
- Runner 对每个非只读工具尝试执行[工作区增量观测](../../sandbox/notes/overview.md)：执行前捕获有界元数据基线（可经 `workspaceChangeHints` 收窄，只读工具不观测），执行后比较并生成有界、不含正文的 `workspaceDelta` 附在 `tool_finished` 元数据。精确引用存在时以 `source: "tool"` 优先合并，不再扫描；否则使用元数据/摘要结果并记录 `partial`/`unavailable` 与原因。同一进程内重叠的观察窗口标记双方为 `batch`，配置的 `backgroundWorkspaceActivity` 存在运行中后台进程时同样标记 `batch`；`execute_program` 子调用标记 `scope: "program"` 与 `batch` 归属，程序结算时以 `aggregate` 汇总子调用增量。基线、采集、提示或后台探测的失败、超时与取消都不会改变工具结果、触发重试/回放或进入模型输入与 Goal 快照；`workspaceDelta` 仅由轨迹协议严格校验后保存于事件信封。
- `apply_patch` 在写入前明确返回不可重试的 `PATCH_PARSE_FAILED` 时，Runner 可将已核验的目标版本与执行范围摘要记在 `tool_finished.prewriteFailureKey`，不写入模型输入。新 Action 必须先通过原权限与审批。若同一 Run 最近一次实际补丁调用的 `tool_started`、`tool_finished` 和 `observation_recorded` 已配对提交，且最终输入与重新核验的摘要相同，Runner 只提交 `REPEATED_PATCH_BLOCKED` 失败收据和改正提示，不生成尝试、启动或完成事件。新 Run、输入或目标变化、无法核验、部分写入与未知结果均不据此拦截；同一 Action 的重试与人工恢复规则不变。
- Runner 调度 Tool 时通过 `ToolExecutionContext` 注入可信的 Goal、Run 身份；Tool 可选实现 `resolveSandboxAccess`，在准备完成、授权之前派生真实资源范围。候选从 Goal 的冻结定义读取，再与授权和当前工具注册取交集，不重新应用启动配置。
- `ask_user` 进入只带 request ID 与问题列表的等待点，交互宿主可使用，无人值守时不声明问卷；逐题答案（可只含部分题目或为空）、非空整体回复与显式跳过是互斥响应，都在同一提交内写入真实用户消息、响应事实与输入收据后恢复 Runner。三种回应共用一次校验与 Snapshot 提交，每次尝试由请求身份与输入摘要或规范化决定派生稳定身份，两条事实携带同一身份；重试按身份与事实种类认领未提交 tail 中的既有事实，因此写入失败后只补齐缺项。被更晚决定放弃的尝试在水位越过时整体记入排除集合，包括只写入了 `run_resumed` 的情况。三种回应都不授予 Tool 权限，也不推进 Run 阶段；未作答的题目在下一轮模型输入中逐题标明。等待点同时暴露只读的类型化交互视图：种类为 `question`、`action_approval` 或 `action_recovery`，由种类与既有请求身份派生稳定 `interactionId`，公开可用决定与字段级截断标记；完整问题与 Action 输入经按引用核验的详情读取返回，读取不推进等待。
- 会话边界提供 `attachInteractionHandlers`：同一 Goal 只允许一个自动所有者，按请求引用去重并在提交 Gate 外调用宿主函数。连接先做一致同步，读取未完成或失败时不启动宿主函数，因此连接之前的历史等待不会被当作新请求，只有宿主显式 `resume` 解锁才投递；初始化期间到达的通知与解锁在基线建立后重新核对一次，不会丢失也不会重复调用。派发读取在途时解除连接或被替换，读取完成后不再启动宿主函数；已启动的调用收到中止信号。处理函数故障、业务拒绝、提交不明（先按冻结 `inputId` 核验收据）、迟到结果、解除连接与有界关闭都不会默认批准或拒绝，也不撤销已经受理的决定。
- 阶段化 Executor 在单个 Step 内由 Runner 管理 Decide/Think 循环。每次 `request_think` 先和 Decide frame 提交；Think 输出和 Think frame 另存为已提交事实后，Runner 才再次 Decide。Think 不增加 `stepCount`，不执行 Tool；只有最终有效 `AgentDecision` 进入既有转换、授权和证据校验。

Runner 在交互和无人值守模式每次新的 Decide 前，从当前 Run 的已提交证据索引[重建执行进展](../src/execution-progress.ts)。连续只读轮次按 Decide 帧分组，同批多次读取只计一轮。Think、纠错请求和压缩不另计探索轮次。未知用途的操作、混合批次或拒绝会中断连续只读计数。轮次仅供模型参考。上下文裁剪不改变证据范围，恢复时不读取独立的进展快照。

[进展评估](../src/progress-assessment.ts)从同一已提交证据索引、验收结果和工作区增量元数据确定性重建五个独立维度：信息增量（新观察内容指纹、非生成非临时路径与新错误类别）、执行进度（成功操作与可归因工作区效果）、交付物进展（仅当前 Goal／阶段可确定需要工作区结果时判断，只计入归因明确、非生成非临时变更或已通过显式产物检查；只读与审计任务保持 `not_required`）、验证进度（检查与构建结果、范围及失效状态；Shell 可归因源变更通过 `workspaceDelta` 使旧检查过期，生成与临时产物不会）和质量（指标趋势与错误解决证据）。每个维度只含状态、有界计数与已提交事实序号，证据不足时显式保持 `unknown`，不提供统一分数，也不含路径、命令、文件正文或推理文本。评估不读取独立持久化快照，恢复或上下文裁剪后重建结果一致。外壳写入等仅由元数据观察到的变化仍受工作区增量归属限制：不完整、并发、后台或聚合归属不记作交付物，外部并发写入无法完全与工具副作用区分。

[风险派生](../src/progress-assessment.ts)把五维评估、现有进展与预算事实组合为有界信号：重复观察、无新证据、缺失交付物、重复失败、验证债、回归与预算压力。仅在多个独立信号同时成立或存在明确失败证据（重复失败、验证／构建失败或指标回归）时提高干预等级；单个弱信号或单独预算压力不升级。风险只用于提示优先验证、优先补齐最小结果或收束范围，不设置固定探索轮次或步数上限，不强制只读任务写入，也不改变预算保留、终止路径或推理档位。

Runtime 在工具提交后、Decide 输入、完成前与预算压力评估时复用同一评估与风险事实，并作为只读 `assessment`／`risk` 随 `ExecutionProgress` 传入 `SupervisionContext` 与 Decide Working Context；Think 不投影这些字段，投影只含有界计数、枚举和序号。恢复时从已提交事件重建，不写入 Goal Snapshot 或 Trajectory。

Runtime 使用工具返回的文件变更记录、成功的写入／编辑／补丁操作或可归因 Shell 源变更（`workspaceDelta`）确定最近修改。对 Bash，按动作身份关联实际命令和结果。仅识别直接调用 Node 测试、pytest、npm test、Cargo 或 Go 测试的受支持形式。明确的命令失败记作失败，成功需退出码为零且存在可识别的通过终报。复合 Shell、其他验证方式和 Bash 的文件副作用未必能识别。生成、临时、部分、批次或聚合增量不会使检查过期，也不会产生验证债。检查只描述最近一次可识别测试，不判定是否覆盖任务要求。后续已确认修改使旧结果过期。

[验收归约](../src/verification-report.ts)从用户消息、当前阶段和已提交的工具观察重建检查。模型、HTTP 和 Headless 共用结果。用户指定的 Node 测试由 `progress.requestedChecks` 说明范围和缺口。其他检查由 `progress.criteria` 区分用户要求、阶段提议和本轮最近 16 个不同的直接测试或构建命令。阶段修订只能改阶段条件。命令成功只说明对应检查，不能代替其他需求或外部评分。报告同时返回内容无关的[验证证据记录](../src/verification-evidence.ts)与只读的 Goal 级[验收条件账本](../src/acceptance-ledger.ts)；账本与验证证据不进入浏览器 wire 或 Goal Snapshot。

[验证证据](../src/verification-evidence.ts)把已提交检查收据、编译诊断、JUnit XML、`lazygoal-verification@1` 结构化 JSON 报告、只读文件摘要与模型建议提取为有界记录，字段包含证明类型、来源适配器、客观状态、稳定原因、内容无关范围/计数、Run/动作身份、工作区版本印记与时效。工具执行成功只证明执行，构建成功只证明构建，测试通过只证明对应范围，文件存在/摘要只证明产物本身；编译或测试通过不会满足通用功能条件。结构化报告只从已提交非文件写入工具的 `workspaceDelta` 创建/修改条目发现，逐项通过 Sandbox 只读句柄核验大小和摘要，拒绝写入工具报告、模型文本、链接、受保护路径、二进制、超限或畸形报告；失败命令中的失败报告可形成失败证据，但通过报告不能覆盖命令失败。模型提交的证据引用只形成 `model_association` 未验证建议和 `source: "model"` 链接。详细协议与时效规则见[验证证据参考](./verification-evidence.md)。

[验收条件账本](../src/acceptance-ledger.ts)确定性归约用户要求、已提交阶段声明/接受与完整决定事实、已观察检查、验证证据及只读项目发现。每条条件带稳定身份、来源、类型、范围、关联交付物、证据链接、状态、`freshness`、`revision` 与 `lastModifiedVersion`。[用户要求解析](../src/acceptance.ts)保留明确的中英文义务短句，忽略围栏代码和引用。自然语言条件无执行权限，不会自动转换成命令。模型可借助阶段声明提出和修订检查。用户条件优先级最高，修订或取消保留原修订与 `supersedes`/`supersededBy` 链接；阶段条件由模型通过已提交阶段声明提出，阶段修订保留历史并在删除时只退役模型自己的条件，同一逻辑键不覆盖用户条件；过去阶段条件保留在 Goal 账本但 `active` 为 false。通用模型条件保持未验证/不可验证，只有显式行为证据按名称匹配，编译/测试证据不会满足它；模型提交的 `run_stage_accepted`/完成 `evidenceSequences` 只生成 `source: "model"` 建议关联与未验证关联记录，不改变条件状态。确定性链接绑定检查记录、结构化报告或文件证据；印记不一致时精确印记保持当前、生成/临时变化不使证据过期、声明范围与后续源变更不相交可保留、未知依赖范围保守过期；过期证据保留可见但不能使条件通过，缺失印记或历史不完整保持未验证。活跃条件、历史条件、修订、证据与标签均有界，投影只含必要字段；账本不持久化、不调用模型，也不增加模型请求。

[项目验收发现](../src/project-acceptance.ts)在已授权工作区根内通过 [Sandbox 句柄校验](../../sandbox/src/verified-workspace-entry.ts)只读解析有界的 `package.json` 脚本名与 `tsconfig.json` 存在性，不读取或暴露脚本正文、配置正文与敏感值，不执行脚本、不创建子进程、不写入文件，也不授予执行授权；根缺失、链接或不匹配时失败关闭为 `unavailable`。可用候选始终为 `source: "project"`、`assessment: "advisory"`、`status: "unverified"` 且 `executionAuthorization: "not_authorized"`，不自动运行、不自动满足、不进入完成前复核，也不影响交付物或风险判断。`decisionProgress` 将活跃条件投影为 Decide Working Context 的有界 `progress.acceptance`；Think 不携带，恢复时按同一提交事实重建相同账本。

[条件与指标](../src/acceptance.ts)支持单行明确命令，例如 `运行 pytest -q`、`check: test -s out.json`、`check: ./bench => speedup >= 2x`。模型可在阶段条件内采用同样格式。用户用 `取消验收：test -s out.json` 撤销对应要求。同一命令、指标、单位和比较方向的后续用户阈值取代旧值。命令按原文匹配，指标从完整标准输出中唯一的同名行读取，例如 `speedup: 2.5x`。最近有效值与前次比较，最佳值仅作参考。连续两次相等记作持平。旧版本不能证明当前状态，印记缺失、指标含糊和无法自动判定的文字条件保留为未验证。完整历史仍在已提交轨迹中。

[完成前复核](../src/completion-review.ts)把模型终答作为候选，重读已有检查与验收条件。缺少必要交付物、修改后验证范围不明、失败和过期检查均可触发复核。单纯写入已有产物时不额外要求测试，用户明确跳过测试时仍检查必要交付物。相同缺口不会反复阻塞。脚本和组合命令的执行记录只证明运行结果，行为证明仍需当前版本的对应证据。复核，遇到必需缺口（用户条件未验证、条件失败或过期、以及阶段失败/过期）时，可复用 Decide 纠错通道反馈。项目建议、模型关联与通用不可验证条件不会单独触发或满足通过；只在验证证据覆盖的范围内判定，失败和过期证据不会因旧通过记录而恢复通过。每个 Run 内用已提交反馈中的缺口摘要去重；已有纠错、时间耗尽，或配置的剩余 Step、请求数及估计可用请求数中任一不足两次时，保留本次答复。模型可继续修复或说明未完成部分。没有固定探索轮次，Run 终态和检查结论相互独立。

阶段是可选工作记录，不限制业务工具调用。模型发出 `run_stage_complete` 后，Runtime 校验当前阶段身份与可选证据引用，再提交接受事实，不发起第二次模型审查。普通 Run 以模型无工具响应作为结束信号；Runtime 负责保存正文、更新状态并与 Run 终态一起提交，不再要求模型提交最终证据序号，也不调用最终答案审查。

每次下游模型或 Tool 调用前，Runtime 先保存所需事实和 Snapshot。最终答复质量由模型结合已观察结果判断；工具授权、审批、执行结果及等待状态仍由 Runtime 按明确状态约束。运行时错误、协议错误、身份不匹配和旧 Snapshot 均 fail-closed。

Runner 和 GoalCoordinator 可通过 [`@lazygoal/execution-stream`](../../execution-stream/notes/overview.md) 发布旁路事件。`step_started` 在 Executor 调用前发出，阶段事实与上下文 frame 在进入下一模型阶段前先提交，Tool 生命周期由 Runner 发出；事实提交成功后发出 Trajectory 事件和 `step_committed`。发布异常被隔离，不改变 Runtime 状态或提交顺序。实时事件不是恢复来源，恢复仍读取 Snapshot/Trajectory。

模型调用指标使用独立 `MetricsStore` 与覆盖标记 Port：开始/结束事实不进入 Goal、Trajectory 或恢复状态。Agent 在实际适配器请求边界用单调时钟记录端到端请求耗时，并可另行记录流式首文本后的解码耗时；查询投影由 `session-metrics` 根据最新 Goal Snapshot 与指标事实归约。指标写入失败不得改变 Goal 执行结果。

## 工具审批修订与未知结果重执行

[审批修订规则](../src/action-approval.ts) 拥有首次审批与结果未知恢复的两类决定边界。首次审批只接受尚未开始执行的等待：审批者可为同一工具提交最终参数版本，原请求引用与最终 canonical 参数作为同一逻辑 Action 的执行版本一并冻结，获批后不可再编辑；原模型响应、程序请求与 `action_staged` 事实不被覆盖。执行、授权激活、沙箱计划与恢复都从该执行版本取实际参数。

`GoalCoordinator.reviewActionApproval` 是只读预检：它重新准备参数、规划执行准入、权限与沙箱范围并返回原参数、最终参数、实际目标与能力变化以及审阅指纹，不保存批准、不暂存或激活 Grant、不解除等待，也不调用业务工具。确认修订时在同一提交边界重算并比对，内容不一致时明确拒绝并要求重新审阅。

首次批准、修订批准与结果未知的重执行是三条互不消费对方等待的决定分支：首次批准只作用于首次审批等待；重执行绑定本次未知结果等待的恢复身份，只允许按获批版本再次执行，不携带新参数或持续授权期限；拒绝再次执行保留此前效果未知的事实，不把原操作记作未执行、已回滚或成功。同一 Action 再次产生未知结果时恢复身份改变，旧决定不能授权新一轮。

持续授权按最终已验证参数与能力范围生成匹配器，并以来自会话输入的稳定批准身份作为事务来源；同一决定同内容重试复用同一条暂存记录，不同决定的未提交 pending 可以并存，但只有被已提交批准引用的一条会被激活。

Trigger 创建的 Goal 只冻结宿主给出的工具 ID 集合；Runner 在 Tool 准备时拒绝该集合外的工具。沙箱能力不再随 Goal 冻结：每个待判定 Action 都在决策期重新读取当前 workspace 的权限档位，由 `sandbox` 轴决定边界、`approvals`／`reviewer` 决定越界裁决，档位读取失败时向上抛出且不回退默认档。

## 实例生命周期与资源所有权

[RuntimeLifecycle](../src/lifecycle/runtime-lifecycle.ts) 的状态为 `open`、`closing` 与 `closed`。首次 `close()` 同步进入 `closing`：拒绝新的 `beginOperation` 受理、冻结 Checkpoint Gate、中止明确交付的实例控制器，然后依次执行正常和强制清理，请求 [ManagedResourceRegistry](../src/lifecycle/managed-resources.ts) 结算资源，并等待已受理操作与已进入保存边界的写入。两个阶段各以 `gracePeriodMs` 为上限，默认各 2 秒。

只有已受理操作、写入与自有资源全部确认结算时 `close()` 才报告成功并进入 `closed`；超时、资源拒绝或未确认结算抛出 `RuntimeLifecycleIncompleteError`，按 `operations`、`writes`、`resources` 类别携带原因，状态保持 `closing` 且重复 `close()` 返回同一失败结果。关闭不创建用户 Interrupt、失败或取消终态，不改写 Goal 快照，也不代表未结算副作用已回滚。

`ManagedResource.close()` 成功返回表示该实现拥有的资源与必要写入已结算，拒绝表示清理失败且原因保留在注册表，未完成表示尚未确认活动停止。正常阶段失败或未完成的资源在强制阶段升级处理；强制成功可替代正常阶段的失败记录并移除资源，强制拒绝或未完成则保留身份与原因，状态不可重新受理。资源注销同样丢弃其失败记录，因此空注册表一定表示全部确认结算。

Gate、控制器与注册表由资源所有者创建并交付实例；宿主借出的 Adapter、Policy、Store 与宿主信号不在交付范围内。`ExitPort`、`ProcessExitPort`、进程信号与退出码属于 `goal-server` 宿主适配层，Runtime 不导入它们。`scripts/check-dependencies.mjs` 强制 `src/lifecycle/` 不依赖应用、模型或具体存储实现，也不直接请求进程退出或注册进程信号；目录之外的源码只能通过 `lifecycle/index.ts` 入口访问。

## 统一运行终结与交付状态

所有终结路径都经 [终结推导](../src/run-finalization.ts) 生成同一份有界、内容无关的 `RunState.finalization`，并与终态转换、终态事实、Context Epoch 关闭和队列暂停写入**同一 Snapshot 提交**：正常完成（含模型正文终答与 Spec 草案完成）、显式失败决定、Step／模型请求／时间预算耗尽、模型／上下文／Tool 执行失败与旧 Executor 失败分支，以及用户中断、运行中取消与 `settleExitedBlockedRun` 无交互等待结算。`waiting` 不是终态，不生成终结报告，恢复后仍按普通路径推进。终结不追加 Trajectory 事件、不调用模型或 Tool、不执行测试、不扫描工作区写入，也不自动回滚工作区。

终结报告包含规范化 `status` 与 `terminationReason`、可选 `stopCode`／`stopSummary`、`deliveryStatus`、按路径排序的交付物、客观验证证据引用、未满足必需验收条件摘要、最近失败摘要和恢复提示；所有数组至多 16 项，路径至多 512 字符，标签与身份、错误码和摘要均有界，不含文件正文、模型推理或原始输出。交付物复用统一归因规则，只承认精确文件引用或完整归因的 `workspaceDelta` 条目，排除生成、临时、部分、不确定、并发与聚合变化；Spec 完成附加 `spec.md` 产物引用。验证证据引用排除模型建议关联，未满足条件排除建议、已取消和被取代条件。恢复提示 `modelStageRetryable` 与 `retry_model_stage` 前置条件一致，并记录是否存在结果未知的 Action 及仍挂起的 Action 身份。

`deliveryStatus` 只由已提交证据、验收账本与交付物派生，不采信模型完成声明或模型证据建议：正常完成时，至少有一项活跃必需条件、全部已通过且存在当前有效实质证据（测试、行为、产物、数值指标，不含仅编译或执行成功）才是 `verified`；存在部分已通过条件或有效证据但仍有缺口为 `partially_verified`；没有有效验证为 `unverified`。失败或预算终止时，存在已提交交付物或通过／失败证据为 `partial`，否则存在必需条件或验证证据记录为 `unverified`，没有任何可判断事实为 `unknown`。取消时存在已提交交付物或客观证据为 `partial`，否则为 `unknown`。过期或未验证的必需条件、仅编译通过和缺失工作区印记都不会使状态升级。正常完成可在终态提交前通过既有 `readGoalVerification` 读取已授权工作区只读证据以确认时效；失败、预算终止与取消只使用当前 Run 提交边界内的事实，根不可用或读取失败时降级为基于快照与已提交事件的报告，不阻塞终态提交或取消结算。推导是确定性的，终态提交重试或回读不改变结果。

终结报告仅保存在终态 Run；`GoalCoordinator.continue`／`commitContinuation` 归档旧 Run 时把报告复制到 `CompletedRunRecord.finalization`，新 Run 从干净状态开始；`retry_model_stage` 把可重试的模型请求失败 Run 恢复为 `running` 时清除 `stopReason` 与 `finalization`，保留原有重试语义；用户放弃提案时把恢复提示中的 `modelStageRetryable` 置为 false。Snapshot 中该字段可选以兼容未携带报告的终态快照，但一旦出现必须与 Run 或归档状态、终止原因、交付状态矩阵及全部边界一致，等待或运行中 Run 携带报告会被语义校验拒绝。

## 提前收尾与恢复简报

[提前收尾推导](../src/finalization-guidance.ts)在当前 Decide 调用前，把已提交进展、统一预算快照、请求级生成预算分配与 `collectRunDeliverables` 派生的当前 Run 交付物压缩为有界 `execution.finalization`，只在预算/资源压力存在时出现：统一预算或请求级预算的 `prioritizeVerification` 为真、请求级准入拒绝、扣除保留后的可用生成时间按最近请求均值至多容纳两个请求，或进展风险已含 `budget_pressure`。提示固定 `priority: "verify_and_preserve"`，按需携带剩余时间、预计请求数、交付物需求/存在状态/计数与至多 4 条安全相对路径、验证状态/待复核数/未满足必需验收计数与至多 4 条短标签；预算未知或充裕时省略，进展评估缺失时不补造交付物或验证，路径与标签再次截断且不包含正文、命令输出或推理。该事实只指导模型自主选择继续修复、验证、保留已有交付物或给出准确的部分最终答复：不强制停止、不改变预算策略、推理档位、`maxOutputTokens` 或模型调用次数，也不额外扫描工作区；仅 `createDecisionSession` 的 Decide 输入携带，Think 不携带且不持久化。

[恢复简报推导](../src/finalization-guidance.ts)只读取 `GoalState.completedRuns` 中最新携带 `finalization` 的归档记录，生成有界 `execution.resume`：先前交付状态、终态、规范化终止原因、可选终止编码、交付物与未满足条件计数及至多 4 条安全路径或短标签、最近失败码与有界摘要、存在时的恢复提示（含截断后的未知 Action 身份）。它不读取当前 Run 的 `finalization`，因此同一 Run 等待/审批/修复恢复不出现陈旧终结，`retry_model_stage` 清除当前终结后也不会复现；较早归档 Run 存在时仍使用其中最新一份已终结报告。同级 `progress` 与 `execution` 继续从当前提交状态重建当前 Run 的进展、验收、证据与剩余预算（`execution` 额外临时携带上述两个 Decide 字段）：新 Run 的预算按当前 Run 策略与未消耗计数重新计算，不复用归档 Run 的消耗。恢复简报不持久化、不调用模型或工具，完整重建结果与截断后的历史裁剪无关。

## 恢复与持久化

Runner 的恢复读取委派给无写入能力的 RunRecoveryReader。它不缓存第二份 Goal，也不触发调度；RunExecutor 消费经过身份校验的最新快照和 Snapshot 边界内轨迹事实，仍是唯一推进活动状态的一方。Trajectory 是恢复事实源，Snapshot 的 `committedThroughSequence` 是当前 Run 的可见边界，`excludedFactSequences` 记录已追加但被更晚决定放弃的事实序号，`memoryRevision` 是 accepted Memory Patch 链头；读取与恢复先排除这些序号再应用水位。终态提交按提交身份认领未提交 tail 中同一事实；本次追加新终态时边界照常推进，读取视图只保留该 Run 最后一种终态类型，水位内被取代的旧终态事实不再出现在已提交视图或 tail 中。模型成功响应后可随共享提交器保存 `model_context_frame`，记录请求阶段、Epoch、Conversation 插入位置，以及实际发送的 Section 文本和对应结构化投影；该 frame 不写入 Goal Conversation，也不替代其他 Trajectory 事实。恢复查询只接受 Snapshot 边界内、Goal/Run/阶段/Epoch/Conversation 起点匹配且 Section 身份仍与当前注册表一致的 frame；未知或身份不匹配的 Section 不能成为比较基线。每个 `(goalId, runId)` 有独立的 Trajectory 序号；跨 Run 历史查询必须携带完整 Run 身份。`completedRuns` 记录已归档 completed、failed 或 cancelled Run 的终态、消息区间和提交边界；浏览器消息创建后继 Run 时，还会把稳定 message ID、正文和 next Run ID 一并保存为重试收据。该收据不改变当前 Run 的 Evidence 所有权。`WorkingMemorySession` 只沿可达 revision 链重放已提交 Patch，并拒绝跨 Goal/Run、断链、循环、越界或不匹配的事实。

阈值压缩在完整交互与已结算执行单元边界上由 Runner 调度：占用严格超过 Epoch 容量阈值时执行一轮提炼，优先移出超出近期保留窗口的旧对话；若当前 Epoch 仅有 1–2 轮对话但已累积已提交工具观测，则以当前 Epoch 带来源的有界工具实际输出（及两轮中的较早一轮对话）作为提炼输入。提炼成功后在同一提交中写入 `context_epoch_advanced`（`threshold_compaction`）、推进带原点坐标的新 Epoch 并清空 `exposedToolIds`。压缩正文只存在该事件里，快照只保存新 Epoch、原点坐标与来源 Run；下一窗口按 Epoch 序号从已提交轨迹取回正文。正文无效、未缩减、容量或占用不可用时保持旧窗口并继续执行。提炼模型调用共享当前推进的中止信号；中止不记为提炼失败，也不提交摘要或推进 Epoch。提炼输入携带当前 Goal 的模型选择，提炼请求沿用所选 `reasoningEffort`（未配置时省略）与 `maxOutputTokens`，并经过同一请求预算准入与请求级期限；超时或失败沿用既有提炼失败语义，已进入适配器的提炼仍计入请求计数与耗时。

[提炼输入](../src/context-compaction.ts)按预算优先保留最近观察，长输出保留首尾，成功摘要不覆盖非空实际输出。提炼正文引用的事件必须在本轮来源或上一摘要中。已提交文件版本、测试及失败证据由[模型上下文](../../model-context/notes/overview.md)独立派生。历史证据不能直接证明工作区现状。

同一提炼边界还服务两种强制触发：适配器从结构化状态或供应商错误代码识别出“请求超出上下文窗口”时，Runtime 忽略占用阈值整理一轮（`context_window_recovery`），成功后只重试一次同一逻辑请求，保留阶段与执行单元身份，不重放已结算 Action；提炼调用与后续重试都先经过 Runtime 预算准入并计入请求消耗。重试再次被明确拒绝为超窗时以 `CONTEXT_WINDOW_EXCEEDED` 结束 Run，整理无法推进时以 `CONTEXT_WINDOW_RECOVERY_FAILED` 结束，其他请求错误仍走既有处理路径。用户触发的 `command_compaction` 依赖同一候选选择、有效性与提交规则。

历史查询的结果形状与资源边界由[检索包](../../context-retrieval/notes/overview.md#目录与来源回读)统一校验；Runtime 另核验来源归属和提交水位。直接展开事件仅返回同一 Goal 已结算、可见的顶层 read_file 文本，不返回受保护路径、私钥正文、诊断、审批输入、Shell 或 PTC 内部结果。整理窗口不删除已留存观察；重启时从已提交的查询和结果恢复，不重复运行原工具或查询。Lookup 不证明当前外部状态，也不能代替原始证据。


模型工作导航按每个 `(goalId, runId)` 自己的 `committedThroughSequence` 读取历史阶段与 Context Notes：当前 Run 和归档 Run 的水位互不替代，事实追加后保存失败留下的接受记录或 note 修订不进入投影，Snapshot 已保存但 marker 缺失也不会降低其可见水位。导航读取遇到 I/O、协议错误，或启用 Trajectory 的 Run 声明非零水位却缺少该提交边界时，Runtime 返回保留 Goal/Run 身份和原错误的 `RunNavigationRecoveryError`，并停止本次依赖该导航的模型推进；确实无历史的零水位结果仍为空。实时推进维护同一投影的增量，冷恢复从各 Run 的已提交事实重建，两者对已接受阶段和有效 note 版本保持一致。

`pendingInteraction` 保存问卷的完整请求与关联 ID；恢复时必须验证 Goal、Run、request ID 与等待状态一致。`pendingAction` 按 Tool 的 replay policy 分为安全重放或 `outcome_unknown` 人工确认，并在 Action 获批后记录授权期限与可选 Grant ID。暂存时记录的 `executionUnitId` 在批准恢复后继续用于 Tool 生命周期事件，使 Decision、审批、执行与 Observation 保持在同一执行单元。`safe` Tool 只有显式抛出 `TransientToolExecutionFailure` 才会在同一 Action 内自动重试；每次调用前先提交 `attemptsStarted` 和 Trajectory 事实，最多三次且不增加 Step。普通异常按稳定错误失败，`retryable` Observation 仍作为已知业务结果提交，不单独触发重放。`manual` Tool 异常将该 Action 保存为 `outcome_unknown` 并进入等待，后续只能由用户对原 Action 作出单次恢复选择。Goal/workspace Sandbox Grant（边界豁免）先以来源 `(goalId, runId, actionId)` 写为 pending，再提交批准事实和 Snapshot，之后才激活并调度；暂存、批准和激活以决定身份、最终输入与完整能力范围绑定，保存结果不明时仅按最新 Snapshot 恢复批准所引用的 Grant。`advance` 在 Gate 内读取当前批准后才可激活 pending Grant，Interrupt 已受理时不激活；Grant 撤销和当前 Run 的审计提交也在同一 Gate 串行。pending Grant 从不放行新 Action；撤销立即影响后续查询。`pendingThink` 保存当前未完成 Step 的 Think 输出恢复指针；`pendingModelRepair` 保存 Decide/Think 阶段输入边界、已开始尝试次数及最新尝试和反馈事件身份。模型阶段纠错先追加 Trajectory 事实再提交 Snapshot，恢复只读取已提交反馈，并校验 Goal、Run、执行单元、Step、阶段和输入摘要；Think 恢复还校验原请求目标。每条阶段纠错链最多尝试三次（含首次），协议错误在同一 Decide 预算内纠错，崩溃中的已记次数不会重复使用。已落盘模型正文是正式过程消息，身份或输入失配会 fail-closed。当前开发期协议不迁移旧字段；Storage 对旧阶段和旧事件显式拒绝。

`execute_program` 的子调用先经过 Profile、Goal 冻结授权、Run 可见性与只读限制检查。Runner 只在准备程序传来的参数时，按[本地输入 Schema](../../contract-binding/notes/overview.md#模型投影) 将可选非空属性的 `null` 占位视为省略。例如 `cursor: null` 表示未传游标，`cursor: ""` 仍由文件工具拒绝。权限判断、审批、暂存和回放比较都使用 `prepare` 返回的规范输入。审批修订和已保存的 Action 不做占位转换。

`pendingProgram` 保存父 Action、代码和 worker 身份、固定计算输入、已提交子调用位置与结果字节数。程序开始检查点同时保存父程序状态和消费批次队首后的剩余 `pendingActionBatch`，因此恢复时程序身份、子调用位置与剩余 Action 顺序来自同一 Snapshot；审批等待检查点已经消费当前批次项，批准启动不会二次推进游标。子调用事实以 `programId/callIndex` 标记并留在 Trajectory 审计账本；原生模型历史、Hot/Warm 与检索索引跳过这些内部事实。每秒活动预算在 worker 运行前追加并同步持久化 `program_time_reserved`，恢复时连未提交 tail 中的预留也计入 120 秒总额；审批和关闭期间不继续预留。审批或宿主关闭后重新运行同一代码，只重放 Snapshot 边界内匹配的结果；未提交的写入结果不得视为完成，已经开始而结果未知的非只读调用必须人工确认，即使该 Tool 声明 safe。`pendingStop` 重执行始终从最终获批 Action 重新准备参数并解析沙箱计划；再次触发资源限制时保留原停止原因，刷新当前恢复身份。取消或资源失败遇到未结算写入时先保存 `pendingStop`，处理未知结果后再结算原停止原因。拒绝未知结果重试时按标准 PTC 信封计入修订元数据的字节，重启回放按该子调用最后提交的批准决定选择 revision，较早孤立修订不能覆盖后续原样批准。恢复时若程序身份或 Trajectory 不满足回放契约，Runner 将仍在执行的 Run 明确结算为 `failed`；真实宿主关闭或中断仍保留可恢复状态。程序本身不提供外部副作用的 exactly-once 保证。

## 多维执行预算

[执行预算模型](../src/execution-budget.ts) 是 Runtime 的原生执行能力。`GoalDefinition.executionPolicy` 冻结 `maxSteps`、可选的 `maxModelRequests` 和 `timeoutMs`（正整数）；Host 在创建 Goal 时配置，Step 配置 `0` 与省略请求／时间维度都不限制。当前 Run 在 `RunState.executionBudgetUsage` 持久化已消耗的 `modelRequests` 与 `elapsedMs`；配置请求或时间预算时，每次恢复继续使用已有消耗，不清零额度。预算快照不持久化，由 `deriveExecutionBudgetSnapshot` 按策略与用量即时派生剩余量、已用比例、最近三次请求平均耗时、预计可用请求数及 `prioritizeVerification`。

模型请求在进入适配器前通过 `ModelRequestMeter.admit()` 或请求级入口 `admitRequest()` 检查准入并提交 Snapshot 记账，`modelRequests` 包含失败、截断、超时与自动重试；`recordDuration` 记录每次实际请求的成功、失败、超时或取消耗时，仅保留最近三次样本。策略未限制请求或时间时不增加持久化字段与每请求记账。上下文提炼调用使用同一准入与耗时统计：普通提炼需剩余一次，超窗恢复的提炼与重发需剩余两次。请求耗尽时在发送前停止，终止 Run 并写入 `max_model_requests_exceeded`；最后一次已接受请求产生的合法工具批次仍可在 Step 与时间允许时执行完。Step 耗尽继续使用领域 Step 语义并以 `max_steps_exceeded` 结束。

[请求级生成预算](../src/generation-budget.ts) 从同一策略、用量快照、最近请求耗时、已提交进展缺口、连续失败／截断历史与提供方能力派生单次请求分配：配置时间上限时固定保留收尾窗口（`GENERATION_FINALIZATION_RESERVE_RATIO`），已知仍有待验证条件、请求检查或交付物或验证失败／陈旧时追加验证保留（`GENERATION_VERIFICATION_RESERVE_RATIO`），最近存在失败历史时为正常请求保留恢复请求数与时间（`GENERATION_RECOVERY_RESERVE_RATIO`），恢复请求本身可动用该恢复容量。未配置时间上限时时间字段与时间保留保持缺省，进展或失败历史未知时不伪造零值；`outputCapacity` 仅作只读建议，不修改请求的推理档位或输出上限。`availableGenerationTimeMs` 是扣除适用保留后的可用生成时间；Runner 在发送任何 Decide、Think、截断／暂时故障重试与上下文提炼前按同一分配拒绝不可负担的请求，且不增加请求计数、不调用适配器、不发出请求生命周期事件：时间低于保留或无法容纳最近代表请求（无样本的首个请求只要扣除保留后仍有可用时间即可准入）时以 `time_limit_exceeded` 收敛，请求不足以覆盖保留或最少请求数时以 `max_model_requests_exceeded` 收敛。实际请求通过 `withModelRequestDeadline` 获得仅约束该次调用的独立期限控制；期限到达只中止当次调用并抛出 `ModelRequestDeadlineError`，由 Runner 记为 `ModelRequestFailed` 的 `timeout` 类失败并保留未知用量，耗时仍记入预算样本与用量；只有预算仍可负担时才继续既有暂时故障重试，挂起请求不会循环六次。父控制信号的用户取消、中断或总预算中止优先，仍按既有取消与 `time_limit_exceeded` 语义结算。

时间预算按单调时钟累计 Runtime 活跃执行时间：`runUntilBlocked` 的活动会话记录会话内耗时并写入 Snapshot，等待外部输入或审批期间不计入；恢复时按已保存 `elapsedMs` 仅剩差值。超时中止当前模型或工具调用，不再继续下一动作，并以 `time_limit_exceeded` 结算 failed。三种预算终止原因都写入 Run 终态与 `run_failed` 轨迹事实，不增加 Step；排队消息按既有终态规则暂停。Headless 仍保留覆盖初始化与整个进程的外部墙钟兜底计时器，并把 CLI 的 Step、请求与时间上限写入 Goal 定义；它不再自行计算预算或包装适配器执行请求上限。Decide 每次组装由 Runtime 传入同一预算快照，Think 不发送预算字段；完成检查继续使用 Runtime 进展与同一纠错、请求、Step 和时间限制。

## 关键错误边界

- Agent 解析/输出契约与 Runner 的决策、Tool 选择/输入、Evidence 校验会生成类型化 `RuntimeFeedback`，只包含有界路径和安全提示，不包含原始模型输出；错误在 Action 副作用前被发现。Runner 提交反馈后在原阶段重试，单条纠错链最多三次阶段尝试（含首次）；失败耗尽后以稳定错误结束 Run。
- `model_repair_attempt_started` 也用于首次阶段请求。仅当已提交协议反馈匹配同一阶段的上一次尝试时，事件才带 `outputRetry`（反馈事件 ID 和有界原因码）。续写和中断恢复可能分别复用或增加序号，不据此推断再次纠错。
- Tool 未授权、未注册、输入不合法或 Policy 拒绝时，不调用 Tool，并追加相应稳定结果。工作区权限档位拒绝越界 Action 时也不调用 Tool、不终结 Run：Runner 提交 `TOOL_NOT_AUTHORIZED` 失败 Observation 后让模型继续决策。
- Snapshot、Trajectory 或协议校验失败时，不继续模型/Tool 调用；保存失败保留最近已成功快照。
- 模型调用的限流、暂时性服务、连接与超时故障由 Runner 在同一阶段内最多调用六次（首次调用加五次自动重试）；每次类型化暂时失败先以 `model_request_retry_recorded` 提交到 Trajectory，再退避或结束。Runtime 在实际模型请求退避前检查统一预算快照的请求与时间余量；额度已经用完就以预算终止原因结束且不开始等待。退避响应中止信号。鉴权、配置、协议、存储和未知错误不重试；耗尽时稳定原因写入 Run 终态，正文只含最后一次暂时故障的可读原因与脱敏细节，逐次尝试由事件保留。适配边界确认的 `ModelRequestFailure` 直接以 `MODEL_REQUEST_FAILED` 结束，不进入协议纠错或暂时故障重试。
- 以 `MODEL_REQUEST_FAILED` 终结且没有待结算 Action 的 Run 可经 `retry` 会话输入手动重试：`GoalCoordinator.retryModelStage` 在 Goal mutation Gate 内把 Run 从 `failed` 恢复为 `running`、清除失败原因与终结报告，并在同一次 Snapshot 提交中写入 `applied` 输入账本记录与 `run_retry_requested` 事实。重试沿用原 Run 身份、Step 计数与已提交的 Tool 结果，不重放已结算 Action，也不创建后继 Run；提交与重新派发分离，宿主按自己的队列状态把该 Goal 交回执行所有者继续原 Run。
- 每次 Decide 与 Think 模型请求始终使用当前 Run `modelSelection` 中选择的推理档位；省略时由连接采用供应商默认值。连接只接受其 `reasoningEfforts` 已声明的档位，不支持的值在联网前明确拒绝；截断反馈与工具执行结果不改变所选档位。
- Decide 或 Think 输出明确到达长度上限时，阶段反馈携带中性截断问题码（工具参数、可见正文、仅推理或未知）与对应有界约束，隔离该调用的未完成过程正文与工具调用，已提交结果保持不变。工具参数截断要求一个更小的本地动作；推理截断要求最小完整动作且不改变模型或推理档位；可见正文截断在无显式续写能力时丢弃部分正文；未知截断只重试一次，重复未知条件直接停止。同一已知阶段第二次仍因长度截断时追加最小完整动作约束，第三次截断、策略无法改变、取消或额度不足时结束。每次纠错只发一次请求，不叠加网络重试或窗口整理；每次请求仍沿用用户选择的推理档位与 `maxOutputTokens` 硬上限。
- 阶段化模型阶段的错误按类别结算，不把 Run 留在 `running`：类型化反馈回到原阶段纠错，模型请求失败写入 `MODEL_REQUEST_FAILED`；已提交 Trajectory 无法形成分层上下文来源时写入 `CONTEXT_ASSEMBLY_FAILED`，因为重新请求同一阶段不会改变该结果；其余无法归类的阶段错误写入 `INVALID_AGENT_DECISION`。已提交的 `pendingThink` 与 `pendingModelRepair` 只是仍在运行 Step 的恢复指针，不抑制结算；中止在结算前传播，保留它们供调用方继续。
- Tool 只有显式的类型化暂时故障、`safe` 重放声明及仍有效的同一 Action 批准同时成立时才重试；尝试次数先写入 Snapshot，最多三次。`manual` 的不确定结果进入人工等待，`retryable` Observation 不触发系统重放。
- Context Lookup 只允许历史 Conversation、执行事实或决策理由；结果保留来源 Run 边界，旧 Run 的命中不能成为当前 Run 的完成 Evidence；当前环境必须重新调用 Tool。恢复时按当前 `lastStep` 的 lookupId，从 Snapshot 提交边界内查找对应结果，不受其后的阶段尝试事实影响。

## 当前限制

Runtime 当前只保存每个 Goal 的最新完整 Snapshot，不提供历史快照查询、跨进程租约或 Outbox 双写。终态终结报告持久化在 Run 与归档记录中，并投影为 Decide Working Context 的临时提前收尾事实/恢复简报（不持久化）与单任务 Headless 摘要的交付状态及紧凑终结报告；浏览器 HTTP 契约保持现有验证投影，尚未扩展终结报告或交付状态。Coordinator 实例内的 continue 闸门只保证单进程同一 Goal 串行；Web Server 与 Benchmark Composition Root 分别注入 Store、Trajectory、Tool、Agent 和 LLM 适配器。Headless Root 仍以单次 Run 返回，后续 Run 必须由持久化 Goal 的显式 continue 触发。

模型选择随快照保存当前 Run 的显式推理档位。续接提交新 Run 时应用本次输入的档位，省略时使用供应商默认值；同一 Run 的所有模型请求沿用该选择。

原生模型响应由共享 checkpoint 提交器与接受的阶段结果保存为 `model_response_received`，包含调用身份、Conversation 位置、产出形态（正文回答或工具调用）与供应商必要续接字段；响应不进入 Goal Conversation。OpenAI-compatible 常规 Goal 的消息以 `ModelAssistantMessage.blocks` 作为正文、reasoning 和工具调用的唯一权威；OpenAI 官方与 Gemini 保持现有消息投影。只有 Snapshot 边界内、同一 `provider + endpoint + model + protocol` 身份且具有对应领域结算的响应可回放，审批、Tool replay policy 和 pending Action 仍由现有 Runtime 流程控制。响应已提交而领域决策尚未提交时，恢复后的实际决策只关联其前最近一次 Decide 响应；旧响应不能绑定新 Action。Section frame 的原生身份标记用于结束模型切换前的续接段。Desktop 等待点换模针对无待决问答、Action 或恢复决定的 `blocked` Run，提交携带读取到的 `commitRevision`，Runtime 在同一 Goal mutation gate 内复核修订并保存。终态仍允许为下一 Run 预选，已有中断时须先结算；终态预选不需要等待点修订。

## 跨模块不变量

- Goal workflow 只有 `executing`；Run 状态只记录执行事实，GoalPlan 独立于 Run。
- 每个 Run 直接执行当前用户请求；业务 Tool 仍经过 Profile、Tool Policy、审批和沙箱检查，GoalPlan 状态不授予 Tool 权限。
- Runtime 独占状态转换、持久化、Tool 授权和 Evidence 校验；Agent 不保存 Goal，也不决定 Runtime ID、Step、Epoch 或审批状态。
- `goalId` 定位 Session，`runId` 标识执行实例；恢复时二者必须同时匹配。
- 模型调用指标是独立的投影事实；查询时从 Goal 快照、JSONL 调用记录和覆盖标记重新计算，不成为 Runtime 恢复输入。
- 通用 HTTP 宿主只负责 Hono 子路由挂载和回环监听生命周期；Goal Server 显式装配并启动浏览器和指标路由，关闭后拒绝新的 Web 写请求。
- 后续 Run 只由用户新输入创建。
- GoalPlan Todo 不绑定 Run；同一 Run 可以顺序推进多个 Todo，旧 Run 或未提交 Observation 不能完成 Todo。
- 跨 Run 历史必须携带完整 `(goalId, runId)` 来源；旧 Run 的 Lookup 结果不能成为当前 Run 的完成 Evidence。
- `pendingInteraction` 与 `pendingAction` 的等待点可持久化恢复；请求 ID、Goal/Run 身份和提交边界必须匹配。
- `pendingThink` 只指向当前 Step 最近已提交的 Think 输出；恢复校验模型输入与事件父链，不复用未提交或身份失配的输出。
- `pendingModelRepair` 指向当前 Step 的 Decide/Think 纠错尝试与反馈；每次调用和反馈先提交 Trajectory 与 Snapshot，恢复只消费已提交反馈且每条链最多三次调用。
- `pendingAction.attemptsStarted` 在每次 safe Tool 调用前持久化；只有类型化暂时故障可在同一已批准 Action 下重放，manual 结果未知则进入人工等待。
- 工具输入剥离未知字段产生的 `inputDiagnostic` 由 Runner（执行准备）与 Coordinator（审批参数预审）以 `tool_input_diagnostic` 写入诊断 Trace；记录契约身份、版本、脱敏路径与截断标记，写入失败不影响执行或审批。
- Working Memory 只从已提交 Trajectory 重建；原始事实账本不被 Compact 覆盖。
- Prompt Bundle 与三个当前协议由 Composition Root 一起冻结；未知版本、旧 Snapshot 和交叉协议组合 fail-closed。
- `contracts` 保持零出站依赖；依赖方向由 `npm run check:dependencies` 校验。
- 实例关闭只结算交付给 Runtime 的 Gate、控制器与注册资源；宿主进程退出、信号与借出对象由应用负责，关闭不产生 Goal 终态。

Memory proposal 在模型候选边界以 `memory_patch` 来源提供字段级反馈；证据诊断区分重复、缺失、越界与事件类别，持久化仍使用既有阶段反馈事件。诊断不携带模型事实值或文件正文。

所有携带模型 `memoryPatch` 的 Decide 候选在动作、等待和 Epoch 转换之前先做原子校验与无 I/O 试归约。试归约身份被丢弃，最终条目按阶段检查点之后的实际提交序号生成；提交器只调用 Runner 提供的纯归约回调，不裁决领域规则。非法参数、Memory Patch 证据与格式异常仍在原 Decide 三次预算内纠错。中间阶段接受保持 Run running，最终 complete 与答复、Run 终态和已接受的 Memory Patch 原子提交；恢复、配置、存储与生命周期失败不转换为模型修复。

阶段声明是可选的；中间阶段工具仅记录模型明确提交的工作组织信息，不审核其内容。

## 统一执行生命周期与监督

[执行生命周期](../src/execution-lifecycle.ts)定义 `BeforeModelRequest`、`ModelResponseStarted`、`ModelResponseProgress`、`AfterModelResponse`、`ModelRequestFailed`、`BeforeToolExecution`、`AfterToolExecution`、`AfterToolBatch`、`BeforeCompletion`、`BudgetPressure`、`BeforeTermination` 与 `OnResume`。事件由 Runner 以及经 `StepExecutionInput.modelLifecycle` 下传的窄模型响应端口发射，携带稳定 Goal/Run/Step 身份、单调序号与时间；载荷只含阶段、计数、耗时、结果分类和稳定错误码，不含模型正文、推理、工具参数、工具输出或原始异常消息。事件不持久化，也不改变既有模型调用次数或 Tool 授权。

[执行监督器](../src/execution-supervisor.ts)是 Runtime 内部协同组件，策略入口是[监督策略](../src/supervision-policy.ts)受限行为函数。策略只能返回 `Continue`、`Inform`、`Recommend`、`Recover`、`Finalize` 或 `Stop`，不指定文件、算法或工具参数。默认策略对普通执行与工具事件返回 `Continue`，保持既有模型请求与 Tool 次数；对暂时故障与上下文窗口重试返回 `Recover`，对输出截断按[生成恢复规划](../src/generation-policy.ts)返回 `Recover` 或 `Stop`。`Inform`/`Recommend` 将最新提示交给下一次实际 Decide 一次性消费，并在评估上下文提供 `requestBudget` 时一并保存该客观请求预算快照，不改写尝试状态；`Recover` 继续既有恢复路径；`Finalize` 在完成前沿用完成复核与终态提交；`Stop` 在预算限制确已达到或请求预算拒绝映射到时间／请求预算原因时复用预算终止路径，`output_truncation` 与其他停止复用既有执行错误终态路径，不新增持久化终止码。`BeforeModelRequest`、`BudgetPressure`、`ModelRequestFailed` 的评估可见派生的 `requestBudget`（可用生成时间、保留、恢复容量、只读输出容量建议与准入）；默认策略在准入拒绝时对请求前事件返回 `Recommend`，对暂时故障、超时或上下文窗口重试仅在可负担时返回 `Recover`，对输出截断按真实请求预算可用性规划 `Recover` 或 `Stop`，普通执行仍返回 `Continue`。传输重试复用请求，截断重试将已采纳的 `recoveryAction` 保存到纠错反馈，恢复后按相同范围重组请求。`AfterToolExecution`、`AfterToolBatch`、`BeforeModelRequest`、`BudgetPressure` 与 `BeforeCompletion` 可见已提交进展的 `assessment`／`risk`；默认策略仅在风险评估达到多信号或明确失败阈值时返回非持久化 `Inform`／`Recommend`（稳定提示主题由信号映射），不改变普通任务的 Continue 行为、预算准入分支或终态路径。监督器不调用模型或业务工具，也不保存第二份 Goal/Snapshot 状态。

[进展评估](../src/progress-assessment.ts)与风险派生是纯函数模块；`executionProgress` 保持只含基础进展字段，`decisionProgress` 在同一提交边界补充 `assessment`、验证证据有界计数摘要 `evidenceSummary`（状态/证明类型计数）与内存中的验收条件账本投影 `acceptance`，Runner 再结合预算事实附加 `risk`。监督上下文摘要携带验收条件数、必需缺口数与证据时效计数；`readGoalVerification` 返回的内部账本与验证证据不进入浏览器 wire 或 Snapshot。Runner 在工具提交后合并已提交事件重建评估、在完成前刷新进展并重用于复核、在预算压力与 `OnResume` 时从已提交边界重建，供批次监督、恢复与下一步 Decide 共用；普通更新不产生额外模型调用或轨迹写入。

[生成恢复规划](../src/generation-policy.ts)是纯函数模块，统一终止分类（`complete`、四种截断、`context_overflow`、`request_failed` 与 `cancelled`）、每请求生成状态、已完成请求速度摘要、截断动作与请求失败可重放性。监督器从生命周期事件归约当前请求的瞬时状态与有界历史（当前与历史上限 16 项），记录请求开始、首个响应事件、首个有效输出、推理/可见正文/工具参数阶段窗口、响应耗时、供应商实报输出 Token（缺失标记为未知）、输出分类与终止分类，并通过 `SupervisionContext.generation` 提供给策略；状态只含时间与计数，不含正文、推理或参数。恢复时监督器清空这些临时事实，不从持久化数据重建计时；非流式响应只有总请求与响应时长，阶段时长保持缺省。

截断恢复动作按已确认输出类型区分：推理截断缩减范围并升级为最小完整动作；工具参数截断要求更小的本地原子动作或拆分写入；可见正文截断仅在供应商显式支持续写时选择续写，否则丢弃部分正文并使用最小完整动作；未知截断只允许一次保守重试，重复未知条件立即停止。动作规划同时检查上一失败类型、策略是否实际改变与剩余请求/时间预算接缝；相同已知类型在既有三次上限内升级约束，达到上限、无法改变策略或预算不可用时复用既有停止路径，不循环相同条件。请求失败按输出观察与已提交动作分类为安全重放、先清理部分输出再重放或不可重放；流式正文在暂时网络失败重试前清理同调用未完成的过程消息。恢复始终使用当前 Run 选择的推理档位与 `maxOutputTokens` 上限，不降档、不切换模型、不关闭推理，也不执行或暂存截断的工具参数。

策略评估前检查中止信号；异步策略返回后若信号已中止、Interrupt 待处理、Steer 待应用或最新 Snapshot 已变化，非 `Continue` 决定被丢弃并分别继续既有中止、中断结算或 Steer 重采样路径，取消不会转成监督 Stop 或普通失败。恢复时 `OnResume` 从已提交 Snapshot 与 Trajectory 重建临时监督状态（含未结算的多调用工具批次）；恢复不重新暂存或重复已提交动作。多调用批次在全部动作结算后只产生一次 `AfterToolBatch` 评估，不额外请求模型。

## 批次调度与失败预算

Decide 返回值可以是 `decision`、`request_think`、`assistant_message` 或 `batch`。Runner 对 `batch` 的处理：队首走既有单决策校验与暂存路径，其余按模型返回顺序写入 `Run.pendingActionBatch.remaining`（仅业务 Action）。队首结果提交后，Runner 直接把队列中下一条作为本次 Decide 结果继续，不重新请求模型，因此多个 Action 在一次模型往返内按顺序结算。队首是 `execute_program` 时，程序开始检查点与消费队首共用同一次提交：新批次写入剩余项，既有批次切片，末项消费后清除游标；父级审批等待检查点已经消费当前项，批准启动只接手已暂存的程序。

[工具调度器](../src/tool-dispatcher.ts)只在已提交批次内预读。显式声明并发能力且安全可重放的非流式只读工具最多四个一组，逐项预检授权，遇审批、写入或额外权限即停止扩展。结果按原顺序逐项结算，各计一次 Step。交付前重新授权并核对工具、参数与沙箱计划。预读结果仅在此次循环内有效，取消或恢复时丢弃未结算读取。轨迹记录每个动作的正式调度与结算，预读重叠耗时不能用各项时长相加推算。

**恢复点** = `pendingAction`（队首）+ `pendingActionBatch.remaining`（其余）。指针与该 Action 在同一次提交写入，避免"Action 已暂存但队列未推进"导致恢复后重放。程序开始失败时不启动 worker，已保存时以同一检查点的程序身份、子调用位置和剩余批次恢复。已产生 `action_staged` 的 `actionId` 再次出现时按不可重放拒绝并要求模型改用新 Action。

失败预算分两类、各自含首次最多三次、互不占用：`attemptsStarted` 覆盖契约、Tool 选择、Tool 输入与证据类失败；`continuationsStarted` 覆盖零调用正文与无可用结果。`latestFailureClass` 决定下一次调用计入哪个预算，有效 `request_think` 结束当前链时两者一并归零。普通执行的无工具正文可直接结束。仅须继续执行的过程正文按不推进类预算继续；预算用尽时保留每次原因与该次正文并明确失败。

work Trigger payload 中的 material 只承载原始文本，不配置 GoalDefinition 的 Profile、Prompt Bundle 版本、Memory/Model Context/检索协议或执行策略。Worker Runtime 使用自身配置构造 Goal；Supervisor 再将来源 Trigger ID 与冻结的工作区、工具暴露范围写入 Goal 定义。资源边界不随 Goal 冻结，而由 workspace 级权限档位在执行期决定，越界进入裁决。


## Spec Writing Run

`RunState.purpose === "spec"` 是只存在于 Spec Run 的写作目的，随 Snapshot 持久化并跨重启保留。

- Spec Run 只向模型暴露 Profile 已授权且声明 `isReadOnly` 的业务工具；系统工具限定为失败、历史查询、工具发现、问答、草案提交以及必要的上下文检查点与 Think。普通 Run 不能提交草案。
- 模型通过 `system_submit_spec` 提交完整正文。Runtime 先用宿主注入的计划规则校验器校验；正文问题作为 Decide 反馈返回，依赖不可用或持久化冲突以明确执行错误结束。
- 正文与摘要先写入 `pendingSpecSubmission`，再以不覆盖方式发布到当前 Run 的 `spec.md`；成功后在同一次终态提交写入完成状态、产物引用与 Runtime 最终答复，失败不产生已提交引用。
- 重启后按记录身份和摘要重放发布，不再次调用模型；取消与终态提交竞争时沿用 Goal 提交门禁，未提交文件不会进入可查看列表。

# Goal Runtime语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 执行游标 | 将当前 Run 的已提交位置交给独立内核；持久化与授权仍归宿主，不新增状态副本。 | [Runtime](../README.md) | [宿主适配器](../src/agent-loop.ts) |
| 跨步截断恢复 | 从提交边界重建未解除的截断，按目标与进展调整下一次动作范围。 | [Goal Runtime](../README.md) | [源码](../src/progress-assessment.ts) |
| 完成前复核 | 在余量足够时对缺失交付物、范围不明或未解决的必需条件按缺口摘要复核；项目建议、模型关联与通用不可验证条件不单独触发，允许模型报告未完成部分。 | [Runtime](../README.md) | [源码](../src/completion-review.ts) |
| 测试验收 | 按用户范围、已提交证据与工作区版本核实指定检查，并暴露有界验证证据与账本。 | [Runtime](../README.md) | [验证归约](../src/verification-report.ts) |
| 验收条件账本 | 从用户要求、已提交阶段与检查事实、验证证据、只读项目发现确定性重建 Goal 级条件；保留来源优先级、修订/取消历史、范围、交付物、证据链接、状态、时效与版本；不持久化，不增加模型调用。 | [Goal Runtime](../README.md) | [验收条件账本](../src/acceptance-ledger.ts)、[模块说明](./overview.md) |
| 验证证据 | 内容无关的 `VerificationEvidenceRecord`：证明类型、适配器、客观状态、稳定原因、有界范围/计数、Run/动作身份、印记、时效与来源；构建/测试/文件/指标/行为各自只证明自身范围，模型关联始终未验证。 | [Goal Runtime](../README.md) | [验证证据](../src/verification-evidence.ts)、[参考](./verification-evidence.md) |
| 结构化验证报告 | `lazygoal-verification@1` 显式 JSON 协议：有界的 test/build/artifact/behavior/metric 检查与计数/指标/作用域校验；拒绝未知版本、未知字段、非有限数值、越界、畸形或计数不一致报告；只能由已提交非文件写入工具产出的报告产物进入证据。 | [Goal Runtime](../README.md) | [验证证据](../src/verification-evidence.ts)、[参考](./verification-evidence.md) |
| 证据时效 | 精确工作区印记保持当前；后续生成/临时变化不使证据过期；未知依赖范围遇后续源变更保守过期；明确声明范围与变更不相交或目标文件摘要/存在核验可保持当前；缺失历史、根不可用、过期证据保持可见但不能通过条件。 | [Goal Runtime](../README.md) | [验证证据](../src/verification-evidence.ts)、[账本](../src/acceptance-ledger.ts) |
| 项目验收发现 | 在已授权工作区根内只读解析有界 `package.json` 脚本名与 `tsconfig.json` 存在性；根不可用或链接时失败关闭，不执行脚本、不暴露正文、不授予授权。候选始终为建议未验证，不触发完成前复核或风险判断。 | [Goal Runtime](../README.md) | [项目验收发现](../src/project-acceptance.ts)、[Sandbox 句柄校验](../../sandbox/src/verified-workspace-entry.ts) |
| 模型证据关联 | 模型在阶段接受或完成决定中提交的证据序号只形成 `source: "model"` 建议链接与未验证 `model_association` 记录；条件状态仍由确定性命令、结构化报告、文件、指标或行为证据与当前时效决定。 | [Goal Runtime](../README.md) | [验收条件账本](../src/acceptance-ledger.ts)、[验证证据](../src/verification-evidence.ts) |
| 提炼中止 | 提炼调用响应当前推进的中止信号；中止不写摘要、不推进 Epoch，也不按提炼失败处理。 | [Runtime](../README.md) | [提炼端口](../src/context-compaction.ts) |
| Run 文本附件 | 创建 Goal 或直接续聊时，附件快照跟随本次用户消息，不并入 Goal 意图。 | [Goal Runtime](../README.md) | [源码](../src/goal-message.ts) |
| Run 推理档位 | 当前 Run 的档位随快照恢复，新 Run 使用本次续接输入的档位；同一 Run 的所有模型请求沿用该档位或供应商默认值。 | [Goal Runtime](../README.md) | [源码](../src/goal-coordinator.ts) |
| Goal | 可恢复的会话聚合。 | [Goal Runtime](../README.md) | [模块说明](./overview.md) |
| Context Lookup | 同一 Goal 内的有界历史查询；来源展开只访问已提交且可展开的内容，不重新执行工具。 | [Goal Runtime](../README.md) | [查询与提交](../src/context-retrieval.ts) |
| Work Trigger material | `work.submitted` 的 `material` 只承载原始文本；Goal 配置与工具集由 Worker Runtime 和 Supervisor 分别提供，权限档位属于 workspace 且不从 Trigger payload 注入。 | [Goal Runtime](../README.md) | [Trigger 契约](../src/trigger.ts)、[Goal 定义](../src/domain.ts)、[Worker Goal 构造](../../../apps/goal-server/src/runtime/worker-process.ts) |
| Goal 目录扫描 | 正式快照目录的摘要边界：历史扫描返回可解码摘要与不可解码快照数量，可恢复扫描保持损坏即拒绝。 | [Goal Runtime](../README.md) | [Goal Store 端口](../src/goal-store.ts) |
| Agent Loop | 按已提交状态选择恢复或新决策，遇到阻塞或终态交还控制。 | [Goal Runtime](../README.md) | [执行循环](../src/agent-loop.ts) |
| 执行生命周期事件 | 12 类内容无关事件覆盖模型请求/响应/进度/失败、工具执行/批次、完成前、预算压力、终止前与恢复；完成进度可带实报 `outputTokens`，失败可带调用身份、输出分类与实报用量；带单调序号与时间但不持久化。 | [Goal Runtime](../README.md) | [生命周期契约](../src/execution-lifecycle.ts)、[模块说明](./overview.md) |
| 执行监督决定 | 下一次模型决策消费最新瞬时建议，批内动作不消耗。只允许 Continue／Inform／Recommend／Recover／Finalize／Stop；策略不指定文件或算法，Runner 映射到既有恢复、完成复核与终态路径；默认策略对普通任务保持 Continue，对暂时故障、超窗重试与可继续截断返回 Recover，对不可继续截断返回 Stop；当进展风险评估达到多信号或明确失败阈值时对工具批次、请求前、预算压力与完成前事件返回非持久化 Inform／Recommend，不终止 Run。 | [Goal Runtime](../README.md) | [监督器](../src/execution-supervisor.ts)、[监督策略](../src/supervision-policy.ts) |
| 生成状态 | 单次模型请求的瞬时内容无关计时、阶段窗口、输出 Token、输出分类与终止分类；恢复时清空，不重建计时。 | [Goal Runtime](../README.md) | [生成恢复规划](../src/generation-policy.ts)、[监督器](../src/execution-supervisor.ts) |
| 生成终止分类 | 统一区分完成、推理/工具参数/可见正文/未知截断、上下文超窗、请求失败与取消。 | [Goal Runtime](../README.md) | [生成恢复规划](../src/generation-policy.ts) |
| 截断恢复规划 | 按截断类型选择范围缩减、更小原子动作、最小完整动作、显式能力续写、丢弃部分正文或停止；检查重复条件、策略变化与预算接缝，不改变推理档位或输出上限。 | [Goal Runtime](../README.md) | [生成恢复规划](../src/generation-policy.ts)、[执行器](../src/runner.ts) |
| 生成速度摘要 | 仅从已完成且供应商实报输出 Token、总生成时长已知的请求汇总平均与最近 Token/秒；缺失保持缺省。 | [Goal Runtime](../README.md) | [生成恢复规划](../src/generation-policy.ts)、[监督器](../src/execution-supervisor.ts) |
| 请求失败可重放性 | 仅请求失败可分类：无输出为安全重放，已有输出或部分已提交正文先清理再重放，取消、超窗、截断或已提交工具动作不可重放。 | [Goal Runtime](../README.md) | [生成恢复规划](../src/generation-policy.ts) |
| 监督恢复状态 | OnResume 从已提交 Snapshot 与 Trajectory 重建未结算批次；中止、Interrupt 或 Steer 优先并丢弃失效决定，不重放已提交动作。 | [Goal Runtime](../README.md) | [监督恢复](../src/execution-supervisor.ts)、[执行循环](../src/runner.ts) |
| 批次监督评估 | 校验拒绝也单独结算，队列项不占用模型纠错次数。多调用工具批次全部动作结算后只产生一次 AfterToolBatch 评估，不增加模型请求。 | [Goal Runtime](../README.md) | [批次调度](../src/runner.ts)、[监督策略](../src/supervision-policy.ts) |
| 模型生命周期端口 | StepExecutionInput.modelLifecycle 只报告模型响应开始与内容无关进度（完成时含可选实报 `outputTokens`），供统一生命周期与生成状态观察，不携带正文或工具参数。 | [Goal Runtime](../README.md) | [生命周期端口](../src/execution-lifecycle.ts)、[执行器输入](../src/step-executor.ts) |
| Run | Goal 内的一次执行边界。 | [Goal Runtime](../README.md) | [模块说明](./overview.md) |
| Run 结束状态 | `RunEndStatus` 表示当前 Run 已结束；`waiting` 仍可恢复。 | [Goal Runtime](../README.md) | [Run 领域契约](../src/domain.ts) |
| Run 终结报告 | 每个终态路径在同一 Snapshot 提交中保存有界、内容无关的 `RunFinalization`：规范化终止原因、交付状态、交付物、证据引用、未满足必需条件、最近失败与恢复提示；等待不生成。 | [Goal Runtime](../README.md) | [终结推导](../src/run-finalization.ts)、[领域契约](../src/domain.ts)、[模块说明](./overview.md) |
| 交付状态 | `verified`／`partially_verified`／`unverified`／`partial`／`unknown` 只由已提交交付物、验收条件与当前有效客观证据派生；模型自述、模型关联、仅编译通过及过期或未验证必需条件不会升级；失败或取消存在已提交工作／证据时为 `partial`。 | [Goal Runtime](../README.md) | [终结推导](../src/run-finalization.ts)、[模块说明](./overview.md) |
| 提前收尾提示 | 预算/资源压力存在时由当前进展、预算快照与请求级分配派生有界 `FinalizationGuidance` 并投影为 Decide 的 `execution.finalization`：固定 `verify_and_preserve` 优先提示、可选剩余时间与预计请求数、交付物与验证缺口有界摘要（至多 4 条路径/标签）；压力不存在或预算未知时省略，不补造未知事实，不强制停止或改变预算、推理档位、输出上限与调用次数。 | [Goal Runtime](../README.md) | [提前收尾推导](../src/finalization-guidance.ts)、[模块说明](./overview.md#提前收尾与恢复简报) |
| 恢复简报 | 只从 `completedRuns` 最新携带 `finalization` 的归档 Run 派生有界 `ResumeBriefing` 并投影为 Decide 的 `execution.resume`：先前交付状态、终态/终止原因、交付物与未满足条件计数及至多 4 条路径/标签、最近失败与恢复提示；不读取当前 Run 的终结报告，重试清除后不复现，不持久化；当前 Run 预算与进展仍由当前策略重新派生。 | [Goal Runtime](../README.md) | [恢复简报推导](../src/finalization-guidance.ts)、[模块说明](./overview.md#提前收尾与恢复简报) |
| Goal 模型选择 | 常规模型选择接受安全等待或已结算终态。绑定修订的选择接受同一安全文本等待点，宿主可打开 `ask_user` 换模。 | [Goal Runtime](../README.md) | [模型选择协调器](../src/goal-model-selection-coordinator.ts) |
| 被放弃的问答尝试 | 已追加但从未随 Snapshot 提交的问答恢复与决定事实；两条事实共享尝试身份，水位越过时整体记入排除集合，已提交视图、模型恢复与 Working Memory 继续忽略。 | [Goal Runtime](../README.md) | [问答结算](../src/ask-user-settlement.ts)、[提交边界](../src/trajectory-checkpoint-committer.ts) |
| 原生模型响应轨迹 | 仅接受后提交，并按身份、产出形态与已结算事实回放；正文回答只回放该响应，工具调用回答连同结果回放；OpenAI-compatible 使用共享 blocks，其他 Provider 保留既有历史形状。 | [Goal Runtime](../README.md) | [轨迹契约](../src/trajectory.ts)、[原生历史](../../model-context/src/native-model-history.ts) |
| 正式消息身份 | 每条已保存消息有稳定 `messageId`、所属 `runId` 和持久化 `position`；同源提交重试复用身份与位置，不从正文推导。 | [Goal Runtime](../README.md) | [消息身份与来源](../src/goal-message.ts) |
| Run 内消息位置 | `afterSequence` 指消息所锚定的已提交事实；模型公开正文以同一次调用先行提交的响应或上下文帧锚定，其余消息以提交边界内最后一条已提交事实锚定，首事实前为 0。同锚点 `order` 按 Snapshot 顺序从 0 连续编号，同一 Run 内位置单调。 | [Goal Runtime](../README.md) | [统一提交边界](../src/trajectory-checkpoint-committer.ts) |
| 终态事实认领 | 终态提交按提交身份复用未提交 tail 中的同一事实并纳入边界；本次追加新终态事实时边界照常推进，读取视图只保留该 Run 最后一种终态类型，水位内被取代的旧终态事实不出现在已提交视图或 tail 中。 | [Goal Runtime](../README.md) | [统一提交边界](../src/trajectory-checkpoint-committer.ts)、[轨迹契约](../src/trajectory.ts) |
| 消息来源 | 描述消息为什么存在的判别式来源：基础输入、交互回复、模型正文块、被接受的完成候选、宿主执行或 Runtime 通知；参与提交重试核对与原生历史去重。 | [Goal Runtime](../README.md) | [消息身份与来源](../src/goal-message.ts) |
| 助手消息用途 | `process` 是模型公开过程正文，`answer` 是经证据引用校验后随 Run 终态提交的最终答复，`notice` 是等待、失败等 Runtime 通知。 | [Goal Runtime](../README.md) | [消息身份与来源](../src/goal-message.ts) |
| 同源幂等提交 | 同一来源重试返回已提交的原消息身份，不追加第二条；同一来源正文不一致时明确失败，不覆盖已提交正文。 | [Goal Runtime](../README.md) | [消息身份与来源](../src/goal-message.ts) |
| 会话输入受理 | 在短提交边界内保存一条带稳定身份的输入并返回收据；受理不等于应用。 | [Goal Runtime](../README.md) | [输入受理边界](../src/session-admission.ts) |
| 长期 Session | 稳定 Goal 句柄与只读状态投影；创建、连接与输入受理复用同一 Runtime 执行规则。创建身份是 Goal ID、首个 inputId 与规范化正文摘要；同身份重试返回原收据且不隐式推进。 | [Goal Runtime](../README.md) | [会话所有者](../src/session-manager.ts) |
| 单活动执行名额 | 一个实例同时只运行一个 Goal；推进受理在提交前取得名额，其他 Goal 的执行与输入返回 busy，不进入隐式调度队列。 | [Goal Runtime](../README.md) | [会话所有者](../src/session-manager.ts) |
| 后台执行任务 | 受理返回后由被追踪的后台 Promise 推进 Run；异常被观察并保留真实恢复状态。 | [Goal Runtime](../README.md) | [会话所有者](../src/session-manager.ts) |
| 输入账本 | Goal 内按受理序号保存的输入身份、种类、载荷摘要与 pending／applied／cleared 状态。 | [Goal Runtime](../README.md) | [输入契约](../src/session-input.ts) |
| 消息队列 | 尚未应用的普通消息 FIFO、队列修订与暂停原因。Desktop 的显式排队绑定当前 Run；追加、单条删除、清空和队列消息转 Steer 都在对应持久化边界推进修订。 | [Goal Runtime](../README.md) | [输入契约](../src/session-input.ts) |
| 队列暂停 | 失败终态与暂停在同一 Snapshot 提交，即使队列为空也保留暂停事实；用户 Interrupt 在受理 Snapshot 立即暂停；有积压时须显式继续，空队列上的新消息可解除暂停。 | [Goal Runtime](../README.md) | [终态队列提交](../src/runner.ts)、[会话调度与幂等补齐](../src/session-manager.ts) |
| 会话 Steer 受理 | 目标 running Run 的补充输入与 Run 内待应用记录、账本收据在同一提交生效；可通过队列修订绑定原子消费一条待处理消息，过期或错配时拒绝且不写收据。 | [Goal Runtime](../README.md) | [输入受理边界](../src/session-admission.ts)、[Runner](../src/runner.ts) |
| 交互回答受理 | 匹配当前等待身份的回答或 blocked 恢复把等待解除、真实用户消息与 applied 收据放在同一次 Snapshot 提交；后续推进由后台执行所有者完成，旧请求与错身份不解除等待也不写收据。 | [Goal Runtime](../README.md) | [GoalCoordinator](../src/goal-coordinator.ts)、[会话所有者](../src/session-manager.ts) |
| 会话推进交接 | 受理提交后把目标 Run 与执行身份交给后台执行者；同一 Goal 已有执行者时由它接手，关闭开始后不再接受新推进。 | [Goal Runtime](../README.md) | [会话所有者](../src/session-manager.ts) |
| 交互视图 | 由当前已提交等待派生的类型化请求：种类、Goal／Run 与请求身份、可用决定；不复制可变请求正文。 | [Goal Runtime](../README.md) | [交互视图](../src/interaction-view.ts) |
| 交互详情读取 | 按稳定引用返回当前等待的完整问题或 Action 输入；引用过期时拒绝且不推进等待。 | [Goal Runtime](../README.md) | [交互视图](../src/interaction-view.ts) |
| 交互处理器 | 会话边界按种类分派的宿主处理函数入口：单一自动所有者、按引用去重、Gate 外调用；基线一致同步完成前不启动宿主函数，派发读取在途时解除后也不再启动；故障、迟到结果、解除与关闭都不默认决定。 | [Goal Runtime](../README.md) | [交互处理器](../src/interaction-handlers.ts)、[会话所有者](../src/session-manager.ts) |
| 问答响应分支 | 逐题答案（可只含部分题目或为空）、整体回复与跳过三种互斥分支；整体回复保留用户原文，跳过提交未回答并要求继续的控制语义，未作答题目在下一轮模型输入中逐题标明，都不伪造选项。 | [Goal Runtime](../README.md) | [输入契约](../src/session-input.ts) |
| 显式恢复 | 匹配最新 Run 与提交修订的恢复命令唤醒执行所有者或已受理队首；已受理 Interrupt 可恢复取消结算，但不解除队列暂停或代答等待。 | [Goal Runtime](../README.md) | [会话所有者](../src/session-manager.ts) |
| 异步输入消费 | `consume` 逐条等待持久化受理；业务拒绝继续，基础设施失败停止来源，迟到项不受理；至多请求一次来源清理，清理故障按 Goal、阶段与原因单独诊断。 | [Goal Runtime](../README.md) | [会话所有者](../src/session-manager.ts) |
| 单消息封装 | 等待指定 Run 的等待或终态结果并返回可恢复身份；只释放自己的资源。 | [Goal Runtime](../README.md) | [会话所有者](../src/session-manager.ts) |
| 有界关闭 | 停止接受与订阅后按期限结算；未结算时保留类型化错误，不伪造取消。 | [Goal Runtime](../README.md) | [会话所有者](../src/session-manager.ts) |
| 会话输出订阅 | Goal 范围实时输出：先 `state_sync`，再输入结果与公开执行活动；不随 Run 结束关闭。同步按提交修订单调接纳，后继 Run 经一致快照确认后接管临时增量，迟到的前一 Run 增量被过滤而正式事实仍交付。 | [Goal Runtime](../README.md) | [会话流](../src/session-stream.ts) |
| 类型化会话输出 | 可辨识联合区分状态同步、输入结果、公开生成、正式消息、工具活动、交互、Run 状态与终态、流故障与提交边界；消费者不按任意 `kind` 猜测。 | [Goal Runtime](../README.md) | [会话输出分类器](../src/session-output.ts) |
| 提交边界元数据 | `commit_boundary` 携带本批次来源事件类型与可用的 Action／执行单元，供消费者声明实际失效范围。 | [Goal Runtime](../README.md) | [会话输出分类器](../src/session-output.ts) |
| 正文来源键 | 公开正文增量与已提交消息共用的来源判定：`model_text:<modelCallId>:<blockIndex>` 或 `stage_output:<executionUnitId>:<blockIndex>`；同文异源保持不同键。 | [Goal Runtime](../README.md) | [消息来源键](../src/goal-message.ts) |
| 正文增量位置 | 本次增量在未截断块正文中的 UTF-16 起始位置；公开投影截断不改变后续位置，消费者据此判断同一块内是否连续。 | [Goal Runtime](../README.md) | [会话输出分类器](../src/session-output.ts) |
| 正文来源作废 | Runtime 确认某个正文来源不会提交时发布的 `text_invalidated`：只释放临时正文，不改变工具执行、审核或持久化。 | [Goal Runtime](../README.md) | [会话输出分类器](../src/session-output.ts) |
| 正式消息通知 | 保存成功后按稳定 `messageId`、用途、来源与提交修订通知；模型／阶段正文附带 `sourceKey`，重复同步只更新同一条消息。页面可关联同源实时块，避免短检查点与增长中的正文重复显示。Supervisor 保存边界可直接携带有界正文。 | [Goal Runtime](../README.md) | [会话输出分类器](../src/session-output.ts)、[会话状态投影](../src/session.ts) |
| 有界消息范围 | 状态同步只携带消息总数、末尾身份与最近摘要；完整正文按 `messageId` 另行只读读取。 | [Goal Runtime](../README.md) | [会话状态投影](../src/session.ts) |
| 输出恢复来源 | 重建订阅先给出一致状态与消息范围；实时正文与思考摘要不跨连接重放，末次通知丢失由只读核对发现。 | [Goal Runtime](../README.md) | [会话流](../src/session-stream.ts) |
| 有界消息查询 | 按稳定身份分页读取正式消息与正文：页大小 50／100，正文上限 64,000，翻页区间由首批固定。 | [Goal Runtime](../README.md) | [消息查询](../src/session-message-query.ts) |
| 普通正文终答 | 模型普通正文增量实时发布并批次持久化；无工具调用的正常响应结束将同源过程消息提升为答复并结束 Run。 | [Goal Runtime](../README.md) | [模型流提交](../src/runner.ts)、[答复消息](../src/goal-message.ts) |
| 最终完成提交 | Runtime 将模型无工具响应转换为内部 `complete`，与答复消息和 Run 终态一并提交；正常结束不要求模型提交证据序号或额外模型审查。 | [Goal Runtime](../README.md) | [Runner](../src/runner.ts) |
| 可选 Run 阶段 | 阶段不限制业务工具执行；`run_stage_complete` 在身份与状态校验后直接记录接受，不额外发起模型审查。 | [Goal Runtime](../README.md) | [Runner](../src/runner.ts)、[Stage 规则](../src/run-stage.ts) |
| 提交核对 | 有观察者时按不超过一秒的间隔只读核对最新提交修订，弥补末次通知丢失。 | [Goal Runtime](../README.md) | [会话流](../src/session-stream.ts) |
| 流背压 | 从 Core 到最终消费者共享固定待交付上限；不足时先合并相邻同 Run 增量，临时内容仍不完整时报告缺口并重新核对，控制事件无法保留时以 `backpressure` 结束该订阅，不静默丢弃也不阻塞执行。 | [Goal Runtime](../README.md) | [事件 Core](../../execution-stream/src/publisher.ts)、[会话流](../src/session-stream.ts) |
| 模型 Binding 对齐 | 新 Run 启动前按最新 Goal 的 `modelSelection` 重新对齐实例绑定；选择未变化时不发布新 generation，也不重建适配器。 | [Goal Runtime](../README.md) | [会话所有者](../src/session-manager.ts)、[装配对齐](../../../apps/goal-server/src/runtime/composition.ts) |
| Goal 动态模型执行选择 | 保存非敏感 API 协议、容量和模型能力供宿主恢复 Binding；不含端点或凭据。 | [Goal Runtime](../README.md) | [领域契约](../src/domain.ts) |
| 会话 Interrupt 受理 | 中断意图、账本收据与队列暂停在同一提交生效；受理使旧交互引用失效，受理后停止执行，记录已开始工具的未知结果并直接结算 cancelled，不再调用模型。执行者退出后，宿主可按 Goal、Run、Stop 身份无重放地继续这项结算。 | [Goal Runtime](../README.md) | [Runner](../src/runner.ts) |
| 停止与交互竞争 | 等待决定与 Interrupt 在同一 Goal Gate 按 Snapshot 提交顺序裁决；先受理的停止使旧等待失效，先提交的决定在调度前释放 Gate，随后仍可受理停止；取消收尾重读最新状态并只结算一次。 | [Goal Runtime](../README.md) | [GoalCoordinator](../src/goal-coordinator.ts)、[Runner](../src/runner.ts) |
| 后继 Run 绑定 | 队首消息、输入应用关联、队列修订与新 Run 创建在同一 Snapshot 提交中完成；宿主可用 `commitContinuation` 只提交新 Run，再由自己的调度边界推进。 | [Goal Runtime](../README.md) | [GoalCoordinator](../src/goal-coordinator.ts) |
| Goal 提交修订 | Goal 级单调提交修订，跨 Run 递增，用于恢复命令、状态同步与竞态判定。 | [Goal Runtime](../README.md) | [提交边界](../src/trajectory-checkpoint-committer.ts) |
| 短 mutation Gate | 按 Store 与 Goal 串行化当前状态裁决及短 Snapshot 提交；恢复审批的准备/Grant 暂存在 Gate 外，决定提交后才调度 Runner；同一异步调用链可安全重入。 | [Goal Runtime](../README.md) | [提交边界](../src/goal-mutation-gate.ts)、[GoalCoordinator](../src/goal-coordinator.ts) |
| 模型调用指标事实 | Provider 调用的用量及端到端请求耗时观测，不作为 Goal 恢复输入。 | [Goal Runtime](../README.md) | [模型调用指标 Port](../src/model-call-metrics.ts) |
| 实例生命周期 | 与进程退出无关的 `open`/`closing`/`closed` 状态、受理边界与有界关闭。 | [Goal Runtime](../README.md) | [生命周期核心](../src/lifecycle/runtime-lifecycle.ts) |
| 受管资源结算 | 实例自有资源按 `ManagedResource` 契约报告成功、拒绝或未完成，失败原因保留至结算或注销。 | [Goal Runtime](../README.md) | [资源注册表](../src/lifecycle/managed-resources.ts) |
| Step | 一次已提交的决策或动作周期。 | [Goal Runtime](../README.md) | [模块说明](./overview.md) |
| 工具发现 | 只在授权交集中按 ID、别名与词项匹配，区分搜索目标与执行命令、写入文件、应用补丁等操作。命中只改变可见性。 | [Goal Runtime](../README.md) | [排序](../src/tool-discovery.ts)、[模块说明](./overview.md) |
| Memory proposal 纠错 | 模型记忆提议在副作用前校验，拒绝进入同一 Decide 预算。 | [Goal Runtime](../README.md) | [阶段反馈](../src/runtime-feedback.ts) |
| Run 阶段 | Run 内模型自主组织的阶段说明与完成条件；业务执行需活动阶段，新阶段只能在前序阶段已接受后开始。 | [Goal Runtime](../README.md) | [阶段规则](../src/run-stage.ts) |
| PTC 子调用参数 | 仅程序传来的可选非空字段接受 `null` 占位；审批与回放使用工具准备后的规范输入。 | [Goal Runtime](../README.md) | [模块说明](./overview.md#恢复与持久化)、[Runner](../src/runner.ts) |
| PTC 回放不匹配 | 恢复时程序身份或轨迹不符合回放契约会明确失败当前 Run；PTC 子调用的修订元数据按最后已提交批准决定重建，延迟停止重试沿用获批参数与停止原因。 | [Goal Runtime](../README.md) | [Runner](../src/runner.ts) |
| 写前解析失败复核 | 新 Action 获批后，只有本 Run 最近一次实际补丁调用的已提交写前失败、最终输入及目标版本与执行范围均匹配时才跳过调度，返回失败收据。 | [Goal Runtime](../README.md) | [轨迹契约](../src/trajectory.ts)、[Runner](../src/runner.ts) |
| 工具写入证据 | `tool_finished` 事件可记录当次尝试的文件版本引用，须与已提交 Observation 配对；不是 Run 达标判据。 | [Goal Runtime](../README.md) | [轨迹契约](../src/trajectory.ts)、[Runner](../src/runner.ts) |
| 精确写入能力声明 | 工具仅在宿主配置逐文件写入核验入口时声明 `exactFileChanges`；Runner 直接采用精确引用，缺失或采集不可用回退元数据观测并标记覆盖不足。 | [Goal Runtime](../README.md) | [Tool Core](../../tool-core/README.md)、[Runner](../src/runner.ts) |
| 工作区增量元数据 | 非只读工具尝试的 `tool_finished` 信封记录有界 `workspaceDelta`：覆盖度、归属、作用域、变化条目与原因；不含正文，不进入模型输入、检索或 Goal 快照。 | [Goal Runtime](../README.md) | [轨迹契约](../src/trajectory.ts)、[Runner](../src/runner.ts)、[工作区增量](../../sandbox/src/workspace-delta.ts) |
| 工作区观察归属 | 顺序且完整覆盖的单一动作记为 `action`；重叠动作、后台活动与程序子调用记为 `batch`/`program`；覆盖不完整或来源不明记为 `uncertain`；程序结算汇总为 `aggregate`。 | [Goal Runtime](../README.md) | [Runner](../src/runner.ts)、[工作区增量](../../sandbox/src/workspace-delta.ts) |
| 工作区范围提示 | 宿主可选提供完整相对路径提示以收窄 Shell 等动作的基线/增量扫描；拒绝非法/受保护路径并回退完整扫描，不授予权限。 | [Goal Runtime](../README.md) | [工作区增量](../../sandbox/src/workspace-delta.ts)、[Runner](../src/runner.ts) |
| 后台活动探测 | 宿主可选注入运行中受管进程探测；存在后台活动时工作区增量标记 `batch` 归属，探测失败按无后台处理且不影响工具。 | [Goal Runtime](../README.md) | [Runner](../src/runner.ts) |
| 轨迹查询上下文 | 浏览器查询固定首次读取的 `committedThroughSequence`，列表、详情、执行单元与时间线在同一可见边界内解释。 | [Goal Runtime](../README.md) | [轨迹查询契约](../src/trajectory-query.ts) |
| 轨迹执行单元范围 | 只有显式携带 `executionUnitId` 的事件属于该单元；未归属事件与上下文邻居不进入单元结果集。 | [Goal Runtime](../README.md) | [轨迹查询契约](../src/trajectory-query.ts) |
| 批次调度 | 同批已获准的独立读取可预读，按模型返回顺序暂存与结算。 | [Runtime](../README.md) | [Runner](../src/runner.ts) |
| 批次恢复点 | `pendingAction` 与 `pendingActionBatch` 共同构成"从第一个未产生结果的 Action 继续"的指针；程序开始检查点与消费队首共用同一次提交。 | [Runtime](../README.md) | [Goal 领域模型](../src/domain.ts)、[Runner](../src/runner.ts) |
| 导航恢复 | 每个 `(goalId, runId)` 按自身提交水位恢复历史阶段与 notes；读取失败或非零水位缺少边界时显式失败并停止依赖该导航的模型推进。 | [Goal Runtime](../README.md) | [恢复读取边界](../src/run-recovery-reader.ts)、[Runner](../src/runner.ts) |
| 输出纠错证据 | `outputRetry` 指向上一尝试的已提交协议反馈；`attempt` 不是失败次数，`NO_USABLE_RESULT` 属于不推进反馈。 | [Runtime](../README.md) | [Runner](../src/runner.ts)、[轨迹摘要](../src/trajectory-query.ts) |
| 不推进类预算 | 零调用正文与无可用结果的独立有界计数，与协议类纠错预算互不占用。 | [Runtime](../README.md) | [Runner](../src/runner.ts) |
| 审批参数修订 | 审批者可为同一工具提交最终参数版本；原请求引用与最终 canonical 参数一并冻结，获批后不可再编辑。 | [Goal Runtime](../README.md) | [审批修订规则](../src/action-approval.ts) |
| Tool Policy 审批 | `require_approval` 在沙箱边界放行或既有豁免前生成 `tool` 审批；档位 `deny` 仍优先。 | [Goal Runtime](../README.md) | [Runner 授权](../src/runner.ts) |
| 审批只读预检 | 重新准备参数、规划执行准入、权限与沙箱范围并返回可审阅结果；不保存批准、不暂存授权、不解除等待。 | [Goal Runtime](../README.md) | [审批修订规则](../src/action-approval.ts) |
| 未知结果重执行决定 | 明确允许或拒绝结果未知的操作按获批版本再次执行；绑定本次恢复身份，旧决定不能授权新一轮。 | [Goal Runtime](../README.md) | [审批修订规则](../src/action-approval.ts) |
| 批准决定身份 | 批准决定的稳定身份；持续授权按该身份暂存与激活，同一决定重试复用同一条记录。 | [Goal Runtime](../README.md) | [GoalCoordinator](../src/goal-coordinator.ts) |
| 模型公开进度 | 从模型开始来源保留白名单调用阶段、调用身份与执行单元，不推断缺失元数据。 | [Goal Runtime](../README.md) | [会话输出分类器](../src/session-output.ts) |
| 执行进展 | 提交边界内的连续只读轮次、最新修改和验证时效；Shell 可归因源变更通过工作区增量使检查过期，生成与临时产物不会。这些事实用于决策提示，测试验收独立于执行终态。 | [Goal Runtime](../README.md) | [进展派生](../src/execution-progress.ts)、[完成检查](../src/runner.ts) |
| 进展评估 | 从同一已提交证据索引、验收结果与工作区增量确定性重建信息、执行、交付物、验证和质量五个独立维度；只含状态、有界计数和事实序号，证据不足保持 `unknown`，不提供统一分数或正文／路径。 | [Goal Runtime](../README.md) | [进展评估](../src/progress-assessment.ts)、[模块说明](./overview.md) |
| 风险信号与干预 | 由五维评估与预算事实组合重复观察、无新证据、缺失交付物、重复失败、验证债、回归和预算压力；仅多信号或明确失败证据提升 `Inform`／`Recommend`，不设探索轮次上限、不强制只读任务写入、不改变预算保留或推理档位。 | [Goal Runtime](../README.md) | [进展评估](../src/progress-assessment.ts)、[监督策略](../src/supervision-policy.ts) |
| 进展与风险投影 | `decisionProgress` 在同一提交边界补充 `assessment`、验证证据计数摘要 `evidenceSummary` 与有界验收条件投影；Runner 结合预算附加 `risk`，并把验收缺口数与证据计数放入监督摘要；随 `ExecutionProgress` 进入监督上下文与 Decide Working Context，Think 不携带，也不持久化。 | [Goal Runtime](../README.md) | [执行进展](../src/execution-progress.ts)、[Runner](../src/runner.ts)、[监督策略](../src/supervision-policy.ts) |
| 交付物归因 | 只承认归属 `action`、作用域 `action`、覆盖 `complete` 且未省略的增量条目或精确文件引用；生成、临时、部分、不确定、并发／后台批次与聚合汇总不记作交付物。只读审计保持 `not_required`，缺少写入不产生缺失交付物。 | [Goal Runtime](../README.md) | [进展评估](../src/progress-assessment.ts)、[工作区增量](../../sandbox/src/workspace-delta.ts) |
| 输出截断恢复 | Decide 与 Think 明确达到输出上限时按输出分类隔离未完成过程正文与工具调用，复用同一阶段恢复检查点并升级约束；未知截断仅一次重试，相同已知类型最多三次尝试，不重放此前动作、不改变推理档位或输出上限。 | [Goal Runtime](../README.md) | [阶段反馈](../src/runtime-feedback.ts)、[生成恢复规划](../src/generation-policy.ts)、[执行器](../src/runner.ts) |
| 模型请求失败 | 适配边界确认的请求错误以 `MODEL_REQUEST_FAILED` 结算，不进入协议纠错。 | [Goal Runtime](../README.md) | [错误分类](../src/runner.ts) |
| 上下文组装失败 | 已提交 Trajectory 无法形成分层上下文来源时以 `CONTEXT_ASSEMBLY_FAILED` 结算，不重试同一阶段。 | [Goal Runtime](../README.md) | [错误分类](../src/runner.ts) |
| 阶段失败结算 | 除阶段反馈与模型请求失败外，模型阶段错误都结算为 Run 终态；只有中止保留运行中的 Step 与恢复指针。 | [Goal Runtime](../README.md) | [错误分类](../src/runner.ts)、[转换](../src/transition.ts) |
| 阶段请求状态核对 | 在接受与提交前核对请求的阶段身份、修订与状态，拒绝过期结果并重新决策。 | [Goal Runtime](../README.md) | [执行循环](../src/runner.ts) |

| GoalTriggerContext | 记录创建 Goal 的 Trigger ID 与冻结的工作区身份、工具 ID 集合；Runner 在工具准备时强制工具 ID 不越界，沙箱边界由决策期读取的 workspace 权限档位决定。 | [Runtime](../README.md) | [领域契约](../src/domain.ts)、[Runner](../src/runner.ts) |
| supervisor 身份 | `definition.supervisor` 记录提升时刻、触发身份与提升前 Profile；存在即表示该 Goal 持有 workspace 的 supervisor 身份，Run 终态不释放。 | [Goal Runtime](../README.md) | [领域契约](../src/domain.ts)、[GoalCoordinator](../src/goal-coordinator.ts) |
| supervisor 角色 | 角色由宿主一次绑定，只有提升能写入快照；`launch` 拒绝用它新建 Goal。提升只能收窄普通 Agent 的工具候选，卸任恢复原定义，两者均不修改 Goal 授权。 | [Goal Runtime](../README.md) | [Launcher](../src/launcher.ts) |
| supervisor 轨迹事实 | 提升与卸任各写一条 `supervisor_promoted` / `supervisor_released` 事实，与快照在同一次提交写入。 | [Goal Runtime](../README.md) | [轨迹契约](../src/trajectory.ts)、[GoalCoordinator](../src/goal-coordinator.ts) |
| Spec Writing Run | 带 `purpose: "spec"` 的可恢复写作 Run；只读业务工具、受限系统工具与草案提交。 | [Goal Runtime](../README.md) | [概览](overview.md#spec-writing-run) |
| 草案产物引用 | `RunState.specArtifact` 记录提交身份、feature、摘要与字节数；只随完成终态提交并复制到归档记录。 | [Goal Runtime](../README.md) | [领域契约](../src/domain.ts)、[Runner](../src/runner.ts) |

## 明确的 Goal 测试要求

[测试要求与直接命令规则](../src/goal-verification.ts)从用户原文识别测试指令，不从最后回复或 Run 状态推断通过。作为可核对凭据的命令限 `node --test` 与简单相对目标；其他测试指令可提示补全，不启动额外 Decide 或测试。
| 执行预算策略 | `GoalDefinition.executionPolicy` 冻结 Step、模型请求与活跃时间上限；省略或 `0` 的维度不限制，随 Goal 创建与快照保存。 | [Runtime](../README.md) | [执行预算](../src/execution-budget.ts)、[Goal 定义](../src/domain.ts) |
| 执行预算消耗 | Run 保存请求计数与活跃执行耗时；请求在适配器准入前记账，失败与重试计入，等待用户不计时，恢复不重置。 | [Runtime](../README.md) | [执行预算](../src/execution-budget.ts)、[Runner](../src/runner.ts) |
| 预算快照与准入 | 按需派生剩余量、已用比例、最近请求均值、预计次数与验证优先提示；准入按同一快照拦截超限调用，快照不持久化。 | [Runtime](../README.md) | [执行预算](../src/execution-budget.ts)、[Runner](../src/runner.ts) |
| 预算耗尽终态 | Step、请求或活跃时间耗尽均以 failed 及明确 stopReason 结束，不消费 Step；已接受请求的合法工具批次仍按 Step 与时间约束执行。 | [Runtime](../README.md) | [Runner](../src/runner.ts)、[领域契约](../src/domain.ts) |
| 请求级生成预算 | 从统一预算策略／用量、最近请求耗时、已提交进展缺口、连续失败或截断历史与提供方能力派生 `availableGenerationTimeMs`、不扣减额度的收尾／验证／恢复建议窗口、只读 `outputCapacity` 与准入决定；未配置时间上限时时间字段与时间保留缺省，未知进展或历史不补零，也不修改推理档位或输出上限。 | [Runtime](../README.md) | [请求级生成预算](../src/generation-budget.ts)、[Runner](../src/runner.ts) |
| 请求期限与超时 | 每次实际模型请求获得独立期限控制；到期只中止该调用并把 `ModelRequestFailed` 记为 `timeout`，耗时仍计入请求与最近样本；后续重试仅在预算可负担时继续，外部取消、中断与总预算中止优先。 | [Runtime](../README.md) | [请求期限](../../execution-control/notes/overview.md)、[执行器](../src/runner.ts)、[模型执行](../../model-execution/notes/overview.md) |
| 请求预算监督事实 | `SupervisionContext.requestBudget` 提供派生请求分配；默认策略用真实准入判断压力提示与恢复，`Inform`／`Recommend` 记录的预算快照不持久化且不修改尝试，预算停止映射到既有时间或请求终止路径。 | [Runtime](../README.md) | [监督策略](../src/supervision-policy.ts)、[监督器](../src/execution-supervisor.ts) |
| 上下文提炼模型选择 | 提炼输入携带当前 Goal 模型选择；提炼请求沿用所选 `reasoningEffort`（未配置时省略）与 `maxOutputTokens`，受同一请求预算与期限约束，超时按既有提炼失败语义收敛。 | [Runtime](../README.md) | [提炼输入](../src/context-compaction.ts)、[Runner](../src/runner.ts)、[装配](../../../apps/goal-server/src/runtime/composition.ts) |
| 恢复动作 | 截断的恢复动作随已提交纠错反馈保存，重启时从同一事件恢复。 | [runtime](../README.md) | [源码](../src/runtime-feedback.ts) |

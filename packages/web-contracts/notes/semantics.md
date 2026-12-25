# Web 传输契约语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 会话生成明细 | 会话和 Run 投影共享总量与可空的推理拆分。 | [Web 传输契约](../README.md) | [源码](../src/wire.ts) |
| Assistant 验收回执 | 逐项授权与当前候选证据分离，最近 Worker 报告不代表 Goal 已通过。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| 验收条件投影 | 按来源展示检查状态和指标，省略原始输出与工作区印记。 | [Web Contracts](../README.md) | [源码](../src/wire.ts) |
| Run 推理档位 | 目录声明可选档位，发送命令可指定单次 Run 的档位。 | [Web 传输契约](../README.md) | [源码](../src/wire.ts) |
| BrowserModelSelectionCommand | 按 Goal 与 Run 选择模型；Desktop 的 blocked 或问答等待通过 `commitRevision` 绑定当前快照，失效时拒绝。Web 选择和终态预选省略该字段。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts)、[模块说明](./overview.md) |
| BrowserModelSources | 分组选模的来源与当前选型坐标，端点仅投影域名。 | [Web 传输契约](../README.md) | [模型 DTO](../src/model.ts) |
| BrowserGoalSession | 浏览器会话投影 DTO。 | [Web 传输契约](../README.md) | [模块说明](./overview.md) |
| Web wire Contract | 全部 Web HTTP、SSE 与浏览器 DTO 由 `wire.ts` 原生 TS 类型定义；Catalog 生成 Schema、校验器、Manifest 和类型化绑定。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts)、[模块说明](./overview.md)、[构建期 Catalog](../../../contracts/README.md) |
| unknown / openObject | 任意 JSON 与开放对象的边界策略；未知字段剥离并产生有界诊断，载荷深度独立于生成结构预算。 | [Web 传输契约](../README.md) | [模块说明](./overview.md) |
| 跨字段不变量 | 结构解析后执行的 Activity 页与实时事件结构、交互摘要、Trajectory 详情、指标数值与终态摘要关系检查。 | [Web 传输契约](../README.md) | [不变量目录](../src/invariants) |
| UTF-16 文本上限 | wire 文本按 UTF-16 code unit 计数的唯一实现。 | [Web 传输契约](../README.md) | [utf16.ts](../src/invariants/utf16.ts) |
| BrowserGoalList | Goal 列表响应信封：可读取摘要与无法读取的历史 Goal 数量；摘要可含确认的等待原因与有界历史产物路径样例。 | [Web 传输契约](../README.md) | [Session DTO](../src/session.ts) |
| BrowserGoalSessionState | 窄会话 DTO 含当前 Run 状态、步数、历史 Run 总数，不内嵌消息、步骤或阶段历史。`continuation` 由后端投影普通消息续接可用性，浏览器不得自行推断来源或结算状态。 | [Web 传输契约](../README.md) | [Session DTO](../src/session.ts) |
| BrowserSessionInputCommand | 会话输入 wire 命令；恢复可携带未知副作用确认，队列删除与 Steer 来源转换绑定客户端读取的队列修订。具体 Web 入口可限制支持的命令子集。 | [Web 传输契约](../README.md) | [输入命令 DTO](../src/session-input.ts)、[Goal Server Trigger 端口](../../../apps/goal-server/src/browser-session-port.ts) |
| BrowserActivityPage | 固定水位的白名单 Activity 页；含最多 100 个原子项、双向 cursor 和未加载首尾范围。终态 Run 可附审阅摘要，数量只在范围完整时允许为零。 | [Web 传输契约](../README.md) | [Activity DTO](../src/activity.ts) |
| BrowserActivityMessageItem.purpose | 必填的助手消息用途：过程、最终答复或公开通知；用户消息省略。仅同阶段的过程正文携带阶段身份。 | [Web 传输契约](../README.md) | [Activity DTO](../src/activity.ts) |
| BrowserActivityFactItem.stageTarget | 仅已提交阶段声明携带的有界目标文本。 | [Web 传输契约](../README.md) | [Activity DTO](../src/activity.ts) |
| BrowserActivityToolState | 事实项携带的最小已提交工具状态：工具身份、执行状态、审批状态、白名单输入与结果摘要、恢复尝试、修订与恢复引用、PTC 父身份和断组边界；不含原始参数、Observation 正文或 reasoning。 | [Web 传输契约](../README.md) | [Activity DTO](../src/activity.ts) |
| BrowserActivityThinkItem | 显式 Think 的既有获准摘要、已提交输出和可选阶段身份；不新增 Step 计数，也不引入私有推理；`executionUnitId` 是定位 Trajectory 完整事件的详情引用。 | [Web 传输契约](../README.md) | [Activity DTO](../src/activity.ts) |
| BrowserSkillCatalog | 可发现的候选与当前 Goal 的已提交绑定；候选不代表实际调用。 | [Web 传输契约](../README.md) | [Skill 目录与输入](../src/wire.ts) |
| BrowserMessagePosition | 正式消息所属 Run 的已提交事实锚点与同锚点 Snapshot 次序；不表示墙钟时间或 Step。 | [Web 传输契约](../README.md) | [Session DTO](../src/session.ts) |
| BrowserInteractionView | 当前已提交等待的类型化 wire 摘要：种类（`question`、`action_approval` 或 `action_recovery`）、稳定引用、可用决定与字段级截断标记；每类只允许自己的身份字段与决定子集。 | [Web 传输契约](../README.md) | [Session DTO](../src/session.ts)、[交互不变量](../src/invariants/interaction.ts) |
| BrowserInteractionDetailResult | 交互完整审阅内容的读取结果与稳定错误分类。 | [Web 传输契约](../README.md) | [Session DTO](../src/session.ts) |
| BrowserSessionInteractionResponse | 统一会话输入的交互决定。逐题回答最多包含四条。 | [Web 传输契约](../README.md) | [回答命令](../src/wire.ts) |
| BrowserGoalActivityEvent | 白名单公开的短期 SSE 活动及其来源身份；不持久化。 | [Web 传输契约](../README.md) | [Event DTO](../src/events.ts) |
| BrowserGoalEvent | Goal SSE 的唯一事件联合：控制事实与内容事实原位合并，不保留第二条事件流或旧事件双解析。 | [Web 传输契约](../README.md) | [Event DTO](../src/events.ts)、[Wire 类型](../src/wire.ts) |
| BrowserCommittedMessageEvent.sourceKey | 已提交模型／阶段正文的来源键；客户端据此关联同源实时正文，避免检查点与增长中的正文重复显示。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts)、[消息投影](../../browser/src/browser-session-port.ts) |
| BrowserControlIntentCommand | Goal／Workspace 作用域的统一控制命令；身份、目标身份与预期修订由 wire 校验。 | [Web 传输契约](../README.md) | [控制命令 DTO](../src/control.ts) |
| BrowserControlReceipt | 命令受理结果：`accepted`／`existing`／`rejected`／`unknown`；不表达 Runtime 事实。 | [Web 传输契约](../README.md) | [控制命令 DTO](../src/control.ts) |
| BrowserControlIntentResult | 受理结果中的成功载荷：以与命令一致的 `kind` 标记，`result` 复用该命令既有的 wire 结果类型。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| BrowserControlScope | 投影失效分类：`session`、`activity`、`trajectory`、`metrics`、`goals`、`grants`、`permission`、`model`。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| BrowserControlSnapshot | `state_sync` 携带的权威控制快照：同一 Run 的 Goal 控制投影与窄会话状态。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| BrowserControlEvent / BrowserContentEvent | 控制事实与内容事实的判别子集；`state_sync`、`input_result` 属于控制事实。 | [Web 传输契约](../README.md) | [Event DTO](../src/events.ts)、[Wire 类型](../src/wire.ts) |
| SessionMetricsSnapshot | 会话指标响应；提供 Goal 与 Run 累计用量、缓存命中量与可测分母，Context 容量和已结算用量独立表达。 | [Web 传输契约](../README.md) | [指标 DTO](../src/metrics.ts)、[指标投影模块](../../session-metrics/notes/overview.md) |
| HealthzResponse | Goal Server `/healthz` 的固定存活响应 DTO，不包含业务或诊断状态。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| BrowserCreateSessionCommand | 创建 Goal 的命令，可用连接名与模型 ID 绑定本次选择。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| BrowserCreateGoalCommand | 创建 Goal 的 Web 命令。 | [Web 传输契约](../README.md) | [模块说明](./overview.md) |
| Provider 动作 DTO | 未保存连接参数、含标识、展示名与可选容量/能力事实的响应，以及连接测试结果；TS 类型驱动 Schema 生成、校验和未知字段提取。 | [Web 传输契约](../README.md) | [Provider DTO](../src/provider-settings.ts)、[生成绑定](../src/generated/provider-models-binding.ts) |
| BrowserSessionStep.think | 显式 Think 的有界目标、可选已提交输出及截断标记；不计为新增 Runtime Step。 | [Web 传输契约](../README.md) | [Session DTO](../src/session.ts) |
| BrowserActionReview | 只读审批预检的 wire 载荷与稳定拒绝码。 | [Web 传输契约](../README.md) | [Session DTO](../src/session.ts) |
| 当前模型 | Goal 窄状态中的已提交模型标识。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| 当前 Run 错误摘要 | 窄状态中的已保存失败原因；只属于当前 Run，不读取历史或暴露供应商原始响应。 | [Web 传输契约](../README.md) | [模块说明](./overview.md) |
| 模型阶段元数据 | model_started 的可选调用阶段、身份、执行单元与来源时间；wire 拒绝未知阶段、无效时间及超长身份。 | [Web 传输契约](../README.md) | [事件 DTO](../src/events.ts)、[验证](../src/validation.ts) |
| Activity 诊断说明 | 事实可携带最多 500 字符的安全状态说明，不含原始反馈或检索内容。 | [Web Contracts](../README.md) | [Activity DTO](../src/activity.ts) |
| BrowserActivityFactItem 检索字段 | `lookupId` 关联同 Run 的请求与结果；`lookupRequest` 只描述枚举类别，`lookupErrorCode` 只接受已知失败码，不暴露原始查询与错误消息。 | [Web 传输契约](../README.md) | [Activity DTO](../src/activity.ts)、[Wire 校验](../src/validation.ts) |

| BrowserActivityRunContext.terminalDetail | 所属 Run 固定提交水位内的安全失败摘要；可缺失，不承载原始异常。 | [Web 传输契约](../README.md) | [Activity DTO](../src/activity.ts)、[Wire 校验](../src/validation.ts) |
| Activity 问卷和 Run 来源 | `questionnaireId` 关联当前问卷；`queuedStart` 标记首条用户消息由队列应用的 Run；`artifactPaths` 是已结算 Run 的已提交文件相对路径。 | [Web 传输契约](../README.md) | [Wire 契约](../src/wire.ts) |
| 中断收据 | `pending` 为持久受理，`applied` 为 Runtime 保存，`rejected` 带明确拒绝原因；都不代替 Run 终态。 | [Web 传输契约](../README.md) | [收据 DTO](../src/wire.ts) |
| 用户中断状态 | 已受理到取消结算的两阶段记录及未知工具效果，不含模型收尾。 | [Goal Runtime](../../runtime/README.md) | [Runtime 中断语义](../../runtime/notes/overview.md) |
| BrowserActivityStageContext / BrowserActivityActionContext | 阶段的有界目标及阶段／Action 的本页来源完整性；阶段以过程消息结束时保留其精确位置。 | [Web 传输契约](../README.md) | [Activity DTO](../src/activity.ts) |
| BrowserProgramActivityDetail | 按需查询的程序活动预览；关联与码值来自同一 Run 固定提交水位。缺失并不等同于成功或零调用。有界预览及轨迹定位不承载子工具正文或异常。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| BrowserTrajectoryRun | `runOrder` 为服务端提供的零基安全整数，目录和事件页共用同一轮次身份。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| BrowserTrajectoryPage | 固定水位的轨迹摘要页：`committedThroughSequence`、不透明双向游标与有界条目。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| BrowserExecutionUnitPage | 执行单元精确查询页：只含显式归属该单元的事件及本次水位。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| BrowserTrajectoryTimeline | 固定水位的事件总数、时间范围与分桶类型分布；不携带事件正文。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| BrowserTrajectoryDetail 关联 | 主事件之外的 Action／Observation／模型调用关联序号及 payload 引用；可见性仍由水位决定。输出纠错需非首次尝试、反馈事件 ID 和有界原因码。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| supervisor 会话标记 | 会话与会话状态投影用 `supervisor` 布尔字段表示当前 Goal 是否持有 supervisor 身份。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| BrowserGoalSupervisorCommand | 提升与卸任共用 `runId`；提升走 `POST /api/goals/:goalId/supervisor`，卸任走 `DELETE`。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| BrowserRunSpecDraft | 已提交草案的 Run、feature 与字节数摘要；嵌入会话与窄状态。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| BrowserRunChanges / BrowserRunChangeFile | 同一 Goal、Run 与提交水位的审阅范围和双侧只读正文。不存在的一侧用 null 区别于空文本。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts)、[审阅路由](../../browser/src/browser-run-changes.ts) |
| BrowserRunSpecContent | 已提交草案的只读正文响应；服务端核对摘要与字节数。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts)、[草案路由](../../browser/src/browser-run-spec.ts) |
| BrowserArchitectureGraph | 当前工作区源码组件、可采集标记、文件归属与文件级依赖；组件级连线由 Goal Board 聚合。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts)、[模块说明](./overview.md) |
| BrowserArchitectureMetricsRefreshRequest | 网页启动指标采集的请求；只含可采集组件范围。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts)、[模块说明](./overview.md) |
| BrowserArchitectureMetricsRefreshStatus | 路由实例内的采集状态；成功带快照采集时间，失败带首行原因。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts)、[模块说明](./overview.md) |
| BrowserArchitectureCrapSummary | 单个文件最高 CRAP 函数的分数、圈复杂度、覆盖率、采集范围与新鲜度；无有效快照时省略。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts)、[模块说明](./overview.md) |
| BrowserArchitectureQualityFunction | 每条已匹配操作独立记录 CC／覆盖率／CRAP、突变原始计数及各自的源码新鲜度；行号不是源码预览凭据。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts) |
| BrowserArchitectureCrapFreshness | 指标相对当前源码的 `current`、`stale` 或 `unknown`；旧快照没有源码指纹时为 unknown。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts)、[模块说明](./overview.md) |
| BrowserArchitectureReferencePreview | 两个已扫描源文件之间第一处相对导入的只读片段；行号从 1 开始，仅用于展示。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts)、[模块说明](./overview.md) |
| BrowserArchitectureDependency violation | 文件边违反依赖规则时的稳定标识（应用→包或包→包）；合法边省略。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts)、[模块说明](./overview.md) |
| Architecture rule status | 规则文件缺失或无效的图级状态；仍返回完整组件、文件与依赖。 | [Web 传输契约](../README.md) | [Wire 类型](../src/wire.ts)、[模块说明](./overview.md) |
| Goal 文件响应 | 分离当前目录页、当前文本和已确认源码行，不公开宿主绝对路径。 | [Web 契约](../README.md) | [wire](../src/wire.ts) |

## Goal 测试验收契约

`BrowserGoalVerification` 是独立只读投影，区分要求、当前版本的核验证据与历史执行；其中 Run ID、提交水位和序号可定位源记录。它不改变 Run 状态或控制请求。

| 文本附件 | 普通用户消息随附的外部 UTF-8 文本、编辑器选区快照或当前 Goal 文件引用。 | [Web Contracts](../README.md) | [命令字段与错误](../src/wire.ts) |


| 概念 | 简明含义 | 归属模块 | 权威说明 |
|---|---|---|---|
| 监督环境 | SupervisionCommand 与 SupervisionSnapshot 是环境和连接的 Desktop 边界。命令允许显式更新凭据；快照不含凭据。 | web-contracts | [概览](./overview.md) |
| 监督委托 | SupervisionBrief 在草稿与确认之间共享目标、准确文件路径、逐项检查和 Turn 上限。SupervisionDeskState 按环境返回对话、决定与交付状态。 | web-contracts | [概览](./overview.md) |

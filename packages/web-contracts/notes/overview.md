# Web 传输契约

创建 Goal 或发送普通消息可附带 `skillSelection`。省略表示沿用，`null` 表示移除；选择包含来源限定 ID 和固定版本，不包含正文。目录响应列出候选元数据，并单独返回 Goal 的已提交绑定。

`answer_ask_user` 命令可提交最多四条逐题回答。每条回答携带原题目身份，可包含预设选项标识或自填文本。未作答的题目可以省略，由 Runtime 解释。

正式消息 DTO 保留 Snapshot 中的稳定消息身份、所属 Run 和 Run 内事实位置，供历史窗口和实时提交通知使用。

`message_committed` 可携带消息用途和模型／阶段正文来源键；客户端使用该身份合并检查点与同源实时预览，避免同一正文在 Activity 更新前重复展示。

`HealthzResponse` 定义 Goal Server `GET /healthz` 的固定 JSON 响应。它只表示 HTTP 服务可响应，不承载 Provider、凭据、workspace、Goal、存储或诊断信息；Schema 与 binding 由 Catalog 生成。

`BrowserArchitectureGraph` 描述当前工作区的源码组件、文件归属和文件级依赖；组件标识工作区根 `src/`、`apps/<name>/src` 与 `packages/<name>/src`，并携带 `sourceRoot`、`kind`（`app`、`package` 或 `workspace`）与采集规则派生的 `collectable`。依赖只表示已解析到工作区文件的有向相对导入。wire 不提供组件级连线聚合，展示聚合由 Goal Board 派生。`BrowserArchitectureDependency.violation` 只携带稳定规则标识 `app_dependency_not_allowed` 或 `package_dependency_not_allowed`；合法边与涉及根源码组件的边省略。`BrowserArchitectureGraph.ruleStatus` 在规则文件缺失或无效时说明规则无法检查，组件、文件与依赖仍照常返回；前端不重新判定规则。`GET /api/project/architecture` 的响应由 [`browser-architecture.ts`](../../browser/src/archviewer/browser-architecture.ts) 产生，读取或解析失败时不返回部分图。

`BrowserArchitectureMetricsRefreshRequest` 只携带可采集组件的 `scope`。`BrowserArchitectureMetricsRefreshStatus` 表示同一 Web 路由实例内的最新任务状态：`idle`、`running`、`succeeded`（带快照 `collectedAt`）或 `failed`（带首行 `error`）；状态不跨服务重启。

`BrowserArchitectureReferencePreview` 是两个已扫描源文件之间第一处相对导入的只读片段：`startLine`、`referenceLine` 与有限 `lines` 都以 1 为起点，仅用于展示，不提供跳转或编辑；引用消失的失败状态由 `GET /api/project/architecture/reference` 的 HTTP 错误表达。`BrowserArchitectureFile.crap` 携带该文件最高 CRAP 函数的摘要：函数名、分数、圈复杂度、覆盖率与覆盖口径、采集时间、范围与相对当前源码的新鲜度；没有有效快照时省略该字段。

`BrowserGoalSessionState` 明确把消息、步骤和阶段历史标记为 Activity 外置，同时保留当前 Run、等待、队列、中断和既有当前状态。`currentModelId` 携带已提交的模型标识，供界面在目录未就绪时显示。`currentRunTerminalDetail` 只携带当前失败 Run 已保存的有界错误摘要，不包含供应商原始响应。`BrowserActivityPage` 只包含白名单事实摘要和有界正文，默认页大小为 50、上限为 100；Run 内事实序号与 Snapshot 保存的消息位置决定稳定顺序。cursor 绑定 Goal、筛选与每个相关 Run 的首次消息/轨迹水位，双向读取不吸收窗口之后追加的内容；`gaps` 给出页首尾尚未加载范围的准确项数和首尾位置。事实白名单包含模型纠错、请求失败和历史检索状态；可选 `detail` 最多 500 字符，只含固定状态文案、尝试次数及安全 HTTP 状态，不携带原始反馈或检索内容。DTO 不把原始事件 payload 或完整工具／Observation 载荷暴露给浏览器。

四种检索事实必须携带有界 `lookupId`，仅请求事实可携带枚举生成的 `lookupRequest`，仅失败事实可携带已知 `lookupErrorCode`。wire guard 拒绝非检索事件上的这些字段、未知错误码以及原始查询或错误正文。

Assistant 的委托命令可携带用户明确授权的逐项检查：验收条件、绝对 executable 和参数数组。仓库由宿主登记绑定，客户端及模型不能替换。环境快照公开检查能力、原授权、当前候选的证据及每个委派最近已提交的公开报告，不返回模型历史。命令字段与快照均经 [生成绑定](../src/index.ts) 读取。

统一输入命令中的 `queue_control.remove` 必须携带观察到的队列修订与目标消息身份；排队消息转为当前 Run 的 Steer 时，`steer.queueBinding` 携带同一来源绑定。wire parser 校验这两个边界字段，Runtime 再按持久化状态拒绝过期修订或不匹配的消息。

中断收据以原 Goal、Run 和输入身份返回。`pending` 表示宿主已持久受理；`applied` 表示 Runtime 已保存中断，不意味着 Run 完结；`rejected` 携带明确拒绝代码。客户端只从权威会话读取 Run 终态，通道故障不改变收据。

`BrowserSessionInputCommand.resume.acknowledgeUnknownEffects` 用于用户确认已知 Worker 退出后恢复运行中检查点时，最后一个动作可能已经产生外部效果；恢复运行中的 Goal 必须带 `true` 才会重新排队。Desktop 用 `message.delivery: queue` 受理当前 Run 的后继消息。普通续接沿用省略标记的消息形态。

Activity 助手消息必须携带 `process`、`answer` 或 `notice` 用途；用户消息不带助手用途。来源为模型正文或阶段正文的助手消息可带 `sourceKey`，guard 要求它只出现在有界助手消息上。只有 `run_stage_declared` 事实可以携带最多 1,000 字符的 `stageTarget`，值只来自已提交声明。wire guard 拒绝缺失或无效的助手用途，以及放在其他事件类型上的阶段目标。

模型目录的 `reasoningEfforts` 描述所选连接与模型支持的档位。新建与续接命令可用 `reasoningEffort` 为其创建的 Run 请求一个档位。新建命令通过 `name` 与 `modelId` 定位本次 Goal 的模型连接；省略模型时使用宿主提供的创建默认值。Desktop 等待点模型选择携带 `commitRevision`，将命令限定在用户读取的同一安全文本等待快照。过期修订返回 `stale_revision`，等待已经解除则拒绝该等待点命令。Web 的常规选择和终态 Run 的下一轮预选省略该字段。

## 共享合同与校验分层

所有 Web HTTP、SSE 与浏览器 DTO 只在 [`wire.ts`](../src/wire.ts) 声明原生 TypeScript 类型与 JSDoc 约束；[`contracts/catalog/web-contracts.json`](../../../contracts/catalog/web-contracts.json) 登记 62 个 Web 生成绑定根，构建生成固定版本的 JSON Schema、Ajv standalone 校验器、Manifest 和类型化绑定。[`validation.ts`](../src/validation.ts) 的公开 guard 与 Goal Board API 在 JSON 边界调用生成读取能力：未知字段从隔离副本剥离并产生有界路径诊断，未声明键名统一替换为 `*`；已知字段类型、必填、枚举、数值与模式错误整体失败，不转换、不补值、不返回部分数据。同进程已类型化的生产者不重复校验。

跨字段与集合规则位于 [`invariants/`](../src/invariants)：Activity 页与实时事件结构、交互摘要、Trajectory 详情、指标数值范围与终态摘要一致性都由纯函数执行。生成器已表达交互回答题数/选项数、`decisions` 最少项与 Activity `gaps` 最大项；仅生成器无法表达的可空整数等规则由 Web 不变量补充。`@asType integer` 与 `@maximum 9007199254740991` 保留安全整数语义。开放 JSON 字段由 `@lazygoal/contracts` 的 `isJsonValue` 判定（显式栈、环安全），本包只转发公开名称；wire 文本的 UTF-16 上限只由 `hasUtf16LengthAtMost` 承担，不新增 AST 节点或跨字段长度表。

本包定义 Browser HTTP 命令、Session 投影和 SSE 事件的传输形状。[Session DTO](../src/session.ts) 与 [命令 DTO](../src/command.ts) 面向 Web 边界；包含内部阶段分组（`BrowserRunStageGroup`）和步骤归属身份。交互视图种类固定为 `question`、`action_approval` 与 `action_recovery`，每类只携带自己的身份字段与允许的决定子集。Browser 包提供路由和投影，Goal Board 只渲染接收到的视图。

轨迹目录、事件页和执行单元页共用 `BrowserTrajectoryRun.runOrder`：同一 Goal 内从零起，与 Activity 一致，独立于目录的分页顺序。模型阶段请求详情仅在明确纠错时携带 `outputRetry`，包含反馈事件 ID 与原因码；首次请求和续写没有该字段。

轨迹查询 DTO 把可见边界显式放到 wire 上：`BrowserTrajectoryPage` 携带服务端确定的 `committedThroughSequence` 与不透明游标，`BrowserExecutionUnitPage` 只包含显式归属该执行单元的事件，`BrowserTrajectoryTimeline` 提供固定水位的事件计数、时间范围与分桶类型分布。游标是字符串，不由前端解析或拼接；列表、详情、单元与时间线必须在同一水位下读取。详情额外携带 `BrowserTrajectoryCorrelation`、关联序号组与 `BrowserTrajectoryPayloadReference`，大型载荷按引用单独读取。全文搜索不在 wire 上提供。

`BrowserProgramActivityDetail` 是同一水位内按需读取的程序预览，不加入 Activity 页或实时流。正文带明确截断标记；子调用仅携带确切序号、工具名、状态及白名单摘要，并区分未知关联、未完整记录和已确认零条。

会话指标 DTO 同时提供 Goal 和各 Run 的已上报 Token 累计与用量覆盖。可选的 `cachedInputTokens` 和 `cacheMeasuredInputTokens` 携带同一批可测调用的命中量和输入总量。两者为 `null` 表示没有可测样本；缺省表示快照未传精确缓存计数。不得以全部已上报输入替代可测分母。`tokensPerSecond` 表示应用观察到的端到端 Provider 请求输出速率。`contextUsage` 与累计无关；即使用量不可用，`contextCapacity` 仍可独立携带容量。聚合与窗口选择由[指标投影模块](../../session-metrics/notes/overview.md)定义。

`BrowserSessionStep.sourceEventId` 指向已提交 Trajectory 事件，并可携带 Action 身份和已验证的相邻边界；`BrowserGoalActivityEvent.sourceEventId/sourceCursor` 属于独立的 ExecutionStream 来源。不同来源即使字符串相同也不得互相去重；`actionId` 是前端将同一调用的实时状态和历史步骤协调起来的稳定身份。实时 DTO 只含有界、白名单的输入/结果摘要和公开边界类型，不含隐藏推理、任意工具载荷或输出正文。定义上，`assistant_text_delta` 只携带已公开普通正文及其 Runtime 来源键与块内起始位置，`assistant_text_invalidated` 只携带来源键与作废原因；两者共用 `sourceEventId/sourceCursor` 的订阅顺序语义。该身份形状服务于可重建 UI，不作为持久化 ActivityGroup Schema。

`model_started` 可带真实来源时间、模型调用身份、执行单元与已知协议阶段；阶段仅允许 decide、think，不代表工作流 Stage。wire guard 校验元数据长度与时间有效性；未提供的字段不由浏览器推断。

会话 wire DTO 与 guard 只接受 `requested`／`finished` 中断状态，不再传输模型收尾预算。执行语义见 [Runtime](../../runtime/notes/overview.md)。

模型路由在 `view=sources` 下返回 `BrowserModelSources`，携带连接身份、可选端点域名和当前模型坐标。每个连接的模型由 `BrowserModelCatalog` 独立返回。

## 控制协议

Activity 的问卷通知携带公开交互身份，供界面关联当前待答表单。Run 上下文可携带排队启动标记和从已提交工具结果提取的产物相对路径。终态水位内的 `netChanges` 与产物列表分开，只披露审阅范围和有版本证据的净变更文件数（包括删除，最多 128 个）。仅在记录完整时允许零；范围不完整且无可核实项时省略数量，不可用时仅传状态。

Goal Board 的全部 Goal／Workspace 变更命令使用同一 [`BrowserControlIntentCommand`](../src/wire.ts)：`intentId` 是客户端控制身份，`session_input` 与 `create_session` 复用既有 `inputId`，其余命令按 Goal、Run、revision 或资源身份寻址。命令入口返回 [`BrowserControlReceipt`](../src/wire.ts)，明确区分 `accepted`、`existing`、`rejected` 与 `unknown`；同步提交类命令在受理即完成，`create_session`、`session_input` 停在受理态等待应用事实，只读 `action_review` 只报告预检结果。[`BrowserControlIntentResult`](../src/wire.ts) 以与命令一致的 `kind` 标记成功结果，消费方按命令类型读取唯一的 `result`，不从字段形状猜测命令种类。

[`BrowserControlScope`](../src/wire.ts) 是投影失效的唯一分类：`session`、`activity`、`trajectory`、`metrics`、`goals`、`grants`、`permission` 与 `model`。`state_committed.changed` 与 `stream_fault.resync` 只声明实际变化范围；`BrowserControlSnapshot` 由 Browser 在同一提交边界组装，包含 Goal 控制投影与 Runtime 窄状态，仅由 `state_sync` 携带。`BrowserGoalEvent` 是 [`BrowserControlEvent`](../src/wire.ts) 与 [`BrowserContentEvent`](../src/wire.ts) 的并集；控制事实与生成正文互斥，`intent_applied`／`intent_rejected` 不属于 wire 事实。`message_committed` 的 `message` 可携带已保存正文的有界投影（`content`、`contentLength`、`truncated`，上限 64,000 个 UTF-16 code unit）：提供时页面可在 Activity 更新前显示已提交答复，省略时仍需从 Activity 恢复正文。

本包不持久化意图、收据或审批会话；它们由命令入口、Runtime 事实与页面 reducer 派生。

## 所有权

传输 DTO 不是 Goal Snapshot 的持久化 Schema。运行状态、阶段记录及授权事实由 Runtime 提交，Browser 从已提交状态建立当前视图；前端的瞬时活动不会变成恢复输入。请求入站验证由对应的 Web 边界使用本包生成的命令绑定执行。

`BrowserGoalList` 是 Goal 列表的响应信封：除可读取摘要外还携带 `unreadableCount`，说明有多少历史 Goal 因本地快照与当前协议不兼容而无法读取；该计数只描述列表完整性。项目列表条目可另带已提交等待原因与少量已记录产物的相对路径；字段省略不表示执行未产出任何文件。

Activity 正文摘要最多 4,000 UTF-16 code unit，截断不得拆分代理项；原文按 messageId 从现有详情路由分段读取。助手过程正文和显式 Think 可附带阶段身份；当阶段末项为正文时，阶段上下文保留其精确页位置。文件 Trajectory 存储仍可能整文件扫描，wire 页大小不代表磁盘随机访问有界。`isBrowserActivityPage` 与 `isBrowserGoalSessionState` 通过生成绑定和共享不变量校验页上限、历史外置标记、白名单事实与 UTF-16 上限；未知字段在读取时剥离，原始 payload 扩展不进入返回数据。

Provider 动作端点使用 [`BrowserProviderModelQuery`、`BrowserProviderModels` 与 `BrowserProviderConnectionTestResult`](../src/wire.ts)：请求与响应均由 `wire.ts` 单源定义；输入通过生成绑定剥离未知字段后进入动作端口，响应通过生成的绑定剥离未知字段并返回不含值的有界路径诊断；密钥仅存在于请求，不回显或持久化。`BrowserProviderModel` 在标识与展示名外携带可选的上下文、输出上限、文本生成与工具调用事实；缺省表示 Provider 未声明，不表示 `false`。受管 Provider 档案的 CRUD DTO 已随其路由删除。

`BrowserSessionStep.think` 携带显式 Think 目标及可选的已提交分析；无输出表示尚无完成事实，`truncated` 表示有界正文被省略。多个 Think 成员可以共享同一个 Runtime Step 序号，成员数量不等于 `stepCount`。Think 正文通过受保护的会话 HTTP 响应提供，实时通知仍只触发检查点重读；供应商隐藏推理不进入该 DTO。

`BrowserActivityRunContext.terminalDetail` 是可选的安全终态摘要：消息最多 500 字符、代码最多 80 字符，只允许这两个字段。来源缺失时省略；消费者不得借用其它 Run 的错误。它属于展示 DTO，不改变 Runtime 终态或持久化格式。

Activity 页的 `stages` 按 Run 与阶段身份提供已提交声明的有界 `target`（最多 1,000 个 UTF-16 代码单元）；声明缺失时省略。阶段与 Action 上下文的 `completeWithinPage` 描述当前页来源完整性，与执行是否成功或完成独立。前端消费和分页合并见 [Goal Board](../../../apps/goal-board/notes/overview.md)。


`BrowserRunChanges` 限定已结算 Run 记录的文件写入，显式区分完整、不完整和无法核验。单文件 `BrowserRunChangeFile` 使用同一水位，仅返回路径与两侧文本，不传宿主根或私有版本地址。

详情与聊天读取同一窄快照的当前 Run 和计数；历史正文仍不包含在窄状态中。Spec 会话在完整会话与窄状态中携带可选的 `specDrafts` 摘要，包含不受分页影响的 Run 序号；`BrowserRunSpecContent` 是已提交草案正文的只读响应。两者都只描述已提交引用，不携带 Run 的待发布状态。

## Goal 当前文件

[只读 wire 类型](../src/wire.ts)分别表达直接子项目录页、完整受限文本，以及绑定源码指纹的函数声明行。可见文件只使用 Goal 根相对路径。函数凭据只随目标 Goal 架构图中的合法函数成员出现，客户端不从 CRAP、文件名或行号构造。读取方使用三个生成的 [HTTP 响应绑定](../src/bindings.ts)。

首个 Goal 的模型预选区分「可手选」与「已确认可用于 Agent」：只有目录明确支持文本生成及工具调用才给出 `agentCapabilitiesConfirmed`，未知能力不会投影为已确认。

## Chat 文本附件

普通创建和续聊命令可携带 textAttachments。初建 Goal 只接收外部文本快照；项目文件引用仅含相对路径和版本摘要，编辑器选区则携带用户显式提交的文本和行号。回复只返回错误或收据，不回显附件正文。每条最多四项；合计字节、权限与文件版本由接收端检查。

## 验收条件投影

`BrowserGoalVerification.criteria` 可携带 [Runtime 验收归约](../../runtime/src/verification-report.ts)的条件和观测值。可选的 Run 身份与序号定位已提交观察。没有指标时不填充数值。Runtime 内部的 Goal 级验收条件账本与验证证据记录不进入该 wire 契约，浏览器路由只投影既有字段。

## 会话生成明细

会话指标按[聚合口径](../../session-metrics/notes/overview.md)传输已计入调用的生成总量与明细。缺少推理计量时两项拆分均为 null。


### 监督环境

SupervisionCommand 与 SupervisionSnapshot 是环境和连接的 Desktop 边界。命令允许显式更新凭据；快照不含凭据。

SupervisionBrief 在草稿与确认之间共享目标、准确文件路径、逐项检查和 Turn 上限。SupervisionDeskState 按环境返回对话、决定与交付状态。

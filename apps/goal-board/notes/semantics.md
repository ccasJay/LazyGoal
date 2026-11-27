# Goal Board语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| Thinking effort | 当前模型声明支持时可在输入栏选择，作用于发送所创建的 Run；推理身份由草稿或 Goal、供应商、连接名与模型 ID 组成，同一 Goal 续发新 Run、目录短暂刷新或草稿创建同模型 Goal 时保留选择，切换 Goal 或模型后回到 Default。 | [Goal Board](../README.md) | [推理偏好](../src/hooks/useSessionModel.ts) |
| 运行中工具栏 | 权限与模型工具组沿用待发送态的位置；停止按钮占用发送位置。 | [Goal Board](../README.md) | [会话视图](../src/components/GoalSession.tsx) |
| shadcn UI | 官方 Radix 组件源码、Tailwind 样式与 LazyGoal 品牌语义变量；通用交互不重复自制。 | [Goal Board](../README.md) | [组件配置](../components.json)、[品牌主题](../src/ui.css) |
| 共享样式体系 | 主题变量映射到 shadcn 与跨视图模式；灰白界面和轨迹事件各自使用语义色。 | [Goal Board](../README.md) | [共享样式说明](./overview.md#共享样式体系)、[主题](../src/ui.css)、[模式](../src/patterns.css) |
| 底部指标行 | 输入框下方独立展示 Goal 聚合指标；窄屏横向滚动，Popover 展示当前 Run 状态与完整计量说明。 | [Goal Board](../README.md) | [SessionMetricsBar](../src/components/SessionMetricsBar.tsx)、[模块说明](./overview.md) |
| 历史执行折叠 | Run 默认全部展开；折叠后只保留 Run 标题行，不再保留部分来源。折叠状态按 Run 身份记录，追加内容与结算不覆盖用户选择。 | [Goal Board](../README.md) | [SessionTimeline](../src/components/SessionTimeline.tsx) |
| 阅读与跟随 | Activity 窗口持有自动滚动状态；暂停滚动仍接收末尾窗口的新回答与终态并保留锚点，有更新方向缺口的历史页只累计提示。未读按新增来源水位计数，显式跳转回到最新。滚动恢复、锚点采集与程序滚动标记由同一 Hook 持有。 | [Goal Board](../README.md) | [Activity 窗口](../src/activity-page-window.ts)、[滚动 Hook](../src/hooks/useActivityScroll.ts) |
| 模型无响应提示 | 模型六十秒无新公开响应时提示；显示来源时长与最近观察时间，不自动取消或重试。 | [Goal Board](../README.md) | [执行进度](../src/execution-progress.ts) |
| Workspace shell | 当前工作区的紧凑导航、详情、Goal 搜索与可收起最近列表；无会话时显示 Architecture 首页，标志、面包屑与关闭会话都回到该首页。侧栏可隐藏及拖动调宽，折叠状态与活动视图保存在工作区偏好 Cookie 中。 | [Goal Board](../README.md) | [WorkspaceShell](../src/components/WorkspaceShell.tsx)、[ResizableSidebar](../src/components/ResizableSidebar.tsx) |
| Architecture 层级投影 | 从文件边和当前层级派生可见节点、同层箭头与跨层入口；按组件 `sourceRoot` 计算目录，根 `src` 组件与分组同级，概览端点沿父链聚合；两端在层内画箭头，仅一端在层内进入入口，同一节点内部留待下钻，原始文件对不丢失。 | [Goal Board](../README.md) | [层级投影](../src/archviewer/architecture-graph.ts)、[模块说明](./overview.md#页面交互) |
| Architecture 画布布局 | 按强连通分量与最长路径分层，每个依赖层按稳定顺序横向排成一行；同排相邻节点从侧边直连，被中间节点遮挡的长边沿行间隙绕行、命中点与违规徽标跟随绕行通道并按空隙收缩命中区，同一对节点的双向长边分走行上方与下方通道，其余边自上而下带方向箭头；缩放只改变画布表面。 | [Goal Board](../README.md) | [画布布局](../src/archviewer/architecture-layout.ts)、[画布](../src/archviewer/ArchitectureCanvas.tsx) |
| Architecture 画布平移与缩放 | 拖动空白处双向平移，在画布内向上或向下滚动以光标为中心放大或缩小。画布范围有限，节点和连线可点击，滚动位置沿用浏览现场保存。 | [Goal Board](../README.md) | [画布](../src/archviewer/ArchitectureCanvas.tsx)、[工作区](../src/archviewer/ArchitectureWorkspace.tsx) |
| Architecture 页面 | 工作区无会话时的首页：概览、下钻、点击锁定明细与缩放；双击或 Enter 下钻，Back 与面包屑返回。 | [Goal Board](../README.md) | [页面](../src/archviewer/ArchitecturePage.tsx)、[工作区](../src/archviewer/ArchitectureWorkspace.tsx) |
| Architecture 文件指标 | 文件节点在文件名右侧显示最高 CRAP 标签（最多一位小数），无指标时不显示；源码变化后标签追加 `· Stale`，详情保留原分数与采集时间并说明变化，旧快照无指纹时显示 `Source version unknown`；单击文件显示 File details 与函数、复杂度、覆盖率摘要；可采集组件可由工具栏启动 Refresh metrics，采集期间保留旧指标，成功后画布标签与详情一起更新并清除 stale 标记。 | [Goal Board](../README.md) | [工作区](../src/archviewer/ArchitectureWorkspace.tsx)、[画布](../src/archviewer/ArchitectureCanvas.tsx)、[采集状态](../src/archviewer/architecture-metrics-refresh.ts) |
| Architecture 源码预览 | 从文件明细的导入方、调用方或声明方打开只读源码片段，突出模块路径、`invoke` 调用、`mod` 声明、`use` 路径或 `impl` 所在行；Tauri 文件对显示 `Tauri command`，Rust 模块显示 `Rust module`，`use` 依赖显示 `Rust use`，trait 实现显示 `Rust implementation`；弹窗标题分别为 **Call source**、**Module source**、**Use source**、**Implementation source**，普通导入为 **Import source**；同一文件对的多种关系各显示一条记录；关闭后回到原层级、选择与焦点，引用消失时提示刷新。 | [Goal Board](../README.md) | [源码预览](../src/archviewer/ArchitectureReferenceDialog.tsx)、[模块说明](./overview.md#页面交互) |
| Architecture Rust 成员与外部节点 | Rust 文件详情列出公开函数名与行号，Tauri 命令带标记；Rust 组件内显示源码实际引用的外部 crate 节点，详情含实际包名与引用方文件。 | [Goal Board](../README.md) | [工作区](../src/archviewer/ArchitectureWorkspace.tsx)、[投影](../src/archviewer/architecture-graph.ts)、[模块说明](./overview.md#页面交互) |
| Architecture 箭头显示 | 默认开启；关闭后隐藏同层箭头，改由来源节点出站、目标节点入站的菜单进入同一连接，明细、计数、布局与选择保持不变。 | [Goal Board](../README.md) | [画布](../src/archviewer/ArchitectureCanvas.tsx)、[工作区](../src/archviewer/ArchitectureWorkspace.tsx) |
| Architecture 依赖聚焦 | 选中节点后可开启 Focus dependencies，只渲染与该节点直接相关的同层连线、违规徽标和跨层入口，隐藏箭头时菜单使用同一批连接键；工具栏显示聚焦对象，查看明细与源码预览时保持锁定，布局与节点位置不变；刷新后节点存在则保留并按新图重算，下钻、返回、离开页面或节点消失时自动退出，且不进入浏览记录。 | [Goal Board](../README.md) | [画布](../src/archviewer/ArchitectureCanvas.tsx)、[工作区](../src/archviewer/ArchitectureWorkspace.tsx)、[模块说明](./overview.md#页面交互) |
| Architecture 刷新 | 已有成功结果时保持画布挂载；成功替换图数据并按稳定 id 保留层级与选择，连接消失时清除选择，层级消失时回到最近仍存在的父层，缩放、滚动位置与箭头开关不变；失败保留上一份图并提示重试，首次加载失败仍显示整页错误。 | [Goal Board](../README.md) | [页面](../src/archviewer/ArchitecturePage.tsx)、[工作区](../src/archviewer/ArchitectureWorkspace.tsx) |
| Architecture 源码变更提示 | 扫描范围内的源码变化由一个只读元数据摘要标识；页面在已有成功图时最多每 5 秒检查一次，单请求在途，版本不同时显示 Architecture update available 并暂停检查；检查结果只对发起它的那次成功加载有效，点击提示才重新扫描，刷新成功后旧结果失效并立即再检查，检查失败重试，刷新失败保留旧图与提示。 | [Goal Board](../README.md) | [更新检查](../src/archviewer/architecture-source-updates.ts)、[页面](../src/archviewer/ArchitecturePage.tsx)、[模块说明](./overview.md#页面交互) |
| Architecture 浏览现场 | 按工作区根目录在独立 Cookie 中保存当前层级、选择、缩放、箭头开关与滚动偏移；打开 Goal 返回、整页重载或同一工作区换端口后恢复，保存的层级或连接消失时沿用刷新回退规则，记录无效或工作区身份未就绪时不套用旧位置；只有产生过新操作的标签页才回写记录，未操作标签页不会覆盖其他标签页的最新位置。 | [Goal Board](../README.md) | [浏览记录](../src/archviewer/architecture-view-state.ts)、[工作区](../src/archviewer/ArchitectureWorkspace.tsx)、[模块说明](./overview.md#页面交互) |
| Architecture 违规提示 | 从文件边违规计数派生连线与菜单标记；应用→包与包→包共用明细原因，规则无效时提示无法检查。 | [Goal Board](../README.md) | [画布](../src/archviewer/ArchitectureCanvas.tsx)、[工作区](../src/archviewer/ArchitectureWorkspace.tsx)、[投影](../src/archviewer/architecture-graph.ts) |
| Goal 列表不可读提示 | 服务端报告存在无法读取的历史 Goal 时，搜索面板显示说明条并保留可读 Goal；列表读取失败在同一面板显示错误与 Retry。 | [Goal Board](../README.md) | [GoalSearch](../src/components/GoalSearch.tsx)、[模块说明](./overview.md) |
| Settings page | 侧栏底部进入 Provider 管理和外观设置，切换时保留当前会话。 | [Goal Board](../README.md) | [SettingsPage](../src/components/SettingsPage.tsx)、[模块说明](./overview.md) |
| Activity 宽度 | Standard 按可用空间收窄并限制最大宽度，Wide 填满可用空间；同一偏好作用于活动区和输入区，保存在浏览器 Cookie 中。 | [Goal Board](../README.md) | [WorkspaceShell](../src/components/WorkspaceShell.tsx)、[模块说明](./overview.md#页面交互) |
| Wire DTO 消费 | 页面消费 web-contracts 的 DTO 与边界读取器；在线模型列表由生成绑定校验并剥离未知字段，其它响应继续使用 guard。 | [Goal Board](../README.md) | [模块说明](./overview.md)、[Web 传输契约](../../../packages/web-contracts/README.md)、[Provider 模型 API](../src/api.ts) |
| Session view | 首屏并行读取不含历史的 Goal 状态与固定水位 Activity 页；完整会话按需用于 Plan、Trajectory 和 Goal details。 | [Goal Board](../README.md) | [useGoalSession](../src/hooks/useGoalSession.ts)、[模块说明](./overview.md) |
| SessionTimeline | 按服务端 Run 内位置合并稳定来源身份，单列呈现消息、候选预览、活动事实、Run 边界与终态；候选按 `previewId` 在原展示身份转为正式消息，推送已带正文时不需要 Activity 即可完成同一交接。 | [Goal Board](../README.md) | [投影](../src/session-timeline.ts)、[视图](../src/components/SessionTimeline.tsx) |
| 固定 Activity 页 | 有界正文／安全活动读取带固定水位和 cursor；打开后自动预取更早页（5,000 项预算），超出预算后滚动到顶部继续读取。 | [浏览器服务边界](../../../packages/browser/README.md) | [Activity API](../../../packages/browser/src/browser-goal-routes.ts)、[页面说明](./overview.md) |
| 输出速率展示 | 显示已结束模型调用的端到端输出速率；在调用完成事实更新后刷新。 | [Goal Board](../README.md) | [模块说明](./overview.md) |
| 交互区域 | 按已提交等待种类分派的统一决定区：结构化问答导航与审阅、工具能力与期限审批、未知结果恢复。 | [Goal Board](../README.md) | [InteractionRegion](../src/interaction-panel.tsx) |
| 交互提交状态 | 从控制意图派生的展示阶段（编辑、提交中、待核验、已受理、失效）；冻结身份只用于核验与原身份重试，不再维护第二份状态机。 | [Goal Board](../README.md) | [interaction-state.ts](../src/interaction-state.ts)、[控制 reducer](../src/control/reducer.ts) |
| 控制 reducer | 页面唯一的 `ControlState`：权威快照、意图生命周期、工具活动、独立资源与失效作用域。 | [Goal Board](../README.md) | [reducer.ts](../src/control/reducer.ts)、[模块说明](./overview.md#控制-reducer) |
| 控制意图生命周期 | `pending → accepted → applied` 或 `rejected`／`unknown`；同一 `intentId` 保留冻结载荷，重复登记不改写。 | [Goal Board](../README.md) | [reducer.ts](../src/control/reducer.ts)、[控制命令 DTO](../../../packages/web-contracts/src/control.ts) |
| 统一核验 | 结果不明时按 `inputId` 收据、权限档位三轴与 revision、边界豁免 `id`、Goal 状态、模型选择与 `pendingAction` 重新核对；只有 `not_applied` 允许原身份重试。 | [Goal Board](../README.md) | [verify.ts](../src/control/verify.ts) |
| 权限档位入口 | 工作区级三轴档位选择：按钮显示当前档位，展开后展示 Sandbox／Approvals／Reviewer 真实取值；提交携带 `expectedRevision`，冲突展示服务端当前档位与 revision 并保留重试。 | [Goal Board](../README.md) | [PermissionControl](../src/components/PermissionControl.tsx)、[档位映射](../src/permission-profile.ts) |
| 边界豁免 | 越界后持续放行的网络与文件范围；展示 `network`、`extraFiles` 的路径与读写方向、作用域与状态。撤销后同一越界重新进入裁决，Tool 级授权不再展示。 | [Goal Board](../README.md) | [usePermissions](../src/hooks/usePermissions.ts)、[Goal details 面板](../src/panels.tsx) |
| 权威控制快照 | `state_sync.snapshot` 与窄 HTTP 共用控制快照，按视图代次、连接与同 Goal 修订接纳。 | [Goal Board](../README.md) | [useGoalSession](../src/hooks/useGoalSession.ts)、[useRunStream](../src/hooks/useRunStream.ts) |
| 定向失效与读取 | `state_committed.changed` 与 `stream_fault.resync` 只触发声明范围的读取；需要确认等待或终态时只读窄状态。 | [Goal Board](../README.md) | [事件路由](../src/control/event-routing.ts)、[useRunStream](../src/hooks/useRunStream.ts) |
| 审批会话 | 由 `pendingAction`、同一视图与等待的预检及 `respond` 提交派生的 `unreviewed`／`reviewing`／`reviewed`／`submitting`／`accepted`／`settled`／`invalidated`／`unknown`。 | [Goal Board](../README.md) | [审批会话 selector](../src/control/approval-session.ts) |
| 工具活动生命周期 | 以 `actionId` + `executionUnitId` 聚合尝试；工具返回停在 `result_pending`，Observation 提交后进入 `observed_committed`。 | [Goal Board](../README.md) | [工具活动 selector](../src/control/tool-activity.ts) |
| 模型选择原子化 | 安全等待和终态续接复用 `model_selection`，一次提交模型切换与可选默认偏好；部分失败以子结果报告，重试复用同一意图身份。 | [Goal Board](../README.md) | [模型选择结果](../src/control/model-selection.ts)、[useModelSelection](../src/hooks/useModelSelection.ts) |
| 交互决定摘要 | 当前页面暂存已受理的非权限决定摘要；工具／沙箱授权及修订授权不保留在输入区，刷新后清空。 | [Goal Board](../README.md) | [GoalSession](../src/components/GoalSession.tsx)、[交互提交](../src/interaction-panel.tsx) |
| 交互详情读取 | 按当前 Goal／Run／交互引用读取完整问题或 Action 输入；失败保留等待并禁用依赖完整范围的决定。 | [浏览器服务边界](../../../packages/browser/README.md) | [交互详情路由](../../../packages/browser/src/browser-goal-routes.ts) |
| ActivityGroup | 从固定 Activity 页的已提交事实与安全实时事件派生的纯展示分组。同一 Action 的决策、审批、执行、重试与结果先按 Action 身份归入同一成员，再压缩同阶段内连续同工具调用，不代表 Runtime 阶段；断组由完整交错来源决定，正文、交互、未知事实与阶段边界都会断开相邻成员，隐藏正文不改变该判定。 | [Goal Board](../README.md) | [ActivityProjector](../src/activity-projector.ts) |
| 历史检索活动 | 同 Run 的请求与结果仅按 `lookupId` 归并为一条时间线活动；未命中与失败独立显示，展开详情只使用安全请求类别、固定状态说明与白名单错误码。分页缺少一侧时保留稳定身份。 | [Goal Board](../README.md) | [时间线投影](../src/session-timeline.ts)、[SessionTimeline](../src/components/SessionTimeline.tsx) |
| 活动成员状态 | 区分执行中、重试、审批等待、结果待保存、已提交失败／成功与已拒绝；展开详情按来源顺序显示该成员的授权、执行、重试与结果记录，已提交 Observation 才决定终态。组的运行状态与异常计数独立显示，结算后区分全部失败与部分失败；实时返回不标为已保存成功。 | [Goal Board](../README.md) | [ActivityProjector](../src/activity-projector.ts) |
| 活动组展开状态 | 标题单行显示动作描述与真实调用次数，混合失败组保留成功和失败计数；完整命令、结果计数与授权／执行／重试／结果生命周期只在展开详情中显示，阶段内每次调用直接显示独立图标、状态和折叠详情；Run 级多成员组展开后显示子条目，单成员组展开后直接展示详情。连续步骤使用 shadcn Trace，消息断开步骤组；普通工具在运行、等待保存结果和成功后默认折叠，显式 Think、失败、拒绝与审批等待默认展开，等待授权不能被筛选或手动折叠隐藏其 `Awaiting approval` 状态。手动开合在追加、结算与筛选时保留，异常摘要不随折叠或筛选隐藏。 | [Goal Board](../README.md) | [SessionTimeline](../src/components/SessionTimeline.tsx)、[ActivityProjector](../src/activity-projector.ts) |
| 真实阶段展示 | 只按已提交声明的真实阶段标题、身份与修订收拢连续活动；已接受阶段默认折叠，工作中与需处理的阶段展开，已归属的过程正文进入同阶段折叠项并保留组内顺序，其他正文和交互保留原位置。 | [Goal Board](../README.md) | [SessionTimeline](../src/components/SessionTimeline.tsx)、[时间线投影](../src/session-timeline.ts) |
| Live Activity | 当前 Goal SSE 的公开生成与连接状态；控制事实先进入控制 reducer，内容事实维持候选与临时正文路径。 | [Goal Board](../README.md) | [useRunStream](../src/hooks/useRunStream.ts) |
| 重连与权威恢复 | 两条流结束后由既有 800ms 循环重新订阅；不发送 `Last-Event-ID`、不请求补发，以新连接的 `state_sync` 快照或最新指标快照替换旧值与旧临时正文。 | [Goal Board](../README.md) | [useRunStream](../src/hooks/useRunStream.ts)、[useGoals](../src/hooks/useGoals.ts) |
| 临时正文来源索引 | 流式正文与公开原生思考流按 Runtime 来源键分块并有界：每块在首次产生时确定时间线顺序；未见来源只由块内位置 0 开启，已有来源按下一位置追加，已处理游标、完整重复区间与截断后的分片不改变可见文本；位置跳跃或部分重叠结束当前观察。已提交的同来源助手消息接管临时正文，Runtime 作废信号与缓存上限释放它且不因迟到帧重建。公开原生思考流通过独立 `reasoning` 通道进入时间线尾部并默认折叠呈现为 `Thinking`，不污染正式正文且不写入持久化历史。进度与工具节点使用同一观察顺序。统一以 `LazyGoal` 为发言人，当前活跃块标记 `Streaming` 并显示流式光标，已关闭未落盘正文块标记为 `Draft`。 | [Goal Board](../README.md) | [流式渲染状态](../src/streaming-render.ts)、[实时顺序](../src/live-timeline.ts)、[useRunStream](../src/hooks/useRunStream.ts) |
| Run 终态展示 | `completed` 只由 Run 标题表达，不重复独立终态行；`failed` 与 `cancelled` 保留终态行及其安全详情。 | [Goal Board](../README.md) | [时间线投影](../src/session-timeline.ts)、[SessionTimeline](../src/components/SessionTimeline.tsx) |
| 安全 Markdown | 正文与 Think 输出共用同一安全 GFM 渲染：原始 HTML 与脚本不进入 DOM，模型图片与嵌入降级为链接，代码与表格只在自身区域横向滚动。 | [Goal Board](../README.md) | [AssistantMarkdown](../src/components/AssistantMarkdown.tsx) |
| 观察同步与过期 | 订阅按 Goal 建立并先消费权威同步；断开或读取失败保留最后确认内容并标记可能过期，依赖最新状态的决定在重连并同步前不可用。 | [Goal Board](../README.md) | [观察恢复语义](../src/session-stream-recovery.ts) |
| 统一 SSE 分帧 | metrics 与 Goal 事件共用一个 `eventsource-parser` 入口，只产出事件名与 `data`；未知命名事件忽略，已接受事件的无效 JSON 或无效 DTO 结束本次生成器。 | [Goal Board](../README.md) | [SSE 分帧](../src/sse.ts)、[API 映射](../src/api.ts) |
| 重连与权威恢复 | 两条流结束后由既有 800ms 循环重新订阅；不发送 `Last-Event-ID`、不请求补发，以新连接的 `state_sync` 或最新指标快照替换旧值与旧临时正文。 | [Goal Board](../README.md) | [useRunStream](../src/hooks/useRunStream.ts)、[useGoals](../src/hooks/useGoals.ts) |
| 观察释放 | 卸载视图或切换 Goal 只回收浏览器本地的订阅、请求与合并帧；不发送 Interrupt，不撤销已受理输入，也不关闭宿主 Runtime。 | [Goal Board](../README.md) | [观察恢复语义](../src/session-stream-recovery.ts) |
| GoalSessionContext | 局部持有 Goal 窄状态、固定 Activity 页、按需完整会话及视图状态。 | [Goal Board](../README.md) | [上下文契约](../src/context/GoalSessionContext.tsx) |
| RunControlContext | 隔离支持的命令分发、控制意图状态与原子单飞防重锁；不持有普通消息队列。 | [Goal Board](../README.md) | [模块说明](./overview.md) |
| `/compact` 命令 | 续接输入框识别的无参 Slash 命令；只提交一次 `compact` 会话输入，不写入对话，失败时展示稳定原因。 | [Goal Board](../README.md) | [输入分发](../src/types.ts)、[运行命令](../src/hooks/useRunCommands.ts) |
| New Goal 草稿 | 仅保存在页面状态的未提交首个意图；提交结果不明时保留原身份，受理成功后由服务端 Goal 与 Trigger 收据接管。 | [Goal Board](../README.md) | [MessageComposer](../src/components/MessageComposer.tsx) |
| 新 Goal 输入 | 输入框只创建 Goal 并提交首个意图；Steer 与队列操作仍不提供。 | [Goal Board](../README.md) | [输入区](../src/components/MessageComposer.tsx)、[会话视图](../src/components/GoalSession.tsx) |
| 终态续接输入 | 仅在宿主投影 `continuation.available` 时出现在 Activity：手动创建、当前 Run 已结算终态且连接已确认。提交绑定该终态 Run；结果不明按原 `inputId` 核验，不自动重发；非手动来源或运行中的 Goal 不显示输入框。 | [Goal Board](../README.md) | [输入区](../src/components/MessageComposer.tsx)、[会话视图](../src/components/GoalSession.tsx) |
| Worker 状态与恢复 | 已运行 Goal 显示所属 Worker；只有 Supervisor 明确记录的待恢复 Worker 退出可继续，恢复运行中检查点要求承认未知外部效果。 | [Goal Board](../README.md) | [会话视图](../src/components/GoalSession.tsx)、[Trigger 浏览器端口](../../goal-server/src/browser-session-port.ts) |
| 会话渐进加载 | 固定水位 Activity 页支持更早与更新方向翻页；打开时自动预取更早页至 5,000 项预算（最多 50 页），超出后滚动到顶部续取；最多缓存 3 页，阅读锚点按可见项稳定身份及项内偏移恢复。 | [Goal Board](../README.md) | [Activity 窗口](../src/activity-page-window.ts)、[SessionTimeline](../src/components/SessionTimeline.tsx) |
| 会话输出消费 | 页面消费同一条 Goal SSE：保存不明的候选保持待核验；正式 Activity 以同一展示 key 替换候选；确定作废后立即移除临时正文并保留有限身份标记以忽略迟到片段。 | [Goal Board](../README.md) | [会话输出归约](../src/session-output-consumer.ts) |
| UI 验收工具 | 基于 Playwright 与独立 Fixture 模拟服务的确定性页面启动、截图、诊断、视觉回归与声明式交互流程。Fixture 支持有状态命令副作用、流式正文与工具事件推送；流程按步骤断言；连续观察记录带关键帧索引、控件位移和正文增长的报告，并分别报告流程和录制结果。Chromium 覆盖率在页面创建后、首次导航前开始采集，每个场景单独记录，映射回源码后合入 Goal Board 的 LCOV 报告。 | [Goal Board](../README.md) | [ui-harness.md](./ui-harness.md) |
| 不确定提交核验 | 受理结果不明时保留原 `inputId` 与冻结载荷，由统一核验按收据或资源身份结算；只有未应用允许原身份重试。 | [Goal Board](../README.md) | [控制核验](../src/control/verify.ts)、[运行命令](../src/hooks/useRunCommands.ts) |
| 渲染错误边界 | 会话与轨迹视图的渲染异常被边界捕获，显示错误卡与重载入口，不整页白屏。 | [Goal Board](../README.md) | [SessionBoundary](../src/components/error-boundary.tsx) |
| liveText 帧合并 | 打字机增量按帧合并后提交渲染；纯正文帧不重算已保存历史投影或活动分组，跟随与阅读锚点按布局变化统一恢复，流结束不丢字。 | [Goal Board](../README.md) | [live-text-batch](../src/live-text-batch.ts) |
| 设置页 | 设置弹窗内的 AI 供应商预设与连接列表、就地编辑页，按字段路径提交设置文件修改并呈现冲突与结构诊断；预设模型清单包含已保存、待保存和不可用状态，凭据触发自动发现，保存时批量添加可运行的模型；自定义连接可手动添加或浏览模型。已保存密钥仅显示掩码。 | [Goal Board](../README.md) | [SettingsPage](../src/components/SettingsPage.tsx) |
| 来源分组选模 | 按草稿代次或 Goal/Run 预加载目录，弹窗开关和搜索复用页面数据。设置写入和手动刷新更新目录，选型按服务端确认的连接与模型身份更新。 | [Goal Board](../README.md) | [ModelPicker](../src/components/ModelPicker.tsx) |
| Provider 动作端点 | 查询未保存或已保存连接的在线模型与测试已保存连接；设置页复用该查询自动发现或浏览模型，绑定剥离未声明字段并记录不含值的诊断，不写入设置文件。 | [Goal Board](../README.md) | [浏览器 API](../src/api.ts)、[Provider 模型绑定](../../../packages/web-contracts/src/generated/provider-models-binding.ts) |
| 轨迹概览轨道 | 50px 三轨 Sequence／Time 投影；始终填满可视宽度，Sequence 滚轮缩放不低于 Fit，右键平移、拖拽选择范围，Compact 只收窄事件标记。 | [Goal Board](../README.md) | [TrajectoryTimeline](../src/trajectory-timeline.tsx)、[投影](../src/trajectory-timeline-model.ts) |
| 轨迹查询水位与游标 | 窗口身份（Goal、Run、分类、范围、执行单元、刷新代次）变化时重置为单页并忽略遗留游标；游标请求沿用已显示窗口的 `committedThroughSequence`，游标由服务端签发并绑定 Run、水位与过滤，客户端不改写可见边界。 | [Goal Board](../README.md) | [分页读取](../src/hooks/useTrajectoryPages.ts)、[请求描述](../src/trajectory-page-request.ts)、[窗口合并](../src/trajectory-page-window.ts) |
| Run 目录分页 | Run 选择器首屏读取 100 条，`More runs` 按 offset 追加；不一次性拉取全部历史 Run。 | [Goal Board](../README.md) | [Trajectory](../src/trajectory.tsx) |
| 轨迹时间线聚合 | 头部已提交事件总数与类型分布取自服务端 timeline 聚合，不受当前事件页限制；概览轨道仍只覆盖当前事件页。 | [Goal Board](../README.md) | [Trajectory](../src/trajectory.tsx)、[轨迹 API](../src/api.ts) |
| Prompt 记录 | 模型输入按调用折叠为一条记录，消息正文只在模型输入检查器中展开，不进入主事件流。 | [Goal Board](../README.md) | [TrajectoryRecords](../src/trajectory-records.tsx) |
| 轨迹展示 Step | 列表和详情共享当前已加载事件的展示归组；筛选和未验证相邻的分页缺口不推断，归组不改写记录的 Step。 | [Goal Board](../README.md) | [展示投影](../src/trajectory-display-step.ts)、[轨迹详情](../src/trajectory-event-inspector.tsx) |
| 选中 Goal 指标 | 选中 Goal 时先读取一次累计指标，随后由指标 SSE 更新；流已产生的快照不被初始读取覆盖，删除 Goal 会移除本地指标。 | [Goal Board](../README.md) | [Goal 读取](../src/hooks/useGoals.ts) |
| 轨迹详情覆盖层 | 窄屏下详情覆盖记录列表，列表保持全宽；切换事件时旧详情立即隐藏且旧请求取消；相邻事件导航保留检查器焦点与页签偏好，直接选择事件回到 Summary。Trajectory 页不渲染输入区。 | [Goal Board](../README.md) | [详情读取](../src/hooks/useTrajectoryEventDetail.ts)、[事件检查器](../src/trajectory-event-inspector.tsx)、[样式](../src/trajectory.css) |
| Think activity | 同一 Step 内独立展示的显式思考目标、进行状态及已提交分析；可定位原轨迹。 | [Goal Board](../README.md) | [活动投影](../src/activity-projector.ts)、[轨迹详情](../src/trajectory-event-summary.tsx) |
| 审批参数编辑与审阅 | 同一工具的 JSON 参数编辑、只读预检与原／最终参数差异确认；再次编辑使旧审阅失效。 | [Goal Board](../README.md) | [交互面板](../src/interaction-panel.tsx) |
| 步骤内进度 | 当前 Run 的公开进度按真实执行单元或 Action 放入对应节点折叠内容；未保存单元显示临时步骤，无身份不猜测归属，等待或终态隐藏临时进度。最多缓存二十条，不显示独立面板或推理正文。 | [Goal Board](../README.md) | [进度投影](../src/execution-progress.ts)、[时间线](../src/components/SessionTimeline.tsx) |
| 执行过程回看 | 终态保留本次连接日志；刷新从 Activity 恢复已提交的诊断、工具生命周期和审批记录。 | [Goal Board](../README.md) | [时间线](../src/components/SessionTimeline.tsx) |
| 跨页活动上下文 | 按 Run 及阶段恢复标题，阶段／Action 来源未全部加载时保留完整性提示；相邻页合并后更新。 | [Goal Board](../README.md) | [时间线投影](../src/session-timeline.ts)、[Activity 窗口](../src/activity-page-window.ts) |
| Bash 活动标题 | 简单命令按确定性规则显示 Git 或测试操作；复杂／未知调用显示通用 Shell 标题。归组组合不同操作，命令摘要与结果留在展开详情。 | [Goal Board](../README.md) | [ActivityProjector](../src/activity-projector.ts)、[SessionTimeline](../src/components/SessionTimeline.tsx) |
| Activity 技术详情筛选 | 工具／检索摘要、公开 Think 摘要及重要状态始终可见；独立授权／执行等技术事实受开关控制。活动详情可独立展开。 | [Goal Board](../README.md) | [SessionTimeline](../src/components/SessionTimeline.tsx) |
| supervisor 标识 | 会话输入区在 Goal 持有身份时显示 Supervisor 标识；悬停或键盘聚焦显露卸任按钮，按钮在命令进行中禁用。 | [Goal Board](../README.md) | [输入区](../src/components/MessageComposer.tsx)、[会话](../src/components/GoalSession.tsx) |
| Spec 草案列表 | 详情面板按 Run 列出已提交草案；正文按需只读加载，不缓存第二份正文。 | [Goal Board](../README.md) | [草案面板](../src/spec-drafts.tsx)、[详情面板](../src/panels.tsx) |

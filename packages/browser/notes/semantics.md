# 浏览器服务边界语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 验收条件查询 | 只读展示用户要求、阶段提议和已观察的检查。 | [浏览器服务边界](../README.md) | [源码](../src/browser-goal-verification.ts) |
| BrowserSessionAccess | 短期 Bearer 能力与由其派生的非秘密 external Actor ID；Actor ID 不替代请求授权。 | [浏览器服务边界](../README.md) | [访问边界](./overview.md)、[访问能力](../src/browser-session-access.ts) |
| Bearer 头校验 | 常量时间比较 `Authorization: Bearer`；浏览器会话与桌面 sidecar 共用同一判定，不记录或回写令牌。 | [浏览器服务边界](../README.md) | [访问能力](../src/browser-session-access.ts) |
| 项目管理路由 | `GET /api/projects` 与 `DELETE /api/projects/:projectId` 只映射宿主端口结果：已打开项目摘要携带登记名称与主目录，登记表损坏返回 `500 project_registry_invalid`；关闭成功返回 `204`，仍在结算返回 `409 project_closing`，结算失败返回 `500 project_close_failed`，未知项目视为已关闭。按目录打开不再提供。 | [浏览器服务边界](../README.md) | [项目路由](../src/browser-project-routes.ts)、[模块说明](./overview.md#项目作用域路由) |
| 项目登记表路由 | 六条路由只映射宿主端口：读取登记项、创建项目、增删目录、设置主目录与按标识打开。登记项携带 `projectId`、`name`、`mainFolderId`、`folders[]`（`branch`／`missing`）与 `opened`／`closed`／`failed`／`unavailable` 及稳定原因；未登记返回 `404 project_not_registered`，项目内无该目录返回 `404 project_folder_not_found`，磁盘无该目录返回 `400 project_not_found`，没有主目录返回 `409 project_main_folder_required`，请求无效返回 `400 invalid_project_request`，登记表损坏返回 `500 project_registry_invalid`。 | [浏览器服务边界](../README.md) | [登记表路由](../src/browser-project-registry-routes.ts)、[模块说明](./overview.md#项目作用域路由) |
| 项目作用域 Goal 路由 | 按路径 `projectId` 解析 Goal API 端口；项目段后的 `/api/...` 原样复用，`/goals/...` 简写补上 `/api`；未打开或正在关闭返回 `project_not_open`，解析、投影与 SSE 编码不另建实现。 | [浏览器服务边界](../README.md) | [项目路由](../src/browser-project-routes.ts)、[模块说明](./overview.md#项目作用域路由) |
| 项目附加路由 | `createExtraRoutes(projectId)` 返回带前缀的路由组，追加到同一项目子应用；用于接入 workspace、轨迹、模型输入、Spec 草案与指标等只读路由。 | [浏览器服务边界](../README.md) | [项目路由](../src/browser-project-routes.ts) |
| Run 写入审阅 | 在同一提交水位配对文件工具和 Observation；同路径版本必须首尾连续。Activity 摘要用同一规则计入删除、去掉同内容与回退；范围不完整不报零。 | [浏览器服务边界](../README.md) | [审阅路由](../src/browser-run-changes.ts) |
| Goal 当前文件变化 | 仅 Desktop。宿主按授权执行根发送临时失效提示，不转发操作系统事件、正文或宿主绝对路径；实际内容以受保护的 GET 为准。 | [浏览器服务边界](../README.md) | [文件路由](../src/browser-goal-files.ts)、[当前文件变化](./overview.md#当前文件变化) |
| Goal 当前文件编辑 | 仅在 Desktop 为预检通过的冻结执行根内已有文本签发保存版本。预检不替代保存前的独立复核；macOS 打包版可在 APFS 上原样保留 Finder 标签和备注，其他扩展元数据仍拒绝替换。上一版来自项目私有恢复副本，不当作 Run 证据。 | [浏览器服务边界](../README.md) | [文件路由](../src/browser-goal-files.ts)、[提交和恢复](../src/goal-file-editor.ts)、[macOS 文件编辑元数据](./overview.md#macos-文件编辑元数据) |
| Goal 列表响应 | 可读取的 Goal 摘要与因本地快照不兼容而无法读取的历史 Goal 数量；单条不可读快照不使整份列表失败。 | [浏览器服务边界](../README.md) | [Goal Routes](../src/browser-goal-routes.ts) |
| 共享命令合同解析 | JSON 请求体经 web-contracts 严格命令合同解析，route 只保留 wire ID、路径身份、跨字段关系与 HTTP 错误映射。 | [浏览器服务边界](../README.md) | [Goal Routes](../src/browser-goal-routes.ts) |
| BrowserGoalCommandService | 未迁入统一 inputs 入口的管理命令适配；Desktop 等待点选模由当前执行所有者复核修订及 blocked 状态，过期命令保持拒绝；Supervisor 与权限命令复用 Runtime。 | [浏览器服务边界](../README.md) | [模块说明](./overview.md) |
| BrowserGoalSessionPort | Browser 委派 Runtime 会话所有者的窄端口：创建、统一输入、收据查询、安全状态与 Goal 事件；Browser 不持有账本、队列、执行名额或后台推进。 | [浏览器服务边界](../README.md) | [Browser Session Port](../src/browser-session-port.ts) |
| compact 会话输入 | 只携带目标 `runId` 的整理命令；不写入对话、不建 Run，无法切换窗口时返回 `context_compaction_unavailable`。 | [浏览器服务边界](../README.md) | [模块说明](./overview.md) |
| Interaction view projection | 当前等待的类型化摘要：种类（`question`、`action_approval` 或 `action_recovery`）、稳定 `interactionId`、可用决定与字段级截断标记；完整请求正文由交互详情读取按同一引用提供，不在会话摘要中复制。 | [浏览器服务边界](../README.md) | [Session Projection](../src/browser-projection.ts) |
| Interaction details route | 按当前 Goal／Run／交互引用读取完整问题或 Action 输入；PTC 子操作按其真实 Action 身份寻址，父程序身份随详情给出；不匹配返回稳定错误且不推进等待。 | [浏览器服务边界](../README.md) | [Goal Routes](../src/browser-goal-routes.ts) |
| Session output projection | Runtime 的类型化会话输出投影为单一 Goal SSE：权威控制快照、输入结果、控制事实与内容事实；正式正文通知保留用途和同源键，使客户端可抑制检查点与实时预览的短暂重复。 | [浏览器服务边界](../README.md) | [Browser Session Port](../src/browser-session-port.ts) |
| 控制快照投影 | `state_sync` 与窄 HTTP 从同一次 Snapshot 读取投影。SSE 无法与同步事件的 Goal、Run 和修订对齐时省略组合快照。 | [浏览器服务边界](../README.md) | [Browser Session Port](../src/browser-session-port.ts) |
| 提交作用域投影 | `state_committed.changed` 从提交批次的来源事件类型映射；授权撤销只声明 `grants`，无法识别时保守声明 `session`。 | [浏览器服务边界](../README.md) | [Browser Session Port](../src/browser-session-port.ts) |
| Observation 提交投影 | 已提交 `observation_recorded` 边界额外投影 `observed_committed` 工具活动，使工具返回与已保存结果分离。 | [浏览器服务边界](../README.md) | [Browser Session Port](../src/browser-session-port.ts) |
| 流故障投影 | 缺口、读取失败与背压映射为带稳定 `code` 与 `resync` 的 `stream_fault`；不得伪装为 Run 终态。 | [浏览器服务边界](../README.md) | [Browser Session Port](../src/browser-session-port.ts) |
| 正式消息位置投影 | 状态摘要、消息读取和提交通知保留消息身份及 Snapshot 保存的 Run 事实锚点位置。 | [浏览器服务边界](../README.md) | [Browser Session Port](../src/browser-session-port.ts) |
| Goal Session state view | `?view=state` 从 Snapshot 投影当前执行、等待、队列、控制与管理状态；消息／步骤／阶段历史明确由 Activity 提供。 | [浏览器服务边界](../README.md) | [Session Projection](../src/browser-projection.ts) |
| Activity history page | 固定每个 Run 的消息数量、末消息身份与提交序号，按稳定位置返回最多 100 项、双向 cursor 及首尾未加载范围。 | [浏览器服务边界](../README.md) | [Session Projection](../src/browser-projection.ts) |
| Activity message purpose | 助手正文公开区分过程、答复和通知；用途取自已保存字段，仅阶段执行期间的过程消息按已提交位置附带阶段身份。 | [浏览器服务边界](../README.md) | [Session Projection](../src/browser-projection.ts) |
| Activity stage target | 仅已提交的 `run_stage_declared` 事实公开有界阶段目标；其他事实不携带标题载荷。 | [浏览器服务边界](../README.md) | [Session Projection](../src/browser-projection.ts) |
| Activity tool state | Activity 事实按其所属已提交动作附带最小工具状态白名单：工具身份、执行状态、审批状态、白名单输入与结果摘要、恢复尝试、按来源顺序排列的授权／执行／重试／结果生命周期、修订与恢复引用、PTC 父身份，以及已验证的断组边界；同一 Action 的决策与审批事实也携带该状态，供前端折叠为一个活动；原始参数、Observation 正文与 reasoning 不投影。 | [浏览器服务边界](../README.md) | [Session Projection](../src/browser-projection.ts) |
| Activity think summary | Activity 页从已提交 Think 事实投影既有获准摘要与已提交输出，作为独立原子项参与排序与分页，并附带执行单元定位引用以支持 Trajectory 详情入口；阶段归属取自请求位置的已提交阶段事件。 | [浏览器服务边界](../README.md) | [Session Projection](../src/browser-projection.ts) |
| Activity route access | Activity 与窄状态读取由同一 Host、Origin、Bearer 边界保护，授权失败发生于数据读取之前。 | [浏览器服务边界](../README.md) | [Goal Routes](../src/browser-goal-routes.ts) |
| Safe live activity projection | 白名单公开的 Goal 范围 SSE 活动、`state_sync`／`input_result` 与 ExecutionStream 来源身份；与 Trajectory 标识空间分离。 | [浏览器服务边界](../README.md) | [Browser Session Port](../src/browser-session-port.ts) |
| Goal SSE 传输生命周期 | Goal 事件由 Hono `streamSSE` 以 `event: update` 写出；断开、正常结束或迭代失败结束响应并只释放一次本连接订阅，保留禁用缓存与代理缓冲的传输头；慢客户端由有界队列关闭订阅，连接可能保持到客户端断开。 | [浏览器服务边界](../README.md) | [Goal 事件路由](../src/browser-goal-routes.ts)、[Browser Session Port](../src/browser-session-port.ts) |
| Provider 动作端点 | 在线列模型与按连接名连接测试两个只读接口；连接测试使用可取消请求并仅以非空在线目录判定成功，不写入设置文件。由宿主校验 `Origin` 与 Bearer 令牌。 | [浏览器服务边界](../README.md) | [Goal Routes](../src/browser-goal-routes.ts)、[Provider 端口](../src/browser-goal-routes.ts) |
| 创建时选模 | 直接创建和 `create_session` 只把显式给出的连接名与模型 ID 传给宿主会话端口解析；省略时创建不带选型的 Goal。 | [浏览器服务边界](../README.md) | [Goal 路由](../src/browser-goal-routes.ts) |
| 当前模型投影 | 从 Goal Snapshot 投影的模型标识，随窄状态提交。 | [浏览器服务边界](../README.md) | [Goal 投影](../src/browser-projection.ts) |
| Model source dimension | 模型目录携带的来源列表与按连接名 `name` 读取指定来源目录的能力；组合根只投影启动连接。 | [浏览器服务边界](../README.md) | [Model Catalog Projection](../src/browser-model-catalog.ts) |
| Provider model preview | 受宿主授权保护的未保存连接查询与已保存连接测试，不写入设置文件。 | [浏览器服务边界](../README.md) | [Goal Routes](../src/browser-goal-routes.ts) |
| Think session projection | 从已提交请求与完成事实配对的独立 Think 展示成员，保留原 Step 序号与有界分析。 | [浏览器服务边界](../README.md) | [Session Projection](../src/browser-projection.ts) |
| Approval review route | 受保护的只读审批预检接口；返回原／最终参数与能力范围，不保存批准也不解除等待。 | [浏览器服务边界](../README.md) | [Goal Routes](../src/browser-goal-routes.ts) |
| Goal 详情计数 | 当前 Run 步数和历史 Run 总数取自窄状态，同次控制快照还提供消息总数。投影不要求读取完整历史。 | [浏览器服务边界](../README.md) | [窄状态投影](../src/browser-projection.ts)、[控制快照](../src/browser-session-port.ts) |
| 当前 Run 错误摘要 | 窄状态中的已保存失败原因；只属于当前 Run，不读取历史或暴露供应商原始响应。 | [浏览器服务边界](../README.md) | [模块说明](./overview.md) |
| 实时模型进度 | SSE 公开模型开始的真实来源时间和已知调用元数据；Bash 活动只附带有界命令摘要。 | [浏览器服务边界](../README.md) | [Browser Session Port](../src/browser-session-port.ts)、[Session Projection](../src/browser-projection.ts) |
| 执行诊断摘要 | 已提交纠错、请求失败、检索和审批事实的白名单摘要；同一 Action 的授权、执行、重试与结果按来源顺序折叠，工具保留真实 Stage 关联，可跨刷新读取。 | [Browser](../README.md) | [Activity 投影](../src/browser-projection.ts) |
| 历史检索关联 | 四种已提交检索事实携带共同 `lookupId`，请求只公开枚举生成的类别，失败只公开白名单错误码；不复制查询、命中或原始错误消息。 | [Browser](../README.md) | [Activity 投影](../src/browser-projection.ts) |

| Activity Run 终态摘要 | 按所属 Run 与固定提交水位投影受限代码和固定说明，不公开原始异常，原因缺失时省略。 | [Browser](../README.md) | [Activity 投影](../src/browser-projection.ts) |
| Activity 文件产物 | 在已结算 Run 的固定提交水位内汇总成功文件工具写入的相对路径，补丁删除移除条目。本机操作复核当前文件。 | [Browser](../README.md) | [产物来源和操作](../src/browser-run-artifacts.ts) |
| 用户中断状态 | 已受理到取消结算的两阶段记录及未知工具效果，不含模型收尾。 | [Goal Runtime](../../runtime/README.md) | [Runtime 中断语义](../../runtime/notes/overview.md) |
| Activity grouping context | 从已提交声明提取有界阶段目标，按 Run 及阶段／Action 提供本页完整性。 | [浏览器服务边界](../README.md) | [Session Projection](../src/browser-projection.ts) |
| 程序活动预览 | 同一项目、Goal、Run 的 Activity 水位内，由已提交程序身份和调用序号关联。仅按需返回有界父程序源码、已提交返回或白名单错误说明及子工具摘要，不修改执行状态。 | [浏览器服务边界](../README.md) | [预览路由](../src/browser-trajectory.ts)、[程序投影](../src/browser-projection.ts) |
| 轨迹 Run 顺序 | 归档顺序与 Activity 一致，目录按新到旧分页不改变 `runOrder`；直达历史事件页也携带该序号。 | [浏览器服务边界](../README.md) | [轨迹路由](../src/browser-trajectory.ts) |
| 轨迹模型响应 | 详情与独立载荷只返回公开消息；模型输入预览、搜索与详情同样排除原生回放。 | [浏览器服务边界](../README.md) | [轨迹路由](../src/browser-trajectory.ts)、[模型输入](../src/browser-model-input.ts) |
| 轨迹查询水位 | 轨迹首屏固定 `committedThroughSequence` 与被放弃事实序号并随请求传递；后续页、详情、单元与时间线在同一可见边界内解释。 | [浏览器服务边界](../README.md) | [轨迹路由](../src/browser-trajectory.ts) |
| 轨迹不透明游标 | 绑定 Run、水位与过滤条件；跨水位或跨过滤复用返回 `invalid_trajectory_cursor`，不静默改写可见边界。 | [浏览器服务边界](../README.md) | [轨迹路由](../src/browser-trajectory.ts) |
| 轨迹执行单元查询 | 定位只返回首条已提交序号；单元分页只返回显式携带该 `executionUnitId` 的事件，不混入上下文邻居。 | [浏览器服务边界](../README.md) | [轨迹路由](../src/browser-trajectory.ts) |
| 轨迹时间线聚合 | 按固定水位分桶返回事件计数与类型分布，不加载事件正文；超出上限返回 `trajectory_timeline_too_large`。 | [浏览器服务边界](../README.md) | [轨迹路由](../src/browser-trajectory.ts) |
| supervisor 管理命令 | 提升与卸任经 Goal 管理服务串行执行；单例查询跟随当前 API 端口的数据所有者。Run 不在边界、已有其他 supervisor 或宿主未装配角色时返回稳定拒绝码。 | [浏览器服务边界](../README.md) | [管理服务](../src/browser-goal-command-service.ts)、[路由](../src/browser-goal-routes.ts) |
| 已提交草案读取 | 会话投影 `specDrafts` 摘要；正文路由只服务已提交引用并核对摘要与字节数。 | [浏览器服务边界](../README.md) | [草案路由](../src/browser-run-spec.ts)、[会话投影](../src/browser-projection.ts) |
| Workspace architecture graph | 当前工作区源码组件（默认根 `src`、`apps` 与 `packages`，可由 `archviewer.json` 的 `sources` 覆盖）、`sourceRoot`、采集规则派生的 `collectable`、文件归属、公开函数摘要、TypeScript 声明与转导出摘要、已解析相对导入、Rust 关系与外部 crate；文件指标摘要携带相对当前源码的 `current`、`stale` 或 `unknown` 新鲜度；工作区根规范化为真实路径，符号链接入口不进入索引；配置无效时拒绝扫描并返回指向配置项的诊断；只做扫描与边界返回，不聚合组件连线。 | [浏览器服务边界](../README.md) | [源码](../src/archviewer/browser-architecture.ts)、[模块说明](./overview.md#工作区源码架构) |
| Architecture TypeScript members | TypeScript / JavaScript 文件的顶层函数、函数型变量、类（含构造函数与方法）、接口与类型别名的声明名、类别、1-based 行号与导出名，以及 `export … from` 转导出；条目按源码行排序，本地 `export { local as alias }` 只修饰声明的 `exportName`，不产生转导出，类型导出标 `typeOnly`。 | [浏览器服务边界](../README.md) | [源码提取](../src/archviewer/module-specifiers.mjs)、[模块说明](./overview.md#工作区源码架构) |
| Tauri command edge | 前端来自 `@tauri-apps/api/core` 的命名 `invoke`（含别名）调用与已扫描 Rust 中唯一 `#[tauri::command]` 声明按字符串命令名匹配；本地绑定遮蔽、动态命令名、缺少声明或同名声明多处时不产生边；Rust 边携带 `kind: "tauri-command"`，不参与依赖规则判定。 | [浏览器服务边界](../README.md) | [扫描](../src/archviewer/browser-architecture.ts)、[Rust 声明](../src/archviewer/rust-source.ts)、[调用提取](../src/archviewer/module-specifiers.mjs) |
| Rust module edge | 每个 Rust 根从 Cargo 库入口（`[lib] path` 或默认 `src/lib.rs`）与 `main.rs` 沿文件级 `mod name;` 构建模块树，入口文件与 `mod.rs` 在所在目录查找，其余文件在 `<文件名>/` 子目录；歧义、缺失或索引范围外不产生边，可达模块携带 `kind: "rust-module"`，不参与依赖规则判定。 | [浏览器服务边界](../README.md) | [模块树](../src/archviewer/rust-modules.ts)、[包信息](../src/archviewer/cargo-manifest.ts)、[声明提取](../src/archviewer/rust-source.ts)、[扫描](../src/archviewer/browser-architecture.ts) |
| Rust use edge | 可达模块中的 `use` 路径按 `crate` / `self` / `super` / 同包库名与完整逻辑路径解析，支持 `as` 别名与花括号分组，成员名回退到所属模块；多 crate 上下文目标不一致、外部 crate、通配、重导出与未知路径省略；边携带 `kind: "rust-use"`，与 `rust-module` 可并存于同一文件对。 | [浏览器服务边界](../README.md) | [路径解析](../src/archviewer/rust-modules.ts)、[`use` 提取](../src/archviewer/rust-source.ts)、[扫描](../src/archviewer/browser-architecture.ts) |
| Cargo package info | 从 Rust 根向上查找最近的 `Cargo.toml`，解析 `[lib] name` / `path`、`[package] name` 与直接依赖别名；库入口必须是已索引文件，没有清单时沿用 `lib.rs` / `main.rs`。 | [浏览器服务边界](../README.md) | [清单解析](../src/archviewer/cargo-manifest.ts)、[模块说明](./overview.md#工作区源码架构) |
| Rust implementation edge | `impl Trait for Type` 通过模块树与直接 `use` 绑定定位实际 trait 声明文件；多候选、未解析、只有 `impl Type` 或自引用时省略；边携带 `kind: "rust-implements"`，不参与依赖规则判定。 | [浏览器服务边界](../README.md) | [提取](../src/archviewer/rust-source.ts)、[解析](../src/archviewer/browser-architecture.ts) |
| External crate node | 源码 `use` 首段匹配当前包直接依赖时按别名聚合为 `externalCrates` 节点，携带实际包名与引用文件；仅声明未使用不进入图；节点身份为 `external:<componentId>:<alias>`，只显示在所属 Rust 组件内。 | [浏览器服务边界](../README.md) | [清单解析](../src/archviewer/cargo-manifest.ts)、[扫描](../src/archviewer/browser-architecture.ts)、[Contract](../../web-contracts/src/wire.ts) |
| ArchViewer source roots | 工作区根 `archviewer.json` 的 `sources` 清单定义扫描入口与语言；文件缺失时沿用根 `src`、`apps/<name>/src` 与 `packages/<name>/src`，显式根按 `typescript` 扫描 JS/TS 或按 `rust` 扫描 `.rs`，均跳过 `node_modules`，约定根仅扫描 `.ts` / `.tsx`；显式列出的约定根保留原组件身份与采集资格，其余根与 Rust 根作为工作区组件；无效配置指出 `sources[i]` 与字段。 | [浏览器服务边界](../README.md) | [根发现](../src/archviewer/workspace-sources.ts)、[模块说明](./overview.md#工作区源码架构) |
| Desktop 后继消息 | 现有会话输入接受明确的排队意图和队列控制，所有状态由项目 Runtime 投影。 | [浏览器服务边界](../README.md) | [Desktop API](../../../apps/goal-server/notes/desktop-api.md#项目请求) |
| Goal execution workspace mount | 端口报告 Goal 快照授权的项目目录是否仍在项目挂载列表中：`mounted`、`unmounted`（带原目录）或 `unauthorized`。会推进执行的续跑输入与 supervisor 提升在 `unmounted` 时返回 `400 goal_workspace_unmounted`，读历史不受影响；判定只看挂载列表，与目录当前是否存在无关。 | [浏览器服务边界](../README.md) | [Goal 路由](../src/browser-goal-routes.ts) |
| Goal architecture source | Goal 级架构路由的扫描根取该 Goal 快照的 `authorization.workspace.executionRoot`；执行目录不存在时返回 `503 architecture_source_missing` 与原目录，不退化为项目根。指标任务按 Goal 串行。 | [浏览器服务边界](../README.md) | [ArchViewer 路由](../src/archviewer/browser-architecture.ts)、[模块说明](./overview.md#工作区源码架构) |
| Architecture metrics refresh task | 只有显式注入采集端口的路由才接受网页采集；任务只允许采集规则支持的范围，第一个请求返回 `202 running`，同一路由实例已有任务返回 `409`，非法请求不启动采集；成功、失败与抛错都进入对应终态。桌面宿主从项目解析采集依赖，并在项目关闭时取消任务。 | [浏览器服务边界](../README.md) | [路由](../src/archviewer/browser-architecture.ts)、[采集入口](../src/archviewer/crap-refresh.ts) |
| Architecture metrics refresh status | 已装配采集端口时按范围返回 `idle`、`running`、`succeeded` 或 `failed`；成功带快照采集时间，失败带首行原因，状态只在当前路由实例内。未装配采集端口时返回 `503 metrics_refresh_unavailable`；仅提供快照读取目录不会开放采集。 | [浏览器服务边界](../README.md) | [路由](../src/archviewer/browser-architecture.ts)、[模块说明](./overview.md#工作区源码架构) |
| Architecture reference preview | 可选 `kind` 选择关系：`rust-module` 取第一处按入口与候选规则解析到目标的 `mod` 声明，`rust-use` 取第一处按模块树与同包库名解析到目标的 `use` 路径，`rust-implements` 取第一处解析到目标 trait 声明文件的 `impl`，`tauri-command` 取唯一映射的 `invoke` 调用，其余取第一处相对导入；省略时按源文件语言推断；返回引用行号与附近有限源码，未知 `kind` 返回 `400`，引用消失返回 `404`。 | [浏览器服务边界](../README.md) | [源码](../src/archviewer/browser-architecture.ts)、[模块说明](./overview.md#工作区源码架构) |
| Architecture CRAP snapshot | 按工作区数据目录保存最近一次成功采集的完整函数指标、源码 SHA-256 指纹与覆盖口径；`coverage.tool` 记录 c8，读取无效文件时忽略，不阻断架构图。 | [浏览器服务边界](../README.md) | [快照](../src/archviewer/crap-snapshot.ts)、[模块说明](./overview.md#工作区源码架构) |
| Architecture quality overlay | 只读读取当前根边界内已有的 Crapper 和 Mutator 报告；匹配只补指标，不增节点、依赖或源码入口。不执行采集。 | [浏览器服务边界](../README.md) | [质量报告导入](../src/archviewer/architecture-quality.ts)、[模块说明](./overview.md#工作区源码架构) |
| Architecture CRAP refresh | 只接受 `packages/<name>`、`apps/goal-server` 与 `apps/goal-board`；符号链接离开工作区的范围、`src` 或 `test` 直接拒绝；各范围都用锁定的 c8 采集 `<scope>/test`，Goal Board 的 Node 测试失败或报告缺少自身源码记录即中止；分析后至少一个函数需算出有效 CRAP，缺少覆盖观测的分数不发布；采集期间源码指纹变化也中止，失败保留该范围上一份成功快照。 | [浏览器服务边界](../README.md) | [刷新](../src/archviewer/crap-refresh.ts)、[计算](../src/archviewer/crap-analysis.ts)、[指纹](../src/archviewer/source-fingerprint.ts)、[模块说明](./overview.md#工作区源码架构) |
| Dependency rules | 工作区根 `architecture-rules.json` 的 `appDependencies` 与 `packageDependencies`；缺失映射视为空，未声明的来源不参加判定。CLI 要求每个实际源码包都有 `packageDependencies` 条目，架构图允许仅应用规则。 | [浏览器服务边界](../README.md) | [规则加载](../src/archviewer/architecture-rules.mjs)、[依赖检查](../../../scripts/check-dependencies.mjs) |
| Package dependency rules | 包间允许列表；同包引用豁免，空列表拒绝所有跨包出站引用；CLI 从实际源码包发现扫描范围，并要求每个包声明规则。 | [浏览器服务边界](../README.md) | [规则加载](../src/archviewer/architecture-rules.mjs)、[依赖检查](../../../scripts/check-dependencies.mjs) |
| Architecture dependency violation | 文件边违反依赖规则时的稳定标识（应用→包或包→包）；架构扫描不做聚合。 | [浏览器服务边界](../README.md) | [源码架构](../src/archviewer/browser-architecture.ts)、[模块说明](./overview.md#工作区源码架构) |
| Goal 当前文件 | 当前执行目录中的有界文本、目录页或锚定声明；不是 Run 已提交结果。 | [浏览器服务边界](../README.md) | [文件查询](../src/browser-goal-files.ts) |

## Goal 测试验收

[测试验收路由](../src/browser-goal-verification.ts)仅读已绑定执行根与 Goal 的用户要求。实际 Bash 调用必须同时有对应已提交工具结果与 Observation；再按 Run、请求位置、明确目标、退出码、测试计数与工作区版本关联。旧结果和已跳过、未提交、不完整或无法读取的情况都不补成通过。

用于聊天的架构证据版本绑定项目、Goal、物理执行根、真实源文件内容、扫描关系与生效规则。与页面轮询的源码元数据摘要分开，不因指标刷新变化；超出扫描上限或未获授权时不交付部分证据。

[测试验收路由](../src/browser-goal-verification.ts)与 Headless 共用 [Runtime 验收归约](../../runtime/src/verification-report.ts)。只核对已提交证据和明确请求的范围，不改变 Run 终态。

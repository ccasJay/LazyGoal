---
feature: codex-a2a-supervision
status: approved
risk: high
created_at: 2026-12-24
delivered_at: null
supersedes: []
superseded_by: null
---

# LazyGoal Desktop 多 Agent 监督执行框架重构

## 目标与范围

开发者先创建 Environment，在 Desktop 将仓库目标、验收条件和 Turn 预算交给 Assistant。LazyGoal 调度 Codex 分工执行、独立验收、返工与恢复，用户只需处理超出授权的决定。
首版用 TypeScript + Node.js 实现监督核心，只交付本机 Desktop、Codex App Server、内部 A2A 1.0 和 Responses API。排除外部 Agent、公开 A2A/MCP 服务、外部 Trigger 接入、协议转换网关、独立后台守护进程、第二套生产 Runtime 和旧版兼容。

## 结构图

```mermaid
flowchart TB
    User["开发者"] <--> UI["Desktop · 环境、对话、审批、交付"]
    subgraph Host["LazyGoal · TypeScript + Node.js sidecar"]
        Core["监督核心 · Goal、调度、额度、授权"] <-->|"独立查询"| Read["只读线程"] <--> DB[("SQLite · 委派、收件箱、收据、证据")]
        Core <-->|"命令与提交结果"| Write["串行写入线程"] <--> DB
        Core -->|"派发意图已提交"| Client["内部 A2A Client"]
        Client <-->|"1.0 JSON-RPC · 本机鉴权"| Adapter["A2A Server · Codex 执行适配器"]
        Adapter -->|"工具请求与当前执行身份"| Gate["宿主命令校验"] --> Core
        Core <-->|"异步子进程"| Git["隔离工作树、候选集成与独立检查"]
        Write -.->|"失联后冻结派发，重建后对账"| Core
    end
    Native["Tauri / Rust · 桌面宿主"] -->|"启动、握手、重启和关闭"| Host
    UI <-->|"认证 HTTP / SSE"| Core
    Core -.->|"超权或结果未知"| UI
    Adapter <-->|"stdio · Thread / Turn / 工具回调"| Codex["按环境托管 Codex App Server"]
    Codex --> Roles["Assistant、Supervisor、Worker、独立验收者"]
    Roles -->|"按角色选择连接和模型"| Models["Responses API"]
    Roles -->|"实现者仅写自己的 Worktree"| Git
    Codex -.->|"中断或失联"| Adapter
```

## 用户故事

- **S1** 作为开发者，我希望先登记环境资源和角色模型，以便在不同项目之间切换而不串用权限、凭据和上下文。
- **S2** 作为委托人，我希望用 Assistant 提交可核验的目标并限制 Turn，以便无人值守期间仍能控制工作范围。
- **S3** 作为仓库维护者，我希望 Supervisor 通过受控工具委派和协调多个 Worker，以便并行开发且不干扰原工作区。
- **S4** 作为运行所有者，我希望耗时操作期间仍能查看进度、暂停或取消委派，并在重启后核实结果，以便安全继续且不重复产生副作用。
- **S5** 作为交付负责人，我希望独立验收者检查实际候选版本，以便根据逐项证据决定接受或返工。
- **S6** 作为框架维护者，我希望替换 Agent Runtime 时保留监督契约，以便独立维护 LazyGoal 和自研 Harness。

## 验收标准

| ID | 故事 | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|---|
| R1.1 | S1 | 事件 | 首次启动并创建环境 | 先登记名称、主仓库、授权范围、并发上限和角色连接。每个环境持有唯一 Supervisor 身份，允许多个 Goal。切换环境和重连后按归属还原草稿、对话、进度和待决事项 | 在两个环境登记不同资源，交错创建三个 Goal。在允许四路并发的环境中，用同一 App Server 的四个隔离线程同时请求两个本机 Responses 端点，核对请求重叠、模型、凭据、工具回调与 Turn 归属 |
| R1.2 | S1、S6 | 异常 | 连接、模型能力、登记根或 Runtime 隔离条件不再满足 | 阻止受影响角色启动，显示原因与可修复项。不得暗换模型、端点、目录或降级成全工具线程 | 注入仅支持 Chat Completions 的连接、目录替换、同名异址连接、失效凭据和缺少隔离能力的二进制。核对无越权请求或工具调用 |
| R2.1 | S2 | 事件 | 用户确认 Assistant 整理的委托 | 原子登记 Goal、验收条件版本、预算、逐项检查授权和首次决策。展示目标编号、已用及剩余 Turn、各委派状态、阻塞原因和交付证据。仅待决事项主动提醒 | 同请求重送只建一个 Goal，变更内容复用请求号被拒绝。核对普通进展静默、用户拒绝及重连后决定只结算一次 |
| R2.2 | S2、S4 | 异常 | 多角色争用最后一轮或额度耗尽 | 只有成功预扣者能启动。无额度时宿主直接登记加额请求，已获准的在途轮次可收尾。拒绝不增额，批准只解锁原工作，其他 Goal 照常运行 | 让两个 A2A Task 基于同一份剩余额度并发申请，核对一次预扣、一次 `turn/start`。模拟一轮多次模型请求、中断、重复批准、重启和超时，逐笔对账 |
| R3.1 | S3、S6 | 事件 | Supervisor 收到新目标、交付、依赖或巡检发现 | 选择符合授权的角色，按并发上限派工。独立分支持有各自改动，按确切依赖版本协作。只在有新待决事实时唤醒 Supervisor | 用真实 A2A 1.0 通信和两个 Worker 并行改同仓文件。覆盖竞争承接、先发布后订阅、断流重连、循环等待和空巡检，核对负责人、唤醒次数及原分支 |
| R3.2 | S2、S3 | 异常 | 角色越权、任务串线或模型尝试代批 | 在副作用前拒绝，保留原请求和合法工作的状态。只有可信 Desktop 决定能扩权、加额或改标准 | 重放旧代授权、跨环境读取 Task、伪造 Worker 身份、越界写入和直接调用验收裁决。检查拒绝结果、磁盘与日志 |
| R4.1 | S4 | 事件 | 用户查看进度或请求暂停、恢复、取消 | 无关慢操作期间仍能读取已提交进度、响应控制请求。暂停或取消立即阻止目标委派继续派发，定向中断并在核实后结算。暂停保留工作树、收件和继续权，取消后的执行不可复活 | 分别注入 SQLite 写锁等待和 Git 子进程延迟。阻塞解除前，独立查询须返回已提交状态，控制请求须得到响应。延迟中断回执时不得提前结算。覆盖模型流、工具等待、重复取消和完成竞态，检查中断回执、同伴进度及旧按钮失效 |
| R4.2 | S4 | 异常 | 派单、执行或提交期间，数据库线程或宿主进程退出，或 A2A 连接中断 | 冻结受影响的派发与写入，恢复后先对账。复用已提交收据，保留未提交文件。无法证明结果时明确标记未知并阻止自动重做 | 模拟派发响应丢失，核对重送只建一个 Task、只预扣一次。分别中断数据库线程、sidecar 或 App Server，覆盖文件已写未回执、Git 引用更新前后、第三方推进分支和验收中断。重建 A2A 处理器后取消旧任务，验证无执行器回调时不误报停止。重复恢复后核对代次、账本、分支和副作用次数 |
| R5.1 | S5 | 事件 | 交付物按依赖集成完毕 | 从干净候选检出独立验收。Supervisor 阅读当前逐项证据后才可提交接受决定，框架复核通过后展示候选提交和证据 | 对照实际 Git 提交、每条授权检查的结果、实现与验收线程身份，确认 Worker 完成时 Goal 尚未达成 |
| R5.2 | S5 | 异常 | 集成冲突、证据缺失、检查失败、标准或依赖版本变更 | 阻止接受，标明受影响项，失效相关下游产物及旧证据。按原责任返工或显式改派，再用新验收上下文复验 | 令 B 依赖 A@1，替换为 A@2；另造同一行冲突、缺授权及过期通过回执，核对没有误合入或误验收 |
| R6.1 | S6 | 普遍 | 仅安装首版 Desktop | 无需自研 Harness、全局 Node.js 或全局 Codex 即可启动。监督核心仅依赖领域契约，替身执行器可完成同一套派工、回执与控制测试 | 检查生产依赖图、打包清单和生成契约。在清洁安装包中启动数据库读写线程、提交并重读 Goal，退出后核对进程回收。移除适配器后独立运行核心契约测试 |
| R6.2 | S6 | 异常 | 机器上存在旧数据或请求使用旧协议 | 新入口不接管旧执行、不写旧目录。显式打开不支持的格式时清晰拒绝，旧路由不能派单 | 用旧数据副本比对前后文件摘要，探测旧 URL、Trigger、启动参数及 A2A 0.3 报文。前后端旧字段引用应编译失败。向接口发送旧预算字段、额外身份字段或非法上限，核对请求被拒绝且未触发导入或执行 |

组合：在隔离的 Apple Silicon macOS 安装包中，用真实 Codex 和本机脚本 Responses 服务驱动双 Worker 开发、第一次验收失败、返工中退出并重开、恢复原委派、复验接受。核对候选提交、逐项证据、账本和用户工作区。再用获准的真实模型完成一次编码与独立验收，记录模型、版本和结果；未获授权或缺少凭据时标明未验证，不以模拟结果替代。

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| TypeScript + Node.js sidecar 负责监督决策校验与最终写入，Tauri（Rust）负责原生能力和 sidecar 生命周期 | 两种宿主接入 Codex 后耗时接近，TypeScript 可复用前后端契约、生成器和打包链 | 用 Rust 重写监督核心，或由 Agent 会话持有调度状态 |
| 首版随包固定 Codex App Server 0.180.0，按环境按需启动，角色工具使用实验性动态工具接口 | 同一运行时可承载受限决策和编码，固定版本便于验证隔离与恢复语义 | 自研 Agent Loop、Codex SDK 包装层、第二套 Agents SDK |
| 内部使用 [A2A 1.0](https://a2a-protocol.org/latest/specification/) 和 [@a2a-js/sdk](https://github.com/a2aproject/a2a-js) 1.3.0，Codex 适配器实现 AgentExecutor | 让调度与 Codex 线程协议独立演进，能用替身执行器验证 | 以 Codex 私有事件、旧 Trigger 或 A2A 0.3 作为 Agent 通信协议 |
| Provider 只接受 Responses API，按 Goal 预扣 Codex Turn | 单个 Turn 可发起多次模型请求，宿主能在轮次开始前可靠限额 | 旧请求计数、费用硬上限和本地协议转换网关 |
| 启用独立状态库和执行入口，剥离自研 Harness | 每项工作只有一个权威写入方，更换模型、线程或关闭对话不影响目标和授权历史 | 双写、自动迁移、旧版读取和运行时回退 |

### 选型依据与宿主并发

**执行负载。** 2026-12-24 在 Apple M4 上交替测试随包 Node.js 22.22.2 和 Rust 发布构建，共六轮。仅做 A2A 派单和查询时，并发数为 8，Rust 吞吐约为 Node.js 的 4.55 倍，启动更快，初始宿主内存更低。接入真实 Codex 和固定延迟 40 ms 的本机模拟 Responses 服务后，两端每批都能同时发出四个模型请求。按六轮各自的整批耗时 P50 取中位数，Node.js 为 73.3 ms，Rust 为 70.8 ms。两端共同执行的 89 项 [A2A TCK 用例](https://github.com/a2aproject/a2a-tck/tree/5e6f37c2d38eb3d7684686243c34d365c83df49b) 全部通过。以上结果仅覆盖所测场景，不代表完整协议认证、真实模型表现或正式安装包验收。

**响应性。** 写锁持续约 400 ms 时，独立读请求在 Node.js 主线程同步执行时耗时中位数为 423 ms。把读写移到同一个工作线程后仍为 422 ms，分开读写线程后降至 1.18 ms。首版按 R4.1 验收阻塞期间的响应行为，实测数值不作发布门槛。

**契约复用。** 在隔离副本中把 Assistant 的预算字段从 `maxRequests` 改成 `maxTurns`，前后端样例在编译时都能定位旧引用。更新调用方并重新生成绑定后，两端编译通过，运行时能拒绝旧字段和额外身份字段。正整数上限仍由宿主校验。

- **事件循环。** 主线程处理 HTTP/SSE、A2A、调度和 Codex 双向 RPC。通过异步子进程执行 Git 和检查，禁止在主线程同步等待数据库锁、子进程或大文件读写。耗时操作只占用相关资源，不阻塞无依赖的 Goal。
- **数据库。** SQLite 使用 WAL。每个库由独立写线程串行提交短事务，查询经独立读线程和只读连接获取已提交快照。线程间校验消息及请求归属。预算、权限、执行代次和验收依据在对应写事务内重验，读快照不能直接授权。事务内禁止等待 Git、模型、工具或网络。
- **线程故障。** 数据库线程异常退出时，显式通知相关等待方并冻结受影响的派发和写入。缺失提交应答的写入标记为结果未知，重建连接并按 R4.2 对账后再解冻。不得退回主线程同步执行或盲目重放。

### 代码基线与替换范围

以 [dev@54e6e0ce](https://github.com/ccasJay/LazyGoal/tree/54e6e0ceb9d01a350faf99cbd757e21d40cf06c4) 为实现基线。起草工作区 `fcb9fe6e` 尚无该版本的 `coordination/`、`assistant/` 和独立执行包。实施时从包含上述实现的基线核对差异，不在旧分支重造这些能力。下表路径相对仓库根，服务端短路径相对 `apps/goal-server/src/`。

本提案获批后，首版以此处的执行、预算、通信和退役规则取代[环境协作提案](../environment-goal-coordination/spec.md)中冲突的安排，保留其交付、隔离和验收语义。[旧调用方清单](https://github.com/ccasJay/LazyGoal/blob/54e6e0ce/specs/environment-goal-coordination/cutover.md)用于查漏。已归档的工作台不恢复，旧提案未完成的原生验收仍需按本规格验证。

| 现有基础设施 | 处置 | 首版归属与退出条件 |
|---|---|---|
| `apps/desktop`、`desktop-sidecar.ts`、`desktop-http.ts`、`packages/http` | 复用 | 保留 Tauri 单实例、原生目录选择、握手、重启退避、来源认证和关闭。沿用随包 Node.js 和 esbuild，单独打包数据库工作线程入口，随包提供受控 Codex，退出时回收自有线程和子进程 |
| `apps/goal-board/src/assistant`、连接设置、目录登记、`packages/web-contracts` | 改造 | 保留草稿、候选、证据和决策视图。首屏创建环境，增加 Assistant 对话、分角色选模、Turn 和恢复状态。前后端共享 `wire.ts` 类型，沿用现有生成器更新绑定，由 `contract-binding` 校验命令和快照。移除旧请求预算字段和旧会话操作 |
| `ProjectRegistry`、`AssistantHost`、`assistant/routes.ts` | 拆分 | 保留资源登记及认证入口。解除 projectId 与 environmentId 等同关系。将宿主中的 tick、run、patrol 和模型装配移出交互层，改由独立调度器管理 |
| [EnvironmentRoles](https://github.com/ccasJay/LazyGoal/blob/54e6e0ce/apps/goal-server/src/coordination/roles.ts)、`AssistantInbox`、`AssistantChecks` | 复用规则，重写存储契约 | 保留身份唯一、事务互斥、决定去重及逐项检查授权。拆开 openGoal 与默认派工，替换 chargeRequest 和每 Goal 单一模型绑定 |
| [EnvironmentDispatch](https://github.com/ccasJay/LazyGoal/blob/54e6e0ce/apps/goal-server/src/coordination/dispatch.ts)、`SupervisorSessions`、`DelegationWorkers` | 重写 | 继承派发意图、未决事件优先和执行代次校验。删除对 SessionPorts、SessionInput、SessionCheckpoint、executeRoleSession 和原 Worker 进程的依赖 |
| `coordination/supervisor-tools.ts`、`catalog-tools.ts`、`role-execution.ts`、`production-worker.ts` | 提取领域命令 | 保留操作、参数校验、授权与收据语义。退役原模型装配和工具分发，改由 Codex 动态工具调用同一组宿主命令 |
| `CoordinationMessages`、`coordination-patrol.ts`、`GoalCatalog` | 复用 | 保留收件、订阅、按条件唤醒、承接和巡检。删除 send_trigger 与 Agent 间 Trigger 报文。外部事实适配器不挂载，Trigger 名称只留给未来外部事件 |
| `DelegationWorkspaces`、`delegation-artifacts.ts`、[GoalDelivery](https://github.com/ccasJay/LazyGoal/blob/54e6e0ce/apps/goal-server/src/runtime/delivery-integration.ts)、`candidate-verifier.ts` | 复用规则，重写执行方式 | 保留 Git 身份复核、版本目录、集成收据、干净检出与逐项证据。验收者绑定当前验收尝试。移除运行路径上的 `execFileSync` 和事务内 Git 调用，按下文的意图与收据恢复 |
| `packages/storage`、`permission`、`sandbox`、`process-runtime`、`tools` | 按职责裁剪 | 保留宿主锁、事务、资源授权、受限检查器及进程监管原语。将同步 SQLite 操作移入数据库工作线程。删除旧 Goal 快照、Trigger 队列、常规编码工具的重复注册和旧进程会话控制 |
| `packages/config`、`model-catalog`、`llm-adapters`、`wire-*` | 保留连接管理，退出模型执行 | 复用具名连接、凭据引用、目录展示与能力校验。Desktop 不再发送模型请求，旧协议适配器和 Responses 客户端随 Harness 移出生产依赖，禁止协议回退 |
| `packages/agent-execution`、`agent`、`runtime`、`llm*`、`model-*`、`context-*`、`working-memory`、`prompt-*` | 抽离自研 Harness | 上述明确保留部分先归入新所有者，其余执行循环、上下文、模型调用、Prompt、原生工具链及专属测试独立维护。主仓库不再编译、安装或动态加载它们。保留可追溯 Git 基线，不要求先发布外部仓库 |
| `/supergoal`、`BrowserSessionPort`、旧 `ProjectInstance` 执行入口、`WorkerScheduler`、`TriggerStore`、Trigger Wire | 直接退役 | 删除提升和卸任、准入、IPC、重附着、旧路由、旧存储读写与专属测试。移除 `worker-process-entry.ts`、`delegation-worker-process.ts` 的打包项和资产，保留迁入新链路的故障断言 |
| Headless CLI、Harbor、file-search、ACP、GEPA/Harness2、旧维护脚本 | 脱离 Desktop | 旧 Harness 专属命令、评测运行器及其安装构建移出产品链，保留独立数据和夹具。移除只操作旧状态的重置、裁剪和诊断入口。无关独立工具保留，禁止脚本指向新库模拟旧结果 |

退役以生产依赖、动态入口、安装包、脚本、CI、契约生成与测试发现范围共同核对。移除废弃调用方和专属资产，保留仍有效的行为断言。同步各所有者 README、overview、semantics 与根入口。旧数据原地保留，新库使用独立命名空间和唯一当前格式，遇不支持的格式停止打开并说明原因。

### 环境、身份与工具

- 首次进入创建环境流程，选择主仓库、角色连接与并发上限后启用。提交 Goal 时逐项授权检查。目录只是资源；记录仓库身份、规范路径及基线提交，恢复和写入前重新核对。每个环境限制并行工作的 Worker 数，空闲时释放进程。macOS 关闭窗口只隐藏，完全退出时停止派发、记录未决状态并关闭自有进程。重开后先恢复再接新任务。
- Desktop 允许切换多个环境，Assistant 每轮只取得当前环境及用户明确选择的目标。对话摘要、草稿和待决事项由 LazyGoal 分环境保存。用户确认后才可提交。Supervisor 使用稳定环境身份，按 Goal 串行消费待决批次；不同 Goal 可并行。新 Goal 先决策，简单工作默认一个 Worker，有独立责任才增派。无新事实不调用模型。
- 宿主向角色提供按权限裁剪的参数契约。每个回调依据已认证连接、线程、Turn、调用 ID、角色、环境、Goal、委派、尝试与执行代次查找绑定，复核状态和授权。模型提供的路径、身份、版本及金额只作待校验输入。相同操作同参数返回原收据，冲突参数拒绝。工具清单不替代调用时检查。

| 角色 | 运行上下文 | 允许的操作 |
|---|---|---|
| Assistant | 按用户发言新建临时隔离线程，宿主提供必要对话和公开状态 | 整理目标、查询环境与进度、按确认提交、展示决定与证据。不得代理批准或直接派工 |
| Supervisor | 每次决策新建临时隔离线程，输入当前目标、剩余额度、未决事件和有效证据 | 查询职责、委派与控制、解除邀请、申请用户决定、集成、发起和读取验收、裁决。无 Shell 或仓库写工具 |
| 实现 Worker | 按委派隔离的持久线程，仅能写已授权 Worktree | Codex 编码工具、查询同伴、请求与承接、订阅、发布、报告阻塞。禁止自行扩权、创建框架外执行者、推进集成引用或裁决 |
| Verifier | 独立 Worker 职责，每轮新建隔离线程，不继承实现历史 | 读取候选与标准，调用宿主只读检查，提交证据引用。不能修改候选、指定任意命令或自行判定达成 |

**用户决定。** Desktop 以认证会话向宿主提交决定，绑定原提案编号、内容修订、受影响对象与有效执行身份。Codex 的命令、文件审批请求与动态工具调用分别处理。放行只覆盖原动作、参数、目录与网络范围；审批不扩大沙箱。超出环境上限直接拒绝。决定过期、已答复或运行代次改变时不得向新进程重放旧 RPC 回答。拒绝后不执行该动作，向监督层报告阻塞原因。用户可直接查看证据、作答、暂停或取消，无需再调用模型。

### 运行时与 Provider 契约

1. **装配。** Sidecar 按 Environment 启动随包、架构匹配的 `codex app-server --listen stdio://`。独立 `CODEX_HOME`、受控配置及环境变量，握手 `initialize` 后发送 `initialized`。使用同版本 `codex app-server generate-ts --experimental --out <目录>` 生成 TypeScript 类型，在进程边界校验实际消息。适配器独占 Codex 类型，监督核心只接收角色绑定、任务引用、公开进度、结果和控制回执。
2. **角色隔离。** 启用 `experimentalApi`。受限角色在 `thread/start` 显式提供 `ephemeral`、`isolatedDynamicTools`、空 `environments`、基础与开发者指令、允许的 `dynamicTools`，核对响应确实隔离。通过 `item/tool/call` 返回经校验的结果。Worker 独立核对实际工具、工作根、沙箱和继承配置，关闭绕过调度的内置派生 Agent、Goal、非授权 MCP、插件及外部网络能力。隔离失败时执行 R1.2。
3. **模型绑定。** 角色配置分开保存 runtimeId、profileId、connectionId、modelId 与配置修订，派发时冻结实际选择。通过 `modelProvider/list`、`model/list` 和受控能力探测核对可用性。支持 Codex 登录或 API 连接及符合 Responses 的自定义端点，包括 OpenRouter、OpenCode Go 的 Responses 配置。验证流式结束和工具往返，禁用静默模型替换。只支持 Chat Completions、Messages、GenerateContent 的连接不进入可选列表。
4. **恢复。** 持久 Worker 以原 Provider 和原线程 `thread/resume`。连接身份或端点变化时暂停，由用户重新选择，显式换 Provider 后新建线程并交接已确认事实。临时线程仅从宿主事实重建。原执行未核清前不得启动替代写入者。凭据轮换不改变历史归属。

兼容依据为 [App Server 协议](https://developers.openai.com/codex/app-server/)、[隔离线程定义](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/app-server-protocol/src/protocol/v2/thread.rs#L158)和 [Provider 配置](https://developers.openai.com/codex/config-reference/)。两项新增运行依赖均为 Apache-2.0，打包保留许可和适用声明。升级前重跑角色隔离、工具往返、Provider、恢复和中断测试。独立模拟实验只验证过部分接口，不能替代组合验收。

### A2A、调度与恢复契约

| 对象 | 身份与持久化规则 |
|---|---|
| Environment / Goal | 环境限定资源、凭据、角色和并发，分别绑定角色、执行实例与模型连接。监督核心持有 Goal、委派与最终裁决的权威状态，保存验收标准修订、预算、决定和交付。一个 Goal 可跨多次任务与返工 |
| Delegation / Attempt | 委派标识持续责任，尝试标识一次实际执行。改派或返工创建新尝试，旧执行代次仅可查历史。监督与交互操作各有自己的请求身份，不伪造 Worker 委派 |
| A2A Context / Task | 适配器持久化协议状态。Context 按主体和会话隔离，不能授予访问权。Task 对应一次角色工作，包括一次委派尝试或一次决策。保存端点身份、contextId、taskId、messageId 和本地派发键 |
| Codex Thread / Turn | App Server 报告实际执行状态。持久线程可承载同一责任的多次任务，一个 Task 可有多次 Turn。适配器私有记录绑定 threadId、turnId、进程代次和预扣号。单个 Turn 或 Task 完成均不裁决 Goal |
| Artifact / Evidence | A2A 传递公开结果及引用。宿主从授权工作树核验提交、文件范围与依赖版本，登记不可变交付版本。证据绑定验收身份、标准修订、逐仓候选提交及依赖快照 |

**派单。** 内部回环服务仅接受宿主登记的角色端点和短期凭据，随机端口随进程重建。WebView 不获取端点凭据，禁止按模型提供的 URL 发现或重定向。Agent Card 声明 1.0 JSON-RPC 及实际能力。所有智能角色调用经 A2A Client，包括同伴协作的转发。普通管理命令在宿主内执行，Agent 不直接调用同伴或持有其他角色令牌。只发送授权的任务材料、公开状态和产物引用，禁止转发完整推理、工具实参、原始进程事件或密钥。

**收件与幂等。** TypeScript 和 Rust 实测均出现相同 `messageId` 对应多个 Task。宿主在同一事务写入派发意图、唯一业务键和待发送记录。接收端在创建 Task 前按环境、认证主体和派发键原子去重，持久绑定内容摘要与 Task。同键同内容复用原任务，同键不同内容直接拒绝。并发重送、首个响应丢失或重启后按业务键查询，禁止重复启动或预扣。

**协议接入。** 按 Agent Card 校验输入类型，启用 `validateInputModes`。使用 `SendMessage` 的 `returnImmediately: true` 取得可跟踪任务，`GetTask` 对账。声明流式能力时用 `SubscribeToTask` 更新进度。断流重读快照，重复通知不重复唤醒，终态不回退。持久委派必须取得 Task，直接 Message 不作为完成证明。

**Goal 生命周期。** 确认委托后排队，首次监督决策开始时进入执行中。存在其他可推进责任时，局部等待只影响对应委派；全部等待依赖或需要用户决定时显示具体原因。集成就绪进入验收中，退回或候选失效回到执行中。仅当前候选获接受才能达成。取消 Goal 时停止新派发，逐项核对在途工作后结算。不可恢复且已无可行委派时记录失败原因。已达成、已取消、已失败均为终态，不因迟到报告重新启动。

**状态与控制。** 接单后由执行适配器启动 Turn，只有执行结果符合本次角色契约才返回 Completed。缺信息进入 Input Required，缺身份凭据进入 Auth Required，授权决定另走可信入口。原 Task 非终态时接受匹配的补充输入，已终态的返工另建 Task。Failed、Rejected、Canceled 分别保留原因，宿主按剩余预算和副作用决定重试、改派或交人处理。

**停止确认。** 用户暂停或取消时，宿主立即暂停目标委派的新派发，进入 `Stopping`。等待写锁时先向 Desktop 反馈处理进度，意图提交后才能确认已记录。取消经 `CancelTask` 传递。[JS SDK 在处理器重建后可能跳过执行器取消回调](https://github.com/a2aproject/a2a-js/blob/29417a5bb4038f804f310ce4fffd267a9375aa90/src/server/request_handler/default_request_handler.ts#L837-L905)，A2A 的 Canceled 不能单独证明执行已停止。

对仍在运行的 Turn，适配器按原进程代次、`threadId` 和 `turnId` 发送 `turn/interrupt`。宿主等到匹配的 `turn/completed` 或核实实际终态，并确认该次执行的子进程均已停止，才可结算。失联时按 R4.2 对账，未核清不得结算或启动替代执行者。重复请求复用收据，取消与完成竞态按已核实事实结算，保留已产生的变更。暂停后恢复在原责任上新开 Turn，若 Task 已终态则新开尝试。

**额度。** 用户提交时确认正整数 `maxTurns`。Supervisor、Worker、Verifier 及明确归属 Goal 的 Assistant 执行共享上限，每次 `turn/start` 前按 Goal 与唯一启动号原子预扣一轮；委派子限额同时检查。未委托前的对话由用户主动触发并单列，不得借其推进 Goal。无额度时保留无需模型的查询和人工决定入口。直接查询、审批答复、同轮工具往返、`turn/steer`、状态通知和恢复连接不另扣。可证明未启动才释放预扣；已启动后失败或中断仍计一轮，结果未知保持占用。额度耗尽无需调用模型即可请求用户决定。分别展示已用、占用、剩余和可得的 Token 用量，缺失显示未知，不承诺请求数或费用上限。

**额度核对。** 同一启动号按未结、已启动、已释放互斥记账。可用轮数等于上限减已启动和未结之和。例：上限为 3，Supervisor 规划和 Worker 编码各占一轮，Verifier 再用一轮后，若裁决需要新 Turn，宿主先请求加额。审批本身不扣轮次，也不重新执行前三轮。

**恢复顺序。** 先取得环境写入权并重验资源和授权，再读未结派单、任务、操作回执、Thread 历史及 Git 引用。已执行则补记结果，确认未执行才派发，仍在运行则重新观察。进程丢失不等于远端已停，SQLite 的 Working 也不能证明仍在执行。无法判断时隔离该责任，向用户展示操作对象、已知事实及待核实后果。文件核对只确认所见状态，不代替执行成功或验收；没有可靠核实方式时保持阻塞，取消请求适用上述停止确认规则。重连后拒绝旧代回调。

### 协作、独立验收与返工

- 目录保留公开请求、指定邀请和原子承接。拒绝或解除邀请后重新开放，迟到答复不可覆盖所有者。普通广播只入箱；投递新委派、定向邀请或命中等待条件才唤醒。订阅先查已发布版本。暂停只收件，等待依赖和已交付空闲分别记录。巡检合并同一批未承接请求、等待环和预算风险。
- 每个写入委派从 Goal 集成基线建立独立 Worktree，宿主按授权文件发布版本，并按仓库串行推进依赖已齐的提交。冲突停在受影响版本，上游换版时沿依赖链失效，不以 Git 可合并推定依赖仍有效。交付只更新内部集成分支。
- 创建工作树或更新引用前，先以短事务登记操作身份、资源和预期基线，再在事务外执行 Git。更新集成引用前持久化目标提交，按预期旧值有条件更新，复核后用新事务登记收据。恢复时若引用已指向目标，只补收据。若仍为原值，重验身份、授权和依赖后才可继续。若指向第三方提交，保留现场并阻止自动覆盖。
- `begin_review` 原子冻结候选和创建独立验收委派。每条标准绑定用户批准的绝对可执行路径、参数向量及登记仓库。宿主在只读、断网的干净候选上执行，每项最多 60 秒。模型不得替换命令或自报测试通过。缺授权、超时、无法隔离或证据不全时列出原因，不得通过。变更标准需要重新确认相应授权。
- 只有当前 Supervisor 在 `read_review` 后可请求 `decide_review`。提交裁决的事务再次核对当前候选、依赖、标准和全部证据。退回时附失败证据，默认保留原委派，复验更换验收线程。无需实现者聊天记录即可复查结论。

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| high | 执行模型生成的命令可能修改仓库或泄露凭据。进程共享和只读模式均不足以证明隔离 | 仅在用户授权的目录、检查和网络范围内执行。子进程环境按允许清单构造，禁止工具读取其他连接密钥、个人配置及控制令牌；必要时隔离执行进程，无法隔离时拒绝。禁止自动推送或写回用户分支 |
| high | 模型调用可能发送仓库材料并产生费用，实验性接口可能改变授权行为 | 明示目标连接与数据范围，跨端点发送、扩权、加额、变更验收条件和真实付费验证须有相应授权。日志、事件、错误及证据脱敏，绑定变化后旧批准失效 |
| high | 退出旧执行器及中断恢复涉及不可逆操作和重复执行风险 | 仅监管本实例持有的进程。不得停用未知 Goal、清理旧状态、重置工作树、删除历史交付或发布独立仓库。破坏性验证只对隔离副本执行 |

## 任务

- [x] //TODO 1. 让 Desktop 使用独立新库创建环境并管理 Responses 连接，拒绝旧格式 → R1.1、R1.2、R6.2；检查：通过读写线程创建并重开环境，比对旧库只读副本
- [x] //TODO 2. 从打包的 Codex 启动两种受限程度的角色，完成分连接工具往返 → R1.1、R1.2、R3.2、R6.1；检查：编译生成的协议类型，在双端点核对模型、工具和回调身份
- [x] //TODO 3. 让内部 A2A 提交、查询并去重一次角色任务，替身执行器通过相同契约 → R3.1、R4.2、R6.1；检查：并发重送只建一个 Task，同一派发键携带不同内容时拒绝
- [x] //TODO 4. 让 Assistant 在当前环境整理并提交经确认的目标，恢复草稿与待决事项 → R1.1、R2.1、R6.2；检查：共享契约编译、双环境切换和重复提交
- [x] //TODO 5. 让 Supervisor 在新事实到达时规划并委派，按 Turn 预扣和处理追加决定 → R2.1、R2.2、R3.1；检查：空巡检与最后一轮竞争
- [x] //TODO 6. 让首个 Worker 在隔离工作树执行、请求授权并异步发布可核实的版本 → R3.1、R3.2、R4.1、R5.1；检查：延迟 Git 时查询其他 Goal，核对发布路径与未授权写入
- [x] //TODO 7. 支持多 Worker 承接、等待、按依赖集成及冲突退回 → R3.1、R4.2、R5.2；检查：并发承接、集成引用条件更新和上游换版
- [x] //TODO 8. 在 Desktop 定向暂停、恢复与取消，处理迟到回调 → R3.2、R4.1；检查：延迟中断回执，核对停止中状态和同伴进度
- [x] //TODO 9. 在服务重建后核对未结操作、线程和工作树并处理未知结果 → R1.2、R2.2、R4.2；检查：写线程提交后丢失应答，重开核对账本和收据
- [x] //TODO 10. 用独立验收职责完成逐项核验、退回、复验和最终裁决 → R5.1、R5.2；检查：过期候选拒绝与有效证据接受
- [x] //TODO 11. 将自研 Harness 及其专属消费者移出生产链，删除旧协议、路由和打包入口 → R6.1、R6.2；检查：依赖图、命令解析和安装包入口断言
- [x] //TODO 12. 让正式 Desktop 包完成多环境监督与恢复并同步所有者文档 → R1.1、R2.1、R4.1、R4.2、R5.1、R6.1；检查：随包数据库线程启动、sidecar 冒烟、前后端类型和文档校验

实施验收沿用并改写 `coordination-roles`、`coordination-dispatch`、`coordination-messages`、`delegation-worker`、`delivery-integration`、`coordination-delivery-chain`、`desktop-assistant*` 和 `assistant-drafts` 回归。执行 `npm run check:quick`、`npm run check:dependencies`、`npm run check:docs`、`npm test`，在干净检出运行 `npm run contracts:generate -- --check` 核对制品，以 `npm run --prefix apps/goal-server build:sidecar` 和 `npm run --prefix apps/goal-server smoke:sidecar` 验证打包入口。报告新增失败、既有失败和未验证平台，浏览器预览不代替原生安装包验证。

## 执行记录

- 状态：passed
- 验证：af1c985a · 2026-12-25T11:44:51+08:00
- 结果：R1.1–R6.2：npm test（109 TS + 162 MJS，含契约一致、类型、文档、依赖）通过；Mac 正式包 verify-package（布局、签名、JIT、arm64、Codex 0.180.0、sidecar 冒烟及 7 项随包产品测试：双环境三 Goal、重开恢复、首验失败返工复验、暂停续作、预算与安全负例）通过；Tauri 固定 UI 回归通过双环境草稿切换与退出回收；gpt-6-luna 真实模型验收在同一监督实现上完成 5 Turns 并接受候选 20329f4b。
- 未决：Linux amd64 .deb 启动预览未在本机验证；最终提交上真实模型复跑因订阅上游 429 未完成，未计为新证据，沿用同实现的已通过记录。

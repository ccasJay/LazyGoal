# 沙箱执行

工作区路径边界、受限进程和平台隔离。本文描述当前实现、使用边界与限制；[公开入口](../src/index.ts)。


`@lazygoal/sandbox` 提供工作区路径边界、业务 Tool 的 macOS Seatbelt 范围、受限命令与专用 Git 执行底座，以及 PTC 专用的独立 Node.js 计算进程。它不决定 Goal 状态、Profile 授权或工具审批；PTC worker 只能通过宿主控制的管道请求业务 Tool。

`WorkspaceSandbox` 在单一主根之外可以绑定附加工作区根目录集合：目标解析后的真实路径落在任一成员内即合法，`root` 仍返回主根，相对路径仍以主根为基。附加根必须是绝对路径，空串与相对路径在构造时立即失败；与主根重复或彼此重复的条目被忽略。同步的 `validateRelativePath` 用构造期保存的词法根目录集合裁决输入路径：绝对路径落在主根或任一附加根内即通过，经 `..` 归一化后越界仍是 `absolute`，前缀拒绝规则按根目录内的残留路径判定。该词法判定不解析符号链接，真实路径越界仍由 `resolveTarget` 与 `resolveExistingPath` 负责。`matchesWorkspaceRoot` 用同一集合核对已核准计划的 `workspaceRoot`，接受规范化路径与真实路径两种写法，只做相等比较。

`isEffectiveSandboxScopeWithin` 比较两个已解析的能力范围：网络范围不能扩大，额外文件必须由相同访问方向的授权文件或目录树覆盖。它只判断集合包含关系，不替代权限档位裁决或 Seatbelt 强制执行。

`buildSeatbeltPolicy` 按 `sandboxMode` 生成文件边界：缺省 `workspace-write` 允许工作区与额外写入路径写入；`read-only` 仅保留 `/dev` 与私有临时目录可写；`danger-full-access` 放行整机读写，但仍拒绝写入工作区与用户主目录下的 `.lazygoal` 及调用方传入的 `protectedPaths`。三档都按 `network` 参数决定出站网络，`.git` 等受保护路径的写拒绝不受档位影响。传入 `additionalWorkspaceRoots` 时，这些根按主根同一档位放行读写，其 `.lazygoal` 同样拒绝写入；`resolveGitProtectionPaths` 按同样顺序解析每个根目录的 Git 元数据。

`getSandboxProtectionStatus` 报告平台是否实际强制文件与网络边界：非 darwin 或 `sandbox-exec` 不可用时 `isProtected` 为 `false`，`description` 说明边界未强制及原因，调用方不得据此宣称已隔离。

## 受限进程与 Git 执行底座

- **受限命令与进程组终止**：[restricted-process](../src/restricted-process.ts) 提取统一的受限子进程启动原语（`spawnRestrictedCommand`）。所有长进程与命令执行置于独立 POSIX 进程组（`detached: true`），两阶段终止机制（`killProcessGroup`：先发 SIGTERM，在宽限期到达后升级为 SIGKILL）确保不留孤儿僵尸进程；宽限到期后的升级信号是尽力而为，实际终止以子进程退出事件确认。受管进程的会话归属、停止请求与结算由 [进程会话运行时](../../process-runtime/README.md) 拥有。
- **Git 专用执行底座**：[git-runner](../src/git-runner.ts) 实现本地 Git 查询与写操作的隔离执行。提供 `discoverGitRepository` 发现仓库、worktree 及其实际 gitdir/common-dir 拓扑；强制固定 argv 白名单（`validateSafeGitArgs` / `validateSafeGitWriteArgs`），禁止外部选项透传。只读查询关闭 hooks 与 external diff/textconv；写操作保留仓库 hooks，并在同一受限 Seatbelt 策略内执行。macOS 上直接执行当前 Xcode Developer 目录内的 Git，并只读放行该目录，避免系统 Git 启动器在沙箱外写入 `xcrun` 缓存。执行器复核当前 Action 计划与真实元数据、worktree 目标路径；Git 元数据仅按已批准范围开放写入。普通 Bash 与受管进程会拒绝写入 `.git` 指针、真实 gitdir 和共享 common-dir，不能借用 Git Tool 的授权；`.lazygoal` 始终拒绝写入，网络强制为 none。
- **写操作排他串行化**：`GitMutex` 在当前进程内按仓库绝对路径互斥串行化写操作，杜绝 `index.lock` 并发冲突。

## Program-Triggered Computation (PTC)

PTC 由 [ProgramSandbox](../src/program-sandbox.ts) 启动固定 [worker](../src/program-worker.cjs)：每次程序创建新进程与私有临时目录，继承清洁环境，使用 [专用 Seatbelt 策略](../src/macos-seatbelt.ts) 拒绝宿主文件、网络和进程派生。JavaScript 在无宿主模块、动态代码和计时器的 VM Context 内执行，时间与随机数使用持久化固定值；程序结束只接受显式、可 JSON 序列化的返回值。Node.js 动态库由系统的只读探测枚举，探测超时只重试一次；依赖仍未完整查明时不启动 worker。Seatbelt 或资源监控不可用时拒绝执行；非 macOS 平台不执行该功能。

宿主限制源码、管道帧、返回和诊断字节，设置 Node old-space、RSS 采样和独立 watchdog。每一秒活动额度先由 Runtime 写入持久化预留事件，再继续 worker；进程退出后关闭管道并回收私有目录。业务工具仍由 Runtime 逐次授权和提交，worker 不持有工作区能力。

## 已授权工作区的普通文件句柄

[句柄校验](../src/verified-workspace-entry.ts) 由工作区文件读取和正文搜索共用。调用方提供已确认的根路径和节点身份，不能从模型填写根。保护路径的所有层级，拒绝链接与非普通文件，读前读后复核节点身份；只读入口不创建文件、不提升访问权限。Linux 从已打开目录逐段解析，macOS 在打开时拒绝路径中任一符号链接。`verifyWorkspaceRoot` 只解析真实根的节点身份；`readVerifiedWorkspaceTextFile` 复用同一路径与节点复核，在 1 MiB 上限内只读解码 UTF-8 文本，拒绝保护路径、链接、二进制、私钥块、超限、取消与根不可用，返回 `undefined` 而不泄露文件系统细节或部分正文；它不授予执行权限。Runtime 的[项目验收发现](../../runtime/src/project-acceptance.ts)使用该入口解析有界项目配置。

## 工作区增量观测

[工作区增量](../src/workspace-delta.ts) 在 Sandbox 边界内提供 `captureWorkspaceBaseline` 与 `collectWorkspaceDelta`：基线只保存根节点身份、受支持普通文件和目录的身份与修改元数据，不保存正文；增量在动作后按受控分层采集变化。工具已提供经核验的逐文件引用（`WorkspaceExactChangeRef`，形状与 `FileChangeRef` 一致）时直接生成 `source: "tool"` 的结果且不扫描工作区；没有精确引用时使用元数据基线比较。调用方可捕获基线时给出受控 `WorkspaceObservationHints { paths }`，将扫描收窄到明确的相对文件或目录前缀；提示含非法、越界、受保护或排除路径时记录 `hint-rejected` 并回退完整工作区扫描。该提示仅收窄核对范围，不授予访问权限；仓库没有常驻 OS 文件事件监听器。

变化种类区分创建、修改、删除、可靠重命名（删除与创建条目的文件节点 `dev/ino` 唯一配对）、生成物（`dist`、`build`、`out`、`target`、`generated`、`__generated__`、`.next` 目录约定）与无法安全判定的 `uncertain`。普通文本文件只在变更后按单文件、文件数与总字节预算计算 SHA-256 摘要；二进制、超限、不可读与预算不足以 `content.kind: "unknown"` 的显式原因记录，任何结果都不包含文件正文。受保护路径（`.git`、`.lazygoal`、凭据与私钥路径）不进入观测；`node_modules`、`coverage` 与 `.cache` 只记录目录元数据，发生变化时报告 `excluded-changed`；符号链接、非普通文件、硬链接和非法文件名跳过，变化时以 `uncertain` 条目与 `unsupported-entry` 报告。扫描受条目数、深度、耗时预算与逐目录稳定复核约束；根目录替换、扫描期间变化、预算不足或取消返回 `complete` 之外的覆盖度与原因，始终有界（最多 100 条条目、12 个唯一原因），不抛出异常或修改工作区。

`collectWorkspaceDelta` 还接收调用方给出的归属上下文：重叠动作、后台活动与程序内子调用分别落入 `batch`/`program` 作用域与 `batch` 归属，覆盖不完整且无并发标记时为 `uncertain`；只有顺序执行且完整覆盖的单动作保留 `action` 归属。`aggregateProgramWorkspaceDelta` 将子调用增量汇总为 `scope: "program"`、`attribution: "aggregate"` 的外层程序摘要，消费方不得把它与子调用增量重复计数。`workspaceDeltaValidationError` 校验轨迹边界上的字段、边界与路径格式。调度与归属由 Runner 注入，详情见 [Runtime 模块说明](../../runtime/notes/overview.md)。

观测范围仅包括主工作区根目录内的受支持普通文件：附加工作区根目录、工作区外路径、空目录与目录本身的增删修改、受保护路径内部以及排除目录内部都不产生条目，排除目录根元数据变化只通过 `excluded-changed` 表示可能漏检。观测不安装常驻文件事件监听器、定时器或后台轮询；动作结算后的延迟写入不会进入该次增量，而没有精确引用或受控提示时，与工具执行窗口重叠的外部并发写入只能通过顺序元数据比较被观察到，无法从内容来源上与工具副作用区分。需要严格隔离外部写入的宿主应使用精确引用、受控提示与并发/后台归属边界。Runtime 的[进展与交付物评估](../../runtime/src/progress-assessment.ts)只消费完整、单一动作归属且未省略的增量条目或精确文件引用；部分、不确定、批次、程序与聚合归属均不记作交付物，临时路径与生成目录不构成最终结果或验证债。

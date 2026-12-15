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

[句柄校验](../src/verified-workspace-entry.ts) 由工作区文件读取和正文搜索共用。调用方提供已确认的根路径和节点身份，不能从模型填写根。保护路径的所有层级，拒绝链接与非普通文件，读前读后复核节点身份；只读入口不创建文件、不提升访问权限。Linux 从已打开目录逐段解析，macOS 在打开时拒绝路径中任一符号链接。

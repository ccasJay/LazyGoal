---
feature: supervisor-goal-identity
status: proposed
risk: medium
created_at: 2026-11-17
delivered_at: null
supersedes: []
superseded_by: null
---

# supervisor 作为 Goal 身份

## 目标与范围

把 supervisor 从进程内的隐式角色变成某个 Goal 的持久身份：在 Run 边界执行 `/supergoal` 后，该 Goal 的 Profile 与工具授权切换为 supervisor 专用，同一项目只能有一个 supervisor，并可用输入框内的图标卸任。
不做 work Trigger 准入与投递改动，不新增目标级工具与 worker↔supervisor 工具 RPC，不删除进程锁，不改变模型选择。

## 结构图

```mermaid
flowchart LR
    U["用户在交互中的 Goal 输入 /supergoal"] --> CMD["提升命令<br/>Run 边界检查"]
    CMD -->|"created 或已终态"| SCAN["扫描 Goal 快照<br/>判定现有 supervisor"]
    CMD -->|"running / waiting"| BUSY["拒绝：不在 Run 边界"]
    SCAN -->|"无"| COMMIT["单次快照提交<br/>profile + authorization + 绑定"]
    SCAN -->|"已有"| REJ["拒绝并报告 goalId"]
    COMMIT --> FACT["supervisor_promoted"]
    ICON["输入框 supervisor 图标"] --> DEMOTE["卸任命令"]
    DEMOTE --> RESTORE["单次快照提交<br/>恢复 baseProfile 并删除绑定"]
    DEL["Goal 被删除"] --> GONE["绑定随快照消失"]
    RESTORE --> RELEASE["supervisor_released"]
    PROF["多 Profile 注册表<br/>agent-profiles/*.json"] --> COMMIT
    WS["workspace 身份<br/>Git 主项目根"] --> SCAN
    FACT --> TRAJ["supervisor 轨迹<br/>仅自身 Run 与提升/卸任事实"]
    RELEASE --> TRAJ
    LOCK["进程锁（保持不变）"] -.-> COMMIT
```

## 用户故事

- **S1** 作为用户，我希望在交互中的 Goal 里输入 `/supergoal` 把它提升为 supervisor，并能在想收回时用一个明确控件卸任，以便角色的取得与交还都是可见、可撤销的。
- **S2** 作为维护者，我希望 supervisor 身份由 Agent Profile 表达、由 Goal 快照记录，以便不引入新的身份抽象，也不把角色硬编码进进程。
- **S3** 作为维护者，我希望 workspace 身份按 Git 主项目根固定，以便同一项目只有一个 supervisor，从子目录或 worktree 启动不会分裂出第二套数据与角色。
- **S4** 作为维护者，我希望 supervisor 的恢复与轨迹有明确边界，以便它的会话只呈现自己的行为，不混入被派发 Goal 的执行过程。

## 验收标准

| ID | 故事 | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|---|
| R1.1 | S1 | 事件 | 当前 Run 为 `created` 或已终态，且同一 workspace 没有其他 supervisor | 在同一 Goal 变更门内完成边界与单例检查后，以一次快照提交替换 `definition.profile`、替换 `triggerContext.authorization.toolIds`（无 `triggerContext` 时只替换 Profile）、写入 `definition.supervisor`（含 `baseProfile`），并记录 `supervisor_promoted` 事实 | `npx tsx --test apps/goal-server/test/*.test.ts` |
| R1.2 | S1 | 异常 | 当前 Run 为 `running` 或 `waiting` 时提交提升 | 以稳定错误码拒绝，快照与轨迹都不变，并说明必须先到 Run 边界 | `apps/goal-server/test/*.test.ts` 的忙碌拒绝用例 |
| R1.3 | S1 | 异常 | 同一 workspace 已存在非终态 supervisor | 拒绝提升并返回该 supervisor 的 goalId，不修改任何快照 | `apps/goal-server/test/*.test.ts` 的单例用例 |
| R1.4 | S1 | 事件 | 用户在输入框图标上触发关闭控件 | 以一次快照提交恢复 `baseProfile` 与对应 `authorization.toolIds`、删除 `definition.supervisor`，并记录 `supervisor_released` 事实 | `npm run --prefix apps/goal-board test` 与 `apps/goal-server/test/*.test.ts` |
| R1.5 | S1 | 状态 | supervisor Goal 的 Run 进入 `completed`、`failed` 或 `cancelled`，或该 Goal 被删除 | Run 终态保留身份直到显式卸任；Goal 被删除后绑定随快照消失，其他 Goal 才能提升 | `packages/runtime/test/*.test.ts` 的身份保持用例 |
| R2.1 | S2 | 事件 | 启动时加载 `agent-profiles/` | 加载并校验目录下全部 Profile 文件；未知 `profileId` 仍返回 `PROFILE_NOT_FOUND`；非法文件按现有严格绑定失败；supervisor Profile 缺失时启动仍可用，但提升以稳定错误失败且不回退默认 Profile | `npx tsx --test packages/storage/test/*.test.ts packages/config/test/*.test.ts` |
| R2.2 | S2 | 异常 | 直接以 supervisor Profile 的新建 Goal 请求 | 拒绝，supervisor 身份只能由提升路径产生，不能由新建 Goal 绕过 | `apps/goal-server/test/*.test.ts` 的新建拒绝用例 |
| R2.3 | S2 | 状态 | 提升完成后的下一次 Run | 系统提示词、指令与工具清单均取自快照内嵌的 supervisor Profile；工具清单限定为 `bash`、Git 只读工具与只读文件工具 | `packages/runtime/test/*.test.ts` 的 Profile 解析用例 |
| R3.1 | S3 | 事件 | 解析进程的 workspace 身份 | 依次取 Git 主项目根（`--git-common-dir` 的父目录）、Git toplevel、`realpath(cwd)`；从子目录或 worktree 启动都归并到同一 workspace | `apps/goal-server/test/*.test.ts` 的身份用例 |
| R3.2 | S3 | 异常 | 从 worktree 目录启动 | workspace manifest 记录身份根而非执行根，不抛 `WorkspaceManifestProtocolError` | `apps/goal-server/test/*.test.ts` 的 manifest 用例 |
| R4.1 | S4 | 状态 | supervisor Goal 的 Worker 异常退出 | 仅当快照没有 `outcome_unknown` 且没有在途 `manual` Tool Action 时自动 resume；否则要求显式恢复；工具在注册表中不存在时按保守处理 | `apps/goal-server/test/*.test.ts` 的恢复用例 |
| R4.2 | S4 | 状态 | 读取 supervisor Goal 的轨迹 | 只包含该 Goal 自身 Run 的事件与 `supervisor_promoted` / `supervisor_released`，不含其他 Goal 的步骤、工具调用或模型输出 | `packages/storage/test/*.test.ts` 的轨迹边界用例 |

组合：提升 → 单例拒绝 → 卸任 → 终态释放 → 恢复与轨迹（R1.1–R4.2）；最终验证运行 `npm test`、`npm run check:docs`、`npm run contracts:generate -- --check`。

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| 身份记在 Goal 快照的 `definition.supervisor`，单例由扫描快照判定；跨进程互斥仍由既有 SQLite 进程锁提供 | 身份属于 Goal，进程只是宿主；在单写者前提下「扫描 + 一次提交」已经原子，无需第二套持久结构 | 单独 binding 表：多一次双写与启动对账，且与快照可能不一致 |
| supervisor 用 Profile 表达，一次提交同时替换 `profile` 与 `triggerContext.authorization.toolIds`，并把 `baseProfile` 内联进快照用于卸任；「`definition` 为冻结输入」修订为「可在 Run 边界整体替换」 | Profile 已是「系统提示词 + 指令 + 工具清单」的既有抽象，执行期本就从快照内嵌 Profile 解析；把替换限制在已提交的 Run 边界，恢复仍以快照为唯一权威 | 动态工具可见性：需要 Runtime 感知 supervisor 绑定，把存储概念带进分层；把角色放进 `state`：会让 Profile 出现两处权威 |
| workspace 身份改为 Git 主项目根（`--git-common-dir` 父 → toplevel → `realpath(cwd)`），并让 manifest 记录身份根；取代[LazyGoal Home](../lazygoal-home-directory/requirements.md) req-2.1 的 `realpath(workspaceRoot)` 规则 | 准入在选定执行根之前发生，supervisor 的作用域只能是身份根；现有 `workspaceIdentityRoot` 已是同一语义 | 按执行根定义：work Trigger 准入前没有 executionRoot，无法路由到某个 supervisor |
| supervisor Goal 仍由 Worker 执行，恢复按 Action 判定：无 `outcome_unknown` 且无在途 `manual` Tool Action 才自动 resume | 不为角色新增恢复例外，复用既有 `replayPolicy` 分类，manual 副作用仍必须人工决定 | 直接以 `acknowledgeUnknownEffects` 自动恢复：会静默重放 manual 副作用 |
| 轨迹只记自身 Run 事件与 `supervisor_promoted` / `supervisor_released`；本 Spec 不引入目标级工具、工作投递与跨 Goal 聚合，不改 work Trigger 准入、模型选择与进程锁 | 本 Spec 只交付身份与生命周期；[单一设置权威](../provider-settings-authority/spec.md) 声明的「不改动 Agent Profile」由此扩展为多 Profile 解析 | 同 Spec 内实现分诊：需要宿主工具 RPC 与投递活性，是独立规模 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| medium | 快照新增 `definition.supervisor` 并改变 Profile 与工具授权的解析结果，恢复路径依赖它 | 无 |
| medium | workspace 身份规则变化会让从子目录或 worktree 启动指向新的数据目录，旧目录不再被读取；项目根启动不受影响 | 确认旧 `~/.lazygoal/workspaces/<hash>` 按开发期政策可丢弃 |
| low | 多 Profile 注册表让 `profileId` 真正可选，存在用 supervisor Profile 新建 Goal 的旁路；supervisor Profile 含 `bash`，并非只读角色，写边界仍由 workspace 权限档位与沙箱决定 | 无 |

不得把其他 Goal 的轨迹、步骤或工具调用内联进 supervisor 轨迹（R4.2）。不得在 Run 边界之外改写 Profile 或授权（R1.2）。不得因提升而更换模型选择。不得删除或绕过进程锁（R1.1）。

## 任务

- [x] //TODO 1. workspace 身份改为 Git 主项目根并让 manifest 记录身份根 → R3.1、R3.2；检查：goal-server 身份与 manifest 用例
- [x] //TODO 2. Profile 注册表支持多文件加载与列举，保持严格文件绑定 → R2.1；检查：storage 与 config 用例
- [x] //TODO 3. 新增 supervisor Profile 与工具集校验（`bash`、Git 只读、只读文件） → R2.3；检查：Profile 加载用例
- [x] //TODO 4. 新增 `definition.supervisor` 结构并更新快照 Schema、Codec 与绑定 → R1.1、R1.5；检查：快照往返用例
- [x] //TODO 5. 提升命令：slash 定义、服务端命令、Run 边界与单例检查、单次提交 → R1.1、R1.2、R1.3、R2.3；检查：提升与拒绝用例
- [x] //TODO 6. 卸任命令与身份保持语义 → R1.4、R1.5；检查：卸任与身份保持用例
- [x] //TODO 7. 拒绝以 supervisor Profile 新建 Goal → R2.2；检查：新建拒绝用例
- [x] //TODO 8. Worker 恢复判定：按 `outcome_unknown` 与在途 `manual` Action 分流 → R4.1；检查：恢复用例
- [x] //TODO 9. 新增 `supervisor_promoted` / `supervisor_released` 事件类型并写入，同时钉住「不内联其他 Goal」的轨迹边界 → R1.1、R1.4、R4.2；检查：轨迹读取用例
- [x] //TODO 10. 输入框 supervisor 图标与关闭控件，投影提升状态 → R1.4；检查：goal-board 交互测试
- [x] //TODO 11. 同步 storage、runtime、goal-server、goal-board 的概览与语义表，并修订 `GoalDefinition` 的冻结语义文档 → R1.1–R4.2；检查：`npm run check:docs`

## 执行记录

- 状态：implemented
- 验证：`npm test` 3100/3101 通过，唯一失败为 `packages/runtime/test/program-interruption.test.ts` 的 `action_recovery` / `action_approval` 差异，主工作区 `dev` 同样失败；`contracts:generate -- --check` 为最新；`check:docs` 49 个模块 179 份说明通过；根、goal-server、goal-board 类型检查干净
- 结果：workspace 身份归并到 Git 主项目根并让 manifest 记录身份根；快照新增 `definition.supervisor`；`/supergoal` 提升与输入区图标卸任；supervisor Profile 工具白名单校验；Worker 按 `replayPolicy` 自动恢复；提升与卸任各写一条轨迹事实
- 未决：目标级 supervisor 工具、工作 Trigger 投递与积压投影不在本规范；进程锁保持不变

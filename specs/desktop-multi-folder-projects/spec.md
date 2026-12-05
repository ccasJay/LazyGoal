---
feature: desktop-multi-folder-projects
status: proposed
risk: high
created_at: 2026-12-03
delivered_at: null
supersedes: []
superseded_by: null
---

# Desktop 多目录项目

## 目标与范围

Desktop 用户可以创建独立命名的 Project，按项目管理 Goal 会话，并按需添加多个本地 Folder。
本 Spec 负责 Project 与目录的归属、Goal 执行位置及其 ArchViewer。Desktop UI 按[可交互原型](./prototype.html)实现布局、入口和状态切换，以本 Spec 的验收标准为准。Run 内的失败恢复行为由 [Run 失败展示与手动重试](../run-failure-recovery/spec.md) 定义。

## 结构图

```mermaid
flowchart LR
    U["Desktop 用户"] --> P["Project"]
    P -->|"组织会话"| G["Goal"]
    P -->|"添加目录"| F["本地 Folder"]
    P -->|"主目录确定新 Goal 的起点"| G
    F -.->|"原执行目录已移除"| E["可读历史与重新挂载提示"]
    F -->|"项目目录范围"| A["现有权限与审批"]
    A -->|"裁决读写"| R["Runtime"]
    G -->|"按已记录位置继续执行"| R["Runtime"]
    G -->|"切换当前查看的 Goal"| V["主窗口唯一 ArchViewer"]
    V -->|"读取 Goal 的实际执行目录"| W["本地目录或 worktree"]
    W -.->|"物理目录已删除"| N["Architecture 不可用"]
```

## 验收标准

| ID | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|
| R1 | 事件 | 用户创建 Project | 保存独立的项目身份与用户指定的名称，允许创建时尚未添加目录。 | 在 Desktop 创建两个未挂目录的项目，重启后核对项目身份和名称。 |
| R2 | 事件 | 用户为同一 Project 添加同仓库的两个不同目录 | 保存两个可区分的目录条目，保留实际路径。 | 用临时 Git 仓库中的两个子目录登记并重读，核对路径和条目数。 |
| R3 | 状态 | Desktop 在侧栏显示 Project 与 Goal | 显示登记项目名，点击项目行主体展开或折叠其 Goal 列表。行尾的独立 `+` 为该项目打开新建 Goal 输入框，侧栏 Goal 行以缩进和选中态表达层级，省略前置图标。项目概览展示目录路径和 Git 分支。 | 在 Desktop 窗口对照原型，分别点击项目行左部、名称、留白和行尾 `+`，并用键盘核对展开与新建是独立操作。切换项目及重启后核对 Goal 归属、登记名称和目录详情。 |
| R4 | 状态 | 新建 Goal 从主目录启动，项目同时挂载附加目录 | 将该 Project 已挂载的目录纳入 Goal 的文件访问范围，具体读写仍由现有沙箱和审批规则裁决；其他 Project 的登记目录不因此进入该范围。 | 在受限权限下核对主目录与附加目录的访问，以及附加目录上的待审批操作；用第二个 Project 的独立目录验证隔离。 |
| R5 | 事件 | 用户在已设主目录的 Project 中创建 Goal | 从主目录启动该 Goal，默认从该目录发现项目指令并运行 Git 操作；新建入口无需逐条选择起点。 | 给两个目录分别放置不同的 Git 和指令标记，创建 Goal 并核对执行位置、默认 Git 目标与发现的项目指令。 |
| R6 | 事件 | 用户将项目主目录从 alpha 切换至 beta | 项目概览将 `Main` 标识移到 beta。已创建的 Goal 继续使用各自原有的执行目录，后续创建的 Goal 从新的主目录启动。 | 创建 alpha 下的 Goal，在项目概览用 `Set as main` 改主目录并重启宿主，核对 `Main` 标识及新旧 Goal 的实际执行目录。 |
| R7 | 异常 | 用户在相关 Run 均结束后移除旧 Goal 的执行目录，并尝试继续该 Goal | 允许移除并保留 Goal 及其历史；在重新挂载原目录前拒绝执行并指明该目录。 | 移除已有终态 Goal 的目录，读历史并尝试继续；重新挂载原目录后核对继续执行使用原位置。 |
| R8 | 事件 | 用户从 Goal 会话打开 Architecture，实际执行目录存在 | 显示该 Goal 实际执行目录的当前架构；本地执行读原目录，worktree 执行读该 worktree。切换项目主目录后，旧 Goal 的 Architecture 仍使用原位置。 | 让本地目录、独立 worktree 与新的项目主目录包含可区分的源码，经桌面界面分别核对架构来源。 |
| R9 | 异常 | Goal 的实际执行目录或 worktree 已从磁盘删除 | Architecture 显示不可用并指出原位置；其他目录不会替代原位置，Goal 历史仍可查看。 | 分别删除临时本地目录和测试 worktree，再打开对应 Goal 的 Architecture，核对不可用状态与历史可读性。 |
| R10 | 状态 | 用户通过 Goal 顶栏打开 Architecture，或在侧栏切换 Goal | 主窗口复用一个 Architecture 视图，同一时刻只显示当前选中 Goal 的架构及来源路径，并可从顶栏返回 Conversation。切换后旧 Goal 的迟到结果不得覆盖当前视图，重复打开不会创建额外窗口。 | 对照原型，从顶栏进入 Architecture，经侧栏快速切换两个来源可区分的 Goal，延迟旧请求并核对图和来源路径。重复打开后检查窗口数，再从顶栏返回会话。 |

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| Project 持有 Goal 归属及本地 Folder 列表；项目身份独立于 Git 仓库身份。 | 一个项目可以组织多个位置的相关工作，同仓库子目录仍可各自登记。 | 以 Git 身份作为 Project 身份，或要求 Goal 挂在 Folder 节点下。 |
| 新建 Goal 继承所属 Project 的挂载目录范围，操作受现有权限与审批约束（R4）。 | 用户可以在同一条 Goal 中处理项目的多个目录。 | 每条 Goal 另行添加已挂载目录。 |
| 新建 Goal 从项目主目录启动，并保存它自己的执行目录（R5、R6）。 | 项目提供一致的启动默认值，改主目录后既有 Goal 仍在原位置继续。 | 在新建入口逐条选择执行起点，或让既有 Goal 随主目录切换。 |
| 终态 Goal 的历史可以脱离目录挂载读取；继续执行仍要求原目录已挂载（R7）。 | 用户可以清理挂载列表，历史仍可查看，旧 Goal 的执行位置可以恢复。 | 因为保留历史而永久禁止卸载目录。 |
| 主窗口只提供一个 ArchViewer，切换目标时读取所选 Goal 的实际执行目录（R8–R10）。 | 架构与 Goal 的工作位置一致，并避免多个窗口同时维持架构视图。 | ArchViewer 独立窗口与 Project 级附加目录切换器。 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| high | 涉及项目归属、执行目录权限与旧会话读取。 | 验证挂载范围与沙箱、审批的一致性；如需重定位已持久化的数据，先确定迁移和回退边界。 |

## 任务

- [x] //TODO 1. 将 `projects.json` 升级为项目身份、名称、目录列表与主目录，并允许创建尚无目录的项目 → R1、R2；检查：登记表读写与校验的定向用例。
- [x] //TODO 2. 按 `projectId` 装配项目实例并把 Goal 存入项目作用域目录，新建 Goal 从主目录启动 → R5、R6；检查：项目打开与新建 Goal 的定向集成用例。
- [x] //TODO 3. 侧栏项目行改为行主体展开与行尾独立 `+`，Goal 行缩进且无前置图标，并新增项目概览页展示目录路径与分支 → R3；检查：展示函数与样式的定向用例。
- [x] //TODO 4. 主目录切换只影响后续 Goal，旧 Goal 保留原执行目录；执行目录未挂载时拒绝继续并指明该目录 → R6、R7；检查：切换主目录与继续执行被拒的定向用例。
- [x] //TODO 5. 按 Goal 实际执行目录提供 Architecture 数据，执行目录被删除时报告原位置 → R8、R9；检查：Goal 级 Architecture 路由的定向用例。
- [x] //TODO 6. 主窗口复用唯一 ArchViewer，顶栏切换会话与架构，切换 Goal 后旧结果不覆盖当前视图 → R10；检查：视图状态与请求守卫的定向用例。
- [x] //TODO 7. 把项目已挂载目录纳入 Goal 文件访问范围，且不引入其他项目的目录 → R4；检查：多根沙箱与工具访问的定向用例。
- [x] //TODO 8. 同步受影响模块的说明与语义表 → R1–R10；检查：`npm run check:docs`。

## 执行记录

- 状态：pending-human
- 验证：73b7faaf · 2026-12-04T10:35:06+08:00
- 结果：R1/R2 通过：无目录项目重启后身份与名称不变；同一临时仓库两子目录为两条目录。R4 通过：附加根登记范围、Supervisor 与 Worker 工具注册含附加根并拒绝他项目目录。R5/R6/R7 通过：新 Goal 从登记表主目录启动；换主目录后旧 Goal 保留原 executionRoot；未挂载原目录时续跑返回 goal_workspace_unmounted 并带 directory，重挂载后解除。R8/R9 通过：Goal 级架构读取快照 executionRoot，删除目录后返回 503 architecture_source_missing 与原路径。真机窗口验收：picker 脚本通过（新建项目、添加目录、Set as main 后显示 Main 标签、退出路径），并借此修掉 PUT 预检缺失与项目级架构根目录过期两处缺陷；flow 脚本仍在草稿模型选择处失败。除此之外 goal-board 504 项、goal-server 分组 106/122 项、config/browser/sandbox/tools 517/518 项通过。
- 未决：flow 窗口脚本未通过：桌面草稿默认不选模型，脚本按“默认模型已继承”编写，每个新建草稿都需要显式选模型（product 设计如此），属脚本待改而非产品缺陷；因此 R10 的窗口级证据仍缺。R8/R9 的独立 worktree 分支未单独构造用例。全量 npm test 在本工作树受环境阻断（缺 build 制品使 GEPA 与 sidecar 用例挂起），@agentclientprotocol/sdk 为本地补装未入库。数据布局不迁移，旧 workspaces/<hash>/goals 与 schemaVersion 1 登记表不再读取。

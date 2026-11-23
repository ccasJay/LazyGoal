---
feature: remove-plan-mode
status: proposed
risk: high
created_at: 2026-11-22
delivered_at: null
supersedes: []
superseded_by: null
---

# 移除 Plan Mode 执行链路

## 目标与范围

从 LazyGoal 移除 Plan Mode 的入口、预约、任务提案审批、路线修订审批和路线驱动执行，使所有新 Run 走普通执行流程。
Spec Mode、LazySpec 接入和 `spec.md` 生成留待单独交付。`ask_user` 的契约与用户可见行为以移除前的 `dev` 为基线。

## 结构图

```mermaid
flowchart LR
    User["用户"] -->|"发起或续接 Goal"| Host["Goal Board 与其他宿主"]
    Host --> Runtime["普通 Run"]
    Runtime --> Model["普通 Run 的模型契约与提示词"]
    Model -->|"ask_user"| Ask["通用问答与回复收据"]
    Ask --> Host
    Host -->|"提交回答"| Ask
    Ask -->|"恢复同一 Run"| Runtime
    Model -->|"工具调用与阶段决策"| Shared["通用工具授权、阶段与 GoalPlan"]
    Shared --> Runtime
    Runtime -->|"保存与恢复"| Store[("Goal Snapshot 与 Trajectory")]
    Store -.->|"识别旧 Plan 状态，拒绝推进"| Host
```

## 用户故事

- **S1** 作为 LazyGoal 用户，我希望新建与续接 Goal 使用统一的执行流程，以便直接处理请求。
- **S2** 作为 Agent 使用者，我希望继续回答问题、审核工具调用并查看执行进度，以便控制和恢复普通 Run。
- **S3** 作为已有 Goal 的用户，我希望系统明确识别无法恢复的旧 Plan 状态，以便避免旧审批恢复后意外执行。

## 验收标准

| ID | 故事 | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|---|
| R1.1 | S1 | 普遍 | 用户在 Goal Board 或其他宿主新建、续接 Goal 或查看支持的命令 | 直接使用普通 Run。删除 Plan Mode 开关、`/plan` 注册与补全、预约提示及其提交门禁。旧预约 API 和控制意图不可用，不能启动或预约 Run。 | 从 Goal Board 和命令入口验证新建与续接。调用已删除的 Web 路由和控制意图，核对返回错误且 Goal 状态与消息未变化。 |
| R1.2 | S1 | 普遍 | Runtime 构建模型请求、解析决策或投影当前 Run | 从运行时、提示词、模型 Schema、Web 协议及投影移除 Plan 专属行为与状态，包括 `task_proposal`、`run_plan_route_update`、任务与路线审批、候选路线、获批路线、路线游标和下一轮 Plan 预约。普通 Run 以用户请求为执行目标。 | 捕获真实模型请求，验证无 Plan 专属工具或规则。对旧决策、旧审批响应及投影做边界检查，并核对生成契约和消费者。 |
| R2.1 | S2 | 普遍 | 模型调用 `ask_user`、宿主展示问卷或用户提交回应 | 与移除前的 `dev` 保持相同的工具可用性、模型工具声明、输入 Schema、回答结果、宿主协议和界面行为。覆盖单选、多选、自填、多题、部分与全空作答、整体回复和显式跳过；沿用等待恢复、回执核验、同身份重试、迟到回复隔离及表单退场。 | 对照 `dev` 的工具声明与问答协议，运行现有模型、Runtime、宿主及 Goal Board 问答回归。通过真实 Web 入口验证重载恢复、连续问答与收据丢失后按原身份重试，核对回答只应用一次。 |
| R2.2 | S2 | 状态 | 普通 Run 需要执行或恢复工具操作、更新 GoalPlan Todo 或推进 RunStage | 继续执行通用工具授权、沙箱审批、未知结果恢复、Todo 更新、阶段推进与完成证据校验。 | 使用 Runtime 定向回归覆盖暂存审批、未知结果恢复、阶段接受与拒绝、重启恢复、Todo 跨 Run 读取及最终完成。 |
| R3.1 | S3 | 异常 | 读取带旧 Plan Run、已预约 Plan Mode 或 Plan 专属等待与路线状态的运行时数据 | 在持久化读取边界返回明确的不支持状态，保留原始数据并阻止恢复、授权和工具调用。符合当前契约的普通 Goal 可继续读取和续接。 | 用隔离的旧 Plan 待审批、已获批、待路线修订、下一轮已预约数据及普通 Goal 验证启动或恢复，核对旧数据无写入和执行副作用。 |

组合：新建普通 Goal → 问答后重载并核验收据 → 继续工具调用和阶段推进 → 完成并续接普通 Run。运行 `npm test`、Goal Board 构建及端到端检查、`npm run contracts:generate -- --check`、`npm run check:dependencies` 和 `npm run check:docs`。

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| 一次移除 Plan Mode 的生产入口和各层专属契约。普通 Run 为唯一运行路径。 | 可独立发布和验收，无需等待 Spec Mode。 | 保留 `/plan` 别名或休眠的 Plan 执行分支。 |
| 删除路线驱动的阶段限制，保留普通 Run 的 `run_stage_update`、`run_stage_complete`、GoalPlan Todo 与 Action 审批。 | 普通 Run 独立使用这些能力。 | 无。 |
| 以已交付的[独立问答与路线审批契约](../ask-user-independence/spec.md)为起点。共享代码中的删除限于 Plan 专属分支，问答按 R2.1 验收。 | 问答、收据与恢复已有独立的身份和提交边界。 | 无。 |
| 沿用开发期兼容策略。旧 Plan 数据明确拒绝恢复，原文件留存。 | 避免将旧的已授权路线隐式变成普通 Run。 | 数据迁移、旧审批兼容及自动清理。 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| high | 删除跨宿主、模型协议与持久化的执行路径，影响旧 Goal 的可恢复性。必须验证旧审批无法继续推进，以及普通 Run 的工具授权和恢复行为。 | 使用隔离数据验证拒绝与恢复，避免对用户真实 Goal 做清理或迁移。 |

## 任务

- [x] //TODO 1. 移除 Plan Mode 选择与预约，让新建和续接 Goal 直接创建普通 Run → R1.1；检查：命令与 Goal Board 定向测试
- [x] //TODO 2. 移除 Plan 专属审批、路线状态和协议，走通常规执行与恢复 → R1.2、R2.2；检查：Runtime 定向测试与契约生成检查
- [x] //TODO 3. 验证普通 Run 通过独立问答恢复并按原回应身份结算 → R2.1；检查：问答与收据定向测试
- [x] //TODO 4. 明确拒绝恢复旧 Plan 数据并验证普通 Goal 续接 → R3.1；检查：文件恢复定向测试

## 执行记录

- 状态：passed
- 验证：6c13504a · 2026-11-22T23:26:46+08:00；补充 13dbde3d · 2026-11-23T09:13:33+08:00
- 结果：R1.1：删除 /plan 注册与补全、Goal Board 预约与 plan-mode 路由/控制意图；Goal Board 325 项测试与 vite build 通过，e2e 场景已移除 Plan 分支。R1.2：从 runtime、模型 TS 契约与生成绑定、Snapshot、Web 协议、浏览器投影与提示词中移除 task_proposal、路线修订、任务/路线审批与候选路线；contracts:generate -- --check、check:dependencies、check:docs 通过。R2.1：ask_user 的契约、表单、部分/空作答、回执结算与迟到隔离代码未改动，相关 Runtime/宿主/Goal Board 回归通过。R2.2：工具授权、未知结果恢复、阶段接受/拒绝、Todo 与完成证据校验回归通过。R3.1：旧 Plan 快照在解码边界以 'Plan Mode state is no longer supported' 拒绝且不改写文件，普通 Goal 仍可续接；goal-store 回归覆盖。
- 补充结果：真实 Web（Mistral DeepSeek）与 Playwright 验收发现，旧版 `indexes/summary.json` 会绕过快照解码，使旧 Plan Goal 仍以 waiting 卡片出现在看板，点开返回通用 `goal_read_failed` 且无法删除。已提升派生摘要格式版本，使旧摘要按未命中处理；历史扫描跳过并计数不可读 Goal，看板显示“4 saved Goals could not be read”，Supervisor 查找改用历史扫描。真实 workspace 验证 `unreadableCount=4` 且看板仅保留当前契约 Goal；4 个旧 Plan 快照未被改写或删除。另移除 goal-creation-name 测试中残留的 RunMode/mode 引用。storage 定向测试 37/37、goal-server 136/136、tsc 与 check:docs 通过。
- 未决：npm test 3086/3087：program-interruption『重开 JSON Snapshot 后 pendingStop 的获批 Action…』在基线 9b1fac64 已同样失败（action_approval vs action_recovery），非本次引入。

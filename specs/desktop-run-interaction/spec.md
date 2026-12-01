---
feature: desktop-run-interaction
status: proposed
risk: medium
created_at: 2026-12-01
delivered_at: null
supersedes: []
superseded_by: null
---

# Desktop 当前 Run 交互

## 目标与范围

Desktop 用户可向运行中的普通 Goal 或 Supervisor 发送 Steer，也可在无待决交互的 `blocked` 等待中选择模型并提交文本，让同一个 Run 继续。
本轮验证既有 Steer 与文本恢复，新增 `blocked` 等待点换模。新 Goal 选模、独立消息队列、委派 Worker、`/spec` 和架构指标采集属于其他能力。

## 结构图

```mermaid
flowchart LR
    U["用户"] --> D["Desktop 会话"]
    D -->|"项目级控制命令"| P["Sidecar 项目服务"]
    P -->|"解析已保存连接和模型"| M["项目模型目录"]
    P -->|"按 Goal 和 Run 派发"| O["当前 Goal 的执行所有者"]
    O -->|"校验等待并提交"| S[("项目 Goal Store")]
    S -->|"当前 Run、模型与输入收据"| P
    O -->|"按已提交模型推进"| L["模型执行"]
    P -->|"回执、SSE 和状态查询"| D
    O -.->|"身份过期或状态冲突"| P
    D -.->|"断线后查询权威结果"| P
```

## 验收标准

| ID | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|
| R1 | 事件 | 用户为当前 `blocked` Run 提交非空恢复文本 | 在一次提交中保存文本、解除等待并写入 `applied` 收据。下一次模型调用仍挂起时应能取得收据，后续通过 SSE 显示同一 `runId` 的进度。 | Desktop HTTP 用例挂起脚本化模型，核对 `202`、持久收据和原 Run。WebdriverIO 在打包 `.app` 中观察发送结束及后续响应。 |
| R2 | 异常 | 恢复请求的响应丢失、原请求重试，或请求身份与当前等待不符 | 同一 `inputId` 和相同载荷返回原收据，原 ID 改载荷报冲突。旧 Run、旧修订或待问答及审批的请求被拒绝，持久状态保持原样。 | Desktop HTTP 按原 ID 查询和重试，对比收据、用户文本次数与提交修订。 |
| R3 | 状态 | 用户在一个 `blocked` 输入框留下草稿后切换 Goal 或 Run | 新输入框为空，源草稿的内容不进入目标会话。 | WebdriverIO 在两个可输入的 Goal 间切换，检查新输入框和会话内容。浏览器 harness 覆盖输入框身份切换。 |
| R4 | 事件 | 用户向仍在推进的 Run 提交 Steer | 先记录该 Run 的 `pending` 收据，随后在 Runtime 下一个可用检查点应用一次，并向用户显示更新。 | 真实执行子进程配合受控模型，核对 `pending` 到 `applied`、后续模型输入及同一 Run。WebdriverIO 检查待应用提示和后续会话变化。 |
| R5 | 事件 | 用户为当前 `blocked` Run 选择已保存连接中的可用模型，且提交修订匹配、无待决问答、审批或恢复决定 | 将选择保存到该 Goal，保持 `runId`、`blocked` 和会话历史。有效恢复后的首个模型请求使用该选择。 | Desktop HTTP 核对快照、选择回执和实际模型请求。WebdriverIO 选择模型并恢复，验证显示和响应。 |
| R6 | 异常 | 换模与文本恢复同时到达 | 换模先提交时，旧修订的恢复请求被拒绝，刷新后的有效恢复使用新模型。恢复先提交时，在该等待点发出的换模请求被拒绝，原模型继续执行。 | 用两个受控时序固定提交先后，核对拒绝结果、最终快照、收据与首个模型请求。 |
| R7 | 异常 | 旧等待点的请求到达时 Run 已推进、再次进入 `blocked` 或结算，或者模型、执行所有者及交互条件不再有效 | 拒绝该等待点的换模，客户端可读取当前会话。拒绝不更改模型或快照，也不启动新的模型调用。 | Desktop HTTP 覆盖旧修订、同 Run 再次等待、旧 Run、待问答及审批、不可用模型和执行所有者失效。 |
| R8 | 普遍 | 项目 A 换模、恢复或提交 Steer | 项目 B 的同名 Goal、会话和订阅维持各自的状态，Home 默认模型保持原值。已结算 Run 继续支持为下一轮选模。 | HTTP 双项目同 ID 用例对比 B 的状态与 SSE，读取 Home 默认值，并重跑已结算 Run 选模回归。 |
| R9 | 异常 | 等待点选模的响应丢失 | 用当前 Run 的权威状态确认已保存模型。结果未确认时显示待核验，保留恢复草稿。 | 分别在选择保存前和保存后断开响应，核对重读结果、可见状态和执行次数。 |

组合：以同一候选提交打包 macOS `.app`，在项目 A 进入 `blocked`、切换至 B 再返回、选择模型、恢复原 Run、运行中发送 Steer，观察回执、后续模型调用和 SSE。运行 `npm --prefix apps/desktop run test:ui-harness`、`npm test`、`npm run check:docs` 和 `npm run check:dependencies`。

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| 沿用 [桌面连接规划](../desktop-http-connection/plan.md) 的项目级 HTTP/SSE 和 `session_input`、`model_selection` 命令。等待点换模与文本恢复都绑定发起时的 `commitRevision`。按下一轮预选模型的调用沿用已有请求形态。 | 同一 Run 可多次进入 `blocked`，修订用来识别用户看到的等待点。 | 无 |
| Sidecar 解析模型。等待点换模交给当前 Goal 的执行所有者，与文本恢复在同一按 Goal 的短提交边界复核并排序。宿主继续核验执行所有者身份并保存权威快照。 | [`GoalModelSelectionCoordinator`](../../packages/runtime/src/goal-model-selection-coordinator.ts#L136) 的进程内门无法为不同进程排序。复用 [恢复受理与后台推进分离](../runtime-create-answer-execution-ownership/spec.md) 的边界。 | 单独解除 `allowWaitingModelSelection` 限制会让项目服务与执行所有者竞争写快照。 |
| Desktop 的等待点选模入口限于 `blocked`，使用现有模型选择器、会话状态与选模结果。模型切换写目标 Goal。 | 用同一个等待点完成选模和原 Run 恢复，并保留项目 A 与 B 的隔离。 | 无 |
| 产品代码沿 `feat/desktop-backend` 交付，WebdriverIO 测试沿 `feat/desktop-wdio-harness` 交付。测试分支以已提交的产品版本为基线，报告记录候选 SHA。 | 使打包验收对应确切的 Sidecar 和前端版本。 | 无 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| medium | R6、R7、R9 涉及跨进程提交与响应丢失。迟到写入可能覆盖已恢复的 Run，错误的模型绑定会影响后续请求。 | 验收使用隔离 Home、两个临时项目和脚本化模型。 |

## 任务

- [x] //TODO 1. 保存并复核现有恢复回执及草稿隔离修复，将其作为验收基线 → R1、R2、R3；检查：运行 Desktop HTTP 恢复与浏览器草稿回归。
- [x] //TODO 2. 在 WebdriverIO 分支重放该基线并接入恢复和草稿场景 → R1、R3；检查：验证脚本语法并运行恢复场景。
- [x] //TODO 3. 补齐 Steer 从受理到应用的 HTTP 与窗口断言，修复定向验证暴露的行为缺口 → R4；检查：运行受控模型的 Steer 用例。
- [x] //TODO 4. 先写等待点准入与两种提交顺序的用例，再接通项目级换模契约和执行所有者的提交路径 → R5、R6、R7、R8、R9；检查：运行独立执行子进程的定向换模测试和 `npm run contracts:generate -- --check`。
- [x] //TODO 5. 接入等待点模型选择器，补齐组合场景断言并更新受影响模块的 API 与语义说明 → R5、R7、R8、R9；检查：编译 Goal Board 并运行换模定向测试。

## 执行记录

- 状态：blocked
- 验证：b57f15cb · 2026-12-01T22:09:46+08:00
- 结果：R1–R9 的相关定向回归 55 项及页面定向回归 14 项通过。干净的 WebdriverIO 候选 b6b8ddc4 基于此产品提交，两个打包 macOS 场景通过。构建、类型与文档、依赖、契约检查通过。
- 未决：整仓 npm test 尚未完成，上一轮入口触发真实 GEPA 请求并收到 HTTP 429。额外运行的 Goal Board 全套 167/168 通过，轨迹焦点用例单独复跑通过。

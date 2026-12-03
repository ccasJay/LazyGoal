---
feature: run-failure-recovery
status: proposed
risk: medium
created_at: 2026-12-03
delivered_at: null
supersedes: []
superseded_by: null
---

# Desktop Run 失败展示与手动重试

## 目标与范围

Desktop 用户应能在 Goal 的 Activity 中看懂 Run 的失败原因，并有明确的手动重试入口。
修复范围包括失败摘要、窄窗口下 Run 行的裁切，以及手动重试行为。

## 结构图

```mermaid
flowchart LR
    M["Runtime 模型请求与 5 次自动重试"] -->|"重试耗尽仍失败"| T["Runtime 已记录的失败事实"]
    T --> A["Activity 终态投影"]
    A --> D["Desktop Run 行与失败详情"]
    U["用户"] --> D
    D -->|"自动重试耗尽后可见"| R["手动重试入口"]
    R --> C["Runtime 恢复原 Run 的失败模型阶段"]
    C -->|"追加重试记录"| T
```

## 验收标准

| ID | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|
| R1 | 异常 | 模型 API 连接超时，Run 进入失败终态 | 在 Desktop Activity 显示连接超时这一可读原因。 | 注入模型连接超时并等待 Run 失败，在桌面 Activity 核对失败摘要。 |
| R2 | 状态 | Desktop 窗口缩窄，Run 行容纳不下完整失败信息 | 保持失败摘要可读，并让用户能够查看完整诊断信息。 | 在桌面 WDIO 用窄窗口和长错误码核对摘要及完整信息的可达性。 |
| R3 | 状态 | 可自动重试的模型请求仍在自动重试，或已在自动重试中成功恢复 | 不显示此次失败的手动重试入口。 | 注入一过性超时，检查重试期间及成功恢复后的 Desktop Activity。 |
| R4 | 异常 | 可自动重试的模型请求耗尽自动重试次数后仍失败 | 在失败摘要处显示手动重试入口。 | 持续注入超时，核对首次调用和 5 次自动重试均失败后才出现入口，并核对尝试记录可读取。 |
| R5 | 事件 | 用户手动重试，Runtime 能够恢复失败的模型阶段 | 原 Run 恢复为运行中，从该阶段继续执行。原失败记录和后续重试记录保留在同一个 Run，已提交的工作和工具结果保留。 | 在模型阶段失败前提交一次可观测工具操作，手动重试后核对 Run ID 和 Run 数量、原失败与重试记录、恢复阶段，以及该工具操作的执行次数仍为一次。 |

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| 同一份 Spec 覆盖失败展示与手动重试。 | 用户发现失败后需要能理解原因并决定是否再试。 | 将手动重试另立为后续 Spec。 |
| 对可自动重试的模型请求，首次调用失败后最多自动重试 5 次，仍失败才显示手动重试入口。 | 自动恢复期间无需用户介入，耗尽预算后再由用户决定是否继续。 | 沿用现有 2 次自动重试预算，或在自动重试期间显示手动操作。 |
| 手动重试只重新执行失败的模型阶段，保留已提交的工作。 | 避免重放已经执行的工具操作。 | 重新提交原输入，从头再跑。 |
| 手动重试沿用原 Run ID，由 Runtime 将符合恢复条件的失败 Run 恢复为运行中。 | 用户在同一条 Run 内查看失败与后续结果。 | 另建续接 Run。 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| medium | R5 让失败 Run 重新进入执行，错误的恢复边界会重放已提交的工具操作或覆盖并发提交。 | 重试只在模型请求失败终结且无待结算 Action 时受理，提交绑定当前 Run 身份与提交修订。 |

## 任务

- [x] //TODO 1. 把模型请求的自动重试扩到首次调用加五次，并让终态失败原因成为可读摘要 → R1、R4；检查：运行 `packages/runtime/test/runner.test.ts` 与轨迹尝试上限用例。
- [x] //TODO 2. 在 Runtime 增加失败模型阶段的手动重试：同一 Run 从 `failed` 恢复为 `running`，保留 Step 与已提交工具结果 → R5；检查：运行 `packages/runtime/test/run-model-stage-retry.test.ts` 与 `packages/runtime/test/transition.test.ts`。
- [x] //TODO 3. 把重试接到会话输入与 Supervisor 派发路径，并保持收据幂等 → R5；检查：类型检查、契约生成检查与 `apps/goal-server/test`。
- [x] //TODO 4. Activity 显示可读的模型请求失败原因与逐次尝试，Run 行在窄窗口换行而不是裁切 → R1、R2；检查：运行 `packages/browser/test/browser-projection.test.ts` 与 `apps/goal-board/test/activity-stream.test.tsx`。
- [x] //TODO 5. 在失败摘要处提供手动重试入口，仅在自动重试耗尽且 Run 仍失败时出现 → R3、R4；检查：运行 `apps/goal-board/test/activity-stream.test.tsx` 与 `apps/goal-board/test/control-event-routing.test.ts`。

## 执行记录

- 状态：passed
- 验证：fe8eb9c0 · 2026-12-03T16:02:05+08:00
- 结果：`npm test` 3500/3502 通过（3,502 项中仅未跟踪的 `apps/goal-board/test/desktop-settings.test.tsx` 两项失败）；Runtime 705 项、浏览器 248 项、Goal Server 236 项、契约与存储 358 项通过；类型检查、`npm run check:docs` 与 `npm run contracts:generate -- --check` 通过。自动重试耗尽行为由 `packages/runtime/test/runner.test.ts`、同一 Run 重试由 `packages/runtime/test/run-model-stage-retry.test.ts`、Activity 摘要与重试入口由 `packages/browser/test/browser-projection.test.ts` 与 `apps/goal-board/test/activity-stream.test.tsx` 覆盖。
- 未决：未运行打包 `.app` 的 WebdriverIO 窄窗口场景；`apps/goal-board/test/desktop-settings.test.tsx` 是未跟踪的既有草稿，其两项失败与本次改动无关。

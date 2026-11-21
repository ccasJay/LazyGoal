---
feature: aggregate-tool-input-violations
status: proposed
risk: low
created_at: 2026-11-21
delivered_at: null
supersedes: []
superseded_by: null
---

# 聚合 execute_program 子工具入参违规

## 目标与范围

程序内子工具入参校验失败时，同一次 Observation 报告全部违规字段与各自原因，模型一轮即可修正。不改变校验规则本身，不改变子调用失败即终止程序的语义，不改动 `execute_program` 自身入参（`code`）与终止态诊断的文案。

## 结构图

```mermaid
flowchart LR
    M["模型决策"] --> P["execute_program"]
    P --> C["子工具入参校验（Ajv allErrors）"]
    C -->|"issues[] 全部违规"| B["共享消息构造"]
    C -.->|"无违规"| E["子工具执行"]
    B --> O["program 失败 Observation（单条消息）"]
    O --> M
    S["程序内 try/catch"] -.->|"校验失败先于调用抛出"| O
```

## 用户故事

- **S1** 作为依赖程序化工具调用的模型，我希望一次失败就拿到全部入参违规，以便一轮修正而不是逐个字段试错。

## 验收标准

| ID | 故事 | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|---|
| R1.1 | S1 | 事件 | 子工具入参只有一处违规 | 产出与当前完全一致的单条消息 `Invalid input for <tool> at <path>: <原因>` | `npx tsx --test packages/runtime/test/program-interruption.test.ts` 中既有「PTC reports the rejected child Tool input field」保持通过 |
| R1.2 | S1 | 事件 | 子工具入参有多处违规 | 一条 Observation 消息内按校验器顺序列出每个违规路径及其原因，同一次程序运行只失败一次 | 同文件新增用例：一次传入 4 个非法字段，断言消息含全部 4 个路径 |
| R1.3 | S1 | 状态 | 单次违规数超过消息上限 | 只列出上限内的条目，并标注未列出的剩余条数，消息总长保持有界 | 同文件新增用例：违规数超过上限时断言含剩余计数且长度受限 |
| R1.4 | S1 | 异常 | 校验失败但未携带任何违规明细 | 回退为既有 `Invalid input for <tool>.`，不抛出新异常 | 同文件新增用例：直接构造无明细的校验失败 |

组合：程序内多字段违规的完整往返（子工具被拒、消息聚合、模型修正后同一程序批次继续）由 `npx tsx --test packages/runtime/test/program-interruption.test.ts` 覆盖；全量回归使用 `npm test`。

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| 单条违规的文案保持不变，只在多条时切换为聚合格式 | 既有断言与模型已习惯的句式不受影响，改动面最小 | 统一改为列表式：会改写高频文案，收益不足以抵消回归风险 |
| 消息上限为 6 条违规、每条原因沿用现有 160 字符截断，并附加总长度上限 | Observation 会进入模型上下文，需要确定性上界 | 不设上限：违规数由工具 schema 字段数决定，可能很长 |
| 路径与原因按校验器返回顺序拼接，不额外排序 | 顺序由生成 binding 决定，已具确定性 | 按路径字典序重排：多一次排序且无额外收益 |
| 聚合逻辑收在一个共享构造函数中，由现有的程序失败消息装配点调用 | 同一事实只有一处权威，避免再次出现只取首条的实现 | 在各调用点分别拼接：会产生第二份格式权威 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| low | 只改诊断消息的拼装，不触碰校验规则、持久化结构与权限边界；Observation 文本已按既有形态落盘，无 schema 变更 | 无 |

- 不通过放宽校验让 `null` 继续被接受来解决该问题；`read_file` 的可选字段仍要求省略而非传 `null`。
- 不改变「子工具入参校验失败即终止当前程序」的既有语义，因此不在本次引入程序内可捕获的失败信封。
- `execute_program` 自身入参（`code`）的首条报告与终止态 `INVALID_TOOL_INPUT` 文案不在本次范围。

## 任务

- [x] //TODO 1. 单条违规保持现有文案并抽出共享消息构造函数 → R1.1；检查：`npx tsx --test packages/runtime/test/program-interruption.test.ts`
- [x] //TODO 2. 多条违规在一条消息内列出全部路径与原因 → R1.2；检查：同上新增用例
- [x] //TODO 3. 超限时截断并标注剩余条数 → R1.3；检查：同上新增用例
- [x] //TODO 4. 无明细时回退既有文案 → R1.4；检查：同上新增用例

## 执行记录

- 状态：passed
- 验证：b7cf74fb · 2026-11-21T20:57:03+08:00
- 结果：R1.1-R1.4 覆盖：npx tsx --test packages/runtime/test/program-interruption.test.ts 18 项中 17 通过（既有「PTC reports the rejected child Tool input field」保持原文案，新增 4 字段聚合、超限截断、无明细回退三项）；npm test 3171 项中 3170 通过
- 未决：program-interruption.test.ts「重开 JSON Snapshot 后 pendingStop 的获批 Action…」为既有 flake，已在未改动代码上复现（expected action_approval / actual action_recovery），与本变更无关；packages/permission 因未启用 workspaces 无法按名安装 @lazygoal/*，源码使用相对导入故不影响验证

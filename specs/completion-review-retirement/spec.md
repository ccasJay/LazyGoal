---
feature: completion-review-retirement
status: proposed
risk: medium
created_at: 2026-12-07
delivered_at: null
supersedes: []
superseded_by: null
---

# 完成审查链路退役

## 目标与范围

完成审查在运行时代码、模型契约与持久化词表中全部消失：`reviewCompletion` 零命中、三条 `model-output` 契约与生成目录删除、两类存储词表收敛并升到 v2，`npm test` 全段与桌面窗口验收通过。
不新增替代的完成前审查门控，不为旧快照与旧指标添加迁移或读取回退分支，不改阶段审核、授权与 Decide 三次纠错语义。

## 结构图

```mermaid
flowchart LR
    D["Decide 完成候选"] -->|"确定性校验后直接提交"| S[("Goal Snapshot")]
    A["StepExecutor 审查成员（无调用方）"] -->|"删除"| B["LLM 执行器实现"]
    B -->|"删除"| C["审查请求与响应构建器"]
    C -->|"删除"| T["system_review_completion 工具声明"]
    T -->|"删除生成制品"| K["三条 model-output 契约"]
    K -->|"删除词值"| P[("goal.snapshot / model-call-metric-record")]
    P -->|"标识升 v2 并重生成"| V["contracts:generate --check 零差异"]
    L["历史轨迹中的旧审查事件"] -.->|"只读保留"| M["轨迹校验器字面量"]
    N["阶段审核与授权"] -.->|"范围外"| D
```

## 用户故事

- **S1** 作为 LazyGoal 维护者，我希望删除没有任何调用方的完成审查代码，以便每个执行器不再被迫提供一个永不使用的审查方法。
- **S2** 作为 LazyGoal 维护者，我希望持久化词表与生成契约同步收敛，以便契约清单不再登记已无法产生的受控词值。

## 验收标准

| ID | 故事 | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|---|
| R1.1 | S1 | 事件 | 检索源码与测试时 | `reviewCompletion` 零命中，接口成员与唯一实现同时删除且无替代默认实现 | `rg -n "reviewCompletion" packages apps` 无输出 |
| R1.2 | S1 | 事件 | 执行类型检查时 | 通过且无孤儿导出 | `npx tsc --noEmit` |
| R2.1 | S1 | 事件 | 检查审查请求与响应面时 | 请求构建器、响应解码器、工具声明与生成绑定均无残留引用 | 三个标识逐一 `rg` 零命中 |
| R2.2 | S1 | 异常 | 运行契约生成检查时 | 三条审查契约条目与生成目录删除后制品同步、零差异 | `npm run contracts:generate -- --check` |
| R3.1 | S2 | 事件 | 读取存储契约清单时 | `storage.goal.snapshot` 标识为 v2、失败码枚举不含已删值，快照 `metadata.schemaVersion` 仍为 `1` | 清单与生成制品核对，`--check` |
| R3.2 | S2 | 事件 | 读取存储契约清单时 | `storage.model-call-metric-record` 标识为 v2 且阶段枚举仅剩 `think`、`decide`，模型输入记录阶段同步收敛 | 清单与生成制品核对，`--check` |
| R3.3 | S2 | 异常 | 读取仍含已删值的旧快照或旧指标行时 | 按既有严格校验拒绝并抛既有错误类型，不新增迁移分支 | `npx tsx --test packages/storage/test/*.test.ts` |
| R4.1 | S2 | 事件 | 检查运行时阶段与展示投影时 | 不再产生该阶段调用、指标标签与专属展示分支 | `rg -n '"completion_review"' packages apps` 只剩轨迹校验器只读字面量 |
| R5.1 | S1 | 事件 | 读取历史轨迹时 | 含已删 origin 的既有事件仍可解析，写入路径不再生成 | `npx tsx --test packages/runtime/test/trajectory*.test.ts` |
| R6.1 | S1 | 事件 | 执行完整回归与桌面窗口验收时 | 全部通过 | `npm test`、`npm --prefix apps/desktop run test:ui-harness:reuse` |

删除后不得存在等效的审查钩子（可选回调、默认接受实现或别名门控），R1.1 与 R2.1 的零命中即该保证的检查入口。

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| 两个持久化词值彻底删除，不是保留为不再产生的枚举成员 | 契约清单是唯一登记处，留下无法产生的词值会让清单与代码互相失真 | 保留枚举换取零迁移 |
| 只升契约标识到 v2，快照 `metadata.schemaVersion` 与类型名 `GoalSnapshotV1` 保持不变 | 只收敛词表，不推翻全部存量本地数据；改名波及 12 个文件且不改变行为 | 连文件版本一起升到 2（升级即全部快照不可读） |
| 轨迹校验器保留已删 origin 的只读字面量并标注退役 | 轨迹是只追加日志且无版本字段，严格删除会让含历史拒绝事件的 Goal 整体不可读 | 一并从校验器删除（旧轨迹读取失败） |
| 删除退役评测脚本与基线夹具，benchmark 脚本替身不再应答该工具 | 工具已不存在，保留应答分支只会误导后来者 | 原地保留永不触达的分支 |
| 不声明 `supersedes` | 前身 `specs/completion-delivery-review` 是 legacy 三件套、没有 `spec.md`，声明会形成无对端的记忆关系 | 指向不存在文件 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| medium | 含已删失败码的旧快照与旧指标行升级后按严格校验拒绝 | 实现前确认本地工作区是否存在此类数据；不新增自动删除或迁移脚本 |
| medium | 44 个测试桩与真实断言用例同删可能掩盖行为回退 | 逐条确认断言对象是审查本身而非公共校验；以 `npm test` 全段为准 |
| low | 契约标识首次升到 v2，生成器与检查脚本无先例 | 生成后人工核对 `$id`、manifest 与 `--check` 零差异 |

## 任务

- [x] //TODO 1. 删除 `StepExecutor` 审查成员与 LLM 执行器实现 → R1.1、R1.2；检查：`rg -n "reviewCompletion"` 零命中且 `npx tsc --noEmit`
- [x] //TODO 2. 删除审查请求构建器、响应解码器、工具声明、绑定工厂分支与三条生成契约 → R2.1、R2.2；检查：`npm run contracts:generate -- --check`
- [x] //TODO 3. 清理 44 个测试文件（多为空实现桩，含 2 处真实断言）、退役评测脚本与基线夹具、benchmark 脚本替身与错误来源分类表 → R2.1、R4.1、R6.1；检查：`npx tsx --test packages/model-execution/test/*.test.ts`
- [x] //TODO 4. 删除运行时阶段分支（模型调用、会话指标、浏览器投影、模型输入阶段）→ R4.1；检查：`rg -n '"completion_review"'`
- [x] //TODO 5. 存储 DTO 删除两个词值、两条契约标识升 v2 并重生成 → R3.1、R3.2、R3.3；检查：`--check` 与 `npx tsx --test packages/storage/test/*.test.ts`
- [x] //TODO 6. 轨迹校验器保留只读字面量并标注退役，删除写入端构造 → R5.1；检查：`npx tsx --test packages/runtime/test/trajectory*.test.ts`
- [x] //TODO 7. 同步受影响包文档与契约清单说明 → R2.2、R3.1；检查：`npm run check:docs`
- [x] //TODO 8. 执行全量回归与桌面窗口验收 → R6.1；检查：`npm test`、`npm --prefix apps/desktop run test:ui-harness:reuse`

## 执行记录

- 状态：passed
- 验证：605f4610 · 2026-12-07T18:22:22+08:00
- 结果：R1.1-R5.1：reviewCompletion 与三条契约标识 rg 零命中、npx tsc --noEmit 0 错误、contracts:generate --check 与 check:docs 通过、storage 281/281、trajectory 36/36、model-contracts 46/46、model-request 62/62、model-response 18/18、browser 249/249、session-metrics 18/18；R6.1：worktree 全量 npm test 的 35 条失败与 dev 基线 35 条同名（15 个既有红），零新增失败；桌面窗口验收 picker.spec 与 flow.spec 均 PASSED（构建入口与 --no-build 复用入口各一次）
- 未决：既有红灯与本 spec 无关（桌面设置页已删、goal-server settings 结构变更、swebench 指标基线、llm-google 流缓冲、model-execution adapter 恢复点），用户已确认按「零新增失败」口径验收

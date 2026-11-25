---
feature: runtime-plan-ptc-recovery-consistency
status: active
summary: "程序批次按单点消费队列推进，恢复导航只消费各 Run Snapshot 提交水位内的事实（原 Plan 末阶段重开已废弃）"
source_spec: specs/runtime-plan-ptc-recovery-consistency/
distilled_at: 2026-11-16
reviewed_at: 2026-11-25
tags: [plan-stage, stage-reopen, review-rejection, ptc-batch, batch-ordering, navigation, committed-watermark, recovery-consistency, runtime]
authorities: [packages/runtime/src/runner.ts, packages/runtime/src/run-recovery-reader.ts, packages/runtime/test/program-batch.test.ts, packages/runtime/test/run-recovery-reader.test.ts, packages/runtime/test/run-navigation-recovery.test.ts, specs/final-completion-streaming/spec.md, specs/remove-plan-mode/spec.md]
---

# Plan 阶段重开、程序批次推进与恢复导航水位

## Purpose

- 【已废弃】原目标使最终审查拒绝后仍可继续修正原 Plan 末阶段；该机制已随最终答复直接流式提交与 Plan Mode 移除整体下线。 [S1, S2, S5]
- 让批次内的程序调用与其余 Action 按模型顺序推进，等待和恢复后仍从正确位置继续。 [S1]
- 让恢复后的模型导航只依据权威 Snapshot 一致的工作历史，继续执行时使用可核验的阶段结果与重要信息。 [S1]

## Durable Decisions

- D1 — 【已废弃】Plan 末阶段重开已随 `specs/final-completion-streaming/spec.md`（取消最终 `complete` 模型审核）与 `specs/remove-plan-mode/spec.md`（整体移除 Plan Mode 及 `packages/runtime/src/run-plan.ts`）移除；原决策为 Plan Run 最后阶段已接受、最终交付候选被审查拒绝时在同一检查点回拨末阶段并清除接受指针，现已不再适用。 [S1, S2, S3, S5]
- D2 — 【已废弃】Plan 末阶段拒绝持久化失败语义已随 `specs/final-completion-streaming/spec.md` 与 `specs/remove-plan-mode/spec.md` 移除；原决策由 Plan 路线所有者与 Runner 合成一次提交，现因 Plan 路线与末阶段审查重开路径删除而不再适用。 [S1, S2, S3, S5]
- D3 — 程序批次单点消费：无需父级审批的 `execute_program` 作为新批次队首、持久批次后续成员或末项时，程序开始检查点在同一检查点保存父 Action 的程序状态与消费队首后的剩余批次；批次身份与剩余顺序稳定，末项消费后清除游标。程序结算后从下一项继续，已消费的程序不重新入队，中间无额外 Decide。父程序需审批或程序子工具等待审批、未知结果决定、宿主重启时，父级等待检查点已消费当前批次项、批准启动程序时保留其余项，指针不二次推进；父程序未结算时后继项不执行，成功结算后按原顺序继续。 [S1, S3, S6]
- D4 — 程序开始检查点失败边界：程序开始检查点保存失败时不启动本次程序，已保存批次仍按原位置恢复；保存成功后以同一检查点的父程序身份、子调用位置和剩余批次为准，沿用现有恢复门禁，已保存但 worker 未启动即中断时按已保存检查点恢复。 [S1, S3, S6]
- D5 — 导航按各 Run 提交水位：从 Snapshot 为当前与归档 Run 恢复历史阶段和 Context Notes 时，以每个 `(goalId, runId)` 各自的 `committedThroughSequence` 选取可见事实；事实追加后保存失败遗留的接受记录与 note 修订不进入导航，Snapshot 已保存时缺失 marker 不降低可见水位。导航读取遇 I/O 或协议错误，或启用 Trajectory 的 Run 声明非零水位但缺少该提交边界时，返回保留 Goal/Run 身份与原错误的恢复失败并停止本次依赖该导航的模型推进；确实无历史的空结果与未配置 Trajectory 的受支持入口沿用既有语义。 [S1, S4, S7, S8]
- D6 — 实时与冷恢复投影一致：同一 Snapshot 水位下实时推进与冷恢复重建提供相同的历史接受结果与有效 note 版本；当前执行中的阶段显示执行中，历史条目保留最近一次已提交的接受结果及其版本（原 Plan 末阶段重开语义已废弃）。旧 Run 历史仍只用于导航，当前完成 Evidence 继续受本 Run 校验。RunRecoveryReader 读取各 Run 的提交视图，Runtime 维护瞬时导航投影的增量与重建语义，`model-context` 消费投影；Snapshot 持有可见水位、Trajectory 持有事实，导航不另存历史副本。 [S1, S4, S5, S7, S8]

## Guardrails

- 原 Plan 路线阶段重开路径（含已删除的 `run-plan.ts`）已废弃，不得恢复；普通阶段推进继续沿用现有 Storage 跨字段校验、审批与未知结果恢复门禁。 [S1, S2, S5]
- 程序批次不做并行、不重排、不重复入队；PTC 活动时间预留继续按既有恢复规则计费。 [S1, S3]
- 导航的提交过滤仅适用于导航来源，不改变其他读取路径的可见性；跨 Run 重名阶段按 Run 归属区分，旧 Run 事实不得用于当前完成证据。 [S1, S4]
- 验收使用文件 Snapshot 与 Trajectory、正式 Decide 多调用解码及 macOS Seatbelt PTC worker 的隔离执行，不依赖真实模型。 [S1]

## Revisit When

- 程序批次需要并行执行、动态重排或跨 Run 继承批次时。
- 导航可见水位引入跨 Run 聚合、新增 Context Notes 种类或新的投影消费者时。
- `model-context` 的导航消费契约或 Trajectory 提交水位语义（见 `project-memory/features/execution-trajectory.md`）调整时。

## Sources

- S1: `specs/runtime-plan-ptc-recovery-consistency/spec.md`
- S2: `specs/final-completion-streaming/spec.md`
- S3: `packages/runtime/src/runner.ts`
- S4: `packages/runtime/src/run-recovery-reader.ts`
- S5: `specs/remove-plan-mode/spec.md`
- S6: `packages/runtime/test/program-batch.test.ts`
- S7: `packages/runtime/test/run-recovery-reader.test.ts`
- S8: `packages/runtime/test/run-navigation-recovery.test.ts`

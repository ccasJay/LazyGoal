---
feature: supervisor-goal-identity
status: needs-review
status_reason: "旧工作台呈现已归档，涉及的历史来源保留于 dev@f3fa0b21；执行数据与后端保障仍保留，重新核对后才能恢复默认召回。"
summary: workspace 的 supervisor 身份由 Goal 快照的 definition.supervisor 承载，经 /supergoal 在 Run 边界提升、由会话内控件卸任；身份只在显式卸任或删除 Goal 时结束，workspace 身份归并到 Git 主项目根
source_spec: specs/supervisor-goal-identity/
distilled_at: 2026-11-17
reviewed_at: 2026-11-17
tags: [supervisor, goal-identity, agent-profile, workspace-identity, git-worktree, run-boundary, singleton, worker-recovery, replay-policy, trajectory, goal-board]
authorities: [apps/goal-server/src/runtime/workspace-identity.ts, apps/goal-server/src/runtime/supervisor-profile.ts, apps/goal-server/src/runtime/supervisor-recovery.ts, apps/goal-server/src/runtime/worker-scheduler.ts, packages/runtime/src/domain.ts, packages/runtime/src/goal-coordinator.ts, packages/runtime/src/launcher.ts, packages/storage/src/goal-snapshot.ts, packages/browser/src/browser-goal-command-service.ts, packages/web-contracts/src/wire.ts, packages/runtime/src/trajectory.ts, specs/environment-goal-coordination/cutover.md]
---

# supervisor 作为 Goal 身份

## Purpose

- 把 supervisor 从进程内的隐式角色变成某个 Goal 的持久身份：同一个 workspace 只能有一个 Goal 持有该身份，用户可以在会话内取得与交还它。 [S1, S4]

## Durable Decisions

- D1 — 身份归 Goal：`definition.supervisor` 记录提升时刻、触发输入与提升前的 Profile；存在绑定即表示该 Goal 是当前 workspace 的 supervisor。单例靠扫描非终态 Goal 判定，其原子性依赖保留的进程锁；浏览器会话投影用 `supervisor` 布尔字段暴露该身份。 [S1, S3, S4, S12, S14]
- D2 — 能力在 Profile：提升在一次快照提交里同时替换 `definition.profile` 与 `definition.triggerContext.authorization.toolIds`，并把原 Profile 内联进绑定用于卸任恢复；`definition` 因此从"全域冻结"修订为"可在已提交 Run 边界整体替换"。 [S1, S2, S3, S5]
- D3 — workspace 身份归并到项目：身份根依次取 Git 主项目根（`--git-common-dir` 的父目录）、Git toplevel、`realpath(cwd)`；子目录与 linked worktree 归并到同一 workspace，manifest 记录身份根，执行根仍单独传给工具与沙箱。 [S1, S6, S13]
- D4 — 边界与释放：提升与卸任只允许在 Run 为 `created` 或已终态时执行；Run 进入 completed、failed 或 cancelled 不释放身份，因为都能 continue 开启新 Run。身份只在显式卸任或 Goal 被删除时结束。 [S1, S4, S9]
- D5 — 保留 Profile：supervisor Profile 只从 `agent-profiles/supervisor.json` 读取，缺失时提升失败而不回退默认；启动时校验其 Tool 集合仅含 `bash`、Git 只读与只读文件工具，且不得用该 Profile 新建 Goal。 [S1, S2, S10, S12]
- D6 — 恢复按重放策略：supervisor Goal 的 Worker 异常退出后，仅当快照无 `outcome_unknown`、无在途 `manual` Tool Action、无 Interrupt 与进行中 Program 时自动 resume；其余情况要求人工确认，未注册 Tool 按保守处理。 [S1, S7, S8, S11]
- D7 — 轨迹边界：提升与卸任各写一条 `supervisor_promoted` / `supervisor_released` 事实；supervisor 轨迹只含自身 Run 事件，不得内联其他 Goal 的步骤、工具调用或模型输出。 [S1, S15, S16]

## Guardrails

- 不得在 Run 边界之外改写 Profile 或 `authorization.toolIds`；提升不更换模型选择。 [S4]
- 不得用 supervisor Profile 新建 Goal；身份只能由提升路径产生。 [S10]
- 不得把其他 Goal 的执行过程写进 supervisor 轨迹。 [S15, S16]
- 本能力不包含目标级 supervisor 工具与工作 Trigger 投递；进程锁保持不变。 [S1]

## Revisit When

- 需要 supervisor 分诊工作（如 `admit_work`）：需要 worker 到 supervisor 的工具 RPC 与投递活性，属于独立规范。
- 需要 worktree 独立 supervisor：必须给 work Trigger 增加目标执行根，属于 Trigger 协议与 workspace 身份变更。
- 需要同 workspace 多实例：先补 TriggerStore CAS 与 Goal 快照写仲裁，届时单例不再依赖进程锁。
- 需要调整 supervisor 工具面：同时更新白名单与自动恢复判定，避免引入 `manual` Tool 后仍自动 resume。

## Sources

- S1: `specs/supervisor-goal-identity/spec.md`
- S2: `apps/goal-server/src/runtime/supervisor-profile.ts`
- S3: `packages/runtime/src/domain.ts`
- S4: `packages/runtime/src/goal-coordinator.ts`
- S5: `packages/storage/src/goal-snapshot.ts`
- S6: `apps/goal-server/src/runtime/workspace-identity.ts`
- S7: `apps/goal-server/src/runtime/worker-scheduler.ts`
- S8: `apps/goal-server/src/runtime/supervisor-recovery.ts`
- S9: `packages/browser/src/browser-goal-command-service.ts`
- S10: `packages/runtime/src/launcher.ts`
- S11: `apps/goal-server/test/supervisor-recovery.test.ts`
- S12: `apps/goal-server/src/cli.ts`
- S13: `apps/goal-server/test/workspace-identity.test.ts`
- S14: `packages/web-contracts/src/wire.ts`
- S15: `packages/runtime/src/trajectory.ts`
- S16: `packages/runtime/test/goal-supervisor-promotion.test.ts`

---
feature: native-spec-mode
status: needs-review
status_reason: "旧工作台呈现已归档，涉及的历史来源保留于 dev@f3fa0b21；执行数据与后端保障仍保留，重新核对后才能恢复默认召回。"
summary: 单轮原生 Spec Writing Run 的模式入口、固定上游规则校验、只读工具边界与按 Run 原子落盘结算
source_spec: specs/native-spec-mode/
distilled_at: 2026-11-25
reviewed_at: 2026-11-25
tags: [spec-mode, spec-writing, ask-user, validation, recovery, artifacts, goal-board]
authorities: [packages/spec-writing/notes/overview.md, packages/spec-writing/src/index.ts, packages/runtime/src/spec-writing.ts, packages/runtime/src/runner.ts, packages/runtime/src/trajectory-checkpoint-committer.ts, packages/storage/src/run-spec-store.ts, packages/browser/src/browser-run-spec.ts, apps/goal-server/src/runtime/spec-writing-service.ts, packages/slash-command/src/commands/spec.ts, specs/environment-goal-coordination/cutover.md]
---

# 原生 Spec Mode

## Purpose

- 允许用户在同一个 Goal 中发起可恢复的一轮需求收集与规范写作，每个成功的 Spec Run 独立生成并保存一份 `spec.md`，供刷新后逐份只读查看。 [S1, S2, S8, S12]
- 复用现有 `ask_user` 问答、输入回执、Goal 写入门禁与 Run 生命周期，将写作目的、提示词装配、工具边界与产物归属严格绑定到单轮 Spec Run，不影响后续普通对话。 [S1, S5, S10, S11]

## Durable Decisions

- D1 — `/spec` 写作入口绑定单轮 Spec Run（`run.purpose = "spec"`）而非 Goal 级常驻开关；`/spec` 命令在 Goal Board 演进为 Composer 模式切换（进入 Spec Writing 模式后提交需求正文启动单轮 Spec Run 并复位为默认模式，亦保留斜杠命令解析的 `start_spec` 控制 Effect），空需求或当前仍有未结算 Run 的提交不开启新 Run，同身份重试沿用输入回执结算。 [S1, S10, S11, S13]
- D2 — 固定上游 LazySpec 提交 `618cf1baccab7e7948cf1606a8080cd928816b42` 的决策探针、写作规则与模板随 `packages/spec-writing` 发行物提供，仅在 Spec Run 发起模型请求或从等待恢复时装配进 system message；宿主适配层 `createSpecDraftChecker` 在临时隔离目录以逻辑路径 `specs/<feature>/spec.md` 调用固定上游 Python `lazyspec.py` 的 plan 校验，并在启动前检查解释器与脚本可用性，同时补充校验 `status: proposed`、合法 `risk` 与非 legacy 文档。 [S1, S2, S3, S4, S9, S17, S18]
- D3 — Spec Run 在工具发现与实际执行两道入口都将能力限定为当前授权范围内明确标记为只读的业务工具以及必要系统工具（`ask_user` 与 `system_submit_spec`）；禁止直接宣告完成绕过草案落盘，也禁止计划更新、通用写入或命令执行，普通 Run 的工具权限与 `run_mode` 投影恢复原状。 [S1, S3, S5, S13]
- D4 — 每个 Spec Run 以 `(goalId, runId)` 为产物身份，`JsonFileRunSpecStore` 复用 `runDirectory(...)/spec.md` 以不覆盖方式原子发布文件；目标已存在且内容摘要一致时认领既有事实，内容不一致时保留原文件并抛出 `SpecDraftConflictError`；读取端口先核对 Snapshot 记录的 `sha256` 摘要与字节数，Goal Board 仅从当前与历史 Run 已提交的 `specArtifact` 派生只读列表。 [S1, S4, S7, S8, S12, S15, S16]
- D5 — 草案提交先持久化 `pendingSpecSubmission`（提交身份、feature、正文与摘要），再发布文件并经 Runtime 统一提交链路落定 `run_completed`、`context_epoch_closed`、`specArtifact` 与终态快照；重启恢复按持久化身份与摘要认领既有文件和未提交终态事实而不重复追加。取消与终态提交竞争由 Goal 写入门禁裁定先后：先受理取消时未提交文件不进入可查看列表，先提交终态时草案保持可查看；读取视图只保留同 Run 最后一种终态类型，更早的不同类型终态事实留作物理轨迹审计。 [S1, S5, S6, S14]

## Guardrails

- 草案正文格式错误、落入上游 legacy 判定、`status` 非 `proposed` 或 `risk` 无效时，只将有界问题列表反馈模型修正，不得落盘或提交产物；Python 解释器或上游检查器缺失属于基础设施不可用（`SpecDraftUnavailableError`），不得伪装成正文问题。 [S1, S4, S9, S17]
- 模型只提交 `feature` 与完整正文，无权指定物理存储路径，也不得以 `feature` 名作为存储键覆盖同一 Goal 内既有草案；跨 Goal 写入、覆盖既有产物与执行草案中的任务均超出授权边界。 [S1, S4, S7, S8, S15, S16]
- 未提交或摘要不匹配的磁盘文件不得进入 Goal Board 可查看列表，也不能作为推断 Spec Run 完成的依据；Runtime Snapshot 中的已提交 `specArtifact` 与终态边界是唯一可见性权威。 [S1, S7, S8, S14, S16]
- 上游 LazySpec 固定提交当前不含许可证文件，再分发前须单独确认授权；首版上下文仅来自当前 Goal 的只读工具视图，不自动扫描项目记忆或转交执行。 [S1, S2]

## Revisit When

- 原生 Spec Mode 需要接入项目记忆检索、历史规范扫描或草案批准后自动转交执行阶段时。
- 固定上游 LazySpec 提交升级、许可证状态变化，或需要移除外部 Python 3 运行时依赖改用纯 TypeScript 校验时。
- 同一 Run 需要支持多份草案版本或在线编辑已提交 `spec.md` 时。

## Sources

- S1: `specs/native-spec-mode/spec.md`
- S2: `packages/spec-writing/notes/overview.md`
- S3: `packages/spec-writing/src/index.ts`
- S4: `packages/runtime/src/spec-writing.ts`
- S5: `packages/runtime/src/runner.ts`
- S6: `packages/runtime/src/trajectory-checkpoint-committer.ts`
- S7: `packages/storage/src/run-spec-store.ts`
- S8: `packages/browser/src/browser-run-spec.ts`
- S9: `apps/goal-server/src/runtime/spec-writing-service.ts`
- S10: `packages/slash-command/src/commands/spec.ts`
- S11: `specs/environment-goal-coordination/cutover.md#旧工作台归档范围与恢复`
- S12: `specs/environment-goal-coordination/cutover.md#旧工作台归档范围与恢复`
- S13: `packages/runtime/test/native-spec-mode.test.ts`
- S14: `packages/runtime/test/spec-draft-settlement.test.ts`
- S15: `packages/storage/test/run-spec-store.test.ts`
- S16: `packages/browser/test/browser-run-spec.test.ts`
- S17: `apps/goal-server/test/spec-writing-service.test.ts`
- S18: `packages/model-context/test/spec-writing-system-message.test.ts`

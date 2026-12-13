---
feature: tua-bench-gepa-general-prompt
status: obsolete
status_reason: "此适配器与研究运行入口已退役，原实现与锁文件见切换前 dev 4fbd6288；通用产品机制不随评测删除。"
summary: "基于 TUA-Bench 驱动 LazyGoal 通用 Prompt 自主进化的 GEPA 适配器，包含无特权 Docker 权限管理、两阶段候选变异、确定性 reward 评分、Final Comparison 配对对照与断点安全恢复"
source_spec: specs/tua-bench-gepa-general-prompt/
distilled_at: 2026-09-25
reviewed_at: 2026-10-10
tags: [gepa, tua-bench, prompt-optimization, container-isolation, reflection, dac-permissions, checkpoint-resume]
authorities: [specs/benchmark-ownership-cutover/spec.md]
---

# TUA-Bench GEPA General Prompt

## Purpose

- 原实现已从活跃源码树退役；这一条仅保留历史沿革。 [S1, S2]

## Durable Decisions

- D1 — 历史设计见旧规格，当前边界以切换规格为准。 [S1, S2]

## Guardrails

- 不将旧文档中的命令、报告或指标视为当前产品能力。用户已有产物不迁移、不自动清理。 [S2]

## Revisit When

- 只有另行批准重建专用评测时再读旧设计。 [S1, S2]

## Sources

- S1: `specs/tua-bench-gepa-general-prompt/requirements.md`
- S2: `specs/benchmark-ownership-cutover/spec.md`

---
feature: context-benchmark-integration
status: obsolete
status_reason: "此适配器与研究运行入口已退役，原实现与锁文件见切换前 dev 4fbd6288；通用产品机制不随评测删除。"
summary: "LazyGoal 原生 Context Benchmark 自动化底座，支持固定脚本自动跨 Run、安全检查点捕获与恢复、独立 Docker 配对评测与确定性及 Judge 双重评分"
source_spec: specs/context-benchmark-integration/
distilled_at: 2026-10-15
reviewed_at: 2026-10-15
tags: [benchmark, context, headless, docker, checkpoint, pairing, evaluation, judge]
authorities: [specs/benchmark-ownership-cutover/spec.md]
---

# Context Benchmark Integration

## Purpose

- 原实现已从活跃源码树退役；这一条仅保留历史沿革。 [S1, S2]

## Durable Decisions

- D1 — 历史设计见旧规格，当前边界以切换规格为准。 [S1, S2]

## Guardrails

- 不将旧文档中的命令、报告或指标视为当前产品能力。用户已有产物不迁移、不自动清理。 [S2]

## Revisit When

- 只有另行批准重建专用评测时再读旧设计。 [S1, S2]

## Sources

- S1: `specs/context-benchmark-integration/spec.md`
- S2: `specs/benchmark-ownership-cutover/spec.md`

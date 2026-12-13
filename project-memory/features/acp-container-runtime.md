---
feature: acp-container-runtime
status: obsolete
status_reason: "此适配器与研究运行入口已退役，原实现与锁文件见切换前 dev 4fbd6288；通用产品机制不随评测删除。"
summary: "SWE-bench 容器化评测运行时，基于 ACP 双通道 Mux 协议实现宿主与容器隔离、环境预检及产物回收"
source_spec: specs/acp-container-runtime/
distilled_at: 2026-09-10
reviewed_at: 2026-10-10
tags: [swebench, acp, container, isolation, multiplex, supervisor, preflight, recovery]
authorities: [specs/benchmark-ownership-cutover/spec.md]
---

# ACP Container Runtime

## Purpose

- 原实现已从活跃源码树退役；这一条仅保留历史沿革。 [S1, S2]

## Durable Decisions

- D1 — 历史设计见旧规格，当前边界以切换规格为准。 [S1, S2]

## Guardrails

- 不将旧文档中的命令、报告或指标视为当前产品能力。用户已有产物不迁移、不自动清理。 [S2]

## Revisit When

- 只有另行批准重建专用评测时再读旧设计。 [S1, S2]

## Sources

- S1: `specs/acp-container-runtime/requirements.md`
- S2: `specs/benchmark-ownership-cutover/spec.md`

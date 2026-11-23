# Spec Writing

固定上游 LazySpec 提交的写作规则、决策探针、模板，以及原生 Spec Mode 的草案提交约束。

## 当前职责

- 提供 Spec Run 的 system message 写作片段与固定上游版本标识。
- 校验模型提交的 feature 名称是否可用于上游 plan 校验。
- 供 `prompt-bundle` 装配 system message，供 `model-contracts` 声明提交工具，供 `goal-server` 调用随包提供的校验器。

## 边界

本模块不读写 Goal、不调用模型、不执行校验器、不决定草案保存位置或终态。上游资产的来源与归属见 [notes/provenance.md](notes/provenance.md)，职责与限制见 [notes/overview.md](notes/overview.md)，概念归属见 [notes/semantics.md](notes/semantics.md)。

```ts
import { buildSpecWritingSection } from "@lazygoal/spec-writing";

const section = buildSpecWritingSection();
```

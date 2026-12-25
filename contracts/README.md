# 构建期契约 Catalog

[`catalog.json`](catalog.json) 登记当前启用的边界与模块；启用生成的契约根按 `module` 分片登记在 `catalog/<module>.json`，由 [`scripts/contract-catalog.mjs`](../scripts/contract-catalog.mjs) 汇总并校验。Catalog 不拥有运行时状态或持久化数据，语义由所属模块源码与说明定义。

## 当前登记

- 边界：`web: Desktop supervision`，归属 [`apps/goal-server/src/supervision/desktop.ts`](../apps/goal-server/src/supervision/desktop.ts)。
- 模块：`web-contracts`，声明位于 [`packages/web-contracts/src/wire.ts`](../packages/web-contracts/src/wire.ts)。
- 生成根：`SupervisionCommand` 与 `SupervisionSnapshot`，协议身份分别为 `web.supervision.command` 与 `web.supervision.snapshot`。

`modules` 与 `catalog/` 中的片段文件必须一一对应；片段顶层 `module` 必须与文件名一致，条目不能为空。`catalog.json` 的边界记录包含入口、方向、归属源码与对应的 `catalogKeys`。启用项必须是 `generation.state: enabled` 与 `definitionKind: native-ts`，并同时声明协议身份与版本；不保存迁移历史，需要追溯时查阅 Git 历史。

## 生成与消费

```bash
npm run contracts:generate -- --write
npm run contracts:generate -- --check
```

`--write` 生成并覆盖 `packages/web-contracts/src/generated/` 下的制品：

- `supervision-command` 与 `supervision-snapshot` 的 JSON Schema、Ajv 校验器、类型声明与 Manifest；
- 对应的 `supervision-command-binding.ts` 与 `supervision-snapshot-binding.ts`。

生成与校验规则见 [`scripts/generate-contracts.mjs`](../scripts/generate-contracts.mjs)，绑定读取策略见 [`@lazygoal/contract-binding`](../packages/contract-binding/README.md)。声明移动、删除或变化时同步更新登记与制品，并运行 `--check`；`--check` 已接入 [`scripts/run-regression.mjs`](../scripts/run-regression.mjs)。

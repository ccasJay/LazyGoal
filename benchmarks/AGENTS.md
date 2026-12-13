# 产品 Benchmark 目录规则

- 产品实测统一放在 `benchmarks/`，不另设 `product-benchmarks/`。[提示词评估](../prompt-evaluation/tasksets/README.md)不放在这里。
- 一条用户路径对应一个子目录。每个场景自带 `README.md`；场景文件直接放在该目录，不另套 `src/`。
- 新建 `.mjs` 文件时按 `<场景>.<职责>.mjs` 命名，例如 `<场景>.fixture.mjs` 或 `<场景>.report.mjs`。按需创建，不要求固定入口或职责文件。
- 仅在多个场景实际复用时提取共享文件；单个场景使用的文件留在该场景目录。

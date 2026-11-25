---
feature: provider-settings-authority
status: active
summary: 运行时配置收敛为单一 settings.json（JSONC），删除具名选择层与受管 Provider 档案，供应商事实归适配器注册表，Goal 选择与 GEPA/benchmark 身份统一为 (family, name, modelId)
source_spec: specs/provider-settings-authority/
distilled_at: 2026-11-17
reviewed_at: 2026-11-25
tags: [config, settings-file, jsonc, provider, adapter-registry, model-selection, hot-reload, credentials, gepa, benchmark, snapshot]
authorities: [packages/config/src/settings-file.ts, packages/config/src/settings-config.ts, packages/config/src/config-loader.ts, packages/llm-adapters/src/registry.ts, apps/goal-server/src/runtime/settings-reload.ts, apps/goal-server/src/runtime/composition.ts, packages/browser/src/browser-goal-routes.ts, apps/goal-board/src/components/SettingsPage.tsx, packages/runtime/src/domain.ts, packages/web-contracts/src/wire.ts, packages/config/test/settings-file.test.ts, packages/storage/test/goal-snapshot-current.test.ts]
supersedes: [project-memory/features/llm-component-extraction.md]
---

# 单一设置权威与选择层删除

## Purpose

- 把运行时配置收敛为一份 `<home>/settings.json`（JSONC），让设置界面与手改文件操作同一份字节；删除具名选择层与受管 Provider 档案，使供应商事实、线格式与选择身份各有唯一归属。 [S1, S2]

## Durable Decisions

- D1 — 单一权威与确定性加载：`<home>/settings.json` 是配置唯一来源，文件 0600、父目录 0700，写入走同目录临时文件加 rename 原子替换，按字段路径修改只重写命中片段以保留注释，内容哈希作为版本令牌做乐观并发；环境变量仍是显式覆盖，但只在组合根生效，库级加载器不读宿主环境。 [S1, S2, S4, S6, S11]
- D2 — 删除具名选择层：原 `profiles/*.toml` 只允许 `name`/`description`/`[llm]`/`[tui]`，信息量等于一个选择指针；改为顶层 `selection`、`gepa.reflection` 与 benchmark manifest 内联 `{family, name, model}`，不再存在任何 profile 文件、字段或 CLI 入口。 [S2]
- D3 — 供应商事实归适配器注册表：端点是否可覆盖由 `ProviderAdapterDefinition.endpointOverridable` 声明，`packages/config` 不再持有供应商清单，环境变量与设置两条路径共用同一判定。 [S3, S2]
- D4 — 单一写入口：`GET/PATCH /api/settings` 按字段路径提交并携带版本令牌；首版可写路径白名单只含 `providers` 子树，其余小节只读并提示直接编辑文件。档案 CRUD 与 activate 删除，仅保留在线列模型与连接测试两个动作端点。 [S7, S8]
- D5 — 选择身份与恢复：Goal 选择、benchmark role 与 GEPA 跨边界身份统一为 `(family, name, modelId)`，`protocol` 随快照往返并决定 wire 分发；旧 `profileId` 快照被明确拒绝，连接或模型不可解析即阻断推进，不回退到其它连接或启动配置。 [S9, S10, S6, S12]
- D6 — 旧布局显式失败：`config.toml`、`profiles/*.toml` 或 `provider-profiles.json` 存在而 `settings.json` 缺失时启动失败并逐个列出路径；不读取、不迁移、不自动删除。 [S2]
- D7 — 热加载不写回：外部修改经目录监视去抖后重解析，成功后整体替换解析视图并把完整设置文档交给凭据解析；失败保留内存上一版并暴露可定位诊断，绝不回写文件。 [S5]

## Guardrails

- 不得静默回退：旧配置、未知字段、不可解析连接都必须失败并指明字段路径或行列。 [S2, S6]
- 凭据只以 `hasApiKey` 与掩码出现在响应；明文不进入 HTTP 响应、Goal、Trajectory、Benchmark 产物或诊断 Trace。 [S7, S10]
- 不得自动迁移或删除旧配置文件；不得在界面写入时重排未被修改的区域。 [S1, S2]
- `wire-*` 包不得出现供应商分支；`packages/config` 不得依赖 `model-catalog` 或 `wire-*`。 [S3]

## Revisit When

- 需要 workspace 级设置层：必须重新划分"用户设置"与"每工作区状态"，并说明为何不会把凭据写进 Git 仓库。
- 需要让 `models`、`context`、`executionMode` 也在界面可写：只需扩可写路径白名单，不新增端点。
- 需要改 GEPA 跨语言边界的 `profileName` 字段名：当前仅把取值改为连接身份，字段名为历史契约。
- 需要 OS 钥匙串或环境变量凭据引用：当前明文 0600 是既定边界。

## Sources

- S1: `packages/config/src/settings-file.ts`
- S2: `packages/config/src/settings-config.ts`
- S3: `packages/llm-adapters/src/registry.ts`
- S4: `packages/config/src/config-loader.ts`
- S5: `apps/goal-server/src/runtime/settings-reload.ts`
- S6: `apps/goal-server/src/runtime/composition.ts`
- S7: `packages/browser/src/browser-goal-routes.ts`
- S8: `apps/goal-board/src/components/SettingsPage.tsx`
- S9: `packages/runtime/src/domain.ts`
- S10: `packages/web-contracts/src/wire.ts`
- S11: `packages/config/test/settings-file.test.ts`
- S12: `packages/storage/test/goal-snapshot-current.test.ts`

# Storage 文件契约清单

本清单以 `contracts/catalog/storage.json`、Storage 源码和真实装配入口为依据，登记 Storage 拥有的持久化文件族。字段定义以各文件族的 TS 类型为唯一来源；跨字段不变量、身份绑定、版本校验和错误映射留在对应 Store 或 Codec。所有族只支持当前版本；读取失败不迁移、不回退旧 Schema、不写回。

## 目录布局

Goal 专属内容集中在同一个目录；Run 执行文件位于该目录的 `runs/` 子目录。路径规则由 [`goal-workspace-layout`](../src/goal-workspace-layout.ts) 唯一定义，所有 Store 只通过它生成路径。

```text
goals/<base64url(goalId)>/
├── snapshot.json
├── archived                         （存在即表示已归档）
├── runs/<base64url(runId)>/
│   ├── trajectory.jsonl          （超过 64 MiB 后 trajectory.partN.jsonl）
│   ├── trajectory.index.db
│   ├── model-inputs.jsonl
│   ├── metrics.jsonl
│   └── trace.jsonl
├── blobs/                        （跨 Run 共享的内容寻址正文与 payload）
└── indexes/
    ├── summary.json              （Goal 列表派生摘要）
    ├── goal-index.json
    ├── metrics-coverage.jsonl
    └── retrieval/<base64url(runId)>.json
```

## 文件族

| 文件族 | 路径与版本 | 读取策略 | 不变量与错误 | 真实消费者 | 本方向处置 |
| --- | --- | --- | --- | --- | --- |
| 固定 Agent 兼容文件 | `agent-profiles/default.json`、`agent-profiles/supervisor.json`；`schemaVersion: 1` | 生成绑定 `reject` 未知字段 | Profile ID 必须匹配文件名；缺失返回 `undefined`；不安全路径、非法 JSON、生成绑定拒绝和 ID 不一致抛 `AgentProfileConfigurationError`（`INVALID_AGENT_PROFILE`），保留安全字段路径/问题分类，不含字段值或正文 | [`JsonFileAgentProfileStore`](../src/json-file-agent-profile-store.ts) → 冻结 Agent 定义 | 已迁移：`AgentProfileFile` TS DTO（含具名 `NonEmptyString`）+ `storage.agent-profile.file` 生成绑定；ID/路径与错误映射保留 |
| Supervisor Trigger SQLite | 宿主提供的 SQLite 数据库路径；`STRICT` 表与约束 | 使用 `runtime.trigger` 生成绑定校验每条不可变事件，并由 `TriggerStore` 校验路由状态及权限关联 | Trigger ID 唯一；重复 ID 一律冲突，不回放既有结果。不可变 Trigger 内容与单独路由位分开保存；Goal 保留/冻结、FIFO 队列、Worker 绑定和恢复状态由 Store 事务管理。权限决定以顶层 Goal 与 `replyTo` 匹配请求；Worker 应用后请求和回复在同一事务标记路由 | [`TriggerStore`](../src/trigger-store.ts) → Goal Server Scheduler | Trigger 事件、准入及队列归 Storage；来源认证和实际权限决定归 Goal Server |
| Goal Snapshot | `<goals-root>/<base64url(goalId)>/snapshot.json`；`metadata.schemaVersion: 1` | 严格拒绝未知字段 | 版本、消息身份与位置、Run/GoalPlan/Plan Route、待审批交互、账本、队列、模型选择和终态／归档 `finalization` 等跨字段规则由 Codec 与 Snapshot 校验器执行；生成 Schema 约束最终报告的枚举、长度、摘要格式与数组上限，语义校验拒绝非终态报告和状态／原因／交付状态失配；损坏、未知版本和非法组合抛 `GoalSnapshotProtocolError`（`INVALID_GOAL_SNAPSHOT`） | [`goalSnapshotCodec`](../src/goal-snapshot-codec.ts)、[`JsonFileGoalStore`](../src/goal-store.ts) | 已迁移：TS DTO + `storage.goal.snapshot` 生成绑定；跨字段与字段级语义校验保留 |
| Trajectory JSONL | `<goals-root>/<base64url(goalId)>/runs/<base64url(runId)>/trajectory.jsonl` 及超过 64 MiB 后的 `trajectory.partN.jsonl`；大型 payload 存于同 Goal 的 `blobs/<sha256>.json`，行内为 `storageEncodingVersion: 2`、`payloadRef` 或内联 `payload` | 运行时事件协议校验与存储编码校验 | 追加序号单调、Goal/Run 身份匹配、事件信封与 payload 判别；未知存储编码、歧义 payload、缺失 Blob 和非法事件抛 `TrajectoryProtocolError`；不按 Snapshot marker 推导提交边界 | [`JsonFileTrajectoryStore`](../src/json-file-trajectory-store.ts) → Runtime `TrajectoryStore` | 事件 DTO 与校验归 Runtime；Storage 只登记文件布局、Blob 引用与编码版本 |
| Trajectory SQLite Index | `<goals-root>/<base64url(goalId)>/runs/<base64url(runId)>/trajectory.index.db`；DELETE journal，`PRAGMA user_version = 1` | `node:sqlite` 严格 schema | 只存查询元数据与 JSONL 字节位置；可从 JSONL 删除重建；索引不得领先事实，不兼容 schema 直接删除 | [`TrajectoryIndex`](../src/trajectory-index.ts) → `TrajectoryStore` 内部 | `node:sqlite` 仍为实验 API；不参与事实或 Snapshot 恢复 |
| 模型输入记录 | `<goals-root>/<base64url(goalId)>/runs/<base64url(runId)>/model-inputs.jsonl` 与同 Goal 的 `blobs/<sha256>.txt`；清单 `schemaVersion: 1` | 手写清单与消息结构校验 | 正文 SHA-256 必须匹配引用；身份、阶段、Step、消息 shape 和 `goalId`/`runId` 必须匹配；不参与 Goal 恢复 | [`JsonFileModelInputStore`](../src/json-file-model-input-store.ts) → Runtime `ModelInputStore` | 已迁移：`ModelInputManifest` TS DTO + 生成绑定；正文摘要与消息 predicate 保留；Browser 可见性由轨迹水位门控，删除只能经显式 maintenance 命令 |
| Process Session | `<processes>/<base64url(goalId)>/<base64url(processId)>/session.json`；无独立版本 | 严格拒绝未知字段 | 非终态且宿主实例不同的记录投影为 `interrupted`；列表跳过不完整目录；通道 `meta.json` 校验偏移与分片 | [`JsonFileProcessSessionStore`](../src/json-file-process-session-store.ts) → Runtime `ProcessSessionStore` | 已迁移：`ProcessSessionFileRecord`/`ProcessChannelMetaFile` TS DTO + 生成绑定；宿主投影保留 |
| Retrieval Index Sidecar | `<goals-root>/<base64url(goalId)>/indexes/retrieval/<base64url(runId)>.json`；`schemaVersion: 1` | 严格拒绝未知字段 | 版本、Goal/Run 身份、document/source 身份唯一、序列范围、来源摘要、查询缓存与 `derivedThroughSequence` 边界；失配或损坏返回 `undefined` 以便重建 | [`JsonFileContextRetrievalIndexStore`](../src/context-retrieval-index-sidecar.ts) → `TrajectoryRetrievalIndexStore` | 已迁移顶层：`ContextRetrievalIndexSidecarFile` TS DTO + 生成绑定；嵌套文档、倒排与查询缓存由 `context-retrieval` 领域校验 |
| Goal Context Index | `<goals-root>/<base64url(goalId)>/indexes/goal-index.json`；`schemaVersion: 1` | 缓存无效返回 `undefined` | Goal 身份、来源摘要、来源边界、Stage/Note 结构与构建标识；失配不修改领域状态 | [`JsonFileGoalContextIndexStore`](../src/goal-context-index-store.ts) | 已迁移：`GoalContextIndexSnapshotFile` TS DTO + 生成绑定；缓存失配仍返回 `undefined` |
| Sandbox Grant 账本 | `<workspace-directory>/sandbox-grants.json`；`version: 1` | 严格拒绝未知字段 | 范围/goal 一致性、Grant ID 与来源唯一、matcher 结构；损坏账本失败关闭，不重置 | [`JsonFileSandboxGrantStore`](../src/json-file-sandbox-grant-store.ts) → `SandboxGrantStore` | 已迁移：`SandboxGrantLedgerFile` TS DTO + 生成绑定；账本身份唯一性保留 |
| 模型偏好 | `<workspace-directory>/model-preference.json`；`version: 1`，含 family、可选 name 与 modelId | 严格拒绝未知字段 | 缺失返回 `undefined`；损坏、未知版本或旧 profileId 记录拒绝读取和覆盖 | [`JsonFileModelPreferenceStore`](../src/json-file-model-preference-store.ts) → Runtime `ModelPreferenceStore` | 已迁移：`ModelPreferenceFile` TS DTO + 生成绑定 |
| 项目权限档位 | `<workspace-directory>/permission-profile.json`；`version: 1` | 严格拒绝未知字段 | 缺失或 workspace 不匹配时返回默认档位与 `revision: 0`；写入按 revision 乐观并发，成功递增 1；损坏或版本不受支持时读取与写入都失败关闭 | [`JsonFileProjectPermissionProfileStore`](../src/json-file-project-permission-profile-store.ts) → Permission `ProjectPermissionProfileStore` | 已迁移：`PermissionProfileFile` TS DTO + `storage.project-permission-profile` 生成绑定；revision 冲突保留 |
| 模型调用指标 JSONL | `<goals-root>/<base64url(goalId)>/runs/<base64url(runId)>/metrics.jsonl` 与 `<goal>/indexes/metrics-coverage.jsonl`；无独立版本，`recordType` 判别 | 逐行严格结构校验 | 身份匹配、同一调用同类事实不冲突、覆盖记录首个 Goal 标记唯一、缺口去重；用量为 `provider_reported`、`estimated`（供应商未上报时的本地 token 估算）或 `unavailable`；坏记录抛 `ModelCallMetricStoreProtocolError` | [`JsonFileMetricsStore`](../src/json-file-metrics-store.ts) → Runtime `MetricsStore`/`ModelCallMetricsCoverageStore` | 已迁移：指标与覆盖 TS DTO + 生成绑定；事实冲突与覆盖聚合保留 |
| Diagnostic Trace JSONL | `<goals-root>/<base64url(goalId)>/runs/<base64url(runId)>/trace.jsonl`；`traceSchemaVersion: 1` | 无读取校验器 | 只追加已脱敏、已限长的诊断记录；不参与 Snapshot、Trajectory 或恢复边界 | [`JsonFileDiagnosticTraceSink`](../src/json-file-diagnostic-trace-sink.ts) → Runtime `DiagnosticTraceSink` | Trace DTO 归 Runtime；Storage 只登记写入边界，不新增读取回退 |

## 版本与失败边界

- 只接受当前版本。Goal Snapshot、Trajectory、模型输入、Sidecar、Agent Profile、Grant 账本、偏好文件和权限档位文件的未知版本或损坏内容都在各自边界失败或缓存失效；没有旧版本迁移分支。
- 原子写入统一经 [`atomicWriteJson`](../src/json-file-write.ts)；JSONL 追加统一经 `appendJsonl`。审批等待、重启恢复和损坏文件处理继续由 Runtime 与各 Store 的现有状态转换承担。
- Agent Profile 的未知字段严格拒绝由生成绑定执行；该策略不扩展到其他文件族。
- Runtime 拥有的 Trajectory 事件和 Diagnostic Trace DTO 不复制到 Storage；Storage 负责其文件布局、追加顺序和错误包装。

## 迁移证据入口

- Catalog 登记与生成策略：`contracts/catalog/storage.json`。
- Snapshot 编解码：[`goal-snapshot-codec.ts`](../src/goal-snapshot-codec.ts)。
- 真实文件与恢复测试：`packages/storage/test/goal-store.test.ts`、`goal-snapshot-current.test.ts`、`trajectory-store.test.ts`、`trajectory-encoding.test.ts`、`trajectory-index-write.test.ts`、`trajectory-index-query.test.ts`、`trajectory-index-recovery.test.ts`、`trajectory-benchmark.test.ts`、`context-retrieval-index-sidecar.test.ts`、`sandbox-grant-store.test.ts`、`process-session-store.test.ts`、`session-metrics-store.test.ts`、`model-input-store.test.ts`。

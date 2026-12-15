# 配置解析

解析 LazyGoal Home、`<home>/settings.json` 与模型运行配置。本文描述当前实现、使用边界与限制；[公开入口](../src/index.ts)。

## 职责

Home 路径仍可定位工作区兼容的固定旧 Agent 文件，但不会为新安装初始化 Profile 目录。读取规则见 [Agent 定义](../../../apps/goal-server/notes/overview.md#正式-agent-定义)。

`@lazygoal/config` 拥有 LazyGoal Home、项目作用域与 workspace 路径、项目清单与 workspace 身份清单、项目登记表、设置文件读写、
运行配置加载及模型连接配置的读取与校验。共享模型调用契约（`LLMConfig`、`LLMProvider`、
`LLMConfigurationError`）归 [`@lazygoal/llm-core`](../../llm-core/notes/overview.md)，
本包单向依赖它，不反向被其依赖；启动入口按需组合路径与具体服务。

Home 路径解析是纯操作，不创建目录或清单。启动入口显式创建受保护目录并校验 workspace 清单；Home 默认位于 `$HOME/.lazygoal`，`LAZYGOAL_HOME` 仅接受绝对路径，`XDG_CONFIG_HOME` 不参与解析。

显式环境模型配置由调用方选定的环境对象读取，供应商标识保持开放、是否已注册由组合根校验，本包不查询模型目录。

## 设置文件

`<home>/settings.json` 是运行时配置的唯一权威，语法为 JSONC。`providers.<family>.<name>` 声明连接的
`baseUrl`、`apiKey` 与 `models[]`（`id`、`contextWindow` 必填），GEPA 过渡字段 `selection` 与 `gepa.reflection`
内联 `{family, name, model}`，另有 `context`、`executionMode` 与 `workspace.root`。不存在任何具名选择层。

OpenAI 的具名连接可在 `settings.json` 的 `providers.openai.<连接名>` 下声明 `"protocol": "responses"`。默认端点使用 OpenAI 模型目录。自定义端点的模型按该连接的 `models` 声明。 Desktop 管理的 `openai/chatgpt-plan` 连接使用 `chatGPTPlan: true`，设置里只保存其非敏感模型目录，例如容量与可选的 `reasoningEfforts`；凭据由 [Goal Server](../../../apps/goal-server/notes/overview.md) 保存。

[`settings-file.ts`](../src/settings-file.ts) 负责字节层：读取返回带 `sha256` 版本令牌的快照，写入以
0600 权限和临时文件重命名原子替换，按字段路径修改时只重写被改动的片段并保留注释与键顺序；
令牌与磁盘内容不一致时以 `SettingsFileConflictError` 拒绝写入。允许首次配置的调用方可读取空文档和缺失令牌，再凭该令牌原子创建设置文件。期间出现的文件会触发冲突。语法错误带 `file:line:col`。

[`settings-config.ts`](../src/settings-config.ts) 负责结构层：未知字段、家族是否已注册、端点是否可覆盖、
容量关系、同连接内重复模型标识、跨 family 重复实例名与引用完整性都在加载期判定，问题以字段路径报告。
`resolveSelectionConfig` 把选择解析为携带凭据的 `LLMConfig`，`toProviderDeclarations` 投影不含凭据的
供应商事实，`findLegacyConfiguration` 识别不再读取的旧路径。

[`config-loader.ts`](../src/config-loader.ts) 为普通调用按显式坐标解析选型，命令行必须同时提供连接名与模型 ID。
允许延迟选模的宿主可只加载连接声明；旧 `selection` 由 GEPA 的 Working 入口读取。已解析的 `LazyGoalRuntimeConfig` 同时携带本次使用的
已校验设置文档（含凭据），供组合根按 `(family, name, model)` 解析连接；该文档不得写入日志、快照或诊断。
`loadContextConfig` 只读同一份设置文件的 `context` 小节。

`config.toml`、`profiles/*.toml` 与 `provider-profiles.json` 不再被读取：设置文件缺失而其中任一存在时，
`LegacySettingsLayoutError` 逐个列出旧路径；加载不迁移、不删除，也不静默忽略。

凭据只允许存在于设置文件与进程内配置，不得进入 Goal、Trajectory、Benchmark 产物或 Diagnostic Trace。
[`api-key-mask.ts`](../src/api-key-mask.ts) 是响应与界面展示凭据的唯一掩码来源。

## 项目登记表

`<home>/projects.json` 记录用户创建的项目：`{ schemaVersion: 2, projects: [{ projectId, name, mainFolderId, folders: [{ folderId, path }] }] }`。
`projectId` 是创建时生成的稳定标识，与目录、Git 仓库或工作区身份无关；`name` 是去掉首尾空白后 1..72 字符的用户名；
`path` 是添加时 `realpath` 规范化后的绝对路径，同一项目内不重复，同一 Git 仓库的两个子目录是两个目录；`folderId` 在项目内唯一，
`mainFolderId` 引用本项目的某个目录或为 `null`。项目可以没有任何目录。
登记表只表达「用户希望它留在项目列表里」，不表示项目实例是否已装配；目录暂时不存在时条目保留，读取也不判断目录当前是否可用。

文件缺失视为空列表；版本不是 2、条目缺字段、项目名不合规、路径不是绝对路径、`projectId` 或项目内 `folderId` 重复、
`mainFolderId` 引用不存在的目录都按损坏拒绝，读取不修复、不迁移。
[`project-registry.ts`](../src/project-registry.ts) 负责校验与写入；原子替换与按文件串行化由
[`durable-file.ts`](../src/durable-file.ts) 提供，设置文件写入复用同一组原语。

## 项目作用域路径

[`home.ts`](../src/home.ts) 另解析单个项目的 Home 路径：`<home>/projects/<projectId>` 下依次是 `project.json` 清单、
`goals/`、`worktrees/`、`benchmarks/` 与 `gepa/`。项目清单 `{ schemaVersion: 1, projectId }` 只确认目录名与内容一致，
不重复登记表里的目录、项目名与主目录。`resolveProjectHomePaths` 是纯拼接并拒绝把非单个路径段用作目录名；
`ensureProjectManifest` 与 `ensureSecureProjectDirectories` 创建或校验它们。workspace 路径函数保留给 CLI 与 benchmark。

## 依赖边界

```text
应用组合根 ──> config ──> llm-core
应用装配   ──> llm ────> llm-core
```

`config` 单向依赖 `llm-core` 的共享模型契约；`llm` 同时依赖 `config` 的加载结果与 `llm-core` 的调用契约。依赖规则由
[`scripts/check-dependencies.mjs`](../../../scripts/check-dependencies.mjs) 校验。

## Context 工作窗口

设置文件的 `context` 小节提供 `epochLimitTokens` 与 `compactThresholdPercent`。前者为正的安全整数，用于把工作窗口
收窄到小于模型标称容量的值；后者接受 1–99 的整数，默认 80。`loadContextConfig` 只解析该小节，供不经过凭据校验的
宿主读取；完整加载路径把相同值映射为 `LazyGoalRuntimeConfig.context`。字段与取值在解析阶段校验，非法配置快速失败。
容量基数与阈值的使用规则由 `context-budget` 的 `resolveEpochCapacity` 统一解释。

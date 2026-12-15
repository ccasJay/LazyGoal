# 配置解析语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| LazyGoal Home | 运行时数据及配置根目录；不为新安装创建旧 Profile 目录。 | [配置解析](../README.md) | [模块说明](./overview.md) |
| 设置文件 | `<home>/settings.json`（JSONC）是运行时配置的唯一权威：连接声明、GEPA 过渡字段 `selection`、`context`、`executionMode` 与 `workspace`。 | [配置解析](../README.md) | [设置结构](../src/settings-config.ts) |
| 设置文件写入 | 0600 权限、原子替换、按路径保留注释的修改与版本冲突拒绝。启用首次配置时可凭缺失令牌原子创建。 | [配置解析](../README.md) | [设置文件读写](../src/settings-file.ts) |
| 项目登记表 | `<home>/projects.json`（schemaVersion 2）记录用户创建的项目：与目录无关的 `projectId`、1..72 字符的 `name`、`mainFolderId` 与本项目内的 `folders[]`，是项目身份、项目名与主目录的权威来源；0600 权限、原子替换、按文件串行写入，条目只增不减。 | [配置解析](../README.md) | [项目登记表](../src/project-registry.ts) |
| 项目清单与项目路径 | `<home>/projects/<projectId>/` 保存该项目的 `project.json`、`goals/`、`worktrees/`、`benchmarks/` 与 `gepa/`；清单只声明 `projectId`，与登记表里的目录和项目名分开。 | [配置解析](../README.md) | [Home 路径](../src/home.ts) |
| 选择坐标 | `{family, name, model}` 三元组；普通执行显式提供坐标；GEPA 以顶层 `selection` 与 `gepa.reflection` 内联声明角色，不存在具名选择层。 | [配置解析](../README.md) | [选择解析](../src/settings-config.ts) |
| 供应商声明投影 | 不含凭据的供应商与模型事实，供组合根生成目录来源。 | [配置解析](../README.md) | [加载器](../src/config-loader.ts) |
| 旧配置布局 | `config.toml`、`profiles/*.toml` 与 `provider-profiles.json` 不再读取；存在且缺少设置文件时逐个列出并失败。 | [配置解析](../README.md) | [设置结构](../src/settings-config.ts) |
| 端点与容量规则 | URL 形状与正安全整数的判定；供应商事实归适配器注册表，本包不维护供应商清单。 | [配置解析](../README.md) | [Provider Rules](../src/provider-rules.ts) |
| 凭据掩码 | 响应与界面展示凭据的唯一掩码来源。 | [配置解析](../README.md) | [凭据掩码](../src/api-key-mask.ts) |
| LLMConfig 与配置错误 | 共享模型连接契约与唯一配置错误构造器；本包只负责读取、合并与校验。 | [LLM 核心契约](../../llm-core/README.md) | [配置契约](../../llm-core/notes/overview.md) |
| OpenAI 连接协议 | 连接显式使用 Responses；缺省时沿用供应商协议。Desktop 套餐连接由宿主创建，只声明模型目录和可选推理档位。 | [配置](../README.md) | [连接解析](../src/settings-config.ts) |

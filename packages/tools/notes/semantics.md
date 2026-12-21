# 内置工具语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 验证命令收据 | Bash 记录可核对的工作区版本，无法确认时保留执行结果。 | [内置工具](../README.md) | [源码](../src/bash.ts) |
| 工具输入 TS 契约 | 各工具在源码中声明的输入 interface 与 JSDoc 约束；Catalog 登记其生成身份。 | [内置工具](../README.md) | [模块说明](./overview.md)、[Catalog](../../../contracts/catalog/tools.json) |
| 工具输入生成绑定 | 由 Catalog 从 TS 输入生成的 Schema、校验器与 `ContractBinding`；工具注册与准备消费。 | [内置工具](../README.md) | [模块说明](./overview.md)、[生成目录](../src/generated/) |
| BashTool | 可按执行命令或运行测试的短语发现的受控 Shell 工具；附加工作区根目录按主根档位进入 Seatbelt 读写范围。 | [内置工具](../README.md) | [模块说明](./overview.md) |
| 附加工作区根目录 | 与主根并列的绝对路径集合；沙箱越界判定、Seatbelt 读写范围、`.git` 保护与计划根目录匹配共同消费。输入路径可相对主根，也可指向集合内的绝对路径，相对路径仍以主根为基。 | [内置工具](../README.md) | [沙箱说明](../../sandbox/notes/overview.md)、[默认工具装配](../src/default-tools.ts) |
| 仓库正文搜索 | `search_code` 在绑定执行根中定位字面量，返回命中路径、行号和片段；部分结果说明原因，不列出跳过的路径，不执行 Shell。 | [内置工具](../README.md) | [模块说明](./overview.md)、[搜索契约](../src/search-code.ts) |
| 文件名发现 | `find_files` 用 Glob 匹配文件路径，不读取正文。 | [内置工具](../README.md) | [查找契约](../src/find-files.ts) |
| 补丁解析失败 | `apply_patch` 在写前格式错误中提供可用格式示例，仅在能只读核验目标时提供版本摘要。 | [内置工具](../README.md) | [补丁工具](../src/apply-patch.ts) |
| 只读并行声明 | 目录列举、文件查找、正文搜索与文件读取可与同类调用并行，授权仍逐次检查。 | [内置工具](../README.md) | [模块说明](./overview.md)、[工具契约](../../tool-core/src/types.ts) |
| Shell 输出截断 | 输出超过保留范围时，结果包含受影响流的原始与省略字符数。 | [内置工具](../README.md) | [Bash 工具](../src/bash.ts) |
| 文件写入别名 | 分别对应文件创建或保存、编辑、补丁应用；仅供授权范围内发现。 | [内置工具](../README.md) | [写入](../src/write-file.ts)、[编辑](../src/edit-file.ts)、[补丁](../src/apply-patch.ts) |
| 文件写入核验 | 宿主在每次实际写入前后核验版本；无法核验则省略引用并标记不完整，不改变工具结果。 | [内置工具](../README.md) | [采集入口](../src/internal/file-change.ts)、[模块说明](./overview.md) |
| 精确写入能力声明 | 配置逐文件核验入口的文件工具声明 `exactFileChanges`，使 Runner 采用精确引用并避免全工作区扫描；未声明时由 Runner 回退元数据观测。 | [内置工具](../README.md) | [写入](../src/write-file.ts)、[编辑](../src/edit-file.ts)、[补丁](../src/apply-patch.ts)、[工具契约](../../tool-core/src/types.ts) |
| ReadFileTool | 文件读取工具。 | [内置工具](../README.md) | [模块说明](./overview.md) |
| 进程工具 | `process_start`/`process_read`/`process_stop` 的输入契约、可信身份与结果映射。 | [内置工具](../README.md) | [进程工具实现](../src/process-tools.ts) |
| 受管进程管理器 | 会话归属、额度、停止与自有句柄结算。 | [进程会话运行时](../../process-runtime/README.md) | [管理器实现](../../process-runtime/src/process-manager.ts) |
| 默认网页搜索后端 | 零配置 DuckDuckGo HTML 后端；结果、明确零结果与不可识别结构分别对应结果数组、空数组与 `WEB_SEARCH_UNRECOGNIZED_RESPONSE`。 | [内置工具](../README.md) | [DuckDuckGo 后端](../src/web/search-duckduckgo.ts) |
| 网页抓取安全边界 | URL 协议与凭据、本机/私网/保留地址、逐跳 DNS 校验与连接地址绑定、最多 5 跳重定向、Host/TLS 身份、请求自有连接释放，以及导入 `undici` 后恢复 Node 内置 fetch 的环境代理 dispatcher。 | [内置工具](../README.md) | [默认抓取 handler](../src/web/fetch-default.ts)、[URL 与地址策略](../src/web/fetch-url-policy.ts) |
| 网页响应解码 | content-type 白名单、charset 与 HTML meta 嗅探、UTF-8 回退、2 MiB 字节上限及稳定抓取错误码。 | [内置工具](../README.md) | [默认抓取 handler](../src/web/fetch-default.ts)、[Web Fetch Tool](../src/web-fetch.ts) |
| HTML 文本抽取 | `html-to-text` 结构化抽取、单行折叠与分页 UTF-16 语义。 | [内置工具](../README.md) | [抽取实现](../src/web/html-extract.ts)、[Web Fetch Tool](../src/web-fetch.ts) |

## Bash 测试收据

直接的 `node --test` 在 Bash 原有执行和授权之后记录真实退出码与识别出的测试计数。仅前后文件版本一致时附加工作区印记。失败后的同命令在已确认代码版本发生变化时可以重试，仍受原来的授权和执行流程约束。

`read_architecture` 是工作区 Agent 的按需只读工具。overview 返回有界组件目录，node 与 edge 返回当前 Goal 执行根内的静态关系和文件证据；缺失或无权读取不回退到其他目录，也不返回源码正文。

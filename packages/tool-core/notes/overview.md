# 工具核心

本包提供不依赖 Goal、GoalStore 或 Runner 的工具定义和执行注册表。Runtime 负责权限、提交与重试边界；具体文件或 Shell Tool 在 [Tools](../../tools/README.md)。

## 输入与执行

[createToolRegistration](../src/registration.ts) 只接受带 `inputBinding` 的 [BoundTool](../src/types.ts)，在 `prepare` 中调用一次 `inputBinding.read(input, "strip")`。已知字段错误由绑定 Schema 和生成校验器拒绝；未知字段被移除并保留有界 `inputDiagnostic`，隔离后的 canonical 输入再进入 Tool 语义校验与执行闭包。[InMemoryToolRegistry](../src/registry.ts) 按工具 ID 查找注册项。调用方不能跳过已注册的输入准备后直接把模型 JSON 当可信参数。

`ToolDefinition` 只描述模型可见身份、说明、发现别名与只读分类；`BoundToolDefinition` 增加权威输入 `ContractBinding`，注册、准备、模型声明和远程 Worker 清单都消费该绑定。`ToolDefinition` 不再携带第二份输入 AST。生产工具全部消费 Catalog 生成的绑定；测试夹具使用 [JSON Schema 辅助函数](../test/binding-fixtures.ts) 构造隔离绑定，不读取旧 Contract AST。

`ToolDefinition.discoveryAliases` 是可选的工具发现名称，注册时复制保存；它不进入模型 Schema，也不改变 Tool 授权或执行权限。

`ToolDefinition.isReadOnly` 是实现者声明的副作用分类，不授予 Profile 权限，也不是授权阶段的前置门。业务 Tool 能否执行仍由 Profile、Tool Policy、Action 审批和沙箱规则决定；Runtime 在程序内子调用的自动重放与未知结果判定中读取该声明。

[prewriteFailureVersion](../src/types.ts) 是可选的写前失败核验入口。注册项用同一次准备的规范化输入绑定闭包，供 Runner 在授权后只读核验目标版本。不能确认写入前失败或无法核验时返回 `undefined`；版本不替代审批，不进入模型工具声明或 Observation。

[ToolExecutionContext](../src/types.ts) 由 Runner 注入可信的 Goal、Run 身份。文件工具可以通过 `recordFileChange` 提交单次写入的相对路径和前后版本摘要。引用不含正文，不是工具参数或 Observation，也不授予读取或写入权限。

工具可在 [BoundTool](../src/types.ts) 上声明 `parallelRead`。注册时保留该能力，只有可安全重放、无副作用且互相独立的读取才能声明。授权、预算和顺序提交由 [Runtime](../../runtime/notes/overview.md) 负责。

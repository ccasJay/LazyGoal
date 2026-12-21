# 沙箱执行语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| WorkspaceSandbox | 工作区路径及执行边界；可绑定多个根目录，相对路径以主根为基，绝对路径按根目录集合词法裁决。 | [沙箱执行](../README.md) | [模块说明](./overview.md) |
| Effective Sandbox Scope 上限 | 实际文件范围由相同访问方向的授权文件或目录树覆盖，网络能力不得超过可信 Goal 上限。 | [沙箱执行](../README.md) | [能力范围判断](../src/capability.ts) |
| Sandbox Mode | Seatbelt 文件边界档位：`workspace-write`、`read-only`、`danger-full-access`；网络由独立参数决定。 | [沙箱执行](../README.md) | [策略生成](../src/macos-seatbelt.ts) |
| Sandbox Protection Status | 平台是否实际强制文件与网络边界；未强制时给出可读原因。 | [沙箱执行](../README.md) | [能力探测](../src/macos-seatbelt.ts) |
| Program Sandbox | 独立的程序计算执行边界。 | [沙箱执行](../README.md) | [模块说明](./overview.md) |
| 工作区普通文件句柄 | 在已授权根内逐段校验、阻止链接与已知凭据路径；只返回复核过的读取结果。 | [Sandbox](../README.md) | [句柄校验](../src/verified-workspace-entry.ts)、[保护路径](../src/protected-workspace-file.ts) |
| 工作区只读文本读取 | 在已授权根内复核真实根与普通文件后读取有界 UTF-8 文本；保护路径、链接、二进制、私钥块、超限与取消返回无结果，不授予执行权限。 | [Sandbox](../README.md) | [句柄校验](../src/verified-workspace-entry.ts)、[模块说明](./overview.md) |
| 工作区基线 | 根绑定的有界元数据快照，只含身份与修改元数据，不含正文；不完整基线不能用于创建/删除判断。 | [Sandbox](../README.md) | [工作区增量](../src/workspace-delta.ts)、[模块说明](./overview.md) |
| 工作区增量 | 有界变化元数据：创建、修改、删除、可靠重命名、生成物与不确定条目，携带覆盖度、归属、原因与可选摘要/未知内容说明。 | [Sandbox](../README.md) | [工作区增量](../src/workspace-delta.ts)、[模块说明](./overview.md) |
| 受控路径提示 | 调用方声明的完整相对文件或目录前缀，只收窄基线/增量核对范围；非法或受保护提示回退完整扫描并记录原因。 | [Sandbox](../README.md) | [工作区增量](../src/workspace-delta.ts)、[模块说明](./overview.md) |
| 程序增量汇总 | 将程序子调用增量汇总为 `aggregate` 归属与 `program` 作用域的外层摘要，不独立计入单动作产物。 | [Sandbox](../README.md) | [工作区增量](../src/workspace-delta.ts)、[模块说明](./overview.md) |
| 增量消费归属 | Runtime 只把完整、`action` 归属与动作作用域的非生成非临时条目或精确引用计入交付物与验证时效；部分、不确定、批次、程序与聚合摘要不计作结果。 | [Sandbox](../README.md) | [工作区增量](../src/workspace-delta.ts)、[Runtime 进展评估](../../runtime/src/progress-assessment.ts) |

## 测试证据的执行根版本

[版本印记](../src/verification-workspace.ts)在已绑定根内只读检查文件身份与修改元数据，不保存正文。扫描受时限、深度与数量约束，跳过受保护路径、依赖与已知缓存。链接、无法完整扫描或无法重绑时不产生可验证版本，不能作为隔离或安全证明。

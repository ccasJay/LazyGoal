# Desktop 监督 API

所有请求使用当前宿主签发的 Bearer。带 Origin 的请求还须匹配桌面来源。Linux 预览只提供认证后的 GET /api/preview。旧项目、Trigger 和执行路由不再注册。

| 请求 | 语义 |
| --- | --- |
| GET /api/supervision | 通过只读线程返回已提交快照。打开库时先取得租约并对账。 |
| GET /api/supervision/detail?environmentId=…&goalId=… | 带 `workerId` 时返回该委派的时间线，否则仅返回已验收候选的文本文件和补丁。归属不符或内容不可用返回 409。 |
| POST /api/supervision | 按[共享契约](../../../packages/web-contracts/src/wire.ts)提交连接、环境、草稿、助手消息、确认、决定或控制。 |
| GET、POST、PATCH、DELETE /api/supervision/login | 查询、发起、取消登录或断开连接。 |
| POST /api/supervision/login/models | 刷新可用的登录模型。 |
| GET /api/supervision/opencode-go/models?connectionId=…&revision=… | 认证后按已登记 Go 连接修订读取文本工具模型目录，不返回凭据。 |

`ask` 携带稳定消息标识，可显式指定委托、Goal 或待修订的提案。`exploration` 和 `proposal` 按各自标识与修订接收用户决定，普通对话不是确认。提案只支持单进程的 `grep`、`diff`、`cmp` 或 `test` 验收；使用受限环境中的绝对路径与独立参数，至少一个参数必须关联拟写文件。

服务拒绝额外身份字段与旧预算字段。格式错误返回 400，过期决定、冲突修订或不可用库返回 409。控制请求收到 202 时尚未确认写入，应继续读取目标状态。HTTP 成功不代表目标达成。角色端点只供本机宿主使用，页面不持有它们的令牌。

客户端失去回包时应先重新读取快照，依稳定的环境、消息、提案及 Goal 标识核对结果，不凭 HTTP 断开判断写入失败。重新打开会显示仍有效的用户决定；基线或连接不再匹配时，显示已过期。

追加决定的 state 为 unavailable 表示原决定身份仍存在，但当前执行尚未核实而不可回答；409 supervision_decision_unavailable 不改变权限或额度。expired 是确定关闭的决定，不能再次操作。

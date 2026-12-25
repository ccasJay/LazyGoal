# 第一轮：环境、Codex 与 A2A

本轮实现 TODO 1–3。角色完成只说明该次角色任务结束，不代表 Goal 验收。旧入口仍然保留；打开新入口不会唤醒旧 `coordination.sqlite`。

## 第二轮怎么接

- `createDesktopHttpServer().supervision` 是仅供宿主使用的对象，不是 WebView RPC。确认用户动作、Goal / Delegation / Attempt / Generation 都应由宿主创建；不能从模型工具实参采信身份与路径。
- 在首次派单前通过 `registerOperations(role, operations)` 按角色安装领域工具。工具返回公开事实；有副作用的具体操作须验证参数、权限和版本，并在自己的事务中写动作与原收据。工具回调提供宿主绑定的身份、threadId、turnId、callId；重启后不能盲目重放。
- 通过 `submit({key,identity,prompt})` 提交每次工作，拿到 A2A Task。业务键由调用方稳定生成；同意图重复提交取回原 Task，同键异内容拒绝。用 `get(env,role,taskId)` 对账；`cancel` 返回快照，请求本身不证明退出。没有旧执行句柄时拒绝宣称已停止。
- 实现 Worker 仅接受宿主已在私有监督目录 `worktrees/<environmentId>/<delegationId>` 创建的 linked worktree。其 Git common dir 必须与登记仓库匹配，git dir 不能是主仓库。下一轮的宿主负责创建工作树、版本发布、配额和授权，不要把路径作为 WebView 参数或模型选项。
- 连接、派发、Codex 绑定分别由单写线程持久化。变更 Provider、模型或修订不自动迁移；未核清的 Worker 不重开。新尝试在同一委派下从已完成或已确认中断的原线程恢复。未结副作用对账及预算账本分别属于后续 TODO。

## 已验证

测试完全在 Linux 云机进行，不需要外部模型或用户凭据。

- Desktop HTTP：两份环境重开、独立 Supervisor 标识；旧库副本不变；遇到异构 SQLite 格式拒绝写入；秘密不回传，匿名不能访问登录管理。
- 固定 Codex 0.180.0 的目标平台二进制、生成类型与许可随包。一个进程并发四个角色、两个不同模型、两个独立脚本 Responses 服务；各自的认证、模型和回调 thread/turn 一一对应。三个决策角色只有获准工具；Worker 只见已准许的编码及领域工具。配置/模型目录、请求实际工具与返回的工具事件都受约束，未知调用fail closed。
- 固定 A2A JS SDK 1.3.0 的 1.0 JSON-RPC：并发与重送仅一次执行，同键异内容拒绝；异主体不能读；重建 handler 不会把失联执行误报为已取消。替身通过同一 RoleExecutor/Task 契约。
- 组合测试从真实 Desktop HTTP 登记开始，经真实 A2A 与打包版 Codex完成工具往返；重启前后重送沿用原 Task，已结束 Worker 的新尝试恢复原线程并产生新工具回调。
- ChatGPT 登录使用独立凭据目录，令牌只交给固定官方 Responses 地址。自定义端点只接收它自己的凭据；Codex 子进程只得到本机代理令牌。真账户授权、外部 OpenRouter/OpenCode Go 或付费调用未做。
- `npm run check:quick`、`npm run check:dependencies`、`npm run check:docs`、协议生成一致性、Linux sidecar 构建和 smoke。Linux Preview 只验 READY、认证、预览保护与退出；不当作原生 macOS 证据。
- `npm test` 的契约、类型、文档、依赖及 Python 测试段通过；最后的既有 tsx CLI 因云机 Unix IPC（`listen EPERM /tmp/tsx-…pipe`）无法启动全量 TS 测试。另用 `node --import tsx --test apps/goal-server/test/supervision-*.test.ts` 验收该轮，及旧协调/Worker/Desktop Assistant 定向回归。
- 还没有验收实际 Worker 编辑/OS 沙箱检查、正式 Apple Silicon 安装包、真实模型或完整 Goal 闭环。不要从这些合成 Responses 用例推断模型质量。

## 复跑

在干净分支安装仓库及 Goal Board 依赖后，运行以下命令。npm 安装不能省略目标平台 Codex 可选依赖。

```sh
npm ci
npm ci --prefix apps/goal-board
npm run check:quick
npm run check:dependencies
npm run check:docs
npm run contracts:generate -- --check
node apps/goal-server/scripts/codex-protocol.mjs --check
node --import tsx --test apps/goal-server/test/supervision-*.test.ts
npm run --prefix apps/goal-server build:sidecar
npm run --prefix apps/goal-server smoke:sidecar
npm test
```

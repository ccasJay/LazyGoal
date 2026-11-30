# 桌面接入规划：Tauri 宿主 + HTTP/SSE 直连

## 状态

- 边界已全部确认；实施按下方顺序推进。
- 不在本规划内：CI 接入、公证（notarization）。

## 已确认的方向

- Tauri Rust Core 只承担宿主职责：窗口、原生能力、sidecar 启停与监管、连接信息与生命周期事件。
- 业务通信不经过 Rust：React WebView 直接与 Node sidecar 走现有 HTTP API 与 SSE。
- 复用现有客户端实现：`browserApi`、`requestContract`、`readSseMessages`、`useRunStream` 保持一套。
- Node sidecar 继续作为唯一业务后端：LocalHost、多工作区、Worker 调度、认证与审批都不移动。
- 接受 React 持有后端访问凭证这一取舍；凭证只保存在运行时内存中。
- 不使用 Rust 领域命令，不实现 Rust SSE 桥接。

## 边界清单

| 编号 | 边界 | 状态 | 决定摘要 |
| --- | --- | --- | --- |
| B1 | 路径作用域与客户端接缝 | 已确认 | 显式注入 workspaceId，请求层用 `resolvePath` 插入 `/api/projects/{id}` |
| B2 | 连接信息、凭证来源与启动门控 | 已确认 | 保留现有三个入口，底层换成原子连接 store；`ready` 前渲染加载态 |
| B3 | 跨源预检、CORS 与 CSP | 已确认 | 统一 CORS 中间件 + Origin allowlist（默认拒绝），OPTIONS 在鉴权前短路，CSP 收窄 `connect-src` |
| B4 | 桌面路由缺口：workspace / metrics / architecture | 已确认 | 按项目补齐全部只读 API 路由（含架构、轨迹、模型输入、Spec 草案、指标）；静态与 healthz 不归 sidecar |
| B5 | macOS 直连可行性验证与失败退路 | 已验证（S0） | 最小 Tauri 2 壳实测 GET/POST/SSE/Origin/CSP 全部通过，按直连方案继续 |
| B6 | sidecar 生命周期：重启、日志、单实例、退出语义 | 已确认 | 关窗保留应用与 sidecar，Cmd+Q 终止；其余六项按建议值 |
| B7 | 打包与签名：Node、rg、资源布局 | 已确认 | 每架构单独打包，先做 macOS aarch64；Node 22.22.2 预签 JIT entitlements |
| B8 | 多工作区导航与首版 UI 范围 | 已确认 | 最小导航：已打开项目列表 + 打开目录 + 切换/关闭，不持久化 |

## 讨论记录

### B1 路径作用域与客户端接缝

**现象**

Web 客户端使用无工作区路径（`/api/goals`、`/api/control`、`/api/settings`、`/api/providers/*`），指标另走 `/goals/:goalId/metrics`。桌面 sidecar 只挂 `/api/projects` 与 `/api/projects/:workspaceId/*`，后者去掉项目段后复用同一套 `/api/*` 路由。`baseUrl` 只能加在最前，无法插在 `/api` 后面。

**备选方案**

- A：显式注入 `workspaceId`，请求层用 `resolvePath` 插入项目段。
- B：sidecar 增加“当前项目”别名，客户端路径不动。
- C：桌面单独一套项目作用域客户端。

**决定：A**

理由：服务端不改动，作用域显式，与 `/api/projects` 语义一致；B 会引入隐式“活动项目”状态，C 会形成两套数据层。

**实现要点**

- 连接信息包含 `workspaceId`（见 B2）。
- `resolvePath` 规则：`/api/projects*` 原样放行；其他 `/api/*` 与 `/goals/*` 前插 `/api/projects/{workspaceId}`。
- 覆盖范围：`requestContract`、`requestJson`、control、settings、`events`、metrics。
- `workspaceId` 变化视为连接变化：取消在途请求与 SSE 订阅后用新前缀重发。
- 指标路由由 B4 决定挂载到 `/api/projects/{workspaceId}/goals/:goalId/metrics[/stream]`，与 `resolvePath` 的 `/goals/*` 规则一致。

**S2 实现**

`api-connection.ts` 保存连接四元组单例；`resolveApiPath` 对 `/api/projects*` 原样放行，其余 `/api/*` 与 `/goals/*` 前插 `/api/projects/{workspaceId}`，没有连接或尚未打开项目时原样返回。`api.ts` 的 control、settings、events、metrics 流与两个通用请求函数统一走 `apiUrl`，SSE 与指标流结构不变。

### B2 连接信息、凭证来源与启动门控

**现象**

凭证来源写死在 URL hash：`readAccessToken` 读 `window.location.hash`，`authorizedHeaders` 每次请求重读，`useGoalBoardApp` 用 `useSyncExternalStore(subscribeAccessToken, readAccessToken)` 驱动 shell，`enabled` 与 New Goal 按钮都取决于 token 长度；无 token 时显示的是 Web 专用提示。桌面没有 hash，启动瞬间会走到错误分支。

**备选方案**

- A：保留入口函数，底层换成可注入的单一连接 store。
- B：显式 `ConnectionProvider` / Context。
- C：桌面把 token 写进 hash。

**决定：A**

理由：改动面最小，Web 路径保持不变；B 需要在模块级 `browserApi` 与 React 树之间再加一层；C 违背“凭证不进 URL”。

**实现要点**

- 连接对象为不可拆分的四元组 `{ baseUrl, token, workspaceId, hostEpoch }`，`setConnection` 原子替换并只发一次通知。
- `readAccessToken` / `subscribeAccessToken` / `hasAccessToken` 三个入口保持不变；Web 默认从 hash 读取，桌面由 IPC 写入。
- `hasAccessToken` 在桌面只在 `ready` 之后为真；根组件在此之前渲染加载态，不挂载 `WorkspaceShell`。
- `hostEpoch` 变化复用 `useGoalBoardApp` 现有的“凭证变化即刷新”逻辑，并取消旧请求与订阅。
- sidecar 启动失败由 Rust 提供可重试的错误状态，UI 不停在空连接上。
- 凭证不写入 `localStorage` / `sessionStorage` / URL。

**S2 实现**

`readAccessToken` / `subscribeAccessToken` 移到 `api-connection.ts` 并由 `api.ts` 原样再导出，调用方不变；连接整体替换并只通知一次，Web 回退到地址 hash。`main.tsx` 在桌面模式下动态导入 Tauri API 并执行 `backend_connection`，校验载荷后才写入连接、挂载 `WorkspaceShell`；命令失败时显示可重试的错误态，没有项目时显示占位状态，不渲染 Web 专用提示。`isDesktopRuntime` 除 `tauri:` 与 `tauri.localhost` 外还识别 Tauri 注入的 `isTauri` 标记与 IPC 桥，覆盖 `tauri dev` 的 `http://127.0.0.1:*` 页面源。

### B3 跨源预检、CORS 与 CSP

**现象**

页面源与 sidecar 不同源（`tauri://localhost`、`http://tauri.localhost`、dev 的 `http://localhost:1420`）。请求带 `Authorization`，必然触发 `OPTIONS` 预检；而桌面 guard 对所有请求先验 Bearer，预检不带凭证，直接 401，整条链路在第一步就断。全仓库目前没有 CORS/OPTIONS 处理。

既有的同源守卫（session 路由的 `sec-fetch-site`、指标路由的 Origin 比较）不在桌面路由上，但若后续挂载这些路由会被直接 403。

**备选方案**

- A：统一 CORS 中间件 + Origin allowlist，OPTIONS 在鉴权前短路，CSP 收窄 `connect-src`。
- B：`Access-Control-Allow-Origin: *`。
- C：同源方案，由 sidecar 提供静态页面并开放远程 IPC。

**决定：A**

理由：保留“只有本应用 WebView 能读响应”的纵深防御；C 会把系统能力暴露给一个 HTTP 源。

**实现要点**

- allowlist 由 Rust 通过环境变量注入，默认空表示不返回任何 CORS 头（失败关闭）。
- 只有请求带 `Origin` 时才校验；不带 Origin 的 CLI/curl 继续按 Bearer 工作。
- 预检返回 204，回显匹配的源，带 `Access-Control-Allow-Headers: authorization, content-type, accept`、`-Allow-Methods: GET, POST, DELETE, OPTIONS` 与 `Vary: Origin`。
- SSE 响应同样带 CORS 头；Bearer 仍是唯一鉴权。
- 既有两处同源守卫若被挂到桌面，必须改用同一个 allowlist。
- Tauri CSP 显式配置 `connect-src 'self' http://127.0.0.1:*`（端口动态，只能通配）。
- 生产页面源为 `tauri://localhost`，macOS 开发模式（`tauri dev`）为 `http://127.0.0.1:1430`；allowlist 在开发时必须同时接受两者。
- CSP 还必须允许 Tauri IPC 的 `ipc: http://ipc.localhost`，否则命令调用产生 `connect-src` 违规。

**S1 实现**

`desktop-cors.ts` 解析 `LAZYGOAL_ALLOWED_ORIGINS` 并精确匹配。`createHttpService` 接受有序中间件数组，CORS 先于 Bearer 执行：允许的预检返回 `204` 与协商头，不允许的来源返回 `403 origin_not_allowed`，不带 `Origin` 的请求继续按 Bearer 工作。正常响应回显 `Access-Control-Allow-Origin` 与 `Vary: Origin`，包括 SSE。指标路由通过 `allowOrigin` 使用同一 allowlist，保留自身的回环 Host 校验。
- Windows 的 Private Network Access 预检可能额外要求 `Access-Control-Allow-Private-Network: true`，留到 Windows 打包时验证。

### B4 桌面路由缺口

**现象**

Web 端由 CLI 挂了 9 组路由，桌面 sidecar 只挂了两组（项目 CRUD + 项目作用域业务路由）。缺失：workspace 上下文、trajectory、model-inputs、spec-drafts、metrics、architecture。设置为随项目前缀挂载，实际可用。

各缺失路由对应的 UI：轨迹面板 4 个调用点、模型输入查看器 2 个、Spec 草案面板 1 个、指标 2 个（失败后 800ms 重试）、workspace 头部 1 个、架构视图 6 个。

**备选方案**

- A：补齐五组只读路由（workspace / trajectory / model-inputs / spec-drafts / metrics），架构隐藏。
- B：只补 workspace，其余用能力开关隐藏。
- C：全部补齐，包括架构，与 Web 完全对齐。

**决定：C**

**实现要点**

- 每组按项目解析依赖；`ProjectInstance` 已持有 `goalStore`、`trajectoryStore`、`sessionMetricsService` 与模型输入、Spec 读取器，属于装配而非新架构。
- 路径统一由 B1 的 `resolvePath` 加项目前缀：`/api/goals/:id/trajectory*`、`/api/goals/:id/model-inputs`、`/api/goals/:id/spec-drafts/:runId`、`/api/project/workspace`、`/api/project/architecture*` 都落在 `/api/projects/{workspaceId}/` 下。
- 指标不走 `/api` 前缀：`/goals/:id/metrics[/stream]` 需挂到 `/api/projects/{workspaceId}/goals/:id/metrics`，与 `resolvePath` 的 `/goals/*` 规则一致。
- 指标路由自带同源守卫，必须接入 B3 的 Origin allowlist，否则 `tauri://localhost` 被 403。
- 架构路由包含扫描、源码版本与指标刷新（含写操作），需要单独验收，并确认其写入不影响工作区。
- 静态资源与 `/healthz` 不挂：页面由 Tauri 托管，存活状态由 Rust 的 READY 掌握。
- 新增一组路由面宽测试：枚举期望的路由族并断言桌面服务全部可达；CORS 预检测试覆盖带与不带 Origin 的请求。

**S1 实现**

`ProjectInstance.createReadApiDependencies()` 暴露 Runtime 中的 Goal Store、轨迹查询、模型输入、Spec 草案与指标服务。`createBrowserProjectGoalRoutes` 新增 `createExtraRoutes(workspaceId)`，按前缀把只读路由追加到同一项目子应用。`desktop-project-read-routes.ts` 组合 workspace、architecture、trajectory、model-inputs 与 spec-drafts 路由，并把 metrics 路由挂到 `/api`。项目段后的路径以 `/api/` 开头时原样转发，否则补上 `/api`，因此完整 API 路径与 `/goals/...` 简写都可命中。

### B5 macOS 直连可行性验证与失败退路

**现象**

B1–B4 依赖同一假设：WKWebView 能从 `tauri://localhost` 直接访问 `http://127.0.0.1:{port}`，带自定义 `Authorization`，且流式响应不被缓冲。以下五点必须实测：

1. 自定义协议源发出的 `Origin` 是具体值还是 `null`。
2. 混合内容与 ATS 是否拦截 loopback HTTP。
3. 跨源 `fetch` 的 `ReadableStream` 是否逐块交付。
4. `OPTIONS` 预检是否带 `authorization` 请求头。
5. `connect-src http://127.0.0.1:*` 端口通配是否生效。

**决定：A，先做 spike**

**实施要点**

- 建最小 Tauri 2 壳（作为后续 `apps/desktop` 的起点），内嵌探针页面。
- 探针对真实 sidecar 依次执行：带自定义头的 GET、POST、SSE，并输出 `status / Origin / CORS 响应头 / 首字节时间 / 流式块数`。
- 通过标准：GET 与 POST 成功、SSE 在首个事件后 2 秒内交付且块数大于 1、`Origin` 可被 allowlist 匹配。
- 失败退路（只登记）：`Origin: null` → 显式允许 `null` 或改 Rust 注入请求头；混合内容被拦 → Rust 代理或 TLS；SSE 被缓冲 → 轮询 + 事件补偿。

**实施调整（S0）**

真实 sidecar 在 S1 之前没有 CORS，预检必然失败，无法观测到请求的 `Origin`。因此 S0 改用开发专用的回声服务回答平台问题（它会回显服务端看到的 `Origin` 与请求头，并流式输出 3 条 SSE），真实 sidecar 的直连验证据推迟到 S1 与 S3。回声服务与探针页在 S4 接入真实前端时删除。详见 [tasks.md](./tasks.md)。

**S0 实测结果（环境：macOS，Tauri 2.13.0，Rust 1.97.1）**

生产形态：`tauri build --debug --no-bundle` 后直接运行二进制，页面源 `tauri://localhost`。

| 问题 | 观察 | 结论 |
| --- | --- | --- |
| 1. 请求源 | 预检与实际请求的 `Origin` 都是 `tauri://localhost`；`sec-fetch-site: cross-site` | 具体源，可进入 allowlist；不是 `null` |
| 2. 混合内容与 ATS | 从 `tauri:` 安全上下文向 `http://127.0.0.1:{port}` 的 GET/POST 均成功，`isSecureContext: true`，无页面错误 | loopback HTTP 未被拦截，不需要 ATS 例外 |
| 3. SSE 分块 | 3 个事件在 106/205/307ms 到达，3 次独立读取，总耗时 307ms | 跨源流式响应逐块交付，未整体缓冲 |
| 4. 预检头 | `/echo` 的 `access-control-request-headers` 为 `authorization,content-type`，`/stream` 为 `authorization`；未出现 `access-control-request-private-network` | 预检携带授权头，allowlist 必须放行 `authorization` |
| 5. CSP 端口通配 | `connect-src http://127.0.0.1:*` 放行动态端口请求 | 端口通配生效 |

开发形态（`tauri dev`）页面源为 `http://127.0.0.1:1430`，连续两次运行端口一致；预检与 SSE 行为相同，`sec-fetch-site: same-site`。

**实现影响**

- 回声服务回显 `Access-Control-Allow-Origin: tauri://localhost` 后，页面成功读取 POST 正文与 SSE，确认自定义协议源可作为 allowlist 值并原样回显。
- 生产 CORS allowlist 至少包含 `tauri://localhost`；macOS 开发模式需额外允许 `http://127.0.0.1:1430`。Windows 的源预计为 `http://tauri.localhost`，留到 Windows 打包时验证。
- CSP 缺少 `ipc: http://ipc.localhost` 时，Tauri IPC 报 `connect-src` 违规（本次命令仍通过回退完成）；最终配置必须包含该源。
- 现有 `sec-fetch-site` 同源守卫在桌面请求上表现为 `cross-site`，按 B3 必须改用 Origin allowlist。
- GET、POST 与 SSE 三条链路均满足 B5 通过标准，不需要启用失败退路，按计划进入 S1。

复现命令（探针工具已在 S4 删除，以下保留当时的调用方式）：`npm run probe`（开发形态）；`node scripts/probe.mjs --binary src-tauri/target/debug/lazygoal-desktop`（生产形态，需先 `npm run tauri -- build --debug --no-bundle`）。结果由回声服务以 `PROBE_REPORT` 行输出。

### B6 sidecar 生命周期

**已具备**（Node 侧）

stdin 启动命令与 READY/CLOSED 协议；stdin 关闭、shutdown 命令、SIGTERM/SIGINT 共用同一关闭入口；关闭时终止持有 Goal 的 Worker 并等退出证据落盘；Rust 崩溃导致管道关闭时 Node 按 EOF 退出。

**按建议值确定的六项**

1. 启动时机：应用启动即起，不等首个项目。
2. 重启：非预期退出后 1/2/4/8/16 秒退避，最多 5 次；超过进入 failed，UI 可手动重试；主动退出不重启。
3. 日志：stderr 落 `~/Library/Logs/LazyGoal/sidecar.log`，追加写，10MB 后轮转一次。
4. 单实例：Tauri single-instance 插件，第二实例聚焦已有窗口。
5. 优雅关闭：写 shutdown → 等 CLOSED 10 秒 → SIGKILL。
6. 残留：下次启动由 `supervisor-owner.db` 锁识别并处理上一次残留。

**决定：关窗语义采用 A（macOS 惯例）**

- 关闭最后一个窗口保留应用与 sidecar，后台 Goal 继续执行；Dock 与菜单提供“仍在运行”的提示。
- Cmd+Q 才触发优雅关闭：写 shutdown、等 CLOSED、超时 kill；Worker 终止并写恢复证据。
- 不提供“关窗即退出”的设置项；若后续出现需求再单独评估。

**S3 实现**

`src-tauri/src/sidecar.rs` 在应用启动时拉起仓库内构建产物，生成 32 字节 base64url 令牌经 stdin 交付，按 `LAZYGOAL_SIDECAR_READY` / `LAZYGOAL_SIDECAR_CLOSED` 行推进 `starting / ready / restarting / failed`。启动 20 秒、关闭 10 秒超时后 kill；非预期终止按 1/2/4/8/16 秒退避重启，最多 5 次。stderr 与生命周期事件追加写入 `~/Library/Logs/LazyGoal/sidecar.log`，满 10MB 在下次启动轮转。`backend_connection` 只在 READY 后返回连接，`backend://status` 推送状态与错误。默认 Quit 菜单使用系统 `terminate:`，Tauri 只发出 `RunEvent::Exit`，因此关闭逻辑同时挂在 `ExitRequested` 与 `Exit`；关窗 `prevent_close` 后隐藏。单实例插件聚焦已有窗口。实测：READY 后 `kill -9` sidecar 约 1 秒后以新 epoch 重启；应用退出日志记录 `closed line seen: true` 且无残留进程。

### B7 打包与签名

**现有产物**

`build/sidecar` 下为两个 `.mjs` 入口、`bin/rg` 与 14 个资产，无 `node_modules`；冒烟已在仓库外与 Finder 默认 PATH 下验证。

**对接点**

- `bundle.externalBin` 源文件名必须带 target triple，打包后落到 `Contents/MacOS/<name>`。
- `bundle.resources` 保留目录结构；sidecar 目录进入 `Contents/Resources/sidecar/`，入口按 `import.meta.url` 解析同级 Worker 入口与 `bin/rg`。
- Worker 的 `fork` 使用 `process.execPath`，自动复用同一个 Node。
- Rust 显式设置 `current_dir`，不依赖启动目录。

**签名门槛**

- Node 需要 `com.apple.security.cs.allow-jit`（实测 arm64 只需这一项）；`rg` 也必须签名。
- 实测：Tauri 重签 `Contents/MacOS` 下的 Node 与应用，并应用 `bundle.macOS.entitlements`；预先签名的 Node 会被覆盖，因此不需要预签。资源目录中的 `rg` 不会被重签，必须在打包前签名。
- 验收为 `codesign --verify --deep --strict` 通过，且在打包后的 `.app` 内 sidecar 能启动、Worker 能 fork、程序沙箱能执行。

**决定：A**

每架构单独打包，先只做 macOS aarch64。

**实现要点**

- Node 固定 22.22.2，官方源下载并校验 SHA-256，缓存后命名为 `<name>-aarch64-apple-darwin` 供 `externalBin` 使用。
- `externalBin` 名定为 `lazygoal-node`。
- `bundle.resources` 直接指向 `build/sidecar` 产物，不复制第二份。
- 签名顺序为：先签名随包 `rg`，再由 Tauri 打包并重签 Node 与应用；最后对 `.app` 跑深度校验与一次真实启动。
- universal 与 Intel 产物不在本轮；等单架构链路闭环后再评估。

**实测结果**

- `codesign --verify --deep --strict` 通过；Node 与应用均带 `allow-jit`，打包后的 Node 可以执行 JavaScript。
- `verify-package` 以 `--packaged-app` 模式在 `.app` 内完成 READY、鉴权、打开项目、脚本化 Goal、Worker 与随包 rg、关闭无残留。
- 真实启动后页面能读取项目列表；退出后 sidecar 记录 CLOSED 且无残留进程。
- 产物约 145 MiB；ad-hoc 签名，Developer ID 与公证未在本轮执行。

### B8 多工作区导航与首版 UI 范围

**现象**

现有 Goal Board 是单工作区形态，没有项目列表或切换入口；桌面 sidecar 是多项目的，且 B1 要求每个业务请求带 `workspaceId`。因此桌面必须新增一个“选项目”入口，这是本次唯一新增的 UI。

约束：切换项目不关闭上一个项目（否则会 detach 或终止后台 Worker），只换请求前缀并取消旧订阅；关闭是显式动作。打开目录走 Tauri dialog 插件。

**备选方案**

- A：最小导航，已打开项目列表 + 打开目录 + 切换/关闭，不持久化。
- B：A + 持久化最近项目，启动自动重开。
- C：单项目模式，不提供导航。

**决定：A**

理由：新增 UI 最少，不引入 Rust 侧状态；持久化可以在不影响 B1–B4 的前提下后加。

**实现要点**

- 启动时 `GET /api/projects` 列已打开项目；空列表时展示“打开目录…”。
- 打开目录走 Tauri dialog，拿到路径后 `POST /api/projects`，用返回的 `workspaceId` 更新连接 store 并渲染现有布局。
- 顶部显示当前项目，切换只更新连接；关闭走 `DELETE /api/projects/:workspaceId` 并回到列表。
- 切换或关闭时取消在途请求与 SSE 订阅。
- 不持久化最近项目；B 方案另行排期。

## 实施顺序

所有边界已确认，详细任务与验收见 [tasks.md](./tasks.md)。

| 步骤 | 内容 | 验证 |
| --- | --- | --- |
| S0 | Tauri 2 最小壳 + 回声探针（B5） | GET/POST/SSE/Origin/CSP 实测通过；失败则回到 B5 退路重新评估 B1–B4 |
| S1 | sidecar CORS 中间件 + Origin allowlist + OPTIONS 短路（B3）；按项目补齐全部只读路由（B4） | HTTP 层集成测试：预检、带/不带 Origin、路由族可达、指标同源守卫 |
| S2 | 客户端原子连接 store + `resolvePath` + ready 门控（B1/B2） | 现有 Goal Board 测试通过；新增路径改写与门控用例 |
| S3 | Rust sidecar 监管：spawn、READY、重启退避、日志、单实例、Cmd+Q 优雅关闭（B6） | 关闭期间 Worker 终止；异常退出后重启并换 epoch；无残留进程 |
| S4 | 项目导航 UI（B8） | 打开/切换/关闭；切换不断开后台任务；空列表引导 |
| S5 | 打包与签名（B7） | `codesign --verify --deep --strict`；`.app` 内 sidecar 启动、Worker fork、随包 rg、程序沙箱 |

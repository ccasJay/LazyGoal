# 桌面接入任务计划（S0–S5）

配套设计见 [plan.md](./plan.md)。每个切片独立可验证，完成后单独提交。

## 通用约定

- 每个切片结束跑：`npx tsc --noEmit`、`npm test`、`npm run check:dependencies`、`npm run check:docs`。
- 不改 CI；`apps/desktop` 自带 `package-lock.json`，现有 `apps/*/package-lock.json` 安装循环会自动覆盖。
- 每个切片一次中文 conventional commit，提交信息写清“为什么 / 改了什么 / 怎么验证”。
- 新 app 必须带 `README.md`、`notes/overview.md`、`notes/semantics.md`，README 链接到后两者；根 `README.md` 模块清单加入 `apps/desktop`。
- `apps/desktop` 不放 TypeScript 源码，因此不需要在 `architecture-rules.json` 增加 `appDependencies`；如果后续出现 TS 源，再补条目。

## S0 直连可行性与最小 Tauri 壳

**目标**：用一个可丢弃的探针回答 B5 的五个平台问题，决定后续是否按直连推进。

**前置**：Rust 1.97.1 已安装；`@tauri-apps/cli` 与 `@tauri-apps/api` 固定 2.13.0。

**任务**

1. `apps/desktop/package.json`：私有包，脚本 `tauri`、`probe`；依赖 `@tauri-apps/cli`、`@tauri-apps/api`；生成 `package-lock.json`。
2. `apps/desktop/src-tauri/`：`Cargo.toml`、`tauri.conf.json`、`src/main.rs`、最小权限 `capabilities/default.json`、占位图标。
   - `frontendDist` 指向 `../probe`；窗口 1024×768；identifier `dev.lazygoal.desktop`。
   - CSP：`default-src 'self'; connect-src 'self' http://127.0.0.1:*; script-src 'self'; style-src 'self' 'unsafe-inline'`。
   - 暴露命令 `probe_config`，返回 `{ port }`（读环境变量 `LAZYGOAL_PROBE_PORT`）。
3. `apps/desktop/scripts/probe-server.mjs`：仅开发用的回声服务。
   - `POST /echo` 返回服务端看到的 `origin`、请求方法、`authorization` 是否存在。允许任意源，`allow-headers: authorization, content-type`。
   - `GET /stream` 每 100ms 推一条 SSE，共 3 条。
   - 监听 `127.0.0.1:0`，stdout 输出 `PROBE_PORT=<port>`。
4. `apps/desktop/probe/`：静态探针页。
   - 通过 `probe_config` 拿端口，依次执行：带 `Authorization` 的 `POST /echo`、`GET /stream`。
   - 展示：`status`、服务端观测到的 `Origin`、`access-control-*` 响应头、首个 SSE 事件的耗时、收到的块数、`location.origin`。
5. `apps/desktop/scripts/probe.mjs`：启动回声服务，设置 `LAZYGOAL_PROBE_PORT`，再启动 `tauri dev`；退出时杀掉服务。
6. 记录结果：把五个数据点写回 [plan.md](./plan.md) 的 B5。

**验收**

- `POST /echo` 返回 200，且页面能读到响应体。
- `GET /stream` 在 2 秒内交付首条事件，总块数 ≥ 2。
- 记录到 `Origin` 的实际值（具体源还是 `null`）、是否出现混合内容/ATS 错误、CSP 是否放行。
- 任一项失败：停止，按 B5 退路重新评估，不进入 S1。

**结果**：五问全部通过；生产源为 `tauri://localhost`，开发源为 `http://127.0.0.1:1430`，SSE 三次独立读取。详见 [plan.md](./plan.md) 的 B5 实测结果。

**备注**：B5 原话是“对着真实 sidecar”。但 sidecar 在 S1 之前没有 CORS，预检必然失败，无法观测到 `Origin`；为探针临时加一套 CORS 属于一次性代码。因此 S0 用回声服务回答平台问题，真实 sidecar 的直连验证放在 S1（CORS 落地后）和 S3（真实 spawn 后）。探针与回声服务在 S4 接入真实前端时删除。

## S1 CORS 与全量只读路由

**目标**：让桌面 sidecar 支持跨源预检，并把 Web 端全部只读路由按项目补齐。

**任务**

1. `apps/goal-server/src/desktop-cors.ts`：
   - 解析 `LAZYGOAL_ALLOWED_ORIGINS`（逗号分隔，默认空 = 不返回 CORS 头）。
   - 允许源至少覆盖生产 `tauri://localhost` 与开发 `http://127.0.0.1:1430`；两者都由启动方通过该变量注入。
   - `OPTIONS` 在 Bearer 鉴权之前处理：允许的源返回 204 + `Allow-Origin` 回显、`Allow-Headers: authorization, content-type, accept`、`Allow-Methods: GET, POST, DELETE, OPTIONS`、`Max-Age`、`Vary: Origin`；不允许的源返回 403。
   - 非预检请求：带 `Origin` 且不在 allowlist → 403；不带 `Origin` 放行（CLI/curl）。
   - 允许的响应统一补 CORS 头，包含 SSE。
   - 在 `createDesktopHttpServer` 中挂在 Bearer guard 之前。
2. `ProjectInstance.createReadApiDependencies()`：暴露 `workspaceRoot`、`workspaceGoalStore`、`workspaceTrajectoryStore`、`readWorkspaceModelInputs`、`readWorkspaceRunSpec`、`sessionMetricsService`（字段以 `RuntimeComposition` 现有成员为准），补中文 TSDoc。
3. `packages/browser/src/browser-project-routes.ts`：给 `createBrowserProjectGoalRoutes` 增加可选 `createExtraRoutes(workspaceId)`。
   - 子应用先挂 `createBrowserGoalRoutes(port)`，再挂 extra。
   - 指标路由挂载在 `/api` 前缀下，使去掉项目段后的 `/api/goals/:goalId/metrics` 能命中；其余只读路由挂在 `/`。
4. `apps/goal-server/src/desktop-project-read-routes.ts`：按项目构造 extra 路由：trajectory、model-inputs、spec-drafts、workspace、architecture、metrics。
   - 架构路由不传 `workspaceDataDirectory`：代码指标刷新依赖 `c8`，打包环境没有，刷新入口返回 503；这是已接受的限制。
   - 同一项目复用稳定实例，避免每次请求重建路由。
5. 测试：
   - `desktop-cors.test.ts`：允许/拒绝/无 Origin/预检/SSE 头。
   - `desktop-project-routes.integration.test.ts`：打开项目后各路由族可达；未知 goal 返回业务 404 而不是路由缺失；`/api/projects` 不被改写；指标路径命中。
   - 既有 `desktop-http.integration.test.ts` 保持通过。

**验收**

- 预检 204 且头齐全；不允许的源 403；无 Origin 的请求行为不变。
- 六组只读路由在 `/api/projects/{id}/...` 下全部可达。
- `npm --prefix apps/goal-server test` 全绿；`check:dependencies`、`check:docs` 通过。

**结果**：CORS 中间件、只读依赖视图、额外路由挂载与六组只读路由已落地；新增 CORS 5 项、只读路由集成、指标 allowlist 与 HTTP 中间件顺序测试。Goal Server 195/195 通过。

## S2 客户端连接注入与路径改写

**目标**：Goal Board 在桌面模式下使用注入的连接信息，Web 行为完全不变。

**任务**

1. `apps/goal-board/src/api-connection.ts`：
   - `ApiConnection = { baseUrl, token, workspaceId, hostEpoch }`；模块级单例，`setConnection` / `clearConnection` 原子替换并通知。
   - `resolveApiPath(path)`：`/api/projects*` 原样；其他 `/api/*` 与 `/goals/*` 前插 `/api/projects/{workspaceId}`。
   - `apiUrl(path)` = `baseUrl + resolveApiPath(path)`。
   - `isDesktopRuntime()`：协议为 `tauri:` 或主机为 `tauri.localhost`。
   - `readAccessToken` / `subscribeAccessToken` / `hasAccessToken` 作为现有入口，Web 回退到 hash。
2. `apps/goal-board/src/api.ts`：8 处 `fetch` 全部改为 `apiUrl(path)`；SSE 与指标流不改结构。
3. `apps/goal-board/src/main.tsx`：
   - 桌面：动态导入 `@tauri-apps/api/core`，`invoke("backend_connection")`，写入连接后再渲染；失败渲染错误态与重试按钮，不挂载 `WorkspaceShell`。
   - Web：维持现有同步渲染。
4. `apps/goal-board/package.json`：加入 `@tauri-apps/api` 2.13.0；生成 lockfile。
5. 测试：`api-connection.test.ts` 覆盖改写规则、token 来源优先级、订阅通知、`hostEpoch` 变化；现有 Goal Board 测试保持通过。

**验收**

- `resolveApiPath` 对 `/api/projects`、`/api/projects/:id`、`/api/goals/...`、`/goals/.../metrics` 的改写符合 B1。
- Web 构建 `npm run build:web` 通过，页面行为不变。
- 无 token 时不会在桌面渲染 Web 专用提示。

**结果**：`api-connection.ts` 提供连接 store、路径改写、Tauri 运行时判断与 IPC 载荷解析；`api.ts` 的 8 处 `fetch` 全部改用 `apiUrl`，令牌入口保持原有导出；`main.tsx` 在桌面先取得连接再挂载 `WorkspaceShell`。新增 7 项连接测试，Goal Board 415/415 通过，`build:web` 成功。

## S3 Rust 侧 sidecar 监管

**目标**：Rust 负责启动、就绪、重启、日志、单实例与 Cmd+Q 关闭；向页面提供连接信息与状态事件。

**任务**

1. `src-tauri/src/sidecar.rs`：
   - 生成 32 字节 base64url 令牌，经 stdin 写入 `{"kind":"start","protocol":1,"token":...}`。
   - 解析 stdout 的 READY / CLOSED 行；stderr 落 `~/Library/Logs/LazyGoal/sidecar.log`（追加，10MB 轮转一次）。
   - 启动超时 20s、关闭超时 10s；超时 kill。
   - 非预期退出按 1/2/4/8/16 秒退避重启，最多 5 次；超过进入 failed。
   - 状态机 `starting / ready / restarting / failed`，每次启动生成新的 `hostEpoch`。
2. 命令 `backend_connection`：返回 `{ baseUrl, accessToken, workspaceId: null, hostEpoch }`；事件 `backend://status` 推送状态与错误。
3. `tauri-plugin-single-instance`：第二实例聚焦已有窗口。
4. 退出：Cmd+Q 走优雅关闭（写 shutdown、等 CLOSED、超时 kill）；窗口关闭不终止。
5. 开发/打包路径解析：开发指向 `apps/goal-server/build/sidecar`，打包指向 `Resources/sidecar`；Node 可执行文件开发用 `node`，打包用 `MacOS/lazygoal-node`。
6. 测试：协议解析与状态机抽成纯函数并写 Rust 单测；进程级验收手工执行。

**验收**

- 启动后 READY，`backend_connection` 可用；外部 `kill -9` sidecar 后自动重启并换 epoch。
- Cmd+Q 后 CLOSED、无残留 Worker；窗口关闭后应用与 sidecar 继续运行。
- 日志文件存在且包含 sidecar 诊断。

**结果**：`sidecar.rs` 落地启动握手、1/2/4/8/16 秒退避（上限 5 次）、10MB 日志轮转、单实例与关窗/退出语义；`backend_connection` 与 `backend://status` 交付连接与状态。9 项 Rust 单测通过；真实 sidecar 实测 READY、`kill -9` 后用新 epoch 重启、应用退出时记录 CLOSED 且无残留进程。窗口关闭保留应用的行为未自动化验证。

## S4 项目导航与首次真实加载

**目标**：桌面页面能打开项目、加载 Goal Board、切换与关闭项目。

**任务**

1. 桌面引导状态：`noProject / picker / ready`；`backend_connection` 在未选项目时 `workspaceId` 为空，不挂载 `WorkspaceShell`。
2. `ProjectPicker`（goal-board 组件，桌面模式显示）：`GET /api/projects` 列表、`打开目录…`（Tauri dialog）、`DELETE /api/projects/:id` 关闭。
3. 打开目录 → `POST /api/projects` → 用返回的 `workspaceId` 更新连接并渲染；切换只更新连接，不关闭旧项目；切换/关闭时取消订阅。
4. 验收脚本或手工步骤：打开项目 → 侧栏 Goal 列表 → 选择 Goal → SSE 流式输出 → 提问交互 → 切换项目 → 关闭项目。

**验收**

- 打开目录后 Goal Board 完整可用；指标、轨迹、模型输入、Spec 草案、架构面板均可读取。
- 切换项目不影响后台任务；关闭项目后该项目的路由返回 `project_not_open`。
- Cmd+Q 终止 sidecar，重新启动后应用能重新选择项目。

**结果**：桌面窗口改为加载 `apps/goal-board/dist`；新增 `dialog:allow-open` 权限与 dialog 插件，`ProjectPicker` 经 `/api/projects` 列出、打开与关闭项目，`selectWorkspace` 切换连接中的项目标识，`WorkspaceShell` 按 `hostEpoch:workspaceId` 重建以取消旧订阅。`backend://status` 在 `restarting`/`failed` 时丢弃旧连接，重新 `ready` 后重读连接。S0 探针页与回声服务随真实前端接入删除。新增项目请求、连接切换与宿主状态解析测试，Goal Board 422/422 通过，`build:web` 成功，Rust 9 项单测通过，`check:dependencies` 通过。手工验收通过。

## S5 打包、签名与打包后验证

**目标**：产出可启动的 macOS `.app`，sidecar、Worker、随包 `rg` 全部在包内运行。

**任务**

1. `tauri.conf.json`：`bundle.externalBin: ["binaries/lazygoal-node"]`；`bundle.resources` 指向 `../../goal-server/build/sidecar`；macOS 最低版本与 identifier。
2. `apps/desktop/scripts/fetch-node.mjs`：下载 Node 22.22.2（aarch64 darwin），校验 SHA-256，缓存并复制为 `src-tauri/binaries/lazygoal-node-aarch64-apple-darwin`。
3. 签名：Node 的 JIT entitlement 文件、`rg` 签名、应用签名顺序；先 ad-hoc 验证，再替换为开发者证书。
4. `apps/desktop/scripts/verify-package.mjs`：对 `.app/Contents/Resources/sidecar` 下的产物执行 READY/鉴权/打开项目/脚本化 Goal/关闭/无残留检查（复用 `apps/goal-server/scripts/smoke-sidecar.ts` 的逻辑）。
5. `codesign --verify --deep --strict` 与一次真实启动。

**验收**

- `.app` 能启动、READY、打开项目、跑完一个脚本化 Goal、Cmd+Q 后无残留。
- `codesign --verify --deep --strict` 通过；Node 的 JIT entitlement 生效（V8 正常启动）。
- 记录已知限制：架构指标刷新在打包环境返回 503（依赖 `c8`）；公证不在本轮。

**结果**：`bundle.externalBin` 与 `bundle.resources` 落地；Node 22.22.2 由 `fetch-node.mjs` 校验 SHA-256 后交付，`prepare-package.mjs` 签名随包 `rg`，Tauri 用 `entitlements/desktop.plist` 重签 Node 与应用；`verify-package.mjs` 校验布局、深度签名、JIT 与 `rg` 签名，并以 `--packaged-app` 模式在 `.app` 上完成 READY、鉴权、打开项目、脚本化 Goal、关闭与无残留检查。`codesign --verify --deep --strict` 通过，打包 Node 可执行 JavaScript，真实启动后页面读取项目列表，退出无残留。已知限制：仅 macOS arm64、ad-hoc 签名且未公证、架构指标刷新返回 503。

## 跨切片待办

- 每完成一个切片，更新 `apps/desktop/notes/overview.md` 的当前职责与限制。
- S0 已写入 B5 实测结果；S1 已更新 B3/B4 的实现说明；S2 已更新 B1/B2 的实现说明；S3 已更新 B6 的实现说明。
- S5 前确认 `bin/rg` 与 Node 的签名顺序，避免 Tauri 重签覆盖 entitlements。

# Desktop 宿主模块说明

## 职责

本模块为 LazyGoal 提供 macOS 桌面外壳与 sidecar 监管。Rust 在应用启动时生成一次性 Bearer 令牌，用 stdin 启动 sidecar（复用 `apps/goal-server` 的桌面入口），按 stdout 的 READY / CLOSED 行推进状态，把 stderr 与生命周期事件写入日志，并在非预期退出后按退避重启。

页面通过 `backend_connection` 命令取得地址、令牌与启动实例，之后直接向 sidecar 的 HTTP/SSE 端口发起业务请求。当前项目由 Goal Board 在页面状态中单独保存，不由 Rust 注入。Rust 不转发业务请求、不解析 SSE、不维护项目或 Goal 状态。窗口加载 Goal Board 的生产构建产物（`apps/goal-board/dist`）；未打开项目时由页面展示项目选择页，通过 dialog 插件选择目录。

## 数据流

```text
Tauri 主进程
  ├─ 生成 32 字节 base64url 令牌（每次启动与重启都新建）
  ├─ spawn node --disable-warning=ExperimentalWarning <sidecar>/desktop-sidecar.mjs
  ├─ stdin  ← {"kind":"start","protocol":1,"token":...}
  ├─ stdout → LAZYGOAL_SIDECAR_READY {"protocol":1,"port":...,"pid":...}
  ├─ stdout → LAZYGOAL_SIDECAR_CLOSED
  ├─ stderr → ~/Library/Logs/LazyGoal/sidecar.log
  └─ emit backend://status { state, hostEpoch, port, error }

页面
  ├─ invoke("backend_connection") → { baseUrl, accessToken, hostEpoch }
  ├─ listen("backend://status") → { state, hostEpoch, port, error }
  ├─ dialog.open({ directory: true }) → 选中的目录
  └─ fetch / SSE → http://127.0.0.1:{port}
```

sidecar 产物由 `apps/goal-server` 的构建脚本生成；Goal Board 产物由仓库根目录的 `npm run build:web` 生成；本模块只负责启动、监管与交付连接信息。

Linux 的连接另带 `linuxPreview: true`，页面不恢复或挂载项目界面。平台入口只启动带 Bearer 的就绪检查，不创建项目或执行宿主；详见 [Linux 启动预览](../README.md#linux-amd64-启动预览)。

## 项目导航

页面是当前项目选择状态的唯一持有者。sidecar 就绪后尚无选择的 `workspaceId`，页面显示项目选择页：

- `GET /api/projects` 列出 sidecar 已打开的项目，可选择其中一个回到 Goal Board。
- `Open directory…` 调用 dialog 插件选择目录，再 `POST /api/projects` 打开并切换到该项目。
- `Settings` 在零项目时即可配置 Provider。配置保存后可打开项目并读取历史；新 Goal 首次发送前须手动选模。若 `settings.json` 无效，按诊断修正文件后重试。业务端点见 [Desktop API 对齐表](../../goal-server/notes/desktop-api.md)。
- `Close` 调用 `DELETE /api/projects/:workspaceId` 关闭项目，只影响该项目。

Goal Board 的 `Switch project` 只把页面切回项目选择页，不关闭项目，也不停止其中正在执行的 Goal。切换或离开项目会随界面重建取消旧订阅；重新选择后按当前 `workspaceId` 重新加载。同一 `hostEpoch` 内重复收到 ready 连接会保留选择；sidecar 重启或连接清除会丢弃连接和选择，待重新就绪后读取新连接。迟到的旧 IPC 响应和旧项目打开结果不会覆盖当前状态；项目列表随 sidecar 进程消失，需要重新选择。

## 生命周期

状态机为 `starting → ready → restarting → failed`。启动握手超时 20 秒、优雅关闭超时 10 秒，超时后强制结束进程。非预期终止后按 1/2/4/8/16 秒退避重启，最多 5 次；超过后进入 `failed`，不再自动重启。每次启动都生成新的令牌与 `hostEpoch`，重启后旧连接信息立即失效。主动退出不重启。

macOS 关闭窗口只隐藏窗口，应用与 sidecar 继续运行；再次点击 Dock 图标恢复窗口。Linux 关最后一个窗口即退出。Cmd+Q 与系统退出走同一关闭路径：先写 `{"kind":"shutdown"}` 并关闭 stdin，等待 sidecar 写出 CLOSED 并退出；超时才 kill。系统的 `terminate:` 只发出 `RunEvent::Exit`，应用内主动退出先发 `RunEvent::ExitRequested`，两者都触发同一份幂等关闭。

单实例插件保证第二次启动只聚焦已有窗口，不会产生第二个 sidecar。

## 日志

stderr 与生命周期事件追加写入 `sidecar.log`，macOS 使用 `~/Library/Logs/LazyGoal`，Linux 使用 Tauri 的应用日志目录。文件达到 10MB 时在下次启动把现有文件轮转为 `sidecar.log.1`。令牌不写入日志；stdout 只按协议前缀解析。

## 路径与运行形态

- 开发（debug）：Node 取 PATH 中的 `node`，入口指向仓库内 `apps/goal-server/build/sidecar/desktop-sidecar.mjs`。缺产物时应用启动失败，并提示先运行 `npm --prefix apps/goal-server run build:sidecar`。
- 打包（release）：Node 取应用可执行文件同级的 `lazygoal-node`，入口指向 `Resources/sidecar/desktop-sidecar.mjs`；两者缺一即启动失败。
- 前端：`build.frontendDist` 指向 `apps/goal-board/dist`；开发与打包都加载同一份静态产物，不启动前端开发服务器。

macOS 每次启动 sidecar 时读取系统静态 HTTP(S) 代理。随包 Node 和工作进程使用同一代理环境，OAuth 换令牌、模型目录和 Responses 请求都遵从该环境。本机回环端口始终直达。代理转发失败时由调用方收到网络错误。见 [系统代理装配](../src-tauri/src/system_proxy.rs)。

两种形态都把 `LAZYGOAL_ALLOWED_ORIGINS` 设为 `tauri://localhost,http://127.0.0.1:1430`。sidecar 只接受这两个页面源，Bearer 令牌仍是唯一鉴权。

## 打包与签名

macOS 打包产物是 `src-tauri/target/release/bundle/macos/LazyGoal Desktop.app`。`bundle.externalBin` 把 `src-tauri/binaries/lazygoal-node-aarch64-apple-darwin` 放到 `Contents/MacOS/lazygoal-node`；`bundle.resources` 把 `apps/goal-server/build/sidecar` 复制到 `Contents/Resources/sidecar`，保留入口、Worker、模板与 `bin/rg` 的相对布局。

Node 由 `scripts/fetch-node.mjs` 下载并校验 SHA-256，版本固定为 22.22.2；重复执行复用缓存归档并重新校验。`scripts/prepare-package.mjs` 交付 Node 并 ad-hoc 签名 `bin/rg`。Tauri 在打包时重签 `Contents/MacOS` 下的应用与 Node，并对两者应用 `src-tauri/entitlements/desktop.plist` 中的 `com.apple.security.cs.allow-jit`；实测预签 Node 会被覆盖，而资源目录中的 `rg` 不会被重签。因此签名顺序是：先签名资源中的可执行文件，再交给 Tauri 完成 Node 与应用签名。

`scripts/verify-package.mjs` 验证布局、`codesign --verify --deep --strict`、Node 的 entitlement 与 JIT 执行、`rg` 签名，并用 `smoke-sidecar.ts --packaged-app` 在真实 `.app` 上完成 READY、鉴权、打开项目、脚本化 Goal、关闭与无残留检查。

Linux 预览包用同一 sidecar 资源布局与独立下载校验的 x64 Node，不使用 macOS 签名。Linux 包与验收入口见 [打包说明](../README.md#linux-amd64-启动预览)。

## 直连验证结论

在 macOS 上，生产二进制的页面源为 `tauri://localhost`，`tauri dev` 的页面源为 `http://127.0.0.1:1430`。两者都能直接访问 `http://127.0.0.1:{port}`：预检携带 `authorization`，SSE 按块交付，loopback HTTP 不被 ATS 或混合内容拦截。CSP 除回环端口通配外还必须放行 Tauri IPC 的 `ipc: http://ipc.localhost`。完整实测数据见 [桌面接入规划](../../../specs/desktop-http-connection/plan.md#b5-macos-直连可行性验证与失败退路)。

## UI harness

`ui-harness/run.mjs` 构建并使用独立的测试应用验收真实窗口。构建启用 `ui-harness` Cargo feature，注册 `tauri-plugin-wdio` 与 `tauri-plugin-wdio-webdriver`，并合并 `tauri.ui-harness.conf.json`：应用标识改为 `dev.lazygoal.desktop.uiharness`，`frontendDist` 指向 Goal Board 的 `dist-ui-harness`，内联能力加入 `wdio:default`。正式构建不启用该 feature，也不使用该配置。

测试构建额外注册两个命令：`ui_harness_project_directory` 读取 `LAZYGOAL_UI_HARNESS_PROJECT_FILE` 指定的目录，替代原生目录选择器；`ui_harness_quit` 调用 `AppHandle::exit(0)`，复用 Cmd+Q 的关闭路径。`LAZYGOAL_DESKTOP_LOG_DIR` 在该 feature 下覆盖 sidecar 日志目录，使每轮日志留在产物目录。

WebdriverIO 以 embedded 方式启动 `.app/Contents/MacOS/lazygoal-desktop`，通过 `TAURI_WEBDRIVER_PORT` 连接内嵌 WebDriver 服务。入口负责构建、临时 Home 与项目准备、运行用例和进程清理。固定回归的截图按 WebView 可视区保存，去除嵌入式驱动可能附加的底部背景。窗口操作与断言见 [UI 验收说明](../README.md#ui-验收webdriverio)。脚本化模型通过 `NODE_OPTIONS=--require` 注入 sidecar 与执行子进程，流式场景通过释放标记控制响应时序。[Steer 固定用例](../ui-harness/support/model-scenario.cjs) 使用专用夹具模型，分别核对标题、首段流和续接请求；临时收据只记录步骤及结局，不记录请求正文。

固定的 `wdio run` 用例在断言结束后退出；[WDIO Session](../README.md#wdio-session) 保持同一测试窗口，让外部 Agent 操作一步、读取新画面，再决定下一步。默认使用离线夹具，显式选择真实模型场景时只将指定 Mistral 连接复制到临时 Home。逐帧采样只说明实际捕获时刻的画面。测试会话对当前可编辑的 textarea 一次替换字面文本并派发输入事件，键盘动作单独发送；此桥仅运行在隔离的验收工具中，不加入正式应用。

[会话证据索引](../README.md#会话证据索引) 在命令独占锁内追加，动作调用前先记录可能发送，最终清单落盘后才记录结束。索引与证据留在会话产物目录，关闭时只释放进程及临时状态；既不恢复执行也不保存业务状态。

Linux 预览的 WDIO 独立入口使用外部 `tauri-driver` 和 `WebKitWebDriver`，在临时 X11 会话中测试解包后的原始生产程序。它不加载内嵌驱动、测试 IPC 或项目场景。见 [Linux 原生窗口验收](../README.md#linux-启动预览webdriverio)。

## 边界与限制

- macOS 完整包只支持 arm64；Linux amd64 只提供启动预览。
- 当前只做 ad-hoc 签名，没有 Developer ID 与公证；替换签名身份后需要重新验证 JIT entitlement 与深度校验。
- 架构指标刷新会在所选项目中运行测试。打包应用使用随包 Node 和项目已安装的开发依赖。LazyGoal 项目需要根目录的 `c8`、`tsx` 等依赖；Goal Board 范围不需要额外的浏览器或 Playwright 安装。
- 项目列表与项目状态只存在于 sidecar 进程内；sidecar 重启或应用退出后，页面需要重新选择项目。
- Tauri Rust crate 与 `@tauri-apps/api` 固定在 2.12.x：当前 `tauri-plugin-dialog` 依赖的 `tauri-utils` 尚不支持 2.13，升级需要两者同步。
- 目录选择通过 `dialog:allow-open` 权限暴露给主窗口；原生能力不延伸到其他页面源。
- 关窗不终止应用的行为尚未自动化验证；Cmd+Q 路径已实测（CLOSED、无残留进程）。
- UI harness 的 Steer 固定用例等待瞬时正文出现后才提交引导指令，并核对同一 Run 的落盘终答；测试构建与正式包使用不同标识和产物目录。
- 完整桌面交互与 Provider 仅覆盖 macOS；Windows 的页面源与路径差异未处理。

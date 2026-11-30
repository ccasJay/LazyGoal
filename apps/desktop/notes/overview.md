# Desktop 宿主模块说明

## 职责

本模块为 LazyGoal 提供 macOS 桌面外壳与 sidecar 监管。Rust 在应用启动时生成一次性 Bearer 令牌，用 stdin 启动 sidecar（复用 `apps/goal-server` 的桌面入口），按 stdout 的 READY / CLOSED 行推进状态，把 stderr 与生命周期事件写入日志，并在非预期退出后按退避重启。

页面通过 `backend_connection` 命令取得 `{ baseUrl, accessToken, workspaceId, hostEpoch }`，之后直接向 sidecar 的 HTTP/SSE 端口发起业务请求。Rust 不转发业务请求、不解析 SSE、不维护 Goal 状态。当前前端仍是 S0 探针页；Goal Board 接入与项目导航在后续切片完成。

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
  ├─ invoke("backend_connection") → { baseUrl, accessToken, workspaceId, hostEpoch }
  └─ fetch / SSE → http://127.0.0.1:{port}
```

sidecar 产物由 `apps/goal-server` 的构建脚本生成；本模块只负责启动、监管与交付连接信息。

## 生命周期

状态机为 `starting → ready → restarting → failed`。启动握手超时 20 秒、优雅关闭超时 10 秒，超时后强制结束进程。非预期终止后按 1/2/4/8/16 秒退避重启，最多 5 次；超过后进入 `failed`，不再自动重启。每次启动都生成新的令牌与 `hostEpoch`，重启后旧连接信息立即失效。主动退出不重启。

关闭窗口只隐藏窗口，应用与 sidecar 继续运行；再次点击 Dock 图标恢复窗口。Cmd+Q 与系统退出走同一关闭路径：先写 `{"kind":"shutdown"}` 并关闭 stdin，等待 sidecar 写出 CLOSED 并退出；超时才 kill。系统的 `terminate:` 只发出 `RunEvent::Exit`，应用内主动退出先发 `RunEvent::ExitRequested`，两者都触发同一份幂等关闭。

单实例插件保证第二次启动只聚焦已有窗口，不会产生第二个 sidecar。

## 日志

stderr 与生命周期事件追加写入 `~/Library/Logs/LazyGoal/sidecar.log`。文件达到 10MB 时在下次启动把现有文件轮转为 `sidecar.log.1`。令牌不写入日志；stdout 只按协议前缀解析。

## 路径与运行形态

- 开发（debug）：Node 取 PATH 中的 `node`，入口指向仓库内 `apps/goal-server/build/sidecar/desktop-sidecar.mjs`。缺产物时应用启动失败，并提示先运行 `npm --prefix apps/goal-server run build:sidecar`。
- 打包（release）：Node 取应用可执行文件同级的 `lazygoal-node`，入口指向 `Resources/sidecar/desktop-sidecar.mjs`；两者缺一即启动失败。

两种形态都把 `LAZYGOAL_ALLOWED_ORIGINS` 设为 `tauri://localhost,http://127.0.0.1:1430`。sidecar 只接受这两个页面源，Bearer 令牌仍是唯一鉴权。

## 直连验证结论

在 macOS 上，生产二进制的页面源为 `tauri://localhost`，`tauri dev` 的页面源为 `http://127.0.0.1:1430`。两者都能直接访问 `http://127.0.0.1:{port}`：预检携带 `authorization`，SSE 按块交付，loopback HTTP 不被 ATS 或混合内容拦截。CSP 除回环端口通配外还必须放行 Tauri IPC 的 `ipc: http://ipc.localhost`。完整实测数据见 [桌面接入规划](../../../specs/desktop-http-connection/plan.md#b5-macos-直连可行性验证与失败退路)。

## 边界与限制

- 探针页与回声服务是 S0 的一次性验证工具，完成后续切片后删除。
- release 形态的 `bundle.resources` / `externalBin` 与签名在打包切片配置；当前 release 路径只做文件存在检查，未做打包验证。
- 关窗不终止应用的行为尚未自动化验证；Cmd+Q 路径已实测（CLOSED、无残留进程）。
- 仅覆盖 macOS；Windows 的页面源与路径差异未处理。

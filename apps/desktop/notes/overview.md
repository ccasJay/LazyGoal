# Desktop 宿主模块说明

## 职责

本模块为 LazyGoal 提供桌面外壳。当前能力是桌面直连可行性验证：用 Tauri 2 加载一个静态探针页，页面通过应用命令取得回声服务端口，直接发起带 `Authorization` 的跨源 `POST` 与流式 `GET`，从而观察 WKWebView 的 `Origin`、ATS/混合内容行为、SSE 分块、预检请求头与 CSP 端口通配。

宿主不解析业务请求、不转发 SSE、不持有 Goal 状态。sidecar 启动与监管尚未接入。

## 数据流

```text
scripts/probe.mjs
  ├─ 启动 scripts/probe-server.mjs（127.0.0.1:0）
  ├─ 读取 stdout 的 PROBE_PORT
  ├─ 以 LAZYGOAL_PROBE_PORT 启动 tauri dev
  └─ 收到 PROBE_REPORT 后关闭窗口与回声服务

Tauri WebView（tauri://localhost）
  ├─ invoke("probe_config") → { port }
  ├─ POST http://127.0.0.1:{port}/echo   + Authorization
  ├─ GET  http://127.0.0.1:{port}/stream + Authorization
  └─ POST http://127.0.0.1:{port}/report → 启动器打印结果
```

## 生命周期

窗口由 `tauri.conf.json` 创建，标识为 `main`。`probe_config` 只在读取环境变量并成功解析端口后返回；缺失或非法时返回命令错误，页面展示错误态。回声服务只监听回环地址，随启动器退出而关闭。

## 直连验证结论

在 macOS 上，生产二进制的页面源为 `tauri://localhost`，`tauri dev` 的页面源为 `http://127.0.0.1:1430`。两者都能直接访问 `http://127.0.0.1:{port}`：预检携带 `authorization`，SSE 按块交付，loopback HTTP 不被 ATS 或混合内容拦截。CSP 除回环端口通配外还必须放行 Tauri IPC 的 `ipc: http://ipc.localhost`。完整实测数据见 [桌面接入规划](../../../specs/desktop-http-connection/plan.md#b5-macos-直连可行性验证与失败退路)。

## 打包边界

- 前端资产通过 `frontendDist` 指向 `probe/`，开发时由 Tauri 直接加载，无需前端开发服务器。
- CSP 允许页面连接任意回环端口，其他源保持默认拒绝。
- `bundle` 只登记占位图标；签名、Node sidecar 与资源布局尚未接入。

## 限制

- 探针页与回声服务是临时验证工具，直连验证完成后删除。
- Rust 没有 sidecar 进程、重启策略、日志或单实例逻辑。
- 页面没有 Goal Board 数据层，也不读取真实项目。
- 仅验证 macOS；Windows 的 Private Network Access 与 Linux 的协议差异未覆盖。

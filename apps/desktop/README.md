# Desktop 宿主

Tauri 2 桌面宿主，负责窗口、原生能力、sidecar 生命周期管理与连接信息；业务通信由 Goal Board 直接访问 Node sidecar 的 HTTP/SSE 接口。

阅读 [模块说明](./notes/overview.md)、[语义表](./notes/semantics.md)。

## 当前能力

本模块只包含最小 Tauri 壳、一个静态探针页和一个仅开发使用的回声服务。Rust 尚未启动 sidecar，页面尚未接入 Goal Board。

```bash
npm install
npm run probe
```

`npm run probe` 启动回声服务并通过环境变量交付端口，再启动 `tauri dev`；探针完成后打印一行 `PROBE_REPORT` 并关闭窗口。加 `--keep-open` 可保留窗口。

要验证生产形态的 `tauri://localhost` 源；先构建二进制，再直接运行：

```bash
npm run tauri -- build --debug --no-bundle
node scripts/probe.mjs --binary src-tauri/target/debug/lazygoal-desktop
```

## 目录

- `src-tauri/`：Tauri 2 应用、最小权限与 `probe_config` 命令。
- `probe/`：静态探针页，验证跨源 `fetch`、预检、SSE 与 CSP。
- `scripts/probe-server.mjs`：仅开发使用的回声与 SSE 服务。
- `scripts/probe.mjs`：探针启动器。

探针页与回声服务完成直连验证后删除，不进入产品构建。

## 限制

- 仅支持 macOS，尚未打包、签名或公证。
- 未持久化任何状态；探针结果只存在于本次运行的进程输出与页面中。
- 不提供业务接口、项目导航或 sidecar 监管。

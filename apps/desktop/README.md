# Desktop 宿主

Tauri 2 桌面宿主，负责窗口、原生能力、sidecar 生命周期管理与连接信息；业务通信由 Goal Board 直接访问 Node sidecar 的 HTTP/SSE 接口。

阅读 [模块说明](./notes/overview.md)、[语义表](./notes/semantics.md)。

## 当前能力

Rust 启动 sidecar、完成 stdin/stdout 握手、记录日志、按退避重启，并通过 `backend_connection` 命令交付连接信息；窗口关闭只隐藏，Cmd+Q 触发优雅关闭。页面仍是 S0 探针页，Goal Board 接入在后续切片完成。

运行前先生成 sidecar 产物（在仓库根目录）：

```bash
npm install
npm --prefix apps/goal-server run build:sidecar
```

再启动桌面豿（本目录）：

```bash
npm run tauri -- dev
```

Rust 单元测试覆盖协议解析、重启退避、令牌格式与序列化字段：

```bash
cargo test --manifest-path src-tauri/Cargo.toml
```

直连探针仍可单独运行（同样需要先生成 sidecar 产物）：

```bash
npm run probe
```

`npm run probe` 启动回声服务并通过环境变量交付端口，再启动 `tauri dev`；探针完成后打印一行 `PROBE_REPORT` 并关闭窗口。加 `--keep-open` 可保留窗口。

## 目录

- `src-tauri/src/main.rs`：应用装配、单实例、窗口与退出语义、`backend_connection` 命令。
- `src-tauri/src/sidecar.rs`：sidecar 监管、协议解析、重启退避、日志与路径解析。
- `probe/`：静态探针页，验证跨源 `fetch`、预检、SSE 与 CSP。
- `scripts/probe-server.mjs`：仅开发使用的回声与 SSE 服务。
- `scripts/probe.mjs`：探针启动器。

探针页与回声服务完成直连验证后删除，不进入产品构建。

## 限制

- 仅支持 macOS，尚未打包、签名或公证；release 形态的 `Resources/sidecar` 与 `lazygoal-node` 在打包切片配置。
- 不提供业务接口或项目导航；页面仍是探针。
- 关窗不终止应用的行为尚未自动化验证。
